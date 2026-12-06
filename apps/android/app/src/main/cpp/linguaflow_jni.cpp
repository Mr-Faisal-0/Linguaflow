#include <jni.h>
#include <android/log.h>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <dlfcn.h>
#include <fstream>
#include <string>
#include <thread>
#include <vector>

#define LOG_TAG "LinguaflowNative"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)

extern "C" {

JNIEXPORT jstring JNICALL
Java_com_linguaflow_app_data_NativeEngineBridge_nativeGetEngineCapabilities(
    JNIEnv* env,
    jobject /* thiz */
) {
    unsigned int cores = std::thread::hardware_concurrency();
    if (cores == 0) cores = 2;

    const char* arch =
#if defined(__aarch64__)
        "arm64-v8a (NEON)";
#elif defined(__arm__)
        "armeabi-v7a";
#elif defined(__x86_64__)
        "x86_64 (AVX/SSE)";
#else
        "generic";
#endif

    // Probe optional whisper.cpp shared library if bundled in nativeLibs
    void* whisperHandle = dlopen("libwhisper.so", RTLD_LAZY);
    bool whisperSymAvailable = whisperHandle != nullptr;
    if (whisperHandle) {
        dlclose(whisperHandle);
    }

    std::string summary = std::string("arch=") + arch +
        ";cores=" + std::to_string(cores) +
        ";whisper_jni=" + (whisperSymAvailable ? "loaded" : "onnx_fallback_ready");
    return env->NewStringUTF(summary.c_str());
}

/**
 * Converts 16-bit signed PCM audio into normalized [-1.0, 1.0] float32 samples
 * with mean-subtraction DC offset removal in native C++.
 */
JNIEXPORT void JNICALL
Java_com_linguaflow_app_data_NativeEngineBridge_nativeNormalizePcm16ToFloat32(
    JNIEnv* env,
    jobject /* thiz */,
    jshortArray pcm16,
    jfloatArray outFloat32
) {
    jsize len = env->GetArrayLength(pcm16);
    jsize outLen = env->GetArrayLength(outFloat32);
    jsize count = len < outLen ? len : outLen;
    if (count <= 0) return;

    jshort* inPtr = env->GetShortArrayElements(pcm16, nullptr);
    jfloat* outPtr = env->GetFloatArrayElements(outFloat32, nullptr);

    double sum = 0.0;
    const float scale = 1.0f / 32768.0f;
    for (jsize i = 0; i < count; ++i) {
        float val = static_cast<float>(inPtr[i]) * scale;
        outPtr[i] = val;
        sum += val;
    }

    float mean = static_cast<float>(sum / static_cast<double>(count));
    for (jsize i = 0; i < count; ++i) {
        outPtr[i] -= mean;
    }

    env->ReleaseShortArrayElements(pcm16, inPtr, JNI_ABORT);
    env->ReleaseFloatArrayElements(outFloat32, outPtr, 0);
}

/**
 * Fast native VAD energy & active-speech ratio calculation over a float32 16kHz PCM window.
 * Returns a float[2]: [rmsEnergy, activeSpeechRatio].
 */
JNIEXPORT jfloatArray JNICALL
Java_com_linguaflow_app_data_NativeEngineBridge_nativeAnalyzeVadWindow(
    JNIEnv* env,
    jobject /* thiz */,
    jfloatArray samples,
    jint sampleRate
) {
    jsize len = env->GetArrayLength(samples);
    jfloatArray result = env->NewFloatArray(2);
    jfloat stats[2] = {0.0f, 0.0f};
    if (len <= 0 || sampleRate <= 0) {
        env->SetFloatArrayRegion(result, 0, 2, stats);
        return result;
    }

    jfloat* ptr = env->GetFloatArrayElements(samples, nullptr);
    const jsize frameSize = std::max<jsize>(160, (sampleRate * 25) / 1000);
    double totalSq = 0.0;
    int totalFrames = 0;
    int activeFrames = 0;

    for (jsize i = 0; i < len; i += frameSize) {
        jsize end = std::min(len, i + frameSize);
        double frameSq = 0.0;
        for (jsize j = i; j < end; ++j) {
            double s = ptr[j];
            frameSq += s * s;
            totalSq += s * s;
        }
        double frameRms = std::sqrt(frameSq / static_cast<double>(end - i));
        if (frameRms > 0.008) {
            activeFrames += 1;
        }
        totalFrames += 1;
    }

    stats[0] = static_cast<jfloat>(std::sqrt(totalSq / static_cast<double>(len)));
    stats[1] = totalFrames > 0
        ? static_cast<jfloat>(static_cast<double>(activeFrames) / static_cast<double>(totalFrames))
        : 0.0f;

    env->ReleaseFloatArrayElements(samples, ptr, JNI_ABORT);
    env->SetFloatArrayRegion(result, 0, 2, stats);
    return result;
}

/**
 * Validates the binary magic bytes of a downloaded whisper.cpp GGML model file.
 */
JNIEXPORT jboolean JNICALL
Java_com_linguaflow_app_data_NativeEngineBridge_nativeInspectGgmlModelHeader(
    JNIEnv* env,
    jobject /* thiz */,
    jstring modelPath
) {
    const char* pathChars = env->GetStringUTFChars(modelPath, nullptr);
    if (!pathChars) return JNI_FALSE;

    std::ifstream file(pathChars, std::ios::binary);
    env->ReleaseStringUTFChars(modelPath, pathChars);
    if (!file.is_open()) return JNI_FALSE;

    uint32_t magic = 0;
    file.read(reinterpret_cast<char*>(&magic), sizeof(magic));
    if (!file) return JNI_FALSE;

    // GGML ('lmgg' = 0x67676d6c, 'tjgg' = 0x67676a74, 'tfgg' = 0x67676674)
    bool valid = (magic == 0x67676d6cU || magic == 0x67676a74U || magic == 0x67676674U);
    LOGI("Inspected GGML header magic=0x%08x valid=%d", magic, valid ? 1 : 0);
    return valid ? JNI_TRUE : JNI_FALSE;
}

} // extern "C"

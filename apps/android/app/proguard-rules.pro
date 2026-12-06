-keep class com.linguaflow.app.domain.** { *; }
-keep class com.linguaflow.app.data.NativeEngineBridge { *; }
-keepclassmembers class * {
    @kotlinx.serialization.Serializable <fields>;
}
-dontwarn ai.onnxruntime.**

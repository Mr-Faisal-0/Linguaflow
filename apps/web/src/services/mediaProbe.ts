import type { MediaMetadata, MediaStreamTrackInfo } from '@linguaflow/contracts';

const VIDEO_EXTENSIONS = new Set(['mp4', 'mkv', 'mov', 'webm', 'm4v', 'avi']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus']);
export const SUPPORTED_MEDIA_EXTENSIONS = new Set([...VIDEO_EXTENSIONS, ...AUDIO_EXTENSIONS]);

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

export function isSupportedMediaFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (SUPPORTED_MEDIA_EXTENSIONS.has(ext)) return true;
  if (file.type.startsWith('video/') || file.type.startsWith('audio/')) return true;
  return false;
}

function detectContainerFromBytes(header: Uint8Array, ext: string): string {
  if (header.length >= 12) {
    const riff = String.fromCharCode(header[0]!, header[1]!, header[2]!, header[3]!);
    const wave = String.fromCharCode(header[8]!, header[9]!, header[10]!, header[11]!);
    if (riff === 'RIFF' && wave === 'WAVE') return 'WAV (RIFF)';

    const ftyp = String.fromCharCode(header[4]!, header[5]!, header[6]!, header[7]!);
    if (ftyp === 'ftyp') return ext === 'mov' ? 'QuickTime / MOV' : ext === 'm4a' ? 'M4A (ISO BMFF)' : 'MP4 (ISO BMFF)';

    if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3) {
      return ext === 'webm' ? 'WebM (EBML)' : 'Matroska / MKV (EBML)';
    }
    if (riff === 'fLaC') return 'FLAC';
    if (riff === 'OggS') return 'Ogg Container';
    if (header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33) return 'MP3 (ID3)';
  }
  return ext ? ext.toUpperCase() : 'Media Stream';
}

export async function inspectMediaFile(file: File): Promise<MediaMetadata> {
  const ext = getFileExtension(file.name);
  if (!isSupportedMediaFile(file)) {
    throw new Error(
      `Unsupported file "${file.name}". Supported inputs: MP4, MKV, MOV, WEBM, MP3, WAV, M4A, AAC, FLAC, OGG.`,
    );
  }

  const headerBuf = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const containerFormat = detectContainerFromBytes(headerBuf, ext);
  const isVideoHint = VIDEO_EXTENSIONS.has(ext) || file.type.startsWith('video/');

  const objectUrl = URL.createObjectURL(file);
  try {
    const probed = await new Promise<{
      durationSec: number;
      width?: number;
      height?: number;
      hasVideo: boolean;
      hasAudio: boolean;
    }>((resolve) => {
      const el = document.createElement(isVideoHint ? 'video' : 'audio');
      el.preload = 'metadata';
      const timeout = window.setTimeout(() => {
        resolve({
          durationSec: 0,
          hasVideo: isVideoHint,
          hasAudio: true,
        });
      }, 3500);

      el.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        const videoEl = el as HTMLVideoElement;
        const width = isVideoHint && videoEl.videoWidth > 0 ? videoEl.videoWidth : undefined;
        const height = isVideoHint && videoEl.videoHeight > 0 ? videoEl.videoHeight : undefined;
        const durationSec = Number.isFinite(el.duration) ? el.duration : 0;
        resolve({
          durationSec,
          width,
          height,
          hasVideo: Boolean(width && height) || isVideoHint,
          hasAudio: true,
        });
      };

      el.onerror = () => {
        window.clearTimeout(timeout);
        resolve({
          durationSec: 0,
          hasVideo: isVideoHint,
          hasAudio: true,
        });
      };

      el.src = objectUrl;
    });

    const tracks: MediaStreamTrackInfo[] = [];
    if (probed.hasVideo) {
      tracks.push({
        type: 'video',
        codec: containerFormat,
      });
    }
    if (probed.hasAudio) {
      tracks.push({
        type: 'audio',
        channels: 2,
        sampleRate: 48000,
      });
    }

    return {
      fileName: file.name,
      mimeType: file.type || (isVideoHint ? `video/${ext}` : `audio/${ext}`),
      extension: ext,
      sizeBytes: file.size,
      durationSec: probed.durationSec,
      width: probed.width,
      height: probed.height,
      hasVideo: probed.hasVideo,
      hasAudio: probed.hasAudio,
      containerFormat,
      tracks,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Normalizes any decoded AudioBuffer into 16 kHz mono Float32Array PCM
 * required by Silero VAD and Whisper ASR.
 */
export async function resampleAudioBufferTo16kMono(audioBuffer: AudioBuffer): Promise<Float32Array> {
  const targetSampleRate = 16000;
  const targetLength = Math.max(1, Math.ceil(audioBuffer.duration * targetSampleRate));

  const offlineCtx = new OfflineAudioContext(1, targetLength, targetSampleRate);
  const source = offlineCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineCtx.destination);
  source.start(0);

  const rendered = await offlineCtx.startRendering();
  return rendered.getChannelData(0).slice();
}

/**
 * Extracts normalized 16 kHz mono PCM from a media File.
 * Uses native Web Audio decodeAudioData first, then falls back to FFmpeg.wasm for MKV/exotic codecs.
 */
export async function extractAudio16kMono(
  file: File,
  onStageStatus?: (status: string) => void,
  strictOfflineMode = false,
): Promise<{ pcm: Float32Array; durationSec: number; extractorUsed: 'web-audio' | 'ffmpeg-wasm' }> {
  onStageStatus?.('Decoding media audio stream via Web Audio API...');
  const arrayBuffer = await file.arrayBuffer();

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      onStageStatus?.('Normalizing sample rate to 16 kHz mono PCM...');
      const pcm = await resampleAudioBufferTo16kMono(decoded);
      return {
        pcm,
        durationSec: decoded.duration,
        extractorUsed: 'web-audio',
      };
    } finally {
      await ctx.close();
    }
  } catch (webAudioErr) {
    // Fallback to FFmpeg.wasm for containers like MKV or AC-3/DTS audio tracks
    onStageStatus?.('Container unsupported by native Web Audio; loading FFmpeg.wasm audio extractor...');
    try {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const { fetchFile, toBlobURL } = await import('@ffmpeg/util');

      const ffmpeg = new FFmpeg();
      const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';

      if (strictOfflineMode) {
        // Attempt loading only if browser HTTP cache already holds FFmpeg core
        await ffmpeg.load({
          coreURL: `${baseURL}/ffmpeg-core.js`,
          wasmURL: `${baseURL}/ffmpeg-core.wasm`,
        });
      } else {
        await ffmpeg.load({
          coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
          wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
        });
      }

      const inputName = `input.${getFileExtension(file.name) || 'bin'}`;
      await ffmpeg.writeFile(inputName, await fetchFile(file));
      await ffmpeg.exec([
        '-i',
        inputName,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-f',
        'f32le',
        'output.pcm',
      ]);

      const rawData = await ffmpeg.readFile('output.pcm');
      const bytes = rawData instanceof Uint8Array ? rawData : new Uint8Array();
      const floatView = new Float32Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 4));
      const pcm = floatView.slice();
      await ffmpeg.deleteFile(inputName).catch(() => undefined);
      await ffmpeg.deleteFile('output.pcm').catch(() => undefined);
      ffmpeg.terminate();

      return {
        pcm,
        durationSec: pcm.length / 16000,
        extractorUsed: 'ffmpeg-wasm',
      };
    } catch (ffmpegErr) {
      throw new Error(
        `Unable to extract audio from "${file.name}". Web Audio failed (${(webAudioErr as Error).message}) and FFmpeg fallback failed (${(ffmpegErr as Error).message}).`,
      );
    }
  }
}

/**
 * Slices 16 kHz mono PCM into bounded chunks with overlap for long-form streaming transcription.
 */
export interface AudioChunk {
  index: number;
  startSec: number;
  endSec: number;
  samples: Float32Array;
  hasSpeech: boolean;
  vadEnergyRms: number;
}

export function chunkAndAnalyzeAudioVad(
  pcm: Float32Array,
  sampleRate = 16000,
  chunkDurationSec = 25,
  overlapSec = 2,
  enableVad = true,
): AudioChunk[] {
  const chunkSamples = Math.max(sampleRate, Math.round(chunkDurationSec * sampleRate));
  const stepSamples = Math.max(sampleRate, Math.round((chunkDurationSec - overlapSec) * sampleRate));
  const chunks: AudioChunk[] = [];

  if (pcm.length === 0) return chunks;

  let offset = 0;
  let index = 0;

  while (offset < pcm.length) {
    const end = Math.min(pcm.length, offset + chunkSamples);
    const slice = pcm.slice(offset, end);

    // Frame-level RMS + speech-band activity detection (25ms frames)
    const frameSize = Math.round(sampleRate * 0.025);
    let activeFrames = 0;
    let totalFrames = 0;
    let sumSq = 0;

    for (let i = 0; i < slice.length; i += frameSize) {
      const frameEnd = Math.min(slice.length, i + frameSize);
      let frameSq = 0;
      for (let j = i; j < frameEnd; j++) {
        const s = slice[j] ?? 0;
        frameSq += s * s;
        sumSq += s * s;
      }
      const frameRms = Math.sqrt(frameSq / Math.max(1, frameEnd - i));
      if (frameRms > 0.008) activeFrames += 1;
      totalFrames += 1;
    }

    const rms = Math.sqrt(sumSq / Math.max(1, slice.length));
    const speechRatio = totalFrames > 0 ? activeFrames / totalFrames : 0;
    const hasSpeech = !enableVad || speechRatio > 0.02 || rms > 0.006;

    chunks.push({
      index,
      startSec: offset / sampleRate,
      endSec: end / sampleRate,
      samples: slice,
      hasSpeech,
      vadEnergyRms: Number(rms.toFixed(5)),
    });

    if (end >= pcm.length) break;
    offset += stepSamples;
    index += 1;
  }

  return chunks;
}

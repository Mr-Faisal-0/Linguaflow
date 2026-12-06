import {
  env,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
  type TranslationPipeline,
} from '@huggingface/transformers';

type WorkerRequest =
  | {
      id: string;
      type: 'configure';
      strictOfflineMode: boolean;
    }
  | {
      id: string;
      type: 'preload';
      task: 'asr' | 'translation';
      repoId: string;
      preferWebGpu: boolean;
      strictOfflineMode: boolean;
    }
  | {
      id: string;
      type: 'transcribe';
      repoId: string;
      pcm: Float32Array;
      chunkStartSec: number;
      sourceLang: string; // 'auto' or ISO code
      task: 'transcribe' | 'translate';
      preferWebGpu: boolean;
      strictOfflineMode: boolean;
    }
  | {
      id: string;
      type: 'translate';
      repoId: string;
      texts: string[];
      srcLangCode?: string;
      tgtLangCode?: string;
      preferWebGpu: boolean;
      strictOfflineMode: boolean;
    }
  | {
      id: string;
      type: 'dispose';
    };

env.allowLocalModels = false;
env.useBrowserCache = true;
env.useWasmCache = true;

let currentAsrRepo: string | null = null;
let currentAsrDevice: 'webgpu' | 'wasm' = 'wasm';
let asrPipe: AutomaticSpeechRecognitionPipeline | null = null;

let currentTransRepo: string | null = null;
let currentTransDevice: 'webgpu' | 'wasm' = 'wasm';
let transPipe: TranslationPipeline | null = null;

function mapWhisperLang(code: string): string | undefined {
  const clean = code.trim().toLowerCase();
  if (!clean || clean === 'auto') return undefined;
  if (clean === 'yue' || clean.startsWith('zh-')) return 'zh';
  if (clean === 'fil') return 'tl';
  if (clean === 'nb' || clean === 'nn') return 'no';
  return clean;
}

async function loadAsrPipeline(
  requestId: string,
  repoId: string,
  preferWebGpu: boolean,
  strictOfflineMode: boolean,
): Promise<{ pipe: AutomaticSpeechRecognitionPipeline; device: 'webgpu' | 'wasm' }> {
  env.allowRemoteModels = !strictOfflineMode;

  if (asrPipe && currentAsrRepo === repoId) {
    return { pipe: asrPipe, device: currentAsrDevice };
  }

  if (asrPipe) {
    await asrPipe.dispose().catch(() => undefined);
    asrPipe = null;
    currentAsrRepo = null;
  }

  const canUseWebGpu = preferWebGpu && typeof navigator !== 'undefined' && 'gpu' in navigator;
  const devicesToTry: Array<'webgpu' | 'wasm'> = canUseWebGpu ? ['webgpu', 'wasm'] : ['wasm'];

  let lastError: unknown;
  for (const device of devicesToTry) {
    try {
      const created = await pipeline('automatic-speech-recognition', repoId, {
        dtype: 'q8',
        device,
        local_files_only: strictOfflineMode,
        progress_callback: (info: Record<string, unknown>) => {
          self.postMessage({
            id: requestId,
            type: 'progress',
            repoId,
            info,
          });
        },
      });
      asrPipe = created;
      currentAsrRepo = repoId;
      currentAsrDevice = device;
      return { pipe: created, device };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function loadTranslationPipeline(
  requestId: string,
  repoId: string,
  preferWebGpu: boolean,
  strictOfflineMode: boolean,
): Promise<{ pipe: TranslationPipeline; device: 'webgpu' | 'wasm' }> {
  env.allowRemoteModels = !strictOfflineMode;

  if (transPipe && currentTransRepo === repoId) {
    return { pipe: transPipe, device: currentTransDevice };
  }

  if (transPipe) {
    await transPipe.dispose().catch(() => undefined);
    transPipe = null;
    currentTransRepo = null;
  }

  const canUseWebGpu = preferWebGpu && typeof navigator !== 'undefined' && 'gpu' in navigator;
  const devicesToTry: Array<'webgpu' | 'wasm'> = canUseWebGpu ? ['webgpu', 'wasm'] : ['wasm'];

  let lastError: unknown;
  for (const device of devicesToTry) {
    try {
      const created = await pipeline('translation', repoId, {
        dtype: 'q8',
        device,
        local_files_only: strictOfflineMode,
        progress_callback: (info: Record<string, unknown>) => {
          self.postMessage({
            id: requestId,
            type: 'progress',
            repoId,
            info,
          });
        },
      });
      transPipe = created;
      currentTransRepo = repoId;
      currentTransDevice = device;
      return { pipe: created, device };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  try {
    if (msg.type === 'configure') {
      env.allowRemoteModels = !msg.strictOfflineMode;
      self.postMessage({ id: msg.id, type: 'result', ok: true });
      return;
    }

    if (msg.type === 'dispose') {
      if (asrPipe) await asrPipe.dispose().catch(() => undefined);
      if (transPipe) await transPipe.dispose().catch(() => undefined);
      asrPipe = null;
      transPipe = null;
      currentAsrRepo = null;
      currentTransRepo = null;
      self.postMessage({ id: msg.id, type: 'result', ok: true });
      return;
    }

    if (msg.type === 'preload') {
      if (msg.task === 'asr') {
        const { device } = await loadAsrPipeline(
          msg.id,
          msg.repoId,
          msg.preferWebGpu,
          msg.strictOfflineMode,
        );
        self.postMessage({ id: msg.id, type: 'result', ok: true, device });
      } else {
        const { device } = await loadTranslationPipeline(
          msg.id,
          msg.repoId,
          msg.preferWebGpu,
          msg.strictOfflineMode,
        );
        self.postMessage({ id: msg.id, type: 'result', ok: true, device });
      }
      return;
    }

    if (msg.type === 'transcribe') {
      const { pipe, device } = await loadAsrPipeline(
        msg.id,
        msg.repoId,
        msg.preferWebGpu,
        msg.strictOfflineMode,
      );

      const whisperLang = mapWhisperLang(msg.sourceLang);
      const output = await pipe(msg.pcm, {
        return_timestamps: true,
        chunk_length_s: 30,
        stride_length_s: 5,
        task: msg.task,
        ...(whisperLang ? { language: whisperLang } : {}),
      });

      const rawChunks = Array.isArray(output.chunks) && output.chunks.length > 0
        ? output.chunks
        : output.text?.trim()
          ? [{ timestamp: [0, msg.pcm.length / 16000] as [number, number], text: output.text }]
          : [];

      const segments = rawChunks
        .map((chunk) => {
          const start = typeof chunk.timestamp?.[0] === 'number' ? chunk.timestamp[0] : 0;
          const end =
            typeof chunk.timestamp?.[1] === 'number'
              ? chunk.timestamp[1]
              : Math.max(start + 1.5, msg.pcm.length / 16000);
          return {
            startMs: Math.round((msg.chunkStartSec + start) * 1000),
            endMs: Math.round((msg.chunkStartSec + Math.max(start + 0.3, end)) * 1000),
            text: (chunk.text || '').trim(),
          };
        })
        .filter((seg) => seg.text.length > 0);

      self.postMessage({
        id: msg.id,
        type: 'result',
        ok: true,
        device,
        text: (output.text || '').trim(),
        segments,
      });
      return;
    }

    if (msg.type === 'translate') {
      const { pipe, device } = await loadTranslationPipeline(
        msg.id,
        msg.repoId,
        msg.preferWebGpu,
        msg.strictOfflineMode,
      );

      const translations: string[] = [];
      for (const text of msg.texts) {
        if (!text.trim()) {
          translations.push('');
          continue;
        }
        const genOptions: Record<string, unknown> = {
          max_new_tokens: 256,
        };
        if (msg.srcLangCode) genOptions.src_lang = msg.srcLangCode;
        if (msg.tgtLangCode) genOptions.tgt_lang = msg.tgtLangCode;

        const out = await pipe(text, genOptions as Parameters<TranslationPipeline>[1]);
        const single = Array.isArray(out) ? out[0] : out;
        translations.push((single?.translation_text ?? '').trim());
      }

      self.postMessage({
        id: msg.id,
        type: 'result',
        ok: true,
        device,
        translations,
      });
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
};

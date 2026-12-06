import type { ModelArtifactFile, ModelCatalogEntry } from '@linguaflow/contracts';

interface PendingCall<T> {
  resolve: (value: T) => void;
  reject: (err: Error) => void;
  onProgress?: (info: Record<string, unknown>) => void;
}

class AiWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingCall<unknown>>();
  private seq = 0;

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('../workers/ai.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (event: MessageEvent<Record<string, unknown>>) => {
        const data = event.data;
        const id = String(data.id ?? '');
        const entry = this.pending.get(id);
        if (!entry) return;

        if (data.type === 'progress') {
          entry.onProgress?.((data.info as Record<string, unknown>) ?? {});
          return;
        }
        this.pending.delete(id);
        if (data.type === 'error') {
          entry.reject(new Error(String(data.error ?? 'AI worker error')));
        } else {
          entry.resolve(data);
        }
      };
      this.worker.onerror = (err) => {
        for (const [, p] of this.pending) {
          p.reject(new Error(err.message || 'AI worker crashed'));
        }
        this.pending.clear();
        this.worker = null;
      };
    }
    return this.worker;
  }

  private call<T>(
    payload: Record<string, unknown>,
    transfer?: Transferable[],
    onProgress?: (info: Record<string, unknown>) => void,
  ): Promise<T> {
    const id = `req-${++this.seq}-${Date.now()}`;
    const worker = this.getWorker();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        onProgress,
      });
      worker.postMessage({ ...payload, id }, transfer ?? []);
    });
  }

  async preloadModel(
    model: ModelCatalogEntry,
    preferWebGpu: boolean,
    strictOfflineMode: boolean,
    onProgress?: (info: Record<string, unknown>) => void,
  ): Promise<{ device: 'webgpu' | 'wasm' }> {
    return this.call(
      {
        type: 'preload',
        task: model.task === 'asr' ? 'asr' : 'translation',
        repoId: model.repoId,
        preferWebGpu,
        strictOfflineMode,
      },
      [],
      onProgress,
    );
  }

  async transcribeChunk(params: {
    repoId: string;
    pcm: Float32Array;
    chunkStartSec: number;
    sourceLang: string;
    task: 'transcribe' | 'translate';
    preferWebGpu: boolean;
    strictOfflineMode: boolean;
    onProgress?: (info: Record<string, unknown>) => void;
  }): Promise<{
    device: 'webgpu' | 'wasm';
    text: string;
    segments: Array<{ startMs: number; endMs: number; text: string }>;
  }> {
    const copy = params.pcm.slice();
    return this.call(
      {
        type: 'transcribe',
        repoId: params.repoId,
        pcm: copy,
        chunkStartSec: params.chunkStartSec,
        sourceLang: params.sourceLang,
        task: params.task,
        preferWebGpu: params.preferWebGpu,
        strictOfflineMode: params.strictOfflineMode,
      },
      [copy.buffer],
      params.onProgress,
    );
  }

  async translateBatch(params: {
    repoId: string;
    texts: string[];
    srcLangCode?: string;
    tgtLangCode?: string;
    preferWebGpu: boolean;
    strictOfflineMode: boolean;
    onProgress?: (info: Record<string, unknown>) => void;
  }): Promise<{ device: 'webgpu' | 'wasm'; translations: string[] }> {
    return this.call(
      {
        type: 'translate',
        repoId: params.repoId,
        texts: params.texts,
        srcLangCode: params.srcLangCode,
        tgtLangCode: params.tgtLangCode,
        preferWebGpu: params.preferWebGpu,
        strictOfflineMode: params.strictOfflineMode,
      },
      [],
      params.onProgress,
    );
  }

  async dispose(): Promise<void> {
    if (!this.worker) return;
    await this.call({ type: 'dispose' }).catch(() => undefined);
  }
}

export const aiClient = new AiWorkerClient();

export function getModelDownloadFiles(model: ModelCatalogEntry): ModelArtifactFile[] {
  const baseFiles = model.files ?? [];
  // Include tokenizer/config JSON files so Transformers.js works offline even without internet
  if (model.task === 'asr' || model.task === 'translation') {
    const configFiles: ModelArtifactFile[] = [
      {
        relativePath: 'config.json',
        url: `https://huggingface.co/${model.repoId}/resolve/main/config.json`,
        sizeBytes: 2400,
        sha256: null,
      },
      {
        relativePath: 'tokenizer.json',
        url: `https://huggingface.co/${model.repoId}/resolve/main/tokenizer.json`,
        sizeBytes: 450000,
        sha256: null,
      },
      {
        relativePath: 'tokenizer_config.json',
        url: `https://huggingface.co/${model.repoId}/resolve/main/tokenizer_config.json`,
        sizeBytes: 12000,
        sha256: null,
      },
      {
        relativePath: 'generation_config.json',
        url: `https://huggingface.co/${model.repoId}/resolve/main/generation_config.json`,
        sizeBytes: 3800,
        sha256: null,
      },
    ];
    if (model.task === 'asr') {
      configFiles.push({
        relativePath: 'preprocessor_config.json',
        url: `https://huggingface.co/${model.repoId}/resolve/main/preprocessor_config.json`,
        sizeBytes: 600,
        sha256: null,
      });
    }
    return [...baseFiles];
  }
  return baseFiles;
}

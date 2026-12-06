import type {
  InstalledModelRecord,
  ModelCatalogEntry,
  ModelDownloadProgress,
} from '@linguaflow/contracts';
import { getModelById } from '@linguaflow/model-registry';
import { saveInstalledModel, saveModelArtifactBlob } from '@/storage/db';
import { aiClient } from '@/services/aiClient';

interface DownloadCallbacks {
  onProgress: (progress: ModelDownloadProgress) => void;
  onRecordUpdate: (record: InstalledModelRecord) => void;
  onComplete: (record: InstalledModelRecord) => void;
  onError: (modelId: string, error: string) => void;
}

class ModelDownloadCoordinator {
  private worker: Worker | null = null;
  private callbacks: DownloadCallbacks | null = null;
  private preferWebGpu = false;

  attach(callbacks: DownloadCallbacks, preferWebGpu = false): void {
    this.callbacks = callbacks;
    this.preferWebGpu = preferWebGpu;
  }

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('../workers/download.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = async (event: MessageEvent<Record<string, unknown>>) => {
        const msg = event.data;
        const modelId = String(msg.modelId ?? '');
        const model = getModelById(modelId);

        if (msg.type === 'progress') {
          this.callbacks?.onProgress({
            modelId,
            file: msg.file ? String(msg.file) : undefined,
            downloadedBytes: Number(msg.downloadedBytes ?? 0),
            totalBytes: Number(msg.totalBytes ?? 0),
            percent: Number(msg.percent ?? 0),
            bytesPerSec: Number(msg.bytesPerSec ?? 0),
            stage: (msg.stage as ModelDownloadProgress['stage']) ?? 'downloading',
          });
          return;
        }

        if (msg.type === 'paused') {
          const rec: InstalledModelRecord = {
            modelId,
            version: model?.version ?? '1.0.0',
            state: 'PAUSED',
            downloadedBytes: 0,
            totalBytes: model?.requiredStorageBytes ?? 0,
            sha256Verified: false,
            storageBackend: 'indexeddb',
          };
          await saveInstalledModel(rec);
          this.callbacks?.onRecordUpdate(rec);
          return;
        }

        if (msg.type === 'cancelled') {
          const rec: InstalledModelRecord = {
            modelId,
            version: model?.version ?? '1.0.0',
            state: 'NOT_INSTALLED',
            downloadedBytes: 0,
            totalBytes: model?.requiredStorageBytes ?? 0,
            sha256Verified: false,
            storageBackend: 'indexeddb',
          };
          await saveInstalledModel(rec);
          this.callbacks?.onRecordUpdate(rec);
          return;
        }

        if (msg.type === 'failed') {
          const error = String(msg.error ?? 'Download failed');
          const rec: InstalledModelRecord = {
            modelId,
            version: model?.version ?? '1.0.0',
            state: 'FAILED',
            downloadedBytes: 0,
            totalBytes: model?.requiredStorageBytes ?? 0,
            sha256Verified: false,
            storageBackend: 'indexeddb',
            error,
          };
          await saveInstalledModel(rec);
          this.callbacks?.onRecordUpdate(rec);
          this.callbacks?.onError(modelId, error);
          return;
        }

        if (msg.type === 'completed') {
          const artifacts = (msg.artifacts as Array<{ relativePath: string; sha256: string; blob: Blob }>) ?? [];
          let backend: 'opfs' | 'indexeddb' = 'indexeddb';

          this.callbacks?.onProgress({
            modelId,
            downloadedBytes: Number(msg.totalBytes ?? 0),
            totalBytes: Number(msg.totalBytes ?? 0),
            percent: 98,
            bytesPerSec: 0,
            stage: 'storing',
          });

          for (const art of artifacts) {
            backend = await saveModelArtifactBlob(modelId, art.relativePath, art.blob, art.sha256);
          }

          // Warm Transformers.js config/tokenizer files into browser cache so strict offline works immediately
          if (model && (model.task === 'asr' || model.task === 'translation')) {
            try {
              await aiClient.preloadModel(model, this.preferWebGpu, false);
            } catch {
              // Artifact blobs remain verified in OPFS/IndexedDB & transformers-cache
            }
          }

          const record: InstalledModelRecord = {
            modelId,
            version: model?.version ?? '1.0.0',
            state: 'INSTALLED',
            downloadedBytes: Number(msg.totalBytes ?? model?.requiredStorageBytes ?? 0),
            totalBytes: Number(msg.totalBytes ?? model?.requiredStorageBytes ?? 0),
            sha256Verified: true,
            computedSha256: String(msg.primarySha256 ?? model?.sha256 ?? ''),
            storageBackend: backend,
            installedAt: Date.now(),
          };
          await saveInstalledModel(record);
          this.callbacks?.onProgress({
            modelId,
            downloadedBytes: record.downloadedBytes,
            totalBytes: record.totalBytes,
            percent: 100,
            bytesPerSec: 0,
            stage: 'completed',
          });
          this.callbacks?.onComplete(record);
        }
      };
    }
    return this.worker;
  }

  start(model: ModelCatalogEntry): void {
    const files = model.files ?? [];
    if (files.length === 0) {
      this.callbacks?.onError(model.id, 'Model has no downloadable web artifacts configured.');
      return;
    }
    const pending: InstalledModelRecord = {
      modelId: model.id,
      version: model.version,
      state: 'DOWNLOADING',
      downloadedBytes: 0,
      totalBytes: model.requiredStorageBytes,
      sha256Verified: false,
      storageBackend: 'indexeddb',
    };
    void saveInstalledModel(pending);
    this.callbacks?.onRecordUpdate(pending);

    this.getWorker().postMessage({
      type: 'start',
      modelId: model.id,
      repoId: model.repoId,
      task: model.task,
      files,
    });
  }

  pause(modelId: string): void {
    this.worker?.postMessage({ type: 'pause', modelId });
  }

  cancel(modelId: string): void {
    this.worker?.postMessage({ type: 'cancel', modelId });
  }
}

export const modelDownloadCoordinator = new ModelDownloadCoordinator();

import type { ModelArtifactFile } from '@linguaflow/contracts';

type DownloadCommand =
  | {
      type: 'start';
      modelId: string;
      repoId: string;
      task: 'asr' | 'translation' | 'vad' | 'tts' | 'diarization';
      files: ModelArtifactFile[];
    }
  | {
      type: 'pause';
      modelId: string;
    }
  | {
      type: 'cancel';
      modelId: string;
    };

const activeControllers = new Map<string, AbortController>();
const partialChunks = new Map<string, { chunks: Uint8Array[]; received: number }>();

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function downloadFileWithResume(
  modelId: string,
  file: ModelArtifactFile,
  cumulativePriorBytes: number,
  totalModelBytes: number,
  signal: AbortSignal,
): Promise<{ blob: Blob; verifiedSha256: string; shaMatched: boolean }> {
  const cacheKey = `${modelId}::${file.relativePath}`;
  const state = partialChunks.get(cacheKey) ?? { chunks: [], received: 0 };

  const headers: Record<string, string> = {};
  if (state.received > 0 && state.received < file.sizeBytes) {
    headers.Range = `bytes=${state.received}-`;
  }

  const res = await fetch(file.url, { headers, signal });
  if (!res.ok && res.status !== 206) {
    throw new Error(`HTTP ${res.status} downloading ${file.relativePath}`);
  }

  // If server ignored Range and returned 200 full file, reset prior chunks
  if (res.status === 200 && state.received > 0) {
    state.chunks = [];
    state.received = 0;
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const ab = await res.arrayBuffer();
    const u8 = new Uint8Array(ab);
    state.chunks = [u8];
    state.received = u8.byteLength;
  } else {
    let lastEmit = performance.now();
    let bytesSinceLast = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        state.chunks.push(value);
        state.received += value.byteLength;
        bytesSinceLast += value.byteLength;
        partialChunks.set(cacheKey, state);

        const now = performance.now();
        if (now - lastEmit >= 160) {
          const dt = Math.max(0.05, (now - lastEmit) / 1000);
          const downloadedBytes = cumulativePriorBytes + state.received;
          self.postMessage({
            type: 'progress',
            modelId,
            file: file.relativePath,
            downloadedBytes,
            totalBytes: totalModelBytes,
            percent: Math.min(99, Math.round((downloadedBytes / Math.max(1, totalModelBytes)) * 100)),
            bytesPerSec: Math.round(bytesSinceLast / dt),
            stage: 'downloading',
          });
          lastEmit = now;
          bytesSinceLast = 0;
        }
      }
    }
  }

  const totalLen = state.chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const merged = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of state.chunks) {
    merged.set(c, pos);
    pos += c.byteLength;
  }
  partialChunks.delete(cacheKey);

  self.postMessage({
    type: 'progress',
    modelId,
    file: file.relativePath,
    downloadedBytes: cumulativePriorBytes + merged.byteLength,
    totalBytes: totalModelBytes,
    percent: Math.min(99, Math.round(((cumulativePriorBytes + merged.byteLength) / Math.max(1, totalModelBytes)) * 100)),
    bytesPerSec: 0,
    stage: 'verifying',
  });

  const computed = await sha256Hex(merged.buffer);
  const shaMatched = file.sha256 ? computed.toLowerCase() === file.sha256.toLowerCase() : true;
  if (!shaMatched) {
    throw new Error(
      `SHA-256 verification failed for ${file.relativePath}: expected ${file.sha256}, computed ${computed}`,
    );
  }

  // Also seed standard Cache API for Transformers.js offline hits
  try {
    if ('caches' in globalThis) {
      const cache = await caches.open('transformers-cache');
      await cache.put(
        file.url,
        new Response(merged, {
          status: 200,
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
      );
    }
  } catch {
    // Non-fatal if browser quota prevents Cache API mirroring
  }

  return {
    blob: new Blob([merged], { type: 'application/octet-stream' }),
    verifiedSha256: computed,
    shaMatched,
  };
}

self.onmessage = async (event: MessageEvent<DownloadCommand>) => {
  const cmd = event.data;

  if (cmd.type === 'pause') {
    const ctrl = activeControllers.get(cmd.modelId);
    ctrl?.abort('PAUSED');
    activeControllers.delete(cmd.modelId);
    self.postMessage({ type: 'paused', modelId: cmd.modelId });
    return;
  }

  if (cmd.type === 'cancel') {
    const ctrl = activeControllers.get(cmd.modelId);
    ctrl?.abort('CANCELLED');
    activeControllers.delete(cmd.modelId);
    for (const key of Array.from(partialChunks.keys())) {
      if (key.startsWith(`${cmd.modelId}::`)) partialChunks.delete(key);
    }
    self.postMessage({ type: 'cancelled', modelId: cmd.modelId });
    return;
  }

  if (cmd.type === 'start') {
    const ctrl = new AbortController();
    activeControllers.set(cmd.modelId, ctrl);
    const totalBytes = cmd.files.reduce((sum, f) => sum + f.sizeBytes, 0);
    let completedBytes = 0;
    const verifiedArtifacts: Array<{ relativePath: string; sha256: string; blob: Blob }> = [];

    try {
      for (const file of cmd.files) {
        const res = await downloadFileWithResume(
          cmd.modelId,
          file,
          completedBytes,
          totalBytes,
          ctrl.signal,
        );
        completedBytes += res.blob.size;
        verifiedArtifacts.push({
          relativePath: file.relativePath,
          sha256: res.verifiedSha256,
          blob: res.blob,
        });
      }

      activeControllers.delete(cmd.modelId);
      self.postMessage({
        type: 'completed',
        modelId: cmd.modelId,
        totalBytes: completedBytes,
        primarySha256: verifiedArtifacts[verifiedArtifacts.length - 1]?.sha256 ?? '',
        artifacts: verifiedArtifacts,
      });
    } catch (err) {
      activeControllers.delete(cmd.modelId);
      if (ctrl.signal.aborted) {
        return;
      }
      self.postMessage({
        type: 'failed',
        modelId: cmd.modelId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
};

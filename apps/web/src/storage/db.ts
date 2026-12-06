import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  GlossaryEntry,
  InstalledModelRecord,
  TranslationJob,
  TranslationMemoryRecord,
  UserPreferences,
} from '@linguaflow/contracts';

interface LinguaflowDB extends DBSchema {
  jobs: {
    key: string;
    value: TranslationJob;
    indexes: { 'by-updated': number; 'by-status': string };
  };
  models: {
    key: string;
    value: InstalledModelRecord;
  };
  glossary: {
    key: string;
    value: GlossaryEntry;
  };
  translationMemory: {
    key: string;
    value: TranslationMemoryRecord;
    indexes: { 'by-lastUsed': number };
  };
  settings: {
    key: string;
    value: { key: string; value: unknown };
  };
  modelArtifacts: {
    key: string; // `${modelId}::${relativePath}`
    value: {
      key: string;
      modelId: string;
      relativePath: string;
      sha256: string;
      sizeBytes: number;
      storedAt: number;
      blob: Blob;
    };
    indexes: { 'by-model': string };
  };
}

const DB_NAME = 'linguaflow-studio-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<LinguaflowDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<LinguaflowDB>> {
  if (!dbPromise) {
    dbPromise = openDB<LinguaflowDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const jobStore = db.createObjectStore('jobs', { keyPath: 'id' });
        jobStore.createIndex('by-updated', 'updatedAt');
        jobStore.createIndex('by-status', 'status');

        db.createObjectStore('models', { keyPath: 'modelId' });
        db.createObjectStore('glossary', { keyPath: 'id' });

        const tmStore = db.createObjectStore('translationMemory', { keyPath: 'key' });
        tmStore.createIndex('by-lastUsed', 'lastUsedAt');

        db.createObjectStore('settings', { keyPath: 'key' });

        const artifactStore = db.createObjectStore('modelArtifacts', { keyPath: 'key' });
        artifactStore.createIndex('by-model', 'modelId');
      },
    });
  }
  return dbPromise;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'dark',
  defaultSourceLanguage: 'auto',
  defaultTargetLanguage: 'en',
  qualityProfile: 'BALANCED',
  preferredAsrModelId: 'whisper-base',
  preferredTranslationModelId: '',
  enableVad: true,
  enableContextWindow: true,
  enableGlossary: true,
  enablePunctuationRefinement: true,
  enableDiarization: false,
  allowNonCommercialModels: false,
  strictOfflineMode: false,
  autoDeleteTempBuffers: true,
  maxWorkerThreads: typeof navigator !== 'undefined' ? Math.min(4, navigator.hardwareConcurrency || 2) : 2,
  subtitleAppearance: {
    fontSizePx: 20,
    textColor: '#FFFFFF',
    secondaryColor: '#B7C4DA',
    backgroundOpacity: 0.72,
    position: 'bottom',
    dualSubtitles: true,
    showSourceTranscript: true,
    showTranslatedSubtitles: true,
    showSpeakerLabels: true,
    offsetMs: 0,
  },
};

export async function loadPreferences(): Promise<UserPreferences> {
  const db = await getDb();
  const row = await db.get('settings', 'preferences');
  if (!row || typeof row.value !== 'object' || row.value === null) {
    return DEFAULT_PREFERENCES;
  }
  const stored = row.value as Partial<UserPreferences>;
  return {
    ...DEFAULT_PREFERENCES,
    ...stored,
    subtitleAppearance: {
      ...DEFAULT_PREFERENCES.subtitleAppearance,
      ...(stored.subtitleAppearance ?? {}),
    },
  };
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  const db = await getDb();
  await db.put('settings', { key: 'preferences', value: prefs });
}

export async function loadAllJobs(): Promise<TranslationJob[]> {
  const db = await getDb();
  const all = await db.getAll('jobs');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function upsertJob(job: TranslationJob): Promise<void> {
  const db = await getDb();
  await db.put('jobs', job);
}

export async function deleteJobById(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('jobs', id);
}

export async function clearAllJobs(): Promise<void> {
  const db = await getDb();
  await db.clear('jobs');
}

export async function loadInstalledModels(): Promise<InstalledModelRecord[]> {
  const db = await getDb();
  return db.getAll('models');
}

export async function saveInstalledModel(record: InstalledModelRecord): Promise<void> {
  const db = await getDb();
  await db.put('models', record);
}

export async function deleteInstalledModel(modelId: string): Promise<void> {
  const db = await getDb();
  await db.delete('models', modelId);
  // Delete stored artifact blobs in IndexedDB
  const tx = db.transaction('modelArtifacts', 'readwrite');
  const idx = tx.store.index('by-model');
  let cursor = await idx.openCursor(IDBKeyRange.only(modelId));
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;

  // Delete OPFS directory if present
  try {
    if ('storage' in navigator && 'getDirectory' in navigator.storage) {
      const root = await navigator.storage.getDirectory();
      const modelsDir = await root.getDirectoryHandle('linguaflow-models', { create: false });
      await modelsDir.removeEntry(modelId, { recursive: true });
    }
  } catch {
    // Ignore when OPFS entry does not exist
  }

  // Purge matching entries from Transformers.js browser Cache API ('transformers-cache')
  try {
    if ('caches' in globalThis) {
      const cache = await caches.open('transformers-cache');
      const keys = await cache.keys();
      await Promise.all(
        keys
          .filter((req) => req.url.toLowerCase().includes(modelId.toLowerCase()))
          .map((req) => cache.delete(req)),
      );
    }
  } catch {
    // Ignore cache cleanup errors
  }
}

export async function saveModelArtifactBlob(
  modelId: string,
  relativePath: string,
  blob: Blob,
  sha256: string,
): Promise<'opfs' | 'indexeddb'> {
  // Store in OPFS when supported for large model payloads, fallback to IndexedDB
  if ('storage' in navigator && 'getDirectory' in navigator.storage) {
    try {
      const root = await navigator.storage.getDirectory();
      const modelsDir = await root.getDirectoryHandle('linguaflow-models', { create: true });
      const modelDir = await modelsDir.getDirectoryHandle(modelId, { create: true });
      const safeName = relativePath.replace(/\//g, '__');
      const fileHandle = await modelDir.getFileHandle(safeName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'opfs';
    } catch {
      // Fallback to IndexedDB below
    }
  }

  const db = await getDb();
  await db.put('modelArtifacts', {
    key: `${modelId}::${relativePath}`,
    modelId,
    relativePath,
    sha256,
    sizeBytes: blob.size,
    storedAt: Date.now(),
    blob,
  });
  return 'indexeddb';
}

export async function loadGlossaryEntries(): Promise<GlossaryEntry[]> {
  const db = await getDb();
  const entries = await db.getAll('glossary');
  return entries.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveGlossaryEntry(entry: GlossaryEntry): Promise<void> {
  const db = await getDb();
  await db.put('glossary', entry);
}

export async function deleteGlossaryEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('glossary', id);
}

export async function loadTranslationMemory(limit = 500): Promise<TranslationMemoryRecord[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('translationMemory', 'by-lastUsed');
  return all.reverse().slice(0, limit);
}

export async function lookupTranslationMemory(
  key: string,
): Promise<TranslationMemoryRecord | undefined> {
  const db = await getDb();
  const existing = await db.get('translationMemory', key);
  if (existing) {
    const updated: TranslationMemoryRecord = {
      ...existing,
      hitCount: existing.hitCount + 1,
      lastUsedAt: Date.now(),
    };
    await db.put('translationMemory', updated);
    return updated;
  }
  return undefined;
}

export async function saveTranslationMemoryRecord(record: TranslationMemoryRecord): Promise<void> {
  const db = await getDb();
  await db.put('translationMemory', record);
}

export async function clearTranslationMemory(): Promise<void> {
  const db = await getDb();
  await db.clear('translationMemory');
}

export async function computeLocalStorageAudit(): Promise<{
  installedModelBytes: number;
  subtitleAndHistoryBytes: number;
  translationMemoryCount: number;
  glossaryCount: number;
}> {
  const db = await getDb();
  const [models, jobs, tmCount, glossCount] = await Promise.all([
    db.getAll('models'),
    db.getAll('jobs'),
    db.count('translationMemory'),
    db.count('glossary'),
  ]);

  const installedModelBytes = models.reduce(
    (sum, m) => sum + (m.state === 'INSTALLED' ? m.downloadedBytes : 0),
    0,
  );
  const subtitleAndHistoryBytes = jobs.reduce(
    (sum, j) => sum + new Blob([JSON.stringify(j)]).size,
    0,
  );

  return {
    installedModelBytes,
    subtitleAndHistoryBytes,
    translationMemoryCount: tmCount,
    glossaryCount: glossCount,
  };
}

export async function wipeAllLocalData(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.clear('jobs'),
    db.clear('models'),
    db.clear('glossary'),
    db.clear('translationMemory'),
    db.clear('modelArtifacts'),
  ]);
  if ('caches' in globalThis) {
    const names = await caches.keys();
    await Promise.all(names.map((n) => caches.delete(n)));
  }
  if ('storage' in navigator && 'getDirectory' in navigator.storage) {
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry('linguaflow-models', { recursive: true });
    } catch {
      // Ignore missing directory
    }
  }
}

export interface StoredBeatImage {
  key: string;
  videoProjectId: string;
  shotId: string;
  dataUrl: string;
  mimeType: string;
  promptUsed: string;
  modelUsed: string;
  createdAt: number;
}

export interface StoredProjectVoiceover {
  key: string;
  videoProjectId: string;
  dataUrl: string;
  mimeType: string;
  voice: string;
  modelUsed: string;
  scriptExcerpt: string;
  createdAt: number;
}

const DB_NAME = 'commandai_media_vault_v1';
const DB_VERSION = 1;
const STORE_IMAGES = 'beat_images';
const STORE_AUDIO = 'project_voiceovers';

const listeners = new Set<() => void>();

export function subscribeMediaUpdates(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function notifyMediaUpdates(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Never let a listener error break persistence.
    }
  });
}

function beatKey(videoProjectId: string, shotId: string): string {
  return `${videoProjectId}::${shotId}`;
}

function openVault(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        const imgStore = db.createObjectStore(STORE_IMAGES, { keyPath: 'key' });
        imgStore.createIndex('videoProjectId', 'videoProjectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function saveBeatImage(
  videoProjectId: string,
  shotId: string,
  payload: Omit<StoredBeatImage, 'key' | 'videoProjectId' | 'shotId'>
): Promise<StoredBeatImage | null> {
  const db = await openVault();
  if (!db) return null;
  const record: StoredBeatImage = {
    key: beatKey(videoProjectId, shotId),
    videoProjectId,
    shotId,
    ...payload,
  };
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    tx.objectStore(STORE_IMAGES).put(record);
    tx.oncomplete = () => {
      db.close();
      notifyMediaUpdates();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function getProjectBeatImages(
  videoProjectId: string
): Promise<Record<string, StoredBeatImage>> {
  const db = await openVault();
  if (!db || !videoProjectId) return {};
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_IMAGES, 'readonly');
    const store = tx.objectStore(STORE_IMAGES);
    const idx = store.index('videoProjectId');
    const req = idx.getAll(IDBKeyRange.only(videoProjectId));
    req.onsuccess = () => {
      const out: Record<string, StoredBeatImage> = {};
      const rows = (req.result as StoredBeatImage[] | undefined) ?? [];
      for (const row of rows) {
        out[row.shotId] = row;
      }
      db.close();
      resolve(out);
    };
    req.onerror = () => {
      db.close();
      resolve({});
    };
  });
}

export async function deleteBeatImage(
  videoProjectId: string,
  shotId: string
): Promise<void> {
  const db = await openVault();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_IMAGES, 'readwrite');
    tx.objectStore(STORE_IMAGES).delete(beatKey(videoProjectId, shotId));
    tx.oncomplete = () => {
      db.close();
      notifyMediaUpdates();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function saveProjectVoiceover(
  videoProjectId: string,
  payload: Omit<StoredProjectVoiceover, 'key' | 'videoProjectId'>
): Promise<StoredProjectVoiceover | null> {
  const db = await openVault();
  if (!db) return null;
  const record: StoredProjectVoiceover = {
    key: videoProjectId,
    videoProjectId,
    ...payload,
  };
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_AUDIO, 'readwrite');
    tx.objectStore(STORE_AUDIO).put(record);
    tx.oncomplete = () => {
      db.close();
      notifyMediaUpdates();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function getProjectVoiceover(
  videoProjectId: string
): Promise<StoredProjectVoiceover | null> {
  const db = await openVault();
  if (!db || !videoProjectId) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_AUDIO, 'readonly');
    const req = tx.objectStore(STORE_AUDIO).get(videoProjectId);
    req.onsuccess = () => {
      const result = (req.result as StoredProjectVoiceover | undefined) ?? null;
      db.close();
      resolve(result);
    };
    req.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function getAllProjectMediaSummary(videoProjectIds: string[]): Promise<{
  imagesByProject: Record<string, Record<string, StoredBeatImage>>;
  voiceByProject: Record<string, StoredProjectVoiceover>;
}> {
  const imagesByProject: Record<string, Record<string, StoredBeatImage>> = {};
  const voiceByProject: Record<string, StoredProjectVoiceover> = {};
  const uniqueIds = Array.from(new Set(videoProjectIds.filter(Boolean)));
  await Promise.all(
    uniqueIds.map(async (id) => {
      const [imgs, voice] = await Promise.all([
        getProjectBeatImages(id),
        getProjectVoiceover(id),
      ]);
      if (Object.keys(imgs).length > 0) {
        imagesByProject[id] = imgs;
      }
      if (voice) {
        voiceByProject[id] = voice;
      }
    })
  );
  return { imagesByProject, voiceByProject };
}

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

export interface StoredFinalVideo {
  key: string;
  videoProjectId: string;
  blob: Blob;
  mimeType: string;
  ext: 'mp4' | 'webm';
  fileName: string;
  durationSeconds: number;
  createdAt: number;
}

export interface StoredMusicTrack {
  key: string;
  videoProjectId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  durationSeconds: number;
  createdAt: number;
}

export interface StoredStitchSceneEntry {
  id: string;
  shotId?: string;
  label: string;
  mediaType: 'empty' | 'image' | 'video';
  mediaBlobKey?: string;
  fileName?: string;
  durationSeconds: number;
  mediaDurationSeconds?: number;
  caption: string;
  kenBurns: 'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';
  transition: 'cut' | 'fade';
  promptHint?: string;
}

export interface StoredStitchTimeline {
  key: string;
  videoProjectId: string;
  scenes: StoredStitchSceneEntry[];
  updatedAt: number;
}

export interface StoredSceneMediaBlob {
  key: string;
  videoProjectId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  createdAt: number;
}

const DB_NAME = 'commandai_media_vault_v1';
const DB_VERSION = 2;
const STORE_IMAGES = 'beat_images';
const STORE_AUDIO = 'project_voiceovers';
const STORE_FINAL_VIDEOS = 'project_final_videos';
const STORE_MUSIC = 'project_music_tracks';
const STORE_STITCH_TIMELINES = 'project_stitch_timelines';
const STORE_SCENE_MEDIA = 'stitch_scene_media';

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
      if (!db.objectStoreNames.contains(STORE_FINAL_VIDEOS)) {
        db.createObjectStore(STORE_FINAL_VIDEOS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_MUSIC)) {
        db.createObjectStore(STORE_MUSIC, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_STITCH_TIMELINES)) {
        db.createObjectStore(STORE_STITCH_TIMELINES, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SCENE_MEDIA)) {
        const sceneMediaStore = db.createObjectStore(STORE_SCENE_MEDIA, { keyPath: 'key' });
        sceneMediaStore.createIndex('videoProjectId', 'videoProjectId', { unique: false });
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

export async function saveProjectFinalVideo(
  videoProjectId: string,
  payload: Omit<StoredFinalVideo, 'key' | 'videoProjectId'>
): Promise<StoredFinalVideo | null> {
  const db = await openVault();
  if (!db || !videoProjectId) return null;
  const record: StoredFinalVideo = {
    key: videoProjectId,
    videoProjectId,
    ...payload,
  };
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_FINAL_VIDEOS, 'readwrite');
    tx.objectStore(STORE_FINAL_VIDEOS).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function getProjectFinalVideo(
  videoProjectId: string
): Promise<StoredFinalVideo | null> {
  const db = await openVault();
  if (!db || !videoProjectId) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_FINAL_VIDEOS, 'readonly');
    const req = tx.objectStore(STORE_FINAL_VIDEOS).get(videoProjectId);
    req.onsuccess = () => {
      const result = (req.result as StoredFinalVideo | undefined) ?? null;
      db.close();
      resolve(result);
    };
    req.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function deleteProjectFinalVideo(videoProjectId: string): Promise<void> {
  const db = await openVault();
  if (!db || !videoProjectId) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_FINAL_VIDEOS, 'readwrite');
    tx.objectStore(STORE_FINAL_VIDEOS).delete(videoProjectId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function saveProjectMusicTrack(
  videoProjectId: string,
  payload: Omit<StoredMusicTrack, 'key' | 'videoProjectId'>
): Promise<StoredMusicTrack | null> {
  const db = await openVault();
  if (!db || !videoProjectId) return null;
  const record: StoredMusicTrack = {
    key: videoProjectId,
    videoProjectId,
    ...payload,
  };
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_MUSIC, 'readwrite');
    tx.objectStore(STORE_MUSIC).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function getProjectMusicTrack(
  videoProjectId: string
): Promise<StoredMusicTrack | null> {
  const db = await openVault();
  if (!db || !videoProjectId) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_MUSIC, 'readonly');
    const req = tx.objectStore(STORE_MUSIC).get(videoProjectId);
    req.onsuccess = () => {
      const result = (req.result as StoredMusicTrack | undefined) ?? null;
      db.close();
      resolve(result);
    };
    req.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function deleteProjectMusicTrack(videoProjectId: string): Promise<void> {
  const db = await openVault();
  if (!db || !videoProjectId) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_MUSIC, 'readwrite');
    tx.objectStore(STORE_MUSIC).delete(videoProjectId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function saveStitchTimeline(
  videoProjectId: string,
  scenes: StoredStitchSceneEntry[]
): Promise<void> {
  const db = await openVault();
  if (!db || !videoProjectId) return;
  const record: StoredStitchTimeline = {
    key: videoProjectId,
    videoProjectId,
    scenes,
    updatedAt: Date.now(),
  };
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_STITCH_TIMELINES, 'readwrite');
    tx.objectStore(STORE_STITCH_TIMELINES).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function getStitchTimeline(
  videoProjectId: string
): Promise<StoredStitchTimeline | null> {
  const db = await openVault();
  if (!db || !videoProjectId) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_STITCH_TIMELINES, 'readonly');
    const req = tx.objectStore(STORE_STITCH_TIMELINES).get(videoProjectId);
    req.onsuccess = () => {
      const result = (req.result as StoredStitchTimeline | undefined) ?? null;
      db.close();
      resolve(result);
    };
    req.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function saveStitchSceneMedia(
  videoProjectId: string,
  sceneId: string,
  blob: Blob,
  fileName: string
): Promise<string | null> {
  const db = await openVault();
  if (!db || !videoProjectId || !sceneId) return null;
  const key = beatKey(videoProjectId, sceneId);
  const record: StoredSceneMediaBlob = {
    key,
    videoProjectId,
    blob,
    mimeType: blob.type || 'application/octet-stream',
    fileName,
    createdAt: Date.now(),
  };
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_SCENE_MEDIA, 'readwrite');
    tx.objectStore(STORE_SCENE_MEDIA).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(key);
    };
    tx.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function getProjectSceneMedia(
  videoProjectId: string
): Promise<Record<string, StoredSceneMediaBlob>> {
  const db = await openVault();
  if (!db || !videoProjectId) return {};
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_SCENE_MEDIA, 'readonly');
    const idx = tx.objectStore(STORE_SCENE_MEDIA).index('videoProjectId');
    const req = idx.getAll(IDBKeyRange.only(videoProjectId));
    req.onsuccess = () => {
      const out: Record<string, StoredSceneMediaBlob> = {};
      const rows = (req.result as StoredSceneMediaBlob[] | undefined) ?? [];
      for (const row of rows) {
        out[row.key] = row;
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

export async function deleteStitchSceneMedia(key?: string): Promise<void> {
  const db = await openVault();
  if (!db || !key) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_SCENE_MEDIA, 'readwrite');
    tx.objectStore(STORE_SCENE_MEDIA).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

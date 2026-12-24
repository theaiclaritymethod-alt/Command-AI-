import * as React from 'react';
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Captions,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { authorizedFetch } from '../../packages/database/firebase.ts';
import {
  deleteProjectMusicTrack,
  deleteStitchSceneMedia,
  getProjectBeatImages,
  getProjectFinalVideo,
  getProjectMusicTrack,
  getProjectSceneMedia,
  getProjectVoiceover,
  getStitchTimeline,
  saveBeatImage,
  saveProjectFinalVideo,
  saveProjectMusicTrack,
  saveProjectVoiceover,
  saveStitchSceneMedia,
  saveStitchTimeline,
  subscribeMediaUpdates,
  type StoredStitchSceneEntry,
} from '../../packages/database/mediaStore.ts';
import { extractSpokenTtsScript } from '../../packages/domains/ttsSanitizer.ts';
import type {
  VideoProjectRecord,
  VideoPromptVersionRecord,
  VideoShotRecord,
} from '../../packages/shared/types.ts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Textarea,
} from '../../packages/ui/components.tsx';
import {
  DEFAULT_CAPTION_STYLE,
  buildSrt,
  buildVtt,
  createSceneId,
  dataUrlToBlobUrl,
  downloadTextFile,
  drawCoverMedia,
  drawPlaceholderCard,
  drawWrappedCaption,
  fileExtensionForMime,
  formatTimecode,
  getCanvasDimensions,
  getKenBurnsTransform,
  getSceneAtTime,
  getTotalDuration,
  pickSupportedRecorderMimeType,
  probeAudioDuration,
  probeVideoDuration,
  type CaptionBackdrop,
  type CaptionPosition,
  type CaptionSize,
  type CaptionStyle,
  type KenBurnsMode,
  type SceneTransition,
  type StitchScene,
} from './stitcherUtils.ts';

interface ElevenLabsVoiceOption {
  voiceId: string;
  name: string;
  category?: string;
}

interface AudioTrackState {
  url: string | null;
  fileName: string;
  durationSeconds: number;
  volume: number;
}

const FADE_DURATION = 0.6;

function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read uploaded file.'));
    reader.readAsDataURL(blob);
  });
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 15_000);
}

function makeExportFileName(title: string, ext: 'mp4' | 'webm'): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'stitched-video';
  return `${slug}.${ext}`;
}

function formatFileSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb < 0.1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb.toFixed(1)} MB`;
}

export function StitcherTab({
  project,
  shots,
  prompts,
}: {
  project: VideoProjectRecord;
  shots: VideoShotRecord[];
  prompts: VideoPromptVersionRecord[];
}) {
  const dims = React.useMemo(
    () => getCanvasDimensions(project.aspectRatio),
    [project.aspectRatio]
  );

  const sortedShots = React.useMemo(
    () => [...shots].sort((a, b) => a.beatNumber - b.beatNumber),
    [shots]
  );

  const buildScenesFromShots = React.useCallback(
    (existing: StitchScene[] = []): StitchScene[] => {
      const existingByShotId = new Map<string, StitchScene>();
      for (const s of existing) {
        if (s.shotId) existingByShotId.set(s.shotId, s);
      }
      return sortedShots.map((shot, idx) => {
        const prev = existingByShotId.get(shot.id);
        const approvedPrompt =
          prompts.find((p) => p.shotId === shot.id && p.isApproved)?.fullPrompt ||
          prompts.find((p) => p.shotId === shot.id)?.fullPrompt ||
          shot.shotDescription;
        if (prev) {
          return {
            ...prev,
            label: `Beat ${shot.beatNumber}`,
            promptHint: approvedPrompt,
          };
        }
        return {
          id: createSceneId(),
          shotId: shot.id,
          label: `Beat ${shot.beatNumber}`,
          mediaType: 'empty',
          durationSeconds: Math.max(2, Number(shot.durationSeconds) || 5),
          caption: shot.scriptExcerpt || shot.visualGoal || '',
          kenBurns: idx % 2 === 0 ? 'zoom-in' : 'pan-right',
          transition: idx === 0 ? 'cut' : 'fade',
          promptHint: approvedPrompt,
        };
      });
    },
    [sortedShots, prompts]
  );

  const [scenes, setScenes] = React.useState<StitchScene[]>(() => buildScenesFromShots([]));
  const [captionStyle, setCaptionStyle] = React.useState<CaptionStyle>(DEFAULT_CAPTION_STYLE);
  const [controlsTab, setControlsTab] = React.useState<'audio' | 'captions'>('audio');

  // Audio tracks
  const [musicTrack, setMusicTrack] = React.useState<AudioTrackState>({
    url: null,
    fileName: '',
    durationSeconds: 0,
    volume: 0.25,
  });
  const [musicLoop, setMusicLoop] = React.useState(true);
  const [musicFadeOut, setMusicFadeOut] = React.useState(true);
  const [musicAutoDuck, setMusicAutoDuck] = React.useState(true);

  const [voiceTrack, setVoiceTrack] = React.useState<AudioTrackState>({
    url: null,
    fileName: '',
    durationSeconds: 0,
    volume: 1.0,
  });
  const [clipAudioVolume, setClipAudioVolume] = React.useState(0.8);

  // ElevenLabs voiceover generator
  const [voices, setVoices] = React.useState<ElevenLabsVoiceOption[]>([]);
  const [voicesLoaded, setVoicesLoaded] = React.useState(false);
  const [selectedVoiceId, setSelectedVoiceId] = React.useState('');
  const [voScript, setVoScript] = React.useState(project.scriptText || '');
  const [voBusy, setVoBusy] = React.useState(false);
  const [voError, setVoError] = React.useState<string | null>(null);
  const [voNotice, setVoNotice] = React.useState<string | null>(null);

  // Playback state
  const [currentTime, setCurrentTime] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);

  // Export state
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const [exportError, setExportError] = React.useState<string | null>(null);
  const [exportNotice, setExportNotice] = React.useState<string | null>(null);
  const [exportedVideoUrl, setExportedVideoUrl] = React.useState<string | null>(null);
  const [exportedVideoBlob, setExportedVideoBlob] = React.useState<Blob | null>(null);
  const [exportedExt, setExportedExt] = React.useState<'mp4' | 'webm'>('webm');
  const [exportedFileName, setExportedFileName] = React.useState<string>('');

  // UI feedback
  const [copiedSceneId, setCopiedSceneId] = React.useState<string | null>(null);
  const [dragOverSceneId, setDragOverSceneId] = React.useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = React.useState<string | null>(null);
  const hydratedRef = React.useRef(false);

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const bulkInputRef = React.useRef<HTMLInputElement | null>(null);
  const musicInputRef = React.useRef<HTMLInputElement | null>(null);
  const voiceInputRef = React.useRef<HTMLInputElement | null>(null);

  // Media caches & playback refs
  const ownedBlobUrlsRef = React.useRef<Set<string>>(new Set());
  const imageCacheRef = React.useRef<Map<string, HTMLImageElement>>(new Map());
  const videoCacheRef = React.useRef<Map<string, HTMLVideoElement>>(new Map());
  const musicAudioRef = React.useRef<HTMLAudioElement | null>(null);
  const voiceAudioRef = React.useRef<HTMLAudioElement | null>(null);

  // Web Audio graph for clean preview & MediaRecorder export mixing
  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const elementSourceCacheRef = React.useRef<WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>>(
    new WeakMap()
  );
  const exportDestRef = React.useRef<MediaStreamAudioDestinationNode | null>(null);
  const musicGainRef = React.useRef<GainNode | null>(null);
  const voiceGainRef = React.useRef<GainNode | null>(null);
  const clipGainMapRef = React.useRef<WeakMap<HTMLVideoElement, GainNode>>(new WeakMap());

  // Animation / export loop control
  const rafRef = React.useRef<number | null>(null);
  // Export has its own frame handle so stopping the preview can't cancel a render.
  const exportRafRef = React.useRef<number | null>(null);
  const lastTickRef = React.useRef<number>(0);
  const timeRef = React.useRef<number>(0);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const cancelExportRef = React.useRef<boolean>(false);

  // Latest state refs for rAF render loop
  const scenesRef = React.useRef(scenes);
  const captionStyleRef = React.useRef(captionStyle);
  const musicTrackRef = React.useRef(musicTrack);
  const musicLoopRef = React.useRef(musicLoop);
  const musicFadeOutRef = React.useRef(musicFadeOut);
  const musicAutoDuckRef = React.useRef(musicAutoDuck);
  const voiceTrackRef = React.useRef(voiceTrack);
  const clipAudioVolumeRef = React.useRef(clipAudioVolume);
  const isExportingRef = React.useRef(isExporting);

  scenesRef.current = scenes;
  captionStyleRef.current = captionStyle;
  musicTrackRef.current = musicTrack;
  musicLoopRef.current = musicLoop;
  musicFadeOutRef.current = musicFadeOut;
  musicAutoDuckRef.current = musicAutoDuck;
  voiceTrackRef.current = voiceTrack;
  clipAudioVolumeRef.current = clipAudioVolume;
  isExportingRef.current = isExporting;

  const totalDuration = React.useMemo(() => getTotalDuration(scenes), [scenes]);
  const totalDurationRef = React.useRef(totalDuration);
  totalDurationRef.current = totalDuration;

  const recorderMime = React.useMemo(() => pickSupportedRecorderMimeType(), []);
  const outputExt = React.useMemo(() => fileExtensionForMime(recorderMime), [recorderMime]);

  const activeInfo = React.useMemo(
    () => getSceneAtTime(scenes, currentTime),
    [scenes, currentTime]
  );

  // Sync voiceover draft script when project changes
  React.useEffect(() => {
    setVoScript(project.scriptText || '');
  }, [project.id, project.scriptText]);

  // Helper to track & safely revoke blob URLs
  const registerBlobUrl = React.useCallback((url: string) => {
    ownedBlobUrlsRef.current.add(url);
    return url;
  }, []);

  // Auto-load saved timeline, uploaded scene media, beat images, voiceover, music, and final rendered video
  const appliedVaultImagesRef = React.useRef<Set<string>>(new Set());
  const appliedVaultVoiceRef = React.useRef<string | null>(null);
  const sortedShotsRef = React.useRef(sortedShots);
  const promptsRef = React.useRef(prompts);
  sortedShotsRef.current = sortedShots;
  promptsRef.current = prompts;

  React.useEffect(() => {
    appliedVaultImagesRef.current.clear();
    appliedVaultVoiceRef.current = null;
    hydratedRef.current = false;
  }, [project.id]);

  // Initial full hydration from IndexedDB
  React.useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      const [timeline, sceneMediaMap, imgs, voice, music, finalVid] = await Promise.all([
        getStitchTimeline(project.id),
        getProjectSceneMedia(project.id),
        getProjectBeatImages(project.id),
        getProjectVoiceover(project.id),
        getProjectMusicTrack(project.id),
        getProjectFinalVideo(project.id),
      ]);
      if (cancelled) return;

      const currentShots = sortedShotsRef.current;
      const currentPrompts = promptsRef.current;
      const promptHintForShot = (shotId: string, fallback: string) =>
        currentPrompts.find((p) => p.shotId === shotId && p.isApproved)?.fullPrompt ||
        currentPrompts.find((p) => p.shotId === shotId)?.fullPrompt ||
        fallback;

      let loadedMedia = 0;

      if (timeline && Array.isArray(timeline.scenes) && timeline.scenes.length > 0) {
        const restored: StitchScene[] = timeline.scenes.map((entry) => {
          const savedBlob = entry.mediaBlobKey ? sceneMediaMap[entry.mediaBlobKey] : undefined;
          const storedImg = entry.shotId ? imgs[entry.shotId] : undefined;
          if (savedBlob) {
            loadedMedia += 1;
            const isVideo = savedBlob.mimeType.startsWith('video/') || entry.mediaType === 'video';
            return {
              ...entry,
              mediaType: isVideo ? 'video' : 'image',
              mediaUrl: registerBlobUrl(URL.createObjectURL(savedBlob.blob)),
              fileName: entry.fileName || savedBlob.fileName,
            };
          }
          if (storedImg) {
            appliedVaultImagesRef.current.add(`${storedImg.shotId}:${storedImg.createdAt}`);
            loadedMedia += 1;
            const isVideo = storedImg.dataUrl.endsWith('.mp4') || storedImg.mimeType === 'video/mp4';
            const mediaUrl =
              storedImg.dataUrl.startsWith('/media/') || storedImg.dataUrl.startsWith('http')
                ? storedImg.dataUrl
                : registerBlobUrl(dataUrlToBlobUrl(storedImg.dataUrl));
            return {
              ...entry,
              mediaType: isVideo ? 'video' : 'image',
              mediaUrl,
              fileName: entry.fileName || `Beat-${entry.label.replace(/\s+/g, '-')}.${isVideo ? 'mp4' : 'png'}`,
            };
          }
          return {
            ...entry,
            mediaType: 'empty',
            mediaUrl: undefined,
            mediaBlobKey: undefined,
          };
        });

        // Merge any new shots added after the timeline was last saved
        const seenShotIds = new Set(restored.map((s) => s.shotId).filter(Boolean));
        currentShots.forEach((shot, idx) => {
          if (seenShotIds.has(shot.id)) return;
          const storedImg = imgs[shot.id];
          let mediaType: StitchScene['mediaType'] = 'empty';
          let mediaUrl: string | undefined;
          let fileName: string | undefined;
          if (storedImg) {
            appliedVaultImagesRef.current.add(`${storedImg.shotId}:${storedImg.createdAt}`);
            const isVideo = storedImg.dataUrl.endsWith('.mp4') || storedImg.mimeType === 'video/mp4';
            mediaType = isVideo ? 'video' : 'image';
            mediaUrl =
              storedImg.dataUrl.startsWith('/media/') || storedImg.dataUrl.startsWith('http')
                ? storedImg.dataUrl
                : registerBlobUrl(dataUrlToBlobUrl(storedImg.dataUrl));
            fileName = `Beat-${shot.beatNumber}.${isVideo ? 'mp4' : 'png'}`;
            loadedMedia += 1;
          }
          restored.push({
            id: createSceneId(),
            shotId: shot.id,
            label: `Beat ${shot.beatNumber}`,
            mediaType,
            mediaUrl,
            fileName,
            durationSeconds: Math.max(2, Number(shot.durationSeconds) || 5),
            caption: shot.scriptExcerpt || shot.visualGoal || '',
            kenBurns: idx % 2 === 0 ? 'zoom-in' : 'pan-right',
            transition: idx === 0 ? 'cut' : 'fade',
            promptHint: promptHintForShot(shot.id, shot.shotDescription),
          });
        });

        setScenes(restored);
      } else if (currentShots.length > 0 || Object.keys(imgs).length > 0) {
        const built = currentShots.map((shot, idx) => {
          const storedImg = imgs[shot.id];
          let mediaType: StitchScene['mediaType'] = 'empty';
          let mediaUrl: string | undefined;
          let fileName: string | undefined;
          if (storedImg) {
            appliedVaultImagesRef.current.add(`${storedImg.shotId}:${storedImg.createdAt}`);
            const isVideo = storedImg.dataUrl.endsWith('.mp4') || storedImg.mimeType === 'video/mp4';
            mediaType = isVideo ? 'video' : 'image';
            mediaUrl =
              storedImg.dataUrl.startsWith('/media/') || storedImg.dataUrl.startsWith('http')
                ? storedImg.dataUrl
                : registerBlobUrl(dataUrlToBlobUrl(storedImg.dataUrl));
            fileName = `Beat-${shot.beatNumber}.${isVideo ? 'mp4' : 'png'}`;
            loadedMedia += 1;
          }
          return {
            id: createSceneId(),
            shotId: shot.id,
            label: `Beat ${shot.beatNumber}`,
            mediaType,
            mediaUrl,
            fileName,
            durationSeconds: Math.max(2, Number(shot.durationSeconds) || 5),
            caption: shot.scriptExcerpt || shot.visualGoal || '',
            kenBurns: (idx % 2 === 0 ? 'zoom-in' : 'pan-right') as KenBurnsMode,
            transition: (idx === 0 ? 'cut' : 'fade') as SceneTransition,
            promptHint: promptHintForShot(shot.id, shot.shotDescription),
          };
        });
        setScenes(built);
      }

      if (voice) {
        const voiceKey = `${voice.videoProjectId}:${voice.createdAt}`;
        if (appliedVaultVoiceRef.current !== voiceKey && !voiceTrackRef.current.url) {
          appliedVaultVoiceRef.current = voiceKey;
          const voiceBlobUrl = registerBlobUrl(dataUrlToBlobUrl(voice.dataUrl));
          const duration = await probeAudioDuration(voiceBlobUrl).catch(() => 0);
          if (!cancelled) {
            setVoiceTrack({
              url: voiceBlobUrl,
              fileName: voice.voice || 'Saved Voiceover',
              durationSeconds: duration,
              volume: 1.0,
            });
            setVoNotice('Saved voiceover restored onto the timeline.');
          }
        }
      }

      if (music && !musicTrackRef.current.url) {
        const musicUrl = registerBlobUrl(URL.createObjectURL(music.blob));
        if (!cancelled) {
          setMusicTrack({
            url: musicUrl,
            fileName: music.fileName,
            durationSeconds: music.durationSeconds,
            volume: 0.25,
          });
        }
      }

      if (finalVid && finalVid.blob && finalVid.blob.size > 0) {
        const url = registerBlobUrl(URL.createObjectURL(finalVid.blob));
        if (!cancelled) {
          setExportedVideoBlob(finalVid.blob);
          setExportedVideoUrl((prev) => {
            if (prev) revokeBlobUrl(prev);
            return url;
          });
          setExportedExt(finalVid.ext);
          setExportedFileName(finalVid.fileName || makeExportFileName(project.title, finalVid.ext));
          setExportNotice(
            `Restored your last rendered video (${finalVid.fileName || `video.${finalVid.ext}`}, ${formatFileSizeMb(finalVid.blob.size)}).`
          );
        }
      }

      hydratedRef.current = true;

      if (loadedMedia > 0 && !cancelled) {
        setUploadNotice(
          `Restored ${loadedMedia} saved scene visual${loadedMedia === 1 ? '' : 's'} onto the timeline.`
        );
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, registerBlobUrl]);

  // Keep timeline in sync when Firestore shots arrive after mount (before user edits)
  React.useEffect(() => {
    if (!hydratedRef.current) return;
    if (sortedShots.length === 0) return;
    setScenes((prev) => {
      if (prev.length === 0) {
        return buildScenesFromShots([]);
      }
      const existingShotIds = new Set(prev.map((s) => s.shotId).filter(Boolean));
      const missing = sortedShots.filter((s) => !existingShotIds.has(s.id));
      if (missing.length === 0) return prev;
      const additions: StitchScene[] = missing.map((shot, idx) => ({
        id: createSceneId(),
        shotId: shot.id,
        label: `Beat ${shot.beatNumber}`,
        mediaType: 'empty',
        durationSeconds: Math.max(2, Number(shot.durationSeconds) || 5),
        caption: shot.scriptExcerpt || shot.visualGoal || '',
        kenBurns: idx % 2 === 0 ? 'zoom-in' : 'pan-right',
        transition: prev.length === 0 && idx === 0 ? 'cut' : 'fade',
        promptHint:
          prompts.find((p) => p.shotId === shot.id && p.isApproved)?.fullPrompt ||
          prompts.find((p) => p.shotId === shot.id)?.fullPrompt ||
          shot.shotDescription,
      }));
      return [...prev, ...additions];
    });
  }, [sortedShots, prompts, buildScenesFromShots]);

  // React to live beat image / voiceover updates from other tabs (e.g. 2. Scenes & Visuals)
  React.useEffect(() => {
    let cancelled = false;
    const syncVaultMedia = async () => {
      const [imgs, voice] = await Promise.all([
        getProjectBeatImages(project.id),
        getProjectVoiceover(project.id),
      ]);
      if (cancelled) return;

      let loadedImages = 0;
      if (Object.keys(imgs).length > 0) {
        setScenes((prev) =>
          prev.map((scene) => {
            if (!scene.shotId) return scene;
            if (scene.mediaType !== 'empty') return scene;
            const stored = imgs[scene.shotId];
            if (!stored) return scene;
            const cacheKey = `${stored.shotId}:${stored.createdAt}`;
            if (appliedVaultImagesRef.current.has(cacheKey)) return scene;
            appliedVaultImagesRef.current.add(cacheKey);
            const isVideo = stored.dataUrl.endsWith('.mp4') || stored.mimeType === 'video/mp4';
            const mediaUrl =
              stored.dataUrl.startsWith('/media/') || stored.dataUrl.startsWith('http')
                ? stored.dataUrl
                : registerBlobUrl(dataUrlToBlobUrl(stored.dataUrl));
            loadedImages += 1;
            return {
              ...scene,
              mediaType: isVideo ? 'video' : 'image',
              mediaUrl,
              fileName: `Beat-${scene.label.replace(/\s+/g, '-')}.${isVideo ? 'mp4' : 'png'}`,
            };
          })
        );
      }

      if (voice) {
        const voiceKey = `${voice.videoProjectId}:${voice.createdAt}`;
        if (appliedVaultVoiceRef.current !== voiceKey && !voiceTrackRef.current.url) {
          appliedVaultVoiceRef.current = voiceKey;
          const voiceBlobUrl = registerBlobUrl(dataUrlToBlobUrl(voice.dataUrl));
          const duration = await probeAudioDuration(voiceBlobUrl).catch(() => 0);
          if (!cancelled) {
            setVoiceTrack({
              url: voiceBlobUrl,
              fileName: voice.voice || 'Saved Voiceover',
              durationSeconds: duration,
              volume: 1.0,
            });
            setVoNotice('Voiceover loaded automatically.');
          }
        }
      }

      if (loadedImages > 0 && !cancelled) {
        setUploadNotice(
          `Loaded ${loadedImages} scene visual${loadedImages === 1 ? '' : 's'} onto the timeline.`
        );
      }
    };

    const unsub = subscribeMediaUpdates(() => {
      void syncVaultMedia();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [project.id, registerBlobUrl]);

  // Persist stitcher timeline structure & metadata whenever scenes change (after initial hydration)
  React.useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = window.setTimeout(() => {
      const entries: StoredStitchSceneEntry[] = scenes.map((s) => ({
        id: s.id,
        shotId: s.shotId,
        label: s.label,
        mediaType: s.mediaType,
        mediaBlobKey: s.mediaBlobKey,
        fileName: s.fileName,
        durationSeconds: s.durationSeconds,
        mediaDurationSeconds: s.mediaDurationSeconds,
        caption: s.caption,
        kenBurns: s.kenBurns,
        transition: s.transition,
        promptHint: s.promptHint,
      }));
      void saveStitchTimeline(project.id, entries);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [project.id, scenes]);

  const revokeBlobUrl = React.useCallback((url?: string | null) => {
    if (!url || !url.startsWith('blob:')) return;
    if (ownedBlobUrlsRef.current.has(url)) {
      ownedBlobUrlsRef.current.delete(url);
      URL.revokeObjectURL(url);
    }
    imageCacheRef.current.delete(url);
    const v = videoCacheRef.current.get(url);
    if (v) {
      v.pause();
      v.removeAttribute('src');
      v.load();
      videoCacheRef.current.delete(url);
    }
  }, []);

  // Cleanup all blob URLs and AudioContext on unmount
  React.useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (exportRafRef.current !== null) cancelAnimationFrame(exportRafRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          cancelExportRef.current = true;
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      for (const vid of videoCacheRef.current.values()) {
        vid.pause();
        vid.removeAttribute('src');
      }
      videoCacheRef.current.clear();
      imageCacheRef.current.clear();
      for (const url of ownedBlobUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      ownedBlobUrlsRef.current.clear();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Load media element into cache
  const ensureImageLoaded = React.useCallback((url: string): HTMLImageElement => {
    let img = imageCacheRef.current.get(url);
    if (!img) {
      img = new Image();
      img.src = url;
      imageCacheRef.current.set(url, img);
    }
    return img;
  }, []);

  const ensureVideoLoaded = React.useCallback((url: string): HTMLVideoElement => {
    let vid = videoCacheRef.current.get(url);
    if (!vid) {
      vid = document.createElement('video');
      vid.src = url;
      vid.preload = 'auto';
      vid.playsInline = true;
      vid.muted = false;
      vid.crossOrigin = 'anonymous';
      videoCacheRef.current.set(url, vid);
    }
    return vid;
  }, []);

  // Ensure scene elements exist whenever scenes change
  React.useEffect(() => {
    for (const s of scenes) {
      if (!s.mediaUrl) continue;
      if (s.mediaType === 'image') ensureImageLoaded(s.mediaUrl);
      if (s.mediaType === 'video') ensureVideoLoaded(s.mediaUrl);
    }
  }, [scenes, ensureImageLoaded, ensureVideoLoaded]);

  // Helper to get or initialize audio mixer nodes
  const ensureAudioGraph = React.useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;

    const connectElement = (el: HTMLMediaElement, gainNode: GainNode) => {
      let src = elementSourceCacheRef.current.get(el);
      if (!src) {
        src = ctx.createMediaElementSource(el);
        elementSourceCacheRef.current.set(el, src);
        src.connect(gainNode);
      }
      return src;
    };

    if (musicAudioRef.current) {
      if (!musicGainRef.current) {
        const g = ctx.createGain();
        g.connect(ctx.destination);
        musicGainRef.current = g;
      }
      connectElement(musicAudioRef.current, musicGainRef.current);
    }

    if (voiceAudioRef.current) {
      if (!voiceGainRef.current) {
        const g = ctx.createGain();
        g.connect(ctx.destination);
        voiceGainRef.current = g;
      }
      connectElement(voiceAudioRef.current, voiceGainRef.current);
    }

    for (const vid of videoCacheRef.current.values()) {
      let g = clipGainMapRef.current.get(vid);
      if (!g) {
        g = ctx.createGain();
        g.connect(ctx.destination);
        clipGainMapRef.current.set(vid, g);
      }
      connectElement(vid, g);
    }

    return ctx;
  }, []);

  // Draw one frame at timeline time t
  const renderFrame = React.useCallback(
    (t: number, syncMedia: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const list = scenesRef.current;
      const total = Math.max(0.5, totalDurationRef.current);

      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, W, H);

      const current = getSceneAtTime(list, t);
      if (!current) {
        drawPlaceholderCard(
          ctx,
          W,
          H,
          'Your Stitcher Timeline is Empty',
          'Click "Load Shot Deck" or "Add Clips / Images" to start.'
        );
        return;
      }

      const drawSceneVisual = (
        scene: StitchScene,
        localTime: number,
        sceneDuration: number,
        alpha: number
      ) => {
        if (scene.mediaType === 'image' && scene.mediaUrl) {
          const img = ensureImageLoaded(scene.mediaUrl);
          if (img.complete && img.naturalWidth > 0) {
            const kb = getKenBurnsTransform(
              scene.kenBurns,
              sceneDuration > 0 ? localTime / sceneDuration : 0
            );
            drawCoverMedia(
              ctx,
              img,
              img.naturalWidth,
              img.naturalHeight,
              W,
              H,
              kb.scale,
              kb.panX,
              kb.panY,
              alpha
            );
            return;
          }
        } else if (scene.mediaType === 'video' && scene.mediaUrl) {
          const vid = ensureVideoLoaded(scene.mediaUrl);
          if (syncMedia) {
            const target = Math.max(
              0,
              Math.min(
                Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration - 0.05 : localTime,
                localTime
              )
            );
            if (Math.abs(vid.currentTime - target) > 0.25) {
              try {
                vid.currentTime = target;
              } catch {
                // ignore seek while loading
              }
            }
            if (isPlaying || isExportingRef.current) {
              if (vid.paused) {
                void vid.play().catch(() => {});
              }
            }
          }
          if (vid.readyState >= 2 && vid.videoWidth > 0) {
            drawCoverMedia(ctx, vid, vid.videoWidth, vid.videoHeight, W, H, 1, 0, 0, alpha);
            return;
          }
        }

        // Empty or still-loading slot placeholder
        ctx.save();
        ctx.globalAlpha = alpha;
        drawPlaceholderCard(
          ctx,
          W,
          H,
          scene.label,
          scene.mediaType === 'empty'
            ? 'Drop a video clip or image onto this beat'
            : 'Loading media...'
        );
        ctx.restore();
      };

      // Crossfade from previous scene at the start of the current scene
      const canFade =
        current.index > 0 &&
        current.scene.transition === 'fade' &&
        current.localTime < FADE_DURATION;

      if (canFade) {
        const prev = list[current.index - 1];
        const prevDur = Math.max(0.5, Number(prev.durationSeconds) || 0);
        const fadeRatio = Math.max(0, Math.min(1, current.localTime / FADE_DURATION));
        drawSceneVisual(prev, Math.max(0, prevDur - 0.05), prevDur, 1);
        drawSceneVisual(current.scene, current.localTime, current.sceneDuration, fadeRatio);
      } else {
        drawSceneVisual(current.scene, current.localTime, current.sceneDuration, 1);
      }

      // Update clip audio volumes & pause non-active videos during playback
      if (syncMedia) {
        const activeUrl =
          current.scene.mediaType === 'video' ? current.scene.mediaUrl : undefined;
        for (const [url, vid] of videoCacheRef.current.entries()) {
          const isCurrent = url === activeUrl;
          const gainNode = clipGainMapRef.current.get(vid);
          const vol = isCurrent ? clipAudioVolumeRef.current : 0;
          if (gainNode) {
            gainNode.gain.value = vol;
          } else {
            vid.volume = vol;
          }
          if (!isCurrent && !vid.paused) {
            vid.pause();
          }
        }

        // Background music fade-out, auto-duck under voiceover & volume
        if (musicAudioRef.current && musicTrackRef.current.url) {
          musicAudioRef.current.loop = musicLoopRef.current;
          let vol = musicTrackRef.current.volume;
          const voiceActive =
            Boolean(voiceTrackRef.current.url) &&
            (voiceTrackRef.current.durationSeconds <= 0 ||
              t < voiceTrackRef.current.durationSeconds);
          if (musicAutoDuckRef.current && voiceActive) {
            vol *= 0.35;
          }
          if (musicFadeOutRef.current && total > 2.5 && t > total - 2.0) {
            vol *= Math.max(0, (total - t) / 2.0);
          }
          if (musicGainRef.current) {
            musicGainRef.current.gain.value = vol;
          } else {
            musicAudioRef.current.volume = vol;
          }
        }

        // Voiceover volume
        if (voiceAudioRef.current && voiceTrackRef.current.url) {
          if (voiceGainRef.current) {
            voiceGainRef.current.gain.value = voiceTrackRef.current.volume;
          } else {
            voiceAudioRef.current.volume = voiceTrackRef.current.volume;
          }
        }
      }

      // Burned-in caption
      drawWrappedCaption(ctx, current.scene.caption, W, H, captionStyleRef.current);
    },
    [ensureImageLoaded, ensureVideoLoaded, isPlaying]
  );

  // Re-render current frame whenever state updates while paused
  React.useEffect(() => {
    if (!isPlaying && !isExporting) {
      renderFrame(timeRef.current, false);
    }
  }, [scenes, captionStyle, dims, isPlaying, isExporting, renderFrame]);

  // Also paint once an image finishes loading
  React.useEffect(() => {
    const timers: number[] = [];
    for (const s of scenes) {
      if (s.mediaType === 'image' && s.mediaUrl) {
        const img = ensureImageLoaded(s.mediaUrl);
        if (!img.complete) {
          img.onload = () => {
            if (!isPlaying && !isExporting) renderFrame(timeRef.current, false);
          };
        }
      } else if (s.mediaType === 'video' && s.mediaUrl) {
        const vid = ensureVideoLoaded(s.mediaUrl);
        if (vid.readyState < 2) {
          const onLoaded = () => {
            if (!isPlaying && !isExporting) renderFrame(timeRef.current, false);
          };
          vid.addEventListener('loadeddata', onLoaded, { once: true });
          timers.push(
            window.setTimeout(() => {
              vid.removeEventListener('loadeddata', onLoaded);
            }, 8000)
          );
        }
      }
    }
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [scenes, ensureImageLoaded, ensureVideoLoaded, isPlaying, isExporting, renderFrame]);

  const pauseAllMedia = React.useCallback(() => {
    for (const vid of videoCacheRef.current.values()) {
      vid.pause();
    }
    musicAudioRef.current?.pause();
    voiceAudioRef.current?.pause();
  }, []);

  const syncAudioStart = React.useCallback((startAt: number) => {
    if (musicAudioRef.current && musicTrackRef.current.url) {
      const mDur = musicTrackRef.current.durationSeconds || musicAudioRef.current.duration || 0;
      musicAudioRef.current.loop = musicLoopRef.current;
      try {
        if (mDur > 0) {
          musicAudioRef.current.currentTime = musicLoopRef.current
            ? startAt % mDur
            : Math.min(startAt, mDur);
        } else {
          musicAudioRef.current.currentTime = 0;
        }
      } catch {
        // ignore
      }
      if (musicLoopRef.current || !mDur || startAt < mDur) {
        void musicAudioRef.current.play().catch(() => {});
      }
    }

    if (voiceAudioRef.current && voiceTrackRef.current.url) {
      const vDur = voiceTrackRef.current.durationSeconds || voiceAudioRef.current.duration || 0;
      if (!vDur || startAt < vDur) {
        try {
          voiceAudioRef.current.currentTime = Math.max(0, startAt);
        } catch {
          // ignore
        }
        void voiceAudioRef.current.play().catch(() => {});
      }
    }
  }, []);

  // Playback loop
  React.useEffect(() => {
    if (!isPlaying || isExporting) return;

    const ctx = audioCtxRef.current;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    lastTickRef.current = performance.now();
    syncAudioStart(timeRef.current);

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;
      const next = timeRef.current + dt;
      const total = totalDurationRef.current;

      if (next >= total) {
        timeRef.current = total;
        setCurrentTime(total);
        renderFrame(total, true);
        pauseAllMedia();
        setIsPlaying(false);
        return;
      }

      timeRef.current = next;
      setCurrentTime(next);
      renderFrame(next, true);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      pauseAllMedia();
    };
  }, [isPlaying, isExporting, renderFrame, pauseAllMedia, syncAudioStart]);

  const handleTogglePlay = () => {
    if (scenes.length === 0 || isExporting) return;
    if (!isPlaying && timeRef.current >= totalDuration - 0.05) {
      timeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleRestart = () => {
    if (isExporting) return;
    pauseAllMedia();
    setIsPlaying(false);
    timeRef.current = 0;
    setCurrentTime(0);
    renderFrame(0, false);
  };

  const handleScrub = (val: number) => {
    if (isExporting) return;
    const clamped = Math.max(0, Math.min(totalDuration, val));
    timeRef.current = clamped;
    setCurrentTime(clamped);
    if (isPlaying) {
      syncAudioStart(clamped);
    }
    // Seek active video immediately for crisp preview
    const info = getSceneAtTime(scenesRef.current, clamped);
    if (info?.scene.mediaType === 'video' && info.scene.mediaUrl) {
      const vid = ensureVideoLoaded(info.scene.mediaUrl);
      try {
        vid.currentTime = Math.max(0, info.localTime);
      } catch {
        // ignore
      }
    }
    renderFrame(clamped, false);
  };

  // Export real video via Canvas captureStream + Web Audio MediaRecorder
  const startExport = async () => {
    if (scenes.length === 0 || !canvasRef.current || isExporting) return;
    if (typeof MediaRecorder === 'undefined' || !canvasRef.current.captureStream) {
      setExportError(
        'Your browser does not support in-browser video recording (MediaRecorder). Try Chrome, Edge, or Firefox.'
      );
      return;
    }

    setExportError(null);
    setExportNotice(null);
    setIsPlaying(false);
    pauseAllMedia();
    cancelExportRef.current = false;
    isExportingRef.current = true;
    setIsExporting(true);
    setExportProgress(0);
    const activeProjectId = project.id;
    const activeProjectTitle = project.title;
    const activeTotalDuration = Math.max(0.5, totalDurationRef.current);

    // Ensure all videos and audio are ready
    const canvas = canvasRef.current;
    const videoStream = canvas.captureStream(30);
    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

    const hasAudio =
      Boolean(musicTrack.url) ||
      Boolean(voiceTrack.url) ||
      scenes.some((s) => s.mediaType === 'video' && clipAudioVolume > 0);

    let audioCtx: AudioContext | null = null;
    let exportDest: MediaStreamAudioDestinationNode | null = null;

    if (hasAudio) {
      try {
        audioCtx = ensureAudioGraph();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        exportDest = audioCtx.createMediaStreamDestination();
        exportDestRef.current = exportDest;

        // Route all active gain nodes into the MediaRecorder destination
        if (musicGainRef.current) {
          musicGainRef.current.connect(exportDest);
        }
        if (voiceGainRef.current) {
          voiceGainRef.current.connect(exportDest);
        }
        for (const vid of videoCacheRef.current.values()) {
          const g = clipGainMapRef.current.get(vid);
          if (g) g.connect(exportDest);
        }
        combinedTracks.push(...exportDest.stream.getAudioTracks());
      } catch (err) {
        console.warn('Audio capture unavailable, exporting video without mixed audio:', err);
      }
    }

    const mixedStream = new MediaStream(combinedTracks);
    const mime = pickSupportedRecorderMimeType();
    const ext = fileExtensionForMime(mime);
    const chunks: BlobPart[] = [];

    let recorder: MediaRecorder;
    try {
      recorder = mime
        ? new MediaRecorder(mixedStream, { mimeType: mime, videoBitsPerSecond: 4_000_000 })
        : new MediaRecorder(mixedStream);
    } catch {
      recorder = new MediaRecorder(mixedStream);
    }
    recorderRef.current = recorder;

    const cleanupAudioRouting = () => {
      if (exportDest) {
        try {
          musicGainRef.current?.disconnect(exportDest);
        } catch {
          // ignore
        }
        try {
          voiceGainRef.current?.disconnect(exportDest);
        } catch {
          // ignore
        }
        for (const vid of videoCacheRef.current.values()) {
          try {
            clipGainMapRef.current.get(vid)?.disconnect(exportDest);
          } catch {
            // ignore
          }
        }
        exportDestRef.current = null;
      }
      videoStream.getTracks().forEach((t) => t.stop());
    };

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onerror = () => {
      cleanupAudioRouting();
      pauseAllMedia();
      isExportingRef.current = false;
      setIsExporting(false);
      setExportError('Video export failed during recording. Please try again.');
    };

    recorder.onstop = () => {
      cleanupAudioRouting();
      pauseAllMedia();
      isExportingRef.current = false;
      setIsExporting(false);
      if (cancelExportRef.current) {
        setExportProgress(0);
        return;
      }
      const finalMime = recorder.mimeType || mime || `video/${ext}`;
      const finalExt = fileExtensionForMime(finalMime);
      const blob = new Blob(chunks, { type: finalMime });
      if (blob.size === 0) {
        setExportProgress(0);
        setExportError(
          'The browser produced an empty video file. Keep this tab active while rendering and try again (Chrome or Edge recommended).'
        );
        return;
      }
      const fileName = makeExportFileName(activeProjectTitle, finalExt);
      const url = registerBlobUrl(URL.createObjectURL(blob));
      setExportedVideoBlob(blob);
      setExportedVideoUrl((prev) => {
        if (prev) revokeBlobUrl(prev);
        return url;
      });
      setExportedExt(finalExt);
      setExportedFileName(fileName);
      setExportProgress(100);

      // Persist rendered final video in IndexedDB so it survives tab switches & page reloads
      void saveProjectFinalVideo(activeProjectId, {
        blob,
        mimeType: finalMime,
        ext: finalExt,
        fileName,
        durationSeconds: activeTotalDuration,
        createdAt: Date.now(),
      });

      // Actually trigger browser file download (previously missing!)
      try {
        triggerBlobDownload(blob, fileName);
        setExportNotice(
          `Rendered & started download: ${fileName} (${formatFileSizeMb(blob.size)}). Saved in this browser too — if your browser blocked automatic download, click Download Video below.`
        );
      } catch {
        setExportNotice(
          `Rendered ${fileName} (${formatFileSizeMb(blob.size)}). Click Download Video below to save it.`
        );
      }
    };

    // Start at 0:00
    timeRef.current = 0;
    setCurrentTime(0);
    for (const vid of videoCacheRef.current.values()) {
      try {
        vid.currentTime = 0;
      } catch {
        // ignore
      }
    }
    renderFrame(0, false);
    recorder.start(250);
    syncAudioStart(0);

    const startWall = performance.now();
    const total = Math.max(0.5, totalDurationRef.current);

    const step = (now: number) => {
      if (cancelExportRef.current) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }
      const elapsed = (now - startWall) / 1000;
      const clamped = Math.min(total, elapsed);
      timeRef.current = clamped;
      setCurrentTime(clamped);
      setExportProgress(Math.min(99, Math.round((clamped / total) * 100)));
      renderFrame(clamped, true);

      if (elapsed >= total) {
        window.setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
        }, 120);
        return;
      }
      exportRafRef.current = requestAnimationFrame(step);
    };

    exportRafRef.current = requestAnimationFrame(step);
  };

  const handleExportVideo = async () => {
    try {
      await startExport();
    } catch (err) {
      console.error('Video export could not start:', err);
      pauseAllMedia();
      isExportingRef.current = false;
      setIsExporting(false);
      setExportError(
        `Video export could not start: ${err instanceof Error ? err.message : 'unknown error'}`
      );
    }
  };

  const handleCancelExport = () => {
    cancelExportRef.current = true;
    if (exportRafRef.current !== null) cancelAnimationFrame(exportRafRef.current);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  // Attach uploaded image/video file to a specific scene & persist to IndexedDB
  const attachFileToScene = async (sceneId: string, file: File) => {
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      setUploadNotice('Please choose an image (.png, .jpg, .webp) or video (.mp4, .webm, .mov).');
      return;
    }
    setUploadNotice(null);
    const blobUrl = registerBlobUrl(URL.createObjectURL(file));
    const mediaDur = isVideo ? await probeVideoDuration(blobUrl) : undefined;
    const savedBlobKey = await saveStitchSceneMedia(project.id, sceneId, file, file.name);
    const targetScene = scenesRef.current.find((s) => s.id === sceneId);

    setScenes((prev) =>
      prev.map((s) => {
        if (s.id !== sceneId) return s;
        if (s.mediaUrl) revokeBlobUrl(s.mediaUrl);
        return {
          ...s,
          mediaType: isVideo ? 'video' : 'image',
          mediaUrl: blobUrl,
          mediaBlobKey: savedBlobKey || undefined,
          fileName: file.name,
          mediaDurationSeconds: mediaDur,
          durationSeconds: isVideo && mediaDur ? Math.max(0.5, mediaDur) : s.durationSeconds,
        };
      })
    );

    // Also mirror shot-linked image uploads into Beat Images vault so Shot Deck & Approvals see them
    if (isImage && targetScene?.shotId && file.size <= 10 * 1024 * 1024) {
      try {
        const dataUrl = await fileToDataUrl(file);
        const savedImg = await saveBeatImage(project.id, targetScene.shotId, {
          dataUrl,
          mimeType: file.type || 'image/png',
          promptUsed: `User-uploaded visual (${file.name})`,
          modelUsed: 'user-upload',
          createdAt: Date.now(),
        });
        if (savedImg) {
          appliedVaultImagesRef.current.add(`${savedImg.shotId}:${savedImg.createdAt}`);
        }
      } catch {
        // Still persisted inside stitch_scene_media blob store
      }
    }
    setUploadNotice(`Attached & saved "${file.name}" to ${targetScene?.label || 'scene'}.`);
  };

  // Bulk add clips/images as new scenes & persist to IndexedDB
  const handleBulkAddFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadNotice(null);
    const newScenes: StitchScene[] = [];

    for (const file of Array.from(files)) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) continue;

      const sceneId = createSceneId();
      const blobUrl = registerBlobUrl(URL.createObjectURL(file));
      const mediaDur = isVideo ? await probeVideoDuration(blobUrl) : undefined;
      const savedBlobKey = await saveStitchSceneMedia(project.id, sceneId, file, file.name);
      newScenes.push({
        id: sceneId,
        label: file.name.replace(/\.[^/.]+$/, '').slice(0, 28) || 'Scene',
        mediaType: isVideo ? 'video' : 'image',
        mediaUrl: blobUrl,
        mediaBlobKey: savedBlobKey || undefined,
        fileName: file.name,
        mediaDurationSeconds: mediaDur,
        durationSeconds: isVideo && mediaDur ? Math.max(0.5, mediaDur) : 5,
        caption: '',
        kenBurns: isImage ? 'zoom-in' : 'none',
        transition: 'fade',
      });
    }

    if (newScenes.length > 0) {
      setScenes((prev) => [...prev, ...newScenes]);
      setUploadNotice(
        `Added & saved ${newScenes.length} scene${newScenes.length > 1 ? 's' : ''} to timeline.`
      );
    }
  };

  const handleUploadMusic = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setUploadNotice('Please select an audio file (.mp3, .wav, .m4a, .ogg) for background music.');
      return;
    }
    const url = registerBlobUrl(URL.createObjectURL(file));
    const dur = await probeAudioDuration(url);
    await saveProjectMusicTrack(project.id, {
      blob: file,
      mimeType: file.type || 'audio/mpeg',
      fileName: file.name,
      durationSeconds: dur,
      createdAt: Date.now(),
    });
    setMusicTrack((prev) => {
      if (prev.url) revokeBlobUrl(prev.url);
      return { ...prev, url, fileName: file.name, durationSeconds: dur };
    });
    setUploadNotice(`Saved background music "${file.name}".`);
  };

  const handleUploadVoice = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setUploadNotice('Please select an audio file (.mp3, .wav, .m4a, .ogg) for voiceover.');
      return;
    }
    const url = registerBlobUrl(URL.createObjectURL(file));
    const dur = await probeAudioDuration(url);
    if (file.size <= 15 * 1024 * 1024) {
      try {
        const dataUrl = await fileToDataUrl(file);
        const saved = await saveProjectVoiceover(project.id, {
          dataUrl,
          mimeType: file.type || 'audio/mpeg',
          voice: file.name,
          modelUsed: 'user-upload',
          scriptExcerpt: voScript.slice(0, 200),
          createdAt: Date.now(),
        });
        if (saved) {
          appliedVaultVoiceRef.current = `${saved.videoProjectId}:${saved.createdAt}`;
        }
      } catch {
        // Ignore vault write error; still usable in current session
      }
    }
    setVoiceTrack((prev) => {
      if (prev.url) revokeBlobUrl(prev.url);
      return { ...prev, url, fileName: file.name, durationSeconds: dur };
    });
    setUploadNotice(`Saved voiceover "${file.name}".`);
  };

  // Load ElevenLabs voices on demand
  const handleLoadVoices = async () => {
    setVoError(null);
    setVoBusy(true);
    try {
      const res = await authorizedFetch('/api/v1/ai-router/elevenlabs/voices');
      const data = (await res.json()) as { voices?: ElevenLabsVoiceOption[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not load ElevenLabs voices.');
      const list = Array.isArray(data.voices) ? data.voices : [];
      setVoices(list);
      setVoicesLoaded(true);
      if (list.length > 0 && !selectedVoiceId) {
        setSelectedVoiceId(list[0].voiceId);
      }
    } catch (err) {
      setVoError(err instanceof Error ? err.message : 'Unable to fetch ElevenLabs voices.');
    } finally {
      setVoBusy(false);
    }
  };

  const handleGenerateVoiceover = async () => {
    const raw =
      voScript.trim() ||
      scenes
        .map((s) => s.caption.trim())
        .filter(Boolean)
        .join(' ');
    const text = extractSpokenTtsScript(raw);
    if (!text) {
      setVoError(
        'No spoken narration found. Enter spoken words only (without stage directions, brackets, or camera instructions).'
      );
      return;
    }
    setVoError(null);
    setVoNotice(null);
    setVoBusy(true);
    try {
      const res = await authorizedFetch('/api/v1/ai-router/elevenlabs/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.slice(0, 2500),
          voiceId: selectedVoiceId || undefined,
          modelId: 'eleven_flash_v2_5',
        }),
      });
      const data = (await res.json()) as { audioDataUrl?: string; error?: string };
      if (!res.ok || !data.audioDataUrl) {
        throw new Error(data.error || 'ElevenLabs voiceover generation failed.');
      }
      const blobUrl = registerBlobUrl(dataUrlToBlobUrl(data.audioDataUrl));
      const dur = await probeAudioDuration(blobUrl);
      const selectedVoiceName =
        voices.find((v) => v.voiceId === selectedVoiceId)?.name || 'ElevenLabs Voiceover';
      const savedVoice = await saveProjectVoiceover(project.id, {
        dataUrl: data.audioDataUrl,
        mimeType: 'audio/mpeg',
        voice: selectedVoiceName,
        modelUsed: 'eleven_flash_v2_5',
        scriptExcerpt: text.slice(0, 200),
        createdAt: Date.now(),
      });
      if (savedVoice) {
        appliedVaultVoiceRef.current = `${savedVoice.videoProjectId}:${savedVoice.createdAt}`;
      }
      setVoiceTrack((prev) => {
        if (prev.url) revokeBlobUrl(prev.url);
        return {
          ...prev,
          url: blobUrl,
          fileName: `${selectedVoiceName}.mp3`,
          durationSeconds: dur,
        };
      });
      setVoNotice(
        `Voiceover generated${dur > 0 ? ` (${formatTimecode(dur)})` : ''} and saved onto the timeline.`
      );
    } catch (err) {
      setVoError(err instanceof Error ? err.message : 'Failed to generate voiceover.');
    } finally {
      setVoBusy(false);
    }
  };

  const handleLoadShotDeck = () => {
    if (sortedShots.length === 0) {
      setUploadNotice('No shots found in Shot Deck yet. Add beats in tab 2 or upload clips directly.');
      return;
    }
    setScenes((prev) => buildScenesFromShots(prev));
    setUploadNotice(`Synced ${sortedShots.length} beat${sortedShots.length > 1 ? 's' : ''} from Shot Deck.`);
  };

  const handleMoveScene = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= scenes.length) return;
    setScenes((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleRemoveScene = (idx: number) => {
    setScenes((prev) => {
      const item = prev[idx];
      if (item?.mediaUrl) revokeBlobUrl(item.mediaUrl);
      if (item?.mediaBlobKey) void deleteStitchSceneMedia(item.mediaBlobKey);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleDownloadSrt = () => {
    const slug = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'video';
    downloadTextFile(`${slug}.srt`, buildSrt(scenes), 'application/x-subrip;charset=utf-8');
  };

  const handleDownloadVtt = () => {
    const slug = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'video';
    downloadTextFile(`${slug}.vtt`, buildVtt(scenes), 'text/vtt;charset=utf-8');
  };

  const handleCopyPrompt = async (scene: StitchScene) => {
    if (!scene.promptHint) return;
    try {
      await navigator.clipboard.writeText(scene.promptHint);
      setCopiedSceneId(scene.id);
      window.setTimeout(() => setCopiedSceneId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const jumpToScene = (index: number) => {
    let cursor = 0;
    for (let i = 0; i < index; i++) {
      cursor += Math.max(0.5, Number(scenes[i]?.durationSeconds) || 0);
    }
    handleScrub(cursor);
  };

  const fillVoFromCaptions = () => {
    const joined = scenes
      .map((s) => s.caption.trim())
      .filter(Boolean)
      .join(' ');
    if (joined) setVoScript(joined);
  };

  const aspectFrameClass =
    project.aspectRatio === '9:16'
      ? 'aspect-[9/16] w-full max-w-[min(100%,27vh,260px)]'
      : project.aspectRatio === '1:1'
        ? 'aspect-square w-full max-w-[min(100%,48vh,420px)]'
        : 'aspect-video w-full max-w-[min(100%,85vh,760px)]';

  const mediaCount = scenes.filter((s) => s.mediaType !== 'empty').length;

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Hidden global media elements for audio playback & export mixing */}
      <audio ref={musicAudioRef} src={musicTrack.url ?? undefined} preload="auto" crossOrigin="anonymous" />
      <audio ref={voiceAudioRef} src={voiceTrack.url ?? undefined} preload="auto" crossOrigin="anonymous" />

      <input
        ref={bulkInputRef}
        type="file"
        multiple
        accept="video/*,image/*"
        className="hidden"
        onChange={(e) => {
          void handleBulkAddFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={musicInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          void handleUploadMusic(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
      <input
        ref={voiceInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          void handleUploadVoice(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />

      {/* Top Toolbar */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 p-3 sm:p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleLoadShotDeck} disabled={isExporting}>
            <Layers className="h-3.5 w-3.5" />
            <span>Sync Shot Deck ({sortedShots.length})</span>
          </Button>
          <Button
            size="sm"
            onClick={() => bulkInputRef.current?.click()}
            disabled={isExporting}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Add Clips / Images</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={isExporting}
            onClick={() =>
              setScenes((prev) => [
                ...prev,
                {
                  id: createSceneId(),
                  label: `Scene ${prev.length + 1}`,
                  mediaType: 'empty',
                  durationSeconds: 5,
                  caption: '',
                  kenBurns: 'zoom-in',
                  transition: 'fade',
                },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Blank Scene</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 tabular-nums mr-1">
            {mediaCount}/{scenes.length} loaded · {formatTimecode(totalDuration)}
          </span>
          <Button size="sm" variant="outline" onClick={handleDownloadSrt} disabled={scenes.length === 0}>
            <Download className="h-3.5 w-3.5" />
            <span>.SRT</span>
          </Button>
          <Button size="sm" variant="outline" onClick={handleDownloadVtt} disabled={scenes.length === 0}>
            <Download className="h-3.5 w-3.5" />
            <span>.VTT</span>
          </Button>
        </div>
      </div>

      {uploadNotice ? (
        <div className="rounded-xl border border-blue-900/60 bg-blue-950/25 px-4 py-2.5 text-xs text-blue-200">
          {uploadNotice}
        </div>
      ) : null}

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
        {/* LEFT COLUMN: Monitor + Timeline + Export + Audio/Captions */}
        <div className="min-w-0 space-y-4">
          <Card className="min-w-0 overflow-hidden">
            <CardContent className="min-w-0 space-y-3 p-3 sm:p-4">
              {/* Preview Canvas Stage — bounded by both container width and viewport height */}
              <div className="flex w-full min-w-0 items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-slate-950 p-2 shadow-inner">
                <div className={`overflow-hidden rounded bg-black ${aspectFrameClass}`}>
                  <canvas
                    ref={canvasRef}
                    width={dims.width}
                    height={dims.height}
                    className="block h-full w-full"
                  />
                </div>
              </div>

              {/* Scrubber & Transport */}
              <div className="min-w-0 space-y-2 pt-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-2.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleRestart}
                    disabled={isExporting || scenes.length === 0}
                    aria-label="Restart playback"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleTogglePlay}
                    disabled={isExporting || scenes.length === 0}
                    className="min-w-[80px]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>Play</span>
                      </>
                    )}
                  </Button>
                  <span className="ml-auto text-xs font-mono text-slate-300 tabular-nums whitespace-nowrap sm:order-last sm:ml-0">
                    {formatTimecode(currentTime)} / {formatTimecode(totalDuration)}
                  </span>
                  <input
                    type="range"
                    aria-label="Timeline scrubber"
                    min={0}
                    max={Math.max(0.5, totalDuration)}
                    step={0.05}
                    value={Math.min(currentTime, Math.max(0.5, totalDuration))}
                    disabled={isExporting || scenes.length === 0}
                    onChange={(e) => handleScrub(Number(e.target.value))}
                    className="order-last h-2 w-full min-w-0 cursor-pointer appearance-none rounded-lg bg-slate-800 accent-[#2563EB] sm:order-none sm:h-1.5 sm:flex-1"
                  />
                </div>

                {/* Proportional Visual Timeline Strip */}
                {scenes.length > 0 ? (
                  <div className="flex h-8 w-full gap-1 overflow-hidden rounded-lg bg-slate-950 p-1 border border-slate-800">
                    {scenes.map((scene, idx) => {
                      const pct = Math.max(
                        4,
                        ((Math.max(0.5, scene.durationSeconds) / Math.max(0.5, totalDuration)) * 100)
                      );
                      const isCurrent = activeInfo?.index === idx;
                      const bgClass =
                        scene.mediaType === 'video'
                          ? 'bg-blue-600/70'
                          : scene.mediaType === 'image'
                            ? 'bg-emerald-600/65'
                            : 'bg-slate-700/70';
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => jumpToScene(idx)}
                          style={{ width: `${pct}%` }}
                          title={`${scene.label} (${scene.durationSeconds.toFixed(1)}s)`}
                          className={`truncate rounded px-1.5 text-[10px] font-medium text-white transition-all ${bgClass} ${
                            isCurrent ? 'ring-2 ring-white/90' : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          {scene.label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              {/* Audio / Captions Status Line & Render Button */}
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
                <div className="min-w-0 text-xs text-slate-400">
                  Output: <span className="font-medium text-slate-200 tabular-nums">{dims.width}×{dims.height}</span>{' '}
                  ({project.aspectRatio}) · <span className="uppercase">{outputExt}</span> · Runs locally in your browser
                </div>

                {isExporting ? (
                  <Button size="sm" variant="danger" className="w-full sm:w-auto" onClick={handleCancelExport}>
                    <Square className="h-3.5 w-3.5" />
                    <span>Cancel ({exportProgress}%)</span>
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={() => void handleExportVideo()}
                    disabled={scenes.length === 0}
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span>Render &amp; Download .{outputExt.toUpperCase()}</span>
                  </Button>
                )}
              </div>

              {isExporting ? (
                <div className="space-y-1.5">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-[#2563EB] transition-all duration-150"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Recording timeline in real time — keep this tab open until it reaches 100%.
                  </p>
                </div>
              ) : null}

              {exportError ? (
                <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                  {exportError}
                </div>
              ) : null}

              {exportedVideoUrl && !isExporting ? (
                <div className="min-w-0 space-y-2 rounded-lg border border-emerald-900/60 bg-emerald-950/20 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-emerald-300">
                      Stitched video ready ({exportedExt.toUpperCase()}
                      {exportedVideoBlob ? ` · ${formatFileSizeMb(exportedVideoBlob.size)}` : ''})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const fileName =
                          exportedFileName || makeExportFileName(project.title, exportedExt);
                        if (exportedVideoBlob) {
                          triggerBlobDownload(exportedVideoBlob, fileName);
                        } else if (exportedVideoUrl) {
                          const a = document.createElement('a');
                          a.href = exportedVideoUrl;
                          a.download = fileName;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-emerald-500 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download Video</span>
                    </button>
                  </div>
                  {exportNotice ? (
                    <p className="text-[11px] text-emerald-200/90 leading-relaxed">{exportNotice}</p>
                  ) : null}
                  <video
                    src={exportedVideoUrl}
                    controls
                    playsInline
                    className="block max-h-[min(45vh,320px)] w-full max-w-full rounded bg-black object-contain"
                  />
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Audio Tracks & Caption Controls */}
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="p-4 pb-3 sm:p-6 sm:pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setControlsTab('audio')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    controlsTab === 'audio'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  <AudioLines className="h-3.5 w-3.5" />
                  <span>Audio & Voiceover</span>
                </button>
                <button
                  type="button"
                  onClick={() => setControlsTab('captions')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    controlsTab === 'captions'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  <Captions className="h-3.5 w-3.5" />
                  <span>Captions & Style</span>
                </button>
              </div>
            </CardHeader>

            <CardContent className="min-w-0 space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
              {controlsTab === 'audio' ? (
                <>
                  {/* Background Music */}
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                        <Music className="h-3.5 w-3.5 text-blue-400" />
                        <span>Background Music Track</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => musicInputRef.current?.click()}
                        >
                          <Upload className="h-3 w-3" />
                          <span>{musicTrack.url ? 'Replace' : 'Upload Audio'}</span>
                        </Button>
                        {musicTrack.url ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              void deleteProjectMusicTrack(project.id);
                              setMusicTrack((prev) => {
                                revokeBlobUrl(prev.url);
                                return { ...prev, url: null, fileName: '', durationSeconds: 0 };
                              });
                            }}
                            aria-label="Remove background music"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-400" />
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {musicTrack.url ? (
                      <p className="text-[11px] text-slate-400 truncate">
                        {musicTrack.fileName}
                        {musicTrack.durationSeconds > 0
                          ? ` (${formatTimecode(musicTrack.durationSeconds)})`
                          : ''}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Upload any .mp3, .wav, .m4a, or .ogg backing track.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex min-w-0 flex-1 items-center gap-2 text-[11px] text-slate-400">
                        <Volume2 className="h-3.5 w-3.5 shrink-0" />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={musicTrack.volume}
                          onChange={(e) =>
                            setMusicTrack((p) => ({ ...p, volume: Number(e.target.value) }))
                          }
                          className="h-1.5 min-w-0 flex-1 accent-[#2563EB]"
                        />
                        <span className="w-8 shrink-0 text-right tabular-nums">
                          {Math.round(musicTrack.volume * 100)}%
                        </span>
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={musicLoop}
                          onChange={(e) => setMusicLoop(e.target.checked)}
                          className="rounded border-slate-700 bg-slate-900 accent-[#2563EB]"
                        />
                        Loop track
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={musicFadeOut}
                          onChange={(e) => setMusicFadeOut(e.target.checked)}
                          className="rounded border-slate-700 bg-slate-900 accent-[#2563EB]"
                        />
                        Fade out end
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={musicAutoDuck}
                          onChange={(e) => setMusicAutoDuck(e.target.checked)}
                          className="rounded border-slate-700 bg-slate-900 accent-[#2563EB]"
                        />
                        Auto-duck under VO
                      </label>
                    </div>
                  </div>

                  {/* Voiceover Track + ElevenLabs Generator */}
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                        <AudioLines className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Voiceover Narration</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => voiceInputRef.current?.click()}
                        >
                          <Upload className="h-3 w-3" />
                          <span>{voiceTrack.url ? 'Replace' : 'Upload Audio'}</span>
                        </Button>
                        {voiceTrack.url ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setVoiceTrack((prev) => {
                                revokeBlobUrl(prev.url);
                                return { ...prev, url: null, fileName: '', durationSeconds: 0 };
                              })
                            }
                            aria-label="Remove voiceover"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-400" />
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {voiceTrack.url ? (
                      <p className="text-[11px] text-emerald-300 truncate">
                        Loaded: {voiceTrack.fileName}
                        {voiceTrack.durationSeconds > 0
                          ? ` (${formatTimecode(voiceTrack.durationSeconds)})`
                          : ''}
                      </p>
                    ) : null}

                    <label className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-slate-400 sm:flex-nowrap">
                      <Volume2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="shrink-0 sm:w-24">Voice Volume</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={voiceTrack.volume}
                        onChange={(e) =>
                          setVoiceTrack((p) => ({ ...p, volume: Number(e.target.value) }))
                        }
                        className="h-1.5 min-w-[80px] flex-1 accent-[#2563EB]"
                      />
                      <span className="w-8 shrink-0 text-right tabular-nums">
                        {Math.round(voiceTrack.volume * 100)}%
                      </span>
                    </label>

                    <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-300">
                          Or generate narration with ElevenLabs
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" variant="ghost" onClick={fillVoFromCaptions}>
                            Pull from Captions
                          </Button>
                          {!voicesLoaded ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={voBusy}
                              onClick={() => void handleLoadVoices()}
                            >
                              Load Voices
                            </Button>
                          ) : (
                            <select
                              aria-label="ElevenLabs voice"
                              value={selectedVoiceId}
                              onChange={(e) => setSelectedVoiceId(e.target.value)}
                              className="h-8 max-w-full min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-2 text-[11px] text-slate-100"
                            >
                              {voices.map((v) => (
                                <option key={v.voiceId} value={v.voiceId}>
                                  {v.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                      <Textarea
                        rows={2}
                        value={voScript}
                        onChange={(e) => setVoScript(e.target.value)}
                        placeholder="Paste or pull narration script to synthesize with ElevenLabs..."
                        className="text-xs"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          {voScript.length}/2500 chars
                        </span>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={voBusy}
                          onClick={() => void handleGenerateVoiceover()}
                        >
                          {voBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Wand2 className="h-3.5 w-3.5" />
                          )}
                          <span>Generate Voiceover</span>
                        </Button>
                      </div>
                      {voError ? (
                        <p className="text-[11px] text-red-300">{voError}</p>
                      ) : null}
                      {voNotice ? (
                        <p className="text-[11px] text-emerald-300">{voNotice}</p>
                      ) : null}
                    </div>
                  </div>

                  {/* Original Clip Audio Mixer */}
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-slate-300 sm:flex-nowrap">
                      <Volume2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="shrink-0 sm:w-32">Clip Original Audio</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={clipAudioVolume}
                        onChange={(e) => setClipAudioVolume(Number(e.target.value))}
                        className="h-1.5 min-w-[80px] flex-1 accent-[#2563EB]"
                      />
                      <span className="w-8 shrink-0 text-right tabular-nums text-[11px] text-slate-400">
                        {Math.round(clipAudioVolume * 100)}%
                      </span>
                    </label>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Turn down to 0% to mute baked-in audio from imported video clips when using your voiceover track.
                    </p>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={captionStyle.enabled}
                      onChange={(e) =>
                        setCaptionStyle((s) => ({ ...s, enabled: e.target.checked }))
                      }
                      className="rounded border-slate-700 bg-slate-900 accent-[#2563EB]"
                    />
                    Burn captions onto preview & exported video
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="cap-pos" className="text-[11px]">
                        Position
                      </Label>
                      <select
                        id="cap-pos"
                        value={captionStyle.position}
                        onChange={(e) =>
                          setCaptionStyle((s) => ({
                            ...s,
                            position: e.target.value as CaptionPosition,
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100"
                      >
                        <option value="bottom">Bottom</option>
                        <option value="center">Center</option>
                        <option value="top">Top</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cap-size" className="text-[11px]">
                        Text Size
                      </Label>
                      <select
                        id="cap-size"
                        value={captionStyle.size}
                        onChange={(e) =>
                          setCaptionStyle((s) => ({
                            ...s,
                            size: e.target.value as CaptionSize,
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100"
                      >
                        <option value="sm">Small</option>
                        <option value="md">Medium</option>
                        <option value="lg">Large</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="cap-bg" className="text-[11px]">
                        Backdrop Style
                      </Label>
                      <select
                        id="cap-bg"
                        value={captionStyle.backdrop}
                        onChange={(e) =>
                          setCaptionStyle((s) => ({
                            ...s,
                            backdrop: e.target.value as CaptionBackdrop,
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100"
                      >
                        <option value="pill">Dark pill</option>
                        <option value="bar">Full-width bar</option>
                        <option value="shadow">Shadow only</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                    <span className="text-[11px] text-slate-400">
                      Need sidecar captions for YouTube, TikTok, or CapCut?
                    </span>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={handleDownloadSrt}>
                        <Download className="h-3.5 w-3.5" />
                        <span>Export .SRT</span>
                      </Button>
                      <Button size="sm" variant="outline" onClick={handleDownloadVtt}>
                        <Download className="h-3.5 w-3.5" />
                        <span>Export .VTT</span>
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN: Scene Queue */}
        <Card className="flex min-w-0 flex-col overflow-hidden">
          <CardHeader className="p-4 pb-3 sm:p-6 sm:pb-3">
            <CardTitle className="text-base">Scene Queue ({scenes.length})</CardTitle>
            <CardDescription>
              Drop video clips animated in your favorite app or still images onto any beat.
            </CardDescription>
          </CardHeader>

          <CardContent className="min-w-0 flex-1 space-y-3 p-4 pt-0 sm:p-6 sm:pt-0 xl:max-h-[780px] xl:overflow-y-auto xl:pr-4">
            {scenes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center space-y-3">
                <p className="text-xs text-slate-400">
                  No scenes yet. Sync your beats from the Shot Deck or drop clips and images right in.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="sm" variant="secondary" onClick={handleLoadShotDeck}>
                    Sync Shot Deck
                  </Button>
                  <Button size="sm" onClick={() => bulkInputRef.current?.click()}>
                    Upload Files
                  </Button>
                </div>
              </div>
            ) : (
              scenes.map((scene, idx) => {
                const isActive = activeInfo?.index === idx;
                const isDragOver = dragOverSceneId === scene.id;
                const inputId = `scene-upload-${scene.id}`;

                return (
                  <div
                    key={scene.id}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverSceneId(scene.id);
                    }}
                    onDragLeave={() => setDragOverSceneId(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverSceneId(null);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void attachFileToScene(scene.id, file);
                    }}
                    className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                      isDragOver
                        ? 'border-blue-400 bg-blue-950/30'
                        : isActive
                          ? 'border-[#2563EB] bg-slate-900'
                          : 'border-slate-800 bg-slate-950/70'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => jumpToScene(idx)}
                        className="flex items-center gap-2 min-w-0 text-left"
                      >
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 text-[10px] font-semibold text-slate-200 tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="truncate text-xs font-semibold text-white">
                          {scene.label}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label="Move scene up"
                          disabled={idx === 0 || isExporting}
                          onClick={() => handleMoveScene(idx, -1)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Move scene down"
                          disabled={idx === scenes.length - 1 || isExporting}
                          onClick={() => handleMoveScene(idx, 1)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Remove scene"
                          disabled={isExporting}
                          onClick={() => handleRemoveScene(idx)}
                          className="rounded p-1 text-slate-400 hover:bg-red-950/60 hover:text-red-300 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Media Slot */}
                    <div className="flex items-center gap-2.5">
                      <input
                        id={inputId}
                        type="file"
                        accept="video/*,image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void attachFileToScene(scene.id, f);
                          e.target.value = '';
                        }}
                      />
                      <label
                        htmlFor={inputId}
                        className="flex h-14 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-700 bg-slate-900 hover:border-blue-500"
                        title="Click or drag-and-drop a video clip or image"
                      >
                        {scene.mediaType === 'image' && scene.mediaUrl ? (
                          <img
                            src={scene.mediaUrl}
                            alt={scene.label}
                            className="h-full w-full object-cover"
                          />
                        ) : scene.mediaType === 'video' && scene.mediaUrl ? (
                          <div className="flex flex-col items-center gap-0.5 text-blue-300">
                            <Film className="h-4 w-4" />
                            <span className="text-[9px] font-medium">VIDEO</span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-0.5 text-slate-500">
                            <ImageIcon className="h-4 w-4" />
                            <span className="text-[9px]">Drop / Add</span>
                          </div>
                        )}
                      </label>

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-[11px] text-slate-300">
                          {scene.fileName || 'No clip or image attached'}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <label
                            htmlFor={inputId}
                            className="cursor-pointer rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-200 hover:bg-slate-800"
                          >
                            {scene.mediaUrl ? 'Replace' : 'Upload'}
                          </label>
                          {scene.mediaUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setScenes((prev) =>
                                  prev.map((s) => {
                                    if (s.id !== scene.id) return s;
                                    revokeBlobUrl(s.mediaUrl);
                                    if (s.mediaBlobKey) void deleteStitchSceneMedia(s.mediaBlobKey);
                                    return {
                                      ...s,
                                      mediaType: 'empty',
                                      mediaUrl: undefined,
                                      mediaBlobKey: undefined,
                                      fileName: undefined,
                                      mediaDurationSeconds: undefined,
                                    };
                                  })
                                )
                              }
                              className="rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-red-300"
                            >
                              Clear
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Timing, Motion & Transition */}
                    <div className="grid min-w-0 grid-cols-3 gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-slate-400">Sec</span>
                        <Input
                          type="number"
                          min={0.5}
                          max={120}
                          step={0.5}
                          value={scene.durationSeconds}
                          onChange={(e) => {
                            const val = Math.max(0.5, Number(e.target.value) || 0.5);
                            setScenes((prev) =>
                              prev.map((s) =>
                                s.id === scene.id ? { ...s, durationSeconds: val } : s
                              )
                            );
                          }}
                          className="h-7 px-2 text-[11px] tabular-nums"
                        />
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-slate-400">Motion</span>
                        <select
                          aria-label={`Motion for ${scene.label}`}
                          value={scene.kenBurns}
                          disabled={scene.mediaType === 'video'}
                          onChange={(e) =>
                            setScenes((prev) =>
                              prev.map((s) =>
                                s.id === scene.id
                                  ? { ...s, kenBurns: e.target.value as KenBurnsMode }
                                  : s
                              )
                            )
                          }
                          className="h-7 w-full min-w-0 rounded-md border border-slate-800 bg-slate-900 px-1.5 text-[10px] text-slate-100 disabled:opacity-40"
                        >
                          <option value="none">Still</option>
                          <option value="zoom-in">Zoom In</option>
                          <option value="zoom-out">Zoom Out</option>
                          <option value="pan-left">Pan Left</option>
                          <option value="pan-right">Pan Right</option>
                        </select>
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-slate-400">In</span>
                        <select
                          aria-label={`Transition for ${scene.label}`}
                          value={scene.transition}
                          onChange={(e) =>
                            setScenes((prev) =>
                              prev.map((s) =>
                                s.id === scene.id
                                  ? { ...s, transition: e.target.value as SceneTransition }
                                  : s
                              )
                            )
                          }
                          className="h-7 w-full min-w-0 rounded-md border border-slate-800 bg-slate-900 px-1.5 text-[10px] text-slate-100"
                        >
                          <option value="cut">Cut</option>
                          <option value="fade">Fade</option>
                        </select>
                      </div>
                    </div>

                    {/* Caption */}
                    <div className="space-y-1">
                      <span className="text-[10px] text-slate-400">Caption</span>
                      <Textarea
                        rows={2}
                        value={scene.caption}
                        onChange={(e) =>
                          setScenes((prev) =>
                            prev.map((s) =>
                              s.id === scene.id ? { ...s, caption: e.target.value } : s
                            )
                          )
                        }
                        placeholder="On-screen caption for this scene..."
                        className="text-xs leading-snug"
                      />
                    </div>

                    {/* Copyable Prompt Reference */}
                    {scene.promptHint ? (
                      <div className="flex items-center justify-between gap-2 rounded bg-slate-900/90 px-2 py-1 text-[10px] text-slate-400">
                        <span className="truncate">Prompt: {scene.promptHint}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyPrompt(scene)}
                          className="inline-flex shrink-0 items-center gap-1 text-blue-400 hover:text-blue-300"
                        >
                          <Copy className="h-3 w-3" />
                          <span>{copiedSceneId === scene.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

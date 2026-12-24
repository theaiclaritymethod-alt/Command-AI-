import * as React from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GitBranch,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  StoredBeatImage,
  StoredProjectVoiceover,
} from '../../packages/database/mediaStore.ts';
import type {
  AiRunRecord,
  ApprovalRecord,
  ContentCalendarItemRecord,
  TaskRecord,
  VideoExportPackRecord,
  VideoGenerationResultRecord,
  VideoProjectRecord,
  VideoPromptVersionRecord,
  VideoShotRecord,
} from '../../packages/shared/types.ts';
import {
  parseCalendarTag,
  parseTaskTag,
  parseVideoProjectTag,
  stripPipelineTags,
} from '../../packages/domains/pipelineLinks.ts';
import { Button } from '../../packages/ui/components.tsx';
import { cn, formatShortDate } from '../../packages/ui/utils.ts';

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface LinkedDeliverableBundle {
  videoProject: VideoProjectRecord | null;
  shots: VideoShotRecord[];
  prompts: VideoPromptVersionRecord[];
  results: VideoGenerationResultRecord[];
  exportPacks: VideoExportPackRecord[];
  calendarRows: ContentCalendarItemRecord[];
  calendarRef: { projectId: string; day: number } | null;
  task: TaskRecord | null;
  aiRuns: AiRunRecord[];
  cleanSummary: string;
}

export function resolveApprovalBundle(
  approval: ApprovalRecord,
  data: {
    videoProjects: VideoProjectRecord[];
    videoShots: VideoShotRecord[];
    videoPrompts: VideoPromptVersionRecord[];
    videoResults: VideoGenerationResultRecord[];
    videoExportPacks: VideoExportPackRecord[];
    contentCalendarItems: ContentCalendarItemRecord[];
    tasks: TaskRecord[];
    aiRuns: AiRunRecord[];
  }
): LinkedDeliverableBundle {
  const videoId = parseVideoProjectTag(approval.summary);
  const titleClean = approval.title.replace(/^Video Production Pack:\s*/i, '').trim().toLowerCase();

  let videoProject =
    (videoId ? data.videoProjects.find((p) => p.id === videoId) : undefined) ??
    data.videoProjects.find((p) => p.title.trim().toLowerCase() === titleClean) ??
    null;

  // Fallback: match export pack title directly for older packs submitted before link tags existed
  const matchedPackByTitle = data.videoExportPacks.find(
    (pack) =>
      approval.title.toLowerCase().includes(pack.title.trim().toLowerCase()) ||
      pack.title.trim().toLowerCase() === titleClean
  );
  if (!videoProject && matchedPackByTitle) {
    videoProject =
      data.videoProjects.find((p) => p.id === matchedPackByTitle.videoProjectId) ?? null;
  }

  const shots = videoProject
    ? data.videoShots
        .filter((s) => s.videoProjectId === videoProject.id)
        .sort((a, b) => a.beatNumber - b.beatNumber)
    : [];
  const prompts = videoProject
    ? data.videoPrompts.filter((p) => p.videoProjectId === videoProject.id)
    : [];
  const results = videoProject
    ? data.videoResults.filter((r) => r.videoProjectId === videoProject.id)
    : [];
  const exportPacks = videoProject
    ? data.videoExportPacks.filter((e) => e.videoProjectId === videoProject.id)
    : matchedPackByTitle
      ? [matchedPackByTitle]
      : [];

  const calendarRef =
    parseCalendarTag(approval.summary) ?? parseCalendarTag(videoProject?.creatorNotes);
  const calendarRows = calendarRef
    ? data.contentCalendarItems
        .filter(
          (row) => row.projectId === calendarRef.projectId && row.day === calendarRef.day
        )
        .sort((a, b) => a.sceneOrder - b.sceneOrder)
    : [];

  const taskTagId = parseTaskTag(approval.summary);
  const task =
    (taskTagId ? data.tasks.find((t) => t.id === taskTagId) : undefined) ??
    data.tasks.find(
      (t) =>
        t.title.trim().toLowerCase() === approval.title.trim().toLowerCase() &&
        (t.projectId ?? '') === (approval.projectId ?? '')
    ) ??
    null;

  const resolvedMissionId = approval.missionId || task?.missionId || '';
  const aiRuns = resolvedMissionId
    ? data.aiRuns.filter((run) => run.missionId === resolvedMissionId)
    : [];

  return {
    videoProject,
    shots,
    prompts,
    results,
    exportPacks,
    calendarRows,
    calendarRef,
    task,
    aiRuns,
    cleanSummary: stripPipelineTags(approval.summary),
  };
}

export function DeliverablePreviewDrawer({
  approval,
  bundle,
  beatImages = {},
  voiceover = null,
  audioDecision = 'pending',
  busy,
  onClose,
  onDecide,
  onUpdateShotStatus,
  onDecideAudio,
  onSendToVideoStudio,
  onAbort,
  onNavigate,
}: {
  approval: ApprovalRecord;
  bundle: LinkedDeliverableBundle;
  beatImages?: Record<string, StoredBeatImage>;
  voiceover?: StoredProjectVoiceover | null;
  audioDecision?: 'pending' | 'approved' | 'rejected';
  busy: boolean;
  onClose: () => void;
  onDecide: (status: 'Approved' | 'Changes Requested') => Promise<void>;
  onUpdateShotStatus?: (shotId: string, status: 'approved' | 'rejected') => Promise<void>;
  onDecideAudio?: (decision: 'approved' | 'rejected') => Promise<void>;
  onSendToVideoStudio?: () => Promise<void>;
  onAbort?: () => Promise<void>;
  onNavigate: (path: string) => void;
}) {
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [showRawMarkdown, setShowRawMarkdown] = React.useState(false);
  const [shotBusyId, setShotBusyId] = React.useState<string | null>(null);
  const [convertingToVideo, setConvertingToVideo] = React.useState(false);
  const [confirmAbort, setConfirmAbort] = React.useState(false);
  const [aborting, setAborting] = React.useState(false);

  React.useEffect(() => {
    setConfirmAbort(false);
  }, [approval.id]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard blocked in restricted context.
    }
  };

  const downloadMarkdown = (title: string, content: string) => {
    const safeName =
      title
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'deliverable';
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const isApproved = approval.status === 'Approved';
  const generatedVisualCount = bundle.shots.filter((s) => Boolean(beatImages[s.id])).length;
  const approvedShotsCount = bundle.shots.filter((s) => s.status === 'approved').length;
  const combinedBriefText = `${approval.title}\n${approval.deliverableType}\n${bundle.cleanSummary}\n${bundle.aiRuns.map((r) => r.outputText).join('\n')}`;
  const isVideoBriefWithoutProject =
    !bundle.videoProject &&
    /scene\s*\d|animation prompt|voice-?over|40[-\s]?second|5\s*[x×]\s*8|cinematic video|storyboard|video\s*&?\s*creative|video script/i.test(
      combinedBriefText
    );
  const hasRichOutput =
    generatedVisualCount > 0 ||
    Boolean(voiceover) ||
    bundle.exportPacks.length > 0 ||
    bundle.shots.length > 0 ||
    bundle.calendarRows.length > 0 ||
    bundle.aiRuns.length > 0 ||
    Boolean(bundle.videoProject?.scriptText);

  const handleShotDecision = async (shotId: string, status: 'approved' | 'rejected') => {
    if (!onUpdateShotStatus) return;
    setShotBusyId(shotId);
    try {
      await onUpdateShotStatus(shotId, status);
    } finally {
      setShotBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Deliverable output preview for ${approval.title}`}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-slate-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">{approval.deliverableType}</span>
              <span className="text-slate-700">·</span>
              <span
                className={cn(
                  'font-medium',
                  isApproved
                    ? 'text-emerald-400'
                    : approval.status === 'Changes Requested'
                      ? 'text-amber-300'
                      : 'text-blue-400'
                )}
              >
                {approval.status}
              </span>
              <span className="text-slate-700">·</span>
              <span className="text-slate-500">
                {formatShortDate(approval.updatedAt || approval.createdAt)}
              </span>
            </div>
            <h3 className="font-display text-lg font-semibold text-white">
              {approval.title}
            </h3>
            <p className="text-xs text-slate-400">Submitted by {approval.submittedBy}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onAbort ? (
              confirmAbort ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={aborting || busy}
                    onClick={async () => {
                      setAborting(true);
                      try {
                        await onAbort();
                      } finally {
                        setAborting(false);
                      }
                    }}
                    className="border-red-500/60 bg-red-950/60 text-red-200 hover:bg-red-900/70"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{aborting ? 'Shredding...' : 'Confirm Shred'}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={aborting}
                    onClick={() => setConfirmAbort(false)}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={aborting || busy}
                  onClick={() => setConfirmAbort(true)}
                  className="border-red-500/45 bg-red-950/35 text-red-200 hover:border-red-400 hover:bg-red-950/60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Abort &amp; Shred</span>
                </Button>
              )
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close deliverable preview"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Summary */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Review Summary
            </p>
            <p className="text-sm leading-relaxed text-slate-200">{bundle.cleanSummary}</p>
          </section>

          {/* Worker-Produced Visual Storyboard & Voiceover Audio (Primary Review Output) */}
          {(generatedVisualCount > 0 || voiceover) && bundle.videoProject ? (
            <section className="rounded-xl border border-emerald-500/30 bg-emerald-950/10 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-emerald-400" />
                  <h4 className="text-sm font-semibold text-white">
                    Approve Each Scene &amp; Audio File
                  </h4>
                </div>
                <span className="font-mono text-xs text-emerald-300 tabular-nums">
                  {approvedShotsCount}/{bundle.shots.length} scenes approved
                  {voiceover
                    ? audioDecision === 'approved'
                      ? ' · audio approved'
                      : audioDecision === 'rejected'
                        ? ' · audio redo'
                        : ' · audio pending'
                    : ''}
                </span>
              </div>

              {voiceover ? (
                <div
                  className={cn(
                    'rounded-lg border p-3 space-y-2.5',
                    audioDecision === 'approved'
                      ? 'border-emerald-500/45 bg-emerald-950/20'
                      : audioDecision === 'rejected'
                        ? 'border-amber-500/45 bg-amber-950/20'
                        : 'border-slate-800 bg-slate-950/80'
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Voiceover Audio ({voiceover.voice})</span>
                    </div>
                    {onDecideAudio ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant={audioDecision === 'approved' ? 'primary' : 'outline'}
                          disabled={busy}
                          onClick={() => void onDecideAudio('approved')}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{audioDecision === 'approved' ? 'Approved' : 'Approve Audio'}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant={audioDecision === 'rejected' ? 'secondary' : 'ghost'}
                          disabled={busy}
                          onClick={() => void onDecideAudio('rejected')}
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{audioDecision === 'rejected' ? 'Needs Redo' : 'Redo'}</span>
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  <audio controls src={voiceover.dataUrl} className="h-9 w-full" />
                </div>
              ) : null}

              {generatedVisualCount > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {bundle.shots.map((shot) => {
                    const img = beatImages[shot.id];
                    if (!img) return null;
                    const shotApproved = shot.status === 'approved';
                    const shotRejected = shot.status === 'rejected' || shot.status === 'needs retry';
                    return (
                      <div
                        key={shot.id}
                        className={cn(
                          'overflow-hidden rounded-lg border bg-slate-950/80',
                          shotApproved
                            ? 'border-emerald-500/45'
                            : shotRejected
                              ? 'border-amber-500/45'
                              : 'border-slate-800'
                        )}
                      >
                        <img
                          src={img.dataUrl}
                          alt={`Scene ${shot.beatNumber} visual`}
                          className="w-full max-h-56 object-cover"
                        />
                        <div className="p-2.5 space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                            <span>Scene {String(shot.beatNumber).padStart(2, '0')} · {shot.durationSeconds}s</span>
                            <span
                              className={cn(
                                'font-sans font-medium',
                                shotApproved
                                  ? 'text-emerald-400'
                                  : shotRejected
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                              )}
                            >
                              {shotApproved ? 'Approved' : shotRejected ? 'Needs Redo' : 'Pending'}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-200 line-clamp-3">
                            “{shot.scriptExcerpt}”
                          </p>
                          {onUpdateShotStatus ? (
                            <div className="flex items-center gap-1.5 pt-1">
                              <Button
                                size="sm"
                                variant={shotApproved ? 'primary' : 'outline'}
                                disabled={busy || shotBusyId === shot.id}
                                onClick={() => void handleShotDecision(shot.id, 'approved')}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>{shotApproved ? 'Approved' : 'Approve Scene'}</span>
                              </Button>
                              <Button
                                size="sm"
                                variant={shotRejected ? 'secondary' : 'ghost'}
                                disabled={busy || shotBusyId === shot.id}
                                onClick={() => void handleShotDecision(shot.id, 'rejected')}
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Redo</span>
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Linked Export Packs (collapsed by default so visuals & audio stay front and center) */}
          {bundle.exportPacks.map((pack) => (
            <section
              key={pack.id}
              className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setShowRawMarkdown((v) => !v)}
                  className="flex items-center gap-2 text-xs font-semibold text-white hover:text-blue-300 cursor-pointer"
                >
                  <FileText className="h-4 w-4 text-slate-400" />
                  <span>Production Notes &amp; Export Pack</span>
                  {showRawMarkdown ? (
                    <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </button>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void copyText(`pack-${pack.id}`, pack.markdownContent)}
                  >
                    {copiedKey === `pack-${pack.id}` ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedKey === `pack-${pack.id}` ? 'Copied' : 'Copy'}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => downloadMarkdown(pack.title, pack.markdownContent)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .md</span>
                  </Button>
                </div>
              </div>
              {showRawMarkdown ? (
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-t border-slate-800 bg-slate-950/80 p-4 font-mono text-xs leading-relaxed text-slate-300">
                  {pack.markdownContent}
                </pre>
              ) : null}
            </section>
          ))}

          {/* Linked Video Project Script + Beats + Active Prompts + Logged Clips */}
          {bundle.videoProject ? (
            <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clapperboard className="h-4 w-4 text-blue-400" />
                  <h4 className="text-sm font-semibold text-white">
                    Video Project: {bundle.videoProject.title}
                  </h4>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  {bundle.videoProject.linkedBrand} · {bundle.videoProject.aspectRatio}
                </span>
              </div>

              {bundle.videoProject.scriptText ? (
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Full Narration / Script
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          `script-${bundle.videoProject?.id}`,
                          bundle.videoProject?.scriptText ?? ''
                        )
                      }
                      className="text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer"
                    >
                      {copiedKey === `script-${bundle.videoProject?.id}` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                    {bundle.videoProject.scriptText}
                  </p>
                </div>
              ) : null}

              {bundle.shots.length > 0 ? (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Beats &amp; Active Prompts ({bundle.shots.length})
                  </p>
                  {bundle.shots.map((shot) => {
                    const activePrompt = bundle.prompts.find(
                      (p) => p.shotId === shot.id && p.isApproved
                    );
                    const shotResults = bundle.results.filter((r) => r.shotId === shot.id);
                    return (
                      <div
                        key={shot.id}
                        className={cn(
                          'rounded-lg border bg-slate-950/70 p-3 space-y-2',
                          shot.status === 'approved'
                            ? 'border-emerald-500/40'
                            : shot.status === 'rejected' || shot.status === 'needs retry'
                              ? 'border-amber-500/40'
                              : 'border-slate-800'
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-white">
                            Scene {shot.beatNumber}: {shot.shotType}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'font-mono text-[11px]',
                                shot.status === 'approved'
                                  ? 'text-emerald-400'
                                  : shot.status === 'rejected' || shot.status === 'needs retry'
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                              )}
                            >
                              {shot.status}
                            </span>
                            {onUpdateShotStatus ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy || shotBusyId === shot.id}
                                  onClick={() => void handleShotDecision(shot.id, 'approved')}
                                  className="rounded border border-emerald-500/40 bg-emerald-950/30 px-2 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-900/40 cursor-pointer disabled:opacity-50"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busy || shotBusyId === shot.id}
                                  onClick={() => void handleShotDecision(shot.id, 'rejected')}
                                  className="rounded border border-amber-500/35 bg-amber-950/20 px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-900/30 cursor-pointer disabled:opacity-50"
                                >
                                  Redo
                                </button>
                              </>
                            ) : null}
                          </div>
                        </div>
                        {shot.scriptExcerpt ? (
                          <p className="text-xs text-slate-300">
                            &ldquo;{shot.scriptExcerpt}&rdquo;
                          </p>
                        ) : null}
                        <p className="text-xs text-slate-400">
                          {activePrompt?.fullPrompt || shot.shotDescription}
                        </p>
                        {shotResults.length > 0 ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {shotResults.map((res) =>
                              res.resultUrl && isSafeHttpUrl(res.resultUrl) ? (
                                <a
                                  key={res.id}
                                  href={res.resultUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-950/30 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-950/50"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>View Generated Clip ({res.rating}/5)</span>
                                </a>
                              ) : null
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-950/25 p-3 text-xs text-amber-200">
                  <span>
                    This video project has 0 beats and 0 prompts built yet. Build beats in Video Studio before approving.
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      onNavigate(
                        `/video-studio?tab=shots&projectId=${encodeURIComponent(
                          bundle.videoProject!.id
                        )}`
                      )
                    }
                  >
                    <span>Build Beats in Studio</span>
                  </Button>
                </div>
              )}
            </section>
          ) : null}

          {/* Linked Content Calendar Day Scenes */}
          {bundle.calendarRows.length > 0 && bundle.calendarRef ? (
            <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-indigo-400" />
                <h4 className="text-sm font-semibold text-white">
                  Content Calendar — Day {bundle.calendarRef.day} ({bundle.calendarRows.length}{' '}
                  scene{bundle.calendarRows.length === 1 ? '' : 's'})
                </h4>
              </div>
              <div className="space-y-2.5">
                {bundle.calendarRows.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white">
                        {row.scene} — {row.scenePurpose}
                      </span>
                      <span className="text-[11px] text-blue-300">{row.productionStatus}</span>
                    </div>
                    {row.onScreenText ? (
                      <p className="text-xs font-medium text-emerald-300">
                        On-screen: {row.onScreenText}
                      </p>
                    ) : null}
                    <p className="text-xs text-slate-400">
                      <span className="text-slate-500">Image:</span> {row.imagePrompt}
                    </p>
                    {row.animationPrompt ? (
                      <p className="text-xs text-slate-400">
                        <span className="text-slate-500">Motion:</span> {row.animationPrompt}
                      </p>
                    ) : null}
                    {row.assetUrl && isSafeHttpUrl(row.assetUrl) ? (
                      <a
                        href={row.assetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 pt-1 text-[11px] text-blue-400 hover:text-blue-300"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open Attached Asset</span>
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Linked AI Worker Output (from Mission Control) */}
          {bundle.aiRuns.length > 0 ? (
            <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-400" />
                <h4 className="text-sm font-semibold text-white">
                  AI Worker Outputs ({bundle.aiRuns.length})
                </h4>
              </div>
              {bundle.aiRuns.map((run) => (
                <div
                  key={run.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                      {run.workerRole} · {run.modelId}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(`run-${run.id}`, run.outputText)}
                      className="text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer"
                    >
                      {copiedKey === `run-${run.id}` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="max-h-56 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-slate-200">
                    {run.outputText}
                  </p>
                </div>
              ))}
            </section>
          ) : null}

          {/* Linked Workflow Task */}
          {bundle.task ? (
            <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <GitBranch className="h-4 w-4 text-cyan-400" />
                <span>Linked Workflow Task</span>
              </div>
              <p className="text-xs text-slate-300">
                Stage: <span className="font-medium text-white">{bundle.task.stage}</span> · Status:{' '}
                <span className="font-medium text-white">{bundle.task.status}</span> · Owner:{' '}
                <span className="font-medium text-white">{bundle.task.assignedAgent}</span>
              </p>
            </section>
          ) : null}

          {/* Honest Empty Output Hint if no linked deliverable payload exists yet */}
          {!hasRichOutput ? (
            <section className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-4 space-y-2">
              <p className="text-sm font-medium text-amber-200">
                No worker output is attached to this approval yet.
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                This task was moved into Approval before a worker generated scenes, audio, or a written deliverable.
                You can run it with a worker in Mission Control, build scenes in Video Studio, or click{' '}
                <strong>Abort &amp; Shred</strong> to clear it.
              </p>
            </section>
          ) : null}

          {/* Where to export or let workers regenerate */}
          <section className="flex flex-wrap gap-2 pt-1">
            {!bundle.videoProject && isVideoBriefWithoutProject && onSendToVideoStudio ? (
              <Button
                size="sm"
                variant="primary"
                disabled={convertingToVideo || busy}
                onClick={async () => {
                  setConvertingToVideo(true);
                  try {
                    await onSendToVideoStudio();
                  } finally {
                    setConvertingToVideo(false);
                  }
                }}
              >
                <Clapperboard className="h-3.5 w-3.5" />
                <span>
                  {convertingToVideo
                    ? 'Sending to Video Studio...'
                    : 'Send to Video Studio & Build Scenes'}
                </span>
              </Button>
            ) : null}
            {bundle.videoProject ? (
              <>
                <Button
                  size="sm"
                  variant={generatedVisualCount > 0 ? 'primary' : 'secondary'}
                  onClick={() =>
                    onNavigate(
                      `/video-studio?tab=stitch&projectId=${encodeURIComponent(bundle.videoProject!.id)}`
                    )
                  }
                >
                  <Clapperboard className="h-3.5 w-3.5" />
                  <span>Export Final Video (Stitcher)</span>
                </Button>
                {generatedVisualCount === 0 ? (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      onNavigate(
                        `/video-studio?tab=shots&projectId=${encodeURIComponent(bundle.videoProject!.id)}`
                      )
                    }
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>Produce with Workers</span>
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onNavigate(
                        `/video-studio?tab=shots&projectId=${encodeURIComponent(bundle.videoProject!.id)}`
                      )
                    }
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>Regenerate Specific Scenes</span>
                  </Button>
                )}
              </>
            ) : null}
            {bundle.calendarRef ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  onNavigate(
                    `/content-calendar?projectId=${encodeURIComponent(bundle.calendarRef!.projectId)}`
                  )
                }
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Open Calendar (Day {bundle.calendarRef.day})</span>
              </Button>
            ) : null}
            {bundle.task ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  onNavigate(`/workflow?taskId=${encodeURIComponent(bundle.task!.id)}`)
                }
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>Open in Workflow Map</span>
              </Button>
            ) : null}
            {!hasRichOutput && !bundle.videoProject ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  onNavigate(
                    `/mission-control?goal=${encodeURIComponent(approval.title)}`
                  )
                }
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Produce with Worker</span>
              </Button>
            ) : null}
          </section>
        </div>

        {/* Sticky Decision Footer */}
        {!isApproved || onAbort ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 bg-slate-900/90 px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              {onAbort ? (
                confirmAbort ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={aborting || busy}
                      onClick={async () => {
                        setAborting(true);
                        try {
                          await onAbort();
                        } finally {
                          setAborting(false);
                        }
                      }}
                      className="border-red-500/60 bg-red-950/60 text-red-200 hover:bg-red-900/70"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{aborting ? 'Shredding...' : 'Confirm Abort & Shred'}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={aborting}
                      onClick={() => setConfirmAbort(false)}
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={aborting || busy}
                    onClick={() => setConfirmAbort(true)}
                    className="border-red-500/45 bg-red-950/35 text-red-200 hover:border-red-400 hover:bg-red-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Abort &amp; Shred</span>
                  </Button>
                )
              ) : null}
            </div>

            {!isApproved ? (
              <div className="flex flex-wrap items-center gap-2.5">
                {approval.status !== 'Changes Requested' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || aborting}
                    onClick={() => void onDecide('Changes Requested')}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Request Changes</span>
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  disabled={busy || aborting}
                  onClick={() => void onDecide('Approved')}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {busy
                      ? 'Saving...'
                      : bundle.shots.length > 0
                        ? 'Approve All & Complete'
                        : 'Approve Deliverable'}
                  </span>
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

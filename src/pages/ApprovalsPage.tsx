import * as React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Clock,
  Eye,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { authorizedFetch } from '../packages/database/firebase.ts';
import { parseVideoProjectTag } from '../packages/domains/pipelineLinks.ts';
import {
  getAllProjectMediaSummary,
  subscribeMediaUpdates,
  type StoredBeatImage,
  type StoredProjectVoiceover,
} from '../packages/database/mediaStore.ts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../packages/ui/components.tsx';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import { useRouter } from '../packages/shared/router.tsx';
import { cn, formatShortDate } from '../packages/ui/utils.ts';
import {
  DeliverablePreviewDrawer,
  resolveApprovalBundle,
} from '../components/approvals/DeliverablePreviewDrawer.tsx';

const APPROVAL_SLOTS = [
  {
    id: 'slot-strategy',
    title: 'Strategic Launch Brief',
    deliverableType: 'Strategy',
    submittedBy: 'Executive Director',
    description:
      'Mission scope, milestone breakdown, and department resource allocation will appear here for sign-off.',
  },
  {
    id: 'slot-copy',
    title: 'Campaign Messaging & Copy Pack',
    deliverableType: 'Editorial',
    submittedBy: 'Copy Chief',
    description:
      'Landing page copy, offer positioning, and lifecycle email drafts await QA clearance before approval.',
  },
  {
    id: 'slot-creative',
    title: 'Creative & Visual Collateral',
    deliverableType: 'Creative',
    submittedBy: 'Graphic Designer',
    description:
      'Visual identity assets, campaign graphics, and video scripts appear here once completed.',
  },
];

export function ApprovalsPage() {
  const {
    approvals,
    decideApproval,
    videoProjects,
    videoShots,
    videoPrompts,
    videoResults,
    videoExportPacks,
    contentCalendarItems,
    missions,
    tasks,
    aiRuns,
    updateShot,
    addVideoProject,
    generateProjectShots,
    repairProjectShots,
    submitForApproval,
    abortVideoProject,
    abortApproval,
  } = useWorkspace();
  const { navigate, searchParams } = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [confirmAbortId, setConfirmAbortId] = React.useState<string | null>(null);
  const [abortingProjectId, setAbortingProjectId] = React.useState<string | null>(null);
  const [confirmApprovalAbortId, setConfirmApprovalAbortId] = React.useState<string | null>(null);
  const [abortingApprovalId, setAbortingApprovalId] = React.useState<string | null>(null);
  const [qaRunningProjectId, setQaRunningProjectId] = React.useState<string | null>(null);
  const [qaFailuresByProject, setQaFailuresByProject] = React.useState<
    Record<string, { score: number; summary: string; issues: string[] }>
  >({});
  const requestedPreviewId = searchParams.get('previewId');
  const [previewId, setPreviewId] = React.useState<string | null>(requestedPreviewId);

  React.useEffect(() => {
    if (requestedPreviewId) {
      setPreviewId(requestedPreviewId);
    }
  }, [requestedPreviewId]);
  const [syncNotice, setSyncNotice] = React.useState<string | null>(null);
  const [noticeVideoProjectId, setNoticeVideoProjectId] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [imagesByProject, setImagesByProject] = React.useState<
    Record<string, Record<string, StoredBeatImage>>
  >({});
  const [voiceByProject, setVoiceByProject] = React.useState<
    Record<string, StoredProjectVoiceover>
  >({});
  const [audioDecisions, setAudioDecisions] = React.useState<
    Record<string, 'pending' | 'approved' | 'rejected'>
  >(() => {
    try {
      const raw = window.localStorage.getItem('commandai_audio_approvals_v1');
      return raw ? (JSON.parse(raw) as Record<string, 'pending' | 'approved' | 'rejected'>) : {};
    } catch {
      return {};
    }
  });

  const videoProjectIdsKey = React.useMemo(
    () => videoProjects.map((p) => p.id).sort().join(','),
    [videoProjects]
  );

  React.useEffect(() => {
    const ids = videoProjects.map((p) => p.id);
    if (ids.length === 0) {
      setImagesByProject({});
      setVoiceByProject({});
      return;
    }
    let cancelled = false;
    const load = async () => {
      const summary = await getAllProjectMediaSummary(ids);
      if (!cancelled) {
        setImagesByProject(summary.imagesByProject);
        setVoiceByProject(summary.voiceByProject);
      }
    };
    void load();
    const unsub = subscribeMediaUpdates(() => {
      void load();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [videoProjectIdsKey]);

  const pendingItems = approvals.filter((a) => a.status === 'Pending');
  const changesItems = approvals.filter((a) => a.status === 'Changes Requested');
  const approvedItems = approvals.filter((a) => a.status === 'Approved');

  const convertBriefToVideoStudio = async (
    approval: (typeof approvals)[number],
    bundle: ReturnType<typeof resolveApprovalBundle>
  ): Promise<{ videoProjectId: string; shotCount: number } | null> => {
    if (bundle.videoProject) {
      return {
        videoProjectId: bundle.videoProject.id,
        shotCount: bundle.shots.length,
      };
    }
    const linkedMission = approval.missionId
      ? missions.find((m) => m.id === approval.missionId)
      : undefined;
    const rawScript =
      bundle.aiRuns[0]?.outputText ||
      linkedMission?.goal ||
      bundle.cleanSummary ||
      approval.title;
    const cleanTitle = approval.title
      .replace(/^Scope mission plan:\s*/i, '')
      .replace(/\*\*/g, '')
      .replace(/^PROJECT BRIEF\s*/i, '')
      .trim()
      .slice(0, 90) || 'Video Production';
    const isPainting = /painting|brushwork|artwork|artist|5\s*[x×]\s*8|40[-\s]?second/i.test(
      `${cleanTitle}\n${rawScript}`
    );
    const projectInput = {
      linkedBrand: 'General' as const,
      title: cleanTitle,
      videoTopic: cleanTitle,
      platform: (isPainting ? 'YouTube Shorts' : 'Instagram Reels') as 'YouTube Shorts' | 'Instagram Reels',
      aspectRatio: (isPainting ? '16:9' : '9:16') as '16:9' | '9:16',
      targetDuration: isPainting ? '40s (5 x 8s)' : '30s',
      targetAudience: 'General audience',
      tone: isPainting ? 'Contemplative, educational, authentic' : 'Clear, grounded, practical',
      visualStyle: isPainting
        ? 'Preserve exact original painting brushwork, medium, color palette, texture, and period features. No music — ambient sound + voiceover only.'
        : 'Clean editorial visuals matching the approved brief.',
      scriptText: rawScript.slice(0, 15000),
      creatorNotes: `Created from approved deliverable "${cleanTitle}".`,
    };
    const videoProjectId = await addVideoProject(projectInput);
    const gen = await generateProjectShots(videoProjectId, {
      useRuleFallback: true,
      heygenAvailable: false,
      projectOverride: projectInput,
    });
    return { videoProjectId, shotCount: gen.shotCount };
  };

  const handleDecision = async (
    approvalId: string,
    status: 'Approved' | 'Changes Requested'
  ) => {
    setBusyId(approvalId);
    setErrorMsg(null);
    setSyncNotice(null);
    setNoticeVideoProjectId(null);
    try {
      const targetApproval = approvals.find((a) => a.id === approvalId);
      const targetBundle = targetApproval
        ? resolveApprovalBundle(targetApproval, bundleData)
        : null;
      const res = await decideApproval(approvalId, status);
      const parts: string[] = [];
      if (res.updatedTasks > 0) {
        parts.push(
          `${res.updatedTasks} workflow task${res.updatedTasks === 1 ? '' : 's'} ${
            status === 'Approved' ? 'marked Done' : 'sent back to QA'
          }`
        );
      }
      if (res.updatedCalendarRows > 0) {
        parts.push(
          `${res.updatedCalendarRows} calendar scene${res.updatedCalendarRows === 1 ? '' : 's'} marked Stitched & ready to post`
        );
      }
      if (res.updatedVideoProject) {
        parts.push('video project marked completed');
      }

      if (status === 'Approved' && targetApproval && targetBundle && !targetBundle.videoProject) {
        const combinedText = `${targetApproval.title}\n${targetApproval.deliverableType}\n${targetBundle.cleanSummary}\n${targetBundle.aiRuns.map((r) => r.outputText).join('\n')}`;
        const looksLikeVideoBrief =
          /scene\s*\d|animation prompt|voice-?over|40[-\s]?second|5\s*[x×]\s*8|cinematic video|storyboard|video\s*&?\s*creative|video script/i.test(
            combinedText
          );
        if (looksLikeVideoBrief) {
          try {
            const converted = await convertBriefToVideoStudio(targetApproval, targetBundle);
            if (converted) {
              setNoticeVideoProjectId(converted.videoProjectId);
              parts.push(`created Video Studio project (${converted.shotCount} scenes)`);
            }
          } catch {
            // Keep approval success even if optional Video Studio handoff fails.
          }
        }
      }

      setSyncNotice(
        parts.length > 0
          ? `${status}: synced ${parts.join(', ')}.`
          : `Saved decision: ${status}.`
      );
    } catch {
      setErrorMsg('Unable to save your decision. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAbortApproval = async (approvalId: string) => {
    setAbortingApprovalId(approvalId);
    setErrorMsg(null);
    setSyncNotice(null);
    try {
      const event = await abortApproval(approvalId);
      setConfirmApprovalAbortId(null);
      if (previewId === approvalId) {
        setPreviewId(null);
      }
      setSyncNotice(
        `Aborted and shredded "${event.missionTitle}" via ${event.workerName} (${event.departmentName}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to abort and shred this deliverable.'
      );
    } finally {
      setAbortingApprovalId(null);
    }
  };

  const handleUpdateShotDecision = async (
    shotId: string,
    status: 'approved' | 'rejected'
  ) => {
    if (!selectedApproval || !selectedBundle?.videoProject) return;
    setErrorMsg(null);
    try {
      await updateShot(shotId, { status });
      const projId = selectedBundle.videoProject.id;
      const projVoice = voiceByProject[projId] ?? null;
      const audioOk = !projVoice || audioDecisions[projId] === 'approved';
      const allShotsApproved = selectedBundle.shots.every((s) =>
        s.id === shotId ? status === 'approved' : s.status === 'approved'
      );
      if (status === 'approved' && allShotsApproved && audioOk && selectedApproval.status !== 'Approved') {
        await handleDecision(selectedApproval.id, 'Approved');
        setSyncNotice('All scenes & audio approved — deliverable and linked task automatically marked Done.');
      } else {
        setSyncNotice(
          status === 'approved'
            ? 'Scene approved.'
            : 'Scene marked Needs Redo — open Video Studio anytime to swap or regenerate it.'
        );
      }
    } catch {
      setErrorMsg('Unable to update scene approval status.');
    }
  };

  const handleAudioDecision = async (decision: 'approved' | 'rejected') => {
    if (!selectedApproval || !selectedBundle?.videoProject) return;
    const projId = selectedBundle.videoProject.id;
    const next = { ...audioDecisions, [projId]: decision };
    setAudioDecisions(next);
    try {
      window.localStorage.setItem('commandai_audio_approvals_v1', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    const allShotsApproved =
      selectedBundle.shots.length > 0 &&
      selectedBundle.shots.every((s) => s.status === 'approved');
    if (decision === 'approved' && allShotsApproved && selectedApproval.status !== 'Approved') {
      await handleDecision(selectedApproval.id, 'Approved');
      setSyncNotice('All scenes & audio approved — deliverable and linked task automatically marked Done.');
    } else {
      setSyncNotice(
        decision === 'approved'
          ? 'Audio approved.'
          : 'Audio marked Needs Redo — re-record or upload a replacement in Video Studio.'
      );
    }
  };

  const bundleData = React.useMemo(
    () => ({
      videoProjects,
      videoShots,
      videoPrompts,
      videoResults,
      videoExportPacks,
      contentCalendarItems,
      tasks,
      aiRuns,
    }),
    [
      videoProjects,
      videoShots,
      videoPrompts,
      videoResults,
      videoExportPacks,
      contentCalendarItems,
      tasks,
      aiRuns,
    ]
  );

  const selectedApproval = previewId
    ? approvals.find((a) => a.id === previewId) ?? null
    : null;
  const selectedBundle = selectedApproval
    ? resolveApprovalBundle(selectedApproval, bundleData)
    : null;

  const renderApprovalCard = (item: (typeof approvals)[number]) => {
    const bundle = resolveApprovalBundle(item, bundleData);
    const isApproved = item.status === 'Approved';
    const isChanges = item.status === 'Changes Requested';
    const contentHintParts: string[] = [];
    if (bundle.exportPacks.length > 0) {
      contentHintParts.push(
        `${bundle.exportPacks.length} export pack${bundle.exportPacks.length === 1 ? '' : 's'}`
      );
    }
    if (bundle.shots.length > 0) {
      contentHintParts.push(`${bundle.shots.length} beat${bundle.shots.length === 1 ? '' : 's'}`);
    }
    if (bundle.calendarRows.length > 0) {
      contentHintParts.push(
        `${bundle.calendarRows.length} calendar scene${bundle.calendarRows.length === 1 ? '' : 's'}`
      );
    }
    if (bundle.aiRuns.length > 0) {
      contentHintParts.push(
        `${bundle.aiRuns.length} AI output${bundle.aiRuns.length === 1 ? '' : 's'}`
      );
    }

    return (
      <Card
        key={item.id}
        className={cn(
          isApproved
            ? 'border-emerald-500/35 bg-emerald-950/10'
            : isChanges
              ? 'border-amber-500/35 bg-amber-950/10'
              : ''
        )}
      >
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">{item.deliverableType}</span>
            <span
              className={cn(
                'inline-flex items-center gap-1 font-medium',
                isApproved
                  ? 'text-emerald-400'
                  : isChanges
                    ? 'text-amber-300'
                    : 'text-[#2563EB]'
              )}
            >
              {isApproved ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Clock className="h-3.5 w-3.5" />
              )}
              {item.status}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setPreviewId(item.id)}
            className="text-left text-base font-semibold text-white hover:text-blue-300 transition-colors cursor-pointer"
          >
            {item.title}
          </button>
          <p className="text-sm leading-relaxed text-slate-400">{bundle.cleanSummary}</p>

          {(() => {
            const projId = bundle.videoProject?.id;
            const projImages = projId ? imagesByProject[projId] ?? {} : {};
            const projVoice = projId ? voiceByProject[projId] ?? null : null;
            const thumbList = bundle.shots
              .map((s) => projImages[s.id])
              .filter(Boolean)
              .slice(0, 4);

            return (
              <>
                {thumbList.length > 0 ? (
                  <div className="grid grid-cols-4 gap-1.5">
                    {thumbList.map((img) => (
                      <img
                        key={img.key}
                        src={img.dataUrl}
                        alt="Worker-generated scene preview"
                        className="h-14 w-full rounded-md border border-slate-800 object-cover"
                      />
                    ))}
                  </div>
                ) : null}
                {projVoice ? (
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Voiceover recorded — click {isApproved ? 'View Output' : 'Review Deliverable'} to play</span>
                  </p>
                ) : null}
                {bundle.videoProject && bundle.shots.length === 0 ? (
                  <p className="text-[11px] font-medium text-amber-300">
                    Not produced yet — open Video Studio and click <strong>Let Workers Produce</strong>.
                  </p>
                ) : thumbList.length > 0 ? (
                  <p className="font-mono text-[11px] text-emerald-300">
                    {bundle.shots.filter((s) => s.status === 'approved').length}/{bundle.shots.length} scenes approved
                    {' · '}
                    {Object.keys(projImages).length}/{bundle.shots.length} visuals attached
                    {projVoice && projId
                      ? audioDecisions[projId] === 'approved'
                        ? ' · audio approved'
                        : ' · audio pending'
                      : ''}
                  </p>
                ) : contentHintParts.length > 0 ? (
                  <p className="font-mono text-[11px] text-blue-300">
                    Includes: {contentHintParts.join(' · ')}
                  </p>
                ) : (
                  <p className="text-[11px] text-amber-300/90">
                    No finished visuals or audio attached yet — click Review Deliverable to inspect.
                  </p>
                )}
              </>
            );
          })()}

          <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-500">
            <span>Submitted by {item.submittedBy}</span>
            <span className="font-mono tabular-nums">
              {formatShortDate(item.updatedAt || item.createdAt)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              size="sm"
              variant={isApproved ? 'secondary' : 'outline'}
              onClick={() => setPreviewId(item.id)}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{isApproved ? 'View Output' : 'Review Deliverable'}</span>
            </Button>

            {!isApproved ? (
              <>
                <Button
                  size="sm"
                  disabled={busyId === item.id || abortingApprovalId === item.id}
                  onClick={() => void handleDecision(item.id, 'Approved')}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{busyId === item.id ? 'Saving...' : 'Approve'}</span>
                </Button>
                {!isChanges ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === item.id || abortingApprovalId === item.id}
                    onClick={() =>
                      void handleDecision(item.id, 'Changes Requested')
                    }
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Changes</span>
                  </Button>
                ) : null}
              </>
            ) : null}

            {confirmApprovalAbortId === item.id ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={abortingApprovalId === item.id}
                  onClick={() => void handleAbortApproval(item.id)}
                  className="border-red-500/60 bg-red-950/50 text-red-200 hover:bg-red-900/60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{abortingApprovalId === item.id ? 'Shredding...' : 'Confirm Shred'}</span>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={abortingApprovalId === item.id}
                  onClick={() => setConfirmApprovalAbortId(null)}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={busyId === item.id || abortingApprovalId === item.id}
                onClick={() => setConfirmApprovalAbortId(item.id)}
                className="border-red-500/45 bg-red-950/30 text-red-200 hover:border-red-400 hover:bg-red-950/60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Abort</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Approval Center
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Click <strong>Review Deliverable</strong> or <strong>View Output</strong> to preview the finished scene images, play the voiceover audio, and approve or send back in one click.
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="text-blue-400">{pendingItems.length} pending</span>
          <span className="text-slate-600">·</span>
          <span className="text-emerald-400">{approvedItems.length} approved</span>
        </div>
      </div>

      {syncNotice ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-300">
          <span>{syncNotice}</span>
          <div className="flex items-center gap-2">
            {noticeVideoProjectId ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  navigate(
                    `/video-studio?tab=shots&projectId=${encodeURIComponent(noticeVideoProjectId)}`
                  )
                }
              >
                <Clapperboard className="h-3.5 w-3.5" />
                <span>Open in Video Studio</span>
              </Button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setSyncNotice(null);
                setNoticeVideoProjectId(null);
              }}
              className="text-emerald-200/80 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      ) : null}

      {/* Live Video Studio Progress Tracker */}
      {videoProjects.length > 0 ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clapperboard className="h-4 w-4 text-blue-400" />
                <span>Video Projects in Production (Not Yet QA-Cleared)</span>
              </CardTitle>
              <CardDescription className="mt-1">
                Every video must pass the QA Director check before it is promoted into your Approval queue below.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/video-studio?tab=export')}
            >
              <span>Open Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {videoProjects.map((proj) => {
              const shots = videoShots.filter((s) => s.videoProjectId === proj.id);
              const projImgs = imagesByProject[proj.id] ?? {};
              const projVoice = voiceByProject[proj.id] ?? null;
              const generatedVisuals = shots.filter((s) => Boolean(projImgs[s.id])).length;
              const thumbList = shots
                .map((s) => projImgs[s.id])
                .filter(Boolean)
                .slice(0, 4);
              const packs = videoExportPacks.filter(
                (e) => e.videoProjectId === proj.id
              ).length;
              const pct =
                shots.length > 0
                  ? Math.round((generatedVisuals / shots.length) * 100)
                  : 0;
              const linkedApproval = approvals.find(
                (a) =>
                  parseVideoProjectTag(a.summary) === proj.id ||
                  (a.status !== 'Approved' &&
                    a.title.trim().toLowerCase() === proj.title.trim().toLowerCase())
              );
              const isCompleted = proj.status === 'completed' || linkedApproval?.status === 'Approved';
              const isConfirmingAbort = confirmAbortId === proj.id;
              const isAborting = abortingProjectId === proj.id;
              const isRunningQa = qaRunningProjectId === proj.id;
              const qaFailure = qaFailuresByProject[proj.id] ?? null;

              return (
                <div
                  key={proj.id}
                  className={cn(
                    'flex flex-col gap-3 rounded-xl border p-4',
                    isCompleted
                      ? 'border-emerald-500/30 bg-emerald-950/10'
                      : qaFailure
                        ? 'border-amber-500/40 bg-amber-950/15'
                        : 'border-slate-800 bg-slate-950/70'
                  )}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-white">
                        {proj.title}
                      </p>
                      <span className="text-xs text-slate-500">
                        {proj.linkedBrand} · {proj.aspectRatio}
                      </span>
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approved
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
                      {shots.length === 0 ? (
                        <span className="font-sans font-medium text-amber-300">
                          Not produced yet — approve, edit brief, or abort below
                        </span>
                      ) : generatedVisuals === 0 ? (
                        <span className="font-sans font-medium text-blue-300">
                          {shots.length} scene{shots.length === 1 ? '' : 's'} planned — visuals not generated yet
                        </span>
                      ) : (
                        <span className="text-emerald-400">
                          {shots.filter((s) => s.status === 'approved').length}/{shots.length} approved · {generatedVisuals}/{shots.length} visuals
                        </span>
                      )}
                      <span>·</span>
                      <span className={projVoice ? 'text-emerald-400' : 'text-slate-500'}>
                        {projVoice ? 'Voiceover ready' : 'Voiceover pending'}
                      </span>
                      <span>·</span>
                      <span>{packs} delivery pack{packs === 1 ? '' : 's'}</span>
                    </div>
                    {thumbList.length > 0 ? (
                      <div className="flex items-center gap-1.5 pt-0.5">
                        {thumbList.map((img) => (
                          <img
                            key={img.key}
                            src={img.dataUrl}
                            alt="Scene preview"
                            className="h-10 w-16 rounded border border-slate-800 object-cover"
                          />
                        ))}
                      </div>
                    ) : null}
                    <div className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={cn(
                          'h-full transition-all',
                          generatedVisuals === 0 ? 'bg-amber-500/70' : 'bg-emerald-500'
                        )}
                        style={{ width: `${isCompleted ? 100 : pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {linkedApproval ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewId(linkedApproval.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{isCompleted ? 'View Output' : 'Review Scenes'}</span>
                      </Button>
                    ) : null}

                    {!isCompleted ? (
                      linkedApproval ? (
                        <Button
                          size="sm"
                          disabled={busyId === linkedApproval.id || isAborting}
                          onClick={() => void handleDecision(linkedApproval.id, 'Approved')}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={isRunningQa || isAborting}
                          onClick={async () => {
                            setQaRunningProjectId(proj.id);
                            setErrorMsg(null);
                            setSyncNotice(null);
                            try {
                              const res = await authorizedFetch('/api/v1/qa/review', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  title: proj.title,
                                  originalPrompt: proj.scriptText || proj.videoTopic || proj.title,
                                  outputType: 'video',
                                  scenes: shots.map((s) => {
                                    const matchedPrompt =
                                      videoPrompts.find((p) => p.shotId === s.id && p.isApproved) ||
                                      videoPrompts.find(
                                        (p) => p.shotId === s.id && p.toolProfileId === s.recommendedToolId
                                      ) ||
                                      videoPrompts.find((p) => p.shotId === s.id);
                                    return {
                                      beatNumber: s.beatNumber,
                                      shotType: s.shotType,
                                      scriptExcerpt: s.scriptExcerpt,
                                      shotDescription: s.shotDescription,
                                      durationSeconds: s.durationSeconds,
                                      styleNotes: s.styleNotes,
                                      negativePromptBase: s.negativePromptBase,
                                      audioNotes: matchedPrompt?.audioNotes,
                                    };
                                  }),
                                }),
                              });
                              const qa = (await res.json().catch(() => ({}))) as {
                                passed?: boolean;
                                score?: number;
                                summary?: string;
                                issues?: string[];
                                error?: string;
                              };
                              if (!res.ok || !qa.passed) {
                                setQaFailuresByProject((prev) => ({
                                  ...prev,
                                  [proj.id]: {
                                    score: Number(qa.score ?? 40),
                                    summary:
                                      qa.summary ||
                                      qa.error ||
                                      'QA blocked this video project. Fix the issues below or abort.',
                                    issues:
                                      Array.isArray(qa.issues) && qa.issues.length > 0
                                        ? qa.issues
                                        : [qa.error || 'Video scenes did not pass QA checks.'],
                                  },
                                }));
                                return;
                              }
                              setQaFailuresByProject((prev) => {
                                const next = { ...prev };
                                delete next[proj.id];
                                return next;
                              });
                              await submitForApproval({
                                title: proj.title,
                                deliverableType: 'Video Scenes & Audio',
                                summary: `QA Passed (${qa.score}/100): ${qa.summary}\n\n${shots.length} scene${shots.length === 1 ? '' : 's'} ready for review.`,
                                submittedBy: 'QA Director',
                                videoProjectId: proj.id,
                              });
                              setSyncNotice(
                                `QA Passed (${qa.score}/100)! "${proj.title}" moved into Ready for Your Approval below.`
                              );
                            } catch {
                              setErrorMsg('Unable to run QA check for this video project.');
                            } finally {
                              setQaRunningProjectId(null);
                            }
                          }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{isRunningQa ? 'Running QA...' : 'Run QA & Submit'}</span>
                        </Button>
                      )
                    ) : null}

                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        navigate(`/video-studio?tab=brief&projectId=${encodeURIComponent(proj.id)}`)
                      }
                    >
                      <span>Edit Brief</span>
                    </Button>

                    {!isCompleted ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          navigate(
                            generatedVisuals === 0
                              ? `/video-studio?tab=shots&projectId=${encodeURIComponent(proj.id)}`
                              : `/video-studio?tab=stitch&projectId=${encodeURIComponent(proj.id)}`
                          )
                        }
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        <span>{generatedVisuals === 0 ? 'Produce' : 'Export'}</span>
                      </Button>
                    ) : null}

                    {isConfirmingAbort ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isAborting}
                          onClick={async () => {
                            setAbortingProjectId(proj.id);
                            setErrorMsg(null);
                            try {
                              const res = await abortVideoProject(proj.id);
                              setConfirmAbortId(null);
                              setSyncNotice(
                                `Aborted & deleted "${proj.title}" (${res.deletedDocs} items removed${res.clearedApprovals > 0 ? `, ${res.clearedApprovals} pending approval cleared` : ''}).`
                              );
                            } catch {
                              setErrorMsg('Could not abort this video project. Please try again.');
                            } finally {
                              setAbortingProjectId(null);
                            }
                          }}
                          className="border-red-500/60 bg-red-950/50 text-red-200 hover:bg-red-900/60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{isAborting ? 'Aborting...' : 'Confirm Abort'}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isAborting}
                          onClick={() => setConfirmAbortId(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isAborting}
                        onClick={() => setConfirmAbortId(proj.id)}
                        className="border-red-500/45 bg-red-950/30 text-red-200 hover:border-red-400 hover:bg-red-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Abort</span>
                      </Button>
                    )}
                  </div>
                  </div>
                  {qaFailure ? (
                    <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-100">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          Blocked by QA ({qaFailure.score}/100) — Fix Before Approval
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setQaFailuresByProject((prev) => {
                              const next = { ...prev };
                              delete next[proj.id];
                              return next;
                            })
                          }
                          className="text-amber-200/75 hover:text-white cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                      <p>{qaFailure.summary}</p>
                      <ul className="list-disc space-y-0.5 pl-5 text-amber-200/90">
                        {qaFailure.issues.map((issue, idx) => (
                          <li key={idx}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      {/* Pending Review */}
      {pendingItems.length > 0 ? (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Ready for Your Approval — QA Passed ({pendingItems.length})
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {pendingItems.map(renderApprovalCard)}
          </div>
        </section>
      ) : null}

      {/* Changes Requested */}
      {changesItems.length > 0 ? (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-amber-300">
            Changes Requested ({changesItems.length})
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {changesItems.map(renderApprovalCard)}
          </div>
        </section>
      ) : null}

      {/* Approved Deliverables */}
      {approvedItems.length > 0 ? (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-emerald-400">
            Approved Deliverables ({approvedItems.length})
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {approvedItems.map(renderApprovalCard)}
          </div>
        </section>
      ) : null}

      {/* Empty State */}
      {approvals.length === 0 ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>No deliverables submitted for sign-off yet.</CardTitle>
              <CardDescription>
                Save a Production Pack from Video Studio (tab 6. Export Pack) or submit a deliverable from Workflow to review and approve it here.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => navigate('/video-studio')}>
                <Clapperboard className="h-4 w-4" />
                <span>Open Video Studio</span>
              </Button>
              <Button variant="outline" onClick={() => navigate('/mission-control')}>
                Issue a Mission
              </Button>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {APPROVAL_SLOTS.map((slot) => (
              <Card key={slot.id}>
                <CardContent className="p-6 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">{slot.deliverableType}</span>
                    <span className="text-slate-500">Awaiting Deliverable</span>
                  </div>
                  <h3 className="text-base font-semibold text-white">{slot.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-400">{slot.description}</p>
                  <div className="border-t border-slate-800 pt-3 text-xs text-slate-500">
                    Owner: {slot.submittedBy}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      ) : null}

      {selectedApproval && selectedBundle ? (
        <DeliverablePreviewDrawer
          approval={selectedApproval}
          bundle={selectedBundle}
          beatImages={
            selectedBundle.videoProject
              ? imagesByProject[selectedBundle.videoProject.id] ?? {}
              : {}
          }
          voiceover={
            selectedBundle.videoProject
              ? voiceByProject[selectedBundle.videoProject.id] ?? null
              : null
          }
          audioDecision={
            selectedBundle.videoProject
              ? audioDecisions[selectedBundle.videoProject.id] ?? 'pending'
              : 'pending'
          }
          busy={busyId === selectedApproval.id}
          onClose={() => setPreviewId(null)}
          onDecide={async (status) => {
            await handleDecision(selectedApproval.id, status);
          }}
          onUpdateShotStatus={handleUpdateShotDecision}
          onDecideAudio={handleAudioDecision}
          onSendToVideoStudio={async () => {
            const converted = await convertBriefToVideoStudio(selectedApproval, selectedBundle);
            if (converted) {
              setPreviewId(null);
              navigate(
                `/video-studio?tab=shots&projectId=${encodeURIComponent(converted.videoProjectId)}`
              );
            }
          }}
          onAbort={async () => {
            await handleAbortApproval(selectedApproval.id);
          }}
          onNavigate={(path) => {
            setPreviewId(null);
            navigate(path);
          }}
        />
      ) : null}
    </div>
  );
}

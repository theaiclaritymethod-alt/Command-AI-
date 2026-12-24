import * as React from 'react';
import { Check, Copy, Stethoscope, Wrench } from 'lucide-react';
import {
  VIDEO_FAILURE_TAGS,
  VIDEO_TOOL_PROFILES,
  type VideoDiagnosisDraftOutput,
  type VideoFailureTag,
  type VideoPromptDraftInput,
  type VideoToolId,
} from '../../packages/domains/videoStudio.ts';
import type {
  VideoGenerationResultRecord,
  VideoPromptRevisionRecord,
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
  EmptyState,
  Label,
  Textarea,
} from '../../packages/ui/components.tsx';

export function PromptDoctorTab({
  videoProjectId,
  shots,
  prompts,
  results,
  revisions,
  selectedShotId,
  prefillResult,
  onSelectShot,
  onRunDoctor,
  onPromoteRevisedPrompt,
  geminiUnavailableMsg,
  busy,
}: {
  videoProjectId: string;
  shots: VideoShotRecord[];
  prompts: VideoPromptVersionRecord[];
  results: VideoGenerationResultRecord[];
  revisions: VideoPromptRevisionRecord[];
  selectedShotId: string | null;
  prefillResult: VideoGenerationResultRecord | null;
  onSelectShot: (shotId: string) => void;
  onRunDoctor: (params: {
    shotId: string;
    originalPromptVersionId: string;
    originalPrompt: string;
    resultId: string;
    toolUsed: VideoToolId;
    failureTags: VideoFailureTag[];
    failureDescription: string;
    whatWorked: string;
    useRuleFallback: boolean;
  }) => Promise<VideoDiagnosisDraftOutput>;
  onPromoteRevisedPrompt: (params: {
    videoProjectId: string;
    shotId: string;
    variant: VideoPromptDraftInput;
  }) => Promise<void>;
  geminiUnavailableMsg: string | null;
  busy: boolean;
}) {
  const sortedShots = React.useMemo(
    () => [...shots].sort((a, b) => a.beatNumber - b.beatNumber),
    [shots]
  );
  const activeShot =
    sortedShots.find((s) => s.id === selectedShotId) ?? sortedShots[0] ?? null;

  const shotPrompts = React.useMemo(
    () => (activeShot ? prompts.filter((p) => p.shotId === activeShot.id) : []),
    [prompts, activeShot]
  );
  const shotResults = React.useMemo(
    () => (activeShot ? results.filter((r) => r.shotId === activeShot.id) : []),
    [results, activeShot]
  );
  const shotRevisions = React.useMemo(
    () => (activeShot ? revisions.filter((r) => r.shotId === activeShot.id) : []),
    [revisions, activeShot]
  );

  const [toolUsed, setToolUsed] = React.useState<VideoToolId>('heygen');
  const [originalPromptId, setOriginalPromptId] = React.useState('');
  const [originalPromptText, setOriginalPromptText] = React.useState('');
  const [resultId, setResultId] = React.useState('');
  const [failureTags, setFailureTags] = React.useState<VideoFailureTag[]>([]);
  const [failureDescription, setFailureDescription] = React.useState('');
  const [whatWorked, setWhatWorked] = React.useState('');
  const [latestOutput, setLatestOutput] = React.useState<VideoDiagnosisDraftOutput | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [promotedNotice, setPromotedNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!activeShot) return;
    if (prefillResult && prefillResult.shotId === activeShot.id) {
      setToolUsed(prefillResult.toolProfileId);
      setResultId(prefillResult.id);
      setFailureTags(prefillResult.failureTags);
      setFailureDescription(prefillResult.whatFailed);
      setWhatWorked(prefillResult.whatWorked);
      const matched = shotPrompts.find((p) => p.id === prefillResult.promptVersionId);
      setOriginalPromptId(matched?.id ?? '');
      setOriginalPromptText(matched?.fullPrompt ?? activeShot.shotDescription);
      return;
    }
    const defaultPrompt =
      shotPrompts.find((p) => p.isApproved) ||
      shotPrompts.find((p) => p.toolProfileId === activeShot.recommendedToolId) ||
      shotPrompts[0];
    setToolUsed(activeShot.recommendedToolId);
    setOriginalPromptId(defaultPrompt?.id ?? '');
    setOriginalPromptText(defaultPrompt?.fullPrompt ?? activeShot.shotDescription);
    setResultId(shotResults[0]?.id ?? '');
  }, [activeShot?.id, prefillResult?.id]);

  if (!activeShot) {
    return (
      <EmptyState
        title="No shot beats to diagnose"
        description="Generate beats in Brief first. When an external video clip has artifacts or lip-sync issues, Prompt Doctor rewrites it here."
      />
    );
  }

  const toggleTag = (tag: VideoFailureTag) => {
    setFailureTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 10 ? [...prev, tag] : prev
    );
  };

  const handleDiagnose = async (useRuleFallback: boolean) => {
    setPromotedNotice(null);
    const out = await onRunDoctor({
      shotId: activeShot.id,
      originalPromptVersionId: originalPromptId,
      originalPrompt: originalPromptText,
      resultId,
      toolUsed,
      failureTags,
      failureDescription,
      whatWorked,
      useRuleFallback,
    });
    setLatestOutput(out);
  };

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const promotePrompt = async (label: string, fullPrompt: string, negativePrompt: string) => {
    await onPromoteRevisedPrompt({
      videoProjectId,
      shotId: activeShot.id,
      variant: {
        toolProfileId: toolUsed,
        versionLabel: label,
        fullPrompt,
        negativePrompt,
        cameraNotes: activeShot.cameraMovement,
        motionNotes: 'Stabilized by Prompt Doctor',
        audioNotes: toolUsed === 'heygen' ? 'Shortened pause-safe HeyGen dialogue' : 'Voice-over friendly',
        continuityNotes: `Beat ${activeShot.beatNumber} revised fix`,
        isApproved: true,
      },
    });
    setPromotedNotice(`Saved & approved "${label}" for Beat ${activeShot.beatNumber}.`);
  };

  const activeDisplay = latestOutput ?? shotRevisions[0] ?? null;

  return (
    <div className="space-y-6">
      {geminiUnavailableMsg ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-900/60 bg-amber-950/30 px-5 py-4 sm:flex-row sm:items-center">
          <p className="text-xs text-amber-200">
            {geminiUnavailableMsg} You can still run structured built-in Prompt Doctor rules immediately.
          </p>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void handleDiagnose(true)}
          >
            Run Built-In Doctor Rules
          </Button>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Prompt Doctor Diagnosis</CardTitle>
          <CardDescription>
            Paste the prompt that underperformed, tag the visual or lip-sync problem, and generate Main Revised, Safer Simplified, and Cinematic Enhanced versions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="pd-beat">Shot Beat</Label>
              <select
                id="pd-beat"
                value={activeShot.id}
                onChange={(e) => onSelectShot(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
              >
                {sortedShots.map((s) => (
                  <option key={s.id} value={s.id}>
                    Beat {String(s.beatNumber).padStart(2, '0')} · {s.shotType}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pd-tool">Tool Used</Label>
              <select
                id="pd-tool"
                value={toolUsed}
                onChange={(e) => setToolUsed(e.target.value as VideoToolId)}
                className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
              >
                {VIDEO_TOOL_PROFILES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pd-prompt-ver">Source Prompt</Label>
              <select
                id="pd-prompt-ver"
                value={originalPromptId}
                onChange={(e) => {
                  const id = e.target.value;
                  setOriginalPromptId(id);
                  const found = shotPrompts.find((p) => p.id === id);
                  if (found) setOriginalPromptText(found.fullPrompt);
                }}
                className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
              >
                <option value="">Custom prompt below</option>
                {shotPrompts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.toolProfileId} · {p.versionLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pd-orig">Prompt That Failed</Label>
            <Textarea
              id="pd-orig"
              rows={3}
              value={originalPromptText}
              onChange={(e) => setOriginalPromptText(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pd-fail">What Went Wrong</Label>
              <Textarea
                id="pd-fail"
                rows={2}
                placeholder="Describe artifacts, lip-sync mismatch, camera shake, or brand drift..."
                value={failureDescription}
                onChange={(e) => setFailureDescription(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pd-keep">What Worked (Preserve This)</Label>
              <Textarea
                id="pd-keep"
                rows={2}
                placeholder="Lighting, wardrobe, tone, or framing to keep intact..."
                value={whatWorked}
                onChange={(e) => setWhatWorked(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Observed Failure Tags</Label>
            <div className="flex flex-wrap gap-1.5">
              {VIDEO_FAILURE_TAGS.map((tag) => {
                const active = failureTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                      active
                        ? 'border-[#2563EB] bg-blue-950/60 text-blue-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-800 pt-4">
            <Button
              variant="secondary"
              disabled={busy || !originalPromptText.trim()}
              onClick={() => void handleDiagnose(true)}
            >
              <Wrench className="h-4 w-4" />
              <span>Diagnose with Rules</span>
            </Button>
            <Button
              disabled={busy || !originalPromptText.trim()}
              onClick={() => void handleDiagnose(false)}
            >
              <Stethoscope className="h-4 w-4" />
              <span>{busy ? 'Diagnosing...' : 'Run Prompt Doctor with AI'}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {promotedNotice ? (
        <p className="text-xs font-medium text-emerald-400">{promotedNotice}</p>
      ) : null}

      {activeDisplay ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Root-Cause Diagnosis &amp; Tool Guidance</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-slate-300">
              <p className="leading-relaxed">{activeDisplay.diagnosis}</p>
              {activeDisplay.changeNotes ? (
                <p className="text-slate-400">Changes: {activeDisplay.changeNotes}</p>
              ) : null}
              {activeDisplay.toolSpecificTips ? (
                <p className="text-[#60A5FA]">Tool Tip: {activeDisplay.toolSpecificTips}</p>
              ) : null}
              {activeDisplay.revisedNegativePrompt ? (
                <p className="text-slate-400">
                  Revised Negative Prompt: {activeDisplay.revisedNegativePrompt}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {[
              {
                key: 'revised',
                title: 'Main Revised Prompt',
                label: 'v2.0 (Doctor Fix)',
                text: activeDisplay.revisedPrompt,
              },
              {
                key: 'safer',
                title: 'Safer Simplified Version',
                label: 'v2.0 (Safer Framing)',
                text: activeDisplay.saferVersion,
              },
              {
                key: 'cinematic',
                title: 'Cinematic Enhanced Version',
                label: 'v2.0 (Cinematic)',
                text: activeDisplay.cinematicVersion,
              },
            ].map((item) => (
              <Card key={item.key}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">{item.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <pre className="whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-3 font-sans text-xs leading-relaxed text-slate-200">
                    {item.text}
                  </pre>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCopy(item.key, item.text)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copiedKey === item.key ? 'Copied' : 'Copy'}</span>
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void promotePrompt(
                          item.label,
                          item.text,
                          activeDisplay.revisedNegativePrompt
                        )
                      }
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Save as v2.0 Active</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

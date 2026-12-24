import * as React from 'react';
import { ExternalLink, Stethoscope } from 'lucide-react';
import {
  VIDEO_FAILURE_TAGS,
  VIDEO_TOOL_PROFILES,
  type VideoFailureTag,
  type VideoResultStatus,
  type VideoToolId,
} from '../../packages/domains/videoStudio.ts';
import type {
  VideoGenerationResultRecord,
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
  Input,
  Label,
  Textarea,
} from '../../packages/ui/components.tsx';

const RESULT_STATUSES: VideoResultStatus[] = ['generated', 'approved', 'needs retry', 'rejected'];

export function ResultsLabTab({
  videoProjectId,
  shots,
  prompts,
  results,
  selectedShotId,
  onSelectShot,
  onLogResult,
  onSendToDoctor,
  busy,
}: {
  videoProjectId: string;
  shots: VideoShotRecord[];
  prompts: VideoPromptVersionRecord[];
  results: VideoGenerationResultRecord[];
  selectedShotId: string | null;
  onSelectShot: (shotId: string) => void;
  onLogResult: (params: {
    videoProjectId: string;
    shotId: string;
    promptVersionId: string;
    toolProfileId: VideoToolId;
    resultUrl: string;
    screenshotUrl: string;
    rating: number;
    whatWorked: string;
    whatFailed: string;
    failureTags: VideoFailureTag[];
    status: VideoResultStatus;
  }) => Promise<void>;
  onSendToDoctor: (result: VideoGenerationResultRecord) => void;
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

  const [toolUsed, setToolUsed] = React.useState<VideoToolId>('heygen');
  const [promptVersionId, setPromptVersionId] = React.useState('');
  const [resultUrl, setResultUrl] = React.useState('');
  const [screenshotUrl, setScreenshotUrl] = React.useState('');
  const [rating, setRating] = React.useState(4);
  const [status, setStatus] = React.useState<VideoResultStatus>('approved');
  const [whatWorked, setWhatWorked] = React.useState('');
  const [whatFailed, setWhatFailed] = React.useState('');
  const [selectedTags, setSelectedTags] = React.useState<VideoFailureTag[]>([]);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!activeShot) return;
    setToolUsed(activeShot.recommendedToolId);
    const matching =
      shotPrompts.find((p) => p.isApproved) ||
      shotPrompts.find((p) => p.toolProfileId === activeShot.recommendedToolId) ||
      shotPrompts[0];
    setPromptVersionId(matching?.id ?? '');
  }, [activeShot?.id, shotPrompts.length]);

  if (!activeShot) {
    return (
      <EmptyState
        title="No shot beats to test yet"
        description="Draft your Shot Deck first, then log rendered HeyGen, Vibes AI, or Flow outputs here."
      />
    );
  }

  const toggleTag = (tag: VideoFailureTag) => {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 10) return prev;
      return [...prev, tag];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    await onLogResult({
      videoProjectId,
      shotId: activeShot.id,
      promptVersionId,
      toolProfileId: toolUsed,
      resultUrl,
      screenshotUrl,
      rating,
      whatWorked,
      whatFailed,
      failureTags: selectedTags,
      status,
    });
    setResultUrl('');
    setScreenshotUrl('');
    setWhatWorked('');
    setWhatFailed('');
    setSelectedTags([]);
    setNotice(`Result logged for Beat ${activeShot.beatNumber} and beat status updated to "${status}".`);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Log External Generation Outcome</CardTitle>
          <CardDescription>
            Record rendered clips from HeyGen, Symphony, Vibes AI, Google Flow, or Arena AI. Logging a result updates the beat status automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="rl-beat">Beat</Label>
                <select
                  id="rl-beat"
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
                <Label htmlFor="rl-tool">Tool Used</Label>
                <select
                  id="rl-tool"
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
                <Label htmlFor="rl-prompt">Prompt Version</Label>
                <select
                  id="rl-prompt"
                  value={promptVersionId}
                  onChange={(e) => setPromptVersionId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  <option value="">Manual / Custom Prompt</option>
                  {shotPrompts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.toolProfileId} · {p.versionLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="rl-url">Generated Clip / Share URL</Label>
                <Input
                  id="rl-url"
                  placeholder="https://app.heygen.com/videos/..."
                  value={resultUrl}
                  onChange={(e) => setResultUrl(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rl-rating">Quality Rating (1–5)</Label>
                <select
                  id="rl-rating"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 tabular-nums"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rl-status">Outcome Status</Label>
                <select
                  id="rl-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as VideoResultStatus)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 capitalize"
                >
                  {RESULT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rl-worked">What Worked</Label>
                <Textarea
                  id="rl-worked"
                  rows={2}
                  placeholder="e.g., Voice pacing felt warm and natural, studio framing was clean..."
                  value={whatWorked}
                  onChange={(e) => setWhatWorked(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rl-failed">What Failed (if retrying)</Label>
                <Textarea
                  id="rl-failed"
                  rows={2}
                  placeholder="e.g., Slight lip-sync drift on long acronym, background shifted..."
                  value={whatFailed}
                  onChange={(e) => setWhatFailed(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Failure Tags (select up to 10 if issues occurred)</Label>
              <div className="flex flex-wrap gap-1.5">
                {VIDEO_FAILURE_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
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

            {notice ? <p className="text-xs font-medium text-emerald-400">{notice}</p> : null}

            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving...' : 'Log Generation Result'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h3 className="font-display text-sm font-semibold text-white">
          Logged Results ({results.length})
        </h3>
        {results.length === 0 ? (
          <EmptyState
            title="No logged clips yet"
            description="When you render a shot in HeyGen or Vibes AI, log the clip URL and rating above to track QA across beats."
          />
        ) : (
          results.map((res) => {
            const shot = sortedShots.find((s) => s.id === res.shotId);
            return (
              <Card key={res.id}>
                <CardContent className="p-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-400">
                      <span className="font-semibold text-white tabular-nums">
                        Beat {shot?.beatNumber ?? '?'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#60A5FA]">{res.toolProfileId}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums text-slate-200">{res.rating} / 5</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize text-slate-200">{res.status}</span>
                    </div>
                    {res.whatWorked ? (
                      <p className="text-slate-300">Worked: {res.whatWorked}</p>
                    ) : null}
                    {res.whatFailed ? (
                      <p className="text-amber-300">Issue: {res.whatFailed}</p>
                    ) : null}
                    {res.failureTags.length > 0 ? (
                      <p className="text-slate-400">Tags: {res.failureTags.join(', ')}</p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {res.resultUrl ? (
                      <a
                        href={res.resultUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Clip</span>
                      </a>
                    ) : null}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onSendToDoctor(res)}
                    >
                      <Stethoscope className="h-3.5 w-3.5" />
                      <span>Send to Prompt Doctor</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

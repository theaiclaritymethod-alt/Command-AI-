import * as React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  VIDEO_SHOT_TYPES,
  VIDEO_TOOL_PROFILES,
  type VideoAspectRatio,
  type VideoShotDraftInput,
  type VideoShotStatus,
  type VideoToolId,
} from '../../packages/domains/videoStudio.ts';
import type { StoredBeatImage } from '../../packages/database/mediaStore.ts';
import type {
  VideoPromptVersionRecord,
  VideoShotRecord,
} from '../../packages/shared/types.ts';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  Textarea,
} from '../../packages/ui/components.tsx';

const SHOT_STATUSES: Array<'all' | VideoShotStatus> = [
  'all',
  'idea',
  'prompt ready',
  'generated',
  'approved',
  'needs retry',
  'rejected',
];

function statusTextClass(status: VideoShotStatus): string {
  if (status === 'approved') return 'text-emerald-400';
  if (status === 'needs retry' || status === 'rejected') return 'text-amber-300';
  if (status === 'prompt ready' || status === 'generated') return 'text-[#60A5FA]';
  return 'text-slate-400';
}

export function ShotDeckTab({
  projectAspectRatio,
  hasScript = true,
  shots,
  prompts,
  beatImages = {},
  generatingShotId = null,
  onGenerateBeatImage,
  onUploadBeatImage,
  onRemoveBeatImage,
  onAddManualShot,
  onUpdateShot,
  onRemoveShot,
  onGenerateShots,
  onOpenBrief,
  onOpenVariants,
  onOpenDoctor,
  busy,
}: {
  projectAspectRatio: VideoAspectRatio;
  hasScript?: boolean;
  shots: VideoShotRecord[];
  prompts: VideoPromptVersionRecord[];
  beatImages?: Record<string, StoredBeatImage>;
  generatingShotId?: string | null;
  onGenerateBeatImage?: (shot: VideoShotRecord) => Promise<void>;
  onUploadBeatImage?: (shot: VideoShotRecord, file: File) => Promise<void>;
  onRemoveBeatImage?: (shot: VideoShotRecord) => Promise<void>;
  onAddManualShot: (shot: VideoShotDraftInput) => Promise<void>;
  onUpdateShot: (
    shotId: string,
    patch: Partial<{
      shotDescription: string;
      shotType: string;
      durationSeconds: number;
      recommendedToolId: VideoToolId;
      status: VideoShotStatus;
      editorNotes: string;
    }>
  ) => Promise<void>;
  onRemoveShot: (shotId: string) => Promise<void>;
  onGenerateShots?: (useRuleFallback: boolean) => Promise<void>;
  onOpenBrief?: () => void;
  onOpenVariants: (shotId: string) => void;
  onOpenDoctor: (shotId: string) => void;
  busy: boolean;
}) {
  const [statusFilter, setStatusFilter] = React.useState<'all' | VideoShotStatus>('all');
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [openAdvancedIds, setOpenAdvancedIds] = React.useState<Record<string, boolean>>({});
  const [editDesc, setEditDesc] = React.useState('');
  const [editNotes, setEditNotes] = React.useState('');
  const [editDuration, setEditDuration] = React.useState(6);
  const [editTool, setEditTool] = React.useState<VideoToolId>('heygen');

  const [newExcerpt, setNewExcerpt] = React.useState('');
  const [newGoal, setNewGoal] = React.useState('');
  const [newDesc, setNewDesc] = React.useState('');
  const [newType, setNewType] = React.useState<string>(VIDEO_SHOT_TYPES[0]);
  const [newTool, setNewTool] = React.useState<VideoToolId>('heygen');
  const [newDuration, setNewDuration] = React.useState(6);

  const sortedShots = React.useMemo(
    () => [...shots].sort((a, b) => a.beatNumber - b.beatNumber),
    [shots]
  );

  const filteredShots = React.useMemo(
    () =>
      statusFilter === 'all'
        ? sortedShots
        : sortedShots.filter((s) => s.status === statusFilter),
    [sortedShots, statusFilter]
  );

  const handleCopyBestPrompt = async (shot: VideoShotRecord) => {
    const shotPrompts = prompts.filter((p) => p.shotId === shot.id);
    const best =
      shotPrompts.find((p) => p.isApproved) ||
      shotPrompts.find((p) => p.toolProfileId === shot.recommendedToolId) ||
      shotPrompts[0];
    if (!best) return;
    await navigator.clipboard.writeText(best.fullPrompt);
    setCopiedId(shot.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) return;
    const nextBeat = sortedShots.reduce((m, s) => Math.max(m, s.beatNumber), 0) + 1;
    await onAddManualShot({
      beatNumber: nextBeat,
      scriptExcerpt: newExcerpt.trim() || newDesc.trim(),
      visualGoal: newGoal.trim() || 'Support video narrative clearly',
      shotDescription: newDesc.trim(),
      shotType: newType,
      durationSeconds: Math.min(120, Math.max(1, Number(newDuration) || 6)),
      aspectRatio: projectAspectRatio,
      cameraMovement: newTool === 'heygen' ? 'Static medium close-up' : 'Slow push-in',
      mainSubject: newTool === 'heygen' ? 'Saved HeyGen avatar presenter' : 'Editorial subject',
      environment: 'Clean studio or natural workspace',
      lighting: 'Soft diffused daylight',
      mood: 'Calm, steady, grounded',
      styleNotes: 'Follow active project brand guardrail',
      negativePromptBase: 'watermarks, distorted faces, extra fingers, readable text',
      recommendedToolId: newTool,
      backupToolId: newTool === 'heygen' ? 'symphony' : 'vibes-ai',
    });
    setNewExcerpt('');
    setNewGoal('');
    setNewDesc('');
    setShowAddForm(false);
  };

  const startEdit = (shot: VideoShotRecord) => {
    setEditingId(shot.id);
    setEditDesc(shot.shotDescription);
    setEditNotes(shot.editorNotes);
    setEditDuration(shot.durationSeconds);
    setEditTool(shot.recommendedToolId);
  };

  const saveEdit = async (shotId: string) => {
    await onUpdateShot(shotId, {
      shotDescription: editDesc,
      editorNotes: editNotes,
      durationSeconds: Math.min(120, Math.max(1, Number(editDuration) || 6)),
      recommendedToolId: editTool,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {SHOT_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <Button size="sm" onClick={() => setShowAddForm((v) => !v)}>
          <Plus className="h-4 w-4" />
          <span>{showAddForm ? 'Close Form' : 'Add Manual Beat'}</span>
        </Button>
      </div>

      {showAddForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Add Manual Shot Beat</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateManual} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ms-type">Shot Type</Label>
                  <select
                    id="ms-type"
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                  >
                    {VIDEO_SHOT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ms-tool">Primary Tool</Label>
                  <select
                    id="ms-tool"
                    value={newTool}
                    onChange={(e) => setNewTool(e.target.value as VideoToolId)}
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
                  <Label htmlFor="ms-dur">Duration (Seconds)</Label>
                  <Input
                    id="ms-dur"
                    type="number"
                    min={1}
                    max={120}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ms-excerpt">Spoken Line / Script Excerpt</Label>
                <Input
                  id="ms-excerpt"
                  placeholder="Exact spoken sentence or caption for this beat..."
                  value={newExcerpt}
                  onChange={(e) => setNewExcerpt(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ms-desc">Shot Visual Description</Label>
                  <Textarea
                    id="ms-desc"
                    rows={2}
                    required
                    placeholder="Describe what appears on screen..."
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ms-goal">Visual Goal</Label>
                  <Textarea
                    id="ms-goal"
                    rows={2}
                    placeholder="Why this beat matters emotionally or practically..."
                    value={newGoal}
                    onChange={(e) => setNewGoal(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setShowAddForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  Add Beat &amp; Auto-Draft Prompts
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {filteredShots.length === 0 ? (
        shots.length === 0 ? (
          <EmptyState
            title="This video has no beats or prompts yet"
            description={
              hasScript
                ? 'Generate structured shot beats and starter tool prompts right now using Built-In Studio Rules (instant, no API key needed) or AI.'
                : 'You have not added a script yet. Build starter beats from the project title now, or open 1. Brief to paste your script first.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                {onGenerateShots ? (
                  <>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => void onGenerateShots(true)}
                    >
                      <Wand2 className="h-4 w-4" />
                      <span>{busy ? 'Building Beats...' : 'Build Instant Beats & Prompts'}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void onGenerateShots(false)}
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>Generate with AI</span>
                    </Button>
                  </>
                ) : null}
                {onOpenBrief ? (
                  <Button size="sm" variant="outline" onClick={onOpenBrief}>
                    <span>Open 1. Brief</span>
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAddForm(true)}
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Manual Beat</span>
                </Button>
              </div>
            }
          />
        ) : (
          <EmptyState
            title={`No beats match "${statusFilter}"`}
            description={`This video has ${shots.length} beat${shots.length === 1 ? '' : 's'} total, none currently set to "${statusFilter}".`}
            action={
              <Button size="sm" variant="secondary" onClick={() => setStatusFilter('all')}>
                <span>Show All Beats ({shots.length})</span>
              </Button>
            }
          />
        )
      ) : (
        <div className="space-y-3">
          {filteredShots.map((shot) => {
            const shotPrompts = prompts.filter((p) => p.shotId === shot.id);
            const approvedPrompt = shotPrompts.find((p) => p.isApproved);
            const toolProfile = VIDEO_TOOL_PROFILES.find((t) => t.id === shot.recommendedToolId);
            const isEditing = editingId === shot.id;
            const img = beatImages[shot.id];
            const isGeneratingThis = generatingShotId === shot.id;
            const advancedOpen = Boolean(openAdvancedIds[shot.id]);

            return (
              <Card key={shot.id}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex flex-col gap-4 md:flex-row md:items-start">
                    {/* Actual Worker-Generated Visual Preview */}
                    <div
                      className={`shrink-0 max-w-full overflow-hidden rounded-lg border border-slate-800 bg-slate-950 ${
                        projectAspectRatio === '9:16'
                          ? 'w-28 aspect-[9/16]'
                          : projectAspectRatio === '1:1'
                            ? 'w-28 aspect-square'
                            : 'w-44 aspect-video'
                      }`}
                    >
                      {img ? (
                        img.dataUrl.endsWith('.mp4') || img.mimeType === 'video/mp4' ? (
                          <video
                            src={img.dataUrl}
                            className="h-full w-full object-cover"
                            muted
                            loop
                            autoPlay
                            playsInline
                          />
                        ) : (
                          <img
                            src={img.dataUrl}
                            alt={`Generated visual for Beat ${shot.beatNumber}`}
                            className="h-full w-full object-cover"
                          />
                        )
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[11px] text-slate-500">
                          <ImageIcon className="h-4 w-4 text-slate-600" />
                          <span>No visual yet</span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            <span className="font-mono font-semibold text-white tabular-nums">
                              Beat {String(shot.beatNumber).padStart(2, '0')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-200">{shot.shotType}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{shot.durationSeconds}s</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-medium capitalize ${
                                img ? 'text-emerald-400' : statusTextClass(shot.status)
                              }`}
                            >
                              {img
                                ? img.modelUsed === 'user-upload'
                                  ? 'Uploaded image'
                                  : 'Visual ready'
                                : shot.status}
                            </span>
                            {shot.recommendedToolId !== 'heygen' &&
                            shot.shotType.toLowerCase().includes('faceless') ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-amber-300">Faceless fallback</span>
                              </>
                            ) : null}
                          </div>
                          <p className="text-sm font-medium text-slate-100">
                            “{shot.scriptExcerpt}”
                          </p>
                          <p className="text-xs text-slate-400">{shot.shotDescription}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {onUploadBeatImage ? (
                            <>
                              <input
                                id={`beat-upload-${shot.id}`}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    void onUploadBeatImage(shot, file);
                                  }
                                  e.target.value = '';
                                }}
                              />
                              <Button
                                size="sm"
                                variant={img ? 'outline' : 'secondary'}
                                disabled={busy}
                                onClick={() =>
                                  document.getElementById(`beat-upload-${shot.id}`)?.click()
                                }
                              >
                                <Upload className="h-3.5 w-3.5" />
                                <span>{img ? 'Replace Image' : 'Upload Image'}</span>
                              </Button>
                            </>
                          ) : null}
                          {img && onRemoveBeatImage ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => void onRemoveBeatImage(shot)}
                              title="Remove beat image"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                            </Button>
                          ) : null}
                          {onGenerateBeatImage ? (
                            <Button
                              size="sm"
                              variant={img ? 'outline' : 'primary'}
                              disabled={Boolean(generatingShotId) || busy}
                              onClick={() => void onGenerateBeatImage(shot)}
                            >
                              {isGeneratingThis ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Wand2 className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {isGeneratingThis
                                  ? 'Generating...'
                                  : img
                                    ? 'Regenerate AI'
                                    : 'Generate AI'}
                              </span>
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setOpenAdvancedIds((prev) => ({
                                ...prev,
                                [shot.id]: !prev[shot.id],
                              }))
                            }
                          >
                            {advancedOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            <span>Advanced</span>
                          </Button>
                        </div>
                      </div>

                      {advancedOpen ? (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                          <span className="text-[11px] text-slate-500 mr-1">
                            Manual prompt tools ({toolProfile?.name ?? shot.recommendedToolId}):
                          </span>
                          <select
                            aria-label={`Beat ${shot.beatNumber} status`}
                            value={shot.status}
                            onChange={(e) =>
                              void onUpdateShot(shot.id, {
                                status: e.target.value as VideoShotStatus,
                              })
                            }
                            className="h-8 rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs text-slate-200"
                          >
                            {SHOT_STATUSES.filter((s) => s !== 'all').map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={shotPrompts.length === 0}
                            onClick={() => void handleCopyBestPrompt(shot)}
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>{copiedId === shot.id ? 'Copied' : 'Copy Prompt'}</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onOpenVariants(shot.id)}
                          >
                            <Layers className="h-3.5 w-3.5" />
                            <span>Variants ({shotPrompts.length})</span>
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => onOpenDoctor(shot.id)}>
                            <Stethoscope className="h-3.5 w-3.5" />
                            <span>Doctor</span>
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-3 border-t border-slate-800 pt-3">
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        <div className="space-y-1">
                          <Label>Recommended Tool</Label>
                          <select
                            value={editTool}
                            onChange={(e) => setEditTool(e.target.value as VideoToolId)}
                            className="flex h-9 w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100"
                          >
                            {VIDEO_TOOL_PROFILES.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label>Duration (s)</Label>
                          <Input
                            type="number"
                            min={1}
                            max={120}
                            value={editDuration}
                            onChange={(e) => setEditDuration(Number(e.target.value))}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label>Shot Description</Label>
                        <Textarea
                          rows={2}
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Editor Notes</Label>
                        <Input
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notes for NLE assembly or voice pacing..."
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                        <Button size="sm" disabled={busy} onClick={() => void saveEdit(shot.id)}>
                          Save Beat
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                      <p className="text-slate-300">{shot.shotDescription}</p>
                      <p>
                        Camera: {shot.cameraMovement} · Subject: {shot.mainSubject}
                      </p>
                      {approvedPrompt ? (
                        <p className="text-slate-400 truncate">
                          Active Variant ({approvedPrompt.toolProfileId} · {approvedPrompt.versionLabel}):{' '}
                          <span className="text-slate-300">{approvedPrompt.fullPrompt}</span>
                        </p>
                      ) : null}
                      {shot.editorNotes ? (
                        <p className="text-slate-300">Editor note: {shot.editorNotes}</p>
                      ) : null}
                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => startEdit(shot)}
                          className="text-xs font-medium text-[#60A5FA] hover:text-blue-300"
                        >
                          Edit Beat
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRemoveShot(shot.id)}
                          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

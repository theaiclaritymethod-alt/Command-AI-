import * as React from 'react';
import { Check, Copy, Sparkles, Wrench } from 'lucide-react';
import {
  VIDEO_TOOL_PROFILES,
  type VideoToolId,
} from '../../packages/domains/videoStudio.ts';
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
  Label,
  Textarea,
} from '../../packages/ui/components.tsx';

export function PromptVariantsTab({
  shots,
  prompts,
  selectedShotId,
  onSelectShot,
  onGenerateVariants,
  onEditPrompt,
  onApproveVariant,
  geminiUnavailableMsg,
  busy,
}: {
  shots: VideoShotRecord[];
  prompts: VideoPromptVersionRecord[];
  selectedShotId: string | null;
  onSelectShot: (shotId: string) => void;
  onGenerateVariants: (shotId: string, useRuleFallback: boolean) => Promise<void>;
  onEditPrompt: (
    promptId: string,
    patch: Partial<{
      fullPrompt: string;
      negativePrompt: string;
      cameraNotes: string;
      motionNotes: string;
      audioNotes: string;
      continuityNotes: string;
    }>
  ) => Promise<void>;
  onApproveVariant: (shotId: string, promptId: string) => Promise<void>;
  geminiUnavailableMsg: string | null;
  busy: boolean;
}) {
  const sortedShots = React.useMemo(
    () => [...shots].sort((a, b) => a.beatNumber - b.beatNumber),
    [shots]
  );

  const activeShot =
    sortedShots.find((s) => s.id === selectedShotId) ?? sortedShots[0] ?? null;

  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [editingPromptId, setEditingPromptId] = React.useState<string | null>(null);
  const [draftFull, setDraftFull] = React.useState('');
  const [draftNeg, setDraftNeg] = React.useState('');
  const [draftCamera, setDraftCamera] = React.useState('');
  const [draftAudio, setDraftAudio] = React.useState('');

  const shotPrompts = React.useMemo(() => {
    if (!activeShot) return [];
    const order: VideoToolId[] = ['heygen', 'vibes-ai', 'google-flow', 'arena-ai', 'symphony'];
    return prompts
      .filter((p) => p.shotId === activeShot.id)
      .sort((a, b) => {
        if (a.isApproved !== b.isApproved) return a.isApproved ? -1 : 1;
        return order.indexOf(a.toolProfileId) - order.indexOf(b.toolProfileId);
      });
  }, [prompts, activeShot]);

  if (!activeShot) {
    return (
      <EmptyState
        title="No shot beats available"
        description="Create or generate shot beats in the Brief or Shot Deck tabs first, then engineer tool-specific variants here."
      />
    );
  }

  const handleCopy = async (prompt: VideoPromptVersionRecord) => {
    const text = prompt.negativePrompt
      ? `${prompt.fullPrompt}\n\nNegative Prompt: ${prompt.negativePrompt}`
      : prompt.fullPrompt;
    await navigator.clipboard.writeText(text);
    setCopiedId(prompt.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const beginEdit = (p: VideoPromptVersionRecord) => {
    setEditingPromptId(p.id);
    setDraftFull(p.fullPrompt);
    setDraftNeg(p.negativePrompt);
    setDraftCamera(p.cameraNotes);
    setDraftAudio(p.audioNotes);
  };

  const saveEdit = async (promptId: string) => {
    await onEditPrompt(promptId, {
      fullPrompt: draftFull,
      negativePrompt: draftNeg,
      cameraNotes: draftCamera,
      audioNotes: draftAudio,
    });
    setEditingPromptId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor="pv-shot-select" className="text-xs text-slate-400">
            Active Beat
          </Label>
          <select
            id="pv-shot-select"
            value={activeShot.id}
            onChange={(e) => onSelectShot(e.target.value)}
            className="h-9 rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100"
          >
            {sortedShots.map((s) => (
              <option key={s.id} value={s.id}>
                Beat {String(s.beatNumber).padStart(2, '0')} · {s.shotType} ({s.recommendedToolId})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void onGenerateVariants(activeShot.id, true)}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Draft Rules Variants</span>
          </Button>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => void onGenerateVariants(activeShot.id, false)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{busy ? 'Generating...' : 'Regenerate with AI'}</span>
          </Button>
        </div>
      </div>

      {geminiUnavailableMsg ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-900/60 bg-amber-950/30 px-5 py-4 sm:flex-row sm:items-center">
          <p className="text-xs text-amber-200">
            {geminiUnavailableMsg} Use built-in template variants to keep moving without waiting.
          </p>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void onGenerateVariants(activeShot.id, true)}
          >
            Draft Rules Variants Instead
          </Button>
        </div>
      ) : null}

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-5 py-3 text-xs text-slate-300">
        <span className="font-semibold text-white">Beat {activeShot.beatNumber} Script:</span> “
        {activeShot.scriptExcerpt}”
        <span className="mx-2 text-slate-600" aria-hidden="true">
          ·
        </span>
        <span className="text-slate-400">
          Recommended: {activeShot.recommendedToolId} · Backup: {activeShot.backupToolId}
        </span>
      </div>

      {shotPrompts.length === 0 ? (
        <EmptyState
          title="No tool prompt variants yet for this beat"
          description="Generate variants above to inspect side-by-side prompts for HeyGen, Vibes AI, Google Flow, Arena AI, and Symphony."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {shotPrompts.map((variant) => {
            const profile = VIDEO_TOOL_PROFILES.find((t) => t.id === variant.toolProfileId);
            const isRecommended = variant.toolProfileId === activeShot.recommendedToolId;
            const isEditing = editingPromptId === variant.id;

            return (
              <Card
                key={variant.id}
                className={
                  variant.isApproved
                    ? 'border-[#2563EB]'
                    : variant.toolProfileId === 'heygen'
                      ? 'border-slate-700'
                      : undefined
                }
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                        <span>{profile?.name ?? variant.toolProfileId}</span>
                        <span className="text-xs font-normal text-slate-400">
                          {variant.versionLabel}
                        </span>
                      </CardTitle>
                      <p className="mt-1 text-xs text-slate-400">
                        {profile?.category}
                        {isRecommended ? ' · Recommended for beat' : ''}
                        {variant.isApproved ? ' · Approved Active' : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCopy(variant)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>{copiedId === variant.id ? 'Copied' : 'Copy'}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant={variant.isApproved ? 'primary' : 'secondary'}
                        disabled={busy || variant.isApproved}
                        onClick={() => void onApproveVariant(activeShot.id, variant.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{variant.isApproved ? 'Approved' : 'Approve'}</span>
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-xs">
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label>Full Prompt</Label>
                        <Textarea
                          rows={5}
                          value={draftFull}
                          onChange={(e) => setDraftFull(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Negative Prompt</Label>
                        <Textarea
                          rows={2}
                          value={draftNeg}
                          onChange={(e) => setDraftNeg(e.target.value)}
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label>Camera Notes</Label>
                          <Textarea
                            rows={2}
                            value={draftCamera}
                            onChange={(e) => setDraftCamera(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Audio / Voice Notes</Label>
                          <Textarea
                            rows={2}
                            value={draftAudio}
                            onChange={(e) => setDraftAudio(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setEditingPromptId(null)}>
                          Cancel
                        </Button>
                        <Button size="sm" disabled={busy} onClick={() => void saveEdit(variant.id)}>
                          Save Variant
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <pre className="whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-3 font-sans text-xs leading-relaxed text-slate-200">
                        {variant.fullPrompt}
                      </pre>
                      {variant.negativePrompt ? (
                        <p className="text-slate-400">
                          <span className="font-medium text-slate-300">Negative:</span>{' '}
                          {variant.negativePrompt}
                        </p>
                      ) : null}
                      <div className="space-y-1 text-slate-400">
                        {variant.cameraNotes ? <p>Camera: {variant.cameraNotes}</p> : null}
                        {variant.motionNotes ? <p>Motion: {variant.motionNotes}</p> : null}
                        {variant.audioNotes ? <p>Audio: {variant.audioNotes}</p> : null}
                        {variant.continuityNotes ? (
                          <p>Continuity: {variant.continuityNotes}</p>
                        ) : null}
                      </div>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => beginEdit(variant)}
                          className="text-xs font-medium text-[#60A5FA] hover:text-blue-300"
                        >
                          Edit Prompt Text
                        </button>
                      </div>
                    </>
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

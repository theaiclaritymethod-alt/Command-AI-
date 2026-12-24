import * as React from 'react';
import { CheckSquare, Copy, Download, Save } from 'lucide-react';
import { buildProductionPackMarkdown } from '../../packages/domains/videoStudio.ts';
import type {
  VideoExportPackRecord,
  VideoGenerationResultRecord,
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
  EmptyState,
  Input,
  Label,
} from '../../packages/ui/components.tsx';

export function ExportPackTab({
  project,
  shots,
  prompts,
  results,
  exportPacks,
  onOpenShotsTab,
  onSaveExportPack,
  busy,
}: {
  project: VideoProjectRecord;
  shots: VideoShotRecord[];
  prompts: VideoPromptVersionRecord[];
  results: VideoGenerationResultRecord[];
  exportPacks: VideoExportPackRecord[];
  onOpenShotsTab?: () => void;
  onSaveExportPack: (params: {
    videoProjectId: string;
    title: string;
    markdownContent: string;
    approvedShotCount: number;
    totalShotCount: number;
    submitForApproval: boolean;
  }) => Promise<void>;
  busy: boolean;
}) {
  const [onlyApproved, setOnlyApproved] = React.useState(false);
  const [submitForApproval, setSubmitForApproval] = React.useState(true);
  const [packTitle, setPackTitle] = React.useState(`${project.title} — Production Pack`);
  const [copied, setCopied] = React.useState(false);
  const [savedMsg, setSavedMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setPackTitle(`${project.title} — Production Pack`);
    setSavedMsg(null);
  }, [project.id, project.title]);

  const compiled = React.useMemo(() => {
    const promptsByShotId: Record<string, VideoPromptVersionRecord[]> = {};
    prompts.forEach((p) => {
      if (!promptsByShotId[p.shotId]) promptsByShotId[p.shotId] = [];
      promptsByShotId[p.shotId].push(p);
    });
    const resultsByShotId: Record<string, VideoGenerationResultRecord[]> = {};
    results.forEach((r) => {
      if (!resultsByShotId[r.shotId]) resultsByShotId[r.shotId] = [];
      resultsByShotId[r.shotId].push(r);
    });

    return buildProductionPackMarkdown({
      project,
      shots,
      promptsByShotId,
      resultsByShotId,
      onlyApproved,
    });
  }, [project, shots, prompts, results, onlyApproved]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(compiled.markdownContent);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = (content: string, title: string) => {
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'production-pack';
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const emptyProject = shots.length === 0;
  const noApprovedBeats = onlyApproved && compiled.approvedShotCount === 0;
  const cannotSubmitForApproval = submitForApproval && (emptyProject || noApprovedBeats);

  const handleSavePack = async () => {
    if (cannotSubmitForApproval) return;
    setSavedMsg(null);
    await onSaveExportPack({
      videoProjectId: project.id,
      title: packTitle.trim() || `${project.title} — Production Pack`,
      markdownContent: compiled.markdownContent,
      approvedShotCount: compiled.approvedShotCount,
      totalShotCount: compiled.totalShotCount,
      submitForApproval,
    });
    setSavedMsg(
      submitForApproval
        ? 'Production Pack saved to Firestore and submitted to Approval Center.'
        : 'Production Pack saved to Firestore.'
    );
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Production Pack Compiler</CardTitle>
          <CardDescription>
            Generate a clean Markdown brief with standardized NLE filenames, approved prompts, HeyGen spoken lines, and your 10-step editing checklist.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ep-title">Production Pack Title</Label>
              <Input
                id="ep-title"
                value={packTitle}
                onChange={(e) => setPackTitle(e.target.value)}
              />
            </div>

            <div className="flex flex-col justify-end gap-2 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyApproved}
                  onChange={(e) => setOnlyApproved(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-950"
                />
                <span>Include Approved Shots Only ({compiled.approvedShotCount} / {compiled.totalShotCount})</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={submitForApproval}
                  onChange={(e) => setSubmitForApproval(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-950"
                />
                <span>Also submit Pack to CommandAI Approval Center</span>
              </label>
            </div>
          </div>

          {cannotSubmitForApproval ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-950/25 px-4 py-3 text-xs text-amber-200">
              <span>
                {emptyProject
                  ? 'No beats or prompts yet — you cannot submit an empty video for approval. Build beats first in 2. Shot Deck.'
                  : '0 approved beats match "Include Approved Shots Only". Approve at least one beat in 2. Shot Deck or uncheck the filter.'}
              </span>
              {onOpenShotsTab ? (
                <Button size="sm" variant="secondary" onClick={onOpenShotsTab}>
                  <span>Go to 2. Shot Deck</span>
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" variant="outline" onClick={() => void handleCopy()}>
              <Copy className="h-3.5 w-3.5" />
              <span>{copied ? 'Copied Markdown' : 'Copy Markdown'}</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleDownload(compiled.markdownContent, packTitle)}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download .md</span>
            </Button>
            <Button
              size="sm"
              disabled={busy || cannotSubmitForApproval}
              onClick={() => void handleSavePack()}
            >
              {submitForApproval ? (
                <CheckSquare className="h-3.5 w-3.5" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>
                {busy
                  ? 'Saving...'
                  : submitForApproval
                    ? 'Save & Submit for Approval'
                    : 'Save Snapshot'}
              </span>
            </Button>
          </div>

          {savedMsg ? <p className="text-xs font-medium text-emerald-400">{savedMsg}</p> : null}

          <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-200">
            {compiled.markdownContent}
          </pre>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h3 className="font-display text-sm font-semibold text-white">
          Saved Production Packs ({exportPacks.length})
        </h3>
        {exportPacks.length === 0 ? (
          <EmptyState
            title="No saved packs yet"
            description="Click Save Snapshot or Save & Submit for Approval above to store an immutable version of this Production Pack."
          />
        ) : (
          exportPacks.map((pack) => (
            <Card key={pack.id}>
              <CardContent className="p-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-slate-100">{pack.title}</p>
                  <p className="text-slate-400 tabular-nums">
                    {pack.approvedShotCount} / {pack.totalShotCount} approved beats
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDownload(pack.markdownContent, pack.title)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .md</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

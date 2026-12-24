import * as React from 'react';
import {
  Check,
  Copy,
  FileSpreadsheet,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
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
import { parsePromptCsv, type SavedPromptPreset } from '../../packages/domains/prompts.ts';
import type { CreateSavedPromptInput } from '../../packages/database/promptsRepository.ts';
import type {
  SavedPromptEffectiveness,
  SavedPromptRecord,
  SavedPromptStatus,
} from '../../packages/shared/types.ts';

interface SavedPromptsSectionProps {
  prompts: SavedPromptRecord[];
  search: string;
  onImportMasterPrompts: () => Promise<{ count: number }>;
  onImportCsvPrompts: (items: SavedPromptPreset[]) => Promise<{ count: number }>;
  onAddPrompt: (input: CreateSavedPromptInput) => Promise<string>;
  onUpdatePrompt: (
    promptId: string,
    patch: Partial<CreateSavedPromptInput>
  ) => Promise<void>;
  onRemovePrompt: (promptId: string) => Promise<void>;
  onUseInMission: (prompt: SavedPromptRecord) => void;
}

const PROMPT_STATUSES: SavedPromptStatus[] = [
  'Master Template',
  'Active',
  'Draft',
  'Archived',
];

const PROMPT_RATINGS: SavedPromptEffectiveness[] = [
  '5 Stars',
  '4 Stars',
  '3 Stars',
  '2 Stars',
  '1 Star',
];

export function SavedPromptsSection({
  prompts,
  search,
  onImportMasterPrompts,
  onImportCsvPrompts,
  onAddPrompt,
  onUpdatePrompt,
  onRemovePrompt,
  onUseInMission,
}: SavedPromptsSectionProps) {
  const [categoryFilter, setCategoryFilter] = React.useState<string>('All');
  const [projectFilter, setProjectFilter] = React.useState<string>('All');
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [showCsvImport, setShowCsvImport] = React.useState(false);
  const [csvText, setCsvText] = React.useState('');
  const [importingMaster, setImportingMaster] = React.useState(false);
  const [importingCsv, setImportingCsv] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [busyPromptId, setBusyPromptId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const csvFileRef = React.useRef<HTMLInputElement | null>(null);

  // Add prompt form fields
  const [name, setName] = React.useState('');
  const [promptBody, setPromptBody] = React.useState('');
  const [category, setCategory] = React.useState('Marketing & Advertising');
  const [tags, setTags] = React.useState('');
  const [aiTool, setAiTool] = React.useState('Claude');
  const [projectScope, setProjectScope] = React.useState('General');
  const [status, setStatus] = React.useState<SavedPromptStatus>('Master Template');
  const [effectiveness, setEffectiveness] =
    React.useState<SavedPromptEffectiveness>('5 Stars');

  const hasMasterBundle = prompts.some(
    (p) => p.name.toLowerCase() === 'crowdfunding story writer'
  );

  const categories = React.useMemo(() => {
    const distinct = Array.from(new Set(prompts.map((p) => p.category))).sort();
    return ['All', ...distinct];
  }, [prompts]);

  const projectsList = React.useMemo(() => {
    const distinct = Array.from(new Set(prompts.map((p) => p.projectScope))).sort();
    return ['All', ...distinct];
  }, [prompts]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return prompts.filter((item) => {
      const matchesCat = categoryFilter === 'All' || item.category === categoryFilter;
      const matchesProj =
        projectFilter === 'All' || item.projectScope === projectFilter;
      const matchesSearch =
        q === '' ||
        item.name.toLowerCase().includes(q) ||
        item.prompt.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tags.toLowerCase().includes(q) ||
        item.aiTool.toLowerCase().includes(q) ||
        item.projectScope.toLowerCase().includes(q);
      return matchesCat && matchesProj && matchesSearch;
    });
  }, [prompts, categoryFilter, projectFilter, search]);

  const handleImportMaster = async () => {
    setImportingMaster(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const { count } = await onImportMasterPrompts();
      setFeedback(
        `Saved ${count} master prompts into your Knowledge Base and enabled them in Mission Control and Video Studio.`
      );
    } catch {
      setErrorMsg('Unable to import the 12 saved prompts. Please try again.');
    } finally {
      setImportingMaster(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCsvText(text);
      setShowCsvImport(true);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const parsed = parsePromptCsv(csvText);
    if (parsed.length === 0) {
      setErrorMsg(
        'No valid prompts found. Expected CSV columns: Prompt Name, The Prompt, Category, Tags, AI Tool / Model, Project, Status, Effectiveness.'
      );
      return;
    }

    setImportingCsv(true);
    try {
      const { count } = await onImportCsvPrompts(parsed);
      setCsvText('');
      setShowCsvImport(false);
      setFeedback(`Imported ${count} prompt(s) from CSV into your Prompt Library.`);
    } catch {
      setErrorMsg('Unable to import prompts from CSV. Check length and try again.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleCreatePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    if (!name.trim() || !promptBody.trim()) {
      setErrorMsg('Prompt Name and The Prompt text are required.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddPrompt({
        name: name.trim(),
        prompt: promptBody.trim(),
        category: category.trim() || 'General',
        tags: tags.trim(),
        aiTool: aiTool.trim() || 'Claude',
        projectScope: projectScope.trim() || 'General',
        status,
        effectiveness,
      });
      setName('');
      setPromptBody('');
      setTags('');
      setShowAddForm(false);
      setFeedback(`Saved prompt "${name.trim()}" to Knowledge Base.`);
    } catch {
      setErrorMsg('Unable to save prompt. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPrompt = async (item: SavedPromptRecord) => {
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === item.id ? null : cur));
      }, 1800);
    } catch {
      setErrorMsg('Clipboard copy failed.');
    }
  };

  const handleStatusChange = async (
    item: SavedPromptRecord,
    nextStatus: SavedPromptStatus
  ) => {
    setBusyPromptId(item.id);
    try {
      await onUpdatePrompt(item.id, { status: nextStatus });
    } finally {
      setBusyPromptId(null);
    }
  };

  const handleDelete = async (item: SavedPromptRecord) => {
    setBusyPromptId(item.id);
    try {
      await onRemovePrompt(item.id);
    } finally {
      setBusyPromptId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="font-display text-lg font-semibold text-white">
              Master Prompt Library
            </h3>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              {prompts.length} {prompts.length === 1 ? 'prompt' : 'prompts'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Reusable prompt templates synced to Knowledge, Mission Control, and Video Studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!hasMasterBundle ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleImportMaster()}
              disabled={importingMaster}
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {importingMaster ? 'Importing Prompts...' : 'Import Saved Prompts (12)'}
              </span>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() => csvFileRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            <span>Upload CSV</span>
          </Button>
          <input
            ref={csvFileRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFileUpload}
            className="hidden"
          />
          <Button
            size="sm"
            variant={showCsvImport ? 'ghost' : 'outline'}
            onClick={() => {
              setShowCsvImport((v) => !v);
              setShowAddForm(false);
            }}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{showCsvImport ? 'Close CSV' : 'Paste CSV'}</span>
          </Button>
          <Button
            size="sm"
            variant={showAddForm ? 'ghost' : 'outline'}
            onClick={() => {
              setShowAddForm((v) => !v);
              setShowCsvImport(false);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>{showAddForm ? 'Close Form' : 'Add Prompt'}</span>
          </Button>
        </div>
      </div>

      {feedback ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs text-blue-400">
          {feedback}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      ) : null}

      {showCsvImport ? (
        <Card>
          <CardHeader>
            <CardTitle>Import Prompts from CSV</CardTitle>
            <CardDescription>
              Paste CSV rows with columns: Prompt Name, The Prompt, Category, Tags, AI Tool / Model, Project, Status, Effectiveness.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleImportCsv(e)} className="space-y-4">
              <Textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder='Prompt Name,The Prompt,Category,Tags,AI Tool / Model,Project,Status,Effectiveness'
                className="font-mono text-xs leading-relaxed"
              />
              <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowCsvImport(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={importingCsv}>
                  {importingCsv ? 'Importing CSV...' : 'Import Prompts'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {showAddForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Add Saved Prompt</CardTitle>
            <CardDescription>
              Save a reusable template for Mission Control, Video Studio, or external tools like Claude and Gemini.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreatePrompt(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="prm-name">Prompt Name</Label>
                  <Input
                    id="prm-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Crowdfunding Story Writer"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prm-cat">Category</Label>
                  <Input
                    id="prm-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Marketing & Advertising"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prm-proj">Project</Label>
                  <Input
                    id="prm-proj"
                    value={projectScope}
                    onChange={(e) => setProjectScope(e.target.value)}
                    placeholder="General or Kindness Corner"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="prm-tags">Tags</Label>
                  <Input
                    id="prm-tags"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="#brand-voice, #content-creation"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prm-tool">AI Tool / Model</Label>
                  <Input
                    id="prm-tool"
                    value={aiTool}
                    onChange={(e) => setAiTool(e.target.value)}
                    placeholder="Claude, Gemini"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="prm-status">Status</Label>
                    <select
                      id="prm-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as SavedPromptStatus)}
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                    >
                      {PROMPT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prm-eff">Rating</Label>
                    <select
                      id="prm-eff"
                      value={effectiveness}
                      onChange={(e) =>
                        setEffectiveness(e.target.value as SavedPromptEffectiveness)
                      }
                      className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                    >
                      {PROMPT_RATINGS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prm-body">The Prompt</Label>
                <Textarea
                  id="prm-body"
                  rows={4}
                  value={promptBody}
                  onChange={(e) => setPromptBody(e.target.value)}
                  placeholder="Write the full reusable prompt with [PLACEHOLDERS]..."
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAddForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Prompt'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {prompts.length === 0 ? (
        <EmptyState
          title="No saved prompts imported yet"
          description="Import your 12 master prompts (Crowdfunding, Video Scripts, Voice Identity, Automation, Cloud Security, and Kindness Corner Typography) so they can be copied or launched anywhere in CommandAI."
          action={
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => void handleImportMaster()}
                disabled={importingMaster}
              >
                {importingMaster ? 'Importing Prompts...' : 'Import Saved Prompts (12)'}
              </Button>
              <Button variant="secondary" onClick={() => setShowAddForm(true)}>
                Add Custom Prompt
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {projectsList.length > 2 ? (
              <select
                aria-label="Filter prompts by project"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="h-9 rounded-lg border border-slate-800 bg-slate-900 px-3 text-xs text-slate-200 focus-visible:outline-none focus-visible:border-[#2563EB]"
              >
                {projectsList.map((proj) => (
                  <option key={proj} value={proj}>
                    {proj === 'All' ? 'All Projects' : proj}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900 px-6 py-8 text-center text-sm text-slate-400">
              No saved prompts match this filter or search query.
            </div>
          ) : (
            <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900">
              {filtered.map((item) => {
                const isBusy = busyPromptId === item.id;
                return (
                  <div key={item.id} className="p-5 space-y-3">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="text-slate-200 font-medium">
                            {item.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.projectScope}</span>
                          {item.aiTool ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.aiTool}</span>
                            </>
                          ) : null}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-amber-400">
                            {item.effectiveness}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-white">{item.name}</h4>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Status for ${item.name}`}
                          value={item.status}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleStatusChange(
                              item,
                              e.target.value as SavedPromptStatus
                            )
                          }
                          className="h-8 rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs font-medium text-[#2563EB] focus-visible:outline-none focus-visible:border-[#2563EB]"
                        >
                          {PROMPT_STATUSES.map((s) => (
                            <option key={s} value={s} className="text-slate-100">
                              {s}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          disabled={isBusy}
                          onClick={() => void handleDelete(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs leading-relaxed text-slate-200">
                      {item.prompt}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="font-mono text-xs text-slate-500">
                        {item.tags || 'No tags'}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleCopyPrompt(item)}
                        >
                          {copiedId === item.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === item.id ? 'Copied' : 'Copy Prompt'}</span>
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onUseInMission(item)}
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Use in Mission Control</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

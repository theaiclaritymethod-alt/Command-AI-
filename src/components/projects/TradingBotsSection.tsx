import * as React from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  ListChecks,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Button,
  Input,
  Label,
  Textarea,
} from '../../packages/ui/components.tsx';
import type {
  TradingBotPlatform,
  TradingBotRecord,
  TradingBotStatus,
} from '../../packages/shared/types.ts';
import type { CreateTradingBotInput } from '../../packages/database/tradingRepository.ts';
import type { CreateTaskInput } from '../../packages/shared/schemas.ts';

interface TradingBotsSectionProps {
  projectId: string;
  projectTitle: string;
  bots: TradingBotRecord[];
  onAddBot: (input: CreateTradingBotInput) => Promise<string>;
  onUpdateBot: (
    botId: string,
    patch: Partial<Omit<CreateTradingBotInput, 'projectId'>>
  ) => Promise<void>;
  onRemoveBot: (botId: string) => Promise<void>;
  onImportPresetBots?: () => Promise<unknown>;
  onCreateWorkflowTask: (input: CreateTaskInput) => Promise<void>;
}

const BOT_STATUSES: TradingBotStatus[] = [
  'Active',
  'Needs Fix',
  'Testing',
  'Paused',
  'Archived',
];

const BOT_PLATFORMS: TradingBotPlatform[] = [
  'MetaTrader 5 (MQL5)',
  'MetaTrader 4 (MQL4)',
  'Python',
  'TradingView Pine',
];

function getStatusColorClass(status: TradingBotStatus): string {
  switch (status) {
    case 'Active':
      return 'text-emerald-400';
    case 'Needs Fix':
      return 'text-amber-400';
    case 'Testing':
      return 'text-blue-400';
    case 'Paused':
      return 'text-slate-300';
    case 'Archived':
      return 'text-slate-500';
  }
}

function extractBotMetadataFromCode(fileName: string, code: string) {
  const versionMatch = code.match(/#property\s+version\s+"([^"]+)"/i);
  const magicMatch = code.match(
    /(?:InpMagicNumber|MagicNumber|MAGIC_NUMBER)\s*=\s*([0-9]+)/i
  );
  const cleanName = fileName
    .replace(/\.(mq5|mq4|py|pine|txt)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  let platform: TradingBotPlatform = 'MetaTrader 5 (MQL5)';
  if (/\.mq4$/i.test(fileName)) platform = 'MetaTrader 4 (MQL4)';
  else if (/\.py$/i.test(fileName)) platform = 'Python';
  else if (/\.pine$/i.test(fileName)) platform = 'TradingView Pine';

  return {
    name: cleanName || 'New Trading Bot',
    version: versionMatch?.[1] ?? '1.00',
    magicNumber: magicMatch?.[1] ?? '',
    platform,
  };
}

export function TradingBotsSection({
  projectId,
  projectTitle,
  bots,
  onAddBot,
  onUpdateBot,
  onRemoveBot,
  onImportPresetBots,
  onCreateWorkflowTask,
}: TradingBotsSectionProps) {
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [expandedCodeId, setExpandedCodeId] = React.useState<string | null>(null);
  const [editingCodeId, setEditingCodeId] = React.useState<string | null>(null);
  const [draftCode, setDraftCode] = React.useState('');
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [taskSentId, setTaskSentId] = React.useState<string | null>(null);
  const [sectionFeedback, setSectionFeedback] = React.useState<string | null>(null);
  const [sectionError, setSectionError] = React.useState<string | null>(null);

  // Add bot form state
  const [name, setName] = React.useState('');
  const [fileName, setFileName] = React.useState('');
  const [version, setVersion] = React.useState('1.00');
  const [platform, setPlatform] = React.useState<TradingBotPlatform>('MetaTrader 5 (MQL5)');
  const [magicNumber, setMagicNumber] = React.useState('');
  const [status, setStatus] = React.useState<TradingBotStatus>('Testing');
  const [timeframes, setTimeframes] = React.useState('M15 / H1');
  const [strategySummary, setStrategySummary] = React.useState('');
  const [riskSummary, setRiskSummary] = React.useState('');
  const [auditFindings, setAuditFindings] = React.useState('');
  const [sourceCode, setSourceCode] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSectionError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content.length > 40000) {
        setSectionError(
          `File "${file.name}" is ${content.length.toLocaleString()} characters. Maximum supported code length is 40,000 characters.`
        );
        return;
      }
      const parsed = extractBotMetadataFromCode(file.name, content);
      setFileName(file.name);
      setName((prev) => prev || parsed.name);
      setVersion(parsed.version);
      setPlatform(parsed.platform);
      if (parsed.magicNumber) setMagicNumber(parsed.magicNumber);
      setSourceCode(content);
    };
    reader.readAsText(file);
  };

  const resetAddForm = () => {
    setName('');
    setFileName('');
    setVersion('1.00');
    setPlatform('MetaTrader 5 (MQL5)');
    setMagicNumber('');
    setStatus('Testing');
    setTimeframes('M15 / H1');
    setStrategySummary('');
    setRiskSummary('');
    setAuditFindings('');
    setSourceCode('');
  };

  const handleCreateBot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSectionError(null);
    setSectionFeedback(null);

    if (!name.trim() || !fileName.trim() || !sourceCode.trim()) {
      setSectionError('Bot name, file name, and source code are required.');
      return;
    }
    if (sourceCode.length > 40000) {
      setSectionError('Source code cannot exceed 40,000 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await onAddBot({
        projectId,
        name: name.trim(),
        fileName: fileName.trim(),
        version: version.trim() || '1.00',
        platform,
        magicNumber: magicNumber.trim() || '0',
        strategySummary: strategySummary.trim() || 'Custom trading bot strategy.',
        timeframes: timeframes.trim() || 'Chart timeframe',
        riskSummary: riskSummary.trim() || 'Review lot sizing and stop loss rules before live use.',
        auditFindings: auditFindings.trim() || 'Pending code review.',
        sourceCode,
        status,
      });
      resetAddForm();
      setShowAddForm(false);
      setSectionFeedback(`Saved "${name.trim()}" under ${projectTitle}.`);
    } catch {
      setSectionError('Unable to save trading bot. Check field limits and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async (bot: TradingBotRecord) => {
    try {
      await navigator.clipboard.writeText(bot.sourceCode);
      setCopiedId(bot.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === bot.id ? null : current));
      }, 1800);
    } catch {
      setSectionError('Clipboard copy failed. Open View Code to copy manually.');
    }
  };

  const handleDownloadCode = (bot: TradingBotRecord) => {
    const blob = new Blob([bot.sourceCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = bot.fileName || `${bot.name}.mq5`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleStatusChange = async (bot: TradingBotRecord, nextStatus: TradingBotStatus) => {
    setSavingId(bot.id);
    setSectionError(null);
    setSectionFeedback(null);
    try {
      await onUpdateBot(bot.id, { status: nextStatus });
      setSectionFeedback(`Updated ${bot.name} status to ${nextStatus}.`);
    } catch {
      setSectionError(`Failed to update status for ${bot.name}.`);
    } finally {
      setSavingId(null);
    }
  };

  const handleStartEditCode = (bot: TradingBotRecord) => {
    setExpandedCodeId(bot.id);
    setEditingCodeId(bot.id);
    setDraftCode(bot.sourceCode);
  };

  const handleSaveCode = async (bot: TradingBotRecord) => {
    if (!draftCode.trim()) {
      setSectionError('Source code cannot be empty.');
      return;
    }
    if (draftCode.length > 40000) {
      setSectionError('Source code cannot exceed 40,000 characters.');
      return;
    }
    setSavingId(bot.id);
    setSectionError(null);
    setSectionFeedback(null);
    try {
      await onUpdateBot(bot.id, { sourceCode: draftCode });
      setEditingCodeId(null);
      setSectionFeedback(`Saved updated source code for ${bot.fileName}.`);
    } catch {
      setSectionError(`Failed to save code edits for ${bot.fileName}.`);
    } finally {
      setSavingId(null);
    }
  };

  const handleSendFixTask = async (bot: TradingBotRecord) => {
    setSavingId(bot.id);
    setSectionError(null);
    setSectionFeedback(null);
    try {
      await onCreateWorkflowTask({
        title: `Fix EA: ${bot.name} (${bot.fileName})`,
        stage: 'QA',
        assignedAgent: 'EA Code Reviewer',
        priority: bot.status === 'Needs Fix' ? 'High' : 'Medium',
      });
      setTaskSentId(bot.id);
      setSectionFeedback(`Added QA fix task for ${bot.name} in Workflow.`);
    } catch {
      setSectionError('Failed to add task to Workflow.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteBot = async (bot: TradingBotRecord) => {
    setSavingId(bot.id);
    setSectionError(null);
    setSectionFeedback(null);
    try {
      await onRemoveBot(bot.id);
      setConfirmDeleteId(null);
      setSectionFeedback(`Removed ${bot.name} from ${projectTitle}.`);
    } catch {
      setSectionError(`Failed to delete ${bot.name}.`);
    } finally {
      setSavingId(null);
    }
  };

  const needsFixCount = bots.filter((b) => b.status === 'Needs Fix').length;

  return (
    <div className="border-t border-slate-800 bg-slate-950/60 p-6 space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <FileCode2 className="h-4 w-4 text-[#2563EB]" />
            <h4 className="text-sm font-semibold text-white">
              Trading Bots &amp; Source Code
            </h4>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              {bots.length} {bots.length === 1 ? 'bot' : 'bots'}
            </span>
            {needsFixCount > 0 ? (
              <span className="font-mono text-xs tabular-nums text-amber-400">
                {needsFixCount} needs fix
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Stored EA source code, magic numbers, risk limits, and pre-live code review notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {bots.length === 0 && onImportPresetBots ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void onImportPresetBots()}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Import 4 MQL5 Bots</span>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setShowAddForm((v) => !v);
              setSectionError(null);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showAddForm ? 'Close Bot Form' : 'Add Bot (.mq5)'}</span>
          </Button>
        </div>
      </div>

      {sectionFeedback ? (
        <div className="rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-blue-400">
          {sectionFeedback}
        </div>
      ) : null}

      {sectionError ? (
        <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-300">
          {sectionError}
        </div>
      ) : null}

      {showAddForm ? (
        <form
          onSubmit={(e) => void handleCreateBot(e)}
          className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4"
        >
          <div className="flex flex-col justify-between gap-3 border-b border-slate-800 pb-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold text-white">Add Trading Bot</p>
              <p className="text-xs text-slate-400">
                Upload an .mq5/.mq4/.py/.pine file or paste source code directly.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Upload Bot File</span>
              <input
                type="file"
                accept=".mq5,.mq4,.py,.pine,.txt"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor={`bot-name-${projectId}`}>Bot Name</Label>
              <Input
                id={`bot-name-${projectId}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Emmy Gold Breakout"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`bot-file-${projectId}`}>File Name</Label>
              <Input
                id={`bot-file-${projectId}`}
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="Emmy_Gold_EA.mq5"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`bot-magic-${projectId}`}>Magic Number</Label>
              <Input
                id={`bot-magic-${projectId}`}
                value={magicNumber}
                onChange={(e) => setMagicNumber(e.target.value)}
                placeholder="990101"
                className="font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor={`bot-platform-${projectId}`}>Platform</Label>
              <select
                id={`bot-platform-${projectId}`}
                value={platform}
                onChange={(e) => setPlatform(e.target.value as TradingBotPlatform)}
                className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
              >
                {BOT_PLATFORMS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`bot-version-${projectId}`}>Version</Label>
              <Input
                id={`bot-version-${projectId}`}
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.00"
                className="font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`bot-tf-${projectId}`}>Timeframes &amp; Pairs</Label>
              <Input
                id={`bot-tf-${projectId}`}
                value={timeframes}
                onChange={(e) => setTimeframes(e.target.value)}
                placeholder="M15 / H1 (XAUUSD)"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`bot-status-${projectId}`}>Status</Label>
              <select
                id={`bot-status-${projectId}`}
                value={status}
                onChange={(e) => setStatus(e.target.value as TradingBotStatus)}
                className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
              >
                {BOT_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`bot-strategy-${projectId}`}>Strategy Summary</Label>
              <Textarea
                id={`bot-strategy-${projectId}`}
                rows={2}
                value={strategySummary}
                onChange={(e) => setStrategySummary(e.target.value)}
                placeholder="Entry rules, indicators, and session filters..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`bot-risk-${projectId}`}>Risk &amp; Lot Rules</Label>
              <Textarea
                id={`bot-risk-${projectId}`}
                rows={2}
                value={riskSummary}
                onChange={(e) => setRiskSummary(e.target.value)}
                placeholder="Risk %, SL/TP, daily drawdown limit, max positions..."
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`bot-audit-${projectId}`}>Audit Findings / Notes</Label>
            <Textarea
              id={`bot-audit-${projectId}`}
              rows={2}
              value={auditFindings}
              onChange={(e) => setAuditFindings(e.target.value)}
              placeholder="Known bugs, backtest observations, or rules to fix before live..."
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor={`bot-code-${projectId}`}>Source Code</Label>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {sourceCode.length.toLocaleString()} / 40,000 chars
              </span>
            </div>
            <Textarea
              id={`bot-code-${projectId}`}
              rows={8}
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              placeholder="//+------------------------------------------------------------------+&#10;// Paste .mq5 source code here..."
              className="font-mono text-xs leading-relaxed"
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
              {submitting ? 'Saving Bot...' : 'Save Trading Bot'}
            </Button>
          </div>
        </form>
      ) : null}

      {bots.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-400">
          No trading bots linked to this project yet. Click &ldquo;Add Bot (.mq5)&rdquo; or
          import your MetaTrader 5 Expert Advisors above.
        </div>
      ) : (
        <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/70">
          {bots.map((bot) => {
            const isCodeOpen = expandedCodeId === bot.id;
            const isEditing = editingCodeId === bot.id;
            const isSaving = savingId === bot.id;
            const lineCount = bot.sourceCode.split('\n').length;

            return (
              <div key={bot.id} className="p-5 space-y-4">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h5 className="text-sm font-semibold text-white">{bot.name}</h5>
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        {bot.fileName} · v{bot.version} · Magic {bot.magicNumber}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {bot.platform} · {bot.timeframes}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor={`status-${bot.id}`}
                      className="text-xs text-slate-500"
                    >
                      Status
                    </label>
                    <select
                      id={`status-${bot.id}`}
                      value={bot.status}
                      disabled={isSaving}
                      onChange={(e) =>
                        void handleStatusChange(bot, e.target.value as TradingBotStatus)
                      }
                      className={`h-8 rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-xs font-medium focus-visible:outline-none focus-visible:border-[#2563EB] ${getStatusColorClass(
                        bot.status
                      )}`}
                    >
                      {BOT_STATUSES.map((item) => (
                        <option key={item} value={item} className="text-slate-100">
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-400">Strategy</p>
                    <p className="text-xs leading-relaxed text-slate-200">
                      {bot.strategySummary}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-400">Risk Controls</p>
                    <p className="text-xs leading-relaxed text-slate-200">
                      {bot.riskSummary}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-400">
                      Code Review &amp; Fixes
                    </p>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                      {bot.auditFindings}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (isCodeOpen) {
                          setExpandedCodeId(null);
                          setEditingCodeId(null);
                        } else {
                          setExpandedCodeId(bot.id);
                          setEditingCodeId(null);
                        }
                      }}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>
                        {isCodeOpen
                          ? 'Hide Code'
                          : `View Code (${lineCount.toLocaleString()} lines)`}
                      </span>
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleCopyCode(bot)}
                    >
                      {copiedId === bot.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedId === bot.id ? 'Copied' : 'Copy .mq5'}</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDownloadCode(bot)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isSaving}
                      onClick={() => void handleSendFixTask(bot)}
                    >
                      <ListChecks className="h-3.5 w-3.5" />
                      <span>
                        {taskSentId === bot.id ? 'Added to Workflow' : 'Send Fix to Workflow'}
                      </span>
                    </Button>
                  </div>

                  <div>
                    {confirmDeleteId === bot.id ? (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={isSaving}
                          onClick={() => void handleDeleteBot(bot)}
                        >
                          Confirm Delete
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmDeleteId(bot.id)}
                        className="text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </Button>
                    )}
                  </div>
                </div>

                {isCodeOpen ? (
                  <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        {bot.fileName} · {lineCount.toLocaleString()} lines ·{' '}
                        {(isEditing ? draftCode : bot.sourceCode).length.toLocaleString()} /
                        40,000 chars
                      </span>
                      <div className="flex items-center gap-2">
                        {isEditing ? (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingCodeId(null)}
                            >
                              Cancel Edit
                            </Button>
                            <Button
                              size="sm"
                              disabled={isSaving}
                              onClick={() => void handleSaveCode(bot)}
                            >
                              <Save className="h-3.5 w-3.5" />
                              <span>{isSaving ? 'Saving...' : 'Save Code'}</span>
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleStartEditCode(bot)}
                          >
                            Edit Code
                          </Button>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <Textarea
                        rows={16}
                        value={draftCode}
                        onChange={(e) => setDraftCode(e.target.value)}
                        className="font-mono text-xs leading-relaxed"
                      />
                    ) : (
                      <pre className="max-h-96 overflow-auto rounded-md border border-slate-800/80 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
                        <code>{bot.sourceCode}</code>
                      </pre>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

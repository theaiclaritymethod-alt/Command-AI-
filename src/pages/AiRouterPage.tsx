import * as React from 'react';
import {
  AudioLines,
  Download,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { WORKFORCE_ROSTER } from '../packages/agents/roster.ts';
import {
  AI_PROVIDERS,
  AI_TASK_CATEGORIES,
  parseCustomModelsJson,
  serializeCustomModels,
  type AiCostTier,
  type AiModelOption,
  type AiModality,
  type AiProviderId,
  type AiTaskCategory,
} from '../packages/domains/aiRouter.ts';
import { extractSpokenTtsScript } from '../packages/domains/ttsSanitizer.ts';
import { authorizedFetch } from '../packages/database/firebase.ts';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import type { ProviderStatusClientRecord } from '../packages/shared/types.ts';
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
} from '../packages/ui/components.tsx';
import { formatShortDate } from '../packages/ui/utils.ts';

interface LiveDiscoveredModel {
  id: string;
  ownedBy?: string;
}

interface CompareResultView {
  runId: string;
  providerId: AiProviderId;
  modelId: string;
  tier: AiCostTier;
  text: string;
  imageDataUrl?: string;
  latencyMs: number;
  fallbackUsed: boolean;
  rating: number;
  notes: string;
}

export function AiRouterPage() {
  const {
    aiRouterConfig,
    aiRuns,
    aiProviders,
    allAiModels,
    paidCallsToday,
    savedPrompts,
    missions,
    tradingBots,
    settings,
    refreshAiProviders,
    saveAiRouterSettings,
    runSharedAiTask,
    synthesizeElevenLabsAudio,
    rateAiRun,
    removeAiRun,
  } = useWorkspace();

  // Defaults form state
  const [defaultFreeKey, setDefaultFreeKey] = React.useState(
    `${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`
  );
  const [defaultHeavyKey, setDefaultHeavyKey] = React.useState(
    `${aiRouterConfig.defaultHeavyProvider}::${aiRouterConfig.defaultHeavyModel}`
  );
  const [defaultAudioModel, setDefaultAudioModel] = React.useState(
    aiRouterConfig.defaultAudioModel
  );
  const [dailyPaidCap, setDailyPaidCap] = React.useState<number>(aiRouterConfig.dailyPaidCap);
  const [allowPaidFallback, setAllowPaidFallback] = React.useState<boolean>(
    aiRouterConfig.allowPaidFallback
  );
  const [customModels, setCustomModels] = React.useState<AiModelOption[]>(() =>
    parseCustomModelsJson(aiRouterConfig.customModelsJson)
  );

  React.useEffect(() => {
    setDefaultFreeKey(
      `${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`
    );
    setDefaultHeavyKey(
      `${aiRouterConfig.defaultHeavyProvider}::${aiRouterConfig.defaultHeavyModel}`
    );
    setDefaultAudioModel(aiRouterConfig.defaultAudioModel);
    setDailyPaidCap(aiRouterConfig.dailyPaidCap);
    setAllowPaidFallback(aiRouterConfig.allowPaidFallback);
    setCustomModels(parseCustomModelsJson(aiRouterConfig.customModelsJson));
  }, [aiRouterConfig]);

  // Add custom model state
  const [newModelProvider, setNewModelProvider] = React.useState<AiProviderId>('unorouter');
  const [newModelSlug, setNewModelSlug] = React.useState('');
  const [newModelLabel, setNewModelLabel] = React.useState('');
  const [newModelTier, setNewModelTier] = React.useState<AiCostTier>('Free');
  const [newModelModality, setNewModelModality] = React.useState<AiModality>('text');
  const [newModelSpecialty, setNewModelSpecialty] = React.useState('General Comparison');

  // Live model discovery
  const [syncingProvider, setSyncingProvider] = React.useState<AiProviderId | null>(null);
  const [discoveredByProvider, setDiscoveredByProvider] = React.useState<
    Partial<Record<AiProviderId, LiveDiscoveredModel[]>>
  >({});

  // Comparison Lab state
  const [taskCategory, setTaskCategory] = React.useState<AiTaskCategory>('Strategy & Mission');
  const [workerRole, setWorkerRole] = React.useState<string>('Executive Director');
  const [modelAKey, setModelAKey] = React.useState<string>(
    `${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`
  );
  const [modelBKey, setModelBKey] = React.useState<string>('');
  const [comparePrompt, setComparePrompt] = React.useState('');
  const [resultA, setResultA] = React.useState<CompareResultView | null>(null);
  const [resultB, setResultB] = React.useState<CompareResultView | null>(null);

  // ElevenLabs Audio Lab state
  const [voices, setVoices] = React.useState<
    Array<{ voiceId: string; name: string; category?: string }>
  >([]);
  const [selectedVoiceId, setSelectedVoiceId] = React.useState('');
  const [audioModelId, setAudioModelId] = React.useState(
    aiRouterConfig.defaultAudioModel || 'eleven_flash_v2_5'
  );
  const [audioScript, setAudioScript] = React.useState('');
  const [audioResult, setAudioResult] = React.useState<{
    audioDataUrl: string;
    modelId: string;
    latencyMs: number;
  } | null>(null);

  // Global status / error state
  const [savingDefaults, setSavingDefaults] = React.useState(false);
  const [runningCompare, setRunningCompare] = React.useState(false);
  const [runningAudio, setRunningAudio] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setModelAKey(`${aiRouterConfig.defaultFreeProvider}::${aiRouterConfig.defaultFreeModel}`);
    setAudioModelId(aiRouterConfig.defaultAudioModel || 'eleven_flash_v2_5');
  }, [
    aiRouterConfig.defaultFreeProvider,
    aiRouterConfig.defaultFreeModel,
    aiRouterConfig.defaultAudioModel,
  ]);

  const providerList = React.useMemo<ProviderStatusClientRecord[]>(() => {
    if (aiProviders.length > 0) return aiProviders;
    return AI_PROVIDERS.map((p) => ({ ...p, configured: false }));
  }, [aiProviders]);

  const freeTextModels = React.useMemo(
    () => allAiModels.filter((m) => m.modality === 'text' && m.tier === 'Free'),
    [allAiModels]
  );

  const freeCompareModels = React.useMemo(
    () => allAiModels.filter((m) => m.modality !== 'audio' && m.tier === 'Free'),
    [allAiModels]
  );

  const paidModels = React.useMemo(
    () => allAiModels.filter((m) => m.modality !== 'audio' && m.tier === 'Paid'),
    [allAiModels]
  );

  const llmModels = React.useMemo(
    () => allAiModels.filter((m) => m.modality !== 'audio'),
    [allAiModels]
  );

  const audioModels = React.useMemo(
    () => allAiModels.filter((m) => m.modality === 'audio'),
    [allAiModels]
  );

  const elevenLabsConfigured = providerList.some(
    (p) => p.id === 'elevenlabs' && p.configured
  );

  const resolveModelByKey = (key: string): AiModelOption | undefined =>
    allAiModels.find((m) => m.id === key);

  const persistDefaults = async (overrideCustomModels?: AiModelOption[]) => {
    setSavingDefaults(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const freeChoice = resolveModelByKey(defaultFreeKey);
      const heavyChoice = resolveModelByKey(defaultHeavyKey);
      const customJson = serializeCustomModels(overrideCustomModels ?? customModels);
      await saveAiRouterSettings({
        defaultFreeProvider: freeChoice?.providerId ?? aiRouterConfig.defaultFreeProvider,
        defaultFreeModel: freeChoice?.modelId ?? aiRouterConfig.defaultFreeModel,
        defaultHeavyProvider: heavyChoice?.providerId ?? aiRouterConfig.defaultHeavyProvider,
        defaultHeavyModel: heavyChoice?.modelId ?? aiRouterConfig.defaultHeavyModel,
        defaultAudioModel: defaultAudioModel || 'eleven_flash_v2_5',
        allowPaidFallback,
        dailyPaidCap: Math.min(500, Math.max(0, Number(dailyPaidCap) || 0)),
        customModelsJson: customJson,
      });
      setNotice('Shared AI Router defaults saved and synced across all workers.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save router settings.');
    } finally {
      setSavingDefaults(false);
    }
  };

  const handleAddCustomModel = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = newModelSlug.trim();
    if (!slug) return;
    const id = `${newModelProvider}::${slug}`;
    if (allAiModels.some((m) => m.id === id)) {
      setErrorMsg(`Model "${slug}" is already in your dropdown list.`);
      return;
    }
    const nextModel: AiModelOption = {
      id,
      providerId: newModelProvider,
      modelId: slug,
      label: newModelLabel.trim() || `${newModelProvider} · ${slug} (${newModelTier})`,
      tier: newModelTier,
      modality: newModelModality,
      specialty: newModelSpecialty.trim() || 'Custom Model',
      description: 'Added to shared workspace comparison dropdown.',
      isCustom: true,
    };
    const nextList = [...customModels, nextModel];
    setCustomModels(nextList);
    setNewModelSlug('');
    setNewModelLabel('');
    await persistDefaults(nextList);
  };

  const handleRemoveCustomModel = async (id: string) => {
    const nextList = customModels.filter((m) => m.id !== id);
    setCustomModels(nextList);
    await persistDefaults(nextList);
  };

  const handleSyncLiveModels = async (providerId: AiProviderId) => {
    setSyncingProvider(providerId);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await authorizedFetch(
        `/api/v1/ai-router/models?providerId=${encodeURIComponent(providerId)}`
      );
      const data = (await res.json()) as {
        models?: LiveDiscoveredModel[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.models)) {
        throw new Error(data.error || `Unable to list models from ${providerId}.`);
      }
      setDiscoveredByProvider((prev) => ({
        ...prev,
        [providerId]: data.models ?? [],
      }));
      setNotice(`Synced ${data.models.length} live model IDs from ${providerId}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Live model sync failed.');
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleQuickAddDiscovered = async (
    providerId: AiProviderId,
    item: LiveDiscoveredModel
  ) => {
    const id = `${providerId}::${item.id}`;
    if (allAiModels.some((m) => m.id === id)) {
      setModelAKey(id);
      setNotice(`Selected ${item.id} in Model A.`);
      return;
    }
    const inferredTier: AiCostTier = item.id.toLowerCase().includes(':free') ? 'Free' : 'Paid';
    const nextModel: AiModelOption = {
      id,
      providerId,
      modelId: item.id,
      label: `${providerId} · ${item.id} (${inferredTier})`,
      tier: inferredTier,
      modality: 'text',
      specialty: item.ownedBy ? `Live (${item.ownedBy})` : 'Live Synced Model',
      description: 'Discovered live from provider catalog.',
      isCustom: true,
    };
    const nextList = [...customModels, nextModel];
    setCustomModels(nextList);
    await persistDefaults(nextList);
    setModelAKey(id);
  };

  const handleRunComparison = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comparePrompt.trim()) return;
    const choiceA = resolveModelByKey(modelAKey) ?? llmModels[0];
    if (!choiceA) return;
    const choiceB = modelBKey ? resolveModelByKey(modelBKey) : undefined;

    setRunningCompare(true);
    setErrorMsg(null);
    setNotice(null);
    setResultA(null);
    setResultB(null);

    const systemInstruction = [
      `You are acting as ${workerRole} inside CommandAI.`,
      settings.businessName ? `Business: ${settings.businessName}.` : '',
      settings.brandVoice ? `Brand Voice: ${settings.brandVoice}.` : '',
      `Task Category: ${taskCategory}. Provide a clear, practical, structured response.`,
    ]
      .filter(Boolean)
      .join(' ');

    try {
      const resA = await runSharedAiTask({
        providerId: choiceA.providerId,
        modelId: choiceA.modelId,
        tier: choiceA.tier,
        modality: choiceA.modality,
        taskCategory,
        workerRole,
        systemInstruction,
        prompt: comparePrompt.trim(),
        allowFreeFallback: true,
      });
      setResultA({ ...resA, rating: 0, notes: '' });

      if (choiceB) {
        const resB = await runSharedAiTask({
          providerId: choiceB.providerId,
          modelId: choiceB.modelId,
          tier: choiceB.tier,
          modality: choiceB.modality,
          taskCategory,
          workerRole,
          systemInstruction,
          prompt: comparePrompt.trim(),
          allowFreeFallback: true,
        });
        setResultB({ ...resB, rating: 0, notes: '' });
      }
      setNotice(
        choiceB
          ? 'Side-by-side comparison complete and saved to run history.'
          : 'Model run complete and saved to run history.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Model execution failed.');
    } finally {
      setRunningCompare(false);
    }
  };

  const handleSaveRunRating = async (
    target: 'A' | 'B',
    runId: string,
    rating: number,
    notes: string
  ) => {
    try {
      await rateAiRun(runId, rating, notes);
      if (target === 'A' && resultA) {
        setResultA({ ...resultA, rating, notes });
      }
      if (target === 'B' && resultB) {
        setResultB({ ...resultB, rating, notes });
      }
      setNotice('Rating saved to model comparison history.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save rating.');
    }
  };

  const handleLoadVoices = async () => {
    setErrorMsg(null);
    try {
      const res = await authorizedFetch('/api/v1/ai-router/elevenlabs/voices');
      const data = (await res.json()) as {
        voices?: Array<{ voiceId: string; name: string; category?: string }>;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.voices)) {
        throw new Error(data.error || 'Unable to load ElevenLabs voices.');
      }
      setVoices(data.voices);
      if (!selectedVoiceId && data.voices[0]) {
        setSelectedVoiceId(data.voices[0].voiceId);
      }
      setNotice(`Loaded ${data.voices.length} ElevenLabs voices.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch voices.');
    }
  };

  const handleSynthesizeAudio = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractSpokenTtsScript(audioScript);
    if (!cleaned) {
      setErrorMsg(
        'No spoken words found. Enter spoken narration only (without stage directions, brackets, or camera instructions).'
      );
      return;
    }
    setRunningAudio(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const out = await synthesizeElevenLabsAudio({
        text: cleaned,
        voiceId: selectedVoiceId || undefined,
        modelId: audioModelId,
        tier: audioModelId === 'eleven_multilingual_v2' ? 'Paid' : 'Free',
        workerRole: 'Video Producer',
      });
      setAudioResult({
        audioDataUrl: out.audioDataUrl,
        modelId: out.modelId,
        latencyMs: out.latencyMs,
      });
      setNotice(`Generated voiceover MP3 via ${out.modelId}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Voiceover synthesis failed.');
    } finally {
      setRunningAudio(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
            Shared AI Router &amp; Model Comparison Lab
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            One shared API key pool across all CommandAI workers and apps. Default to Free models, cap daily Paid calls, and compare outputs side-by-side.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs">
            <span className="text-slate-400">Paid Calls Today: </span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {paidCallsToday} / {aiRouterConfig.dailyPaidCap}
            </span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refreshAiProviders()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Secrets</span>
          </Button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-300">
          {notice}
        </div>
      ) : null}

      {/* Security Boundary & Shared Key Pool Status */}
      <Card>
        <CardHeader>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <CardTitle>Shared Provider Key Pool (Server-Side Secrets)</CardTitle>
              <CardDescription>
                Keys are never entered or stored in the browser. Add or rotate keys in AI Studio Settings &gt; Secrets — every worker and app shares them automatically.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Zero browser key exposure</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            {providerList.map((prov) => (
              <div
                key={prov.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">
                      {prov.customDisplayName || prov.label}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        prov.configured ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {prov.configured ? 'Configured' : 'Not Set'}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-400">{prov.envVarName}</p>
                  {prov.optionalUrlEnvVar ? (
                    <p className="font-mono text-[11px] text-slate-500">
                      Optional: {prov.optionalUrlEnvVar}
                    </p>
                  ) : null}
                  <p className="text-xs leading-relaxed text-slate-400">{prov.summary}</p>
                </div>

                {prov.supportsLiveSync && prov.modality === 'llm' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!prov.configured || syncingProvider === prov.id}
                    onClick={() => void handleSyncLiveModels(prov.id)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>
                      {syncingProvider === prov.id ? 'Syncing...' : 'Sync Live Models'}
                    </span>
                  </Button>
                ) : null}
              </div>
            ))}
          </div>

          {Object.entries(discoveredByProvider).map(([provId, models]) => {
            if (!models || models.length === 0) return null;
            return (
              <div
                key={provId}
                className="space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-4"
              >
                <p className="text-xs font-semibold text-slate-200">
                  Live Models from {provId} ({models.length} shown — click to add to dropdowns)
                </p>
                <div className="flex flex-wrap gap-2">
                  {models.slice(0, 24).map((m) => {
                    const isFree = m.id.toLowerCase().includes(':free');
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => void handleQuickAddDiscovered(provId as AiProviderId, m)}
                        className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 text-left font-mono text-[11px] text-slate-200 hover:border-[#2563EB] hover:text-white cursor-pointer"
                      >
                        + {m.id} ({isFree ? 'Free' : 'Paid'})
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="rounded-lg border border-slate-800 bg-slate-950 px-4 py-3 text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Adding $0 Image &amp; Extra APIs: </span>
            Pollinations Classic works immediately at $0 with no key. For ~200 free FLUX.1 images/day without wait times, add <span className="font-mono text-slate-300">CLOUDFLARE_ACCOUNT_ID</span> + <span className="font-mono text-slate-300">CLOUDFLARE_API_TOKEN</span> (Workers AI Free plan, 10k Neurons/day hard cap), or add <span className="font-mono text-slate-300">UNOROUTER_API_KEY</span> / <span className="font-mono text-slate-300">QWEN_API_KEY</span> / <span className="font-mono text-slate-300">ELEVENLABS_API_KEY</span> in AI Studio Settings &gt; Secrets and click Refresh Secrets above.
          </div>
        </CardContent>
      </Card>

      {/* Routing Defaults & Custom Model Dropdown Entries */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Shared Routing Defaults &amp; Daily Paid Cap</CardTitle>
            <CardDescription>
              All workers use your Free default automatically unless you pick a different model for heavy work or testing.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ar-default-free">Default Free Model (Everyday Workers)</Label>
              <select
                id="ar-default-free"
                value={defaultFreeKey}
                onChange={(e) => setDefaultFreeKey(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
              >
                {freeTextModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} — {m.specialty}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ar-default-heavy">Default Heavy / Paid Model</Label>
              <select
                id="ar-default-heavy"
                value={defaultHeavyKey}
                onChange={(e) => setDefaultHeavyKey(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
              >
                {paidModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} — {m.specialty}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ar-default-audio">Default Voiceover Model</Label>
                <select
                  id="ar-default-audio"
                  value={defaultAudioModel}
                  onChange={(e) => setDefaultAudioModel(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  {audioModels.map((m) => (
                    <option key={m.id} value={m.modelId}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ar-paid-cap">Daily Paid Calls Cap (0–500)</Label>
                <Input
                  id="ar-paid-cap"
                  type="number"
                  min={0}
                  max={500}
                  value={dailyPaidCap}
                  onChange={(e) => setDailyPaidCap(Number(e.target.value) || 0)}
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={allowPaidFallback}
                onChange={(e) => setAllowPaidFallback(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-[#2563EB]"
              />
              <span>
                Allow fallback to Paid model if no Free provider key is configured
              </span>
            </label>

            <div className="flex justify-end pt-2">
              <Button disabled={savingDefaults} onClick={() => void persistDefaults()}>
                <Save className="h-4 w-4" />
                <span>{savingDefaults ? 'Saving...' : 'Save Shared Defaults'}</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add Model to Shared Dropdowns</CardTitle>
            <CardDescription>
              Add any UnoRouter, Qwen, Gemini, OpenRouter, or Custom Provider model slug to test in the dropdowns.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddCustomModel} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cm-provider">Provider Slot</Label>
                  <select
                    id="cm-provider"
                    value={newModelProvider}
                    onChange={(e) => setNewModelProvider(e.target.value as AiProviderId)}
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                  >
                    {AI_PROVIDERS.filter((p) => p.modality === 'llm').map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cm-slug">Model ID / Slug</Label>
                  <Input
                    id="cm-slug"
                    required
                    placeholder="e.g., qwen/qwen3-235b-a22b:free"
                    value={newModelSlug}
                    onChange={(e) => setNewModelSlug(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor="cm-tier">Cost Tier</Label>
                  <select
                    id="cm-tier"
                    value={newModelTier}
                    onChange={(e) => setNewModelTier(e.target.value as AiCostTier)}
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                  >
                    <option value="Free">Free</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor="cm-modality">Output</Label>
                  <select
                    id="cm-modality"
                    value={newModelModality}
                    onChange={(e) => setNewModelModality(e.target.value as AiModality)}
                    className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                  >
                    <option value="text">Text / Code</option>
                    <option value="image">Image Gen</option>
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor="cm-spec">Best For</Label>
                  <Input
                    id="cm-spec"
                    value={newModelSpecialty}
                    onChange={(e) => setNewModelSpecialty(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-end gap-3">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="cm-label">Friendly Dropdown Name (Optional)</Label>
                  <Input
                    id="cm-label"
                    placeholder="e.g., UnoRouter · Qwen 3 235B (Free)"
                    value={newModelLabel}
                    onChange={(e) => setNewModelLabel(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={savingDefaults}>
                  <Plus className="h-4 w-4" />
                  <span>Add Model</span>
                </Button>
              </div>
            </form>

            {customModels.length > 0 ? (
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <p className="text-xs font-medium text-slate-300">
                  Your Custom Models ({customModels.length})
                </p>
                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {customModels.map((cm) => (
                    <div
                      key={cm.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-200">{cm.label}</p>
                        <p className="truncate font-mono text-[11px] text-slate-500">
                          {cm.providerId} · {cm.modelId} · {cm.tier}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${cm.label}`}
                        onClick={() => void handleRemoveCustomModel(cm.id)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Model Comparison Lab */}
      <Card>
        <CardHeader>
          <CardTitle>Model Comparison Lab (Side-by-Side Tester)</CardTitle>
          <CardDescription>
            Test different models on the exact same prompt, compare latency and quality side-by-side, and score which pairing works best per task issue.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleRunComparison} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="lab-cat">Task Issue / Category</Label>
                <select
                  id="lab-cat"
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as AiTaskCategory)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  {AI_TASK_CATEGORIES.filter((c) => c !== 'Audio & Voice').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lab-role">Worker Persona</Label>
                <select
                  id="lab-role"
                  value={workerRole}
                  onChange={(e) => setWorkerRole(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  {WORKFORCE_ROSTER.map((w) => (
                    <option key={w.roleKey} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lab-model-a">Model A (Primary)</Label>
                <select
                  id="lab-model-a"
                  value={modelAKey}
                  onChange={(e) => setModelAKey(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  <optgroup label="Free Tier Text &amp; Image Models">
                    {freeCompareModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Paid / Heavy &amp; Image Models">
                    {paidModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lab-model-b">Model B (Compare Against)</Label>
                <select
                  id="lab-model-b"
                  value={modelBKey}
                  onChange={(e) => setModelBKey(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  <option value="">None (Single Model Run)</option>
                  <optgroup label="Free Tier Text &amp; Image Models">
                    {freeCompareModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Paid / Heavy & Image Models">
                    {paidModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Prefill from workspace:</span>
              {savedPrompts.length > 0 ? (
                <select
                  aria-label="Prefill from saved prompts"
                  defaultValue=""
                  onChange={(e) => {
                    const found = savedPrompts.find((p) => p.id === e.target.value);
                    if (found) setComparePrompt(found.prompt);
                    e.target.value = '';
                  }}
                  className="h-8 rounded-md border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-300"
                >
                  <option value="" disabled>
                    Saved Prompts ({savedPrompts.length})...
                  </option>
                  {savedPrompts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : null}

              {missions.length > 0 ? (
                <select
                  aria-label="Prefill from missions"
                  defaultValue=""
                  onChange={(e) => {
                    const found = missions.find((m) => m.id === e.target.value);
                    if (found) setComparePrompt(found.goal);
                    e.target.value = '';
                  }}
                  className="h-8 rounded-md border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-300"
                >
                  <option value="" disabled>
                    Missions ({missions.length})...
                  </option>
                  {missions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              ) : null}

              {tradingBots.length > 0 ? (
                <select
                  aria-label="Prefill trading bot audit"
                  defaultValue=""
                  onChange={(e) => {
                    const bot = tradingBots.find((b) => b.id === e.target.value);
                    if (bot) {
                      setTaskCategory('Code & Trading');
                      setWorkerRole('QA Director');
                      setComparePrompt(
                        `Review ${bot.name} (${bot.platform}, ${bot.timeframes}) and suggest concrete risk, execution, and MQL5 code hardening improvements.\n\nCurrent Strategy: ${bot.strategySummary}\nKnown Findings: ${bot.auditFindings}`
                      );
                    }
                    e.target.value = '';
                  }}
                  className="h-8 rounded-md border border-slate-800 bg-slate-950 px-2.5 text-xs text-slate-300"
                >
                  <option value="" disabled>
                    Trading Bots ({tradingBots.length})...
                  </option>
                  {tradingBots.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lab-prompt">Test Prompt / Task Issue</Label>
              <Textarea
                id="lab-prompt"
                rows={4}
                required
                placeholder="Paste a script beat, copy prompt, MQL5 trading bot check, or visual image prompt..."
                value={comparePrompt}
                onChange={(e) => setComparePrompt(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={runningCompare || !comparePrompt.trim()}>
                <Sparkles className="h-4 w-4" />
                <span>
                  {runningCompare
                    ? 'Running Model Comparison...'
                    : modelBKey
                      ? 'Run Side-by-Side Comparison'
                      : 'Run Selected Model'}
                </span>
              </Button>
            </div>
          </form>

          {resultA || resultB ? (
            <div
              className={`grid grid-cols-1 gap-4 ${
                resultA && resultB ? 'lg:grid-cols-2' : ''
              }`}
            >
              {[
                { key: 'A' as const, res: resultA, title: 'Model A Output' },
                { key: 'B' as const, res: resultB, title: 'Model B Output' },
              ].map((slot) => {
                if (!slot.res) return null;
                const r = slot.res;
                return (
                  <div
                    key={slot.key}
                    className="space-y-3 rounded-lg border border-slate-800 bg-slate-950 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          {slot.title}: {r.providerId} · {r.modelId}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          Tier: {r.tier} · Latency: {r.latencyMs} ms
                          {r.fallbackUsed ? ' · Used configured fallback' : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1" aria-label="Rate model output">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() =>
                              void handleSaveRunRating(slot.key, r.runId, star, r.notes)
                            }
                            className="p-0.5 cursor-pointer"
                            title={`Rate ${star} star${star > 1 ? 's' : ''}`}
                          >
                            <Star
                              className={`h-4 w-4 ${
                                star <= r.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-600 hover:text-slate-400'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    {r.imageDataUrl ? (
                      <img
                        src={r.imageDataUrl}
                        alt="Generated visual asset preview"
                        className="max-h-72 w-full rounded-lg border border-slate-800 object-contain bg-slate-900"
                      />
                    ) : null}

                    <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
                      {r.text}
                    </pre>
                  </div>
                );
              })}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* ElevenLabs Shared Audio Tester */}
      <Card>
        <CardHeader>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <CardTitle>ElevenLabs Voiceover Studio (Shared Key)</CardTitle>
              <CardDescription>
                Generate voiceover MP3s for Video Studio or training previews using your shared ElevenLabs API key.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={!elevenLabsConfigured}
              onClick={() => void handleLoadVoices()}
            >
              <AudioLines className="h-3.5 w-3.5" />
              <span>{voices.length > 0 ? `Voices (${voices.length})` : 'Load My Voices'}</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSynthesizeAudio} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="el-voice">Voice</Label>
                <select
                  id="el-voice"
                  value={selectedVoiceId}
                  onChange={(e) => setSelectedVoiceId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  <option value="">Default Workspace Voice (Rachel / Env Default)</option>
                  {voices.map((v) => (
                    <option key={v.voiceId} value={v.voiceId}>
                      {v.name}{v.category ? ` (${v.category})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="el-model">Voice Model Tier</Label>
                <select
                  id="el-model"
                  value={audioModelId}
                  onChange={(e) => setAudioModelId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  {audioModels.map((m) => (
                    <option key={m.id} value={m.modelId}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="el-script">Spoken Narration Script (up to 2,500 chars)</Label>
              <Textarea
                id="el-script"
                rows={3}
                placeholder="Paste a short Ubuntu Recovery or ProcessProof video script to test voice quality..."
                value={audioScript}
                onChange={(e) => setAudioScript(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {!elevenLabsConfigured ? (
                <p className="text-xs text-slate-400">
                  Add <span className="font-mono text-slate-300">ELEVENLABS_API_KEY</span> in AI Studio Secrets to enable voice synthesis.
                </p>
              ) : (
                <span className="text-xs text-slate-400">
                  ElevenLabs shared secret detected on server.
                </span>
              )}

              <Button
                type="submit"
                disabled={!elevenLabsConfigured || runningAudio || !audioScript.trim()}
              >
                <Play className="h-4 w-4" />
                <span>{runningAudio ? 'Synthesizing...' : 'Generate Voiceover MP3'}</span>
              </Button>
            </div>
          </form>

          {audioResult ? (
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-4 sm:flex-row sm:items-center">
              <audio controls src={audioResult.audioDataUrl} className="w-full sm:max-w-md" />
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs text-slate-400 tabular-nums">
                  {audioResult.latencyMs} ms
                </span>
                <a
                  href={audioResult.audioDataUrl}
                  download={`commandai-voiceover-${Date.now()}.mp3`}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-700 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download MP3</span>
                </a>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Run & Comparison History */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-white">
            Model Test &amp; Execution Log
          </h3>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {aiRuns.length} saved runs
          </span>
        </div>

        {aiRuns.length === 0 ? (
          <EmptyState
            title="No model comparison runs yet"
            description="Run your first test above to compare Free vs Paid models across strategy, copy, trading bot audits, and creative briefs."
          />
        ) : (
          <div className="space-y-3">
            {aiRuns.map((run) => (
              <Card key={run.id}>
                <CardContent className="p-5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-white">
                        {run.providerId} · {run.modelId}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          ({run.tier})
                        </span>
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {run.taskCategory} · {run.workerRole} · {run.latencyMs} ms ·{' '}
                        {formatShortDate(run.createdAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => void rateAiRun(run.id, star, run.notes)}
                            className="p-0.5 cursor-pointer"
                            title={`Rate ${star} star${star > 1 ? 's' : ''}`}
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                star <= run.rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-700 hover:text-slate-400'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        aria-label="Delete run log"
                        onClick={() => void removeAiRun(run.id)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400">
                    <span className="font-medium text-slate-300">Prompt: </span>
                    {run.promptSummary.slice(0, 220)}
                    {run.promptSummary.length > 220 ? '...' : ''}
                  </p>
                  <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-950 p-3 font-sans text-xs leading-relaxed text-slate-200">
                    {run.outputText}
                  </pre>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

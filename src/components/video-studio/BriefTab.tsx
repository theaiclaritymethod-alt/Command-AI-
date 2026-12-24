import * as React from 'react';
import { AudioLines, Download, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import {
  BRAND_GUARDRAIL_MAP,
  type VideoAspectRatio,
  type VideoLinkedBrand,
  type VideoPlatform,
} from '../../packages/domains/videoStudio.ts';
import { extractSpokenTtsScript } from '../../packages/domains/ttsSanitizer.ts';
import { useWorkspace } from '../../packages/shared/WorkspaceContext.tsx';
import type { VideoProjectRecord } from '../../packages/shared/types.ts';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Textarea,
} from '../../packages/ui/components.tsx';

const LINKED_BRANDS: VideoLinkedBrand[] = [
  'Ubuntu Addiction Recovery',
  'ProcessProof',
  'Author-Level',
  'Pipeline Studio',
  'General',
];

const PLATFORMS: VideoPlatform[] = [
  'YouTube long-form',
  'YouTube Shorts',
  'TikTok',
  'Instagram Reels',
];

const ASPECT_RATIOS: VideoAspectRatio[] = ['16:9', '9:16', '1:1'];

export function BriefTab({
  project,
  shotCount,
  onSaveBrief,
  onGenerateShots,
  geminiUnavailableMsg,
  busy,
}: {
  project: VideoProjectRecord;
  shotCount: number;
  onSaveBrief: (patch: {
    linkedBrand: VideoLinkedBrand;
    title: string;
    videoTopic: string;
    platform: VideoPlatform;
    aspectRatio: VideoAspectRatio;
    targetDuration: string;
    targetAudience: string;
    tone: string;
    visualStyle: string;
    scriptText: string;
    creatorNotes: string;
  }) => Promise<void>;
  onGenerateShots: (useRuleFallback: boolean) => Promise<void>;
  geminiUnavailableMsg: string | null;
  busy: boolean;
}) {
  const { aiProviders, aiRouterConfig, synthesizeElevenLabsAudio } = useWorkspace();
  const [linkedBrand, setLinkedBrand] = React.useState<VideoLinkedBrand>(project.linkedBrand);
  const [title, setTitle] = React.useState(project.title);
  const [videoTopic, setVideoTopic] = React.useState(project.videoTopic);
  const [platform, setPlatform] = React.useState<VideoPlatform>(project.platform);
  const [aspectRatio, setAspectRatio] = React.useState<VideoAspectRatio>(project.aspectRatio);
  const [targetDuration, setTargetDuration] = React.useState(project.targetDuration);
  const [targetAudience, setTargetAudience] = React.useState(project.targetAudience);
  const [tone, setTone] = React.useState(project.tone);
  const [visualStyle, setVisualStyle] = React.useState(project.visualStyle);
  const [scriptText, setScriptText] = React.useState(project.scriptText);
  const [creatorNotes, setCreatorNotes] = React.useState(project.creatorNotes);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);
  const [voiceBusy, setVoiceBusy] = React.useState(false);
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const [voiceAudioUrl, setVoiceAudioUrl] = React.useState<string | null>(null);

  const elevenLabsReady = aiProviders.some((p) => p.id === 'elevenlabs' && p.configured);

  React.useEffect(() => {
    setLinkedBrand(project.linkedBrand);
    setTitle(project.title);
    setVideoTopic(project.videoTopic);
    setPlatform(project.platform);
    setAspectRatio(project.aspectRatio);
    setTargetDuration(project.targetDuration);
    setTargetAudience(project.targetAudience);
    setTone(project.tone);
    setVisualStyle(project.visualStyle);
    setScriptText(project.scriptText);
    setCreatorNotes(project.creatorNotes);
    setSavedNotice(null);
  }, [project]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    await onSaveBrief({
      linkedBrand,
      title,
      videoTopic,
      platform,
      aspectRatio,
      targetDuration,
      targetAudience,
      tone,
      visualStyle,
      scriptText,
      creatorNotes,
    });
    setSavedNotice('Project brief saved to Firestore.');
  };

  const handleSaveAndGenerate = async (useRuleFallback: boolean) => {
    setSavedNotice(null);
    await onSaveBrief({
      linkedBrand,
      title,
      videoTopic,
      platform,
      aspectRatio,
      targetDuration,
      targetAudience,
      tone,
      visualStyle,
      scriptText,
      creatorNotes,
    });
    await onGenerateShots(useRuleFallback);
  };

  const handleGenerateVoiceover = async () => {
    const cleaned = extractSpokenTtsScript(scriptText).slice(0, 2500);
    if (!cleaned) {
      setVoiceError(
        'No spoken words found. Enter the exact voiceover narration only (without stage directions, brackets, or camera instructions).'
      );
      return;
    }
    setVoiceBusy(true);
    setVoiceError(null);
    try {
      const modelId = aiRouterConfig.defaultAudioModel || 'eleven_flash_v2_5';
      const res = await synthesizeElevenLabsAudio({
        text: cleaned,
        modelId,
        tier: modelId === 'eleven_multilingual_v2' ? 'Paid' : 'Free',
        workerRole: 'Video Producer',
      });
      setVoiceAudioUrl(res.audioDataUrl);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Unable to synthesize voiceover.');
    } finally {
      setVoiceBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800 bg-slate-900 px-5 py-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-slate-100">
              Active Brand Guardrail · {linkedBrand}
            </p>
            <p className="leading-relaxed text-slate-300">
              {BRAND_GUARDRAIL_MAP[linkedBrand]}
            </p>
          </div>
        </div>
      </div>

      {geminiUnavailableMsg ? (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-900/60 bg-amber-950/30 px-5 py-4 sm:flex-row sm:items-center">
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-amber-200">
              AI Provider Key Needed for AI Shot Breakdown
            </p>
            <p className="text-amber-300/90">
              {geminiUnavailableMsg} Add UNOROUTER_API_KEY, QWEN_API_KEY, or GEMINI_API_KEY in AI Studio Secrets, or draft beats immediately using built-in studio rules.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || !scriptText.trim()}
            onClick={() => void handleSaveAndGenerate(true)}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Draft with Built-In Rules Instead</span>
          </Button>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Project Brief &amp; Script</CardTitle>
          <CardDescription>
            Define your brand guardrail, target format, and script. Generating the Shot Deck breaks your script into HeyGen presenter beats and Vibes AI / Flow B-roll.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="vs-title">Project Title</Label>
                <Input
                  id="vs-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vs-brand">Linked Brand / Guardrail</Label>
                <select
                  id="vs-brand"
                  value={linkedBrand}
                  onChange={(e) => setLinkedBrand(e.target.value as VideoLinkedBrand)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                >
                  {LINKED_BRANDS.map((brand) => (
                    <option key={brand} value={brand}>
                      {brand}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="vs-platform">Platform</Label>
                <select
                  id="vs-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as VideoPlatform)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                >
                  {PLATFORMS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vs-aspect">Aspect Ratio</Label>
                <select
                  id="vs-aspect"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as VideoAspectRatio)}
                  className="flex h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-[#2563EB]"
                >
                  {ASPECT_RATIOS.map((ratio) => (
                    <option key={ratio} value={ratio}>
                      {ratio}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vs-duration">Target Duration</Label>
                <Input
                  id="vs-duration"
                  placeholder="e.g., 60 seconds"
                  value={targetDuration}
                  onChange={(e) => setTargetDuration(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="vs-audience">Target Audience</Label>
                <Input
                  id="vs-audience"
                  placeholder="Who is watching?"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="vs-topic">Core Topic / Goal</Label>
                <Input
                  id="vs-topic"
                  value={videoTopic}
                  onChange={(e) => setVideoTopic(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vs-tone">Voice &amp; Tone</Label>
                <Input
                  id="vs-tone"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vs-style">Visual Style &amp; Palette</Label>
                <Input
                  id="vs-style"
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vs-script">Spoken Script / Narration Draft</Label>
              <Textarea
                id="vs-script"
                rows={7}
                placeholder="Paste your voice-over or HeyGen presenter script here..."
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vs-notes">Creator / Camera-Shy Production Notes</Label>
              <Textarea
                id="vs-notes"
                rows={2}
                placeholder="Notes on where to use your HeyGen avatar vs. stock/Vibes AI B-roll..."
                value={creatorNotes}
                onChange={(e) => setCreatorNotes(e.target.value)}
              />
            </div>

            {savedNotice ? (
              <p className="text-xs font-medium text-emerald-400">{savedNotice}</p>
            ) : null}

            {voiceError ? <p className="text-xs text-red-400">{voiceError}</p> : null}

            {voiceAudioUrl ? (
              <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3 sm:flex-row sm:items-center">
                <audio controls src={voiceAudioUrl} className="w-full sm:max-w-md" />
                <a
                  href={voiceAudioUrl}
                  download={`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'script'}-voiceover.mp3`}
                  className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-700 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download MP3</span>
                </a>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
              <span className="text-xs text-slate-400 tabular-nums">
                {shotCount} visual beats currently in Shot Deck
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="outline" disabled={busy}>
                  Save Brief Changes
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={voiceBusy || !scriptText.trim() || !elevenLabsReady}
                  title={
                    elevenLabsReady
                      ? 'Synthesize script voiceover via shared ElevenLabs secret'
                      : 'Add ELEVENLABS_API_KEY in AI Studio Secrets to enable'
                  }
                  onClick={() => void handleGenerateVoiceover()}
                >
                  <AudioLines className="h-4 w-4" />
                  <span>{voiceBusy ? 'Synthesizing Audio...' : 'ElevenLabs Voiceover'}</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || !scriptText.trim()}
                  onClick={() => void handleSaveAndGenerate(true)}
                >
                  <Wrench className="h-4 w-4" />
                  <span>Draft Beats (Template Rules)</span>
                </Button>
                <Button
                  type="button"
                  disabled={busy || !scriptText.trim()}
                  onClick={() => void handleSaveAndGenerate(false)}
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{busy ? 'Breaking Down Script...' : 'Generate Shot Deck with AI'}</span>
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

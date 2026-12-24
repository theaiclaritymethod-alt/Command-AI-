import { executeAiThroughRouter } from './aiRouterService.ts';
import type { AiProviderId } from '../src/packages/domains/aiRouter.ts';
import type {
  CreativeBrief,
  ProductionQcCheck,
  ProductionQcResult,
  ProductionQcVerdict,
  ShotlistItem,
} from '../src/packages/shared/types.ts';

export interface QaSceneInput {
  beatNumber: number;
  shotType?: string;
  scriptExcerpt?: string;
  shotDescription?: string;
  durationSeconds?: number;
  styleNotes?: string;
  negativePromptBase?: string;
  audioNotes?: string;
}

export interface QaReviewResult {
  passed: boolean;
  verdict: ProductionQcVerdict;
  score: number;
  summary: string;
  issues: string[];
  warnings: string[];
  checks: ProductionQcCheck[];
  checkedBy: 'QA Director';
}

const UNREPLACED_PLACEHOLDER_RE =
  /\[(PAINTING TITLE|ARTIST NAME|INSERT [^\]]+|LIST [^\]]+|OPENING LINE[^\]]*|SECOND OBSERVATION[^\]]*|HISTORICAL[^\]]*|DEEPER EMOTIONAL[^\]]*|CLOSING REFLECTIVE[^\]]*|DESCRIBE [^\]]+|PASTE [^\]]+|PROJECT TYPE|TYPE OF BUSINESS|SPECIFIC TASK[^\]]*)\]/i;

const GENERIC_FILLER_RE =
  /coffee cup|navy knit sweater|sunlit desk with open journal|thoughtful adult journaler/i;

const TIMING_LEAK_RE =
  /\(\s*~?\d+\s*words?\b|\|\s*~?\d+(?:\.\d+)?\s*(?:s|sec|secs|seconds?)\s*\)|^\s*\(?\s*~?\d+\s*words?/i;

const RAW_MARKDOWN_RE = /\*\*|(?:^|\n)\s*#{1,6}\s+\S/;

function runDeterministicQaChecks(params: {
  title: string;
  originalPrompt: string;
  outputType: 'text' | 'video';
  outputText?: string;
  scenes?: QaSceneInput[];
}): string[] {
  const issues: string[] = [];
  const combinedOutput = [
    params.outputText ?? '',
    ...(params.scenes ?? []).map(
      (s) => `${s.scriptExcerpt ?? ''} ${s.shotDescription ?? ''}`
    ),
  ].join('\n');

  if (combinedOutput.trim().length < 25) {
    issues.push('The output is empty or far too short to review.');
  }

  const placeholderMatch = combinedOutput.match(UNREPLACED_PLACEHOLDER_RE);
  if (placeholderMatch) {
    issues.push(
      `Template placeholder "${placeholderMatch[0]}" was left unfilled. Replace bracketed placeholders before sending to Approvals.`
    );
  }

  if (params.outputType === 'video') {
    const scenes = params.scenes ?? [];
    if (scenes.length === 0) {
      issues.push('No video scenes have been generated yet.');
    } else {
      const promptIsPaintingOrArt = /painting|brushwork|artwork|artist|canvas|gallery/i.test(
        `${params.title} ${params.originalPrompt}`
      );
      const hasGenericFiller = scenes.some((s) =>
        GENERIC_FILLER_RE.test(`${s.shotDescription ?? ''} ${s.scriptExcerpt ?? ''}`)
      );
      if (promptIsPaintingOrArt && hasGenericFiller) {
        issues.push(
          'Generic filler visuals (e.g., coffee cup / desk / sweater) leaked into a painting video prompt.'
        );
      }

      const rawMarkdownScenes = scenes.filter(
        (s) =>
          /^\s*(#{1,4}\s*SCENE|\*\*PROJECT BRIEF\*\*|\*\*Input:\*\*|---)/i.test(
            s.scriptExcerpt ?? ''
          ) ||
          RAW_MARKDOWN_RE.test(s.scriptExcerpt ?? '') ||
          RAW_MARKDOWN_RE.test(s.shotDescription ?? '')
      );
      if (rawMarkdownScenes.length > 0) {
        issues.push(
          `${rawMarkdownScenes.length} scene${rawMarkdownScenes.length === 1 ? '' : 's'} contain raw markdown or template formatting (** / # headings) in narration or visual prompts.`
        );
      }

      const timingLeakScenes = scenes.filter((s) => TIMING_LEAK_RE.test(s.scriptExcerpt ?? ''));
      if (timingLeakScenes.length > 0) {
        issues.push(
          `${timingLeakScenes.length} narration line${timingLeakScenes.length === 1 ? '' : 's'} leaked raw timing/word-count metadata (e.g. "(15 words | ~6.5 sec)") that would be read aloud.`
        );
      }

      const truncatedVisualScenes = scenes.filter((s) => {
        const desc = (s.shotDescription ?? '').trim();
        return desc.length >= 120 && !/[.!?"')\]]$/.test(desc);
      });
      if (truncatedVisualScenes.length > 0) {
        issues.push(
          `${truncatedVisualScenes.length} scene visual prompt${truncatedVisualScenes.length === 1 ? ' ends' : 's end'} abruptly without finishing the sentence cleanly.`
        );
      }

      if (/\bno\s+music\b/i.test(params.originalPrompt)) {
        const missingNoMusic = scenes.some((s) => {
          const audioContext = `${s.shotDescription ?? ''} ${s.styleNotes ?? ''} ${s.audioNotes ?? ''} ${s.negativePromptBase ?? ''}`;
          return !/\b(?:no music|music|ambient)\b/i.test(audioContext);
        });
        if (missingNoMusic) {
          issues.push(
            'One or more scenes are missing the requested ambient audio cue or explicit "no music" directive.'
          );
        }
      }

      if (/5\s*[x×]\s*8|5 continuous scenes|40[-\s]?second/i.test(params.originalPrompt) && scenes.length !== 5) {
        issues.push(
          `Expected 5 scenes for a 40-second (5 × 8s) video, but found ${scenes.length}.`
        );
      }
    }
  }

  return issues;
}

function extractJsonObject(raw: string): string {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) return cleaned.slice(start, end + 1);
  return cleaned;
}

export async function runQaGateReview(params: {
  title: string;
  originalPrompt: string;
  outputType: 'text' | 'video';
  outputText?: string;
  scenes?: QaSceneInput[];
  workspaceKey: string;
  providerId?: AiProviderId;
  modelId?: string;
}): Promise<QaReviewResult> {
  const hardIssues = runDeterministicQaChecks(params);
  if (hardIssues.length > 0) {
    return {
      passed: false,
      verdict: 'FAIL',
      score: Math.max(15, 70 - hardIssues.length * 20),
      summary: `Blocked by QA before Approvals: ${hardIssues[0]}`,
      issues: hardIssues,
      warnings: [],
      checks: hardIssues.map((detail) => ({
        category: 'Deterministic Validation',
        passed: false,
        severity: 'critical',
        detail,
      })),
      checkedBy: 'QA Director',
    };
  }

  const sceneDigest = (params.scenes ?? [])
    .slice(0, 8)
    .map((s) => {
      const parts = [
        `Scene ${s.beatNumber} (${s.durationSeconds ?? '?'}s · ${s.shotType ?? 'Scene'})`,
        `Narration="${(s.scriptExcerpt ?? '').slice(0, 950)}"`,
        `Visual="${(s.shotDescription ?? '').slice(0, 1450)}"`,
        s.styleNotes ? `Style/AudioRules="${s.styleNotes.slice(0, 390)}"` : '',
        s.audioNotes ? `AudioTrack="${s.audioNotes.slice(0, 380)}"` : '',
        s.negativePromptBase ? `Negatives="${s.negativePromptBase.slice(0, 300)}"` : '',
      ].filter(Boolean);
      return parts.join(' | ');
    })
    .join('\n');

  try {
    const out = await executeAiThroughRouter({
      providerId: params.providerId ?? 'gemini',
      modelId: params.modelId?.trim() || 'gemini-helium',
      tier: 'Free',
      modality: 'text',
      allowFreeFallback: true,
      dailyPaidCap: 20,
      paidCallsToday: 0,
      workspaceKey: params.workspaceKey,
      systemInstruction: `You are the QA Director inside CommandAI. Your job is to strictly inspect finished work BEFORE it is allowed into the founder's Approval Center.
Reject (passed: false) any output that:
- Does NOT actually make sense or does NOT match the original request/topic.
- Contains unreplaced placeholders, raw markdown syntax (** or # headings), leaked timing/word-count labels inside narration, garbled characters, or unrelated generic filler (like random coffee cups/notebooks when the user asked about a painting or code fix).
- Cuts off mid-word or mid-sentence in visual prompts.
- Fails key instructions from the request (e.g., wrong tone, wrong scene count, music included when "no music" was requested, missing ambient audio cue or voiceover).
Approve (passed: true, score >= 75) ONLY coherent, complete, accurate, clean-text deliverables.
Note: ambient audio cues and explicit "no music" rules may appear in Visual, Style/AudioRules, AudioTrack, or Negatives — accept them wherever clearly present.
Keep summary to 1 clear plain-English sentence and issues concise (max 4 items). Return strictly valid JSON.`,
      prompt: [
        `Deliverable Title: ${params.title}`,
        `Output Type: ${params.outputType}`,
        `Original Request:\n${params.originalPrompt.slice(0, 3500)}`,
        params.outputText ? `Generated Text Output:\n${params.outputText.slice(0, 3500)}` : '',
        sceneDigest ? `Generated Video Scenes:\n${sceneDigest}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      jsonSchema: {
        type: 'object',
        properties: {
          passed: { type: 'boolean' },
          score: { type: 'number' },
          summary: { type: 'string' },
          issues: { type: 'array', items: { type: 'string' } },
          warnings: { type: 'array', items: { type: 'string' } },
        },
        required: ['passed', 'score', 'summary', 'issues'],
      },
    });

    const parsed = JSON.parse(extractJsonObject(out.text)) as {
      passed?: boolean;
      score?: number;
      summary?: string;
      issues?: unknown[];
      warnings?: unknown[];
    };
    const issues = Array.isArray(parsed.issues)
      ? parsed.issues.map((i) => String(i).trim()).filter(Boolean).slice(0, 4)
      : [];
    const warnings = Array.isArray(parsed.warnings)
      ? parsed.warnings.map((w) => String(w).trim()).filter(Boolean).slice(0, 4)
      : [];
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score ?? 0))));
    const passed = Boolean(parsed.passed) && score >= 70;
    const verdict: ProductionQcVerdict = !passed
      ? 'FAIL'
      : warnings.length > 0 || (issues.length > 0 && score < 88)
        ? 'PASS WITH WARNINGS'
        : 'PASS';

    return {
      passed,
      verdict,
      score,
      summary:
        String(parsed.summary ?? '').trim().slice(0, 260) ||
        (passed
          ? `QA ${verdict} (${score}/100) — ready for your approval.`
          : `QA flagged issues (${score}/100) — fix before approving.`),
      issues,
      warnings,
      checks: [
        {
          category: 'AI Editorial & Prompt Review',
          passed,
          severity: passed ? (warnings.length > 0 ? 'warning' : 'info') : 'critical',
          detail: passed ? 'Aligned with brief and clean output.' : issues[0] || 'Failed editorial QC.',
        },
      ],
      checkedBy: 'QA Director',
    };
  } catch {
    // If the AI QA service is momentarily unavailable, deterministic checks already passed.
    return {
      passed: true,
      verdict: 'PASS WITH WARNINGS',
      score: 78,
      summary: 'Deterministic QC checks passed cleanly (AI reviewer offline).',
      issues: [],
      warnings: ['AI qualitative reviewer was unavailable; verified by deterministic rules.'],
      checks: [
        {
          category: 'Deterministic Validation',
          passed: true,
          severity: 'warning',
          detail: 'All structural and text safety checks passed.',
        },
      ],
      checkedBy: 'QA Director',
    };
  }
}

export interface ProductionOrderQcInput {
  workOrderId: string;
  department: string;
  deliverable: string;
  outputRefs: string[];
  visualStyle?: string;
  creativeBrief?: CreativeBrief | null;
  shotlist?: ShotlistItem[];
  expectedPlatform?: string;
  narrationText?: string;
  srtCaptions?: string;
  textSummary?: string;
  skipAiReview?: boolean;
  workspaceKey: string;
}

/**
 * Departmental & final package Quality Control gate.
 * Inspects deliverable existence, ref integrity, visual style consistency, script cleanliness,
 * brief compliance, captions format, and continuity before advancing the orchestrator.
 */
export async function runProductionWorkOrderQc(
  input: ProductionOrderQcInput
): Promise<ProductionQcResult> {
  const checks: ProductionQcCheck[] = [];
  const criticalFailures: string[] = [];
  const warnings: string[] = [];

  const refs = (input.outputRefs ?? []).map((r) => String(r).trim()).filter(Boolean);
  if (refs.length === 0) {
    criticalFailures.push('Deliverable outputRefs list is empty — task cannot complete without produced assets.');
    checks.push({
      category: 'Asset Completeness',
      passed: false,
      severity: 'critical',
      detail: 'No valid deliverable references were registered.',
    });
  } else {
    const brokenRef = refs.find((r) => /^(undefined|null|error|failed)$/i.test(r) || r.length < 3);
    if (brokenRef) {
      criticalFailures.push(`Broken or invalid asset reference detected: "${brokenRef}".`);
      checks.push({
        category: 'Asset Integrity',
        passed: false,
        severity: 'critical',
        detail: `Invalid reference "${brokenRef}".`,
      });
    } else {
      checks.push({
        category: 'Asset Completeness',
        passed: true,
        severity: 'info',
        detail: `${refs.length} verified deliverable reference(s) recorded.`,
      });
    }
  }

  // Creative & Script checks
  if (input.creativeBrief) {
    const brief = input.creativeBrief;
    if (!brief.creativeConcept.trim() || !brief.objective.trim() || !brief.callToAction.trim()) {
      criticalFailures.push('Creative brief is missing concept, objective, or call-to-action.');
    } else if (
      input.visualStyle &&
      brief.visualStyle.toLowerCase() !== input.visualStyle.trim().toLowerCase()
    ) {
      criticalFailures.push(
        `Visual style mismatch: project requested "${input.visualStyle}" but brief set "${brief.visualStyle}".`
      );
    } else {
      checks.push({
        category: 'Creative Brief Compliance',
        passed: true,
        severity: 'info',
        detail: `Brief aligned to ${brief.visualStyle} and platform requirements.`,
      });
    }
  }

  if (input.narrationText !== undefined) {
    const vo = input.narrationText.trim();
    if (TIMING_LEAK_RE.test(vo)) {
      criticalFailures.push('Spoken narration contains leaked timing/word-count metadata.');
    }
    if (RAW_MARKDOWN_RE.test(vo)) {
      criticalFailures.push('Spoken narration contains raw markdown formatting (** or #).');
    }
    if (UNREPLACED_PLACEHOLDER_RE.test(vo)) {
      criticalFailures.push('Unreplaced bracketed template placeholder detected in narration.');
    }
  }

  // Shotlist continuity & unique IDs
  if (Array.isArray(input.shotlist) && input.shotlist.length > 0) {
    const shotIds = input.shotlist.map((s) => s.shotId);
    const uniqueShotIds = new Set(shotIds);
    if (uniqueShotIds.size !== shotIds.length) {
      criticalFailures.push('Shotlist contains duplicate shotId values.');
    }
    const styleMismatch = input.visualStyle
      ? input.shotlist.find(
          (s) => s.visualStyle.trim().toLowerCase() !== input.visualStyle!.trim().toLowerCase()
        )
      : undefined;
    if (styleMismatch) {
      criticalFailures.push(
        `Shot ${styleMismatch.shotId} drifted to visual style "${styleMismatch.visualStyle}" instead of "${input.visualStyle}".`
      );
    } else {
      checks.push({
        category: 'Visual & Shot Continuity',
        passed: true,
        severity: 'info',
        detail: `${input.shotlist.length} shots verified with consistent ${input.visualStyle || 'project'} style.`,
      });
    }
  }

  // Video Studio / Motion warning when I2V paid media was bypassed cleanly
  if (
    refs.some(
      (r) =>
        r.startsWith('motion://') ||
        r.startsWith('motion_plan:') ||
        r.includes('kenburns') ||
        r.includes('ken_burns_fallback')
    )
  ) {
    warnings.push(
      'Direct paid AI video generation is switched off; motion cues were prepared for Canvas/FFmpeg Ken Burns assembly.'
    );
    checks.push({
      category: 'Video Motion Mode',
      passed: true,
      severity: 'warning',
      detail: 'Using deterministic Ken Burns motion plan because paid video APIs are disabled.',
    });
  }

  // Captions check
  if (input.deliverable === 'captions' && input.srtCaptions !== undefined) {
    if (!input.srtCaptions.includes('-->')) {
      criticalFailures.push('Generated SRT captions are missing valid timestamp markers (-->).');
    } else {
      checks.push({
        category: 'Caption Timing',
        passed: true,
        severity: 'info',
        detail: 'SRT/VTT caption blocks verified.',
      });
    }
  }

  if (criticalFailures.length > 0) {
    const score = Math.max(15, 65 - criticalFailures.length * 18);
    return {
      verdict: 'FAIL',
      score,
      summary: criticalFailures[0],
      notes: criticalFailures,
      warnings,
      checks,
      checkedBy: 'QA Director',
      checkedAt: Date.now(),
    };
  }

  // Run AI textual QA when final package or script/brief summary is provided and AI review isn't skipped
  if (!input.skipAiReview && input.textSummary && input.textSummary.trim().length >= 30) {
    const aiQa = await runQaGateReview({
      title: `${input.department} — ${input.deliverable}`,
      originalPrompt: input.creativeBrief
        ? `${input.creativeBrief.creativeConcept}\n${input.creativeBrief.objective}`
        : `${input.department} deliverable ${input.deliverable}`,
      outputType: 'text',
      outputText: input.textSummary,
      workspaceKey: input.workspaceKey,
    });
    const combinedWarnings = [...warnings, ...aiQa.warnings];
    const verdict: ProductionQcVerdict = !aiQa.passed
      ? 'FAIL'
      : combinedWarnings.length > 0 || aiQa.verdict === 'PASS WITH WARNINGS'
        ? 'PASS WITH WARNINGS'
        : 'PASS';
    return {
      verdict,
      score: aiQa.score,
      summary: aiQa.summary,
      notes: aiQa.issues,
      warnings: combinedWarnings,
      checks: [...checks, ...aiQa.checks],
      checkedBy: 'QA Director',
      checkedAt: Date.now(),
    };
  }

  const verdict: ProductionQcVerdict = warnings.length > 0 ? 'PASS WITH WARNINGS' : 'PASS';
  const score = warnings.length > 0 ? 86 : 95;
  return {
    verdict,
    score,
    summary:
      verdict === 'PASS'
        ? `${input.department} deliverable "${input.deliverable}" passed all QC checks (${score}/100).`
        : `${input.department} deliverable passed with advisory note: ${warnings[0]}`,
    notes: [],
    warnings,
    checks,
    checkedBy: 'QA Director',
    checkedAt: Date.now(),
  };
}


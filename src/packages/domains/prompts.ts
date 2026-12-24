import type {
  SavedPromptEffectiveness,
  SavedPromptStatus,
} from '../shared/types.ts';

export interface SavedPromptPreset {
  name: string;
  prompt: string;
  category: string;
  tags: string;
  aiTool: string;
  projectScope: string;
  status: SavedPromptStatus;
  effectiveness: SavedPromptEffectiveness;
}

export const PAINTING_VIDEO_PROMPT_NAME = 'Educational Painting Video (40s / 5×8s)';

export const STANDALONE_EXPLORATIONS_PROJECT = {
  title: 'Standalone Explorations',
  description:
    'General-purpose project for random standalone videos and topics that do not fit into other projects — including 40-second (5 × 8s) educational painting videos, one-off essays, and creative experiments.',
  status: 'In Progress' as const,
  progress: 0,
  ownerName: 'Creative Director',
};

export const SAVED_PROMPTS_PRESET: SavedPromptPreset[] = [
  {
    name: 'Crowdfunding Story Writer',
    prompt:
      "Act as a crowdfunding campaign strategist. Write a compelling 'What's your story?' section for a [PROJECT TYPE] project on Hunda Fund. Include: the problem we're solving, our unique solution, the team behind it, and a clear call-to-action. Tone should be authentic, inspiring, and under 500 words. Project details: [INSERT PROJECT DETAILS].",
    category: 'Marketing & Advertising',
    tags: '#crowdfunding, #storytelling, #hunda-fund, #ad-copy',
    aiTool: 'Claude',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '5 Stars',
  },
  {
    name: 'Campaign Video Script',
    prompt:
      'Write a 1-3 minute campaign video script for a crowdfunding project. Structure: Hook (0-15s), Problem (15-45s), Solution (45-90s), Team/Credibility (90-120s), Call-to-Action (120-180s). Project: [INSERT PROJECT]. Tone: [INSERT TONE].',
    category: 'Marketing & Advertising',
    tags: '#video-script, #crowdfunding, #1-3min-pitch',
    aiTool: 'Claude, ElevenLabs',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '5 Stars',
  },
  {
    name: 'Business Automation Audit',
    prompt:
      'Act as a business automation consultant. I run a [TYPE OF BUSINESS]. Review the 25 automation categories (Email Marketing, Social Media, Lead Gen, Customer Support, Sales Process, Invoicing, Scheduling, Onboarding, File Management, Task Management, Client Communication, Review Requests, Reporting, Content Delivery, Affiliate Management, Expense Tracking, Follow-ups, Surveys, Loyalty, Course Enrollments, Recruiting, Website Maintenance, Data Backup, Analytics, Re-engagement) and identify the top 5 I should implement first based on ROI and ease of setup. For each, recommend specific tools and provide a step-by-step implementation plan.',
    category: 'Workflow Automation',
    tags: '#business-automation, #workflow, #productivity',
    aiTool: 'Claude, ChatGPT',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '4 Stars',
  },
  {
    name: 'Automation Workflow Builder',
    prompt:
      "Design an automation workflow for [SPECIFIC TASK, e.g., 'abandoned cart reminders']. Include: trigger, actions, conditions, tools needed (e.g., Zapier/Make), and a fallback for failures. Output as a step-by-step checklist.",
    category: 'Workflow Automation',
    tags: '#zapier, #make, #workflow-builder, #bot-logic',
    aiTool: 'Claude, Co-Pilot',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '4 Stars',
  },
  {
    name: 'AI Voice Interviewer (100 Questions)',
    prompt:
      "Act as an interviewer helping me build my AI voice identity file. Ask me 100 deep, specific questions about my writing style, values, tone, beliefs, and communication patterns. After each answer, ask 'Give me a real example?' to push for specificity. Track progress as X/100. Start with question 1.",
    category: 'Writing & Editing',
    tags: '#voice-identity, #claude, #personal-branding, #48hr-publishing',
    aiTool: 'Claude',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '5 Stars',
  },
  {
    name: 'Voice Compiler (20K to 4K Token)',
    prompt:
      'Act as a Voice Compiler. I will paste my 20,000-word interview transcript below. Distill it into a 4,000-token portable voice identity file (.md format) that captures: my tone, banned phrases, preferred structures, storytelling patterns, and core beliefs. Format as a reusable system prompt I can paste into any AI. Here is my transcript: [PASTE TRANSCRIPT].',
    category: 'Writing & Editing',
    tags: '#voice-identity, #claude, #prompt-engineering',
    aiTool: 'Claude',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '5 Stars',
  },
  {
    name: 'Brand Guardrail Builder',
    prompt:
      "Help me build a brand guardrail document. List: (1) Topics I will never touch, (2) Exact phrases to ban (e.g., 'game-changer', 'in today's fast world'), (3) Tones to avoid (hype, preachy, salesy), (4) Tones to embrace. My brand is: [DESCRIBE BRAND].",
    category: 'Marketing & Advertising',
    tags: '#brand-voice, #boundaries, #content-creation',
    aiTool: 'Claude, Gemini',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '4 Stars',
  },
  {
    name: 'Cloud Security Audit Prompt',
    prompt:
      'Act as a cloud security architect. Audit my app\'s API key strategy. My app uses [LIST APIS]. Identify: (1) Keys that should never be client-side, (2) Services that share keys dangerously, (3) Billing tier risks, (4) Project isolation failures. Provide a secure architecture diagram and migration plan. Current setup: [DESCRIBE SETUP].',
    category: 'App & Bot Development',
    tags: '#security, #google-cloud, #api-keys, #risk-management, #android-app',
    aiTool: 'Claude, Qwen',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '5 Stars',
  },
  {
    name: 'Disaster Recovery Plan Builder',
    prompt:
      'Create a disaster recovery plan for a SaaS/app business with [X] users and [Y] ARR. Cover: (1) API key compromise, (2) Cloud provider suspension, (3) Data freeze scenarios, (4) Communication plan for users, (5) Backup provider strategy. Include RTO and RPO targets.',
    category: 'App & Bot Development',
    tags: '#disaster-recovery, #business-continuity, #risk-management',
    aiTool: 'Claude, ChatGPT',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '4 Stars',
  },
  {
    name: 'Multi-Cloud Risk Analysis',
    prompt:
      'Analyze the risks of running my entire business on a single cloud provider (Google Cloud/AWS/Azure). Compare with a multi-cloud strategy. Include: cost analysis, complexity trade-offs, real failure case studies, and a recommended hybrid approach for a startup with [X] users.',
    category: 'Research & Analysis',
    tags: '#cloud-strategy, #risk-analysis, #single-point-of-failure',
    aiTool: 'Qwen, Kimi',
    projectScope: 'General',
    status: 'Master Template',
    effectiveness: '4 Stars',
  },
  {
    name: 'Font Pairing Recommender',
    prompt:
      "I'm designing [PROJECT TYPE, e.g., a children's book cover / marketing deck / app UI] with a [MOOD: playful/professional/luxury/minimal] vibe. Recommend the best font pairing from the 12 proven combinations (e.g., Montserrat/Open Sans, Playfair/Lato, Poppins/Nunito, Space Grotesk/Inter), and explain why. Also suggest colors that complement the pairing. Project context: [DESCRIBE PROJECT].",
    category: 'Content Creation',
    tags: '#design, #typography, #branding, #kindness-corner',
    aiTool: 'Claude, Gemini',
    projectScope: 'Kindness Corner',
    status: 'Master Template',
    effectiveness: '4 Stars',
  },
  {
    name: "Children's Book Typography Guide",
    prompt:
      "Recommend font pairings for a children's book series (ages 3-8) focused on kindness and empathy. The fonts must be: highly legible for early readers, warm and friendly, and work for both print and digital (Android app). Suggest 3 pairing options with rationale, and flag any accessibility concerns.",
    category: "Children's Book Development",
    tags: '#kindness-corner, #typography, #design, #ages-3-8',
    aiTool: 'Claude',
    projectScope: 'Kindness Corner',
    status: 'Master Template',
    effectiveness: '5 Stars',
  },
  {
    name: PAINTING_VIDEO_PROMPT_NAME,
    prompt: `**PROJECT BRIEF**
Create a 40-second cinematic video made of **5 continuous scenes**, each exactly **8 seconds** long.

**Input:**
- Upload a high-resolution image of the painting as the starting reference.
- Painting Title: **[PAINTING TITLE]**
- Artist: **[ARTIST NAME]**

**Core Style Instructions (apply to every scene):**
Preserve the original artist’s use of medium, brushwork, color palette, texture, and period features exactly. Do not modernize, smooth, or photorealize the painting. Keep the authentic look of the original artwork while adding natural organic motion.

No music.
Only natural ambient sound + voice-over.
All text overlays (titles, artist name, etc.) must be added in **post-production only** to prevent distortion of the brushwork during animation.

Final delivery: One stitched MP4 with clean voice-over and audio captions.

---

### SCENE 1 (0:00 – 0:08)
**Animation Prompt:**
Immersive first-person POV stepping into **[PAINTING TITLE]** by **[ARTIST NAME]**. Use the uploaded painting as the exact visual reference. Slow cinematic forward drift into the scene. Add gentle natural motion: [list 3–4 key moving elements specific to this painting]. Preserve the original medium, brushstrokes, color palette, texture, and period features of **[ARTIST NAME]**. Soft volumetric lighting, highly detailed, painterly yet alive, atmospheric, 4K.

**Voice-Over:**
[ambient sound of the environment]
“[Opening line that introduces the painting and the feeling of stepping inside it.]”

---

### SCENE 2 (0:08 – 0:16)
**Animation Prompt:**
Immersive camera view from a slightly different angle or lower/higher position within **[PAINTING TITLE]** by **[ARTIST NAME]**. Continue the gentle cinematic movement. Natural organic motion continues: [list 2–3 moving elements]. Preserve the original medium, brushstrokes, color palette, texture, and period features of **[ARTIST NAME]**. Soft volumetric lighting, highly detailed, painterly yet alive, 4K.

**Voice-Over:**
[ambient sound continuing]
“[Second observation – focus on a key visual or emotional detail.]”

---

### SCENE 3 (0:16 – 0:24)
**Animation Prompt:**
Immersive side or three-quarter camera angle moving slowly through **[PAINTING TITLE]** by **[ARTIST NAME]**. Add subtle natural movement to key elements. Preserve the original medium, brushstrokes, color palette, texture, and period features of **[ARTIST NAME]**. Soft volumetric lighting, highly detailed, painterly yet alive, 4K.

**Voice-Over:**
[ambient sound]
“[Historical or technical insight about the painting or the artist’s approach.]”

---

### SCENE 4 (0:24 – 0:32)
**Animation Prompt:**
Immersive wider or elevated camera view revealing more of the composition of **[PAINTING TITLE]** by **[ARTIST NAME]**. Gentle drifting camera movement. Natural organic motion continues. Preserve the original medium, brushstrokes, color palette, texture, and period features of **[ARTIST NAME]**. Soft volumetric lighting, highly detailed, painterly yet alive, 4K.

**Voice-Over:**
[ambient sound]
“[Deeper emotional or atmospheric observation.]”

---

### SCENE 5 (0:32 – 0:40)
**Animation Prompt:**
Immersive final camera movement that slowly settles or gently pushes deeper into **[PAINTING TITLE]** by **[ARTIST NAME]**. Soft natural motion continues. Preserve the original medium, brushstrokes, color palette, texture, and period features of **[ARTIST NAME]**. Soft volumetric lighting, highly detailed, painterly yet alive, quiet and contemplative ending, 4K.

**Voice-Over:**
[ambient sound fading slightly]
“[Closing reflective line that captures the lasting feeling of the painting.]”

---

**Post-Production Instructions**
- Stitch the five 8-second clips into one continuous MP4.
- Add the voice-over cleanly (no music).
- Include audio captions matching the voice-over.
- Add any titles, painting name, or artist credit only as text overlays in post-production.`,
    category: 'Content Creation',
    tags: '#painting, #art-history, #educational-video, #5x8s, #40s, #no-music, #standalone',
    aiTool: 'Gemini, Veo, ElevenLabs',
    projectScope: 'Standalone Explorations',
    status: 'Master Template',
    effectiveness: '5 Stars',
  },
];

export const MASTER_PROMPTS_KNOWLEDGE_PRESET = {
  title: 'Master Prompt Library — 13 Saved Templates',
  category: 'Governance & SOP' as const,
  sourceType: 'Imported Brief' as const,
  content: `# Master Prompt Library (13 Templates)

Reusable prompt templates across Mel de Bruyn Inc. — indexed in Knowledge and available directly inside Mission Control, Content Calendar, and Video Studio.

## Marketing, Brand & Video
1. **Crowdfunding Story Writer** (5 Stars · General · Claude) — Hunda Fund 'What's your story?' narrative under 500 words.
2. **Campaign Video Script** (5 Stars · General · Claude, ElevenLabs) — 1–3 minute Hook / Problem / Solution / Team / CTA script ready for Video Studio.
3. **Brand Guardrail Builder** (4 Stars · General · Claude, Gemini) — Banned phrases, untouched topics, and embraced voice tones.
4. **${PAINTING_VIDEO_PROMPT_NAME}** (5 Stars · Standalone Explorations · Gemini, Veo, ElevenLabs) — 40-second (5 continuous 8-second scenes) educational painting video preserving brushwork/period style, ambient sound only (no music), per-scene voiceover, and post-production-only text overlays.

## Voice Identity & Children's Books
5. **AI Voice Interviewer (100 Questions)** (5 Stars · General · Claude) — 100-question style/values interview with 'Give me a real example?' depth probe.
6. **Voice Compiler (20K to 4K Token)** (5 Stars · General · Claude) — Distills 20K-word transcript into a portable 4K-token .md voice system prompt.
7. **Font Pairing Recommender** (4 Stars · Kindness Corner · Claude, Gemini) — Typography & colour pairings for covers, decks, and UI.
8. **Children's Book Typography Guide** (5 Stars · Kindness Corner · Claude) — Early-reader legible print + Android typography options for ages 3–8.

## Automation, Cloud Security & Resilience
9. **Business Automation Audit** (4 Stars · General · Claude, ChatGPT) — Top 5 high-ROI automations across 25 business categories.
10. **Automation Workflow Builder** (4 Stars · General · Claude, Co-Pilot) — Trigger, actions, conditions, tools (Zapier/Make), and failure fallbacks.
11. **Cloud Security Audit Prompt** (5 Stars · General · Claude, Qwen) — Audits client-side API key exposure, shared key risks, billing tiers, and migration plans.
12. **Disaster Recovery Plan Builder** (4 Stars · General · Claude, ChatGPT) — Key compromise, cloud suspension, data freeze, user comms, RTO/RPO.
13. **Multi-Cloud Risk Analysis** (4 Stars · General · Qwen, Kimi) — Single-provider failure risk vs hybrid multi-cloud trade-offs.`,
};

function normalizeStatus(raw: string): SavedPromptStatus {
  const val = raw.trim().toLowerCase();
  if (val === 'active') return 'Active';
  if (val === 'draft') return 'Draft';
  if (val === 'archived') return 'Archived';
  return 'Master Template';
}

function normalizeEffectiveness(raw: string): SavedPromptEffectiveness {
  const val = raw.trim().toLowerCase();
  if (val.startsWith('4')) return '4 Stars';
  if (val.startsWith('3')) return '3 Stars';
  if (val.startsWith('2')) return '2 Stars';
  if (val.startsWith('1')) return '1 Star';
  return '5 Stars';
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);

  return rows;
}

export function parsePromptCsv(csvText: string): SavedPromptPreset[] {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) return [];

  const firstLower = rows[0].map((c) => c.toLowerCase());
  const hasHeader =
    firstLower.includes('prompt name') ||
    firstLower.includes('the prompt') ||
    firstLower.includes('prompt');

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const parsed: SavedPromptPreset[] = [];

  for (const cols of dataRows) {
    const name = (cols[0] ?? '').trim();
    const prompt = (cols[1] ?? '').trim();
    if (!name || !prompt) continue;

    parsed.push({
      name: name.slice(0, 200),
      prompt: prompt.slice(0, 8000),
      category: ((cols[2] ?? '').trim() || 'General').slice(0, 120),
      tags: (cols[3] ?? '').trim().slice(0, 400),
      aiTool: ((cols[4] ?? '').trim() || 'Any AI').slice(0, 120),
      projectScope: ((cols[5] ?? '').trim() || 'General').slice(0, 120),
      status: normalizeStatus(cols[6] ?? ''),
      effectiveness: normalizeEffectiveness(cols[7] ?? ''),
    });
  }

  return parsed;
}

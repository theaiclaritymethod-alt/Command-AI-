import type {
  CharacterBibleEntry,
  ContentCalendarItemRecord,
  ShotlistItem,
} from '../shared/types.ts';
import type { WorkOrder } from './engine.ts';

/**
 * Turns one calendar day into work orders. IDs come from the calendar entry, so
 * planning the same day again gives the same IDs instead of duplicate tasks.
 */
export function planFromCalendarDay(rows: ContentCalendarItemRecord[], now = Date.now()): WorkOrder[] {
  if (rows.length === 0) throw new Error('This calendar day has no scenes.');
  const { projectId: calendarProject, day } = rows[0];
  if (rows.some((r) => r.projectId !== calendarProject || r.day !== day)) {
    throw new Error('All scenes must belong to the same calendar day.');
  }
  const scenes = [...rows].sort((a, b) => a.sceneOrder - b.sceneOrder);
  const projectId = `prod_${calendarProject}_d${day}`;
  const order = (
    key: string, department: string, agent: string, description: string,
    deliverable: string, dependsOn: string[], inputs: string[], priority = 1
  ): WorkOrder => ({
    id: `${projectId}_${key}`, projectId, department, agent, description, inputs,
    deliverable, dependsOn: dependsOn.map((d) => `${projectId}_${d}`), priority,
    status: 'QUEUED', createdAt: now, outputRefs: [], previousVersions: [],
    revision: 0, attempts: 0,
  });

  const images = scenes.map((s) =>
    order(`image_${s.sceneOrder}`, 'Visual', 'Graphic Designer', `Image for ${s.scene}`,
      'image', ['script'], [s.imagePrompt], 2));
  const voice = order('voice', 'Audio', 'Video Producer', 'Record the narration', 'audio',
    ['script'], scenes.map((s) => s.voiceover));
  const captions = order('captions', 'Post-production', 'Video Producer', 'Write timed captions',
    'captions', ['voice'], scenes.map((s) => s.onScreenText || s.voiceover));
  const keys = [...scenes.map((s) => `image_${s.sceneOrder}`), 'voice', 'captions'];
  return [
    order('script', 'Creative', 'Copy Chief', 'Confirm script and shotlist', 'script', [],
      scenes.map((s) => s.voiceover), 3),
    ...images,
    voice,
    captions,
    order('assembly', 'Post-production', 'Video Producer', 'Stitch the final video', 'video',
      keys, []),
    order('final_qc', 'Quality Control', 'QA Director', 'Check the finished package', 'report',
      ['assembly'], []),
  ];
}

export function buildProductionWorkflowOrders(params: {
  projectId: string;
  title: string;
  shotlist: ShotlistItem[];
  characterBible: CharacterBibleEntry[];
  scenes: ContentCalendarItemRecord[];
  outputFormats?: string;
  now?: number;
}): WorkOrder[] {
  const { projectId, title, shotlist, characterBible, scenes, outputFormats = 'MP4 + Stills + SRT/VTT', now = Date.now() } = params;
  const makeOrder = (
    key: string,
    department: string,
    agent: string,
    skillId: string,
    description: string,
    deliverable: string,
    dependsOn: string[],
    inputs: string[],
    priority: number
  ): WorkOrder => ({
    id: `${projectId}_${key}`,
    projectId,
    department,
    agent,
    skillId,
    description,
    inputs,
    deliverable,
    dependsOn: dependsOn.map((d) => `${projectId}_${d}`),
    priority,
    status: 'QUEUED',
    createdAt: now,
    outputRefs: [],
    previousVersions: [],
    revision: 0,
    attempts: 0,
  });

  const orders: WorkOrder[] = [];
  orders.push(
    makeOrder(
      'creative_planning',
      'Creative',
      'Copy Chief',
      'story_architect',
      `Finalize Creative Brief, Script, and ${shotlist.length}-shot Shotlist for "${title}"`,
      'creative_package',
      [],
      scenes.map((s) => s.voiceover || s.scenePurpose || s.theme),
      5
    )
  );

  const visualDeps = ['creative_planning'];
  if (characterBible.length > 0) {
    orders.push(
      makeOrder(
        'character_refs',
        'Visual',
        'Brand Strategist',
        'character_bible_continuity',
        `Generate & lock character reference plates (${characterBible.map((c) => c.identity).join(', ')})`,
        'character_refs',
        ['creative_planning'],
        characterBible.map((c) => `${c.identity}: ${c.physicalAppearance} | ${c.clothing}`),
        4
      )
    );
    visualDeps.push('character_refs');
  }

  const videoKeys: string[] = [];
  shotlist.forEach((shot, idx) => {
    const n = idx + 1;
    const imgKey = `image_${n}`;
    const vidKey = `video_${n}`;
    orders.push(
      makeOrder(
        imgKey,
        'Visual',
        'Graphic Designer',
        'visual_composition_director',
        `Generate ${shot.visualStyle} keyframe for ${shot.shotId} (Scene ${shot.sceneNumber})`,
        'image',
        visualDeps,
        [shot.imageGenerationPrompt, shot.continuityInstructions],
        3
      )
    );
    orders.push(
      makeOrder(
        vidKey,
        'Video Studio',
        'Video Producer',
        'animation_direction',
        `Produce motion / animation clip for ${shot.shotId} (${shot.cameraMovement})`,
        'video',
        [imgKey],
        [shot.videoGenerationPrompt, shot.cameraMovement],
        2
      )
    );
    videoKeys.push(vidKey);
  });

  orders.push(
    makeOrder(
      'audio_narration',
      'Audio',
      'Video Producer',
      'audio_direction',
      'Synthesize voiceover narration & register sound cues',
      'audio',
      ['creative_planning'],
      shotlist.map((s) => s.dialogue).filter(Boolean),
      3
    )
  );

  orders.push(
    makeOrder(
      'captions_timing',
      'Post-production',
      'Video Producer',
      'post_production',
      'Build timed SRT & WebVTT caption tracks synced to scene durations',
      'captions',
      ['creative_planning', 'audio_narration'],
      shotlist.map((s) => `${s.shotId}: ${s.sceneDurationSec}s`),
      2
    )
  );

  orders.push(
    makeOrder(
      'post_assembly',
      'Post-production',
      'Video Producer',
      'directors_cut',
      `Assemble timeline, transitions, Video Studio stitch project (${outputFormats})`,
      'assembly',
      [...videoKeys, 'audio_narration', 'captions_timing'],
      [`Shots: ${shotlist.length}`, `Formats: ${outputFormats}`],
      1
    )
  );

  orders.push(
    makeOrder(
      'final_qc',
      'Quality Control',
      'QA Director',
      'production_qa',
      'Run holistic Quality Control audit across brief, style, continuity, captions & deliverables',
      'qc_report',
      ['post_assembly'],
      [title],
      1
    )
  );

  orders.push(
    makeOrder(
      'final_delivery',
      'Operations',
      'Executive Director',
      'post_production',
      'Compile Final Deliverable Package, Executive Report & update calendar references (manual publish hold)',
      'delivery_package',
      ['final_qc'],
      [title],
      0
    )
  );

  return orders;
}

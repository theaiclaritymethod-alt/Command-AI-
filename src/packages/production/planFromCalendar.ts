import type { ContentCalendarItemRecord } from '../shared/types.ts';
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

import type { WorkflowStage } from '../shared/types.ts';

export interface WorkflowStageMeta {
  stage: WorkflowStage;
  summary: string;
  leadRole: string;
}

export const WORKFLOW_STAGES: WorkflowStageMeta[] = [
  {
    stage: 'Planning',
    summary: 'Executive Director decomposes the mission into scoped deliverables.',
    leadRole: 'Executive Director',
  },
  {
    stage: 'Research',
    summary: 'Audience, competitive, and positioning intelligence gathered.',
    leadRole: 'Research Director',
  },
  {
    stage: 'Content',
    summary: 'Messaging architecture, copy drafts, and lifecycle sequences.',
    leadRole: 'Copy Chief',
  },
  {
    stage: 'Creative',
    summary: 'Visual systems, brand collateral, and video assets produced.',
    leadRole: 'Graphic Designer',
  },
  {
    stage: 'QA',
    summary: 'Brand voice, completeness, and quality gate verification.',
    leadRole: 'QA Director',
  },
  {
    stage: 'Approval',
    summary: 'Packaged deliverables awaiting founder sign-off.',
    leadRole: 'Executive Director',
  },
];

export type AppRoute =
  | '/'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/reset-password'
  | '/dashboard'
  | '/mission-control'
  | '/projects'
  | '/workflow'
  | '/content-calendar'
  | '/knowledge'
  | '/video-studio'
  | '/workforce'
  | '/command-deck'
  | '/approvals'
  | '/analytics'
  | '/ai-router'
  | '/production'
  | '/settings';

export type MissionStatus = 'Planning' | 'Active' | 'Completed' | 'Archived';
export type ProjectStatus = 'Planning' | 'In Progress' | 'Review' | 'Completed';
export type WorkflowStage = 'Planning' | 'Research' | 'Content' | 'Creative' | 'QA' | 'Approval';
export type TaskStatus = 'Pending' | 'In Progress' | 'Done';
export type TaskPriority = 'Low' | 'Medium' | 'High';
export type AgentStatus = 'Standby' | 'Active' | 'Paused';
export type AgentAvailability = 'Available' | 'Allocated' | 'Awaiting Mission';
export type ApprovalStatus = 'Pending' | 'Approved' | 'Changes Requested';

export interface UserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'owner' | 'member';
  createdAt: Date | null;
  updatedAt: Date | null;
}

import type {
  AiCostTier,
  AiModality,
  AiProviderId,
  AiTaskCategory,
} from '../domains/aiRouter.ts';

export interface AiRouterConfigRecord {
  ownerId: string;
  defaultFreeProvider: AiProviderId;
  defaultFreeModel: string;
  defaultHeavyProvider: AiProviderId;
  defaultHeavyModel: string;
  defaultAudioModel: string;
  allowPaidFallback: boolean;
  dailyPaidCap: number;
  customModelsJson: string;
  updatedAt: Date | null;
}

export interface AiRunRecord {
  id: string;
  ownerId: string;
  missionId: string;
  taskCategory: AiTaskCategory;
  workerRole: string;
  providerId: AiProviderId;
  modelId: string;
  tier: AiCostTier;
  promptSummary: string;
  outputText: string;
  latencyMs: number;
  rating: number;
  notes: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ProviderStatusClientRecord {
  id: AiProviderId;
  label: string;
  envVarName: string;
  optionalUrlEnvVar?: string;
  configured: boolean;
  modality: 'llm' | 'audio';
  supportsLiveSync: boolean;
  summary: string;
  customDisplayName?: string;
  customDefaultModel?: string;
}

export type { AiCostTier, AiModality, AiProviderId, AiTaskCategory };

export interface ProfileRecord {
  uid: string;
  displayName: string;
  jobTitle: string;
  organizationId: string;
  updatedAt: Date | null;
}

export interface OrganizationRecord {
  id: string;
  ownerId: string;
  name: string;
  industry: string;
  website: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface MissionRecord {
  id: string;
  ownerId: string;
  title: string;
  goal: string;
  status: MissionStatus;
  executiveSummary: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ProjectRecord {
  id: string;
  ownerId: string;
  missionId?: string;
  title: string;
  description: string;
  status: ProjectStatus;
  progress: number;
  ownerName: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AgentRoleDefinition {
  roleKey: string;
  name: string;
  department: string;
  isExecutive: boolean;
  defaultStatus: AgentStatus;
  defaultTask: string;
  defaultAvailability: AgentAvailability;
  mandate: string;
}

export interface AgentRecord {
  id: string;
  ownerId: string;
  roleKey: string;
  name: string;
  department: string;
  status: AgentStatus;
  currentTask: string;
  availability: AgentAvailability;
  isExecutive: boolean;
  updatedAt: Date | null;
}

export interface TaskRecord {
  id: string;
  ownerId: string;
  projectId?: string;
  missionId?: string;
  title: string;
  description?: string;
  stage: WorkflowStage;
  assignedAgent: string;
  status: TaskStatus;
  priority: TaskPriority;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ApprovalRecord {
  id: string;
  ownerId: string;
  projectId?: string;
  missionId?: string;
  title: string;
  deliverableType: string;
  summary: string;
  status: ApprovalStatus;
  submittedBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface BusinessSettingsRecord {
  ownerId: string;
  businessName: string;
  industry: string;
  website: string;
  brandVoice: string;
  primaryGoal: string;
  updatedAt: Date | null;
}

export interface ActivityLogRecord {
  id: string;
  ownerId: string;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  actor: string;
  createdAt: Date | null;
}

export type KnowledgeCategory =
  | 'Brand Identity'
  | 'Product & Curriculum'
  | 'Architecture & Ops'
  | 'Governance & SOP';

export type KnowledgeSourceType =
  | 'Pasted Markdown'
  | 'Uploaded File'
  | 'Imported Brief';

export type KnowledgeDocStatus = 'Indexed' | 'Needs Review' | 'Superseded';

export interface KnowledgeDocRecord {
  id: string;
  ownerId: string;
  title: string;
  category: KnowledgeCategory;
  sourceType: KnowledgeSourceType;
  content: string;
  usefulHighlights: string;
  improvementNotes: string;
  status: KnowledgeDocStatus;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type BookLinkedProject =
  | 'Author-Level'
  | 'Ubuntu Addiction Recovery'
  | 'ProcessProof'
  | 'Pipeline Studio Assistant';

export type AuthorBookStatus = 'Published' | 'In Production' | 'Blueprint';

export interface AuthorBookRecord {
  id: string;
  ownerId: string;
  authorName: string;
  title: string;
  seriesName: string;
  scopeLabel: string;
  linkedProject: BookLinkedProject;
  roleInEcosystem: string;
  status: AuthorBookStatus;
  createdAt: Date | null;
  updatedAt: Date | null;
}

import type {
  VideoAspectRatio,
  VideoFailureTag,
  VideoLinkedBrand,
  VideoPlatform,
  VideoProjectStatus,
  VideoResultStatus,
  VideoShotStatus,
  VideoToolId,
} from '../domains/videoStudio.ts';

export interface VideoProjectRecord {
  id: string;
  ownerId: string;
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
  referenceImageUrl?: string;
  status: VideoProjectStatus;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface VideoShotRecord {
  id: string;
  ownerId: string;
  videoProjectId: string;
  beatNumber: number;
  scriptExcerpt: string;
  visualGoal: string;
  shotDescription: string;
  shotType: string;
  durationSeconds: number;
  aspectRatio: VideoAspectRatio;
  cameraMovement: string;
  mainSubject: string;
  environment: string;
  lighting: string;
  mood: string;
  styleNotes: string;
  negativePromptBase: string;
  recommendedToolId: VideoToolId;
  backupToolId: VideoToolId;
  status: VideoShotStatus;
  editorNotes: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface VideoPromptVersionRecord {
  id: string;
  ownerId: string;
  videoProjectId: string;
  shotId: string;
  toolProfileId: VideoToolId;
  versionLabel: string;
  fullPrompt: string;
  negativePrompt: string;
  cameraNotes: string;
  motionNotes: string;
  audioNotes: string;
  continuityNotes: string;
  isApproved: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface VideoGenerationResultRecord {
  id: string;
  ownerId: string;
  videoProjectId: string;
  shotId: string;
  promptVersionId: string;
  toolProfileId: VideoToolId;
  resultUrl: string;
  screenshotUrl: string;
  rating: number;
  whatWorked: string;
  whatFailed: string;
  failureTags: VideoFailureTag[];
  status: VideoResultStatus;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface VideoPromptRevisionRecord {
  id: string;
  ownerId: string;
  videoProjectId: string;
  shotId: string;
  originalPromptVersionId: string;
  resultId: string;
  failureDescription: string;
  failureTags: VideoFailureTag[];
  diagnosis: string;
  revisedPrompt: string;
  revisedNegativePrompt: string;
  saferVersion: string;
  cinematicVersion: string;
  changeNotes: string;
  toolSpecificTips: string;
  createdAt: Date | null;
}

export interface VideoExportPackRecord {
  id: string;
  ownerId: string;
  videoProjectId: string;
  title: string;
  markdownContent: string;
  approvedShotCount: number;
  totalShotCount: number;
  createdAt: Date | null;
}

export type TradingBotPlatform =
  | 'MetaTrader 5 (MQL5)'
  | 'MetaTrader 4 (MQL4)'
  | 'Python'
  | 'TradingView Pine';

export type TradingBotStatus = 'Active' | 'Needs Fix' | 'Testing' | 'Paused' | 'Archived';

export interface TradingBotRecord {
  id: string;
  ownerId: string;
  projectId: string;
  name: string;
  fileName: string;
  version: string;
  platform: TradingBotPlatform;
  magicNumber: string;
  strategySummary: string;
  timeframes: string;
  riskSummary: string;
  auditFindings: string;
  sourceCode: string;
  status: TradingBotStatus;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type SavedPromptStatus = 'Master Template' | 'Active' | 'Draft' | 'Archived';

export type SavedPromptEffectiveness =
  | '5 Stars'
  | '4 Stars'
  | '3 Stars'
  | '2 Stars'
  | '1 Star';

export interface SavedPromptRecord {
  id: string;
  ownerId: string;
  name: string;
  prompt: string;
  category: string;
  tags: string;
  aiTool: string;
  projectScope: string;
  status: SavedPromptStatus;
  effectiveness: SavedPromptEffectiveness;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type ContentProductionStatus =
  | 'Prompt pack complete – image not generated'
  | 'Outstanding – prompt draft'
  | 'Image generated'
  | 'Animated clip ready'
  | 'Voiceover ready'
  | 'Stitched & ready to post'
  | 'Published';

export type CalendarApprovalState = 'PLANNED' | 'APPROVED';

export type ProductionOrchestrationStatus =
  | 'PLANNED'
  | 'APPROVED'
  | 'QUEUED FOR PRODUCTION'
  | 'IN PRODUCTION'
  | 'AWAITING QUALITY CONTROL'
  | 'REVISION REQUIRED'
  | 'APPROVED FOR DELIVERY'
  | 'COMPLETED'
  | 'FAILED'
  | 'BLOCKED';

export interface ContentCalendarItemRecord {
  id: string;
  ownerId: string;
  projectId: string;
  day: number;
  theme: string;
  scene: string;
  sceneOrder: number;
  scenePurpose: string;
  imagePrompt: string;
  animationPrompt: string;
  voiceover: string;
  onScreenText: string;
  productionStatus: ContentProductionStatus;
  notes: string;
  assetUrl: string;
  approvalState?: CalendarApprovalState;
  orchestrationStatus?: ProductionOrchestrationStatus;
  productionProjectId?: string;
  targetAudience?: string;
  platform?: string;
  contentFormat?: string;
  campaignBrand?: string;
  publishDate?: string;
  creativeDirection?: string;
  requiredMessaging?: string;
  callToAction?: string;
  brandGuidelines?: string;
  outputFormats?: string;
  visualStyle?: string;
  outputRefsJson?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type ProductionSkillId =
  | 'story_architect'
  | 'character_bible_continuity'
  | 'scriptwriting'
  | 'shotlist_director'
  | 'visual_composition_director'
  | 'cinematography'
  | 'animation_direction'
  | 'audio_direction'
  | 'directors_cut'
  | 'post_production'
  | 'production_qa'
  | (string & {});

export interface ProductionSkillDefinition {
  id: ProductionSkillId;
  name: string;
  department: string;
  defaultAgent: string;
  summary: string;
  executionGuidelines: string[];
  qualityChecklist: string[];
  isBuiltin: boolean;
}

export type ProductionVisualStylePreset =
  | 'Photorealistic human actors'
  | 'Anime'
  | '2D cartoon'
  | '3D animated characters'
  | 'Clay animation'
  | 'Graphic novel';

export type ProductionVisualStyle = ProductionVisualStylePreset | (string & {});

export type ProductionOrderStatus =
  | 'QUEUED'
  | 'ASSIGNED'
  | 'IN PROGRESS'
  | 'SUBMITTED'
  | 'QC REVIEW'
  | 'APPROVED'
  | 'DELIVERED'
  | 'BLOCKED'
  | 'FAILED'
  | 'REJECTED'
  | 'REVISION REQUIRED'
  | 'AWAITING CHECKPOINT';

export type ProductionQcVerdict = 'PASS' | 'PASS WITH WARNINGS' | 'FAIL';

export interface ProductionQcCheck {
  category: string;
  passed: boolean;
  severity: 'info' | 'warning' | 'critical';
  detail: string;
}

export interface ProductionQcResult {
  verdict: ProductionQcVerdict;
  score: number;
  summary: string;
  notes: string[];
  warnings: string[];
  checks?: ProductionQcCheck[];
  checkedBy?: string;
  overriddenByHuman?: boolean;
  overrideReason?: string;
  checkedAt?: number;
}

export interface CreativeBrief {
  creativeConcept: string;
  objective: string;
  targetAudience: string;
  intendedEmotionalResponse: string;
  platformRequirements: string;
  visualDirection: string;
  visualStyle: ProductionVisualStyle;
  requiredMessaging: string;
  callToAction: string;
  brandGuidelines: string;
  skillsApplied: ProductionSkillId[];
}

export interface ProductionScript {
  openingHook: string;
  narrative: string;
  dialogueOrNarration: string;
  sceneDescriptions: string[];
  callToAction: string;
  estimatedDurationSec: number;
}

export interface CharacterBibleEntry {
  characterId: string;
  identity: string;
  physicalAppearance: string;
  clothing: string;
  personality: string;
  voiceCharacteristics: string;
  referenceImages: string[];
  continuityRequirements: string;
}

export interface ShotlistItem {
  shotId: string;
  sceneNumber: number;
  shotNumber: number;
  sceneDescription: string;
  cameraAngle: string;
  cameraDistance: string;
  cameraMovement: string;
  characterPositioning: string;
  facialExpressions: string;
  bodyMovements: string;
  lighting: string;
  environment: string;
  dialogue: string;
  soundEffects: string;
  sceneDurationSec: number;
  imageGenerationPrompt: string;
  videoGenerationPrompt: string;
  requiredAssets: string[];
  continuityInstructions: string;
  visualStyle: string;
}

export interface DeliverableAssetEntry {
  assetId: string;
  kind: 'image' | 'video' | 'audio' | 'captions_srt' | 'captions_vtt' | 'script' | 'shotlist' | 'assembly_manifest' | 'character_ref';
  label: string;
  ref: string;
  mimeType?: string;
  department: string;
  shotId?: string;
  qcVerdict?: ProductionQcVerdict;
  metadata?: Record<string, string | number | boolean>;
}

export interface FinalDeliverablePackage {
  packageId: string;
  productionProjectId: string;
  title: string;
  platform: string;
  contentFormat: string;
  visualStyle: string;
  publishDate: string;
  externalPublishState: 'READY_FOR_MANUAL_PUBLISH' | 'NOT_PUBLISHED';
  assets: DeliverableAssetEntry[];
  srtCaptions: string;
  vttCaptions: string;
  platformCopy: string;
  assembledTimelineJson: string;
  createdAt: number;
}

export interface ExecutiveProductionReport {
  reportId: string;
  productionProjectId: string;
  generatedBy: 'Executive Director';
  generatedAt: number;
  executiveSummary: string;
  projectTitle: string;
  status: ProductionOrchestrationStatus;
  deliverablesCompleted: number;
  deliverablesTotal: number;
  revisionsExecuted: number;
  failuresOrBlocks: string[];
  qcOutcome: ProductionQcResult;
  externalPublishNotice: string;
  recommendations: string[];
}

export interface AutonomyCheckpointSettings {
  ownerId: string;
  requireInitialCreativeDirection: boolean;
  requireBriefChangesApproval: boolean;
  requireExpensiveApiApproval: boolean;
  requireFinalPublicationApproval: boolean;
  requireCriticalQcOverride: boolean;
  defaultVisualStyle: ProductionVisualStyle;
  maxConcurrentTasks: number;
  maxRevisionsPerOrder: number;
  customSkillsJson: string;
  updatedAt: Date | null;
}

export interface ProductionProjectRecord {
  id: string;
  ownerId: string;
  calendarProjectId: string;
  calendarDay: number;
  calendarItemIds: string[];
  title: string;
  theme: string;
  description: string;
  campaignBrand: string;
  platform: string;
  contentFormat: string;
  targetAudience: string;
  publishDate: string;
  visualStyle: ProductionVisualStyle;
  outputFormats: string;
  videoProjectId?: string;
  status: ProductionOrchestrationStatus;
  checkpointWaiting?: string;
  skillsApplied: ProductionSkillId[];
  creativeBrief: CreativeBrief | null;
  script: ProductionScript | null;
  characterBible: CharacterBibleEntry[];
  shotlist: ShotlistItem[];
  finalPackage: FinalDeliverablePackage | null;
  executiveReport: ExecutiveProductionReport | null;
  qcSummary: ProductionQcResult | null;
  lastError?: string;
  startedAtMs?: number;
  completedAtMs?: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ProductionWorkOrderRecord {
  id: string;
  ownerId: string;
  productionProjectId: string;
  orderKey: string;
  department: string;
  agent: string;
  skillId: ProductionSkillId;
  description: string;
  inputs: string[];
  deliverable: string;
  dependsOn: string[];
  priority: number;
  status: ProductionOrderStatus;
  outputRefs: string[];
  previousVersions: string[][];
  revision: number;
  attempts: number;
  providerJobId?: string;
  idempotencyKey: string;
  error?: string;
  qc?: ProductionQcResult;
  startedAtMs?: number;
  completedAtMs?: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type ProductionApiJobStatus =
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'GENERATED'
  | 'RETRIEVED'
  | 'QC_PASSED'
  | 'FAILED';

export interface ProductionApiJobRecord {
  id: string;
  ownerId: string;
  productionProjectId: string;
  workOrderId: string;
  idempotencyKey: string;
  provider: string;
  model: string;
  operation: string;
  providerJobId: string;
  costTier: 'Free' | 'Paid';
  status: ProductionApiJobStatus;
  attempts: number;
  assetRef?: string;
  error?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface VideoProductionScene {
  id: number;
  durationSec: number;
  visualPrompt: string;
  voiceOver: string;
  ambientCue: string;
  overlayText: string;
  assetUrl?: string;
  stillAssetUrl?: string;
  status?: 'PENDING' | 'GENERATING' | 'READY' | 'FAILED';
  error?: string;
  generationMode?: 'image' | 'video';
}

export interface VideoProductionPlan {
  title: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  referenceImageUrl: string;
  negativePrompt: string;
  scenes: VideoProductionScene[];
}

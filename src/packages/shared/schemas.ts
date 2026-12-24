import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const registerSchema = z.object({
  displayName: z.string().trim().min(2, 'Full name is required.').max(120),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
});

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    confirmPassword: z.string().min(8, 'Confirm your password.').max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const MISSION_GOAL_MAX_LENGTH = 25000;

export const missionSubmissionSchema = z.object({
  goal: z
    .string()
    .trim()
    .min(5, 'Describe the mission you want CommandAI to execute.')
    .max(
      MISSION_GOAL_MAX_LENGTH,
      'Mission goal cannot exceed 25,000 characters.'
    ),
});

export const businessSettingsSchema = z.object({
  businessName: z.string().trim().max(160, 'Business name is too long.'),
  industry: z.string().trim().max(120, 'Industry name is too long.'),
  website: z
    .string()
    .trim()
    .max(256, 'Website URL is too long.')
    .refine(
      (val) => val === '' || /^https?:\/\/.+/.test(val) || /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val),
      'Enter a valid website URL (e.g., https://example.com).'
    ),
  brandVoice: z.string().trim().max(1000, 'Brand voice description cannot exceed 1,000 characters.'),
  primaryGoal: z.string().trim().max(1000, 'Primary goal cannot exceed 1,000 characters.'),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(3, 'Task title is required.').max(200),
  stage: z.enum(['Planning', 'Research', 'Content', 'Creative', 'QA', 'Approval']),
  assignedAgent: z.string().trim().min(2).max(120),
  priority: z.enum(['Low', 'Medium', 'High']),
});

export const createProjectSchema = z.object({
  title: z.string().trim().min(2, 'Project title is required.').max(200),
  description: z.string().trim().min(5, 'Project description is required.').max(2000),
  status: z.enum(['Planning', 'In Progress', 'Review', 'Completed']),
  progress: z.number().min(0).max(100),
  ownerName: z.string().trim().min(2, 'Owner name is required.').max(120),
});

export const importKnowledgeDocSchema = z.object({
  title: z.string().trim().min(3, 'Document title is required.').max(200),
  category: z.enum([
    'Brand Identity',
    'Product & Curriculum',
    'Architecture & Ops',
    'Governance & SOP',
  ]),
  sourceType: z.enum(['Pasted Markdown', 'Uploaded File', 'Imported Brief']),
  content: z
    .string()
    .trim()
    .min(20, 'Provide at least 20 characters of knowledge content.')
    .max(25000, 'Document content cannot exceed 25,000 characters.'),
  usefulHighlights: z.string().trim().max(4000).optional(),
  improvementNotes: z.string().trim().max(4000).optional(),
});

export const createAuthorBookSchema = z.object({
  authorName: z.string().trim().min(2, 'Author name is required.').max(120),
  title: z.string().trim().min(2, 'Book title is required.').max(240),
  seriesName: z.string().trim().max(120),
  scopeLabel: z.string().trim().max(120),
  linkedProject: z.enum([
    'Author-Level',
    'Ubuntu Addiction Recovery',
    'ProcessProof',
    'Pipeline Studio Assistant',
  ]),
  roleInEcosystem: z.string().trim().min(3, 'Describe how this book fits your ecosystem.').max(600),
  status: z.enum(['Published', 'In Production', 'Blueprint']),
});

export const createContentCalendarItemSchema = z.object({
  projectId: z.string().trim().min(1, 'Select a project.').max(128),
  day: z.number().int().min(1).max(365),
  theme: z.string().trim().min(1, 'Theme is required.').max(240),
  scene: z.string().trim().min(1, 'Scene label is required.').max(60),
  sceneOrder: z.number().int().min(1).max(20),
  scenePurpose: z.string().trim().max(200),
  imagePrompt: z.string().trim().max(3000),
  animationPrompt: z.string().trim().max(3000),
  voiceover: z.string().trim().max(4000),
  onScreenText: z.string().trim().max(500),
  productionStatus: z.enum([
    'Prompt pack complete – image not generated',
    'Outstanding – prompt draft',
    'Image generated',
    'Animated clip ready',
    'Voiceover ready',
    'Stitched & ready to post',
    'Published',
  ]),
  notes: z.string().trim().max(1000).optional(),
  assetUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => val === '' || /^https?:\/\/.+/.test(val),
      'Asset URL must start with http:// or https://'
    )
    .optional(),
  approvalState: z.enum(['PLANNED', 'APPROVED']).optional(),
  orchestrationStatus: z
    .enum([
      'PLANNED',
      'APPROVED',
      'QUEUED FOR PRODUCTION',
      'IN PRODUCTION',
      'AWAITING QUALITY CONTROL',
      'REVISION REQUIRED',
      'APPROVED FOR DELIVERY',
      'COMPLETED',
      'FAILED',
      'BLOCKED',
    ])
    .optional(),
  productionProjectId: z.string().trim().max(128).optional(),
  targetAudience: z.string().trim().max(300).optional(),
  platform: z.string().trim().max(120).optional(),
  contentFormat: z.string().trim().max(120).optional(),
  campaignBrand: z.string().trim().max(160).optional(),
  publishDate: z.string().trim().max(60).optional(),
  creativeDirection: z.string().trim().max(1500).optional(),
  requiredMessaging: z.string().trim().max(1500).optional(),
  callToAction: z.string().trim().max(400).optional(),
  brandGuidelines: z.string().trim().max(1500).optional(),
  outputFormats: z.string().trim().max(400).optional(),
  visualStyle: z.string().trim().max(240).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type MissionSubmissionInput = z.infer<typeof missionSubmissionSchema>;
export type BusinessSettingsInput = z.infer<typeof businessSettingsSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type ImportKnowledgeDocInput = z.infer<typeof importKnowledgeDocSchema>;
export type CreateAuthorBookInput = z.infer<typeof createAuthorBookSchema>;
export type CreateContentCalendarItemInput = z.infer<typeof createContentCalendarItemSchema>;

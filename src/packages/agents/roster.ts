import type { AgentRoleDefinition } from '../shared/types.ts';

export const WORKFORCE_ROSTER: AgentRoleDefinition[] = [
  {
    roleKey: 'executive_director',
    name: 'Executive Director',
    department: 'Executive Office',
    isExecutive: true,
    defaultStatus: 'Standby',
    defaultTask: 'Ready to receive your next company mission.',
    defaultAvailability: 'Available',
    mandate: 'Single point of communication with the founder. Translates strategic missions into cross-department execution plans.',
  },
  {
    roleKey: 'project_manager',
    name: 'Project Manager',
    department: 'Operations',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Awaiting mission breakdown from Executive Director.',
    defaultAvailability: 'Available',
    mandate: 'Structures project milestones, dependencies, and delivery timelines across specialist departments.',
  },
  {
    roleKey: 'knowledge_manager',
    name: 'Knowledge Manager',
    department: 'Intelligence',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Indexing business profile and brand context.',
    defaultAvailability: 'Available',
    mandate: 'Maintains institutional memory, brand guidelines, and retrieved context for every specialist.',
  },
  {
    roleKey: 'research_director',
    name: 'Research Director',
    department: 'Strategy & Insights',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Awaiting market or audience research brief.',
    defaultAvailability: 'Available',
    mandate: 'Conducts audience analysis, competitor positioning, and market validation.',
  },
  {
    roleKey: 'copy_chief',
    name: 'Copy Chief',
    department: 'Editorial',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Awaiting messaging framework and campaign brief.',
    defaultAvailability: 'Available',
    mandate: 'Owns persuasive messaging, landing page copy, and narrative consistency.',
  },
  {
    roleKey: 'brand_strategist',
    name: 'Brand Strategist',
    department: 'Brand & Positioning',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Awaiting positioning directive.',
    defaultAvailability: 'Available',
    mandate: 'Defines value propositions, category differentiation, and brand voice alignment.',
  },
  {
    roleKey: 'graphic_designer',
    name: 'Graphic Designer',
    department: 'Creative Studio',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Awaiting visual direction and asset specifications.',
    defaultAvailability: 'Available',
    mandate: 'Produces campaign visuals, layout systems, and brand collateral.',
  },
  {
    roleKey: 'video_producer',
    name: 'Video Producer',
    department: 'Creative Studio',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Awaiting script and storyboard approval.',
    defaultAvailability: 'Available',
    mandate: 'Directs short-form and long-form video scripts, storyboards, and launch reels.',
  },
  {
    roleKey: 'seo_specialist',
    name: 'SEO Specialist',
    department: 'Growth',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Awaiting keyword architecture and search intent brief.',
    defaultAvailability: 'Available',
    mandate: 'Structures search intent clusters, technical metadata, and organic discovery.',
  },
  {
    roleKey: 'email_specialist',
    name: 'Email Specialist',
    department: 'Lifecycle & CRM',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Awaiting lifecycle sequence brief.',
    defaultAvailability: 'Available',
    mandate: 'Designs onboarding flows, launch sequences, and retention campaigns.',
  },
  {
    roleKey: 'creative_director',
    name: 'Creative Director',
    department: 'Creative Studio',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Ready to generate multi-day content calendars for active projects.',
    defaultAvailability: 'Available',
    mandate: 'Produces structured multi-day project content calendars in the 9-column production prompt format (Day, Theme, Scene, Scene purpose, Image prompt, Animation prompt, Voiceover, On-screen text, Production status).',
  },
  {
    roleKey: 'qa_director',
    name: 'QA Director',
    department: 'Quality Assurance',
    isExecutive: false,
    defaultStatus: 'Standby',
    defaultTask: 'Monitoring deliverable readiness before Approval Center.',
    defaultAvailability: 'Available',
    mandate: 'Audits brand accuracy, factual rigor, and deliverable polish prior to founder sign-off.',
  },
];

export function getAgentAvatarUrl(agentNameOrRoleKey: string): string {
  const normalized = agentNameOrRoleKey.trim().toLowerCase();
  const match = WORKFORCE_ROSTER.find(
    (role) =>
      role.roleKey.toLowerCase() === normalized ||
      role.name.toLowerCase() === normalized
  );
  const key = match?.roleKey ?? 'executive_director';
  return `/assets/avatars/${key}.png`;
}

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  ActivityLogRecord,
  ApprovalRecord,
  AuthorBookRecord,
  AuthorBookStatus,
  BookLinkedProject,
  BusinessSettingsRecord,
  ContentCalendarItemRecord,
  KnowledgeDocRecord,
  KnowledgeDocStatus,
  MissionRecord,
  ProjectRecord,
  TaskRecord,
  VideoProjectRecord,
  WorkflowStage,
} from '../shared/types.ts';
import {
  formatTaskTag,
  formatVideoProjectTag,
  parseCalendarTag,
  parseTaskTag,
  parseVideoProjectTag,
} from '../domains/pipelineLinks.ts';
import { findApprovalForWork } from './approvalLookup.ts';
import type {
  BusinessSettingsInput,
  CreateAuthorBookInput,
  CreateProjectInput,
  CreateTaskInput,
  ImportKnowledgeDocInput,
} from '../shared/schemas.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { aiCorePort } from '../ai-core/index.ts';
import {
  analyzeKnowledgeDocument,
  AUTHOR_PROFILE_KNOWLEDGE_PRESET,
  MELANIE_KOEN_AUTHOR_BOOKS_PRESET,
  PROCESS_PROOF_KNOWLEDGE_PRESET,
  PROCESS_PROOF_PROJECT_PRESET,
  UBUNTU_PRELAUNCH_CHECKLIST_PRESET,
  UBUNTU_PRELAUNCH_LAUNCH_TASKS_PRESET,
  UBUNTU_RECOVERY_KNOWLEDGE_PRESET,
  UBUNTU_RECOVERY_PROJECT_PRESET,
} from '../domains/index.ts';
import { classifyTaskRouting } from '../domains/taskRouting.ts';

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  return null;
}

function makeDocId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${random}`;
}

function deriveMissionTitle(goal: string): string {
  const paintingMatch = goal.match(/Painting Title:\s*\*?\*?([^\n*]+)\*?\*?/i);
  const artistMatch = goal.match(/Artist:\s*\*?\*?([^\n*]+)\*?\*?/i);
  if (paintingMatch) {
    const pTitle = paintingMatch[1].trim();
    const aName = artistMatch?.[1]?.trim();
    if (pTitle && !/^\[.*\]$/.test(pTitle)) {
      const combined = aName && !/^\[.*\]$/.test(aName) ? `${pTitle} — ${aName}` : pTitle;
      return combined.length <= 72 ? combined : `${combined.slice(0, 69)}...`;
    }
  }

  const lines = goal
    .split('\n')
    .map((line) =>
      line
        .replace(/^#+\s*/, '')
        .replace(/\*\*/g, '')
        .replace(/^[-*_]{3,}$/, '')
        .trim()
    )
    .filter((line) => line.length > 0 && !/^project brief$/i.test(line));

  const cleaned = (lines[0] || goal).replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 72) return cleaned;
  return `${cleaned.slice(0, 69)}...`;
}

const syncUserInFlight = new Map<string, Promise<void>>();

export async function syncUserAccount(firebaseUser: User): Promise<void> {
  const uid = firebaseUser.uid;
  const active = syncUserInFlight.get(uid);
  if (active) {
    return active;
  }

  const run = (async () => {
    const email = (firebaseUser.email ?? 'founder@commandai.app').trim();
    const displayName = (
      firebaseUser.displayName?.trim() || email.split('@')[0] || 'Founder'
    ).slice(0, 120);

    const userRef = doc(db, 'users', uid);
    let userExists = false;
    let needsUserUpdate = false;
    try {
      const existing = await getDoc(userRef);
      userExists = existing.exists();
      if (userExists) {
        const data = existing.data();
        needsUserUpdate =
          data?.displayName !== displayName || data?.email !== email;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }

    try {
      if (!userExists) {
        await setDoc(userRef, {
          uid,
          email,
          displayName,
          role: 'owner',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (needsUserUpdate) {
        await updateDoc(userRef, {
          displayName,
          email,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }

    const profileRef = doc(db, 'profiles', uid);
    let profileExists = false;
    try {
      const existingProfile = await getDoc(profileRef);
      profileExists = existingProfile.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `profiles/${uid}`);
    }

    if (!profileExists) {
      try {
        await setDoc(profileRef, {
          uid,
          displayName,
          jobTitle: 'Founder & CEO',
          organizationId: `org_${uid.slice(0, 16)}`,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `profiles/${uid}`);
      }
    }
  })();

  syncUserInFlight.set(uid, run);
  try {
    await run;
  } finally {
    syncUserInFlight.delete(uid);
  }
}

export async function fetchMissions(uid: string): Promise<MissionRecord[]> {
  const path = 'missions';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        title: String(data.title ?? ''),
        goal: String(data.goal ?? ''),
        status: (data.status as MissionRecord['status']) ?? 'Planning',
        executiveSummary: String(data.executiveSummary ?? ''),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProjects(uid: string): Promise<ProjectRecord[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        missionId: data.missionId ? String(data.missionId) : undefined,
        title: String(data.title ?? ''),
        description: String(data.description ?? ''),
        status: (data.status as ProjectRecord['status']) ?? 'Planning',
        progress: typeof data.progress === 'number' ? data.progress : 0,
        ownerName: String(data.ownerName ?? 'Executive Director'),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchTasks(uid: string): Promise<TaskRecord[]> {
  const path = 'tasks';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        projectId: data.projectId ? String(data.projectId) : undefined,
        missionId: data.missionId ? String(data.missionId) : undefined,
        title: String(data.title ?? ''),
        description: data.description ? String(data.description) : undefined,
        stage: (data.stage as WorkflowStage) ?? 'Planning',
        assignedAgent: String(data.assignedAgent ?? 'Executive Director'),
        status: (data.status as TaskRecord['status']) ?? 'Pending',
        priority: (data.priority as TaskRecord['priority']) ?? 'Medium',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchApprovals(uid: string): Promise<ApprovalRecord[]> {
  const path = 'approvals';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        projectId: data.projectId ? String(data.projectId) : undefined,
        missionId: data.missionId ? String(data.missionId) : undefined,
        title: String(data.title ?? ''),
        deliverableType: String(data.deliverableType ?? 'Deliverable'),
        summary: String(data.summary ?? ''),
        status: (data.status as ApprovalRecord['status']) ?? 'Pending',
        submittedBy: String(data.submittedBy ?? 'Executive Director'),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchActivityLogs(uid: string): Promise<ActivityLogRecord[]> {
  const path = 'activity_logs';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        action: String(data.action ?? ''),
        entityType: String(data.entityType ?? ''),
        entityId: String(data.entityId ?? ''),
        description: String(data.description ?? ''),
        actor: String(data.actor ?? 'Founder'),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchBusinessSettings(uid: string): Promise<BusinessSettingsRecord> {
  const path = `settings/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'settings', uid));
    if (!snap.exists()) {
      return {
        ownerId: uid,
        businessName: '',
        industry: '',
        website: '',
        brandVoice: '',
        primaryGoal: '',
        updatedAt: null,
      };
    }
    const data = snap.data();
    return {
      ownerId: String(data.ownerId ?? uid),
      businessName: String(data.businessName ?? ''),
      industry: String(data.industry ?? ''),
      website: String(data.website ?? ''),
      brandVoice: String(data.brandVoice ?? ''),
      primaryGoal: String(data.primaryGoal ?? ''),
      updatedAt: toDate(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveBusinessSettings(
  uid: string,
  input: BusinessSettingsInput,
  actorName: string
): Promise<void> {
  const settingsRef = doc(db, 'settings', uid);
  const logId = makeDocId('log');
  const logRef = doc(db, 'activity_logs', logId);

  try {
    const existing = await getDoc(settingsRef);
    const batch = writeBatch(db);
    const payload = {
      ownerId: uid,
      businessName: input.businessName,
      industry: input.industry,
      website: input.website,
      brandVoice: input.brandVoice,
      primaryGoal: input.primaryGoal,
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      batch.update(settingsRef, payload);
    } else {
      batch.set(settingsRef, payload);
    }

    batch.set(logRef, {
      ownerId: uid,
      action: 'Updated Business Profile',
      entityType: 'settings',
      entityId: uid,
      description: `Updated business profile for ${input.businessName || 'workspace'}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `settings/${uid}`);
  }
}

export async function submitExecutiveMission(params: {
  uid: string;
  goal: string;
  ownerName: string;
  settings: BusinessSettingsRecord;
  assignedAgent?: string;
  stage?: WorkflowStage;
}): Promise<{
  missionId: string;
  projectId: string;
  taskId: string;
  assignedAgent: string;
  stage: WorkflowStage;
}> {
  const { uid, goal, ownerName, settings } = params;
  const missionId = makeDocId('mis');
  const projectId = makeDocId('prj');
  const taskId = makeDocId('tsk');
  const logId = makeDocId('log');

  const routing = classifyTaskRouting(goal);
  const resolvedAgent = (params.assignedAgent?.trim() || routing.recommendedAgent).slice(0, 120);
  const resolvedStage: WorkflowStage = params.stage ?? routing.recommendedStage;
  const isCodeFix = resolvedAgent === 'QA Director' || routing.isEngineeringProject;

  const title = deriveMissionTitle(goal);
  const envelope = aiCorePort.preparePlanEnvelope({
    missionId,
    organizationId: `org_${uid.slice(0, 16)}`,
    goal,
    businessContext: {
      businessName: settings.businessName,
      industry: settings.industry,
      brandVoice: settings.brandVoice,
      primaryGoal: settings.primaryGoal,
    },
  });

  // Don't open a second copy of a mission that is still unfinished.
  // Filter goal in memory because Firestore only indexes the first 1,500 bytes of string fields.
  const trimmedGoal = goal.trim();
  const ownerMissions = await getDocs(
    query(collection(db, 'missions'), where('ownerId', '==', uid))
  );
  for (const existingMission of ownerMissions.docs) {
    const data = existingMission.data();
    if (data.status === 'Archived' || String(data.goal ?? '').trim() !== trimmedGoal) continue;
    const linked = await getDocs(
      query(
        collection(db, 'tasks'),
        where('ownerId', '==', uid),
        where('missionId', '==', existingMission.id)
      )
    );
    if (linked.docs.some((t) => t.data().status !== 'Done')) {
      throw new Error(
        'This mission is already open. Find it in Workflow and finish it there instead of issuing it again.'
      );
    }
  }

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'missions', missionId), {
      ownerId: uid,
      title,
      goal: goal.trim(),
      status: 'Planning',
      executiveSummary: envelope.executiveSummary,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'projects', projectId), {
      ownerId: uid,
      missionId,
      title,
      description: goal.trim().slice(0, 2000),
      status: 'Planning',
      progress: 10,
      ownerName: resolvedAgent,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'tasks', taskId), {
      ownerId: uid,
      projectId,
      missionId,
      title: isCodeFix
        ? `Resolve code fixes & QA: ${title}`.slice(0, 200)
        : title.slice(0, 200),
      description: (isCodeFix
        ? `Routed to ${resolvedAgent} (${resolvedStage}): ${routing.reason}`
        : `${resolvedAgent} initial mission intake and execution plan.`).slice(0, 2000),
      stage: resolvedStage,
      assignedAgent: resolvedAgent,
      status: 'Pending',
      priority: 'High',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Mission Issued',
      entityType: 'mission',
      entityId: missionId,
      description: `Issued mission "${title}" to ${resolvedAgent} (${resolvedStage}).`,
      actor: ownerName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      missionId,
      projectId,
      taskId,
      assignedAgent: resolvedAgent,
      stage: resolvedStage,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `missions/${missionId}`);
  }
}

export async function createWorkflowTask(
  uid: string,
  input: CreateTaskInput,
  actorName: string
): Promise<string> {
  const taskId = makeDocId('tsk');
  const logId = makeDocId('log');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tasks', taskId), {
      ownerId: uid,
      title: input.title,
      stage: input.stage,
      assignedAgent: input.assignedAgent,
      status: 'Pending',
      priority: input.priority,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Task Created',
      entityType: 'task',
      entityId: taskId,
      description: `Added "${input.title}" to ${input.stage} stage.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tasks/${taskId}`);
  }
}

export async function moveWorkflowTaskStage(
  uid: string,
  taskId: string,
  nextStage: WorkflowStage,
  actorName: string,
  options?: {
    task?: TaskRecord;
    existingApprovals?: ApprovalRecord[];
  }
): Promise<{ approvalCreated: boolean }> {
  const taskRef = doc(db, 'tasks', taskId);
  const logId = makeDocId('log');
  let approvalCreated = false;

  try {
    const batch = writeBatch(db);
    let nextStatus: 'In Progress' | 'Done' = 'In Progress';
    let matched: NonNullable<typeof options>['existingApprovals'] extends Array<infer T> | undefined ? T | undefined : undefined;

    if (nextStage === 'Approval' && options?.task) {
      const task = options.task;
      const matches = (options.existingApprovals ?? []).filter((a) => {
        if (parseTaskTag(a.summary) === task.id) return true;
        return (
          a.title.trim().toLowerCase() === task.title.trim().toLowerCase() &&
          (a.projectId ?? '') === (task.projectId ?? '')
        );
      });
      // Match open approvals before historical Approved records (mirrors findApprovalForWork).
      matched =
        matches.find((a) => a.status === 'Pending') ??
        matches.find((a) => a.status === 'Changes Requested') ??
        matches.find((a) => a.status === 'Approved');

      if (matched?.status === 'Changes Requested') {
        batch.update(doc(db, 'approvals', matched.id), {
          status: 'Pending',
          updatedAt: serverTimestamp(),
        });
        approvalCreated = true;
      } else if (matched?.status === 'Approved') {
        // Already signed off: don't ask again.
        nextStatus = 'Done';
      }
    }

    batch.update(taskRef, {
      stage: nextStage,
      // Wait for explicit Approval Center sign-off before marking a task Done.
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    if (nextStage === 'Approval' && options?.task) {
      const task = options.task;
      const taskTag = formatTaskTag(task.id);

      if (!matched) {
        const approvalId = makeDocId('app');
        const calRef = parseCalendarTag(task.description);
        const videoId = parseVideoProjectTag(task.description);
        const baseSummary = (task.description?.trim() || `Moved to Approval by ${task.assignedAgent}.`)
          .slice(0, 1750);
        const extraTags = [
          taskTag,
          calRef ? `[Calendar:${calRef.projectId}:Day${calRef.day}]` : '',
          videoId ? `[Video:${videoId}]` : '',
        ]
          .filter((tag) => tag && !baseSummary.includes(tag))
          .join(' ');
        const summary = `${baseSummary}${extraTags ? ` ${extraTags}` : ''}`.slice(0, 2000);
        const approvalPayload: Record<string, unknown> = {
          ownerId: uid,
          title: task.title.trim().slice(0, 200),
          deliverableType: videoId || calRef ? 'Video Production' : 'Workflow Deliverable',
          summary,
          status: 'Pending',
          submittedBy: (task.assignedAgent || actorName).slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (task.projectId) {
          approvalPayload.projectId = task.projectId.slice(0, 128);
        }
        if (task.missionId) {
          approvalPayload.missionId = task.missionId.slice(0, 128);
        }
        batch.set(doc(db, 'approvals', approvalId), approvalPayload);
        approvalCreated = true;
      }
    }

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: approvalCreated ? 'Task Sent to Approval Center' : 'Task Moved',
      entityType: 'task',
      entityId: taskId,
      description: approvalCreated
        ? `Moved "${options?.task?.title ?? 'task'}" to Approval and queued it in Approval Center.`
        : `Moved workflow task to ${nextStage}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { approvalCreated };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function updateWorkflowTaskStatus(
  uid: string,
  taskId: string,
  status: 'Pending' | 'In Progress' | 'Done',
  actorName: string
): Promise<void> {
  const taskRef = doc(db, 'tasks', taskId);
  const logId = makeDocId('log');
  try {
    const batch = writeBatch(db);
    batch.update(taskRef, {
      status,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: status === 'Done' ? 'Task Completed' : 'Task Reopened',
      entityType: 'task',
      entityId: taskId,
      description:
        status === 'Done'
          ? 'Manually marked workflow task as Done.'
          : `Updated workflow task status to ${status}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function updateApprovalStatus(
  uid: string,
  approvalId: string,
  status: 'Approved' | 'Changes Requested',
  actorName: string,
  options?: {
    approval?: ApprovalRecord;
    tasks?: TaskRecord[];
    calendarItems?: ContentCalendarItemRecord[];
    videoProjects?: VideoProjectRecord[];
  }
): Promise<{
  updatedTasks: number;
  updatedCalendarRows: number;
  updatedVideoProject: boolean;
}> {
  const approvalRef = doc(db, 'approvals', approvalId);
  const logId = makeDocId('log');
  let updatedTasks = 0;
  let updatedCalendarRows = 0;
  let updatedVideoProject = false;

  try {
    const batch = writeBatch(db);
    batch.update(approvalRef, {
      status,
      updatedAt: serverTimestamp(),
    });

    const approval = options?.approval;
    if (approval) {
      const taskTagId = parseTaskTag(approval.summary);
      const videoId = parseVideoProjectTag(approval.summary);
      const matchedVideo = videoId
        ? options?.videoProjects?.find((p) => p.id === videoId)
        : undefined;
      const calRef =
        parseCalendarTag(approval.summary) ??
        parseCalendarTag(matchedVideo?.creatorNotes);

      // Sync linked Workflow tasks
      const matchingTasks = (options?.tasks ?? []).filter((t) => {
        if (taskTagId && t.id === taskTagId) return true;
        if (
          videoId &&
          parseVideoProjectTag(t.description) === videoId &&
          (t.stage === 'Approval' || !taskTagId)
        ) {
          return true;
        }
        if (calRef && t.stage === 'Approval') {
          const tCal = parseCalendarTag(t.description);
          if (tCal && tCal.projectId === calRef.projectId && tCal.day === calRef.day) {
            return true;
          }
        }
        return (
          t.stage === 'Approval' &&
          t.title.trim().toLowerCase() === approval.title.trim().toLowerCase() &&
          (t.projectId ?? '') === (approval.projectId ?? '')
        );
      });

      for (const task of matchingTasks) {
        batch.update(doc(db, 'tasks', task.id), {
          stage: status === 'Approved' ? 'Approval' : 'QA',
          status: status === 'Approved' ? 'Done' : 'In Progress',
          updatedAt: serverTimestamp(),
        });
        updatedTasks += 1;
      }

      // Sync linked Video Project & Content Calendar day rows on final approval
      if (status === 'Approved') {
        if (matchedVideo && matchedVideo.status !== 'completed') {
          batch.update(doc(db, 'video_projects', matchedVideo.id), {
            status: 'completed',
            updatedAt: serverTimestamp(),
          });
          updatedVideoProject = true;
        }

        if (calRef) {
          const matchingRows = (options?.calendarItems ?? []).filter(
            (row) =>
              row.projectId === calRef.projectId &&
              row.day === calRef.day &&
              row.productionStatus !== 'Published' &&
              row.productionStatus !== 'Stitched & ready to post'
          );
          for (const row of matchingRows) {
            batch.update(doc(db, 'content_calendar_items', row.id), {
              productionStatus: 'Stitched & ready to post',
              updatedAt: serverTimestamp(),
            });
            updatedCalendarRows += 1;
          }
        }
      }
    }

    const syncParts: string[] = [];
    if (updatedTasks > 0) {
      syncParts.push(`${updatedTasks} workflow task${updatedTasks === 1 ? '' : 's'}`);
    }
    if (updatedCalendarRows > 0) {
      syncParts.push(
        `${updatedCalendarRows} calendar scene${updatedCalendarRows === 1 ? '' : 's'}`
      );
    }
    if (updatedVideoProject) {
      syncParts.push('linked video project');
    }
    const syncSuffix =
      syncParts.length > 0 ? ` Synced ${syncParts.join(', ')}.` : '';

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: status === 'Approved' ? 'Deliverable Approved' : 'Changes Requested',
      entityType: 'approval',
      entityId: approvalId,
      description:
        (status === 'Approved'
          ? 'Approved deliverable in Approval Center.'
          : 'Requested changes on deliverable in Approval Center.') + syncSuffix,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { updatedTasks, updatedCalendarRows, updatedVideoProject };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `approvals/${approvalId}`);
  }
}

export async function submitDeliverableForApproval(params: {
  uid: string;
  actorName: string;
  title: string;
  deliverableType: string;
  summary: string;
  submittedBy: string;
  projectId?: string;
  missionId?: string;
  taskId?: string;
  videoProjectId?: string;
}): Promise<string> {
  const approvalId = makeDocId('apr');
  const logId = makeDocId('log');
  const tags: string[] = [];
  if (params.taskId) tags.push(formatTaskTag(params.taskId));
  if (params.videoProjectId) tags.push(formatVideoProjectTag(params.videoProjectId));
  // Trim the text, never the link tags: approval sync depends on them.
  const tagText = tags.join(' ');
  const maxSummaryLen = Math.max(0, 1998 - tagText.length);
  const summaryWithTags = [params.summary.trim().slice(0, maxSummaryLen).trim(), tagText]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 2000);

  try {
    // One approval per piece of work: reuse it, or reopen it after changes.
    const existing = await findApprovalForWork(params);
    if (existing) {
      if (existing.status !== 'Approved') {
        const reopen = writeBatch(db);
        if (existing.status === 'Changes Requested') {
          reopen.update(doc(db, 'approvals', existing.id), {
            status: 'Pending',
            updatedAt: serverTimestamp(),
          });
        }
        if (params.taskId) {
          reopen.update(doc(db, 'tasks', params.taskId), {
            stage: 'Approval',
            status: 'Pending',
            updatedAt: serverTimestamp(),
          });
        }
        await reopen.commit();
      }
      return existing.id;
    }

    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      ownerId: params.uid,
      title: params.title.trim().slice(0, 200) || 'Deliverable ready for review',
      deliverableType: params.deliverableType.trim().slice(0, 80) || 'Deliverable',
      summary: summaryWithTags || 'Ready for your review and approval.',
      status: 'Pending',
      submittedBy: params.submittedBy.trim().slice(0, 120) || 'AI Workforce',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.projectId) payload.projectId = params.projectId.slice(0, 128);
    if (params.missionId) payload.missionId = params.missionId.slice(0, 128);
    batch.set(doc(db, 'approvals', approvalId), payload);

    if (params.taskId) {
      batch.update(doc(db, 'tasks', params.taskId), {
        stage: 'Approval',
        status: 'Pending',
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: params.uid,
      action: 'Sent to Approval Center',
      entityType: 'approval',
      entityId: approvalId,
      description: `Submitted "${params.title.trim().slice(0, 120)}" for approval automatically.`,
      actor: params.actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return approvalId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `approvals/${approvalId}`);
  }
}

export async function fetchKnowledgeDocs(uid: string): Promise<KnowledgeDocRecord[]> {
  const path = 'knowledge_docs';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        title: String(data.title ?? ''),
        category: (data.category as KnowledgeDocRecord['category']) ?? 'Governance & SOP',
        sourceType: (data.sourceType as KnowledgeDocRecord['sourceType']) ?? 'Pasted Markdown',
        content: String(data.content ?? ''),
        usefulHighlights: String(data.usefulHighlights ?? ''),
        improvementNotes: String(data.improvementNotes ?? ''),
        status: (data.status as KnowledgeDocStatus) ?? 'Indexed',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function importKnowledgeDoc(
  uid: string,
  input: ImportKnowledgeDocInput,
  actorName: string
): Promise<string> {
  const docId = makeDocId('kdoc');
  const logId = makeDocId('log');
  const audit = analyzeKnowledgeDocument(input.title, input.content);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'knowledge_docs', docId), {
      ownerId: uid,
      title: input.title.trim(),
      category: input.category,
      sourceType: input.sourceType,
      content: input.content.trim(),
      usefulHighlights: (input.usefulHighlights?.trim() || audit.usefulHighlights).slice(0, 4000),
      improvementNotes: (input.improvementNotes?.trim() || audit.improvementNotes).slice(0, 4000),
      status: audit.suggestedStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Knowledge Imported',
      entityType: 'knowledge_doc',
      entityId: docId,
      description: `Imported "${input.title.trim()}" into Knowledge Base.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `knowledge_docs/${docId}`);
  }
}

export async function updateKnowledgeDocStatus(
  uid: string,
  docId: string,
  status: KnowledgeDocStatus,
  actorName: string
): Promise<void> {
  const docRef = doc(db, 'knowledge_docs', docId);
  const logId = makeDocId('log');
  try {
    const batch = writeBatch(db);
    batch.update(docRef, {
      status,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Knowledge Status Updated',
      entityType: 'knowledge_doc',
      entityId: docId,
      description: `Marked knowledge document as ${status}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `knowledge_docs/${docId}`);
  }
}

export async function deleteKnowledgeDoc(
  uid: string,
  docId: string,
  actorName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'knowledge_docs', docId));
    const logId = makeDocId('log');
    await setDoc(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Knowledge Removed',
      entityType: 'knowledge_doc',
      entityId: docId,
      description: `Removed knowledge document ${docId}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `knowledge_docs/${docId}`);
  }
}

export async function createProject(
  uid: string,
  input: CreateProjectInput,
  actorName: string
): Promise<string> {
  const projectId = makeDocId('prj');
  const logId = makeDocId('log');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'projects', projectId), {
      ownerId: uid,
      title: input.title.trim(),
      description: input.description.trim(),
      status: input.status,
      progress: input.progress,
      ownerName: input.ownerName.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Project Created',
      entityType: 'project',
      entityId: projectId,
      description: `Created project "${input.title.trim()}".`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return projectId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${projectId}`);
  }
}

export async function importProcessProofBundle(
  uid: string,
  actorName: string
): Promise<{ projectId: string; knowledgeDocId: string }> {
  const projectId = makeDocId('prj');
  const knowledgeDocId = makeDocId('kdoc');
  const logId = makeDocId('log');
  const audit = analyzeKnowledgeDocument(
    PROCESS_PROOF_KNOWLEDGE_PRESET.title,
    PROCESS_PROOF_KNOWLEDGE_PRESET.content
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'projects', projectId), {
      ownerId: uid,
      title: PROCESS_PROOF_PROJECT_PRESET.title,
      description: PROCESS_PROOF_PROJECT_PRESET.description,
      status: PROCESS_PROOF_PROJECT_PRESET.status,
      progress: PROCESS_PROOF_PROJECT_PRESET.progress,
      ownerName: PROCESS_PROOF_PROJECT_PRESET.ownerName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'knowledge_docs', knowledgeDocId), {
      ownerId: uid,
      title: PROCESS_PROOF_KNOWLEDGE_PRESET.title,
      category: PROCESS_PROOF_KNOWLEDGE_PRESET.category,
      sourceType: PROCESS_PROOF_KNOWLEDGE_PRESET.sourceType,
      content: PROCESS_PROOF_KNOWLEDGE_PRESET.content,
      usefulHighlights: audit.usefulHighlights,
      improvementNotes: audit.improvementNotes,
      status: audit.suggestedStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Project & Knowledge Imported',
      entityType: 'project',
      entityId: projectId,
      description: 'Added ProcessProof project and imported ProcessProof Project Context.',
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { projectId, knowledgeDocId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `projects/${projectId}`);
  }
}

export async function importUbuntuRecoveryBundle(
  uid: string,
  actorName: string
): Promise<{ projectId: string; knowledgeDocId: string }> {
  const projectId = makeDocId('prj');
  const knowledgeDocId = makeDocId('kdoc');
  const logId = makeDocId('log');
  const audit = analyzeKnowledgeDocument(
    UBUNTU_RECOVERY_KNOWLEDGE_PRESET.title,
    UBUNTU_RECOVERY_KNOWLEDGE_PRESET.content
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'projects', projectId), {
      ownerId: uid,
      title: UBUNTU_RECOVERY_PROJECT_PRESET.title,
      description: UBUNTU_RECOVERY_PROJECT_PRESET.description,
      status: UBUNTU_RECOVERY_PROJECT_PRESET.status,
      progress: UBUNTU_RECOVERY_PROJECT_PRESET.progress,
      ownerName: UBUNTU_RECOVERY_PROJECT_PRESET.ownerName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'knowledge_docs', knowledgeDocId), {
      ownerId: uid,
      title: UBUNTU_RECOVERY_KNOWLEDGE_PRESET.title,
      category: UBUNTU_RECOVERY_KNOWLEDGE_PRESET.category,
      sourceType: UBUNTU_RECOVERY_KNOWLEDGE_PRESET.sourceType,
      content: UBUNTU_RECOVERY_KNOWLEDGE_PRESET.content,
      usefulHighlights: audit.usefulHighlights,
      improvementNotes: audit.improvementNotes,
      status: audit.suggestedStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Project & Knowledge Imported',
      entityType: 'project',
      entityId: projectId,
      description:
        'Added Ubuntu Addiction Recovery project and imported ecosystem, app, website, and books context.',
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { projectId, knowledgeDocId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `projects/${projectId}`);
  }
}

export async function fetchAuthorBooks(uid: string): Promise<AuthorBookRecord[]> {
  const path = 'author_books';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        authorName: String(data.authorName ?? 'Melanie Koen'),
        title: String(data.title ?? ''),
        seriesName: String(data.seriesName ?? ''),
        scopeLabel: String(data.scopeLabel ?? ''),
        linkedProject: (data.linkedProject as BookLinkedProject) ?? 'Author-Level',
        roleInEcosystem: String(data.roleInEcosystem ?? ''),
        status: (data.status as AuthorBookStatus) ?? 'Published',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAuthorBook(
  uid: string,
  input: CreateAuthorBookInput,
  actorName: string
): Promise<string> {
  const bookId = makeDocId('bk');
  const logId = makeDocId('log');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'author_books', bookId), {
      ownerId: uid,
      authorName: input.authorName.trim(),
      title: input.title.trim(),
      seriesName: input.seriesName.trim(),
      scopeLabel: input.scopeLabel.trim(),
      linkedProject: input.linkedProject,
      roleInEcosystem: input.roleInEcosystem.trim(),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Author Book Added',
      entityType: 'author_book',
      entityId: bookId,
      description: `Added "${input.title.trim()}" under ${input.authorName.trim()}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return bookId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `author_books/${bookId}`);
  }
}

export async function importMelanieKoenCatalog(
  uid: string,
  actorName: string
): Promise<{ count: number }> {
  const logId = makeDocId('log');
  const docId = makeDocId('kdoc');
  const audit = analyzeKnowledgeDocument(
    AUTHOR_PROFILE_KNOWLEDGE_PRESET.title,
    AUTHOR_PROFILE_KNOWLEDGE_PRESET.content
  );

  try {
    const batch = writeBatch(db);
    MELANIE_KOEN_AUTHOR_BOOKS_PRESET.forEach((book, idx) => {
      const bookId = `bk_mk_${Date.now()}_${idx + 1}`;
      batch.set(doc(db, 'author_books', bookId), {
        ownerId: uid,
        authorName: book.authorName,
        title: book.title,
        seriesName: book.seriesName,
        scopeLabel: book.scopeLabel,
        linkedProject: book.linkedProject,
        roleInEcosystem: book.roleInEcosystem,
        status: book.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'knowledge_docs', docId), {
      ownerId: uid,
      title: AUTHOR_PROFILE_KNOWLEDGE_PRESET.title,
      category: AUTHOR_PROFILE_KNOWLEDGE_PRESET.category,
      sourceType: AUTHOR_PROFILE_KNOWLEDGE_PRESET.sourceType,
      content: AUTHOR_PROFILE_KNOWLEDGE_PRESET.content,
      usefulHighlights: audit.usefulHighlights,
      improvementNotes: audit.improvementNotes,
      status: 'Indexed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Author Catalog Imported',
      entityType: 'author_book',
      entityId: docId,
      description: `Imported Melanie Koen author profile and ${MELANIE_KOEN_AUTHOR_BOOKS_PRESET.length} books.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { count: MELANIE_KOEN_AUTHOR_BOOKS_PRESET.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'author_books');
  }
}

export async function deleteAuthorBook(
  uid: string,
  bookId: string,
  actorName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'author_books', bookId));
    const logId = makeDocId('log');
    await setDoc(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Author Book Removed',
      entityType: 'author_book',
      entityId: bookId,
      description: `Removed author book ${bookId}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `author_books/${bookId}`);
  }
}

export async function importUbuntuPrelaunchBundle(
  uid: string,
  actorName: string,
  existingProjectId?: string
): Promise<{ knowledgeDocId: string; taskCount: number }> {
  const knowledgeDocId = makeDocId('kdoc');
  const logId = makeDocId('log');
  const audit = analyzeKnowledgeDocument(
    UBUNTU_PRELAUNCH_CHECKLIST_PRESET.title,
    UBUNTU_PRELAUNCH_CHECKLIST_PRESET.content
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'knowledge_docs', knowledgeDocId), {
      ownerId: uid,
      title: UBUNTU_PRELAUNCH_CHECKLIST_PRESET.title,
      category: UBUNTU_PRELAUNCH_CHECKLIST_PRESET.category,
      sourceType: UBUNTU_PRELAUNCH_CHECKLIST_PRESET.sourceType,
      content: UBUNTU_PRELAUNCH_CHECKLIST_PRESET.content,
      usefulHighlights: audit.usefulHighlights,
      improvementNotes: audit.improvementNotes,
      status: audit.suggestedStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    UBUNTU_PRELAUNCH_LAUNCH_TASKS_PRESET.forEach((taskSeed, idx) => {
      const taskId = `tsk_uap_${Date.now()}_${idx + 1}`;
      batch.set(doc(db, 'tasks', taskId), {
        ownerId: uid,
        ...(existingProjectId ? { projectId: existingProjectId } : {}),
        title: taskSeed.title.slice(0, 200),
        description: taskSeed.description.slice(0, 2000),
        stage: taskSeed.stage,
        assignedAgent: taskSeed.assignedAgent,
        status: 'Pending',
        priority: taskSeed.priority,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Pre-Launch Checklist Imported',
      entityType: 'knowledge_doc',
      entityId: knowledgeDocId,
      description: `Imported Ubuntu Recovery Pre-Launch Checklist and ${UBUNTU_PRELAUNCH_LAUNCH_TASKS_PRESET.length} prioritized launch tasks.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      knowledgeDocId,
      taskCount: UBUNTU_PRELAUNCH_LAUNCH_TASKS_PRESET.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `knowledge_docs/${knowledgeDocId}`);
  }
}

export interface LinkedVideoCascadeIds {
  projectIds: string[];
  shotIds: string[];
  promptIds: string[];
  resultIds: string[];
  revisionIds: string[];
  packIds: string[];
}

function dedupeDeleteOps(ops: Array<{ col: string; id: string }>): Array<{ col: string; id: string }> {
  const seen = new Set<string>();
  const out: Array<{ col: string; id: string }> = [];
  for (const op of ops) {
    if (!op.id) continue;
    const key = `${op.col}::${op.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(op);
  }
  return out;
}

function expandVideoDeleteOps(videoCascade?: LinkedVideoCascadeIds): Array<{ col: string; id: string }> {
  if (!videoCascade) return [];
  return [
    ...videoCascade.promptIds.map((id) => ({ col: 'video_prompts', id })),
    ...videoCascade.resultIds.map((id) => ({ col: 'video_results', id })),
    ...videoCascade.revisionIds.map((id) => ({ col: 'video_revisions', id })),
    ...videoCascade.packIds.map((id) => ({ col: 'video_export_packs', id })),
    ...videoCascade.shotIds.map((id) => ({ col: 'video_shots', id })),
    ...videoCascade.projectIds.map((id) => ({ col: 'video_projects', id })),
  ];
}

async function commitCascadeDelete(params: {
  uid: string;
  ops: Array<{ col: string; id: string }>;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  actorName: string;
  errorPath: string;
}): Promise<void> {
  const uniqueOps = dedupeDeleteOps(params.ops);
  const MAX_PER_BATCH = 450;
  try {
    for (let i = 0; i < uniqueOps.length; i += MAX_PER_BATCH) {
      const slice = uniqueOps.slice(i, i + MAX_PER_BATCH);
      const batch = writeBatch(db);
      slice.forEach((op) => {
        batch.delete(doc(db, op.col, op.id));
      });

      if (i + MAX_PER_BATCH >= uniqueOps.length) {
        const logId = makeDocId('log');
        batch.set(doc(db, 'activity_logs', logId), {
          ownerId: params.uid,
          action: params.action.slice(0, 100),
          entityType: params.entityType.slice(0, 64),
          entityId: params.entityId.slice(0, 128),
          description: params.description.slice(0, 500),
          actor: (params.actorName || 'Founder').slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, params.errorPath);
  }
}

export async function abortMissionCascade(params: {
  uid: string;
  missionId: string;
  missionTitle: string;
  departmentName: string;
  workerName: string;
  actorName: string;
  linkedProjectIds: string[];
  linkedTaskIds: string[];
  linkedRunIds: string[];
  linkedApprovalIds?: string[];
  videoCascade?: LinkedVideoCascadeIds;
}): Promise<void> {
  const {
    uid,
    missionId,
    missionTitle,
    departmentName,
    workerName,
    actorName,
    linkedProjectIds,
    linkedTaskIds,
    linkedRunIds,
    linkedApprovalIds = [],
    videoCascade,
  } = params;

  const ops: Array<{ col: string; id: string }> = [
    { col: 'missions', id: missionId },
    ...linkedProjectIds.map((id) => ({ col: 'projects', id })),
    ...linkedTaskIds.map((id) => ({ col: 'tasks', id })),
    ...linkedRunIds.map((id) => ({ col: 'ai_runs', id })),
    ...linkedApprovalIds.map((id) => ({ col: 'approvals', id })),
    ...expandVideoDeleteOps(videoCascade),
  ];

  await commitCascadeDelete({
    uid,
    ops,
    action: 'Mission Aborted',
    entityType: 'mission',
    entityId: missionId,
    description: `Aborted and shredded mission "${missionTitle.slice(0, 160)}" via ${workerName} (${departmentName}). Removed ${linkedProjectIds.length} project(s), ${linkedTaskIds.length} task(s), ${linkedRunIds.length} run(s), ${linkedApprovalIds.length} approval(s), and ${videoCascade?.projectIds.length ?? 0} video(s).`,
    actorName,
    errorPath: `missions/${missionId}`,
  });
}

export async function abortTaskCascade(params: {
  uid: string;
  taskId: string;
  taskTitle: string;
  departmentName: string;
  workerName: string;
  actorName: string;
  linkedApprovalIds: string[];
  videoCascade?: LinkedVideoCascadeIds;
}): Promise<void> {
  const ops: Array<{ col: string; id: string }> = [
    { col: 'tasks', id: params.taskId },
    ...params.linkedApprovalIds.map((id) => ({ col: 'approvals', id })),
    ...expandVideoDeleteOps(params.videoCascade),
  ];

  await commitCascadeDelete({
    uid: params.uid,
    ops,
    action: 'Task Aborted',
    entityType: 'task',
    entityId: params.taskId,
    description: `Aborted and shredded task "${params.taskTitle.slice(0, 180)}" via ${params.workerName} (${params.departmentName}). Cleared ${params.linkedApprovalIds.length} linked approval(s) and ${params.videoCascade?.projectIds.length ?? 0} video(s).`,
    actorName: params.actorName,
    errorPath: `tasks/${params.taskId}`,
  });
}

export async function abortApprovalCascade(params: {
  uid: string;
  approvalId: string;
  approvalTitle: string;
  departmentName: string;
  workerName: string;
  actorName: string;
  linkedTaskIds: string[];
  siblingApprovalIds?: string[];
  linkedMissionId?: string;
  linkedProjectIds?: string[];
  linkedRunIds?: string[];
  videoCascade?: LinkedVideoCascadeIds;
}): Promise<void> {
  const ops: Array<{ col: string; id: string }> = [
    { col: 'approvals', id: params.approvalId },
    ...(params.siblingApprovalIds ?? []).map((id) => ({ col: 'approvals', id })),
    ...params.linkedTaskIds.map((id) => ({ col: 'tasks', id })),
    ...(params.linkedProjectIds ?? []).map((id) => ({ col: 'projects', id })),
    ...(params.linkedRunIds ?? []).map((id) => ({ col: 'ai_runs', id })),
    ...(params.linkedMissionId ? [{ col: 'missions', id: params.linkedMissionId }] : []),
    ...expandVideoDeleteOps(params.videoCascade),
  ];

  const totalApprovals = 1 + (params.siblingApprovalIds?.length ?? 0);
  await commitCascadeDelete({
    uid: params.uid,
    ops,
    action: 'Approval Aborted',
    entityType: 'approval',
    entityId: params.approvalId,
    description: `Aborted and shredded deliverable "${params.approvalTitle.slice(0, 180)}" via ${params.workerName} (${params.departmentName}). Removed ${totalApprovals} approval(s), ${params.linkedTaskIds.length} task(s), and ${params.videoCascade?.projectIds.length ?? 0} video(s).`,
    actorName: params.actorName,
    errorPath: `approvals/${params.approvalId}`,
  });
}

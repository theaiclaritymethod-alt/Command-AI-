import {
  collection,
  deleteDoc,
  doc,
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
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import { analyzeKnowledgeDocument } from '../domains/index.ts';
import {
  MASTER_PROMPTS_KNOWLEDGE_PRESET,
  SAVED_PROMPTS_PRESET,
  type SavedPromptPreset,
} from '../domains/prompts.ts';
import type {
  SavedPromptEffectiveness,
  SavedPromptRecord,
  SavedPromptStatus,
} from '../shared/types.ts';

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  return null;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export interface CreateSavedPromptInput {
  name: string;
  prompt: string;
  category: string;
  tags: string;
  aiTool: string;
  projectScope: string;
  status: SavedPromptStatus;
  effectiveness: SavedPromptEffectiveness;
}

export async function fetchSavedPrompts(uid: string): Promise<SavedPromptRecord[]> {
  const path = 'saved_prompts';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        name: String(data.name ?? ''),
        prompt: String(data.prompt ?? ''),
        category: String(data.category ?? 'General'),
        tags: String(data.tags ?? ''),
        aiTool: String(data.aiTool ?? ''),
        projectScope: String(data.projectScope ?? 'General'),
        status: (data.status as SavedPromptStatus) ?? 'Master Template',
        effectiveness: (data.effectiveness as SavedPromptEffectiveness) ?? '5 Stars',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function importMasterPromptsBundle(
  uid: string,
  actorName: string,
  includeKnowledgeSummary = true
): Promise<{ count: number; knowledgeDocId?: string }> {
  try {
    const batch = writeBatch(db);

    SAVED_PROMPTS_PRESET.forEach((item, idx) => {
      const promptId = `prm_${Date.now()}_${idx + 1}`;
      batch.set(doc(db, 'saved_prompts', promptId), {
        ownerId: uid,
        name: item.name.slice(0, 200),
        prompt: item.prompt.slice(0, 8000),
        category: item.category.slice(0, 120),
        tags: item.tags.slice(0, 400),
        aiTool: item.aiTool.slice(0, 120),
        projectScope: item.projectScope.slice(0, 120),
        status: item.status,
        effectiveness: item.effectiveness,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    let knowledgeDocId: string | undefined;
    if (includeKnowledgeSummary) {
      knowledgeDocId = makeId('kdoc');
      const audit = analyzeKnowledgeDocument(
        MASTER_PROMPTS_KNOWLEDGE_PRESET.title,
        MASTER_PROMPTS_KNOWLEDGE_PRESET.content
      );
      batch.set(doc(db, 'knowledge_docs', knowledgeDocId), {
        ownerId: uid,
        title: MASTER_PROMPTS_KNOWLEDGE_PRESET.title,
        category: MASTER_PROMPTS_KNOWLEDGE_PRESET.category,
        sourceType: MASTER_PROMPTS_KNOWLEDGE_PRESET.sourceType,
        content: MASTER_PROMPTS_KNOWLEDGE_PRESET.content,
        usefulHighlights: audit.usefulHighlights,
        improvementNotes: audit.improvementNotes,
        status: 'Indexed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const logId = makeId('log');
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Master Prompts Imported',
      entityType: 'saved_prompt',
      entityId: logId,
      description: `Imported ${SAVED_PROMPTS_PRESET.length} master prompt templates into Knowledge.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { count: SAVED_PROMPTS_PRESET.length, knowledgeDocId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'saved_prompts');
  }
}

export async function importSavedPromptsBatch(
  uid: string,
  items: SavedPromptPreset[],
  actorName: string
): Promise<{ count: number }> {
  const safeItems = items.slice(0, 50);
  if (safeItems.length === 0) return { count: 0 };

  try {
    const batch = writeBatch(db);
    safeItems.forEach((item, idx) => {
      const promptId = `prm_${Date.now()}_${idx + 1}`;
      batch.set(doc(db, 'saved_prompts', promptId), {
        ownerId: uid,
        name: item.name.trim().slice(0, 200),
        prompt: item.prompt.trim().slice(0, 8000),
        category: (item.category.trim() || 'General').slice(0, 120),
        tags: item.tags.trim().slice(0, 400),
        aiTool: item.aiTool.trim().slice(0, 120),
        projectScope: (item.projectScope.trim() || 'General').slice(0, 120),
        status: item.status,
        effectiveness: item.effectiveness,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const logId = makeId('log');
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Prompts CSV Imported',
      entityType: 'saved_prompt',
      entityId: logId,
      description: `Imported ${safeItems.length} saved prompt template(s) from CSV.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { count: safeItems.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'saved_prompts');
  }
}

export async function createSavedPromptDoc(
  uid: string,
  input: CreateSavedPromptInput,
  actorName: string
): Promise<string> {
  const promptId = makeId('prm');
  const logId = makeId('log');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'saved_prompts', promptId), {
      ownerId: uid,
      name: input.name.trim().slice(0, 200),
      prompt: input.prompt.trim().slice(0, 8000),
      category: (input.category.trim() || 'General').slice(0, 120),
      tags: input.tags.trim().slice(0, 400),
      aiTool: input.aiTool.trim().slice(0, 120),
      projectScope: (input.projectScope.trim() || 'General').slice(0, 120),
      status: input.status,
      effectiveness: input.effectiveness,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Saved Prompt Added',
      entityType: 'saved_prompt',
      entityId: promptId,
      description: `Added prompt "${input.name.trim()}" (${input.category.trim()}).`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return promptId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `saved_prompts/${promptId}`);
  }
}

export async function updateSavedPromptDoc(
  promptId: string,
  patch: Partial<CreateSavedPromptInput>
): Promise<void> {
  const path = `saved_prompts/${promptId}`;
  try {
    await updateDoc(doc(db, 'saved_prompts', promptId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedPromptDoc(
  uid: string,
  promptId: string,
  actorName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'saved_prompts', promptId));
    const logId = makeId('log');
    await setDoc(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Saved Prompt Removed',
      entityType: 'saved_prompt',
      entityId: promptId,
      description: `Removed saved prompt ${promptId}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `saved_prompts/${promptId}`);
  }
}

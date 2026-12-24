import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  ContentCalendarItemRecord,
  ContentProductionStatus,
} from '../shared/types.ts';
import type { CreateContentCalendarItemInput } from '../shared/schemas.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  normalizeProductionStatus,
  sortCalendarItems,
  type ParsedCalendarCsvRow,
} from '../domains/contentCalendar.ts';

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

export async function fetchContentCalendarItems(
  uid: string
): Promise<ContentCalendarItemRecord[]> {
  const path = 'content_calendar_items';
  try {
    // Query only by ownerId with bounded limit to avoid needing an unprovisioned composite index.
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    const items: ContentCalendarItemRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        projectId: String(data.projectId ?? ''),
        day: typeof data.day === 'number' ? data.day : 1,
        theme: String(data.theme ?? ''),
        scene: String(data.scene ?? 'Scene 1'),
        sceneOrder: typeof data.sceneOrder === 'number' ? data.sceneOrder : 1,
        scenePurpose: String(data.scenePurpose ?? ''),
        imagePrompt: String(data.imagePrompt ?? ''),
        animationPrompt: String(data.animationPrompt ?? ''),
        voiceover: String(data.voiceover ?? ''),
        onScreenText: String(data.onScreenText ?? ''),
        productionStatus: normalizeProductionStatus(String(data.productionStatus ?? '')),
        notes: String(data.notes ?? ''),
        assetUrl: String(data.assetUrl ?? ''),
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
    return sortCalendarItems(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createContentCalendarItemDoc(
  uid: string,
  input: CreateContentCalendarItemInput,
  actorName: string
): Promise<string> {
  const itemId = makeDocId('cal');
  const logId = makeDocId('log');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'content_calendar_items', itemId), {
      ownerId: uid,
      projectId: input.projectId.trim(),
      day: Math.min(365, Math.max(1, Math.round(input.day))),
      theme: input.theme.trim().slice(0, 240),
      scene: input.scene.trim().slice(0, 60),
      sceneOrder: Math.min(20, Math.max(1, Math.round(input.sceneOrder))),
      scenePurpose: input.scenePurpose.trim().slice(0, 200),
      imagePrompt: input.imagePrompt.trim().slice(0, 3000),
      animationPrompt: input.animationPrompt.trim().slice(0, 3000),
      voiceover: input.voiceover.trim().slice(0, 4000),
      onScreenText: input.onScreenText.trim().slice(0, 500),
      productionStatus: input.productionStatus,
      notes: (input.notes ?? '').trim().slice(0, 1000),
      assetUrl: (input.assetUrl ?? '').trim().slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Content Scene Added',
      entityType: 'content_calendar_item',
      entityId: itemId,
      description: `Added Day ${input.day} ${input.scene}: "${input.theme.slice(0, 80)}".`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return itemId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `content_calendar_items/${itemId}`);
  }
}

export async function importContentCalendarBatch(params: {
  uid: string;
  projectId: string;
  rows: ParsedCalendarCsvRow[];
  existingKeys: Set<string>;
  actorName: string;
  sourceLabel: string;
}): Promise<{ importedCount: number; skippedCount: number }> {
  const { uid, projectId, rows, existingKeys, actorName, sourceLabel } = params;
  const fresh = rows.filter((r) => {
    const key = `${projectId}::${r.day}::${r.scene.trim().toLowerCase()}`;
    if (existingKeys.has(key)) return false;
    existingKeys.add(key);
    return true;
  });

  if (fresh.length === 0) {
    return { importedCount: 0, skippedCount: rows.length };
  }

  try {
    // Firestore batch cap is 500 ops; chunk in groups of 400 for safety.
    const chunkSize = 400;
    const stamp = Date.now();
    for (let start = 0; start < fresh.length; start += chunkSize) {
      const slice = fresh.slice(start, start + chunkSize);
      const batch = writeBatch(db);
      slice.forEach((row, idx) => {
        const itemId = `cal_${stamp}_${start + idx + 1}`;
        batch.set(doc(db, 'content_calendar_items', itemId), {
          ownerId: uid,
          projectId,
          day: Math.min(365, Math.max(1, Math.round(row.day))),
          theme: row.theme.trim().slice(0, 240),
          scene: row.scene.trim().slice(0, 60),
          sceneOrder: Math.min(20, Math.max(1, Math.round(row.sceneOrder))),
          scenePurpose: row.scenePurpose.trim().slice(0, 200),
          imagePrompt: row.imagePrompt.trim().slice(0, 3000),
          animationPrompt: row.animationPrompt.trim().slice(0, 3000),
          voiceover: row.voiceover.trim().slice(0, 4000),
          onScreenText: row.onScreenText.trim().slice(0, 500),
          productionStatus: row.productionStatus,
          notes: '',
          assetUrl: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }

    const logId = makeDocId('log');
    await setDoc(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Content Calendar Imported',
      entityType: 'content_calendar_item',
      entityId: projectId,
      description: `Imported ${fresh.length} scenes (${sourceLabel}).`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    return {
      importedCount: fresh.length,
      skippedCount: rows.length - fresh.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'content_calendar_items');
  }
}

export async function updateContentCalendarStatusDoc(
  itemId: string,
  productionStatus: ContentProductionStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'content_calendar_items', itemId), {
      productionStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `content_calendar_items/${itemId}`);
  }
}

export async function updateContentCalendarItemDoc(
  itemId: string,
  patch: Partial<Omit<CreateContentCalendarItemInput, 'projectId'>>
): Promise<void> {
  try {
    const cleanPatch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.day !== undefined) cleanPatch.day = Math.min(365, Math.max(1, Math.round(patch.day)));
    if (patch.theme !== undefined) cleanPatch.theme = patch.theme.trim().slice(0, 240);
    if (patch.scene !== undefined) cleanPatch.scene = patch.scene.trim().slice(0, 60);
    if (patch.sceneOrder !== undefined) {
      cleanPatch.sceneOrder = Math.min(20, Math.max(1, Math.round(patch.sceneOrder)));
    }
    if (patch.scenePurpose !== undefined) {
      cleanPatch.scenePurpose = patch.scenePurpose.trim().slice(0, 200);
    }
    if (patch.imagePrompt !== undefined) {
      cleanPatch.imagePrompt = patch.imagePrompt.trim().slice(0, 3000);
    }
    if (patch.animationPrompt !== undefined) {
      cleanPatch.animationPrompt = patch.animationPrompt.trim().slice(0, 3000);
    }
    if (patch.voiceover !== undefined) cleanPatch.voiceover = patch.voiceover.trim().slice(0, 4000);
    if (patch.onScreenText !== undefined) {
      cleanPatch.onScreenText = patch.onScreenText.trim().slice(0, 500);
    }
    if (patch.productionStatus !== undefined) {
      cleanPatch.productionStatus = patch.productionStatus;
    }
    if (patch.notes !== undefined) cleanPatch.notes = patch.notes.trim().slice(0, 1000);
    if (patch.assetUrl !== undefined) cleanPatch.assetUrl = patch.assetUrl.trim().slice(0, 500);

    await updateDoc(doc(db, 'content_calendar_items', itemId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `content_calendar_items/${itemId}`);
  }
}

export async function deleteContentCalendarItemDoc(
  uid: string,
  itemId: string,
  actorName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'content_calendar_items', itemId));
    const logId = makeDocId('log');
    await setDoc(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Content Scene Removed',
      entityType: 'content_calendar_item',
      entityId: itemId,
      description: `Removed content calendar scene ${itemId}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `content_calendar_items/${itemId}`);
  }
}

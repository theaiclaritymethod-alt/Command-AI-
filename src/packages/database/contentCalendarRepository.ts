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
  CalendarApprovalState,
  ContentCalendarItemRecord,
  ContentProductionStatus,
  ProductionOrchestrationStatus,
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

function optStr(val: unknown): string | undefined {
  return typeof val === 'string' && val.length > 0 ? val : undefined;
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
        approvalState:
          data.approvalState === 'APPROVED' || data.approvalState === 'PLANNED'
            ? (data.approvalState as CalendarApprovalState)
            : 'PLANNED',
        orchestrationStatus: optStr(data.orchestrationStatus) as
          | ProductionOrchestrationStatus
          | undefined,
        productionProjectId: optStr(data.productionProjectId),
        targetAudience: optStr(data.targetAudience),
        platform: optStr(data.platform),
        contentFormat: optStr(data.contentFormat),
        campaignBrand: optStr(data.campaignBrand),
        publishDate: optStr(data.publishDate),
        creativeDirection: optStr(data.creativeDirection),
        requiredMessaging: optStr(data.requiredMessaging),
        callToAction: optStr(data.callToAction),
        brandGuidelines: optStr(data.brandGuidelines),
        outputFormats: optStr(data.outputFormats),
        visualStyle: optStr(data.visualStyle),
        outputRefsJson: optStr(data.outputRefsJson),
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
    const payload: Record<string, unknown> = {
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
      approvalState: input.approvalState ?? 'PLANNED',
      orchestrationStatus: input.orchestrationStatus ?? (input.approvalState === 'APPROVED' ? 'APPROVED' : 'PLANNED'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.targetAudience) payload.targetAudience = input.targetAudience.trim().slice(0, 300);
    if (input.platform) payload.platform = input.platform.trim().slice(0, 120);
    if (input.contentFormat) payload.contentFormat = input.contentFormat.trim().slice(0, 120);
    if (input.campaignBrand) payload.campaignBrand = input.campaignBrand.trim().slice(0, 160);
    if (input.publishDate) payload.publishDate = input.publishDate.trim().slice(0, 60);
    if (input.creativeDirection) payload.creativeDirection = input.creativeDirection.trim().slice(0, 1500);
    if (input.requiredMessaging) payload.requiredMessaging = input.requiredMessaging.trim().slice(0, 1500);
    if (input.callToAction) payload.callToAction = input.callToAction.trim().slice(0, 400);
    if (input.brandGuidelines) payload.brandGuidelines = input.brandGuidelines.trim().slice(0, 1500);
    if (input.outputFormats) payload.outputFormats = input.outputFormats.trim().slice(0, 400);
    if (input.visualStyle) payload.visualStyle = input.visualStyle.trim().slice(0, 240);

    batch.set(doc(db, 'content_calendar_items', itemId), payload);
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
          approvalState: 'PLANNED',
          orchestrationStatus: 'PLANNED',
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
  patch: Partial<
    Omit<CreateContentCalendarItemInput, 'projectId'> & {
      productionProjectId?: string;
      outputRefsJson?: string;
    }
  >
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
    if (patch.approvalState !== undefined) cleanPatch.approvalState = patch.approvalState;
    if (patch.orchestrationStatus !== undefined) {
      cleanPatch.orchestrationStatus = patch.orchestrationStatus;
    }
    if (patch.productionProjectId !== undefined) {
      cleanPatch.productionProjectId = patch.productionProjectId.trim().slice(0, 128);
    }
    if (patch.targetAudience !== undefined) {
      cleanPatch.targetAudience = patch.targetAudience.trim().slice(0, 300);
    }
    if (patch.platform !== undefined) cleanPatch.platform = patch.platform.trim().slice(0, 120);
    if (patch.contentFormat !== undefined) {
      cleanPatch.contentFormat = patch.contentFormat.trim().slice(0, 120);
    }
    if (patch.campaignBrand !== undefined) {
      cleanPatch.campaignBrand = patch.campaignBrand.trim().slice(0, 160);
    }
    if (patch.publishDate !== undefined) {
      cleanPatch.publishDate = patch.publishDate.trim().slice(0, 60);
    }
    if (patch.creativeDirection !== undefined) {
      cleanPatch.creativeDirection = patch.creativeDirection.trim().slice(0, 1500);
    }
    if (patch.requiredMessaging !== undefined) {
      cleanPatch.requiredMessaging = patch.requiredMessaging.trim().slice(0, 1500);
    }
    if (patch.callToAction !== undefined) {
      cleanPatch.callToAction = patch.callToAction.trim().slice(0, 400);
    }
    if (patch.brandGuidelines !== undefined) {
      cleanPatch.brandGuidelines = patch.brandGuidelines.trim().slice(0, 1500);
    }
    if (patch.outputFormats !== undefined) {
      cleanPatch.outputFormats = patch.outputFormats.trim().slice(0, 400);
    }
    if (patch.visualStyle !== undefined) {
      cleanPatch.visualStyle = patch.visualStyle.trim().slice(0, 240);
    }
    if (patch.outputRefsJson !== undefined) {
      cleanPatch.outputRefsJson = patch.outputRefsJson.slice(0, 4000);
    }

    await updateDoc(doc(db, 'content_calendar_items', itemId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `content_calendar_items/${itemId}`);
  }
}

export async function approveContentCalendarItemsBatch(params: {
  uid: string;
  itemIds: string[];
  approvalState: CalendarApprovalState;
  actorName: string;
  briefPatch?: Partial<Omit<CreateContentCalendarItemInput, 'projectId'>>;
}): Promise<void> {
  const { uid, itemIds, approvalState, actorName, briefPatch } = params;
  if (itemIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    itemIds.forEach((itemId) => {
      const updatePayload: Record<string, unknown> = {
        approvalState,
        orchestrationStatus: approvalState === 'APPROVED' ? 'APPROVED' : 'PLANNED',
        updatedAt: serverTimestamp(),
      };
      if (briefPatch?.targetAudience !== undefined) {
        updatePayload.targetAudience = briefPatch.targetAudience.trim().slice(0, 300);
      }
      if (briefPatch?.platform !== undefined) {
        updatePayload.platform = briefPatch.platform.trim().slice(0, 120);
      }
      if (briefPatch?.contentFormat !== undefined) {
        updatePayload.contentFormat = briefPatch.contentFormat.trim().slice(0, 120);
      }
      if (briefPatch?.campaignBrand !== undefined) {
        updatePayload.campaignBrand = briefPatch.campaignBrand.trim().slice(0, 160);
      }
      if (briefPatch?.publishDate !== undefined) {
        updatePayload.publishDate = briefPatch.publishDate.trim().slice(0, 60);
      }
      if (briefPatch?.creativeDirection !== undefined) {
        updatePayload.creativeDirection = briefPatch.creativeDirection.trim().slice(0, 1500);
      }
      if (briefPatch?.requiredMessaging !== undefined) {
        updatePayload.requiredMessaging = briefPatch.requiredMessaging.trim().slice(0, 1500);
      }
      if (briefPatch?.callToAction !== undefined) {
        updatePayload.callToAction = briefPatch.callToAction.trim().slice(0, 400);
      }
      if (briefPatch?.brandGuidelines !== undefined) {
        updatePayload.brandGuidelines = briefPatch.brandGuidelines.trim().slice(0, 1500);
      }
      if (briefPatch?.outputFormats !== undefined) {
        updatePayload.outputFormats = briefPatch.outputFormats.trim().slice(0, 400);
      }
      if (briefPatch?.visualStyle !== undefined) {
        updatePayload.visualStyle = briefPatch.visualStyle.trim().slice(0, 240);
      }
      batch.update(doc(db, 'content_calendar_items', itemId), updatePayload);
    });
    const logId = makeDocId('log');
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: approvalState === 'APPROVED' ? 'Calendar Approved for Production' : 'Calendar Returned to Planned',
      entityType: 'content_calendar_item',
      entityId: itemIds[0],
      description: `${approvalState === 'APPROVED' ? 'Approved' : 'Unapproved'} ${itemIds.length} calendar scene(s).`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'content_calendar_items');
  }
}

export async function updateCalendarItemsOrchestration(params: {
  itemIds: string[];
  orchestrationStatus: ProductionOrchestrationStatus;
  productionProjectId?: string;
  productionStatus?: ContentProductionStatus;
  outputRefsJson?: string;
}): Promise<void> {
  const { itemIds, orchestrationStatus, productionProjectId, productionStatus, outputRefsJson } = params;
  if (itemIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    itemIds.forEach((itemId) => {
      const updatePayload: Record<string, unknown> = {
        orchestrationStatus,
        updatedAt: serverTimestamp(),
      };
      if (productionProjectId) {
        updatePayload.productionProjectId = productionProjectId.slice(0, 128);
      }
      if (productionStatus) {
        updatePayload.productionStatus = productionStatus;
      }
      if (outputRefsJson !== undefined) {
        updatePayload.outputRefsJson = outputRefsJson.slice(0, 4000);
      }
      batch.update(doc(db, 'content_calendar_items', itemId), updatePayload);
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'content_calendar_items');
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

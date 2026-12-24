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
import {
  analyzeKnowledgeDocument,
} from '../domains/index.ts';
import {
  TRADING_BOTS_PRESET,
  TRADING_KNOWLEDGE_PRESET,
  TRADING_PROJECT_PRESET,
} from '../domains/trading.ts';
import type {
  TradingBotPlatform,
  TradingBotRecord,
  TradingBotStatus,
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

export interface CreateTradingBotInput {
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
}

export async function fetchTradingBots(uid: string): Promise<TradingBotRecord[]> {
  const path = 'trading_bots';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? ''),
        projectId: String(data.projectId ?? ''),
        name: String(data.name ?? ''),
        fileName: String(data.fileName ?? ''),
        version: String(data.version ?? ''),
        platform: (data.platform as TradingBotPlatform) ?? 'MetaTrader 5 (MQL5)',
        magicNumber: String(data.magicNumber ?? ''),
        strategySummary: String(data.strategySummary ?? ''),
        timeframes: String(data.timeframes ?? ''),
        riskSummary: String(data.riskSummary ?? ''),
        auditFindings: String(data.auditFindings ?? ''),
        sourceCode: String(data.sourceCode ?? ''),
        status: (data.status as TradingBotStatus) ?? 'Active',
        createdAt: toDate(data.createdAt),
        updatedAt: toDate(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function importTradingProjectBundle(
  uid: string,
  actorName: string,
  existingProjectId?: string
): Promise<{ projectId: string; botCount: number; knowledgeDocId: string }> {
  const projectId = existingProjectId || makeId('prj');
  const knowledgeDocId = makeId('kdoc');
  const logId = makeId('log');
  const audit = analyzeKnowledgeDocument(
    TRADING_KNOWLEDGE_PRESET.title,
    TRADING_KNOWLEDGE_PRESET.content
  );

  try {
    const batch = writeBatch(db);

    if (!existingProjectId) {
      batch.set(doc(db, 'projects', projectId), {
        ownerId: uid,
        title: TRADING_PROJECT_PRESET.title,
        description: TRADING_PROJECT_PRESET.description,
        status: TRADING_PROJECT_PRESET.status,
        progress: TRADING_PROJECT_PRESET.progress,
        ownerName: TRADING_PROJECT_PRESET.ownerName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    TRADING_BOTS_PRESET.forEach((bot, idx) => {
      const botId = `tbot_${Date.now()}_${idx + 1}`;
      batch.set(doc(db, 'trading_bots', botId), {
        ownerId: uid,
        projectId,
        name: bot.name.slice(0, 160),
        fileName: bot.fileName.slice(0, 160),
        version: bot.version.slice(0, 40),
        platform: bot.platform,
        magicNumber: bot.magicNumber.slice(0, 40),
        strategySummary: bot.strategySummary.slice(0, 1200),
        timeframes: bot.timeframes.slice(0, 120),
        riskSummary: bot.riskSummary.slice(0, 600),
        auditFindings: bot.auditFindings.slice(0, 4000),
        sourceCode: bot.sourceCode.slice(0, 40000),
        status: bot.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'knowledge_docs', knowledgeDocId), {
      ownerId: uid,
      title: TRADING_KNOWLEDGE_PRESET.title,
      category: TRADING_KNOWLEDGE_PRESET.category,
      sourceType: TRADING_KNOWLEDGE_PRESET.sourceType,
      content: TRADING_KNOWLEDGE_PRESET.content,
      usefulHighlights: audit.usefulHighlights,
      improvementNotes: audit.improvementNotes,
      status: 'Needs Review',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Trading Bots Imported',
      entityType: 'project',
      entityId: projectId,
      description: `Added ${TRADING_BOTS_PRESET.length} MetaTrader 5 trading bots under project Trading.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      projectId,
      botCount: TRADING_BOTS_PRESET.length,
      knowledgeDocId,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `projects/${projectId}`);
  }
}

export async function createTradingBotDoc(
  uid: string,
  input: CreateTradingBotInput,
  actorName: string
): Promise<string> {
  const botId = makeId('tbot');
  const logId = makeId('log');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'trading_bots', botId), {
      ownerId: uid,
      projectId: input.projectId,
      name: input.name.trim().slice(0, 160),
      fileName: input.fileName.trim().slice(0, 160),
      version: input.version.trim().slice(0, 40),
      platform: input.platform,
      magicNumber: input.magicNumber.trim().slice(0, 40),
      strategySummary: input.strategySummary.trim().slice(0, 1200),
      timeframes: input.timeframes.trim().slice(0, 120),
      riskSummary: input.riskSummary.trim().slice(0, 600),
      auditFindings: input.auditFindings.trim().slice(0, 4000),
      sourceCode: input.sourceCode.slice(0, 40000),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Trading Bot Added',
      entityType: 'trading_bot',
      entityId: botId,
      description: `Added trading bot "${input.name.trim()}" (${input.fileName.trim()}).`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return botId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `trading_bots/${botId}`);
  }
}

export async function updateTradingBotDoc(
  botId: string,
  patch: Partial<Omit<CreateTradingBotInput, 'projectId'>>
): Promise<void> {
  const path = `trading_bots/${botId}`;
  try {
    await updateDoc(doc(db, 'trading_bots', botId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTradingBotDoc(
  uid: string,
  botId: string,
  actorName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'trading_bots', botId));
    const logId = makeId('log');
    await setDoc(doc(db, 'activity_logs', logId), {
      ownerId: uid,
      action: 'Trading Bot Removed',
      entityType: 'trading_bot',
      entityId: botId,
      description: `Removed trading bot ${botId}.`,
      actor: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `trading_bots/${botId}`);
  }
}

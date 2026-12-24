import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase.ts';
import { parseTaskTag, parseVideoProjectTag } from '../domains/pipelineLinks.ts';

export interface ExistingApproval {
  id: string;
  status: 'Pending' | 'Approved' | 'Changes Requested';
}

/**
 * Finds the approval that already covers this video or task, so the same work
 * is not queued twice. An approved video with changed scenes is not a match.
 */
export async function findApprovalForWork(params: {
  uid: string;
  videoProjectId?: string;
  taskId?: string;
}): Promise<ExistingApproval | null> {
  if (!params.videoProjectId && !params.taskId) return null;
  const snap = await getDocs(
    query(collection(db, 'approvals'), where('ownerId', '==', params.uid))
  );
  const matches = snap.docs
    .filter((d) => {
      const summary = String(d.data().summary ?? '');
      return (
        (Boolean(params.videoProjectId) &&
          parseVideoProjectTag(summary) === params.videoProjectId) ||
        (Boolean(params.taskId) && parseTaskTag(summary) === params.taskId)
      );
    })
    .map((d) => ({ id: d.id, status: d.data().status as ExistingApproval['status'] }));

  const open =
    matches.find((a) => a.status === 'Pending') ??
    matches.find((a) => a.status === 'Changes Requested');
  if (open) return open;

  const approved = matches.find((a) => a.status === 'Approved');
  if (!approved) return null;
  if (params.videoProjectId) {
    const shots = await getDocs(
      query(
        collection(db, 'video_shots'),
        where('ownerId', '==', params.uid),
        where('videoProjectId', '==', params.videoProjectId)
      )
    );
    if (shots.docs.some((d) => d.data().status !== 'approved')) return null;
  }
  return approved;
}

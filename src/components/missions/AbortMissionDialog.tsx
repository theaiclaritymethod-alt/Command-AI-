import * as React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import type { MissionRecord } from '../../packages/shared/types.ts';
import type { MissionDepartmentMeta } from '../../packages/domains/missionAbort.ts';
import { Button } from '../../packages/ui/components.tsx';

export interface AbortMissionDialogProps {
  mission: MissionRecord;
  department: MissionDepartmentMeta;
  linkedProjectsCount: number;
  linkedTasksCount: number;
  linkedRunsCount: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function AbortMissionDialog({
  mission,
  department,
  linkedProjectsCount,
  linkedTasksCount,
  linkedRunsCount,
  busy,
  onCancel,
  onConfirm,
}: AbortMissionDialogProps) {
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="abort-mission-title"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-red-500/40 bg-slate-900 shadow-2xl">
        <div
          className="h-1.5 w-full"
          style={{
            background: `linear-gradient(90deg, #dc2626 0%, ${department.accentHex} 100%)`,
          }}
        />

        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          aria-label="Close confirmation dialog"
          className="absolute right-3.5 top-4 rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer disabled:opacity-50"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-500/35 bg-red-500/12 text-red-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 pr-6">
              <h3
                id="abort-mission-title"
                className="font-display text-lg font-semibold text-white"
              >
                Abort this mission?
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Are you sure you want to abort and send this mission to the shredder?
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-2">
            <p className="text-sm font-semibold text-white break-words">
              {mission.title}
            </p>
            <p className="line-clamp-2 text-xs text-slate-400">{mission.goal}</p>

            <div className="flex items-center gap-2.5 pt-2 border-t border-slate-800/80">
              <img
                src={department.avatarUrl}
                alt={department.workerName}
                className="h-7 w-7 rounded-full border border-slate-700 object-cover"
              />
              <div className="min-w-0 text-xs">
                <p className="font-medium text-slate-200 truncate">
                  {department.workerName}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {department.departmentName} will shred this mission
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-red-500/30 bg-red-950/35 p-3.5 text-xs leading-relaxed text-red-100">
            <p className="font-semibold text-red-300">
              This action cannot be undone.
            </p>
            <p className="mt-1 text-red-100/85">
              Permanently deletes this mission along with{' '}
              <span className="font-mono font-semibold">{linkedProjectsCount}</span>{' '}
              linked project{linkedProjectsCount === 1 ? '' : 's'},{' '}
              <span className="font-mono font-semibold">{linkedTasksCount}</span>{' '}
              task{linkedTasksCount === 1 ? '' : 's'}, and{' '}
              <span className="font-mono font-semibold">{linkedRunsCount}</span>{' '}
              AI run{linkedRunsCount === 1 ? '' : 's'}. An audit note will remain in your activity log.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onCancel}
            >
              Keep Mission
            </Button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/70 bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-500 disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{busy ? 'Shredding Mission...' : 'Yes, Abort & Shred'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

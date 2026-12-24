import * as React from 'react';
import { ShieldCheck, ShieldAlert, Radio } from 'lucide-react';
import {
  VOICE_FOCUS_PRESETS,
  type VoiceFocusPreset,
  type VoiceLockState,
} from '../../packages/shared/useFocusedVoiceCapture.ts';
import { cn } from '../../packages/ui/utils.ts';

export interface VoiceFocusBannerProps {
  active: boolean;
  lockState: VoiceLockState;
  voiceLevel: number;
  chatterRejectedCount?: number;
  preset: VoiceFocusPreset;
  onPresetChange: (preset: VoiceFocusPreset) => void;
  directorLabel?: string;
  compact?: boolean;
  className?: string;
}

const PRESET_ORDER: VoiceFocusPreset[] = ['strict', 'balanced', 'quiet'];

export function VoiceFocusBanner({
  active,
  lockState,
  voiceLevel,
  chatterRejectedCount = 0,
  preset,
  onPresetChange,
  directorLabel = 'Director',
  compact = false,
  className,
}: VoiceFocusBannerProps) {
  const isLocked = active && lockState === 'locked_on_voice';
  const isCalibrating = active && lockState === 'calibrating';

  const statusHeadline = !active
    ? `Voice Focus ready · ${directorLabel} ignores background chatter`
    : isCalibrating
      ? 'Calibrating background room noise...'
      : isLocked
        ? `${directorLabel} is locked on YOUR voice`
        : 'Ignoring background chatter · Listening for your voice';

  const statusSub = !active
    ? `Echo cancel + noise suppression + ${VOICE_FOCUS_PRESETS[preset].label} focus`
    : isCalibrating
      ? 'Hold quiet for 1 second so the mic maps room noise'
      : isLocked
        ? 'Direct speech verified · Distant voices & room noise filtered'
        : chatterRejectedCount > 0
          ? `Filtered ${chatterRejectedCount} background noise burst${chatterRejectedCount === 1 ? '' : 's'}`
          : 'Speak closer to the microphone to trigger a command';

  return (
    <div
      className={cn(
        'rounded-xl border transition-colors',
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
        isLocked
          ? 'border-emerald-400/55 bg-emerald-950/45 text-emerald-50'
          : active
            ? 'border-sky-400/40 bg-sky-950/40 text-sky-50'
            : 'border-slate-700/70 bg-slate-950/75 text-slate-200',
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <div
            className={cn(
              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border',
              isLocked
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                : isCalibrating
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                  : active
                    ? 'border-sky-400/45 bg-sky-500/15 text-sky-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
            )}
          >
            {isLocked ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : isCalibrating ? (
              <Radio className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold leading-tight truncate">
              {statusHeadline}
            </p>
            <p className="mt-0.5 text-[10px] leading-snug text-slate-300/85">
              {statusSub}
            </p>
          </div>
        </div>

        {/* Live filtered voice level bars */}
        <div className="flex h-6 shrink-0 items-end gap-[2px] pt-1" aria-hidden="true">
          {[0.25, 0.55, 0.85, 1.0, 0.72, 0.4].map((weight, idx) => {
            const barHeight = active
              ? Math.max(18, Math.min(100, Math.round(voiceLevel * weight * 135)))
              : 18;
            return (
              <span
                key={idx}
                className={cn(
                  'w-[3px] rounded-full transition-all duration-75',
                  isLocked
                    ? 'bg-emerald-400'
                    : active
                      ? 'bg-sky-400/75'
                      : 'bg-slate-700'
                )}
                style={{ height: `${barHeight}%` }}
              />
            );
          })}
        </div>
      </div>

      {/* Focus strength selector */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-1.5">
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate-400">
          Chatter Filter
        </span>
        <div className="flex items-center gap-1">
          {PRESET_ORDER.map((key) => {
            const activePreset = preset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onPresetChange(key)}
                className={cn(
                  'rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer',
                  activePreset
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700/80 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                )}
              >
                {VOICE_FOCUS_PRESETS[key].label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

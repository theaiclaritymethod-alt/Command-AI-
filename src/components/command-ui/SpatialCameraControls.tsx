import type { ReactNode } from 'react';
import { cn } from '../../packages/ui/utils.ts';

/* ============================================================
   SPATIAL CAMERA CONTROLS — HUD for the 3D Deck
   ============================================================ */

export type ViewLevel = 0 | 1 | 2;

const LEVELS: Record<ViewLevel, string> = {
  0: 'Overview',
  1: 'Department',
  2: 'Workstation',
};

export function SpatialCameraControls({
  level,
  zoom,
  onOrbit,
  onZoom,
  onTopDown,
  onReset,
  onLevel,
  className,
  accentHex = '#19D5F4',
}: {
  level: ViewLevel;
  zoom: number;
  onOrbit: (dir: -1 | 1) => void;
  onZoom: (dir: -1 | 1) => void;
  onTopDown: () => void;
  onReset: () => void;
  onLevel: (l: ViewLevel) => void;
  className?: string;
  accentHex?: string;
}) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4',
        className
      )}
    >
      {/* top row — view level */}
      <div className="flex items-start justify-between gap-3">
        <div className="glass-deep pointer-events-auto flex items-center gap-1 rounded-full px-1.5 py-1.5">
          {([0, 1, 2] as ViewLevel[]).map((l) => (
            <button
              key={l}
              onClick={() => onLevel(l)}
              className="rounded-full px-3 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] transition"
              style={{
                color: level === l ? '#E8EFF8' : '#8192AA',
                background: level === l ? `${accentHex}22` : 'transparent',
                boxShadow: level === l ? `0 0 14px -4px ${accentHex}` : undefined,
              }}
            >
              {LEVELS[l]}
            </button>
          ))}
        </div>
        <div className="glass-deep pointer-events-auto hidden rounded-full px-3.5 py-2 sm:block">
          <span className="font-mono text-[9.5px] tracking-[0.16em] text-steel">
            ZOOM <b className="text-frost">{zoom.toFixed(2)}×</b>
          </span>
        </div>
      </div>

      {/* bottom row — camera controls */}
      <div className="flex items-end justify-between gap-3">
        <div className="glass-deep pointer-events-auto flex items-center gap-1.5 rounded-full px-2 py-2">
          <CtrlBtn label="Rotate left" onClick={() => onOrbit(-1)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M4 10a8 8 0 1 1 2.3 6.3M4 4v6h6" strokeLinecap="round" />
            </svg>
          </CtrlBtn>
          <CtrlBtn label="Zoom out" onClick={() => onZoom(-1)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="11" cy="11" r="7" />
              <path d="M8 11h6M20 20l-4.3-4.3" strokeLinecap="round" />
            </svg>
          </CtrlBtn>
          <CtrlBtn label="Zoom in" onClick={() => onZoom(1)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="11" cy="11" r="7" />
              <path d="M8 11h6M11 8v6M20 20l-4.3-4.3" strokeLinecap="round" />
            </svg>
          </CtrlBtn>
          <CtrlBtn label="Rotate right" onClick={() => onOrbit(1)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M20 10a8 8 0 1 0-2.3 6.3M20 4v6h-6" strokeLinecap="round" />
            </svg>
          </CtrlBtn>
          <span className="mx-1 h-5 w-px bg-steel/25" />
          <CtrlBtn label="Top-down view" onClick={onTopDown} wide>
            Top
          </CtrlBtn>
          <CtrlBtn label="Reset camera" onClick={onReset} wide>
            Reset
          </CtrlBtn>
        </div>

        <p className="hidden text-right text-[9px] leading-relaxed tracking-[0.16em] text-steel/60 uppercase sm:block">
          Drag to orbit · scroll to zoom
          <br />
          click a department to approach
        </p>
      </div>
    </div>
  );
}

function CtrlBtn({
  children,
  label,
  onClick,
  wide,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  wide?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'flex items-center justify-center rounded-full border border-steel/20 bg-void-2/60 text-steel transition hover:border-neon-cyan/50 hover:text-frost active:scale-95',
        wide ? 'px-3 py-1.5 text-[9.5px] font-semibold tracking-[0.14em] uppercase' : 'h-8 w-8'
      )}
    >
      {children}
    </button>
  );
}

export default SpatialCameraControls;

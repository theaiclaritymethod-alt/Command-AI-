import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CommandLogo } from './CommandLogo.tsx';
import { cn } from '../../packages/ui/utils.ts';

/* ============================================================
   BOOT SEQUENCE — logo introduction + system bring-up
   ============================================================ */

const LOG = [
  'Initialising Command AI interface layer',
  'Mounting department mesh · 8 nodes',
  'Registering agent workforce · 37 profiles',
  'Calibrating 3D Deck spatial camera',
  'Loading operational reports · demonstration data',
  'Interface ready',
];

export function BootSequence({ onEnter }: { onEnter: () => void }) {
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const onEnterRef = useRef(onEnter);
  onEnterRef.current = onEnter;

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setStep(LOG.length - 1);
      setReady(true);
      return;
    }
    const timers: number[] = [];
    LOG.forEach((_, i) => {
      timers.push(window.setTimeout(() => setStep(i + 1), 340 + i * 420));
    });
    timers.push(window.setTimeout(() => setReady(true), 2500));
    timers.push(window.setTimeout(() => onEnterRef.current(), 5200));
    return () => timers.forEach(clearTimeout);
  }, []);

  const pct = Math.min(100, Math.round((step / (LOG.length - 1)) * 100));

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-void">
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 60% 45% at 50% 42%, rgba(217,164,65,0.10), transparent 65%), radial-gradient(ellipse 70% 50% at 50% 100%, rgba(25,213,244,0.10), transparent 65%)',
          }}
        />
        <div className="ambient-grid absolute inset-0 opacity-60" />
        <div className="scanlines absolute inset-0 opacity-40" />
        <div
          className="absolute inset-x-0 h-24"
          style={{
            background: 'linear-gradient(to bottom, transparent, rgba(25,213,244,0.06), transparent)',
            animation: 'boot-scan 3.6s linear infinite',
          }}
        />
      </div>

      <div className="relative flex flex-col items-center">
        <div className="cmd-glow">
          <CommandLogo size="xl" intro tagline layout="stack" />
        </div>

        <div className="mt-10 w-[300px] sm:w-[380px]">
          <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-void-2">
            <div
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${pct}%`,
                background: 'linear-gradient(90deg, rgba(217,164,65,0.4), #D9A441)',
                boxShadow: '0 0 12px rgba(217,164,65,0.7)',
                transition: 'width 0.5s cubic-bezier(0.16,1,0.3,1)',
              }}
            />
          </div>
          <div className="mt-3 space-y-1 font-mono text-[10px] text-steel/80">
            {LOG.slice(0, step).map((l, i) => (
              <div
                key={l}
                className="a-slide-up flex items-center gap-2"
                style={{ '--d': '0ms' } as CSSProperties}
              >
                <span style={{ color: i === step - 1 && !ready ? '#19D5F4' : '#19D5C5' }}>
                  {i === step - 1 && !ready ? '▸' : '✓'}
                </span>
                <span className="truncate">{l}</span>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={onEnter}
          className={cn('btn mt-9', ready ? 'opacity-100' : 'pointer-events-none opacity-0')}
          data-variant="gold"
          style={{ transition: 'opacity 0.6s ease' }}
        >
          Enter Command Centre
        </button>

        <p className="mt-6 max-w-sm text-center text-[10px] leading-relaxed tracking-[0.16em] text-steel/60 uppercase">
          Arena visual prototype · demonstration data · not connected to the live Command AI application
        </p>
      </div>
    </div>
  );
}

export default BootSequence;

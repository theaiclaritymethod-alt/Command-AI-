import { useId, type CSSProperties } from 'react';
import { cn } from '../../packages/ui/utils.ts';

/* ============================================================
   COMMAND AI — BRAND MARK
   White/cyan luminous outer triangle, metallic gold inner crest,
   radiant core, and animated diagonal light sweep.
   ============================================================ */

type Size = 'sm' | 'md' | 'lg' | 'xl';

const MARK_SIZE: Record<Size, string> = {
  sm: '28px',
  md: '42px',
  lg: 'clamp(44px, 12vw, 68px)',
  xl: 'clamp(76px, 22vw, 132px)',
};
const WORD_SIZE: Record<Size, string> = {
  sm: '12.5px',
  md: '16.5px',
  lg: 'clamp(19px, 4.8vw, 28px)',
  xl: 'clamp(28px, 7.8vw, 48px)',
};

export function CommandMark({
  size = 'md',
  intro = false,
  className,
}: {
  size?: Size;
  intro?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const silverId = `cmdSilver-${uid}`;
  const goldId = `cmdGold-${uid}`;
  const coreId = `cmdCore-${uid}`;
  const cyanAuraId = `cmdAura-${uid}`;
  const glowId = `cmdGlow-${uid}`;
  const px = MARK_SIZE[size];

  return (
    <svg
      viewBox="0 0 120 120"
      style={{ width: px, height: px }}
      className={cn('shrink-0 overflow-visible', className)}
      aria-hidden
    >
      <defs>
        <radialGradient id={cyanAuraId} cx="50%" cy="56%" r="55%">
          <stop offset="0%" stopColor="#19D5F4" stopOpacity="0.48" />
          <stop offset="52%" stopColor="#2563EB" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#080D18" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={silverId} x1="12%" y1="0%" x2="88%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="35%" stopColor="#DCEBFA" />
          <stop offset="68%" stopColor="#7FD8FF" />
          <stop offset="100%" stopColor="#E6F4FF" />
        </linearGradient>
        <linearGradient id={goldId} x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#FFF5D6" />
          <stop offset="32%" stopColor="#F0C973" />
          <stop offset="64%" stopColor="#D9A441" />
          <stop offset="100%" stopColor="#9A6F21" />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="50%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#FFF0C2" />
          <stop offset="78%" stopColor="#38BDF8" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#19D5F4" stopOpacity="0" />
        </radialGradient>
        <filter id={glowId} x="-45%" y="-45%" width="190%" height="190%">
          <feGaussianBlur stdDeviation="3.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Soft electric-cyan back aura */}
      <circle
        cx="60"
        cy="66"
        r="54"
        fill={`url(#${cyanAuraId})`}
        style={{ animation: 'breathe 4.2s ease-in-out infinite', transformOrigin: '60px 66px' }}
      />

      {/* Subtle orbiting ring */}
      <circle
        cx="60"
        cy="64"
        r="52"
        fill="none"
        stroke="#38BDF8"
        strokeWidth="0.7"
        strokeDasharray="3 10"
        opacity="0.38"
        className={intro ? 'cmd-settle' : 'a-spin-slow'}
        style={{ transformBox: 'view-box', transformOrigin: '60px 64px' }}
      />

      {/* Grounded dark shadow offset for crisp 3D depth */}
      <path
        d="M60 12 L109 98 L11 98 Z"
        transform="translate(0 3)"
        fill="rgba(2, 6, 16, 0.72)"
      />

      {/* Outer luminous white-silver-cyan triangular shell */}
      <path
        d="M60 12 L109 98 L11 98 Z"
        fill="rgba(10, 22, 44, 0.78)"
        stroke={`url(#${silverId})`}
        strokeWidth="4.6"
        strokeLinejoin="round"
        filter={`url(#${glowId})`}
        className={intro ? 'cmd-draw' : undefined}
        style={intro ? ({ '--d': '80ms' } as CSSProperties) : undefined}
      />

      {/* Inner beveled gold triangle frame */}
      <path
        d="M60 30 L92 86 L28 86 Z"
        fill="rgba(8, 16, 32, 0.9)"
        stroke={`url(#${goldId})`}
        strokeWidth="3.6"
        strokeLinejoin="round"
        className={intro ? 'cmd-draw' : undefined}
        style={intro ? ({ '--d': '260ms' } as CSSProperties) : undefined}
      />

      {/* Left/Right metallic facet accents */}
      <path
        d="M60 12 L60 30 M109 98 L92 86 M11 98 L28 86"
        stroke="#E6F4FF"
        strokeWidth="1.2"
        opacity="0.5"
      />

      {/* Inverted inner prism chevron */}
      <path
        d="M60 46 L78 78 L42 78 Z"
        fill="none"
        stroke={`url(#${goldId})`}
        strokeWidth="2.2"
        strokeLinejoin="round"
        opacity="0.92"
        className={intro ? 'cmd-pop' : undefined}
        style={intro ? ({ '--d': '480ms' } as CSSProperties) : undefined}
      />

      {/* Luminous AI Core */}
      <circle
        cx="60"
        cy="66"
        r="13"
        fill={`url(#${coreId})`}
        style={{ animation: 'dot-pulse 2.8s ease-in-out infinite' }}
      />
      <path
        d="M60 54 L70 72 L50 72 Z"
        fill="#FFF9EB"
        opacity="0.96"
        filter={`url(#${glowId})`}
        className={intro ? 'cmd-pop' : undefined}
        style={intro ? ({ '--d': '620ms' } as CSSProperties) : undefined}
      />
    </svg>
  );
}

export function CommandLogo({
  size = 'md',
  intro = false,
  tagline = true,
  layout = 'row',
  className,
}: {
  size?: Size;
  intro?: boolean;
  tagline?: boolean;
  layout?: 'row' | 'stack';
  className?: string;
}) {
  const showGap = size === 'xl' ? 'gap-4 sm:gap-8' : size === 'lg' ? 'gap-3 sm:gap-4' : 'gap-2.5';
  return (
    <div
      className={cn(
        'inline-flex max-w-full items-center',
        layout === 'row' ? showGap : 'flex-col gap-3 text-center',
        className
      )}
    >
      <div className="relative shrink-0 overflow-hidden rounded-2xl" style={{ padding: size === 'xl' ? 4 : 2 }}>
        <CommandMark size={size} intro={intro} />
        <div
          className="pointer-events-none absolute inset-0 cmd-sweep-loop"
          style={{
            background:
              'linear-gradient(108deg, transparent 36%, rgba(255,255,255,0.85) 50%, transparent 64%)',
            mixBlendMode: 'screen',
          }}
        />
      </div>
      <div className={cn('min-w-0', layout === 'row' ? 'text-center sm:text-left' : 'flex flex-col items-center')}>
        <div
          className={cn('font-display font-semibold flex items-baseline justify-center sm:justify-start whitespace-nowrap', intro && 'cmd-word')}
          style={{
            fontSize: WORD_SIZE[size],
            letterSpacing: size === 'xl' ? '0.14em' : '0.18em',
            lineHeight: 1.04,
          }}
        >
          <span
            className="text-[#F4F8FF]"
            style={{ textShadow: '0 0 28px rgba(125,211,252,0.32)' }}
          >
            COMMAND
          </span>
          <span className="inline-block" style={{ width: size === 'xl' ? '0.32em' : '0.28em' }} />
          <span
            className="metal-gold-animated"
            style={{ filter: 'drop-shadow(0 0 18px rgba(217,164,65,0.45))' }}
          >
            AI
          </span>
        </div>
        {tagline && (
          <div
            className={cn('mt-2 max-w-[90vw] font-medium text-[#9BB0CA] uppercase leading-relaxed', intro && 'cmd-tag')}
            style={{
              fontSize: size === 'xl' ? 'clamp(8.5px, 2.2vw, 12.5px)' : size === 'lg' ? 10 : 7.5,
              letterSpacing: size === 'xl' ? '0.2em' : '0.24em',
            }}
          >
            Your Intelligent Operations Headquarters
          </div>
        )}
      </div>
    </div>
  );
}

export default CommandLogo;

import { Fragment, type CSSProperties, type ReactNode } from "react";
import { ACCENT, AGENT_TONE, seeded } from "../../lib/motion.ts";
import type { AccentKey, Agent, Department } from "../../lib/types.ts";

/* ============================================================
   3D DECK — SCENE PRIMITIVES
   Pure CSS 3D. The rig exposes --rx / --ry / --zoom so every
   child can billboard itself toward the camera.
   ============================================================ */

export const WALL_H = 54;

/** Always-facing-camera layer. */
export function Billboard({
  x,
  y,
  z,
  children,
  className,
  style,
}: {
  x: number;
  y: number;
  z: number;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={`hq-layer billboard ${className ?? ""}`}
      style={{
        transform: `translate3d(${x}px, ${y}px, ${z}px) rotateY(calc(var(--ry, 0deg) * -1)) rotateX(calc(var(--rx, 0deg) * -1))`,
        left: 0,
        top: 0,
        ...style,
      }}
    >
      <div style={{ transform: "translate(-50%,-50%)", position: "absolute", left: 0, top: 0 }}>{children}</div>
    </div>
  );
}

/** Horizontal plane (floor plate / walkway). */
export function Plane({
  w,
  d,
  x = 0,
  h = 0,
  z = 0,
  rotY = 0,
  style,
  className,
  children,
}: {
  w: number;
  d: number;
  x?: number;
  h?: number;
  z?: number;
  rotY?: number;
  style?: CSSProperties;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`hq-layer ${className ?? ""}`}
      style={{
        width: w,
        height: d,
        left: -w / 2,
        top: -d / 2,
        transform: `translate3d(${x}px, ${-h}px, ${z}px) rotateY(${rotY}rad) rotateX(90deg)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Vertical plane (wall). */
export function WallPanel({
  w,
  h,
  x = 0,
  y = 0,
  z = 0,
  rotY = 0,
  opacity = 1,
  style,
  className,
  children,
}: {
  w: number;
  h: number;
  x?: number;
  y?: number;
  z?: number;
  rotY?: number;
  opacity?: number;
  style?: CSSProperties;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`hq-layer ${className ?? ""}`}
      style={{
        width: w,
        height: h,
        left: -w / 2,
        top: -h / 2,
        transform: `translate3d(${x}px, ${-y}px, ${z}px) rotateY(${rotY}rad)`,
        opacity,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function GroundPlate({ size = 1500, depth = 1200 }: { size?: number; depth?: number }) {
  return (
    <>
      <Plane w={size} d={depth} style={{ pointerEvents: "none" }}>
        <div
          className="absolute inset-0 rounded-[40px]"
          style={{
            background:
              "radial-gradient(ellipse at 50% 50%, rgba(25,213,244,0.10), transparent 62%), linear-gradient(180deg, rgba(20,36,58,0.55), rgba(8,13,24,0.75))",
            border: "1px solid rgba(129,146,170,0.22)",
            boxShadow: "inset 0 0 120px rgba(25,213,244,0.06)",
          }}
        />
        <div
          className="absolute inset-6 rounded-[34px]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(129,146,170,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(129,146,170,0.16) 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />
        {/* organisation ring */}
        <div
          className="absolute rounded-full"
          style={{
            inset: "18% 22%",
            border: "1px solid rgba(25,213,244,0.22)",
            boxShadow: "0 0 40px rgba(25,213,244,0.18) inset",
          }}
        />
        <div
          className="absolute rounded-full"
          style={{
            inset: "30% 33%",
            border: "1px dashed rgba(217,164,65,0.3)",
            animation: "halo-spin 60s linear infinite",
          }}
        />
      </Plane>
      {/* soft pool of light under the whole deck */}
      <div
        className="hq-layer"
        style={{
          width: 900,
          height: 500,
          left: -450,
          top: -250,
          transform: "translate3d(0, -1px, 0) rotateX(90deg)",
          background: "radial-gradient(ellipse, rgba(25,213,244,0.13), transparent 70%)",
          filter: "blur(6px)",
          pointerEvents: "none",
        }}
      />
    </>
  );
}

export function Walkway({
  x,
  z,
  width = 22,
  accent = "#19D5F4",
  flow = true,
}: {
  x: number;
  z: number;
  width?: number;
  accent?: string;
  flow?: boolean;
}) {
  const L = Math.hypot(x, z);
  const theta = Math.atan2(x, z);
  return (
    <div
      className="hq-layer"
      style={{
        width,
        height: L,
        left: -width / 2,
        top: -L / 2,
        transform: `translate3d(${x / 2}px, -3px, ${z / 2}px) rotateY(${theta}rad) rotateX(90deg)`,
        pointerEvents: "none",
      }}
    >
      <div
        className="absolute inset-0 rounded-full"
        style={{
          background: `linear-gradient(to bottom, transparent, ${accent}55 20%, ${accent}55 80%, transparent)`,
          border: `1px solid ${accent}44`,
          boxShadow: `0 0 18px ${accent}55, inset 0 0 20px ${accent}22`,
        }}
      />
      {flow && (
        <div
          className="absolute top-0 bottom-0 w-[3px] rounded-full"
          style={{
            left: "calc(50% - 1.5px)",
            background: `linear-gradient(to bottom, transparent, #EAF7FF, transparent)`,
            boxShadow: `0 0 10px ${accent}`,
            animation: `flow-y 2.8s linear infinite`,
          }}
        />
      )}
    </div>
  );
}

/** Small digital display — always readable because it billboards. */
export function HoloScreen({
  x,
  y,
  z,
  accent,
  variant = 0,
  width = 46,
  detail = 0,
}: {
  x: number;
  y: number;
  z: number;
  accent: string;
  variant?: number;
  width?: number;
  detail?: number;
}) {
  const bars = Array.from({ length: 7 }, (_, i) => seeded(i + variant * 9 + 1) * 0.8 + 0.2);
  return (
    <Billboard x={x} y={y} z={z} style={{ pointerEvents: "none" }}>
      <div
        style={{
          width,
          height: width * 0.66,
          borderRadius: 3,
          border: `1px solid ${accent}77`,
          background: `linear-gradient(170deg, ${accent}26, rgba(8,13,24,0.85))`,
          boxShadow: `0 0 14px ${accent}55, inset 0 0 12px ${accent}22`,
          padding: 3,
          display: "flex",
          alignItems: "flex-end",
          gap: 2,
          opacity: 0.55 + detail * 0.45,
        }}
      >
        {bars.map((b, i) => (
          <span
            key={i}
            style={{
              flex: 1,
              height: `${b * 100}%`,
              background: `linear-gradient(to top, ${accent}, ${accent}55)`,
              borderRadius: 1,
              animation: `bar-grow ${2 + (i % 3) * 0.7}s ease-in-out ${i * 0.13}s infinite`,
              transformOrigin: "bottom",
            }}
          />
        ))}
      </div>
    </Billboard>
  );
}

/** An agent avatar standing in the scene. */
export function AgentFigure({
  agent,
  x,
  z,
  h = 0,
  accent,
  detail = 0,
  onClick,
  selected,
}: {
  agent: Agent;
  x: number;
  z: number;
  h?: number;
  accent: AccentKey;
  detail?: number;
  onClick?: () => void;
  selected?: boolean;
}) {
  const a = ACCENT[accent];
  const st = AGENT_TONE[agent.status]?.hex ?? "#8192AA";
  const scale = 0.62 + detail * 0.55;
  return (
    <Billboard x={x} y={-h - 20} z={z}>
      <div
        onClick={onClick}
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "center bottom",
          cursor: onClick ? "pointer" : "default",
          position: "relative",
          width: 26,
          height: 40,
        }}
      >
        {/* light pool */}
        <span
          style={{
            position: "absolute",
            left: "50%",
            bottom: -6,
            width: 34,
            height: 12,
            transform: "translateX(-50%)",
            borderRadius: "50%",
            background: `radial-gradient(ellipse, ${a.hex}55, transparent 70%)`,
            filter: "blur(2px)",
          }}
        />
        {/* body */}
        <span
          style={{
            position: "absolute",
            left: "50%",
            bottom: 6,
            width: 13,
            height: 20,
            transform: "translateX(-50%)",
            borderRadius: "6px 6px 4px 4px",
            background: `linear-gradient(180deg, ${a.hex}CC, ${a.hex}44 60%, ${a.hex}22)`,
            boxShadow: `0 0 12px ${a.hex}66`,
          }}
        />
        {/* head */}
        <span
          style={{
            position: "absolute",
            left: "50%",
            bottom: 26,
            width: 9,
            height: 9,
            transform: "translateX(-50%)",
            borderRadius: "50%",
            background: `radial-gradient(circle at 35% 30%, #FFFFFF, ${a.hex})`,
            boxShadow: `0 0 10px ${a.hex}`,
          }}
        />
        {/* status halo */}
        <span
          style={{
            position: "absolute",
            left: "50%",
            bottom: 24,
            width: 17,
            height: 17,
            transform: "translateX(-50%)",
            borderRadius: "50%",
            border: `1px solid ${st}`,
            opacity: selected ? 0.95 : 0.45,
            animation: selected ? "pulse-ring 2s ease-out infinite" : undefined,
          }}
        />
        {/* status dot */}
        <span
          style={{
            position: "absolute",
            top: -2,
            left: "50%",
            transform: "translateX(-50%)",
            width: 4,
            height: 4,
            borderRadius: 99,
            background: st,
            boxShadow: `0 0 8px ${st}`,
          }}
        />
        {detail >= 1 && (
          <span
            style={{
              position: "absolute",
              top: -20,
              left: "50%",
              transform: "translateX(-50%)",
              whiteSpace: "nowrap",
              fontFamily: "JetBrains Mono, monospace",
              fontSize: 7.5,
              letterSpacing: "0.08em",
              color: "#CFE2F3",
              background: "rgba(8,13,24,0.72)",
              border: `1px solid ${a.hex}55`,
              borderRadius: 3,
              padding: "1px 4px",
            }}
          >
            {agent.name}
          </span>
        )}
      </div>
    </Billboard>
  );
}

/** Department pod — glass walls, illuminated floor, screens, agents. */
export function Pod({
  dept,
  selected,
  detail,
  onSelect,
  onAgentSelect,
  selectedAgentId,
}: {
  dept: Department;
  selected: boolean;
  detail: number;
  onSelect?: () => void;
  onAgentSelect?: (id: string) => void;
  selectedAgentId?: string;
}) {
  const a = ACCENT[dept.accent];
  const { x, z, h, w, d, rot } = dept.placement;
  const rotRad = (rot * Math.PI) / 180;
  const wallY = h + WALL_H;
  const glassOpacity = selected ? 0.9 : 0.62;

  return (
    <>
      {/* floor */}
      <div
        onClick={onSelect}
        className="hq-layer"
        style={{
          width: w,
          height: d,
          left: -w / 2,
          top: -d / 2,
          transform: `translate3d(${x}px, ${-h}px, ${z}px) rotateY(${rotRad}rad) rotateX(90deg)`,
          cursor: "pointer",
        }}
      >
        <div
          className="absolute inset-0"
          style={{
            borderRadius: 10,
            background: selected
              ? `linear-gradient(180deg, ${a.hex}22, rgba(20,36,58,0.85))`
              : "linear-gradient(180deg, rgba(232,239,248,0.07), rgba(11,18,32,0.7))",
            border: `1px solid ${selected ? a.hex : "rgba(129,146,170,0.35)"}`,
            boxShadow: selected
              ? `0 0 40px ${a.hex}66, inset 0 0 60px ${a.hex}18`
              : `inset 0 0 40px ${a.hex}12`,
            transition: "box-shadow .6s ease, border-color .6s ease, background .6s ease",
          }}
        />
        <div
          className="absolute inset-2"
          style={{
            borderRadius: 8,
            border: `1px solid ${a.hex}33`,
            backgroundImage:
              "linear-gradient(to right, rgba(129,146,170,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(129,146,170,0.10) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          className="absolute inset-x-8 top-1 h-[2px] rounded-full"
          style={{ background: `linear-gradient(90deg, transparent, ${a.hex}, transparent)`, opacity: 0.8 }}
        />
      </div>

      {/* ambient room glow above the floor */}
      <div
        className="hq-layer"
        style={{
          width: w * 0.9,
          height: d * 0.9,
          left: (-w * 0.9) / 2,
          top: (-d * 0.9) / 2,
          transform: `translate3d(${x}px, ${-h - WALL_H / 2}px, ${z}px)`,
          background: `linear-gradient(180deg, ${a.hex}18, transparent)`,
          filter: "blur(4px)",
          pointerEvents: "none",
        }}
      />

      {/* glass walls */}
      <WallPanel
        w={w}
        h={WALL_H}
        x={x}
        y={wallY}
        z={z - d / 2}
        rotY={rotRad}
        opacity={glassOpacity}
        style={{ pointerEvents: "none" }}
      >
        <div className="glass-3d absolute inset-0" style={{ borderRadius: 4 }} />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, ${a.hex}1F, transparent 60%)`,
            border: `1px solid ${a.hex}55`,
          }}
        />
        {/* illuminated top rail */}
        <div
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ background: `linear-gradient(90deg, transparent, ${a.hex}, transparent)` }}
        />
      </WallPanel>
      <WallPanel
        w={d}
        h={WALL_H * 0.8}
        x={x - w / 2}
        y={h + WALL_H * 0.8}
        z={z}
        rotY={Math.PI / 2 + rotRad}
        opacity={glassOpacity * 0.75}
        style={{ pointerEvents: "none" }}
      >
        <div className="glass-3d absolute inset-0" style={{ borderRadius: 4, borderColor: `${a.hex}44` }} />
      </WallPanel>
      <WallPanel
        w={d}
        h={WALL_H * 0.8}
        x={x + w / 2}
        y={h + WALL_H * 0.8}
        z={z}
        rotY={Math.PI / 2 + rotRad}
        opacity={glassOpacity * 0.75}
        style={{ pointerEvents: "none" }}
      >
        <div className="glass-3d absolute inset-0" style={{ borderRadius: 4, borderColor: `${a.hex}44` }} />
      </WallPanel>

      {/* corner light columns */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <div
            key={`${sx}${sz}`}
            className="hq-layer"
            style={{
              width: 2,
              height: WALL_H,
              left: -1,
              top: -WALL_H / 2,
              transform: `translate3d(${x + (sx * w) / 2}px, ${-h - WALL_H / 2}px, ${z + (sz * d) / 2}px)`,
              background: `linear-gradient(to top, ${a.hex}, ${a.hex}22)`,
              boxShadow: `0 0 10px ${a.hex}`,
              pointerEvents: "none",
            }}
          />
        )),
      )}

      {/* back display wall (detailed view) */}
      {detail >= 1 && (
        <>
          <HoloScreen x={x - w / 4} y={-h - 34} z={z - d / 2 + 3} accent={a.hex} width={54} detail={detail} variant={1} />
          <HoloScreen x={x + w / 4} y={-h - 30} z={z - d / 2 + 3} accent={a.hex} width={46} detail={detail} variant={2} />
        </>
      )}

      {/* agents */}
      {dept.agents.map((ag, i) => {
        const px = x + (ag.deck?.x ?? (i - 1) * 40);
        const pz = z + (ag.deck?.z ?? 18);
        return (
          <AgentFigure
            key={ag.id}
            agent={ag}
            x={px}
            z={pz + 12}
            h={h}
            accent={dept.accent}
            detail={selected ? detail : 0}
            selected={selectedAgentId === ag.id}
            onClick={
              selected
                ? () => {
                    onAgentSelect?.(ag.id);
                    onSelect?.();
                  }
                : onSelect
            }
          />
        );
      })}

      {/* workstations (only when close) */}
      {detail >= 1 &&
        dept.agents.map((ag, i) => {
          const px = x + (ag.deck?.x ?? (i - 1) * 40);
          const pz = z + (ag.deck?.z ?? 18);
          return (
            <Fragment key={ag.id}>
              <Plane w={44} d={24} x={px} h={h + 11} z={pz} style={{ pointerEvents: "none" }}>
                <div
                  className="absolute inset-0"
                  style={{
                    borderRadius: 3,
                    background: `linear-gradient(180deg, ${a.hex}33, rgba(20,36,58,0.8))`,
                    border: `1px solid ${a.hex}66`,
                    boxShadow: `0 0 12px ${a.hex}44`,
                  }}
                />
              </Plane>
              <div
                className="hq-layer"
                style={{
                  width: 6,
                  height: 11,
                  left: -3,
                  top: -11,
                  transform: `translate3d(${px}px, ${-h - 11}px, ${pz + 6}px)`,
                  background: `linear-gradient(to top, ${a.hex}88, ${a.hex}33)`,
                  pointerEvents: "none",
                }}
              />
            </Fragment>
          );
        })}

      {/* holographic department tag */}
      <Billboard x={x} y={-h - WALL_H - 26} z={z}>
        <div
          onClick={onSelect}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 9px",
            borderRadius: 6,
            whiteSpace: "nowrap",
            cursor: "pointer",
            background: selected ? `${a.hex}22` : "rgba(8,13,24,0.7)",
            border: `1px solid ${selected ? a.hex : `${a.hex}66`}`,
            boxShadow: selected ? `0 0 22px ${a.hex}77` : `0 0 12px ${a.hex}33`,
            backdropFilter: "blur(4px)",
          }}
        >
          <span
            style={{
              fontFamily: "JetBrains Mono, monospace",
              fontSize: 8,
              letterSpacing: "0.18em",
              color: a.hex,
            }}
          >
            {dept.code}
          </span>
          <span style={{ width: 1, height: 10, background: `${a.hex}55` }} />
          <span
            style={{
              fontFamily: "Chakra Petch, sans-serif",
              fontSize: 9.5,
              fontWeight: 600,
              letterSpacing: "0.14em",
              color: "#E8EFF8",
              textTransform: "uppercase",
            }}
          >
            {dept.shortName}
          </span>
          <span
            style={{
              width: 4,
              height: 4,
              borderRadius: 99,
              background: a.hex,
              boxShadow: `0 0 6px ${a.hex}`,
            }}
          />
        </div>
      </Billboard>
    </>
  );
}

/** Executive Command tower — the organisational centrepiece. */
export function CommandTower({
  accent = "gold",
  selected,
  onSelect,
}: {
  accent?: AccentKey;
  selected?: boolean;
  onSelect?: () => void;
  detail?: number;
}) {
  const a = ACCENT[accent];
  return (
    <>
      {/* base */}
      <Plane w={340} d={250} style={{ pointerEvents: "none" }}>
        <div
          className="absolute inset-0"
          style={{
            borderRadius: 14,
            background: `linear-gradient(180deg, ${a.hex}18, rgba(11,18,32,0.85))`,
            border: `1px solid ${a.hex}88`,
            boxShadow: `0 0 60px ${a.hex}33, inset 0 0 80px ${a.hex}14`,
          }}
        />
        <div className="absolute inset-4" style={{ borderRadius: 10, border: `1px dashed ${a.hex}44` }} />
      </Plane>

      {/* tier 1 */}
      <Plane w={250} d={180} h={64} style={{ pointerEvents: "none" }}>
        <div
          className="absolute inset-0"
          style={{
            borderRadius: 10,
            background: `linear-gradient(180deg, ${a.hex}20, rgba(20,36,58,0.8))`,
            border: `1px solid ${a.hex}88`,
          }}
        />
      </Plane>
      <WallPanel w={250} h={64} y={96} opacity={0.8} style={{ pointerEvents: "none" }}>
        <div className="glass-3d absolute inset-0" style={{ borderRadius: 8, borderColor: `${a.hex}55` }} />
        <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: `linear-gradient(90deg, transparent, ${a.hex}, transparent)` }} />
      </WallPanel>

      {/* tier 2 */}
      <Plane w={170} d={124} h={118} style={{ pointerEvents: "none" }}>
        <div
          className="absolute inset-0"
          style={{
            borderRadius: 8,
            background: `linear-gradient(180deg, ${a.hex}26, rgba(20,36,58,0.75))`,
            border: `1px solid ${a.hex}AA`,
          }}
        />
      </Plane>
      <WallPanel w={170} h={52} y={144} opacity={0.85} style={{ pointerEvents: "none" }}>
        <div className="glass-3d absolute inset-0" style={{ borderRadius: 6, borderColor: `${a.hex}66` }} />
      </WallPanel>

      {/* command table */}
      <Plane w={92} d={62} h={70} style={{ pointerEvents: "none" }}>
        <div
          className="absolute inset-0"
          style={{
            borderRadius: 6,
            background: `radial-gradient(ellipse, ${a.hex}44, ${a.hex}22 60%, transparent)`,
            border: `1px solid ${a.hex}`,
            boxShadow: `0 0 30px ${a.hex}66`,
          }}
        />
      </Plane>

      {/* corner columns */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <div
            key={`c${sx}${sz}`}
            className="hq-layer"
            style={{
              width: 3,
              height: 64,
              left: -1.5,
              top: -32,
              transform: `translate3d(${sx * 125}px, -32px, ${sz * 90}px)`,
              background: `linear-gradient(to top, ${a.hex}, ${a.hex}33)`,
              boxShadow: `0 0 12px ${a.hex}`,
              pointerEvents: "none",
            }}
          />
        )),
      )}

      {/* beacon */}
      <Billboard x={0} y={-186} z={0} style={{ pointerEvents: "none" }}>
        <div style={{ position: "relative", width: 54, height: 54 }}>
          <span
            style={{
              position: "absolute",
              inset: 14,
              borderRadius: "50%",
              background: `radial-gradient(circle, #FFF6E0, ${a.hex} 45%, transparent 72%)`,
              boxShadow: `0 0 30px ${a.hex}`,
              animation: "breathe 3.4s ease-in-out infinite",
            }}
          />
          <span
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "50%",
              border: `1px solid ${a.hex}88`,
              animation: "halo-spin 14s linear infinite",
              borderStyle: "dashed",
            }}
          />
        </div>
      </Billboard>

      {/* organisation label */}
      <Billboard x={0} y={-224} z={0}>
        <div
          onClick={onSelect}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            padding: "5px 12px",
            borderRadius: 7,
            cursor: "pointer",
            background: selected ? `${a.hex}26` : "rgba(8,13,24,0.78)",
            border: `1px solid ${selected ? a.hex : `${a.hex}88`}`,
            boxShadow: `0 0 26px ${a.hex}66`,
          }}
        >
          <span
            style={{
              fontFamily: "Chakra Petch, sans-serif",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.2em",
              color: "#FFEBC7",
              textTransform: "uppercase",
            }}
          >
            Executive Command
          </span>
          <span style={{ width: 1, height: 12, background: `${a.hex}88` }} />
          <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: 8, letterSpacing: "0.16em", color: a.hex }}>
            ORION
          </span>
        </div>
      </Billboard>
    </>
  );
}

/** Floating knowledge nexus platform. */
export function FloatingPlatform({
  x,
  z,
  h,
  size = 190,
  accent = "gold",
  label,
  selected,
  onSelect,
  detail = 0,
  agents = [],
  onAgentSelect,
}: {
  x: number;
  z: number;
  h: number;
  size?: number;
  accent?: AccentKey;
  label: string;
  selected?: boolean;
  onSelect?: () => void;
  detail?: number;
  agents?: Agent[];
  onAgentSelect?: (id: string) => void;
}) {
  const a = ACCENT[accent];
  return (
    <>
      {/* suspension beams */}
      {[-1, 1].map((s) => (
        <div
          key={s}
          className="hq-layer"
          style={{
            width: 2,
            height: h,
            left: -1,
            top: -h / 2,
            transform: `translate3d(${x + s * size * 0.3}px, ${-h / 2}px, ${z}px)`,
            background: `linear-gradient(to top, transparent, ${a.hex}88)`,
            pointerEvents: "none",
          }}
        />
      ))}
      {/* under-glow */}
      <div
        className="hq-layer"
        style={{
          width: size * 1.4,
          height: size * 1.1,
          left: (-size * 1.4) / 2,
          top: (-size * 1.1) / 2,
          transform: `translate3d(${x}px, ${-h - 30}px, ${z}px)`,
          background: `radial-gradient(ellipse, ${a.hex}33, transparent 70%)`,
          filter: "blur(8px)",
          pointerEvents: "none",
        }}
      />
      <Plane w={size} d={size} h={h} style={{ pointerEvents: "none" }}>
        <div
          className="absolute inset-0"
          style={{
            borderRadius: 12,
            background: `linear-gradient(180deg, ${a.hex}26, rgba(20,36,58,0.8))`,
            border: `1px solid ${a.hex}AA`,
            boxShadow: `0 0 40px ${a.hex}55`,
          }}
        />
        <div className="absolute inset-3 rounded-lg" style={{ border: `1px dashed ${a.hex}55` }} />
      </Plane>
      <WallPanel w={size} h={40} x={x} y={h + 40} z={z - size / 2} opacity={0.8} style={{ pointerEvents: "none" }}>
        <div className="glass-3d absolute inset-0" style={{ borderRadius: 6, borderColor: `${a.hex}66` }} />
      </WallPanel>
      <WallPanel
        w={size}
        h={40}
        x={x - size / 2}
        y={h + 20}
        z={z}
        rotY={Math.PI / 2}
        opacity={0.6}
        style={{ pointerEvents: "none" }}
      >
        <div
          className="absolute inset-0"
          style={{ background: `linear-gradient(90deg, transparent, ${a.hex}55, transparent)` }}
        />
      </WallPanel>
      {agents.map((ag, i) => (
        <AgentFigure
          key={ag.id}
          agent={ag}
          x={x + (ag.deck?.x ?? (i - 1) * 34)}
          z={z + (ag.deck?.z ?? 14) + 10}
          h={h}
          accent={accent}
          detail={selected ? detail : 0}
          selected={false}
          onClick={selected ? () => onAgentSelect?.(ag.id) : onSelect}
        />
      ))}
      <Billboard x={x} y={-h - 62} z={z}>
        <div
          onClick={onSelect}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 10px",
            borderRadius: 6,
            cursor: "pointer",
            whiteSpace: "nowrap",
            background: selected ? `${a.hex}22` : "rgba(8,13,24,0.7)",
            border: `1px solid ${selected ? a.hex : `${a.hex}66`}`,
            boxShadow: `0 0 20px ${a.hex}55`,
          }}
        >
          <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: 8, letterSpacing: "0.18em", color: a.hex }}>
            KNW
          </span>
          <span
            style={{
              fontFamily: "Chakra Petch, sans-serif",
              fontSize: 9.5,
              fontWeight: 600,
              letterSpacing: "0.14em",
              color: "#E8EFF8",
              textTransform: "uppercase",
            }}
          >
            {label}
          </span>
        </div>
      </Billboard>
    </>
  );
}

/** Restrained motes drifting through the scene volume. */
export function SceneMotes({ count = 18, accent = "#19D5F4" }: { count?: number; accent?: string }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => {
        const x = (seeded(i + 3) - 0.5) * 1100;
        const z = (seeded(i + 17) - 0.5) * 800;
        const y = -20 - seeded(i + 29) * 220;
        const s = 2 + seeded(i + 41) * 3;
        return (
          <div
            key={i}
            className="hq-layer"
            style={{
              width: s,
              height: s,
              left: -s / 2,
              top: -s / 2,
              borderRadius: 99,
              transform: `translate3d(${x}px, ${y}px, ${z}px)`,
              background: accent,
              boxShadow: `0 0 8px ${accent}`,
              opacity: 0.35,
              animation: `bob ${5 + (i % 5)}s ease-in-out ${i * 0.3}s infinite`,
              pointerEvents: "none",
            }}
          />
        );
      })}
    </>
  );
}

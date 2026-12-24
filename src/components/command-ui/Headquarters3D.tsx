import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { cn } from "../../packages/ui/utils.ts";
import { ACCENT } from "../../lib/motion.ts";
import type { Department } from "../../lib/types.ts";
import { CommandTower, FloatingPlatform, GroundPlate, Pod, SceneMotes, Walkway } from "./parts.tsx";
import SpatialCameraControls, { type ViewLevel } from "./SpatialCameraControls.tsx";

/* ============================================================
   THE 3D DECK — dynamic digital headquarters
   Native CSS 3D with a smooth spring-interpolated camera.
   Orientation is preserved when moving between views.
   ============================================================ */

type Cam = { rx: number; ry: number; zoom: number; fx: number; fy: number };

const isNarrow = () => typeof window !== "undefined" && window.innerWidth < 720;

const CAM_DEFAULT = (): Cam => ({ rx: -26, ry: 16, zoom: isNarrow() ? 0.52 : 0.82, fx: 0, fy: 0 });
const CAM_TOPDOWN = (): Cam => ({ rx: -84, ry: 16, zoom: isNarrow() ? 0.6 : 1, fx: 0, fy: 0 });
const MIN_ZOOM = () => (isNarrow() ? 0.42 : 0.6);

function levelFor(zoom: number): ViewLevel {
  return zoom >= 2.55 ? 2 : zoom >= 1.55 ? 1 : 0;
}

export function Headquarters3D({
  departments,
  selectedId,
  onSelectDepartment,
  selectedAgentId,
  onSelectAgent,
  className,
  reducedMotion = false,
  showControls = true,
}: {
  departments: Department[];
  selectedId?: string;
  onSelectDepartment?: (id: string | undefined) => void;
  selectedAgentId?: string;
  onSelectAgent?: (id: string) => void;
  className?: string;
  reducedMotion?: boolean;
  showControls?: boolean;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<HTMLDivElement | null>(null);
  const cam = useRef<Cam>(CAM_DEFAULT());
  const target = useRef<Cam>(CAM_DEFAULT());
  const raf = useRef(0);
  const drag = useRef({ active: false, x: 0, y: 0, moved: 0 });
  const [level, setLevel] = useState<ViewLevel>(0);
  const [zoomLabel, setZoomLabel] = useState(() => CAM_DEFAULT().zoom);

  const selected = departments.find((d) => d.id === selectedId);
  const groundPods = departments.filter((d) => d.id !== "executive" && d.id !== "knowledge");
  const platform = departments.find((d) => d.id === "knowledge");

  const animate = useCallback(() => {
    if (raf.current) return;
    const step = () => {
      const c = cam.current;
      const t = target.current;
      const k = reducedMotion ? 1 : 0.085;
      let moving = false;
      (Object.keys(t) as (keyof Cam)[]).forEach((key) => {
        const delta = t[key] - c[key];
        if (Math.abs(delta) > 0.001) {
          c[key] += delta * k;
          moving = true;
        } else {
          c[key] = t[key];
        }
      });
      const rig = rigRef.current;
      if (rig) {
        rig.style.setProperty("--rx", `${c.rx.toFixed(2)}deg`);
        rig.style.setProperty("--ry", `${c.ry.toFixed(2)}deg`);
        rig.style.setProperty("--zoom", c.zoom.toFixed(3));
        rig.style.setProperty("--fx", c.fx.toFixed(1));
        rig.style.setProperty("--fy", c.fy.toFixed(1));
      }
      if (moving) {
        raf.current = requestAnimationFrame(step);
      } else {
        raf.current = 0;
        setLevel(levelFor(c.zoom));
        setZoomLabel(c.zoom);
      }
    };
    raf.current = requestAnimationFrame(step);
  }, [reducedMotion]);

  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); }, []);

  const setTarget = useCallback(
    (patch: Partial<Cam>) => {
      target.current = { ...target.current, ...patch };
      animate();
    },
    [animate],
  );

  const focusDepartment = useCallback(
    (dept?: Department) => {
      if (!dept) {
        setTarget(CAM_DEFAULT());
        setLevel(0);
        return;
      }
      setTarget({
        fx: dept.placement.x,
        fy: -(dept.placement.h + dept.camera.lift),
        zoom: dept.camera.zoom,
        rx: dept.camera.rx,
      });
      setLevel(levelFor(dept.camera.zoom));
    },
    [setTarget],
  );

  // keep camera in sync when the selected department changes from outside
  useEffect(() => {
    focusDepartment(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  /* pointer interactions */
  const onPointerDown = (e: PointerEvent) => {
    drag.current = { active: true, x: e.clientX, y: e.clientY, moved: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag.current.active) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current.x = e.clientX;
    drag.current.y = e.clientY;
    drag.current.moved += Math.abs(dx) + Math.abs(dy);
    setTarget({
      ry: target.current.ry + dx * 0.24,
      rx: Math.max(-86, Math.min(-6, target.current.rx - dy * 0.18)),
    });
  };
  const onPointerUp = () => {
    drag.current.active = false;
    window.setTimeout(() => (drag.current.moved = 0), 60);
  };
  // non-passive wheel listener so zooming never scrolls the page
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      setTarget({ zoom: Math.max(MIN_ZOOM(), Math.min(4.2, target.current.zoom - e.deltaY * 0.0016)) });
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, [setTarget]);

  const accentHex = selected ? ACCENT[selected.accent].hex : "#19D5F4";

  return (
    <div
      ref={viewportRef}
      className={cn("hq-viewport relative h-full w-full overflow-hidden", className)}
      style={{ touchAction: "none", cursor: drag.current.active ? "grabbing" : "grab" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onClickCapture={(e) => {
        if (drag.current.moved > 6) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      {/* environment backdrop */}
      <div
        className="pointer-events-none absolute inset-0 transition-[background] duration-1000"
        style={{
          background: `radial-gradient(ellipse 65% 45% at 50% 62%, ${accentHex}1F, transparent 62%),
            radial-gradient(ellipse 90% 55% at 50% 108%, ${accentHex}14, transparent 65%),
            linear-gradient(180deg, #070C15 0%, #0B1220 55%, #060A12 100%)`,
        }}
      />
      <div className="ambient-grid pointer-events-none absolute inset-0 opacity-40" />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
        style={{ background: `linear-gradient(to top, ${accentHex}14, transparent)` }}
      />

      {/* the scene */}
      <div ref={rigRef} className="hq-rig">
        <GroundPlate />

        {/* illuminated walkways from the command tower to each department */}
        {groundPods.map((d) => (
          <Walkway key={`w-${d.id}`} x={d.placement.x} z={d.placement.z} accent={ACCENT[d.accent].hex} />
        ))}
        {platform && <Walkway x={platform.placement.x} z={platform.placement.z} accent={ACCENT[platform.accent].hex} />}

        <CommandTower
          accent="gold"
          selected={selectedId === "executive"}
          onSelect={() => onSelectDepartment?.("executive")}
        />

        {groundPods.map((d) => (
          <Pod
            key={d.id}
            dept={d}
            selected={selectedId === d.id}
            detail={selectedId === d.id ? level : 0}
            onSelect={() => onSelectDepartment?.(selectedId === d.id ? undefined : d.id)}
            onAgentSelect={onSelectAgent}
            selectedAgentId={selectedAgentId}
          />
        ))}

        {platform && (
          <FloatingPlatform
            x={platform.placement.x}
            z={platform.placement.z}
            h={platform.placement.h}
            size={platform.placement.w}
            accent={platform.accent}
            label={platform.shortName}
            selected={selectedId === platform.id}
            onSelect={() => onSelectDepartment?.(selectedId === platform.id ? undefined : platform.id)}
            detail={selectedId === platform.id ? level : 0}
            agents={platform.agents}
            onAgentSelect={onSelectAgent}
          />
        )}

        {!reducedMotion && <SceneMotes count={16} accent={accentHex} />}
      </div>

      {/* vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ boxShadow: "inset 0 0 180px 40px rgba(8,13,24,0.85)" }}
      />

      {showControls ? (
        <SpatialCameraControls
          level={level}
          zoom={zoomLabel}
          accentHex={accentHex}
          onOrbit={(dir) => setTarget({ ry: target.current.ry + dir * 28 })}
          onZoom={(dir) => setTarget({ zoom: Math.max(MIN_ZOOM(), Math.min(4.2, target.current.zoom + dir * 0.5)) })}
          onTopDown={() => setTarget(CAM_TOPDOWN())}
          onReset={() => {
            setTarget(CAM_DEFAULT());
            onSelectDepartment?.(undefined);
          }}
          onLevel={(l) => {
            if (l === 0) {
              setTarget(CAM_DEFAULT());
              return;
            }
            const d = selected ?? departments.find((x) => x.id === "executive")!;
            setTarget({
              fx: d.placement.x,
              fy: -(d.placement.h + d.camera.lift),
              rx: l === 2 ? -8 : d.camera.rx,
              zoom: l === 2 ? 3.1 : d.camera.zoom,
            });
          }}
        />
      ) : (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 text-center">
          <span className="glass-deep rounded-full px-3.5 py-1.5 font-mono text-[9px] tracking-[0.2em] text-steel uppercase">
            Spatial environment · drag to orbit
          </span>
        </div>
      )}

      {/* focused department caption */}
      {selected && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2 text-center">
          <div
            className="glass-deep rounded-full px-5 py-2"
            style={{ borderColor: `${accentHex}55` }}
          >
            <span className="font-mono text-[9px] tracking-[0.22em]" style={{ color: accentHex }}>
              {selected.code} · {level === 2 ? "WORKSTATION LEVEL" : level === 1 ? "DEPARTMENT LEVEL" : "OVERVIEW"}
            </span>
            <span className="mx-2 text-steel/40">|</span>
            <span className="text-[11px] tracking-[0.14em] text-frost uppercase">{selected.name}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default Headquarters3D;

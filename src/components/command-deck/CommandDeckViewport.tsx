import * as React from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { WORKFORCE_ROSTER } from '../../packages/agents/roster.ts';
import {
  DEFAULT_DEMO_RUNNERS,
  getZoneCameraPreset,
  OVERVIEW_CAMERA,
  type DeckHandoffEvent,
  type DeckMissionRunner,
  type DeckZoneId,
} from '../../packages/domains/commandDeck.ts';
import { cn } from '../../packages/ui/utils.ts';
import {
  buildCommandDeckScene,
  type DeckSceneHandle,
  type ProjectedDeckLabel,
} from './deckSceneBuilder.ts';

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface CommandDeckViewportProps {
  activeRoleKeys?: Set<string>;
  selectedRoleKey?: string | null;
  onSelectRole?: (roleKey: string) => void;
  runners?: DeckMissionRunner[];
  onRunnerArrive?: (event: DeckHandoffEvent) => void;
  showLabels?: boolean;
  cameraZone?: DeckZoneId;
  cameraTrigger?: number;
  motionPlaying?: boolean;
  autoOrbit?: boolean;
  className?: string;
  children?: React.ReactNode;
}

const EMPTY_ROLE_SET = new Set<string>(['executive_director', 'video_producer', 'qa_director']);

export function CommandDeckViewport({
  activeRoleKeys = EMPTY_ROLE_SET,
  selectedRoleKey = null,
  onSelectRole,
  runners = DEFAULT_DEMO_RUNNERS,
  onRunnerArrive,
  showLabels = true,
  cameraZone = 'overview',
  cameraTrigger = 0,
  motionPlaying = true,
  autoOrbit = false,
  className,
  children,
}: CommandDeckViewportProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const labelLayerRef = React.useRef<HTMLDivElement | null>(null);
  const handleRef = React.useRef<DeckSceneHandle | null>(null);
  const motionRef = React.useRef(motionPlaying);
  const onSelectRef = React.useRef(onSelectRole);
  const onArriveRef = React.useRef(onRunnerArrive);
  const autoOrbitRef = React.useRef(autoOrbit);
  const showLabelsRef = React.useRef(showLabels);
  const runnersRef = React.useRef(runners);
  const cameraGoalRef = React.useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);

  const [hoveredLabel, setHoveredLabel] = React.useState<{
    name: string;
    department: string;
    x: number;
    y: number;
  } | null>(null);
  const [webglError, setWebglError] = React.useState<string | null>(null);

  React.useEffect(() => {
    motionRef.current = motionPlaying;
  }, [motionPlaying]);

  React.useEffect(() => {
    onSelectRef.current = onSelectRole;
  }, [onSelectRole]);

  React.useEffect(() => {
    onArriveRef.current = onRunnerArrive;
  }, [onRunnerArrive]);

  React.useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  React.useEffect(() => {
    showLabelsRef.current = showLabels;
    if (!showLabels && labelLayerRef.current) {
      labelLayerRef.current.innerHTML = '';
    }
  }, [showLabels]);

  React.useEffect(() => {
    runnersRef.current = runners;
    handleRef.current?.setMissionRunners(runners);
  }, [runners]);

  React.useEffect(() => {
    handleRef.current?.setActiveRoles(activeRoleKeys);
  }, [activeRoleKeys]);

  React.useEffect(() => {
    handleRef.current?.setSelectedRole(selectedRoleKey);
  }, [selectedRoleKey]);

  React.useEffect(() => {
    if (cameraTrigger === 0) return;
    const preset = getZoneCameraPreset(cameraZone);
    cameraGoalRef.current = {
      pos: new THREE.Vector3(...preset.position),
      target: new THREE.Vector3(...preset.target),
    };
  }, [cameraZone, cameraTrigger]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let cleanupScene: (() => void) | null = null;

    const bootRaf = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          alpha: false,
        });
      } catch {
        try {
          renderer = new THREE.WebGLRenderer({
            antialias: false,
            powerPreference: 'default',
            alpha: false,
          });
        } catch (err) {
          setWebglError(
            err instanceof Error
              ? `WebGL is unavailable in this browser window: ${err.message}`
              : 'WebGL is unavailable in this browser window.'
          );
          return;
        }
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.setClearColor(0x070d18, 1);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;

      const rect = container.getBoundingClientRect();
      let viewW = Math.max(320, Math.floor(rect.width || container.clientWidth || 720));
      let viewH = Math.max(280, Math.floor(rect.height || container.clientHeight || 420));
      renderer.setSize(viewW, viewH, false);
      renderer.domElement.className = 'block h-full w-full';
      renderer.domElement.style.cursor = 'grab';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const camera = new THREE.PerspectiveCamera(42, viewW / viewH, 0.2, 160);
      camera.position.set(...OVERVIEW_CAMERA.position);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...OVERVIEW_CAMERA.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.autoRotate = autoOrbitRef.current && !isSoftwareGl;
      controls.autoRotateSpeed = 0.9;
      controls.minDistance = 5;
      controls.maxDistance = 38;
      controls.maxPolarAngle = Math.PI / 2.12;
      controls.update();

      const onControlStart = () => {
        cameraGoalRef.current = null;
        controls.autoRotate = false;
      };
      controls.addEventListener('start', onControlStart);

      let deck: DeckSceneHandle;
      try {
        deck = buildCommandDeckScene(renderer);
        handleRef.current = deck;
        deck.setActiveRoles(activeRoleKeys);
        deck.setSelectedRole(selectedRoleKey);
        deck.setMissionRunners(runnersRef.current);
      } catch (err) {
        controls.removeEventListener('start', onControlStart);
        controls.dispose();
        renderer.dispose();
        setWebglError(
          err instanceof Error
            ? `Could not build the 3D scene: ${err.message}`
            : 'Could not build the 3D scene in this browser window.'
        );
        return;
      }

      // Direct DOM label element pool for zero React re-render overhead
      const labelNodes = new Map<string, HTMLDivElement>();
      const syncProjectedLabels = (labels: ProjectedDeckLabel[]) => {
        const layer = labelLayerRef.current;
        if (!layer || !showLabelsRef.current) return;

        const seenIds = new Set<string>();
        for (const item of labels) {
          seenIds.add(item.id);
          let node = labelNodes.get(item.id);
          if (!node) {
            node = document.createElement('div');
            node.style.position = 'absolute';
            node.style.left = '0';
            node.style.top = '0';
            node.style.pointerEvents = 'none';
            node.style.willChange = 'transform';

            const dot = document.createElement('span');
            dot.style.width = item.kind === 'zone' ? '7px' : '6px';
            dot.style.height = item.kind === 'zone' ? '7px' : '6px';
            dot.style.borderRadius = '9999px';
            dot.style.backgroundColor = item.colorHex;
            dot.style.display = 'inline-block';
            dot.style.flexShrink = '0';

            const textWrap = document.createElement('span');
            textWrap.style.whiteSpace = 'nowrap';
            textWrap.textContent =
              item.kind === 'zone' ? item.title : `${item.title}`;

            node.style.display = 'inline-flex';
            node.style.alignItems = 'center';
            node.style.gap = '6px';
            node.style.borderRadius = '6px';
            node.style.padding = item.kind === 'zone' ? '3px 8px' : '2px 7px';
            node.style.fontSize = item.kind === 'zone' ? '11px' : '10px';
            node.style.fontWeight = item.kind === 'zone' ? '600' : '500';
            node.style.color = item.kind === 'zone' ? '#f8fafc' : '#e2e8f0';
            node.style.background =
              item.kind === 'zone' ? 'rgba(11, 19, 34, 0.9)' : 'rgba(15, 23, 42, 0.92)';
            node.style.border =
              item.kind === 'zone'
                ? `1px solid ${item.colorHex}80`
                : '1px solid rgba(100, 116, 139, 0.55)';
            node.style.boxShadow = '0 4px 12px rgba(0,0,0,0.35)';

            node.appendChild(dot);
            node.appendChild(textWrap);
            layer.appendChild(node);
            labelNodes.set(item.id, node);
          } else {
            const textNode = node.lastChild;
            if (textNode && textNode.textContent !== item.title) {
              textNode.textContent = item.title;
            }
          }

          node.style.opacity = item.visible ? '1' : '0';
          node.style.transform = `translate3d(${Math.round(item.x)}px, ${Math.round(item.y)}px, 0) translate(-50%, -100%)`;
        }

        for (const [id, node] of labelNodes.entries()) {
          if (!seenIds.has(id)) {
            node.remove();
            labelNodes.delete(id);
          }
        }
      };

      let rafId = 0;
      let timerId = 0;
      let disposed = false;
      let contextLost = false;

      const onContextLost = (event: Event) => {
        event.preventDefault();
        contextLost = true;
        setWebglError('The 3D graphics context was paused by the browser. Reload to restore it.');
      };
      const onContextRestored = () => {
        contextLost = false;
        setWebglError(null);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let pointerDownPos = { x: 0, y: 0 };

      const getHitRoleKey = (clientX: number, clientY: number): string | null => {
        const bounds = renderer.domElement.getBoundingClientRect();
        if (bounds.width === 0 || bounds.height === 0) return null;
        pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1;
        pointer.y = -((clientY - bounds.top) / bounds.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(deck.pickables, true);
        for (const hit of hits) {
          const key = hit.object.userData?.roleKey;
          if (typeof key === 'string') return key;
        }
        return null;
      };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
      };

      const onPointerUp = (e: PointerEvent) => {
        const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (moved > 6) return;
        const roleKey = getHitRoleKey(e.clientX, e.clientY);
        if (roleKey && onSelectRef.current) {
          onSelectRef.current(roleKey);
        }
      };

      let lastHoverCheck = 0;
      const onPointerMove = (e: PointerEvent) => {
        const now = performance.now();
        if (now - lastHoverCheck < 55) return;
        lastHoverCheck = now;
        const roleKey = getHitRoleKey(e.clientX, e.clientY);
        if (roleKey) {
          const def = WORKFORCE_ROSTER.find((r) => r.roleKey === roleKey);
          if (def) {
            const bounds = renderer.domElement.getBoundingClientRect();
            renderer.domElement.style.cursor = 'pointer';
            setHoveredLabel({
              name: def.name,
              department: def.department,
              x: e.clientX - bounds.left,
              y: e.clientY - bounds.top,
            });
            return;
          }
        }
        renderer.domElement.style.cursor = 'grab';
        setHoveredLabel(null);
      };

      const onPointerLeave = () => {
        setHoveredLabel(null);
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerleave', onPointerLeave);

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          viewW = Math.max(320, Math.floor(entry.contentRect.width));
          viewH = Math.max(280, Math.floor(entry.contentRect.height));
          camera.aspect = viewW / viewH;
          camera.updateProjectionMatrix();
          renderer.setSize(viewW, viewH, false);
        }
      });
      resizeObserver.observe(container);

      let elapsedSim = 0;
      let lastTime = performance.now();

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext();
        const canFence =
          renderer.capabilities.isWebGL2 &&
          typeof (gl as WebGL2RenderingContext).fenceSync === 'function' &&
          typeof (gl as WebGL2RenderingContext).getSyncParameter === 'function' &&
          typeof (gl as WebGL2RenderingContext).deleteSync === 'function';

        if (!canFence) {
          timerId = window.setTimeout(cb, 80);
          return;
        }

        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        if (!sync) {
          timerId = window.setTimeout(cb, 80);
          return;
        }

        let polls = 0;
        const poll = () => {
          if (disposed) {
            gl2.deleteSync(sync);
            return;
          }
          polls += 1;
          const state = gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (state === gl2.UNSIGNALED && polls < 60) {
            timerId = window.setTimeout(poll, 5);
          } else {
            gl2.deleteSync(sync);
            timerId = window.setTimeout(cb, 80);
          }
        };
        timerId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;
        if (contextLost) {
          timerId = window.setTimeout(tick, 250);
          return;
        }

        const now = performance.now();
        const rawDelta = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        try {
          if (motionRef.current) {
            elapsedSim += rawDelta;
            deck.update(elapsedSim, rawDelta, (ev) => onArriveRef.current?.(ev));
          }

          if (cameraGoalRef.current) {
            const alpha = 1 - Math.exp(-rawDelta * 4.5);
            camera.position.lerp(cameraGoalRef.current.pos, alpha);
            controls.target.lerp(cameraGoalRef.current.target, alpha);
            if (camera.position.distanceTo(cameraGoalRef.current.pos) < 0.08) {
              cameraGoalRef.current = null;
            }
          }

          controls.update();
          renderer.render(deck.scene, camera);

          if (showLabelsRef.current) {
            syncProjectedLabels(deck.projectLabels(camera, viewW, viewH));
          }
        } catch (err) {
          disposed = true;
          setWebglError(
            err instanceof Error
              ? `3D rendering stopped: ${err.message}`
              : '3D rendering stopped unexpectedly.'
          );
          return;
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      try {
        deck.update(0.8, 0.016);
        tick();
      } catch (err) {
        setWebglError(
          err instanceof Error
            ? `Could not render the first 3D frame: ${err.message}`
            : 'Could not render the first 3D frame.'
        );
      }

      cleanupScene = () => {
        disposed = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
        labelNodes.forEach((node) => node.remove());
        labelNodes.clear();
        deck.dispose();
        renderer.dispose();
        handleRef.current = null;
      };
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(bootRaf);
      cleanupScene?.();
    };
    // Intentionally mount scene once; active/selected/runner/camera updates flow through refs & effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-xl border border-slate-700 bg-[#070d18]',
        className
      )}
    >
      {webglError ? (
        <div className="flex h-full min-h-[280px] items-center justify-center p-6 text-center text-sm text-slate-300">
          {webglError}
        </div>
      ) : (
        <div ref={containerRef} className="absolute inset-0" />
      )}

      {/* Zero-overhead 3D-projected zone & walking worker labels */}
      <div
        ref={labelLayerRef}
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      />

      {hoveredLabel ? (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-700 bg-slate-950/95 px-2.5 py-1.5 text-xs shadow-xl"
          style={{
            left: hoveredLabel.x,
            top: Math.max(40, hoveredLabel.y - 12),
          }}
        >
          <p className="font-semibold text-white whitespace-nowrap">{hoveredLabel.name}</p>
          <p className="text-[11px] text-slate-400 whitespace-nowrap">{hoveredLabel.department}</p>
        </div>
      ) : null}

      {children}
    </div>
  );
}

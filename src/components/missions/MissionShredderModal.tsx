import * as React from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Compass, RotateCcw, Scissors, X } from 'lucide-react';
import type { MissionShredEvent } from '../../packages/domains/missionAbort.ts';
import { createAgentFigure } from '../command-deck/HoloHeadquarters3D.tsx';
import {
  createMissionPaperTexture,
  createShredderAssembly,
} from '../command-deck/shredderProp.ts';
import { Button } from '../../packages/ui/components.tsx';

export interface MissionShredderModalProps {
  event: MissionShredEvent;
  onClose: () => void;
  onOpenDeck: (deptId: string) => void;
}

const SHRED_DURATION_MS = 4600;

export function MissionShredderModal({
  event,
  onClose,
  onOpenDeck,
}: MissionShredderModalProps) {
  const mountRef = React.useRef<HTMLDivElement | null>(null);
  const startTimeRef = React.useRef<number>(Date.now());
  const [phase, setPhase] = React.useState<'feeding' | 'shredding' | 'done'>('feeding');
  const [pct, setPct] = React.useState(0);

  const handleReplay = () => {
    startTimeRef.current = Date.now();
    setPhase('feeding');
    setPct(0);
  };

  React.useEffect(() => {
    startTimeRef.current = Date.now();
    setPhase('feeding');
    setPct(0);
  }, [event.eventId]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  React.useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 340;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1628);
    scene.fog = new THREE.FogExp2(0x0b1628, 0.085);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(1.55, 2.05, 4.15);
    camera.lookAt(0.05, 0.92, 0.05);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Studio warm/cool contrast lighting
    const hemi = new THREE.HemisphereLight(0xb8dcff, 0x162235, 1.0);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dd, 2.1);
    key.position.set(3.2, 5.2, 3.8);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -3;
    key.shadow.camera.right = 3;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const rim = new THREE.PointLight(new THREE.Color(event.accentHex), 9, 10, 1.5);
    rim.position.set(-2.2, 2.4, -1.2);
    scene.add(rim);

    // Grounded office studio platform disc
    const floorGeo = new THREE.CircleGeometry(3.4, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x122238,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const ringGeo = new THREE.RingGeometry(1.7, 1.78, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(event.accentHex),
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    scene.add(ring);

    // Soft contact shadow directly under worker & shredder
    const shadowGeo = new THREE.CircleGeometry(1.35, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x02060e,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0.05, 0.01, 0);
    scene.add(shadowDisc);

    // Department worker standing behind/beside the shredder
    const worker = createAgentFigure(
      event.accentHex,
      0,
      event.deptId.charCodeAt(0)
    );
    worker.position.set(-0.48, 0.01, -0.32);
    worker.rotation.y = 0.68;
    const parts = worker.userData.parts as
      | {
          torso: THREE.Mesh;
          headGroup: THREE.Group;
          lUpper: THREE.Mesh;
          lFore: THREE.Mesh;
          lHand: THREE.Mesh;
          rUpper: THREE.Mesh;
          rFore: THREE.Mesh;
          rHand: THREE.Mesh;
          tablet: THREE.Mesh;
        }
      | undefined;
    if (parts) {
      parts.tablet.visible = false;
    }
    scene.add(worker);

    // Office paper shredder right in front of the worker
    const shredder = createShredderAssembly(event.accentHex, {
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
    });
    shredder.group.position.set(0.42, 0.01, 0.25);
    shredder.group.rotation.y = -0.26;
    shredder.setPaperTexture(
      createMissionPaperTexture(
        event.missionTitle,
        event.departmentName,
        event.accentHex
      )
    );
    scene.add(shredder.group);

    // Stray confetti specks on floor around shredder that pop in during shredding
    const strayGeo = new THREE.BoxGeometry(0.06, 0.006, 0.024);
    const strayMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9 });
    const strays: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(strayGeo, strayMat);
      const a = (i / 14) * Math.PI * 2;
      const d = 0.48 + ((i * 23) % 100) / 100 * 0.45;
      m.position.set(0.42 + Math.cos(a) * d, 0.016, 0.25 + Math.sin(a) * d);
      m.rotation.y = i * 1.1;
      m.visible = false;
      scene.add(m);
      strays.push(m);
    }

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let frameId = 0;
    let timeoutId = 0;
    let lastUiPct = -1;
    let lastPhase: 'feeding' | 'shredding' | 'done' = 'feeding';
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const elapsedMs = Date.now() - startTimeRef.current;
      const elapsed = elapsedMs / 1000;
      const progress = Math.min(1, elapsedMs / SHRED_DURATION_MS);

      shredder.update(progress, elapsed, true);

      // Animate human worker feeding sheet downward into shredder, then triumphant shrug/nod
      if (parts) {
        if (progress < 0.18) {
          // Leaning in, holding sheet above feed throat
          const raise = progress / 0.18;
          worker.position.y = 0.01 + Math.sin(elapsed * 4) * 0.012;
          parts.torso.rotation.x = 0.08 + raise * 0.12;
          parts.headGroup.rotation.x = 0.12 + raise * 0.12;
          parts.lUpper.rotation.x = -0.78 - raise * 0.25;
          parts.rUpper.rotation.x = -0.78 - raise * 0.25;
          parts.lFore.rotation.x = -1.15;
          parts.rFore.rotation.x = -1.15;
          parts.lHand.position.set(-0.08, 1.15 + (1 - raise) * 0.08, 0.36);
          parts.rHand.position.set(0.14, 1.15 + (1 - raise) * 0.08, 0.36);
        } else if (progress < 0.88) {
          // Energetic feeding & watching the paper get chewed into confetti
          const buzz = Math.sin(elapsed * 20) * 0.018;
          worker.position.y = 0.01 + Math.abs(Math.sin(elapsed * 6.5)) * 0.028;
          parts.torso.rotation.x = 0.2 + Math.sin(elapsed * 5.2) * 0.03;
          parts.headGroup.rotation.x = 0.28 + Math.sin(elapsed * 6) * 0.05;
          parts.headGroup.rotation.y = Math.sin(elapsed * 3.5) * 0.12;
          parts.lUpper.rotation.x = -0.68 + buzz;
          parts.rUpper.rotation.x = -0.68 - buzz;
          parts.lFore.rotation.x = -1.2 + Math.sin(elapsed * 9) * 0.12;
          parts.rFore.rotation.x = -1.2 - Math.sin(elapsed * 9) * 0.12;
          parts.lHand.position.set(-0.08, 1.04 + buzz, 0.38);
          parts.rHand.position.set(0.14, 1.04 - buzz, 0.38);
        } else {
          // Job done! Worker relaxes and nods satisfied
          const settle = Math.min(1, (progress - 0.88) / 0.12);
          worker.position.y = 0.01 + Math.sin(elapsed * 2.2) * 0.015;
          parts.torso.rotation.x = 0.2 * (1 - settle);
          parts.headGroup.rotation.x = 0.15 * (1 - settle) + Math.sin(elapsed * 3.2) * 0.06;
          parts.headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.2;
          parts.lUpper.rotation.x = -0.68 * (1 - settle) - 0.18 * settle;
          parts.rUpper.rotation.x = -0.68 * (1 - settle) - 0.18 * settle;
          parts.lHand.position.set(-0.14, 0.99, 0.3);
          parts.rHand.position.set(0.14, 0.98, 0.27);
        }
      }

      strays.forEach((m, idx) => {
        m.visible = progress > 0.32 + idx * 0.032;
      });

      // Gentle cinematic camera breathing
      camera.position.x = 1.55 + Math.sin(elapsed * 0.45) * 0.18;
      camera.position.y = 2.02 + Math.sin(elapsed * 0.35) * 0.05;
      camera.lookAt(0.05, 0.92, 0.05);

      renderer.render(scene, camera);

      const nextPct = Math.round(progress * 100);
      if (nextPct !== lastUiPct) {
        lastUiPct = nextPct;
        setPct(nextPct);
      }
      const nextPhase: 'feeding' | 'shredding' | 'done' =
        progress < 0.18 ? 'feeding' : progress < 0.88 ? 'shredding' : 'done';
      if (nextPhase !== lastPhase) {
        lastPhase = nextPhase;
        setPhase(nextPhase);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      ro.disconnect();
      shredder.dispose();
      const disposedSet = new Set<{ dispose: () => void }>();
      const safeDispose = (obj: { dispose?: () => void } | null | undefined) => {
        if (obj && typeof obj.dispose === 'function' && !disposedSet.has(obj as { dispose: () => void })) {
          disposedSet.add(obj as { dispose: () => void });
          obj.dispose();
        }
      };
      scene.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
          safeDispose(child.geometry);
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => safeDispose(m));
        }
      });
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [event]);

  const itemLabel = event.itemLabel || 'Mission';
  const statusText =
    phase === 'feeding'
      ? `${event.workerName} is feeding the work into the shredder...`
      : phase === 'shredding'
        ? `Shredding "${event.missionTitle}"...`
        : `${itemLabel} shredded and permanently deleted.`;

  const summaryParts: string[] = [];
  if (event.deletedProjects > 0) {
    summaryParts.push(`${event.deletedProjects} project${event.deletedProjects === 1 ? '' : 's'}`);
  }
  if (event.deletedTasks > 0) {
    summaryParts.push(`${event.deletedTasks} task${event.deletedTasks === 1 ? '' : 's'}`);
  }
  if ((event.deletedApprovals ?? 0) > 0) {
    summaryParts.push(
      `${event.deletedApprovals} approval${event.deletedApprovals === 1 ? '' : 's'}`
    );
  }
  if ((event.deletedVideos ?? 0) > 0) {
    summaryParts.push(`${event.deletedVideos} video${event.deletedVideos === 1 ? '' : 's'}`);
  }
  if (event.deletedRuns > 0) {
    summaryParts.push(`${event.deletedRuns} run${event.deletedRuns === 1 ? '' : 's'}`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/86 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shredder-modal-title"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        {/* Top department accent bar */}
        <div
          className="h-1.5 w-full"
          style={{
            background: `linear-gradient(90deg, ${event.accentHex} 0%, #ef4444 100%)`,
          }}
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={event.avatarUrl}
              alt={event.workerName}
              className="h-9 w-9 shrink-0 rounded-full border border-slate-700 object-cover"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Scissors className="h-3.5 w-3.5 text-red-400 shrink-0" />
                <h3
                  id="shredder-modal-title"
                  className="font-display text-sm font-semibold text-white truncate"
                >
                  {event.departmentName} — {itemLabel} Shredder
                </h3>
              </div>
              <p className="text-xs text-slate-400 truncate">{statusText}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close shredder view"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Dedicated isolated 3D WebGL stage (no backdrop-filter over canvas) */}
        <div className="relative h-[300px] sm:h-[360px] w-full bg-[#0b1628]">
          <div ref={mountRef} className="h-full w-full" />

          {/* Clean solid speech caption from the worker */}
          <div className="pointer-events-none absolute left-4 top-4 max-w-[260px] rounded-xl border border-slate-300/35 bg-white px-3 py-1.5 text-[11px] font-medium leading-snug text-slate-900 shadow-lg">
            {event.quip}
          </div>

          {/* Progress counter */}
          <div className="pointer-events-none absolute right-4 bottom-4 rounded-lg border border-slate-700 bg-slate-950/92 px-2.5 py-1 font-mono text-[11px] text-slate-200 tabular-nums">
            {pct}%
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col gap-3 border-t border-slate-800 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-400">
            {summaryParts.length > 0 ? (
              <>
                Shredded &amp; removed{' '}
                <span className="font-mono text-slate-200">{summaryParts.join(', ')}</span>.
              </>
            ) : (
              'Work shredded and permanently deleted.'
            )}
          </p>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <Button type="button" variant="outline" size="sm" onClick={handleReplay}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Replay</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenDeck(event.deptId)}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Watch on 3D Deck</span>
            </Button>
            <Button type="button" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

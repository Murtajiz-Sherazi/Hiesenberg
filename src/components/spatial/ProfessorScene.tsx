"use client";
import type {
  BufferGeometry,
  Material,
  Group,
  Mesh,
  WebGLRenderTarget,
} from "three";
import { useEffect, useRef, useState } from "react";
import { useSpatialMotion } from "./SpatialShell";
export type ProfessorState =
  | "standby"
  | "online"
  | "thinking"
  | "executing"
  | "approval"
  | "quota"
  | "unavailable"
  | "offline";
const labels: Record<ProfessorState, string> = {
  offline: "You are offline · saved workspace remains visible",
  standby: "Ready when you are",
  online: "Connected · request complete",
  thinking: "Thinking through your request",
  executing: "Executing your authorized change",
  approval: "Waiting for your authorization",
  quota: "Provider quota reached",
  unavailable: "Connection interrupted · open Professor to retry",
};
function OrbitalFallback() {
  return (
    <svg viewBox="0 0 600 520" className="orbital-fallback" aria-hidden="true">
      <defs>
        <radialGradient id="orb-core">
          <stop stopColor="#a5b9c2" />
          <stop offset=".45" stopColor="#425c6b" />
          <stop offset="1" stopColor="#17222c" />
        </radialGradient>
        <linearGradient id="orb-metal">
          <stop stopColor="#6d5140" />
          <stop offset=".45" stopColor="#e0c49a" />
          <stop offset="1" stopColor="#876547" />
        </linearGradient>
      </defs>
      <ellipse
        cx="300"
        cy="450"
        rx="170"
        ry="18"
        fill="#332a29"
        opacity=".12"
      />
      <g fill="none" stroke="url(#orb-metal)" strokeWidth="9">
        <ellipse
          cx="300"
          cy="250"
          rx="210"
          ry="80"
          transform="rotate(-32 300 250)"
        />
        <ellipse
          cx="300"
          cy="250"
          rx="210"
          ry="80"
          transform="rotate(40 300 250)"
        />
        <ellipse
          cx="300"
          cy="250"
          rx="185"
          ry="80"
          transform="rotate(90 300 250)"
        />
      </g>
      <circle cx="300" cy="250" r="67" fill="url(#orb-core)" />
      <circle cx="131" cy="355" r="17" fill="#dfc28b" />
      <circle cx="464" cy="366" r="13" fill="#354956" />
    </svg>
  );
}
export function ProfessorScene({ state }: { state: ProfessorState }) {
  const { mode, setMode } = useSpatialMotion();
  const host = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const renderRequest = useRef<() => void>(() => {});
  useEffect(() => {
    renderRequest.current();
  }, [state]);
  const [visible, setVisible] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useEffect(() => renderRequest.current(), [paused]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "120px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const candidate = host.current;
    if (mode !== "full") {
      setReady(false);
      setFallback(true);
      return;
    }
    if (!candidate || !visible) return;
    const element: HTMLDivElement = candidate;
    let disposed = false;
    let cleanup = () => {};
    async function initialize() {
      try {
        // Load the one WebGL scene only when the arrival chapter enters the viewport.
        const T = await import("three");
        if (disposed) return;
        const canvas = document.createElement("canvas");
        const gl = canvas.getContext("webgl2", {
          alpha: true,
          antialias: true,
          powerPreference: "low-power",
        });
        if (!gl) {
          setFallback(true);
          return;
        }
        const debug = gl.getExtension("WEBGL_debug_renderer_info");
        const adapter = debug
          ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
          : "";
        const economy =
          mode !== "full" ||
          navigator.hardwareConcurrency <= 4 ||
          /swiftshader|llvmpipe|software|microsoft basic/i.test(adapter);
        element.dataset.quality = economy ? "economy" : "studio";
        const renderer = new T.WebGLRenderer({
          canvas,
          context: gl,
          alpha: true,
          antialias: true,
          powerPreference: "low-power",
        });
        renderer.setPixelRatio(
          Math.min(
            devicePixelRatio,
            economy ? 1 : innerWidth < 760 ? 1.25 : 1.75,
          ),
        );
        renderer.setClearColor(0x000000, 0);
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.5;
        canvas.setAttribute("aria-hidden", "true");
        element.appendChild(canvas);
        cleanup = () => {
          renderer.dispose();
          renderer.forceContextLoss();
          canvas.remove();
        };
        let environment: WebGLRenderTarget | undefined;
        // Studio reflections are reserved for capable hardware; software GPUs
        // use direct lighting to keep initial shader compilation responsive.
        if (!economy) {
          const { RoomEnvironment } = await import(
            "three/addons/environments/RoomEnvironment.js"
          );
          if (disposed) return;
          const studio = new RoomEnvironment();
          const pmrem = new T.PMREMGenerator(renderer);
          environment = pmrem.fromScene(studio, 0.04);
          studio.dispose();
          pmrem.dispose();
        }
        const scene = new T.Scene();
        scene.environment = environment?.texture || null;
        const camera = new T.PerspectiveCamera(34, 1, 0.1, 100);
        camera.position.set(0, 0.5, 9.8);
        camera.lookAt(0, 0, 0);
        scene.add(new T.HemisphereLight(0xffedd9, 0x243240, economy ? 1.2 : 3));
        const key = new T.DirectionalLight(0xffedd5, economy ? 2 : 5);
        key.position.set(-4, 6, 5);
        scene.add(key);
        const rim = new T.DirectionalLight(0xffffff, economy ? 1.5 : 4);
        rim.position.set(4, 1, -2);
        scene.add(rim);
        const fill = new T.PointLight(0xc2b08c, economy ? 8 : 35, 20);
        fill.position.set(0, -2, 4);
        scene.add(fill);
        const material = (
          color: number,
          metalness: number,
          roughness: number,
        ) =>
          economy
            ? new T.MeshPhongMaterial({
                color,
                specular: 0x8f7457,
                shininess: 60,
              })
            : new T.MeshStandardMaterial({ color, metalness, roughness });
        const gold = material(0xb69a70, 0.86, 0.24);
        const dark = material(0x26333f, 0.72, 0.28);
        const ivory = material(0xf2e9dc, 0.35, 0.22);
        const coreMaterial = economy
          ? new T.MeshPhongMaterial({
              color: 0x354956,
              specular: 0xb9c5cc,
              shininess: 90,
            })
          : new T.MeshPhysicalMaterial({
              color: 0x354956,
              metalness: 0.65,
              roughness: 0.2,
              clearcoat: 1,
              clearcoatRoughness: 0.14,
            });
        const sculpture = new T.Group();
        scene.add(sculpture);
        sculpture.rotation.set(0.24, -0.3, -0.12);
        const core = new T.Mesh(
          new T.IcosahedronGeometry(0.67, economy ? 2 : 4),
          coreMaterial,
        );
        sculpture.add(core);
        const cage = new T.Mesh(
          new T.IcosahedronGeometry(0.74, 1),
          new T.MeshBasicMaterial({
            color: 0xc8a779,
            wireframe: true,
            transparent: true,
            opacity: 0.38,
          }),
        );
        sculpture.add(cage);
        const rings: Group[] = [];
        const electrons: Mesh[] = [];
        for (let i = 0; i < 4; i++) {
          const group = new T.Group();
          group.rotation.set(0.35 + i * 0.62, i * 0.74, i * 0.45);
          sculpture.add(group);
          rings.push(group);
          const radius = 1.36 + i * 0.25;
          group.add(
            new T.Mesh(
              new T.TorusGeometry(
                radius,
                i === 3 ? 0.018 : 0.045,
                economy ? 6 : 10,
                economy ? 64 : 128,
              ),
              i === 1 ? dark : gold,
            ),
          );
          group.add(
            new T.Mesh(
              new T.TorusGeometry(radius + 0.09, 0.009, 6, economy ? 64 : 128),
              gold,
            ),
          );
          const electron = new T.Mesh(
            new T.SphereGeometry(
              i === 0 ? 0.14 : 0.105,
              economy ? 12 : 20,
              economy ? 8 : 14,
            ),
            i % 2 ? ivory : gold,
          );
          electron.position.set(radius, 0, 0);
          group.add(electron);
          electrons.push(electron);
          for (let j = 0; j < 12; j++) {
            const mark = new T.Mesh(
              new T.BoxGeometry(0.045, 0.12, 0.025),
              gold,
            );
            const a = (j / 12) * Math.PI * 2;
            mark.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
            mark.rotation.z = a - Math.PI / 2;
            group.add(mark);
          }
        }
        const pedestal = new T.Mesh(
          new T.CylinderGeometry(1.25, 1.45, 0.1, 80),
          dark,
        );
        pedestal.position.y = -2.35;
        scene.add(pedestal);
        const base = new T.Mesh(new T.TorusGeometry(1.36, 0.015, 8, 96), gold);
        base.rotation.x = Math.PI / 2;
        base.position.y = -2.28;
        scene.add(base);
        const dustGeometry = new T.BufferGeometry();
        const points = [];
        for (let i = 0; i < 48; i++) {
          const a = i * 2.399;
          const r = 2.25 + (i % 7) * 0.13;
          points.push(
            Math.cos(a) * r,
            Math.sin(a) * r * 0.8,
            ((i % 5) - 2) * 0.3,
          );
        }
        dustGeometry.setAttribute(
          "position",
          new T.Float32BufferAttribute(points, 3),
        );
        scene.add(
          new T.Points(
            dustGeometry,
            new T.PointsMaterial({
              color: 0x96734f,
              size: 0.018,
              transparent: true,
              opacity: 0.55,
            }),
          ),
        );
        let targetX = 0.24,
          targetY = -0.3,
          dragging = false,
          lastX = 0,
          lastY = 0;
        let frame = 0,
          last = performance.now(),
          time = 0,
          frames = 0,
          totalMs = 0;
        let scroll = 0;
        const resize = () => {
          const rect = element.getBoundingClientRect();
          renderer.setSize(rect.width, rect.height);
          camera.aspect = rect.width / Math.max(1, rect.height);
          camera.updateProjectionMatrix();
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(element);
        function draw(now: number) {
          frame = 0;
          if (disposed || document.hidden) return;
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          const calm =
            mode !== "full" ||
            pausedRef.current ||
            document.documentElement.dataset.focus === "true";
          const speed =
            stateRef.current === "thinking"
              ? 1.25
              : stateRef.current === "executing"
                ? 1.8
                : stateRef.current === "unavailable" ||
                    stateRef.current === "offline"
                  ? 0
                  : 0.16;
          if (!calm) time += dt * speed;
          sculpture.rotation.x +=
            (targetX + scroll * 0.13 - sculpture.rotation.x) *
            (calm ? 1 : 0.07);
          sculpture.rotation.y +=
            (targetY - sculpture.rotation.y) * (calm ? 1 : 0.07);
          rings.forEach((ring, i) => {
            ring.rotation.z = i * 0.45 + time * (i % 2 ? -1 : 1) * 0.42;
            const a = time * (1 + i * 0.18) + i * 1.7;
            const r = 1.36 + i * 0.25;
            electrons[i].position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
          });
          core.rotation.y = time * 0.25;
          coreMaterial.emissive.set(
            stateRef.current === "approval" ? 0xb38942 : 0x354956,
          );
          coreMaterial.emissiveIntensity =
            stateRef.current === "approval"
              ? 0.24
              : stateRef.current === "thinking"
                ? 0.12
                : 0;
          const started = performance.now();
          renderer.render(scene, camera);
          totalMs += performance.now() - started;
          frames++;
          if (frames === 90 && totalMs / frames > 20) renderer.setPixelRatio(1);
          element.dataset.renderFrames = String(frames);
          element.dataset.renderMs = (totalMs / frames).toFixed(2);
          element.dataset.triangles = String(renderer.info.render.triangles);
          if (!calm) frame = requestAnimationFrame(draw);
        }
        const request = () => {
          if (!frame && !document.hidden) {
            last = performance.now();
            frame = requestAnimationFrame(draw);
          }
        };
        renderRequest.current = request;
        const pointer = (event: PointerEvent) => {
          if (mode !== "full" && !dragging) return;
          if (dragging) {
            targetY += (event.clientX - lastX) * 0.008;
            targetX += (event.clientY - lastY) * 0.005;
          } else {
            const rect = element.getBoundingClientRect();
            targetY = ((event.clientX - rect.left) / rect.width) * 0.6 - 0.6;
            targetX = ((event.clientY - rect.top) / rect.height) * 0.3 + 0.1;
          }
          lastX = event.clientX;
          lastY = event.clientY;
          request();
        };
        const down = (e: PointerEvent) => {
          if (e.pointerType !== "mouse") return;
          dragging = true;
          lastX = e.clientX;
          lastY = e.clientY;
          element.setPointerCapture(e.pointerId);
        };
        const up = () => {
          dragging = false;
        };
        const keydown = (e: KeyboardEvent) => {
          if (
            ![
              "ArrowLeft",
              "ArrowRight",
              "ArrowUp",
              "ArrowDown",
              "Home",
            ].includes(e.key)
          )
            return;
          e.preventDefault();
          if (e.key === "Home") {
            targetX = 0.24;
            targetY = -0.3;
          } else if (e.key === "ArrowLeft") targetY -= 0.25;
          else if (e.key === "ArrowRight") targetY += 0.25;
          else targetX += e.key === "ArrowUp" ? -0.2 : 0.2;
          request();
        };
        const onScroll = () => {
          scroll = Math.min(2, window.scrollY / innerHeight);
          request();
        };
        const visibility = () => {
          if (document.hidden) {
            cancelAnimationFrame(frame);
            frame = 0;
          } else request();
        };
        const focusObserver = new MutationObserver(request);
        focusObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-focus"],
        });
        const lost = (e: Event) => {
          e.preventDefault();
          cancelAnimationFrame(frame);
          setFallback(true);
          setReady(false);
        };
        canvas.addEventListener("webglcontextlost", lost);
        element.addEventListener("pointermove", pointer);
        element.addEventListener("pointerdown", down);
        element.addEventListener("pointerup", up);
        element.addEventListener("pointercancel", up);
        element.addEventListener("keydown", keydown);
        window.addEventListener("scroll", onScroll, { passive: true });
        document.addEventListener("visibilitychange", visibility);
        setReady(true);
        setFallback(false);
        request();
        cleanup = () => {
          renderRequest.current = () => {};
          cancelAnimationFrame(frame);
          observer.disconnect();
          focusObserver.disconnect();
          element.removeEventListener("pointermove", pointer);
          element.removeEventListener("pointerdown", down);
          element.removeEventListener("pointerup", up);
          element.removeEventListener("pointercancel", up);
          element.removeEventListener("keydown", keydown);
          window.removeEventListener("scroll", onScroll);
          document.removeEventListener("visibilitychange", visibility);
          canvas.removeEventListener("webglcontextlost", lost);
          const geometries = new Set<BufferGeometry>();
          const materials = new Set<Material>();
          scene.traverse((object) => {
            if (object instanceof T.Mesh || object instanceof T.Points) {
              geometries.add(object.geometry);
              if (Array.isArray(object.material))
                object.material.forEach((m) => materials.add(m));
              else materials.add(object.material);
            }
          });
          geometries.forEach((g) => g.dispose());
          materials.forEach((m) => m.dispose());
          environment?.dispose();
          renderer.dispose();
          renderer.forceContextLoss();
          canvas.remove();
        };
      } catch {
        cleanup();
        if (!disposed) {
          setFallback(true);
          setReady(false);
        }
      }
    }
    void initialize();
    return () => {
      disposed = true;
      cleanup();
    };
  }, [visible, mode]);
  return (
    <div
      className={`professor-scene ${ready && !fallback ? "scene-ready" : ""}`}
    >
      <div className="scene-coordinate">
        P / 01 <span>Intelligence in motion</span>
      </div>
      <div
        ref={host}
        className="scene-canvas"
        tabIndex={0}
        role="group"
        aria-label="Professor orbital sculpture. Drag with mouse or use arrow keys to rotate; Home resets."
        data-state={state}
      >
        {(!ready || fallback) && <OrbitalFallback />}
      </div>
      <div className="scene-caption">
        <span className={`scene-status state-${state}`} role="status">
          {labels[state]}
        </span>
        {mode === "full" && <button
          className="scene-pause"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
        >
          {paused ? "Resume sculpture" : "Pause sculpture"}
        </button>}
        {mode !== "full" && <button className="scene-pause" onClick={() => setMode("full")}>Enable animation</button>}
      </div>
      {fallback && (
        <small className="scene-fallback-note">
          {mode === "full" ? "Static sculpture · 3D rendering unavailable." : "Lightweight view · 3D is off."} All workspace controls remain available.
        </small>
      )}
    </div>
  );
}

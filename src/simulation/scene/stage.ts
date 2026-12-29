/** Renderer, camera, lights, labels and the frame loop shared by the 3D simulation scenes. */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export interface View {
  position: [number, number, number];
  target: [number, number, number];
}
export interface Label {
  el: HTMLDivElement;
  at: THREE.Vector3;
  visible: boolean;
}
export type Stage = ReturnType<typeof createStage>;

export function supports3D() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

export function createStage(host: HTMLElement, options: { home: View; reach: number; limit: number }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 768 ? 1.6 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  const canvas = renderer.domElement;
  canvas.className = "scene-canvas";
  const labelLayer = document.createElement("div");
  labelLayer.className = "scene-labels";
  host.append(canvas, labelLayer);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#dce9ec");
  scene.fog = new THREE.Fog("#dce9ec", options.reach * 2.3, options.reach * 4.6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight("#eef6fb", "#8a9a68", 1.25));
  const sun = new THREE.DirectionalLight("#fff0d6", 3);
  sun.position.set(-options.reach * 0.62, options.reach, options.reach * 0.6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(window.innerWidth < 768 ? 2048 : 4096);
  const s = options.reach;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: s * 3.4 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, options.reach * 7);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enableZoom = false; // The page scrolls with the wheel; ctrl/pinch and buttons zoom.
  controls.enablePan = false;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = 1.42;
  canvas.style.touchAction = "pan-y";

  const labels: Label[] = [];
  let goal: View | null = null;
  let width = 1;
  let height = 1;

  /** Narrow screens need to stand further back to fit the same view. */
  const fitted = (view: View, fit: boolean) => {
    const target = new THREE.Vector3(...view.target);
    const back = fit ? Math.max(1, Math.min(1.6, 1.42 / camera.aspect)) : 1;
    return { target, position: new THREE.Vector3(...view.position).sub(target).multiplyScalar(back).add(target) };
  };
  let goalFit = true;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function lookFrom(view: View, fit = false) {
    if (reduced) {
      const f = fitted(view, fit);
      camera.position.copy(f.position);
      controls.target.copy(f.target);
    } else {
      goal = view;
      goalFit = fit;
    }
  }
  function zoom(factor: number) {
    goal = null;
    const offset = camera.position.clone().sub(controls.target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, 9, options.limit));
    camera.position.copy(controls.target).add(offset);
  }
  function rotate(angle: number) {
    goal = null;
    camera.position
      .sub(controls.target)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
      .add(controls.target);
  }
  function onWheel(e: WheelEvent) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.08 : 0.92);
  }
  canvas.addEventListener("wheel", onWheel, { passive: false });
  controls.addEventListener("start", () => (goal = null));

  function addLabel(className: string, at: [number, number, number]) {
    const el = document.createElement("div");
    el.className = `scene-label ${className}`;
    labelLayer.append(el);
    const label: Label = { el, at: new THREE.Vector3(...at), visible: true };
    labels.push(label);
    return label;
  }
  function removeLabel(label: Label) {
    label.el.remove();
    labels.splice(labels.indexOf(label), 1);
  }

  let first = true;
  function resize() {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (first) {
      const f = fitted(options.home, true);
      camera.position.copy(f.position);
      controls.target.copy(f.target);
      first = false;
    }
  }
  const sizes = new ResizeObserver(resize);
  sizes.observe(host);
  resize();

  let onScreen = true;
  const seen = new IntersectionObserver(([entry]) => (onScreen = entry.isIntersecting));
  seen.observe(host);

  const frameHandlers: ((dt: number, time: number) => void)[] = [];
  const projected = new THREE.Vector3();
  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!onScreen) return;
    frameHandlers.forEach((fn) => fn(dt, now / 1000));
    if (goal) {
      const f = fitted(goal, goalFit);
      const k = 1 - Math.exp(-dt * 3.6);
      camera.position.lerp(f.position, k);
      controls.target.lerp(f.target, k);
      if (camera.position.distanceTo(f.position) < 0.05) goal = null;
    }
    controls.update();
    renderer.render(scene, camera);
    for (const label of labels) {
      projected.copy(label.at).project(camera);
      const show = label.visible && projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05;
      label.el.style.display = show ? "" : "none";
      if (show) {
        // Keep the whole label inside the frame when its place is near an edge
        const half = label.el.offsetWidth / 2 + 4;
        const x = Math.min(Math.max(((projected.x + 1) / 2) * width, half), Math.max(half, width - half));
        label.el.style.transform = `translate(-50%, -100%) translate(${x}px, ${((1 - projected.y) / 2) * height}px)`;
      }
    }
  }
  renderer.setAnimationLoop(frame);

  /** Call `pick` for taps, but not for drags. */
  function onPick(
    targets: THREE.Object3D[],
    pick: (o: THREE.Object3D | null) => void,
    hover?: (o: THREE.Object3D | null) => void,
  ) {
    const ray = new THREE.Raycaster();
    let down: [number, number] | null = null;
    const hit = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2),
        camera,
      );
      return ray.intersectObjects(targets, false)[0]?.object ?? null;
    };
    canvas.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
    canvas.addEventListener("pointerup", (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) pick(hit(e));
      down = null;
    });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || e.buttons) return;
      const o = hit(e);
      canvas.style.cursor = o ? "pointer" : "grab";
      hover?.(o);
    });
  }

  function dispose() {
    renderer.setAnimationLoop(null);
    sizes.disconnect();
    seen.disconnect();
    controls.dispose();
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
        m.map?.dispose();
        m.dispose();
      }
    });
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    labelLayer.remove();
  }

  return {
    scene,
    camera,
    controls,
    lookFrom,
    zoom,
    rotate,
    addLabel,
    removeLabel,
    onPick,
    onFrame: (fn: (dt: number, time: number) => void) => frameHandlers.push(fn),
    dispose,
  };
}

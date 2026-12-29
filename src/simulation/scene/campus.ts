/** The live campus: the MedBox, students, the collector van and the gate, driven by the simulation state. */
import * as THREE from "three";
import QRCode from "qrcode";
import { CAMPUS_BUILDINGS, SINGLE_BOX_ID, getStationFillStats } from "../data";
import type { CampusBuilding, CompartmentId, Point2D, SimulationState } from "../types";
import { academic, canteen, gateway, hostel, library } from "./buildings";
import { BOX, PLAZA, at, grounds, planting, toWorld } from "./grounds";
import {
  bake,
  bench,
  block,
  castAll,
  createMaterials,
  createStudent,
  createVan,
  cylinder,
  lamp,
  parkedCar,
  sign,
  type Materials,
  type XZ,
} from "./kit";
import type { Label, Stage, View } from "./stage";

export const CAMPUS_HOME: View = { position: [6, 46, 68], target: [1.5, 0, 1] };
export const BOX_VIEW: View = { position: [BOX[0] + 2.8, 3, BOX[1] + 11], target: [BOX[0], 1.7, BOX[1]] };

const BUILDINGS: Record<string, { make: (m: Materials) => THREE.Group; height: number }> = {
  academic: { make: academic, height: 11.2 },
  library: { make: library, height: 8.6 },
  canteen: { make: canteen, height: 5.9 },
  hostel: { make: hostel, height: 13 },
};
const CHUTES: { id: CompartmentId; x: number; label: string }[] = [
  { id: "A", x: -1.45, label: "EXPIRED" },
  { id: "B", x: 0, label: "UNUSED" },
  { id: "C", x: 1.45, label: "LOOSE" },
];
const VAN_STOP = 5.6;

/** The station: three bins with clear fronts, hinged lids and status lights under a solar shelter. */
function medbox(M: Materials, state: SimulationState) {
  const g = new THREE.Group();
  const station = state.stations[SINGLE_BOX_ID];
  const metal = M.plain("#3f4d47", 0.45);
  block(g, M.concrete, [5.6, 0.18, 2.5], [0, 0, 0]);
  for (const x of [-2.55, 2.55]) block(g, metal, [0.13, 3, 0.13], [x, 0.18, -0.85]);
  block(g, metal, [5.3, 0.1, 0.1], [0, 3.05, -0.85]);
  const roof = new THREE.Group();
  block(roof, M.plain("#e9ece8", 0.5), [5.9, 0.1, 2.5], [0, 0, 0]);
  for (let i = 0; i < 4; i++) block(roof, M.plain("#1f3650", 0.2), [1.32, 0.05, 2.1], [-2.07 + i * 1.38, 0.1, 0]);
  roof.position.set(0, 3.2, 0.1);
  roof.rotation.x = 0.14;
  g.add(roof);
  block(g, M.plain("#254c3c"), [5.1, 0.62, 0.08], [0, 2.4, -0.85]);
  sign(g, "MedCycle · Return medicines here", [5, 0.52], [0, 2.71, -0.8]);
  block(g, M.plain("#dfe5df", 0.5), [0.42, 0.62, 0.24], [2.55, 1.15, -0.66]);
  sign(g, "ESP32", [0.36, 0.14], [2.55, 1.58, -0.53]);
  cylinder(g, metal, [0.015, 0.015, 0.5], [2.68, 1.77, -0.66], 6);

  const chutes = CHUTES.map(({ id, x, label }) => {
    const info = station.compartments[id];
    const color = M.plain(info.color, 0.45);
    const bin = new THREE.Group();
    bin.position.set(x, 0.18, 0);
    block(bin, metal, [1.1, 0.08, 0.9], [0, 0, 0]);
    block(bin, color, [1.24, 1.42, 0.08], [0, 0.08, -0.46]);
    for (const s of [-1, 1]) block(bin, color, [0.08, 1.42, 1], [s * 0.58, 0.08, 0]);
    block(bin, color, [1.24, 0.34, 0.08], [0, 0.08, 0.46]);
    block(bin, color, [1.24, 0.36, 0.08], [0, 1.14, 0.46]);
    block(bin, M.plain("#f3f2ea"), [1.08, 1.3, 0.02], [0, 0.1, -0.4]);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.08, 0.74),
      new THREE.MeshStandardMaterial({ color: "#e8f4f4", transparent: true, opacity: 0.2, roughness: 0.05 }),
    );
    glass.position.set(0, 0.79, 0.49);
    bin.add(glass);
    sign(bin, label, [0.98, 0.21], [0, 1.36, 0.505], "#ffffff", info.color);
    // One pack appears for each pack in the bin
    const packs = Array.from({ length: info.capacity }, (_, i) => {
      const pack = new THREE.Group();
      block(pack, M.plain(["#fbfaf4", "#dbe8ee", "#f4e4cf", "#e4eedd"][i % 4]), [0.42, 0.24, 0.62], [0, 0, 0]);
      block(pack, color, [0.43, 0.07, 0.63], [0, 0.08, 0]);
      pack.position.set(i % 2 ? 0.25 : -0.25, 0.42 + Math.floor(i / 2) * 0.3, 0.06);
      pack.rotation.y = (i % 3) * 0.12 - 0.1;
      bin.add(pack);
      return pack;
    });
    const lid = new THREE.Group();
    lid.position.set(0, 1.5, -0.5);
    block(lid, color, [1.3, 0.09, 1.08], [0, 0, 0.52]);
    block(lid, metal, [0.4, 0.05, 0.08], [0, 0.09, 0.96]);
    bin.add(lid);
    const light = new THREE.MeshStandardMaterial({ color: "#53d07c", emissive: "#53d07c", emissiveIntensity: 1.6 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), light);
    led.position.set(0.5, 0.33, 0.51);
    bin.add(led);
    // The chute's real QR code
    const plate = new THREE.MeshStandardMaterial({ color: "#ffffff" });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), plate);
    plaque.position.set(-0.38, 0.27, 0.507);
    bin.add(plaque);
    const qr = document.createElement("canvas");
    void QRCode.toCanvas(qr, info.qrCode, { margin: 1, width: 192 }).then(() => {
      plate.map = new THREE.CanvasTexture(qr);
      plate.map.colorSpace = THREE.SRGBColorSpace;
      plate.needsUpdate = true;
    });
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.9, 1.3), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.9;
    hit.userData.chute = id;
    bin.add(hit);
    g.add(bin);
    return { id, lid, light, packs, hit };
  });
  castAll(g);
  return { group: g, chutes };
}

/** Blend towards an angle the short way round. */
const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

/** Where a vehicle heading for the box should stop: at the edge of the shelter, on the side it came from. */
function stopShort(p: Point2D, from: XZ): XZ {
  const [x, z] = toWorld(p);
  const [dx, dz] = [x - BOX[0], z - BOX[1]];
  const r = Math.hypot(dx, dz);
  if (r >= VAN_STOP) return [x, z];
  const angle = r > 0.4 ? Math.atan2(dz, dx) : Math.atan2(from[1] - BOX[1], from[0] - BOX[0]);
  return [BOX[0] + Math.cos(angle) * VAN_STOP, BOX[1] + Math.sin(angle) * VAN_STOP];
}

type Walker = ReturnType<typeof createStudent> & { x: number; z: number; stride: number; label: Label };

export interface CampusEvents {
  onChute?: (id: CompartmentId) => void;
  onBuilding?: (building: CampusBuilding) => void;
}

export function createCampus(stage: Stage, initial: SimulationState, events: () => CampusEvents) {
  const M = createMaterials();
  const { scene } = stage;
  const pickable: THREE.Object3D[] = [];

  const fixed = new THREE.Group();
  fixed.add(grounds(M));
  for (const b of CAMPUS_BUILDINGS) {
    const kind = BUILDINGS[b.id];
    if (!kind) {
      const arch = gateway(M);
      arch.position.set(-36, 0, 20);
      fixed.add(arch);
      stage.addLabel("place", [-36, 8.1, 20]).el.textContent = b.shortName;
      continue;
    }
    const [x, z] = toWorld(b.position);
    const building = kind.make(M);
    building.position.set(x, 0, z);
    fixed.add(building);
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(b.size.w / 10, kind.height, b.size.h / 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.set(x, kind.height / 2, z);
    hit.userData.building = b;
    scene.add(hit);
    pickable.push(hit);
    stage.addLabel("place", [x, kind.height, z]).el.textContent = b.shortName;
  }
  const lamps: XZ[] = [
    [-6.6, 5.2],
    [7.6, 5.4],
    [-6, -3],
    [7, -2.8],
    [-23, 21.8],
    [-16.4, 18],
    [8.6, 12.2],
    [-0.9, -9.7],
    [24, -5.6],
    [-18, -6],
  ];
  for (const [x, z] of lamps) lamp(fixed, M, x, z);
  const benches = [
    [-4.6, 6.4, 2.4],
    [5.6, 6.4, -2.4],
    [-4.8, -2.6, 0.8],
    [5.8, -2.6, -0.8],
    [-3.6, -13, 1.4],
    [5.6, -13, -1.4],
  ];
  for (const [x, z, angle] of benches) bench(fixed, M, x, z, angle);
  const bay = at("southMid")[1] + 6.6;
  parkedCar(fixed, M, -12.2, bay, Math.PI / 2, "#b9c4c9");
  parkedCar(fixed, M, -9.9, bay, -Math.PI / 2, "#a94a3b");
  parkedCar(fixed, M, -5.3, bay, Math.PI / 2, "#e9e6dd");
  parkedCar(fixed, M, -3, bay, Math.PI / 2, "#3d5f7d");
  parkedCar(fixed, M, -44.8, -8, Math.PI / 2, "#d8b04a");
  parkedCar(fixed, M, -41.2, 3, -Math.PI / 2, "#5f7f74");
  scene.add(bake(fixed));
  planting(scene);

  const boom = new THREE.Group();
  boom.position.set(-33.6, 1, 17.6);
  for (let i = 0; i < 6; i++)
    block(boom, M.plain(i % 2 ? "#f4f1ea" : "#c4452f"), [0.1, 0.12, 0.8], [0, 0, 0.4 + i * 0.8]);
  castAll(boom);
  scene.add(boom);

  const box = medbox(M, initial);
  box.group.position.set(BOX[0], 0.26, BOX[1]);
  scene.add(box.group);
  pickable.push(...box.chutes.map((c) => c.hit));
  const boxLabel = stage.addLabel("medbox", [BOX[0], 4.4, BOX[1]]);
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 3.9, 56),
    new THREE.MeshBasicMaterial({ color: "#c46246", transparent: true, opacity: 0 }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.set(BOX[0], 0.29, BOX[1]);
  scene.add(halo);

  const van = createVan(M);
  van.group.scale.setScalar(1.12);
  scene.add(van.group);
  const vanLabel = stage.addLabel("van", [0, 0, 0]);
  const start = stopShort(initial.collector.position, at("canteenPlaza"));
  const drive = { x: start[0], z: start[1], heading: Math.atan2(20 - 13.5, 9.5) };
  van.group.position.y = 0.19;

  // Moving dots on the road ahead of the van
  const dotShape = new THREE.CircleGeometry(0.2, 14);
  const dotPaint = new THREE.MeshBasicMaterial({ color: "#8fe0ad" });
  const dots = Array.from({ length: 48 }, () => {
    const dot = new THREE.Mesh(dotShape, dotPaint);
    dot.rotation.x = -Math.PI / 2;
    dot.visible = false;
    scene.add(dot);
    return dot;
  });

  function moveVan(state: SimulationState, dt: number, time: number) {
    const { collector } = state;
    const [tx, tz] = stopShort(collector.position, [drive.x, drive.z]);
    const k = ease(dt, 4.2);
    const [mx, mz] = [(tx - drive.x) * k, (tz - drive.z) * k];
    drive.x += mx;
    drive.z += mz;
    const step = Math.hypot(mx, mz);
    if (step > 0.004) drive.heading = turn(drive.heading, Math.atan2(-mz, mx), ease(dt, 7));
    van.group.position.x = drive.x;
    van.group.position.z = drive.z;
    van.group.rotation.y = drive.heading;
    for (const wheel of van.wheels) wheel.rotation.z -= step / 0.43;
    vanLabel.at.set(drive.x, 3.3, drive.z);
    const words: Partial<Record<typeof collector.status, string>> = {
      "en-route": "Van on the way",
      "scanning-qr": "Scanning station QR",
      collecting: "Loading the bins",
      returning: "Leaving for delivery",
    };
    vanLabel.el.textContent = words[collector.status] ?? "Collector van";
    boom.rotation.x = turn(boom.rotation.x, Math.hypot(drive.x + 33.6, drive.z - 20) < 6.5 ? -1.35 : 0, ease(dt, 3));

    let used = 0;
    if (collector.status === "en-route" || collector.status === "returning") {
      let from: XZ = [drive.x, drive.z];
      for (const point of collector.path.slice(collector.pathIndex)) {
        const to = stopShort(point, from);
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        for (let d = (time * 1.6) % 1.1; d < length && used < dots.length; d += 1.1) {
          const x = from[0] + ((to[0] - from[0]) * d) / length;
          const z = from[1] + ((to[1] - from[1]) * d) / length;
          if (Math.hypot(x - drive.x, z - drive.z) < 3) continue;
          dots[used].position.set(x, 0.28, z);
          dots[used++].visible = true;
        }
        from = to;
      }
    }
    for (; used < dots.length; used++) dots[used].visible = false;
  }

  const walkers = new Map<string, Walker>();
  function moveStudents(state: SimulationState, dt: number) {
    const live = state.students.filter((s) => s.status !== "done");
    for (const s of live) {
      const chute = CHUTES.find((c) => c.id === s.scenario.recommendedCompartment)!;
      const [ex, ez] = toWorld(s.position);
      let w = walkers.get(s.id);
      if (!w) {
        const pack = state.stations[SINGLE_BOX_ID].compartments[chute.id].color;
        const label = stage.addLabel("student", [ex, 2.6, ez]);
        w = { ...createStudent(M, s.shirtColor, s.avatarColor, pack), x: ex, z: ez, stride: 0, label };
        w.group.scale.setScalar(1.12);
        scene.add(w.group);
        walkers.set(s.id, w);
      }
      const near = s.status !== "walking" || Math.hypot(ex - BOX[0], ez - BOX[1]) < 2.6;
      let goal: XZ = near ? [BOX[0] + chute.x, BOX[1] + 1.75] : [ex, ez];
      // Go round the shelter, not through it
      if (near && w.z < BOX[1] + 1.2) goal = [BOX[0] + (w.x < BOX[0] ? -3.9 : 3.9), BOX[1] + 1.7];
      const k = ease(dt, 4.2);
      const [dx, dz] = [(goal[0] - w.x) * k, (goal[1] - w.z) * k];
      const distance = Math.hypot(dx, dz);
      const share = Math.min(1, (dt * 5.5) / Math.max(distance, 1e-6));
      w.x += dx * share;
      w.z += dz * share;
      const walking = distance * share > dt * 0.35;
      if (walking) {
        w.group.rotation.y = turn(w.group.rotation.y, Math.atan2(-dz, dx), ease(dt, 9));
        w.stride += dt * 9;
      } else if (near) w.group.rotation.y = turn(w.group.rotation.y, Math.PI / 2, ease(dt, 8));
      const swing = walking ? Math.sin(w.stride) * 0.62 : 0;
      w.limbs[0].rotation.z = swing;
      w.limbs[1].rotation.z = -swing;
      w.limbs[2].rotation.z = walking ? -swing * 0.7 : s.status === "depositing" ? 1.7 : 0.5;
      w.limbs[3].rotation.z = walking ? swing * 0.7 : 1.15;
      const pavement = Math.hypot(w.x - BOX[0], w.z - BOX[1]) < PLAZA ? 0.25 : 0.12;
      w.group.position.set(w.x, pavement + (walking ? Math.abs(Math.sin(w.stride)) * 0.05 : 0), w.z);
      w.label.at.set(w.x, 2.6, w.z);
      w.label.el.textContent =
        s.status === "scanning"
          ? "Scanning QR"
          : s.status === "depositing"
            ? `Dropping: ${chute.label.toLowerCase()}`
            : "Walking to the MedBox";
    }
    for (const [id, w] of walkers) {
      if (live.some((s) => s.id === id)) continue;
      scene.remove(w.group);
      stage.removeLabel(w.label);
      w.group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      walkers.delete(id);
    }
  }

  function updateBox(state: SimulationState, deposited: boolean, dt: number, time: number) {
    const station = state.stations[SINGLE_BOX_ID];
    const stats = getStationFillStats(station, state.thresholdPct);
    for (const c of box.chutes) {
      const bin = station.compartments[c.id];
      const dropping = state.students.some(
        (s) => s.status === "depositing" && s.scenario.recommendedCompartment === c.id,
      );
      const open = bin.lidOpen || state.activeDropChute === c.id || state.collector.status === "collecting" || dropping;
      c.lid.rotation.x += ((open ? -1.15 : 0) - c.lid.rotation.x) * ease(dt, 6);
      c.packs.forEach((p, i) => (p.visible = i < bin.fillCount));
      const full = Math.round((bin.fillCount / bin.capacity) * 100) >= state.thresholdPct;
      c.light.color.set(open ? "#ffcf4a" : full ? "#ff5a3c" : "#53d07c");
      c.light.emissive.copy(c.light.color);
    }
    boxLabel.el.textContent = `${station.id} · ${stats.totalFill}/${stats.totalCapacity} packs${stats.needsPickup ? " · pickup needed" : ""}`;
    boxLabel.el.classList.toggle("alert", stats.needsPickup);
    halo.material.color.set(deposited ? "#3f9a66" : "#c46246");
    halo.material.opacity = deposited ? 0.75 : stats.needsPickup ? 0.32 + Math.sin(time * 3.5) * 0.22 : 0;
  }

  stage.onPick(pickable, (o) => {
    if (o?.userData.chute) events().onChute?.(o.userData.chute);
    else if (o?.userData.building) events().onBuilding?.(o.userData.building);
  });

  return {
    update(state: SimulationState, deposited: boolean, dt: number, time: number) {
      moveVan(state, dt, time);
      moveStudents(state, dt);
      updateBox(state, deposited, dt, time);
    },
    van: (): XZ => [drive.x, drive.z],
  };
}

/** The delivery city: streets, blocks, the campus and the three receiving facilities. Illustrative, not a real map. */
import * as THREE from "three";
import type { SimulationState } from "../types";
import {
  bake,
  block,
  castAll,
  createMaterials,
  createVan,
  cylinder,
  dashes,
  disc,
  gableRoof,
  parkedCar,
  plantTrees,
  seeded,
  sign,
  strip,
  type Materials,
  type XZ,
} from "./kit";
import type { Stage, View } from "./stage";

export const CITY_HOME: View = { position: [0, 62, 74], target: [0, 0, 1] };
const STREETS_X = [-40, -24, -8, 8, 24, 40];
const STREETS_Z = [-24, -8, 8, 24];
const ROAD = 4.6;

interface Stop {
  at: XZ;
  color: string;
  route: XZ[];
}
/** Facilities sit in the same compass direction from campus as in the simulation data. */
export const STOPS: Record<string, Stop> = {
  "dest-recycling-expired": {
    at: [-32, 16],
    color: "#c46246",
    route: [
      [0, 4.6],
      [0, 8],
      [-24, 8],
      [-24, 16],
      [-27.4, 16],
    ],
  },
  "dest-ngo-takeback": {
    at: [32, -16],
    color: "#3f7856",
    route: [
      [0, 4.6],
      [0, 8],
      [8, 8],
      [8, -8],
      [24, -8],
      [24, -16],
      [27.4, -16],
    ],
  },
  "dest-recycling-loose": {
    at: [32, 16],
    color: "#c78c36",
    route: [
      [0, 4.6],
      [0, 8],
      [8, 8],
      [8, 24],
      [24, 24],
      [24, 16],
      [27.4, 16],
    ],
  },
};

/** Position and direction at a share of the way along a route, on the left-hand side of the road. */
function along(route: XZ[], share: number) {
  const legs = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]));
  let d = share * legs.reduce((a, b) => a + b, 0);
  let i = 0;
  while (i < legs.length - 1 && d > legs[i]) d -= legs[i++];
  const [a, b] = [route[i], route[i + 1]];
  const [ux, uz] = [(b[0] - a[0]) / legs[i], (b[1] - a[1]) / legs[i]];
  return { x: a[0] + ux * d + uz * 1.05, z: a[1] + uz * d - ux * 1.05, heading: Math.atan2(-uz, ux) };
}

function streets(g: THREE.Group, M: Materials) {
  const paint = M.plain("#f1eee2");
  strip(g, M.grass, [-190, 0], [190, 0], 320, 0);
  for (const x of STREETS_X) strip(g, M.asphalt, [x, -130], [x, 130], ROAD, 0.05);
  for (const z of STREETS_Z) strip(g, M.asphalt, [-170, z], [170, z], ROAD, 0.06);
  for (const x of STREETS_X)
    for (let i = 0; i < STREETS_Z.length - 1; i++)
      dashes(g, paint, [x, STREETS_Z[i] + 2.6], [x, STREETS_Z[i + 1] - 2.6], 0.09);
  for (const z of STREETS_Z)
    for (let i = 0; i < STREETS_X.length - 1; i++)
      dashes(g, paint, [STREETS_X[i] + 2.6, z], [STREETS_X[i + 1] - 2.6, z], 0.09);
  // Zebra crossings on every arm of every junction
  for (const x of STREETS_X)
    for (const z of STREETS_Z)
      for (let k = -3; k <= 3; k++) {
        const o = k * 0.6;
        for (const s of [-1, 1]) {
          strip(g, paint, [x + s * 2.9 - 0.45, z + o], [x + s * 2.9 + 0.45, z + o], 0.3, 0.095);
          strip(g, paint, [x + o - 0.15, z + s * 2.9], [x + o + 0.15, z + s * 2.9], 0.9, 0.096);
        }
      }
}

function campusBlock(g: THREE.Group, M: Materials) {
  block(g, M.brick, [8.4, 4.4, 2.6], [0, 0.2, -3.6]);
  for (const s of [-1, 1]) block(g, M.brick, [2.2, 4.4, 5.6], [s * 3.6, 0.2, -1.6]);
  for (const y of [0.9, 2.3, 3.6]) {
    for (let i = 0; i < 4; i++) block(g, M.glass, [0.7, 0.75, 0.08], [-1.8 + i * 1.2, y, -2.28]);
    for (const s of [-1, 1])
      for (let i = 0; i < 2; i++) block(g, M.glass, [0.6, 0.75, 0.08], [s * 3.6 - 0.45 + i * 0.9, y, 1.22]);
  }
  block(g, M.kerb, [8.8, 0.2, 3], [0, 4.6, -3.6]);
  for (const s of [-1, 1]) block(g, M.kerb, [2.5, 0.2, 5.8], [s * 3.6, 4.6, -1.6]);
  disc(g, M.lawn, 1.9, [0, 0.24, 0.4]);
  strip(g, M.asphalt, [0, 5.6], [0, 2.6], 2.6, 0.235);
  for (const s of [-1, 1]) block(g, M.stone, [0.5, 2, 0.5], [s * 1.8, 0.2, 5]);
  block(g, M.stone, [4.4, 0.5, 0.4], [0, 2.2, 5]);
  sign(g, "CAMPUS", [2.6, 0.38], [0, 2.45, 5.22]);
}

/** Treatment works: process hall, stack, storage tanks and a loading dock facing the street at -x or +x. */
function works(g: THREE.Group, M: Materials, street: 1 | -1, color: string, label: string, stack: boolean) {
  const wall = M.plain("#e6e4dc");
  strip(g, M.concrete, [-5.2, 0], [5.2, 0], 10.4, 0.23);
  block(g, wall, [6.4, 3, 7.6], [-street * 1.4, 0.2, -0.6]);
  block(g, M.plain(color, 0.6), [6.46, 0.5, 7.66], [-street * 1.4, 2.4, -0.6]);
  for (let i = 0; i < 3; i++)
    gableRoof(g, M.plain("#8d979a", 0.45), [6.6, 1, 2.6], [-street * 1.4, 3.2, -3.2 + i * 2.6]);
  for (const z of [-2.4, 0.6]) {
    block(g, M.plain("#59646a", 0.5), [0.1, 1.9, 2], [street * 1.84, 0.25, z]);
    block(g, M.plain("#f0c64a"), [0.5, 0.18, 2.1], [street * 2.05, 0.2, z]);
  }
  for (const [x, z, h] of [
    [2.4, 4.1, 2.6],
    [0.4, 4.1, 2.1],
  ]) {
    cylinder(g, M.plain("#dfe4e3", 0.35), [0.85, 0.85, h], [-street * x, 0.2, z], 24);
    cylinder(g, M.plain("#c8cfcd", 0.35), [0.1, 0.87, 0.35], [-street * x, 0.2 + h, z], 24);
  }
  if (stack) {
    cylinder(g, M.plain("#d9d5ca"), [0.34, 0.52, 7.4], [-street * 3.6, 0.2, -4.6], 20);
    for (const y of [5.4, 6.7]) cylinder(g, M.plain("#b9503a"), [0.42, 0.44, 0.5], [-street * 3.6, y, -4.6], 20);
  } else {
    for (let i = 0; i < 3; i++)
      block(g, M.plain(["#3f7856", "#4f7f9a", "#c78c36"][i]), [1.9, 1, 1.1], [street * 3.4, 0.2, 2.4 + i * 1.2]);
  }
  sign(g, label, [5, 0.6], [-street * 1.4, 1.9, 3.24], "#ffffff", color);
}

function clinic(g: THREE.Group, M: Materials, color: string) {
  strip(g, M.pavers, [-5.2, 0], [5.2, 0], 10.4, 0.23);
  block(g, M.plain("#f7f5ee"), [7, 4, 5.2], [0.8, 0.2, -1.6]);
  for (const y of [0.9, 2.8])
    for (let i = 0; i < 5; i++) block(g, M.glass, [0.85, 0.85, 0.1], [-1.8 + i * 1.3, y, 1.02]);
  block(g, M.plain(color, 0.6), [7.3, 0.22, 5.5], [0.8, 4.2, -1.6]);
  block(g, M.plain(color, 0.6), [3.2, 0.12, 1.5], [0.8, 2.15, 1.7]);
  for (const x of [-0.6, 2.2]) cylinder(g, M.plain("#e9e6dd"), [0.07, 0.07, 1.95], [x, 0.2, 2.3], 10);
  block(g, M.plain("#4d6b5a"), [1.2, 1.7, 0.12], [0.8, 0.2, 1.05]);
  sign(g, "COMMUNITY HEALTH NGO", [5, 0.5], [0.8, 3.98, 1.18], "#ffffff", color);
  disc(g, M.lawn, 1.5, [-3.6, 0.25, 3.4]);
}

function neighbourhood(g: THREE.Group, M: Materials, trees: { x: number; z: number; s: number; kind: number }[]) {
  const rnd = seeded(77);
  const walls = ["#ecd2a4", "#dba98a", "#c3d0bd", "#efe3c8", "#cf9f7d", "#b4c6d0", "#e6bfae"];
  const special = new Set(["0,0", ...Object.values(STOPS).map((s) => s.at.join())]);
  const parks = new Set(["-32,-16", "-16,16", "16,-32"]);
  for (let bx = -80; bx <= 80; bx += 16)
    for (let bz = -64; bz <= 48; bz += 16) {
      const key = `${bx},${bz}`;
      const inner = Math.abs(bx) <= 40 && Math.abs(bz) <= 24;
      block(g, M.kerb, [11.4, 0.2, 11.4], [bx, 0, bz]);
      if (special.has(key)) continue;
      block(g, parks.has(key) ? M.lawn : M.pavers, [10.8, 0.03, 10.8], [bx, 0.2, bz]);
      if (parks.has(key)) {
        if (key === "-32,-16") {
          cylinder(g, M.stone, [3.5, 3.6, 0.2], [bx, 0.15, bz], 40);
          cylinder(g, M.water, [3.2, 3.2, 0.05], [bx, 0.32, bz], 40);
        } else for (const s of [-1, 1]) strip(g, M.pavers, [bx - 5, bz - 5 * s], [bx + 5, bz + 5 * s], 1.1, 0.25);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          trees.push({ x: bx + Math.cos(a) * 4.5, z: bz + Math.sin(a) * 4.5, s: 0.65 + rnd() * 0.25, kind: i % 2 });
        }
        continue;
      }
      if (!inner && rnd() < 0.25) {
        for (let i = 0; i < 12; i++)
          trees.push({ x: bx - 4.5 + rnd() * 9, z: bz - 4.5 + rnd() * 9, s: 0.8 + rnd() * 0.4, kind: i % 2 });
        continue;
      }
      for (const qx of [-1, 1])
        for (const qz of [-1, 1]) {
          const [w, d] = [3.5 + rnd() * 0.9, 3.5 + rnd() * 0.9];
          const floors = 2 + Math.floor(rnd() * (inner ? 4 : 6));
          const h = floors * 1.1;
          const [x, z] = [bx + qx * 2.6, bz + qz * 2.6];
          block(g, M.facade(walls[Math.floor(rnd() * walls.length)]), [w, h, d], [x, 0.2, z]);
          if (floors < 4 && rnd() < 0.45) {
            gableRoof(g, M.roofTiles, [w + 0.3, 0.9, d + 0.3], [x, 0.2 + h, z]);
            continue;
          }
          block(g, M.kerb, [w + 0.16, 0.18, d + 0.16], [x, 0.2 + h, z]);
          block(g, M.concrete, [1.1, 0.7, 1], [x - 0.6, 0.38 + h, z - 0.5]);
          cylinder(g, M.plain("#2b2f31", 0.6), [0.28, 0.32, 0.6], [x + 0.9, 0.38 + h, z - 0.6], 12);
        }
    }
  for (const x of STREETS_X)
    for (let z = -20; z <= 22; z += 4)
      if (STREETS_Z.every((s) => Math.abs(z - s) > 3.4))
        for (const s of [-1, 1]) {
          const facing = Object.values(STOPS).some((o) => Math.abs(o.at[0] - x) < 9 && Math.abs(z - o.at[1]) < 3);
          if (!facing) trees.push({ x: x + s * 2.8, z, s: 0.42 + rnd() * 0.14, kind: rnd() < 0.5 ? 0 : 1 });
        }
}

/** Chevron pattern that slides towards the destination. */
function chevrons() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.globalAlpha = 0.72;
  g.fillRect(0, 0, 64, 64);
  g.globalAlpha = 1;
  g.beginPath();
  g.moveTo(14, 6);
  g.lineTo(44, 32);
  g.lineTo(14, 58);
  g.lineTo(30, 58);
  g.lineTo(60, 32);
  g.lineTo(30, 6);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCity(stage: Stage, initial: SimulationState, onSelect: (id: string) => void) {
  const M = createMaterials();
  const { scene } = stage;
  const fixed = new THREE.Group();
  const trees: { x: number; z: number; s: number; kind: number }[] = [];
  streets(fixed, M);
  neighbourhood(fixed, M, trees);
  const site = (at: XZ, build: (g: THREE.Group) => void) => {
    const g = new THREE.Group();
    g.position.set(at[0], 0, at[1]);
    build(g);
    fixed.add(g);
  };
  site([0, 0], (g) => {
    block(g, M.lawn, [10.8, 0.03, 10.8], [0, 0.2, 0]);
    campusBlock(g, M);
  });
  site(STOPS["dest-recycling-expired"].at, (g) => works(g, M, 1, "#a9543b", "TREATMENT WORKS", true));
  site(STOPS["dest-recycling-loose"].at, (g) => works(g, M, -1, "#a8752b", "RECOVERY FACILITY", false));
  site(STOPS["dest-ngo-takeback"].at, (g) => clinic(g, M, "#3f7856"));
  scene.add(bake(fixed));
  plantTrees(scene, trees);
  stage.addLabel("medbox", [0, 6.2, -2]).el.textContent = "Campus";

  const pickable: THREE.Object3D[] = [];
  const stops = Object.entries(STOPS)
    .filter(([id]) => initial.destinations[id])
    .map(([id, stop], order) => {
      const map = chevrons();
      const paint = new THREE.MeshBasicMaterial({ map, color: stop.color, transparent: true, depthWrite: false });
      const ribbon = new THREE.Group();
      // Routes share the first streets, so each keeps its own lane of the road
      const lane = (order - 1) * 0.95;
      stop.route.slice(1).forEach((b, i) => {
        const a = stop.route[i];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
        const g = new THREE.PlaneGeometry(length + 0.6, 0.85);
        const uv = g.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * Math.round(length / 1.1));
        const holder = new THREE.Group();
        const mesh = new THREE.Mesh(g, paint);
        mesh.rotation.x = -Math.PI / 2;
        holder.add(mesh);
        const shift: XZ = Math.abs(ux) > 0.5 ? [0, lane] : [lane, 0];
        holder.position.set((a[0] + b[0]) / 2 + shift[0], 0.13 + order * 0.004, (a[1] + b[1]) / 2 + shift[1]);
        holder.rotation.y = Math.atan2(-uz, ux);
        ribbon.add(holder);
      });
      scene.add(ribbon);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(11, 7, 11), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(stop.at[0], 3.5, stop.at[1]);
      hit.userData.id = id;
      scene.add(hit);
      pickable.push(hit);
      const label = stage.addLabel("facility", [stop.at[0], id === "dest-recycling-expired" ? 8.6 : 6.4, stop.at[1]]);
      label.el.style.setProperty("--tone", stop.color);
      return { id, stop, map, paint, ribbon, label };
    });
  stage.onPick(pickable, (o) => o && onSelect(o.userData.id));

  // Everyday traffic
  const colours = ["#c9ced0", "#a94a3b", "#e9e6dd", "#3d5f7d", "#d8b04a", "#5f7f74"];
  const traffic = Array.from({ length: 12 }, (_, i) => {
    const alongX = i % 2 === 0;
    const street = alongX ? STREETS_Z[(i / 2) % 4] : STREETS_X[((i * 5 + 1) >> 1) % 6];
    const way = i % 4 < 2 ? 1 : -1;
    const car = parkedCar(scene, M, 0, 0, 0, colours[i % 6]);
    castAll(car);
    car.scale.setScalar(0.78);
    // Drive on the left
    if (alongX) car.position.z = street - way * 1.05;
    else car.position.x = street + way * 1.05;
    car.rotation.y = alongX ? (way > 0 ? 0 : Math.PI) : (-way * Math.PI) / 2;
    return { car, alongX, way, speed: 3.4 + (i % 3) * 0.8, offset: i * 23 };
  });

  type Delivery = ReturnType<typeof createVan> & {
    share: number;
    label: ReturnType<Stage["addLabel"]>;
    heading: number;
  };
  const vans = new Map<string, Delivery>();

  return {
    update(state: SimulationState, selected: string, shown: Set<string>, dt: number, time: number) {
      for (const s of stops) {
        const on = shown.has(s.id);
        s.ribbon.visible = s.label.visible = on;
        s.paint.opacity = s.id === selected ? 1 : 0.8;
        s.map.offset.x = -(time * 0.7) % 1;
        const dest = state.destinations[s.id];
        s.label.el.textContent = `${dest.name}${dest.itemsDelivered ? ` · ${dest.itemsDelivered} delivered` : ""}`;
        s.label.el.classList.toggle("selected", s.id === selected);
      }
      for (const t of traffic) {
        const span = t.alongX ? 120 : 96;
        const p = ((((t.offset + time * t.speed) * t.way) % span) + span) % span;
        if (t.alongX) t.car.position.x = p - span / 2;
        else t.car.position.z = p - span / 2;
      }
      const moving = state.shipments.filter((s) => s.status === "in-transit" && STOPS[s.destinationId]);
      for (const ship of moving) {
        const { route, color } = STOPS[ship.destinationId];
        let v = vans.get(ship.id);
        if (!v) {
          v = {
            ...createVan(M, color),
            share: ship.progress,
            label: stage.addLabel("van", [0, 0, 0]),
            heading: along(route, ship.progress).heading,
          };
          v.group.scale.setScalar(0.86);
          scene.add(v.group);
          vans.set(ship.id, v);
        }
        v.share += (ship.progress - v.share) * (1 - Math.exp(-dt * 4));
        const p = along(route, v.share);
        // Ease through corners instead of snapping to the next street
        const k = v.group.position.lengthSq() ? 1 - Math.exp(-dt * 8) : 1;
        v.group.position.x += (p.x - v.group.position.x) * k;
        v.group.position.z += (p.z - v.group.position.z) * k;
        v.group.position.y = 0.1;
        v.heading += Math.atan2(Math.sin(p.heading - v.heading), Math.cos(p.heading - v.heading)) * k;
        v.group.rotation.y = v.heading;
        for (const wheel of v.wheels) wheel.rotation.z -= dt * 9;
        v.label.at.set(v.group.position.x, 2.9, v.group.position.z);
        v.label.el.textContent = `${{ A: "Expired", B: "Unused", C: "Loose" }[ship.compartment]} · ${Math.round(v.share * 100)}%`;
      }
      for (const [id, v] of vans) {
        if (moving.some((s) => s.id === id)) continue;
        scene.remove(v.group);
        stage.removeLabel(v.label);
        vans.delete(id);
      }
    },
  };
}

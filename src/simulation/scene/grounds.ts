/** Campus grounds: roads, footpaths, plaza, court, pond, boundary wall and planting. */
import * as THREE from "three";
import { CAMPUS_BUILDINGS, CAMPUS_WAYPOINTS } from "../data";
import type { Point2D } from "../types";
import { block, cylinder, dashes, disc, plantTrees, seeded, strip, type Materials, type XZ } from "./kit";

/** The engine works on a 960 x 590 map; the scene uses 10 map units per world unit, centred on the quad. */
export const toWorld = (p: Point2D): XZ => [(p.x - 480) / 10, (p.y - 295) / 10];
export const at = (id: string) => toWorld(CAMPUS_WAYPOINTS[id]);
export const BOX = at("box1");
export const PLAZA = 7.6;
const POND: XZ = [1, -14.5];

/** Driveable roads. The van's shortest path to the box runs along these. */
const ROADS: [XZ, XZ][] = [
  [[-43, 20], at("gate")],
  [at("gate"), at("westJunction")],
  [at("westJunction"), at("canteenPlaza")],
  [at("westJunction"), at("southMid")],
  [at("southMid"), at("hostelWalk")],
];
const PATHS: [XZ, XZ][] = [
  [at("canteenPlaza"), BOX],
  [at("southMid"), BOX],
  [at("northAcademic"), BOX],
  [at("libraryPlaza"), BOX],
  [at("hostelWalk"), BOX],
  [at("northAcademic"), at("canteenPlaza")],
  [at("northAcademic"), at("libraryPlaza")],
  [[-20, -9], at("northAcademic")],
  [[19.4, -9], at("libraryPlaza")],
  [at("libraryPlaza"), [31, -7.4]],
  [
    [1, -7.3],
    [1, -11.4],
  ],
];

export function grounds(M: Materials) {
  const g = new THREE.Group();
  const paint = M.plain("#f1eee2");
  strip(g, M.grass, [-150, 0], [150, 0], 260, 0);
  // Public road outside the gate
  strip(g, M.kerb, [-43, -120], [-43, 120], 11, 0.03);
  strip(g, M.asphalt, [-43, -120], [-43, 120], 7.4, 0.06);
  dashes(g, paint, [-43, -90], [-43, 90], 0.09, 1.8, 1.8, 0.16);

  // Paved footpaths with a stone edge
  const corners = [at("northAcademic"), at("libraryPlaza")];
  for (const [a, b] of PATHS) strip(g, M.kerb, a, b, 2.7, 0.05);
  for (const [x, z] of corners) disc(g, M.kerb, 1.9, [x, 0.052, z]);
  for (const [a, b] of PATHS) strip(g, M.pavers, a, b, 2.3, 0.08);
  for (const [x, z] of corners) disc(g, M.pavers, 1.7, [x, 0.083, z]);

  // Roads: pavement, white kerb line, asphalt
  const joints = ["gate", "westJunction", "canteenPlaza", "southMid", "hostelWalk"].map(at);
  const layer = (mat: THREE.Material, width: number, y: number) => {
    for (const [a, b] of ROADS) strip(g, mat, a, b, width, y);
    joints.forEach(([x, z], i) => disc(g, mat, width / 2, [x, y + 0.002 * (i + 1), z]));
  };
  layer(M.pavers, 7, 0.1);
  layer(M.plain("#f0ede4"), 4.9, 0.13);
  layer(M.asphalt, 4.5, 0.16);
  const [hx, hz] = at("hostelWalk");
  disc(g, M.pavers, 4.2, [hx, 0.115, hz]);
  disc(g, M.asphalt, 3.2, [hx, 0.175, hz]);
  for (const [a, b] of ROADS.slice(1)) dashes(g, paint, a, b, 0.195);
  for (const [x, z] of [at("southMid"), at("canteenPlaza")])
    for (let i = -3; i <= 3; i++) strip(g, paint, [x + i * 0.6 - 0.17, z], [x + i * 0.6 + 0.17, z], 2.6, 0.2);

  // Car park
  const south = at("southMid")[1];
  strip(g, M.asphalt, [-14, south + 6.6], [-1.5, south + 6.6], 7.2, 0.115);
  strip(g, M.asphalt, [-7.7, south + 1.5], [-7.7, south + 4.5], 0.1, 0.12);
  block(g, M.asphalt, [3.6, 0.155, 3.6], [-7.7, 0, south + 2.6]);
  for (let i = 0; i <= 5; i++)
    strip(g, paint, [-13.4 + i * 2.3, south + 6.6], [-13.28 + i * 2.3, south + 6.6], 3.9, 0.14);

  // Plaza around the MedBox
  disc(g, M.kerb, PLAZA + 0.35, [BOX[0], 0.215, BOX[1]]);
  disc(g, M.pavers, PLAZA, [BOX[0], 0.235, BOX[1]]);
  disc(g, M.stone, 4.1, [BOX[0], 0.255, BOX[1]]);

  pond(g, M);
  court(g, M);
  flowerBeds(g, M);
  boundary(g, M);
  return g;
}

function pond(g: THREE.Group, M: Materials) {
  const [x, z] = POND;
  disc(g, M.lawn, 6.2, [x, 0.03, z]);
  cylinder(g, M.stone, [3.3, 3.4, 0.55], [x, 0, z], 44);
  cylinder(g, M.water, [2.9, 2.9, 0.06], [x, 0.54, z], 44);
  cylinder(g, M.stone, [0.5, 0.7, 1.1], [x, 0.4, z], 24);
  cylinder(g, M.kerb, [1.15, 0.35, 0.3], [x, 1.5, z], 28);
  cylinder(g, M.water, [1, 1, 0.05], [x, 1.78, z], 28);
  const rnd = seeded(12);
  for (let i = 0; i < 11; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.2 + rnd() * 1.4;
    disc(g, M.plain("#5f8f52"), 0.24, [x + Math.cos(a) * r, 0.62 + i * 0.001, z + Math.sin(a) * r]);
  }
}

function court(g: THREE.Group, M: Materials) {
  const [x, z] = [35, -1.2];
  const line = M.plain("#f3f1e8");
  strip(g, M.plain("#a9654a", 0.9), [x - 7.5, z], [x + 7.5, z], 9, 0.06);
  strip(g, M.plain("#57806a", 0.9), [x - 6.5, z], [x + 6.5, z], 7.4, 0.09);
  for (const s of [-3.7, 3.7]) strip(g, line, [x - 6.5, z + s], [x + 6.5, z + s], 0.1, 0.115);
  for (const s of [-6.5, 0, 6.5]) strip(g, line, [x + s - 0.05, z], [x + s + 0.05, z], 7.4, 0.115);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.15, 32), line);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.118, z);
  g.add(ring);
  for (const s of [-1, 1]) {
    cylinder(g, M.plain("#4a5552"), [0.09, 0.11, 3.1], [x + s * 7, 0, z], 10);
    block(g, M.plain("#f6f4ee"), [0.08, 1, 1.6], [x + s * 6.6, 2.5, z]);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 8, 20), M.plain("#cf5b2e"));
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(x + s * 6.25, 2.7, z);
    g.add(hoop);
  }
}

function flowerBeds(g: THREE.Group, M: Materials) {
  const rnd = seeded(33);
  const beds = [
    [-5.6, -4.9, "#d9748a"],
    [7, -4.6, "#e2b04a"],
    [-4.9, 9.9, "#c86f52"],
    [5.2, 11.4, "#b48ac0"],
  ] as const;
  for (const [x, z, petals] of beds) {
    cylinder(g, M.stone, [1.1, 1.15, 0.35], [x, 0, z], 26);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 0.92;
      const colour = M.plain(i % 3 ? petals : "#6f9a4c");
      cylinder(g, colour, [0.13, 0.07, 0.22], [x + Math.cos(a) * r, 0.33, z + Math.sin(a) * r], 6);
    }
  }
}

function boundary(g: THREE.Group, M: Materials) {
  const iron = M.plain("#56645c", 0.5);
  const run = (a: XZ, b: XZ) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const alongX = a[1] === b[1];
    const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    block(g, M.stone, alongX ? [length, 0.75, 0.3] : [0.3, 0.75, length], [mx, 0, mz]);
    block(g, iron, alongX ? [length, 0.07, 0.07] : [0.07, 0.07, length], [mx, 1.45, mz]);
    const point = (t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const posts = Math.max(1, Math.round(length / 3.4));
    for (let i = 0; i <= posts; i++) {
      const [x, z] = point(i / posts);
      block(g, M.stone, [0.46, 1.6, 0.46], [x, 0, z]);
      block(g, M.kerb, [0.58, 0.12, 0.58], [x, 1.6, z]);
    }
    for (let d = 0.4; d < length; d += 0.5) {
      const [x, z] = point(d / length);
      block(g, iron, [0.05, 0.75, 0.05], [x, 0.72, z]);
    }
  };
  run([-36, -25], [-36, 15.6]);
  run([-36, 24.4], [-36, 27]);
  run([-36, -25], [45, -25]);
  run([-36, 27], [45, 27]);
  run([45, -25], [45, 27]);
}

function distance([x, z]: XZ, a: XZ, b: XZ) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}

export function planting(parent: THREE.Object3D) {
  const rnd = seeded(2024);
  const spots: { x: number; z: number; s: number; kind: number }[] = [];
  const free = (x: number, z: number, room: number) => {
    const p: XZ = [x, z];
    if (ROADS.some(([a, b]) => distance(p, a, b) < 3.7 + room)) return false;
    if (PATHS.some(([a, b]) => distance(p, a, b) < 1.5 + room)) return false;
    if (Math.hypot(x - BOX[0], z - BOX[1]) < PLAZA + room + 0.4) return false;
    if (Math.hypot(x - POND[0], z - POND[1]) < 4.2 + room) return false;
    if (x > 26 && x < 44 && z > -7.4 && z < 4.8) return false; // court
    if (x > -15 - room && x < -0.5 + room && z > 15 && z < 26.3) return false; // car park
    if (x < -29 && x > -36 && z > 12) return false; // gate
    if (Math.abs(x + 43) < 6.2 + room || Math.abs(x + 36) < 0.7 + room || Math.abs(x - 45) < 1) return false;
    if (x > -36 && x < 46 && (Math.abs(z + 25) < 1 || Math.abs(z - 27) < 1)) return false;
    return CAMPUS_BUILDINGS.every((b) => {
      const [bx, bz] = toWorld(b.position);
      return Math.abs(x - bx) > b.size.w / 20 + 1.2 + room || Math.abs(z - bz) > b.size.h / 20 + 1.6 + room;
    });
  };
  const add = (x: number, z: number, kind: number, s: number) => {
    const shrub = kind === 3;
    const clear = spots.every((o) => Math.hypot(o.x - x, o.z - z) > (shrub || o.kind === 3 ? 1.1 : 2.6));
    if (clear && free(x, z, shrub ? 0.3 : kind === 2 ? 0.4 : 1.2)) spots.push({ x, z, s, kind });
  };
  // Palms line the drive
  for (const [a, b] of ROADS.slice(1)) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, nz] = [(-(b[1] - a[1]) / length) * 4.4, ((b[0] - a[0]) / length) * 4.4];
    const n = Math.floor(length / 6);
    for (let i = 0; i <= n; i++)
      for (const s of [-1, 1])
        add(a[0] + ((b[0] - a[0]) * i) / n + nx * s, a[1] + ((b[1] - a[1]) * i) / n + nz * s, 2, 0.72 + rnd() * 0.14);
  }
  // Shade trees and shrubs inside, a looser wood outside
  for (let i = 0; i < 900; i++) add(-34.5 + rnd() * 78, -23.5 + rnd() * 49, rnd() < 0.55 ? 0 : 1, 0.8 + rnd() * 0.45);
  for (let i = 0; i < 260; i++) add(-34 + rnd() * 77, -23 + rnd() * 48, 3, 0.7 + rnd() * 0.6);
  for (let i = 0; i < 420; i++) {
    const [x, z] = [-100 + rnd() * 200, -90 + rnd() * 130];
    if (x < -50 || x > 47 || z < -28 || z > 30) add(x, z, rnd() < 0.6 ? 0 : 1, 0.95 + rnd() * 0.6);
  }
  // Hedges behind the buildings
  for (const b of CAMPUS_BUILDINGS.filter((o) => o.id !== "entrance")) {
    const [bx, bz] = toWorld(b.position);
    for (let x = bx - b.size.w / 20 + 0.6; x < bx + b.size.w / 20; x += 1.15)
      spots.push({ x, z: bz - b.size.h / 20 - 0.9, s: 0.75, kind: 3 });
  }
  plantTrees(parent, spots);
}

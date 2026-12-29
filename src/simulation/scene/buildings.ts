/** Campus buildings, each modelled around its own centre with the entrance facing +z. */
import * as THREE from "three";
import { block, cylinder, gableRoof, sign, type Materials } from "./kit";

interface WindowRow {
  from: number;
  to: number;
  y: number;
  /** Distance of the wall from the building centre. */
  wall: number;
  count: number;
  w: number;
  h: number;
  face?: 1 | -1;
  /** Windows on an end wall (facing x) instead of a long wall (facing z). */
  side?: boolean;
  skip?: (x: number) => boolean;
}

function windows(g: THREE.Object3D, M: Materials, o: WindowRow) {
  const face = o.face ?? 1;
  const step = (o.to - o.from) / o.count;
  for (let i = 0; i < o.count; i++) {
    const p = o.from + step * (i + 0.5);
    if (o.skip?.(p)) continue;
    const put = (mat: THREE.Material, w: number, h: number, d: number, dy: number, out: number) =>
      o.side
        ? block(g, mat, [d, h, w], [o.wall + face * out, o.y + dy, p])
        : block(g, mat, [w, h, d], [p, o.y + dy, o.wall + face * out]);
    put(M.plain("#f4f1e8"), o.w + 0.2, o.h + 0.2, 0.1, -0.1, 0.02);
    put(M.glass, o.w, o.h, 0.1, 0, 0.05);
    put(M.plain("#f4f1e8"), 0.07, o.h, 0.1, 0, 0.08);
    put(M.kerb, o.w + 0.4, 0.09, 0.42, o.h + 0.16, 0.18); // sunshade
  }
}

/** Parapet, stair room, water tanks and solar panels. */
function rooftop(g: THREE.Object3D, M: Materials, w: number, d: number, y: number) {
  block(g, M.kerb, [w, 0.6, 0.22], [0, y, d / 2 - 0.11]);
  block(g, M.kerb, [w, 0.6, 0.22], [0, y, 0.11 - d / 2]);
  block(g, M.kerb, [0.22, 0.6, d], [w / 2 - 0.11, y, 0]);
  block(g, M.kerb, [0.22, 0.6, d], [0.11 - w / 2, y, 0]);
  block(g, M.concrete, [2.4, 1.9, 2.2], [-w / 2 + 2.6, y, -d / 2 + 2]);
  block(g, M.kerb, [2.8, 0.14, 2.6], [-w / 2 + 2.6, y + 1.9, -d / 2 + 2]);
  const tank = M.plain("#2b2f31", 0.6);
  for (const dx of [0, 1.5]) {
    const x = w / 2 - 3.2 + dx;
    block(g, M.concrete, [1.1, 0.35, 1.1], [x, y, -d / 2 + 1.8]);
    cylinder(g, tank, [0.46, 0.55, 1.1], [x, y + 0.35, -d / 2 + 1.8]);
    cylinder(g, tank, [0.16, 0.4, 0.2], [x, y + 1.45, -d / 2 + 1.8]);
  }
  for (let i = 0; i < 4; i++) {
    block(g, M.plain("#223a55", 0.25), [1.9, 0.07, 1.25], [-2.6 + i * 2.1, y + 0.5, 1.2]).rotation.x = 0.35;
    block(g, M.plain("#9aa1a3"), [0.08, 0.5, 0.08], [-2.6 + i * 2.1, y, 0.8]);
  }
}

function steps(g: THREE.Object3D, M: Materials, x: number, z: number, w: number) {
  for (let i = 0; i < 3; i++) block(g, M.kerb, [w, 0.15 * (3 - i), 0.4], [x, 0, z + i * 0.4]);
}

export function academic(M: Materials) {
  const g = new THREE.Group();
  const [w, d, floor] = [17.5, 7.4, 2.7];
  block(g, M.concrete, [w + 0.5, 0.35, d + 0.5], [0, 0, 0]);
  block(g, M.brick, [w, floor * 3, d], [0, 0.35, 0]);
  for (const s of [-1, 1]) block(g, M.brick, [3.6, floor * 3, 2.3], [s * 6.95, 0.35, d / 2 + 1]);
  for (let f = 0; f < 3; f++) {
    const y = 0.35 + f * floor;
    block(g, M.kerb, [w + 0.3, 0.2, d + 0.3], [0, y + floor - 0.2, 0]);
    const row = { y: y + 0.85, h: 1.25 };
    windows(g, M, { ...row, from: -5, to: 5, wall: d / 2, count: 6, w: 1, skip: (x) => Math.abs(x) < 2 });
    windows(g, M, { ...row, from: -8.4, to: 8.4, wall: -d / 2, count: 9, w: 1.1, face: -1 });
    for (const s of [-1, 1] as const) {
      block(g, M.kerb, [3.8, 0.2, 2.5], [s * 6.95, y + floor - 0.2, d / 2 + 1]);
      windows(g, M, { ...row, from: s * 6.95 - 1.5, to: s * 6.95 + 1.5, wall: d / 2 + 2.15, count: 2, w: 0.95 });
      windows(g, M, { ...row, from: -3.3, to: 3.3, wall: (s * w) / 2, count: 3, w: 1.1, face: s, side: true });
    }
    if (f) block(g, M.glass, [2.6, floor - 0.5, 0.12], [0, y + 0.15, d / 2 + 0.04]);
  }
  // Columned porch
  block(g, M.concrete, [4.8, 0.35, 2.4], [0, 0, d / 2 + 1.1]);
  for (const x of [-1.9, -0.65, 0.65, 1.9]) cylinder(g, M.kerb, [0.17, 0.2, 2.9], [x, 0.35, d / 2 + 1.9], 14);
  block(g, M.kerb, [4.9, 0.3, 2.4], [0, 3.25, d / 2 + 1.1]);
  gableRoof(g, M.roofTiles, [2.4, 1.05, 5.1], [0, 3.55, d / 2 - 0.1], true);
  block(g, M.plain("#6d4a33"), [1.9, 2.2, 0.12], [0, 0.35, d / 2 + 0.05]);
  steps(g, M, 0, d / 2 + 2.5, 4.4);
  sign(g, "ACADEMIC BLOCK", [4.4, 0.42], [0, floor * 3 - 0.35, d / 2 + 0.17], "#4d3527", "#efe7d6");
  rooftop(g, M, w, d, 0.35 + floor * 3);
  return g;
}

export function library(M: Materials) {
  const g = new THREE.Group();
  const [w, d] = [15.5, 7.6];
  const frame = M.plain("#eceae2");
  block(g, M.concrete, [w + 1.4, 0.45, d + 2.4], [0, 0, 0.4]);
  block(g, M.stone, [w, 5.8, d], [0, 0.45, 0]);
  block(g, M.glass, [9.4, 4.9, 0.3], [-1.6, 0.75, d / 2 + 0.05]);
  for (let i = 0; i <= 8; i++) block(g, frame, [0.1, 4.9, 0.4], [-6.3 + i * 1.175, 0.75, d / 2 + 0.08]);
  for (const y of [2.2, 3.7]) block(g, frame, [9.4, 0.1, 0.4], [-1.6, y, d / 2 + 0.08]);
  for (let i = 0; i < 5; i++) block(g, M.plain("#a57a52"), [0.16, 5, 0.7], [4.1 + i * 0.75, 0.6, d / 2 + 0.3]);
  for (const y of [1.3, 4]) {
    windows(g, M, { from: -7.2, to: 7.2, y, wall: -d / 2, count: 7, w: 1.2, h: 1.4, face: -1 });
    for (const s of [-1, 1] as const)
      windows(g, M, { from: -3.4, to: 3.4, y, wall: (s * w) / 2, count: 3, w: 1.3, h: 1.4, face: s, side: true });
  }
  block(g, M.plain("#5d7b66"), [w + 2, 0.35, d + 2.6], [0, 6.25, 0.4]);
  block(g, M.kerb, [w + 1.6, 0.12, d + 2.2], [0, 6.6, 0.4]);
  for (let i = 0; i < 4; i++) cylinder(g, M.kerb, [0.16, 0.16, 5.8], [-6.9 + i * 4.6, 0.45, d / 2 + 1.35], 14);
  block(g, M.glass, [5, 0.9, 2.6], [0.6, 6.72, -0.6]);
  block(g, M.kerb, [5.3, 0.12, 2.9], [0.6, 7.62, -0.6]);
  block(g, M.plain("#2f4a3c"), [1.8, 2.3, 0.2], [-1.6, 0.45, d / 2 + 0.2]);
  steps(g, M, -1.6, d / 2 + 1.75, 6);
  sign(g, "LIBRARY", [2.8, 0.5], [5.6, 5.75, d / 2 + 0.72], "#ffffff", "#5d7b66");
  return g;
}

export function canteen(M: Materials) {
  const g = new THREE.Group();
  const [w, d] = [12.6, 6];
  const timber = M.plain("#7d5a40");
  block(g, M.pavers, [w + 1, 0.22, d + 2.6], [0, 0, 1]);
  block(g, M.plain("#f3e9d2"), [w - 1, 2.8, 3.2], [0, 0.22, -1.3]);
  block(g, M.plain("#8c5a3c"), [w - 1, 0.7, 3.24], [0, 0.22, -1.3]);
  block(g, M.plain("#4c3b30"), [5.4, 1.3, 0.1], [-1.4, 1.25, 0.32]);
  block(g, M.plain("#c99a5b"), [5.8, 0.12, 0.7], [-1.4, 1.15, 0.55]);
  block(g, M.plain("#6d4a33"), [1.1, 2.1, 0.1], [4, 0.22, 0.33]);
  for (let i = 0; i < 5; i++) block(g, timber, [0.2, 2.9, 0.2], [-5.9 + i * 2.95, 0.22, 2.8]);
  gableRoof(g, M.roofTiles, [w + 0.8, 2.1, d + 1.1], [0, 3.05, 0]);
  block(g, timber, [w + 0.8, 0.16, 0.2], [0, 2.95, 2.9]);
  block(g, M.plain("#c7c9c7", 0.4), [0.5, 1.5, 0.5], [3.8, 4.1, -1.4]);
  sign(g, "CANTEEN", [2.8, 0.5], [0, 2.72, 3.03], "#fff8e6", "#a4552f");
  const tables = [
    [-4.2, "#d38a3a"],
    [0, "#4f8265"],
    [4.2, "#b95a41"],
  ] as const;
  for (const [x, umbrella] of tables) {
    cylinder(g, M.plain("#efe6d3"), [0.62, 0.62, 0.07], [x, 0.95, 4.1], 24);
    cylinder(g, M.plain("#6d6f6c"), [0.05, 0.05, 2.3], [x, 0.22, 4.1], 8);
    cylinder(g, M.plain(umbrella), [0.06, 1.35, 0.55], [x, 2.3, 4.1], 8);
    for (const a of [0.4, 2, 3.6, 5.2])
      cylinder(g, M.plain("#8c6b4d"), [0.2, 0.2, 0.45], [x + Math.cos(a), 0.22, 4.1 + Math.sin(a) * 0.95], 12);
  }
  return g;
}

export function hostel(M: Materials) {
  const g = new THREE.Group();
  const [w, d, floor] = [16, 7.6, 2.5];
  const rail = M.plain("#59675f", 0.5);
  const washing = ["#c6694f", "#5b86a4", "#e0b24e", "#f3f1ea", "#6f9a76"];
  block(g, M.concrete, [w + 0.5, 0.3, d + 0.5], [0, 0, 0]);
  block(g, M.plain("#ead9bd"), [w, floor * 4, d], [0, 0.3, 0]);
  block(g, M.brick, [2.8, floor * 4 + 1.3, d + 0.5], [0, 0.3, 0]);
  for (let f = 0; f < 4; f++) {
    const y = 0.3 + f * floor;
    block(g, M.kerb, [w + 0.12, 0.14, d + 0.12], [0, y + floor - 0.14, 0]);
    for (let i = 0; i < 6; i++) {
      const x = (i < 3 ? -1 : 1) * (2.6 + (i % 3) * 2.15);
      block(g, M.plain("#6d4a33"), [0.75, 1.75, 0.08], [x - 0.42, y + 0.05, d / 2 + 0.03]);
      block(g, M.glass, [0.8, 0.95, 0.08], [x + 0.48, y + 0.8, d / 2 + 0.03]);
      block(g, M.kerb, [1.95, 0.12, 1], [x, y - 0.02, d / 2 + 0.5]);
      if (!f) continue;
      block(g, rail, [1.95, 0.06, 0.05], [x, y + 0.85, d / 2 + 0.96]);
      for (let r = 0; r < 7; r++) block(g, rail, [0.035, 0.76, 0.035], [x - 0.93 + r * 0.31, y + 0.1, d / 2 + 0.96]);
      if ((i + f) % 3 === 0)
        for (let k = 0; k < 3; k++)
          block(g, M.plain(washing[(i + f + k) % 5]), [0.36, 0.5, 0.03], [x - 0.5 + k * 0.45, y + 0.42, d / 2 + 1.01]);
    }
    const row = { y: y + 0.8, w: 0.95, h: 1.1 };
    windows(g, M, { ...row, from: -7.6, to: 7.6, wall: -d / 2, count: 8, face: -1 });
    for (const s of [-1, 1] as const)
      windows(g, M, { ...row, from: -3.4, to: 3.4, wall: (s * w) / 2, count: 3, face: s, side: true });
    if (f) block(g, M.glass, [1.3, 1.5, 0.1], [0, y + 0.5, d / 2 + 0.27]);
  }
  block(g, M.kerb, [3.6, 0.2, 2], [0, 2.7, d / 2 + 1.1]);
  for (const x of [-1.5, 1.5]) block(g, M.kerb, [0.2, 2.4, 0.2], [x, 0.3, d / 2 + 1.9]);
  block(g, M.plain("#6d4a33"), [1.6, 2, 0.1], [0, 0.3, d / 2 + 0.28]);
  sign(g, "HOSTEL", [2.4, 0.44], [0, 3.15, d / 2 + 2.12], "#fff8e6", "#8a4f39");
  rooftop(g, M, w, d, 0.3 + floor * 4);
  return g;
}

/** Entrance arch over the drive, which runs along x, with a guard cabin beside it. */
export function gateway(M: Materials) {
  const g = new THREE.Group();
  for (const z of [-3.6, 3.6]) {
    block(g, M.stone, [1.5, 5, 1.5], [0, 0, z]);
    block(g, M.kerb, [1.8, 0.25, 1.8], [0, 5, z]);
    block(g, M.kerb, [1.8, 0.4, 1.8], [0, 0, z]);
  }
  block(g, M.stone, [1.1, 1.2, 8.8], [0, 5.25, 0]);
  gableRoof(g, M.roofTiles, [9.4, 0.8, 2.3], [0, 6.45, -4.7], true);
  for (const s of [-1, 1]) sign(g, "MEDCYCLE CAMPUS", [6, 0.75], [s * 0.57, 5.85, 0]).rotation.y = (s * Math.PI) / 2;
  block(g, M.plain("#f1e7d2"), [2.2, 2.3, 2], [2.6, 0, -4.9]);
  block(g, M.glass, [1.5, 0.95, 0.1], [2.6, 1.05, -3.88]);
  block(g, M.plain("#5d7b66"), [2.8, 0.18, 2.6], [2.6, 2.3, -4.9]);
  return g;
}

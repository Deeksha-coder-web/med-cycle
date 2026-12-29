/** Shared pieces for the 3D simulation scenes: materials, textures, props and static-mesh merging. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type XZ = readonly [number, number];

/** Repeatable random numbers, so the scenery looks the same on every visit. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, rnd: () => number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, seeded(size + 7));
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function speckle(base: string, shades: string[], count: number, dot: number) {
  return canvasTexture(256, (g, rnd) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < count; i++) {
      g.fillStyle = shades[Math.floor(rnd() * shades.length)];
      const r = dot * (0.5 + rnd());
      g.fillRect(rnd() * 256, rnd() * 256, r, r);
    }
  });
}

function brickwork(mortar: string, bricks: string[], rows: number, cols: number) {
  return canvasTexture(256, (g, rnd) => {
    g.fillStyle = mortar;
    g.fillRect(0, 0, 256, 256);
    const h = 256 / rows;
    const w = 256 / cols;
    for (let r = 0; r < rows; r++)
      for (let c = -1; c <= cols; c++) {
        g.fillStyle = bricks[Math.floor(rnd() * bricks.length)];
        g.fillRect(c * w + (r % 2 ? w / 2 : 0) + 1, r * h + 1, w - 2, h - 2);
      }
  });
}

/** `tile` is how many world units one texture repeat covers; UVs are assigned in `bake`. */
function textured(map: THREE.Texture, tile: number, roughness = 0.95, color = "#ffffff") {
  const m = new THREE.MeshStandardMaterial({ map, roughness, color });
  m.userData.tile = tile;
  return m;
}

export function createMaterials() {
  const plain = new Map<string, THREE.MeshStandardMaterial>();
  const facade = canvasTexture(256, (g, rnd) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const x = c * 64 + 14;
        const y = r * 64 + 14;
        g.fillStyle = "#cfcabf";
        g.fillRect(x - 3, y - 3, 42, 40);
        g.fillStyle = rnd() > 0.25 ? "#54707c" : "#86a0a8";
        g.fillRect(x, y, 36, 32);
        g.fillStyle = "#e9e5da";
        g.fillRect(x + 17, y, 2, 32);
        g.fillStyle = "#a9a497";
        g.fillRect(x - 5, y + 35, 46, 4);
      }
  });
  return {
    grass: textured(speckle("#8fae6d", ["#86a665", "#98b677", "#7f9f60", "#a2bd80"], 5200, 3), 7),
    lawn: textured(speckle("#9cbd74", ["#94b56c", "#a5c57e", "#8dae66"], 4200, 3), 6),
    asphalt: textured(speckle("#5d6064", ["#676a6e", "#54575b", "#72757a", "#4d5054"], 6500, 2), 5),
    pavers: textured(brickwork("#c3b8a3", ["#dccfb8", "#d5c7ae", "#e2d6c1", "#cfc0a6"], 8, 4), 2.6),
    kerb: textured(speckle("#d8d4ca", ["#cfcbc0", "#e0dcd2"], 1500, 3), 3),
    brick: textured(brickwork("#cdb9a4", ["#b0674a", "#a75f43", "#bb7253", "#9f5a40"], 16, 7), 2.2),
    stone: textured(brickwork("#c9c2b2", ["#ddd6c6", "#d4ccba", "#e4ded0"], 8, 4), 3),
    roofTiles: textured(brickwork("#8e4c33", ["#b9694a", "#ad6043", "#c27555"], 12, 8), 2.4),
    concrete: textured(speckle("#c9c7c0", ["#c1bfb8", "#d1cfc8"], 2400, 3), 5),
    glass: new THREE.MeshStandardMaterial({ color: "#5f8390", roughness: 0.12, metalness: 0.55, envMapIntensity: 1.3 }),
    water: new THREE.MeshStandardMaterial({ color: "#6fb0bd", roughness: 0.08, metalness: 0.3 }),
    facade: (color: string) => {
      const key = `facade${color}`;
      if (!plain.has(key)) plain.set(key, textured(facade, 4.4, 0.85, color));
      return plain.get(key)!;
    },
    plain: (color: string, roughness = 0.8) => {
      const key = `${color}/${roughness}`;
      if (!plain.has(key)) plain.set(key, new THREE.MeshStandardMaterial({ color, roughness }));
      return plain.get(key)!;
    },
  };
}
export type Materials = ReturnType<typeof createMaterials>;

/** A block standing on `y`. */
export function block(
  parent: THREE.Object3D,
  mat: THREE.Material,
  [w, h, d]: [number, number, number],
  [x, y, z]: [number, number, number],
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y + h / 2, z);
  parent.add(mesh);
  return mesh;
}

export function cylinder(
  parent: THREE.Object3D,
  mat: THREE.Material,
  [top, bottom, h]: [number, number, number],
  [x, y, z]: [number, number, number],
  sides = 20,
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, sides), mat);
  mesh.position.set(x, y + h / 2, z);
  parent.add(mesh);
  return mesh;
}

export function disc(parent: THREE.Object3D, mat: THREE.Material, r: number, [x, y, z]: [number, number, number]) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 40), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
}

/** Flat strip between two points, used for road surfaces and lane paint. */
export function strip(parent: THREE.Object3D, mat: THREE.Material, a: XZ, b: XZ, width: number, y: number) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const holder = new THREE.Group();
  holder.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
  holder.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(length, width), mat);
  mesh.rotation.x = -Math.PI / 2;
  holder.add(mesh);
  parent.add(holder);
}

export function dashes(
  parent: THREE.Object3D,
  mat: THREE.Material,
  a: XZ,
  b: XZ,
  y: number,
  dash = 1,
  gap = 1.1,
  w = 0.13,
) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at = (t: number): XZ => [a[0] + ((b[0] - a[0]) * t) / length, a[1] + ((b[1] - a[1]) * t) / length];
  for (let t = gap; t + dash < length - gap; t += dash + gap) strip(parent, mat, at(t), at(t + dash), w, y);
}

/** Two slopes and gable ends. The ridge runs along x from the centre, or along z from `z` when `alongZ`. */
export function gableRoof(
  parent: THREE.Object3D,
  roof: THREE.Material,
  [w, h, d]: [number, number, number],
  [x, y, z]: [number, number, number],
  alongZ = false,
) {
  const shape = new THREE.Shape();
  shape
    .moveTo(-d / 2, 0)
    .lineTo(0, h)
    .lineTo(d / 2, 0)
    .closePath();
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }), roof);
  mesh.rotation.y = alongZ ? 0 : Math.PI / 2;
  mesh.position.set(alongZ ? x : x - w / 2, y, z);
  parent.add(mesh);
}

/** Merge everything static into one mesh per material, which keeps the scene quick on phones. */
export function bake(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const source = o.geometry as THREE.BufferGeometry;
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    geometry.applyMatrix4(o.matrixWorld);
    const tile = (o.material as THREE.Material).userData.tile as number | undefined;
    if (tile) {
      const p = geometry.attributes.position;
      const n = geometry.attributes.normal;
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const up = Math.abs(n.getY(i)) > 0.75;
        const side = Math.abs(n.getX(i)) > Math.abs(n.getZ(i));
        uv[i * 2] = (up || !side ? p.getX(i) : p.getZ(i)) / tile;
        uv[i * 2 + 1] = (up ? p.getZ(i) : p.getY(i)) / tile;
      }
      geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    }
    const list = byMaterial.get(o.material as THREE.Material) ?? [];
    list.push(geometry);
    byMaterial.set(o.material as THREE.Material, list);
    source.dispose();
  });
  const out = new THREE.Group();
  for (const [material, geometries] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
    geometries.forEach((g) => g.dispose());
  }
  return out;
}

/** Leafy trees in three shapes, drawn as instances. */
export function plantTrees(parent: THREE.Object3D, spots: { x: number; z: number; s: number; kind: number }[]) {
  const rnd = seeded(91);
  const paint = (g: THREE.BufferGeometry, color: string, vary = 0) => {
    const geometry = g.index ? g.toNonIndexed() : g;
    const c = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 9) {
      const k = 1 + (rnd() - 0.5) * vary;
      for (let v = 0; v < 9; v += 3) {
        colors[i + v] = c.r * k;
        colors[i + v + 1] = c.g * k;
        colors[i + v + 2] = c.b * k;
      }
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.deleteAttribute("uv");
    geometry.computeVertexNormals();
    return geometry;
  };
  /** A rounded, slightly lumpy mass of leaves: lit from its centre outwards, darker underneath. */
  const crown = (r: number, x: number, y: number, z: number, color: string) => {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position;
    const normals = new Float32Array(p.count * 3);
    const colors = new Float32Array(p.count * 3);
    const base = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)];
      const lump = Math.sin(a * 6 + x * 9) * Math.sin(b * 7 + z * 5) + Math.sin(c * 8 + y) * Math.sin(a * 5 - b * 6);
      const k = r * (1 + 0.09 * lump);
      p.setXYZ(i, a * k, b * k * 0.86, c * k);
      const tilt = 0.35 * lump;
      const n = new THREE.Vector3(a + tilt * c, b + 0.15, c - tilt * a).normalize();
      normals.set([n.x, n.y, n.z], i * 3);
      const shade = 0.86 + 0.2 * b + 0.16 * lump;
      colors.set([base.r * shade, base.g * shade, base.b * shade], i * 3);
    }
    g.deleteAttribute("uv");
    g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g.translate(x, y, z);
  };
  const trunk = (h: number, r: number) =>
    paint(new THREE.CylinderGeometry(r * 0.65, r, h, 7).translate(0, h / 2, 0), "#7a5b42", 0.15);
  const frond = (angle: number) =>
    paint(
      new THREE.ConeGeometry(0.28, 2.3, 4)
        .scale(1, 1, 0.25)
        .translate(0, 1.1, 0)
        .rotateZ(-1.85)
        .rotateY(angle)
        .translate(0, 5, 0),
      "#6f9450",
      0.2,
    );
  const shapes = [
    [
      trunk(1.9, 0.2),
      crown(1.35, 0, 3, 0, "#6f9a4c"),
      crown(1, 0.85, 2.6, 0.35, "#5f8a42"),
      crown(0.95, -0.75, 2.7, -0.4, "#7da758"),
    ],
    [trunk(1.5, 0.17), crown(1.05, 0, 2.4, 0, "#83a552"), crown(0.8, 0.15, 3.3, 0.1, "#8fb35d")],
    [trunk(5, 0.15), ...Array.from({ length: 9 }, (_, i) => frond((i / 9) * Math.PI * 2))],
    [crown(0.5, 0, 0.32, 0, "#6d9449"), crown(0.4, 0.45, 0.28, 0.1, "#7ba255")],
  ];
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  shapes.forEach((parts, kind) => {
    const list = spots.filter((s) => s.kind === kind);
    if (!list.length) return parts.forEach((p) => p.dispose());
    const mesh = new THREE.InstancedMesh(mergeGeometries(parts), material, list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    list.forEach((s, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      m.compose(new THREE.Vector3(s.x, 0, s.z), q, new THREE.Vector3(s.s, s.s * (0.9 + rnd() * 0.25), s.s));
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
  });
}

function decal(text: string, color: string, background: string, w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = Math.round((512 * h) / w);
  const g = canvas.getContext("2d")!;
  g.fillStyle = background;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  let size = canvas.height * 0.62;
  do g.font = `700 ${size}px system-ui, sans-serif`;
  while (g.measureText(text).width > canvas.width * 0.88 && (size -= 4) > 8);
  g.fillText(text, canvas.width / 2, canvas.height / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
}

/** A painted sign facing +z. */
export function sign(
  parent: THREE.Object3D,
  text: string,
  [w, h]: [number, number],
  [x, y, z]: [number, number, number],
  color = "#ffffff",
  background = "#254c3c",
) {
  const mesh = decal(text, color, background, w, h);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** Collection van, 4.6 units long, facing +x. */
export function createVan(M: Materials, stripe = "#2f6a4c") {
  const van = new THREE.Group();
  const side = new THREE.Shape();
  side.moveTo(-2.25, 0.42).lineTo(2.2, 0.42).lineTo(2.28, 0.95).lineTo(2.1, 1.2).lineTo(1.25, 1.36).lineTo(0.68, 2.12);
  side.lineTo(-2.1, 2.16).lineTo(-2.28, 1.95).closePath();
  const shell = new THREE.ExtrudeGeometry(side, {
    depth: 1.66,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    bevelSegments: 3,
  });
  const body = new THREE.Mesh(shell.translate(0, 0, -0.83), M.plain("#f7f7f2", 0.35));
  van.add(body);
  const dark = M.plain("#26343a", 0.2);
  block(van, M.plain(stripe, 0.4), [4.5, 0.2, 1.86], [0, 0.72, 0]);
  block(van, M.plain("#3b4144"), [4.66, 0.16, 1.8], [0, 0.36, 0]);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.86), dark);
  screen.rotation.set(-Math.PI / 2 + 0.93, 0, 0);
  const tilt = new THREE.Group();
  tilt.add(screen);
  tilt.rotation.y = Math.PI / 2;
  tilt.position.set(1.05, 1.76, 0);
  screen.rotation.x = -0.64;
  van.add(tilt);
  for (const s of [1, -1]) {
    block(van, dark, [0.74, 0.46, 0.03], [0.5, 1.4, s * 0.92]);
    const label = decal("MedCycle", stripe, "#f7f7f2", 1.7, 0.42);
    label.position.set(-1.05, 1.5, s * 0.925);
    if (s < 0) label.rotation.y = Math.PI;
    van.add(label);
    block(van, M.plain("#fff3c4", 0.3), [0.08, 0.18, 0.34], [2.3, 0.86, s * 0.6]);
    block(van, M.plain("#b8402f", 0.4), [0.06, 0.4, 0.14], [-2.34, 1.05, s * 0.74]);
    block(van, dark, [0.12, 0.2, 0.14], [1.02, 1.36, s * 1.02]);
  }
  const wheels: THREE.Object3D[] = [];
  for (const x of [-1.4, 1.42])
    for (const z of [-0.82, 0.82]) {
      const wheel = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 20), M.plain("#25282a"));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 6), M.plain("#c9cdd0", 0.4));
      tyre.rotation.x = hub.rotation.x = Math.PI / 2;
      wheel.add(tyre, hub);
      wheel.position.set(x, 0.38, z);
      van.add(wheel);
      wheels.push(wheel);
    }
  castAll(van);
  return { group: van, wheels };
}

export function parkedCar(parent: THREE.Object3D, M: Materials, x: number, z: number, angle: number, color: string) {
  const car = new THREE.Group();
  const side = new THREE.Shape();
  side.moveTo(-1.75, 0.3).lineTo(1.75, 0.3).lineTo(1.78, 0.72).lineTo(0.95, 0.86).lineTo(0.45, 1.32);
  side.lineTo(-0.85, 1.34).lineTo(-1.4, 0.92).lineTo(-1.8, 0.86).closePath();
  const paint = M.plain(color, 0.35);
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(side, { depth: 1.36, bevelSize: 0.06, bevelThickness: 0.07, bevelSegments: 2 }),
    paint,
  );
  body.position.z = -0.68;
  car.add(body);
  block(car, M.plain("#2a383e", 0.2), [1.35, 0.32, 1.53], [-0.25, 0.92, 0]);
  for (const wx of [-1.1, 1.1])
    for (const wz of [-0.68, 0.68]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 14), M.plain("#25282a"));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.31, wz);
      car.add(wheel);
    }
  car.position.set(x, 0.05, z);
  car.rotation.y = angle;
  parent.add(car);
  return car;
}

/** Walking student carrying a phone and a medicine pack. Faces +x. */
export function createStudent(M: Materials, shirt: string, skin: string, pack: string) {
  const student = new THREE.Group();
  const part = (
    g: THREE.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = student,
  ) => {
    const mesh = new THREE.Mesh(g, M.plain(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
  };
  part(new THREE.CapsuleGeometry(0.2, 0.42, 4, 12), shirt, 0, 1.12, 0);
  part(new THREE.SphereGeometry(0.17, 18, 14), skin, 0, 1.68, 0);
  part(new THREE.SphereGeometry(0.185, 18, 12, 0, Math.PI * 2, 0, 1.75), "#2d2522", -0.03, 1.71, 0);
  part(new THREE.BoxGeometry(0.2, 0.46, 0.34), "#465a75", -0.25, 1.18, 0);
  const limb = (y: number, z: number, length: number, r: number, color: string) => {
    const joint = new THREE.Group();
    joint.position.set(0, y, z);
    part(new THREE.CapsuleGeometry(r, length, 3, 8), color, 0, -length / 2 - r / 2, 0, joint);
    student.add(joint);
    return joint;
  };
  const limbs = [
    limb(0.84, 0.1, 0.62, 0.085, "#37424f"),
    limb(0.84, -0.1, 0.62, 0.085, "#37424f"),
    limb(1.38, 0.26, 0.42, 0.06, shirt),
    limb(1.38, -0.26, 0.42, 0.06, shirt),
  ];
  part(new THREE.BoxGeometry(0.05, 0.2, 0.11), "#1f2a2f", 0.05, -0.55, 0, limbs[3]);
  part(new THREE.BoxGeometry(0.2, 0.15, 0.09), pack, 0.05, -0.57, 0, limbs[2]);
  castAll(student);
  return { group: student, limbs };
}

export function castAll(o: THREE.Object3D) {
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) c.castShadow = c.receiveShadow = true;
  });
}

export function lamp(parent: THREE.Object3D, M: Materials, x: number, z: number) {
  const metal = M.plain("#4a5552", 0.5);
  cylinder(parent, metal, [0.05, 0.08, 3.4], [x, 0, z], 8);
  block(parent, metal, [0.9, 0.06, 0.1], [x + 0.35, 3.36, z]);
  block(parent, M.plain("#fdf4d2", 0.4), [0.42, 0.05, 0.16], [x + 0.6, 3.31, z]);
}

export function bench(parent: THREE.Object3D, M: Materials, x: number, z: number, angle: number) {
  const seat = new THREE.Group();
  const wood = M.plain("#a8794f");
  for (const dz of [-0.17, 0, 0.17]) block(seat, wood, [1.5, 0.05, 0.13], [0, 0.44, dz]);
  for (const y of [0.62, 0.8]) block(seat, wood, [1.5, 0.12, 0.05], [0, y, -0.27]);
  for (const dx of [-0.6, 0.6]) block(seat, M.plain("#4a5552", 0.5), [0.07, 0.86, 0.5], [dx, 0, -0.03]).scale.y = 0.52;
  seat.position.set(x, 0.1, z);
  seat.rotation.y = angle;
  parent.add(seat);
}

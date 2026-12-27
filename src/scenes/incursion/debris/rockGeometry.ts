import { BufferAttribute, BufferGeometry, Vector4 } from 'three';
import { clamp, smoothstep } from '../../../utils/math';
import { createRng, type Rng } from '../../../utils/rng';

/**
 * Fractured rock built from cleavage planes rather than from a noisy sphere.
 *
 * A chunk is an intersection of half-spaces with a few wedge-shaped spalls removed. Every cut keeps
 * the solid star-shaped around the origin, so the surface along any direction is closed-form and the
 * mesh needs no marching. Each cut face then receives its own relief: some split cleanly, some tore.
 */
interface RockSpec {
  seed: number;
  /** Half-extents of the enclosing ellipsoid; sets the overall proportions. */
  axes: readonly [number, number, number];
  /** Number of cleavage planes. */
  cuts: number;
  /** Wedge-shaped ledges broken out of the hull. */
  spalls: number;
  /** Width of the broken bevel along edges. */
  chamfer: number;
  /** Share of faces that tore instead of splitting cleanly, 0..1. */
  torn: number;
  /** Strength of the bedding ledges exposed on torn faces. */
  strata: number;
}

export const ROCK_SPECS: readonly RockSpec[] = [
  { seed: 1031, axes: [1.0, 0.56, 0.66], cuts: 14, spalls: 5, chamfer: 0.03, torn: 0.5, strata: 1.0 },
  { seed: 2179, axes: [1.0, 0.4, 0.5], cuts: 12, spalls: 4, chamfer: 0.024, torn: 0.4, strata: 0.7 },
  { seed: 3313, axes: [0.9, 0.78, 0.66], cuts: 16, spalls: 6, chamfer: 0.034, torn: 0.6, strata: 1.2 },
  { seed: 4493, axes: [1.0, 0.3, 0.7], cuts: 13, spalls: 4, chamfer: 0.022, torn: 0.35, strata: 1.4 },
  { seed: 5571, axes: [1.0, 0.48, 0.36], cuts: 11, spalls: 3, chamfer: 0.026, torn: 0.45, strata: 0.8 },
  { seed: 6737, axes: [0.86, 0.68, 0.9], cuts: 17, spalls: 6, chamfer: 0.036, torn: 0.65, strata: 0.7 },
  { seed: 7877, axes: [1.0, 0.5, 0.56], cuts: 10, spalls: 5, chamfer: 0.022, torn: 0.3, strata: 1.1 },
];

/** Plane budget of the fragment shader; must cover the largest spec above. */
export const MAX_CUTS = 18;
export const MAX_SPALLS = 6;

interface Face {
  nx: number;
  ny: number;
  nz: number;
  offset: number;
  torn: boolean;
  /** In-face direction that striations run along. */
  tx: number;
  ty: number;
  tz: number;
  phase: number;
}

interface Spall {
  a: Face;
  b: Face;
}

interface Hull {
  spec: RockSpec;
  faces: Face[];
  spalls: Spall[];
  /** Every plane as (normal, offset): the faces, then the spalls in pairs. Flat for speed. */
  planes: Float64Array;
  /** Bedding direction shared by the whole chunk. */
  bed: readonly [number, number, number];
  /** Bounding radius of the uncorrected hull; meshes and planes are both divided by it. */
  extent: number;
}

type Vec = [number, number, number];

const dot = (a: readonly number[], b: readonly number[]): number =>
  a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

const normalize = (v: Vec): Vec => {
  const l = Math.max(Math.hypot(v[0], v[1], v[2]), 1e-9);
  return [v[0] / l, v[1] / l, v[2] / l];
};

const cross = (a: readonly number[], b: readonly number[]): Vec => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];

function hashLattice(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Gradient noise, roughly -1..1. */
function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  let sum = 0;
  for (let k = 0; k < 8; k++) {
    const ox = k & 1;
    const oy = (k >> 1) & 1;
    const oz = k >> 2;
    const h = hashLattice(ix + ox, iy + oy, iz + oz);
    const gx = ((h & 1023) - 511.5) / 511.5;
    const gy = (((h >>> 10) & 1023) - 511.5) / 511.5;
    const gz = (((h >>> 20) & 1023) - 511.5) / 511.5;
    sum +=
      (ox ? u : 1 - u) * (oy ? v : 1 - v) * (oz ? w : 1 - w) *
      (gx * (fx - ox) + gy * (fy - oy) + gz * (fz - oz));
  }
  return sum * 1.15;
}

function fbm3(x: number, y: number, z: number, octaves: number): number {
  let amplitude = 0.5;
  let sum = 0;
  let total = 0;
  for (let k = 0; k < octaves; k++) {
    sum += amplitude * noise3(x, y, z);
    total += amplitude;
    amplitude *= 0.5;
    // Rotating between octaves hides the lattice directions.
    const nx = 0.8 * y + 0.6 * z;
    const ny = -0.8 * x + 0.36 * y - 0.48 * z;
    const nz = -0.6 * x - 0.48 * y + 0.64 * z;
    x = nx * 2.03 + 17.17;
    y = ny * 2.03 + 3.71;
    z = nz * 2.03 + 9.43;
  }
  return sum / total;
}

function makeFace(rng: Rng, normal: Vec, offset: number, torn: boolean): Face {
  const tangent = normalize(cross(normal, rng.unitVector()));
  return {
    nx: normal[0],
    ny: normal[1],
    nz: normal[2],
    offset,
    torn,
    tx: tangent[0],
    ty: tangent[1],
    tz: tangent[2],
    phase: rng.range(0, 100),
  };
}

export function buildHull(spec: RockSpec, { directions }: UnitMesh): Hull {
  const rng = createRng(spec.seed);
  const [ax, ay, az] = spec.axes;
  const support = (n: Vec): number => Math.hypot(n[0] * ax, n[1] * ay, n[2] * az);
  const normals: Vec[] = [];
  // Poisson-style rejection: cleavage planes that nearly coincide make slivers, not faces.
  for (let guard = 0; normals.length < spec.cuts && guard < 4000; guard++) {
    const n = rng.unitVector();
    const limit = 0.7 + guard * 0.0001;
    if (normals.every((m) => dot(m, n) < limit)) normals.push(n);
  }
  const faces = normals.map((n) => makeFace(rng, n, support(n) * rng.range(0.46, 1.0), rng.next() < spec.torn));

  const spalls: Spall[] = [];
  for (let k = 0; k < spec.spalls; k++) {
    // Placed along edges between two faces, where real chunks lose material.
    const f = normals[Math.floor(rng.next() * normals.length)]!;
    const g = normals[Math.floor(rng.next() * normals.length)]!;
    const jitter = rng.unitVector();
    const out = normalize([f[0] + g[0] * 0.8 + jitter[0] * 0.5, f[1] + g[1] * 0.8 + jitter[1] * 0.5, f[2] + g[2] * 0.8 + jitter[2] * 0.5]);
    const side = normalize(cross(out, rng.unitVector()));
    const open = rng.range(0.55, 1.15);
    const a = normalize([out[0] + side[0] * open, out[1] + side[1] * open, out[2] + side[2] * open]);
    const b = normalize([out[0] - side[0] * open * 1.4, out[1] - side[1] * open * 1.4, out[2] - side[2] * open * 1.4]);
    const depth = support(out) * rng.range(0.42, 0.68);
    spalls.push({
      a: makeFace(rng, a, Math.max(0.12, dot(a, out) * depth), true),
      b: makeFace(rng, b, Math.max(0.12, dot(b, out) * depth), rng.next() < 0.5),
    });
  }
  const planes = new Float64Array([...faces, ...spalls.flatMap(({ a, b }) => [a, b])].flatMap((f) => [f.nx, f.ny, f.nz, f.offset]));
  const hull: Hull = { spec, faces, spalls, planes, bed: normalize(rng.unitVector()), extent: 1 };
  let extent = 0;
  for (let i = 0; i < directions.length; i += 3) {
    extent = Math.max(extent, hullRadius(hull, directions[i]!, directions[i + 1]!, directions[i + 2]!));
  }
  hull.extent = extent;
  return hull;
}

/** Scratch result of the last hull evaluation, reused to keep mesh building allocation free. */
const hit = { second: 0, face: null as Face | null, concave: false };

/** Signed distance bound of the chamfered hull. Fills `hit` with the dominant face. */
function hullDistance({ planes, faces, spalls, spec: { chamfer } }: Hull, x: number, y: number, z: number): number {
  let d = -10;
  let top = -10;
  let second = -10;
  let winner = 0;
  const cuts = faces.length * 4;
  for (let k = 0; k < planes.length; k += 4) {
    let value = planes[k]! * x + planes[k + 1]! * y + planes[k + 2]! * z - planes[k + 3]!;
    let plane = k;
    if (k >= cuts) {
      const other = planes[k + 4]! * x + planes[k + 5]! * y + planes[k + 6]! * z - planes[k + 7]!;
      k += 4;
      if (other <= value) {
        value = other;
        plane = k;
      }
    }
    const bevel = (d + value + chamfer) * Math.SQRT1_2;
    if (value > d) d = value;
    if (bevel > d) d = bevel;
    if (value > top) {
      second = top;
      top = value;
      winner = plane;
    } else if (value > second) {
      second = value;
    }
  }
  hit.second = top - second;
  hit.concave = winner >= cuts;
  const pair = spalls[(winner - cuts) >> 3];
  hit.face = winner < cuts ? faces[winner >> 2]! : (winner - cuts) % 8 === 0 ? pair!.a : pair!.b;
  return d;
}

/** The same distance without bevels or bookkeeping: enough to tell open sky from rock. */
function clearance({ planes, faces }: Hull, x: number, y: number, z: number): number {
  let d = -10;
  const cuts = faces.length * 4;
  for (let k = 0; k < planes.length; k += 4) {
    let value = planes[k]! * x + planes[k + 1]! * y + planes[k + 2]! * z - planes[k + 3]!;
    if (k >= cuts) {
      k += 4;
      value = Math.min(value, planes[k]! * x + planes[k + 1]! * y + planes[k + 2]! * z - planes[k + 3]!);
    }
    if (value > d) d = value;
  }
  return d;
}

/** Distance from the origin to the surface along a unit direction. */
function hullRadius(hull: Hull, dx: number, dy: number, dz: number): number {
  const { planes, faces, spec } = hull;
  const reach = (k: number): number => {
    const facing = planes[k]! * dx + planes[k + 1]! * dy + planes[k + 2]! * dz;
    return facing > 1e-6 ? planes[k + 3]! / facing : Infinity;
  };
  // Without bevels the surface is closed-form; it bounds the bevelled one from outside.
  const cuts = faces.length * 4;
  let hi = 1.6;
  for (let k = 0; k < cuts; k += 4) hi = Math.min(hi, reach(k));
  for (let k = cuts; k < planes.length; k += 8) hi = Math.min(hi, Math.max(reach(k), reach(k + 4)));
  let above = hullDistance(hull, dx * hi, dy * hi, dz * hi);
  if (above < 1e-6) return hi;
  let lo = hi - spec.chamfer * 4;
  let below = hullDistance(hull, dx * lo, dy * lo, dz * lo);
  if (below > 0) {
    lo = 0.05;
    below = hullDistance(hull, dx * lo, dy * lo, dz * lo);
  }
  // The distance is piecewise linear along the ray, so false position lands in a few steps. Halving
  // the stale end (the Illinois rule) stops it from creeping.
  for (let k = 0; k < 12; k++) {
    const m = (lo * above - hi * below) / (above - below);
    const value = hullDistance(hull, dx * m, dy * m, dz * m);
    if (Math.abs(value) < 1e-6) return m;
    if (value > 0) {
      hi = m;
      above = value;
      below *= 0.5;
    } else {
      lo = m;
      below = value;
      above *= 0.5;
    }
  }
  return (lo + hi) * 0.5;
}

/** Cell size and depth of the largest flake scars, in mesh units. Shared with the shader. */
export const FLAKES = { frequency: 2.7, depth: 0.1 } as const;

/** Bit-exact twin of hash33() in noise.glsl, so geometry and shading agree on every scar. */
const cell = { x: 0, y: 0, z: 0 };
function hashCell(ix: number, iy: number, iz: number): void {
  let x = (Math.imul(ix, 1664525) + 1013904223) | 0;
  let y = (Math.imul(iy, 1664525) + 1013904223) | 0;
  let z = (Math.imul(iz, 1664525) + 1013904223) | 0;
  x = (x + Math.imul(y, z)) | 0;
  y = (y + Math.imul(z, x)) | 0;
  z = (z + Math.imul(x, y)) | 0;
  x ^= x >>> 16;
  y ^= y >>> 16;
  z ^= z >>> 16;
  x = (x + Math.imul(y, z)) | 0;
  y = (y + Math.imul(z, x)) | 0;
  z = (z + Math.imul(x, y)) | 0;
  cell.x = (x >>> 8) / 16777216;
  cell.y = (y >>> 8) / 16777216;
  cell.z = (z >>> 8) / 16777216;
}

/** Height function behind flakes() in debris.frag.glsl. */
function flakeHeight(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  let best = 8;
  for (let k = 0; k < 27; k++) {
    const ox = (k % 3) - 1;
    const oy = (Math.floor(k / 3) % 3) - 1;
    const oz = Math.floor(k / 9) - 1;
    hashCell(ix + ox, iy + oy, iz + oz);
    const rx = ox + cell.x - (x - ix);
    const ry = oy + cell.y - (y - iy);
    const rz = oz + cell.z - (z - iz);
    const tilt = rx * (cell.y - 0.5) + ry * (cell.z - 0.5) + rz * (cell.x - 0.5);
    best = Math.min(best, rx * rx + ry * ry + rz * rz + tilt * 0.9 + cell.z * 0.25);
  }
  return best;
}

/** Relief of the broken surface, in units of the chunk radius. Negative digs in. */
function relief(hull: Hull, x: number, y: number, z: number, octaves: number): number {
  const { spec } = hull;
  const face = hit.face!;
  const edge = 1 - smoothstep(0, 0.11, hit.second);
  const q = face.phase;
  const undulation = noise3(x * 1.9 + q, y * 1.9 - q, z * 1.9 + q * 0.5);
  const along = face.tx * x + face.ty * y + face.tz * z;
  const bx = face.ny * face.tz - face.nz * face.ty;
  const by = face.nz * face.tx - face.nx * face.tz;
  const bz = face.nx * face.ty - face.ny * face.tx;
  const across = bx * x + by * y + bz * z;
  // Hackle marks: stretched along the direction the crack front travelled.
  const hackle = 1 - Math.abs(noise3(across * 13 + undulation * 1.5, along * 1.7 + q, q));

  let h: number;
  if (face.torn) {
    h = undulation * 0.03 + fbm3(x * 4.3 + q, y * 4.3, z * 4.3, octaves) * 0.062;
    const bed = dot(hull.bed, [x, y, z]) * 5.2 + noise3(x * 2.1, y * 2.1, z * 2.1 + q) * 1.9;
    const layer = Math.floor(bed);
    const f = bed - layer;
    const ledge = (hashLattice(layer, 7, spec.seed) & 255) / 255 - 0.5;
    const next = (hashLattice(layer + 1, 7, spec.seed) & 255) / 255 - 0.5;
    h += (ledge + (next - ledge) * smoothstep(0.8, 1, f)) * 0.042 * spec.strata;
  } else {
    h = undulation * 0.012 + (hackle * hackle - 0.5) * 0.008 + fbm3(x * 7 + q, y * 7, z * 7, octaves) * 0.008;
  }
  const chipping = 0.5 + 0.5 * noise3(x * 6.5 - q, y * 6.5, z * 6.5);
  const fine = 0.5 + 0.5 * noise3(x * 17, y * 17 + q, z * 17);
  // Per-face relief must vanish at the crease, or neighbouring faces would tear apart there.
  h *= smoothstep(0, 0.09, hit.second);
  return h - edge * (chipping * chipping * 0.07 + fine * fine * 0.02);
}

interface UnitMesh {
  directions: Float32Array;
  index: Uint32Array;
}

/** Subdivided icosahedron with shared vertices; `detail` is the segment count per base edge. */
export function icosphere(detail: number): UnitMesh {
  const t = (1 + Math.sqrt(5)) / 2;
  const corners: Vec[] = (
    [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ] as Vec[]
  ).map(normalize);
  const triangles = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  const n = Math.max(1, Math.round(detail));
  const directions: number[] = [];
  const index: number[] = [];
  const shared = new Map<string, number>();
  const grid = new Int32Array((n + 1) * (n + 1));
  for (let f = 0; f < triangles.length; f += 3) {
    const ids = [triangles[f]!, triangles[f + 1]!, triangles[f + 2]!];
    const [A, B, C] = ids.map((id) => corners[id]!) as [Vec, Vec, Vec];
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const steps = [n - i - j, i, j];
        // Border vertices are keyed by corner id, so both triangles of an edge share them.
        const border = steps.includes(0);
        const key = border
          ? ids.map((id, c) => [id, steps[c]!] as const).filter(([, s]) => s > 0).sort((l, r) => l[0] - r[0]).join('|')
          : '';
        const known = border ? shared.get(key) : undefined;
        if (known !== undefined) {
          grid[i * (n + 1) + j] = known;
          continue;
        }
        // Warping the weights equalises triangle areas across the sphere.
        const [u, v, w] = steps.map((s) => Math.tan((s / n) * 0.62)) as Vec;
        const id = directions.length / 3;
        directions.push(
          ...normalize([A[0] * u + B[0] * v + C[0] * w, A[1] * u + B[1] * v + C[1] * w, A[2] * u + B[2] * v + C[2] * w]),
        );
        if (border) shared.set(key, id);
        grid[i * (n + 1) + j] = id;
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n - i; j++) {
        const v0 = grid[i * (n + 1) + j]!;
        const v1 = grid[(i + 1) * (n + 1) + j]!;
        const v2 = grid[i * (n + 1) + j + 1]!;
        index.push(v0, v1, v2);
        if (i + j < n - 1) index.push(v1, grid[(i + 1) * (n + 1) + j + 1]!, v2);
      }
    }
  }
  return { directions: new Float32Array(directions), index: new Uint32Array(index) };
}

const OCCLUSION_RAYS = 10;
const OCCLUSION_REACH = [0.09, 0.26] as const;

/** Share of the sky left open around a point inside a spall, 0..1, sampled along `probes`. */
function openness(hull: Hull, probes: Float64Array, face: Face, x: number, y: number, z: number): number {
  let open = 0;
  let weight = 0;
  for (let k = 0; k < probes.length; k += 3) {
    const px = probes[k]!;
    const py = probes[k + 1]!;
    const pz = probes[k + 2]!;
    const facing = px * face.nx + py * face.ny + pz * face.nz;
    const cosine = Math.abs(facing);
    for (let n = 0; n < 2; n++) {
      const reach = OCCLUSION_REACH[n]!;
      const s = facing < 0 ? -reach : reach;
      const clear = clearance(hull, x + px * s, y + py * s, z + pz * s);
      open += cosine * clamp(clear / (reach * Math.max(cosine, 0.12)));
    }
    weight += cosine * 2;
  }
  return open / Math.max(weight, 1e-6);
}

/**
 * Attributes: position; `aHull`, the point of the smooth hull it was displaced from; `aRelief`, the tilt that mesoscopic relief adds to the analytic face normal;
 * `aSurface`, (ambient occlusion, torn face). Face normals themselves are evaluated per pixel from
 * the hull planes, which keeps every edge crisp whatever the mesh density.
 */
export function buildRock(hull: Hull, mesh: UnitMesh): BufferGeometry {
  const { directions, index } = mesh;
  const count = directions.length / 3;
  const position = new Float32Array(count * 3);
  const origin = new Float32Array(count * 3);
  const surface = new Float32Array(count * 2);
  const base = new Float32Array(count * 4);
  // Relief finer than the vertex spacing would only alias.
  const octaves = count > 16000 ? 6 : count > 2500 ? 4 : 2;
  const spacing = 3.4 / Math.sqrt(count);
  const rng = createRng(hull.spec.seed ^ 0x9e37);
  const probes = new Float64Array(Array.from({ length: OCCLUSION_RAYS }, () => rng.unitVector()).flat());

  for (let i = 0; i < count; i++) {
    const dx = directions[i * 3]!;
    const dy = directions[i * 3 + 1]!;
    const dz = directions[i * 3 + 2]!;
    const r = hullRadius(hull, dx, dy, dz);
    const x = dx * r;
    const y = dy * r;
    const z = dz * r;
    hullDistance(hull, x, y, z);
    const face = hit.face!;
    const h = relief(hull, x, y, z, octaves);
    // Everywhere else the chunk is convex and nothing can stand over the surface.
    const open = hit.concave ? openness(hull, probes, face, x, y, z) : 1;
    origin[i * 3] = x / hull.extent;
    origin[i * 3 + 1] = y / hull.extent;
    origin[i * 3 + 2] = z / hull.extent;
    position[i * 3] = (x + face.nx * h) / hull.extent;
    position[i * 3 + 1] = (y + face.ny * h) / hull.extent;
    position[i * 3 + 2] = (z + face.nz * h) / hull.extent;
    base[i * 4] = face.nx;
    base[i * 4 + 1] = face.ny;
    base[i * 4 + 2] = face.nz;
    // Triangles that straddle a crease have no meaningful relief of their own.
    base[i * 4 + 3] = smoothstep(spacing * 0.7, spacing * 2.2, hit.second);

    const cavity = clamp(0.62 + h * 9, 0, 1);
    surface[i * 2] = clamp(open * (0.5 + 0.5 * cavity));
    surface[i * 2 + 1] = face.torn ? 1 : 0;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  // Copied, because each geometry must be disposable without affecting its siblings.
  geometry.setIndex(new BufferAttribute(index.slice(), 1));
  geometry.computeVertexNormals();
  const tilt = geometry.getAttribute('normal').array as Float32Array;
  for (let i = 0; i < count; i++) {
    const weight = base[i * 4 + 3]!;
    for (let c = 0; c < 3; c++) tilt[i * 3 + c] = (tilt[i * 3 + c]! - base[i * 4 + c]!) * weight;
  }
  geometry.deleteAttribute('normal');
  // Scars move the surface only after the relief has been measured: their slope is evaluated per
  // pixel, where the ridges between them stay sharp, and must not be counted twice.
  if (count > 2500) {
    const { frequency, depth } = FLAKES;
    for (let i = 0; i < count; i++) {
      const dig = depth * (flakeHeight(origin[i * 3]! * frequency, origin[i * 3 + 1]! * frequency, origin[i * 3 + 2]! * frequency) - 0.55);
      for (let c = 0; c < 3; c++) position[i * 3 + c] = position[i * 3 + c]! + base[i * 4 + c]! * dig;
    }
  }
  geometry.setAttribute('aHull', new BufferAttribute(origin, 3));
  geometry.setAttribute('aRelief', new BufferAttribute(tilt, 3));
  geometry.setAttribute('aSurface', new BufferAttribute(surface, 2));
  return geometry;
}

/** Cleavage planes as (normal, offset) in mesh units, padded with planes that never win. */
export function hullPlanes(hull: Hull): { cuts: Vector4[]; spalls: Vector4[] } {
  const pack = (f: Face | undefined): Vector4 =>
    f ? new Vector4(f.nx, f.ny, f.nz, f.offset / hull.extent) : new Vector4(0, 1, 0, 100);
  return {
    cuts: Array.from({ length: MAX_CUTS }, (_, i) => pack(hull.faces[i])),
    spalls: Array.from({ length: MAX_SPALLS * 2 }, (_, i) => {
      const spall = hull.spalls[i >> 1];
      return pack(i % 2 === 0 ? spall?.a : spall?.b);
    }),
  };
}

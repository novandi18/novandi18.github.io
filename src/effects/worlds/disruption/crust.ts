import { BufferAttribute, BufferGeometry, Line3, Quaternion, Vector3 } from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { clamp, lerp, smoothstep } from '../../../utils/math';
import { createRng } from '../../../utils/rng';
import { cleftForm, impactForm, shardPart, swingOpen, type Cleft } from './forms';
import { createRockNoise } from './rockNoise';
import { scatterSites, sphereVoronoi, type VoronoiCell } from './sphereVoronoi';

/** RGBA32F texels per plate in the transform table read by the vertex shader. */
export const PLATE_TEXELS = 4;

/** Radius of the molten core in planet radii. Crust roots stop above it. */
export const CORE_RADIUS = 0.8;

export interface CrustFrame {
  /** Unit direction from the planet centre to the nearest point of the seam. */
  pole: Vector3;
  /** Unit direction from the planet centre to the establishing camera. */
  view: Vector3;
  /** Seam mid point and across-gap axis, relative to the planet centre. */
  seamMid: Vector3;
  seamN: Vector3;
  /** Pieces struck from the set by eye, by their number in the build. Valid for one seed only. */
  struck: readonly number[];
  /** Set for a world split in two; otherwise it took a single impact facing the seam. */
  cleft?: Cleft;
}

export interface CrustBuild {
  geometry: BufferGeometry;
  /** plateCount rows of PLATE_TEXELS RGBA texels. */
  table: Float32Array;
  plateCount: number;
  /** Unit direction to the worst of the damage, where the core is laid bare. */
  wound: Vector3;
}

interface PlateMotion {
  pivot: Vector3;
  disp: Vector3;
  spin: Vector3;
  start: number;
  prox: number;
  seed: number;
  breath: number;
  phase: number;
  speed: number;
  /** 0 crust plate, 1 free shard that keeps tumbling. */
  kind: number;
  /** Half of a split world this plate rides on: -1, 1, or 0 where there are no halves. */
  side: number;
}

/** Growable vertex/index store: the final size is only known once every plate is cut. */
class MeshWriter {
  position = new Float32Array(1 << 20);
  surface = new Float32Array(1 << 21);
  normal = new Float32Array(1 << 20);
  index = new Uint32Array(1 << 21);
  vertices = 0;
  indices = 0;
  /** First index of every plate, in the order they were cut. */
  readonly plates: number[] = [];

  /**
   * depth: distance below the plate's own rim; edge: distance from the plate rim;
   * wall: 0 top .. 1 broken side; gap: approximate width of the neighbouring crack.
   */
  vertex(x: number, y: number, z: number, depth: number, edge: number, wall: number, gap: number, plate: number): number {
    const v = this.vertices++;
    if (v * 5 + 5 > this.surface.length) this.growVertices();
    this.position[v * 3] = x;
    this.position[v * 3 + 1] = y;
    this.position[v * 3 + 2] = z;
    this.surface[v * 5] = depth;
    this.surface[v * 5 + 1] = edge;
    this.surface[v * 5 + 2] = wall;
    this.surface[v * 5 + 3] = gap;
    this.surface[v * 5 + 4] = plate;
    return v;
  }

  triangle(a: number, b: number, c: number): void {
    if (this.indices + 3 > this.index.length) {
      const larger = new Uint32Array(this.index.length * 2);
      larger.set(this.index);
      this.index = larger;
    }
    this.index[this.indices++] = a;
    this.index[this.indices++] = b;
    this.index[this.indices++] = c;
    this.addFaceNormal(a, b, c);
  }

  /** Joins two closed loops of any vertex counts. `outer` runs counter-clockwise around `inner`. */
  stitch(outer: number, outerCount: number, inner: number, innerCount: number): void {
    let i = 0;
    let j = 0;
    while (i < outerCount || j < innerCount) {
      const a = outer + (i % outerCount);
      const b = inner + (j % innerCount);
      const advanceOuter = j >= innerCount || (i < outerCount && (i + 0.5) / outerCount <= (j + 0.5) / innerCount);
      if (advanceOuter) {
        this.triangle(a, outer + ((i + 1) % outerCount), b);
        i++;
      } else {
        this.triangle(a, inner + ((j + 1) % innerCount), b);
        j++;
      }
    }
  }

  private addFaceNormal(a: number, b: number, c: number): void {
    const p = this.position;
    const n = this.normal;
    const ax = p[a * 3]!;
    const ay = p[a * 3 + 1]!;
    const az = p[a * 3 + 2]!;
    const ux = p[b * 3]! - ax;
    const uy = p[b * 3 + 1]! - ay;
    const uz = p[b * 3 + 2]! - az;
    const vx = p[c * 3]! - ax;
    const vy = p[c * 3 + 1]! - ay;
    const vz = p[c * 3 + 2]! - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      n[v * 3] = n[v * 3]! + nx;
      n[v * 3 + 1] = n[v * 3 + 1]! + ny;
      n[v * 3 + 2] = n[v * 3 + 2]! + nz;
    }
  }

  private growVertices(): void {
    const grow = (source: Float32Array): Float32Array<ArrayBuffer> => {
      const larger = new Float32Array(source.length * 2);
      larger.set(source);
      return larger;
    };
    this.position = grow(this.position);
    this.normal = grow(this.normal);
    this.surface = grow(this.surface);
  }

  /** `order` lists the plates nearest to the camera first, so hidden rock fails the depth test unshaded. */
  toGeometry(order: readonly number[]): BufferGeometry {
    const count = this.vertices;
    const surf = new Float32Array(count * 4);
    const plate = new Float32Array(count);
    const normal = new Int16Array(count * 4);
    for (let v = 0; v < count; v++) {
      for (let k = 0; k < 4; k++) surf[v * 4 + k] = this.surface[v * 5 + k]!;
      plate[v] = this.surface[v * 5 + 4]!;
      const x = this.normal[v * 3]!;
      const y = this.normal[v * 3 + 1]!;
      const z = this.normal[v * 3 + 2]!;
      const scale = 32767 / Math.max(Math.hypot(x, y, z), 1e-20);
      normal[v * 4] = Math.round(x * scale);
      normal[v * 4 + 1] = Math.round(y * scale);
      normal[v * 4 + 2] = Math.round(z * scale);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.position.slice(0, count * 3), 3));
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('aSurf', new BufferAttribute(surf, 4));
    geometry.setAttribute('aPlate', new BufferAttribute(plate, 1));
    const index = new Uint32Array(this.indices);
    let filled = 0;
    for (const id of order) {
      const run = this.index.subarray(this.plates[id]!, this.plates[id + 1] ?? this.indices);
      index.set(run, filled);
      filled += run.length;
    }
    geometry.setIndex(new BufferAttribute(index, 1));
    return geometry;
  }
}

const yieldTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Cuts the planet's crust into closed solids. Borders come from a spherical Voronoi diagram pushed
 * through a position-only warp, so two neighbours always break along the same jagged line.
 */
export async function buildCrust(seed: number, frame: CrustFrame): Promise<CrustBuild> {
  const rng = createRng(seed * 7919 + 11);
  const { smooth, chipped } = createRockNoise(seed);
  const { pole, view, cleft } = frame;
  const form = cleft ? cleftForm(cleft) : impactForm(frame);
  const { wound, proximity, woundNear } = form;
  const mesh = new MeshWriter();
  const motions: PlateMotion[] = [];
  const bodies: LooseBody[] = [];

  const { cells, corners } = sphereVoronoi(scatterSites(rng, form.siteSpacing, 30000));
  const sides = cells.map(({ site }) => form.side(site));

  const warped = new Vector3();
  /** Displaces a unit direction by a function of position only; `chip` scales the finest breakage. */
  const warp = (x: number, y: number, z: number, chip: number): Vector3 => {
    const a = 0.07;
    const b = 0.032;
    const c = 0.019;
    const d = 0.0066 * chip;
    const wx =
      a * smooth(x * 2.1 + 3.1, y * 2.1, z * 2.1) +
      b * chipped(x * 5.3, y * 5.3 + 9.2, z * 5.3) +
      c * chipped(x * 13.7, y * 13.7, z * 13.7 + 4.4) +
      d * chipped(x * 37, y * 37 + 1.7, z * 37);
    const wy =
      a * smooth(x * 2.1, y * 2.1 + 17.3, z * 2.1) +
      b * chipped(x * 5.3 + 21.7, y * 5.3, z * 5.3) +
      c * chipped(x * 13.7 + 8.8, y * 13.7, z * 13.7) +
      d * chipped(x * 37, y * 37, z * 37 + 12.9);
    const wz =
      a * smooth(x * 2.1, y * 2.1, z * 2.1 + 29.9) +
      b * chipped(x * 5.3, y * 5.3, z * 5.3 + 33.1) +
      c * chipped(x * 13.7, y * 13.7 + 15.1, z * 13.7) +
      d * chipped(x * 37 + 24.3, y * 37, z * 37);
    return warped.set(x + wx, y + wy, z + wz).normalize();
  };

  /** Broad relief carried by real vertices, so limbs are never a perfect circle. */
  const relief = (p: Vector3): number => {
    const base = smooth(p.x * 3.3, p.y * 3.3, p.z * 3.3);
    const ridge = 1 - Math.abs(smooth(p.x * 6.1 + 5, p.y * 6.1, p.z * 6.1));
    const fine = chipped(p.x * 15, p.y * 15 + 3, p.z * 15);
    return 0.014 * base + 0.016 * (ridge * ridge - 0.6) + 0.0035 * fine;
  };

  // --- Slabs: groups of cells that broke away together. Cracks inside a slab stay narrow.
  const slabSites = scatterSites(rng, form.slabSpacing, 6000);
  const slabOf = cells.map(({ site }, cell) => {
    const p = warp(site.x, site.y, site.z, 0);
    let best = 0;
    let bestDistance = Infinity;
    slabSites.forEach((slab, i) => {
      if (form.side(slab) !== sides[cell]) return;
      const d = slab.distanceToSquared(p);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    return best;
  });
  const slabs = slabSites.map((site) => {
    const prox = proximity(site);
    const seeded = rng.next();
    // Slabs hinge open around the wound, like a shell burst from inside, plus an unruly part.
    const away = new Vector3().subVectors(site, woundNear(site)).projectOnPlane(site);
    const tangent = new Vector3().crossVectors(site, woundNear(site)).normalize();
    const unruly = new Vector3(...rng.unitVector()).cross(site);
    const awake = prox ** 1.4 * form.unrest;
    // One slab in four has let go entirely and stands well clear of its neighbours.
    const loose = rng.next() < form.loose[0] ? prox ** 0.7 * rng.range(form.loose[1], form.loose[2]) : 0;
    return {
      pivot: site.clone().multiplyScalar(0.9),
      disp: site
        .clone()
        .multiplyScalar(0.006 + awake * lerp(0.02, 0.16, seeded ** 1.3) + loose)
        .addScaledVector(away, awake * 0.045),
      spin: tangent
        .multiplyScalar(awake * lerp(0.02, 0.24, rng.next()))
        .addScaledVector(unruly, awake * 0.16)
        .addScaledVector(site, awake * rng.range(-0.08, 0.08)),
      // Halves have to part as one, or their plates would shear apart on the way.
      start: lerp(0.0, 0.16, rng.next()) * (1 - prox * 0.7) * (cleft ? 0 : 1),
      phase: rng.next() * Math.PI * 2,
      speed: rng.range(0.16, 0.3),
    };
  });

  const clearance = cleft ? null : createClearance(frame);
  const flight = cleft ? alongFlight(cleft, mesh) : null;
  /** Plates still riding their slab; they have to give way to the camera together. */
  const attached: LooseBody[][] = slabs.map(() => []);
  const borders = new Map<number, Float32Array>();
  const cornerScratch = new Vector3();

  /** Subdivided edge in canonical direction, so both owners sample identical points. */
  const border = (from: number, to: number): { points: Float32Array; reversed: boolean } => {
    const low = Math.min(from, to);
    const high = Math.max(from, to);
    const key = low * 65536 + high;
    let points = borders.get(key);
    if (!points) {
      const a = corners[low]!;
      const b = corners[high]!;
      const mid = cornerScratch.addVectors(a, b).normalize();
      const step = spacingAt(mid, pole, view);
      const count = Math.max(1, Math.ceil(a.distanceTo(b) / step));
      points = new Float32Array(count * 3 + 3);
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        points[i * 3] = lerp(a.x, b.x, t);
        points[i * 3 + 1] = lerp(a.y, b.y, t);
        points[i * 3 + 2] = lerp(a.z, b.z, t);
      }
      borders.set(key, points);
    }
    return { points, reversed: from !== low };
  };

  const cutPlate = (cell: VoronoiCell, cellIndex: number): void => {
    if (cell.corners.length < 3) return;
    const slab = slabs[slabOf[cellIndex]!]!;
    const centre = cell.corners
      .reduce((sum, id) => sum.add(corners[id]!), new Vector3())
      .normalize();
    const prox = proximity(centre);
    const local = createRng(seed * 131 + cellIndex * 977 + 5);
    const torn = form.torn(centre, smooth(centre.x * 4, centre.y * 4, centre.z * 4 + 7));
    const side = sides[cellIndex]!;
    if (torn && local.next() < 0.5) return;

    // Boundary loop in unwarped space.
    const loop: number[] = [];
    const open: number[] = [];
    /** 1 where the neighbour went with the other half and left nothing but air. */
    const chasm: number[] = [];
    for (let k = 0; k < cell.corners.length; k++) {
      const next = (k + 1) % cell.corners.length;
      const { points, reversed } = border(cell.corners[k]!, cell.corners[next]!);
      const count = points.length / 3 - 1;
      const outer = slabOf[cell.neighbours[k]!] !== slabOf[cellIndex];
      const parted = sides[cell.neighbours[k]!] !== side;
      for (let i = 0; i < count; i++) {
        const at = (reversed ? count - i : i) * 3;
        loop.push(points[at]!, points[at + 1]!, points[at + 2]!);
        open.push(outer ? 1 : 0);
        chasm.push(parted ? 1 : 0);
      }
    }
    const count = open.length;
    if (count < 3) return;
    let radius = 0;
    let reach = 0;
    for (let i = 0; i < count; i++) {
      const d = Math.hypot(loop[i * 3]! - centre.x, loop[i * 3 + 1]! - centre.y, loop[i * 3 + 2]! - centre.z);
      radius += d / count;
      reach = Math.max(reach, d);
    }
    // Crack class changes abruptly at corners; blend it so the gap widens gradually.
    for (let pass = 0; pass < 5; pass++) {
      let previous = open[count - 1]!;
      const first = open[0]!;
      for (let i = 0; i < count; i++) {
        const here = open[i]!;
        const following = i + 1 < count ? open[i + 1]! : first;
        open[i] = 0.25 * previous + 0.5 * here + 0.25 * following;
        previous = here;
      }
    }

    const plate = motions.length;
    const firstVertex = mesh.vertices;
    mesh.plates.push(mesh.indices);
    // Chunks knocked off the lips. Drawn from their own sequence, so the cut below never shifts.
    const chunk = cleft !== undefined && prox > 0.45 && radius < 0.13 && createRng(seed * 53 + cellIndex * 389).next() < 0.11;
    // Those keep their size; the walls of a gorge reach far deeper than the crust does elsewhere.
    const extra = torn || chunk ? 0 : form.gorge(centre);
    const wasting = lerp(1, 0.14, smoothstep(0, 0.1, extra));
    const thickness = clamp(lerp(0.09, 0.19, smoothstep(0.03, 0.2, radius)) * local.range(0.8, 1.2), 0.05, 0.185) * (torn ? 0.55 : 1) + extra;
    const taper = local.range(0.18, 0.55) * Math.min(radius, 0.12);
    // Above 1 the side drops sheer, then breaks inward: a chunk, not a funnel.
    const belly = local.range(1, 2.6);
    const scale = Math.min(1, radius / 0.085);
    const erosion = torn ? local.range(0.25, 0.5) : 0;
    const terrace = (local.next() - 0.45) * 0.012 * (0.3 + prox);
    // The floor of a slab is never parallel to its top: lean it, or floating pieces look turned on a lathe.
    const lean = new Vector3(...local.unitVector()).projectOnPlane(centre).normalize().multiplyScalar(local.range(0.25, 0.65) / Math.max(radius, 0.02));
    const deepen = (x: number, y: number, z: number): number =>
      clamp(1 + (x - centre.x) * lean.x + (y - centre.y) * lean.y + (z - centre.z) * lean.z + 0.28 * chipped(x * 11 + plate, y * 11, z * 11), 0.35, 1.7);

    // A single clean break leaves the rest of the world whole: its old cracks are hairlines, not joints.
    const rounding = cleft ? lerp(0.25, 1, smoothstep(0, 0.5, prox)) : 1;

    // Per-column rim data: how far the rim retreats from the ideal border, and how chamfered it is.
    const retreat = new Float32Array(count);
    const bevel = new Float32Array(count);
    const reachAt = new Float32Array(count);
    const gap = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = loop[i * 3]!;
      const y = loop[i * 3 + 1]!;
      const z = loop[i * 3 + 2]!;
      const d = Math.hypot(x - centre.x, y - centre.y, z - centre.z);
      const wander = 0.5 + 0.5 * smooth(x * 7.3, y * 7.3 + 2, z * 7.3);
      const bite = Math.max(0, chipped(x * 21 + plate, y * 21, z * 21) - 0.35);
      const wide = 0.0022 * rounding + 0.017 * prox * prox * (0.35 + 1.3 * wander);
      const narrow = 0.0013 * rounding + 0.0022 * prox * (0.4 + wander);
      const half = lerp(narrow, wide, open[i]!) + bite * 0.03 * prox * open[i]!;
      retreat[i] = Math.min(half / Math.max(d, 1e-4) + erosion, 0.62);
      reachAt[i] = d;
      gap[i] = lerp(half * 2, 0.2, chasm[i]!);
      bevel[i] = (0.0025 * rounding + 0.009 * prox * open[i]!) * (0.35 + 1.1 * wander) + bite * 0.012 * rounding;
    }

    /** One closed loop at `inset` world units inside the rim (or a fraction once past `radius`). */
    const ring = (
      samples: number,
      inset: number,
      fraction: number,
      wall: number,
      height: (p: Vector3, column: number, blend: number) => number,
    ): number => {
      const startVertex = mesh.vertices;
      for (let s = 0; s < samples; s++) {
        const f = (s * count) / samples;
        const i = Math.floor(f);
        const n = (i + 1) % count;
        const t = f - i;
        const bx = lerp(loop[i * 3]!, loop[n * 3]!, t);
        const by = lerp(loop[i * 3 + 1]!, loop[n * 3 + 1]!, t);
        const bz = lerp(loop[i * 3 + 2]!, loop[n * 3 + 2]!, t);
        const back = lerp(retreat[i]!, retreat[n]!, t);
        const span = lerp(reachAt[i]!, reachAt[n]!, t);
        const own = inset / Math.max(span, 1e-4);
        const v = clamp(1 - (1 - back) * (1 - fraction) * (1 - Math.min(own, 0.9)), 0, 1);
        const x = lerp(bx, centre.x, v);
        const y = lerp(by, centre.y, v);
        const z = lerp(bz, centre.z, v);
        const inv = 1 / Math.hypot(x, y, z);
        const p = warp(x * inv, y * inv, z * inv, 1);
        const r = height(p, i, t);
        const edge = (v - back) * span;
        mesh.vertex(p.x * r, p.y * r, p.z * r, Math.max(0, 1 - r), edge, wall, lerp(gap[i]!, gap[n]!, t), plate);
      }
      return startVertex;
    };

    const topHeight = (p: Vector3, column: number, edge: number): number => {
      const chamfer = bevel[column]!;
      const fall = Math.exp(-edge / Math.max(chamfer * 1.4, 1e-3));
      return 1 + terrace + relief(p) - chamfer * fall;
    };

    // --- Top: dense near the broken rim, coarser across the slab.
    const step = spacingAt(centre, pole, view) * 1.5;
    let inset = 0;
    let advance = 0.0035;
    let outer = -1;
    let outerCount = 0;
    const inner = radius * (1 - erosion);
    while (inset < inner * 0.86) {
      const shrink = 1 - inset / inner;
      const samples = inset < 0.012 ? count : Math.max(6, Math.min(count, Math.round((count * shrink * step) / Math.max(advance, step))));
      const at = inset;
      const loopStart = ring(samples, 0, inset / inner, 0, (p, i) => topHeight(p, i, at));
      if (outer >= 0) mesh.stitch(outer, outerCount, loopStart, samples);
      outer = loopStart;
      outerCount = samples;
      inset += advance;
      advance = Math.min(advance * 1.55, step);
    }
    const hub = warp(centre.x, centre.y, centre.z, 1);
    const hubRadius = topHeight(hub, 0, 1);
    const hubVertex = mesh.vertex(hub.x * hubRadius, hub.y * hubRadius, hub.z * hubRadius, 0, inner, 0, 0, plate);
    for (let i = 0; i < outerCount; i++) mesh.triangle(outer + i, outer + ((i + 1) % outerCount), hubVertex);

    // --- Side: ledges and taper, then a rough root. Separate vertices keep the rim edge crisp.
    const levels = extra > 0.05 ? [0, 0.02, 0.05, 0.1, 0.16, 0.23, 0.31, 0.4, 0.5, 0.61, 0.73, 0.86, 1] : [0, 0.05, 0.13, 0.24, 0.38, 0.55, 0.76, 1];
    let previous = -1;
    for (const level of levels) {
      const loopStart = mesh.vertices;
      for (let i = 0; i < count; i++) {
        const bx = loop[i * 3]!;
        const by = loop[i * 3 + 1]!;
        const bz = loop[i * 3 + 2]!;
        const span = reachAt[i]!;
        const depth = Math.min(level * thickness * deepen(bx, by, bz), 0.188 + extra);
        // Ledges: the retreat jumps where layered rock let go, at depths that vary along the wall.
        const strata = depth * 34 + 1.6 * smooth(bx * 6, by * 6, bz * 6 + plate);
        const shelf = Math.floor(strata) + smoothstep(0.55, 1, strata - Math.floor(strata));
        const rough =
          chipped(bx * 26 + depth * 30, by * 26, bz * 26 - depth * 22) * 0.011 +
          chipped(bx * 9, by * 9 + depth * 11, bz * 9) * 0.012;
        const own = level === 0 ? 0 : Math.max(0, wasting * taper * level ** belly + wasting * scale * (shelf * 0.0022 + (rough + 0.004) * smoothstep(0, 0.3, level)));
        const v = Math.min(retreat[i]! + own / Math.max(span, 1e-4), extra > 0.02 ? 0.5 : 0.93);
        const x = lerp(bx, centre.x, v);
        const y = lerp(by, centre.y, v);
        const z = lerp(bz, centre.z, v);
        const inv = 1 / Math.hypot(x, y, z);
        const p = warp(x * inv, y * inv, z * inv, 1);
        const rim = topHeight(p, i, 0);
        const ragged = level === 1 ? 0.03 * chipped(p.x * 17, p.y * 17, p.z * 17) : 0;
        const r = rim - depth + ragged;
        mesh.vertex(p.x * r, p.y * r, p.z * r, depth, 0, 1, gap[i]!, plate);
      }
      if (previous >= 0) mesh.stitch(loopStart, count, previous, count);
      previous = loopStart;
    }
    // Roots: a blunt broken keel, visible on the pieces that float free.
    let rootCount = count;
    for (const level of [0.35, 0.7]) {
      const samples = Math.max(5, Math.round(count * (1 - level) * 0.6));
      const loopStart = ring(samples, taper, level, 1, (p) => {
        const keel = thickness * (1 + 0.16 * level) * deepen(p.x, p.y, p.z);
        return 1 - Math.min(keel, 1 - CORE_RADIUS - 0.012 + extra) + 0.022 * chipped(p.x * 19, p.y * 19, p.z * 19 + 5);
      });
      mesh.stitch(loopStart, samples, previous, rootCount);
      previous = loopStart;
      rootCount = samples;
    }
    const keelRadius = 1 - Math.min(thickness * 1.18, 1 - CORE_RADIUS - 0.012 + extra);
    const keel = mesh.vertex(hub.x * keelRadius, hub.y * keelRadius, hub.z * keelRadius, 1 - keelRadius, 0, 1, 0.02, plate);
    for (let i = 0; i < rootCount; i++) mesh.triangle(previous + ((i + 1) % rootCount), previous + i, keel);

    // --- Motion: the slab's rigid move, plus this piece's own small disagreement.
    const pivot = hub.clone().multiplyScalar(1 - thickness * 0.5);
    const detached = torn || (cleft ? chunk : prox > 0.35 && local.next() < 0.24 * prox && radius < 0.17);
    const lift = detached ? local.range(0.09, 0.34) * (0.4 + prox) : prox ** 2 * local.next() ** 2 * 0.022;
    const disp = slab.disp
      .clone()
      .add(new Vector3().crossVectors(slab.spin, pivot.clone().sub(slab.pivot)))
      .addScaledVector(hub, lift);
    if (detached) {
      disp.addScaledVector(new Vector3().subVectors(hub, woundNear(hub)).projectOnPlane(hub), local.range(0.02, 0.3));
      disp.addScaledVector(new Vector3(...local.unitVector()), 0.03);
    }
    const spin = slab.spin
      .clone()
      .addScaledVector(new Vector3(...local.unitVector()), detached ? local.range(0.25, 0.9) : prox * prox * 0.035);
    const breath = prox * (detached ? local.range(0.008, 0.016) : 0.0045);
    clearance?.(pivot, disp, reach * (1 - erosion));
    const body: LooseBody = { pivot, disp, spin, firstVertex, endVertex: mesh.vertices, slack: breath + prox * PULSE_KICK, part: side };
    bodies.push(body);
    if (flight) flight.settle(body);
    else if (detached) slidePastFlightPath(frame, mesh, body);
    else attached[slabOf[cellIndex]!]!.push(body);
    motions.push({
      pivot,
      disp,
      spin,
      start: slab.start,
      prox,
      seed: local.next(),
      breath,
      phase: slab.phase + (detached ? local.next() * 6 : local.range(-0.25, 0.25)),
      speed: slab.speed,
      kind: 0,
      side,
    });
  };

  // Work in slices so the page keeps painting while the world is cut.
  let sliceStart = performance.now();
  for (let i = 0; i < cells.length; i++) {
    cutPlate(cells[i]!, i);
    if (performance.now() - sliceStart > 12) {
      await yieldTask();
      sliceStart = performance.now();
    }
  }

  if (!flight) for (const slab of attached) moveSlabOffFlightPath(frame, mesh, slab);
  const obstacles = createObstacles(frame, mesh, bodies);
  const shardCount = cleft ? 300 : 520;
  /** The lens on the last stretch of the approach. */
  const eye = cleft ? view.clone().multiplyScalar(2.6) : frame.seamMid.clone().add(new Vector3(0, 0, 1.1));
  /** Shards with nowhere left to float. They keep their row in the table but are never drawn. */
  const buried = new Set<number>(frame.struck);
  await scatterShards(shardCount);

  /** Loose splinters shed by the wide fractures. Each is its own flat-faced convex solid. */
  async function scatterShards(total: number): Promise<void> {
    const local = createRng(seed * 31 + 77);
    const dir = new Vector3();
    const a = new Vector3();
    const b = new Vector3();
    const axis = new Vector3();
    const at = new Vector3();
    const side = new Line3();
    for (let made = 0, guard = 0; made < total && guard < total * 60; guard++) {
      dir.set(...local.unitVector());
      const prox = proximity(dir);
      const nearWound = Math.exp(-((dir.distanceTo(woundNear(dir)) / (cleft ? 0.16 : 0.55)) ** 2));
      if (local.next() > prox ** 3 * (0.12 + 0.9 * nearWound)) continue;
      made++;
      if (performance.now() - sliceStart > 12) {
        await yieldTask();
        sliceStart = performance.now();
      }
      const size = 0.0045 + 0.046 * local.next() ** 4.2;
      axis.set(...local.unitVector());
      const stretch = local.range(1.1, 2.3);
      const flat = local.range(0.35, 0.8);
      a.set(...local.unitVector()).cross(axis).normalize();
      b.crossVectors(axis, a);
      const points: Vector3[] = [];
      const pivot = dir.clone().multiplyScalar(0.93);
      const large = size > 0.018;
      for (let k = 0; k < (large ? 15 : 9); k++) {
        const [x, y, z] = local.unitVector();
        const scale = size * local.range(0.72, 1);
        points.push(
          pivot
            .clone()
            .addScaledVector(axis, x * scale * stretch)
            .addScaledVector(a, y * scale)
            .addScaledVector(b, z * scale * flat),
        );
      }
      const plate = motions.length;
      const firstVertex = mesh.vertices;
      mesh.plates.push(mesh.indices);
      for (const face of new ConvexHull().setFromPoints(points).faces) {
        const corner = (p: Vector3, edge: number): number => mesh.vertex(p.x, p.y, p.z, 0.05, edge, 1, 0.05, plate);
        const edges = [face.edge, face.edge.next, face.edge.next.next];
        if (!large) {
          const [i, j, k] = edges.map((edge) => corner(edge.head().point, 0.004));
          mesh.triangle(i!, j!, k!);
          continue;
        }
        // Fanned around its middle, so the shader knows how far each pixel is from a sharp edge. Sides
        // that barely bend are not edges and must not catch the light as one.
        for (const edge of edges) {
          const from = edge.tail()!.point;
          const to = edge.head().point;
          const inner = side.set(from, to).closestPointToPoint(face.midpoint, true, at).distanceTo(face.midpoint);
          const rim = edge.twin!.face.normal.dot(face.normal) < 0.8 ? 0 : inner;
          mesh.triangle(corner(face.midpoint, inner), corner(from, rim), corner(to, rim));
        }
      }
      const disp = dir
        .clone()
        .multiplyScalar(0.05 + (0.05 + 0.42 * local.next() ** 1.7) * (0.3 + prox))
        .addScaledVector(new Vector3().subVectors(dir, woundNear(dir)).projectOnPlane(dir), local.range(0, 0.35))
        .addScaledVector(new Vector3(...local.unitVector()), 0.05);
      const breath = local.range(0.004, 0.014);
      clearance?.(pivot, disp, size * stretch);
      // A shard never stops tumbling, so the path has to clear the whole sphere it sweeps.
      const body: LooseBody = { pivot, disp, spin: null, firstVertex, endVertex: mesh.vertices, slack: breath + prox * PULSE_KICK, part: cleft ? shardPart(cleft, pivot) : 0 };
      // Nor may it cut through the rock around it: up close that reads as black chips in a plate's face.
      let free = false;
      for (let attempt = 0; attempt < 3 && !free; attempt++) {
        if (flight) flight.settle(body);
        else slidePastFlightPath(frame, mesh, body);
        free = obstacles.pushClear(body);
      }
      if (flight && free) free = flight.isClear(body);
      if (free) obstacles.add(body);
      // A hidden splinter still takes up its place, so hiding one never rearranges the rest.
      if (!free || obstacles.blots(body, eye)) buried.add(plate);
      motions.push({
        pivot,
        disp,
        spin: new Vector3(...local.unitVector()),
        start: local.next() * 0.12,
        prox,
        seed: local.next(),
        breath,
        phase: local.next() * Math.PI * 2,
        speed: local.range(0.02, 0.11) * (local.next() < 0.5 ? -1 : 1),
        kind: 1,
        side: 0,
      });
    }
  }

  const table = new Float32Array(motions.length * PLATE_TEXELS * 4);
  motions.forEach((m, i) => {
    table.set(
      [
        m.pivot.x, m.pivot.y, m.pivot.z, m.seed,
        m.disp.x, m.disp.y, m.disp.z, m.start,
        m.spin.x, m.spin.y, m.spin.z, m.prox,
        // The half is stored as the sign of the breathing, which looks the same either way.
        m.side === 0 ? m.breath : m.side * Math.max(m.breath, 1e-6), m.phase, m.speed, m.kind,
      ],
      i * PLATE_TEXELS * 4,
    );
  });
  // Nearest first from there: rock fills the frame, and overdraw costs most.
  const range = motions.map((m) => m.pivot.clone().add(m.disp).distanceTo(eye));
  const order = motions
    .map((_, i) => i)
    .filter((i) => !buried.has(i))
    .sort((a, b) => range[a]! - range[b]!);
  return { geometry: mesh.toGeometry(order), table, plateCount: motions.length, wound };
}

/** Farthest the ignition pulse can throw a plate outward; must match plate.glsl. */
const PULSE_KICK = 0.022 * 1.5;
/** Radius of the empty cylinder the camera flies through, parallel to z through the seam's centre. */
const FLIGHT_RADIUS = 0.205;

interface LooseBody {
  pivot: Vector3;
  disp: Vector3;
  /** Rotation once fully open, or null for a piece that can end up in any orientation. */
  spin: Vector3 | null;
  firstVertex: number;
  endVertex: number;
  /** Extra room for the breathing and the pulse, which the vertex shader adds later. */
  slack: number;
  /** How far this rides along with one half of a split world: -1..1. */
  part: number;
}

/**
 * Keeps a split world clear of the camera's own route. The route bends around the planet, so unlike
 * the straight passage of Chapter I it is tested as a string of overlapping spheres.
 */
function alongFlight(cleft: Cleft, mesh: MeshWriter): { settle(body: LooseBody): void; isClear(body: LooseBody): boolean } {
  const at = new Vector3();
  const away = new Vector3();
  const turn = new Quaternion();
  const intrude = (body: LooseBody): number => {
    const { pivot, disp, spin } = body;
    const angle = spin?.length() ?? 0;
    turn.identity();
    if (spin && angle > 1e-6) turn.setFromAxisAngle(at.copy(spin).divideScalar(angle), angle);
    let deepest = 0;
    // A tumbling piece sweeps a sphere, and one test at its middle covers it.
    const step = spin ? 1 : body.endVertex - body.firstVertex;
    let sweep = 0;
    if (!spin) for (let v = body.firstVertex; v < body.endVertex; v++) sweep = Math.max(sweep, at.fromArray(mesh.position, v * 3).distanceTo(pivot));
    for (let v = body.firstVertex; v < body.endVertex; v += step) {
      if (spin) at.fromArray(mesh.position, v * 3).sub(pivot).applyQuaternion(turn).add(pivot).add(disp);
      else at.copy(pivot).add(disp);
      swingOpen(cleft, at, body.part);
      for (const eye of cleft.flight) {
        const distance = at.distanceTo(eye);
        const depth = cleft.clearance + body.slack + sweep - distance;
        if (depth > deepest) {
          deepest = depth;
          away.subVectors(at, eye).divideScalar(Math.max(distance, 1e-6));
        }
      }
    }
    return deepest;
  };
  return {
    settle(body) {
      for (let pass = 0; pass < 8; pass++) {
        const depth = intrude(body);
        if (depth === 0) return;
        body.disp.addScaledVector(away, depth + 0.002);
      }
    },
    isClear: (body) => intrude(body) === 0,
  };
}

/**
 * Tests a finished piece, in its fully open pose, against the flight path. Returns how far it
 * intrudes (negative when clear) and writes the unit xy direction away from the path to `away`.
 */
function intrusion(frame: CrustFrame, mesh: MeshWriter, body: LooseBody, away: Vector3): number {
  const { pivot, disp, spin } = body;
  const angle = spin?.length() ?? 0;
  const turn = new Quaternion();
  if (spin && angle > 1e-6) turn.setFromAxisAngle(spin.clone().divideScalar(angle), angle);
  const at = new Vector3();
  const baseX = pivot.x + disp.x - frame.seamMid.x;
  const baseY = pivot.y + disp.y - frame.seamMid.y;
  let nearest = Infinity;
  for (let v = body.firstVertex; v < body.endVertex; v++) {
    at.fromArray(mesh.position, v * 3).sub(pivot);
    let swept = 0;
    if (spin) at.applyQuaternion(turn);
    else {
      swept = at.length();
      at.set(0, 0, 0);
    }
    const x = baseX + at.x;
    const y = baseY + at.y;
    const axial = Math.hypot(x, y);
    if (axial - swept < nearest) {
      nearest = axial - swept;
      away.set(x / axial, y / axial, 0);
    }
  }
  return FLIGHT_RADIUS + body.slack - nearest;
}

interface Obstacle {
  body: LooseBody;
  centre: Vector3;
  /** From world orientation back to the frame the vertices are stored in; null for a tumbling piece. */
  unturn: Quaternion | null;
  turn: Quaternion;
  reach: number;
}

interface Obstacles {
  add(body: LooseBody): void;
  /** Backs a tumbling piece out of whatever it touches. False if there is no room for it. */
  pushClear(body: LooseBody): boolean;
  /**
   * True for a splinter hugging a face that both the seam and `eye` look straight at. All the lens
   * gets is its unlit side against bright rock, which reads as a hole in the plate.
   */
  blots(body: LooseBody, eye: Vector3): boolean;
}

/** Everything already placed, in its fully open pose, as something a tumbling shard can bump into. */
function createObstacles(frame: CrustFrame, mesh: MeshWriter, plates: readonly LooseBody[]): Obstacles {
  const reachOf = (body: LooseBody): number => {
    const at = new Vector3();
    let reach = 0;
    for (let v = body.firstVertex; v < body.endVertex; v++) reach = Math.max(reach, at.fromArray(mesh.position, v * 3).distanceToSquared(body.pivot));
    return Math.sqrt(reach);
  };
  const placed: Obstacle[] = [];
  const add = (body: LooseBody): void => {
    const turn = new Quaternion();
    const angle = body.spin?.length() ?? 0;
    if (body.spin && angle > 1e-6) turn.setFromAxisAngle(body.spin.clone().divideScalar(angle), angle);
    placed.push({ body, centre: body.pivot.clone().add(body.disp), turn, unturn: body.spin && turn.clone().invert(), reach: reachOf(body) });
  };
  plates.forEach(add);

  const local = new Vector3();
  const normal = new Vector3();
  const push = new Vector3();
  /** Distance from `centre` to the obstacle's surface, negative inside; `normal` receives the way out. */
  const clearanceFrom = ({ body, centre: middle, turn, unturn, reach }: Obstacle, centre: Vector3): number => {
    local.subVectors(centre, middle);
    if (!unturn) {
      const distance = local.length();
      normal.copy(local).divideScalar(Math.max(distance, 1e-6));
      return distance - reach * 0.8;
    }
    local.applyQuaternion(unturn).add(body.pivot);
    const { position, normal: normals } = mesh;
    let best = Infinity;
    let nearest = body.firstVertex;
    for (let v = body.firstVertex; v < body.endVertex; v++) {
      const x = position[v * 3]! - local.x;
      const y = position[v * 3 + 1]! - local.y;
      const z = position[v * 3 + 2]! - local.z;
      const d = x * x + y * y + z * z;
      if (d < best) {
        best = d;
        nearest = v;
      }
    }
    normal.fromArray(normals, nearest * 3).normalize();
    const outside = local.sub(push.fromArray(position, nearest * 3)).dot(normal) >= 0;
    normal.applyQuaternion(turn);
    return outside ? Math.sqrt(best) : -Math.sqrt(best);
  };

  return {
    add,
    pushClear(body) {
      const reach = reachOf(body) * 0.72 + body.slack * 0.25;
      const centre = new Vector3();
      const way = new Vector3();
      for (let pass = 0; pass < 10; pass++) {
        centre.addVectors(body.pivot, body.disp);
        let deepest = 0;
        for (const obstacle of placed) {
          if (centre.distanceTo(obstacle.centre) > obstacle.reach + reach) continue;
          const depth = reach - clearanceFrom(obstacle, centre);
          if (depth > deepest) {
            deepest = depth;
            way.copy(normal);
          }
        }
        if (deepest === 0) return true;
        body.disp.addScaledVector(way, deepest + 0.001);
      }
      return false;
    },
    blots(body, eye) {
      const reach = reachOf(body);
      if (reach > 0.045) return false;
      const centre = body.pivot.clone().add(body.disp);
      const toEye = eye.clone().sub(centre).normalize();
      const toSeam = frame.seamMid.clone().sub(centre).normalize();
      return placed.some((obstacle) => {
        if (!obstacle.unturn || centre.distanceTo(obstacle.centre) > obstacle.reach + 0.06) return false;
        const gap = clearanceFrom(obstacle, centre);
        return gap < 0.06 && normal.dot(toEye) > 0.2 && normal.dot(toSeam) > 0.1;
      });
    },
  };
}

/** Slabs back away as one rigid piece, so their plates never crush into each other. */
function moveSlabOffFlightPath(frame: CrustFrame, mesh: MeshWriter, bodies: LooseBody[]): void {
  const away = new Vector3();
  const worst = new Vector3();
  for (let pass = 0; pass < 5; pass++) {
    let deepest = 0;
    for (const body of bodies) {
      const depth = intrusion(frame, mesh, body, away);
      if (depth > deepest) {
        deepest = depth;
        worst.copy(away);
      }
    }
    if (deepest === 0) return;
    for (const body of bodies) body.disp.addScaledVector(worst, deepest);
  }
}

/**
 * Loose pieces slide around the path instead of straight back: behind them is solid crust, but above
 * and below the world curves away. The last passes back off directly, which always succeeds.
 */
function slidePastFlightPath(frame: CrustFrame, mesh: MeshWriter, body: LooseBody): void {
  const away = new Vector3();
  // Around the path, square to the line from the path to the planet's centre.
  const around = new Vector3(frame.seamMid.y, -frame.seamMid.x, 0).normalize();
  if (around.dot(away.addVectors(body.pivot, body.disp).sub(frame.seamMid)) < 0) around.negate();
  for (let pass = 0; pass < 16; pass++) {
    const depth = intrusion(frame, mesh, body, away);
    if (depth <= 0) return;
    if (pass < 13) away.addScaledVector(around, 2).normalize();
    body.disp.addScaledVector(away, depth);
  }
}

/** Border and top tessellation: fine where the camera can look, coarse on the far side. */
function spacingAt(dir: Vector3, pole: Vector3, view: Vector3): number {
  const facing = Math.max(dir.dot(pole), dir.dot(view) + 0.1);
  return lerp(0.0125, 0.05, smoothstep(0.1, -0.5, facing));
}

/**
 * Scales a plate's travel until it clears the flight path and the seam's core. The camera flies
 * through this gap, so nothing may drift into it at any point of the fracture.
 */
function createClearance(frame: CrustFrame): (pivot: Vector3, disp: Vector3, reach: number) => void {
  const at = new Vector3();
  const axis = new Vector3(0, 0, 1);
  const margin = 0.15;
  return (pivot, disp, reach) => {
    for (let attempt = 0; attempt < 24; attempt++) {
      at.copy(pivot).add(disp).sub(frame.seamMid);
      const beyondPlane = at.dot(frame.seamN) - reach * 0.6;
      at.addScaledVector(axis, -at.dot(axis));
      const beyondPath = at.length() - reach * 0.75;
      if (beyondPlane > margin * 0.8 && beyondPath > margin) return;
      disp.multiplyScalar(0.86);
    }
  };
}

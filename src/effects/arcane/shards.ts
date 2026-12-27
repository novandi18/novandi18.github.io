import { BufferAttribute, BufferGeometry } from 'three';
import { clamp, lerp } from '../../utils/math';
import { createRng, type Rng } from '../../utils/rng';

/** Values of `aPart.x`, matched in shard.frag.glsl. */
export const PART = { face: 0, back: 1, rim: 2, lip: 3, broken: 4 } as const;

export interface ShardRingShape {
  /** All lengths are fractions of the ring's nominal radius. */
  inner: number;
  outer: number;
  thickness: number;
  /** Width of the bevel between a face and a rim. */
  bevel: number;
  /** Pieces around the turn and across the width, before jitter. */
  pieces: readonly [around: number, across: number];
  seed: number;
  /** Where the break starts, in turns. It runs both ways from there and meets on the far side. */
  origin: number;
  /**
   * `flat` lies in its plane like a washer. `hoop` is the same plate rolled into a band: its front
   * faces outward, and what was the outer rim points along -z.
   */
  form: 'flat' | 'hoop';
}

const TURN = Math.PI * 2;
/** Longest step along a rim, in radians: short enough that no chord shows at arm's length. */
const RIM_STEP = TURN / 540;

/** Point on the unrolled plate: x is the angle, y the radius. */
type Flat = readonly [number, number];

const wrap = (angle: number): number => angle - TURN * Math.round(angle / TURN);

/** Keeps the side of `polygon` nearer to `a` than to `b`. */
function clip(polygon: Flat[], a: Flat, b: Flat): Flat[] {
  const nx = b[0] - a[0];
  const ny = b[1] - a[1];
  const limit = (nx * (a[0] + b[0]) + ny * (a[1] + b[1])) / 2;
  const side = (p: Flat): number => p[0] * nx + p[1] * ny - limit;
  const kept: Flat[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]!;
    const sp = side(p);
    const sq = side(q);
    if (sp <= 0) kept.push(p);
    if (sp < 0 !== sq < 0 && sp !== sq) {
      const t = sp / (sp - sq);
      kept.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]);
    }
  });
  return kept;
}

/** Corners shared by neighbouring pieces, merged so both sides of a crack use the very same numbers. */
class Corners {
  readonly at: Flat[] = [];
  private readonly cells = new Map<string, number>();

  id([angle, radius]: Flat): number {
    const a = angle - TURN * Math.floor(angle / TURN);
    const [i, j] = [Math.round(a * 1e4), Math.round(radius * 1e4)];
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const known = this.cells.get(`${(i + di + 62832) % 62832}:${j + dj}`);
        if (known === undefined) continue;
        const near = this.at[known]!;
        if (Math.hypot(wrap(near[0] - a), near[1] - radius) < 1e-4) return known;
      }
    }
    this.cells.set(`${i % 62832}:${j}`, this.at.length);
    this.at.push([a, radius]);
    return this.at.length - 1;
  }
}

/** One edge as a run of points from its lower to its higher corner, in ring space. */
function traceEdge(a: Flat, b: Flat, onRim: boolean, rng: Rng): Flat[] {
  const turn = wrap(b[0] - a[0]);
  const rise = b[1] - a[1];
  const span = Math.hypot(turn * a[1], rise);
  const count = onRim ? Math.max(1, Math.ceil(Math.abs(turn) / RIM_STEP)) : Math.max(2, Math.ceil(span / 0.0075));
  // Metal tears in short straight runs: a few kinks, not a smooth wander.
  const kinks = Array.from({ length: Math.max(1, Math.round(span / 0.022)) }, () => rng.range(-1, 1));
  const points: Flat[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    let angle = a[0] + turn * t;
    let radius = a[1] + rise * t;
    if (!onRim && i > 0 && i < count) {
      const k = t * (kinks.length + 1);
      const left = Math.floor(k);
      const kink = (n: number): number => (n <= 0 || n > kinks.length ? 0 : kinks[n - 1]!);
      const off = lerp(kink(left), kink(left + 1), k - left) * Math.min(0.0065, span * 0.09);
      angle += (-rise / span) * off;
      radius += (turn * a[1] * off) / span;
    }
    points.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return points;
}

/**
 * A solid ring, already cut into pieces that fit together exactly.
 *
 * Attributes: `aPlane` = place on the flat plate, whatever the form; `aWall` = where a side faces on that plate; `aPart` = (PART kind, 0..1 across the facet, facet width, distance to the nearest
 * break), `aShard` = (pivot, seed), `aFate` = (tumble axis, moment it lets go 0..1).
 */
export function createShardRing(shape: ShardRingShape): BufferGeometry {
  const { inner, outer, thickness, bevel, pieces, seed, origin, form } = shape;
  const rng = createRng(seed);
  const [around, across] = pieces;
  const sites: Flat[] = [];
  for (let i = 0; i < around; i++) {
    for (let j = 0; j < across; j++) {
      // Rows are staggered like brickwork, or the cracks would line up into spokes.
      const angle = ((i + 0.5 + (j % 2) * 0.5 + rng.range(-0.34, 0.34)) / around) * TURN;
      sites.push([angle, lerp(inner, outer, (j + 0.5 + rng.range(-0.36, 0.36)) / across)]);
    }
  }

  const corners = new Corners();
  const edges = new Map<string, Flat[]>();
  const reach = (TURN / around) * 3;
  const half = thickness / 2;
  const position: number[] = [];
  const normal: number[] = [];
  const plane: number[] = [];
  const wall: number[] = [];
  const part: number[] = [];
  const shard: number[] = [];
  const fate: number[] = [];
  const index: number[] = [];

  const middle = (inner + outer) / 2;
  const place = (x: number, y: number, z: number): [number, number, number] => {
    if (form === 'flat') return [x, y, z];
    const r = Math.hypot(x, y);
    return [(x / r) * (middle + z), (y / r) * (middle + z), middle - r];
  };
  const turn = (x: number, y: number, [nx, ny, nz]: readonly [number, number, number]): [number, number, number] => {
    if (form === 'flat') return [nx, ny, nz];
    const r = Math.hypot(x, y);
    const [ex, ey] = [x / r, y / r];
    const out = nx * ex + ny * ey;
    const along = ny * ex - nx * ey;
    return [nz * ex - along * ey, nz * ey + along * ex, -out];
  };

  for (const site of sites) {
    let cell: Flat[] = [
      [site[0] - reach, inner],
      [site[0] + reach, inner],
      [site[0] + reach, outer],
      [site[0] - reach, outer],
    ];
    for (const other of sites) {
      const apart = wrap(other[0] - site[0]);
      if (other === site || Math.abs(apart) > reach * 2) continue;
      cell = clip(cell, site, [site[0] + apart, other[1]]);
    }
    // Counter-clockwise seen from the front, which the strip's own orientation is not.
    cell.reverse();
    const ids = cell.map((p) => corners.id(p)).filter((id, i, all) => id !== all[(i + 1) % all.length]);
    if (ids.length < 3) continue;

    // The outline, with a note for every point's outgoing edge: rim or crack.
    const loop: Array<{ x: number; y: number; rim: 0 | 1 | -1 }> = [];
    ids.forEach((id, k) => {
      const next = ids[(k + 1) % ids.length]!;
      const [low, high] = [Math.min(id, next), Math.max(id, next)];
      const a = corners.at[low]!;
      const b = corners.at[high]!;
      const onRim = Math.abs(a[1] - b[1]) < 1e-6 && (Math.abs(a[1] - inner) < 1e-6 || Math.abs(a[1] - outer) < 1e-6);
      const key = `${low}:${high}`;
      let run = edges.get(key);
      if (!run) {
        run = traceEdge(a, b, onRim, rng);
        edges.set(key, run);
      }
      const rim = onRim ? (a[1] > (inner + outer) / 2 ? 1 : -1) : 0;
      const points = id === low ? run : [...run].reverse();
      for (const [x, y] of points.slice(0, -1)) loop.push({ x, y, rim });
    });
    const count = loop.length;

    let cx = 0;
    let cy = 0;
    for (const { x, y } of loop) {
      cx += x / count;
      cy += y / count;
    }
    const pivot = place(cx, cy, 0);
    const own = rng.next();
    const axis = rng.unitVector();
    // Half a turn away lets go last. The unevenness is what makes it a break and not a wave.
    const away = Math.abs(wrap(Math.atan2(cy, cx) - origin * TURN)) / Math.PI;
    const start = clamp(away * 0.82 + rng.range(-0.09, 0.18));
    const vertex = (x: number, y: number, z: number, n: readonly [number, number, number], p: readonly [number, number, number, number]): number => {
      position.push(...place(x, y, z));
      normal.push(...turn(x, y, n));
      plane.push(x, y);
      wall.push(n[0], n[1]);
      part.push(...p);
      shard.push(...pivot, own);
      fate.push(...axis, start);
      return position.length / 3 - 1;
    };
    /** The bevel eats into both faces along the rims only. */
    const tuck = (x: number, y: number): Flat => {
      const r = Math.hypot(x, y);
      const k = clamp(r, inner + bevel, outer - bevel) / r;
      return [x * k, y * k];
    };
    /** Distance from a point to the nearest crack, for the light that leaks along it. */
    const toCrack = (x: number, y: number): number => {
      let best = Infinity;
      for (const p of loop) if (p.rim === 0) best = Math.min(best, Math.hypot(p.x - x, p.y - y));
      return Math.min(best, 1);
    };

    // --- Faces. A ring of points halfway in carries the distance to the crack across the piece.
    for (const [kind, z, facing] of [[PART.face, half, 1], [PART.back, -half, -1]] as const) {
      const n = [0, 0, facing] as const;
      const rimLoop = loop.map(({ x, y, rim }, i) => {
        const [tx, ty] = tuck(x, y);
        const crack = rim === 0 || loop[(i + count - 1) % count]!.rim === 0;
        return vertex(tx, ty, z, n, [kind, 0, 0, crack ? 0 : toCrack(tx, ty)]);
      });
      const midLoop = loop.map(({ x, y }) => {
        const [mx, my] = tuck(lerp(x, cx, 0.45), lerp(y, cy, 0.45));
        return vertex(mx, my, z, n, [kind, 0, 0, toCrack(mx, my)]);
      });
      const hub = vertex(cx, cy, z, n, [kind, 0, 0, toCrack(cx, cy)]);
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        const [a, b, c, d] = [rimLoop[i]!, rimLoop[j]!, midLoop[i]!, midLoop[j]!];
        if (facing > 0) index.push(a, b, c, b, d, c, c, d, hub);
        else index.push(b, a, c, d, b, c, d, c, hub);
      }
    }

    // --- Sides: machined and bevelled along a rim, raw where the piece tore.
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % count]!;
      const [pt, qt] = [tuck(p.x, p.y), tuck(q.x, q.y)];
      const strip = (a: Flat, b: Flat, za: number, c: Flat, d: Flat, zc: number, kind: number, tilt: number): void => {
        const width = Math.hypot(a[0] - c[0], a[1] - c[1], za - zc);
        let na: [number, number, number];
        let nb: [number, number, number];
        if (p.rim !== 0) {
          const out = (at: Flat): [number, number, number] => {
            const r = Math.hypot(at[0], at[1]) * p.rim;
            const flat = Math.sqrt(1 - tilt * tilt);
            return [(at[0] / r) * flat, (at[1] / r) * flat, tilt];
          };
          na = out(a);
          nb = out(b);
        } else {
          const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          na = [(b[1] - a[1]) / length, (a[0] - b[0]) / length, 0];
          nb = na;
        }
        const v0 = vertex(a[0], a[1], za, na, [kind, 0, width, 0]);
        const v1 = vertex(b[0], b[1], za, nb, [kind, 0, width, 0]);
        const v2 = vertex(c[0], c[1], zc, na, [kind, 1, width, 0]);
        const v3 = vertex(d[0], d[1], zc, nb, [kind, 1, width, 0]);
        index.push(v0, v2, v1, v1, v2, v3);
      };
      const [pf, qf]: [Flat, Flat] = [[p.x, p.y], [q.x, q.y]];
      if (p.rim === 0) strip(pt, qt, half, pt, qt, -half, PART.broken, 0);
      else {
        strip(pt, qt, half, pf, qf, half - bevel, PART.lip, Math.SQRT1_2);
        strip(pf, qf, half - bevel, pf, qf, bevel - half, PART.rim, 0);
        strip(pf, qf, bevel - half, pt, qt, -half, PART.lip, -Math.SQRT1_2);
        // Where a crack meets the rim, the bevel leaves the torn wall short of the edge.
        const cap = (tip: Flat, root: Flat, way: 1 | -1): void => {
          const length = Math.hypot(qf[0] - pf[0], qf[1] - pf[1]) || 1;
          const n = [(way * (qf[0] - pf[0])) / length, (way * (qf[1] - pf[1])) / length, 0] as const;
          const at = (point: Flat, z: number): number => vertex(point[0], point[1], z, n, [PART.broken, 0.5 - z / thickness, thickness, 0]);
          const [a, b, c, d] = [at(root, half), at(tip, half - bevel), at(tip, bevel - half), at(root, -half)];
          if (way < 0) index.push(a, c, b, a, d, c);
          else index.push(a, b, c, a, c, d);
        };
        if (loop[(i + count - 1) % count]!.rim === 0) cap(pf, pt, -1);
        if (q.rim === 0) cap(qf, qt, 1);
      }
    });
  }

  const geometry = new BufferGeometry();
  const attribute = (name: string, data: number[], size: number): void => {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
  };
  attribute('position', position, 3);
  attribute('normal', normal, 3);
  attribute('aPlane', plane, 2);
  attribute('aWall', wall, 2);
  attribute('aPart', part, 4);
  attribute('aShard', shard, 4);
  attribute('aFate', fate, 4);
  geometry.setIndex(index);
  return geometry;
}

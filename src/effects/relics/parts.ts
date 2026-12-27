import { BufferAttribute, BufferGeometry, Euler, Matrix4, Vector3 } from 'three';

/**
 * Vocabulary the relics are forged from. Every part is described once and used twice: as a bevelled
 * mesh (this file), whose edges the multisampled target can smooth, and as a distance field
 * (field.ts), through which the relic shadows itself. Lengths are in relic units: about 1 from the
 * middle of a relic to its tips.
 */
export type Substance = 'bronze' | 'gold' | 'glass' | 'light';

interface Placement {
  at?: readonly [number, number, number];
  /** Euler angles in degrees, applied x, y, z. */
  turn?: readonly [number, number, number];
}

interface Finish {
  substance?: Substance;
  /** Lines cut along the edges, a running text down the middle, or a graduated scale. */
  engraving?: 'lines' | 'text' | 'scale';
  /** Inlay that carries the relic's own light instead of gold. */
  luminous?: boolean;
  /** Small or moving parts that need not darken the others. */
  shadowless?: boolean;
}

/** How a section narrows from start to end; `belly` keeps the middle full. */
interface Taper {
  taper?: readonly [number, number];
  belly?: number;
}

/** A bar along its own x, `across` in y, `thick` in z. All three are half sizes. */
export interface Bar extends Placement, Finish, Taper {
  kind: 'bar';
  size: readonly [number, number, number];
  bevel: number;
}

/** A bar bent around its own z, starting on +x. A `rise` turns it into a ramp. */
export interface Arc extends Placement, Finish, Taper {
  kind: 'arc';
  /** Radius of the centre line at the start and at the end. */
  radius: readonly [number, number];
  /** Degrees; 360 closes the ring. */
  sweep: number;
  across: number;
  thick: number;
  bevel: number;
  rise?: number;
}

/** A round plate facing its own z. `dome` bulges both faces. */
export interface Disc extends Placement, Finish {
  kind: 'disc';
  radius: number;
  thick: number;
  bevel: number;
  dome?: number;
}

/** A sphere, for whatever burns inside. */
export interface Orb extends Placement, Finish {
  kind: 'orb';
  radius: number;
}

export type Part = Bar | Arc | Disc | Orb;

export const SUBSTANCES: readonly Substance[] = ['bronze', 'gold', 'glass', 'light'];
const ENGRAVINGS = ['lines', 'text', 'scale'] as const;
/** What a vertex belongs to: a broad face, a narrow side, an end, or the bevel between them. */
const FACE = { broad: 0, side: 1, end: 2, bevel: 3 } as const;

const CORNER = 3;
const TAU = Math.PI * 2;

export const placement = (part: Part): Matrix4 => {
  const [x = 0, y = 0, z = 0] = part.turn ?? [];
  const degrees = Math.PI / 180;
  return new Matrix4()
    .makeRotationFromEuler(new Euler(x * degrees, y * degrees, z * degrees, 'XYZ'))
    .setPosition(...(part.at ?? [0, 0, 0]));
};

/** Section width at `t` along a part, as a share of its full width. The shader repeats this formula. */
export function widthAt({ taper = [1, 1], belly = 0 }: Taper, t: number): number {
  const straight = taper[0] + (taper[1] - taper[0]) * t;
  return straight + (1 - straight) * belly * Math.sin(Math.PI * t);
}

class Builder {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly tangent: number[] = [];
  /** Along, across, half width across, half length: the plane an engraver works in. */
  readonly surface: number[] = [];
  /** Part index, substance, engraving (0 none), face. */
  readonly part: number[] = [];
  readonly index: number[] = [];

  vertex(p: Vector3, n: Vector3, t: Vector3, surface: readonly [number, number, number, number], tags: readonly number[]): number {
    const at = this.position.length / 3;
    this.position.push(p.x, p.y, p.z);
    const [nl, tl] = [n.length() || 1, t.length() || 1];
    this.normal.push(n.x / nl, n.y / nl, n.z / nl);
    this.tangent.push(t.x / tl, t.y / tl, t.z / tl);
    this.surface.push(...surface);
    this.part.push(...tags);
    return at;
  }

  /** Quads between two rows of equal length, wound so that they face along their normals. */
  strip(a: readonly number[], b: readonly number[]): void {
    for (let i = 0; i + 1 < a.length; i++) {
      const [p, q, r, s] = [a[i]!, a[i + 1]!, b[i]!, b[i + 1]!];
      this.face(p, r, q);
      this.face(q, r, s);
    }
  }

  face(a: number, b: number, c: number): void {
    const p = (i: number): Vector3 => new Vector3().fromArray(this.position, i * 3);
    const out = p(b).sub(p(a)).cross(p(c).sub(p(a)));
    if (out.lengthSq() < 1e-16) return;
    const wanted = new Vector3().fromArray(this.normal, a * 3).add(new Vector3().fromArray(this.normal, b * 3));
    if (out.dot(wanted) >= 0) this.index.push(a, b, c);
    else this.index.push(a, c, b);
  }
}

/** One point of a rounded rectangle: place and normal in the section, and the face it lies on. */
interface SectionPoint {
  u: number;
  v: number;
  nu: number;
  nv: number;
  face: number;
}

/** The section as open runs of points, one per face and one per rounded corner. */
function section(b: number, c: number, r: number): SectionPoint[][] {
  const runs: SectionPoint[][] = [];
  const sides = [
    { from: [-b + r, c], to: [b - r, c], n: [0, 1], face: FACE.broad },
    { from: [b, c - r], to: [b, -c + r], n: [1, 0], face: FACE.side },
    { from: [b - r, -c], to: [-b + r, -c], n: [0, -1], face: FACE.broad },
    { from: [-b, -c + r], to: [-b, c - r], n: [-1, 0], face: FACE.side },
  ] as const;
  sides.forEach((side, k) => {
    // Four spans across a face, so that light falling off along it is not lost between its edges.
    const steps = side.face === FACE.broad ? 4 : 1;
    runs.push(
      Array.from({ length: steps + 1 }, (_, i) => ({
        u: side.from[0]! + ((side.to[0]! - side.from[0]!) * i) / steps,
        v: side.from[1]! + ((side.to[1]! - side.from[1]!) * i) / steps,
        nu: side.n[0]!, nv: side.n[1]!, face: side.face,
      })),
    );
    const next = sides[(k + 1) % 4]!;
    const cu = side.to[0]! - side.n[0]! * r;
    const cv = side.to[1]! - side.n[1]! * r;
    runs.push(
      Array.from({ length: CORNER + 1 }, (_, i) => {
        const w = (i / CORNER) * (Math.PI / 2);
        const nu = side.n[0]! * Math.cos(w) + next.n[0]! * Math.sin(w);
        const nv = side.n[1]! * Math.cos(w) + next.n[1]! * Math.sin(w);
        return { u: cu + nu * r, v: cv + nv * r, nu, nv, face: FACE.bevel };
      }),
    );
  });
  return runs;
}

/** Centre line of a bar or an arc: place, direction and the two axes of the section at `t`. */
function spine(part: Bar | Arc): { length: number; closed: boolean; steps: number; at(t: number): { p: Vector3; t: Vector3; u: Vector3; v: Vector3 } } {
  if (part.kind === 'bar') {
    const [a] = part.size;
    return {
      length: 2 * a,
      closed: false,
      steps: 6,
      at: (t) => ({ p: new Vector3((t * 2 - 1) * a, 0, 0), t: new Vector3(1, 0, 0), u: new Vector3(0, 1, 0), v: new Vector3(0, 0, 1) }),
    };
  }
  const sweep = (part.sweep * Math.PI) / 180;
  const [r0, r1] = part.radius;
  const rise = part.rise ?? 0;
  return {
    length: Math.hypot(((r0 + r1) / 2) * sweep, rise),
    closed: part.sweep >= 360 && rise === 0,
    steps: Math.max(8, Math.ceil(sweep / 0.045)),
    at: (t) => {
      const angle = sweep * t;
      const r = r0 + (r1 - r0) * t;
      const u = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      // The section stays upright: a ramp climbs, but its floor is level from wall to wall.
      const along = new Vector3(-Math.sin(angle) * r * sweep, Math.cos(angle) * r * sweep, rise).normalize();
      return { p: u.clone().multiplyScalar(r).setZ(rise * t), t: along, u, v: new Vector3().crossVectors(u, along).normalize() };
    },
  };
}

function addSweep(out: Builder, part: Bar | Arc, tags: readonly [number, number, number]): void {
  const line = spine(part);
  const [b, c] = part.kind === 'bar' ? [part.size[1], part.size[2]] : [part.across, part.thick];
  const r = part.bevel;
  /** Stations along the part, with how far the section has drawn in at the rounded ends. */
  const stations: Array<{ t: number; inset: number; lean: number }> = [];
  const rounding = line.closed ? 0 : r / line.length;
  if (!line.closed) {
    for (let i = 0; i <= CORNER; i++) {
      const w = (i / CORNER) * (Math.PI / 2);
      stations.push({ t: rounding * (1 - Math.sin(w)), inset: r * (1 - Math.cos(w)), lean: -Math.sin(w) });
    }
  }
  for (let i = line.closed ? 0 : 1; i <= line.steps - (line.closed ? 0 : 1); i++) {
    stations.push({ t: rounding + (1 - 2 * rounding) * (i / line.steps), inset: 0, lean: 0 });
  }
  if (!line.closed) {
    for (let i = 0; i <= CORNER; i++) {
      const w = (i / CORNER) * (Math.PI / 2);
      stations.push({ t: 1 - rounding * (1 - Math.sin(w)), inset: r * (1 - Math.cos(w)), lean: Math.sin(w) });
    }
    stations.sort((x, y) => x.t - y.t);
  }

  const rows: number[][][] = [];
  const point = new Vector3();
  const normal = new Vector3();
  stations.forEach(({ t, inset, lean }) => {
    const frame = line.at(t);
    const width = widthAt(part, t);
    const bt = Math.max(b * width, r * 1.05);
    const ct = Math.max(c * (part.kind === 'bar' ? width : Math.min(1, 0.45 + 0.55 * width)), r * 1.05);
    const h = 1e-3;
    const slope = ((widthAt(part, Math.min(t + h, 1)) - widthAt(part, Math.max(t - h, 0))) * b) / (2 * h * line.length);
    const runs = section(bt, ct, r).map((run) =>
      run.map((s) => {
        const nx = Math.abs(lean);
        const keep = Math.sqrt(Math.max(1 - nx * nx, 0));
        point.copy(frame.p)
          .addScaledVector(frame.u, s.u - Math.sign(s.u) * Math.min(inset, Math.abs(s.u)))
          .addScaledVector(frame.v, s.v - Math.sign(s.v) * Math.min(inset, Math.abs(s.v)));
        normal.set(0, 0, 0).addScaledVector(frame.u, s.nu * keep).addScaledVector(frame.v, s.nv * keep)
          .addScaledVector(frame.t, lean - Math.abs(s.nu) * slope * keep);
        const broad = s.face === FACE.broad || (s.face === FACE.bevel && Math.abs(s.nv) > Math.abs(s.nu));
        const surface = [(t - 0.5) * line.length, broad ? s.u : s.v, broad ? bt : ct, line.length / 2] as const;
        return out.vertex(point, normal, frame.t, surface, [...tags, Math.abs(lean) < 1e-6 ? s.face : FACE.bevel]);
      }),
    );
    rows.push(runs);
  });
  for (let i = 0; i + 1 < rows.length; i++) rows[i]!.forEach((run, k) => out.strip(run, rows[i + 1]![k]!));
  if (line.closed) return;

  for (const end of [0, 1] as const) {
    const frame = line.at(end);
    const width = widthAt(part, end);
    const bt = Math.max(b * width, r * 1.05) - r;
    const ct = Math.max(c * (part.kind === 'bar' ? width : Math.min(1, 0.45 + 0.55 * width)), r * 1.05) - r;
    normal.copy(frame.t).multiplyScalar(end === 0 ? -1 : 1);
    const corners = [[-bt, -ct], [bt, -ct], [-bt, ct], [bt, ct]].map(([u, v]) => {
      point.copy(frame.p).addScaledVector(frame.u, u!).addScaledVector(frame.v, v!);
      return out.vertex(point, normal, frame.u, [u!, v!, ct + r, bt + r], [...tags, FACE.end]);
    });
    out.strip([corners[0]!, corners[1]!], [corners[2]!, corners[3]!]);
  }
}

function addDisc(out: Builder, part: Disc, tags: readonly [number, number, number]): void {
  const { radius, thick, bevel: r, dome = 0 } = part;
  const around = 128;
  const rings = 14;
  const profile: Array<{ r: number; z: number; nr: number; nz: number; face: number }> = [];
  for (let i = 0; i <= rings; i++) {
    const x = ((radius - r) * i) / rings;
    const s = x / radius;
    profile.push({ r: x, z: thick + dome * (1 - s * s), nr: (2 * dome * s) / radius, nz: 1, face: FACE.broad });
  }
  const lip = profile[rings]!.z;
  const tilt = Math.atan2(profile[rings]!.nr, 1);
  for (let i = 0; i <= CORNER; i++) {
    const w = tilt + (i / CORNER) * (Math.PI / 2 - tilt);
    profile.push({ r: radius - r + r * Math.sin(w), z: lip - r + r * Math.cos(w), nr: Math.sin(w), nz: Math.cos(w), face: FACE.bevel });
  }
  profile.push({ r: radius, z: lip - r, nr: 1, nz: 0, face: FACE.side });
  profile.push({ r: radius, z: -(lip - r), nr: 1, nz: 0, face: FACE.side });
  for (let i = profile.length - 3; i >= 0; i--) {
    const p = profile[i]!;
    profile.push({ ...p, z: -p.z, nz: -p.nz });
  }
  const point = new Vector3();
  const normal = new Vector3();
  const tangent = new Vector3();
  const rows = profile.map((p) =>
    Array.from({ length: around + 1 }, (_, i) => {
      const angle = (i / around) * TAU;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      point.set(p.r * cos, p.r * sin, p.z);
      normal.set(p.nr * cos, p.nr * sin, p.nz);
      tangent.set(-sin, cos, 0);
      // On the face the engraver measures from the rim inward; angle is carried as arc length at the rim.
      const surface = p.face === FACE.side ? ([angle * radius, p.z, lip, 1e3] as const) : ([angle * radius, p.r, radius, 1e3] as const);
      return out.vertex(point, normal, tangent, surface, [...tags, p.face]);
    }),
  );
  for (let i = 0; i + 1 < rows.length; i++) {
    if (profile[i]!.r === profile[i + 1]!.r && profile[i]!.z === profile[i + 1]!.z) continue;
    out.strip(rows[i]!, rows[i + 1]!);
  }
}

function addOrb(out: Builder, part: Orb, tags: readonly [number, number, number]): void {
  const [around, rows] = [40, 20];
  const point = new Vector3();
  const normal = new Vector3();
  const tangent = new Vector3();
  const grid = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: around + 1 }, (_, i) => {
      const [angle, fall] = [(i / around) * TAU, (j / rows) * Math.PI];
      normal.set(Math.sin(fall) * Math.cos(angle), Math.sin(fall) * Math.sin(angle), Math.cos(fall));
      tangent.set(-Math.sin(angle), Math.cos(angle), 0);
      return out.vertex(point.copy(normal).multiplyScalar(part.radius), normal, tangent, [0, 0, part.radius, part.radius], [...tags, FACE.broad]);
    }),
  );
  for (let j = 0; j < rows; j++) out.strip(grid[j]!, grid[j + 1]!);
}

/** All parts in one mesh, each in its own space: `aPart.x` is the pose the shader puts it in. */
export function createRelicGeometry(parts: readonly Part[]): BufferGeometry {
  const out = new Builder();
  parts.forEach((part, i) => {
    const engraving = part.engraving ? ENGRAVINGS.indexOf(part.engraving) + 1 : 0;
    const tags = [i, SUBSTANCES.indexOf(part.substance ?? 'bronze') + (part.luminous ? 0.5 : 0), engraving] as const;
    if (part.kind === 'disc') addDisc(out, part, tags);
    else if (part.kind === 'orb') addOrb(out, part, tags);
    else addSweep(out, part, tags);
  });
  const geometry = new BufferGeometry();
  const attribute = (values: number[], size: number): BufferAttribute => new BufferAttribute(new Float32Array(values), size);
  geometry.setAttribute('position', attribute(out.position, 3));
  geometry.setAttribute('normal', attribute(out.normal, 3));
  geometry.setAttribute('aTangent', attribute(out.tangent, 3));
  geometry.setAttribute('aSurface', attribute(out.surface, 4));
  geometry.setAttribute('aPart', attribute(out.part, 4));
  geometry.setIndex(out.index);
  geometry.computeBoundingSphere();
  return geometry;
}

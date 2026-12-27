import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, Sphere, Vector3, Vector4 } from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import { createRng, type Rng } from '../../../utils/rng';
import { SEAM } from '../shot';
import common from './common.glsl?raw';
import core from './core.glsl?raw';
import vertex from './arcs.vert.glsl?raw';
import type { SeamField } from './field';
import fragment from './line.frag.glsl?raw';
import { glowMaterial, seamUniforms } from './materials';
import ribbon from './ribbon.glsl?raw';

const ARCS = 9;

type Point = [number, number, number, number]; // u from the core to the struck world, offset x, y, z

interface Bolt {
  points: Point[];
  weight: number;
  /** Growth order of the first point, so branches light up after the trunk reaches them. */
  start: number;
}

/** Midpoint displacement: fractal at every scale, unlike noise-bent curves. */
function fracture(a: Point, b: Point, displacement: number, depth: number, rng: Rng): Point[] {
  let points: Point[] = [a, b];
  let amount = displacement;
  for (let level = 0; level < depth; level++) {
    const next: Point[] = [points[0]!];
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1]!;
      const q = points[i]!;
      const t = rng.range(0.38, 0.62);
      next.push([
        p[0] + (q[0] - p[0]) * t,
        p[1] + (q[1] - p[1]) * t + rng.gaussian() * amount * 0.25,
        p[2] + (q[2] - p[2]) * t + rng.gaussian() * amount,
        p[3] + (q[3] - p[3]) * t + rng.gaussian() * amount * 0.7,
      ]);
      next.push(q);
    }
    points = next;
    amount *= 0.53;
  }
  return points;
}

/** Trunk, then branches that leave it forward, then twigs: each generation thinner and shorter. */
function buildBolt(rng: Rng): Bolt[] {
  const trunk = fracture([0, 0, 0, 0], [1, 0, 0, 0], 0.052, 7, rng);
  const bolts: Bolt[] = [{ points: trunk, weight: 1, start: 0 }];
  const grow = (parent: Bolt, count: number, scale: number, weight: number, depth: number): void => {
    for (let k = 0; k < count; k++) {
      const at = Math.floor(rng.range(0.08, 0.8) * parent.points.length);
      const from = parent.points[at]!;
      const length = scale * rng.range(0.5, 1.2);
      const angle = rng.range(0, Math.PI * 2);
      const to: Point = [
        Math.min(from[0] + length * rng.range(0.35, 0.8), 0.97),
        from[1],
        from[2] + Math.cos(angle) * length * 0.30,
        from[3] + Math.sin(angle) * length * 0.2,
      ];
      const child: Bolt = {
        points: fracture(from, to, length * 0.042, depth, rng),
        weight: weight * rng.range(0.7, 1.1),
        start: from[0],
      };
      bolts.push(child);
      if (depth > 4) grow(child, 3, scale * 0.45, weight * 0.5, depth - 1);
    }
  };
  grow(bolts[0]!, 11, 0.5, 0.5, 6);
  return bolts;
}

export function createArcs(ctx: ModuleContext, field: SeamField) {
  const rng = createRng(ctx.seed * 977 + 31);
  const point: number[] = [];
  const before: number[] = [];
  const after: number[] = [];
  const info: number[] = [];
  const index: number[] = [];
  const arcs: Vector4[] = [];

  for (let arc = 0; arc < ARCS; arc++) {
    const side = arc % 2 === 0 ? -1 : 1;
    arcs.push(new Vector4(rng.range(-0.66, 0.66), rng.range(0.04, 0.42), side, ((arc * 4) % ARCS) / ARCS + rng.range(0, 0.05)));
    for (const bolt of buildBolt(rng)) {
      const last = bolt.points.length - 1;
      bolt.points.forEach((p, i) => {
        const base = point.length / 4;
        for (const edge of [-1, 1]) {
          // Every line thins toward its tip; the trunk keeps enough weight to visibly land.
          const taper = 1 - (bolt.weight === 1 ? 0.45 : 0.75) * (i / last);
          point.push(...p);
          before.push(...bolt.points[Math.max(0, i - 1)]!);
          after.push(...bolt.points[Math.min(last, i + 1)]!);
          info.push(edge, bolt.weight * taper, arc, bolt.start + (p[0] - bolt.start) * 1.2);
        }
        if (i < last) index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      });
    }
  }

  const geometry = new BufferGeometry();
  // three needs a `position`; the shader builds the real one from the bolt axis.
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((point.length / 4) * 3), 3));
  geometry.setAttribute('aPoint', new Float32BufferAttribute(point, 4));
  geometry.setAttribute('aBefore', new Float32BufferAttribute(before, 4));
  geometry.setAttribute('aAfter', new Float32BufferAttribute(after, 4));
  geometry.setAttribute('aInfo', new Float32BufferAttribute(info, 4));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(...SEAM.mid), 1.4);

  const material = glowMaterial({
    defines: { ARC_COUNT: ARCS },
    uniforms: { ...seamUniforms(ctx, field), uArc: { value: arcs }, uArcGain: { value: 2.4 } },
    vertexShader: `${common}\n${core}\n${ribbon}\n${vertex}`,
    fragmentShader: fragment,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 30;
  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

import { DoubleSide, Mesh } from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import { createRng } from '../../../utils/rng';
import common from './common.glsl?raw';
import core from './core.glsl?raw';
import type { SeamField } from './field';
import { glowMaterial, seamUniforms } from './materials';
import ribbon from './ribbon.glsl?raw';
import { instanced, ribbonGeometry } from './ribbonGeometry';
import fragment from './strands.frag.glsl?raw';
import vertex from './strands.vert.glsl?raw';

const FIBRES = 300;
const CORE = 34;
const TENDRILS = 210;
const SEGMENTS = 420;

/** Every luminous line of the rift: veil fibres, the hot braided core and the straining tendrils. */
export function createStrands(ctx: ModuleContext, field: SeamField) {
  const rng = createRng(ctx.seed * 101 + 7);
  const count = FIBRES + CORE + TENDRILS;
  const path = new Float32Array(count * 4);
  const look = new Float32Array(count * 4);
  const extra = new Float32Array(count * 4);
  let i = 0;
  const push = (a: number[], b: number[], c: number[]): void => {
    path.set(a, i * 4);
    look.set(b, i * 4);
    extra.set(c, i * 4);
    i++;
  };

  // Fibres come in uneven bunches: evenly spaced lines would read as a comb.
  const bunches = Array.from({ length: 26 }, () => ({
    z: rng.gaussian() * 0.2,
    kind: Math.floor(rng.next() * 3),
    spread: 0.008 + 0.05 * rng.next() ** 2,
  }));
  for (let k = 0; k < FIBRES; k++) {
    const bunch = bunches[Math.floor(rng.next() ** 1.4 * bunches.length)]!;
    const half = rng.range(0.35, 1.25);
    push(
      [rng.gaussian() * 0.42, half, bunch.z + rng.gaussian() * bunch.spread, bunch.kind],
      [rng.next(), 0.25 + 1.5 * rng.next() ** 3, 0.0009 + 0.0011 * rng.next() ** 2, 0.05 + 0.16 * rng.next()],
      [rng.next() < 0.5 ? -1 : 1, 0, 0, 0],
    );
  }
  for (let k = 0; k < CORE; k++) {
    // One dominant filament, a companion, and a retinue of hairlines: equal weights look like wire.
    const rank = k === 0 ? 1 : k === 1 ? 0.62 : 0.02 + 0.10 * rng.next() ** 2;
    push(
      [rng.range(-0.08, 0.08), 1.72 - 0.06 * k, 0.02, 3],
      [rng.next(), rank, k === 0 ? 0.0019 : k === 1 ? 0.0013 : 0.0008, k < 2 ? 0.07 : 0.10 + 0.30 * rng.next()],
      [k % 2 === 0 ? -1 : 1, (k / CORE) * Math.PI * 4 + rng.next(), 0, 0],
    );
  }
  let cluster = { y: 0, z: 0, seed: 0, sign: 1, fork: 0.2 };
  for (let k = 0; k < TENDRILS; k++) {
    if (k % 6 === 0) {
      cluster = {
        y: rng.gaussian() * 0.4,
        z: rng.gaussian() * 0.16 + 0.08,
        seed: rng.next(),
        sign: Math.floor(k / 6) % 2 === 0 ? -1 : 1,
        fork: rng.range(0.05, 0.4),
      };
    }
    const middle = Math.exp(-cluster.y * cluster.y * 3);
    push(
      [cluster.y, rng.range(0.4, 1.5), cluster.z, 4],
      [rng.next(), 0.3 + 1.1 * rng.next() ** 2, 0.0007 + 0.0007 * rng.next(), 0],
      [cluster.sign, cluster.fork + 0.3 * rng.next(), cluster.sign * (0.5 + 0.75 * middle * rng.next()), cluster.seed],
    );
  }

  const geometry = ribbonGeometry(SEGMENTS, count);
  geometry.setAttribute('aPath', instanced(path, 4));
  geometry.setAttribute('aLook', instanced(look, 4));
  geometry.setAttribute('aExtra', instanced(extra, 4));
  const material = glowMaterial({
    uniforms: {
      ...seamUniforms(ctx, field),
      uFibreGain: { value: 0.8 },
      uCoreGain: { value: 6 },
      uTendrilGain: { value: 3.2 },
    },
    vertexShader: `${common}\n${core}\n${ribbon}\n${vertex}`,
    fragmentShader: fragment,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 21;
  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

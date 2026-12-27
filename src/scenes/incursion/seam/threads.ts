import { DoubleSide, Mesh } from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import { createRng } from '../../../utils/rng';
import common from './common.glsl?raw';
import type { SeamField } from './field';
import fragment from './line.frag.glsl?raw';
import { glowMaterial, seamUniforms } from './materials';
import ribbon from './ribbon.glsl?raw';
import { instanced, ribbonGeometry } from './ribbonGeometry';
import vertex from './threads.vert.glsl?raw';

const LOOPS = 4;
const HAIRS = 5;
const RIM_SKEINS = 20;
const RIM_HAIRS = 7;
const SEGMENTS = 420;

/** Skeins around the rift and the torn rim of the tunnel. */
export function createThreads(ctx: ModuleContext, field: SeamField) {
  const rng = createRng(ctx.seed * 53 + 11);
  const count = LOOPS * HAIRS + RIM_SKEINS * RIM_HAIRS;
  const shape = new Float32Array(count * 4);
  const size = new Float32Array(count * 4);
  const group = new Float32Array(count);
  let i = 0;
  const push = (a: number[], b: number[], skein: number): void => {
    shape.set(a, i * 4);
    size.set(b, i * 4);
    group[i++] = skein;
  };

  // Each thread is a skein of hairlines around one shared loop; a lone line reads as a scratch.
  for (let g = 0; g < LOOPS; g++) {
    const seed = rng.next();
    const phase = rng.range(0, Math.PI * 2);
    const across = rng.range(0.34, 0.6);
    const deep = rng.range(0.5, 0.95);
    const y = rng.range(-0.4, 0.4);
    const turns = (g % 2 ? 1 : -1) * rng.range(0.9, 1.5);
    for (let k = 0; k < HAIRS; k++) {
      const strand = k / (HAIRS - 1) - 0.5;
      push(
        [0, seed, phase + strand * 0.09, k === 0 ? 1 : 0.25 + 0.45 * rng.next()],
        [across * (1 + strand * 0.1), deep * (1 + strand * 0.1), y + strand * 0.02, turns * (1 + strand * 0.05)],
        seed,
      );
    }
  }
  // Rim skeins sit at different depths, so the tunnel shows several mouths behind each other.
  for (let g = 0; g < RIM_SKEINS; g++) {
    const seed = rng.next();
    const phase = rng.range(0, Math.PI * 2);
    const depth = 0.42 - 0.95 * (g / (RIM_SKEINS - 1)) + rng.gaussian() * 0.04;
    const arc = (g % 2 ? 1 : -1) * rng.range(0.22, 0.6);
    const curl = rng.next() < 0.4 ? rng.range(0.15, 0.45) : 0;
    for (let k = 0; k < RIM_HAIRS; k++) {
      push(
        [1, rng.next(), phase + rng.gaussian() * 0.12, 0.16 + 0.75 * rng.next() ** 3],
        [0.03 + 0.10 * rng.gaussian(), depth + rng.gaussian() * 0.025, arc * rng.range(0.8, 1.15), curl * rng.range(0.4, 1.3)],
        seed,
      );
    }
  }
  const geometry = ribbonGeometry(SEGMENTS, count);
  geometry.setAttribute('aShape', instanced(shape, 4));
  geometry.setAttribute('aSize', instanced(size, 4));
  geometry.setAttribute('aGroup', instanced(group, 1));
  const material = glowMaterial({
    uniforms: {
      ...seamUniforms(ctx, field),
      uThreadGain: { value: 0.5 },
      uRimGain: { value: 1.1 },
    },
    vertexShader: `${common}\n${ribbon}\n${vertex}`,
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

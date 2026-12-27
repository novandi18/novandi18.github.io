import { DoubleSide, Float32BufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, type IUniform } from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import { createRng } from '../../../utils/rng';
import { SEAM } from '../shot';
import common from './common.glsl?raw';
import core from './core.glsl?raw';
import type { SeamField } from './field';
import { glowMaterial, seamUniforms } from './materials';
import vertex from './particles.vert.glsl?raw';
import { instanced } from './ribbonGeometry';

const CREATION_COUNT = 25_000;
const DISRUPTION_COUNT = 34_000;
const ADRIFT_COUNT = 1_700;
const COUNT = CREATION_COUNT + DISRUPTION_COUNT + ADRIFT_COUNT;
const STREAMS = 60;
const VENTS = 9;
const CLOUDS = 16;

const FRAGMENT = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
void main() {
  float d2 = dot(vUv, vUv);
  float window = clamp(1.0 - d2 / 6.76, 0.0, 1.0);
  gl_FragColor = vec4(vColor * exp(-d2 * 0.5) * window, 0.0);
}
`;

const VERTEX_HEAD = 'uniform vec2 uResolution;';

/** Sparks and dust streaming from both limbs into the rift, elongated along their motion. */
export function createParticles(ctx: ModuleContext, field: SeamField, wake: IUniform<number>) {
  const rng = createRng(ctx.seed * 313 + 5);
  const seed = new Float32Array(COUNT * 4);
  const stream = new Float32Array(COUNT * 4);
  let i = 0;
  const push = (side: number, y: number, z: number, shared: number): void => {
    seed.set([rng.next(), rng.next(), rng.next(), rng.next()], i * 4);
    stream.set([side, y, z, shared], i * 4);
    i++;
  };

  // Matter leaves each limb through a few vents. Several streams share a vent and a handful of them
  // carry most of the flow, so there are rivers, trickles and empty stretches instead of a haze.
  for (const [side, count, loose] of [[-1, CREATION_COUNT, 0.1], [1, DISRUPTION_COUNT, 0.18]] as const) {
    const vents = Array.from({ length: VENTS }, (_, k) => ({
      y: ((k + rng.range(0.15, 0.85)) / VENTS - 0.5) * 1.9,
      z: rng.gaussian() * 0.16 + 0.1,
    }));
    const streams = Array.from({ length: STREAMS }, () => {
      const vent = vents[Math.floor(rng.next() * VENTS)]!;
      return {
        y: vent.y + rng.gaussian() * 0.05,
        z: vent.z + rng.gaussian() * 0.06,
        width: 0.005 + 0.024 * rng.next() ** 2.5,
        shared: rng.next(),
      };
    });
    for (let k = 0; k < count; k++) {
      if (rng.next() < loose) push(side, rng.gaussian() * 0.42, rng.gaussian() * 0.28 + 0.06, rng.next());
      else {
        const s = streams[Math.floor(rng.next() ** 1.6 * STREAMS)]!;
        push(side, s.y + rng.gaussian() * s.width, s.z + rng.gaussian() * s.width, s.shared);
      }
    }
  }
  const clouds = Array.from({ length: CLOUDS }, (_, k) => ({
    angle: rng.range(0, Math.PI * 2),
    z: -0.5 - 3.4 * (k / CLOUDS) ** 1.3,
    shared: rng.next(),
  }));
  for (let k = 0; k < ADRIFT_COUNT; k++) {
    const cloud = clouds[Math.floor(rng.next() ** 1.3 * CLOUDS)]!;
    push(0, cloud.angle, cloud.z, cloud.shared);
  }

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aSeed', instanced(seed, 4));
  geometry.setAttribute('aStream', instanced(stream, 4));
  geometry.instanceCount = COUNT;
  geometry.boundingSphere = new Sphere(new Vector3(...SEAM.mid), 6);

  const material = glowMaterial({
    uniforms: { ...seamUniforms(ctx, field), uWake: wake, uSparkGain: { value: 1.6 }, uStray: { value: 0.55 } },
    vertexShader: `${common}\n${core}\n${VERTEX_HEAD}\n${vertex}`,
    fragmentShader: FRAGMENT,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 31;
  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

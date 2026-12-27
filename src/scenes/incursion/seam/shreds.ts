import {
  DoubleSide,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Sphere,
  Vector3,
  type IUniform,
} from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import { createRng } from '../../../utils/rng';
import common from './common.glsl?raw';
import type { SeamField } from './field';
import { glowMaterial, seamUniforms } from './materials';
import { instanced } from './ribbonGeometry';
import fragment from './shreds.frag.glsl?raw';
import vertex from './shreds.vert.glsl?raw';

const SHREDS = 26;

/** Torn curtains behind the tunnel: what the camera sweeps past on its way out of the seam. */
export function createShreds(ctx: ModuleContext, field: SeamField, wake: IUniform<number>) {
  const rng = createRng(ctx.seed * 709 + 3);
  const place = new Float32Array(SHREDS * 4);
  const form = new Float32Array(SHREDS * 4);
  for (let i = 0; i < SHREDS; i++) {
    // Dense just behind the seam, where they are the torn far mouth of the tunnel, and none where the
    // shot ends.
    const far = i / (SHREDS - 1);
    const z = -0.34 - 2.0 * far ** 1.3;
    // The golden angle keeps neighbours in depth on different sides of the path.
    place.set([i * 2.39996 + rng.range(-0.5, 0.5), rng.range(0.28, 0.62) + 0.5 * far, z, rng.next()], i * 4);
    form.set([rng.range(1.1, 2.4), rng.range(0.14, 0.38), rng.gaussian() * 0.9, rng.range(0.5, 1.2)], i * 4);
  }

  const plane = new PlaneGeometry(1, 2, 150, 14);
  plane.translate(0.5, 0, 0);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setIndex(plane.getIndex());
  geometry.setAttribute('aPlace', instanced(place, 4));
  geometry.setAttribute('aForm', instanced(form, 4));
  geometry.instanceCount = SHREDS;
  geometry.boundingSphere = new Sphere(new Vector3(0, 0, -2), 4);

  const material = glowMaterial({
    uniforms: { ...seamUniforms(ctx, field), uWake: wake, uShredGain: { value: 5 } },
    vertexShader: `${common}\n${vertex}`,
    fragmentShader: `${common}\n${fragment}`,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = 29;
  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

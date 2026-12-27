import { HalfFloatType, type Data3DTexture, type IUniform, type WebGL3DRenderTarget } from 'three';
import noise from '../../../shaders/noise.glsl?raw';
import type { GpuBaker } from '../../../engine/baker';

/**
 * Tileable 128^3 half-float field that shapes the torn sheet.
 *   RGB  three independent smooth heights, roughly -1..1
 *   A    erosion fbm, roughly -1..1
 * Half float because veil brightness depends on the height's slope: 8 bits would terrace it.
 */
const FRAGMENT = /* glsl */ `
${noise}
float height(vec3 p, vec3 o) {
  return gnoiseTiled((p + o) * 3.0, 3)
       + gnoiseTiled((p + o.zxy) * 6.0, 6) * 0.48
       + gnoiseTiled((p + o.yzx) * 12.0, 12) * 0.20
       + gnoiseTiled((p + o.zyx) * 24.0, 24) * 0.06;
}
vec4 bake(vec3 p) {
  float erosion = 0.0, a = 0.55; int f = 4;
  for (int k = 0; k < 5; k++) {
    erosion += a * gnoiseTiled((p + 0.173 * float(k + 1)) * float(f), f);
    f *= 2; a *= 0.55;
  }
  return vec4(
    height(p, vec3(0.13, 0.71, 0.37)),
    height(p, vec3(0.57, 0.23, 0.89)),
    height(p, vec3(0.91, 0.47, 0.05)),
    erosion * 1.6);
}
`;

interface Entry {
  target: Promise<WebGL3DRenderTarget>;
  users: number;
}

// Seam and SeamEnergy need the identical field; share one bake per renderer and count users.
const cache = new WeakMap<GpuBaker, Entry>();

export interface SeamField {
  /** Empty until `ready`. Materials take the uniform right away, so they compile during the bake. */
  uniform: IUniform<Data3DTexture | null>;
  ready: Promise<void>;
  release(): void;
}

export function acquireSeamField(baker: GpuBaker): SeamField {
  let entry = cache.get(baker);
  if (!entry) {
    entry = { target: baker.bakeVolume({ size: 128, type: HalfFloatType, fragment: FRAGMENT }), users: 0 };
    cache.set(baker, entry);
  }
  const held = entry;
  held.users++;
  const uniform: IUniform<Data3DTexture | null> = { value: null };
  let released = false;
  return {
    uniform,
    ready: held.target.then((target) => {
      if (!released) uniform.value = target.texture as Data3DTexture;
    }),
    release: () => {
      if (released) return;
      released = true;
      uniform.value = null;
      if (--held.users > 0) return;
      cache.delete(baker);
      // May still be baking; a failed bake has nothing to free and is reported through `ready`.
      held.target.then((target) => target.dispose(), () => undefined);
    },
  };
}

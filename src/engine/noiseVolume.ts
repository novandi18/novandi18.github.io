import type { Data3DTexture, WebGL3DRenderTarget } from 'three';
import noise from '../shaders/noise.glsl?raw';
import type { GpuBaker } from './baker';

/**
 * Tileable 128^3 RGBA8 noise, sampled with coordinates that repeat every 1.0.
 *   R  low-frequency Perlin fbm, 0..1 (mean ~0.5)
 *   G  inverted Worley fbm, 0..1 (billowy; 1 at cell centres)
 *   B  ridged filament noise, 0..1 (thin bright crests)
 *   A  high-frequency Perlin fbm, 0..1 (erosion detail)
 */
export interface NoiseVolume {
  texture: Data3DTexture;
  dispose(): void;
}

const FRAGMENT = /* glsl */ `
${noise}

float worleyTiled(vec3 p, int period) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float best = 4.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z);
    ivec3 c = (((i + o) % period) + period) % period;
    vec3 r = vec3(o) + hash33(c) - f;
    best = min(best, dot(r, r));
  }
  return 1.0 - clamp(sqrt(best), 0.0, 1.0);
}

vec4 bake(vec3 p) {
  float perlin = 0.0, detail = 0.0, ridge = 0.0, worley = 0.0;
  float a = 0.5; int f = 4;
  for (int k = 0; k < 5; k++) {
    vec3 offset = vec3(float(k) * 0.137, float(k) * 0.291, float(k) * 0.417);
    float n = gnoiseTiled((p + offset) * float(f), f);
    perlin += a * n;
    float m = gnoiseTiled((p + offset.zxy + 0.31) * float(f), f);
    float r = 1.0 - abs(m);
    ridge += a * r * r * r;
    f *= 2; a *= 0.5;
  }
  detail = 0.55 * gnoiseTiled(p * 16.0, 16) + 0.3 * gnoiseTiled(p * 32.0, 32) + 0.15 * gnoiseTiled(p * 64.0, 64);
  worley = 0.6 * worleyTiled(p * 5.0, 5) + 0.27 * worleyTiled(p * 11.0, 11) + 0.13 * worleyTiled(p * 23.0, 23);
  return vec4(
    clamp(perlin * 1.05 + 0.5, 0.0, 1.0),
    clamp(worley * 1.25, 0.0, 1.0),
    clamp(ridge * 1.03, 0.0, 1.0),
    clamp(detail * 0.9 + 0.5, 0.0, 1.0));
}
`;

export async function createNoiseVolume(baker: GpuBaker): Promise<NoiseVolume> {
  const target: WebGL3DRenderTarget = await baker.bakeVolume({ size: 128, fragment: FRAGMENT });
  return { texture: target.texture as Data3DTexture, dispose: () => target.dispose() };
}

import { HalfFloatType, type Color, type CubeTexture, type IUniform, type WebGLCubeRenderTarget } from 'three';
import type { GpuBaker } from '../../engine/baker';

/** Key under which the sky's owner shares its light with whatever has to mirror it. */
export const SKY_LIGHT = 'sky-light';

/** Small copy of the sky whose mip levels stand in for ever rougher reflections. */
export function bakeSkyLight(baker: GpuBaker, sky: CubeTexture): Promise<WebGLCubeRenderTarget> {
  return baker.bakeCube({
    size: 128,
    type: HalfFloatType,
    uniforms: { uSky: { value: sky } },
    fragment: /* glsl */ `
uniform samplerCube uSky;
vec4 bake(vec3 d) {
  vec3 u = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), v = cross(d, u);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    vec2 at = (vec2(float(i & 3), float(i >> 2)) - 1.5) / 4.0 * 2.0 / uSize;
    sum += textureLod(uSky, d + u * at.x + v * at.y, 0.0).rgb;
  }
  return vec4(sum / 16.0, 1.0);
}`,
  });
}

/** Key of the full sky, for surfaces that mirror it sharply. */
export const OPEN_SKY = 'open-sky';

/** The sky as the camera sees it: its map, and the grade the story gives it. Shared by reference. */
export interface SkyAsset {
  readonly texture: CubeTexture;
  readonly tint: IUniform<Color>;
  readonly exposure: IUniform<number>;
  /** The map belongs to the scene that shares it, so there is nothing to release here. */
  dispose(): void;
}

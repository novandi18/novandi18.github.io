import { Color, Vector2, Vector3, type IUniform } from 'three';
import type { SceneFrame } from '../../engine/contracts';
import { SEAM, SUN_DIRECTION } from './shot';
import type { HeroState } from './state';

/** Uniform objects shared by reference across every hero material. */
export type HeroUniforms = {
  uTime: IUniform<number>;
  uSunDir: IUniform<Vector3>;
  uSunColor: IUniform<Color>;
  uSeamMid: IUniform<Vector3>;
  uSeamN: IUniform<Vector3>;
  uSeamT: IUniform<Vector3>;
  uSeamB: IUniform<Vector3>;
  uSeamHalf: IUniform<number>;
  uSeamColor: IUniform<Color>;
  uSeamPower: IUniform<number>;
  uPulse: IUniform<number>;
  uFracture: IUniform<number>;
  uAperture: IUniform<number>;
  /** Pointer in -1..1, already smoothed. */
  uPointer: IUniform<Vector2>;
  /** Drawing-buffer size in physical pixels. */
  uResolution: IUniform<Vector2>;
};

export function createHeroUniforms(): HeroUniforms {
  return {
    uTime: { value: 0 },
    uSunDir: { value: new Vector3(...SUN_DIRECTION).normalize() },
    // Linear-light radiance. Slightly warm so Creation's blues stay clean against it.
    uSunColor: { value: new Color().setRGB(3.4, 3.15, 2.85) },
    uSeamMid: { value: new Vector3(...SEAM.mid) },
    uSeamN: { value: new Vector3(...SEAM.n) },
    uSeamT: { value: new Vector3(...SEAM.t) },
    uSeamB: { value: new Vector3(...SEAM.b) },
    uSeamHalf: { value: SEAM.halfLength },
    uSeamColor: { value: new Color().setRGB(0.42, 0.13, 1.0) },
    uSeamPower: { value: 0.6 },
    uPulse: { value: 0 },
    uFracture: { value: 0.3 },
    uAperture: { value: 0 },
    uPointer: { value: new Vector2() },
    uResolution: { value: new Vector2(1920, 1080) },
  };
}

export function applyHeroState(uniforms: HeroUniforms, frame: SceneFrame, hero: HeroState): void {
  uniforms.uTime.value = frame.elapsedSeconds;
  uniforms.uSeamPower.value = hero.seamPower;
  uniforms.uPulse.value = hero.pulse;
  uniforms.uFracture.value = hero.fracture;
  uniforms.uAperture.value = hero.aperture;
  uniforms.uPointer.value.set(frame.normalizedPointer.x, frame.normalizedPointer.y);
}

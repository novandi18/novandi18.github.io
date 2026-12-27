import {
  NormalBlending,
  ShaderMaterial,
  type IUniform,
  type ShaderMaterialParameters,
} from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import { SEAM } from '../shot';
import type { SeamField } from './field';

/** Uniforms every seam material needs. Shared objects are passed by reference. */
export function seamUniforms(ctx: ModuleContext, field: SeamField): Record<string, IUniform> {
  return {
    ...ctx.shared,
    uField: field.uniform,
    uNoise: { value: ctx.noise.texture },
    uPlanetX: { value: 1 + SEAM.gap * 0.5 },
  };
}

/** Premultiplied transparent layer; shaders add light by writing rgb with alpha 0. */
export function glowMaterial(parameters: ShaderMaterialParameters): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    premultipliedAlpha: true,
    blending: NormalBlending,
    toneMapped: false,
    ...parameters,
  });
}

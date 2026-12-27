import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  NoBlending,
  ShaderMaterial,
  Vector3,
  Vector4,
  type CubeTexture,
  type IUniform,
} from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import { BAND_NORMAL, LIGHT_COUNT, NEBULA_LIGHTS } from './layout';
import type { CosmosMood } from './mood';
import skyFragment from './nebula.sky.frag.glsl?raw';
import skyVertex from './nebula.sky.vert.glsl?raw';
import { bakeSky, createSkyTarget } from './skyBake';

export interface Nebula {
  mesh: Mesh;
  /** rgb radiance, a transmittance to deep space. */
  sky: CubeTexture;
  /** Fills the sky texture. The mesh can be compiled and added before this resolves. */
  bake(isCancelled: () => boolean): Promise<void>;
  dispose(): void;
}

export function createNebula(ctx: ModuleContext, mood: CosmosMood, driftTime: IUniform<number>): Nebula {
  const target = createSkyTarget();

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = new ShaderMaterial({
    name: 'Cosmos.nebula',
    uniforms: {
      ...ctx.shared,
      ...mood,
      uSky: { value: target.texture },
      uNoise: { value: ctx.noise.texture },
      uDriftTime: driftTime,
    },
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    // Queued with the transparent layers and tested at the far plane: planets already drawn
    // reject most of the screen before the fragment shader runs.
    transparent: true,
    blending: NoBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Cosmos.nebula';
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return {
    mesh,
    sky: target.texture,
    bake: (isCancelled) =>
      bakeSky(
        ctx.renderer,
        target,
        LIGHT_COUNT,
        {
          uNoise: { value: ctx.noise.texture },
          uLightCount: { value: LIGHT_COUNT },
          uLight: { value: NEBULA_LIGHTS.map((light) => new Vector4(...light.position, light.radius)) },
          uCavity: { value: NEBULA_LIGHTS.map((light) => light.cavity) },
          uLightColor: { value: NEBULA_LIGHTS.map((light) => new Vector3(...light.color)) },
          uBandNormal: { value: new Vector3(...BAND_NORMAL) },
        },
        isCancelled,
      ),
    dispose: () => {
      geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
}

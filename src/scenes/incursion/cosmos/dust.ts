import {
  BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  ShaderMaterial,
  type CubeTexture,
  type IUniform,
} from 'three';
import type { ModuleContext, Vec3Tuple } from '../../../engine/contracts';
import { createRng } from '../../../utils/rng';
import { CREATION, DISRUPTION } from '../shot';
import fragmentShader from './dust.frag.glsl?raw';
import vertexShader from './dust.vert.glsl?raw';
import type { CosmosMood } from './mood';

/** Nested wrap boxes: density falls with distance, so the near field carries the parallax. */
const FIELDS = [
  { count: 260, box: 1.5, radius: 0.00055 },
  { count: 1500, box: 4.6, radius: 0.0008 },
  { count: 2600, box: 11, radius: 0.0014 },
] as const;

export interface Dust {
  mesh: Mesh;
  /** 1 thins the motes over the left text zone, 0 leaves them even. */
  textQuiet: IUniform<number>;
  dispose(): void;
}

const vec3 = (v: Vec3Tuple): string => `vec3(${v.map((n) => n.toFixed(5)).join(', ')})`;

export function createDust(
  ctx: ModuleContext,
  mood: CosmosMood,
  sky: CubeTexture,
  driftTime: IUniform<number>,
): Dust {
  const rng = createRng(ctx.seed * 15_485_863 + 5);
  const seeds: number[] = [];
  const motes: number[] = [];
  for (const field of FIELDS) {
    for (let i = 0; i < field.count; i++) {
      seeds.push(rng.next(), rng.next(), rng.next(), rng.next());
      // Mostly fine powder, a handful of flakes several times larger.
      const size = field.radius * Math.min(3.4, 0.55 * Math.max(rng.next(), 1e-4) ** -0.36);
      motes.push(field.box, size, rng.range(0.35, 1), rng.next() * Math.PI * 2);
    }
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(seeds), 4));
  geometry.setAttribute('aMote', new InstancedBufferAttribute(new Float32Array(motes), 4));
  geometry.instanceCount = motes.length / 4;

  const textQuiet: IUniform<number> = { value: 1 };
  const material = new ShaderMaterial({
    name: 'Cosmos.dust',
    defines: {
      CREATION_CENTER: vec3(CREATION.center),
      CREATION_RADIUS: CREATION.radius.toFixed(4),
      DISRUPTION_CENTER: vec3(DISRUPTION.center),
      DISRUPTION_RADIUS: DISRUPTION.radius.toFixed(4),
    },
    uniforms: { ...ctx.shared, ...mood, uSky: { value: sky }, uDriftTime: driftTime, uTextQuiet: textQuiet },
    vertexShader,
    fragmentShader,
    transparent: true,
    premultipliedAlpha: true,
    blending: NormalBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Cosmos.dust';
  mesh.frustumCulled = false;
  mesh.renderOrder = 50;
  return {
    mesh,
    textQuiet,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

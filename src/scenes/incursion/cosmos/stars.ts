import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector3,
  type CubeTexture,
  type IUniform,
} from 'three';
import type { ModuleContext, Vec3Tuple } from '../../../engine/contracts';
import { createRng, type Rng } from '../../../utils/rng';
import { SUN_DIRECTION } from '../shot';
import jewelFragment from './jewels.frag.glsl?raw';
import jewelVertex from './jewels.vert.glsl?raw';
import { BAND_NORMAL, NEBULA_LIGHTS } from './layout';
import type { CosmosMood } from './mood';
import starFragment from './stars.frag.glsl?raw';
import starVertex from './stars.vert.glsl?raw';

/** Three shells give the field real parallax as the camera travels some 25 units. */
const LAYERS = [
  { share: 0.12, near: 110, far: 140, behindDust: 0.35 },
  { share: 0.33, near: 170, far: 225, behindDust: 0.8 },
  { share: 0.55, near: 260, far: 330, behindDust: 1 },
] as const;

const FIELD_STARS = 62_000;
const BAND_STARS = 64_000;
const ASSOCIATIONS = 190;
const CLUSTER_STARS = 90;
const HERO_STARS = 16;
const GALAXIES = 15;
const JEWEL_RADIUS = 300;

/** Integrated flux of the faintest star, and the ceiling for an ordinary one. */
const FLUX_MIN = 0.042;
const FLUX_MAX = 7;

export interface Stars {
  object: Group;
  dispose(): void;
}

export function createStars(
  ctx: ModuleContext,
  mood: CosmosMood,
  sky: CubeTexture,
  twinkleTime: IUniform<number>,
): Stars {
  const uniforms = {
    ...ctx.shared,
    ...mood,
    uSky: { value: sky },
    uTwinkleTime: twinkleTime,
  };
  const additive = {
    uniforms,
    transparent: true,
    premultipliedAlpha: true,
    blending: NormalBlending,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  } as const;

  const starMaterial = new ShaderMaterial({
    ...additive,
    name: 'Cosmos.stars',
    vertexShader: starVertex,
    fragmentShader: starFragment,
  });
  const points = new Points(buildField(createRng(ctx.seed * 7919 + 1)), starMaterial);

  const jewelMaterial = new ShaderMaterial({
    ...additive,
    name: 'Cosmos.jewels',
    vertexShader: jewelVertex,
    fragmentShader: jewelFragment,
  });
  const jewels = new Mesh(buildJewels(createRng(ctx.seed * 104_729 + 3)), jewelMaterial);

  const object = new Group();
  object.name = 'Cosmos.stars';
  for (const child of [points, jewels]) {
    // The shells surround the camera, so culling could only ever be wrong.
    child.frustumCulled = false;
    child.renderOrder = -90;
    object.add(child);
  }
  return {
    object,
    dispose: () => {
      points.geometry.dispose();
      jewels.geometry.dispose();
      starMaterial.dispose();
      jewelMaterial.dispose();
    },
  };
}

function buildField(rng: Rng): BufferGeometry {
  const pole = new Vector3(...BAND_NORMAL);
  const u = new Vector3(0, 0, -1).addScaledVector(pole, pole.z).normalize();
  const v = new Vector3().crossVectors(pole, u);
  const direction = new Vector3();
  const centre = new Vector3();

  const onBand = (sigma: number, out: Vector3): Vector3 => {
    const angle = rng.next() * Math.PI * 2;
    return out
      .copy(u)
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(v, Math.sin(angle))
      .addScaledVector(pole, rng.gaussian() * sigma)
      .normalize();
  };
  const long = new Vector3();
  const wide = new Vector3();
  /** Picks a random elongation axis for the group about to be scattered. */
  const orient = (around: Vector3): void => {
    long.set(...rng.unitVector()).cross(around).normalize();
    wide.crossVectors(around, long);
  };
  /** Dense core with a long tail (projected Plummer profile), never a Gaussian blob. */
  const scatter = (around: Vector3, sigma: number, squash: number, out: Vector3): Vector3 => {
    const r = sigma * Math.min(6, Math.sqrt(1 / Math.max(1e-3, 1 - rng.next()) - 1));
    const a = rng.next() * Math.PI * 2;
    return out
      .copy(around)
      .addScaledVector(long, r * Math.cos(a))
      .addScaledVector(wide, r * Math.sin(a) * squash)
      .normalize();
  };

  // Sized for the fullest possible field, then trimmed: far quicker than growing arrays.
  const most = FIELD_STARS + BAND_STARS + ASSOCIATIONS * 190 + CLUSTER_STARS * (NEBULA_LIGHTS.length + 1);
  const position = new Float32Array(most * 3);
  const color = new Uint8Array(most * 3);
  const star = new Float32Array(most * 4);
  let count = 0;
  const tint: [number, number, number] = [1, 1, 1];

  const add = (d: Vector3, flux: number, young: number, layerRoll = rng.next()): void => {
    let layer: (typeof LAYERS)[number] = LAYERS[2];
    if (layerRoll < LAYERS[0].share) layer = LAYERS[0];
    else if (layerRoll < LAYERS[0].share + LAYERS[1].share) layer = LAYERS[1];
    const radius = rng.range(layer.near, layer.far);
    const i3 = count * 3;
    const i4 = count * 4;
    count++;
    position[i3] = d.x * radius;
    position[i3 + 1] = d.y * radius;
    position[i3 + 2] = d.z * radius;
    starColor(rng, young, tint);
    color[i3] = Math.round(tint[0] * 255);
    color[i3 + 1] = Math.round(tint[1] * 255);
    color[i3 + 2] = Math.round(tint[2] * 255);
    const twinkles = rng.next() < 0.09;
    star[i4] = flux;
    star[i4 + 1] = twinkles ? rng.range(0.08, 0.24) : 0;
    star[i4 + 2] = rng.next();
    star[i4 + 3] = layer.behindDust;
  };

  for (let i = 0; i < FIELD_STARS; i++) add(direction.set(...rng.unitVector()), powerLaw(rng), 0.12);
  for (let i = 0; i < BAND_STARS; i++) {
    add(onBand(rng.next() < 0.62 ? 0.085 : 0.24, direction), powerLaw(rng) * 0.9, 0.2);
  }
  // Loose associations break up the even sprinkle that pure random placement gives.
  for (let i = 0; i < ASSOCIATIONS; i++) {
    onBand(0.2, centre);
    orient(centre);
    const sigma = 0.012 + 0.07 * rng.next();
    const squash = rng.range(0.25, 1);
    const members = Math.round(rng.range(30, 190));
    for (let k = 0; k < members; k++) add(scatter(centre, sigma, squash, direction), powerLaw(rng), 0.45, 1);
  }
  // Young clusters born inside the glowing cavities.
  NEBULA_LIGHTS.forEach((light, index) => {
    centre.set(...light.position).normalize();
    orient(centre);
    const members = index === 0 ? CLUSTER_STARS * 2 : CLUSTER_STARS;
    for (let k = 0; k < members; k++) add(scatter(centre, 0.035, 0.6, direction), powerLaw(rng) * 1.8, 0.9, 1);
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position.slice(0, count * 3), 3));
  geometry.setAttribute('aColor', new BufferAttribute(color.slice(0, count * 3), 3, true));
  geometry.setAttribute('aStar', new BufferAttribute(star.slice(0, count * 4), 4));
  return geometry;
}

/** Euclidean star counts: N(>F) is proportional to F^-1.5, so most stars sit near the floor. */
function powerLaw(rng: Rng): number {
  return Math.min(FLUX_MAX, FLUX_MIN * Math.max(rng.next(), 1e-6) ** (-1 / 1.5));
}

/** Blackbody tint, normalised to its brightest channel and pulled a quarter of the way to white. */
function starColor(rng: Rng, young: number, out: [number, number, number]): void {
  const kelvin =
    rng.next() < young ? rng.range(8500, 16000) : rng.next() < 0.6 ? rng.range(3400, 5600) : rng.range(5600, 8200);
  const t = kelvin / 100;
  const r = t <= 66 ? 1 : 1.2929 * (t - 60) ** -0.1332;
  const g = t <= 66 ? 0.39 * Math.log(t) - 0.6318 : 1.1299 * (t - 60) ** -0.0755;
  const b = t >= 66 ? 1 : t <= 19 ? 0 : 0.5432 * Math.log(t - 10) - 1.1963;
  const soften = (value: number): number => 0.24 + 0.76 * Math.min(1, Math.max(0, value)) ** 2.2;
  out[0] = soften(r);
  out[1] = soften(g);
  out[2] = soften(b);
}

function buildJewels(rng: Rng): InstancedBufferGeometry {
  const centers: number[] = [];
  const colors: number[] = [];
  const data: number[] = [];
  const placed: Vector3[] = [];
  const tint: [number, number, number] = [1, 1, 1];

  const push = (d: Vector3, rgb: Vec3Tuple, kind: number, halfPx: number, flux: number): void => {
    centers.push(d.x * JEWEL_RADIUS, d.y * JEWEL_RADIUS, d.z * JEWEL_RADIUS);
    colors.push(...rgb);
    data.push(kind, halfPx, flux, rng.next());
    placed.push(d.clone());
  };
  // Best-candidate sampling: evenly spread, never a pair of hero stars side by side.
  const lonely = (): Vector3 => {
    let best = new Vector3(0, 1, 0);
    let bestGap = -1;
    for (let k = 0; k < 14; k++) {
      const candidate = new Vector3(...rng.unitVector());
      const gap = placed.reduce((least, other) => Math.min(least, candidate.angleTo(other)), Math.PI);
      if (gap > bestGap) [best, bestGap] = [candidate, gap];
    }
    return best;
  };

  push(new Vector3(...SUN_DIRECTION).normalize(), [1, 0.93, 0.84], 2, 150, 16);
  // Two placed by eye for the hero: one high in the wedge between the worlds, one low in the gap.
  push(new Vector3(0.02, 0.44, -0.9).normalize(), [0.8, 0.88, 1], 0, 30, 5.5);
  push(new Vector3(0.24, -0.27, -0.95).normalize(), [1, 0.86, 0.72], 0, 20, 3.2);
  for (let i = 0; i < HERO_STARS - 2; i++) {
    starColor(rng, 0.55, tint);
    push(lonely(), tint, 0, rng.range(16, 34), rng.range(2.6, 6.5));
  }
  for (let i = 0; i < GALAXIES; i++) {
    push(lonely(), [0.8, 0.86, 1], 1, 9 + 24 * rng.next() ** 2, rng.range(0.05, 0.12));
  }

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aCenter', new InstancedBufferAttribute(new Float32Array(centers), 3));
  geometry.setAttribute('aColor', new InstancedBufferAttribute(new Float32Array(colors), 3));
  geometry.setAttribute('aJewel', new InstancedBufferAttribute(new Float32Array(data), 4));
  geometry.instanceCount = placed.length;
  return geometry;
}

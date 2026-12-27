import { HalfFloatType, UnsignedByteType, Vector3, Vector4, type CubeTexture, type IUniform, type WebGLCubeRenderTarget } from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import noise from '../../../shaders/noise.glsl?raw';
import bakeNoise from './bakeNoise.glsl?raw';
import cloudNormals from './cloudNormals.glsl?raw';
import clouds from './clouds.glsl?raw';
import crust from './crust.glsl?raw';
import erosion from './erosion.glsl?raw';
import flow from './flow.glsl?raw';
import lattice from './lattice.glsl?raw';
import relief from './relief.glsl?raw';
import surface from './surface.glsl?raw';

const SIZE = 2048;
const ANISOTROPY = 16;

/** Cyclones in ground space: longitude, latitude (degrees), angular radius, signed spin. */
const STORMS: ReadonlyArray<readonly [number, number, number, number]> = [
  [55, 13, 0.2, 1.0],
  [-14, -33, 0.24, -1.0],
  [82, -20, 0.16, -0.9],
  [126, 38, 0.22, 1.0],
  [-68, 30, 0.2, 0.85],
  [-110, -28, 0.24, -1.0],
  [172, 14, 0.17, 0.9],
  [24, 57, 0.15, 0.7],
  [-160, -52, 0.2, -0.8],
  [96, 44, 0.14, 0.8],
];

/** Great harbours, each on a real coastline: longitude, latitude (degrees), angular radius. */
const CITIES: ReadonlyArray<readonly [number, number, number]> = [
  [19.7, -4, 0.1],
  [15.5, 2, 0.11],
  [7, 3, 0.08],
  [24, 24.5, 0.075],
  [-9, 42, 0.09],
  [54, 2, 0.11],
];

/** Unit direction in body space from degrees. */
const direction = (longitude: number, latitude: number): [number, number, number] => {
  const lon = (longitude * Math.PI) / 180;
  const lat = (latitude * Math.PI) / 180;
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
};

export interface CreationMaps {
  albedo: CubeTexture;
  relief: CubeTexture;
  clouds: CubeTexture;
  lattice: CubeTexture;
  dispose(): void;
}

type Target = WebGLCubeRenderTarget;

/**
 * Queues the whole ten-pass bake at once instead of awaiting each step, so the baker always knows
 * what comes next. Intermediate targets are released as soon as nothing reads them any more.
 */
export async function bakeCreationMaps({ baker, seed }: ModuleContext): Promise<CreationMaps> {
  const uSeed: IUniform<Vector3> = {
    value: new Vector3(seed * 0.731, seed * 1.319, seed * 0.417).addScalar(3.7),
  };
  const queued: Promise<Target>[] = [];
  const bake = (
    source: string,
    size: number,
    type: typeof HalfFloatType | typeof UnsignedByteType,
    inputs: Record<string, IUniform>,
    final = false,
  ): Promise<Target> => {
    const target = baker.bakeCube({
      size,
      type,
      mipmaps: final,
      anisotropy: final ? ANISOTROPY : 1,
      fragment: `uniform vec3 uSeed;\n${noise}\n${bakeNoise}\n${source}`,
      uniforms: { uSeed, uZero: { value: 0 }, ...inputs },
    });
    queued.push(target);
    return target;
  };
  /** An input whose producer is still ahead in the queue: filled the moment that pass finishes. */
  const from = (source: Promise<Target>): IUniform<CubeTexture | null> => {
    const input: IUniform<CubeTexture | null> = { value: null };
    source.then(
      (target) => (input.value = target.texture as CubeTexture),
      () => undefined,
    );
    return input;
  };
  const release = (source: Promise<Target>, ...readers: Promise<Target>[]): void => {
    Promise.all([source, ...readers]).then(
      ([target]) => target.dispose(),
      () => undefined,
    );
  };

  const uStorms = {
    value: STORMS.map(([longitude, latitude, , spin]) => new Vector4(...direction(longitude, latitude), spin)),
  };
  const uStormSize = { value: STORMS.map(([, , radius]) => radius) };
  const uCities = {
    value: CITIES.map(([longitude, latitude, radius]) => new Vector4(...direction(longitude, latitude), radius)),
  };

  const wind = bake(flow, 512, HalfFloatType, { uStorms, uStormSize });
  const jets = bake(`#define CALM\n${flow}`, 256, HalfFloatType, { uStorms, uStormSize });
  const uplift = bake(crust, 1024, HalfFloatType, {});
  const rough = bake(relief, 1024, HalfFloatType, { uCrust: from(uplift) });
  const height = bake(erosion, SIZE, HalfFloatType, { uRelief: from(rough) });
  const uHeight = from(height);
  const color = bake(`#define MODE 0\n${surface}`, SIZE, UnsignedByteType, { uHeight, uFlow: from(wind) }, true);
  const normals = bake(`#define MODE 1\n${surface}`, SIZE, UnsignedByteType, { uHeight }, true);
  const lights = bake(lattice, SIZE, UnsignedByteType, { uHeight, uFlow: from(jets), uCities }, true);
  const density = bake(clouds, SIZE, HalfFloatType, { uFlow: from(wind), uStorms, uStormSize });
  const deck = bake(cloudNormals, SIZE, UnsignedByteType, { uDensity: from(density) }, true);
  release(uplift, rough);
  release(rough, height);
  release(height, color, normals, lights);
  release(jets, lights);
  release(wind, color, density);
  release(density, deck);

  const results = await Promise.allSettled(queued);
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    for (const result of results) if (result.status === 'fulfilled') result.value.dispose();
    throw failure.reason;
  }
  const maps = await Promise.all([color, normals, deck, lights]);
  return {
    albedo: maps[0].texture as CubeTexture,
    relief: maps[1].texture as CubeTexture,
    clouds: maps[2].texture as CubeTexture,
    lattice: maps[3].texture as CubeTexture,
    dispose: () => {
      for (const target of maps) target.dispose();
    },
  };
}

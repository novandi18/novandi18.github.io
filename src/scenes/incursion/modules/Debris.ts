import {
  BufferGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector4,
} from 'three';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { clamp } from '../../../utils/math';
import lighting from '../../../shaders/lighting.glsl?raw';
import noiseKit from '../../../shaders/noise.glsl?raw';
import fragmentShader from '../debris/debris.frag.glsl?raw';
import vertexShader from '../debris/debris.vert.glsl?raw';
import { distributeDebris, FLIGHT, type Fragment } from '../debris/distribution';
import { buildHull, buildRock, FLAKES, hullPlanes, icosphere, MAX_CUTS, MAX_SPALLS, ROCK_SPECS } from '../debris/rockGeometry';
import { CREATION, DISRUPTION } from '../shot';
import { compileForHdr } from '../../../utils/compile';

/** Segments per icosahedron edge for blocks, rubble and grains (levels 1 to 3). */
const LOD_DETAIL = [20, 9, 4] as const;
/** The foreground level follows size on screen: only the largest rock needs the densest mesh. */
const heroDetail = (radius: number): number => Math.round(clamp(radius * 420, 36, 64));

const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Binds a set of fragments to one rock. The rock's own buffers are shared, not copied. */
function instance(rock: BufferGeometry, fragments: readonly Fragment[]): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.index = rock.index;
  for (const name of ['position', 'aHull', 'aRelief', 'aSurface']) geometry.setAttribute(name, rock.getAttribute(name));
  const pack = (name: string, read: (f: Fragment) => readonly [number, number, number, number]): void => {
    const data = new Float32Array(fragments.length * 4);
    fragments.forEach((fragment, i) => data.set(read(fragment), i * 4));
    geometry.setAttribute(name, new InstancedBufferAttribute(data, 4));
  };
  pack('iPlace', (f) => [f.position.x, f.position.y, f.position.z, f.radius]);
  pack('iRotation', (f) => [f.rotation.x, f.rotation.y, f.rotation.z, f.rotation.w]);
  pack('iSpin', (f) => [...f.axis, f.spin]);
  pack('iDrift', (f) => [f.drift.x, f.drift.y, f.drift.z, f.phase]);
  pack('iTraits', (f) => [(f.phase * 0.7131) % 1, f.ember, f.shade, f.mobility]);
  geometry.instanceCount = fragments.length;
  return geometry;
}

/** Wreckage of two worlds: thousands of tonnes per grain, so nothing here moves quickly. */
const createDebris: SceneModuleFactory = (): SceneModule => {
  const group = new Group();
  group.name = 'Debris';
  const shock = { value: 0 };
  const owned: BufferGeometry[] = [];
  const materials: ShaderMaterial[] = [];

  return {
    name: 'Debris',
    object: group,

    async prepare({ renderer, shared, noise, seed }) {
      const uniforms = {
        ...shared,
        uShock: shock,
        uNoise: { value: noise.texture },
        uFlight: { value: new Vector4(FLIGHT.x, FLIGHT.y, FLIGHT.radius, 0) },
        uCreation: { value: new Vector4(...CREATION.center, CREATION.radius) },
        uDisruption: { value: new Vector4(...DISRUPTION.center, DISRUPTION.radius) },
        uSeamGain: { value: 2.2 },
        uEmber: { value: new Color().setRGB(1.0, 0.145, 0.07) },
      };
      // One program, one material per rock: only the cleavage planes differ.
      const probe = icosphere(12);
      const hulls = ROCK_SPECS.map((spec) => buildHull(spec, probe));
      for (const hull of hulls) {
        const planes = hullPlanes(hull);
        materials.push(
          new ShaderMaterial({
            name: 'Debris',
            defines: {
              MAX_CUTS,
              MAX_SPALLS,
              FLAKE_FREQUENCY: FLAKES.frequency.toFixed(3),
              FLAKE_DEPTH: FLAKES.depth.toFixed(3),
            },
            vertexShader: `${lighting}\n${vertexShader}`,
            fragmentShader: `precision highp sampler3D;\n${noiseKit}\n${lighting}\n${fragmentShader}`,
            uniforms: {
              ...uniforms,
              uCuts: { value: planes.cuts },
              uSpalls: { value: planes.spalls },
              uChamfer: { value: hull.spec.chamfer },
            },
            toneMapped: false,
          }),
        );
      }

      // The driver compiles while the geometry below is being built, instead of after it.
      const compiled = compileForHdr(renderer, new Mesh(new BufferGeometry(), materials[0]));

      const fragments = distributeDebris(seed, ROCK_SPECS.length);
      const spheres = LOD_DETAIL.map(icosphere);
      for (let lod = 0; lod <= LOD_DETAIL.length; lod++) {
        for (const [shape, hull] of hulls.entries()) {
          const members = fragments.filter((f) => f.lod === lod && f.shape === shape);
          if (members.length === 0) continue;
          const rock = buildRock(hull, spheres[lod - 1] ?? icosphere(heroDetail(Math.max(...members.map((f) => f.radius)))));
          const geometry = instance(rock, members);
          owned.push(rock, geometry);
          const mesh = new Mesh(geometry, materials[shape]);
          // Instances span the whole shot, so per-mesh culling could only ever be wrong.
          mesh.frustumCulled = false;
          group.add(mesh);
          await nextTask();
        }
      }
      await compiled;
    },

    update(_frame, hero) {
      shock.value = hero.shock;
    },

    dispose() {
      for (const geometry of owned) geometry.dispose();
      owned.length = 0;
      for (const material of materials) material.dispose();
      materials.length = 0;
      group.clear();
    },
  };
};

export default createDebris;

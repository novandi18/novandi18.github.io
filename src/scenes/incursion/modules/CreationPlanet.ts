import { Group, Vector3, type IUniform } from 'three';
import { createCreationWorld, type CreationWorld } from '../../../effects/worlds/CreationWorld';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { smoothstep } from '../../../utils/math';
import { CREATION } from '../shot';

/** Artistic controls. Angles in radians, rates in radians per second. */
const LOOK = {
  axis: new Vector3(0.3, 0.93, 0.2).normalize(),
  ground: { phase: 0, rate: 0.0005 },
  clouds: { phase: 0, rate: 0.0012 },
  cirrus: { phase: 1.9, rate: 0.0019 },
  /**
   * Pushes the key light behind this world only, away from the establishing camera, which narrows
   * its crescent and keeps it clear of the title.
   */
  keyShift: new Vector3(0.352, 0, 0.936).multiplyScalar(-0.25),
} as const;

const createCreationPlanet: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'CreationPlanet';
  const title: IUniform<number> = { value: 1 };
  let world: CreationWorld | null = null;

  return {
    name: 'CreationPlanet',
    object,

    async prepare(ctx) {
      world = await createCreationWorld(ctx, {
        ...LOOK,
        center: CREATION.center,
        light: ctx.shared,
        defines: { TITLE_CLEARING: '' },
        uniforms: { uTitle: title },
      });
      object.add(world.object);
    },

    update(frame, hero) {
      // The lights under the title rise only as the title itself leaves.
      title.value = 1 - smoothstep(0.48, 0.62, hero.progress);
      world?.update(frame.elapsedSeconds);
    },

    dispose() {
      world?.dispose();
      world = null;
      object.clear();
    },
  };
};

export default createCreationPlanet;

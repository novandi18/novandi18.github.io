import { Group, Vector3 } from 'three';
import { createDisruptionWorld, type DisruptionWorld } from '../../../effects/worlds/DisruptionWorld';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { DISRUPTION, HERO_CAMERA, SEAM } from '../shot';

/**
 * A black slab and its neighbours hanging across the top of the passage, and a block sunk into the
 * plate beside the lens. The numbers belong to seed 18.
 */
const STRUCK: readonly number[] = [100, 325, 334, 366, 548];

const createDisruptionPlanet: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'DisruptionPlanet';
  let world: DisruptionWorld | null = null;

  return {
    name: 'DisruptionPlanet',
    object,

    async prepare(ctx) {
      const center = new Vector3(...DISRUPTION.center);
      const seamN = new Vector3(...SEAM.n);
      world = await createDisruptionWorld(ctx, {
        center: DISRUPTION.center,
        seed: ctx.seed,
        light: ctx.shared,
        frame: {
          pole: seamN.clone().negate(),
          view: new Vector3(...HERO_CAMERA[0]!.pose.position).sub(center).normalize(),
          seamMid: new Vector3(...SEAM.mid).sub(center),
          seamN,
          struck: STRUCK,
        },
      });
      object.add(world.object);
    },

    update() {
      // Every motion lives in the vertex shader, driven by the shared uniforms.
    },

    dispose() {
      world?.dispose();
      world = null;
      object.clear();
    },
  };
};

export default createDisruptionPlanet;

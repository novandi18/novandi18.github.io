import { Color, Group, Vector2, Vector3, Vector4 } from 'three';
import { createCreationWorld, type CreationWorld } from '../../../effects/worlds/CreationWorld';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { smoothstep } from '../../../utils/math';
import { DIAL, GREAT_RING, mounts } from '../instrument';
import { ARCHITECT, BREAK, KEY_SHIFT } from '../shot';

const createBuiltWorld: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'BuiltWorld';
  let world: CreationWorld | null = null;
  // The instrument is drawn by its own module; this world only needs to know where it stands.
  const { dialAxis, ringNormal } = mounts();
  const whole = { value: 1 };
  const shadow = {
    uDial: { value: new Vector4(...dialAxis, (DIAL.shape.inner + DIAL.shape.outer) / 2) },
    uDialHalf: { value: (DIAL.shape.outer - DIAL.shape.inner) / 2 },
    uRing: { value: ringNormal },
    uRingWidth: { value: new Vector2(GREAT_RING.shape.inner, GREAT_RING.shape.outer) },
    uRingWhole: whole,
  };
  return {
    name: 'BuiltWorld',
    object,
    async prepare(ctx) {
      world = await createCreationWorld(ctx, {
        center: ARCHITECT.center,
        axis: new Vector3(0.3, 0.93, 0.2).normalize(),
        ground: { phase: 0.9, rate: 0.0005 },
        clouds: { phase: 0.9, rate: 0.0012 },
        cirrus: { phase: 1.9, rate: 0.0019 },
        light: { ...ctx.shared, uSeamPower: { value: 0 } },
        keyShift: KEY_SHIFT,
        defines: { RING_SHADOW: '1' },
        uniforms: { uGlint: { value: 14 }, uLandTint: { value: new Color().setRGB(1.5, 1.12, 0.62) }, ...shadow },
      });
      object.add(world.object);
    },
    update(frame) {
      whole.value = 1 - smoothstep(BREAK.from, BREAK.from + BREAK.length * 0.6, frame.story);
      world?.update(frame.elapsedSeconds);
    },
    dispose() {
      world?.dispose();
      world = null;
      object.clear();
    },
  };
};

export default createBuiltWorld;

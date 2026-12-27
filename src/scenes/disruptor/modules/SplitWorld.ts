import { Color, Group, Vector3 } from 'three';
import { CLEFT_LIGHT_RADIUS, createDisruptionWorld, type DisruptionWorld } from '../../../effects/worlds/DisruptionWorld';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { CameraTrack, createPose } from '../../../engine/timeline/camera';
import { smoothstep } from '../../../utils/math';
import { DISRUPTOR, DISRUPTOR_CAMERA, FISSURE } from '../shot';

/** Fracture red (#D75B66) leaning toward violet, linear light. */
const EMBER = new Color(0.84, 0.095, 0.24);

/** The camera's own route past the world, relative to its centre, as closely spaced positions. */
function flightPath(center: Vector3): Vector3[] {
  const track = new CameraTrack(DISRUPTOR_CAMERA);
  const pose = createPose();
  const path: Vector3[] = [];
  for (let at = 2.97; at <= 3.34; at += 0.0125) path.push(track.evaluate(at, pose).position.clone().sub(center));
  return path;
}

const createSplitWorld: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'SplitWorld';
  let world: DisruptionWorld | null = null;

  const center = new Vector3(...DISRUPTOR.center);
  /** The fissure as a light. Shares the seam's vocabulary, but none of its values. */
  const light = {
    uFracture: { value: 1 },
    uPulse: { value: 0 },
    uAperture: { value: 0 },
    uSeamPower: { value: 1 },
    uSeamColor: { value: EMBER },
    uSeamMid: { value: center.clone().addScaledVector(FISSURE.opening, CLEFT_LIGHT_RADIUS) },
    uSeamN: { value: FISSURE.across },
    uSeamT: { value: FISSURE.along },
    uSeamB: { value: FISSURE.opening },
    uSeamHalf: { value: 1.7 },
  };

  return {
    name: 'SplitWorld',
    object,

    async prepare(ctx) {
      world = await createDisruptionWorld(ctx, {
        center: DISRUPTOR.center,
        seed: 31,
        light: { ...ctx.shared, ...light },
        frame: {
          pole: FISSURE.opening,
          view: new Vector3(0.75, 0, -7.5).sub(center).normalize(),
          seamMid: FISSURE.opening.clone().multiplyScalar(CLEFT_LIGHT_RADIUS),
          seamN: FISSURE.across,
          struck: [],
          cleft: { ...FISSURE, flight: flightPath(center), clearance: 0.17 },
        },
      });
      object.add(world.object);
    },

    update(frame) {
      // The halves part as the world comes into view, and have settled before there is copy to read.
      light.uFracture.value = 0.3 + 0.7 * smoothstep(1.9, 2.3, frame.story);
      const beat = 0.5 + 0.5 * Math.sin(frame.elapsedSeconds * 0.55);
      // Left behind, the core sinks into embers: the first titles of the next chapter stand right over it.
      light.uSeamPower.value = (2.6 + 0.4 * beat) * (1 - 0.62 * smoothstep(3.02, 3.13, frame.story));
      light.uPulse.value = 0.12 * beat * beat;
    },

    dispose() {
      world?.dispose();
      world = null;
      object.clear();
    },
  };
};

export default createSplitWorld;

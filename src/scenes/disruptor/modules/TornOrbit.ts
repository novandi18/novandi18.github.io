import { Group, Quaternion, Vector3 } from 'three';
import { createFracturedRing, type FracturedRing } from '../../../effects/arcane/FracturedRing';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { compileForHdr } from '../../../utils/compile';
import { lerp, smoothstep } from '../../../utils/math';
import { DISRUPTOR, FISSURE } from '../shot';

const TARNISHED = [0.78, 0.33, 0.12] as const;
/** Radii of the plate, in planet radii. It clears the lifted crust of the fissure. */
const INNER = 1.52;
const OUTER = 1.7;
/** Where the tear stands when the chapter opens and when it ends: 0 whole, 1 gone. */
const TEAR = [0.1, 0.36] as const;

/**
 * Normal of the orbit in world space: it sinks toward the reader's left, below the copy. There the
 * plate gives way first, and there its pieces are drawn off.
 */
const NORMAL = new Vector3(-0.5, 0.84, 0.05).normalize();
const GIVES_WAY = new Vector3(0.06, 0, -1.0);
const STREAM = new Vector3(-0.62, -0.12, -0.5);

/** What is left of a ring like the Architect's, still being pulled apart by the world it circles. */
const createTornOrbit: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'TornOrbit';
  let ring: FracturedRing | null = null;
  const turned = new Quaternion();

  return {
    name: 'TornOrbit',
    object,

    async prepare({ renderer, shared }) {
      object.position.set(...DISRUPTOR.center);
      object.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), NORMAL);
      const tear = GIVES_WAY.clone().applyQuaternion(object.quaternion.clone().invert());
      const origin = Math.atan2(tear.y, tear.x) / (Math.PI * 2);
      ring = createFracturedRing({
        name: 'torn-orbit',
        shape: { form: 'flat', inner: INNER, outer: OUTER, thickness: 0.044, bevel: 0.008, pieces: [54, 2], seed: 7741, origin },
        colors: {
          primary: TARNISHED,
          accent: [0.42, 0.035, 0.1],
          sky: [[0.014, 0.004, 0.01], [0.030, 0.010, 0.034]],
          world: [0.42, 0.045, 0.08],
        },
        sunDirection: shared.uSunDir,
        sunColor: shared.uSunColor,
        sunGain: 1,
        world: DISRUPTOR.center,
        worldFrom: { value: FISSURE.opening },
        face: [
          { kind: 'circle', tone: 'primary', gain: 0.7, draw: [0, 0.1], radius: OUTER - 0.014, halfWidth: 0.0046 },
          { kind: 'circle', tone: 'primary', gain: 0.6, draw: [0, 0.1], radius: INNER + 0.014, halfWidth: 0.0032 },
          { kind: 'ticks', tone: 'primary', gain: 0.5, draw: [0, 0.1], inner: OUTER - 0.024, outer: OUTER - 0.036, count: 720, halfWidth: 0.0011, major: { every: 10, reach: OUTER - 0.046 } },
          { kind: 'glyphs', tone: 'primary', gain: 0.7, draw: [0, 0.1], radius: 1.604, height: 0.082, count: 58, weight: 0.075, offset: 9 },
        ],
        back: [
          { kind: 'circle', tone: 'primary', gain: 0.5, draw: [0, 0.1], radius: OUTER - 0.02, halfWidth: 0.0034 },
          { kind: 'circle', tone: 'primary', gain: 0.4, draw: [0, 0.1], radius: 1.61, halfWidth: 0.012, arcs: { count: 24, fill: 0.5 } },
        ],
      });
      object.add(ring.object);
      ring.draw.value = 1;
      await compileForHdr(renderer, object);
    },

    update(frame) {
      if (!ring) return;
      const seconds = frame.reducedMotion ? 0 : frame.elapsedSeconds;
      ring.object.rotation.z = seconds * 0.006;
      ring.object.updateWorldMatrix(true, false);
      turned.setFromRotationMatrix(ring.object.matrixWorld).invert();
      ring.stream.value.copy(STREAM).applyQuaternion(turned);
      ring.broken.value = lerp(TEAR[0], TEAR[1], smoothstep(1.9, 3.1, frame.story));
      // The camera leaves through the fissure; nothing may still hang in its view when this scene ends.
      ring.spent.value = smoothstep(2.98, 3.17, frame.story);
      ring.clock.value = seconds;
    },

    dispose() {
      ring?.dispose();
      ring = null;
      object.clear();
    },
  };
};

export default createTornOrbit;

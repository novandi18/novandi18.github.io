import { Color, Group, Quaternion, Vector3 } from 'three';
import { CAPABILITIES } from '../../../content/capabilities';
import { SIGNS } from '../../../content/signs';
import { createArcaneRing, type ArcaneDrive, type ArcaneRing } from '../../../effects/arcane/ArcaneRing';
import { createFracturedRing, type FracturedRing } from '../../../effects/arcane/FracturedRing';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { compileForHdr } from '../../../utils/compile';
import { lerp, smoothstep } from '../../../utils/math';
import { CIRCLES, DIAL, GREAT_RING, mounts, SIGN_HEIGHT } from '../instrument';
import { ARCHITECT, BREAK, KEY_SHIFT, NEXT_LIGHT } from '../shot';

const TURN = Math.PI * 2;
/**
 * Where on the dial a sign comes to rest, in turns. A quarter turn would face the reader squarely;
 * a little less brings it out of the corner of the frame and toward the text.
 */
const READ_AT = 0.195;
/** Colour and strength of the next world's light on the wreckage. */
const NEXT_GLOW = new Color(1.0, 0.075, 0.12).multiplyScalar(3.2);
/** Resting value of a ring's `broken`: far enough below zero that no crack is under strain. */
const WHOLE = -0.25;

/** The reader's place on the dial. It lingers at each entry and moves on between two of them. */
function station(focus: number): number {
  const entry = Math.floor(focus);
  return entry + smoothstep(0.34, 0.66, focus - entry);
}

const createInstrument: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'Instrument';
  const dialMount = new Group();
  const ringMount = new Group();
  const circleMount = new Group();
  object.add(dialMount, ringMount, circleMount);
  let dial: FracturedRing | null = null;
  let great: FracturedRing | null = null;
  let circles: ArcaneRing | null = null;
  const drive: ArcaneDrive = { draw: 0, radius: 1, spread: 1, time: 0, open: 0, energy: 0, release: 0 };
  const stream = new Vector3();
  const turned = new Quaternion();
  const sun = { value: new Vector3() };
  const glow = { value: new Color(0) };

  return {
    name: 'Instrument',
    object,

    async prepare({ renderer, shared }) {
      const mount = mounts();
      object.quaternion.copy(mount.frame);
      object.position.set(...ARCHITECT.center);
      dialMount.quaternion.copy(mount.dial);
      ringMount.quaternion.copy(mount.ring);
      circleMount.quaternion.copy(mount.ring);
      sun.value.copy(shared.uSunDir.value).add(KEY_SHIFT).normalize();

      const light = { sunDirection: sun, sunColor: shared.uSunColor, world: ARCHITECT.center, worldFrom: sun, lamp: { position: NEXT_LIGHT, glow } };
      dial = createFracturedRing({
        ...DIAL,
        ...light,
        stations: {
          signs: CAPABILITIES.map(({ id }) => SIGNS[id] ?? []),
          radius: DIAL.signRadius, height: SIGN_HEIGHT, weight: 0.085,
        },
      });
      great = createFracturedRing({ ...GREAT_RING, ...light });
      circles = createArcaneRing(CIRCLES, {
        keyPosition: { value: new Vector3() },
        keyAxis: { value: new Vector3(0, 1, 0) },
        keyHalf: { value: 0 },
        keyColor: { value: new Color(0) },
        keyPower: { value: 0 },
        sunDirection: sun,
        sunColor: shared.uSunColor,
      });
      dialMount.add(dial.object);
      ringMount.add(great.object);
      circleMount.add(circles.object);
      await compileForHdr(renderer, object);
    },

    update(frame) {
      if (!dial || !great || !circles) return;
      const seconds = frame.reducedMotion ? 0 : frame.elapsedSeconds;
      const wake = smoothstep(0.9, 1.28, frame.story);
      const broken = lerp(WHOLE, 0, smoothstep(BREAK.from - 0.06, BREAK.from, frame.story)) + Math.max(frame.story - BREAK.from, 0) / BREAK.length;
      const spent = smoothstep(BREAK.gone - 0.36, BREAK.gone, frame.story);
      glow.value.copy(NEXT_GLOW).multiplyScalar(smoothstep(BREAK.from + 0.04, BREAK.from + 0.24, frame.story));
      const at = frame.reducedMotion ? 0 : station(frame.focus);
      const facing = READ_AT - (at + 0.5) / CAPABILITIES.length;
      dial.object.rotation.z = (facing + 0.12 * (1 - wake)) * TURN;
      great.object.rotation.z = (-0.3 * facing) * TURN + seconds * 0.012;
      for (const ring of [dial, great]) {
        ring.draw.value = wake;
        ring.broken.value = broken;
        ring.spent.value = spent;
        ring.clock.value = seconds;
        ring.station.value = at;
        ring.object.updateWorldMatrix(true, false);
        turned.setFromRotationMatrix(ring.object.matrixWorld).invert();
        ring.stream.value.copy(stream.set(...BREAK.stream)).applyQuaternion(turned);
      }
      drive.draw = wake * (1 - smoothstep(BREAK.from - 0.02, BREAK.from + 0.1, frame.story));
      drive.time = seconds;
      drive.open = -facing;
      circles.update(drive);
    },

    dispose() {
      dial?.dispose();
      great?.dispose();
      circles?.dispose();
      dial = great = circles = null;
      dialMount.clear();
      ringMount.clear();
      circleMount.clear();
      object.clear();
    },
  };
};

export default createInstrument;

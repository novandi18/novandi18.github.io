import { Group, Matrix4, Vector3 } from 'three';
import { createArcaneRing, type ArcaneDrive, type ArcaneRing } from '../../../effects/arcane/ArcaneRing';
import { INCURSION_GATE } from '../../../effects/arcane/preset';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { lerp, smoothstep } from '../../../utils/math';
import { GATE_DEPTH, SEAM } from '../shot';
import { compileForHdr } from '../../../utils/compile';

/**
 * The ring travels along the camera's flight line (z, through the seam's midpoint). The seam's own
 * axis leans 13 degrees away from it, enough at GATE_DEPTH to frame Disruption instead of the seam.
 */
const REST = SEAM.mid[2] + GATE_DEPTH / SEAM.b[2];
/**
 * While it opens, the ring withdraws toward the worlds as the camera closes in, and grows only to a
 * size that still clears both. Together these stretch the passage over a tenth of the chapter:
 * opening on the spot, it left the frame long before the camera reached it.
 */
const WITHDRAWN = REST - 0.28;
const OPEN_RADIUS = 0.62;

/** The ring the camera passes through at the end of the chapter. */
const createArcaneGate: SceneModuleFactory = (): SceneModule => {
  const group = new Group();
  group.name = 'ArcaneGate';
  let ring: ArcaneRing | null = null;
  const drive: ArcaneDrive = { draw: 0, radius: 0, spread: 1, time: 0, open: 0, energy: 0, release: 0 };

  return {
    name: 'ArcaneGate',
    object: group,

    async prepare({ renderer, shared }) {
      ring = createArcaneRing(INCURSION_GATE, {
        keyPosition: shared.uSeamMid,
        keyAxis: shared.uSeamT,
        keyHalf: shared.uSeamHalf,
        keyColor: shared.uSeamColor,
        keyPower: shared.uSeamPower,
        sunDirection: shared.uSunDir,
        sunColor: shared.uSunColor,
      });
      const axis = new Vector3(...SEAM.b);
      const right = new Vector3(0, 1, 0).cross(axis).normalize();
      group.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, axis.clone().cross(right), axis));
      group.position.set(SEAM.mid[0], SEAM.mid[1], REST);
      group.add(ring.object);
      await compileForHdr(renderer, group);
      drive.draw = 0;
      ring.update(drive);
    },

    update(frame, hero) {
      if (!ring) return;
      const open = hero.gateOpen;
      group.position.z = lerp(REST, WITHDRAWN, open);
      drive.draw = hero.gate;
      drive.radius = lerp(0.24, OPEN_RADIUS, open);
      // The mechanism telescopes as it widens, so the pass-through has real parallax.
      drive.spread = 0.8 + open * 0.5;
      drive.time = frame.reducedMotion ? 0 : frame.elapsedSeconds;
      drive.open = open;
      drive.energy = hero.pulse * 0.35;
      // Seen from inside, the inner tracks would only be loose lines across the frame.
      drive.release = smoothstep(0.52, 0.86, open);
      ring.update(drive);
    },

    dispose() {
      ring?.dispose();
      ring = null;
      group.clear();
    },
  };
};

export default createArcaneGate;

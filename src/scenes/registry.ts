import type { SceneModuleFactory } from '../engine/contracts';
import type { CameraKey } from '../engine/timeline/camera';
import { ARCHITECT_CAMERA, BREAK } from './architect/shot';
import createBuiltWorld from './architect/modules/BuiltWorld';
import createInstrument from './architect/modules/Instrument';
import createRelics from './artifacts/modules/Relics';
import { ARTIFACTS_CAMERA } from './artifacts/shot';
import createConstellation from './chronicles/modules/Constellation';
import { CHRONICLES_CAMERA } from './chronicles/shot';
import { DISRUPTOR_CAMERA } from './disruptor/shot';
import createSplitWorld from './disruptor/modules/SplitWorld';
import createTornOrbit from './disruptor/modules/TornOrbit';
import createArcaneGate from './incursion/modules/ArcaneGate';
import createCosmos from './incursion/modules/Cosmos';
import createCreationPlanet from './incursion/modules/CreationPlanet';
import createDebris from './incursion/modules/Debris';
import createDisruptionPlanet from './incursion/modules/DisruptionPlanet';
import createSeam from './incursion/modules/Seam';
import createSeamEnergy from './incursion/modules/SeamEnergy';
import { HERO_CAMERA } from './incursion/shot';
import createStillSea from './sea/modules/StillSea';
import { SEA_CAMERA } from './sea/shot';

export interface SceneEntry {
  factory: SceneModuleFactory;
  /** Story interval in which the module can be on screen. Outside it, nothing is drawn or updated. */
  from: number;
  to: number;
}

/** Once the camera clears the gap (story 1) both worlds are behind it, so the swap is invisible. */
const HERO_END = 1.02;
/** Rubble reaches further along the path; the last of it leaves the widest frame at story 1.5. */
const DEBRIS_END = 1.55;

/** The breach opens on empty sky; from story 0.885 the next world clears the limb of Creation. */
const ARCHITECT_START = 0.87;

/** The camera starts to turn at 1.8; the torn orbit enters the widest frame soon after. */
const DISRUPTOR_START = 1.8;

/** The relics come into view over the crest as the camera climbs out of the fissure. */
const ARTIFACTS_START = 3.02;

/** The cloud behind the doorway hides the whole frame here, and lifts off the open sea. */
const SEA_START = 5.08;

export const SCENES: readonly SceneEntry[] = [
  { factory: createCosmos, from: 0, to: 7 },
  { factory: createCreationPlanet, from: 0, to: HERO_END },
  { factory: createDisruptionPlanet, from: 0, to: HERO_END },
  { factory: createDebris, from: 0, to: DEBRIS_END },
  { factory: createSeam, from: 0, to: HERO_END },
  { factory: createSeamEnergy, from: 0, to: HERO_END },
  { factory: createArcaneGate, from: 0, to: HERO_END },
  { factory: createBuiltWorld, from: ARCHITECT_START, to: 2.2 },
  { factory: createSplitWorld, from: DISRUPTOR_START, to: 3.3 },
  { factory: createInstrument, from: ARCHITECT_START, to: BREAK.gone },
  { factory: createTornOrbit, from: DISRUPTOR_START, to: 3.3 },
  { factory: createRelics, from: ARTIFACTS_START, to: 4.12 },
  { factory: createConstellation, from: 3.96, to: 5.24 },
  { factory: createStillSea, from: SEA_START, to: 7 },
];

/** One continuous camera move for the whole site, keyed in story units. */
export const CAMERA_KEYS: readonly CameraKey[] = [
  ...HERO_CAMERA,
  ...ARCHITECT_CAMERA,
  ...DISRUPTOR_CAMERA,
  ...ARTIFACTS_CAMERA,
  ...CHRONICLES_CAMERA,
  ...SEA_CAMERA,
];

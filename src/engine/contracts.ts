import type { Object3D, PerspectiveCamera, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { HeroUniforms } from '../scenes/incursion/uniforms';
import type { HeroState } from '../scenes/incursion/state';
import type { GpuBaker } from './baker';
import type { NoiseVolume } from './noiseVolume';
import type { SharedAssets } from './sharedAssets';

export const CHAPTER_IDS = [
  'incursion',
  'architect',
  'disruptor',
  'artifacts',
  'chronicles',
  'genesis',
  'gateway',
] as const;

export type ChapterId = (typeof CHAPTER_IDS)[number];

/** The one stage failure that can heal: the browser may hand the graphics context back. */
export const CONTEXT_LOST = 'context-lost';

export type Vec3Tuple = readonly [number, number, number];

/** A stage in the page whose pictures stand still on screen while the document scrolls past. */
export interface Gallery {
  /** Story interval in which they stand still. */
  readonly from: number;
  readonly to: number;
  /** Each picture as the page lays it out: centre and half size, -1..1 across the frame, y up. */
  readonly places: ReadonlyArray<{ readonly x: number; readonly y: number; readonly halfWidth: number; readonly halfHeight: number }>;
}

/** Per-frame snapshot handed to every scene module. Read-only: never retain it. */
export interface SceneFrame {
  chapterId: ChapterId;
  /** The whole site as one number: chapter index plus progress, as in timeline/story.ts. */
  story: number;
  /**
   * Which entry of the active chapter's list is being read, as a fractional index: 1.5 is halfway
   * between the second and the third. Measured from the DOM, so the scene can point at the text.
   */
  focus: number;
  /** The one entry being read or chosen, and the way to it: `eased` always comes to rest on a whole entry. */
  reading: { readonly entry: number; readonly eased: number };
  /** Where the page shows its pictures. Null while it simply lists them. */
  gallery: Gallery | null;
  /** The shot of this frame, already aimed. */
  camera: PerspectiveCamera;
  /** 0..1 inside the active chapter. */
  localProgress: number;
  /** 0..1 across the whole document. */
  globalProgress: number;
  /** Clamped so a resumed tab never produces a jump. */
  deltaSeconds: number;
  /** Monotonic ambient time, independent of scroll. Frozen in visual-test mode. */
  elapsedSeconds: number;
  /** x right, y up, both -1..1. */
  normalizedPointer: { x: number; y: number };
  reducedMotion: boolean;
  visible: boolean;
}

export interface CameraPose {
  position: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
  /** How much further down the narrowest frame looks, in degrees: its copy fills the lower half. */
  lower?: number;
}

/** A view of another chapter that a scene shows inside its own. */
export interface Sight {
  readonly story: number;
  readonly pose: CameraPose;
  readonly target: WebGLRenderTarget;
}

/** Everything a module may use while building its GPU resources. */
export interface ModuleContext {
  renderer: WebGLRenderer;
  baker: GpuBaker;
  /** Shared uniform objects. Spread them into a material by reference, never clone them. */
  shared: HeroUniforms;
  noise: NoiseVolume;
  /** Baked maps used by several scenes. */
  assets: SharedAssets;
  seed: number;
}

/**
 * A self-contained visual element. `prepare` builds every GPU resource; `update` only
 * mutates uniforms and transforms (no allocation); `dispose` releases everything it made.
 */
export interface SceneModule {
  readonly name: string;
  readonly object: Object3D;
  prepare(ctx: ModuleContext): Promise<void>;
  /** Taken once by the universe, after every scene is ready and before the reveal. */
  readonly sight?: Sight;
  update(frame: SceneFrame, hero: HeroState): void;
  dispose(): void;
}

export type SceneModuleFactory = () => SceneModule;

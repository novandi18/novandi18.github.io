import { Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { applyHeroState, createHeroUniforms } from '../scenes/incursion/uniforms';
import { evaluateHero, type HeroState } from '../scenes/incursion/state';
import { CAMERA_KEYS, SCENES, type SceneEntry } from '../scenes/registry';
import { GpuBaker } from './baker';
import type { Gallery, SceneFrame, SceneModule, Sight } from './contracts';
import { createNoiseVolume, type NoiseVolume } from './noiseVolume';
import { RenderPipeline } from './pipeline';
import { SharedAssets } from './sharedAssets';
import { applyPose, CameraTrack, poseQuaternion } from './timeline/camera';
import { Director } from './timeline/director';
import { Reading } from './timeline/reading';
import { chapterAt, STORY_END } from './timeline/story';
import { damp } from '../utils/math';

const SEED = 18;
/** The opening frame is the loading still (public/assets/images/hero), so the clock starts where it was shot. */
const POSTER_TIME = 8;
/** A resumed tab or a long task must not translate into a jump. */
const MAX_DELTA = 0.05;
const FOCUS_LAMBDA = 5.2;
/**
 * Shots drawn behind the poster before the reveal. A linked program is not enough: the driver
 * builds its real pipeline on the first draw, and culled objects never draw. So the camera has to
 * visit every place where something new comes into view.
 */
const WARM_STORIES = [0.1, 0.64, 0.76, 0.86, 0.94, 1.12, 1.5, 1.95, 2.1, 2.5, 2.9, 3.08, 3.5, 3.98, 4.2, 4.8, 4.96, 5.08, 5.3, 5.95, 6.5] as const;

/** Pictures to draw before the page has said where they hang: they too must not be new to the driver later. */
const REHEARSAL: Gallery = {
  from: 5.13,
  to: 5.77,
  places: Array.from({ length: 8 }, () => ({ x: 0.3, y: 0.1, halfWidth: 0.4, halfHeight: 0.5 })),
};

export interface UniverseInput {
  story: number;
  /** See SceneFrame.focus. */
  focus: number;
  /** See SceneFrame.reading. */
  entry: number;
  /** See SceneFrame.gallery. */
  gallery: Gallery | null;
  pointerX: number;
  pointerY: number;
  delta: number;
  reducedMotion: boolean;
  /** Freezes ambient time and disables smoothing for deterministic captures. */
  frozenTime: number | null;
}

/**
 * Owns every GPU resource of the site: baked textures, scene modules, camera and compositor.
 * React only creates it, calls `frame()` from the one render callback, and disposes it.
 */
export class Universe {
  private readonly shared = createHeroUniforms();
  private readonly pipeline: RenderPipeline;
  private readonly baker: GpuBaker;
  private readonly assets = new SharedAssets();
  private readonly director: Director;
  private readonly reading = new Reading();
  private readonly live: Array<{ entry: SceneEntry; module: SceneModule }> = [];
  private readonly frameData: SceneFrame;
  private noise: NoiseVolume | null = null;
  private elapsed = POSTER_TIME;
  /** A clip is being recorded: frozen time advances frame by frame, and what eases must ease by it. */
  private playing = false;
  private ready = false;
  private disposed = false;

  constructor(
    readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    initialStory: number,
  ) {
    this.pipeline = new RenderPipeline(renderer, scene, camera);
    this.baker = new GpuBaker(renderer);
    this.director = new Director(new CameraTrack(CAMERA_KEYS), initialStory);
    this.frameData = {
      chapterId: 'incursion',
      story: 0,
      focus: 0,
      reading: this.reading,
      gallery: null,
      camera,
      localProgress: 0,
      globalProgress: 0,
      deltaSeconds: 0,
      elapsedSeconds: 0,
      normalizedPointer: { x: 0, y: 0 },
      reducedMotion: false,
      visible: true,
    };
  }

  /** Builds everything, then draws hidden frames so no shader or upload hitches after the reveal. */
  async prepare(onProgress: (fraction: number) => void): Promise<void> {
    const steps = SCENES.length + 2;
    let done = 0;
    const step = (): void => onProgress(++done / steps);

    // A rejected shader would otherwise leave a hole in the picture and still count as a success.
    let broken: string | null = null;
    this.renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      broken = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)]
        .filter(Boolean)
        .join('\n');
    };

    this.noise = await createNoiseVolume(this.baker);
    if (this.disposed) {
      // dispose() ran before there was a volume to release.
      this.noise.dispose();
      return;
    }
    step();
    const { renderer, baker, shared, noise, assets } = this;
    await Promise.all(
      SCENES.map(async (entry) => {
        const module = entry.factory();
        await module.prepare({ renderer, baker, shared, noise, assets, seed: SEED });
        if (this.disposed) {
          module.dispose();
          return;
        }
        this.live.push({ entry, module });
        step();
      }),
    );
    if (this.disposed) return;
    for (const { module } of this.live) this.scene.add(module.object);
    await this.pipeline.compile();
    if (this.disposed) return;
    this.resize();
    const { story } = this.director;
    this.frameData.gallery = REHEARSAL;
    for (const warm of [...WARM_STORIES, story]) {
      this.aim({ story: warm, focus: 0, entry: 0, gallery: null, pointerX: 0, pointerY: 0, delta: 1 / 60, reducedMotion: false, frozenTime: 0 }, true);
      this.draw(warm, 0, 1 / 60, true);
      // One shot per frame keeps the page responsive while the driver works.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (this.disposed) return;
    }
    for (const { module } of this.live) if (module.sight) this.photograph(module.sight, module);
    if (broken !== null) throw new Error(`A shader was rejected by the driver.\n${broken}`);
    this.director.reset(story);
    this.ready = true;
    step();
  }

  resize(): void {
    if (!this.disposed) this.shared.uResolution.value.copy(this.pipeline.resize());
  }

  /** The single per-frame entry point: update, then composite exactly once. */
  frame(input: UniverseInput): void {
    if (!this.ready || this.disposed) return;
    const delta = Math.min(Math.max(input.delta, 0), MAX_DELTA);
    const exact = input.frozenTime !== null;
    const played = exact ? input.frozenTime! - this.elapsed : delta;
    if (exact) this.elapsed = input.frozenTime!;
    else if (!input.reducedMotion) this.elapsed += delta;

    this.aim({ ...input, delta }, exact);
    this.frameData.normalizedPointer.x = this.director.pointer.x;
    this.frameData.normalizedPointer.y = this.director.pointer.y;
    this.frameData.reducedMotion = input.reducedMotion;
    this.frameData.gallery = input.gallery;
    // Follows the camera's own easing, or the dial would run ahead of the shot it belongs to.
    this.frameData.focus = exact ? input.focus : damp(this.frameData.focus, input.focus, FOCUS_LAMBDA, delta);
    this.playing ||= exact && played > 0 && played < 0.1;
    this.reading.update(input.entry, played, exact && !this.playing);
    this.draw(this.director.story, this.elapsed, delta, exact);
  }

  /** Story position currently on screen, after smoothing. */
  get story(): number {
    return this.director.story;
  }

  get settled(): boolean {
    return this.ready && this.director.fade === 1;
  }

  dispose(): void {
    this.disposed = true;
    this.ready = false;
    for (const { module } of this.live) {
      this.scene.remove(module.object);
      module.dispose();
    }
    this.live.length = 0;
    this.assets.dispose();
    this.noise?.dispose();
    this.baker.dispose();
    this.pipeline.dispose();
  }

  private aim(input: UniverseInput, exact: boolean): void {
    const { x, y } = this.shared.uResolution.value;
    this.director.update({ ...input, elapsed: this.elapsed, exact }, this.camera, x / Math.max(1, y));
  }

  /** Draws one chapter's scene into a picture that another chapter hangs in its own. */
  private photograph({ story, pose, target }: Sight, taker: SceneModule): void {
    const { camera, renderer, shared } = this;
    const position = new Vector3(...pose.position);
    applyPose(camera, { position, quaternion: poseQuaternion(pose), fov: pose.fov, lower: 0 }, target.width / target.height);
    shared.uResolution.value.set(target.width, target.height);
    this.stage(story, POSTER_TIME, 0);
    taker.object.visible = false;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(previous);
    this.resize();
  }

  private draw(story: number, elapsed: number, delta: number, exact: boolean): void {
    const hero = this.stage(story, elapsed, delta);
    this.pipeline.grade.uniforms.uFade.value = this.ready ? this.director.fade : 0;
    this.pipeline.setHero(this.frameData, story < 1 ? hero : null);
    this.pipeline.render(delta, exact);
  }

  /** Puts every scene into its state for this frame. */
  private stage(story: number, elapsed: number, delta: number): HeroState {
    const frame = this.frameData;
    const at = chapterAt(story);
    frame.chapterId = at.chapterId;
    frame.story = story;
    frame.localProgress = at.localProgress;
    frame.globalProgress = story / STORY_END;
    frame.deltaSeconds = delta;
    frame.elapsedSeconds = elapsed;
    const hero = evaluateHero(Math.min(story, 1));
    applyHeroState(this.shared, frame, hero);
    for (const { entry, module } of this.live) {
      const on = story >= entry.from && story <= entry.to;
      module.object.visible = on;
      if (on) module.update(frame, hero);
    }
    return hero;
  }
}

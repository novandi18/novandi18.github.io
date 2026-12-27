/**
 * Development-only VFX lab: isolates scene modules under the production pipeline.
 * Not a build input, so none of this ships.
 *
 *   /lab.html?m=Cosmos,GreatRing      modules by file name in scenes/<chapter>/modules, or `all`
 *   &p=1.3                            story position: chapter index plus progress, in shot time
 *   &f=2                              reading focus: index of the list entry being read
 *   &t=12                             freeze ambient time at 12 s (omit to run live)
 *   &cam=x,y,z,tx,ty,tz,fov           override the shot camera
 *   &bloom=0  &lens=0  &grade=0       disable passes
 *   &px=0.4&py=-0.2                   pointer
 *   &bench=1                          uncapped GPU timing for 120 frames
 *
 * `__LAB__.set(query)` moves to another shot without reloading, as long as `m` is unchanged.
 */
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { GpuBaker } from '../engine/baker';
import type { SceneFrame, SceneModule, SceneModuleFactory } from '../engine/contracts';
import { GpuTimer } from '../engine/gpuTimer';
import { createNoiseVolume } from '../engine/noiseVolume';
import { RenderPipeline } from '../engine/pipeline';
import { SharedAssets } from '../engine/sharedAssets';
import { applyPose, CameraTrack, createPose, poseQuaternion } from '../engine/timeline/camera';
import { chapterAt, STORY_END } from '../engine/timeline/story';
import { CAMERA_KEYS, SCENES, type SceneEntry } from '../scenes/registry';
import { evaluateHero } from '../scenes/incursion/state';
import { applyHeroState, createHeroUniforms } from '../scenes/incursion/uniforms';

interface LabStatus {
  ready: boolean;
  error: string | null;
  prepareMs: Record<string, number>;
  gpu: { min: number; median: number; p95: number; samples: number; invalid: number } | null;
  set(search: string): void;
}
const status: LabStatus = { ready: false, error: null, prepareMs: {}, gpu: null, set: () => undefined };
(window as unknown as { __LAB__: LabStatus }).__LAB__ = status;

let query = new URLSearchParams(location.search);
const number = (key: string, fallback: number): number => {
  const value = Number.parseFloat(query.get(key) ?? '');
  return Number.isFinite(value) ? value : fallback;
};

const files = Object.fromEntries(
  Object.entries(import.meta.glob<{ default: SceneModuleFactory }>('../scenes/*/modules/*.ts')).map(
    ([path, load]) => [path.split('/').pop()!.replace('.ts', ''), load],
  ),
);

async function main(): Promise<void> {
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  document.body.append(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(38, innerWidth / innerHeight, 0.01, 400);
  scene.add(camera);
  const pipeline = new RenderPipeline(renderer, scene, camera);
  pipeline.grade.uniforms.uVignette.value = query.get('grade') === '0' ? 0 : pipeline.grade.uniforms.uVignette.value;

  const shared = createHeroUniforms();
  const baker = new GpuBaker(renderer);
  const noise = await createNoiseVolume(baker);
  const assets = new SharedAssets();

  const wanted = (query.get('m') ?? 'all').split(',');
  const names = Object.keys(files);
  const selected = wanted.includes('all') ? names : wanted;
  const modules: Array<{ module: SceneModule; entry: SceneEntry | undefined }> = [];
  await Promise.all(
    selected.map(async (name) => {
      const load = files[name];
      if (!load) throw new Error(`Unknown module "${name}". Available: ${names.join(', ') || '(none)'}`);
      const factory = (await load()).default;
      const module = factory();
      const started = performance.now();
      await module.prepare({ renderer, baker, shared, noise, assets, seed: 18 });
      status.prepareMs[name] = Math.round(performance.now() - started);
      scene.add(module.object);
      modules.push({ module, entry: SCENES.find((entry) => entry.factory === factory) });
    }),
  );

  const track = new CameraTrack(CAMERA_KEYS);
  const pose = createPose();
  let override: number[] | undefined;
  let progress = 0;
  let frozen: number | null = null;
  let bench = false;
  let frames = 0;
  let timer = new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
  const started = performance.now();
  let previous = started;

  const resize = (): void => {
    renderer.setSize(innerWidth, innerHeight);
    shared.uResolution.value.copy(pipeline.resize());
  };
  addEventListener('resize', resize);
  resize();

  const draw = (now: number): void => {
    const elapsed = frozen ?? (now - started) / 1000;
    const frame: SceneFrame = {
      ...chapterAt(progress),
      story: progress,
      focus: number('f', 0),
      reading: { entry: Math.round(number('f', 0)), eased: Math.round(number('f', 0)) },
      globalProgress: progress / STORY_END,
      deltaSeconds: Math.min((now - previous) / 1000, 0.05),
      elapsedSeconds: elapsed,
      normalizedPointer: { x: number('px', 0), y: number('py', 0) },
      reducedMotion: false,
      gallery: null,
      camera,
      visible: true,
    };
    previous = now;
    const hero = evaluateHero(Math.min(progress, 1));
    applyHeroState(shared, frame, hero);
    if (override?.length === 7 && override.every(Number.isFinite)) {
      const [x, y, z, tx, ty, tz, fov] = override as [number, number, number, number, number, number, number];
      pose.position.set(x, y, z);
      pose.quaternion.copy(poseQuaternion({ position: [x, y, z], target: [tx, ty, tz], fov }));
      pose.fov = fov;
    } else {
      track.evaluate(progress, pose);
    }
    applyPose(camera, pose, innerWidth / innerHeight);
    for (const { module, entry } of modules) {
      // A module asked for by name shows up anywhere; `all` behaves like the site.
      const on = !entry || !wanted.includes('all') || (progress >= entry.from && progress <= entry.to);
      module.object.visible = on;
      if (on) module.update(frame, hero);
    }
    pipeline.setHero(frame, query.get('lens') === '0' || progress >= 1 ? null : hero);
    if (bench) timer.begin();
    pipeline.render(frame.deltaSeconds, frozen !== null);
    if (bench) timer.end();
    frames++;
    if (frames === 8 && !bench) status.ready = true;
    if (bench && (timer.samples.length >= 120 || frames > 1500)) {
      const sorted = timer.samples.slice(20).sort((l, r) => l - r);
      status.gpu = {
        min: sorted[0] ?? Number.NaN,
        median: sorted[Math.floor(sorted.length / 2)] ?? Number.NaN,
        p95: sorted[Math.floor(sorted.length * 0.95)] ?? Number.NaN,
        samples: sorted.length,
        invalid: timer.invalid,
      };
      status.ready = true;
      renderer.setAnimationLoop(null);
    }
  };
  status.set = (search) => {
    query = new URLSearchParams(search);
    override = query.get('cam')?.split(',').map(Number);
    progress = number('p', 0.15);
    frozen = query.has('t') ? number('t', 0) : null;
    bench = query.get('bench') === '1';
    pipeline.bloom.enabled = query.get('bloom') !== '0';
    timer = new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
    status.ready = false;
    status.gpu = null;
    frames = 0;
    renderer.setAnimationLoop(draw);
  };
  status.set(location.search);
}

main().catch((error: unknown) => {
  status.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  console.error(status.error);
});

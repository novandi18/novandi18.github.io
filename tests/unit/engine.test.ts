import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { CHAPTER_IDS } from '../../src/engine/contracts';
import { readVisualTest } from '../../src/engine/qa';
import { assertPose, CameraTrack, createPose, framingFov } from '../../src/engine/timeline/camera';
import { Director, type DirectorInput } from '../../src/engine/timeline/director';
import { chapterAt, restStory, STORY_END, storyFromSections } from '../../src/engine/timeline/story';
import { shotTime } from '../../src/scenes/incursion/pacing';
import { CREATION, DISRUPTION, GATE_DEPTH, HERO_CAMERA, SEAM } from '../../src/scenes/incursion/shot';
import { CAMERA_KEYS } from '../../src/scenes/registry';
import { evaluateHero, type HeroState } from '../../src/scenes/incursion/state';
import { bump, damp, range, smootherstep, smoothstep } from '../../src/utils/math';
import { createRng } from '../../src/utils/rng';

const steps = (count: number): number[] => Array.from({ length: count + 1 }, (_, i) => i / count);
const distance = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(...a.map((value, i) => value - b[i]!));

describe('math', () => {
  it('stays inside 0..1 and handles degenerate ranges', () => {
    for (const ease of [smoothstep, smootherstep, bump]) {
      for (const x of [-5, 0, 0.3, 1, 9]) {
        expect(ease(0, 1, x)).toBeGreaterThanOrEqual(0);
        expect(ease(0, 1, x)).toBeLessThanOrEqual(1);
      }
    }
    expect(range(2, 2, 1)).toBe(0);
    expect(range(2, 2, 3)).toBe(1);
    expect(bump(0, 1, 0.5)).toBeCloseTo(1);
  });

  it('damps identically regardless of frame rate', () => {
    let fast = 0;
    for (let i = 0; i < 120; i++) fast = damp(fast, 1, 5, 1 / 120);
    let slow = 0;
    for (let i = 0; i < 30; i++) slow = damp(slow, 1, 5, 1 / 30);
    expect(fast).toBeCloseTo(slow, 6);
    expect(damp(0.4, 1, 5, -1)).toBe(0.4);
  });
});

describe('rng', () => {
  it('is reproducible per seed and differs between seeds', () => {
    const take = (seed: number): number[] => {
      const rng = createRng(seed);
      return Array.from({ length: 50 }, () => rng.next());
    };
    expect(take(18)).toEqual(take(18));
    expect(take(18)).not.toEqual(take(19));
    expect(take(18).every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it('returns unit vectors and finite gaussians', () => {
    const rng = createRng(3);
    for (let i = 0; i < 200; i++) {
      expect(Math.hypot(...rng.unitVector())).toBeCloseTo(1, 9);
      expect(Number.isFinite(rng.gaussian())).toBe(true);
    }
  });
});

describe('story', () => {
  it('maps contiguous section progress to one position', () => {
    expect(storyFromSections([1, 1, 0.25, 0, 0, 0, 0])).toBe(2.25);
    expect(storyFromSections([Number.NaN, 2, -1])).toBe(1);
  });

  it('resolves every chapter and clamps both ends', () => {
    CHAPTER_IDS.forEach((id, index) => {
      expect(chapterAt(index + 0.5)).toEqual({ chapterId: id, index, localProgress: 0.5 });
    });
    expect(chapterAt(-3)).toMatchObject({ chapterId: 'incursion', localProgress: 0 });
    expect(chapterAt(STORY_END + 4)).toMatchObject({ chapterId: 'gateway', localProgress: 1 });
    expect(chapterAt(Number.NaN)).toMatchObject({ chapterId: 'incursion' });
  });

  it('holds a composition inside the same chapter when motion is reduced', () => {
    for (const story of [0, 0.9, 1.1, 3.99, 6.2]) {
      expect(chapterAt(restStory(story)).index).toBe(chapterAt(story).index);
    }
  });
});

describe('camera track', () => {
  // The track the site really flies. HERO_CAMERA alone bends differently near its last key.
  const track = new CameraTrack(CAMERA_KEYS);

  it('passes through its keys', () => {
    for (const key of CAMERA_KEYS) {
      const pose = track.evaluate(key.at, createPose());
      expect(distance(pose.position.toArray(), key.pose.position)).toBeLessThan(1e-9);
      expect(pose.fov).toBeCloseTo(key.pose.fov, 9);
    }
  });

  it('is finite and continuous, with unit orientation', () => {
    const count = 2000 * STORY_END;
    let previous = track.evaluate(0, createPose());
    for (const u of steps(count)) {
      const pose = track.evaluate(u * STORY_END, createPose());
      expect(pose.quaternion.length()).toBeCloseTo(1, 6);
      expect(pose.position.distanceTo(previous.position)).toBeLessThan(0.06);
      expect(pose.quaternion.angleTo(previous.quaternion)).toBeLessThan(0.01);
      previous = pose;
    }
  });

  it('only ever moves toward the gap', () => {
    let z = Number.POSITIVE_INFINITY;
    for (const u of steps(400 * STORY_END)) {
      const pose = track.evaluate(u * STORY_END, createPose());
      expect(pose.position.z).toBeLessThanOrEqual(z + 1e-9);
      z = pose.position.z;
    }
  });

  it('never enters either world', () => {
    for (const u of steps(400 * STORY_END)) {
      const position = track.evaluate(u * STORY_END, createPose()).position.toArray();
      for (const world of [CREATION, DISRUPTION]) {
        expect(distance(position, world.center)).toBeGreaterThan(world.radius + 0.12);
      }
    }
  });

  it('rejects malformed input', () => {
    const pose = HERO_CAMERA[0]!.pose;
    expect(() => assertPose({ ...pose, fov: Number.NaN })).toThrow();
    expect(() => assertPose({ ...pose, position: [0, Number.POSITIVE_INFINITY, 0] })).toThrow();
    expect(() => new CameraTrack([{ at: 1, pose }, { at: 1, pose }])).toThrow();
    expect(track.evaluate(Number.NaN, createPose()).position.z).toBeCloseTo(HERO_CAMERA[0]!.pose.position[2]);
  });

  it('widens narrow viewports without distorting wide ones', () => {
    expect(framingFov(42, 16 / 9)).toBe(42);
    expect(framingFov(42, 21 / 9)).toBe(42);
    expect(framingFov(42, 0.46)).toBeGreaterThan(42);
    expect(framingFov(42, 0.1)).toBeLessThanOrEqual(74);
  });
});

describe('hero pacing', () => {
  it('starts and ends with the shot and never runs backwards', () => {
    expect(shotTime(0)).toBe(0);
    expect(shotTime(1)).toBe(1);
    expect(shotTime(Number.NaN)).toBe(0);
    let previous = -1;
    for (const p of steps(1000)) {
      expect(shotTime(p)).toBeGreaterThan(previous);
      previous = shotTime(p);
    }
  });

  it('gives the breach at least a fifth of the scroll and keeps the dive under control', () => {
    const track = new CameraTrack(CAMERA_KEYS);
    const depth = steps(2000).map((p) => track.evaluate(shotTime(p), createPose()).position.z);
    const scrollAt = (shot: number): number => steps(2000).find((p) => shotTime(p) >= shot)!;
    expect(scrollAt(0.93) - scrollAt(0.844)).toBeGreaterThan(0.2);
    // Planet radii per full chapter of scroll; it was 35 before the shot was paced.
    const fastest = Math.max(...depth.slice(1).map((z, i) => (depth[i]! - z) * 2000));
    expect(fastest).toBeLessThan(20);
  });
});

describe('hero staging', () => {
  it('keeps the seam frame orthonormal and centred in the gap', () => {
    const dot = (a: readonly number[], b: readonly number[]): number =>
      a.reduce((sum, value, i) => sum + value * b[i]!, 0);
    for (const [a, b] of [[SEAM.n, SEAM.t], [SEAM.t, SEAM.b], [SEAM.b, SEAM.n]] as const) {
      expect(dot(a, b)).toBeCloseTo(0, 9);
      expect(Math.hypot(...a)).toBeCloseTo(1, 9);
    }
    expect(SEAM.b[2]).toBeGreaterThan(0.8);
    const left = distance(SEAM.mid, CREATION.center) - CREATION.radius;
    const right = distance(SEAM.mid, DISRUPTION.center) - DISRUPTION.radius;
    expect(left).toBeCloseTo(right, 9);
    expect(left + right).toBeCloseTo(SEAM.gap, 9);
  });

  it('forms the gate in front of both worlds, so the ring cannot clip them', () => {
    const z = SEAM.mid[2] + SEAM.b[2] * GATE_DEPTH;
    for (const world of [CREATION, DISRUPTION]) expect(z).toBeGreaterThan(world.center[2] + world.radius - 0.06);
  });

  it('is finite, bounded and free of jumps', () => {
    let previous: HeroState | null = null;
    for (const p of steps(2000)) {
      const state = evaluateHero(p);
      for (const [key, value] of Object.entries(state)) {
        expect(Number.isFinite(value), key).toBe(true);
        expect(value, key).toBeGreaterThanOrEqual(0);
        if (previous) expect(Math.abs(value - previous[key as keyof HeroState]), key).toBeLessThan(0.02);
      }
      previous = state;
    }
  });

  it('starts calm, pulses exactly once, and ends calm', () => {
    expect(evaluateHero(0)).toMatchObject({ pulse: 0, shock: 0, gate: 0, aperture: 0 });
    expect(evaluateHero(1).pulse).toBeCloseTo(0);
    let peaks = 0;
    const values = steps(1000).map((p) => evaluateHero(p).pulse);
    for (let i = 1; i < values.length - 1; i++) {
      if (values[i]! > values[i - 1]! && values[i]! > values[i + 1]!) peaks++;
    }
    expect(peaks).toBeLessThanOrEqual(1);
    expect(Math.max(...values)).toBeGreaterThan(0.99);
  });

  it('survives invalid progress', () => {
    expect(evaluateHero(Number.NaN).progress).toBe(0);
    expect(evaluateHero(7).progress).toBe(1);
  });
});

describe('director', () => {
  const input = (overrides: Partial<DirectorInput>): DirectorInput => ({
    story: 0,
    pointerX: 0,
    pointerY: 0,
    delta: 1 / 60,
    elapsed: 0,
    reducedMotion: false,
    exact: false,
    ...overrides,
  });
  const make = (story = 0): Director => new Director(new CameraTrack([
    { at: 0, pose: { position: [0, 0, 3], target: [0, 0, 0], fov: 40 } },
    { at: 7, pose: { position: [0, 0, -20], target: [0, 0, -30], fov: 40 } },
  ]), story);
  const camera = new PerspectiveCamera();

  it('eases ordinary scrolling and converges', () => {
    const director = make();
    director.update(input({ story: 0 }), camera, 1.78);
    director.update(input({ story: 0.2 }), camera, 1.78);
    expect(director.story).toBeGreaterThan(0);
    expect(director.story).toBeLessThan(0.2);
    for (let i = 0; i < 240; i++) director.update(input({ story: 0.2 }), camera, 1.78);
    expect(director.story).toBeCloseTo(0.2, 3);
    expect(director.fade).toBe(1);
  });

  // 0.55 and 1.17..1.3 are "Enter the Incursion" from mid-hero and from the top at common window sizes.
  it.each([0.55, 0.9, 1.17, 1.23, 1.3, 5.2])('cuts on a jump of %s and never flies through the shot', (to) => {
    const director = make();
    director.update(input({ story: 0 }), camera, 1.78);
    const seen = new Set<number>();
    let darkest = 1;
    for (let i = 0; i < 120; i++) {
      director.update(input({ story: to }), camera, 1.78);
      seen.add(director.story);
      darkest = Math.min(darkest, director.fade);
    }
    expect([...seen]).toEqual([0, to]);
    expect(darkest).toBe(0);
    expect(director.fade).toBe(1);
  });

  it('follows fast scrolling without cutting', () => {
    const director = make();
    director.update(input({ story: 0 }), camera, 1.78);
    // Chapter I crossed in one second: far faster than a wheel, still not a jump.
    for (let i = 1; i <= 60; i++) {
      director.update(input({ story: i / 60 }), camera, 1.78);
      expect(director.fade).toBe(1);
    }
  });

  it('opens on the shot the page is at, without a move or a cut', () => {
    for (const reducedMotion of [false, true]) {
      const director = make();
      director.reset(0);
      director.update(input({ story: 0.8, reducedMotion }), camera, 1.78);
      expect(director.fade).toBe(1);
      expect(director.story).toBe(reducedMotion ? restStory(0.8) : 0.8);
    }
  });

  it('holds a still composition when motion is reduced', () => {
    const director = make();
    for (let i = 0; i < 60; i++) director.update(input({ story: 0.3, reducedMotion: true, pointerX: 1 }), camera, 1.78);
    const before = camera.matrixWorld.toArray();
    for (let i = 0; i < 60; i++) {
      director.update(input({ story: 0.8, reducedMotion: true, pointerX: -1, elapsed: i }), camera, 1.78);
    }
    expect(camera.matrixWorld.toArray()).toEqual(before);
  });

  it('is exact in visual-test mode', () => {
    const director = make();
    director.update(input({ story: 3.3, exact: true, pointerX: 1, elapsed: 9 }), camera, 1.78);
    expect(director.story).toBe(3.3);
    expect(director.fade).toBe(1);
    expect(director.pointer).toEqual({ x: 0, y: 0 });
  });
});

describe('visual test flag', () => {
  it('is opt-in and sanitised', () => {
    expect(readVisualTest('')).toEqual({ enabled: false, probe: false, time: 12 });
    expect(readVisualTest('?visualTest=1&t=4.5')).toEqual({ enabled: true, probe: false, time: 4.5 });
    expect(readVisualTest('?probe=1')).toMatchObject({ enabled: false, probe: true });
    expect(readVisualTest('?visualTest=1&t=abc').time).toBe(12);
    expect(readVisualTest('?visualTest=1&t=1e9').time).toBe(3600);
  });
});

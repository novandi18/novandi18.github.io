import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { clamp, damp, smoothstep } from '../../utils/math';
import { applyPose, createPose, type CameraTrack } from './camera';
import { CUT_DISTANCE, JUMP_STEP, restStory } from './story';

const CAMERA_LAMBDA = 5.2;
const POINTER_LAMBDA = 2.6;
const FADE_OUT_SECONDS = 0.16;
const FADE_IN_SECONDS = 0.42;
/** The drift swells from nothing, or the live shot would sit beside the still it dissolves from. */
const DRIFT = 0.006;
const DRIFT_SWELL_SECONDS = 8;
/** DESIGN.md bounds: at most 2 degrees and 0.05 planet radii of parallax. */
const MAX_ANGLE = (1.5 * Math.PI) / 180;
const MAX_SHIFT = 0.035;

export interface DirectorInput {
  story: number;
  pointerX: number;
  pointerY: number;
  delta: number;
  elapsed: number;
  reducedMotion: boolean;
  /** Visual-test mode: no smoothing, no ambient drift. */
  exact: boolean;
}

/** Turns the raw scroll position into a weighted camera move, a cut, or a held composition. */
export class Director {
  /** Smoothed story position: what is actually on screen. */
  story: number;
  /** 0 black .. 1 fully visible. Only used for cuts. */
  fade = 0;
  readonly pointer = { x: 0, y: 0 };

  private readonly pose = createPose();
  private readonly offset = new Vector3();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly twist = new Quaternion();
  private cutting = false;
  private fresh = true;
  /** Seconds this shot has been live. */
  private age = 0;
  /** Last requested story position, before smoothing. */
  private asked: number;

  constructor(
    private readonly track: CameraTrack,
    initialStory: number,
  ) {
    this.story = initialStory;
    this.asked = initialStory;
  }

  /** Puts the shot at `story`, fully visible: the page cross-fades from a still of the same frame. */
  reset(story: number): void {
    this.story = story;
    this.asked = story;
    this.fade = 1;
    this.cutting = false;
    this.fresh = true;
    this.age = 0;
  }

  update(input: DirectorInput, camera: PerspectiveCamera, aspect: number): void {
    const { delta, exact, reducedMotion } = input;
    const target = reducedMotion ? restStory(input.story) : input.story;

    // The first frame starts wherever the page is by then: no move, no cut.
    if (exact || this.fresh) {
      this.story = target;
      this.fade = 1;
      this.cutting = false;
      this.fresh = false;
    } else {
      const distance = Math.abs(target - this.story);
      // Scrolling arrives in small steps; a link, a hash or the Home key arrives in one.
      const jumped = Math.abs(target - this.asked) > JUMP_STEP;
      if (jumped || distance > (reducedMotion ? 0.01 : CUT_DISTANCE)) this.cutting = true;
      if (this.cutting) {
        this.fade = Math.max(0, this.fade - delta / FADE_OUT_SECONDS);
        if (this.fade === 0) {
          this.story = target;
          this.cutting = false;
        }
      } else {
        this.fade = Math.min(1, this.fade + delta / FADE_IN_SECONDS);
        if (!reducedMotion) this.story = damp(this.story, target, CAMERA_LAMBDA, delta);
      }
    }

    this.asked = target;

    const still = reducedMotion || exact;
    this.pointer.x = still ? 0 : damp(this.pointer.x, clamp(input.pointerX, -1, 1), POINTER_LAMBDA, delta);
    this.pointer.y = still ? 0 : damp(this.pointer.y, clamp(input.pointerY, -1, 1), POINTER_LAMBDA, delta);

    const pose = this.track.evaluate(this.story, this.pose);
    // A barely perceptible drift keeps held shots alive without ever reading as shake.
    this.age += delta;
    const breath = still ? 0 : DRIFT * smoothstep(0, DRIFT_SWELL_SECONDS, this.age);
    this.offset
      .set(
        this.pointer.x * MAX_SHIFT + Math.sin(input.elapsed * 0.21) * breath,
        this.pointer.y * MAX_SHIFT * 0.7 + Math.sin(input.elapsed * 0.17 + 1.3) * breath,
        0,
      )
      .applyQuaternion(pose.quaternion);
    pose.position.add(this.offset);
    this.euler.set(this.pointer.y * MAX_ANGLE * 0.6, -this.pointer.x * MAX_ANGLE, 0);
    pose.quaternion.multiply(this.twist.setFromEuler(this.euler));
    applyPose(camera, pose, aspect);
  }
}

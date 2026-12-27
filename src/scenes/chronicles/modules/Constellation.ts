import { Color, Group, Quaternion, Vector2, Vector3, type CubeTexture, type DataTexture, type IUniform, type WebGLCubeRenderTarget } from 'three';
import { createGlyphAlphabet } from '../../../effects/arcane/glyphs';
import { createChart, type Chart } from '../../../effects/chart/Chart';
import { createEnfilade, type Enfilade } from '../../../effects/threshold/Enfilade';
import { createRelic, type Relic } from '../../../effects/relics/Relic';
import { SKY_LIGHT } from '../../../effects/sky/skyLight';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { compileForHdr } from '../../../utils/compile';
import { clamp, lerp, range, smootherstep, smoothstep } from '../../../utils/math';
import { CHART_AXES, CHART_ORIGIN, CLOSING, COUNT, heightOf, LOOP, narrowness, PATHS, STARS } from '../../constellation';
import { EMBLEMS, gimbal, OPENING, outline, threshold } from '../forms';
import { DOORWAY, OVERVIEW, READER_LIGHT } from '../shot';

const LAYERS = { experience: 0, education: 1, credential: 2 } as const;
/** Paths that only the doorway needs. */
const CLOSED = 3;
/** World radius of an instrument, by layer. */
const INSTRUMENT = [0.265, 0.21, 0] as const;
const GLOW = { experience: [1.0, 0.62, 0.27], education: [0.20, 0.36, 1.0] } as const;
/** Between these the light passes down the credentials, as the list is read. */
const PASS = [4.66, 4.825] as const;
/** The chart becomes a doorway in three steps: its stars draw the frame, bronze fills it, light opens it. */
const FOLD = [4.835, 4.888] as const;
const BUILD = [4.88, 4.93] as const;
const OPEN = [4.89, 4.96] as const;
/** Going through it, the bright end comes to meet the camera, cloud spreads from there over the frame, and lifts off the next sky. */
const RUSH = [5.025, 5.095] as const;
const VEIL = [5.055, 5.105] as const;
const LIFT = [5.115, 5.19] as const;

const SKY_GAIN = new Color().setRGB(3.2, 3.2, 3.4);
const READER_COLOR = new Color().setRGB(2.2, 2.0, 2.4);
const [Y, Z] = [new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

/** Reading rests on an entry and moves on between two of them. */
function station(focus: number): number {
  const entry = Math.floor(focus);
  return entry + smoothstep(0.24, 0.76, focus - entry);
}

/** Where each star goes when the chart becomes a doorway. */
const FRAME = outline(STARS.length);
const seat = STARS.map((_, i) => FRAME[LOOP.indexOf(i)]!);

const createConstellation: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'Constellation';
  let chart: Chart | null = null;
  let door: Relic | null = null;
  let beyond: Enfilade | null = null;
  let alphabet: DataTexture | null = null;
  const skyGain = { value: SKY_GAIN.clone() };
  const readerColor = { value: READER_COLOR.clone() };
  const starColor = { value: new Color() };
  let sun: IUniform<Color> = { value: new Color() };
  let resolution = new Vector2(16, 9);
  /** Instruments, in the order of the first stars: experience, then education. */
  const instruments: Array<{ relic: Relic; layer: 0 | 1; tilt: Quaternion }> = [];
  const axes = new Quaternion().setFromRotationMatrix(CHART_AXES);
  const [right, up, back] = [new Vector3(), new Vector3(), new Vector3()];
  CHART_AXES.extractBasis(right, up, back);
  const shift = new Vector3();
  const next = new Vector3();
  const corner = new Vector3();
  const own = new Quaternion();
  const gate = new Vector3();
  const along = new Vector3();

  /** How far the chart is carried so that the star of entry `k` stands where the reader looks. */
  const stop = (k: number, out: Vector3): Vector3 => out.copy(STARS[Math.min(k, COUNT.experience - 1)]!.place).negate();

  return {
    name: 'Constellation',
    object,

    async prepare({ renderer, shared, noise, assets, seed }) {
      const skyLight: IUniform<CubeTexture | null> = { value: null };
      alphabet = createGlyphAlphabet(seed + 5511);
      resolution = shared.uResolution.value;
      sun = shared.uSunColor;
      chart = createChart({
        stars: STARS.map(({ layer }) => ({ layer: LAYERS[layer], size: layer === 'credential' ? 0.017 : 0 })),
        paths: [...PATHS, ...CLOSING.map(([a, b]) => [a, b, CLOSED] as const)],
        years: { heights: Array.from({ length: 11 }, (_, i) => heightOf(2017 + i)), middle: [0.9, -2.4], radius: 2.9 },
        tones: [[0.80, 0.56, 0.30], [0.22, 0.38, 1.0], [0.52, 0.40, 1.0], [1.0, 0.72, 0.36]],
        travelled: [1.0, 0.72, 0.36],
        noise: noise.texture,
        resolution: shared.uResolution,
      });
      chart.years.right.copy(right);
      chart.years.up.copy(up);
      chart.years.back.copy(back);
      object.add(chart.object);
      const light = {
        noise: noise.texture,
        skyLight,
        alphabet,
        starDirection: shared.uSunDir,
        starColor,
        skyGain,
        reader: READER_LIGHT,
        readerColor,
        haze: { value: new Color().setRGB(0.7, 0.75, 0.8) },
      };
      STARS.slice(0, COUNT.experience + COUNT.education).forEach(({ id, layer }, i) => {
        if (layer === 'credential') return;
        const relic = createRelic(id, gimbal(GLOW[layer], layer === 'experience' ? 2.6 : 2.0, EMBLEMS[id]), light, i * 7 + 2);
        const tilt = new Quaternion().setFromAxisAngle(new Vector3(Math.cos(i * 2.1), Math.sin(i * 2.1), 0), 0.42);
        instruments.push({ relic, layer: LAYERS[layer] as 0 | 1, tilt });
        object.add(relic.object);
      });
      door = createRelic('threshold', threshold, light, 40);
      door.object.scale.setScalar(DOORWAY.size);
      beyond = createEnfilade({ noise: noise.texture, half: OPENING, glow: [0.60, 0.62, 1.0], gold: [1.0, 0.66, 0.32] });
      beyond.object.position.z = -0.02;
      door.object.add(beyond.object);
      object.add(door.object);
      const [sky] = await Promise.all([assets.need<WebGLCubeRenderTarget>(SKY_LIGHT), compileForHdr(renderer, object)]);
      skyLight.value = sky.texture;
    },

    update(frame) {
      if (!chart || !door || !beyond) return;
      const { story } = frame;
      const seconds = frame.reducedMotion ? 0 : frame.elapsedSeconds;
      // The reading position is still that of Chapter IV when the first stars arrive.
      const at = frame.reducedMotion ? 0 : station(frame.focus) * smoothstep(4.02, 4.1, story);
      stop(Math.floor(at), shift).lerp(stop(Math.floor(at) + 1, next), at - Math.floor(at));
      // After the last role the camera falls back: the whole record at once, turning slowly beside the credentials.
      const whole = frame.reducedMotion ? 0 : smootherstep(COUNT.experience - 0.75, COUNT.experience + 0.3, frame.focus) * smoothstep(4.3, 4.4, story);
      const yaw = lerp(...OVERVIEW.turn, range(4.5, 4.97, story));
      const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
      // The stars draw the doorway first; bronze then runs along their lines, and light comes up behind it.
      const fold = smoothstep(...FOLD, story);
      const build = range(...BUILD, story);
      const behind = narrowness(resolution);
      // Where the door stands behind the copy, its light waits until the last list has gone by.
      const open = smoothstep(...OPEN, story - 0.055 * behind);
      // With reduced motion the chart stays where it is, so it steps back once the credentials lie over it.
      const covered = frame.reducedMotion ? smoothstep(COUNT.experience - 0.8, COUNT.experience, frame.reading.eased) : 0;
      const dim = (1 - 0.5 * behind) * (1 - 0.7 * covered);
      // A narrow frame has no free side: the chart moves behind the copy.
      const inward = behind * lerp(-0.62, -0.98, whole) * smoothstep(4.02, 4.14, story);
      // A frame a little under 16:9 leaves less beside the lists, so the whole chart stands closer to the edge.
      const outward = 0.06 * whole * (1 - behind) * range(1.74, 1.6, resolution.x / Math.max(resolution.y, 1));

      const pass = lerp(-0.6, COUNT.credential - 0.4, range(PASS[0], PASS[1], story));
      const listed = whole;
      chart.shown[0] = smoothstep(4.06, 4.2, story);
      chart.shown[1] = smoothstep(4.1, 4.25, story) * lerp(0.55, 1, whole);
      chart.shown[2] = smoothstep(4.1, 4.25, story) * lerp(0.42, 1, listed);
      chart.shown[CLOSED] = smoothstep(0.45, 0.95, fold);
      chart.reached[0] = clamp(at, 0, COUNT.experience - 1) + fold;
      chart.reached[1] = smoothstep(COUNT.experience - 0.4, COUNT.experience + 0.4, at);
      chart.reached[2] = Math.max(clamp(pass, 0, COUNT.credential), COUNT.credential * fold);
      chart.reached[CLOSED] = CLOSING.length;
      chart.seconds.value = seconds;
      chart.taut.value = fold;
      // Once bronze covers them the lines have done their work.
      chart.gain.value = dim * lerp(1, 1.7, whole) * (1 - smoothstep(0.75, 1, build));

      const turn = DOORWAY.turn * (1 - behind);
      along.copy(right).multiplyScalar(Math.cos(turn)).addScaledVector(back, Math.sin(turn));
      gate.copy(DOORWAY.middle).addScaledVector(right, -0.8 * behind * (1 - smoothstep(4.99, 5.08, story)));
      STARS.forEach(({ layer, place }, i) => {
        const world = chart!.places[i]!;
        corner.copy(place).add(shift);
        world.copy(CHART_ORIGIN).addScaledVector(right, corner.x).addScaledVector(up, corner.y).addScaledVector(back, corner.z);
        if (whole > 0) {
          corner.copy(place).sub(OVERVIEW.pivot);
          const [x, z] = [corner.x * cos + corner.z * sin, corner.z * cos - corner.x * sin];
          next.copy(OVERVIEW.middle)
            .addScaledVector(right, x * OVERVIEW.spread).addScaledVector(up, corner.y * OVERVIEW.scale).addScaledVector(back, z * OVERVIEW.spread);
          world.lerp(next, whole);
        }
        world.addScaledVector(right, inward + outward);
        if (fold > 0) {
          const [x, y] = seat[i]!;
          world.lerp(next.copy(gate).addScaledVector(along, x * DOORWAY.size).addScaledVector(up, y * DOORWAY.size), fold);
        }
        const credential = i - COUNT.experience - COUNT.education;
        chart!.light[i] = layer === 'credential' ? Math.max(Math.exp(-((credential - pass) ** 2) * 0.9) * listed, 0.12 * (1 + listed), fold * 0.5 * (1 - build)) * dim * (1 - smoothstep(0.75, 1, build)) : 0;
        const instrument = instruments[i];
        if (!instrument) {
          chart!.clear[i] = 0.02;
          return;
        }
        const { relic, tilt } = instrument;
        // The first instrument closes round the first relic while that is still coming to rest.
        const formed = i === 0 ? smoothstep(3.965, 4.05, story) : smoothstep(4.02, 4.14, story);
        const size = INSTRUMENT[instrument.layer] * formed * lerp(1, 0.56, whole) * (1 - smoothstep(0.25, 0.9, fold));
        chart!.clear[i] = size * 1.02;
        relic.object.position.copy(world);
        relic.object.scale.setScalar(size + 1e-4);
        relic.object.quaternion.copy(axes).multiply(own.setFromAxisAngle(Z, i * 0.9)).multiply(tilt);
        const read = i < COUNT.experience ? Math.abs(at - i) : Math.abs(at - COUNT.experience);
        relic.update(lerp(lerp(0.16, 0.8, whole), 1, 1 - smoothstep(0.12, 0.6, read)) * dim, seconds);
      });

      chart.years.middle.copy(CHART_ORIGIN).addScaledVector(right, shift.x * 0.35).addScaledVector(back, shift.z * 0.35);
      if (whole > 0) chart.years.middle.lerp(next.copy(OVERVIEW.middle).addScaledVector(up, -OVERVIEW.pivot.y * OVERVIEW.scale), whole);
      chart.years.middle.addScaledVector(right, inward + outward);
      chart.years.size.value = lerp(1, OVERVIEW.scale, whole);
      chart.years.rise.value = shift.y * (1 - whole);
      chart.years.shown.value = smoothstep(4.04, 4.24, story) * (1 - smoothstep(0.1, 0.7, fold)) * lerp(1, 1.8, whole);
      chart.years.thinned.value = whole;
      // The copy ends short of the middle of a wide frame, and so do the circles.
      chart.years.edge.value = lerp(-0.02, -2, behind);
      door.object.visible = build > 0;
      // In a narrow frame its posts pass behind the last lines, where a bright edge would cost legibility.
      const matt = lerp(1, 0.3, behind * smoothstep(4.98, 5.04, story));
      skyGain.value.copy(SKY_GAIN).multiplyScalar(matt);
      readerColor.value.copy(READER_COLOR).multiplyScalar(matt);
      starColor.value.copy(sun.value).multiplyScalar(matt);
      if (build > 0) {
        door.object.position.copy(gate);
        door.object.quaternion.copy(axes).multiply(own.setFromAxisAngle(Y, -turn));
        // Its light stays behind with the door, so the posts pass the next chapter's copy as dark bronze.
        door.update(build, seconds, dim * lerp(1, lerp(0.18, 0.07, behind), smoothstep(5.02, 5.07, story + 0.03 * behind)));
        beyond.update({
          open,
          rush: smoothstep(...RUSH, story),
          veil: smoothstep(...VEIL, story),
          // Where the copy fills the frame there is no free sky for it.
          wash: smoothstep(5.05, 5.075, story) * lerp(1.1, 0.5, smoothstep(5.085, 5.115, story)) * (1 - smoothstep(5.115, 5.175, story)) * lerp(1, 0.16, behind),
          fade: 1 - smoothstep(...LIFT, story),
          inside: story > RUSH[1] - 0.02,
        }, seconds);
      }
    },

    dispose() {
      chart?.dispose();
      door?.dispose();
      beyond?.dispose();
      instruments.forEach(({ relic }) => relic.dispose());
      instruments.length = 0;
      alphabet?.dispose();
      chart = door = beyond = alphabet = null;
      object.clear();
    },
  };
};

export default createConstellation;

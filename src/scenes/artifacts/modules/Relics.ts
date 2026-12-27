import { Color, Group, Matrix4, Quaternion, Vector2, Vector3, type CubeTexture, type DataTexture, type IUniform, type WebGLCubeRenderTarget } from 'three';
import { PROJECTS } from '../../../content/projects';
import { createGlyphAlphabet } from '../../../effects/arcane/glyphs';
import { createRelic, type Relic } from '../../../effects/relics/Relic';
import { SKY_LIGHT } from '../../../effects/sky/skyLight';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { compileForHdr } from '../../../utils/compile';
import { lerp, smoothstep } from '../../../utils/math';
import { narrowness } from '../../constellation';
import { FORMS, trackForm } from '../forms';
import { approach, FACING, ORBIT, READER, release } from '../shot';

const TURN = Math.PI * 2;
/** Neighbours on the orbit stand a fifth of a turn apart. */
const SPACING = TURN / PROJECTS.length;

const createRelics: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'Relics';
  const relics: Relic[] = [];
  let track: Relic | null = null;
  let alphabet: DataTexture | null = null;
  let resolution = new Vector2(16, 9);
  const upright = new Quaternion();
  const own = new Quaternion();
  const middle = new Vector3();
  const Y = new Vector3(0, 1, 0);

  return {
    name: 'Relics',
    object,

    async prepare({ renderer, shared, noise, assets, seed }) {
      const skyLight: IUniform<CubeTexture | null> = { value: null };
      alphabet = createGlyphAlphabet(seed + 4021);
      resolution = shared.uResolution.value;
      upright.setFromRotationMatrix(new Matrix4().makeBasis(ORBIT.side, ORBIT.axis, ORBIT.front));
      const light = {
        noise: noise.texture,
        skyLight,
        alphabet,
        starDirection: shared.uSunDir,
        starColor: shared.uSunColor,
        skyGain: { value: new Color().setRGB(4.2, 3.3, 2.6) },
        reader: READER,
        readerColor: { value: new Color().setRGB(3.0, 2.5, 2.9) },
        haze: { value: new Color().setRGB(1.1, 0.9, 0.8) },
      };
      PROJECTS.forEach(({ id }, i) => {
        const form = FORMS[id];
        if (!form) throw new Error(`No relic for project ${id}`);
        const relic = createRelic(id, form, light, i * 11 + 3);
        relic.object.scale.setScalar(ORBIT.scale);
        relics.push(relic);
        object.add(relic.object);
      });
      track = createRelic('track', trackForm(ORBIT.radius / ORBIT.scale), light, 71);
      track.object.scale.setScalar(ORBIT.scale);
      track.object.quaternion.copy(upright);
      object.add(track.object);
      const [sky] = await Promise.all([assets.need<WebGLCubeRenderTarget>(SKY_LIGHT), compileForHdr(renderer, object)]);
      skyLight.value = sky.texture;
    },

    update(frame) {
      const seconds = frame.reducedMotion ? 0 : frame.elapsedSeconds;
      // The reading position starts over with Chapter V; the last relic stays in front until it leaves.
      const { entry, eased } = frame.reading;
      const last = relics.length - 1, ending = smoothstep(3.82, 3.87, frame.story);
      const at = lerp(eased, last, ending);
      // With reduced motion the orbit does not travel: the next relic simply stands there and lights up.
      const front = frame.reducedMotion ? Math.min(entry, last) : at;
      const arrived = smoothstep(3.2, 3.32, frame.story);
      // Beside the copy where there is room for it, behind the copy where there is none.
      const behind = narrowness(resolution) * arrived;
      approach(frame.story, middle).addScaledVector(ORBIT.side, 0.58 * behind);
      const open = smoothstep(3.9, 4.12, frame.story);
      if (track) {
        track.object.position.copy(middle).addScaledVector(ORBIT.axis, -1.04 * ORBIT.scale);
        track.update(0.35 * (1 - open), seconds);
        track.object.scale.setScalar(ORBIT.scale * (1 + 5 * open * open));
      }
      relics.forEach((relic, i) => {
        const away = i - front;
        const angle = away * SPACING;
        relic.object.position.copy(middle)
          .addScaledVector(ORBIT.front, Math.cos(angle) * ORBIT.radius)
          .addScaledVector(ORBIT.side, Math.sin(angle) * ORBIT.radius);
        own.setFromAxisAngle(Y, FACING + 0.30 * Math.sin(seconds * 0.11 + i) + angle * 0.5);
        relic.object.quaternion.copy(upright).multiply(own);
        // From afar every one of them still shows a light; close by, only the one being read.
        const read = 1 - smoothstep(0.10, 0.44, Math.abs(i - at));
        const gone = release(i, frame.story, relic.object.position);
        // Small enough at last to stand inside the instrument that forms around it, and then only its light is left.
        const spent = smoothstep(4.05, 4.12, frame.story);
        relic.object.scale.setScalar(ORBIT.scale * lerp(1, i === 0 ? 0.62 : 0.42, gone) * (1 - spent) + 1e-4);
        const flying = smoothstep(0.02, 0.3, gone);
        relic.update(Math.max(lerp(0.45, read, arrived), flying) * (1 - 0.5 * behind), seconds);
      });
    },

    dispose() {
      relics.forEach((relic) => relic.dispose());
      relics.length = 0;
      track?.dispose();
      track = null;
      alphabet?.dispose();
      alphabet = null;
      object.clear();
    },
  };
};

export default createRelics;

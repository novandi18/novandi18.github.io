import {
  Color,
  Group,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type BufferGeometry,
  type CubeTexture,
  type IUniform,
  type Texture,
  type WebGLCubeRenderTarget,
  type WebGLRenderer,
} from 'three';
import { ARTWORKS } from '../../../content/artworks';
import { createArcaneRing, type ArcaneDrive, type ArcaneRing } from '../../../effects/arcane/ArcaneRing';
import { GENESIS_RING } from '../../../effects/arcane/preset';
import { createHungPicture, createMoulding, FRAME_WIDTH, type HungPicture } from '../../../effects/gallery/HungPicture';
import { createPortal, type Portal } from '../../../effects/portal/Portal';
import { OPEN_SKY, SKY_LIGHT, type SkyAsset } from '../../../effects/sky/skyLight';
import { createStillwater, type Stillwater } from '../../../effects/water/Stillwater';
import type { SceneModule, SceneModuleFactory } from '../../../engine/contracts';
import { compileForHdr } from '../../../utils/compile';
import { clamp, lerp, range, smootherstep, smoothstep } from '../../../utils/math';
import { narrowness } from '../../constellation';
import { CLEARANCE, createDock, dockPicture } from '../dock';
import { ASIDE, AHEAD, CAROUSEL, FIRST_SIGHT, FLAT, LEVEL, STANDING, STANDING_NARROW, UPRIGHT } from '../shot';

const TURN = Math.PI * 2;
/** Neighbours on the ring stand a third of a turn apart. */
const SPACING = TURN / ARTWORKS.length;
/** Until the page has laid out its stage, and wherever it lists the pictures, the ring starts to rise here. */
const RISE = 5.86;

const SIGHT_SIZE = 1024;

const createStillSea: SceneModuleFactory = (): SceneModule => {
  const object = new Group();
  object.name = 'StillSea';
  let renderer: WebGLRenderer | null = null;
  let water: Stillwater | null = null;
  let ring: ArcaneRing | null = null;
  let portal: Portal | null = null;
  let moulding: BufferGeometry | null = null;
  /** What the water mirrors as a whole. */
  const gate = new Group();
  const pictures: HungPicture[] = [];
  const art: Texture[] = [];
  let resolution = new Vector2(16, 9);
  const target = new WebGLRenderTarget(SIGHT_SIZE, SIGHT_SIZE, {
    type: HalfFloatType,
    samples: 4,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  });
  const drive: ArcaneDrive = { draw: 0, radius: 1, spread: 1, time: 0, open: 0, energy: 0, release: 0 };
  const keyPower = { value: 0 };
  const keyPosition = { value: new Vector3() };

  const flat = new Quaternion().setFromRotationMatrix(FLAT);
  const upright = new Quaternion().setFromRotationMatrix(UPRIGHT);
  const middle = new Vector3();
  const place = new Vector3();
  const dock = createDock();
  const turned = new Quaternion();
  const own = new Quaternion();
  const matrix = new Matrix4();
  const Y = new Vector3(0, 1, 0);
  const ONE = new Vector3(1, 1, 1);
  /** Pictures stand upright and look back at the visitor. */
  const upstanding = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(ASIDE, Y, AHEAD.clone().negate()));

  return {
    name: 'StillSea',
    object,
    sight: { ...FIRST_SIGHT, target },

    async prepare({ renderer: gl, shared, noise, assets, seed }) {
      renderer = gl;
      const skyLight: IUniform<CubeTexture | null> = { value: null };
      resolution = shared.uResolution.value;
      const loader = new TextureLoader();
      const [sky] = await Promise.all([
        assets.need<SkyAsset>(OPEN_SKY),
        ...ARTWORKS.map(async ({ thumb }, i) => {
          const texture = await loader.loadAsync(thumb.src);
          texture.colorSpace = SRGBColorSpace;
          texture.anisotropy = 8;
          art[i] = texture;
        }),
      ]);
      const gilt = new Color().setRGB(1.0, 0.62, 0.27);
      water = createStillwater({ level: LEVEL, sky, art: art as [Texture, Texture, Texture], gilt });
      object.add(water.object);
      moulding = createMoulding();
      const light = { noise: noise.texture, skyLight, starDirection: shared.uSunDir, starColor: shared.uSunColor, gilt };
      art.forEach((texture, i) => {
        const picture = createHungPicture(texture, moulding!, light, i + 1);
        pictures.push(picture);
        object.add(picture.object);
      });
      ring = createArcaneRing(GENESIS_RING, {
        keyPosition,
        keyAxis: { value: Y.clone() },
        keyHalf: { value: 0.9 },
        keyColor: shared.uSeamColor,
        keyPower,
        sunDirection: shared.uSunDir,
        sunColor: shared.uSunColor,
      });
      portal = createPortal({ noise: noise.texture, sight: target.texture, seed });
      gate.add(ring.object, portal.object);
      object.add(gate);
      const [glow] = await Promise.all([assets.need<WebGLCubeRenderTarget>(SKY_LIGHT), compileForHdr(gl, object)]);
      skyLight.value = glow.texture;
    },

    update({ story, reading, gallery, camera, elapsedSeconds, reducedMotion }) {
      if (!renderer || !water || !ring || !portal) return;
      const seconds = reducedMotion ? 0 : elapsedSeconds;
      const narrow = narrowness(resolution);
      water.seconds.value = seconds;
      // On a phone the copy of the last chapter lies over the water.
      water.clarity.value = lerp(1, 0.4, narrow * smoothstep(5.98, 6.2, story));

      // Pictures: on the ring, in front of the visitor while they are looked at, then away over the horizon.
      const from = gallery?.from ?? 5.13;
      const to = gallery?.to ?? RISE - 0.09;
      const come = smootherstep(Math.min(from - 0.11, 5.06), from, story);
      const go = range(to, to + 0.13, story);
      const last = ARTWORKS.length - 1;
      // The reading position is still that of Chapter V when the first picture sets out, and leaves again before the last has gone.
      const at = story < from ? 0 : go > 0 ? last : clamp(reading.eased, 0, last);
      pictures.forEach((picture, i) => {
        const box = gallery?.places[i];
        const mirrored = water!.pictures[i]!;
        if (!box || go >= 1) {
          picture.object.visible = false;
          mirrored.form.w = 0;
          return;
        }
        const { halfWidth, halfHeight, unit } = dockPicture(box, camera, dock);

        const away = i - at;
        const angle = away * SPACING + (1 - come) * 1.5 + go * go * 1.5;
        const reach = CAROUSEL.radius * (1 + 2.6 * go * go * go);
        place.copy(CAROUSEL.middle)
          .addScaledVector(ASIDE, Math.sin(angle) * reach)
          .addScaledVector(AHEAD, -Math.cos(angle) * reach);
        place.y = LEVEL + CLEARANCE + halfHeight + unit * FRAME_WIDTH;
        own.setFromAxisAngle(Y, Math.sin(angle) * 0.55);
        turned.copy(upstanding).multiply(own);
        // Comes to rest before the page lights the picture itself, so that both lie exactly on each other.
        const near = smootherstep(0, 0.88, 1 - Math.abs(away)) * smootherstep(0.25, 0.97, come) * (1 - smoothstep(0, 0.6, go));
        picture.object.position.copy(place).lerp(dock.position, near);
        picture.object.quaternion.copy(turned).slerp(camera.quaternion, near);
        const shown = smoothstep(0, 0.25, come) * (1 - smoothstep(0.72, 1, go));
        const lit = lerp(0.1, 1, near * near) * shown;
        picture.update(halfWidth, halfHeight, unit, lit, shown);
        mirrored.from.copy(matrix.compose(picture.object.position, picture.object.quaternion, ONE)).invert();
        mirrored.form.set(halfWidth * shown, halfHeight * shown, unit * FRAME_WIDTH, shown > 0.01 ? lerp(0.1, 0.62, lit) : 0);
      });
      const distance = (i: number): number => pictures[i]!.object.position.distanceToSquared(camera.position);
      water.order.sort((a, b) => distance(b) - distance(a));

      // The ring draws together and stands up; the portal opens in it.
      const rise = Math.max(RISE, to + 0.05);
      const gather = smootherstep(rise, 6.12, story);
      const lift = smootherstep(lerp(rise, 6.12, 0.22), 6.17, story);
      const open = range(6.1, 6.44, story);
      drive.draw = smoothstep(5.09, 5.2, story) * 0.5 + 0.5 * smoothstep(6.08, 6.38, story);
      drive.radius = lerp(CAROUSEL.radius, STANDING.radius, gather);
      drive.time = seconds;
      drive.open = gather;
      drive.energy = 0.25 * open * (1 - open) * 4;
      ring.update(drive);
      middle.copy(CAROUSEL.middle).lerp(place.copy(STANDING.middle).lerp(STANDING_NARROW, narrow), gather);
      // It leaves the water early, so that the wide half swings through the air and not through the camera.
      middle.y = lerp(CAROUSEL.middle.y, STANDING.middle.y, smootherstep(rise, 6.1, story));
      ring.object.position.copy(middle);
      ring.object.quaternion.copy(flat).slerp(upright, lift);
      portal.object.position.copy(middle);
      portal.object.quaternion.copy(ring.object.quaternion);
      portal.object.scale.setScalar(drive.radius);
      portal.update(open, seconds, resolution.y / (2 * Math.tan((camera.fov * Math.PI) / 360)));
      keyPosition.value.copy(middle);
      keyPower.value = 0.7 * open;
      water.ring.from.copy(matrix.compose(middle, ring.object.quaternion, place.setScalar(drive.radius))).invert();
      water.ring.standing.value = lift;
      water.ring.portal.value = open;
      water.mirror(renderer, ring.object.visible ? gate : null, camera, resolution);
      // Its lower edge breaks the surface and sends rings out.
      const stirred = smoothstep(rise + 0.04, rise + 0.12, story) * lerp(1, 0.35, smoothstep(6.15, 6.5, story));
      water.stir.set(middle.x, middle.z, stirred * 0.018, lerp(3.4, 2.2, gather));
    },

    dispose() {
      water?.dispose();
      ring?.dispose();
      portal?.dispose();
      pictures.forEach((picture) => picture.dispose());
      pictures.length = 0;
      art.forEach((texture) => texture.dispose());
      art.length = 0;
      moulding?.dispose();
      target.dispose();
      renderer = water = ring = portal = moulding = null;
      gate.clear();
      object.clear();
    },
  };
};

export default createStillSea;

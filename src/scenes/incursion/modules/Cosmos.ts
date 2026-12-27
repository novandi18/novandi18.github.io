import {
  Group,
  type IUniform,
} from 'three';
import type { SceneModule } from '../../../engine/contracts';
import { STORY_END } from '../../../engine/timeline/story';
import { bakeSkyLight, OPEN_SKY, SKY_LIGHT, type SkyAsset } from '../../../effects/sky/skyLight';
import { smoothstep } from '../../../utils/math';
import { createDust, type Dust } from '../cosmos/dust';
import { applyMood, createMood } from '../cosmos/mood';
import { createNebula, type Nebula } from '../cosmos/nebula';
import { createStars, type Stars } from '../cosmos/stars';
import { compileForHdr } from '../../../utils/compile';

/**
 * The Deep: nebula, stars and dust. Covers the full sphere and wraps around the camera, so it
 * persists behind every chapter. `cosmos/mood.ts` grades it along the story.
 */
export default function createCosmos(): SceneModule {
  const object = new Group();
  object.name = 'Cosmos';
  // Separate from the shared clock so reduced motion can hold drift and twinkle still.
  const ambient: IUniform<number> = { value: 0 };
  const mood = createMood();
  let nebula: Nebula | null = null;
  let stars: Stars | null = null;
  let dust: Dust | null = null;
  let disposed = false;

  return {
    name: 'Cosmos',
    object,
    async prepare(ctx) {
      nebula = createNebula(ctx, mood, ambient);
      // Started first: the GPU bakes while this thread scatters the stars.
      const baked = nebula.bake(() => disposed);
      const { sky } = nebula;
      void ctx.assets.share(SKY_LIGHT, () => baked.then(() => bakeSkyLight(ctx.baker, sky)));
      void ctx.assets.share(OPEN_SKY, (): Promise<SkyAsset> =>
        baked.then(() => ({ texture: sky, tint: mood.uMoodTint, exposure: mood.uMoodExposure, dispose: () => undefined })));
      stars = createStars(ctx, mood, nebula.sky, ambient);
      dust = createDust(ctx, mood, nebula.sky, ambient);
      object.add(nebula.mesh, stars.object, dust.mesh);
      await Promise.all([baked, compileForHdr(ctx.renderer, object)]);
    },
    update(frame, hero) {
      ambient.value = frame.reducedMotion ? 0 : frame.elapsedSeconds;
      applyMood(mood, frame.globalProgress * STORY_END);
      // The name scrolls away as the gate opens, and the dust may fill the frame again.
      if (dust) dust.textQuiet.value = 1 - smoothstep(0.72, 0.95, hero.progress);
    },
    dispose() {
      disposed = true;
      nebula?.dispose();
      stars?.dispose();
      dust?.dispose();
    },
  };
}


import { Group } from 'three';
import type { SceneModule } from '../../../engine/contracts';
import { acquireSeamField, type SeamField } from '../seam/field';
import { createStrands } from '../seam/strands';
import { createVolume } from '../seam/volume';
import { compileForHdr } from '../../../utils/compile';

/**
 * The Incursion seam: ray-marched torn veils with the fibres, braided core and tendrils that ride
 * on them. Everything is driven by the shared uniforms, so there is no per-frame CPU work.
 */
export default function createSeam(): SceneModule {
  const group = new Group();
  group.name = 'Seam';
  let field: SeamField | null = null;
  const parts: Array<{ dispose(): void }> = [];

  return {
    name: 'Seam',
    object: group,
    async prepare(ctx) {
      field = acquireSeamField(ctx.baker);
      const volume = createVolume(ctx, field);
      const strands = createStrands(ctx, field);
      parts.push(volume, strands);
      group.add(volume.mesh, strands.mesh);
      await Promise.all([field.ready, compileForHdr(ctx.renderer, group)]);
    },
    update() {},
    dispose() {
      for (const part of parts) part.dispose();
      parts.length = 0;
      group.clear();
      field?.release();
      field = null;
    },
  };
}

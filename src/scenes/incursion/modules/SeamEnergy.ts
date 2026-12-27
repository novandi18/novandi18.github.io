import { Group, type IUniform } from 'three';
import type { SceneModule } from '../../../engine/contracts';
import { smoothstep } from '../../../utils/math';
import { createArcs } from '../seam/arcs';
import { acquireSeamField, type SeamField } from '../seam/field';
import { createParticles } from '../seam/particles';
import { createShreds } from '../seam/shreds';
import { createThreads } from '../seam/threads';
import { compileForHdr } from '../../../utils/compile';

/** Everything the seam throws off: torn matter, lightning, arcane threads and the shreds behind it. */
export default function createSeamEnergy(): SceneModule {
  const group = new Group();
  group.name = 'SeamEnergy';
  const parts: Array<{ dispose(): void }> = [];
  let field: SeamField | null = null;
  // How much of the torn matter behind the tunnel is alight.
  const wake: IUniform<number> = { value: 0 };
  const veil: IUniform<number> = { value: 0 };

  return {
    name: 'SeamEnergy',
    object: group,
    async prepare(ctx) {
      field = acquireSeamField(ctx.baker);
      const arcs = createArcs(ctx, field);
      const particles = createParticles(ctx, field, wake);
      const threads = createThreads(ctx, field);
      const shreds = createShreds(ctx, field, veil);
      parts.push(arcs, particles, threads, shreds);
      group.add(threads.mesh, arcs.mesh, particles.mesh, shreds.mesh);
      await Promise.all([field.ready, compileForHdr(ctx.renderer, group)]);
    },
    update(_frame, hero) {
      // Rises as the camera reaches the tunnel and is spent before the chapter ends on calm nebula.
      const lit = smoothstep(0.83, 0.92, hero.progress);
      wake.value = lit * (1 - smoothstep(0.945, 0.995, hero.progress));
      // The curtains go out first: the embers alone carry the drift into the next chapter.
      veil.value = lit * (1 - smoothstep(0.915, 0.955, hero.progress));
    },
    dispose() {
      for (const part of parts) part.dispose();
      parts.length = 0;
      group.clear();
      field?.release();
      field = null;
    },
  };
}

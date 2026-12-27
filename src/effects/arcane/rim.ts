import { BufferAttribute, BufferGeometry } from 'three';
import type { ArcanePlate } from './preset';

/** Values of `aFacet.x`, matched in the rim shader. */
export const FACET = { edge: 0, scale: 1, channel: 2, band: 3 } as const;

/** Width of the 45 degree edges, in ring units. */
const CHAMFER = 0.0065;

/**
 * Machined rims of a plate: chamfered lips, two engraved lands and a recessed channel between them.
 * Modelled rather than shaded, so the steps shift against each other as the camera passes through.
 *
 * Attributes: flat facet normals, and `aFacet` = (kind, distance along the facet, facet width,
 * depth through the plate 0..1). The distance grows along cross(normal, tangent).
 */
export function createRimGeometry({ inner, outer, thickness: t }: ArcanePlate, segments: number): BufferGeometry {
  const c = CHAMFER;
  // Cross-section from the front face to the back. x is depth into the metal, z along the axis.
  // The first point tucks under the face, so the two never part at the anti-aliased edge.
  const section: ReadonlyArray<readonly [x: number, z: number, kind: number]> = [
    [0.003, 0, FACET.edge],
    [-c, -c, FACET.scale],
    [-c, -0.38 * t, FACET.edge],
    [0, -0.38 * t - c, FACET.channel],
    [0, -0.68 * t, FACET.edge],
    [-c, -0.68 * t - c, FACET.band],
    [-c, c - t, FACET.edge],
    [0, -t, FACET.edge],
  ];
  const position: number[] = [];
  const normal: number[] = [];
  const facet: number[] = [];
  const index: number[] = [];

  // Facets run back to front: the rims blend without depth writes, so nearer steps must come last.
  for (const [radius, facing] of [[outer, 1], [inner, -1]] as const) {
    for (let k = section.length - 2; k >= 0; k--) {
      const [x0, z0, kind] = section[k]!;
      const [x1, z1] = section[k + 1]!;
      const width = Math.hypot(x1 - x0, z1 - z0);
      const [r0, r1] = [radius - facing * x0, radius - facing * x1];
      const nr = (facing * (z0 - z1)) / width;
      const nz = (x0 - x1) / width;
      const base = position.length / 3;
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        position.push(cos * r0, sin * r0, z0, cos * r1, sin * r1, z1);
        normal.push(cos * nr, sin * nr, nz, cos * nr, sin * nr, nz);
        const [s0, s1] = facing < 0 ? [0, width] : [width, 0];
        facet.push(kind, s0, width, -z0 / t, kind, s1, width, -z1 / t);
        if (i === segments) continue;
        const a = base + i * 2;
        if (facing > 0) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        else index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('aFacet', new BufferAttribute(new Float32Array(facet), 4));
  geometry.setIndex(index);
  return geometry;
}

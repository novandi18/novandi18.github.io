import { Vector3 } from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import type { Rng } from '../../../utils/rng';

export interface VoronoiCell {
  site: Vector3;
  /** Indices into `corners`, counter-clockwise seen from outside the sphere. */
  corners: number[];
  /** neighbours[k] is the cell across the edge corners[k] -> corners[k + 1]. */
  neighbours: number[];
}

export interface SphereVoronoi {
  cells: VoronoiCell[];
  corners: Vector3[];
}

/**
 * Dart throwing with a position-dependent, jittered radius. Pure Poisson discs give cells of
 * near-equal size, which reads as a football; the jitter mixes slabs with slivers.
 */
export function scatterSites(rng: Rng, spacing: (dir: Vector3) => number, attempts: number): Vector3[] {
  const sites: Vector3[] = [];
  const radii: number[] = [];
  const candidate = new Vector3();
  for (let i = 0; i < attempts; i++) {
    candidate.set(...rng.unitVector());
    const radius = spacing(candidate) * (0.5 + 1.5 * rng.next() ** 2.2);
    let clear = true;
    for (let k = 0; k < sites.length; k++) {
      const limit = Math.min(radius, radii[k]!);
      if (sites[k]!.distanceToSquared(candidate) < limit * limit) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    sites.push(candidate.clone());
    radii.push(radius);
  }
  return sites;
}

/** Spherical Voronoi diagram as the dual of the Delaunay triangulation, i.e. the convex hull. */
export function sphereVoronoi(sites: Vector3[]): SphereVoronoi {
  const index = new Map<Vector3, number>(sites.map((site, i) => [site, i]));
  const hull = new ConvexHull().setFromPoints(sites);
  const corners: Vector3[] = [];
  const cells: VoronoiCell[] = sites.map((site) => ({ site, corners: [], neighbours: [] }));
  // For each site: the triangle following a given incoming neighbour, counter-clockwise.
  const fans: Array<Map<number, { corner: number; next: number }>> = sites.map(() => new Map());

  for (const face of hull.faces) {
    const corner = corners.push(face.normal.clone().normalize()) - 1;
    const ids: number[] = [];
    let edge = face.edge;
    do {
      ids.push(index.get(edge.head().point)!);
      edge = edge.next;
    } while (edge !== face.edge);
    for (let k = 0; k < ids.length; k++) {
      const self = ids[k]!;
      fans[self]!.set(ids[(k + 1) % ids.length]!, { corner, next: ids[(k + ids.length - 1) % ids.length]! });
    }
  }

  for (let i = 0; i < sites.length; i++) {
    const fan = fans[i]!;
    const start = fan.keys().next().value;
    if (start === undefined) continue;
    let from = start;
    const cell = cells[i]!;
    for (let guard = 0; guard < fan.size; guard++) {
      const step = fan.get(from);
      if (!step) break;
      // Leaving this triangle crosses the Delaunay edge to `next`, whose dual starts at this corner.
      cell.corners.push(step.corner);
      cell.neighbours.push(step.next);
      from = step.next;
      if (from === start) break;
    }
  }
  return { cells, corners };
}

import { InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Sphere, Vector3 } from 'three';
import { SEAM } from '../shot';

/** Strip along x = 0..1 with y = -1 / +1 edges, drawn once per instance. */
export function ribbonGeometry(segments: number, instances: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  const position = new Float32Array((segments + 1) * 6);
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    position.set([i / segments, -1, 0, i / segments, 1, 0], i * 6);
    if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.instanceCount = instances;
  // Shapes are built in the vertex shader, so the bounds have to be stated by hand.
  geometry.boundingSphere = new Sphere(new Vector3(...SEAM.mid), 2.4);
  return geometry;
}

export const instanced = (data: Float32Array, size: number): InstancedBufferAttribute =>
  new InstancedBufferAttribute(data, size);

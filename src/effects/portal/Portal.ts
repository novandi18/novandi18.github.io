import { BufferAttribute, BufferGeometry, CircleGeometry, CustomBlending, Group, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial, type Data3DTexture, type Texture } from 'three';
import fragment from './portal.frag.glsl?raw';
import vertex from './portal.vert.glsl?raw';
import sparkFragment from './sparks.frag.glsl?raw';
import sparkVertex from './sparks.vert.glsl?raw';

const SPARKS = 150;

export interface PortalOptions {
  noise: Data3DTexture;
  /** The place on the other side. */
  sight: Texture;
  seed: number;
}

export interface Portal {
  /** Radius 1 in the plane z = 0, seen from +z. Scale and place it like the ring it stands in. */
  readonly object: Group;
  /** Call after placing. `pixels`: see sparks.vert.glsl. */
  update(open: number, seconds: number, pixels: number): void;
  dispose(): void;
}

const blend = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  premultipliedAlpha: true,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

/** An opening into another place, burning at its edge. */
export function createPortal({ noise, sight, seed }: PortalOptions): Portal {
  const object = new Group();
  object.name = 'Portal';
  const shared = { uOpen: { value: 0 }, uSeconds: { value: 0 } };
  const disc = new ShaderMaterial({
    name: 'Portal',
    uniforms: {
      ...shared,
      uNoise: { value: noise },
      uSight: { value: sight },
      uFromWorld: { value: new Matrix4() },
      uBehind: { value: 1.5 },
      uSpan: { value: 1.95 },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    ...blend,
  });
  const plane = new Mesh(new CircleGeometry(1.8, 96), disc);
  plane.renderOrder = 60;

  const seeds = new Float32Array(SPARKS * 4);
  let state = seed * 7919 + 11;
  for (let i = 0; i < seeds.length; i++) {
    state = (state * 16807) % 2147483647;
    seeds[i] = state / 2147483647;
  }
  const dots = new BufferGeometry();
  dots.setAttribute('position', new BufferAttribute(new Float32Array(SPARKS * 3), 3));
  dots.setAttribute('aSeed', new BufferAttribute(seeds, 4));
  const pixels = { value: 1000 };
  const spark = new ShaderMaterial({
    name: 'Portal.sparks',
    uniforms: { ...shared, uPixels: pixels },
    vertexShader: sparkVertex,
    fragmentShader: sparkFragment,
    ...blend,
  });
  const points = new Points(dots, spark);
  points.frustumCulled = false;
  points.renderOrder = 64;
  object.add(plane, points);

  return {
    object,
    update(open, seconds, pixelsPerUnit) {
      object.visible = open > 0;
      if (!object.visible) return;
      object.updateWorldMatrix(true, false);
      disc.uniforms.uFromWorld!.value.copy(object.matrixWorld).invert();
      shared.uOpen.value = open;
      shared.uSeconds.value = seconds;
      pixels.value = pixelsPerUnit * object.scale.x;
    },
    dispose() {
      plane.geometry.dispose();
      disc.dispose();
      dots.dispose();
      spark.dispose();
      object.clear();
    },
  };
}

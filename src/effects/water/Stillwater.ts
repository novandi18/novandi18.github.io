import {
  Matrix4,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector4,
  type Color,
  type IUniform,
  type Object3D,
  type PerspectiveCamera,
  type Texture,
  type Vector2,
  type WebGLRenderer,
} from 'three';
import type { SkyAsset } from '../sky/skyLight';
import fragment from './stillwater.frag.glsl?raw';
import { createMirror, type Mirror } from './Mirror';
import vertex from './stillwater.vert.glsl?raw';

/** Half the sheet's side. At eye height above the water its end lies a pixel or two under the true horizon. */
const REACH = 340;

export interface MirroredPicture {
  /** World to the plane of the picture, in world units. */
  readonly from: Matrix4;
  /** Half width, half height, width of the frame, and the light on it: 0 leaves it out. */
  readonly form: Vector4;
}

export interface Stillwater {
  readonly object: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly pictures: readonly MirroredPicture[];
  /** Indices of the pictures from the furthest to the nearest. */
  readonly order: number[];
  readonly ring: {
    readonly from: Matrix4;
    /** 0 lying on the water, 1 upright. */
    readonly standing: IUniform<number>;
    readonly portal: IUniform<number>;
  };
  /** Draws the ring as the surface sees it, or with null leaves it out. */
  mirror(renderer: WebGLRenderer, ring: Object3D | null, camera: PerspectiveCamera, size: Vector2): void;
  /** x and z of a disturbance, its strength, and how far it reaches. */
  readonly stir: Vector4;
  readonly seconds: IUniform<number>;
  /** 1 for a clear mirror; less where copy lies over it. */
  readonly clarity: IUniform<number>;
  dispose(): void;
}

export interface StillwaterOptions {
  level: number;
  sky: SkyAsset;
  /** Exactly three pictures, in the order of `pictures`. */
  art: readonly [Texture, Texture, Texture];
  gilt: Color;
}

/** A still sea out to the horizon, with mirror images of the few things that stand over it. */
export function createStillwater({ level, sky, art, gilt }: StillwaterOptions): Stillwater {
  const pictures = art.map(() => ({ from: new Matrix4(), form: new Vector4() }));
  const order = art.map((_, i) => i);
  const ring = { from: new Matrix4(), standing: { value: 0 }, portal: { value: 0 } };
  const present = { value: 0 };
  const below: Mirror = createMirror(level);
  const stir = new Vector4(0, 0, 0, 1);
  const seconds = { value: 0 };
  const clarity = { value: 1 };
  const material = new ShaderMaterial({
    name: 'Stillwater',
    defines: { PICTURES: pictures.length },
    uniforms: {
      uLevel: { value: level },
      uSky: { value: sky.texture },
      uMoodTint: sky.tint,
      uMoodExposure: sky.exposure,
      uSeconds: seconds,
      uClarity: clarity,
      uPictureFrom: { value: pictures.map(({ from }) => from) },
      uPicture: { value: pictures.map(({ form }) => form) },
      uArt0: { value: art[0] },
      uArt1: { value: art[1] },
      uArt2: { value: art[2] },
      uGilt: { value: gilt },
      uOrder: { value: order },
      uBelow: { value: below.texture },
      uToBelow: { value: below.toImage },
      uRing: present,
      uRingFrom: { value: ring.from },
      uStanding: ring.standing,
      uPortal: ring.portal,
      uStir: { value: stir },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    toneMapped: false,
  });
  const object = new Mesh(new PlaneGeometry(REACH * 2, REACH * 2).scale(1, -1, 1), material);
  object.name = 'Stillwater';
  object.frustumCulled = false;
  return {
    object,
    pictures,
    order,
    ring,
    stir,
    seconds,
    clarity,
    mirror(renderer, subject, camera, size) {
      present.value = subject ? 1 : 0;
      if (subject) below.render(renderer, subject, camera, size.x, size.y);
    },
    dispose() {
      below.dispose();
      object.geometry.dispose();
      material.dispose();
    },
  };
}

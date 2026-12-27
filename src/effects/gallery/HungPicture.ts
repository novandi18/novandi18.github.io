import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Color,
  type CubeTexture,
  type Data3DTexture,
  type IUniform,
  type Texture,
} from 'three';
import fragment from './frame.frag.glsl?raw';
import vertex from './frame.vert.glsl?raw';

/** Cross-section from the picture outward: distance outside its edge and height over it, in units of the moulding's width. */
const PROFILE = [
  [0.0, -0.45],
  [0.0, 0.10],
  [0.16, 0.34],
  [0.44, 0.30],
  [0.60, 0.16],
  [0.74, 0.42],
  [0.94, 0.42],
  [1.0, 0.30],
  [1.0, -0.45],
  [0.0, -0.45],
] as const;
/** The picture floats free of its frame by this much, in the same units. */
const GAP = 0.55;
/** Outer edge of the frame, in the same units. */
export const FRAME_WIDTH = GAP + 1;

const SIDES = [
  { out: [1, 0], from: [1, -1], to: [1, 1] },
  { out: [0, 1], from: [1, 1], to: [-1, 1] },
  { out: [-1, 0], from: [-1, 1], to: [-1, -1] },
  { out: [0, -1], from: [-1, -1], to: [1, -1] },
] as const;

/** Four mitred sides of one moulding. Real sizes come from uniforms, so one geometry frames every picture. */
export function createMoulding(): BufferGeometry {
  const position: number[] = [];
  const profile: number[] = [];
  const side: number[] = [];
  const index: number[] = [];
  for (const { out, from, to } of SIDES) {
    for (let j = 0; j < PROFILE.length - 1; j++) {
      const [a, b] = [PROFILE[j]!, PROFILE[j + 1]!];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nx, nz] = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
      const base = position.length / 3;
      for (const corner of [from, to]) {
        for (const point of [a, b]) {
          position.push(corner[0], corner[1], 0);
          profile.push(GAP + point[0], point[1], nx, nz);
          side.push(out[0], out[1], point[0]);
        }
      }
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('aProfile', new BufferAttribute(new Float32Array(profile), 4));
  geometry.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 3));
  geometry.setIndex(index);
  return geometry;
}

export interface PictureLight {
  noise: Data3DTexture;
  skyLight: IUniform<CubeTexture | null>;
  starDirection: IUniform<Vector3>;
  starColor: IUniform<Color>;
  gilt: Color;
}

export interface HungPicture {
  readonly object: Group;
  /** Half size of the picture and width of the moulding in world units, and the light on both. */
  update(halfWidth: number, halfHeight: number, unit: number, lit: number, shown: number): void;
  dispose(): void;
}

const LAMP = new Vector3(0, 0.82, 0.57);

/** A framed picture in space. The page shows the artwork itself; this is what hangs there while it waits or travels. */
export function createHungPicture(art: Texture, moulding: BufferGeometry, light: PictureLight, seed: number): HungPicture {
  const object = new Group();
  const lit = { value: 0 };
  const lamp = { value: new Vector3() };
  const frame = new ShaderMaterial({
    name: 'HungPicture.frame',
    uniforms: {
      uNoise: { value: light.noise },
      uSkyLight: light.skyLight,
      uStar: light.starDirection,
      uStarColor: light.starColor,
      uGilt: { value: light.gilt },
      uLamp: lamp,
      uLit: lit,
      uSeed: { value: seed * 0.37 },
      uHalf: { value: new Vector2(1, 1) },
      uUnit: { value: 0.04 },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    side: DoubleSide,
    toneMapped: false,
  });
  const canvas = new ShaderMaterial({
    name: 'HungPicture.art',
    uniforms: { uArt: { value: art }, uLit: lit },
    vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform sampler2D uArt;
uniform float uLit;
varying vec2 vUv;
void main() {
  // Under half light until the page lights the artwork itself. The back is bare board.
  vec3 color = gl_FrontFacing ? texture2D(uArt, vUv).rgb * mix(0.10, 0.62, uLit) : vec3(0.012, 0.010, 0.012);
  gl_FragColor = vec4(color, 1.0);
}`,
    side: DoubleSide,
    toneMapped: false,
  });
  const border = new Mesh(moulding, frame);
  const plane = new Mesh(new PlaneGeometry(2, 2), canvas);
  border.frustumCulled = false;
  object.add(border, plane);
  return {
    object,
    update(halfWidth, halfHeight, unit, light_, shown) {
      object.visible = shown > 0.001;
      if (!object.visible) return;
      frame.uniforms.uHalf!.value.set(halfWidth, halfHeight);
      frame.uniforms.uUnit!.value = unit;
      plane.scale.set(halfWidth, halfHeight, 1);
      object.scale.setScalar(shown);
      lit.value = light_;
      lamp.value.copy(LAMP).applyQuaternion(object.quaternion);
    },
    dispose() {
      plane.geometry.dispose();
      frame.dispose();
      canvas.dispose();
      object.clear();
    },
  };
}

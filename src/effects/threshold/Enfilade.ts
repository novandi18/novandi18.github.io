import { BackSide, BoxGeometry, Color, CustomBlending, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, type Data3DTexture } from 'three';
import fragment from './enfilade.frag.glsl?raw';
import vertex from './enfilade.vert.glsl?raw';
import { lerp } from '../../utils/math';

/** How far off the end of the corridor stands at first, and once it has come to meet the camera, in the units of the object it is hung in. */
const DEPTH = [11, 3.6] as const;

export interface EnfiladeOptions {
  noise: Data3DTexture;
  /** Half width and half height of the opening, in the units of the object it is hung in. */
  half: readonly [number, number];
  glow: readonly [number, number, number];
  gold: readonly [number, number, number];
}

export interface EnfiladeState {
  /** 0..1, the light comes from the far end up to the door. */
  open: number;
  /** 0..1, the bright end comes to meet the camera. */
  rush: number;
  /** 0..1, cloud spreads from there until there are no walls left. */
  veil: number;
  /** Strength of the light in that cloud. */
  wash: number;
  /** Presence of the whole. */
  fade: number;
  /** The camera is in it: from here on it hides whatever lies beyond its walls. */
  inside: boolean;
}

export interface Enfilade {
  readonly object: Mesh<BoxGeometry, ShaderMaterial>;
  /** Call after placing. */
  update(state: EnfiladeState, seconds: number): void;
  dispose(): void;
}

/** A corridor hung with pictures behind an opening, which the camera may enter. A box of twelve triangles; the rest is in its shader. */
export function createEnfilade({ noise, half, glow, gold }: EnfiladeOptions): Enfilade {
  const uniforms = {
    uNoise: { value: noise },
    uFromWorld: { value: new Matrix4() },
    uHalf: { value: new Vector2(...half) },
    uGlow: { value: new Color().setRGB(...glow) },
    uGold: { value: new Color().setRGB(...gold) },
    uDepth: { value: DEPTH[0] as number },
    uOpen: { value: 0 },
    uRush: { value: 0 },
    uVeil: { value: 0 },
    uWash: { value: 0 },
    uFade: { value: 0 },
    uSeconds: { value: 0 },
  };
  const material = new ShaderMaterial({
    name: 'Enfilade',
    uniforms,
    side: BackSide,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    premultipliedAlpha: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const object = new Mesh(new BoxGeometry(half[0] * 2, half[1] * 2, DEPTH[0]).translate(0, 0, -DEPTH[0] / 2), material);
  object.name = 'Enfilade';
  return {
    object,
    update({ open, rush, veil, wash, fade, inside }, seconds) {
      object.visible = open > 0 && fade > 0;
      material.depthTest = !inside;
      object.renderOrder = inside ? 80 : 0;
      object.updateWorldMatrix(true, false);
      uniforms.uFromWorld.value.copy(object.matrixWorld).invert();
      uniforms.uOpen.value = open;
      uniforms.uDepth.value = lerp(DEPTH[0], DEPTH[1], rush);
      uniforms.uRush.value = rush;
      uniforms.uVeil.value = veil;
      uniforms.uWash.value = wash;
      uniforms.uFade.value = fade;
      uniforms.uSeconds.value = seconds;
    },
    dispose() {
      object.geometry.dispose();
      material.dispose();
    },
  };
}

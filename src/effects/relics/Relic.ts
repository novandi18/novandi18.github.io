import {
  Color,
  FrontSide,
  Matrix3,
  Matrix4,
  Mesh,
  NoBlending,
  AdditiveBlending,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  Vector4,
  type CubeTexture,
  type Data3DTexture,
  type DataTexture,
  type IUniform,
} from 'three';
import kit from '../arcane/arcane.glsl?raw';
import { emitField } from './field';
import field from './field.glsl?raw';
import { createRelicGeometry, placement, type Part } from './parts';
import fragment from './relic.frag.glsl?raw';
import haloFragment from './halo.frag.glsl?raw';
import haloVertex from './halo.vert.glsl?raw';
import vertex from './relic.vert.glsl?raw';

/** Where a part stands relative to its place at rest, in its own axes. */
export interface PartMotion {
  offset: Vector3;
  /** Turn about its own z, after a tip about its own x. Radians. */
  turn: number;
  tip: number;
  scale: number;
}

export interface RelicForm {
  parts: readonly Part[];
  /** The light it keeps inside: a point with a body, a line of half-length `line`, or a `ring` about z. */
  heart: { at: readonly [number, number, number]; radius: number; line?: readonly [number, number, number]; ring?: number };
  /** Strength of that light on the metal. */
  power: number;
  /** Size and strength of the glow it leaves in the dust around it. */
  halo?: { size: number; gain: number; /** Brightness of the small star at its centre. */ star?: number };
  /** Colour of that light, linear. */
  glow: readonly [number, number, number];
  /** Sets the parts for how far the relic has woken (0..1) at an ambient time. */
  move?(motions: readonly PartMotion[], awake: number, seconds: number): void;
  /** Fineness of the forged surface; 1 suits a relic seen whole. */
  grain?: number;
  /** Strength of luminous inlay. */
  inlay?: number;
  /** How far light has run along luminous inlay, 0..1. */
  flow?(awake: number, seconds: number): number;
  /** The first `bars` parts grow: how much of each stands, 0..1 from its middle to its ends. */
  built?: { bars: number; share(awake: number): number };
}

export interface RelicLight {
  noise: Data3DTexture;
  /** May arrive after the relic is built, so that its shader can compile while the sky is baked. */
  skyLight: IUniform<CubeTexture | null>;
  alphabet: DataTexture;
  starDirection: IUniform<Vector3>;
  starColor: IUniform<Color>;
  /** Tint and strength of what the metal mirrors. */
  skyGain: IUniform<Color>;
  /** Strength of the sky seen through the gas between. */
  haze: IUniform<Color>;
  /** World direction toward the soft light the relic is read by. */
  reader: Vector3;
  readerColor: IUniform<Color>;
}

export interface Relic {
  readonly object: Object3D;
  /** `awake` 0..1 lights it and sets it in motion; `shade` takes light away and nothing else. Call after the object has been placed. */
  update(awake: number, seconds: number, shade?: number): void;
  dispose(): void;
}

/** One sculpture: a single draw call whose parts move, shadow one another and share one inner light. */
export function createRelic(name: string, form: RelicForm, light: RelicLight, seed: number): Relic {
  const { parts } = form;
  const rest = parts.map(placement);
  const poses = parts.map(() => new Matrix4());
  const unposed = parts.map(() => new Matrix4());
  const motions: PartMotion[] = parts.map(() => ({ offset: new Vector3(), turn: 0, tip: 0, scale: 1 }));
  const uniforms = {
    uPose: { value: poses },
    uUnpose: { value: unposed },
    uNoise: { value: light.noise },
    uSkyLight: light.skyLight,
    uAlphabet: { value: light.alphabet },
    uToWorld: { value: new Matrix3() },
    uFromWorld: { value: new Matrix4() },
    uStar: { value: new Vector3() },
    uStarColor: light.starColor,
    uReader: { value: new Vector3() },
    uReaderColor: light.readerColor,
    uHeart: { value: new Vector4(...form.heart.at, form.heart.radius) },
    uGlow: { value: new Color().setRGB(...form.glow) },
    uHeartForm: { value: new Vector4(...(form.heart.line ?? [0, 0, 0]), form.heart.ring ?? 0) },
    uHeartPower: { value: form.power },
    uHaze: light.haze,
    uLit: { value: 0 },
    uFlow: { value: 1 },
    uInlay: { value: form.inlay ?? 0.55 },
    uSeconds: { value: 0 },
    uSkyGain: light.skyGain,
    uSeed: { value: seed },
    uGrain: { value: form.grain ?? 1 },
    uBuilt: { value: 1 },
  };
  const material = new ShaderMaterial({
    name: `Relic:${name}`,
    defines: { PARTS: parts.length, ...(form.built ? { BUILT: form.built.bars.toFixed(1) } : {}) },
    vertexShader: vertex,
    fragmentShader: `precision highp float;
precision highp int;
varying vec2 vPlane;
uniform float uDraw;
uniform mat4 uUnpose[PARTS];
${kit}
${field}
${emitField(parts)}
${fragment}`,
    uniforms,
    side: FrontSide,
    blending: NoBlending,
    toneMapped: false,
  });
  const object = new Object3D();
  object.name = `Relic:${name}`;
  const body = new Mesh(createRelicGeometry(parts), material);
  object.add(body);
  const halo = form.halo ? createHalo(form, light, uniforms.uLit, uniforms.uSeconds, seed) : null;
  if (halo) object.add(halo);
  const step = new Matrix4();
  const spin = new Matrix4();
  const size = new Vector3();
  const turn = new Matrix3();

  return {
    object,
    update(awake, seconds, shade = 1) {
      form.move?.(motions, awake, seconds);
      motions.forEach((motion, i) => {
        spin.makeRotationX(motion.tip);
        step.makeRotationZ(motion.turn).multiply(spin).setPosition(motion.offset).scale(size.setScalar(motion.scale));
        poses[i]!.multiplyMatrices(rest[i]!, step);
        unposed[i]!.copy(poses[i]!).invert();
      });
      object.updateWorldMatrix(true, false);
      uniforms.uFromWorld.value.copy(object.matrixWorld).invert();
      // Directions: the world matrix is a rotation and one uniform scale.
      turn.setFromMatrix4(uniforms.uFromWorld.value);
      uniforms.uStar.value.copy(light.starDirection.value).applyMatrix3(turn).normalize();
      uniforms.uReader.value.copy(light.reader).applyMatrix3(turn).normalize();
      uniforms.uToWorld.value.setFromMatrix4(object.matrixWorld);
      uniforms.uLit.value = awake * shade;
      uniforms.uSeconds.value = seconds;
      uniforms.uFlow.value = form.flow?.(awake, seconds) ?? 1;
      uniforms.uBuilt.value = form.built?.share(awake) ?? 1;
    },
    dispose() {
      body.geometry.dispose();
      material.dispose();
      halo?.geometry.dispose();
      halo?.material.dispose();
      object.clear();
    },
  };
}

/** Dust lit by the heart: a soft sprite in the heart's own plane, so whatever stands before it hides it. */
function createHalo(form: RelicForm, light: RelicLight, lit: IUniform<number>, seconds: IUniform<number>, seed: number): Mesh<PlaneGeometry, ShaderMaterial> {
  const { size, gain } = form.halo!;
  const material = new ShaderMaterial({
    name: 'Relic:halo',
    uniforms: {
      uNoise: { value: light.noise },
      uCentre: { value: new Vector3(...form.heart.at) },
      uLine: { value: new Vector3(...(form.heart.line ?? [0, 0, 0])) },
      uShape: { value: new Vector4(size, form.heart.ring ?? 0, form.heart.radius, seed) },
      uGlow: { value: new Color().setRGB(...form.glow).multiplyScalar(gain) },
      uLit: lit,
      uSeconds: seconds,
      uStarred: { value: form.halo!.star ?? 0 },
    },
    vertexShader: haloVertex,
    fragmentShader: haloFragment,
    blending: AdditiveBlending,
    premultipliedAlpha: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const halo = new Mesh(new PlaneGeometry(2, 2), material);
  halo.frustumCulled = false;
  return halo;
}

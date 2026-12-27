import {
  Color,
  Group,
  Mesh,
  NormalBlending,
  RingGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  type BufferGeometry,
  type IUniform,
} from 'three';
import { lerp, smoothstep } from '../../utils/math';
import kit from './arcane.glsl?raw';
import { emitBands, extent, number } from './bands';
import { createGlyphAlphabet } from './glyphs';
import metal from './metal.glsl?raw';
import type { ArcaneLayer, ArcanePreset } from './preset';
import { createRimGeometry, FACET } from './rim';
import rim from './rim.glsl?raw';

/** Mutable drive state. Keep one instance and update its fields each frame. */
export interface ArcaneDrive {
  /** Formation, 0..1. */
  draw: number;
  /** Radius in world units. */
  radius: number;
  /** Separation of the layers along the axis; 1 is the preset's own depth. */
  spread: number;
  /** Ambient seconds. */
  time: number;
  /** 0..1, turns the layers by their gearing. */
  open: number;
  /** Extra emission of the accents, 0 at rest. */
  energy: number;
  /** 0..1, reels the orbit tracks back into their bodies. */
  release: number;
}

/** Light falling on the metal. Uniform objects are referenced, so callers may share their own. */
interface ArcaneLights {
  /** The key is a luminous line: its centre, unit direction and half length. */
  keyPosition: IUniform<Vector3>;
  keyAxis: IUniform<Vector3>;
  keyHalf: IUniform<number>;
  keyColor: IUniform<Color>;
  keyPower: IUniform<number>;
  sunDirection: IUniform<Vector3>;
  sunColor: IUniform<Color>;
}

export interface ArcaneRing {
  object: Group;
  update(drive: ArcaneDrive): void;
  dispose(): void;
}

const SEGMENTS = 288;

const VERTEX = /* glsl */ `
varying vec2 vPlane;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTangentW;
void main() {
  vPlane = position.xy;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = mat3(modelMatrix) * normal;
  vTangentW = mat3(modelMatrix) * vec3(-position.y, position.x, 0.0);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const COMMON = /* glsl */ `
precision highp float;
precision highp int;
varying vec2 vPlane;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTangentW;
uniform float uDraw;
uniform float uClock;
uniform float uEnergy;
uniform float uRelease;
uniform vec3 uPrimary;
uniform vec3 uAccent;
${kit}
${metal}
// Layers dissolve just before they would meet the lens.
float nearFade() { return smoothstep(0.03, 0.2, distance(cameraPosition, vWorld)); }
`;

const RIM_VERTEX = VERTEX.replace(
  'void main() {',
  'attribute vec4 aFacet;\nvarying vec4 vFacet;\nvoid main() {\n  vFacet = aFacet;',
);

function faceShader(layer: ArcaneLayer): string {
  const { plate } = layer;
  const bands = emitBands(layer.bands);
  const metalwork = plate
    ? /* glsl */ `
  float edgeIn = arcR - ${number(plate.inner)}, edgeOut = ${number(plate.outer)} - arcR;
  vec2 sweep = arcSweep(arcA, 0.0, 1.0, arcEase(arcStage(${number(plate.draw[0])}, ${number(plate.draw[1])})), arcR);
  plate = arcInside(max(-edgeIn, -edgeOut), arcPxR) * sweep.x;
  // Concentric tool marks from the lathe, faded out before they can alias.
  float marks = mix(0.5, arcNoise(vec2(arcR * 900.0, arcNoise(vPlane * 7.0) * 4.0)), clamp(1.5 - arcPxR * 640.0, 0.0, 1.0));
  float oxide = arcNoise(vPlane * 13.0) * 0.55 + arcNoise(vPlane * 41.0 + 7.0) * 0.45;
  // Rounded edges face the light the flat of the plate cannot.
  float roll = (1.0 - smoothstep(0.003, 0.006, edgeOut)) - (1.0 - smoothstep(0.003, 0.006, edgeIn));
  float bare = clamp(abs(roll) * 0.9 + 0.12 * oxide, 0.0, 1.0);
  vec3 bent = normalize(N + cross(T, N) * (roll * 0.95 + (marks - 0.5) * 0.12) + T * (oxide - 0.5) * 0.06);
  metalwork = metal(vWorld, bent, T, bare, 0.34 + 0.18 * oxide - 0.12 * abs(roll), marks) * mix(1.0, 0.62, oxide);
  metalwork *= 1.0 - 0.7 * arcBed;
  metalwork += uPrimary * arcGlow * 0.03 * mix(0.6, 1.4, marks) + uAccent * arcForge(sweep.y);`
    : '';
  return /* glsl */ `
${COMMON}
uniform highp sampler2D uAlphabet;
void main() {
  arcBegin(vPlane);
  vec3 N = normalize(vNormalW), T = normalize(vTangentW);
${bands}
  if (arcProfile.z > 0.0) arcLight += arcGilt * polish(N, T, arcProfile.x / arcProfile.z, arcProfile.y / arcProfile.z);
  float plate = 0.0;
  vec3 metalwork = vec3(0.0);
${metalwork}
  float cover = clamp(arcCover, 0.0, 1.0);
  // The flank of a line brighter than the screen can show would tone-map to nearly full brightness
  // and leave stairs. Dimmed like this, half covered also looks half covered afterwards.
  if (arcEdge.y > 0.0) {
    float bright = max(arcLight.r, max(arcLight.g, arcLight.b)) / arcEdge.y;
    arcLight /= 1.0 + bright * (1.0 - arcEdge.x / arcEdge.y);
  }
  vec3 color = metalwork * plate * (1.0 - cover) + arcLight;
  float alpha = plate + cover * (1.0 - plate);
  gl_FragColor = vec4(min(color, vec3(12.0)), alpha) * nearFade();
}
`;
}

const RIM_FRAGMENT = /* glsl */ `
#define FACET_EDGE ${FACET.edge}
#define FACET_SCALE ${FACET.scale}
#define FACET_CHANNEL ${FACET.channel}
uniform vec2 uPlateDraw;
${COMMON}
${rim}`;

export function createArcaneRing(preset: ArcanePreset, lights: ArcaneLights, renderOrder = 40): ArcaneRing {
  const alphabet = createGlyphAlphabet(preset.seed);
  const object = new Group();
  object.name = `ArcaneRing:${preset.name}`;
  const draw: IUniform<number> = { value: 0 };
  const clock: IUniform<number> = { value: 0 };
  const energy: IUniform<number> = { value: 0 };
  const release: IUniform<number> = { value: 0 };
  const uniforms = {
    uDraw: draw,
    uClock: clock,
    uEnergy: energy,
    uRelease: release,
    uAlphabet: { value: alphabet },
    uPrimary: { value: new Color().setRGB(...preset.colors.primary) },
    uAccent: { value: new Color().setRGB(...preset.colors.accent) },
    uFlankLeft: { value: new Color().setRGB(...preset.colors.flanks[0]) },
    uFlankRight: { value: new Color().setRGB(...preset.colors.flanks[1]) },
    uKeyPosition: lights.keyPosition,
    uKeyAxis: lights.keyAxis,
    uKeyHalf: lights.keyHalf,
    uKeyColor: lights.keyColor,
    uKeyPower: lights.keyPower,
    uSunDirection: lights.sunDirection,
    uSunColor: lights.sunColor,
  };
  const geometries: BufferGeometry[] = [];
  const materials: ShaderMaterial[] = [];

  const layers = preset.layers.map((layer, order) => {
    const pivot = new Group();
    const wheel = new Group();
    pivot.add(wheel);
    object.add(pivot);
    const uPlateDraw = { value: new Vector2(...(layer.plate?.draw ?? [0, 1])) };
    const addMesh = (geometry: BufferGeometry, vertexShader: string, fragmentShader: string, step: number): void => {
      const material = new ShaderMaterial({
        name: `Arcane:${preset.name}:${order}`,
        vertexShader,
        fragmentShader,
        uniforms: { ...uniforms, uPlateDraw },
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: NormalBlending,
        toneMapped: false,
      });
      const mesh = new Mesh(geometry, material);
      // Drawn back to front along the axis: the camera only ever approaches from +z.
      mesh.renderOrder = renderOrder + order + step;
      geometries.push(geometry);
      materials.push(material);
      wheel.add(mesh);
    };
    const reach = layer.bands.map(extent);
    const inner = Math.min(...reach.map(([lo]) => lo), layer.plate?.inner ?? 9);
    const outer = Math.max(...reach.map(([, hi]) => hi), layer.plate?.outer ?? 0);
    // Padded for the polygonal rim and for line anti-aliasing at a distance.
    addMesh(new RingGeometry(inner - 0.012, outer + 0.012, SEGMENTS, 1), VERTEX, faceShader(layer), 0.5);
    if (layer.plate) addMesh(createRimGeometry(layer.plate, SEGMENTS), RIM_VERTEX, RIM_FRAGMENT, 0);

    const hinge = layer.tilt.hinge * Math.PI * 2;
    return { layer, pivot, wheel, axis: new Vector3(Math.cos(hinge), Math.sin(hinge), 0) };
  });

  return {
    object,
    update(drive) {
      draw.value = drive.draw;
      clock.value = drive.time;
      energy.value = drive.energy;
      release.value = drive.release;
      object.visible = drive.draw > 0;
      object.scale.setScalar(Math.max(drive.radius, 1e-4));
      for (const { layer, pivot, wheel, axis } of layers) {
        const settled = smoothstep(layer.draw[0], layer.draw[1], drive.draw);
        const loose = (1 - settled) * (1 - settled);
        pivot.position.z = layer.depth * drive.spread * lerp(1, 2.1, loose);
        pivot.quaternion.setFromAxisAngle(axis, lerp(layer.tilt.rest ?? 0, layer.tilt.angle, loose));
        wheel.rotation.z = layer.spin * drive.time + (layer.gearing * drive.open - loose * Math.sign(layer.spin) * 0.12) * Math.PI * 2;
      }
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      alphabet.dispose();
      object.clear();
    },
  };
}

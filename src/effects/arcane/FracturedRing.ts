import { Color, FrontSide, Mesh, NoBlending, ShaderMaterial, Vector2, Vector3, type DataTexture, type IUniform } from 'three';
import type { Stroke } from '../../utils/strokes';
import kit from './arcane.glsl?raw';
import { emitBands, number } from './bands';
import { createGlyphAlphabet, packSigns } from './glyphs';
import metal from './metal.glsl?raw';
import type { ArcaneBand } from './preset';
import fragment from './shard.frag.glsl?raw';
import vertex from './shard.vert.glsl?raw';
import { createShardRing, type ShardRingShape } from './shards';

type Rgb = readonly [number, number, number];

/** Large signs spaced evenly around the face, one of which can be singled out. */
export interface SignStations {
  signs: ReadonlyArray<readonly Stroke[]>;
  radius: number;
  height: number;
  /** Half-width of a heavy stroke relative to half the sign's height. */
  weight: number;
}

export interface FracturedRingOptions {
  name: string;
  shape: ShardRingShape;
  face: readonly ArcaneBand[];
  back: readonly ArcaneBand[];
  stations?: SignStations;
  colors: {
    primary: Rgb;
    accent: Rgb;
    /** What a fresh break cools to; the accent if left out. */
    ember?: Rgb;
    /** Sky mirrored by the metal, from below left to above right. */
    sky: readonly [Rgb, Rgb];
    /** Light sent back by the world inside, from the side that `worldFrom` names. */
    world: Rgb;
  };
  sunDirection: IUniform<Vector3>;
  sunColor: IUniform<Color>;
  sunGain: number;
  /** Centre of the world the ring circles; its radius is 1. */
  world: readonly [number, number, number];
  /** Direction from that centre to the middle of its bright side. */
  worldFrom: IUniform<Vector3>;
  /** Light of another world, far outside the ring, that falls on loose pieces. */
  lamp?: { position: readonly [number, number, number]; glow: IUniform<Color> };
}

export interface FracturedRing {
  readonly object: Mesh;
  /** Engraving drawn so far, 0..1. */
  readonly draw: IUniform<number>;
  /** 0 whole, 1 every piece has let go; it may run past 1 while the pieces drift. */
  readonly broken: IUniform<number>;
  /** 0..1: how much of the ring, loose or not, has crumbled away. */
  readonly spent: IUniform<number>;
  readonly clock: IUniform<number>;
  /** Where the wreckage is carried, in the ring's own space. */
  readonly stream: IUniform<Vector3>;
  /** Fractional index of the station being read. */
  readonly station: IUniform<number>;
  dispose(): void;
}

function stationCode({ signs, radius, height, weight }: SignStations): string {
  return /* glsl */ `
  {
    float count = ${number(signs.length)};
    // Stations sit at the middle of their slot, as arcGlyphs places them.
    float away = abs(fract((floor(arcA * count) - uStation) / count + 0.5) - 0.5) * count;
    float lit = 1.0 - smoothstep(0.15, 0.75, away);
    arcInlaid = true;
    arcGlyphs(uSigns, ${number(radius)}, ${number(height)}, count, 0.0, ${number(weight)}, arcStage(0.35, 0.95), uPrimary, uPrimary, mix(0.55, 1.25, lit));
    arcInlaid = false;
    arcLight += uPrimary * lit * arcCover * 0.55 * step(abs(arcR - ${number(radius)}), ${number(height * 0.62)});
  }`;
}

/** One solid engraved plate that can shatter. The caller places and turns `object`. */
export function createFracturedRing(options: FracturedRingOptions): FracturedRing {
  const { shape, colors, stations } = options;
  const alphabet = createGlyphAlphabet(shape.seed);
  const signs: DataTexture | null = stations ? packSigns(stations.signs) : null;
  const draw = { value: 0 };
  const broken = { value: 0 };
  const spent = { value: 0 };
  const clock = { value: 0 };
  const stream = { value: new Vector3() };
  const station = { value: 0 };
  const colour = (rgb: Rgb): IUniform<Color> => ({ value: new Color().setRGB(...rgb) });
  const face = `${emitBands(options.face)}${stations ? stationCode(stations) : ''}`;

  const material = new ShaderMaterial({
    name: `FracturedRing:${options.name}`,
    vertexShader: vertex,
    fragmentShader: `precision highp float;
precision highp int;
varying vec2 vPlane;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTangentW;
uniform float uDraw;
uniform float uClock;
uniform float uEnergy;
uniform float uStation;
uniform vec3 uPrimary;
uniform vec3 uAccent;
uniform highp sampler2D uAlphabet;
uniform highp sampler2D uSigns;
#define OWN_SURROUNDINGS
${kit}
${metal}
${fragment.replace('FACE_BANDS', () => face).replace('BACK_BANDS', () => emitBands(options.back))}`,
    uniforms: {
      uDraw: draw,
      uBreak: broken,
      uClock: clock,
      uSpent: spent,
      uStream: stream,
      uStation: station,
      uEnergy: { value: 0 },
      uAlphabet: { value: alphabet },
      uSigns: { value: signs },
      uPrimary: colour(colors.primary),
      uAccent: colour(colors.accent),
      uEmber: colour(colors.ember ?? colors.accent),
      uLamp: { value: new Vector3(...(options.lamp?.position ?? [0, 0, 0])) },
      uLampGlow: options.lamp?.glow ?? { value: new Color(0) },
      uFlankLeft: colour(colors.sky[0]),
      uFlankRight: colour(colors.sky[1]),
      uWorldGlow: colour(colors.world),
      uWorldCenter: { value: new Vector3(...options.world) },
      uWorldFrom: options.worldFrom,
      uWidth: { value: new Vector2(shape.inner, shape.outer) },
      uSunDirection: options.sunDirection,
      uSunColor: options.sunColor,
      uSunGain: { value: options.sunGain },
      // Declared by metal.glsl for the seam, which does not reach this far.
      uKeyPosition: { value: new Vector3() },
      uKeyAxis: { value: new Vector3(0, 1, 0) },
      uKeyHalf: { value: 0 },
      uKeyColor: { value: new Color(0) },
      uKeyPower: { value: 0 },
    },
    side: FrontSide,
    blending: NoBlending,
    alphaToCoverage: true,
    toneMapped: false,
  });
  const object = new Mesh(createShardRing(shape), material);
  object.name = `FracturedRing:${options.name}`;
  // Pieces leave the bounds of the whole ring; the registry decides when it can be seen.
  object.frustumCulled = false;

  return {
    object,
    draw,
    broken,
    spent,
    clock,
    stream,
    station,
    dispose() {
      object.geometry.dispose();
      material.dispose();
      alphabet.dispose();
      signs?.dispose();
    },
  };
}

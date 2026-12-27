import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Data3DTexture,
  type IUniform,
} from 'three';
import starFragment from './star.frag.glsl?raw';
import starVertex from './star.vert.glsl?raw';
import threadFragment from './thread.frag.glsl?raw';
import threadVertex from './thread.vert.glsl?raw';
import yearFragment from './year.frag.glsl?raw';
import yearVertex from './year.vert.glsl?raw';

type Rgb = readonly [number, number, number];

export interface ChartOptions {
  /** Layer of every star, and its body in world units; 0 for a star something else draws. */
  stars: ReadonlyArray<{ layer: number; size: number }>;
  /** Two stars, and the layer of the path if it is not that of the first. */
  paths: ReadonlyArray<readonly [number, number, number?]>;
  /** Heights of the year circles, and the axis they share. */
  years: { heights: readonly number[]; middle: readonly [number, number]; radius: number };
  /** One per layer. */
  tones: readonly Rgb[];
  travelled: Rgb;
  noise: Data3DTexture;
  resolution: IUniform<Vector2>;
}

export interface Chart {
  readonly object: Group;
  /** World place of every star. Change in place, every frame. */
  readonly places: Vector3[];
  /** 0..1 per star. */
  readonly light: number[];
  /** Radius a star's instrument keeps clear of paths. */
  readonly clear: number[];
  /** Presence and number of links read, per layer. */
  readonly shown: number[];
  readonly reached: number[];
  readonly years: { middle: Vector3; right: Vector3; up: Vector3; back: Vector3; rise: IUniform<number>; size: IUniform<number>; shown: IUniform<number>; /** 0 every circle, 1 every third. */ thinned: IUniform<number>; /** Screen x, -1..1, left of which they fade out. */ edge: IUniform<number> };
  readonly seconds: IUniform<number>;
  /** 0 paths hang loose, 1 they are drawn straight. */
  readonly taut: IUniform<number>;
  readonly gain: IUniform<number>;
  dispose(): void;
}

const STRANDS = 3;
const SAMPLES = 48;
const ARC_STEPS = 220;

const attribute = (values: number[], size: number): BufferAttribute => new BufferAttribute(new Float32Array(values), size);

/** Two triangles between each pair of neighbouring rungs of a ribbon. */
function ribbons(count: number, rungs: number): number[] {
  const index: number[] = [];
  for (let k = 0; k < count; k++) {
    for (let i = 0; i + 1 < rungs; i++) {
      const a = (k * rungs + i) * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  return index;
}

/** Stars, the paths between them and the circles of the years: three draw calls, all light. */
export function createChart(options: ChartOptions): Chart {
  const { stars, paths, years } = options;
  const places = stars.map(() => new Vector3());
  const light = stars.map(() => 0);
  const clear = stars.map(() => 0);
  const shown = options.tones.map(() => 1);
  const reached = options.tones.map(() => 0);
  const seconds = { value: 0 };
  const taut = { value: 0 };
  const gain = { value: 1 };
  const colour = (rgb: Rgb): Color => new Color().setRGB(...rgb);
  const shared = {
    uStar: { value: places },
    uLight: { value: light },
    uClear: { value: clear },
    uShown: { value: shown },
    uReached: { value: reached },
    uTone: { value: options.tones.map(colour) },
    uTravelled: { value: colour(options.travelled) },
    uNoise: { value: options.noise },
    uResolution: options.resolution,
    uSeconds: seconds,
    uTaut: taut,
    uGain: gain,
  };
  const light3d = {
    defines: { STARS: stars.length, LAYERS: options.tones.length },
    blending: AdditiveBlending,
    premultipliedAlpha: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    // Ribbons are turned to the eye by the vertex shader, so they have no back.
    side: DoubleSide,
  } as const;

  const link: number[] = [];
  const ribbon: number[] = [];
  const order: number[] = [];
  const drawn = options.tones.map(() => 0);
  for (const [a, b, layer = stars[a]!.layer] of paths) {
    const place = drawn[layer]!++;
    for (let strand = 0; strand < STRANDS; strand++) {
      for (let i = 0; i < SAMPLES; i++) {
        for (const side of [-1, 1]) {
          link.push(a, b, i / (SAMPLES - 1), strand);
          ribbon.push(side, ((a * 7 + b * 13) % 17) / 17);
          order.push(layer, place);
        }
      }
    }
  }
  const threads = new BufferGeometry();
  threads.setAttribute('position', attribute(new Array<number>((link.length / 4) * 3).fill(0), 3));
  threads.setAttribute('aLink', attribute(link, 4));
  threads.setAttribute('aRibbon', attribute(ribbon, 2));
  threads.setAttribute('aOrder', attribute(order, 2));
  threads.setIndex(ribbons(paths.length * STRANDS, SAMPLES));

  const corners: number[] = [];
  const star: number[] = [];
  const quads: number[] = [];
  stars.forEach(({ layer, size }, i) => {
    if (size <= 0) return;
    const first = corners.length / 3;
    corners.push(-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0);
    for (let k = 0; k < 4; k++) star.push(i, layer, size, ((i * 11) % 19) / 19);
    quads.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  });
  const bodies = new BufferGeometry();
  bodies.setAttribute('position', attribute(corners, 3));
  bodies.setAttribute('aStar', attribute(star, 4));
  bodies.setIndex(quads);

  const ring: number[] = [];
  years.heights.forEach((height, k) => {
    for (let i = 0; i < ARC_STEPS; i++) for (const side of [-1, 1]) ring.push((i / (ARC_STEPS - 1)) * Math.PI * 2, height, side, k);
  });
  const circles = new BufferGeometry();
  circles.setAttribute('position', attribute(new Array<number>((ring.length / 4) * 3).fill(0), 3));
  circles.setAttribute('aYear', attribute(ring, 4));
  circles.setIndex(ribbons(years.heights.length, ARC_STEPS));

  const axes = { middle: new Vector3(), right: new Vector3(1, 0, 0), up: new Vector3(0, 1, 0), back: new Vector3(0, 0, 1) };
  const rise = { value: 0 };
  const size = { value: 1 };
  const yearsShown = { value: 1 };
  const thinned = { value: 0 };
  const edge = { value: -2 };
  const materials = [
    new ShaderMaterial({ ...light3d, name: 'Chart:paths', uniforms: shared, vertexShader: threadVertex, fragmentShader: threadFragment }),
    new ShaderMaterial({ ...light3d, name: 'Chart:stars', uniforms: shared, vertexShader: starVertex, fragmentShader: starFragment }),
    new ShaderMaterial({
      ...light3d,
      name: 'Chart:years',
      uniforms: {
        uMiddle: { value: axes.middle },
        uRight: { value: axes.right },
        uUp: { value: axes.up },
        uBack: { value: axes.back },
        uCircle: { value: new Vector3(...years.middle, years.radius) },
        uRise: rise,
        uSize: size,
        uYears: yearsShown,
        uThinned: thinned,
        uEdge: edge,
        uGold: { value: colour(options.travelled) },
        uResolution: options.resolution,
      },
      vertexShader: yearVertex,
      fragmentShader: yearFragment,
    }),
  ];
  const object = new Group();
  object.name = 'Chart';
  [threads, bodies, circles].forEach((geometry, i) => {
    const mesh = new Mesh(geometry, materials[i]);
    // Vertices are placed by uniforms; the registry decides when the chart can be seen.
    mesh.frustumCulled = false;
    object.add(mesh);
  });

  return {
    object,
    places,
    light,
    clear,
    shown,
    reached,
    seconds,
    taut,
    gain,
    years: {
      ...axes,
      rise,
      size,
      shown: yearsShown,
      thinned,
      edge,
    },
    dispose() {
      [threads, bodies, circles].forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      object.clear();
    },
  };
}

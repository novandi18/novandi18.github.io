import {
  BackSide,
  Camera,
  DataTexture,
  DepthTexture,
  DoubleSide,
  FloatType,
  Group,
  HalfFloatType,
  LessEqualCompare,
  LinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NearestFilter,
  NormalBlending,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  UnsignedIntType,
  Vector3,
  WebGLRenderTarget,
  type WebGLCubeRenderTarget,
} from 'three';
import type { GpuBaker } from '../../engine/baker';
import type { ModuleContext, Vec3Tuple } from '../../engine/contracts';
import lighting from '../../shaders/lighting.glsl?raw';
import noise from '../../shaders/noise.glsl?raw';
import { compileForHdr } from '../../utils/compile';
import bakeNoise from './disruption/bakeNoise.glsl?raw';
import cleftGlsl from './disruption/cleft.glsl?raw';
import cleftLight from './disruption/cleftLight.glsl?raw';
import cleftShadow from './disruption/cleftShadow.glsl?raw';
import coreBake from './disruption/core.bake.glsl?raw';
import coreFragment from './disruption/core.frag.glsl?raw';
import coreVertex from './disruption/core.vert.glsl?raw';
import { buildCrust, CORE_RADIUS, PLATE_TEXELS, type CrustFrame } from './disruption/crust';
import crustFragment from './disruption/crust.frag.glsl?raw';
import crustVertex from './disruption/crust.vert.glsl?raw';
import dust from './disruption/dust.glsl?raw';
import hazeFragment from './disruption/haze.frag.glsl?raw';
import hazeVertex from './disruption/haze.vert.glsl?raw';
import heightBake from './disruption/height.bake.glsl?raw';
import molten from './disruption/molten.glsl?raw';
import plate from './disruption/plate.glsl?raw';
import reliefBake from './disruption/relief.bake.glsl?raw';
import rockBake from './disruption/rock.bake.glsl?raw';
import rotate from './disruption/rotate.glsl?raw';
import seamShadow from './disruption/seamShadow.glsl?raw';
import shadowVertex from './disruption/shadow.vert.glsl?raw';

/** The fissure's light hovers just above the ground, so it rakes across both lips. In planet radii. */
export const CLEFT_LIGHT_RADIUS = 1.03;

const HAZE_SHELL = 1.12;
const SHADOW_SIZE = 2048;
/** Range of the slopes stored by rock.bake.glsl. */
const ROCK_SLOPE = '2.5';

export interface DisruptionWorldOptions {
  /** World position of the centre. The shaders think in planet radii, so the radius is always 1. */
  center: Vec3Tuple;
  seed: number;
  /** Where the damage is and who looks at it, relative to the planet's centre. */
  frame: CrustFrame;
  /** Light rig, referenced and never copied. `uFracture` opens the crust. */
  light: ModuleContext['shared'];
}

export interface DisruptionWorld {
  readonly object: Group;
  dispose(): void;
}

interface DisruptionMaps {
  relief: WebGLCubeRenderTarget;
  skin: WebGLCubeRenderTarget;
  rock: Awaited<ReturnType<GpuBaker['bakeVolume']>>;
  dispose(): void;
}

/** Height first, then its gradient: see height.bake.glsl for why this is two passes. */
async function bakeRelief(baker: GpuBaker): Promise<WebGLCubeRenderTarget> {
  const height = await baker.bakeCube({
    size: 2048,
    fragment: `${noise}\n${bakeNoise}\n${heightBake}`,
    type: HalfFloatType,
    mipmaps: false,
  });
  try {
    return await baker.bakeCube({
      size: 2048,
      fragment: reliefBake,
      uniforms: { uHeight: { value: height.texture } },
      anisotropy: 8,
    });
  } finally {
    height.dispose();
  }
}

async function bakeMaps(baker: GpuBaker): Promise<DisruptionMaps> {
  const [relief, skin, rock] = await Promise.all([
    bakeRelief(baker),
    baker.bakeCube({ size: 1024, fragment: `${noise}\n${bakeNoise}\n${coreBake}`, anisotropy: 8 }),
    baker.bakeVolume({ size: 128, fragment: `#define ROCK_SLOPE ${ROCK_SLOPE}\n${noise}\n${bakeNoise}\n${rockBake}` }),
  ]);
  return {
    relief,
    skin,
    rock,
    dispose: () => {
      for (const map of [relief, skin, rock]) map.dispose();
    },
  };
}

/** The broken world. Each chapter cuts its own crust; the baked rock is shared. */
export async function createDisruptionWorld(ctx: ModuleContext, options: DisruptionWorldOptions): Promise<DisruptionWorld> {
  const { frame, light } = options;
  const center = new Vector3(...options.center);
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const [maps, crust] = await Promise.all([
    ctx.assets.share('disruption-maps', () => bakeMaps(ctx.baker)),
    buildCrust(options.seed, frame),
  ]);
  keep(crust.geometry);

  const table = keep(new DataTexture(crust.table, PLATE_TEXELS, crust.plateCount, RGBAFormat, FloatType));
  table.colorSpace = LinearSRGBColorSpace;
  table.minFilter = NearestFilter;
  table.magFilter = NearestFilter;
  table.generateMipmaps = false;
  table.needsUpdate = true;

  const { cleft } = frame;
  const own = {
    uCenter: { value: center },
    ...(cleft && { uAcross: { value: cleft.across }, uOpening: { value: cleft.opening } }),
    uPole: { value: frame.pole },
    uWound: { value: crust.wound },
    uNoise: { value: ctx.noise.texture },
  };
  const defines = {
    CORE_RADIUS: CORE_RADIUS.toFixed(3),
    ...(cleft && {
      CLEFT: '',
      CLEFT_ANGLE: cleft.angle.toFixed(4),
      CLEFT_SLIDE: cleft.slide.toFixed(4),
      CLEFT_GORGE: cleft.gorge.toFixed(4),
      CLEFT_LIGHT: CLEFT_LIGHT_RADIUS.toFixed(3),
    }),
  };
  // A split world is lit by an arc instead of the seam's straight line; nothing else in the rig changes.
  const rig = cleft
    ? `#define seamPoint lineSeamPoint\n#define seamIrradiance lineSeamIrradiance\n${lighting}\n#undef seamPoint\n#undef seamIrradiance\n${cleftLight}\n${cleftGlsl}`
    : lighting;
  const unroll = cleft ? cleftShadow : seamShadow;
  const plates = cleft ? `${rotate}\n${cleftGlsl}\n${plate}` : `${rotate}\n${plate}`;

  const shadowTarget = keep(new WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthBuffer: true }));
  const shadowDepth = keep(new DepthTexture(SHADOW_SIZE, SHADOW_SIZE, UnsignedIntType));
  shadowDepth.compareFunction = LessEqualCompare;
  shadowDepth.minFilter = LinearFilter;
  shadowDepth.magFilter = LinearFilter;
  shadowTarget.depthTexture = shadowDepth;
  const shadowMaterial = keep(
    new ShaderMaterial({
      defines,
      uniforms: { ...light, ...own, uPlates: { value: table } },
      vertexShader: `${plates}\n${shadowVertex.replace('attribute', `${unroll}\nattribute`)}`,
      fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
      side: DoubleSide,
      colorWrite: false,
      toneMapped: false,
    }),
  );

  const crustMaterial = keep(
    new ShaderMaterial({
      defines: { ...defines, ROCK_SLOPE },
      uniforms: {
        ...light,
        ...own,
        uPlates: { value: table },
        uRelief: { value: maps.relief.texture },
        uRock: { value: maps.rock.texture },
        uShadow: { value: shadowTarget.depthTexture },
      },
      vertexShader: `${plates}\n${crustVertex}`,
      fragmentShader: `${rig}\n${unroll}\n${molten}\n${rotate}\n${dust}\n${crustFragment}`,
      toneMapped: false,
    }),
  );
  const crustMesh = new Mesh(crust.geometry, crustMaterial);
  // Plates travel outside the rest bounds and the world is always in shot.
  crustMesh.frustumCulled = false;
  crustMesh.renderOrder = 0;

  const shadowCaster = new Mesh(crust.geometry, shadowMaterial);
  shadowCaster.frustumCulled = false;
  shadowCaster.position.copy(center);
  const shadowScene = new Scene();
  shadowScene.add(shadowCaster);
  const shadowCamera = new Camera();
  // Drawn on demand, once per visible frame, from the same uniforms the crust is about to use.
  crustMesh.onBeforeRender = (renderer) => {
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(shadowTarget);
    renderer.clear(false, true, false);
    renderer.render(shadowScene, shadowCamera);
    renderer.setRenderTarget(previous);
  };

  const coreMaterial = keep(
    new ShaderMaterial({
      defines,
      uniforms: { ...light, ...own, uSkin: { value: maps.skin.texture } },
      vertexShader: cleft ? `${cleftGlsl}\n${coreVertex}` : coreVertex,
      fragmentShader: `${rig}\n${molten}\n${coreFragment}`,
      toneMapped: false,
    }),
  );
  const coreMesh = new Mesh(keep(cleft ? new SphereGeometry(CORE_RADIUS, 384, 240) : new SphereGeometry(CORE_RADIUS, 160, 96)), coreMaterial);
  // After the crust: nearly all of it is hidden, and early depth rejection makes that free.
  coreMesh.renderOrder = 1;

  const hazeMaterial = keep(
    new ShaderMaterial({
      defines,
      uniforms: { ...light, ...own },
      vertexShader: hazeVertex,
      fragmentShader: `${rig}\n${dust}\n${hazeFragment}`,
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: NormalBlending,
      // The far wall: anything solid inside the shell then hides it, so only sky pixels are shaded.
      side: BackSide,
    }),
  );
  const hazeMesh = new Mesh(keep(new SphereGeometry(cleft ? HAZE_SHELL + 0.14 : HAZE_SHELL, 128, 80)), hazeMaterial);
  hazeMesh.renderOrder = 10;

  const object = new Group();
  object.position.copy(center);
  object.add(crustMesh, coreMesh, hazeMesh);
  object.updateMatrixWorld(true);
  const dispose = (): void => {
    object.clear();
    for (const resource of disposables.splice(0)) resource.dispose();
  };
  try {
    await Promise.all([compileForHdr(ctx.renderer, object), compileForHdr(ctx.renderer, shadowScene)]);
  } catch (error) {
    dispose();
    throw error;
  }
  return { object, dispose };
}

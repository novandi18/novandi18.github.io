import {
  BackSide,
  Color,
  FrontSide,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  NoBlending,
  NormalBlending,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type IUniform,
  type Texture,
} from 'three';
import type { ModuleContext, Vec3Tuple } from '../../engine/contracts';
import lighting from '../../shaders/lighting.glsl?raw';
import { compileForHdr } from '../../utils/compile';
import atmosphere from './creation/atmosphere.glsl?raw';
import { bakeCreationMaps } from './creation/maps';
import planetFragment from './creation/planet.frag.glsl?raw';
import shellFragment from './creation/shell.frag.glsl?raw';
import vertexShader from './creation/sphere.vert.glsl?raw';

/** Must match AIR_TOP in atmosphere.glsl. */
const AIR_TOP = 1.034;
const Y_AXIS = new Vector3(0, 1, 0);

/** Where one layer of the globe stands at time zero, and how fast it turns. Radians. */
interface Turn {
  phase: number;
  rate: number;
}

export interface CreationWorldOptions {
  /** World position of the centre. The shaders think in planet radii, so the radius is always 1. */
  center: Vec3Tuple;
  /** Axis the globe turns about. */
  axis: Vector3;
  ground: Turn;
  clouds: Turn;
  cirrus: Turn;
  /** Light rig, referenced and never copied. */
  light: ModuleContext['shared'];
  /** Added to the star's direction for this world only, to place its terminator. */
  keyShift: Vector3;
  /** Shader variant: TITLE_CLEARING (Chapter I) or RING_SHADOW (Chapter II). */
  defines: Record<string, string>;
  uniforms?: Record<string, IUniform>;
}

export interface CreationWorld {
  readonly object: Group;
  /** Direction of the star after `keyShift`, as this world sees it. */
  readonly sun: IUniform<Vector3>;
  update(seconds: number): void;
  dispose(): void;
}

/** The blue world. Each chapter gets its own body and light; the baked globe is shared. */
export async function createCreationWorld(ctx: ModuleContext, options: CreationWorldOptions): Promise<CreationWorld> {
  const map = (): IUniform<Texture | null> => ({ value: null });
  const [uAlbedo, uRelief, uClouds, uLattice] = [map(), map(), map(), map()];
  const toGround: IUniform<Matrix3> = { value: new Matrix3() };
  const toClouds: IUniform<Matrix3> = { value: new Matrix3() };
  const toCirrus: IUniform<Matrix3> = { value: new Matrix3() };
  const sun: IUniform<Vector3> = { value: new Vector3() };
  const { light } = options;

  const air = {
    ...light,
    uSunDir: sun,
    uCenter: { value: new Vector3(...options.center) },
    uAirColor: { value: new Color().setRGB(4.9, 11.2, 40) },
    uAirAbsorb: { value: new Color().setRGB(0.85, 8.8, 0.0) },
    uDuskDepth: { value: 43 },
    uHaze: { value: 3.5 },
    uAirGain: { value: 2.0 },
    uSeamAir: { value: 0.8 },
  };
  const planet = new ShaderMaterial({
    defines: options.defines,
    vertexShader,
    fragmentShader: `${lighting}\nuniform float uTime;\n${atmosphere}\n${planetFragment}`,
    uniforms: {
      ...air,
      uAlbedo,
      uRelief,
      uClouds,
      uLattice,
      uNoise: { value: ctx.noise.texture },
      uToGround: toGround,
      uToClouds: toClouds,
      uToCirrus: toCirrus,
      uSeamFill: { value: 0.38 },
      uSunGain: { value: 1.5 },
      uGlint: { value: 1 },
      uLandTint: { value: new Color(1, 1, 1) },
      ...options.uniforms,
    },
    side: FrontSide,
    blending: NoBlending,
    toneMapped: false,
  });
  const shell = new ShaderMaterial({
    vertexShader,
    fragmentShader: `${lighting}\n${atmosphere}\n${shellFragment}`,
    uniforms: air,
    side: BackSide,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: NormalBlending,
    toneMapped: false,
  });

  const geometry = new SphereGeometry(1, 384, 256);
  const body = new Mesh(geometry, planet);
  body.name = 'creation-surface';
  const limb = new Mesh(geometry, shell);
  limb.name = 'creation-atmosphere';
  limb.scale.setScalar(AIR_TOP);
  limb.renderOrder = 10;
  const object = new Group();
  object.position.set(...options.center);
  object.add(body, limb);

  const tilt = new Quaternion().setFromUnitVectors(Y_AXIS, options.axis);
  const spin = new Quaternion();
  const matrix = new Matrix4();
  /** World -> body rotation for a layer that has turned by `angle` about the tilted axis. */
  const orient = ({ phase, rate }: Turn, seconds: number, out: Matrix3): void => {
    spin.setFromAxisAngle(Y_AXIS, phase + seconds * rate).premultiply(tilt).invert();
    out.setFromMatrix4(matrix.makeRotationFromQuaternion(spin));
  };
  const update = (seconds: number): void => {
    sun.value.copy(light.uSunDir.value).add(options.keyShift).normalize();
    orient(options.ground, seconds, toGround.value);
    orient(options.clouds, seconds, toClouds.value);
    orient(options.cirrus, seconds, toCirrus.value);
  };
  const dispose = (): void => {
    object.clear();
    geometry.dispose();
    planet.dispose();
    shell.dispose();
  };

  update(0);
  try {
    // The visible shaders compile on driver threads while the maps are still baking.
    const [maps] = await Promise.all([
      ctx.assets.share('creation-maps', () => bakeCreationMaps(ctx)),
      compileForHdr(ctx.renderer, object),
    ]);
    uAlbedo.value = maps.albedo;
    uRelief.value = maps.relief;
    uClouds.value = maps.clouds;
    uLattice.value = maps.lattice;
  } catch (error) {
    dispose();
    throw error;
  }
  return { object, sun, update, dispose };
}

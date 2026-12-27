import {
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  UnsignedByteType,
  WebGL3DRenderTarget,
  WebGLCubeRenderTarget,
  type IUniform,
  type TextureDataType,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { compileForHdr } from '../utils/compile';

type Uniforms = Record<string, IUniform>;

interface BakeOptions {
  size: number;
  /**
   * GLSL ES 3.00 body. Must define `vec4 bake(vec3 p)`.
   * Cube bakes receive a unit direction, volume bakes a coordinate in [0,1)^3.
   */
  fragment: string;
  uniforms?: Uniforms;
  type?: TextureDataType;
  mipmaps?: boolean;
  anisotropy?: number;
}

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const PRELUDE = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp samplerCube;
precision highp sampler3D;
in vec2 vNdc;
out vec4 outColor;
uniform int uLayer;
uniform float uSize;
`;

// Inverse of the GL cube-map face table, so textureCube(map, dir) returns bake(dir) exactly.
const CUBE_MAIN = /* glsl */ `
void main() {
  float a = vNdc.x, b = vNdc.y;
  vec3 d =
    uLayer == 0 ? vec3( 1.0, -b, -a) :
    uLayer == 1 ? vec3(-1.0, -b,  a) :
    uLayer == 2 ? vec3( a,  1.0,  b) :
    uLayer == 3 ? vec3( a, -1.0, -b) :
    uLayer == 4 ? vec3( a, -b,  1.0) :
                  vec3(-a, -b, -1.0);
  outColor = bake(normalize(d));
}
`;

const VOLUME_MAIN = /* glsl */ `
void main() {
  outColor = bake(vec3(vNdc * 0.5 + 0.5, (float(uLayer) + 0.5) / uSize));
}
`;

const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Renders expensive procedural functions once into textures so per-frame shaders stay cheap.
 * Work is split per face/slice and yields to the event loop, keeping the page responsive.
 */
export class GpuBaker {
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new PlaneGeometry(2, 2);
  private queue: Promise<unknown> = Promise.resolve();
  private disposed = false;

  constructor(private readonly renderer: WebGLRenderer) {}

  /** Cube map addressed by direction: seamless on spheres, no pole smearing. */
  bakeCube(options: BakeOptions): Promise<WebGLCubeRenderTarget> {
    const mipmaps = options.mipmaps ?? true;
    const target = new WebGLCubeRenderTarget(options.size, {
      format: RGBAFormat,
      type: options.type ?? UnsignedByteType,
      colorSpace: LinearSRGBColorSpace,
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: mipmaps ? LinearMipmapLinearFilter : LinearFilter,
      magFilter: LinearFilter,
      anisotropy: options.anisotropy ?? 1,
    });
    return this.bake(options, CUBE_MAIN, 6, target, (last) => {
      target.texture.generateMipmaps = mipmaps && last;
    });
  }

  /** Repeating 3D texture, for cheap volumetric sampling inside ray marchers. */
  bakeVolume(options: Omit<BakeOptions, 'mipmaps' | 'anisotropy'>): Promise<WebGL3DRenderTarget> {
    const target = new WebGL3DRenderTarget(options.size, options.size, options.size, {
      format: RGBAFormat,
      type: options.type ?? UnsignedByteType,
      colorSpace: LinearSRGBColorSpace,
      depthBuffer: false,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
    });
    target.texture.wrapR = RepeatWrapping;
    return this.bake(options, VOLUME_MAIN, options.size, target);
  }

  dispose(): void {
    this.disposed = true;
    this.geometry.dispose();
  }

  /**
   * Shaders compile in parallel as soon as a bake is requested; only the draws are serialised.
   * Drivers compile on worker threads, so queued bakes no longer wait for each other's compiler.
   */
  private bake<T extends WebGLRenderTarget>(
    options: BakeOptions,
    main: string,
    layers: number,
    target: T,
    beforeLayer?: (last: boolean) => void,
  ): Promise<T> {
    const { renderer } = this;
    const layer: IUniform<number> = { value: 0 };
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: `${PRELUDE}\n${options.fragment}\n${main}`,
      uniforms: { ...options.uniforms, uLayer: layer, uSize: { value: options.size } },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new Mesh(this.geometry, material);
    quad.frustumCulled = false;
    const scene = new Scene().add(quad);
    const compiled = compileForHdr(renderer, scene, this.camera);

    const draw = async (): Promise<T> => {
      try {
        await compiled;
        // Slices are tiny compared with cube faces; batch them to finish quickly.
        const batch = layers > 6 ? 16 : 1;
        for (let index = 0; index < layers && !this.disposed; index++) {
          layer.value = index;
          beforeLayer?.(index === layers - 1);
          const previous = renderer.getRenderTarget();
          const previousFace = renderer.getActiveCubeFace();
          renderer.setRenderTarget(target, index);
          renderer.render(scene, this.camera);
          renderer.setRenderTarget(previous, previousFace);
          if ((index + 1) % batch === 0) await nextTask();
        }
        return target;
      } finally {
        material.dispose();
      }
    };
    const result = this.queue.then(draw, draw);
    this.queue = result.catch(() => undefined);
    return result;
  }
}

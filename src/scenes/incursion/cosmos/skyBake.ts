import {
  AddEquation,
  ClampToEdgeWrapping,
  CustomBlending,
  Data3DTexture,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  Vector2,
  Vector3,
  WebGL3DRenderTarget,
  WebGLCubeRenderTarget,
  type IUniform,
  type WebGLRenderer,
} from 'three';
import noise from '../../../shaders/noise.glsl?raw';
import common from './nebula.common.glsl?raw';
import froxelBody from './nebula.froxel.glsl?raw';
import marchBody from './nebula.march.glsl?raw';
import { compileForHdr } from '../../../utils/compile';

const FACE_SIZE = 2048;
/** Tiles per face edge. Bounds the cost of any single draw call. */
const TILES = 4;
/** Jittered marches averaged per texel: antialiases the clouds and dissolves march slices. */
const PASSES = 3;
/** Coarse grid per cube face. The padding cells let filtering run past the edge without a seam. */
const GRID = { cells: 224, padding: 4, slices: 72 } as const;
const SLICES_PER_BATCH = 12;
/** Batches kept queued so the GPU never waits for the next timer tick. */
const IN_FLIGHT = 6;

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const halfFloat = {
  format: RGBAFormat,
  type: HalfFloatType,
  colorSpace: LinearSRGBColorSpace,
  minFilter: LinearFilter,
  magFilter: LinearFilter,
} as const;

export const createSkyTarget = (): WebGLCubeRenderTarget =>
  new WebGLCubeRenderTarget(FACE_SIZE, { ...halfFloat, depthBuffer: false, generateMipmaps: false });

/**
 * Bakes the volumetric sky into a cube map, one face at a time: a coarse grid holding the slow,
 * expensive terms, then a fine march that reads it. Work is split into small draws with GPU
 * fences between them, so no draw approaches the driver's watchdog and the page keeps responding.
 */
export async function bakeSky(
  renderer: WebGLRenderer,
  target: WebGLCubeRenderTarget,
  lightCount: number,
  shared: Record<string, IUniform>,
  isCancelled: () => boolean,
): Promise<void> {
  const width = GRID.cells + GRID.padding * 2;
  const grid = new WebGL3DRenderTarget(width, width, GRID.slices, { count: 3, depthBuffer: false });
  for (let i = 0; i < 3; i++) {
    const texture = new Data3DTexture(null, width, width, GRID.slices);
    texture.setValues({
      ...halfFloat,
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
      wrapR: ClampToEdgeWrapping,
    });
    // Marks the texture as GPU-owned, which three does itself only for the first attachment.
    Object.assign(texture, { isRenderTargetTexture: true });
    grid.textures[i] = texture;
  }

  const face: IUniform<number> = { value: 0 };
  const slice: IUniform<number> = { value: 0 };
  const pass: IUniform<number> = { value: 0 };
  const offset = new Vector2();
  const uniforms = { ...shared, uFace: face, uGrid: { value: new Vector3(GRID.cells, width, GRID.slices) } };
  const define = `#define LIGHT_COUNT ${lightCount}`;
  const plain = {
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  } as const;
  const froxels = new RawShaderMaterial({
    ...plain,
    name: 'Cosmos.froxels',
    fragmentShader: [define, common, froxelBody].join('\n'),
    uniforms: { ...uniforms, uSlice: slice },
  });
  const march = new RawShaderMaterial({
    ...plain,
    name: 'Cosmos.march',
    fragmentShader: [
      define,
      `#define PASSES ${PASSES}`,
      '#define MARCH_STEPS 170',
      '#define STEP_MIN 0.0200',
      '#define STEP_MAX 0.0700',
      common,
      noise,
      marchBody,
    ].join('\n'),
    uniforms: {
      ...uniforms,
      uShape: { value: grid.textures[0] },
      uDustLight: { value: grid.textures[1] },
      uGasLight: { value: grid.textures[2] },
      uSize: { value: FACE_SIZE },
      uOffset: { value: offset },
      uPass: pass,
    },
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    transparent: true,
  });

  const quad = new Mesh(new PlaneGeometry(2, 2), froxels);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const queue = new GpuQueue(renderer.getContext() as WebGL2RenderingContext);

  try {
    // Both programs are requested before waiting, so the driver compiles them side by side.
    const compiled = [compileForHdr(renderer, scene, camera)];
    quad.material = march;
    compiled.push(compileForHdr(renderer, scene, camera));
    await Promise.all(compiled);

    for (face.value = 0; face.value < 6; face.value++) {
      quad.material = froxels;
      for (let first = 0; first < GRID.slices; first += SLICES_PER_BATCH) {
        if (isCancelled()) return;
        isolated(renderer, () => {
          for (let k = first; k < Math.min(first + SLICES_PER_BATCH, GRID.slices); k++) {
            slice.value = k;
            renderer.setRenderTarget(grid, k);
            renderer.render(scene, camera);
          }
        });
        await queue.pace();
      }
      quad.material = march;
      const tileSize = Math.ceil(FACE_SIZE / TILES);
      target.scissorTest = true;
      for (let tile = 0; tile < TILES * TILES; tile++) {
        if (isCancelled()) return;
        target.scissor.set((tile % TILES) * tileSize, Math.floor(tile / TILES) * tileSize, tileSize, tileSize);
        isolated(renderer, () => {
          renderer.setRenderTarget(target, face.value);
          for (let k = 0; k < PASSES; k++) {
            pass.value = k;
            // The first pass overwrites, so the result never depends on the clear colour.
            march.blending = k === 0 ? NoBlending : CustomBlending;
            // R2 low-discrepancy sequence: even sub-texel coverage for any pass count.
            offset.set(((0.5 + k * 0.7548777) % 1) - 0.5, ((0.5 + k * 0.5698403) % 1) - 0.5);
            renderer.render(scene, camera);
          }
        });
        await queue.pace();
      }
    }
    await queue.pace(0);
  } finally {
    queue.dispose();
    target.scissorTest = false;
    froxels.dispose();
    march.dispose();
    quad.geometry.dispose();
    grid.dispose();
  }
}

/** Runs draws without disturbing the renderer state other modules rely on between their awaits. */
function isolated(renderer: WebGLRenderer, draw: () => void): void {
  const previous = renderer.getRenderTarget();
  const previousFace = renderer.getActiveCubeFace();
  const autoClear = renderer.autoClear;
  renderer.autoClear = false;
  draw();
  renderer.setRenderTarget(previous, previousFace);
  renderer.autoClear = autoClear;
}

/** Bounds how much unfinished work is submitted, without ever letting the GPU run dry. */
class GpuQueue {
  private readonly pending: WebGLSync[] = [];

  constructor(private readonly gl: WebGL2RenderingContext) {}

  /** Fences what was just drawn, then yields until at most `limit` batches are unfinished. */
  async pace(limit = IN_FLIGHT): Promise<void> {
    const { gl, pending } = this;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) pending.push(sync);
    gl.flush();
    while (pending.length > limit) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      while (pending[0] && gl.clientWaitSync(pending[0], 0, 0) !== gl.TIMEOUT_EXPIRED) {
        gl.deleteSync(pending.shift()!);
      }
    }
  }

  dispose(): void {
    for (const sync of this.pending) this.gl.deleteSync(sync);
    this.pending.length = 0;
  }
}

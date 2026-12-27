import { HalfFloatType, LinearFilter, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';

/**
 * Renders the scene once into its own multisampled HDR target.
 *
 * Why not RenderPass into a multisampled composer: EffectComposer clones its target, so every
 * later full-screen pass would write and resolve MSAA for nothing. Only geometry needs MSAA.
 * The following pass reads `texture`; this pass leaves the composer buffers untouched.
 */
export class ScenePass extends Pass {
  private readonly target: WebGLRenderTarget;

  constructor(
    readonly scene: Scene,
    private readonly camera: Camera,
    samples: number,
  ) {
    super();
    this.needsSwap = false;
    this.target = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      samples,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: false,
    });
    this.target.texture.name = 'ScenePass.color';
  }

  get texture() {
    return this.target.texture;
  }

  override setSize(width: number, height: number): void {
    this.target.setSize(width, height);
  }

  override render(renderer: WebGLRenderer): void {
    renderer.setRenderTarget(this.target);
    renderer.clear(true, true, false);
    renderer.render(this.scene, this.camera);
  }

  override dispose(): void {
    this.target.dispose();
  }
}

import {
  HalfFloatType,
  PerspectiveCamera,
  WebGLRenderTarget,
  type Camera,
  type Object3D,
  type WebGLRenderer,
} from 'three';

/**
 * Compiles materials for drawing into a linear HDR target.
 *
 * Three keys programs by the output colour space of the bound target. Compiling with the canvas
 * bound builds variants the pipeline never uses, and the real ones then stall the first frame.
 * The variant is chosen synchronously; only the wait for the driver is asynchronous.
 */
export async function compileForHdr(
  renderer: WebGLRenderer,
  object: Object3D,
  camera: Camera = new PerspectiveCamera(),
): Promise<void> {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const compiled = renderer.compileAsync(object, camera);
  renderer.setRenderTarget(previous);
  try {
    await compiled;
  } finally {
    target.dispose();
  }
}

import {
  Color,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  Plane,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';

export interface Mirror {
  readonly texture: Texture;
  /** World to the mirror image, whose coordinates run from 0 to 1 after division. */
  readonly toImage: Matrix4;
  /** Draws `subject` as the water at `level` shows it to `camera`. Light on nothing, premultiplied. */
  render(renderer: WebGLRenderer, subject: Object3D, camera: PerspectiveCamera, width: number, height: number): void;
  dispose(): void;
}

const BIAS = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** The view from below: what a camera under the surface sees is what the surface mirrors. */
export function createMirror(level: number): Mirror {
  const target = new WebGLRenderTarget(2, 2, {
    type: HalfFloatType,
    samples: 4,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
  const under = new PerspectiveCamera();
  const toImage = new Matrix4();
  const ahead = new Vector3();
  const surface = new Plane();
  const clip = new Vector4();
  const corner = new Vector4();
  const clear = new Color();

  return {
    texture: target.texture,
    toImage,
    render(renderer, subject, camera, width, height) {
      // As sharp as the frame it is seen in: right at the waterline nothing is blurred yet.
      if (target.width !== width || target.height !== height) target.setSize(width, height);
      camera.updateMatrixWorld();

      under.position.setFromMatrixPosition(camera.matrixWorld);
      ahead.set(0, 0, -1).transformDirection(camera.matrixWorld);
      under.up.set(0, 1, 0).transformDirection(camera.matrixWorld);
      under.position.y = 2 * level - under.position.y;
      ahead.y = -ahead.y;
      under.up.y = -under.up.y;
      under.lookAt(ahead.add(under.position));
      under.updateMatrixWorld();
      under.projectionMatrix.copy(camera.projectionMatrix);
      toImage.multiplyMatrices(BIAS, under.projectionMatrix).multiply(under.matrixWorldInverse);

      // Whatever dips below the surface must not hang in front of the picture: the near plane becomes
      // the surface itself (Lengyel, "Oblique View Frustum Depth Projection and Clipping").
      surface.normal.set(0, 1, 0);
      surface.constant = -level;
      surface.applyMatrix4(under.matrixWorldInverse);
      clip.set(surface.normal.x, surface.normal.y, surface.normal.z, surface.constant);
      const p = under.projectionMatrix.elements;
      corner.set((Math.sign(clip.x) + p[8]!) / p[0]!, (Math.sign(clip.y) + p[9]!) / p[5]!, -1, (1 + p[10]!) / p[14]!);
      clip.multiplyScalar(2 / clip.dot(corner));
      p[2] = clip.x;
      p[6] = clip.y;
      p[10] = clip.z + 1;
      p[14] = clip.w;
      under.projectionMatrixInverse.copy(under.projectionMatrix).invert();

      const previous = renderer.getRenderTarget();
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(subject, under);
      renderer.setRenderTarget(previous);
      renderer.setClearColor(clear, alpha);
    },
    dispose: () => target.dispose(),
  };
}

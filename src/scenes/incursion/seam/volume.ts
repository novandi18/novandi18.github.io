import { BackSide, BoxGeometry, Matrix4, Mesh, Vector3 } from 'three';
import type { ModuleContext } from '../../../engine/contracts';
import common from './common.glsl?raw';
import type { SeamField } from './field';
import { glowMaterial, seamUniforms } from './materials';
import fragment from './volume.frag.glsl?raw';

const VERTEX = /* glsl */ `
${common}
flat varying vec3 vRo;
flat varying vec2 vProj;
flat varying float vPixel;
varying vec3 vPos;
uniform vec2 uResolution;
void main() {
  vRo = toSeam(cameraPosition);
  vPos = position;
  vProj = vec2(projectionMatrix[2][2], projectionMatrix[3][2]);
  vPixel = 2.0 / (projectionMatrix[1][1] * max(uResolution.y, 1.0));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Proxy box for the ray-marched veils. Back faces, so the camera may be inside it. */
export function createVolume(ctx: ModuleContext, field: SeamField) {
  const geometry = new BoxGeometry(1.44, 3.72, 1.6);
  const material = glowMaterial({
    uniforms: {
      ...seamUniforms(ctx, field),
      uVeilGain: { value: 42 },
      uHazeGain: { value: 0.12 },
      uDust: { value: 45 },
      uRimGain: { value: 5 },
    },
    vertexShader: VERTEX,
    fragmentShader: `${common}\n${fragment}`,
    side: BackSide,
  });
  const mesh = new Mesh(geometry, material);
  const { uSeamN, uSeamT, uSeamB, uSeamMid } = ctx.shared;
  mesh.matrixAutoUpdate = false;
  mesh.matrix = new Matrix4()
    .makeBasis(uSeamN.value, uSeamT.value, uSeamB.value)
    .setPosition(new Vector3().copy(uSeamMid.value));
  mesh.renderOrder = 20;
  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

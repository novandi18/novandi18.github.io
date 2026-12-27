attribute vec3 aTangent;
attribute vec4 aSurface;
attribute vec4 aPart;

uniform mat4 uPose[PARTS];

varying vec3 vRelic;
varying vec3 vLocal;
varying vec3 vNormalR;
varying vec3 vTangentR;
varying vec4 vSurface;
flat varying vec4 vTags;

void main() {
  mat4 pose = uPose[int(aPart.x + 0.5)];
  vec4 at = pose * vec4(position, 1.0);
  vRelic = at.xyz;
  vLocal = position;
  vNormalR = mat3(pose) * normal;
  vTangentR = mat3(pose) * aTangent;
  vSurface = aSurface;
  vTags = aPart;
  gl_Position = projectionMatrix * modelViewMatrix * at;
}

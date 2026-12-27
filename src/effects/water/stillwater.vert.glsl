uniform float uLevel;
varying vec3 vWorld;
void main() {
  // The sheet travels with the camera, so it always reaches the horizon.
  vWorld = vec3(position.x + cameraPosition.x, uLevel, position.y + cameraPosition.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}

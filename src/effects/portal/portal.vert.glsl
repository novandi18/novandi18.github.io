varying vec2 vAt;
varying vec3 vWorld;
void main() {
  vAt = position.xy;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}

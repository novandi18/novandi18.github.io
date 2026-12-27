#ifdef CLEFT
uniform float uFracture;
#endif

varying vec3 vRest;
varying vec3 vWorld;

void main() {
  vRest = position;
#ifdef CLEFT
  vRest = normalize(position) * coreRadius(normalize(position), cleftOpen(uFracture));
#endif
  vec4 world = modelMatrix * vec4(vRest, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}

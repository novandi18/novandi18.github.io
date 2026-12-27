// Air beyond the limb. Drawn on the inside of the shell and depth-tested against the planet, so
// MSAA resolves the horizon per sample and nothing can glow through the disc.
varying vec3 vWorld;

void main() {
  vec3 ro = cameraPosition - uCenter;
  vec3 rd = normalize(vWorld - cameraPosition);
  vec2 hit = sphere(ro, rd, AIR_TOP);
  vec3 light, trans;
  scatter(ro, rd, max(hit.x, 0.0), hit.y, false, light, trans);
  float alpha = 1.0 - dot(trans, vec3(0.25, 0.45, 0.30));
  gl_FragColor = vec4(max(light, 0.0), clamp(alpha, 0.0, 1.0));
}

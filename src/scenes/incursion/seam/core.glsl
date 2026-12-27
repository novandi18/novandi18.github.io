// Shapes shared by everything that touches the core: strands, arcs, particles.

vec3 openAperture(vec3 p, float side) {
  float w = apertureWidth(p.y, p.z);
  float pushed = side * sqrt(p.x * p.x + w * w);
  p.x = mix(p.x, pushed, smoothstep(0.0, 0.16, w));
  return p;
}

vec3 veilPoint(float y, float z, vec3 pick) {
  return vec3(dot(sheetX(sheetField(y, z), halfGap(y, z)), pick), y, z);
}

// Strands braid around the central veil. The radius shrinks at drifting nodes, where they rejoin,
// and a small sharp jitter keeps them electric instead of rope-like.
vec3 corePoint(float y, float z, float seed, float spread, float phase) {
  float h = halfGap(y, z);
  float way = outward(y);
  vec4 own = textureLod(uField, vec3(seed, way * 0.62 - uTime * 0.030, 0.31), 0.0);
  vec4 node = textureLod(uField, vec3(0.77, way * 1.15 + y * 0.08 - uTime * 0.024, 0.11), 0.0);
  vec4 jag = textureLod(uNoise, vec3(seed * 0.7 + 0.2, way * 0.95 + y * 0.05 - uTime * 0.026, 0.47), 0.0);
  float radius = h * spread * (0.12 + smoothstep(-0.55, 0.60, node.r));
  float turn = phase + y * 2.6 + own.b * 2.4 + uTime * 0.05;
  vec3 p = veilPoint(y, z + node.g * 0.05, vec3(0.0, 1.0, 0.0));
  p.x += radius * (cos(turn) + 0.6 * own.r) + ((jag.r - 0.5) * 0.17 + (jag.a - 0.5) * 0.05) * h;
  p.z += radius * 1.3 * sin(turn);
  return p;
}

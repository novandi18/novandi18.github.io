// Pass 1 of the obsidian surface. Evaluating height once per texel and differencing the result in
// pass 2 keeps the shader small: three inlined copies took D3D over ten seconds to compile.
//   R  broad relief   G  fine relief (kept apart so half floats resolve both)   B  fissure distance

// Conchoidal fracture: glass breaks into shallow bowls that meet in sharp ridges. The squared
// distance to the nearest cell centre has exactly that profile; tilting each bowl breaks symmetry.
float flakes(vec3 p) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p);
  float best = 9.0;
  for (int k = 0; k < ROLLED(27); k++) {
    ivec3 o = cellOffset(k);
    vec3 h = hash33(i + o);
    vec3 r = vec3(o) + h - f;
    vec3 tilt = h.zxy - 0.5;
    best = min(best, dot(r, r) * (0.75 + 0.5 * h.y) + dot(r, tilt) * 0.62 + 0.24 * h.x);
  }
  return best;
}

vec2 height(vec3 p) {
  vec3 w = p + 0.10 * rolledNoise3(p * 2.3, vec3(0.0, 19.7, 43.1)) + 0.016 * crag(p * 11.0);
  // Broken provinces: some areas are fresh glass, others weathered, ropy basalt.
  float glassy = smoothstep(-0.18, 0.28, rolledNoise(p * 2.6 + 7.7) + 0.4 * rolledNoise(p * 7.0));
  float ropy = rolledRidged(w * 6.5, 6, 0.55);
  float grit = rolledFbm(p * 71.0, 4, 0.6);
  float broad = 0.034 * flakes(w * 5.2) + mix(0.019, 0.005, glassy) * ropy;
  float fine = mix(0.0045, 0.0125, glassy) * flakes(w * 14.0 + 5.0)
             + mix(0.0012, 0.0027, glassy) * flakes(p * 39.0 + 11.0)
             + mix(0.0018, 0.0003, glassy) * grit;
  return vec2(broad, fine);
}

float fissures(vec3 p) {
  vec3 w = p + 0.040 * crag(p * 9.0) + 0.014 * crag(p * 31.0 + 4.0);
  float broad = rolledBorder(w * 7.5) / 7.5;
  float fine = rolledBorder(w * 21.0 + 3.0) / 21.0;
  // Offsetting the distance makes a crack pinch out along its length instead of outlining cells.
  broad += 0.04 * smoothstep(-0.16, 0.14, rolledNoise(p * 4.7 + 13.0) + 0.5 * rolledNoise(p * 19.0));
  fine += 0.025 * smoothstep(-0.34, 0.02, rolledNoise(p * 5.9 + 71.0) + 0.6 * rolledNoise(p * 23.0));
  return min(broad, fine + 0.0007);
}

vec4 bake(vec3 q) {
  return vec4(height(q), fissures(q), 1.0);
}

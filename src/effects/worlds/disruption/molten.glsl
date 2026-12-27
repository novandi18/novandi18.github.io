// Shared by the core and by the rock it lights, so a hot vein always sits beneath a hot wall.

uniform highp sampler3D uNoise;
uniform float uTime;
uniform float uPulse;

#ifdef CLEFT
uniform float uFracture;

// The melt shows only along the fissure. Everywhere else the world has gone cold.
float exposure(vec3 q) {
  float off = max(abs(dot(q, uAcross)) - 0.8 * cleftHalf(q, cleftOpen(uFracture)), 0.0);
  return clamp(0.05 + cleftFront(q) * (0.92 * exp(-off * off * 22.0) + 0.14 * exp(-off * off * 5.0)), 0.0, 1.0);
}
#else
uniform vec3 uPole;       // unit direction, planet centre -> seam
uniform vec3 uWound;      // unit direction to the open impact

// Up to 0.18 on the far side .. 1 under the impact. Heat follows damage, but the whole core is molten.
float exposure(vec3 q) {
  float facing = smoothstep(0.0, 1.0, dot(q, uPole));
  float body = 0.18 * smoothstep(-0.9, 0.1, dot(q, uPole));
  vec3 d = q - uWound;
  return clamp(body + facing * facing * 0.30 + exp(-dot(d, d) * 5.5) * 0.6, 0.0, 1.0);
}
#endif

// Broad convection, slow enough to read as planetary.
float convection(vec3 q) {
  vec3 drift = vec3(0.0031, -0.0043, 0.0024) * uTime;
  float low = textureLod(uNoise, q * 0.42 + drift, 0.0).r;
  float mid = textureLod(uNoise, q * 1.13 - drift * 1.7 + 0.37, 0.0).r;
  return smoothstep(0.36, 0.66, low * 0.62 + mid * 0.38);
}

// Temperature ramp, 0..1 in, linear HDR out: near-black skin, deep red, the palette's fracture red
// (#D75B66), hot rose bent toward the seam's violet, and near-white for the hottest threads only.
// Each stop stays dimmer than the seam's own core, which must remain the brightest thing in frame.
vec3 heatRamp(float t) {
  vec3 c = mix(vec3(0.0), vec3(0.026, 0.0021, 0.0042), smoothstep(0.0, 0.24, t));
  c = mix(c, vec3(0.165, 0.0110, 0.0230), smoothstep(0.18, 0.46, t));
  c = mix(c, vec3(0.58, 0.074, 0.142), smoothstep(0.42, 0.68, t));
#ifdef CLEFT
  // No seam in this sky: the melt stays red and only leans toward violet at its hottest.
  c = mix(c, vec3(1.02, 0.170, 0.400), smoothstep(0.66, 0.86, t));
  return mix(c, vec3(1.55, 0.74, 1.02), smoothstep(0.86, 1.0, t));
#else
  c = mix(c, vec3(0.96, 0.215, 0.66), smoothstep(0.66, 0.86, t));
  return mix(c, vec3(1.45, 0.95, 1.50), smoothstep(0.86, 1.0, t));
#endif
}

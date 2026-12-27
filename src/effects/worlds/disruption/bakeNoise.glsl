// Rolled-up versions of the shared noise, for bakes only. Values match noise.glsl exactly.
//
// D3D's compiler unrolls every loop whose length it can prove, and the two bakes here then took
// 3.5 s to compile on a cold start. uLayer is never negative, but only we know that: adding
// min(uLayer, 0) hides the length, the loops stay loops, and the same bakes compile in 0.7 s.

#define ROLLED(n) ((n) + min(uLayer, 0))

float rolledNoise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < ROLLED(8); k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    vec3 w = mix(1.0 - u, u, vec3(o));
    r += w.x * w.y * w.z * dot(hash33(i + o) * 2.0 - 1.0, f - vec3(o));
  }
  return r * 1.15;
}

vec3 rolledNoise3(vec3 p, vec3 shift) {
  vec3 r = vec3(0.0);
  for (int k = 0; k < ROLLED(3); k++) r[k] = rolledNoise(p + shift[k]);
  return r;
}

float rolledFbm(vec3 p, int octaves, float gain) {
  float a = 0.5, s = 0.0, n = 0.0;
  for (int k = 0; k < ROLLED(octaves); k++) {
    s += a * rolledNoise(p); n += a;
    a *= gain; p = INC_ROT * p * 2.03 + 17.17;
  }
  return s / max(n, 1e-4);
}

float rolledRidged(vec3 p, int octaves, float gain) {
  float a = 0.5, s = 0.0, n = 0.0, prev = 1.0;
  for (int k = 0; k < ROLLED(octaves); k++) {
    float r = 1.0 - abs(rolledNoise(p));
    r *= r;
    s += a * r * prev; n += a;
    prev = clamp(r * 1.6, 0.0, 1.0);
    a *= gain; p = INC_ROT * p * 2.07 + 11.31;
  }
  return s / max(n, 1e-4);
}

ivec3 cellOffset(int k) { return ivec3(k % 3, (k / 3) % 3, k / 9) - 1; }

// Distance to the nearest Voronoi cell border.
float rolledBorder(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float best = 8.0;
  vec3 nearest = vec3(0.0);
  for (int k = 0; k < ROLLED(27); k++) {
    ivec3 o = cellOffset(k);
    vec3 r = vec3(o) + hash33(i + o) - f;
    float d = dot(r, r);
    if (d < best) { best = d; nearest = r; }
  }
  float border = 8.0;
  for (int k = 0; k < ROLLED(27); k++) {
    ivec3 o = cellOffset(k);
    vec3 r = vec3(o) + hash33(i + o) - f;
    vec3 e = r - nearest;
    float l = dot(e, e);
    if (l > 1e-5) border = min(border, dot(0.5 * (nearest + r), e / sqrt(l)));
  }
  return border;
}

// Vector value noise without smoothing. Its creases bend a crack in straight, brittle segments.
vec3 crag(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 s = vec3(0.0);
  for (int k = 0; k < ROLLED(8); k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    vec3 w = mix(1.0 - f, f, vec3(o));
    s += w.x * w.y * w.z * hash33(i + o);
  }
  return s * 2.0 - 1.0;
}

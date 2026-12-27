// Shared procedural noise. Import with `?raw` and concatenate ahead of the shader body.
// Integer (PCG) hashing keeps results identical across GPUs and free of sine-hash banding.

#ifndef INCURSION_NOISE
#define INCURSION_NOISE

uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}

// Three independent uniforms in [0,1) for an integer lattice cell.
vec3 hash33(ivec3 p) {
  return vec3(pcg3d(uvec3(p)) >> 8u) * (1.0 / 16777216.0);
}

float hash13(ivec3 p) { return hash33(p).x; }

// Gradient noise, roughly [-1,1], C2 continuous.
float gnoise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
#define INC_G(o) dot(hash33(i + ivec3 o) * 2.0 - 1.0, f - vec3 o)
  float r = mix(
    mix(mix(INC_G((0,0,0)), INC_G((1,0,0)), u.x), mix(INC_G((0,1,0)), INC_G((1,1,0)), u.x), u.y),
    mix(mix(INC_G((0,0,1)), INC_G((1,0,1)), u.x), mix(INC_G((0,1,1)), INC_G((1,1,1)), u.x), u.y),
    u.z);
#undef INC_G
  return r * 1.15;
}

// Tileable gradient noise: repeats every `period` lattice cells on each axis.
float gnoiseTiled(vec3 p, int period) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    ivec3 c = i + o;
    c = ((c % period) + period) % period;
    vec3 w = mix(1.0 - u, u, vec3(o));
    r += w.x * w.y * w.z * dot(hash33(c) * 2.0 - 1.0, f - vec3(o));
  }
  return r * 1.15;
}

const mat3 INC_ROT = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);

// Fractal sum, roughly [-1,1]. `octaves` must be <= 12.
float fbm(vec3 p, int octaves, float gain) {
  float a = 0.5, s = 0.0, n = 0.0;
  for (int k = 0; k < 12; k++) {
    if (k >= octaves) break;
    s += a * gnoise(p); n += a;
    a *= gain; p = INC_ROT * p * 2.03 + 17.17;
  }
  return s / max(n, 1e-4);
}

// Ridged multifractal in [0,1]: sharp crests, smooth valleys.
float ridged(vec3 p, int octaves, float gain) {
  float a = 0.5, s = 0.0, n = 0.0, prev = 1.0;
  for (int k = 0; k < 12; k++) {
    if (k >= octaves) break;
    float r = 1.0 - abs(gnoise(p));
    r *= r;
    s += a * r * prev; n += a;
    prev = clamp(r * 1.6, 0.0, 1.0);
    a *= gain; p = INC_ROT * p * 2.07 + 11.31;
  }
  return s / max(n, 1e-4);
}

// Cellular noise. x: distance to nearest feature, y: distance to nearest cell border,
// z: cell id in [0,1).
vec3 voronoi(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float best = 8.0; vec3 bestR = vec3(0.0); ivec3 bestC = ivec3(0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z);
    vec3 r = vec3(o) + hash33(i + o) - f;
    float d = dot(r, r);
    if (d < best) { best = d; bestR = r; bestC = i + o; }
  }
  float border = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z);
    vec3 r = vec3(o) + hash33(i + o) - f;
    vec3 e = r - bestR;
    float l = dot(e, e);
    if (l > 1e-5) border = min(border, dot(0.5 * (bestR + r), e / sqrt(l)));
  }
  return vec3(sqrt(best), border, hash33(bestC + 91).y);
}

// Divergence-free flow for advecting coordinates.
vec3 curl(vec3 p) {
  const float e = 0.08;
  vec3 q = p + 31.4;
  vec3 r = p + 71.9;
  float a1 = gnoise(p + vec3(0, e, 0)) - gnoise(p - vec3(0, e, 0));
  float a2 = gnoise(p + vec3(0, 0, e)) - gnoise(p - vec3(0, 0, e));
  float b1 = gnoise(q + vec3(0, 0, e)) - gnoise(q - vec3(0, 0, e));
  float b2 = gnoise(q + vec3(e, 0, 0)) - gnoise(q - vec3(e, 0, 0));
  float c1 = gnoise(r + vec3(e, 0, 0)) - gnoise(r - vec3(e, 0, 0));
  float c2 = gnoise(r + vec3(0, e, 0)) - gnoise(r - vec3(0, e, 0));
  return vec3(c2 - b1, a2 - c1, b2 - a1) / (2.0 * e);
}

#endif

// Bake-only variants of the shared noise. uZero is always 0, but the HLSL compiler cannot know
// that, so it keeps these loops as loops. Unrolled, one pass took nine seconds to compile.
uniform int uZero;

// Same lattice and values as gnoise(), with the eight corners folded into one loop body.
float gnoiseLoop(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8 + uZero; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    vec3 w = mix(1.0 - u, u, vec3(o));
    r += w.x * w.y * w.z * dot(hash33(i + o) * 2.0 - 1.0, f - vec3(o));
  }
  return r * 1.15;
}

#define gnoise gnoiseLoop

float fbmLoop(vec3 p, int octaves, float gain) {
  float a = 0.5, s = 0.0, n = 0.0;
  for (int k = 0; k < octaves + uZero; k++) {
    s += a * gnoise(p); n += a;
    a *= gain; p = INC_ROT * p * 2.03 + 17.17;
  }
  return s / max(n, 1e-4);
}

float ridgedLoop(vec3 p, int octaves, float gain) {
  float a = 0.5, s = 0.0, n = 0.0, prev = 1.0;
  for (int k = 0; k < octaves + uZero; k++) {
    float r = 1.0 - abs(gnoise(p));
    r *= r;
    s += a * r * prev; n += a;
    prev = clamp(r * 1.6, 0.0, 1.0);
    a *= gain; p = INC_ROT * p * 2.07 + 11.31;
  }
  return s / max(n, 1e-4);
}

ivec3 neighbour(int k) { return ivec3(k % 3, (k / 3) % 3, k / 9) - 1; }

// x distance to the nearest feature, y distance to the nearest border, z cell id.
vec3 voronoiLoop(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float best = 8.0; vec3 bestR = vec3(0.0); ivec3 bestC = ivec3(0);
  for (int k = 0; k < 27 + uZero; k++) {
    ivec3 o = neighbour(k);
    vec3 r = vec3(o) + hash33(i + o) - f;
    float d = dot(r, r);
    if (d < best) { best = d; bestR = r; bestC = i + o; }
  }
  float border = 8.0;
  for (int k = 0; k < 27 + uZero; k++) {
    ivec3 o = neighbour(k);
    vec3 r = vec3(o) + hash33(i + o) - f;
    vec3 e = r - bestR;
    float l = dot(e, e);
    if (l > 1e-5) border = min(border, dot(0.5 * (bestR + r), e / sqrt(l)));
  }
  return vec3(sqrt(best), border, hash33(bestC + 91).y);
}

#define fbm fbmLoop
#define ridged ridgedLoop
#define voronoi voronoiLoop

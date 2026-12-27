// Pass 1: tectonics. Output: x signed elevation (0 = sea level), y mountain uplift, z moisture, w rock variation.

// Elevation of the drifting plates, blended smoothly so plate borders never become cliffs.
float plateElevation(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float sum = 0.0, weight = 0.0;
  for (int k = 0; k < 27 + uZero; k++) {
    ivec3 o = neighbour(k);
    vec3 r = vec3(o) + hash33(i + o) - f;
    float w = exp(-dot(r, r) * 5.5);
    sum += w * (hash13(i + o + 53) * 2.0 - 1.0);
    weight += w;
  }
  return sum / max(weight, 1e-5);
}

vec4 bake(vec3 p) {
  vec3 q = p + uSeed, warp = vec3(0.0), w = q;
  // Every field below comes from one fbm in one loop: written out as ten calls it is ten inlined
  // copies, and shader compilation is most of what a visitor waits for.
  float n[10];
  for (int k = 0; k < 10 + uZero; k++) {
    if (k == 3) { warp = vec3(n[0], n[1], n[2]); w = q + warp * 0.34; }
    vec3 at = k < 3 ? q * 1.6 + (k == 0 ? 3.1 : k == 1 ? 23.7 : 47.3)
      : k == 3 ? w * 1.75 + 5.0
      : k == 4 ? w * 6.5 + 210.0
      : k == 5 ? q * 1.3 + 71.0
      : k == 6 ? w * 2.6 + 90.0
      : k == 7 ? w * 11.0 + 12.0
      : k == 8 ? q * 2.2 + warp * 0.8 + 130.0
      : w * 5.5 + 160.0;
    int octaves = k < 3 || k == 6 ? 5 : k == 5 ? 3 : k == 7 || k == 8 ? 6 : 7;
    float gain = k < 3 ? 0.52 : k == 3 || k == 8 ? 0.55 : k == 4 ? 0.62 : k == 5 || k == 6 ? 0.5 : 0.58;
    n[k] = fbm(at, octaves, gain);
  }
  float mass = n[3], detail = n[4];
  float h = plateElevation(w * 1.45) * 0.60 + mass * 0.92 + detail * 0.20 - 0.10;

  // Chains rise along plate borders, but only where the plates converge.
  float border = voronoi(w * 1.45).y;
  float converge = smoothstep(-0.25, 0.55, n[5] + 0.12);
  float chain = exp(-border * border / 0.012) * converge;
  float valley = n[6] / 0.075;
  float inland = exp(-valley * valley) * smoothstep(0.0, 0.3, h);
  float uplift = clamp(max(chain, inland * 0.75), 0.0, 1.0);

  // On ocean floor the same border only breaks the surface in places: island arcs.
  float arcs = chain * smoothstep(-0.55, -0.1, h) * (0.30 + 0.62 * n[7]);
  h += mix(arcs, uplift * 0.16, smoothstep(-0.05, 0.1, h));

  return vec4(h, uplift, 0.5 + 0.62 * n[8], 0.5 + 0.75 * n[9]);
}

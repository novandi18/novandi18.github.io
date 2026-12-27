// Broken basalt at arm's length, one repeating tile. The shared noise is band-limited, so its slope is
// always a soft blob; stone breaks into scoops that meet in creases. Storing the slope itself keeps
// those creases, and buys normal and cavity for one tap instead of four.
//   RGB  slope of the surface, encoded about 0.5 over ROCK_SLOPE   A  height, 0 pit .. 1 crest

ivec3 wrapCell(ivec3 c, int period) { return ((c % period) + period) % period; }

// Conchoidal scoops: slope in xyz, height in w. The height is continuous and only its slope jumps.
vec4 scoops(vec3 p, int period) {
  p *= float(period);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec4 nearest = vec4(0.0, 0.0, 0.0, 9.0);
  for (int k = 0; k < ROLLED(27); k++) {
    ivec3 o = cellOffset(k);
    vec3 h = hash33(wrapCell(i + o, period) + period * 7);
    vec3 r = vec3(o) + h - f, tilt = (h.zxy - 0.5) * 1.1;
    float height = dot(r, r) + dot(r, tilt) + 0.3 * h.y;
    if (height < nearest.w) nearest = vec4(-(2.0 * r + tilt) * float(period), height);
  }
  return nearest;
}

// Vesicles: gas bubbles the surface happened to cut open. Sparse, round, with a hard lip.
vec4 vesicles(vec3 p, int period) {
  p *= float(period);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec4 pit = vec4(0.0);
  for (int k = 0; k < ROLLED(27); k++) {
    ivec3 o = cellOffset(k);
    vec3 h = hash33(wrapCell(i + o, period) + 101);
    float size = 0.44 * fract(h.x * 17.31 + h.y * 5.7);
    vec3 r = vec3(o) + h - f;
    float inside = 1.0 - dot(r, r) / max(size * size, 1e-4);
    if (size > 0.17 && inside > pit.w) pit = vec4(1.6 * r / size * float(period), inside);
  }
  return pit;
}

float grit(vec3 p) {
  float s = 0.0;
  for (int k = 0; k < ROLLED(2); k++) {
    int period = 26 << k;
    vec3 q = p * float(period);
    ivec3 i = ivec3(floor(q));
    vec3 f = fract(q);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n = 0.0;
    for (int c = 0; c < ROLLED(8); c++) {
      ivec3 o = ivec3(c & 1, (c >> 1) & 1, (c >> 2) & 1);
      vec3 w = mix(1.0 - u, u, vec3(o));
      n += w.x * w.y * w.z * dot(hash33(wrapCell(i + o, period)) * 2.0 - 1.0, f - vec3(o));
    }
    s += n / float(k + 1);
  }
  return s;
}

vec4 bake(vec3 p) {
  vec4 broad = scoops(p, 5), fine = scoops(p, 13), pit = vesicles(p, 8);
  float g = grit(p);
  const float e = 0.004;
  vec3 grain = vec3(grit(p + vec3(e, 0.0, 0.0)), grit(p + vec3(0.0, e, 0.0)), grit(p + vec3(0.0, 0.0, e))) - g;
  float open = smoothstep(0.0, 0.25, pit.w);
  vec3 slope = broad.xyz * 0.115 + fine.xyz * 0.040 * (1.0 - open) + grain / e * 0.0075 - pit.xyz * 0.11 * open;
  float height = 0.5 + (broad.w - 0.42) * 0.62 + (fine.w - 0.42) * 0.30 + g * 0.16 - open * (0.28 + 0.4 * pit.w);
  return vec4(clamp(slope / ROCK_SLOPE * 0.5 + 0.5, 0.0, 1.0), clamp(height, 0.0, 1.0));
}

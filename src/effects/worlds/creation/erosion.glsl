// Pass 3: hydraulic-looking erosion. Oriented wave packets cut gullies straight downhill; every
// octave follows the slope left by the previous one, so channels branch like real drainage.
// Output: x eroded elevation, y ridge(+)/valley(-) signal, z moisture, w rock variation.
uniform samplerCube uRelief;

const float STRIPE = 5.4;

vec2 gully(vec3 p, vec3 dir) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec2 sum = vec2(0.0);
  float weight = 0.0;
  for (int k = 0; k < 27 + uZero; k++) {
    ivec3 o = neighbour(k);
    vec3 r = f - vec3(o) - hash33(i + o) * 0.8 - 0.1;
    float w = max(exp(-dot(r, r) * 2.2) - 0.012, 0.0);
    float phase = dot(r, dir) * STRIPE;
    sum += w * vec2(cos(phase), sin(phase));
    weight += w;
  }
  return sum / max(weight, 1e-4);
}

vec4 bake(vec3 p) {
  vec4 c = textureLod(uRelief, p, 0.0);
  vec3 t = normalize(cross(abs(p.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), p));
  vec3 b = cross(p, t);
  const float e = 0.0026;
  vec3 slope =
    (t * (textureLod(uRelief, p + t * e, 0.0).x - textureLod(uRelief, p - t * e, 0.0).x) +
     b * (textureLod(uRelief, p + b * e, 0.0).x - textureLod(uRelief, p - b * e, 0.0).x)) / (2.0 * e);

  float h = c.x, ridge = 0.0, norm = 0.0;
  float land = smoothstep(0.012, 0.13, h);
  float amp = 0.062, freq = 21.0;
  for (int k = 0; k < 6 + uZero; k++) {
    vec3 s = cross(p, slope);
    float len = length(s);
    s /= len + 0.4;
    vec2 g = gully(p * freq + float(k) * 7.3 + uSeed, s);
    float a = amp * land * smoothstep(0.4, 7.5, len);
    h += a * (g.x - 0.35);
    ridge += a * g.x; norm += a;
    slope -= g.y * s * STRIPE * freq * a * 0.55;
    amp *= 0.5; freq *= 2.03;
  }
  // Fine-grained rubble keeps flat ground from going smooth at close range; coves, spits and
  // skerries keep the waterline ragged down to the texel.
  float beach = h / 0.05;
  float shore = exp(-beach * beach);
  for (int k = 0; k < 2 + uZero; k++) {
    h += (k == 0 ? land * 0.006 : shore * 0.030) * fbm(p * (k == 0 ? 150.0 : 64.0) + uSeed + (k == 0 ? 0.0 : 20.0), k == 0 ? 4 : 6, k == 0 ? 0.6 : 0.66);
  }
  return vec4(h, ridge / (norm + 0.012), c.z, c.w);
}

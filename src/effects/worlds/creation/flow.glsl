// Pass 1: steady wind on the sphere. xyz tangential velocity (rad per unit), w humidity bias.
// CALM drops the cyclones and small gyres: ice cloud rides the jets, it does not curl into eyes.
uniform vec4 uStorms[10];   // xyz centre, w signed strength
uniform float uStormSize[10];

float stream(vec3 p) {
  float s = 0.50 * gnoise(p * 2.1 + 3.0);
#ifndef CALM
  float a = 0.26, f = 4.7;
  for (int k = 0; k < 2 + uZero; k++) { s += a * gnoise(p * f + f * 2.8); a *= 0.24; f *= 2.2; }
#endif
  return s;
}

vec4 bake(vec3 p) {
  const float e = 0.01;
  vec3 q = p + uSeed;
  vec3 grad = vec3(0.0);
  for (int k = 0; k < 6 + uZero; k++) {
    vec3 axis = vec3(k / 2 == 0, k / 2 == 1, k / 2 == 2) * ((k & 1) == 0 ? 1.0 : -1.0);
    grad += axis * stream(q + axis * e);
  }
  vec3 v = cross(p, grad / (2.0 * e)) * 0.42;

  // Alternating jets shear everything into latitude bands.
  float lat = p.y + 0.06 * gnoise(q * 1.8 + 50.0);
  v += cross(vec3(0, 1, 0), p) * (0.75 * sin(lat * 8.6 + 0.6) + 0.2 * sin(lat * 19.0));

  float humidity = 0.10 * cos(lat * 8.6 - 0.5) + 0.26 * gnoise(q * 1.5 + 80.0);
#ifdef CALM
  // Unit speed gives every streak the same length.
  return vec4(v / max(length(v), 0.15), humidity);
#else
  for (int k = 0; k < 10 + uZero; k++) {
    vec3 c = uStorms[k].xyz;
    float r = uStormSize[k];
    vec3 d = p - c;
    float x = dot(d, d) / (r * r);
    v += cross(c, p) * (uStorms[k].w / r) * exp(-x) * 2.1;
    // Inflow winds the arms inward.
    v -= (d - p * dot(d, p)) * (abs(uStorms[k].w) / r) * exp(-x * 0.8) * 0.42;
    humidity += 0.16 * exp(-x * 0.7) * abs(uStorms[k].w);
  }
  // Saturating speed keeps vortex cores from shredding the noise they carry.
  v /= 1.0 + 0.35 * length(v);
  return vec4(v, humidity);
#endif
}

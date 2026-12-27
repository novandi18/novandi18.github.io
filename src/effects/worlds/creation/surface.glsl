// Pass 4: material maps from the eroded height. MODE 0 writes albedo + coast signal, MODE 1 writes
// the object-space normal + ambient occlusion.
uniform samplerCube uHeight;
uniform samplerCube uFlow;

const float VERTICAL = 0.030;

vec3 tangentOf(vec3 p) {
  return normalize(cross(abs(p.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), p));
}
float H(vec3 p) { return textureLod(uHeight, p, 0.0).x; }

vec4 bake(vec3 p) {
  vec3 t = tangentOf(p), b = cross(p, t);
  vec4 c = textureLod(uHeight, p, 0.0);
  float h = c.x;
  const float e = 0.00085;
  float dx = (H(p + t * e) - H(p - t * e)) / (2.0 * e);
  float dy = (H(p + b * e) - H(p - b * e)) / (2.0 * e);
  // Submerged ground is seen through water: only its broad shape should shade.
  float relief = VERTICAL * mix(0.25, 1.0, smoothstep(-0.01, 0.01, h));

#if MODE == 1
  vec3 n = normalize(p - (t * dx + b * dy) * relief);
  // Two-scale concavity stands in for sky occlusion in valleys.
  float near = 0.0, far = 0.0;
  for (int k = 0; k < 8 + uZero; k++) {
    float a = float(k) * 0.785398;
    vec3 d = t * cos(a) + b * sin(a);
    near += max(H(p + d * 0.004), 0.0);
    far += max(H(p + d * 0.015), 0.0);
  }
  float ground = max(h, 0.0);
  float occlusion = max(near / 8.0 - ground, 0.0) * 5.0 + max(far / 8.0 - ground, 0.0) * 2.4;
  return vec4(n * 0.5 + 0.5, clamp(1.0 - occlusion, 0.12, 1.0));
#else
  float steep = length(vec2(dx, dy)) * VERTICAL;
  float ridge = c.y, moisture = clamp(c.z, 0.0, 1.0), rock = clamp(c.w, 0.0, 1.0);
  vec3 q = p + uSeed;
  // Currents fold the surface water into eddies; near shelves they carry pale mineral bloom.
  vec3 drift = p;
  for (int k = 0; k < 22 + uZero; k++) drift = normalize(drift - textureLod(uFlow, drift, 0.0).xyz * 0.012);
  float n[5];
  for (int k = 0; k < 5 + uZero; k++) {
    vec3 at = k == 0 ? q * 95.0 : k == 1 ? q * 19.0 + 7.0 : k == 2 ? q * 7.0 + 33.0
      : k == 3 ? drift * 9.0 + uSeed + 60.0 : drift * 15.0 + uSeed + 95.0;
    n[k] = fbm(at, k == 0 ? 5 : k == 1 ? 6 : k == 2 ? 4 : 7, k < 2 ? 0.59 : k == 2 ? 0.55 : 0.61);
  }
  float grain = n[0], patches = n[1], shelf = n[2], eddy = n[3];

  // Land. Slate and indigo rock, plum-dark lowland growth, pale mineral crests.
  vec3 basalt = mix(vec3(0.022, 0.027, 0.052), vec3(0.098, 0.104, 0.158), smoothstep(0.15, 0.85, rock));
  vec3 growth = mix(vec3(0.006, 0.017, 0.028), vec3(0.018, 0.040, 0.050), patches * 0.5 + 0.5);
  vec3 dust = mix(vec3(0.150, 0.118, 0.110), vec3(0.260, 0.205, 0.165), rock);
  vec3 mineral = vec3(0.40, 0.45, 0.56);
  float dry = smoothstep(0.50, 0.86, 1.0 - moisture + patches * 0.22);
  vec3 land = mix(basalt, growth, smoothstep(0.34, 0.56, moisture + patches * 0.30) * (1.0 - smoothstep(0.16, 0.50, h + ridge * 0.06)));
  land = mix(land, dust, dry * (1.0 - smoothstep(0.35, 0.7, h)) * 0.72);
  land = mix(land, vec3(0.165, 0.176, 0.220), smoothstep(0.30, 0.74, h + grain * 0.05 + ridge * 0.10) * 0.85);
  land *= max(1.0 + 0.85 * clamp(ridge, -1.0, 1.0) + 0.42 * grain, 0.15);
  float latitude = abs(p.y) + patches * 0.10;
  float frost = smoothstep(0.74, 1.02, h + ridge * 0.16 + patches * 0.12 + smoothstep(0.78, 0.99, latitude) * 0.52);
  frost *= 1.0 - 0.62 * smoothstep(0.55, 1.15, steep);
  land = mix(land, mineral * (0.86 + 0.2 * grain), clamp(frost, 0.0, 1.0));
  // Wet sand and surf just above the waterline.
  land = mix(land, vec3(0.16, 0.17, 0.20), (1.0 - smoothstep(0.0, 0.016, h)) * 0.38 * smoothstep(-0.15, 0.35, patches));

  // Water. Turquoise shelves fall away to ultramarine; the sea floor stays faintly legible.
  // Shelf width varies from coast to coast; an even halo would read as an outline.
  float depth = max(-h, 0.0) * mix(3.6, 0.8, smoothstep(-0.30, 0.35, shelf)) + patches * 0.012;
  vec3 sea = mix(vec3(0.0018, 0.0044, 0.030), vec3(0.0035, 0.0120, 0.074), exp(-max(depth, 0.0) * 4.2));
  sea = mix(sea, vec3(0.010, 0.074, 0.170), exp(-max(depth, 0.0) * 19.0) * 0.85);
  sea = mix(sea, vec3(0.045, 0.200, 0.255), exp(-max(depth, 0.0) * 60.0) * 0.42);
  sea *= 1.0 + 0.95 * eddy;
  float bloom = smoothstep(0.10, 0.55, n[4] + 0.35 * exp(-max(depth, 0.0) * 5.0) - 0.05);
  sea += vec3(0.003, 0.022, 0.036) * bloom * exp(-max(depth, 0.0) * 2.4);
  // Polar pack ice, broken into floes.
  vec3 floes = voronoi(q * 34.0);
  float pack = smoothstep(0.86, 0.97, latitude + grain * 0.03) * smoothstep(0.02, 0.10, floes.y);
  sea = mix(sea, mineral * 0.72, pack);

  vec3 albedo = mix(sea, land, smoothstep(-0.0012, 0.0012, h));
  // Gamma 2 encoding spends the 8 bits where dark blues need them.
  return vec4(sqrt(clamp(albedo, 0.0, 1.0)), clamp(0.5 + h * 6.0, 0.0, 1.0));
#endif
}

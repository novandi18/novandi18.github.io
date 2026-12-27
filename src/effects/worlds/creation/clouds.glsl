// Pass 7: weather. Noise is carried backwards through the wind, which folds it into fronts,
// filaments and spiral arms. x optical thickness of the low deck.
uniform samplerCube uFlow;
uniform vec4 uStorms[10];
uniform float uStormSize[10];

vec3 spun(vec3 v, vec3 axis, float angle) {
  return v * cos(angle) + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - cos(angle));
}

vec4 bake(vec3 p) {
  // Every trace starts from a point stirred by a turbulent cascade: each band moves the air less, in
  // proportion to its size. Folds in the wind then billow and tear instead of cutting painted edges.
  vec3 fray = vec3(0.0);
  float eddy = 15.0;
  for (int k = 0; k < 12 + uZero; k++) {
    // Rotated out of the lattice axes, or the finest octave shows up as a weave.
    fray[k % 3] += gnoise(INC_ROT * p * eddy + float(k) * 19.0) * 0.62 / eddy;
    if (k % 3 == 2) eddy *= 2.2;
  }
  // Two neighbours ride along to measure how hard the wind has squeezed the air here. A parcel
  // stalls once that nears what the map can resolve: a longer trace would press a whole front into
  // a few texels, and the fold would show as a knife cut.
  const float e = 0.003;
  vec3 t = normalize(cross(abs(p.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), p));
  vec3 q = normalize(p + fray), q1 = q;
  vec3 passing[4];
  float folded = 0.0;
  vec3 beside = normalize(p + fray + t * e), above = normalize(p + fray + cross(p, t) * e);
  for (int k = 0; k < 44 + uZero; k++) {
    float strain = max(distance(beside, q), distance(above, q)) / e;
    float dt = 0.0105 * (1.0 - smoothstep(1.0, 3.0, strain));
    q = normalize(q - textureLod(uFlow, q, 0.0).xyz * dt);
    beside = normalize(beside - textureLod(uFlow, beside, 0.0).xyz * dt);
    above = normalize(above - textureLod(uFlow, above, 0.0).xyz * dt);
    if (k == 6) q1 = q;
    if (k == 18) folded = smoothstep(1.4, 3.0, strain);
    if (k < 20 && k % 5 == 4) passing[k / 5] = q;
  }

  vec3 s = uSeed;
  float humidity = textureLod(uFlow, p, 0.0).w;
  float upstream = textureLod(uFlow, passing[3], 0.0).w;

  // Inside a cyclone the finer weather is sampled unwound, so its filaments lie along the arms.
  // Left alone they cross the arms, and a storm near the limb looks combed.
  vec3 near = p;
  for (int k = 0; k < 10 + uZero; k++) {
    vec3 c = uStorms[k].xyz;
    float r = length(p - c) / uStormSize[k];
    if (r > 1.6) continue;
    float turn = sign(uStorms[k].w) * 1.25 * log((r + 0.10) / 1.7) * (1.0 - smoothstep(0.5, 1.6, r));
    q1 = spun(q1, c, turn);
    near = spun(near, c, turn * 0.5);
  }

  // Synoptic systems move little; filaments are drawn out of them by the long trace.
  float n[4];
  for (int k = 0; k < 4 + uZero; k++) {
    vec3 at = k == 0 ? q * 6.1 + 10.0 : k == 1 ? q1 * 12.0 + 20.0
      : k == 2 ? mix(near, q1, 0.35) * 52.0 + 40.0 : q1 * vec3(6.0, 11.0, 6.0) + 60.0;
    n[k] = fbm(at + s, k < 2 ? 8 : 7, k == 0 ? 0.56 : k == 1 ? 0.62 : k == 2 ? 0.66 : 0.60);
  }
  float drawn = n[0], mid = n[1], fine = n[2], streets = n[3];
  // Whole systems and their fronts are seen at four moments of the trace. Sampled at one, a rim is
  // a single contour that any fold in the wind turns into a ruled line.
  float broad = 0.0, front = 0.0;
  for (int k = 0; k < 4 + uZero; k++) broad += 0.29 * fbm(passing[k] * 2.5 + s, 8, 0.57);
  for (int k = 0; k < 4 + uZero; k++) {
    float crest = 1.0 - abs(gnoise(passing[k] * 2.1 + s + 70.0 + broad * 0.5));
    front += 0.25 * smoothstep(0.62, 1.02, crest + mid * 0.16 + fine * 0.10);
  }
  // Squeezed air mixes: the front loses contrast there instead of keeping a rim.
  front = mix(front, 0.22, 0.8 * folded);
  float field = broad * 0.95 + front * 0.42 + drawn * 0.50 + mid * 0.42 + mix(humidity, upstream, 0.4) - 0.15;
  // Cyclones: paired logarithmic arms around a small clear eye, roughened by the weather noise.
  float eye = 1.0;
  for (int k = 0; k < 10 + uZero; k++) {
    vec3 c = uStorms[k].xyz, x = p - c;
    float r = length(x) / uStormSize[k];
    if (r > 2.6) continue;
    vec3 u = normalize(cross(c, vec3(0.31, 0.77, 0.55)));
    float angle = atan(dot(x, cross(c, u)), dot(x, u));
    // Alternate storms wind one long arm or two, at their own pitch, so no two match.
    float arms = 2.0 - float(k & 1);
    float pitch = 5.6 - 1.2 * float(k % 3);
    float arm = cos(arms * angle + sign(uStorms[k].w) * pitch * log(r + 0.06) + mid * 2.4 + broad * 1.6 + float(k));
    float power = abs(uStorms[k].w) * exp(-r * r * 0.75);
    field += power * (0.56 * arm + 0.06 + 0.26 * drawn + 0.34 * fine) * smoothstep(0.04, 0.34, r) + power * 0.26 * exp(-r * r * 8.0);
    eye *= 1.0 - 0.9 * exp(-r * r / 0.0030) * abs(uStorms[k].w);
  }

  // Fronts: solid cores that break into torn, high-frequency edges as they thin.
  float torn = field + fine * 0.30;
  float deck = smoothstep(-0.06, 1.02, torn);
  float churn = smoothstep(-0.38, 0.42, fine + mid * 0.7);
  deck *= mix(0.52 + 0.80 * churn, 0.74 + 0.34 * churn, smoothstep(0.25, 0.80, deck));

  // Fair-weather fields: fine convective cells, sized per cell, in the air between systems.
  vec3 calm = p + 0.012 * vec3(mid, fine, broad);
  float puffs = 0.0, scale = 150.0;
  for (int k = 0; k < 2 + uZero; k++) {
    vec3 cell = voronoi(calm * scale + s);
    puffs = max(puffs, 1.0 - smoothstep(0.0, 0.20 + 0.55 * cell.z, cell.x + fine * 0.30));
    scale *= 2.1;
  }
  float fields = smoothstep(-0.62, 0.05, field) * smoothstep(-0.10, 0.42, streets);
  float d = max(deck, (puffs * 0.26 + 0.09 + 0.10 * fine) * fields * (1.0 - smoothstep(0.0, 0.5, deck)));

  d *= eye;
  return vec4(clamp(d, 0.0, 1.0), clamp(broad * 0.5 + 0.5, 0.0, 1.0), clamp(fine * 0.5 + 0.5, 0.0, 1.0), 1.0);
}

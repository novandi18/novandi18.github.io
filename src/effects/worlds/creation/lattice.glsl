// Pass 5: what people built. x conduits, y settlements, z cirrus, w land mask.
// Everything is keyed to elevation: networks hug the coast, die out in the mountains and cross
// only shallow water, so the lattice reads as infrastructure on a world instead of a drawing over it.
uniform samplerCube uHeight;
uniform samplerCube uFlow;
uniform vec4 uCities[6];     // xyz centre on a coastline, w radius

float line(float d, float width) {
  float x = d / width;
  return exp(-x * x);
}

vec4 bake(vec3 p) {
  float h = textureLod(uHeight, p, 0.0).x;
  vec3 t = normalize(cross(abs(p.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), p));
  vec3 b = cross(p, t);
  const float e = 0.0022;
  float slope = length(vec2(
    textureLod(uHeight, p + t * e, 0.0).x - textureLod(uHeight, p - t * e, 0.0).x,
    textureLod(uHeight, p + b * e, 0.0).x - textureLod(uHeight, p - b * e, 0.0).x)) / (2.0 * e);
  vec3 q = p + uSeed;
  float land = smoothstep(-0.004, 0.006, h);
  float city = 0.0;
  for (int k = 0; k < 6 + uZero; k++) {
    vec3 x = p - uCities[k].xyz;
    city = max(city, exp(-dot(x, x) / (uCities[k].w * uCities[k].w)));
  }
  // Harbours terrace the hills behind them.
  float buildable = land * (1.0 - smoothstep(mix(2.2, 5.0, city), mix(6.0, 13.0, city), slope)) *
    (1.0 - smoothstep(mix(0.16, 0.26, city), mix(0.42, 0.62, city), h));

  vec3 fray = vec3(0.0), wander = vec3(0.0);
  for (int k = 0; k < 6 + uZero; k++) {
    float g = gnoise((k < 3 ? p * 61.0 : q * 26.0) + float(k) * 17.0);
    if (k < 3) fray[k] = g * 0.006; else wander[k - 3] = g;
  }

  // Ice cloud: noise averaged both ways along the jets gives combed filaments instead of blobs.
  float strand = 0.0, total = 0.0;
  vec3 a = p;
  for (int k = 0; k < 28 + uZero; k++) {
    int reach = k % 14;
    if (reach == 0) a = normalize(p + fray);
    float w = 1.0 - float(reach) / 14.0;
    strand += w * gnoise(a * (k % 2 == 0 ? 96.0 : 235.0) + 5.0);
    total += w;
    a = normalize(a + textureLod(uFlow, a, 0.0).xyz * (k < 14 ? -0.0017 : 0.0017));
  }
  strand *= 2.6 / total;

  // In order: region alive, conduit continuity, shoreline continuity, settlement, density, then
  // the ice sheet and its tufts.
  float n[7];
  for (int k = 0; k < 7 + uZero; k++) {
    float scale = k == 0 ? 3.1 : k == 1 ? 16.0 : k == 2 ? 12.0 : k == 3 ? 5.2 : k == 4 ? 13.0 : k == 5 ? 3.1 : 21.0;
    float offset = k < 5 ? 200.0 + float(k) * 32.0 : k == 5 ? 77.0 : 88.0;
    n[k] = fbm((k == 5 ? a : q) * scale + offset, k < 5 ? 5 : 7, k == 6 ? 0.68 : 0.6);
  }
  float gate = smoothstep(0.0, 0.70, n[5] + n[6] * 0.70 + strand * 0.12);
  float ice = clamp(gate * (0.20 + 0.80 * gate) * (0.85 + 0.4 * strand + 1.2 * n[6]), 0.0, 1.0);

  float alive = smoothstep(-0.25, 0.25, n[0]);
  float unbroken = smoothstep(-0.12, 0.22, n[1]);

  // Irregular three-way junctions, bent at two scales: routes that were surveyed, not ruled.
  // The last scale is the grain of single lamps.
  vec3 sweep = vec3(n[0], n[3], n[1] * 0.35);
  float web[4], id[4], centre[4];
  for (int k = 0; k < 4 + uZero; k++) {
    float scale = k == 0 ? 5.2 : k == 1 ? 19.0 : k == 2 ? 47.0 : 230.0;
    vec3 bend = k == 0 ? wander * 0.010 + sweep * 0.11 : k < 3 ? wander * 0.006 + sweep * 0.02 : vec3(0.0);
    vec3 cell = voronoi((q + bend) * scale);
    centre[k] = cell.x; web[k] = cell.y / scale; id[k] = cell.z;
  }
  // Trunk conduits run as a close pair and leave land only across the shelves.
  float shelf = smoothstep(-0.26, -0.03, h) * (1.0 - smoothstep(0.20, 0.40, h));
  float ley = (line(web[0], 0.00095) + 0.35 * line(web[0] - 0.0052, 0.00075)) * shelf * unbroken * alive;

  float shore = exp(-max(h, 0.0) / 0.075);
  float settled = buildable * smoothstep(-0.22, 0.24, n[3] + (shore - 0.5) * 0.5 + city * 0.7);
  float streets = max(unbroken, city);
  ley += (0.75 * line(web[1], 0.00085) + 0.45 * line(web[2], 0.00070) * smoothstep(-0.1, 0.3, n[4] + city * 0.6)) * settled * streets;

  // A road just above the waterline, a sea wall just below it, and off the great harbours further
  // moles that repeat the coast's own outline. Only short stretches of any of them survive,
  // and none under a cliff: lit end to end, a shoreline reads as an outline drawn round the land.
  float run = max(slope, 0.6);
  float stretch = smoothstep(0.0, 0.30, n[2] + city * 0.06) * smoothstep(-0.22, 0.22, n[4] + city * 0.06) *
    (1.0 - 0.9 * smoothstep(3.0, 9.0, slope));
  ley += mix(0.42, 0.62, city) * line((h - 0.020) / run, 0.0009) * stretch * max(alive, city);
  float beads = 0.0;
  for (int k = 0; k < 3 + uZero; k++) {
    float gap = smoothstep(-0.02, 0.16, gnoise(q * 31.0 + float(k) * 9.0) - 0.05 * float(k));
    float mole = line((h + 0.030 + 0.026 * float(k)) / run, 0.0008) * gap * (k == 0 ? max(0.14 * alive, city) * mix(0.12, 1.0, stretch) : city * city);
    ley += mole * (0.75 - 0.18 * float(k));
    beads += mole;
  }

  // Settlements: grains packed around town centres, thinning inland.
  float spark = exp(-centre[3] * centre[3] * 14.0) * smoothstep(0.25, 0.95, id[3]);
  float town = exp(-centre[2] * centre[2] * 13.0) * smoothstep(0.35, 0.9, id[2]);
  float junction = exp(-centre[1] * centre[1] * 22.0) * smoothstep(0.3, 0.8, id[1]);
  float people = settled * (town * 0.9 + junction * 0.7 + (0.22 + 0.26 * city) * smoothstep(0.0, 0.5, n[4] + shore * 0.35 + city * 0.3));
  // Farmsteads: single lamps that thin out up-country, so a shore belongs to a land with a body.
  float country = land * (1.0 - smoothstep(6.0, 16.0, slope)) * exp(-max(h, 0.0) / mix(0.11, 0.45, city)) *
    smoothstep(-0.12, 0.38, n[4] + n[3] * 0.5) * max(alive * 0.6, 0.25 + 0.75 * city);
  float node = people * (0.25 + 1.3 * spark) + beads * spark * 0.9 + country * spark * 0.62;
  return vec4(clamp(ley, 0.0, 1.0), clamp(node, 0.0, 1.0), ice, land);
}

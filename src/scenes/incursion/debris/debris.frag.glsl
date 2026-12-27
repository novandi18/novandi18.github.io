uniform sampler3D uNoise;
uniform vec4 uCreation;    // centre, radius
uniform vec4 uDisruption;
uniform vec4 uCuts[MAX_CUTS];           // outward normal, offset, object space
uniform vec4 uSpalls[MAX_SPALLS * 2];   // pairs: material is missing where both are positive
uniform float uChamfer;
uniform vec3 uEmber;
uniform float uSeamGain;   // artistic: loose rock must read against a dark sky
uniform float uTime;

varying vec3 vWorld;
varying vec3 vObject;
varying vec3 vRelief;
varying vec2 vSurface;
flat varying vec4 vTraits;
flat varying vec4 vPose;
flat varying vec2 vScale;

vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

// Visibility of a light at `reach` along L past a sphere, with a penumbra that widens with distance.
float worldShadow(vec3 p, vec3 L, float reach, vec4 world, float softness) {
  vec3 oc = world.xyz - p;
  float along = dot(oc, L);
  float miss = sqrt(max(dot(oc, oc) - along * along, 0.0));
  float width = 0.02 + softness * max(along, 0.0);
  float lit = smoothstep(world.w - width, world.w + width, miss);
  float ahead = smoothstep(0.0, 0.2, along) * smoothstep(0.0, 0.2, reach - along);
  return mix(1.0, lit, ahead);
}

// Folds one cleavage plane into the running surface. `n` is the normal, `d` the distance,
// `gap` how far the runner-up lies behind: zero on an edge.
void cut(vec3 pn, float value, float bevel, float soft, inout float d, inout vec3 n, inout float top, inout float gap) {
  gap = value > top ? value - top : min(gap, top - value);
  top = max(top, value);
  float edge = (d + value + bevel) * 0.70710678;
  vec3 m = n + pn;
  float k = smoothstep(-soft, soft, value - d);
  n = mix(n, pn, k);
  d = max(d, value);
  float c = smoothstep(-soft, soft, edge - d);
  n = normalize(mix(n, m / max(length(m), 1e-3), c) + 1e-5);
  d = max(d, edge);
}

vec3 faceNormal(vec3 p, float bevel, float soft, out float gap) {
  float d = -4.0, top = -4.0;
  vec3 n = vec3(0.0, 0.0, 1e-4);
  gap = 4.0;
  for (int i = 0; i < MAX_CUTS; i++) cut(uCuts[i].xyz, dot(uCuts[i].xyz, p) - uCuts[i].w, bevel, soft, d, n, top, gap);
  for (int i = 0; i < MAX_SPALLS; i++) {
    vec4 a = uSpalls[i * 2], b = uSpalls[i * 2 + 1];
    float da = dot(a.xyz, p) - a.w, db = dot(b.xyz, p) - b.w;
    cut(da < db ? a.xyz : b.xyz, min(da, db), bevel, soft, d, n, top, gap);
  }
  return n;
}

// Light caught along the silhouette. The band is a few percent of a rock wide, so on all but the
// largest it would break into a dotted one-pixel outline: as it gets thinner than a pixel, the same
// amount of light spreads over the whole visible side instead.
float limb(float facing, float power) {
  float p = mix(1.0, power, smoothstep(12.0, 110.0, vScale.y));
  return pow(1.0 - facing, p) * (p + 1.0) * (p + 2.0) / ((power + 1.0) * (power + 2.0));
}

// Height of the broken surface. Channels: broad relief, billow, crests, grain.
float height(vec3 p, vec4 weights) { return dot(textureLod(uNoise, p, 0.0), weights); }

vec3 slope(vec3 p, float scale, vec4 weights, float e) {
  vec3 q = p * scale;
  float h = height(q, weights);
  return vec3(
    height(q + vec3(e, 0.0, 0.0), weights) - h,
    height(q + vec3(0.0, e, 0.0), weights) - h,
    height(q + vec3(0.0, 0.0, e), weights) - h) / e * scale;
}

// Flake scars, the way brittle rock really breaks: shallow scoops that meet in sharp ridges. The
// height is a minimum over cells of one paraboloid each, so it stays continuous and only its slope
// jumps. Returns that slope; `ridge` is zero on a crest and grows into the scoop.
vec3 flakes(vec3 q, out float ridge) {
  ivec3 cell = ivec3(floor(q));
  vec3 f = fract(q), g = vec3(0.0);
  float best = 8.0, next = 8.0;
  for (int k = 0; k < 27; k++) {
    ivec3 o = ivec3(k % 3, (k / 3) % 3, k / 9) - 1;
    vec3 h = hash33(cell + o);
    vec3 r = vec3(o) + h - f, tilt = h.yzx - 0.5;
    float value = dot(r, r) + dot(r, tilt) * 0.9 + h.z * 0.25;
    if (value < best) { next = best; best = value; g = -2.0 * r - tilt * 0.9; }
    else next = min(next, value);
  }
  ridge = next - best;
  return g;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  float occlusion = vSurface.x, torn = vSurface.y;
  float small = 1.0 - smoothstep(9.0, 34.0, vScale.y);

  // Detail is dropped once it falls below the pixel footprint: the volume carries no mips.
  vec3 q = vObject + vTraits.x * vec3(7.31, 3.17, 5.93);
  float footprint = max(length(dFdx(vObject)), length(dFdy(vObject)));
  vec3 fade = clamp(1.6 - footprint * vec3(9.0, 30.0, 95.0), 0.0, 1.0);

  vec4 broad = textureLod(uNoise, q * 0.31, 0.0);
  vec4 fine = textureLod(uNoise, q * 1.7, 0.0);
  float grain = mix(0.5, fine.a, fade.y);

  float gap;
  float bevel = uChamfer * mix(0.25, 2.1, smoothstep(0.35, 0.75, broad.g));
  vec3 n = faceNormal(vObject, bevel, max(footprint * 0.7, 0.004), gap);

  vec3 g = slope(q, 0.23, vec4(0.0, 0.25, 0.35, 0.55), 0.006) * 0.050 * fade.x;
  g += slope(q, 0.71, vec4(0.0, 0.2, 0.3, 0.7), 0.006) * 0.020 * fade.y;
  g += slope(q, 2.13, vec4(0.0, 0.1, 0.2, 0.9), 0.006) * 0.0075 * fade.z;
  g *= mix(0.5, 1.3, torn);

  // Three generations of breakage, each only where it is large enough to resolve. The first is also
  // in the geometry. Bedding squeezes the finer two into ledges, and cleaved faces stay cleaner.
  vec3 bedded = q * vec3(1.0, 1.9, 1.25);
  float broken = mix(0.6, 1.0, torn) * smoothstep(0.2, 0.55, broad.b);
  vec3 scar = clamp(1.7 - footprint * vec3(14.0, 48.0, 150.0), 0.0, 1.0);
  float crest = 0.0, hollow = 0.0, ridge;
  if (scar.x > 0.0) {
    g += flakes(vObject * FLAKE_FREQUENCY, ridge) * FLAKE_DEPTH * FLAKE_FREQUENCY * scar.x;
    crest = max(crest, (1.0 - smoothstep(0.0, 0.05 + footprint * 5.0, ridge)) * scar.x * 0.7);
  }
  if (scar.y > 0.0) {
    g += flakes(bedded.zxy * 9.0 + 3.7, ridge) * 0.17 * scar.y * broken;
    hollow = smoothstep(0.05, 0.5, ridge) * scar.y * broken;
    crest = max(crest, (1.0 - smoothstep(0.0, 0.07 + footprint * 18.0, ridge)) * scar.y * 0.45 * broken);
  }
  if (scar.z > 0.0) {
    g += flakes(bedded.yzx * 31.0 + 9.1, ridge) * 0.12 * scar.z * mix(0.5, 1.0, broken);
    hollow = max(hollow, smoothstep(0.05, 0.5, ridge) * scar.z * 0.7);
  }
  n = normalize(n + vRelief - (g - dot(g, n) * n));
  vec3 N = turn(vPose, n);

  // Basalt: dark groundmass, paler where edges are freshly broken, dusty on torn faces.
  float wear = max((1.0 - smoothstep(0.0, 0.05, gap)) * smoothstep(0.3, 0.7, broad.g), crest * grain);
  vec3 albedo = mix(vec3(0.018, 0.017, 0.021), vec3(0.056, 0.051, 0.054), smoothstep(0.32, 0.72, broad.r));
  albedo *= mix(0.65, 1.35, vTraits.z) * mix(0.72, 1.28, grain);
  // Bedding shows as thin darker layers. It carries the faces that look straight into the star,
  // where relief alone casts no shade.
  float layer = textureLod(uNoise, q * vec3(0.21, 1.9, 0.27) + broad.g * 0.12, 0.0).b;
  albedo *= mix(1.0, mix(0.5, 1.25, smoothstep(0.3, 0.7, layer)), fade.y) * mix(1.1, 0.55, hollow);
  albedo = mix(albedo, vec3(0.105, 0.098, 0.102), wear * 0.5);
  albedo = mix(albedo, albedo * vec3(1.25, 1.02, 0.86), smoothstep(0.55, 0.8, broad.b) * 0.6);
  float roughness = clamp(mix(0.44, 0.74, torn) + (grain - 0.5) * 0.45 - wear * 0.06, 0.28, 0.95);
  // Glassy mineral faces scattered through the groundmass, too few and small to read as glitter.
  if (fade.z > 0.0) {
    float mineral = textureLod(uNoise, q * 5.3, 0.0).a;
    roughness = mix(roughness, 0.24, smoothstep(0.68, 0.82, mineral) * fade.z * 0.7);
    albedo *= mix(1.0, mix(0.7, 1.35, mineral), fade.z);
  }
  // Facets too small to resolve act as roughness, or each would flash as a single pixel.
  roughness = sqrt(min(roughness * roughness + 0.3 * small, 0.9));

  // Fill from the surrounding nebula, a little brighter on the star's side of the sky.
  vec3 fill = mix(vec3(0.17, 0.12, 0.38), vec3(0.42, 0.34, 0.50), 0.5 + 0.5 * dot(N, uSunDir));
  vec3 color = fill * albedo * occlusion;
  float facing = clamp(dot(N, V), 0.0, 1.0);
  float rim = limb(facing, 4.0);
  color += fill * rim * 0.06 * occlusion;

  // Star. Occlusion doubles as a self-shadow by narrowing the visible cone.
  float nl = dot(N, uSunDir);
  float sun = worldShadow(vWorld, uSunDir, 50.0, uDisruption, 0.05)
            * worldShadow(vWorld, uSunDir, 50.0, uCreation, 0.05);
  float cone = smoothstep(0.0, 0.35, max(nl, 0.0) + occlusion * 1.3 - 0.95);
  vec3 star = uSunColor * sun * cone * mix(1.0, 0.62, hollow);
  color += star * albedo * max(nl, 0.0);
  color += star * ggxSpecular(N, V, uSunDir, roughness, 0.045);
  // Fine dust clinging to the surface scatters the star forward along the silhouette.
  color += star * rim * smoothstep(-0.2, 0.5, nl) * 0.05;

  // Seam.
  vec3 L;
  vec3 seam = seamIrradiance(vWorld, N, L);
  float reach = length(seamPoint(vWorld) - vWorld);
  float open = worldShadow(vWorld, L, reach, uDisruption, 0.12) * worldShadow(vWorld, L, reach, uCreation, 0.12);
  seam *= open * mix(0.35, 1.0, occlusion) * uSeamGain;
  color += seam * albedo;
  color += seam * ggxSpecular(N, V, L, roughness, 0.05);
  // Seen against the seam, the silhouette facing it catches the light at grazing incidence.
  float flux = uSeamPower * uSeamGain / (reach * (reach + 0.35));
  vec3 behind = uSeamColor * open * flux;
  color += behind * limb(facing, 3.0) * smoothstep(-0.25, 0.7, dot(N, L)) * mix(0.3, 1.0, occlusion) * mix(0.34, 0.22, small);
  // A rock this small has no texture left to show its form, so its form has to come from one broad
  // gradient: bright toward the seam, dark away from it, over the shape of the whole piece. It
  // levels off close to the seam, where the direct light alone is plenty.
  float side = dot(normalize(N + turn(vPose, vObject) * 1.2 + 1e-5), L);
  float body = clamp((side + 0.8) / 1.8, 0.0, 1.0);
  color += behind * albedo * body * body * mix(0.4, 1.0, occlusion) * 4.5 / (1.0 + 0.25 * flux) * small;

  // Ember vein: a thin fracture still holding heat, only where the rock tore from the crust.
  if (vTraits.y > 0.0) {
    vec4 path = textureLod(uNoise, q * 0.085 + 0.37, 0.0);
    float line = abs(path.r - 0.5 + (broad.a - 0.5) * 0.02);
    float core = 1.0 - smoothstep(0.0, 0.006 + footprint * 0.05, line);
    float heat = 1.0 - smoothstep(0.0, 0.055, line);
    float mask = smoothstep(0.40, 0.66, textureLod(uNoise, q * 0.12 + 0.11, 0.0).g) * vTraits.y;
    float breath = 0.8 + 0.2 * sin(uTime * 0.35 + vTraits.x * 40.0);
    color += uEmber * mask * breath * (core * 0.6 + heat * heat * 0.05) * (0.6 + 0.4 * uSeamPower);
  }

  gl_FragColor = vec4(min(color * mix(0.35, 1.0, vScale.x), vec3(24.0)), 1.0);
}

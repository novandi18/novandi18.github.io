uniform samplerCube uRelief;
uniform highp sampler3D uRock;
uniform float uAperture;   // radius of the tunnel opened through the seam
uniform vec3 uCenter;
uniform highp sampler2DShadow uShadow;

varying vec3 vRest;
varying vec3 vWorld;
varying vec3 vNormalRest;
varying vec4 vSurf;
flat varying vec4 vTurn;
flat varying vec4 vPlate;
#ifdef CLEFT
flat varying float vPart;
#endif

const float GRADIENT_RANGE = 1.6;
// The violet nebula fills the sky above and behind the camera's left shoulder.
const vec3 NEBULA_DIR = vec3(-0.557, 0.658, 0.506);

const vec3 NEBULA_GLOW = vec3(0.86, 0.74, 1.24);
// Pole of the great circle its brightest lane follows, from there over the camera to the lower right.
const vec3 LANE_POLE = vec3(0.749, 0.661, -0.035);

// Light gathered by rough rock. Never zero: every plate has to stay legible on the night side.
vec3 nebulaDiffuse(vec3 N) {
  float facing = 0.5 + 0.5 * dot(N, NEBULA_DIR);
#ifdef CLEFT
  return mix(vec3(0.050, 0.036, 0.060), NEBULA_GLOW * vec3(0.28, 0.21, 0.24), facing * facing * facing);
#else
  return mix(vec3(0.080, 0.074, 0.122), NEBULA_GLOW, facing * facing * facing);
#endif
}

// Its image in black glass. A long narrow lane slides along every curved flake it crosses, which is
// what tells polished glass from grey stone; rough patches smear it out.
vec3 nebulaMirror(vec3 R, float roughness) {
  float width = mix(0.07, 0.75, smoothstep(0.22, 0.7, roughness));
  float across = dot(R, LANE_POLE) / width;
  float ahead = 0.5 + 0.5 * dot(R, vec3(-0.15, 0.25, 0.957));
  float cloud = smoothstep(0.2, 0.7, textureLod(uNoise, R * 0.55 + 0.31, 0.0).r);
  return NEBULA_GLOW * (0.10 + exp(-across * across) * ahead * ahead * cloud * 0.9 / (width + 0.12));
}

void tangentFrame(vec3 q, out vec3 T, out vec3 B) {
  T = normalize(cross(vec3(0.301, 0.905, 0.301), q) + vec3(1e-6, 0.0, 0.0));
  B = cross(q, T);
}

// Gradient of the tiling volume by tetrahedral differences: 4 taps, no axis bias.
vec3 rockGradient(vec3 p, float e, vec4 mask) {
  const vec2 k = vec2(1.0, -1.0);
  float a = dot(textureLod(uNoise, p + k.xyy * e, 0.0), mask);
  float b = dot(textureLod(uNoise, p + k.yyx * e, 0.0), mask);
  float c = dot(textureLod(uNoise, p + k.yxy * e, 0.0), mask);
  float d = dot(textureLod(uNoise, p + k.xxx * e, 0.0), mask);
  return (k.xyy * a + k.yyx * b + k.yxy * c + k.xxx * d) / (4.0 * e);
}

// Fraction of the star visible past the planet's own body, with a soft terminator.
float starVisibility(vec3 rel) {
  float along = dot(rel, uSunDir);
  float offAxis = sqrt(max(dot(rel, rel) - along * along, 0.0));
  return along > 0.0 ? 1.0 : smoothstep(0.965, 1.012, offAxis);
}

#ifdef CLEFT
const float POLISH = 1.0;
#else
const float POLISH = 0.0;
#endif

const float CHIP_DEPTH = 0.013;  // of the largest scoops, in planet radii

// Broken stone at arm's length (rock.bake.glsl): slope in xyz, height in w.
vec4 rock(vec3 p) {
  vec4 t = textureLod(uRock, p, 0.0);
  return vec4((t.xyz * 2.0 - 1.0) * ROCK_SLOPE, t.w);
}

float mottleAt(vec3 p) { return textureLod(uNoise, p * 2.7 + 0.13, 0.0).g; }

// Layered rock: noise stretched along the surface and squeezed in depth.
float strata(vec3 p) {
  float r = length(p);
  vec3 s = p / max(r, 1e-4) * (2.1 + (1.0 - r) * 21.0);
  return textureLod(uNoise, s, 0.0).r + 0.35 * textureLod(uNoise, s * 3.1 + 0.3, 0.0).b;
}

vec3 strataGradient(vec3 p, float e) {
  const vec2 k = vec2(1.0, -1.0);
  return (k.xyy * strata(p + k.xyy * e) + k.yyx * strata(p + k.yyx * e)
        + k.yxy * strata(p + k.yxy * e) + k.xxx * strata(p + k.xxx * e)) / (4.0 * e);
}

// The seam is long and thin, so its shadows are soft along its length and crisp across it.
float seamShadow(vec3 world, vec3 N, float distanceToSeam) {
  vec3 s = unrollSeam(world + N * 0.004);
  s.z -= 0.0022;
  float spreadV = 0.0035 + 0.010 * clamp(distanceToSeam, 0.0, 1.5);
  float lit = 0.0;
  for (int k = 0; k < 12; k++) {
    float row = (float(k) - 5.5) / 5.5;
    float column = (k & 1) == 0 ? -0.0011 : 0.0011;
    lit += texture(uShadow, vec3(s.xy + vec2(column, row * spreadV), s.z)) * (1.0 - 0.6 * row * row);
  }
  return lit / 9.38;
}

void main() {
#ifdef CLEFT
  vec3 centre = uCenter + halfShift(vPart, cleftOpen(uFracture));
#else
  vec3 centre = uCenter;
#endif
  vec3 rel = vWorld - centre;
  float radius = length(rel);
  vec3 up = rel / max(radius, 1e-4);
  vec3 q = normalize(vRest);
  vec3 V = normalize(cameraPosition - vWorld);
  bool shard = vPlate.w > 0.5;
  vec4 unturn = vec4(-vTurn.xyz, vTurn.w);
  float viewDistance = length(cameraPosition - vWorld);

  // MSAA evaluates varyings slightly outside thin triangles. A negative crack width would turn the
  // occlusion exponentials below into infinities, so clamp to the range the mesh was built with.
  float depth = clamp(vSurf.x, 0.0, 0.4), edge = max(vSurf.y, 0.0), wall = clamp(vSurf.z, 0.0, 1.0), crack = clamp(vSurf.w, 0.0, 0.2);

  // --- The seam's light. Once the gate opens there is no core left beside the flight path, so plates
  // there are lit from the upper rim of the opening: raking light, not a lamp next to the lens.
  float near = 1.0 - smoothstep(0.95, 2.0, viewDistance);
  float close = 1.0 - smoothstep(0.30, 0.65, viewDistance);
  vec3 source = seamPoint(vWorld);
  float along = dot(source - uSeamMid, uSeamT);
  float rim = uAperture * 1.4;
  source += uSeamT * (max(rim - along, 0.0) * smoothstep(-1.5, -0.5, along / max(rim, 1e-3)) * close);
  vec3 L = source - vWorld;
  float seamDistance = max(length(L), 1e-3);
  L /= seamDistance;

  // --- Shape. All perturbation happens in rest space, then rides the plate's rotation.
  vec3 dx = dFdx(vRest), dy = dFdy(vRest);
  float footprint = max(length(dx), length(dy));
  vec3 facet = cross(dx, dy);
  // Slivers can interpolate to a zero normal, and MSAA extrapolates past thin edges: fall back to up.
  float smoothLength = length(vNormalRest);
  vec3 smoothN = smoothLength > 1e-3 ? vNormalRest / smoothLength : q;
  float facetLength = length(facet);
  facet = facetLength > 1e-14 ? facet / facetLength : smoothN;
  facet *= dot(facet, smoothN) < 0.0 ? -1.0 : 1.0;
  vec3 N = normalize(mix(smoothN, facet, wall * 0.7));

  vec4 relief = texture(uRelief, q);
  vec3 T, B;
  tangentFrame(q, T, B);
  vec2 g = (relief.xy * 2.0 - 1.0) * GRADIENT_RANGE;
  float top = 1.0 - wall;
#ifndef CLEFT
  N -= (T * g.x + B * g.y) * top * 1.1;
#endif

  // Provinces of fresh glass and of weathered rock. Glass breaks clean, so it carries little grain.
  float provinces = textureLod(uNoise, q * 0.93 + 0.4, 0.0).r;
  float mottle = mottleAt(vRest);
#ifdef CLEFT
  // Obsidian nearly everywhere; only scattered patches have weathered dull.
  float glass = smoothstep(0.26, 0.44, provinces + (mottle - 0.45) * 0.35 + (vPlate.x - 0.5) * 0.16);
  // It breaks into broad curved flakes, not into grain.
  N -= (T * g.x + B * g.y) * top * mix(1.1, 0.55, glass);
#else
  float glass = smoothstep(0.42, 0.62, provinces + (mottle - 0.45) * 0.35 + (vPlate.x - 0.5) * 0.12);
#endif

  // Fade each octave before its period reaches two pixels, or it would shimmer.
  float fadeA = 1.0 - smoothstep(0.2, 0.6, footprint * 5.0 * 40.0);
  float fadeC = 1.0 - smoothstep(0.2, 0.6, footprint * 47.0 * 40.0);
  float fadeB = 1.0 - smoothstep(0.2, 0.6, footprint * 17.0 * 40.0);
  // Up close the chips below replace the soft octaves, so nothing is sampled twice.
  float far = 1.0 - near;
  vec3 grain = vec3(0.0);
  if (wall > 0.02) {
    grain += rockGradient(vRest * 2.3, 0.010, vec4(0.3, 0.0, 0.9, 0.3)) * mix(0.040, 0.085, far) * wall;
    if (!shard && far > 0.0) grain += strataGradient(vRest, 0.0016) * 0.0034 * far * smoothstep(0.35, 0.65, mottle) * wall * (1.0 - smoothstep(0.002, 0.007, footprint));
  }
  if (fadeA > 0.0) grain += rockGradient(vRest * 5.0 + 0.21, 0.008, vec4(0.0, 0.25, 0.35, 0.5)) * 0.026 * fadeA * mix(0.55, mix(0.9, 1.9, far), wall);
  if (fadeB * far > 0.0) grain += rockGradient(vRest * 17.0 + 0.57, 0.007, vec4(0.0, 0.2, 0.2, 0.7)) * 0.017 * fadeB * far * mix(0.9, 1.9, wall);
  if (fadeC * far > 0.0) grain += rockGradient(vRest * 47.0 + 0.31, 0.007, vec4(0.0, 0.3, 0.2, 0.6)) * 0.0085 * fadeC * far;
#ifdef CLEFT
  grain *= 1.0 - 0.9 * glass * top;
#else
  grain *= 1.0 - 0.72 * glass * top;
#endif

  // --- Arm's length. Three generations of real breakage take over from the soft octaves above, each
  // only once its smallest chip spans a few pixels.
  float fissure = relief.z * 0.02;
  float chipHeight = 0.5, crevice = 1.0, crest = 0.0, carved = 0.0, chipShade = 1.0, worn = 0.0, lost = 0.0;
  if (near > 0.0) {
    vec3 resolved = near * (1.0 - smoothstep(vec3(0.18), vec3(0.5), footprint * 13.0 * vec3(8.0, 23.0, 67.0)));
    vec3 look = rotateBy(unturn, V);
    // Edge-on, the finer chips are squeezed into streaks along the face. Real ones hide there.
    float seen = dot(look, N);
    resolved *= mix(vec3(0.6, 0.25, 0.0), vec3(1.0), smoothstep(0.10, 0.50, seen));
    lost = dot(near - resolved, vec3(0.05, 0.05, 0.06));
    // Look into the scoops instead of painting them on: a face seen edge-on would otherwise show its
    // pattern squashed along one axis, where real chips hide each other.
    vec3 at = vRest;
    float slant = clamp(seen, 0.22, 1.0);
    int steps = int(mix(9.0, 2.5, slant));
    float drop = 1.0 / float(steps), sunk = 0.0, above = 1.0;
    // A splinter is hardly thicker than the scoops are deep: seen that far into, it would look like glass.
    vec3 stride = look * (CHIP_DEPTH * (shard ? 0.35 : 1.0) * drop / slant * resolved.x);
    for (int k = 0; k < steps; k++) {
      float gap = 1.0 - rock(at * 8.0).w - sunk;
      if (gap <= 0.0) { at += stride * (gap / (gap - above)); break; }
      above = gap;
      at -= stride;
      sunk += drop;
    }
    vec4 a = rock(at * 8.0), b = rock(at * 23.0 + 0.37), c = rock(at * 67.0 + 0.71);
    vec3 chips = a.xyz * resolved.x + b.xyz * 0.9 * resolved.y + c.xyz * resolved.z;
    grain += chips * mix(1.0, 0.8, glass * top);
    chipHeight = 0.5 + dot(vec3(a.w, b.w, c.w) - 0.5, resolved * vec3(0.55, 0.35, 0.25));
    vec3 deep = mix(vec3(1.0), smoothstep(vec3(0.05), vec3(0.55), vec3(a.w, b.w, c.w)), resolved * vec3(0.75, 0.6, 0.45));
    crevice = deep.x * deep.y * deep.z;
    crest = smoothstep(0.60, 0.85, chipHeight) * near;

    // The broken rim is chipped and worn on both sides of its edge, so it catches light as a ragged line
    // where a clean one would betray the polygon.
    float bitten = (0.5 - b.w) * 0.004 + (0.5 - c.w) * 0.003;
    worn = shard
      ? 0.22 * (1.0 - smoothstep(0.0003, 0.0014, edge + bitten))
      : 1.0 - smoothstep(0.0012, 0.0034, (wall > 0.5 ? depth : edge) + bitten + (0.5 - a.w) * 0.007);
    worn *= near;
    crest = max(crest, worn);

    // Chips throw their own shadows across the scoops when the seam rakes them.
    vec3 beam = rotateBy(unturn, L);
    float climbing = dot(beam, N);
    vec3 across = beam - N * climbing;
    float run = max(length(across), 0.05);
    float rise = rock((at + across / run * 0.005) * 8.0).w - a.w;
    chipShade = 1.0 - smoothstep(-0.05, 0.09, rise - 0.22 * max(climbing, 0.0) / run) * 0.8 * resolved.x;

    // A fissure this close is a groove with two walls and a worn lip, not a line drawn on the rock.
    if (top > 0.02 && relief.z < 0.35) {
      const float e = 0.0011;
      vec2 away = (vec2(textureLod(uRelief, q + T * e, 0.0).b, textureLod(uRelief, q + B * e, 0.0).b) - relief.z) * 0.02 / e;
      // Chips bite into the lip, and the width wanders, so no two stretches of a crack look alike.
      float lip = mix(0.0006, 0.0019, smoothstep(0.3, 0.7, mottle)), soft = footprint * 0.8 + 0.0001;
      float from = fissure + (0.5 - b.w) * 0.0010 * resolved.y + (0.5 - c.w) * 0.0004 * resolved.z;
      float inside = (1.0 - smoothstep(lip - soft, lip + soft, from)) * top * near;
      carved = inside * smoothstep(0.0002, 0.0011, lip - from);
      grain = mix(grain, grain * 0.4 + (T * away.x + B * away.y) * 1.6, inside);
      crest = max(crest, (smoothstep(lip, lip + soft * 2.0, from) - smoothstep(lip + 0.0003, lip + 0.0012, from)) * smoothstep(0.35, 0.7, b.w) * top * near);
    }
  }
  grain -= N * dot(grain, N);
  N = normalize(N - grain);
  N = normalize(rotateBy(vTurn, N));

  // Slopes too small for a pixel widen the lobe instead of being dropped, or glints would crawl and
  // feed the bloom. Derivatives see neighbouring pixels; the second term is what the fades removed.
  vec3 nx = dFdx(N), ny = dFdy(N);
  float spread = min(0.5 * (dot(nx, nx) + dot(ny, ny)), 0.26);
  spread += 0.022 * (1.0 - fadeB) + 0.028 * smoothstep(0.0012, 0.006, footprint) + lost;

  // --- Material.
  float hollow = 1.0 - relief.w;
  float roughness = mix(0.62, 0.27, glass);
  roughness = clamp(roughness + (mottle - 0.5) * 0.3 + hollow * 0.12 * top + wall * 0.06, 0.16, 0.85);
  roughness = sqrt(min(roughness * roughness + spread, 0.8));
  vec3 albedo = mix(vec3(0.038, 0.034, 0.041), vec3(0.017, 0.015, 0.021), glass * (1.0 - 0.6 * near));
  // Plates broke from different depths, so neighbours differ in tone and never merge into one mass.
  albedo *= (0.65 + 0.8 * mottle) * (0.72 + 0.62 * vPlate.x);
  // Dirt and shade settle into pores that the normals alone cannot darken.
  float pores = textureLod(uNoise, vRest * 11.0 + 0.83, 0.0).a;
  // Up close one octave reads as spots, so ragged detail eats into them as it becomes resolvable.
  if (fadeB * far > 0.0) pores += (textureLod(uNoise, vRest * 31.0 + 0.47, 0.0).a + 0.6 * textureLod(uNoise, vRest * 83.0 + 0.19, 0.0).a - 0.8) * 0.75 * fadeB * far;
  float cavity = mix(1.0, smoothstep(0.16, 0.66, pores), 0.55 * fadeA * (1.0 - 0.65 * near) * (1.0 - 0.7 * POLISH * glass * top)) * crevice;
  albedo *= cavity;
  albedo = mix(albedo, vec3(0.046, 0.037, 0.041), top * (1.0 - glass) * smoothstep(0.45, 0.9, hollow) * 0.5);
  if (near > 0.0) {
    // Fresh breaks are paler and smoother than the skin; crystals in the groundmass flash one by one.
    albedo = mix(albedo, vec3(0.095, 0.086, 0.094), crest * 0.6);
    float crystal = smoothstep(0.64, 0.76, textureLod(uNoise, vRest * 37.0 + 0.11, 0.0).a) * near * (1.0 - smoothstep(0.2, 0.6, footprint * 37.0 * 24.0));
    roughness = clamp(roughness + (0.5 - chipHeight) * 0.7 * near, 0.2, 0.9);
    roughness = mix(roughness, 0.24, crystal * 0.7);
  }

  // Secondary fissures: a dark groove everywhere, a thread of ember only where the crust is hot.
  float aa = max(footprint, 0.0004);
  float groove = (1.0 - smoothstep(0.0005, 0.0026 + aa, fissure)) * top * (1.0 - 0.8 * near);
  float thread = (1.0 - smoothstep(0.0001, 0.0006 + aa * 0.7, fissure)) * top * clamp(0.0009 / aa, 0.25, 1.0) * smoothstep(0.38, 0.62, pores);

  // --- Occlusion. A broken side sees half the sky at its rim and loses it with depth, sooner in a
  // tight crack. Without that loss, thin walls outshine the tops beside them and read as loose wires.
  float opening = crack * (1.0 + 24.0 * vPlate.z) + 0.02 * vPlate.y + 0.002;
  float buried = shard ? 0.0 : depth * wall;
  float sky = shard ? 0.75 : 0.66 * (1.0 - buried / sqrt(buried * buried + opening * opening)) + 0.05;
  float shoulder = mix(0.5, 1.0, smoothstep(0.0, 0.010 + crack * 0.25, edge));
  float ao = mix(shoulder * (0.6 + 0.4 * smoothstep(0.1, 0.55, relief.w)), sky, wall) * (1.0 - 0.6 * groove) * (1.0 - 0.9 * carved);

  // --- Star. Near the horizon rough ground shades itself; only plates standing clear still catch it.
  float sunUp = dot(up, uSunDir);
  float horizonSun = smoothstep(-0.05, 0.11, sunUp + 1.5 * max(radius - 1.04, 0.0));
  float sun = starVisibility(rel) * horizonSun * cavity * mix(1.0, exp(-buried / (opening * max(sunUp, 0.0) * 2.0 + 0.003)), wall);
  float glint = ggxSpecular(N, V, uSunDir, roughness, 0.045);
  vec3 color = uSunColor * sun * (albedo * max(dot(N, uSunDir), 0.0) + glint / (1.0 + 0.8 * glint)) * mix(0.35, 1.0, ao);

  // --- Seam: the direct light, then what its glow scatters back from the dust and the other world.
  float facing = dot(N, L);
#ifdef CLEFT
  // Rock can lie right against this light, so it needs a size of its own.
  vec3 seamFlux = uSeamColor * uSeamPower * arcStrength(source) / (seamDistance * (seamDistance + 0.35) + 0.13);
#else
  vec3 seamFlux = uSeamColor * uSeamPower / (seamDistance * (seamDistance + 0.35));
#endif
  // Face to face with a plate the seam's wide wrap reads as flat fill: harden it, so relief gets a lit
  // side and a dark one.
  vec3 seam = seamFlux * clamp((facing + 0.12) / 1.12, 0.0, 1.0) * mix(1.0, smoothstep(-0.05, 0.5, facing), 0.85 * (1.0 - smoothstep(0.6, 1.2, viewDistance))) * (1.0 + 0.8 * close);
  float horizon = smoothstep(-0.16, 0.16, dot(up, L));
  float reach = horizon * mix(1.0, exp(-buried / (opening * (0.6 + 1.6 * max(dot(up, L), 0.0)) + 0.004)), wall);
  if (reach > 0.002) reach *= seamShadow(vWorld, N, seamDistance) * mix(0.45, 1.0, cavity) * chipShade * (1.0 - 0.85 * carved);
  color += (seam * albedo * 1.7 + seamFlux * min(ggxSpecular(N, V, L, roughness, 0.045) * 2.6, 0.9)) * reach * mix(0.3, 1.0, ao);

  // The closest plates fall toward silhouette, and only their edges catch the seam.
  float edgeOn = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
  color += seamFlux * (edgeOn * 0.6 + worn * 0.07) * smoothstep(-0.2, 0.4, facing) * reach * crevice * close;
  float hush = mix(1.0, 0.4, close);

  float bounce = 0.4 + 0.6 * facing;
  // A splinter hangs among lit plates and borrows light from all of them. With a black far side it
  // reads as a hole punched in the plate behind it.
  float lent = shard ? 0.3 : 0.0;
#ifdef CLEFT
  const vec3 LENT = vec3(0.42, 0.10, 0.22);
#else
  const vec3 LENT = vec3(0.45, 0.32, 0.85);
#endif
  color += hush * albedo * mix(uSeamColor, LENT, 0.5) * uSeamPower * (bounce * bounce + lent) * 0.9 * ao / (0.35 + seamDistance);

  // --- Nebula: soft light on the rock, and a broken reflection wherever it is glass.
  float fresnel = 0.045 + 0.035 * POLISH * glass + 0.955 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
  vec3 R = normalize(reflect(-V, N));
  color += hush * albedo * nebulaDiffuse(N) * ao;
  color += nebulaMirror(R, roughness) * min(fresnel, 0.25) * ao;

  // --- Core: its light climbs the walls and dies with height; tops never see it.
  float heat = exposure(q);
  float cell = convection(q);
#ifdef CLEFT
  // Measured where the rock broke, so a half that has swung away keeps the glow at its own foot.
  float gorge = exp(-pow(dot(q, uAcross) / 0.17, 2.0)) * cleftFront(q) * CLEFT_GORGE;
  float above = max(length(vRest) - CORE_RADIUS + gorge, 0.0);
#else
  float above = max(radius - CORE_RADIUS, 0.0);
#endif
  float climb = exp(-above / (0.022 + 0.060 * heat + 0.30 * min(opening, 0.08)));
  // Far from the wound the melt is out of sight, but a little still leaks up the length of a crack.
  float slot = min(opening, 0.045);
  slot /= slot + above;
  climb += mix(2.6, 0.5, sqrt(heat)) * slot * slot;
  float gate = smoothstep(0.002, 0.03, opening) * wall;
  float strength = climb * gate * (0.13 + 1.20 * heat) * (0.35 + 0.85 * cell) * (1.0 + 0.9 * uPulse);
  vec3 coreFlux = mix(vec3(0.95, 0.050, 0.070), vec3(1.6, 0.26, 0.55), heat * cell);
  float toCore = clamp(0.5 - 0.6 * dot(N, up), 0.0, 1.0);
  // Glancing reflections of the melt are what make the wall read as glass rather than clay.
  float mirror = smoothstep(0.1, 0.9, -dot(R, up)) * (fresnel * 1.6 + 0.05) * (1.0 - roughness);
  color += coreFlux * strength * (toCore * (0.022 + albedo * 7.5) + mirror);

  float emberMask = smoothstep(0.56, 0.74, textureLod(uNoise, q * 1.9 + 0.7, 0.0).r + heat * 0.12) * (0.10 + 0.9 * heat);
  float flicker = 0.75 + 0.25 * sin(uTime * 0.7 + vPlate.x * 40.0 + q.y * 9.0);
  color += heatRamp(0.36 + 0.34 * heat * cell) * thread * emberMask * flicker;

  vec4 dust = dustLight(centre, up, -V, dustColumn(radius, dot(up, V)));
#ifdef CLEFT
  // Dust settles on open ground. The walls of the fissure are swept clean by its own heat.
  dust *= shard ? 0.15 : (1.0 - smoothstep(0.0, 0.04, depth) * wall) * 0.4;
#endif
  gl_FragColor = vec4(max(color, vec3(0.0)) * (1.0 - dust.a) + dust.rgb, 1.0);
}

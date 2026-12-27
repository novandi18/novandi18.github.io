// Ray march of the torn sheet, in seam space.
// Veils are far thinner than any affordable step, so they are never point sampled: the height
// field is treated as linear between two samples and the thin profile is integrated analytically
// across it. That keeps them razor sharp, free of banding, and brightens them naturally wherever
// a fold turns edge-on to the viewer. Sample planes are fixed in space, so nothing crawls.

flat varying vec3 vRo;
flat varying vec2 vProj;
flat varying float vPixel; // width of a pixel at distance 1
varying vec3 vPos;

uniform float uVeilGain;
uniform float uHazeGain;
uniform float uDust;
uniform float uRimGain;

const int STEPS = 48;
const float DEPTH_EXTENT = 0.74;
const float SLAB = 2.0 * DEPTH_EXTENT / float(STEPS - 3);

// Sample planes are this far apart. Set once per fragment.
float slab;

struct Medium {
  vec3 phi;      // height above each of the three main veils
  vec3 phi2;     // height above their finer shreds
  vec3 cover;    // how much ionised gas each veil carries here
  vec3 cover2;
  float dust;
  float haze;
  float rim;     // energy piled up around the tunnel
  float hue;     // -1 Creation .. +1 Disruption
  float env;
};

// Lightning-thin threads of plasma lying in one sample plane, across `x` and along `y`. Drawn rather
// than sampled: magnified noise has no sharp lines in it. Every plane holds its own set, which is what
// gives the gas depth as the lens passes through it. `heat` (0..1) is the patch of gas that lights it:
// a thread narrows as it leaves one, or light this strong would end in a blunt stump.
float filaments(float x, float y, float z, float pixel, float heat) {
  const float LANES = 46.0;
  float c = x * LANES, lane = floor(c);
  vec3 h = dice(lane, floor(z / slab + 0.5));
  // Never wider than a few pixels: close to the lens, or where the warp folds a lane over, a thread
  // would swell into a smear.
  float sigma = min(mix(0.030, 0.095, h.z * h.z), 2.0 * pixel * LANES);
  // Alight in stretches, with a few hot knots travelling along them.
  float wave = 0.5 + 0.5 * sin(y * (7.0 + 11.0 * h.x) + h.y * 40.0 - uTime * 0.35);
  wave *= wave;
  sigma *= 0.12 + 0.88 * heat * sqrt(wave);
  float used = max(sigma, 0.75 * pixel * LANES); // dims below a pixel instead of thinning
  float d = (c - lane - 0.5 - (h.x - 0.5) * 0.4) / used;
  float knot = wave * wave * wave;
  knot *= knot; knot *= knot;
  float lit = wave * (0.35 + 3.0 * knot);
  return exp(-0.5 * d * d) * sigma / used * lit * (0.3 + 2.0 * h.y * h.y);
}

// Everything one sample holds. `f` is the sheet field there, `edge` the fade of the gas in depth, `w`
// the half width of the tunnel, `ax` the distance from the mid plane, `x` the same with the tunnel
// closed again, `u` that as a fraction of the gap `h`.
void gas(inout Medium m, vec4 f, float edge, vec3 p, float t, float w, float ax, float x, float u, float h) {
  // Streaks run along the flow; the slow warp keeps them from looking combed.
  vec4 g = shredField(p.y, p.z);
  float flow = outward(p.y) * 0.42 - uTime * 0.034;
  vec4 streak = textureLod(uNoise, vec3(p.z * 1.9 + g.g * 0.10, flow, x * 0.7 + 0.13), 0.0);
  vec4 grain = textureLod(uNoise, vec3(p.z * 4.6 + f.r * 0.2, flow * 2.4 + 0.37, x * 3.1), 0.0);

  // Small-scale crumple: without it the veils read as silk instead of torn gas.
  float crumple = (streak.r - 0.5) * 0.075 + (grain.r - 0.5) * 0.030;
  m.phi = x - sheetX(f, h) - crumple * h;
  m.phi2 = x - shredX(g, h) + crumple * h * 1.4;

  // Around the tunnel the flow breaks up: isotropic turbulence takes over from the long streaks.
  float opening = smoothstep(0.0, 0.10, w);
  vec4 churn = vec4(0.5);
  if (opening > 0.0) {
    churn = textureLod(uNoise, vec3(p.x * 1.35 + g.r * 0.09, p.y * 1.25 - uTime * 0.030 + g.g * 0.07 + streak.r * 0.22, p.z * 1.2 + 0.4), 0.0);
  }

  // Gas thins out toward both worlds instead of being cut by them. Disruption's floating crust
  // shreds it much earlier and unevenly, or it would hang over the plates as a tinted film.
  float bite = 0.42 * f.a + 0.9 * (grain.r - 0.5) + 0.7 * (streak.a - 0.5);
  float right = smoothstep(-0.05, 0.25, u);
  float pressed = ax / max(h, 0.05); // the tunnel squeezes gas against the limbs
  float shore = 1.0 - smoothstep(mix(0.62, 0.18, right), mix(1.0, 0.78, right), abs(u) + max(bite, -0.25) * mix(0.25, 0.75, right));
  shore *= 1.0 - smoothstep(mix(0.95, 0.70, right), mix(1.35, 1.12, right), pressed + bite * 0.35 * right);
  shore *= 1.0 - smoothstep(0.85, 1.0, abs(u));
  float tear = w * max((churn.r - 0.5) * 1.5 + (churn.a - 0.5) * 0.5 + f.a * 0.10, -0.45);
  // A crisp lip from afar is a guillotine to a lens right beside it: there it frays out instead.
  float close = 1.0 - smoothstep(0.70, 1.35, t);
  float open = w > 1e-4 ? smoothstep(-0.05 * w, mix(0.10, 0.45, close) * w + 0.004, ax - w - tear) : 1.0;
  float env = seamEnvelope(p.y) * edge * shore * open;
  if (env < 5e-5) return; // the march would drop the segment anyway
  m.env = env;

  // Plasma is combed along the flow. Up close, and wherever the tunnel shears it, the gas has to
  // resolve into filaments: the broad noise alone, magnified, is a flat translucent stain. Distance
  // from the wall is the coordinate across them, so they part around the opening like the strands.
  float combed = max(opening * 0.85, close);
  float film = 1.0, hair = 0.0;
  if (combed > 0.0) {
    float wall = sign(p.x) * (ax - w);
    vec4 comb = textureLod(uNoise, vec3(wall * 5.2 + streak.r * 0.50 + f.g * 0.12, p.y * 0.95 - uTime * 0.026 + g.r * 0.06, p.z * 2.3 + 0.27), 0.0);
    film = comb.b * comb.b;
    film *= film;
    // The threads are contour lines of this coordinate, so it has to keep rising across the gap: where a
    // warp folds it back, a thread turns round in a hook and swells. Hence the slow variation in x.
    vec4 drift = textureLod(uNoise, vec3(wall * 0.8 + 0.31, p.y * 0.62 - uTime * 0.020, p.z * 1.7 + 0.55), 0.0);
    float lane = wall + g.r * 0.030 + f.b * 0.045 + (drift.r - 0.5) * 0.09;
    hair = filaments(lane, p.y, p.z, t * vPixel, smoothstep(0.0, 0.16, film) * open) * (0.35 + 6.0 * film);
    // Seen edge-on, a knot in a crowded strand would burn the whole strand white. Up close, where the
    // threads stand apart, they may run hotter.
    hair /= 1.0 + mix(0.6, 0.22, close) * hair;
    // Nothing smooth reaches the torn lip, or its outline shows as a row of puffs.
    float inland = w > 1e-4 ? smoothstep(0.0, 0.45 * w + 0.01, ax - w - tear) : 1.0;
    film = (0.05 + 6.0 * film) / (1.0 + 1.8 * film) * mix(0.15, 1.0, inland);
    film *= mix(0.25, 1.0, smoothstep(0.12, 0.60, t)); // no detail of its own left at that range
  }

  // Torn, not continuous: each veil keeps gas only where its own channel is high.
  vec4 broad = textureLod(uNoise, vec3(p.z * 0.52 + 0.61, flow * 0.8 + p.y * 0.07, x * 0.45 + uTime * 0.006), 0.0);
  vec3 erode = vec3(f.a, -f.a, g.a) * 0.13;
  vec3 body = smoothstep(vec3(0.42, 0.44, 0.42), vec3(0.68, 0.70, 0.68), broad.rgr + erode);
  vec3 body2 = smoothstep(vec3(0.50), vec3(0.74), broad.gra - erode.zxy);
  float ridge = streak.b;
  float fine = ridge * ridge * ridge * (0.5 + 1.2 * grain.b * grain.b);
  float wisp = mix(1.0, smoothstep(0.40, 0.72, 0.5 * grain.g + 0.5 * streak.a + 0.18 * g.a), 0.85 * right);
  float frayed = mix(1.0, film + 6.5 * hair, combed);
  m.cover = body * (0.08 * wisp + 2.4 * fine) * (0.4 + 1.2 * streak.a) * wisp * frayed;
  m.cover2 = body2 * (0.04 + 2.2 * fine * grain.b) * mix(1.0, frayed, close);
  m.dust = smoothstep(0.50, 0.80, broad.a * 0.55 + (1.0 - streak.r) * 0.55 + f.a * 0.15);

  // The lip of the tunnel: a hot torn edge, then embers of it washing outward. Nearer layers are
  // brighter, which is what separates the front of the tunnel from its far mouth.
  float lip = (ax - w - tear) / (0.008 + 0.06 * w);
  float wash = (ax - w - tear * 0.6) / (0.012 + 0.34 * w);
  float layer = mix(0.25, 1.2, smoothstep(-0.62, 0.45, p.z));
  m.rim = opening * layer * (exp(-lip * lip) * (0.45 * film + 6.0 * hair) + exp(-wash * wash) * (0.3 + churn.a) * (0.30 * film + 4.2 * hair));
  m.haze = exp(-u * u * 3.5) * (0.25 + 0.75 * broad.r * broad.r) * mix(1.0, wisp * 0.7, right) * mix(1.0, film + 2.0 * hair, close);
}

Medium sampleMedium(vec3 p, float t) {
  float h = halfGap(p.y, p.z);
  float w = apertureWidth(p.y, p.z);
  float ax = abs(p.x);
  // Inverse of openAperture(). The offset tames its infinite slope at the wall, which would
  // otherwise print every sample plane as a hard contour.
  float ease = 0.28 * w;
  float x = sign(p.x) * (sqrt(max(ax * ax - w * w, 0.0) + ease * ease) - ease);
  float u = x / max(h, 0.05);
  Medium m = Medium(vec3(x), vec3(x), vec3(0.0), vec3(0.0), 0.0, 0.0, 0.0, clamp(u * 1.7, -1.0, 1.0), 0.0);

  // Most of a ray crosses space that holds no gas. The bounds are the zeroes of the envelopes
  // below, so skipping the rest changes nothing but the cost.
  if (abs(u) < 1.0 && ax > w * 0.50 && abs(p.y) < uSeamHalf * 1.04) {
    vec4 f = sheetField(p.y, p.z);
    float edge = 1.0 - smoothstep(0.20, 0.66, abs(p.z + f.r * 0.10) + abs(f.a) * 0.22);
    if (edge > 0.0) gas(m, f, edge, p, t, w, ax, x, u, h);
  }
  return m;
}

// Antiderivative of the shell profile (1 + x^2 / w^2)^-1.5: a bright crest with a soft skirt.
vec3 shellIntegral(vec3 x, vec3 inverseSquare) {
  return x * inversesqrt(1.0 + x * x * inverseSquare);
}

vec3 shellMean(vec3 a, vec3 b, vec3 Fa, vec3 Fb, vec3 inverseSquare) {
  vec3 d = b - a;
  vec3 s = mix(vec3(-1.0), vec3(1.0), greaterThanEqual(d, vec3(0.0)));
  vec3 mid = 0.5 * (a + b);
  vec3 root = inversesqrt(1.0 + mid * mid * inverseSquare);
  return mix((Fb - Fa) / (s * max(abs(d), 1e-5)), root * root * root, lessThan(abs(d), vec3(2e-4)));
}

float sphereEntry(vec3 ro, vec3 rd, float cx) {
  vec3 o = ro - vec3(cx, 0.0, 0.0);
  float b = dot(o, rd);
  float c = dot(o, o) - 1.0;
  float d = b * b - c;
  if (d < 0.0) return 1e6;
  float t = -b - sqrt(d);
  return t > 0.0 ? t : (c < 0.0 ? 0.0 : 1e6);
}

void main() {
  vec3 ro = vRo;
  vec3 rd = normalize(vPos - ro);
  vec3 inv = 1.0 / (rd + vec3(1e-6) * mix(vec3(-1.0), vec3(1.0), greaterThanEqual(rd, vec3(0.0))));
  vec3 extent = vec3(0.72, 1.86, DEPTH_EXTENT);
  vec3 ta = (-extent - ro) * inv, tb = (extent - ro) * inv;
  vec3 lo = min(ta, tb), hi = max(ta, tb);
  float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.02);
  float t1 = min(hi.x, min(hi.y, hi.z));
  t1 = min(t1, min(sphereEntry(ro, rd, -uPlanetX), sphereEntry(ro, rd, uPlanetX)));
  if (t1 <= t0) discard;

  // Once the tunnel is open the gas fills the frame, close and soft, and needs fewer slabs.
  slab = SLAB * (1.0 + 0.45 * smoothstep(0.14, 0.33, uAperture));
  float stepLength = slab / max(abs(rd.z), 0.25);
  float zEntry = (ro.z + rd.z * t0) / slab;
  float toPlane = rd.z < 0.0 ? fract(zEntry) : 1.0 - fract(zEntry);
  float tNext = t0 + max(toPlane, 0.02) * stepLength;

  const vec3 width = 1.0 / vec3(0.0048 * 0.0048, 0.0034 * 0.0034, 0.0044 * 0.0044);
  const vec3 width2 = 1.0 / vec3(0.0022 * 0.0022, 0.0020 * 0.0020, 0.0022 * 0.0022);
  Medium a = sampleMedium(ro + rd * t0, t0);
  vec3 Fa = shellIntegral(a.phi, width), Ga = shellIntegral(a.phi2, width2);
  float t = t0;
  vec3 light = vec3(0.0);
  float transmittance = 1.0;
  float depthSum = 0.0, weightSum = 1e-6;

  for (int i = 0; i < STEPS + 3; i++) {
    float te = min(tNext, t1);
    float dt = te - t;
    Medium b = sampleMedium(ro + rd * te, te);
    vec3 Fb = shellIntegral(b.phi, width), Gb = shellIntegral(b.phi2, width2);
    // Harmonic mean: a segment fades out completely when either end is empty, so the samples that
    // were skipped can never leave a step in the image.
    float env = 2.0 * a.env * b.env / (a.env + b.env + 1e-5);
    if (env > 1e-4) {
      env *= limbClear(ro, rd, 0.5 * (t + te));
      vec3 shell = shellMean(a.phi, b.phi, Fa, Fb, width);
      vec3 shred = shellMean(a.phi2, b.phi2, Ga, Gb, width2);
      vec3 cover = 0.5 * (a.cover + b.cover) * env;
      vec3 cover2 = 0.5 * (a.cover2 + b.cover2) * env;
      float hue = 0.5 * (a.hue + b.hue);
      float lens = nearFade(0.5 * (t + te));

      vec3 body = mix(SEAM_VIOLET, hue < 0.0 ? SEAM_BLUE * 1.15 : SEAM_RED * 1.05, smoothstep(0.12, 0.85, abs(hue)));
      vec3 glow = shell.x * cover.x * mix(SEAM_BLUE, body, 0.35) * 1.1
                + shell.y * cover.y * mix(SEAM_LIGHT, SEAM_VIOLET, 0.35) * 1.3
                + shell.z * cover.z * mix(SEAM_RED, body, 0.30) * 1.1
                + dot(shred, cover2) * 2.2 * mix(body, SEAM_LIGHT, 0.25);
      vec3 emission = glow * uVeilGain + body * (0.5 * (a.haze + b.haze) * env * uHazeGain);
      emission += mix(body, SEAM_LIGHT, 0.35) * (0.5 * (a.rim + b.rim) * env * uRimGain);

      // Dark lanes: cold gas riding just off the central veil.
      float band = 0.5 * (a.phi.y + b.phi.y);
      float lane = exp(-band * band * 160.0) * 0.5 * (a.dust + b.dust) * env;
      float sigma = lane * uDust + dot(shell * cover, vec3(9.0)) + dot(shred * cover2, vec3(9.0));

      float weight = transmittance * dt * lens;
      light += emission * weight;
      float w = dot(emission, vec3(0.4)) * weight;
      depthSum += w * 0.5 * (t + te); weightSum += w;
      transmittance *= exp(-sigma * dt * lens);
    }

    if (te >= t1 || transmittance < 0.02) break;
    a = b; Fa = Fb; Ga = Gb; t = te; tNext = te + stepLength;
  }

  if (weightSum < 1e-5 && transmittance > 0.999) discard;
  light *= gasPower();
  float meanT = clamp(depthSum / weightSum, t0, t1);
  // Close to the lens crowded filaments saturate softly: they keep their hue and stay apart instead
  // of merging into one pale shape.
  light /= 1.0 + 0.30 * (1.0 - smoothstep(0.45, 1.25, meanT)) * max(light.r, max(light.g, light.b));
  // The ray parameter is a world distance, so only the direction needs rotating into view space.
  vec3 worldDir = uSeamN * rd.x + uSeamT * rd.y + uSeamB * rd.z;
  float viewZ = min(dot(vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z), worldDir) * meanT, -1e-3);
  float ndc = (vProj.x * viewZ + vProj.y) / -viewZ;
  gl_FragDepth = clamp(ndc * 0.5 + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(light, 1.0 - transmittance);
}

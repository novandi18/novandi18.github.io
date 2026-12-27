// Solid bronze plate with gold inlay, lit by one star and by the world it circles.
// Include after arcane.glsl and metal.glsl (with OWN_SURROUNDINGS). The two engraving slots below are
// filled by FracturedRing.ts.
uniform vec2 uWidth;          // inner and outer radius on the plate
uniform vec3 uWorldCenter;    // the world inside the ring, radius 1
uniform vec3 uWorldGlow;      // light it sends back
uniform vec3 uWorldFrom;      // direction from its centre to the middle of the side that glows
uniform float uSunGain;
uniform vec3 uEmber;          // what the break cools to
uniform vec3 uLamp;           // another world's light, far outside the ring
uniform vec3 uLampGlow;

varying vec4 vPart;
varying vec2 vBroken;
varying vec2 vWall;

vec3 surroundings(vec3 P, vec3 R, float rough, float starlight) {
  float spread = mix(220.0, 5.0, sqrt(rough));
  vec3 star = uSunColor * arcStar * uSunGain * pow(max(dot(R, uSunDirection), 0.0), spread) * 0.6 * starlight / (1.0 + rough * rough * 9.0);
  // The world, seen in the metal: a disc that blurs with roughness, bright on one side only.
  vec3 w = uWorldCenter - P;
  float b = dot(w, R), miss = sqrt(max(dot(w, w) - b * b, 0.0));
  float soft = 0.04 + rough * 0.8;
  float hit = (1.0 - smoothstep(1.0 - soft, 1.0 + soft, miss)) * smoothstep(-0.2, 0.5, b);
  vec3 land = normalize(R * (b - sqrt(max(1.0 - miss * miss, 0.0))) - w);
  float day = smoothstep(-0.2, 0.95, dot(land, uWorldFrom));
  // Nebula: violet above and to the right, a little red below.
  vec3 sky = mix(uFlankLeft, uFlankRight, smoothstep(-0.7, 0.7, R.y * 0.8 + R.x * 0.5));
  // Satin spreads what it reflects, so a distant world fills less of it.
  float share = mix(1.0, min(2.4 / dot(w, w), 1.0), smoothstep(0.1, 0.4, rough));
  return star + mix(sky, uWorldGlow * day, hit * share);
}

// The world stands between this point and the star.
float starlit(vec3 P) {
  vec3 w = P - uWorldCenter;
  float along = dot(w, uSunDirection);
  float miss = length(w - uSunDirection * along);
  return along > 0.0 ? 1.0 : smoothstep(0.985, 1.03, miss);
}

// Broad light on the satin of the plate, which the reflection alone would leave black between lights.
vec3 satin(vec3 N, float bare) {
  float lit = max(dot(N, uSunDirection), 0.0) * arcStar;
  vec3 color = uSunColor * uSunGain * lit * mix(vec3(0.030, 0.019, 0.012), uPrimary * 0.10, bare);
  // The world is close enough to be a lamp of its own.
  vec3 w = uWorldCenter - vWorld;
  float far = length(w);
  float shine = max(dot(N, w) / far + 0.15, 0.0) / (1.15 * far * far) * smoothstep(-0.35, 0.8, -dot(w, uWorldFrom) / far);
  return color + uWorldGlow * shine * mix(vec3(0.10), uPrimary * 0.35, bare);
}

// The plate itself is blackened: dark and a little cold, so that the gold in it carries the light.
vec3 plateMetal(vec3 N, vec3 T, float bare, float rough, float marks) {
  vec3 color = metal(vWorld, N, T, bare, rough, marks) + satin(N, bare);
  // Night sky on the side no lamp reaches, or it would be a hole cut out of the stars.
  vec3 V = normalize(cameraPosition - vWorld);
  color += mix(uFlankLeft, uFlankRight, 0.5 + 0.5 * smoothstep(-0.8, 0.5, reflect(-V, N).y)) * mix(0.6, 1.3, marks) * (0.34 + 0.5 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0));
  return color * mix(vec3(0.40, 0.44, 0.62), vec3(1.0), smoothstep(0.08, 0.6, bare));
}

// A piece on its own is forged bronze: no lathe marks, dents that bend what it mirrors, and a
// highlight that runs across it as it tumbles.
vec3 forged(vec3 N, float bare, float rough) {
  vec3 V = normalize(cameraPosition - vWorld);
  float nv = clamp(dot(N, V), 0.0, 1.0), nl = max(dot(N, uSunDirection), 0.0);
  vec3 f0 = mix(vec3(0.20, 0.125, 0.052), uPrimary * vec3(0.95, 0.98, 1.25), bare);
  float graze = pow(1.0 - nv, 4.0);
  vec3 color = surroundings(vWorld, reflect(-V, N), rough, 1.0) * (f0 * 1.5 + graze * 0.7);
  float tight = mix(90.0, 9.0, rough);
  color += uSunColor * uSunGain * arcStar * nl * f0 * (pow(max(dot(N, normalize(V + uSunDirection + 1e-4)), 0.0), tight) * mix(3.2, 1.1, rough) + 0.05);
  // The next world lights whatever drifts toward it.
  vec3 to = uLamp - vWorld;
  float far = length(to);
  to /= far;
  float wash = max(dot(N, to) + 0.12, 0.0), glint = pow(max(dot(reflect(-V, N), to), 0.0), mix(24.0, 5.0, rough));
  color += uLampGlow * (wash * 0.03 + glint * 0.13 + graze * wash * 0.30) * mix(vec3(0.6), f0 * 3.0, 0.5) / (1.0 + far * far * 0.12);
  // Night sky all around, so no side of it is a hole.
  color += mix(uFlankLeft, uFlankRight, 0.4 + 0.6 * smoothstep(-0.6, 0.8, N.y)) * (0.17 + graze * 0.32);
  // Old bronze never flares: whatever way a piece turns, it stays darker than the copy it passes.
  float bright = dot(color, vec3(0.3, 0.55, 0.15));
  return color / (1.0 + max(bright - 0.07, 0.0) * 6.0);
}

// Smooth hills without a grid to give them away: x height, yz its two slopes.
vec3 swell(vec2 p) {
  vec2 cell = floor(p), f = p - cell, slope[4];
  float rise[4];
  for (int i = 0; i < 4; i++) {
    vec2 corner = vec2(float(i & 1), float(i >> 1));
    vec3 h = fract((cell + corner).xyx * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yzx + 33.33);
    float turn = fract((h.x + h.y) * h.z) * ARC_TAU;
    slope[i] = vec2(cos(turn), sin(turn));
    rise[i] = dot(slope[i], f - corner);
  }
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float twist = rise[0] - rise[1] - rise[2] + rise[3];
  vec2 slopes = mix(mix(slope[0], slope[1], u.x), mix(slope[2], slope[3], u.x), u.y);
  return vec3(mix(mix(rise[0], rise[1], u.x), mix(rise[2], rise[3], u.x), u.y),
    slopes + du * (u.yx * twist + vec2(rise[1], rise[2]) - rise[0]));
}

// One octave of hammering, gone before its hills are too small for the screen.
vec3 hammered(vec2 p, float scale, float px) {
  float seen = 1.0 - smoothstep(0.12, 0.42, px * scale);
  return seen > 0.0 ? swell(p * scale) * seen : vec3(0.0);
}

void main() {
  int kind = int(vPart.x + 0.5);
  float loose = vBroken.x;
  // A piece crumbles from ragged holes: dark, with a thin dull glow where it is being eaten.
  float brim = 0.0, charred = 0.0, cover = 1.0;
  if (vBroken.y > 0.0) {
    // On a side the holes go on from the face above and the one below, so no wall is left standing.
    float s = vPart.y * vPart.z;
    vec2 at = vPlane + vWall * min(s, vPart.z - s);
    float px = length(fwidth(at));
    float holds = 0.5 + swell(at * 19.0 + 3.1).x * 0.60 + hammered(at.yx, 53.0, px).x * 0.30 + hammered(at, 140.0, px).x * 0.10;
    float over = holds - mix(-0.12, 1.08, vBroken.y), skim = max(fwidth(holds), 1e-5);
    cover = clamp(over / skim + 0.5, 0.0, 1.0);
    if (cover <= 0.0) discard;
    float begun = smoothstep(0.0, 0.12, vBroken.y);
    // Seen edge-on, a glowing face would draw a ruled line: there it goes without light.
    brim = exp(-max(over, 0.0) / max(0.016, skim)) * begun * (1.0 - smoothstep(0.10, 0.35, skim)) * (1.0 - 0.8 * vBroken.y);
    charred = exp(-max(over, 0.0) / 0.16) * begun;
  }
  // The engraving burns out as its piece lets go; the metal goes on dark.
  float alive = 1.0 - smoothstep(-0.02, 0.16, loose);
  float strain = smoothstep(-0.22, 0.0, loose) * (1.0 - smoothstep(0.02, 0.3, loose));
  // One heat, from the light that held the ring together to the dull red of cooling metal.
  float cooled = smoothstep(0.04, 0.26, loose);
  float hot = smoothstep(-0.22, 0.0, loose) * mix(1.0, 0.52 * (1.0 - smoothstep(0.25, 1.05, loose)), cooled);
  vec3 heat = mix(uAccent, uEmber, cooled) * hot;
  float freed = smoothstep(0.0, 0.16, loose);

  // How fast the distance to the crack and the place on the plate change from pixel to pixel.
  float crackPx = fwidth(vPart.w), platePx = length(fwidth(vPlane)) + fwidth(vPart.y * vPart.z);

  vec3 N = normalize(vNormalW), T = normalize(vTangentW);
  arcBegin(vPlane);
  arcStar = starlit(vWorld);
  float marks = mix(0.5, arcNoise(vec2(arcR * 700.0, arcNoise(vPlane * 7.0) * 4.0)), clamp(1.5 - arcPxR * 500.0, 0.0, 1.0));
  float oxide = arcNoise(vPlane * 11.0) * 0.55 + arcNoise(vPlane * 37.0 + 7.0) * 0.45;
  vec3 color;
  // Dents, for the forged look: slopes of the hills that also vary the polish.
  vec2 dent = vec2(0.0);
  float pits = 0.5;
  if (freed > 0.0) {
    // Each plate is warped as a whole, so one broad light rolls across it; only the grain is fine.
    // Every octave is turned against the last, so no direction repeats.
    vec2 q = vPlane, r = mat2(0.80, 0.60, -0.60, 0.80) * q, s = mat2(0.28, 0.96, -0.96, 0.28) * q;
    vec3 broad = swell(q * 6.0 + 2.3), mid = hammered(r, 31.0, platePx), low = hammered(s, 83.0, platePx);
    vec3 fine = hammered(r + 1.7, 230.0, platePx), dust = hammered(s + 4.1, 610.0, platePx);
    dent = 0.17 * broad.yz + 0.014 * mid.yz + 0.024 * low.yz + 0.055 * fine.yz + 0.050 * dust.yz;
    pits = clamp(0.5 + mid.x * 0.45 + low.x * 0.40 + fine.x * 0.35 + dust.x * 0.25, 0.0, 1.0);
  }
  vec3 dented = normalize(N + T * dent.x + cross(N, T) * dent.y);
  float corroded = smoothstep(0.35, 0.75, oxide * 0.55 + pits * 0.45);

  if (kind <= 1) {
    float edgeIn = arcR - uWidth.x, edgeOut = uWidth.y - arcR;
    if (kind == 0) {
FACE_BANDS
    } else {
BACK_BANDS
    }
    arcLight *= alive;
    arcGilt *= mix(0.30 * mix(1.35, 0.55, corroded), 1.0, alive);
    if (arcProfile.z > 0.0) arcLight += arcGilt * polish(N, T, arcProfile.x / arcProfile.z, arcProfile.y / arcProfile.z) * mix(0.3, 1.0, arcStar);
    // Handled edges are worn back to gold.
    float worn = (1.0 - smoothstep(0.0, 0.010, min(edgeIn, edgeOut))) * smoothstep(0.3, 0.7, oxide);
    float bare = clamp(0.10 * oxide + worn * 0.5, 0.0, 1.0);
    vec3 bent = normalize(N + cross(T, N) * (marks - 0.5) * 0.10 + T * (oxide - 0.5) * 0.05);
    color = plateMetal(bent, T, bare, 0.32 + 0.2 * oxide, marks) * mix(1.08, 0.8, smoothstep(0.25, 0.75, oxide));
    if (freed > 0.0) color = mix(color, forged(dented, clamp(worn * 0.8, 0.0, 1.0), 0.30 + 0.24 * corroded) * mix(1.12, 0.74, corroded) * mix(0.8, 1.2, pits), freed);
    color *= 1.0 - 0.7 * arcBed;
    color += uPrimary * arcGlow * 0.02 * alive;
    color = color * (1.0 - clamp(arcCover, 0.0, 1.0)) + arcLight;
  } else if (kind == 2 || kind == 3) {
    // Machined rim: a polished lip on either side of a graduated band.
    float s = vPart.y * vPart.z, px = max(length(vec2(dFdx(s), dFdy(s))), 1e-6);
    float bare = 0.92 - 0.3 * oxide, cut = 0.0;
    float rough = 0.2 + 0.1 * oxide;
    if (kind == 2) {
      float u = arcA * 720.0, spacing = ARC_TAU * arcR / 720.0;
      float body = arcInside(abs(s - vPart.z * 0.5) - vPart.z * 0.2, px);
      float legible = 1.0 - smoothstep(0.25, 0.5, arcPxT / spacing);
      cut = arcLine((fract(u) - 0.5) * spacing, 0.0011, arcPxT) * body * legible + body * (1.0 - legible) * 0.2;
      bare = 0.14 * oxide;
      rough = 0.36;
    }
    vec3 bent = normalize(N + cross(T, N) * (marks - 0.5) * 0.08);
    color = plateMetal(bent, T, bare * mix(0.35, 1.0, alive), rough, marks);
    if (freed > 0.0) color = mix(color, forged(dented, bare * 0.7, rough + 0.16 * corroded) * mix(1.15, 0.65, corroded) * mix(0.75, 1.25, pits), freed);
    color *= mix(1.0, 0.35, cut);
  } else {
    // Broken metal: a dark, torn core, hot only where it held on to the faces.
    float s = vPart.y * vPart.z, edge = min(s, vPart.z - s);
    vec2 across = vPlane + vWall * s;
    vec3 torn = hammered(across, 44.0, platePx), burr = hammered(across.yx + 5.3, 150.0, platePx);
    vec2 tilt = torn.yz * 0.11 + burr.yz * 0.13 + dent;
    vec3 rugged = normalize(N + T * tilt.x + cross(N, T) * tilt.y);
    color = forged(rugged, 0.0, 0.55) * clamp(0.62 + torn.x * 0.5 + burr.x * 0.5, 0.2, 1.0) * vec3(0.92, 0.66, 0.56);
    // Raw iron: even in full sun it stays below the glow of its own rim.
    color /= 1.0 + dot(color, vec3(0.3, 0.55, 0.15)) * 9.0;
    float line = max(0.0022, platePx * 0.7);
    float rim = 0.0022 / line * exp(-edge / line) + 0.16 * exp(-edge / 0.009);
    float flaw = arcNoise(vPlane * 21.0 + 5.0);
    color += heat * (rim * mix(2.4, mix(0.15, 1.9, smoothstep(0.3, 0.75, flaw)), cooled));
  }
  // Light leaking along the cracks just before they open.
  // A line thinner than a pixel would break into dots, so it is widened to one and dimmed to match.
  if (kind <= 1) {
    float reach = max(1.0 / 420.0, crackPx * 1.5);
    float leak = 3.0 / (420.0 * reach) * exp(-vPart.w / reach);
    float flaw = smoothstep(0.3, 0.75, arcNoise(vPlane * 21.0 + 5.0));
    color += uAccent * strain * 0.35 * mix(1.0, 0.25, freed) * exp(-vPart.w * 60.0) + heat * leak * mix(1.0, 0.34 * flaw, cooled);
  }
  color = color * (1.0 - 0.75 * charred) + uEmber * brim * 0.55;
  // Alpha is coverage: it smooths the edge of a hole across the samples of the pixel.
  gl_FragColor = vec4(min(color, vec3(12.0)), cover);
}

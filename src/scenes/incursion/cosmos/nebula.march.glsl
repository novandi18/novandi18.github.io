// Stage two: the full-resolution march. Reads the coarse grid and adds the fine structure.
// rgb: in-scattered and emitted radiance (linear HDR). a: transmittance toward deep space,
// which the star shader reads so stars dim behind dust.

out vec4 outColor;

uniform sampler3D uShape;
uniform sampler3D uDustLight;
uniform sampler3D uGasLight;
uniform vec3 uGrid;
uniform vec3 uBandNormal;
uniform float uSize;
uniform vec2 uOffset;
uniform float uPass;

const vec3 REDDEN = vec3(0.72, 0.97, 1.24);  // dust absorbs blue first

// Radiation from the main cavity strips dust away and leaves columns pointing back at it.
float pillars(vec3 p, float inside) {
  vec3 v = p - uLight[0].xyz;
  float r = max(length(v), 1e-3);
  float window = smoothstep(0.35, 0.6, r) * (1.0 - smoothstep(1.3, 2.0, r)) * smoothstep(-0.2, 0.3, inside);
  if (window <= 0.0) return 0.0;
  return (vol(v / r * 0.62 + r * 0.05 + 0.4).g - 0.52) * 0.9 * window;
}

// One grid cell covers about nine texels of the finished sky. Linear filtering would cut the clouds'
// outlines into steps of that size, so the shape is read through a cubic B-spline across the face:
// four filtered fetches stand in for its sixteen samples.
vec4 smoothShape(vec3 at) {
  vec2 x = at.xy * uGrid.y - 0.5;
  vec2 i = floor(x), f = x - i;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 g1 = 1.0 - w0 - w1;
  vec2 lo = (i - 0.5 + w1 / (w0 + w1)) / uGrid.y;
  vec2 hi = (i + 1.5 + w3 / g1) / uGrid.y;
  return mix(
    mix(textureLod(uShape, vec3(hi.x, hi.y, at.z), 0.0), textureLod(uShape, vec3(lo.x, hi.y, at.z), 0.0), 1.0 - g1.x),
    mix(textureLod(uShape, vec3(hi.x, lo.y, at.z), 0.0), textureLod(uShape, vec3(lo.x, lo.y, at.z), 0.0), 1.0 - g1.x),
    1.0 - g1.y);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy + uOffset) / uSize * 2.0 - 1.0;
  vec3 dir = cubeDirection(ndc);
  vec2 cell = ndc * (uGrid.x / uGrid.y) * 0.5 + 0.5;

  // Every pass starts in its own fraction of a step, so the passes interleave into one march that
  // is PASSES times finer. Interleaved gradient noise spreads the remainder evenly between
  // neighbouring texels, so what is left averages out under filtering instead of reading as grain.
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float jitter = fract(ign + uPass / float(PASSES));

  vec3 T = vec3(1.0), L = vec3(0.0);
  float s = R_NEAR + jitter * STEP_MAX;
  for (int i = 0; i < MARCH_STEPS; i++) {
    if (s > R_FAR || T.r < 0.015) break;
    vec3 p = dir * s;
    vec4 m0 = regions(p);
    if (envelope(m0) < EMPTY) {
      // Slopes are bounded, so the distance to the nearest envelope is safe to jump.
      vec4 away = (EMPTY - m0) / REGION_SLOPE;
      s += max(min(min(away.x, away.y), min(away.z, away.w)), 0.05);
      continue;
    }

    vec3 at = vec3(cell, (s - R_NEAR) / (R_FAR - R_NEAR));
    vec4 shape = smoothShape(at);
    vec4 onDust = textureLod(uDustLight, at, 0.0);
    vec4 onGas = textureLod(uGasLight, at, 0.0);
    // Neither dust nor light worth integrating here.
    if (shape.w < -0.9 && dot(onGas.rgb, vec3(1.0)) < 0.004) {
      s += STEP_MAX;
      continue;
    }
    vec3 q = p + shape.xyz;
    float base = shape.w;
    vec4 m = regions(p + shape.xyz * 0.8);
    float env = envelope(m);

    vec4 n1 = vol(q * 1.75 + 0.37);
    float dust = 0.0, sheet = 0.0, micro = 0.5;
    float body = sat(env * 0.8 + 0.2) * onDust.a;
    if (base > -0.5 || env > -0.3) {
      // Erode the coarse mass with progressively finer billows; cores stay solid, edges fray.
      vec4 n2 = vol(q * 5.1 + 0.11);
      micro = n2.r;
      float edge = 1.0 - sat(base * 1.1);
      float d = base - edge * ((1.0 - n1.g) * 0.62 + (1.0 - n2.g) * 0.36 + (0.5 - n1.a) * 0.34 + (0.5 - n2.a) * 0.24);
      d += pillars(p, m.x) * edge;
      dust = smoothstep(0.0, 0.13, d);
      dust = dust * (0.3 + 0.7 * dust) * DUST_SIGMA;
      // Loose strands of the same dust, hanging in front of the glow.
      float strand = smoothstep(0.70, 0.92, vol(q * 1.05 + vec3(0.9, 0.2, 0.5)).b + (n2.a - 0.5) * 0.3);
      dust += strand * smoothstep(-0.1, 0.35, env) * 7.0;

      // Thin luminous sheets: level sets of a smooth field, bright where they fold edge-on.
      if (onGas.a * body > 0.0) {
        // The blue region folds into curtains. Its sheets are differently shaped, so both kinds
        // fade out where the regions meet (the mask in onGas.a) instead of switching.
        bool inBlue = m.y > max(m.x, m.z);
        vec3 qs = inBlue ? q * vec3(1.0, 1.7, 0.5) : q;
        float f1 = gnoise(qs * 2.4 + 3.7) + (n1.a - 0.5) * 0.12;
        float f2 = gnoise(qs * 4.6 + 9.1) + (n2.a - 0.5) * 0.12;
        sheet = (exp(-f1 * f1 * 420.0) + 0.55 * exp(-f2 * f2 * 300.0)) * onGas.a * (inBlue ? 2.4 : 1.0);
      }
    }
    float gas = 0.050 * exp(min(env, 0.0) * 2.1) * smoothstep(0.2, 0.75, n1.r) * min(onDust.a + 0.25, 1.0)
              + body * (0.16 * n1.r * n1.r + sheet * (0.14 + 0.7 * micro));

    float ds = mix(STEP_MAX, STEP_MIN, sat(dust + sheet * 2.0 + sat(base * 2.0 + 0.6)));
    vec3 sigma = REDDEN * dust + 1e-4;
    vec3 a = exp(-sigma * ds);
    L += T * (onDust.rgb * dust + onGas.rgb * gas) * (1.0 - a) / sigma;
    T *= a;
    s += ds;
  }

  // Unresolved starlight of the galactic band, seen through whatever dust stands in front.
  float lat = dot(dir, uBandNormal);
  vec3 w = vec3(vol(dir * 0.31 + 0.1).r, vol(dir * 0.31 + 0.4).r, vol(dir * 0.31 + 0.7).r) - 0.5;
  vec3 bq = dir * 0.42 + w * 0.22;
  vec4 b1 = vol(bq + 0.33);
  vec4 b2 = vol(bq * 3.7 + 0.18);
  float cloud = (b1.r - 0.5) * 1.6 + (b2.r - 0.5) * 0.5;
  float fine = (b2.r - 0.5) * 1.2 + (vol(bq * 11.0 + 0.62).a - 0.5) * 1.1;
  float band = exp(-pow(abs(lat + cloud * 0.10) / 0.24, 1.5));
  float rift = (vol(bq * 1.3 + 0.71).r - 0.5) * 1.9 + (b2.g - 0.5) * 0.35 + 0.42 * exp(-lat * lat / 0.006) - 0.10;
  float lane = smoothstep(0.02, 0.40, rift + fine * 0.10) * exp(-lat * lat / 0.09);
  band *= max(0.5 + 1.1 * cloud + 0.35 * fine, 0.0);
  vec3 starlight = mix(vec3(0.0085, 0.0078, 0.0125), vec3(0.012, 0.0095, 0.0105), sat(0.5 + cloud * 1.5));
  L += T * band * starlight * mix(vec3(1.0), vec3(0.20, 0.13, 0.10), lane);

  outColor = vec4(max(L, 0.0), sat(dot(T, vec3(0.333)) * (1.0 - 0.7 * lane))) / float(PASSES);
}

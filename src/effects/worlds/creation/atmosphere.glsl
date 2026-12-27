// Bounded single scattering for a planet of radius 1 centred on the origin. The surface and the
// limb shell share this file, so aerial perspective and the outer glow are one continuous medium.

uniform vec3 uCenter;
uniform vec3 uAirColor;     // Rayleigh scattering per unit length at sea level
uniform float uHaze;        // Mie scattering per unit length at sea level
uniform vec3 uAirAbsorb;    // absorption-only layer: pulls dusk toward rose and violet
uniform float uDuskDepth;   // extra neutral depth along the sun path; narrows the lit crescent
uniform float uAirGain;     // stands in for the multiple scattering a single bounce misses
uniform float uSeamAir;     // how strongly the seam lights the air

const float AIR_TOP = 1.034;
const float AIR_H = 0.0052;
const float HAZE_H = 0.0036;
const float GLOW_ALTITUDE = 0.0135;
const float GLOW_DEPTH = 0.0032;
const int AIR_STEPS = 14;

// Chapman function (Schuler's approximation): optical depth from altitude h along a ray with
// zenith cosine c, in scale heights. Handles rays that dip below the horizon.
float chapman(float X, float h, float c) {
  float k = sqrt(X + h);
  float here = exp(-h);
  if (c >= 0.0) return k / (k * c + 1.0) * here;
  float x0 = sqrt(max(1.0 - c * c, 0.0)) * (X + h);
  return 2.0 * sqrt(x0) * exp(min(X - x0, 40.0)) - k / (1.0 - k * c) * here;
}

vec3 extinction(vec2 depth) { return (uAirColor + uAirAbsorb) * depth.x + uHaze * 1.1 * depth.y; }

// Fraction of sunlight reaching point p (relative to the planet centre).
vec3 sunTransmittance(vec3 p, vec3 L) {
  float r = max(length(p), 1.0);
  float c = dot(p, L) / r;
  float h = r - 1.0;
  float air = chapman(1.0 / AIR_H, h / AIR_H, c) * AIR_H;
  float haze = chapman(1.0 / HAZE_H, h / HAZE_H, c) * HAZE_H;
  vec3 tau = extinction(vec2(air, max(haze, 0.0))) * 0.5 + uDuskDepth * air * vec3(0.82, 1.0, 1.06);
  return exp(-min(tau, vec3(60.0)));
}

vec2 airDensity(float h) {
  float cut = exp(-(AIR_TOP - 1.0) / AIR_H);
  return vec2(max(exp(-h / AIR_H) - cut, 0.0), exp(-h / HAZE_H));
}

// Entry/exit of a sphere; x > y when missed.
vec2 sphere(vec3 ro, vec3 rd, float radius) {
  float b = dot(ro, rd), c = dot(ro, ro) - radius * radius, d = b * b - c;
  if (d < 0.0) return vec2(1.0, -1.0);
  d = sqrt(d);
  return vec2(-b - d, -b + d);
}

// `ground` skews samples toward the end of the ray, where a ray that lands meets dense air.
void scatter(vec3 ro, vec3 rd, float t0, float t1, bool ground, out vec3 light, out vec3 trans) {
  light = vec3(0.0);
  trans = vec3(1.0);
  float span = t1 - t0;
  if (span <= 0.0) return;
  float mu = dot(rd, uSunDir);
  float rayleigh = 0.0596831 * (1.0 + mu * mu);
  const float g = 0.74;
  float mie = 0.0795775 * (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * mu, 1e-3), 1.5);
  vec2 depth = vec2(0.0);
  float previous = 0.0;
  for (int k = 0; k < AIR_STEPS; k++) {
    float x = float(k + 1) / float(AIR_STEPS);
    float edge = ground ? 1.0 - (1.0 - x) * (1.0 - x) : x;
    float dt = (edge - previous) * span;
    vec3 p = ro + rd * (t0 + (previous + edge) * 0.5 * span);
    previous = edge;
    float h = max(length(p) - 1.0, 0.0);
    vec2 rho = airDensity(h);
    vec2 slab = rho * dt;
    // Light scattered out of the ray is partly scattered back in, hence the reduced view loss.
    vec3 seen = exp(-extinction(depth + slab * 0.5) * 0.55);
    depth += slab;
    vec3 sun = sunTransmittance(p, uSunDir) * uSunColor;
    vec3 toSeam;
    vec3 seam = seamIrradiance(p + uCenter, normalize(p), toSeam) * uSeamAir;
    vec3 air = uAirColor * slab.x, haze = vec3(uHaze * slab.y);
    // Recombination glow: just enough to trace the night limb.
    light += seen * air * vec3(0.0030, 0.0034, 0.0050);
    // Pure Rayleigh would strip the red from violet light and leave neon blue, so the seam
    // scatters off its own flatter spectrum and stays arcane.
    vec3 arcane = vec3(0.44, 0.46, 0.60) * air.b * exp(-h / HAZE_H) + haze;
    light += seen * (sun * (air * rayleigh + haze * mie) * uAirGain + seam * arcane * 0.0795775);
  }
  trans = exp(-extinction(depth) * 0.75);

  // Airglow: a thin shell of excited air that traces the night limb. Its column along a ray that
  // passes at height `low` is closed form, because fourteen steps would band on a layer this thin.
  // A ray that lands crosses the shell once, any other ray twice.
  float low = length(ro - rd * min(dot(ro, rd), 0.0)) - 1.0;
  float u = (GLOW_ALTITUDE - low) / GLOW_DEPTH;
  float under = max(u, 0.0), over = min(u, 0.0);
  light += vec3(0.0075, 0.0170, 0.0300) * (ground ? 0.5 : 1.0) * exp(-over * over) / sqrt(1.0 + 0.9 * under);
}

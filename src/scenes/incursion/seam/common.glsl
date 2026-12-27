// Seam space: x across the gap (Creation -> Disruption), y along the seam, z toward the camera.
// The origin is the midpoint of the gap, so both planet centres sit at (-+uPlanetX, 0, 0).
// The ray-marched veils and every ribbon read the same field, so they describe one object.

#ifndef SEAM_COMMON
#define SEAM_COMMON

precision highp sampler3D;

uniform float uTime;
uniform vec3 uSeamMid;
uniform vec3 uSeamN;
uniform vec3 uSeamT;
uniform vec3 uSeamB;
uniform float uSeamHalf;
uniform float uSeamPower;
uniform float uPulse;
uniform float uAperture;
uniform sampler3D uField;
uniform sampler3D uNoise;
uniform float uPlanetX;

// Palette, linear light.
const vec3 SEAM_VIOLET = vec3(0.191, 0.038, 0.807);
const vec3 SEAM_LIGHT = vec3(0.440, 0.255, 1.000); // violet-light, held slightly richer: ACES bleaches it back
const vec3 SEAM_BLUE = vec3(0.053, 0.141, 0.863);
const vec3 SEAM_RED = vec3(0.740, 0.070, 0.190); // fracture red leaned to magenta, or ACES turns it brick

vec3 toSeamDir(vec3 d) { return vec3(dot(d, uSeamN), dot(d, uSeamT), dot(d, uSeamB)); }
vec3 toSeam(vec3 w) { return toSeamDir(w - uSeamMid); }
vec3 toWorld(vec3 p) { return uSeamMid + uSeamN * p.x + uSeamT * p.y + uSeamB * p.z; }

// Coordinate that grows away from the middle on both sides, so scrolling along it makes everything
// travel outward. The linear term breaks the mirror symmetry and keeps detail alive at y = 0.
float outward(float y) { return 1.12 * sqrt(y * y + 0.02) + 0.26 * y; }

// Distance from the mid plane to either planet. Tight at the waist, flaring toward the ends.
float halfGap(float y, float z) {
  float r2 = min(y * y + z * z, 0.92);
  return min(uPlanetX - sqrt(1.0 - r2), 0.62);
}

// rgb: signed heights of the three veils, a: erosion.
vec4 sheetField(float y, float z) {
  return textureLod(uField, vec3(z * 0.46 + y * 0.12 + 0.37, outward(y) * 0.40 - uTime * 0.020, uTime * 0.007 + 0.21), 0.0);
}

// Finer companion sheets, torn off the first three.
vec4 shredField(float y, float z) {
  return textureLod(uField, vec3(z * 0.97 - y * 0.21 + 0.11, outward(y) * 0.71 - uTime * 0.031, uTime * 0.009 + 0.63), 0.0);
}

// x position of the blue, violet and red veils.
vec3 sheetX(vec4 f, float h) { return h * (vec3(-0.20, 0.0, 0.20) + 0.62 * f.rgb); }

vec3 shredX(vec4 f, float h) { return h * (vec3(-0.30, 0.06, 0.27) + 0.50 * f.rgb); }

// Half width of the ragged, eye-shaped tunnel. Zero slope at both tips, so strands part and
// rejoin smoothly instead of kinking around it. It varies with depth as well, so looking through
// it shows several torn mouths behind each other rather than one extruded outline.
float apertureWidth(float y, float z) {
  float q = y / max(uAperture * 1.75, 1e-4);
  if (abs(q) >= 1.0) return 0.0;
  float k = 1.0 - q * q;
  vec4 f = textureLod(uField, vec3(z * 0.55 + 0.2, y * 0.62 - uTime * 0.012, 0.4 + uTime * 0.01), 0.0);
  return 0.60 * uAperture * k * k * (1.0 + 0.16 * f.r + 0.34 * f.a);
}

// Luminous envelope along the seam: concentrated at the closest approach, dissolving at the ends.
float seamEnvelope(float y) {
  float q = y / uSeamHalf;
  float ends = 1.0 - smoothstep(0.45, 1.04, abs(q));
  float waist = exp(-y * y * mix(4.2, 1.7, clamp(uPulse, 0.0, 1.0)));
  return ends * (0.26 + 0.74 * waist);
}

// Gas brightens less than the core when power rises, otherwise ignition turns the rift to fog.
float gasPower() { return 0.74 * pow(max(uSeamPower, 0.01), 0.45) * (1.0 + 0.10 * uPulse); }

// Fades anything about to touch the lens so the fly-through never whites out.
float nearFade(float dist) { return smoothstep(0.04, 0.60, dist); }

// Three uniforms in 0..1 for a numbered lane of one family. Integers only: a sine hash bands.
vec3 dice(float lane, float family) {
  uint n = uint(int(lane) + 4096) * 2654435769u ^ uint(int(family) + 4096) * 3812015801u;
  n ^= n >> 15u; n *= 2246822519u;
  n ^= n >> 13u; n *= 3266489917u;
  n ^= n >> 16u;
  return vec3(n & 1023u, (n >> 10u) & 1023u, (n >> 20u) & 1023u) / 1023.0;
}

// How much gas stands between the lens and Creation's lit limb, `t` away along a seam-space ray. Light
// is only ever added here, so anything this close would paint over the brightest edge in the frame.
float limbClear(vec3 ro, vec3 rd, float t) {
  vec3 o = vec3(-uPlanetX, 0.0, 0.0) - ro;
  float ahead = dot(o, rd);
  float miss = sqrt(max(dot(o, o) - ahead * ahead, 0.0));
  float limb = (1.0 - smoothstep(0.94, 1.20, miss)) * smoothstep(0.0, 0.3, ahead);
  return 1.0 - 0.82 * limb * (1.0 - smoothstep(0.45, 1.20, t));
}

#endif

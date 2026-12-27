// Shreds of the veils left hanging behind the seam. They lie across the camera's way out and wrap
// part of the way around it, so they pass as sweeping curtains; anything parallel to the path would
// read as a speed line.

attribute vec4 aPlace; // angle around the path, distance from it, z, seed
attribute vec4 aForm;  // length, half width, tilt, brightness

varying vec3 vWorld;
varying vec3 vCloth;   // along, across (-1..1), seed
varying float vSpan;
flat varying vec3 vShred; // level, half width, number

uniform float uWake;

// The camera leaves along this world-space line, parallel to z.
const vec2 PATH = vec2(-0.17, 0.03);

vec3 spine(float u) {
  float seed = aPlace.w;
  // Every shred bends by its own amount, a few of them away from the path. Equal curvature would
  // line them up into rings and turn the exit into a tunnel effect.
  float bend = mix(-0.5, 1.0, fract(seed * 9.71));
  float a = aPlace.x + u * cos(aForm.z) * bend / max(aPlace.y, 0.5);
  vec2 radial = vec2(cos(a), sin(a));
  vec2 tangent = vec2(-sin(aPlace.x), cos(aPlace.x)) * u * cos(aForm.z) * (1.0 - abs(bend));
  vec3 p = vec3(PATH + radial * (aPlace.y + u * 0.8 * sin(aForm.z)) + tangent, aPlace.z + u * 0.35);
  vec3 sweep = textureLod(uField, vec3(seed, u * 0.26 - uTime * 0.003, 0.18), 0.0).rgb;
  vec3 fold = textureLod(uField, vec3(seed + 0.37, u * 0.50, 0.52 + uTime * 0.004), 0.0).rgb;
  return p + sweep * vec3(0.28, 0.28, 0.30) + fold * vec3(0.07, 0.07, 0.10);
}

void main() {
  float s = position.x, v = position.y;
  float u = (s - 0.5) * aForm.x, seed = aPlace.w;
  vec3 centre = spine(u);
  // The frame comes from the path, not from the curve, so it can never flip and crease the cloth.
  vec3 first = vec3(0.0, 0.0, 1.0), second = vec3(cos(aPlace.x), sin(aPlace.x), 0.0);
  // The cloth turns about its own length and ruffles, so it shows both broad faces and bright folds.
  vec4 turn = textureLod(uField, vec3(seed * 3.1, u * 0.42 + uTime * 0.003, 0.7), 0.0);
  float angle = seed * 40.0 + turn.r * 1.7 + v * 0.5;
  vec4 ruffle = textureLod(uField, vec3(u * 0.55 + seed, v * 0.16, uTime * 0.006 + seed * 7.0), 0.0);
  float width = aForm.y * (0.65 + 0.5 * turn.g);
  vec3 p = centre + (first * cos(angle) + second * sin(angle)) * v * width
         + (second * cos(angle) - first * sin(angle)) * (ruffle.g * 0.85 + v * v * 0.5) * width;

  vWorld = p;
  vCloth = vec3(u, v, seed);
  vSpan = s;
  vShred = vec3(aForm.w * uWake, aForm.y, float(gl_InstanceID));
  // Nothing to shade while the camera is still in front of the worlds.
  gl_Position = uWake > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}

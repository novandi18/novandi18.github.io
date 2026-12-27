// Two families of long lines. Loops: slow skeins around the whole rift, giving it scale.
// Rim: torn filaments that hold the mouth of the tunnel open.

attribute vec4 aShape; // family (0 loop, 1 rim), seed, phase, brightness
attribute vec4 aSize;  // loop: radius across, radius deep, y centre, turns
                       // rim: spread, depth, arc length, curl toward the interior
attribute float aGroup; // seed shared by the lines of one skein

varying float vAcross;
varying vec3 vColor;

uniform float uThreadGain;
uniform float uRimGain;

const float EXTENT = 4.6;
const float TAU = 6.2831853;

vec3 loopPoint(float s) {
  float seed = aShape.y;
  vec3 bend = textureLod(uField, vec3(seed, s * 0.45 - uTime * 0.007, seed * 3.1), 0.0).rgb;
  // Hairlines of one skein drift apart and gather again; a constant spacing looks like cable.
  vec3 loose = textureLod(uField, vec3(aShape.w * 5.0, s * 0.7 - uTime * 0.009, seed), 0.0).rgb;
  float a = aShape.z + aSize.w * TAU * s + uTime * 0.045;
  float z = sin(a) * aSize.y;
  // Tilted out of the view plane, or the camera would see every loop edge-on.
  float y = aSize.z + (s - 0.5) * 0.7 + z * (seed - 0.5) * 2.2;
  // Threads the gap: hugs the limbs as it passes between the worlds, swings wide in front.
  float limit = 0.90 * halfGap(y, z);
  float x = cos(a) * aSize.x * limit / sqrt(aSize.x * aSize.x + limit * limit) * 1.25;
  return vec3(x, y, z) + bend * vec3(0.04, 0.16, 0.08) + loose * 0.022;
}

vec3 rimPoint(float s) {
  vec3 shared = textureLod(uField, vec3(aGroup, s * aSize.z * 0.9 - uTime * 0.010, 0.33), 0.0).rgb;
  vec3 own = textureLod(uField, vec3(aShape.y, s * aSize.z * 1.7 - uTime * 0.016, 0.77), 0.0).rgb;
  vec3 jag = textureLod(uNoise, vec3(aShape.y, s * aSize.z * 0.9 - uTime * 0.012, aGroup), 0.0).rba - 0.5;
  float a = aShape.z + aSize.z * TAU * (s - 0.5) + uTime * 0.02;
  float c = cos(a), q = 0.96 * sin(a);
  float y = uAperture * (1.75 * q + 0.24 * shared.g + 0.20 * own.g + 0.22 * jag.y);
  float z = aSize.y + 0.12 * shared.b + 0.05 * own.b;
  // Tips of a filament come loose and curl into the opening, but never far from the gas they were
  // torn off: a hair crossing the dark interior on its own is a wire.
  float loose = s * s * s * aSize.w;
  float width = apertureWidth(y, z) * max(1.0 + aSize.x + 0.30 * shared.r + 0.30 * own.r + 0.45 * jag.x - loose, 0.90);
  float x = clamp(c * 4.0, -1.0, 1.0) * width + uAperture * 0.10 * own.r;
  return vec3(x, y, z);
}

vec3 linePoint(float s) {
  vec3 p;
  if (aShape.x < 0.5) p = loopPoint(s); else p = rimPoint(s);
  return toWorld(p);
}

void main() {
  float s = position.x;
  vec3 world = linePoint(s);
  vec3 tangent = linePoint(s + 0.003) - world;
  float across = dot(world - uSeamMid, uSeamN);
  float travel = textureLod(uNoise, vec3(aShape.y, s * 0.55 - uTime * 0.018, aShape.y * 2.3), 0.0).b;
  float surge = travel * travel * travel * travel;
  vec3 side = across < 0.0 ? SEAM_BLUE * 1.2 : SEAM_RED;
  vec3 color;
  float level, sigma, ends;
  if (aShape.x < 0.5) {
    ends = smoothstep(0.0, 0.18, s) * smoothstep(0.0, 0.30, 1.0 - s);
    color = mix(vec3(0.42, 0.24, 1.0), vec3(0.70, 0.42, 0.13), smoothstep(0.55, 0.95, travel) * 0.6);
    // Only a drifting stretch of each loop is lit: a fully drawn helix reads as wire.
    float lit = textureLod(uField, vec3(aShape.y * 3.0, s * 0.30 - uTime * 0.010, 0.7), 0.0).r;
    level = uThreadGain * smoothstep(0.02, 0.60, lit) * (0.12 + 1.5 * surge) * (0.5 + 0.5 * uSeamPower);
    level *= 1.0 - smoothstep(0.01, 0.12, uAperture); // keep the tunnel clear
    sigma = 0.0006;
  } else {
    ends = smoothstep(0.0, 0.25, s) * smoothstep(0.0, 0.35, 1.0 - s);
    // Torn: a skein is alight only in patches its lines share.
    float torn = textureLod(uField, vec3(aGroup * 3.0, s * aSize.z * 1.3 - uTime * 0.014, 0.84), 0.0).r;
    // The near mouth burns, the far one is all but out: seen through the opening, its lines
    // would cross the dark interior like wires.
    float near = smoothstep(-0.12, 0.40, aSize.y);
    near *= near;
    // Short embers rather than one lit length, so no hair can be followed from end to end.
    float ember = textureLod(uField, vec3(aShape.y * 7.0, s * aSize.z * 4.0 - uTime * 0.02, 0.21), 0.0).g;
    color = mix(mix(SEAM_VIOLET, side, 0.55), SEAM_LIGHT, 0.25 + 0.55 * near * travel);
    level = uRimGain * smoothstep(0.03, 0.16, uAperture) * near * (0.04 + 3.2 * surge)
      * smoothstep(-0.30, 0.45, torn) * smoothstep(-0.35, 0.40, ember);
    // Gone before the lens passes between them, where they would stretch into loose wires.
    level *= 1.0 - smoothstep(0.355, 0.396, uAperture);
    sigma = 0.0009;
  }
  float gain;
  gl_Position = ribbonPosition(world, tangent, position.y, EXTENT, sigma, 0.60, 1.3, gain);
  vAcross = position.y * EXTENT;
  vColor = color * level * gain * ends * aShape.w * nearFade(distance(cameraPosition, world) * 0.8);
}

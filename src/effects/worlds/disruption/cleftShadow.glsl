// Shadows cast by the fissure's light. As with the seam, every ray leaves the arc at right angles to
// it, so unrolling the world around the arc gives a map that matches the lighting exactly: angle
// around the arc (0 straight up), distance along it, distance from it.

const float SHADOW_ANGLE = 3.1416;
const float SHADOW_ARC = 2.0;     // half length in radians
const float SHADOW_REACH = 2.0;

vec3 unrollSeam(vec3 world) {
  vec3 d = world - (uSeamMid - uSeamB * CLEFT_LIGHT);
  float across = dot(d, uSeamN), along = dot(d, uSeamT), up = dot(d, uSeamB);
  float lift = length(vec2(along, up)) - CLEFT_LIGHT;
  return vec3(
    atan(across, lift) / SHADOW_ANGLE,
    atan(along, up) / SHADOW_ARC,
    length(vec2(across, lift)) / SHADOW_REACH) * vec3(0.5, 0.5, 1.0) + vec3(0.5, 0.5, 0.0);
}

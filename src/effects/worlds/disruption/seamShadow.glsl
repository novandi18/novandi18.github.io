// Shadows cast by the seam. The light rig treats the seam as a line lit from its nearest point, so
// every ray leaves the line at right angles to it. Unrolling the world around that line gives a
// shadow map that matches the lighting exactly: angle across, height along the seam, distance deep.

const float SHADOW_ANGLE = 1.5;   // half width in radians
const float SHADOW_HEIGHT = 1.4;  // half height in world units
const float SHADOW_REACH = 2.6;   // farthest distance from the seam

vec3 unrollSeam(vec3 world) {
  vec3 d = world - uSeamMid;
  float across = dot(d, uSeamN), depth = dot(d, uSeamB);
  return vec3(
    atan(depth, across) / SHADOW_ANGLE,
    dot(d, uSeamT) / SHADOW_HEIGHT,
    length(vec2(across, depth)) / SHADOW_REACH) * vec3(0.5, 0.5, 1.0) + vec3(0.5, 0.5, 0.0);
}

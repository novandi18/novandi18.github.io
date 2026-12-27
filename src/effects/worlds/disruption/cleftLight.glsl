// The fissure as a light. Same uniforms as the seam's rig (lighting.glsl), read as an arc that
// follows the curve of the ground: uSeamMid is its middle, uSeamB points away from the planet there,
// uSeamT runs along it and uSeamHalf is its half length, all in planet radii.

const float ARC_RADIUS = CLEFT_LIGHT;

vec3 arcFrame(vec3 worldPos) {
  vec3 d = worldPos - (uSeamMid - uSeamB * ARC_RADIUS);
  return vec3(dot(d, uSeamN), dot(d, uSeamT), dot(d, uSeamB));
}

// The narrower the fissure, the less of its light gets out.
float arcStrength(vec3 onArc) {
  return mix(0.12, 1.0, smoothstep(-0.25, 0.75, dot(onArc - uSeamMid, uSeamB) / ARC_RADIUS + 1.0));
}

vec3 seamPoint(vec3 worldPos) {
  vec3 d = arcFrame(worldPos);
  float at = clamp(atan(d.y, d.z), -uSeamHalf, uSeamHalf);
  return uSeamMid + (uSeamT * sin(at) + uSeamB * (cos(at) - 1.0)) * ARC_RADIUS;
}

vec3 seamIrradiance(vec3 worldPos, vec3 N, out vec3 L) {
  vec3 source = seamPoint(worldPos);
  vec3 d = source - worldPos;
  float dist = max(length(d), 1e-3);
  L = d / dist;
  float wrap = clamp((dot(N, L) + 0.12) / 1.12, 0.0, 1.0);
  return uSeamColor * uSeamPower * arcStrength(source) * wrap / (dist * (dist + 0.35));
}

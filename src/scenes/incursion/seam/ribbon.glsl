// Camera-facing ribbon. Works in view space so it survives points passing behind the lens.
// Thin ribbons are widened to a minimum pixel width and dimmed by the same ratio, which keeps
// their energy constant and stops sub-pixel lines from breaking up or crawling. The maximum keeps
// filaments hair-thin during the fly-through, where true perspective would make them neon tubes.

uniform vec2 uResolution;

vec4 ribbonPosition(vec3 world, vec3 tangent, float side, float extent, float sigma, float minPixels, float maxPixels, out float gain) {
  vec4 v = viewMatrix * vec4(world, 1.0);
  vec3 vt = mat3(viewMatrix) * tangent;
  vec3 across = cross(vt, v.xyz);
  across /= max(length(across), 1e-6);
  float pixel = max(-v.z, 1e-3) * 2.0 / (projectionMatrix[1][1] * uResolution.y);
  float used = clamp(sigma, minPixels * pixel, maxPixels * pixel);
  gain = min(sigma / used, 1.0);
  v.xyz += across * side * used * extent;
  return projectionMatrix * v;
}

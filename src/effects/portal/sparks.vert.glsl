attribute vec4 aSeed;
uniform float uSeconds;
uniform float uOpen;
uniform float uPixels;     // height of the frame in pixels over twice the tangent of half its angle
varying float vGlow;
varying float vWarm;
void main() {
  float life = 7.0 + 8.0 * aSeed.y;
  float age = fract(uSeconds / life + aSeed.x);
  // They leave the rim along it and are carried up and inward.
  float turn = (aSeed.z + age * (0.10 + 0.12 * aSeed.w)) * 6.28318;
  float r = 0.985 + (aSeed.w - 0.62) * 0.55 * age + 0.03 * sin(age * 9.0 + aSeed.x * 40.0);
  vec3 at = vec3(cos(turn) * r, sin(turn) * r + 0.20 * age * age, (aSeed.y - 0.35) * 0.75 * age);
  vec4 view = modelViewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * view;
  float size = (0.0034 + 0.0075 * aSeed.w * aSeed.w) * uPixels / max(-view.z, 0.1);
  gl_PointSize = clamp(size, 1.5, 26.0);
  vGlow = smoothstep(0.0, 0.10, age) * (1.0 - smoothstep(0.45, 1.0, age)) * uOpen * min(size / 1.5, 1.0);
  vWarm = 1.0 - age * 0.85;
}

// The few objects worth looking at: hero stars, distant galaxies and the sun. Camera-facing
// quads instead of points, because a point sprite vanishes when its centre leaves the frame.

attribute vec3 aCenter;
attribute vec3 aColor;
attribute vec4 aJewel;  // kind (0 star, 1 galaxy, 2 sun), half size in px at 1440p, flux, seed

uniform samplerCube uSky;
uniform vec2 uResolution;
uniform float uTwinkleTime;
uniform vec3 uMoodTint;
uniform float uMoodExposure;

varying vec2 vPx;
varying vec3 vColor;
varying vec3 vShape;  // kind, half size in px, seed

void main() {
  float px = clamp(uResolution.y / 1440.0, 0.7, 2.5);
  float half_ = aJewel.y * px;
  // The sun is a direction, not a place: it must stay on the axis that lights the worlds.
  vec3 center = aJewel.x > 1.5 ? cameraPosition + aCenter : aCenter;
  vec4 clip = projectionMatrix * viewMatrix * vec4(center, 1.0);
  vPx = position.xy * half_;
  clip.xy += position.xy * half_ * 2.0 / max(uResolution, vec2(1.0)) * clip.w;
  gl_Position = clip;

  float dust = textureLod(uSky, center - cameraPosition, 0.0).a;
  float breathe = aJewel.x < 0.5 ? 1.0 + 0.07 * sin(uTwinkleTime * (0.5 + aJewel.w) + aJewel.w * 40.0) : 1.0;
  float gain = aJewel.x > 1.5 ? 1.0 : mix(0.35, 1.0, dust);
  vColor = aColor * mix(vec3(1.0), uMoodTint, 0.5) * aJewel.z * breathe * gain * sqrt(max(uMoodExposure, 0.0));
  vShape = vec3(aJewel.x, half_, aJewel.w);
}

// One point per star. The disc is integrated over the pixel in the fragment shader, so a star
// keeps constant energy at any sub-pixel position and never shimmers while the camera moves.

attribute vec3 aColor;
attribute vec4 aStar;  // flux, twinkle amplitude, twinkle phase, share of dust in front (0..1)

uniform samplerCube uSky;
uniform vec2 uResolution;
uniform float uTwinkleTime;
uniform vec3 uMoodTint;
uniform float uMoodExposure;

varying vec3 vColor;
varying float vSize;
varying float vSigma;
varying float vHalo;

void main() {
  vec4 view = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * view;

  float dust = textureLod(uSky, position - cameraPosition, 0.0).a;
  float flux = aStar.x * mix(1.0, dust * dust * dust, aStar.w);
  float w = aStar.z;
  flux *= 1.0 + aStar.y * sin(uTwinkleTime * (0.7 + fract(w * 7.13) * 1.9) + w * 6.2831)
                        * sin(uTwinkleTime * (0.31 + fract(w * 3.71) * 0.8) + w * 17.0);
  flux *= sqrt(max(uMoodExposure, 0.0));

  float px = clamp(uResolution.y / 1440.0, 0.7, 2.5);
  vSigma = 0.52 * px;
  // Only genuinely bright stars earn a halo; its reach grows with the logarithm of flux.
  vHalo = smoothstep(0.5, 3.0, flux);
  vSize = 2.0 * ceil(3.2 * vSigma + 0.5) + vHalo * px * (8.0 + 5.0 * log2(1.0 + flux));
  gl_PointSize = vSize;
  vColor = aColor * mix(vec3(1.0), uMoodTint, 0.5) * flux;
  // Below visibility: discard the primitive rather than shading it.
  if (flux < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}

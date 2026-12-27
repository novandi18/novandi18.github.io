precision highp sampler3D;

uniform samplerCube uSky;
uniform sampler3D uNoise;
uniform float uDriftTime;
uniform vec3 uMoodTint;
uniform float uMoodExposure;
varying vec3 vDir;

void main() {
  vec3 dir = normalize(vDir);
  vec4 sky = texture(uSky, dir);

  // The bake is magnified about 1.8x on a 1440p frame. Fine gas, drifting too slowly to be
  // noticed as motion, restores detail at the scale of a pixel and keeps the clouds alive.
  float t = uDriftTime * 0.00035;
  float fine = texture(uNoise, dir * 2.3 + vec3(t, -t * 0.6, t * 0.4)).a;
  float finer = texture(uNoise, dir * 6.1 - vec3(t * 1.7, t, -t)).a;
  float grain = (fine - 0.5) * 0.30 + (finer - 0.5) * 0.24;
  vec3 color = sky.rgb * (1.0 + grain) * uMoodTint * uMoodExposure;

  // Deep space is never pure black: this floor lands on the page's void colour (#050509).
  color += vec3(0.0070, 0.0070, 0.0104);
  gl_FragColor = vec4(color, 1.0);
}

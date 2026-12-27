precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uTone[LAYERS];
uniform float uShown[LAYERS];
uniform float uSeconds;

varying vec2 vAt;
varying vec3 vStar;
varying float vSmall;

void main() {
  float r = length(vAt), light = vStar.x;
  float edge = 1.0 - smoothstep(9.0, 14.0, r);
  if (edge <= 0.0) discard;
  int layer = int(vStar.y + 0.5);
  vec3 hue = uTone[layer] / max(max(uTone[layer].r, uTone[layer].g), uTone[layer].b);
  vec2 way = r > 1e-4 ? vAt / r : vec2(1.0, 0.0);
  float lick = texture(uNoise, vec3(way * 0.31, vStar.z + uSeconds * 0.03 - r * 0.02)).r;
  float body = exp(-pow(max(r - 0.35, 0.0) * mix(2.6, 1.2, smoothstep(0.35, 0.65, lick)), 1.3));
  float corona = 0.055 / (1.0 + r * r * 0.22);
  vec2 ray = abs(vAt);
  float flare = exp(-ray.y * 5.0) * exp(-ray.x * 0.36) + exp(-ray.x * 5.0) * exp(-ray.y * 0.42);
  float breathe = 1.0 + 0.08 * sin(uSeconds * (0.7 + vStar.z) + vStar.z * 40.0);
  vec3 color = mix(hue, vec3(1.0), 0.6 * exp(-r * r * 1.4)) * body * mix(0.7, 2.6, light) + hue * (corona + flare * 0.11) * mix(0.5, 1.7, light);
  gl_FragColor = vec4(color * edge * breathe * uShown[layer] * mix(0.55, 1.0, vSmall), 0.0);
}

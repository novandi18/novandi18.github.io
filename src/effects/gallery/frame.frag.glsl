// Old gilding under a neutral lamp, with the sky mirrored in it.
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform samplerCube uSkyLight;
uniform vec3 uGilt;
uniform vec3 uStar;
uniform vec3 uStarColor;
uniform vec3 uLamp;        // direction to the lamp over the picture
uniform float uLit;
uniform float uSeed;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vAt;
varying vec2 vOut;

float glint(vec3 N, vec3 V, vec3 L, float a) {
  vec3 H = normalize(V + L);
  float nh = clamp(dot(N, H), 0.0, 1.0), q = nh * nh * (a * a - 1.0) + 1.0;
  float lobe = a * a / (3.14159 * q * q) * 0.25;
  return clamp(dot(N, L), 0.0, 1.0) * lobe / (1.0 + lobe * 0.5);
}

void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vNormalW);
  vec3 cell = vec3(vAt.x * 0.045 + uSeed, vAt.y * 0.32, uSeed * 0.7);
  float worn = texture(uNoise, cell).r * 0.6 + texture(uNoise, cell * vec3(4.0, 1.7, 1.0)).a * 0.4;
  float px = fwidth(vAt.x), py = max(fwidth(vAt.y), 1e-4);
  // A row of small beads runs along the inner lip.
  float bead = abs(fract(vAt.x * 0.9) - 0.5) * 2.0, row = 1.0 - smoothstep(0.10, 0.10 + py, abs(vAt.y - 0.30));
  float beads = mix(smoothstep(0.75, 0.35, bead), 0.5, smoothstep(0.25, 0.6, px * 0.9)) * row;
  float groove = 1.0 - smoothstep(0.018, 0.018 + py, abs(vAt.y - 0.56));
  float rough = mix(0.42, 0.24, worn);
  vec3 f0 = uGilt * mix(0.55, 1.0, worn);
  vec3 R = reflect(-V, N);
  vec3 color = textureLod(uSkyLight, R, 2.6).rgb * f0 * 2.6;
  color += uStarColor * f0 * glint(N, V, uStar, rough) * 0.8;
  float lamp = uLit * (0.35 + 0.65 * clamp(dot(N, uLamp), 0.0, 1.0));
  color += vec3(1.0, 0.98, 0.95) * f0 * (glint(N, V, uLamp, rough + 0.12) * 1.1 + 0.055 * lamp) * uLit;
  // The slope next to the picture catches what the picture throws back.
  color += f0 * 0.30 * uLit * (1.0 - smoothstep(0.0, 0.30, vAt.y));
  color *= mix(1.0, 0.45, groove) * (1.0 + 0.8 * beads) * mix(0.72, 1.12, worn);
  gl_FragColor = vec4(min(color, vec3(1.6)), 1.0);
}

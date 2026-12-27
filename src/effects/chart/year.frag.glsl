uniform vec3 uGold;
uniform float uYears;
uniform float uThinned;
uniform float uEdge;
varying float vSide;
varying float vAngle;
varying float vHeight;
varying float vDepth;
varying float vScreen;
varying float vYear;

void main() {
  float line = exp(-vSide * vSide * 1.9);
  // Twelve months to the circle, and a finer division between them.
  float month = vAngle / 6.2831853 * 12.0, part = month * 8.0;
  float skim = max(fwidth(month), 1e-5);
  float major = 1.0 - smoothstep(0.0, skim * 1.4, abs(fract(month + 0.5) - 0.5)), minor = 1.0 - smoothstep(0.0, skim * 8.0 * 1.2, abs(fract(part + 0.5) - 0.5));
  minor *= 1.0 - smoothstep(0.12, 0.35, skim * 8.0);
  float ticks = step(0.0, vSide) * (major * (1.0 - smoothstep(5.0, 6.0, vSide)) + 0.5 * minor * (1.0 - smoothstep(2.6, 3.4, vSide)));
  float near = exp(-vHeight * vHeight * 0.55), far = 1.0 / (1.0 + max(vDepth - 2.0, 0.0) * 0.35);
  float kept = mix(1.0, step(mod(vYear + 0.5, 3.0), 1.0), uThinned) * smoothstep(uEdge, uEdge + 0.32, vScreen);
  gl_FragColor = vec4(uGold * (line + ticks) * uYears * kept * mix(0.035, 0.15, near) * far, 0.0);
}

varying float vAcross;
varying float vGain;
varying vec3 vColor;
varying float vHot;

void main() {
  float d2 = vAcross * vAcross;
  // The window reaches zero exactly at the ribbon edge, so no quad outline is ever visible.
  float window = clamp(1.0 - d2 / 21.16, 0.0, 1.0);
  float core = exp(-d2 * 0.5);
  float halo = 0.09 * window * window / (1.0 + d2 * 0.7);
  // Only genuinely hot light bleaches; whitening dim strands would turn them grey.
  vec3 c = mix(vColor, vec3(0.92, 0.88, 1.0), vHot * core * 0.32 * clamp(vGain * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(c * (core * window + halo) * vGain, 0.0);
}

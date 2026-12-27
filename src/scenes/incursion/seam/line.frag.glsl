varying float vAcross;
varying vec3 vColor;

void main() {
  float d2 = vAcross * vAcross;
  // The window reaches zero exactly at the ribbon edge (4.6 sigma), so no quad outline shows.
  float window = clamp(1.0 - d2 / 21.16, 0.0, 1.0);
  float profile = exp(-d2 * 0.5) * window + 0.08 * window * window / (1.0 + d2 * 0.7);
  gl_FragColor = vec4(vColor * profile, 0.0);
}

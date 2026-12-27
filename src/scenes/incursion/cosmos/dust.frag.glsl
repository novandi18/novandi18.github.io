varying vec2 vCorner;
varying vec3 vLight;
varying float vBlur;

void main() {
  float r2 = dot(vCorner, vCorner);
  float sharp = exp(-r2 * 4.84);
  // Defocused motes have no edge at all: a flat disc reads as dirt on the lens.
  float soft = 1.0 - min(r2, 1.0);
  soft *= soft * soft;
  gl_FragColor = vec4(vLight * mix(sharp, soft, vBlur) * (1.0 - smoothstep(0.8, 1.0, r2)), 0.0);
}

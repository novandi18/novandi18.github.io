uniform vec3 uTone[LAYERS];       // one colour per layer
uniform float uShown[LAYERS];     // how present each layer is
uniform vec3 uTravelled;     // colour of the way already read
uniform float uReached[LAYERS];   // how many links of each layer have been read
uniform float uSeconds;
uniform float uGain;

varying float vSide;
varying float vAlong;
varying float vLength;
varying float vClear;
varying float vStrand;
varying float vDepth;
varying vec2 vOrder;

void main() {
  int layer = int(vOrder.x + 0.5);
  float open_ = smoothstep(0.0, 0.05, vClear);
  if (open_ <= 0.0) discard;
  float read = clamp(uReached[layer] - vOrder.y, 0.0, 1.0);
  float behind = smoothstep(read + 0.01, read - 0.01, vAlong) * step(0.001, read);
  float tip = exp(-abs(read - vAlong) * vLength * 14.0) * step(0.001, read) * step(read, 0.999);
  // Light runs from the past to the present: along each link from its older end to its newer one.
  float run = fract((1.0 - vAlong) * vLength * 0.55 - uSeconds * 0.06 + vOrder.y * 0.37 + vStrand * 0.21);
  float pulse = pow(run, 14.0);
  float line = exp(-vSide * vSide * 1.6), glow = exp(-vSide * vSide * 0.09) * 0.05 * step(vStrand, 0.5);
  float strand = vStrand < 0.5 ? 1.0 : 0.42;
  vec3 tone = mix(uTone[layer], uTravelled, behind);
  float power = mix(0.16, 0.62, behind) + pulse * mix(0.35, 0.9, behind) + tip * 1.6;
  float far = 1.0 / (1.0 + max(vDepth - 2.2, 0.0) * 0.16);
  gl_FragColor = vec4(tone * (line + glow) * strand * power * uShown[layer] * open_ * far * uGain, 0.0);
}

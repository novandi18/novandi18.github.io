varying vec3 vColor;
varying float vSize;
varying float vSigma;
varying float vHalo;

// tanh is within 2% of erf here and far cheaper.
vec2 erfApprox(vec2 x) { return tanh(x * 1.202); }

void main() {
  vec2 d = (gl_PointCoord - 0.5) * vSize;
  float k = 0.70710678 / vSigma;
  vec2 g = 0.5 * (erfApprox((d + 0.5) * k) - erfApprox((d - 0.5) * k));
  float disc = g.x * g.y;
  float r2 = dot(d, d);
  float halo = vHalo * 0.010 / pow(1.0 + r2 * 0.32, 1.25);
  halo *= 1.0 - smoothstep(0.30, 0.5, sqrt(r2) / vSize);
  gl_FragColor = vec4(vColor * (disc + halo), 0.0);
}

precision highp float;
varying float vGlow;
varying float vWarm;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  float spot = exp(-d * 5.0) * (1.0 - smoothstep(0.7, 1.0, d));
  vec3 hue = mix(vec3(0.42, 0.24, 1.0), vec3(1.0, 0.58, 0.20), vWarm);
  gl_FragColor = vec4(hue * spot * vGlow * 1.5, 0.0);
}

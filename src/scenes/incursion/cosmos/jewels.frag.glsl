uniform vec2 uResolution;
varying vec2 vPx;
varying vec3 vColor;
varying vec3 vShape;

float spike(vec2 p, float reach, float width) {
  // Thin line, antialiased by its own Gaussian width, fading smoothly to nothing at the tip.
  float along = clamp(1.0 - abs(p.x) / reach, 0.0, 1.0);
  return exp(-p.y * p.y / (2.0 * width * width)) * along * along * along / (1.0 + abs(p.x) * 0.10);
}

void main() {
  float px = clamp(uResolution.y / 1440.0, 0.7, 2.5);
  float kind = vShape.x, half_ = vShape.y, seed = vShape.z;
  float r = length(vPx);
  float edge = 1.0 - smoothstep(0.72, 1.0, r / half_);
  vec3 color = vColor;
  float v = 0.0;

  if (kind < 0.5) {
    float s = 0.72 * px;
    v = exp(-r * r / (2.0 * s * s)) * 0.42;
    v += 0.012 / pow(1.0 + r * r / (3.4 * px * px), 1.3);
    float cross_ = spike(vPx, half_, 0.55 * px) + 0.8 * spike(vPx.yx, half_, 0.55 * px);
    v += cross_ * 0.035;
  } else if (kind < 1.5) {
    // Inclined exponential disc with a warm bulge, faint spiral arms and an edge-on dust lane.
    float a = seed * 6.2831, c = cos(a), s = sin(a);
    vec2 q = vec2(c * vPx.x + s * vPx.y, -s * vPx.x + c * vPx.y) / half_;
    float incline = mix(0.16, 0.85, fract(seed * 13.7));
    q.y /= incline;
    float e = length(q);
    float arms = 0.5 + 0.5 * cos(2.0 * atan(q.y, q.x + 1e-5) - 7.0 * log(e + 0.08) + seed * 20.0);
    float disc = exp(-e * 5.2) * mix(1.0, 0.45 + 1.1 * arms, smoothstep(0.10, 0.35, e));
    float bulge = exp(-e * e * 95.0) * 0.9;
    float k = (q.y - 0.10) * 5.5;
    float lane = incline < 0.35 ? 1.0 - 0.55 * exp(-k * k) * smoothstep(0.03, 0.12, e) : 1.0;
    color = mix(vColor, vColor * vec3(1.25, 1.0, 0.72), clamp(bulge * 1.4, 0.0, 1.0));
    v = (disc * 0.5 + bulge) * lane;
  } else {
    // The sun: a tiny disc far above the bloom threshold, a corona that falls off within a few
    // pixels, and four hair-thin spikes. Bloom supplies the glow; painting one here turns to fog.
    float n = r / px;
    float corona = 1.0 / (1.0 + n * n / 14.0);
    v = 1.0 - smoothstep(1.9, 3.1, n);
    v += 0.12 * corona * corona + 0.0009 / (1.0 + n * n / 900.0);
    v += (spike(vPx, half_, 0.55 * px) + 0.8 * spike(vPx.yx, half_ * 0.72, 0.55 * px)) * 0.05;
    // The glow cools outward, as the atmosphere of a lens would scatter it.
    color *= mix(vec3(1.0), vec3(0.62, 0.78, 1.25), smoothstep(4.0, 60.0, n));
    edge = 1.0 - smoothstep(0.35, 1.0, r / half_);
  }
  gl_FragColor = vec4(color * v * edge, 0.0);
}

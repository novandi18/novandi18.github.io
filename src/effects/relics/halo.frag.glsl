precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec4 uShape;
uniform vec3 uGlow;
uniform float uLit;
uniform float uSeconds;
uniform float uStarred;

varying vec2 vAt;
varying vec2 vAxis;
varying float vNear;

void main() {
  float run = dot(vAxis, vAxis);
  vec2 off = vAt - vAxis * (run > 1e-6 ? clamp(dot(vAt, vAxis) / run, -1.0, 1.0) : 0.0);
  float d = abs(length(off) - uShape.y);
  // Two slow layers of dust, so that the light has something to catch on.
  float dust = texture(uNoise, vec3(vAt * 0.31, uShape.w * 0.13)).r * 0.6 + texture(uNoise, vec3(vAt * 0.83, uShape.w * 0.29)).g * 0.4;
  float fall = 1.0 / (1.0 + d * d / (uShape.z * uShape.z * 1.6));
  float rim = 1.0 - smoothstep(0.45, 1.0, length(vAt) / uShape.x);
  vec3 color = uGlow * fall * rim * rim * mix(0.25, 1.35, smoothstep(0.32, 0.68, dust));
  if (uStarred > 0.0) {
    // A small star: a hot body whose edge licks outward, and light too strong for the lens.
    float turn = d > 1e-4 ? atan(vAt.y, vAt.x) : 0.0, r = d / uShape.z;
    vec2 round_ = vec2(cos(turn), sin(turn));
    float lick = texture(uNoise, vec3(round_ * 0.33, uSeconds * 0.035 - r * 0.10)).r;
    float body = exp(-pow(max(r - 0.42, 0.0) * mix(3.4, 1.7, smoothstep(0.35, 0.65, lick)), 1.35));
    vec2 ray = abs(vAt) / uShape.z;
    float flare = exp(-ray.y * 13.0) * exp(-ray.x * 0.62) + 0.6 * exp(-ray.x * 13.0) * exp(-ray.y * 0.80);
    vec3 hue = uGlow / max(max(uGlow.r, uGlow.g), uGlow.b);
    color += uStarred * (mix(hue, vec3(1.0), 0.55 * exp(-r * r * 2.2)) * body + hue * flare * 0.22);
  }
  gl_FragColor = vec4(color * uLit * vNear, 0.0);
}

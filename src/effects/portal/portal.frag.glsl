// The opening in the ring. It clears from the middle outward; around it runs slow fire, gold where it
// burns on the metal, violet where it thins. Behind lies another place, seen as through a window.
precision highp float;
precision highp sampler3D;
uniform sampler2D uSight;
uniform sampler3D uNoise;
uniform mat4 uFromWorld;
uniform float uOpen;
uniform float uSeconds;
uniform float uBehind;    // how far behind the ring the view lies, in radii
uniform float uSpan;      // half its size there
varying vec2 vAt;
varying vec3 vWorld;

// Noise that runs around the ring without a seam: long along it, fine across it.
float current(float angle, float across, float speed, float grain, float seed) {
  vec2 around = vec2(cos(angle), sin(angle)) * grain;
  return texture(uNoise, vec3(around, across + seed) + vec3(0.0, 0.0, uSeconds * speed)).r;
}

void main() {
  float r = length(vAt), angle = atan(vAt.y, vAt.x);
  vec2 out_ = vAt / max(r, 1e-4);
  // Everything turns, faster toward the middle, and is bent by a slower field of its own.
  float drift = uSeconds * 0.045;
  float bend = texture(uNoise, vec3(vAt * 0.42, uSeconds * 0.012)).r - 0.5;
  float swirl = angle + drift + (1.0 - r) * 1.5 + bend * 1.6;
  float slow = current(swirl, r * 0.55 + bend * 0.25, -0.010, 0.30, 0.0);
  float fast = current(swirl + 1.7, r * 1.55 + slow * 0.5, -0.022, 0.62, 0.37);
  float fine = current(swirl + 3.1, r * 3.6 + slow * 0.9, -0.035, 1.35, 0.71);

  // Around the very middle every angle meets, so there the field is read straight across.
  float core = 1.0 - smoothstep(0.10, 0.42, r);
  if (core > 0.0) {
    vec3 across = vec3(vAt * 0.7 + bend * 0.3, uSeconds * 0.02 + 0.2);
    slow = mix(slow, texture(uNoise, across).r, core);
    fast = mix(fast, texture(uNoise, across * vec3(2.1, 2.1, 1.0)).r, core);
    fine = mix(fine, texture(uNoise, across * vec3(4.3, 4.3, 1.0) + 0.4).r, core);
  }

  // The edge of the iris: ragged while it opens, nearly calm once it has.
  float ragged = mix(0.52, 0.085, smoothstep(0.2, 1.0, uOpen));
  float reach = mix(-0.35, 0.965, 1.0 - pow(1.0 - uOpen, 1.6));
  // Opens from the middle outward: inside `reach` the view is clear, outside it burns.
  float depth = reach - r + (slow - 0.5) * ragged + (fast - 0.5) * ragged * 0.5;
  float px = fwidth(r);
  float clear = smoothstep(0.0, 0.055 + px, depth);

  // The view behind, on a plane of its own, so that it shifts against the ring as the camera moves.
  vec3 eye = (uFromWorld * vec4(cameraPosition, 1.0)).xyz;
  vec3 ray = vec3(vAt, 0.0) - eye;
  vec2 at = vAt + ray.xy / max(-ray.z, 1e-3) * uBehind;
  // Heat over the rim bends it.
  float hot = exp(-max(depth, 0.0) * 9.0);
  at += out_ * (fast - 0.5) * 0.34 * hot + vec2(fine - 0.5, slow - 0.5) * 0.05 * hot;
  vec2 uv = at / uSpan * 0.5 + 0.5;
  vec3 view = texture(uSight, uv).rgb;
  // Lit for a small window rather than for the whole frame it was first shown in.
  view *= 1.75 * mix(0.8, 1.0, smoothstep(0.0, 0.4, depth));

  // Fire: filaments running round the rim, thickest on the metal.
  float body = exp(-max(depth, 0.0) * 8.5) * smoothstep(-0.55, 0.0, depth);
  float threads = pow(clamp(1.0 - abs(fast - 0.5) * 5.2, 0.0, 1.0), 3.0) * 0.8 + pow(clamp(1.0 - abs(fine - 0.5) * 5.0, 0.0, 1.0), 4.0) * 0.5;
  float sheet = smoothstep(0.32, 0.78, slow * 0.6 + fast * 0.4);
  float heat = body * (0.08 + 0.46 * sheet + 1.55 * threads * (0.3 + sheet));
  vec3 violet = vec3(0.30, 0.13, 1.0), gold = vec3(1.0, 0.47, 0.12), pale = vec3(1.0, 0.80, 0.52);
  float toRim = smoothstep(0.60, 0.97, r + (slow - 0.5) * 0.22);
  vec3 hue = mix(violet, gold, toRim);
  vec3 fire = hue * heat * mix(0.75, 1.15, toRim) + pale * pow(heat, 3.0) * 0.16 * toRim;
  // A thin even line where the opening meets the metal.
  float lip = exp(-abs(r - 0.962) * 60.0);
  fire += gold * lip * 0.55 * smoothstep(0.05, 0.4, uOpen);

  float within = 1.0 - smoothstep(0.985 - px, 0.985 + px, r);
  float fresh = smoothstep(0.0, 0.10, uOpen);
  float cover = clamp(clear + body * (0.12 + 0.88 * sheet) * 0.8, 0.0, 1.0) * within * fresh;
  vec3 color = (view * clear + fire * fresh) * within;
  // What spills past the ring into the night.
  float spill = exp(-max(r - 0.98, 0.0) * 6.5) * (1.0 - smoothstep(1.35, 1.78, r)) * (1.0 - within);
  color += mix(gold, violet, smoothstep(1.0, 1.4, r)) * spill * 0.085 * (0.6 + 0.8 * slow) * uOpen;
  gl_FragColor = vec4(min(color, vec3(8.0)), cover);
}

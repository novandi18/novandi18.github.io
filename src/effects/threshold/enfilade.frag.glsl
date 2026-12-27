// A gallery behind a doorway. The mesh is a bare box seen from within; the ray of every pixel is followed
// from the opening, or from the eye once that has gone in, to the wall it meets. Nothing of it can be seen
// except through the opening.
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform mat4 uFromWorld;
uniform vec2 uHalf;       // half width and half height of the opening
uniform vec3 uGlow;       // the light at the far end
uniform vec3 uGold;
uniform float uOpen;      // 0 shut, 1 the light has come all the way to the door
uniform float uDepth;     // how far off the end stands
uniform float uRush;      // 1 the end has come to meet the camera
uniform float uVeil;      // 1 cloud has taken the place of the walls
uniform float uWash;      // strength of the light in that cloud
uniform float uFade;      // presence of the whole
uniform float uSeconds;
varying vec3 vAt;

const float BAY = 1.55;

float line(float d, float half_, float px) {
  return (1.0 - smoothstep(half_ - px * 0.7, half_ + px * 0.7, abs(d))) * min(1.0, half_ / max(px * 0.7, 1e-5) + 0.15);
}

// Cloud with a grain fine enough for the whole frame. Every octave is turned out of the last one's
// lattice, and the first ones are bent, or the cells of the volume would show as soft squares.
const mat3 TURN = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
float billow(vec2 at) {
  vec3 p = TURN * vec3(at, 0.31 + uSeconds * 0.006);
  p += (vec3(texture(uNoise, p * 0.5).r, texture(uNoise, p * 0.5 + 0.37).r, texture(uNoise, p * 0.5 + 0.71).r) - 0.5) * 0.42;
  float sum = texture(uNoise, p * 0.55).r * 0.46;
  p = TURN * p; sum += texture(uNoise, p * 0.9 + 0.13).g * 0.24;
  p = TURN * p; sum += texture(uNoise, p * 1.7 + 0.29).r * 0.18;
  p = TURN * p; sum += texture(uNoise, p * 1.3 + 0.53).a * 0.12;
  return smoothstep(0.30, 0.72, sum);
}

void main() {
  vec3 eye = (uFromWorld * vec4(cameraPosition, 1.0)).xyz, ray = normalize(vAt - eye);
  if (ray.z > -1e-4) discard;
  vec3 from = eye + ray * max(eye.z / -ray.z, 0.0);
  if (eye.z > 0.0 && any(greaterThan(abs(from.xy), uHalf))) discard;
  vec2 wall = (uHalf - sign(ray.xy) * from.xy) / max(abs(ray.xy), 1e-5);
  float far = (uDepth + from.z) / -ray.z, t = min(min(wall.x, wall.y), far);
  vec3 at = from + ray * t;
  float deep = -at.z;
  bool side = wall.x < wall.y;
  float across = side ? at.y : at.x, half_ = side ? uHalf.y : uHalf.x;
  float px = max(fwidth(deep), 1e-4), py = max(fwidth(across), 1e-4);

  // The light wakes at the end and walks toward the door, bay by bay.
  float reach = mix(0.0, uDepth + 2.0, uOpen), lit = smoothstep(uDepth - reach, uDepth - reach + 3.0, deep);
  // As the end comes closer its light keeps to the last bay, so the walls beside the camera stay dark.
  float fall = mix(0.30, 1.05, uRush), end = exp(-(uDepth - deep) * fall), near = exp(-deep * 0.55);
  float grain = texture(uNoise, vec3(at.x * 0.7 + 0.2, at.y * 0.7, deep * 0.35)).r;
  float grow = texture(uNoise, vec3(at.xy * 0.35, uSeconds * 0.012)).g;

  vec3 color;
  if (t >= far - 1e-4) {
    // It ends in open sky: bright cloud over a warm horizon.
    vec2 q = at.xy / uHalf;
    float cloud = grow * 0.65 + texture(uNoise, vec3(at.xy * vec2(0.9, 1.6) + 0.4, uSeconds * 0.02)).r * 0.35;
    color = uGlow * mix(0.42, 2.1, smoothstep(0.30, 0.82, cloud + 0.10 * (1.0 - dot(q, q))));
    color += uGold * 0.85 * exp(-pow((q.y + 0.42) * 3.4, 2.0)) * mix(0.5, 1.2, cloud);
    color *= smoothstep(0.0, 0.25, uOpen);
  } else {
    vec3 stone = vec3(0.020, 0.017, 0.034) * mix(0.55, 1.5, grain);
    // Light grazes along the walls and lies on the floor like on polished stone.
    bool floor_ = !side && at.y < 0.0;
    float graze = end * (side ? 0.34 : floor_ ? 0.30 : 0.16);
    float gloss = floor_ ? exp(-at.x * at.x * 9.0) * exp(-(uDepth - deep) * fall * 0.53) * mix(0.55, 1.25, grain) : 0.0;
    color = stone * (0.35 + 1.2 * end) + uGlow * (graze * mix(0.75, 1.2, grain) + gloss * 0.62) * lit;

    // Every bay ends in an arch of the same bronze as the door, and holds one empty frame on each wall.
    float bay = deep / BAY, k = floor(bay), u = (bay - k - 0.5) * BAY;
    float rib = line(abs(u) - BAY * 0.5 + 0.055, 0.050, px), edge = line(abs(u) - BAY * 0.5 + 0.115, 0.0075, px);
    float catch_ = (0.16 + 1.5 * end) * lit;
    color = mix(color, vec3(0.070, 0.047, 0.030) * (0.35 + 1.3 * grain) + uGlow * uGold * 0.55 * end * lit, rib * 0.9);
    color += uGold * edge * catch_;
    if (side) {
      vec2 p = vec2(u, across - 0.06), q = abs(p) - vec2(0.40, 0.44);
      float edge_ = max(q.x, q.y), p2 = max(px, py), inside = 1.0 - smoothstep(-0.050 - p2, -0.050 + p2, edge_);
      // Each frame hangs under a small lamp and holds a sky of its own, barely lit.
      vec2 lamp = (p - vec2(0.0, 0.57)) * vec2(2.3, 3.4);
      color += uGold * exp(-dot(lamp, lamp)) * (0.05 + 0.34 * end) * lit * mix(0.8, 1.2, grain);
      float moulding = 1.0 - smoothstep(0.034, 0.034 + p2, abs(edge_ + 0.016));
      // The moulding is a slope: its upper side catches the lamp, its lower side stays dark.
      float slope = q.y > q.x ? (p.y > 0.0 ? 1.0 : 0.22) : 0.5;
      color = mix(color, uGold * vec3(0.30, 0.24, 0.20) * slope * catch_ * mix(0.7, 1.2, grain), moulding);
      color += uGold * line(edge_ + 0.046, 0.0055, p2) * catch_ * 0.8;
      float own = k * 0.37 + (at.x > 0.0 ? 0.5 : 0.0);
      float paint = texture(uNoise, vec3(p.x * 0.55 + own * 3.0, p.y * 0.95, own)).r, high = p.y / 0.88 + 0.5;
      vec3 picture = mix(uGold * vec3(0.55, 0.30, 0.34), uGlow * vec3(0.55, 0.42, 0.75), smoothstep(0.15, 0.75, high + (paint - 0.5) * 0.9));
      color = mix(color, picture * mix(0.25, 1.15, smoothstep(0.3, 0.75, paint)) * (0.05 + 0.42 * end) * lit + stone * 0.3, inside);
    }
    float corner = half_ - abs(across);
    color *= mix(0.45, 1.0, smoothstep(0.0, 0.16, corner));
    // The air holds some of the light.
    color += uGlow * (0.10 * (1.0 - exp(-deep * 0.22)) * lit) * mix(0.6, 1.4, grow) * mix(1.0, 0.45, uRush);
  }
  color *= 1.0 - 0.35 * near * (1.0 - uOpen);
  // The end comes to meet the camera: its light runs ahead of it along the walls, then cloud spreads from
  // there over the whole frame until there are no walls left to see. It stays bright only where the end
  // stood; toward the sides it is already the dark violet of the sky that follows.
  vec2 off = ray.xy / -ray.z + eye.xy / (uDepth + min(eye.z, 0.0));
  // The chapter numerals carry a shade of their own on that side, which a bright cloud would show.
  off.x *= mix(1.0, 1.7, smoothstep(0.12, 0.45, off.x));
  float haze = billow(ray.xy / -ray.z * 0.55), away = dot(off, off);
  vec3 light = mix(uGlow * vec3(0.30, 0.20, 0.52), uGlow * vec3(1.45, 1.22, 1.25) + uGold * 0.14, haze * haze * (3.0 - 2.0 * haze));
  color = mix(color, light * 1.3, smoothstep(2.6, 0.0, uDepth - deep) * smoothstep(0.0, 0.8, uRush));
  float late = clamp(sqrt(away) * 1.15 + (haze - 0.5) * 0.7, 0.0, 1.0) * 0.62;
  vec3 mist = uGlow * vec3(0.72, 0.52, 1.0) * mix(0.003, 0.034, haze * haze) + light * uWash * exp(-away * mix(15.0, 7.5, uVeil));
  color = mix(color, mist, smoothstep(late, late + 0.38, uVeil));
  float shown = uFade * smoothstep(0.0, 0.12, uOpen);
  gl_FragColor = vec4(min(color, vec3(6.0)) * shown, shown);
}

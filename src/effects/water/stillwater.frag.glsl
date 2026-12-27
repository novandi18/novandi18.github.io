// A black, almost motionless sea. What it mirrors is worked out along the reflected ray: the sky from
// its own map, the hung pictures as flat shapes in space, and the ring with its portal from a view
// drawn from below (Mirror.ts), looked up where the ray meets them. So every mirror image blurs with
// its distance from the water, and the waves bend it as they should.
precision highp float;
uniform samplerCube uSky;
uniform vec3 uMoodTint;
uniform float uMoodExposure;
uniform float uSeconds;
uniform mat4 uPictureFrom[PICTURES];   // world to the plane of a picture, in world units
uniform vec4 uPicture[PICTURES];       // half width, half height, width of its frame, light on it
uniform int uOrder[PICTURES];          // from the furthest to the nearest
uniform sampler2D uArt0;
uniform sampler2D uArt1;
uniform sampler2D uArt2;
uniform vec3 uGilt;
uniform sampler2D uBelow;              // the ring as the surface sees it
uniform mat4 uToBelow;                 // world to that image
uniform float uRing;                   // 0 while there is no ring
uniform mat4 uRingFrom;                // world to the ring, whose radius is 1 there
uniform float uStanding;               // 0 lying on the water, 1 upright
uniform float uPortal;                 // how far the portal in it has opened
uniform float uClarity;                // how much of all that it gives back
uniform vec4 uStir;                    // xz of the disturbance, its strength, its reach
varying vec3 vWorld;

// The drawn sky gives way a little as the camera moves (nebula.sky.vert.glsl). Mirrored without that,
// it would not meet itself at the horizon.
vec3 skyShift;
float skyScale;
vec3 skyAt(vec3 dir) {
  return texture(uSky, dir * skyScale + skyShift).rgb * uMoodTint * uMoodExposure + vec3(0.0070, 0.0070, 0.0104);
}

// One lookup in a coarse mip level shows its texels as blocks. Nine in the next finer one, weighted
// toward the middle, do not.
vec4 soft(sampler2D map, vec2 uv, float level) {
  vec2 o = 0.5 * exp2(level) / vec2(textureSize(map, 0));
  float fine = max(level - 1.0, 0.0);
  vec4 sum = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    sum += textureLod(map, uv + o * vec2(float(x), float(y)), fine) * float((2 - abs(x)) * (2 - abs(y)));
  }
  return sum / 16.0;
}

// `blur` is a radius, as a share of the picture's width.
vec3 art(int i, vec2 uv, float blur) {
  float level = log2(max(blur * 900.0, 1.0));
  return (i == 0 ? soft(uArt0, uv, level) : i == 1 ? soft(uArt1, uv, level) : soft(uArt2, uv, level)).rgb;
}

// A few long, slow waves. Their crests wander, or they would march in step. That has to be perfectly
// smooth: the grid of a noise texture shows in a mirror as creases that run away from the viewer.
vec2 swell(vec2 at, float px) {
  float slow = uSeconds * 0.03;
  vec2 far = vec2(sin(at.x * 0.23 + at.y * 0.31 + slow), sin(at.x * -0.37 + at.y * 0.19 - slow * 1.3 + 2.1));
  vec2 near = vec2(sin(at.x * 0.71 - at.y * 0.43 + far.y * 1.7 + slow), sin(at.x * 0.38 + at.y * 0.83 + far.x * 1.9 + 0.7));
  vec2 wander = far * 1.5 + near * 0.8;
  float calm = 0.35 + 1.3 * smoothstep(-0.9, 1.1, near.x * 0.6 + far.x * 0.7);
  vec2 slope = vec2(0.0);
  for (int i = 0; i < 6; i++) {
    float n = float(i), k = 2.3 * pow(1.72, n), turn = 1.1 + n * 2.13;
    vec2 dir = vec2(cos(turn), sin(turn));
    float phase = dot(dir, at) * k + dot(wander, dir.yx) * (0.7 + 0.35 * n) - uSeconds * (0.22 + 0.13 * n);
    slope += dir * cos(phase) * 0.0078 * pow(0.72, n) * (1.0 - smoothstep(0.35, 1.5, px * k));
  }
  return slope * calm;
}

void main() {
  vec3 to = vWorld - cameraPosition;
  float away = length(to);
  vec3 ray = to / away;
  float px = length(fwidth(vWorld.xz)), pixel = length(dFdx(ray));
  skyShift = cameraPosition * (0.022 / (1.0 + 0.10 * length(cameraPosition)));
  skyScale = 1.0 / dot(ray, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
  vec2 slope = swell(vWorld.xz, px);
  // Rings spread from whatever touches the surface.
  vec2 out_ = vWorld.xz - uStir.xy;
  float r = length(out_) + 1e-4;
  float wave = sin(r * 13.0 - uSeconds * 2.6) * exp(-r / uStir.w) * smoothstep(0.0, 0.25, r) * (1.0 - smoothstep(0.02, 0.10, px));
  slope += out_ / r * wave * uStir.z;
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 R = reflect(ray, N);
  R.y = abs(R.y) + 0.0015;
  R = normalize(R);

  vec3 seen = skyAt(R), spill = vec3(0.0);
  for (int n = 0; n < PICTURES; n++) {
    int i = uOrder[n];
    vec4 form = uPicture[i];
    if (form.w <= 0.0) continue;
    vec3 o = (uPictureFrom[i] * vec4(vWorld, 1.0)).xyz, d = mat3(uPictureFrom[i]) * R;
    float t = -o.z / d.z;
    if (t > 0.0) {
      vec2 q = o.xy + d.xy * t;
      float soft = 0.006 + 0.014 * t;
      vec2 e = abs(q) - form.xy;
      float edge = max(e.x, e.y), inside = 1.0 - smoothstep(-soft, soft, edge);
      float frame = (1.0 - smoothstep(-soft, soft, abs(edge - form.z * 1.1) - form.z * 0.5)) * (1.0 - inside);
      // A bare picture is brighter than the dark pool of its own mirror image.
      float blur = max(0.0012 + 0.018 * min(t, 2.0), (away + t) * pixel * 0.7);
      if (inside > 0.0) seen = mix(seen, art(i, q / form.xy * 0.5 + 0.5, blur / (2.0 * form.x)) * form.w, inside);
      seen = mix(seen, uGilt * (0.05 + 0.27 * form.w), frame * 0.8);
    }
    // Its colours also lie on the water in front of it.
    vec2 base = vec2(max(abs(o.x) - form.x, 0.0), o.z - 0.1);
    spill += art(i, vec2(clamp(o.x / form.x * 0.4 + 0.5, 0.0, 1.0), 0.35), 0.14) * form.w * exp(-dot(base, base) * 1.4);
  }
  if (uRing > 0.0) {
    vec3 o = (uRingFrom * vec4(vWorld, 1.0)).xyz, d = mat3(uRingFrom) * R;
    // Upright it is as good as flat, so the ray meets it at a known distance. Lying down it is
    // everywhere just above the water.
    float met = abs(d.z) > 1e-4 ? clamp(-o.z / d.z, 0.0, 6.0) : 0.0;
    float t = mix(0.30, met, uStanding);
    vec4 at = uToBelow * vec4(vWorld + R * t, 1.0);
    float blur = (0.0008 + 0.0055 * t) / ((away + t) * pixel);
    vec4 below = soft(uBelow, at.xy / at.w, clamp(log2(max(blur, 1.0)), 0.0, 6.0));
    seen = seen * (1.0 - below.a) + below.rgb;
    // Under the standing ring its fire lies on the water itself.
    float foot = exp(-dot(o.xz, o.xz) * 1.1) * uPortal;
    spill += (uGilt * 1.1 + vec3(0.42, 0.20, 0.95)) * foot;
  }
  float facing = clamp(dot(-ray, N), 0.0, 1.0);
  float mirror = (0.34 + 0.66 * pow(1.0 - facing, 3.0)) * uClarity;
  vec3 color = mix(vec3(0.0016, 0.0018, 0.0042), seen, mirror) + spill * 0.030;
  // Far out, water and sky become one.
  vec3 level = skyAt(normalize(vec3(ray.x, 0.003, ray.z)));
  color = mix(color, level, 1.0 - exp(-max(away - 14.0, 0.0) * 0.016));
  gl_FragColor = vec4(min(color, vec3(6.0)), 1.0);
}

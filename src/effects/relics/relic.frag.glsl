// Forged bronze, gold and black glass, shaded in the relic's own space. Three lights: the star behind,
// the light the relic keeps inside, and the sky all around. Include after the arcane kit, field.glsl
// and the generated relicField().
uniform highp sampler3D uNoise;
uniform samplerCube uSkyLight;
uniform highp sampler2D uAlphabet;
uniform mat3 uToWorld;
uniform mat4 uFromWorld;
uniform vec3 uStar;           // direction to the star, relic space
uniform vec3 uStarColor;
uniform vec3 uReader;         // direction to the soft light the relic is read by, relic space
uniform vec3 uReaderColor;
uniform vec4 uHeart;          // place and radius of the inner light
uniform vec4 uHeartForm;      // xyz half its length if it is a line, w radius if it is a ring about z
uniform vec3 uHaze;
uniform vec3 uGlow;
uniform float uHeartPower;
uniform float uLit;           // 0 waiting in the dark, 1 being read
uniform float uInlay;         // strength of luminous inlay
uniform float uFlow;          // how far the light has run along a luminous inlay, 0..1
uniform vec3 uSkyGain;
uniform float uSeed;
uniform float uGrain;          // fineness of the forging, for pieces seen from closer than a relic
uniform float uSeconds;
#ifdef BUILT
uniform float uBuilt;
#endif

varying vec3 vRelic;
varying vec3 vLocal;
varying vec3 vNormalR;
varying vec3 vTangentR;
varying vec4 vSurface;
flat varying vec4 vTags;

const vec3 RELIC_GOLD = vec3(0.94, 0.64, 0.29);

float open(vec3 from, vec3 to, float reach, float sharp) {
  float clear_ = 1.0, t = 0.02;
  for (int i = 0; i < 18; i++) {
    float d = relicField(from + to * t);
    clear_ = min(clear_, 0.5 + 0.5 * d * sharp / t);
    if (clear_ < 0.0 || t > reach) break;
    t += clamp(d, 0.012, 0.16);
  }
  clear_ = clamp(clear_, 0.0, 1.0);
  return clear_ * clear_ * (3.0 - 2.0 * clear_);
}

float recess(vec3 P, vec3 N) {
  float shut = 0.0, weight = 1.0;
  for (int i = 1; i <= 4; i++) {
    float h = 0.028 * float(i * i);
    shut += max(h - relicField(P + N * h), 0.0) / h * weight;
    weight *= 0.62;
  }
  return clamp(1.0 - shut * 0.62, 0.0, 1.0);
}

struct Metal { vec3 f0; vec3 body; float rough; };

// `most` bounds the glint: an edge may flash, a broad plate turning past a lamp may not.
vec3 shine(Metal m, vec3 N, vec3 V, vec3 L, float wide, float most) {
  float nl = clamp(dot(N, L), 0.0, 1.0);
  if (nl <= 0.0) return vec3(0.0);
  vec3 H = normalize(V + L);
  float nh = clamp(dot(N, H), 0.0, 1.0), nv = max(dot(N, V), 0.02), vh = clamp(dot(V, H), 0.0, 1.0);
  float a = m.rough * m.rough + wide, a2 = a * a;
  float q = nh * nh * (a2 - 1.0) + 1.0;
  float k = a * 0.5;
  float lobe = a2 / (3.14159 * q * q) / (4.0 * mix(nl, 1.0, k) * mix(nv, 1.0, k));
  vec3 fresnel = m.f0 + (1.0 - m.f0) * pow(1.0 - vh, 5.0);
  return (fresnel * lobe / (1.0 + lobe / most) + m.body / 3.14159) * nl;
}

// Lines, scales and signs cut into a face. Returns coverage; `bed` is the shadowed groove around it.
float engraved(int style, vec2 at, vec2 half_, bool round_, vec2 pixel, out float bed) {
  float px = pixel.x;
  bed = 0.0;
  float wide = half_.x, inset = clamp(wide * 0.20, 0.010, 0.030);
  float e = round_ ? wide - at.x : min(wide - abs(at.x), half_.y - abs(at.y));
  float ink = arcLine(e - inset, 0.0036, px);
  ink = max(ink, 0.8 * arcLine(e - inset * 1.62, 0.0013, px) * step(0.045, wide));
  if (style == 3) {
    // A graduated scale standing on the outer line.
    float u = at.y / 0.026, major = step(mod(floor(u + 0.5) + 0.5, 5.0), 1.0);
    float body = arcInside(max(inset - e, e - inset - mix(0.018, 0.034, major)), px);
    float line = mix(arcLine((u - floor(u + 0.5)) * 0.026, 0.0012, pixel.y), 0.092, smoothstep(0.3, 0.6, pixel.y / 0.026));
    ink = max(ink, line * body);
  }
  bed = exp(-abs(e - inset) * 260.0);
  if (style == 2) {
    float middle = round_ ? wide - 0.125 : 0.0;
    float tall = round_ ? 0.052 : min((wide - inset * 1.62) * 0.74, 0.075);
    float cell = tall * 2.25, u = at.y / cell;
    if (round_) {
      float turn = at.y / wide, count = floor(6.2831853 * middle / cell);
      u = turn / 6.2831853 * count;
      cell = 6.2831853 * middle / count;
    }
    float i = floor(u);
    vec2 q = vec2((u - i - 0.5) * cell, at.x - middle) / tall;
    float inside = round_ ? 1.0 : step(abs((i + 0.5) * cell) + cell * 0.5, half_.y - inset * 2.0);
    if (inside > 0.5 && abs(q.y) < 1.3) {
      int row = int(mod(i + uSeed + vTags.x * 7.0, float(textureSize(uAlphabet, 0).y)));
      float near = 9.0, mark = 0.0, fine = mix(max(px, pixel.y), min(px, pixel.y), 0.4) / tall;
      for (int k = 0; k < 6; k++) {
        vec4 a = texelFetch(uAlphabet, ivec2(k * 2, row), 0), b = texelFetch(uAlphabet, ivec2(k * 2 + 1, row), 0);
        if (a.x < 0.5) continue;
        float rise, s = arcGlyphStroke(a, b, q, 1.0, rise), w = a.x > 2.5 ? 0.0 : 0.10 * b.z;
        mark = max(mark, a.x > 2.5 ? arcInside(s, fine) : arcLine(s, w, fine));
        near = min(near, max(s - w, 0.0));
      }
      ink = max(ink, mark);
      bed = max(bed, exp(-near * tall * 260.0));
    }
  }
  return ink;
}

void main() {
  int substance = int(vTags.y + 0.01), face = int(vTags.w + 0.5), style = int(vTags.z + 0.5);
  bool luminous = fract(vTags.y) > 0.25;
#ifdef BUILT
  // Bronze runs out along the line that was drawn for it, white-hot where it has just set.
  float left_ = vTags.x > BUILT - 0.5 ? 1.0 : face == 2 ? uBuilt - 1.0 : uBuilt - abs(vSurface.x) / vSurface.w;
  if (left_ < 0.0) discard;
  float setting = vTags.x > BUILT - 0.5 ? 0.0 : exp(-left_ * vSurface.w * 26.0) * (1.0 - smoothstep(0.94, 1.0, uBuilt));
#endif
  vec3 V = normalize((uFromWorld * vec4(cameraPosition, 1.0)).xyz - vRelic), N = normalize(vNormalR), T = normalize(vTangentR);
  vec3 B = cross(N, T);
  if (substance == 3) {
    // The light itself: hottest where it faces the eye, and never quite even.
    float facing = clamp(dot(N, V), 0.0, 1.0);
    float stir = texture(uNoise, vRelic * vec3(1.9, 0.9, 1.9) - vec3(0.0, uSeconds * 0.05, 0.0)).b;
    vec3 hot = mix(uGlow, vec3(dot(uGlow, vec3(0.34))), 0.10 * facing);
    gl_FragColor = vec4(min(hot * mix(0.02, 1.0, uLit) * uHeartPower * (0.5 + 2.6 * facing * facing) * mix(0.45, 1.5, stir), vec3(9.0)), 1.0);
    return;
  }

  // Everything that ages the metal is fixed to its part, so nothing slides when the part moves.
  vec3 at = vLocal * 0.62 * uGrain + vTags.x * vec3(0.37, 0.21, 0.53) + uSeed * 0.071;
  float px = length(fwidth(vLocal)) * uGrain;
  vec4 cloud = texture(uNoise, at), grit = texture(uNoise, at * 4.3);
  float seen = 1.0 - smoothstep(0.002, 0.012, px);
  float worn = cloud.r * 0.55 + grit.r * 0.45;
  if (seen > 0.0) {
    // Hammer marks and pits, as slopes along the two directions of the face.
    float s = 0.011;
    vec2 broad = vec2(texture(uNoise, at + T * s).r, texture(uNoise, at + B * s).r) - cloud.r;
    float fineScale = 9.0;
    float base = texture(uNoise, at * fineScale).a;
    vec2 fine = vec2(texture(uNoise, at * fineScale + T * s * 1.4).a, texture(uNoise, at * fineScale + B * s * 1.4).a) - base;
    vec2 slope = substance == 2 ? broad * 0.10 : broad * 0.9 + fine * 0.42 * seen;
    slope /= uGrain;
    N = normalize(N - T * slope.x - B * slope.y);
    worn = mix(worn, worn * 0.7 + base * 0.3, seen);
  }

  float edge = vSurface.z - abs(vSurface.y);
  bool round_ = vSurface.w > 500.0;
  // Hands and time have rubbed the edges bare; in the hollows the patina stays black.
  float rubbed = face == 3 ? smoothstep(0.30, 0.62, worn) * 0.85 + 0.15 : (1.0 - smoothstep(0.0, 0.028, edge)) * smoothstep(0.42, 0.66, worn) * (round_ ? 0.0 : 0.8);
  Metal m;
  if (substance == 1) {
    m = Metal(RELIC_GOLD * mix(0.62, 1.0, worn), vec3(0.0), mix(0.36, 0.20, worn));
  } else if (substance == 2) {
    m = Metal(vec3(0.13, 0.12, 0.15), vec3(0.0022, 0.0020, 0.0034), 0.075 + 0.05 * grit.a * seen);
  } else {
    float black = smoothstep(0.34, 0.64, worn);
    m = Metal(mix(vec3(0.085, 0.066, 0.070), vec3(0.30, 0.185, 0.105), black * 0.55), vec3(0.010, 0.0085, 0.0100) * mix(1.4, 0.6, black), mix(0.56, 0.36, black));
    m.f0 = mix(m.f0, vec3(0.78, 0.52, 0.28), rubbed);
    m.rough = mix(m.rough, 0.30, rubbed);
  }

  vec3 emitted = vec3(0.0);
  float bed = 0.0;
  if (style > 0 && face == 0) {
    vec2 pixel = vec2(length(vec2(dFdx(vSurface.y), dFdy(vSurface.y))), length(vec2(dFdx(vSurface.x), dFdy(vSurface.x))));
    float ink = engraved(style, vSurface.yx, vSurface.zw, round_, max(pixel, 1e-6), bed);
    if (luminous) {
      // The light climbs the inlay from its beginning.
      float t = round_ ? 0.0 : vSurface.x / vSurface.w * 0.5 + 0.5;
      float reached = smoothstep(uFlow + 0.004, uFlow - 0.004, t), front = exp(-abs(uFlow - t) * 26.0);
      emitted = uGlow * ink * uLit * (uInlay * reached + 1.8 * front * reached);
      emitted += uGlow * bed * 0.06 * reached * uLit;
      m.f0 = mix(m.f0, RELIC_GOLD * 0.8, ink * (1.0 - reached));
    } else {
      m.f0 = mix(m.f0, RELIC_GOLD, ink);
      m.body = mix(m.body, vec3(0.02, 0.012, 0.004), ink);
    }
    m.rough = mix(m.rough, 0.30, ink);
    m.f0 *= 1.0 - 0.72 * bed * (1.0 - ink);
  }

  // A bevel narrower than a pixel stands for a rounded edge: all its slopes at once, so no single glint.
  float thin = face == 3 ? smoothstep(0.0025, 0.0090, px / uGrain) : 0.0;
  float hollow = recess(vRelic, normalize(vNormalR));
  float most = face == 3 ? 90.0 : mix(1.2, 2.6, uLit * uLit);
  vec3 lift = vRelic + normalize(vNormalR) * 0.012;
  vec3 color = emitted;

  float facing = dot(normalize(vNormalR), uStar);
  float starlit = facing > -0.2 ? open(lift, uStar, 2.2, 9.0) : 0.0;
  color += shine(m, N, V, uStar, 0.30 * thin, most) * uStarColor * starlit * mix(0.28, 1.0, uLit);

  if (uLit > 0.004) {
    vec3 from = vRelic - uHeart.xyz;
    // The nearest point of the light: of a point, of a line, or of a ring.
    float run = dot(uHeartForm.xyz, uHeartForm.xyz);
    vec3 to = run > 0.0 ? uHeartForm.xyz * clamp(dot(from, uHeartForm.xyz) / run, -1.0, 1.0) - from
      : vec3(uHeartForm.w * normalize(from.xy + 1e-5), 0.0) - from;
    float far = length(to);
    to /= max(far, 1e-3);
    float seenHeart = open(lift, to, max(far - uHeart.w, 0.02), 5.0);
    // A lamp with a body: its reflection spreads by its size, and it never grows without bound.
    float wide = clamp(uHeart.w / max(far, 0.05) * 0.30, 0.0, 0.5) + 0.30 * thin;
    color += shine(m, N, V, to, wide, 60.0) * uGlow * uHeartPower * uLit * seenHeart / (far * far + uHeart.w * uHeart.w + 0.03);
    color += shine(m, N, V, uReader, 0.24, most) * uReaderColor * uLit * mix(hollow, 1.0, 0.25);
  }

  vec3 R = reflect(-V, N);
  float nv = clamp(dot(N, V), 0.0, 1.0);
  vec3 fresnel = m.f0 + (max(vec3(1.0 - m.rough), m.f0) - m.f0) * pow(1.0 - nv, 5.0);
  float under = clamp(pow(nv + hollow, exp2(-12.0 * m.rough - 1.0)) - 1.0 + hollow, 0.0, 1.0);
  vec3 sky = textureLod(uSkyLight, uToWorld * R, m.rough * 6.5).rgb, dome = textureLod(uSkyLight, uToWorld * N, 6.5).rgb;
  color += (sky * fresnel * under + dome * (m.body * 6.0 + m.f0 * 0.12) * hollow) * uSkyGain * mix(0.55, 1.0, uLit);

  // The gas between here and the far side of the orbit: distance is told by how much of it there is.
  float away = length(mat3(uToWorld) * ((uFromWorld * vec4(cameraPosition, 1.0)).xyz - vRelic));
  vec3 haze = textureLod(uSkyLight, -(uToWorld * V), 4.0).rgb * uHaze;
  color = mix(color, haze, 1.0 - exp(-max(away - 1.6, 0.0) * 0.24));
#ifdef BUILT
  color += mix(vec3(0.95, 0.34, 0.09), vec3(1.3, 1.0, 0.72), setting * setting) * setting * 1.15;
#endif
  gl_FragColor = vec4(min(color, vec3(mix(12.0, 0.9, thin))), 1.0);
}

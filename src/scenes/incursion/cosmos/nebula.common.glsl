// Shared by both bake stages. The viewer sits at the origin of nebula space, so a cloud point is
// always dir * s and everything that depends on the view ray is still a function of position.

precision highp float;
precision highp int;
precision highp sampler3D;

uniform sampler3D uNoise;
// A uniform bound keeps the HLSL compiler from unrolling lights times shadow steps, which would
// cost many seconds of compile time.
uniform int uLightCount;
uniform vec4 uLight[LIGHT_COUNT];      // xyz position, w softening radius
uniform float uCavity[LIGHT_COUNT];
uniform vec3 uLightColor[LIGHT_COUNT];
uniform int uFace;

const float R_NEAR = 1.7;
const float R_FAR = 4.7;
// Below this envelope the large warp can no longer pull any cloud in: space is empty.
const float EMPTY = -1.3;
const float DUST_SIGMA = 21.0;

// Same face table as engine/baker.ts, so texture(map, dir) returns what was baked for dir.
vec3 cubeDirection(vec2 ndc) {
  float a = ndc.x, b = ndc.y;
  return normalize(
    uFace == 0 ? vec3( 1.0, -b, -a) :
    uFace == 1 ? vec3(-1.0, -b,  a) :
    uFace == 2 ? vec3( a,  1.0,  b) :
    uFace == 3 ? vec3( a, -1.0, -b) :
    uFace == 4 ? vec3( a, -b,  1.0) :
                 vec3(-a, -b, -1.0));
}

// Trilinear filtering of a small volume shows its lattice when magnified. Easing the
// fractional coordinate makes the interpolation C1 and hides it.
vec4 vol(vec3 p) {
  vec3 q = p * 128.0 - 0.5;
  vec3 i = floor(q), f = q - i;
  f = f * f * (3.0 - 2.0 * f);
  return textureLod(uNoise, (i + f + 0.5) / 128.0, 0.0);
}

float sat(float x) { return clamp(x, 0.0, 1.0); }

// Envelope of a cloud bank stretched between two points, > 0 inside.
float bank(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 ab = b - a;
  float t = sat(dot(p - a, ab) / dot(ab, ab));
  return 1.0 - length(p - a - ab * t) / mix(ra, rb, t);
}

// Signed envelopes, > 0 inside. Four regions, each with its own character:
//   x The Rise   y blue curtains   z broken ember crust   w golden wisps
// The blue and ember banks lean toward -z at their near ends, where the chapter cameras look.
vec4 regions(vec3 p) {
  float y = p.y;
  vec2 c = vec2(0.32 + 0.30 * y + 0.03 * y * y, -3.05 + 0.12 * y);
  float r = mix(0.5, 1.35, smoothstep(-2.2, 2.0, y));
  float rise = 1.0 - length((p.xz - c) * vec2(1.0, 0.8)) / r;
  rise -= 0.8 * smoothstep(1.9, 3.8, y);

  float blue = bank(p, vec3(2.05, -0.45, -2.45), vec3(3.2, 0.55, 0.5), 0.8, 1.15);
  float red = bank(p, vec3(-2.3, -0.5, -2.2), vec3(-3.2, 0.25, 0.7), 0.85, 1.15);
  vec3 g = p - vec3(0.55, -0.2, 3.2);
  float gold = 1.0 - length(vec3(g.x * 0.42, g.y * 0.8 - g.x * 0.2, g.z * 0.8));
  return vec4(rise, blue, red, gold);
}

// Largest slope of each envelope: how fast a ray can approach it.
const vec4 REGION_SLOPE = vec4(2.4, 1.25, 1.18, 1.0);

float envelope(vec4 m) { return max(max(m.x, m.y), max(m.z, m.w)); }

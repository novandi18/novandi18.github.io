// Stage one: everything smooth or expensive, sampled on a coarse view-aligned grid per cube face.
// Domain warps, the coarse dust field and all shadow rays vary slowly across the sky, so paying
// for them here instead of at every march step makes the whole bake several times cheaper.

layout(location = 0) out vec4 outShape;  // xyz warp offset, w coarse dust field
layout(location = 1) out vec4 outDust;   // rgb light scattered by dust, a torn gas mask
layout(location = 2) out vec4 outGas;    // rgb light scattered by gas, a sheet mask

uniform vec3 uGrid;    // cells across, cells across including padding, slices
uniform float uSlice;

const vec3 SHIFT = vec3(0.37, 0.09, 0.24);  // slides the noise until the hero composition works

vec3 warp(vec3 p) {
  vec3 w = vec3(
    vol(p * 0.12 + vec3(0.13, 0.57, 0.91)).r,
    vol(p * 0.12 + vec3(0.71, 0.29, 0.43)).r,
    vol(p * 0.12 + vec3(0.37, 0.83, 0.19)).r) - 0.5;
  vec3 q = p + w * 1.7;
  vec3 v = vec3(
    vol(q * 0.46 + vec3(0.53, 0.11, 0.67)).r,
    vol(q * 0.46 + vec3(0.17, 0.79, 0.23)).r,
    vol(q * 0.46 + vec3(0.89, 0.41, 0.07)).r) - 0.5;
  return q + v * 0.34;
}

float dustField(vec3 q, vec4 m) {
  float shape = vol(q * 0.27 + 0.21 + SHIFT).r - 0.5;
  float billow = vol(q * 0.66 + 0.63 + SHIFT.zxy).g - 0.5;
  float d = -1.2;
  d = max(d, min(m.x, 0.55) * 0.95 - 0.40);
  d = max(d, min(m.y, 0.5) * 0.7 - 0.56);
  d = max(d, min(m.z, 0.45) * 1.2 + 0.02);
  d = max(d, min(m.w, 0.5) * 0.7 - 0.58);
  d += shape * 2.2 + billow * 0.9;
  // The ember region is a crust: solid plates split along ridges that let the light through.
  float crust = smoothstep(0.0, 0.25, m.z - max(m.x, m.y)) * smoothstep(-0.7, -0.4, m.z);
  if (crust > 0.0) d -= 1.9 * crust * smoothstep(0.55, 0.76, vol(q * 0.55 + 0.13).b);
  return d;
}

float carve(vec3 p) {
  float c = 0.0;
  for (int i = 0; i < uLightCount; i++) {
    vec3 d = p - uLight[i].xyz;
    float r = uCavity[i];
    c += r > 0.0 ? 0.9 * exp(-dot(d, d) / (r * r)) : 0.0;
  }
  return min(c, 1.1);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy * 2.0 - uGrid.y) / uGrid.x;
  vec3 dir = cubeDirection(ndc);
  float s = mix(R_NEAR, R_FAR, (uSlice + 0.5) / uGrid.z);
  vec3 p = dir * s;
  outShape = vec4(0.0, 0.0, 0.0, -2.0);
  outDust = vec4(0.0);
  outGas = vec4(0.0);
  if (envelope(regions(p)) < EMPTY - 0.2) return;

  vec3 q = warp(p);
  vec4 m = regions(mix(p, q, 0.8));
  float env = envelope(m);
  float base = dustField(q, m) - carve(mix(p, q, 0.45));

  vec3 onDust = vec3(0.0), onGas = vec3(0.0);
  for (int k = 0; k < uLightCount; k++) {
    vec3 toL = uLight[k].xyz - p;
    float r2 = dot(toL, toL);
    float fall = 1.0 / (r2 + uLight[k].w * uLight[k].w) - 0.16;
    if (fall <= 0.0) continue;
    float dist = sqrt(r2);
    vec3 l = toL / max(dist, 1e-4);
    float reach = min(dist, 0.8);
    float tau = 0.0;
    for (int j = 0; j < 5; j++) {
      float x = (float(j) + 0.5) / 5.0;
      float t = reach * x * x + 0.01;
      vec3 sp = p + l * t;
      vec3 sq = q + l * t;
      float sd = dustField(sq, regions(mix(sp, sq, 0.8))) - carve(mix(sp, sq, 0.45));
      tau += smoothstep(0.12, 0.5, sd) * DUST_SIGMA * 0.6 * reach * (0.04 + 0.08 * float(j));
    }
    // Two attenuation octaves stand in for multiple scattering: shadowed bodies keep form.
    float shade = exp(-tau) + 0.12 * exp(-tau * 0.2);
    float phase = 0.6 + 0.9 * pow(sat(0.5 + 0.5 * dot(l, dir)), 4.0);
    onDust += uLightColor[k] * fall * 0.13 * shade * phase;
    // Dust also shadows the glowing gas around it, which is what draws shafts and depth.
    float cast_ = mix(1.0, shade, smoothstep(0.1, 0.25, fall));
    onGas += uLightColor[k] * fall * 0.46 * (0.22 + 0.78 * cast_);
  }

  // Outside The Rise the gas is torn into banks, so no region reads as a glow around a lamp.
  float rise = smoothstep(-0.2, 0.25, m.x - max(m.y, max(m.z, m.w)));
  // The gold is torn hardest: scattered wisps with open space between them.
  float gold = smoothstep(-0.1, 0.2, m.w - max(m.x, max(m.y, m.z)));
  float torn = vol(q * 0.42 + 0.55).r;
  torn = mix(smoothstep(0.40, 0.62, torn) * 1.5, smoothstep(0.47, 0.66, torn) * 1.7, gold);
  torn = mix(torn, 1.0, rise);
  float blue = m.y - max(m.x, m.z);
  float sheets = smoothstep(0.38, 0.62, vol(q * 0.31 + 0.77).r + (blue > 0.0 ? 0.1 : 0.0)) * smoothstep(0.0, 0.12, abs(blue)) * (1.0 + 1.6 * gold);
  outShape = vec4(q - p, base);
  outDust = vec4(onDust, torn);
  outGas = vec4(onGas, sheets);
}

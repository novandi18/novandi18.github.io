// A path between two stars: three strands that wander around one another, each drawn as a ribbon
// turned to the eye. Both ends follow uniforms, so the chart can fold without new geometry.
attribute vec4 aLink;    // first star, second star, how far along, strand
attribute vec2 aRibbon;  // side of the ribbon, seed of the link
attribute vec2 aOrder;   // layer, place of the link in its layer

uniform vec3 uStar[STARS];
uniform float uClear[STARS];   // radius around each star that its instrument needs
uniform vec2 uResolution;
uniform float uSeconds;
uniform float uTaut;

varying float vSide;
varying float vAlong;
varying float vLength;
varying float vClear;
varying float vStrand;
varying float vDepth;
varying vec2 vOrder;

vec3 along(float t) {
  vec3 a = uStar[int(aLink.x + 0.5)], b = uStar[int(aLink.y + 0.5)], d = b - a;
  float len = max(length(d), 1e-4);
  vec3 side = normalize(cross(d, vec3(0.21, 0.13, 0.97))), lift = cross(side, d / len);
  float loose = sin(3.14159 * t) * (1.0 - uTaut), k = aRibbon.y * 6.2831 + aLink.w * 2.1;
  vec3 p = a + d * t;
  p += (lift * 0.055 + side * 0.05 * sin(aRibbon.y * 40.0)) * len * loose;
  float r = 0.016 * min(len, 1.0) * step(0.5, aLink.w) * (1.0 - uTaut);
  p += (side * sin(k + t * 7.0 + uSeconds * 0.13) + lift * cos(k * 1.3 + t * 5.3 - uSeconds * 0.09)) * r * smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.8, t);
  return p;
}

void main() {
  float t = aLink.z;
  vec3 p = along(t);
  vec4 here = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 next = projectionMatrix * viewMatrix * vec4(along(t + 0.004), 1.0);
  vec2 way = (next.xy / next.w - here.xy / here.w) * uResolution;
  way = length(way) > 1e-6 ? normalize(way) : vec2(1.0, 0.0);
  float px = uResolution.y / 1440.0;
  float wide = (aLink.w < 0.5 ? 9.0 : 3.0) * px;
  here.xy += vec2(-way.y, way.x) * aRibbon.x * wide * 2.0 / uResolution * here.w;
  gl_Position = here;
  vSide = aRibbon.x * wide / px;
  vAlong = t;
  vLength = distance(uStar[int(aLink.x + 0.5)], uStar[int(aLink.y + 0.5)]);
  float first = distance(p, uStar[int(aLink.x + 0.5)]) - uClear[int(aLink.x + 0.5)];
  float second = distance(p, uStar[int(aLink.y + 0.5)]) - uClear[int(aLink.y + 0.5)];
  vClear = min(first, second);
  vStrand = aLink.w;
  vDepth = here.w;
  vOrder = aOrder;
}

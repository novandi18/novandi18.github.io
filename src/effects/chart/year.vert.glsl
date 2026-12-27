// Circles of the years: hairlines around the chart, one at the height of each New Year.
attribute vec4 aYear;   // angle, height, side, index of the year
uniform vec3 uMiddle;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec3 uCircle;   // x and z of the middle, radius
uniform float uSize;
uniform float uRise;
uniform vec2 uResolution;
varying float vSide;
varying float vAngle;
varying float vHeight;
varying float vDepth;
varying float vScreen;
varying float vYear;

vec3 circle(float angle) {
  float r = uCircle.z * (1.0 + 0.05 * sin(aYear.w * 1.7));
  vec3 at = vec3(uCircle.x + cos(angle) * r, aYear.y + uRise, uCircle.y + sin(angle) * r) * uSize;
  return uMiddle + uRight * at.x + uUp * at.y + uBack * at.z;
}

void main() {
  vec4 here = projectionMatrix * viewMatrix * vec4(circle(aYear.x), 1.0);
  vec4 next = projectionMatrix * viewMatrix * vec4(circle(aYear.x + 0.002), 1.0);
  vec2 way = (next.xy / next.w - here.xy / here.w) * uResolution;
  way = length(way) > 1e-6 ? normalize(way) : vec2(1.0, 0.0);
  float px = uResolution.y / 1440.0;
  here.xy += vec2(-way.y, way.x) * aYear.z * 7.0 * px * 2.0 / uResolution * here.w;
  gl_Position = here;
  vSide = aYear.z * 7.0;
  vAngle = aYear.x;
  vHeight = (aYear.y + uRise) * uSize;
  vDepth = here.w;
  vScreen = here.x / here.w;
  vYear = aYear.w;
}

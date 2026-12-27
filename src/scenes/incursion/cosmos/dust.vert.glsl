// Motes fixed in world space inside boxes that wrap around the camera: the camera flies through
// a finite set of particles that never runs out. Sharpness follows a thin-lens focus on the
// seam, so near motes swell and dissolve, spreading the same light over more area.

attribute vec4 aSeed;   // cell position 0..1, random
attribute vec4 aMote;   // box size, radius (world), brightness, phase

uniform samplerCube uSky;
uniform vec2 uResolution;
uniform float uDriftTime;
uniform vec2 uPointer;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSeamMid;
uniform vec3 uSeamT;
uniform vec3 uSeamB;
uniform float uSeamHalf;
uniform vec3 uSeamColor;
uniform float uSeamPower;
uniform float uTextQuiet;
uniform vec3 uMoodTint;
uniform float uMoodExposure;

varying vec2 vCorner;
varying vec3 vLight;
varying float vBlur;

// Soft shadow of a world, cast along the star's direction.
float lit(vec3 p, vec3 center, float radius) {
  vec3 d = center - p;
  float along = dot(d, uSunDir);
  float miss = length(d - uSunDir * along);
  return along < 0.0 ? 1.0 : smoothstep(radius * 0.97, radius * 1.05, miss);
}

void main() {
  float box = aMote.x, phase = aMote.w;
  vec3 flow = vec3(0.0065, 0.0038, -0.0050) * uDriftTime * (0.5 + aSeed.w);
  vec3 sway = vec3(sin(uDriftTime * 0.11 + phase), sin(uDriftTime * 0.083 + phase * 1.7), sin(uDriftTime * 0.097 + phase * 2.3));
  vec3 cell = fract(aSeed.xyz + (flow + sway * 0.012 - cameraPosition) / box) - 0.5;
  vec3 world = cameraPosition + cell * box;
  vec3 reach = abs(cell);
  float fade = 1.0 - smoothstep(0.34, 0.5, max(reach.x, max(reach.y, reach.z)));

  vec4 view = viewMatrix * vec4(world, 1.0);
  view.xy += uPointer * 0.014;
  float depth = -view.z;
  // The hero flight wants motes streaming past the lens. In the quiet chapters beyond it a soft
  // disc is only a smudge over the copy: the nearest motes withdraw and the rest stay pinpoints.
  float beyond = smoothstep(1.5, 3.2, dot(uSeamMid - cameraPosition, uSeamB));
  fade *= smoothstep(mix(0.05, 0.45, beyond), mix(0.18, 1.5, beyond), depth);

  float px = max(uResolution.y, 1.0) / 1440.0;
  float focal = projectionMatrix[1][1] * uResolution.y * 0.5;
  float focus = clamp(distance(cameraPosition, uSeamMid), 1.3, 2.7);
  float d = max(depth, 0.05);
  float coc = min(mix(5.5, 0.9, beyond) * px * abs(1.0 / d - 1.0 / focus), 64.0 * px);
  float body = min(aMote.y * focal / d, mix(64.0, 1.6, beyond) * px);
  float radius = sqrt(body * body + coc * coc + 0.55 * px * px);
  float energy = body * body / (radius * radius);
  vBlur = clamp(coc / (radius + 1e-4), 0.0, 1.0);

  vec3 toMote = (world - cameraPosition) / max(distance(world, cameraPosition), 1e-4);
  float mu = max(dot(toMote, uSunDir), 0.0);
  float sun = 0.05 + 0.24 * mu * mu * mu * mu;
  sun *= lit(world, CREATION_CENTER, CREATION_RADIUS) * lit(world, DISRUPTION_CENTER, DISRUPTION_RADIUS);
  vec3 seam = uSeamMid + uSeamT * clamp(dot(world - uSeamMid, uSeamT), -uSeamHalf, uSeamHalf);
  float s = distance(seam, world);
  // Motes take the hue of the sky behind them, so each region has its own dust, never grey specks.
  vec3 hue = textureLod(uSky, toMote, 0.0).rgb + vec3(0.016, 0.015, 0.022);
  hue /= max(hue.r, max(hue.g, hue.b));
  vec3 light = (uSunColor * sun + 0.02) * mix(vec3(1.0), hue, 0.7)
             + uSeamColor * uSeamPower * 0.9 / (s * (s + 0.35) + 0.06);
  // Flat flakes tumble: a few glint now and then.
  float glint = 1.0 + 0.55 * sin(uDriftTime * (0.25 + aSeed.w * 0.6) + phase * 5.0);

  vec4 clip = projectionMatrix * view;
  float ndcX = clip.x / max(clip.w, 1e-3);
  float quiet = mix(1.0, 0.22 + 0.78 * smoothstep(-0.42, 0.12, ndcX), uTextQuiet);

  vCorner = position.xy;
  float extent = radius * mix(2.2, 2.6, vBlur);
  clip.xy += position.xy * extent * 2.0 / max(uResolution, vec2(1.0)) * clip.w;
  vLight = light * aMote.z * energy * mix(0.55, 0.40, vBlur) * mix(1.8, 0.6, beyond) * fade * glint * quiet * uMoodTint * uMoodExposure;
  gl_Position = depth < 0.05 || fade <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : clip;
}

// Analytic drawing kit for engraved rings. Everything is a distance in ring units (ring radius = 1)
// compared with the true pixel size, so lines stay sharp from a distant ring to one filling the frame.
// Include after declaring: varying vec2 vPlane; uniform float uDraw;

const float ARC_TAU = 6.28318530718;

// Per-fragment frame, filled once by arcBegin().
vec2 arcP;
float arcR;      // radius
float arcA;      // angle, 0..1 turn
float arcPxR;    // pixel size along the radius
float arcPxT;    // pixel size along the tangent
vec3 arcLight;   // accumulated emission
float arcCover;  // accumulated opacity
vec2 arcEdge;     // coverage-weighted share of each line's own peak, and the coverage itself
float arcGlow;   // light spilling from the engraving onto the plate around it
float arcBed;    // the narrow recess every inlaid line sits in
bool arcInlaid;  // current band is polished metal lit by the scene, not a light of its own
vec3 arcGilt;    // unlit colour of the inlay, shaded once after every band has been drawn
vec3 arcProfile; // coverage-weighted lean and crispness of that inlay, and the coverage itself

// Angle in turns, -0.5..0.5. atan() is undefined at the origin, which every glyph arc has inside its
// cell, and a single NaN there would bloom across the frame.
float arcTurn(vec2 v) { return atan(v.y, v == vec2(0.0) ? 1.0 : v.x) / ARC_TAU; }

// Derivatives are taken here, once, from the smooth plane coordinate: polar angle has a seam and
// differentiating it would draw a line of broken pixels.
void arcBegin(vec2 p) {
  arcP = p;
  arcR = max(length(p), 1e-4);
  arcA = fract(arcTurn(p) + 1.0);
  vec2 er = p / arcR, et = vec2(-er.y, er.x), dx = dFdx(p), dy = dFdy(p);
  arcPxR = max(length(vec2(dot(dx, er), dot(dy, er))), 1e-6);
  arcPxT = max(length(vec2(dot(dx, et), dot(dy, et))), 1e-6);
  arcLight = vec3(0.0);
  arcCover = 0.0;
  arcEdge = vec2(0.0);
  arcGlow = 0.0;
  arcBed = 0.0;
  arcInlaid = false;
  arcGilt = vec3(0.0);
  arcProfile = vec3(0.0);
}

// Coverage of a line. Below one pixel it dims instead of thinning, which is what keeps
// hairlines from breaking into dashes.
// The ramp is a little wider than a pixel: long, nearly straight lines show the steps of a tighter one.
const float ARC_RAMP = 1.4;
float arcLine(float d, float halfWidth, float px) {
  float ramp = px * ARC_RAMP;
  float w = max(halfWidth, 0.5 * ramp);
  return clamp((w - abs(d)) / ramp + 0.5, 0.0, 1.0) * min(1.0, halfWidth / w);
}

float arcInside(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }

float arcStage(float from, float to) { return clamp((uDraw - from) / max(to - from, 1e-4), 0.0, 1.0); }

float arcEase(float x) { x = 1.0 - x; return 1.0 - x * x * x; }

float arcHash(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }

// Reveals a full turn from `start`. x: mask, y: proximity to the travelling tip.
vec2 arcSweep(float angle, float start, float direction, float amount, float radius) {
  float travel = fract((angle - start) * direction);
  float ahead = (amount - travel) * ARC_TAU * radius;
  float mask = amount >= 1.0 ? 1.0 : amount <= 0.0 ? 0.0 : clamp(ahead / arcPxT + 0.5, 0.0, 1.0);
  float tip = exp(-max(ahead, 0.0) * 14.0) * mask * step(amount, 0.9999) * (1.0 - smoothstep(0.9, 1.0, amount));
  return vec2(mask, tip);
}

// Heat on metal that has just formed: a thin bright edge at the travelling tip, soon cold behind it.
float arcForge(float tip) { return pow(tip, 9.0) * 1.1 + tip * tip * 0.05; }

// `lean` places the point across the profile: -1 inner flank, 0 crown, 1 outer flank. `halfWidth` is
// the line's own: once it is thinner than a pixel, only the average of the profile is left to see.
void arcInk(float coverage, float lean, float halfWidth, vec3 color, float gain, float opacity) {
  vec3 light = color * gain * coverage;
  if (arcInlaid) {
    arcGilt += light;
    arcProfile += vec3(clamp(lean, -1.0, 1.0), smoothstep(1.2, 4.0, halfWidth / arcPxR), 1.0) * coverage;
  } else arcLight += light;
  arcCover = max(arcCover, coverage * opacity);
  // A hairline is partly covered all the way across; only the flank of a wider line is an edge.
  float peak = halfWidth > 0.0 ? min(1.0, halfWidth / (0.5 * ARC_RAMP * arcPxR)) : 1.0;
  arcEdge += vec2(min(coverage / peak, 1.0), 1.0) * coverage;
}

// A cut stone: four facets meeting at the centre, `p` measured from it.
float arcFacets(vec2 p, float px) {
  vec2 side = clamp(p / px + 0.5, 0.0, 1.0);
  return 0.5 + 0.38 * side.y + 0.42 * side.x;
}

void arcSpill(float d, float gain) {
  arcGlow += gain * exp(-abs(d) * 95.0);
  arcBed = max(arcBed, min(gain, 1.0) * exp(-max(abs(d), 0.0) * 420.0));
}

// Circle, optionally broken into `count` segments that each fill `fill` of their slot.
void arcCircle(float radius, float halfWidth, float count, float fill, float phase,
               float stage, float start, float direction, vec3 color, float gain) {
  float d = arcR - radius;
  float line = arcLine(d, halfWidth, arcPxR);
  if (count > 0.5) {
    float slot = abs(fract(arcA * count + phase) - 0.5);
    line *= arcInside((slot - fill * 0.5) / count * ARC_TAU * radius, arcPxT);
  }
  vec2 sweep = arcSweep(arcA, start, direction, stage, radius);
  line *= sweep.x;
  arcInk(line, d / max(halfWidth, arcPxR), halfWidth, color, gain * (1.0 + 2.4 * sweep.y), smoothstep(0.001, 0.003, halfWidth));
  arcSpill(d, gain * sweep.x * min(halfWidth * 160.0, 1.0));
}

// Graduated scale. Ticks step in one after another and grow from their base.
void arcTicks(float inner, float outer, float count, float halfWidth, float every, float reach,
              float stage, float direction, vec3 color, float gain) {
  float u = arcA * count;
  float i = floor(u + 0.5);
  float d = (u - i) / count * ARC_TAU * arcR;
  float major = step(mod(i + 0.5, every), 1.0);
  float order = fract(i / count * direction + 1.0);
  float local = clamp((stage * 1.12 - order) / 0.12, 0.0, 1.0);
  float tip = mix(outer, reach, major);
  tip = inner + (tip - inner) * arcEase(local);
  float lo = min(inner, tip), hi = max(inner, tip);
  float body = arcInside(max(lo - arcR, arcR - hi), arcPxR) * step(0.001, local);
  // Once ticks crowd to a couple of pixels, settle on their average rather than let them beat.
  float spacing = ARC_TAU * arcR / count;
  float line = mix(arcLine(d, halfWidth * mix(1.0, 1.7, major), arcPxT),
                   min(2.0 * halfWidth / spacing, 1.0), smoothstep(0.33, 0.6, arcPxT / spacing));
  float fresh = (1.0 - local) * step(0.001, local);
  arcInk(line * body, 0.0, halfWidth, color, gain * mix(0.62, 1.0, major) * (1.0 + 2.0 * fresh), 0.35);
}

// Repeated small markers. shape 0 is a lozenge, 1 a tapered hand aimed outward.
void arcNodes(float radius, float count, float phase, float size, int shape,
              float stage, vec3 color, float gain) {
  float u = arcA * count - phase;
  float i = floor(u + 0.5);
  vec2 q = vec2((u - i) / count * ARC_TAU * arcR, arcR - radius);
  float order = fract((i + 0.5) / count + 1.0);
  float local = arcEase(clamp((stage * 1.4 - order) / 0.4, 0.0, 1.0));
  float s = size * local;
  float px = max(arcPxR, arcPxT);
  float d, facet;
  if (shape == 0) {
    d = (abs(q.x) * 1.5 + abs(q.y) - s) * 0.5547;
    facet = arcFacets(q, px);
  } else {
    float along = q.y / max(s, 1e-4);
    d = max(abs(q.x) - size * 0.075 * (1.0 - along), max(-q.y, q.y - s));
    // Ground to a ridge along its length: one flank takes the light, the other falls away.
    facet = mix(0.34, 1.1, clamp(q.x / px + 0.5, 0.0, 1.0));
  }
  float body = arcInside(d, px) * step(0.001, local);
  arcInk(body, 0.0, 0.0, color, gain * facet * (1.0 + 1.5 * (1.0 - local)), 0.95);
  arcSpill(max(d, 0.0), gain * local * 0.8);
}

// Eccentric track with a body travelling along it. The body leaves a wake: the line is heaviest just
// behind it and thins away around the turn, and the track stays open ahead of it.
void arcOrbit(vec2 centre, float radius, float halfWidth, float size, float turn, float direction,
              float gap, float stage, vec3 color, float gain) {
  vec2 q = arcP - centre;
  float d = length(q) - radius;
  float angle = fract(arcTurn(q) + 1.0);
  float lag = fract((turn - angle) * direction + 1.0);
  float wake = exp(-lag * 4.2);
  float circle = ARC_TAU * radius;
  vec2 sweep = arcSweep(angle, turn, -direction, stage, radius);
  float open = arcInside(size * 2.6 - lag * circle, arcPxT) * arcInside((lag - 1.0 + gap) * circle, arcPxT);
  float line = arcLine(d, halfWidth * mix(0.4, 1.0, wake), arcPxR) * open * sweep.x;
  float crown = 1.0 - 0.45 * min(abs(d) / max(halfWidth, arcPxR), 1.0);
  arcInk(line, 0.0, 0.0, color, gain * crown * mix(0.3, 1.0, wake) * (1.0 + 1.6 * sweep.y), 0.5);

  float along = (fract(angle - turn + 0.5) - 0.5) * circle;
  float grown = size * arcEase(clamp(stage * 4.0, 0.0, 1.0));
  float px = max(arcPxR, arcPxT);
  float body = arcInside((abs(along) * 0.6 + abs(d) - grown) * 0.857, px) * step(1e-4, stage);
  arcInk(body, 0.0, 0.0, color, gain * 1.7 * arcFacets(vec2(along * direction, d), px), 0.95);
}

// One stroke of a glyph in cell space. `t` draws it from its start. Returns the distance; `rise` is
// the radial part of the offset from the stroke's centre line.
float arcGlyphStroke(vec4 a, vec4 b, vec2 q, float t, out float rise) {
  if (a.x < 1.5) {                       // segment: from yz to (w, b.x)
    vec2 p0 = a.yz, p1 = mix(a.yz, vec2(a.w, b.x), t);
    vec2 e = p1 - p0;
    float h = clamp(dot(q - p0, e) / max(dot(e, e), 1e-5), 0.0, 1.0);
    q -= p0 + e * h;
    rise = q.y;
    return length(q);
  }
  if (a.x < 2.5) {                       // arc: centre yz, radius w, start and sweep in turns
    vec2 v = q - a.yz;
    float s = b.y * t;
    float angle = fract(arcTurn(v) - b.x + 2.0);
    float l = max(length(v), 1e-4);
    rise = (l - a.w) * v.y / l;
    if (angle <= s) return abs(l - a.w);
    vec2 p0 = a.w * vec2(cos(b.x * ARC_TAU), sin(b.x * ARC_TAU));
    float end = (b.x + s) * ARC_TAU;
    vec2 p1 = a.w * vec2(cos(end), sin(end));
    return min(length(v - p0), length(v - p1));
  }
  rise = q.y - a.z;
  q = abs(q - a.yz);                     // lozenge
  return (q.x * 1.5 + q.y - a.w * arcEase(t)) * 0.5547;
}

// A band of glyphs, resolving stroke by stroke in reading order.
void arcGlyphs(highp sampler2D alphabet, float radius, float height, float count, float offset,
               float weight, float stage, vec3 color, vec3 fresh, float gain) {
  float half_ = height * 0.5;
  if (abs(arcR - radius) > half_ * 1.25) return;
  float u = arcA * count;
  float i = floor(u);
  vec2 q = vec2(-(u - i - 0.5) / count * ARC_TAU * radius, arcR - radius) / half_;
  float px = max(arcPxR, arcPxT) / half_;
  float order = fract(1.0 - (i + 0.5) / count);
  float local = clamp((stage * 1.25 - order) / 0.25, 0.0, 1.0);
  if (local <= 0.0) return;
  int row = int(mod(i + offset, float(textureSize(alphabet, 0).y)));
  float ink = 0.0, d = 8.0, lean = 0.0, wide = 0.0;
  for (int k = 0; k < 6; k++) {
    vec4 a = texelFetch(alphabet, ivec2(k * 2, row), 0);
    vec4 b = texelFetch(alphabet, ivec2(k * 2 + 1, row), 0);
    if (a.x < 0.5) continue;
    float t = clamp(local * 6.0 - float(k), 0.0, 1.0);
    if (t <= 0.0) continue;
    float rise;
    float s = arcGlyphStroke(a, b, q, t, rise);
    float w = a.x > 2.5 ? 0.0 : weight * b.z;
    float mark = a.x > 2.5 ? arcInside(s, px) : arcLine(s, w, px);
    if (mark > ink) { ink = mark; wide = a.x > 2.5 ? a.w * 0.6 : w; lean = rise / max(wide, px); }
    d = min(d, max(s - w, 0.0));
  }
  float settle = smoothstep(0.55, 1.0, local);
  float uneven = mix(0.7, 1.15, arcHash(i + offset));
  arcInk(ink, lean, wide * half_, mix(fresh * 1.8, color * uneven, settle), gain, 0.95);
  arcSpill(d * half_, gain * 0.8);
}

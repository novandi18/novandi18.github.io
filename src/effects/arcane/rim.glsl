// Machined rim of a plate. Include after metal.glsl, with uPlateDraw and the FACET_* kinds defined.
varying vec4 vFacet;   // kind, distance along the facet, facet width, depth through the plate

// V-shaped cut: tips the normal on either lip and returns how much of the pixel it covers. The tilt
// goes first as the cut shrinks: below a pixel its sign would flip from one sample to the next.
float engrave(float d, float halfWidth, float px, float mask, inout float tilt) {
  float cover = arcLine(d, halfWidth, px) * mask;
  tilt += cover * clamp(d / halfWidth, -1.0, 1.0) * smoothstep(0.6, 1.6, halfWidth / px);
  return cover;
}

void main() {
  arcBegin(vPlane);
  vec2 sweep = arcSweep(arcA, 0.0, 1.0, arcEase(arcStage(uPlateDraw.x, uPlateDraw.y)), arcR);
  float s = vFacet.y, width = vFacet.z;
  float px = max(length(vec2(dFdx(s), dFdy(s))), 1e-6);
  int kind = int(vFacet.x + 0.5);

  // Tool marks run around the rim; the oxide is blotchy and thins toward the handled edges.
  float marks = mix(0.5, arcNoise(vec2(s * 1300.0, arcNoise(vPlane * 9.0) * 3.0 + vFacet.x * 7.0)), clamp(1.5 - px * 900.0, 0.0, 1.0));
  vec2 stain = vPlane * 21.0 + vFacet.w * vec2(3.1, -2.3);
  float oxide = arcNoise(stain) * 0.6 + arcNoise(stain * 2.9 + 11.0) * 0.4;
  // On a facet only a few pixels wide the stains would read as a ragged edge.
  oxide = mix(0.5, oxide, smoothstep(6.0, 26.0, width / px));
  float worn = 1.0 - smoothstep(0.0, 0.0035, min(s, width - s));

  float across = 0.0, around = 0.0;   // tilt of the engraving along the facet and along the turn
  float cut = 0.0, bare = 0.1 * oxide, rough = 0.3 + 0.16 * oxide, open = 1.0;
  vec3 glow = vec3(0.0);
  if (kind == FACET_EDGE) {
    bare = 0.95 - 0.35 * oxide;
    rough = 0.2;
  } else if (kind == FACET_SCALE) {
    // Graduated scale: long marks every tenth, inlaid with gold.
    float u = arcA * 300.0, i = floor(u + 0.5);
    float major = step(mod(i + 0.5, 10.0), 1.0), half_ = step(mod(i + 0.5, 5.0), 1.0);
    float spacing = ARC_TAU * arcR / 300.0;
    float reach = width * mix(mix(0.36, 0.52, half_), 0.74, major);
    float body = arcInside(max(width * 0.1 - s, s - reach), px);
    float legible = 1.0 - smoothstep(0.25, 0.5, arcPxT / spacing);
    float tick = engrave((u - i) * spacing, mix(0.0009, 0.0015, major), arcPxT, body * legible, around);
    cut = tick * (1.0 - 0.85 * major) + body * (1.0 - legible) * 0.12;
    bare = max(bare, tick * major);
    cut = max(cut, engrave(s - width * 0.87, 0.0009, px, 1.0, across));
  } else if (kind == FACET_CHANNEL) {
    // The recess is shadowed by its front lip and carries the thread that feeds the engraving.
    open = smoothstep(-0.2, 0.75, s / width);
    rough = 0.44;
    float slot = abs(fract(arcA * 40.0) - 0.5) / 40.0 * ARC_TAU * arcR;
    float line = arcLine(s - width * 0.56, 0.0012, px);
    float gate = smoothstep(0.007, 0.03, slot);
    float pin = arcInside((slot * 0.62 + abs(s - width * 0.56) - 0.0042) * 0.85, max(px, arcPxT));
    bare = max(bare, pin);
    // Charge moves along the thread in three slow swells.
    float swell = 0.5 + 0.5 * cos((arcA * 3.0 - uClock * 0.05) * ARC_TAU);
    float charge = (0.05 + 0.4 * swell * swell * swell) * (1.0 + 3.0 * uEnergy);
    glow = uAccent * charge * (line * gate + 0.09 * exp(-abs(s - width * 0.56) * 260.0));
  } else {
    // Rear land: a pair of fine lines around raked hatching, interrupted by a plain field.
    cut = max(engrave(s - width * 0.16, 0.0008, px, 1.0, across), engrave(s - width * 0.84, 0.0008, px, 1.0, across));
    float u = arcA * 420.0 - s / width * 1.6, i = floor(u + 0.5);
    float spacing = ARC_TAU * arcR / 420.0;
    float field = step(mod(i + 0.5, 14.0), 10.5);
    float body = arcInside(max(width * 0.3 - s, s - width * 0.7), px) * field;
    float legible = 1.0 - smoothstep(0.25, 0.5, arcPxT / spacing);
    cut = max(cut, engrave((u - i) * spacing, 0.001, arcPxT, body * legible, around));
    cut = max(cut, body * (1.0 - legible) * 0.2);
  }
  bare = max(bare, worn * 0.4 * smoothstep(0.35, 0.65, oxide));

  vec3 N = normalize(vNormalW), T = normalize(vTangentW);
  N = normalize(N + cross(N, T) * (across * 0.9 + (marks - 0.5) * 0.09) + T * (around * 0.9 + (oxide - 0.5) * 0.05));
  vec3 color = metal(vWorld, N, T, bare, rough, marks) * mix(1.0, 0.3, cut) * mix(0.3, 1.0, open) * mix(1.1, 0.5, smoothstep(0.25, 0.75, oxide)) * mix(0.7, 1.25, marks);
  color += glow + uAccent * arcForge(sweep.y);
  float fade = nearFade() * sweep.x;
  gl_FragColor = vec4(min(color, vec3(8.0)), 1.0) * fade;
}

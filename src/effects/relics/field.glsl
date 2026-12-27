// Distances to the parts of a relic, each in the part's own space. They only shade, so they may be
// a little short of the truth but never past it.
float partWidth(float t, vec2 taper, float belly) {
  float straight = mix(taper.x, taper.y, t);
  return straight + (1.0 - straight) * belly * sin(3.14159265 * t);
}

float partBar(vec3 q, vec3 size, float bevel, vec2 taper, float belly) {
  float w = partWidth(clamp(q.x / size.x * 0.5 + 0.5, 0.0, 1.0), taper, belly);
  vec3 d = abs(q) - vec3(size.x, size.yz * w) + bevel;
  return (length(max(d, 0.0)) + min(max(d.x, max(d.y, d.z)), 0.0) - bevel) * 0.92;
}

float partRound(float on, float rho, float z, vec2 radius, float sweep, vec2 section, float bevel, float rise, vec2 taper, float belly) {
  float held = clamp(on, 0.0, sweep), t = held / sweep;
  float w = partWidth(t, taper, belly);
  vec2 d = abs(vec2(rho - mix(radius.x, radius.y, t), z - rise * t)) - section * vec2(w, min(1.0, 0.45 + 0.55 * w)) + bevel;
  float side = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - bevel;
  float past = min(abs(on - held), 1.5) * rho;
  return past > 0.0 ? length(vec2(past, max(side, 0.0))) : side;
}

float partArc(vec3 q, vec2 radius, float sweep, vec2 section, float bevel, float rise, vec2 taper, float belly, int turns) {
  float angle = q.y == 0.0 && q.x == 0.0 ? 0.0 : atan(q.y, q.x), rho = length(q.xy), best = 9.0;
  for (int k = 0; k < turns; k++) {
    // The first round looks back past the start, the others along the ramp.
    float on = angle + (float(k) - (angle < 0.0 ? 0.0 : 1.0)) * 6.28318531;
    best = min(best, partRound(on, rho, q.z, radius, sweep, section, bevel, rise, taper, belly));
  }
  return best * 0.92;
}

// Up to one full turn. `middle` is the direction to the middle of the sweep: measured from there,
// one look finds the nearer end.
float partArcShort(vec3 q, vec2 radius, float sweep, vec2 section, float bevel, float rise, vec2 taper, float belly, vec2 middle) {
  vec2 m = vec2(dot(q.xy, middle), middle.x * q.y - middle.y * q.x);
  float on = (m.x == 0.0 && m.y == 0.0 ? 0.0 : atan(m.y, m.x)) + sweep * 0.5;
  return partRound(on, length(q.xy), q.z, radius, sweep, section, bevel, rise, taper, belly) * 0.92;
}

float partDisc(vec3 q, float radius, float thick, float bevel, float dome) {
  float rho = length(q.xy), s = min(rho / radius, 1.0);
  vec2 d = vec2(rho - radius, abs(q.z) - thick - dome * (1.0 - s * s)) + bevel;
  return (length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - bevel) * 0.9;
}

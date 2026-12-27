// The dust shell against open sky. Everything solid in front of it has already fogged itself.
uniform vec3 uCenter;

varying vec3 vWorld;

#ifdef CLEFT
uniform float uFracture;

// Two half shells, each around the half of the world it belongs to, with a gap over the fissure.
void main() {
  vec3 dir = normalize(vWorld - cameraPosition);
  float open = cleftOpen(uFracture);
  gl_FragColor = vec4(0.0);
  for (float part = -1.0; part < 2.0; part += 2.0) {
    vec3 centre = uCenter + halfShift(part, open);
    vec3 origin = cameraPosition - centre;
    vec3 at = origin - dir * dot(origin, dir);
    float miss = length(at);
    vec3 up = at / max(miss, 1e-4);
    float column = entryColumn(miss) * (1.0 + smoothstep(0.985, 1.035, miss));
    // Below ground level there is only the fissure, and open sky at its far end.
    column *= smoothstep(0.90, 0.985, miss) * smoothstep(-0.02, 0.10, part * dot(up, uAcross));
    vec4 dust = dustLight(centre, up, dir, column);
    gl_FragColor += dust * (1.0 - gl_FragColor.a);
  }
}
#else
void main() {
  vec3 dir = normalize(vWorld - cameraPosition);
  vec3 origin = cameraPosition - uCenter;
  vec3 at = origin - dir * dot(origin, dir);
  float miss = length(at);
  // The crust has no single radius: easing into the far half of the column over the height of its
  // relief leaves no outline where rock gives way to sky.
  float column = entryColumn(miss) * (1.0 + smoothstep(0.985, 1.035, miss));
  gl_FragColor = dustLight(uCenter, at / max(miss, 1e-4), dir, column);
}

#endif

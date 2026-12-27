uniform samplerCube uSkin;

varying vec3 vRest;
varying vec3 vWorld;

void main() {
  vec3 q = normalize(vRest);
  vec3 V = normalize(cameraPosition - vWorld);
  float heat = exposure(q);
  float cell = convection(q);
#ifdef CLEFT
  // Confined between the walls, the melt never cools all the way over, but it does cool in places:
  // open pools and dull banks keep the veins from closing into an even net.
  cell = 0.16 + 0.94 * cell;
#endif

#ifdef CLEFT
  // On the banks of the trench direction barely changes with depth. Slide the pattern along instead,
  // so the crust keeps its scale all the way up.
  vec3 heatAt = q;
  q = normalize(q + uAcross * (sign(dot(q, uAcross)) * (length(vRest) - CORE_RADIUS + CLEFT_GORGE) * 1.3));
#endif

  // Two advected layers cross-faded over one cycle: flow without the coordinates ever tearing.
  vec3 swirl = textureLod(uNoise, q * 0.55 + 0.17, 0.0).rga - vec3(0.5);
  float phase = uTime * 0.017;
  float a = fract(phase), b = fract(phase + 0.5);
  float blend = abs(a * 2.0 - 1.0);
  vec3 qa = q + swirl * (a - 0.5) * 0.34, qb = q.yzx + swirl.yzx * (b - 0.5) * 0.34;
  vec4 skin = mix(texture(uSkin, qa), texture(uSkin, qb), blend);

  // Clinker: chews the straight Voronoi leads into something that has cooled and torn repeatedly.
  float grit = mix(textureLod(uNoise, qa * 5.3 + 0.2, 0.0).a, textureLod(uNoise, qb * 5.3 + 0.2, 0.0).a, blend) - 0.5;
  float fine = mix(textureLod(uNoise, qa * 14.0 + 0.6, 0.0).a, textureLod(uNoise, qb * 14.0 + 0.6, 0.0).a, blend) - 0.5;
#ifdef CLEFT
  // Seen this close, detail finer than a pixel would break the hot threads into specks.
  float foot = length(fwidth(heatAt));
  fine *= 1.0 - smoothstep(0.0007, 0.0035, foot);
  grit *= 1.0 - 0.7 * smoothstep(0.004, 0.012, foot);
#endif
  // Folding with abs() instead of clamping leaves islands of cooler crust inside the wide leads.
  float edge = skin.r + grit * 0.15 + fine * 0.05;
  float raft = abs(edge);
  float chip = abs(skin.g + grit * 0.10 + fine * 0.16);

  // Black rafts cover most of the melt. Leads between them open where convection wells up, and cool
  // smoothly toward each bank, so every vein carries the whole ramp instead of one flat colour.
  float melt = clamp(heat * (0.35 + 0.95 * cell) + (skin.a - 0.5) * 0.7, 0.0, 1.0);
  float wide = mix(0.03, 0.17, melt * melt);
  float x = raft / wide, y = chip / (wide * 0.8);
  float lead = max(exp(-x * x), 0.5 * exp(-1.1 * x));
  float leadFine = max(exp(-y * y), 0.5 * exp(-1.5 * y));
  // Scum drifts on the open melt: thin dark skins stretched along the current.
  float scum = smoothstep(0.30, 0.72, skin.b + fine * 0.9);
  float t = max(lead * mix(0.92, 0.5, scum), leadFine * (0.42 + 0.30 * melt)) * (0.50 + 0.54 * melt);
  // The hottest threads run along the very line where a raft last tore.
#ifdef CLEFT
  float line = raft / max(0.026, 2.0 * fwidth(edge));
  t += 0.24 * exp(-line * line) * melt * (1.0 - 0.5 * scum);
#else
  float line = raft / max(0.016, 0.9 * fwidth(edge));
  t += 0.34 * exp(-line * line) * melt * (1.0 - 0.5 * scum);
#endif
  t *= 1.0 + 0.06 * uPulse * heat;

  // Raft tops are not dead: pores glow where the melt is just beneath them.
  float relief = max(0.25 + 1.5 * skin.b * skin.b + fine, 0.0);
  t = max(t, (0.05 + 0.19 * melt) * smoothstep(0.1, 1.3, relief));
  vec3 color = heatRamp(min(t, 1.0)) * (0.55 + 0.45 * smoothstep(0.1, 0.5, heat));

  // Cooled skin still catches the seam wherever the crust above it is gone.
  vec3 L;
#ifdef CLEFT
  q = heatAt;
#endif
  vec3 seam = seamIrradiance(vWorld, normalize(q + (skin.b - 0.5) * 0.5 * V), L);
#ifdef CLEFT
  seam *= 0.4;
#endif
  color += seam * 0.012 * heat * relief * (1.0 - lead);
  gl_FragColor = vec4(color, 1.0);
}

// Dust held close to the broken surface: closed-form columns through a thin exponential shell.
// The rock fogs itself up to its own distance and the shell fills in open sky, so a slab floating
// in front of the limb never has the limb drawn across it.

#ifdef CLEFT
const float DUST_DENSITY = 1.5;
const float SCALE_HEIGHT = 0.0105;
const float GRAZING = 0.1284;
#else
const float DUST_DENSITY = 1.3;
const float SCALE_HEIGHT = 0.013;
const float GRAZING = 0.1429;  // sqrt(pi / 2 * SCALE_HEIGHT): half the column of a tangent ray
#endif

// Premultiplied light and cover of a dust column seen along `dir`, above the ground at `up`.
vec4 dustLight(vec3 center, vec3 up, vec3 dir, float column) {
  // Lit only where the star clears the horizon, with a little bleed past the terminator.
#ifdef CLEFT
  // Seen from the night side, a star just below the limb still sets the whole height of the dust alight.
  float lit = smoothstep(-0.36, 0.04, dot(up, uSunDir));
#else
  float lit = smoothstep(-0.16, 0.5, dot(up, uSunDir));
#endif
  float forward = 0.35 + 1.4 * pow(clamp(dot(dir, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 6.0);
  vec3 L;
#ifdef CLEFT
  // Sampled a little below ground: the fissure's light skims the dust, and right beside it would flare.
  vec3 seam = seamIrradiance(center + up * 0.8, up, L);
#else
  vec3 seam = seamIrradiance(center + up, up, L);
#endif
#ifdef CLEFT
  // An ember rim: the star is right behind the world and burns through the dust along its limb.
  forward = 0.3 + 5.5 * pow(clamp(dot(dir, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 14.0);
  // The longer the light has travelled through the dust, the redder it arrives.
  vec3 inscatter = uSunColor * mix(vec3(0.62, 0.10, 0.09), vec3(0.72, 0.27, 0.15), lit) * lit * lit * forward + seam * vec3(0.9, 0.75, 0.7) * 0.03;
  inscatter += vec3(0.070, 0.040, 0.085);
#else
  vec3 inscatter = uSunColor * vec3(0.43, 0.27, 0.45) * lit * lit * forward + seam * vec3(0.8, 0.8, 0.7) * 0.03;
  // The nebula lights the dust all the way round, so the night side still parts from the black sky.
  inscatter += vec3(0.105, 0.082, 0.190);
#endif
  float absorbed = 1.0 - exp(-DUST_DENSITY * column);
  return vec4(inscatter * absorbed, absorbed * 0.5);
}

// Column a ray picks up on its way in, if it passes the centre at distance `miss`.
float entryColumn(float miss) {
  float steep = sqrt(max(1.0 - miss * miss, 0.0));
  return exp(-max(miss - 1.0, 0.0) / SCALE_HEIGHT) / (steep / SCALE_HEIGHT + 1.0 / GRAZING);
}

// Column between the camera and rock at `radius`, whose view ray climbs at cosine `climb`.
float dustColumn(float radius, float climb) {
  float entry = entryColumn(radius * sqrt(max(1.0 - climb * climb, 0.0)));
  if (radius < 1.0) return entry;
  float above = exp((1.0 - radius) / SCALE_HEIGHT) / (abs(climb) / SCALE_HEIGHT + 1.0 / GRAZING);
  // Past the tangent point: the whole crossing, less the part still behind the rock.
  return climb >= 0.0 ? above : max(2.0 * entry - above, 0.0);
}

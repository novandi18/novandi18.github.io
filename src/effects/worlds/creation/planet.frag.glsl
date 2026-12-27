varying vec3 vWorld;

uniform samplerCube uAlbedo;    // rgb gamma-2 albedo, a coast signal (0.5 = waterline)
uniform samplerCube uRelief;    // object-space normal, a sky occlusion
uniform samplerCube uClouds;    // cloud-top normal, a thickness
uniform samplerCube uLattice;   // x ley lines, y nodes, z cirrus, w land
uniform highp sampler3D uNoise;
uniform mat3 uToGround;         // world -> ground object space
uniform mat3 uToClouds;
uniform mat3 uToCirrus;
uniform float uSeamFill;
uniform float uSunGain;
#ifdef TITLE_CLEARING
uniform float uTitle;            // 1 while the title block covers the night side
#endif

#ifdef RING_SHADOW
uniform vec4 uDial;              // axis of a band around the world, its radius
uniform float uDialHalf;         // half its height
uniform vec3 uRing;              // normal of a flat ring around the world
uniform vec2 uRingWidth;         // its inner and outer radius
uniform float uRingWhole;        // 1 while both still stand, 0 once they are gone
#endif
uniform float uGlint;            // strength of the star's reflection in open water
uniform vec3 uLandTint;          // the same country looks different by day

const float PI = 3.14159265;
const float DECK = 0.0062;      // altitude of the low cloud deck
const float ICE = 0.0125;       // altitude of the cirrus

// Air sinks over the face behind the title, so weather drifting in dissolves there. Fixed in world
// space: the clearing holds its place in the frame however long the page stays open. Unlit cloud is
// only a shade above the sea and gives the night its depth, so the clearing opens with the dusk.
float sinking(vec3 dir) {
#ifdef TITLE_CLEARING
  float east = 0.80 - 0.10 * (1.0 - smoothstep(-0.15, 0.05, dir.y));
  return (1.0 - smoothstep(east - 0.10, east + 0.10, dir.x)) * (1.0 - smoothstep(0.54, 0.76, dir.y)) *
    smoothstep(-0.40, -0.14, dir.y) * smoothstep(0.0, 0.3, dir.z) * mix(0.12, 1.0, smoothstep(-0.34, -0.10, dot(dir, uSunDir)));
#else
  return 0.0;
#endif
}

float settle(vec3 dir, float d) {
  float w = sinking(dir);
  return max(d - w * 0.85, 0.0) * (1.0 - w);
}

float thickness(vec3 dir, float lod) {
  return settle(dir, textureLod(uClouds, uToClouds * dir, lod).a);
}

// Sunlight left over by the instrument around this world. P is measured from the centre. The star is
// wide enough for the edge of a shadow to soften with the distance it has fallen.
float ringLight(vec3 P, vec3 L) {
#ifdef RING_SHADOW
  vec3 a = uDial.xyz;
  vec3 p = P - a * dot(P, a), l = L - a * dot(L, a);
  float ll = max(dot(l, l), 1e-5), pl = dot(p, l);
  float t = (-pl + sqrt(max(pl * pl - ll * (dot(p, p) - uDial.w * uDial.w), 0.0))) / ll;
  float soft = 0.004 + 0.022 * t;
  float band = 1.0 - smoothstep(uDialHalf - soft, uDialHalf + soft, abs(dot(P + L * t, a)));
  float facing = dot(L, uRing);
  t = -dot(P, uRing) / (abs(facing) < 1e-3 ? 1e-3 : facing);
  float r = length(P + L * t);
  soft = (0.004 + 0.022 * max(t, 0.0)) / max(abs(facing), 0.2);
  float flat_ = smoothstep(uRingWidth.x - soft, uRingWidth.x + soft, r) * (1.0 - smoothstep(uRingWidth.y - soft, uRingWidth.y + soft, r)) * step(0.0, t);
  return 1.0 - 0.94 * max(band, flat_) * uRingWhole;
#else
  return 1.0;
#endif
}

float cover(float d) { return smoothstep(0.03, 0.62, d); }

void main() {
  vec3 ro = cameraPosition - uCenter;
  vec3 rd = normalize(vWorld - cameraPosition);
  vec3 L = uSunDir;
  const vec3 SILVER = vec3(0.62, 0.92, 1.35);

  // Shade the exact sphere rather than the mesh, so tessellation never shows in the light.
  float b = dot(ro, rd);
  float disc = max(b * b - dot(ro, ro) + 1.0, 0.0);
  float tGround = -b - sqrt(disc);
  vec3 P = normalize(ro + rd * tGround);
  vec3 V = -rd;
  float nv = clamp(dot(P, V), 0.0, 1.0);
  float footprint = length(fwidth(P)) * 0.7071;

  // ---- Ground -------------------------------------------------------------------------------
  vec3 g = uToGround * P;
  vec4 albedoMap = texture(uAlbedo, g);
  vec4 reliefMap = texture(uRelief, g);
  vec3 mapN = normalize((reliefMap.xyz * 2.0 - 1.0) * uToGround);  // v * M == transpose(M) * v

  // Detail below the baked texel. Each band fades out before it could alias.
  float fineFade = 1.0 - smoothstep(0.0006, 0.0020, footprint);
  float grainFade = 1.0 - smoothstep(0.0004, 0.0011, footprint);
  float midFade = 1.0 - smoothstep(0.0016, 0.0050, footprint);
  vec4 n1 = texture(uNoise, g * 5.3);
  vec4 n2 = texture(uNoise, g.zxy * 13.7 + 0.37);
  float n3 = texture(uNoise, g.yzx * 29.3 + 0.71).a - 0.5;
  float detail = (n1.a - 0.5) * midFade + (n2.a - 0.5) * 0.8 * fineFade + n3 * 0.8 * grainFade;

  // Re-threshold the bilinear coast signal so the shoreline is crisp at any magnification.
  float coast = (albedoMap.a - 0.5) + detail * 0.045;
  float aa = max(fwidth(coast), 1e-4);
  float land = smoothstep(-aa, aa, coast);

  vec3 albedo = albedoMap.rgb * albedoMap.rgb * mix(vec3(1.0), uLandTint, land);
  albedo *= 1.0 + detail * mix(0.25, 1.9, land);

  vec3 bumpDir = vec3(n1.a, n2.a, n1.r) - vec3(n2.r, n1.a, n2.a);
  bumpDir += n3 * grainFade * vec3(1.0, -1.0, 1.0);
  bumpDir -= P * dot(bumpDir, P);
  vec3 N = normalize(mix(P, mapN, mix(0.35, 1.0, land)) + bumpDir * 0.42 * land * midFade);

  float sunUp = dot(P, L);
  float past = ringLight(P, L);
  vec3 sunHere = uSunColor * uSunGain * sunTransmittance(P, L) * past;

  // Cloud shadow: slide along the sun ray up to the deck. Softer as the sun gets lower.
  float slant = 1.0 / max(sunUp, 0.10);
  vec3 tangentSun = L - P * sunUp;
  float shade = thickness(normalize(P + tangentSun * DECK * slant), 1.5 + slant * 0.25);
  float shadow = exp(-shade * 3.4);

  float nl = max(dot(N, L), 0.0);
  float wrapGate = smoothstep(-0.04, 0.10, sunUp);
  // Skylight: scattered blue that outlives the direct sun by a few degrees past the terminator.
  float dusk = smoothstep(-0.16, 0.65, sunUp);
  vec3 sky = vec3(0.055, 0.115, 0.30) * dusk * dusk * (0.55 + 0.45 * shadow);
  float occlusion = mix(1.0, reliefMap.a, land);
  // Valleys lose some of the sun as well: their walls shadow what the normal alone cannot.
  vec3 direct = sunHere * nl * wrapGate * shadow * mix(0.55, 1.0, occlusion);
  vec3 ground = albedo * (direct / PI + sky * occlusion);

  // Ocean glint. Wind patches modulate roughness, breaking the highlight into streets.
  float water = 1.0 - land;
  float wind = n1.r * 0.6 + texture(uNoise, g * 1.7).r * 0.4;
  float rough = clamp(0.29 + (wind - 0.5) * 0.16, 0.22, 0.40);
  // Slicks and wind lanes: the glitter is a texture of the sea, never a soft lamp behind it.
  float lanes = texture(uNoise, g * vec3(4.1, 11.3, 4.1) + 0.2).b * 0.6 + n1.b * 0.4;
  float streets = 0.25 + 1.5 * smoothstep(0.32, 0.70, lanes + (n2.a - 0.5) * 0.3 * fineFade);
  vec3 waveN = normalize(P + bumpDir * 0.022 * midFade);
  ground += water * SILVER * sunHere * wrapGate * shadow * ggxSpecular(waveN, V, L, rough, 0.021) * 0.016 * uGlint * streets;
  float fresnel = 0.02 + 0.55 * pow(1.0 - nv, 5.0);
  ground += water * sky * fresnel * 0.7;

  // Seam: violet fill plus a wet reflection on open water.
  vec3 seamL;
  vec3 seamE = seamIrradiance(P + uCenter, N, seamL) * uSeamFill;
  vec3 seamSmooth = uSeamColor * uSeamPower * uSeamFill;
  float seamShade = mix(1.0, exp(-thickness(P, 1.0) * 1.8), 0.6);
  ground += (albedo + 0.012) * seamE * seamShade * occlusion;
  ground += water * seamSmooth * ggxSpecular(waveN, V, seamL, max(rough, 0.3), 0.021) * 0.12 * seamShade;

  // ---- Cloud deck ---------------------------------------------------------------------------
  vec2 deckHit = sphere(ro, rd, 1.0 + DECK);
  vec3 C = normalize(ro + rd * deckHit.x);
  vec3 cg = uToClouds * C;
  vec4 cloudMap = texture(uClouds, cg);
  float billow = (texture(uNoise, cg * 7.1).a - 0.5) * midFade + (texture(uNoise, cg.yzx * 17.3).a - 0.5) * 0.8 * fineFade
    + (texture(uNoise, cg.zxy * 31.7).a - 0.5) * 0.6 * grainFade;
  float d = settle(C, cloudMap.a);
  d = clamp(d + billow * 0.62 * smoothstep(0.02, 0.35, d) * (1.0 - 0.45 * d), 0.0, 1.0);
  float alpha = 1.0 - exp(-cover(d) * (0.35 + 4.2 * d));
  // Seen edge-on the deck is optically deeper.
  alpha = 1.0 - pow(1.0 - min(alpha, 0.995), min(1.0 / max(nv, 0.28), 2.4));

  vec3 cloudN = normalize((cloudMap.xyz * 2.0 - 1.0) * uToClouds + bumpDir * 0.10 * midFade);
  float cloudUp = dot(C, L);
  vec3 cloudTangent = L - C * cloudUp;
  // Towers shade the deck behind them: march a few steps toward the sun and compare thickness.
  float reach = 0.0035 / max(cloudUp, 0.14);
  float blocked = 0.0;
  for (int k = 1; k <= 4; k++) {
    float s = float(k) * 0.25;
    float other = thickness(normalize(C + cloudTangent * reach * s), 0.5 + s * 1.5);
    blocked += max(other - d - s * 0.10, 0.0);
  }
  float selfShadow = exp(-blocked * 1.5);
  float cnl = clamp(dot(cloudN, L) * 0.92 + 0.08 * cloudUp + 0.02, 0.0, 1.0) * smoothstep(-0.05, 0.12, cloudUp);
  vec3 cloudSun = uSunColor * uSunGain * vec3(0.93, 1.01, 1.16) * sunTransmittance(C * (1.0 + DECK), L) * past;
  float powder = 1.0 - 0.45 * exp(-d * 5.0);
  vec3 cloudLight = cloudSun * cnl * selfShadow * powder * 0.80 / PI;
  float cloudDusk = smoothstep(-0.14, 0.6, cloudUp);
  cloudLight += vec3(0.050, 0.092, 0.205) * cloudDusk * cloudDusk * (0.6 + 0.4 * powder);
  vec3 cloudSeamL;
  cloudLight += seamIrradiance(C + uCenter, cloudN, cloudSeamL) * uSeamFill * 0.42;

  // ---- Night lattice ------------------------------------------------------------------------
  vec4 lattice = texture(uLattice, g);
  float night = 1.0 - smoothstep(-0.10, 0.08, sunUp);
  // Text owns this part of the disc; the network there sinks to a murmur until the title leaves.
#ifdef TITLE_CLEARING
  float behindTitle = smoothstep(-0.27, -0.12, P.y) * (1.0 - smoothstep(0.42, 0.62, P.y)) * uTitle;
#else
  const float behindTitle = 0.0;
#endif
  float power = night * mix(0.45, 1.0, nv) * (1.0 - 0.84 * behindTitle);
  float pulse = 0.72 + 0.28 * sin(uTime * 0.35 + texture(uNoise, g * 0.6).r * 22.0);
  vec3 leyColor = mix(vec3(0.10, 0.24, 0.95), vec3(0.80, 0.46, 0.17), smoothstep(0.45, 0.75, n1.r * 0.5 + lattice.w * 0.44));
  const vec3 LAMP = vec3(1.0, 0.60, 0.25);
  ground += (leyColor * lattice.x * 0.68 * pulse + LAMP * lattice.y * lattice.y * 3.0) * power;
  // Lamps spill onto the country around them, and light the deck from below where it covers them.
  vec4 below = textureLod(uLattice, g, 5.0);
  ground += (albedo * 1.5 + 0.02) * land * (LAMP * below.y * 1.6 + leyColor * below.x * 0.5) * power;
  cloudLight += (LAMP * below.y * 0.30 + vec3(0.10, 0.24, 0.95) * below.x * 0.10) * power;

  // Night fill: starlight and nebula glow, strongest from above the camera so relief stays legible,
  // plus a violet bounce off the seam's side of the sky. three's ACES curve subtracts a constant, so
  // anything below about 0.002 prints as pure black; these levels are set to land just above it.
  // The eye would adapt on the lit side, so the fill gives way there.
  float unlit = mix(1.0, 0.36, smoothstep(-0.10, 0.42, sunUp));
  float roundness = mix(0.62, 1.0, smoothstep(0.0, 0.75, nv));
  float bounce = 0.5 + 0.5 * dot(P, uSeamN);
  vec3 starlight = vec3(0.058, 0.078, 0.120) * roundness * unlit;
  vec3 arcane = uSeamColor * vec3(1.25, 1.0, 0.75) * uSeamPower * uSeamFill * 0.42 * bounce * bounce * unlit;
  const vec3 ZENITH = vec3(-0.36, 0.60, 0.71);
  // Pale shelves are compressed, or every coast would wear a halo at night.
  vec3 body = mix(albedo * 3.0 / (1.0 + 9.0 * albedo), albedo * 1.25, land) + 0.10;
  ground += body * (starlight * (0.62 + 0.38 * dot(N, ZENITH)) + arcane) * mix(0.6, 1.0, occlusion);
  cloudLight += (starlight * (0.62 + 0.38 * dot(cloudN, ZENITH)) + arcane) * (0.25 + 0.11 * d);
  // Soft shoulder: dense tops keep their modelling and stay under the bloom threshold.
  cloudLight /= 1.0 + 0.34 * dot(cloudLight, vec3(0.2126, 0.7152, 0.0722));

  vec3 color = mix(ground, cloudLight, alpha);

  // ---- Cirrus -------------------------------------------------------------------------------
  vec2 iceHit = sphere(ro, rd, 1.0 + ICE);
  vec3 I = normalize(ro + rd * iceHit.x);
  float ice = texture(uLattice, uToCirrus * I).z * (1.0 - 0.8 * sinking(I));
  float iceAlpha = clamp(ice * 0.55 / max(nv, 0.4), 0.0, 0.66);
  float iceUp = dot(I, L);
  vec3 iceSun = uSunColor * uSunGain * sunTransmittance(I * (1.0 + ICE), L) * past;
  float mu = dot(rd, L);
  vec3 iceLight = iceSun * vec3(0.90, 1.0, 1.22) * smoothstep(-0.08, 0.5, iceUp) * (0.155 + 0.12 * max(mu, 0.0));
  vec3 iceSeamL;
  iceLight += seamIrradiance(I + uCenter, I, iceSeamL) * uSeamFill * 0.30 + (starlight + arcane) * 0.24;
  color = mix(color, iceLight, iceAlpha);

  // ---- Air ----------------------------------------------------------------------------------
  vec2 air = sphere(ro, rd, AIR_TOP);
  vec3 light, trans;
  scatter(ro, rd, max(air.x, 0.0), tGround, true, light, trans);
  color = color * trans + light;

  gl_FragColor = vec4(max(color, 0.0), 1.0);
}

// Patinated metal for the rings. Two lights only, both behind the gate as the camera sees it: a
// luminous line (the seam) and one distant star. The line is evaluated as a true reflection, so its
// image slides along the metal as the rings turn. Include after arcane.glsl.
uniform vec3 uKeyPosition;    // centre of the luminous line
uniform vec3 uKeyAxis;        // unit direction of the line
uniform float uKeyHalf;       // half its length
uniform vec3 uKeyColor;
uniform float uKeyPower;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uFlankLeft;      // what the metal sees to either side of the line
uniform vec3 uFlankRight;

// Share of the star that reaches this point. Whoever knows what stands in its way sets it first.
float arcStar = 1.0;

float arcNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(0.0, 1.0, 57.0, 58.0) + dot(i, vec2(1.0, 57.0)) * 1.0) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}

#ifndef OWN_SURROUNDINGS
// Radiance along the reflected ray R from P. `rough` widens both lights and dims them to match;
// `starlight` scales the star, which a dull oxide scatters rather than mirrors.
vec3 surroundings(vec3 P, vec3 R, float rough, float starlight) {
  // Closest approach between the ray and the luminous line.
  vec3 w = P - uKeyPosition;
  float b = dot(R, uKeyAxis);
  float u = clamp((dot(uKeyAxis, w) - b * dot(R, w)) / max(1.0 - b * b, 1e-2), -uKeyHalf, uKeyHalf);
  vec3 to = normalize(uKeyPosition + uKeyAxis * u - P);
  float away = 2.0 - 2.0 * dot(to, R);
  float core = 0.012 + rough * rough * 0.5, haze = 0.16 + rough;
  vec3 seam = mix(uKeyColor, vec3(dot(uKeyColor, vec3(0.6))), 0.45) * exp(-away / core) * 0.9 / (1.0 + rough * rough * 14.0);
  seam += uKeyColor * 0.13 * exp(-away / haze);
  float spread = mix(140.0, 5.0, sqrt(rough));
  vec3 star = uSunColor * pow(max(dot(R, uSunDirection), 0.0), spread) * 0.55 * starlight / (1.0 + rough * rough * 9.0);
  // The two worlds fill the hemisphere behind the gate; the one ahead of it is empty sky.
  vec3 flank = mix(uFlankLeft, uFlankRight, smoothstep(-0.55, 0.55, R.x)) * (1.0 - smoothstep(-0.5, 0.35, R.z));
  return seam * uKeyPower + star + flank;
}
#else
vec3 surroundings(vec3 P, vec3 R, float rough, float starlight);
#endif

// Highlight of a lathe-turned face: tight across the tool marks, long along the radius.
float turnedLobe(vec3 N, vec3 T, vec3 V, vec3 L, float tight) {
  vec3 H = normalize(V + L + 1e-4);
  float nh = max(dot(N, H), 0.12);
  float along = dot(T, H) / (tight * nh), radial = dot(cross(N, T), H) / (1.5 * nh);
  return exp(-along * along - radial * radial);
}

// `bare` 0 is oxide-dark bronze, 1 is freshly cut gold. The oxide reflects neutrally, which keeps a
// violet reflection violet; the same light on bare gold would turn magenta.
vec3 metal(vec3 P, vec3 N, vec3 T, float bare, float rough, float marks) {
  vec3 V = normalize(cameraPosition - P);
  vec3 f0 = mix(vec3(0.21, 0.175, 0.185) * mix(0.75, 1.2, marks), uPrimary * vec3(0.95, 0.98, 1.25), bare);
  float nv = clamp(dot(N, V), 0.0, 1.0);
  vec3 fresnel = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * 0.6;
  vec3 color = surroundings(P, reflect(-V, N), rough, mix(0.35, 1.0, bare)) * fresnel;
  float tight = mix(0.1, 0.24, marks);
  // Tool marks tilt the micro-surface toward the star even where the face itself is turned away.
  color += uSunColor * arcStar * mix(vec3(0.62, 0.4, 0.2) * 0.12, uPrimary * 0.34, bare) * turnedLobe(N, T, V, uSunDirection, tight);
  return color + vec3(0.0042, 0.0032, 0.0062) * mix(0.6, 1.5, marks) + uPrimary * bare * 0.02;
}

// Light caught by an inlaid line lying in the face (N, T), across its rounded profile.
float polish(vec3 N, vec3 T, float lean, float crisp) {
  vec3 V = normalize(cameraPosition - vWorld), outward = cross(T, N);
  // Unresolved lines keep the mean of both flanks, so a ring does not change value as it approaches.
  vec3 near = surroundings(vWorld, reflect(-V, normalize(N + outward * lean * 1.9)), mix(0.85, 0.48, crisp), 1.0);
  float relief = mix(1.0, 0.72 + 0.28 * sqrt(max(1.0 - lean * lean, 0.0)), crisp);
  float turned = turnedLobe(N, T, V, uSunDirection, 0.3) * arcStar;
  return min((0.42 + 0.4 * turned) * relief + 1.6 * dot(near, vec3(0.33)), 1.9);
}

varying vec3 vWorld;
varying vec3 vCloth;
varying float vSpan;
flat varying vec3 vShred; // level, half width, number

uniform float uShredGain;

// One family of plasma threads running along `u`. `lane` counts them across the cloth, `pixel` is the
// footprint in lanes. Drawn, not sampled: magnified noise turns into silk exactly when the lens gets
// close. Every thread wanders, is lit in stretches and is torn off at its own length.
//   x radiance, y heat of the knots travelling along it
vec2 threads(float lane, float u, float v, float pixel, float family) {
  float i = floor(lane);
  vec3 h = dice(i, vShred.z * 8.0 + family), k = dice(i, vShred.z * 8.0 + family + 4.0);
  // Fewer threads survive toward the hem, and none of them end together.
  float alive = 1.0 - smoothstep(0.35, 1.0, abs(v) + 0.55 * k.x);
  alive *= smoothstep(0.02, 0.30, vSpan - 0.55 * k.y) * smoothstep(0.02, 0.30, 1.0 - vSpan - 0.55 * k.z);
  if (alive <= 0.0) return vec2(0.0);

  // Lit tongues swell where the current runs and taper to nothing between, like discharge in a tube.
  vec2 own = textureLod(uField, vec3(h.x * 3.0, u * 0.95 + uTime * 0.006, h.y), 0.0).ra;
  float wave = 0.5 + 0.5 * sin(u * (8.0 + 17.0 * k.x) + own.y * 1.6 + h.y * 40.0 + uTime * 0.12);
  float tongue = smoothstep(0.25, 1.0, wave);
  float sigma = mix(0.020, 0.060, h.z * h.z) * (0.45 + 1.5 * tongue);
  float used = max(sigma, 0.7 * pixel);
  float d = (lane - i - 0.5 - own.x * 0.24 - (h.x - 0.5) * 0.30) / used;
  // The window closes at the lane's own border, so a neighbour is never cut.
  float line = exp(-0.5 * d * d) + 0.12 / (1.0 + d * d * 0.5);
  line *= sigma / used * (1.0 - smoothstep(0.34, 0.5, abs(lane - i - 0.5)));

  float hot = wave * wave;
  hot *= hot; hot *= hot; hot *= hot; hot *= hot;
  hot *= step(0.5, k.z);
  // Heavy-tailed: a few carry the current, the rest are barely alight. Equal ones look combed.
  float carry = 0.12 + 1.6 * h.y * h.y * h.y * h.y;
  return line * alive * vec2(carry * (0.06 + 1.1 * tongue) + 1.8 * hot, hot);
}

void main() {
  float u = vCloth.x, v = vCloth.y, seed = vCloth.z, x = v * vShred.y;
  float dist = max(distance(cameraPosition, vWorld), 1e-4);
  vec3 view = (vWorld - cameraPosition) / dist;
  // Derivatives come first: past the early exit they would be undefined.
  vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)) + 1e-12);
  float pixel = length(vec2(dFdx(x), dFdy(x))) + 0.12 * length(vec2(dFdx(u), dFdy(u)));

  // Only what is about to pass the lens is alight. Seen whole and from afar, a shred is a loose scarf.
  float level = vShred.x * (1.0 - smoothstep(0.50, 1.40, dist)) * nearFade(dist * 0.55);
  // Where the cloth turns edge-on its threads would pile up into contour lines and close its outline.
  level *= smoothstep(0.12, 0.62, abs(dot(normal, view)));
  // Threads closer together than a pixel or two are a veil again; let them go before they beat.
  level *= 1.0 - smoothstep(0.35, 0.8, pixel * 44.0);
  gl_FragColor = vec4(0.0);
  if (level <= 1e-3) return;

  // Smooth half-float fields only: whatever bends a thread has to be free of texel steps.
  vec4 bend = textureLod(uField, vec3(u * 0.42 + seed * 3.0, v * 0.17 + seed, uTime * 0.003), 0.0);
  vec4 kink = textureLod(uField, vec3(u * 0.72 + seed * 7.0, v * 0.26 + 0.4, seed), 0.0);
  // Three families bent by different currents and sheared against each other: they gather into
  // strands, cross and part again. In step they would look like combed hair.
  float a = x + u * 0.05 + bend.r * 0.080 + bend.g * 0.030 + kink.r * 0.030;
  float b = x - u * 0.11 + bend.g * 0.075 - bend.b * 0.050 + kink.g * 0.030;
  float c = x + u * 0.17 - bend.r * 0.055 + bend.b * 0.085 + kink.b * 0.028;
  // Bunched along ropes the threads share, with bare stretches between them and holes eaten through.
  vec4 rope = textureLod(uNoise, vec3(a * 1.7 + seed, u * 0.20 + bend.b * 0.05, seed * 3.0), 0.0);
  float bunch = smoothstep(0.30, 0.72, rope.b);
  float holes = smoothstep(0.34, 0.62, rope.r * 0.6 + rope.g * 0.4);
  vec2 lit = threads(a * 44.0, u, v, pixel * 44.0, 1.0) * (0.25 + 1.1 * bunch)
           + threads(b * 95.0, u, v, pixel * 95.0, 2.0) * (0.06 + 1.0 * bunch);
  if (bunch > 0.25) lit += threads(c * 210.0, u, v, pixel * 210.0, 3.0) * 0.9 * (bunch - 0.25);

  // Only a breath of gas, where the threads crowd.
  float hem = (1.0 - smoothstep(0.1, 0.8, abs(v) + (rope.a - 0.5) * 0.6)) * smoothstep(0.05, 0.45, vSpan) * smoothstep(0.05, 0.45, 1.0 - vSpan);
  float gas = lit.x * (0.30 + 0.70 * holes) + 0.07 * hem * holes * bunch * bunch * rope.b;

  float across = dot(vWorld - uSeamMid, uSeamN);
  vec3 side = across < 0.0 ? SEAM_BLUE * 1.25 : SEAM_RED;
  vec3 color = mix(mix(SEAM_VIOLET, SEAM_LIGHT, clamp(0.15 + 0.9 * lit.x, 0.0, 1.0)), side, smoothstep(0.05, 0.90, abs(across)) * 0.42);
  color = mix(color, vec3(0.80, 0.72, 1.0), clamp(lit.y, 0.0, 1.0) * 0.6);

  float radiance = gas * level * uShredGain * limbClear(toSeam(cameraPosition), toSeamDir(view), dist);
  // Overlapping threads saturate softly, so a crowded strand keeps its hue and its separate lines.
  gl_FragColor = vec4(color * radiance / (1.0 + 0.22 * radiance), 0.0);
}

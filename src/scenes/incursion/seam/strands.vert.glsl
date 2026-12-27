// Fibres laid on the veils, plus the braided core bundle and the tendrils that leave it.
// All of them ride the same height field as the ray march, so they bunch where the sheet folds.

attribute vec4 aPath;   // y centre, y half length, z, kind (0..2 veil fibre, 3 core, 4 tendril)
attribute vec4 aLook;   // seed, brightness, sigma, personal deviation
attribute vec4 aExtra;  // side of the aperture, phase, tendril reach, cluster seed

varying float vAcross;
varying float vGain;
varying vec3 vColor;
varying float vHot;

uniform float uFibreGain;
uniform float uCoreGain;
uniform float uTendrilGain;

const float EXTENT = 4.6;

vec3 fibrePoint(float y) {
  float seed = aLook.x;
  vec4 own = textureLod(uField, vec3(seed, outward(y) * 0.75 - uTime * 0.026, seed * 7.31), 0.0);
  float z = aPath.z * (0.55 + 0.6 * smoothstep(0.0, 1.1, abs(y))) + own.g * 0.07;
  vec3 p = veilPoint(y, z, vec3(equal(ivec3(0, 1, 2), ivec3(int(aPath.w + 0.5)))));
  // Uneven private wander at two scales keeps neighbours from running parallel like combed hair.
  vec4 jag = textureLod(uNoise, vec3(seed * 0.9, outward(y) * 0.70 - uTime * 0.024, seed * 4.7), 0.0);
  p.x += (own.r * aLook.w + (jag.r - 0.5) * 0.16 * (0.4 + aLook.y)) * halfGap(y, z);
  p.z += (jag.a - 0.5) * 0.05;
  return p;
}

// Leaves the core, bends outward and strains toward one of the worlds. Members of a cluster share
// their first stretch and separate afterwards, which is what makes it branch.
vec3 tendrilPoint(float s) {
  float reach = aExtra.z, yc = aPath.x, seed = aLook.x;
  vec3 root = corePoint(yc, 0.02, aExtra.w, 0.10, aExtra.w * 40.0);
  float yEnd = yc + sign(yc + 1e-4) * (0.06 + 0.70 * abs(yc)) * aPath.y * s * (0.35 + 0.65 * s);
  vec3 p = vec3(mix(root.x, sign(reach) * halfGap(yEnd, aPath.z), pow(max(s, 0.0), 0.85) * abs(reach)), yEnd, mix(root.z, aPath.z, s));
  vec3 trunk = textureLod(uField, vec3(aExtra.w, s * 0.55 - uTime * 0.012, 0.5 + yc), 0.0).rgb;
  vec3 own = textureLod(uField, vec3(seed, s * 0.80 - uTime * 0.016, 0.9), 0.0).rgb;
  vec3 jag = textureLod(uNoise, vec3(aExtra.w + seed * 0.05 * s, s * 0.17 - uTime * 0.004, yc), 0.0).rag - vec3(0.5, 0.5, 0.6);
  float loose = smoothstep(0.0, 0.25, s) * (0.25 + 0.75 * min(abs(reach), 1.0));
  float free = smoothstep(aExtra.y, 1.0, s);
  return p + (trunk * vec3(0.05, 0.13, 0.08) + jag * vec3(0.10, 0.20, 0.05) + own * vec3(0.04, 0.16, 0.12) * free) * loose;
}

vec3 pathAt(float s) {
  float kind = aPath.w;
  float y = aPath.x + (s * 2.0 - 1.0) * aPath.y;
  vec3 p;
  if (kind < 2.5) p = fibrePoint(y);
  else if (kind < 3.5) p = corePoint(y, aPath.z, aLook.x, aLook.w * (1.0 + 6.0 * uAperture), aExtra.y);
  else p = tendrilPoint(s);
  return openAperture(p, kind < 3.5 ? aExtra.x : sign(aExtra.z));
}

void main() {
  float s = position.x, kind = aPath.w, seed = aLook.x;
  // The core frays as the tunnel opens: hairlines take over from the dominant filament.
  float fray = kind > 2.5 && kind < 3.5 ? smoothstep(0.02, 0.22, apertureWidth(aPath.x, 0.0)) : 0.0;
  vec3 p = pathAt(s);
  vec3 q = pathAt(s + 0.004);
  vec3 world = toWorld(p);
  vec3 tangent = toWorld(q) - world;

  float h = halfGap(p.y, p.z);
  float u = clamp(p.x / max(h, 0.05), -1.0, 1.0);
  float ends = smoothstep(0.0, 0.22, s) * smoothstep(0.0, 0.22, 1.0 - s);
  float env = seamEnvelope(p.y);
  vec4 pulse = textureLod(uNoise, vec3(seed, outward(p.y) * 0.55 - uTime * 0.075, seed * 3.7), 0.0);
  vec4 gate = textureLod(uField, vec3(p.z * 0.5 + 0.15, outward(p.y) * 0.5 - uTime * 0.022, seed * 0.12), 0.0);

  vec3 side = u < 0.0 ? SEAM_BLUE * 1.25 : SEAM_RED;
  vec3 color;
  float level, sigma = aLook.z;
  if (kind < 2.5) {
    color = mix(mix(SEAM_VIOLET, SEAM_LIGHT, 0.30), side, smoothstep(0.10, 0.60, abs(u)));
    level = uFibreGain * ends * env * smoothstep(-0.25, 0.55, gate.a) * (0.25 + 2.2 * pow(pulse.b, 4.0));
    level *= 1.0 - smoothstep(0.75, 1.0, abs(u));
    vHot = 0.0;
  } else if (kind < 3.5) {
    float waist = exp(-p.y * p.y * mix(5.0, 2.2, clamp(uPulse, 0.0, 1.0)));
    // White belongs to the intact core; the frayed ends cool to violet, never to grey.
    color = mix(mix(SEAM_LIGHT, vec3(0.62, 0.48, 1.0), waist), mix(SEAM_VIOLET, side, 0.35) * 1.6, 0.8 * fray);
    level = uCoreGain * ends * env * (0.12 + 1.7 * pulse.b * pulse.b * pulse.b) * (0.22 + 0.78 * waist);
    bool lead = aLook.y > 0.5;
    level *= lead ? (1.0 - 0.86 * fray) * (1.0 - smoothstep(0.33, 0.39, uAperture)) : smoothstep(-0.30, 0.45, gate.g) * (1.0 + 1.4 * fray);
    sigma *= 0.7 + 0.6 * waist * pulse.b;
    vHot = 1.0 - fray;
  } else {
    float fade = pow(max(1.0 - s, 0.0), 1.3) * smoothstep(0.0, 0.16, s);
    color = mix(mix(SEAM_LIGHT, SEAM_VIOLET, smoothstep(0.0, 0.35, s)), side, smoothstep(0.10, 0.75, s));
    level = uTendrilGain * fade * env * (0.25 + 1.9 * pulse.b * pulse.b * pulse.b) * smoothstep(-0.45, 0.35, gate.g);
    // A tendril rooted in the open tunnel would be squeezed flat against its wall.
    level *= 1.0 - smoothstep(0.003, 0.03, apertureWidth(aPath.x, 0.02));
    sigma *= 1.0 - 0.65 * s;
    vHot = 0.2;
  }
  // Close to the lens a line lit from end to end is a wire; there it survives as short embers.
  float lens = distance(cameraPosition, world);
  // Each ember thins as it dims: light this strong would otherwise end in a blunt stump.
  float ember = smoothstep(0.42, 0.68, pulse.a), whole = smoothstep(0.35, 1.0, lens);
  level *= mix(1.6 * ember * ember, 1.0, whole);
  sigma *= mix(0.25 + 0.75 * ember, 1.0, whole);
  float gain;
  gl_Position = ribbonPosition(world, tangent, position.y, EXTENT, sigma, 0.62, kind > 2.5 && kind < 3.5 ? 1.5 : 1.2, gain);
  vAcross = position.y * EXTENT;
  vGain = gain * level * aLook.y * (kind > 2.5 && kind < 3.5 ? 1.0 - 0.45 * fray : gasPower() * 1.25) * nearFade(lens);
  vColor = color;
}

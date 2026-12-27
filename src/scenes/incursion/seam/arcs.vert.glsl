// Lightning thrown by the core at both limbs. The polylines are fixed; each strike picks a new foot
// point, bows differently and rolls the bolt around its own axis, so repeats are not recognisable.

attribute vec4 aPoint;  // u from the core to the struck world, then offset from the straight axis
attribute vec4 aBefore;
attribute vec4 aAfter;
attribute vec4 aInfo;   // edge side, weight (1 trunk .. 0.2 twig), arc index, growth order

varying float vAcross;
varying vec3 vColor;

uniform vec4 uArc[ARC_COUNT]; // foot y, foot z, side, period offset
uniform float uArcGain;

const float EXTENT = 4.6;
const float PERIOD = 10.0;

vec3 boltPoint(vec4 q, vec3 root, vec3 foot, vec3 bow, mat2 roll) {
  vec3 o = q.yzw * distance(foot, root) * 2.6;
  o.yz = roll * o.yz;
  // Slow drift and a bow, both zero at the ends so the bolt stays attached.
  float belly = q.x * (1.0 - q.x) * 4.0;
  vec3 drift = textureLod(uField, vec3(q.x * 0.35 + foot.y, foot.z + uTime * 0.03, 0.5), 0.0).rgb;
  return mix(root, foot, q.x) + o + (drift * 0.035 + bow) * belly;
}

void main() {
  int index = int(aInfo.z + 0.5);
  vec4 arc = uArc[index];
  float clock = uTime / PERIOD + arc.w;
  float strike = floor(clock), local = (clock - strike) * PERIOD;
  vec3 dice = fract(vec3(0.754877, 0.569840, 0.327611) * (strike + 1.0) + vec3(0.13, 0.47, 0.71) * aInfo.z);
  bool dark = arc.z > 0.0;

  // Disruption is struck on the crust that faces the viewer, above its floating plates.
  float fy = arc.x + (dice.x - 0.5) * 0.30, fz = arc.y + (dice.y - 0.5) * 0.16 + (dark ? 0.12 : 0.0);
  vec3 foot = vec3(arc.z * (halfGap(fy, fz) + (dark ? -0.03 : 0.004)), fy, fz);
  // While the tunnel is open the strikes leave from the knots at its tips, where the core still holds.
  float ry = fy * 0.35 + (dice.z - 0.5) * 0.6;
  ry = mix(ry, (ry < 0.0 ? -1.6 : 1.6) * uAperture, smoothstep(0.02, 0.20, uAperture));
  vec3 root = corePoint(ry, 0.02, 0.3, 0.05, 1.0);
  root = openAperture(root, arc.z);
  float a = dice.z * 6.2831853;
  mat2 roll = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec3 bow = vec3(0.0, cos(a * 2.0 + 1.0), 0.7 * sin(a * 2.0 + 1.0)) * 0.16 * distance(root, foot);

  vec3 p = toWorld(boltPoint(aPoint, root, foot, bow, roll));
  vec3 before = toWorld(boltPoint(aBefore, root, foot, bow, roll));
  vec3 after = toWorld(boltPoint(aAfter, root, foot, bow, roll));

  // Soft attack, long decay: roughly one strike a second across all arcs, never a flash.
  float rise = smoothstep(0.0, 0.55, local), fall = 1.0 - smoothstep(1.1, 2.9, local);
  float grown = smoothstep(aInfo.w * 0.45, aInfo.w * 0.45 + 0.25, local);
  // The surge feeds a few bolts, not all of them: a full crown of arcs would be neon overload.
  float fed = 0.05 + 0.55 * smoothstep(0.55, 0.9, fract(aInfo.z * 0.618034 + 0.2));
  // Closed at both ends of the period, where the bolt changes shape.
  fed *= smoothstep(0.0, 0.8, local) * (1.0 - smoothstep(PERIOD - 1.0, PERIOD - 0.05, local));
  float level = max(rise * fall * grown, fed * uPulse);
  // The last stretch burns out, so a strike lands as a fading splay of twigs, not as a cut line.
  level *= 1.0 - 0.8 * smoothstep(0.72, 1.0, aPoint.x);
  // The opened tunnel is the subject once it is wide; lightning steps back before the lens gets close.
  level *= 1.0 - smoothstep(0.27, 0.385, uAperture);
  float weight = aInfo.y;

  float gain;
  float sigma = 0.0011 * weight + 0.0003;
  gl_Position = ribbonPosition(p, after - before, aInfo.x, EXTENT, sigma, 0.60, 1.25, gain);
  // Drifting plates would hide random stretches of a bolt and leave the rest floating as loose
  // segments. Testing depth from slightly nearer keeps every strike whole from core to crust.
  float viewZ = (viewMatrix * vec4(p, 1.0)).z;
  float lifted = min(viewZ + min(dark ? 0.42 : 0.10, -0.5 * viewZ), -1e-3);
  gl_Position.z = (projectionMatrix[2][2] * lifted + projectionMatrix[3][2]) / -lifted * gl_Position.w;

  vAcross = aInfo.x * EXTENT;
  vec3 side = dark ? SEAM_RED * 1.1 + 0.03 : SEAM_BLUE * 1.3 + 0.05;
  float hot = 1.0 - smoothstep(0.45, 1.0, aPoint.x);
  // Only a live strike is white; a dying one cools through violet instead of turning grey.
  vColor = mix(side, vec3(0.62, 0.50, 1.0), (0.35 + 0.65 * hot * weight) * smoothstep(0.05, 0.55, level));
  vColor = mix(SEAM_VIOLET, vColor, smoothstep(0.0, 0.35, level));
  vColor *= level * gain * uArcGain * weight * (0.45 + 0.55 * uSeamPower) * nearFade(distance(cameraPosition, p));
}

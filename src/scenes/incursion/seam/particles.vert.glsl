// Matter torn off both limbs. Every particle is a pure function of time: it lifts off a surface,
// is drawn into the core along a stream it shares with its neighbours, then leaves along the seam.

attribute vec4 aSeed;
attribute vec4 aStream; // side (0: loose sparks behind the tunnel), origin y, origin z, stream seed

varying vec2 vUv;
varying vec3 vColor;

uniform float uSparkGain;
uniform float uStray;
uniform float uWake;

vec3 travel(float life) {
  float side = aStream.x;
  float y0 = aStream.y, z0 = aStream.z;
  float fall = smoothstep(0.0, 0.62, life);
  float leave = clamp((life - 0.28) / 0.72, 0.0, 1.0);
  float heading = y0 + (aSeed.y - 0.5) * 0.35 > 0.0 ? 1.0 : -1.0;
  float y = y0 * (1.0 - 0.35 * fall) + heading * leave * leave * (0.5 + 0.9 * aSeed.z);
  float z = mix(z0, (aSeed.x - 0.5) * 0.34, fall);
  float h = halfGap(y, z);
  vec4 f = sheetField(y, z);
  float target = h * (side * (0.05 + 0.42 * aSeed.w * aSeed.w) + 0.55 * f.g);
  float x = mix(side * h, target, fall * (0.35 + 0.65 * fall));
  // The shared part bends whole streams, the private part frays them.
  vec3 stream = textureLod(uField, vec3(aStream.w, life * 0.42 - uTime * 0.008, aStream.w * 5.3), 0.0).rgb;
  vec3 stray = textureLod(uField, vec3(aSeed.x, life * 0.25 + aSeed.y, aSeed.z), 0.0).rgb;
  float free = smoothstep(0.0, 0.45, life);
  // Each stream leans one way along the seam, so it arrives slantwise like a current, not head-on.
  float lean = (fract(aStream.w * 17.3) - 0.5) * 0.55 * fall;
  vec3 p = vec3(x, y + lean, z) + (stream * vec3(0.04, 0.15, 0.12) + stray * vec3(0.022, 0.05, 0.05) * uStray) * free;
  return openAperture(p, side);
}

// Sparks adrift along the camera's way out. They hang in clouds and follow slow bent currents.
vec3 adrift(float life) {
  float a = aStream.y + (aSeed.y - 0.5) * 0.9;
  float radius = 0.16 + 0.95 * sqrt(aSeed.x);
  vec3 p = vec3(-0.17 + cos(a) * radius, 0.03 + sin(a) * radius, aStream.z + (aSeed.w - 0.5) * 0.8);
  // Only the shared current depends on time, so a cloud drifts as one flow instead of swarming.
  vec3 current = textureLod(uField, vec3(aStream.w, life * 0.22 + aSeed.z * 0.03, aStream.w * 3.7), 0.0).rgb;
  float heading = aStream.w * 6.2831853;
  return p + vec3(cos(heading), sin(heading), 0.4) * (life - 0.5) * 0.35 + current * vec3(0.22, 0.22, 0.16);
}

vec3 place(float life) {
  vec3 p;
  if (aStream.x == 0.0) p = adrift(life); else p = toWorld(travel(life));
  return p;
}

// Direction of the current at a place, the same for every spark there. Matter falls from the limb
// toward the core, turns, and leaves along the seam; behind the tunnel one slow bend carries it all.
vec3 currentAt(vec3 world, float side) {
  vec3 s = toSeam(world);
  vec3 bend = textureLod(uField, vec3(s.xy * 0.34 + 0.13, s.z * 0.30 - uTime * 0.004), 0.0).rgb;
  vec3 d = vec3(0.35, 0.80, 0.30) + bend * 0.9;
  if (side != 0.0) {
    float outer = smoothstep(0.15, 0.95, abs(s.x) / max(halfGap(s.y, s.z), 0.05));
    d = vec3(-side * mix(0.15, 1.0, outer), (s.y < 0.0 ? -1.0 : 1.0) * mix(1.0, 0.35, outer), 0.0) + bend * 0.9;
  }
  return normalize(uSeamN * d.x + uSeamT * d.y + uSeamB * d.z);
}

void main() {
  float span = mix(13.0, 30.0, aSeed.w);
  float life = fract(uTime / span + aSeed.x + aSeed.z * 7.0);
  vec3 p = place(life);
  vec3 q = place(min(life + 0.006, 1.0));

  vec4 v = viewMatrix * vec4(p, 1.0);
  float speed = length(q - p);
  // Streaks follow the current far more than their own path: neighbours pointing every way at once
  // read as confetti. A streak has no head, so its own direction may be turned round to agree.
  vec3 shared = currentAt(p, aStream.x);
  vec3 own = (q - p) / max(speed, 1e-6);
  own *= dot(own, shared) < 0.0 ? -1.0 : 1.0;
  vec3 along = normalize(mat3(viewMatrix) * (shared + own * 0.30));
  if (aStream.x == 0.0) speed *= 4.0; // slow drifters would otherwise look like stars
  vec3 across = cross(along, v.xyz);
  across /= max(length(across), 1e-6);

  // Heavy-tailed sizes: mostly dust, a few real sparks. Dust may not grow past a pixel up close, or
  // the whole field ends up the same size.
  float rank = pow(fract(aSeed.y * 61.7), 22.0);
  float radius = mix(0.00030, 0.00125, rank) * (aStream.x == 0.0 ? 1.7 : 1.0);
  float pixel = max(-v.z, 1e-3) * 2.0 / (projectionMatrix[1][1] * uResolution.y);
  float used = clamp(radius, 0.55 * pixel, mix(0.85, 2.0, rank) * pixel);
  float gain = min(radius * radius / (used * used), 1.0);
  float stretch = used + min(speed * (0.12 + 0.60 * aSeed.z * aSeed.z), min(0.012, mix(1.0, 9.0, aSeed.z * aSeed.z) * mix(1.0, 1.6, rank) * pixel));
  const float EXTENT = 2.6;
  v.xyz += (across * position.x * used + along * position.y * stretch) * EXTENT;
  gl_Position = projectionMatrix * v;
  vUv = position.xy * EXTENT;

  // Most matter is consumed on reaching the core; only a remnant rides the seam outward.
  float born = smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.62, 1.0, life)) * mix(1.0, 0.07, smoothstep(0.30, 0.56, life));
  float drawn = smoothstep(0.15, 0.62, life);
  vec3 origin = aStream.x < 0.0 ? vec3(0.10, 0.27, 1.0) : vec3(0.95, 0.15, 0.10);
  vec3 color = mix(origin, mix(SEAM_LIGHT, origin, 0.35), drawn);
  float level = (0.32 + 1.7 * rank) * born * (0.35 + 0.65 * seamEnvelope(dot(p - uSeamMid, uSeamT)) * 1.6);
  if (aStream.x == 0.0) {
    float across = dot(p - uSeamMid, uSeamN);
    color = mix(SEAM_LIGHT, across < 0.0 ? vec3(0.14, 0.30, 1.0) : vec3(1.0, 0.24, 0.16), smoothstep(0.0, 0.5, abs(across)) * 0.8);
    level = (0.5 + 3.0 * rank) * uWake * smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.75, 1.0, life));
  }
  vColor = color * level * gain * uSparkGain * (0.55 + 0.7 * uSeamPower) * nearFade(distance(cameraPosition, p) * 0.5);
}

// Instance placement. All motion is a closed form of time and the dramatic state,
// so any frame of the shot can be reproduced exactly.
uniform float uTime;
uniform float uShock;
uniform vec2 uResolution;
uniform vec4 uFlight;      // xy axis, z clear radius, w unused

attribute vec3 aHull;      // point of the smooth hull under this vertex
attribute vec3 aRelief;    // tilt of the relief away from the face normal, object space
attribute vec2 aSurface;   // occlusion, torn face
attribute vec4 iPlace;     // position, radius
attribute vec4 iRotation;
attribute vec4 iSpin;      // axis, radians per second
attribute vec4 iDrift;     // wander vector, phase
attribute vec4 iTraits;    // seed, ember, shade, mobility

varying vec3 vWorld;
varying vec3 vObject;
varying vec3 vRelief;
varying vec2 vSurface;
flat varying vec4 vTraits;
flat varying vec4 vPose;
flat varying vec2 vScale;  // coverage of a sub-pixel grain, radius on screen in pixels

vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

vec4 quatMul(vec4 a, vec4 b) {
  return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz));
}

void main() {
  float mobility = iTraits.w;
  vec3 centre = iPlace.xyz;
  centre += iDrift.xyz * sin(uTime * 0.11 + iDrift.w);

  // The seam draws loose rock in as it charges.
  vec3 toSeam = seamPoint(centre) - centre;
  float reach = max(length(toSeam), 1e-3);
  centre += toSeam / reach * mobility * max(uSeamPower - 0.62, 0.0) * 0.075 * exp(-reach * 1.6);

  // The shock front lifts each piece as it arrives, then lets it settle further out.
  vec3 fromCore = centre - uSeamMid;
  float range = max(length(fromCore), 1e-3);
  float behind = uShock * 2.6 - range;
  float lift = smoothstep(0.0, 0.5, behind) * (0.55 + 0.45 * exp(-max(behind, 0.0) * 2.0));
  lift *= smoothstep(0.0, 0.08, uShock);
  centre += fromCore / range * lift * mobility * 0.14 / (0.6 + range);

  // Whatever the forces above do, the camera's flight line stays clear.
  vec2 off = centre.xy - uFlight.xy;
  float axis = max(length(off), 1e-4);
  float clear = uFlight.z + iPlace.w * 1.2;
  centre.xy += off / axis * max(clear - axis, 0.0);

  float angle = iDrift.w + iSpin.w * uTime + lift * mobility * 0.7;
  vec4 pose = quatMul(vec4(iSpin.xyz * sin(angle * 0.5), cos(angle * 0.5)), iRotation);

  // Grains smaller than a pixel keep a stable footprint and lose contrast instead of flickering.
  float depth = max(-(viewMatrix * vec4(centre, 1.0)).z, 1e-3);
  float pixels = iPlace.w * projectionMatrix[1][1] * uResolution.y * 0.5 / depth;
  float grow = max(1.0, 0.75 / max(pixels, 1e-3));
  vScale = vec2(1.0 / (grow * grow), pixels);

  vec3 world = centre + turn(pose, position) * iPlace.w * grow;
  vWorld = world;
  vObject = aHull;
  vRelief = aRelief;
  vSurface = aSurface;
  vTraits = iTraits;
  vPose = pose;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}

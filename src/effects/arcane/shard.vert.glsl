// A plate that is whole until uBreak reaches its pieces. Each piece then turns about its own pivot
// and leaves along the stream. At rest `position` is used untouched, so no crack can show.
attribute vec2 aPlane;
attribute vec2 aWall;     // where a side faces on the plate, zero on the faces
attribute vec4 aPart;    // facet kind, 0..1 across it, its width, distance to the nearest crack
attribute vec4 aShard;   // pivot, seed
attribute vec4 aFate;    // tumble axis, moment the piece lets go

uniform float uBreak;
uniform float uClock;
uniform float uSpent;    // 0..1, how much of the wreckage has crumbled away
uniform vec3 uStream;    // where the wreckage is carried, in the ring's own space

varying vec2 vPlane;
varying vec2 vWall;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vTangentW;
varying vec4 vPart;
varying vec2 vBroken;    // time since this piece let go, how far it has crumbled

// No piece comes nearer to the lens than this: it is eased aside and passes whole.
const float BERTH = 1.2;

vec3 turnAbout(vec3 v, vec3 axis, float angle) {
  float c = cos(angle), s = sin(angle);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}

void main() {
  float loose = uBreak * 1.35 - aFate.w;
  float gone = max(loose, 0.0);
  float seed = aShard.w, other = fract(seed * 57.31);
  vec3 at = position, n = normal, t = vec3(-position.y, position.x, 0.0), pivot = aShard.xyz;
  // Two in five are slivers that crumble once the break is over, so the rest have room to be read one
  // by one. At the end everything does, also what never came loose, or it would be left hanging.
  float crumbled = max(smoothstep(0.26, 0.74, gone) * step(0.6, fract(seed * 91.7)), clamp((uSpent * 1.5 - other) * 2.0, 0.0, 1.0));
  if (gone > 0.0) {
    // Slow to come away, then steady: it has been pushed, not thrown.
    float travel = gone * gone / (gone + 0.22);
    float angle = travel * mix(1.6, 5.0, other) + uClock * mix(0.05, 0.22, seed) * smoothstep(0.0, 0.4, gone);
    vec3 outward = normalize(vec3(aShard.xy, 0.0));
    vec3 drift = outward * mix(0.12, 0.62, other) + aFate.xyz * 0.34 + uStream * mix(0.35, 1.7, seed);
    pivot += drift * travel;
    at = pivot + turnAbout(position - aShard.xyz, aFate.xyz, angle);
    n = turnAbout(n, aFate.xyz, angle);
    t = turnAbout(t, aFate.xyz, angle);
  }
  if (crumbled >= 1.0) at = pivot;
  vPlane = aPlane;
  vWall = aWall;
  vPart = aPart;
  vBroken = vec2(loose, crumbled);
  vec4 world = modelMatrix * vec4(at, 1.0);
  if (gone > 0.0) {
    vec3 off = (modelMatrix * vec4(pivot, 1.0)).xyz - cameraPosition;
    float far = max(length(off), 1e-3);
    world.xyz += off / far * (pow(far * far * far + BERTH * BERTH * BERTH, 1.0 / 3.0) - far) * smoothstep(0.0, 0.3, gone);
  }
  vWorld = world.xyz;
  vNormalW = mat3(modelMatrix) * n;
  vTangentW = mat3(modelMatrix) * t;
  gl_Position = projectionMatrix * viewMatrix * world;
}

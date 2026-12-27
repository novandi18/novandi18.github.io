// One moulding for every picture: `position` holds the corner it belongs to (-1..1), the profile tells
// how far outside the picture and how far in front of it a point lies. Mitres stay exact at any size.
attribute vec4 aProfile;   // outward, forward, and the same for the normal of its face
attribute vec3 aSide;      // outward direction of this side, share of the moulding's width
uniform vec2 uHalf;
uniform float uUnit;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vAt;          // along the side, across the moulding 0..1, forward
varying vec2 vOut;
void main() {
  vec3 local = vec3(position.xy * (uHalf + aProfile.x * uUnit), aProfile.y * uUnit);
  vec3 normal_ = vec3(aSide.xy * aProfile.z, aProfile.w);
  vOut = aSide.xy;
  vAt = vec3(dot(local.xy, vec2(-aSide.y, aSide.x)) / uUnit, aSide.z, aProfile.y);
  vec4 world = modelMatrix * vec4(local, 1.0);
  vWorld = world.xyz;
  vNormalW = mat3(modelMatrix) * normal_;
  gl_Position = projectionMatrix * viewMatrix * world;
}

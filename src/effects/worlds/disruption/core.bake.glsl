// Skin of the molten core, addressed by direction.
//   R  distance to the edge of a large cooling raft   G  same for the small ones
//   B  roughness of the raft surface                  A  irregular heat

vec4 bake(vec3 q) {
  vec3 w = q + 0.055 * rolledNoise3(q * 4.0, vec3(0.0, 9.1, 23.7)) + 0.022 * crag(q * 15.0) + 0.008 * crag(q * 47.0);
  float broad = rolledBorder(w * 6.2);
  float small = rolledBorder(w * 17.0 + 7.0);
  float rough = rolledRidged(q * 13.0, 5, 0.6);
  float heat = 0.5 + 0.9 * (0.6 * rolledNoise(q * 3.1 + 40.0) + 0.3 * rolledNoise(q * 8.0 + 11.0) + 0.2 * rolledNoise(q * 19.0));
  return vec4(clamp(broad * 2.0, 0.0, 1.0), clamp(small * 2.0, 0.0, 1.0), clamp(rough, 0.0, 1.0), clamp(heat, 0.0, 1.0));
}

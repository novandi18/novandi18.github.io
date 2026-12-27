// Pass 8: cloud-top normals from thickness, packed with the thickness itself.
uniform samplerCube uDensity;

float T(vec3 p) {
  float d = textureLod(uDensity, p, 0.0).x;
  return sqrt(d + 0.004);
}

vec4 bake(vec3 p) {
  vec3 t = normalize(cross(abs(p.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), p));
  vec3 b = cross(p, t);
  float dx = 0.0, dy = 0.0;
  // Two radii: crisp billow edges plus the broad slope of the towers.
  dx += (T(p + t * 0.0009) - T(p - t * 0.0009)) / 0.0018 * 0.45;
  dy += (T(p + b * 0.0009) - T(p - b * 0.0009)) / 0.0018 * 0.45;
  dx += (T(p + t * 0.0045) - T(p - t * 0.0045)) / 0.0090 * 0.55;
  dy += (T(p + b * 0.0045) - T(p - b * 0.0045)) / 0.0090 * 0.55;
  vec3 n = normalize(p - (t * dx + b * dy) * 0.0235);
  return vec4(n * 0.5 + 0.5, textureLod(uDensity, p, 0.0).x);
}

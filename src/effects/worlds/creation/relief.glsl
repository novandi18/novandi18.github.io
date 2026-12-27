// Pass 2: uneroded relief. Same layout as the crust, with mountains and coastal complexity added to x.
uniform samplerCube uCrust;

vec4 bake(vec3 p) {
  vec4 c = textureLod(uCrust, p, 0.0);
  vec3 q = p + uSeed;
  vec3 warp = vec3(0.0);
  for (int k = 0; k < 3 + uZero; k++) warp[k] = gnoise(q * 9.0 + (k == 0 ? 0.0 : k == 1 ? 31.0 : 57.0));
  float n[2];
  for (int k = 0; k < 2 + uZero; k++) {
    n[k] = fbm(k == 0 ? q * 13.0 + warp * 0.35 : q * 24.0 + 40.0, k == 0 ? 8 : 6, k == 0 ? 0.56 : 0.5);
  }
  float rough = n[0], hills = n[1];
  float crest = ridged(q * 6.2 + warp * 0.22 + 9.0, 8, 0.52);

  float h = c.x + rough * mix(0.13, 0.19, c.w);
  float land = smoothstep(-0.03, 0.16, h);
  h += land * (c.y * crest * 1.05 + (0.08 + 0.16 * c.w) * crest * crest + hills * 0.045);
  // Lowlands flatten into plains; without this every coast reads as foothills.
  h = h > 0.0 ? h * mix(0.55, 1.0, smoothstep(0.0, 0.32, h)) : h;
  return vec4(h, c.yzw);
}

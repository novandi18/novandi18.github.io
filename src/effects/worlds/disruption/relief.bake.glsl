// Pass 2 of the obsidian surface, addressed by rest direction.
//   RG  tangent-space height gradient (see tangentFrame), encoded about 0.5
//   B   distance to the nearest secondary fissure, 1.0 = 0.02 units away
//   A   height, 0 hollow .. 1 crest

uniform samplerCube uHeight;

const float GRADIENT_RANGE = 1.6;

void tangentFrame(vec3 q, out vec3 T, out vec3 B) {
  T = normalize(cross(vec3(0.301, 0.905, 0.301), q) + vec3(1e-6, 0.0, 0.0));
  B = cross(q, T);
}

float heightAt(vec3 q) { vec2 h = textureLod(uHeight, q, 0.0).rg; return h.x + h.y; }

vec4 bake(vec3 q) {
  vec3 T, B;
  tangentFrame(q, T, B);
  const float e = 0.0007;
  vec2 gradient = vec2(heightAt(q + T * e) - heightAt(q - T * e), heightAt(q + B * e) - heightAt(q - B * e)) / (2.0 * e);
  vec4 h = textureLod(uHeight, q, 0.0);
  return vec4(
    clamp(gradient / GRADIENT_RANGE * 0.5 + 0.5, 0.0, 1.0),
    clamp(h.b / 0.02, 0.0, 1.0),
    clamp((h.r + h.g) * 18.0, 0.0, 1.0));
}

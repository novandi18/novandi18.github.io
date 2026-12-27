// Shared light rig for the Incursion. Two lights only: one distant star and the seam itself.
// All colours are linear-light HDR. The uniforms come from createHeroUniforms().

#ifndef INCURSION_LIGHTING
#define INCURSION_LIGHTING

uniform vec3 uSunDir;      // unit vector pointing toward the star
uniform vec3 uSunColor;
uniform vec3 uSeamMid;     // centre of the seam, world space
uniform vec3 uSeamN;       // seam frame: across the gap, creation -> disruption
uniform vec3 uSeamT;       // seam frame: along the seam, roughly up
uniform vec3 uSeamB;       // seam frame: depth, toward the camera
uniform float uSeamHalf;   // half length of the luminous core along uSeamT
uniform vec3 uSeamColor;
uniform float uSeamPower;  // 0 dormant .. ~1.6 at ignition

// Nearest point on the seam's luminous core.
vec3 seamPoint(vec3 worldPos) {
  float h = clamp(dot(worldPos - uSeamMid, uSeamT), -uSeamHalf, uSeamHalf);
  return uSeamMid + uSeamT * h;
}

// Irradiance arriving from the seam treated as a soft line light. `L` receives its direction.
vec3 seamIrradiance(vec3 worldPos, vec3 N, out vec3 L) {
  vec3 d = seamPoint(worldPos) - worldPos;
  float dist = max(length(d), 1e-3);
  L = d / dist;
  float wrap = clamp((dot(N, L) + 0.12) / 1.12, 0.0, 1.0);
  return uSeamColor * uSeamPower * wrap / (dist * (dist + 0.35));
}

// GGX specular lobe (already multiplied by N.L).
float ggxSpecular(vec3 N, vec3 V, vec3 L, float roughness, float f0) {
  vec3 H = normalize(V + L);
  float a = max(roughness * roughness, 1e-3), a2 = a * a;
  float nh = clamp(dot(N, H), 0.0, 1.0), nl = clamp(dot(N, L), 0.0, 1.0);
  float nv = clamp(dot(N, V), 1e-3, 1.0), vh = clamp(dot(V, H), 0.0, 1.0);
  float d = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / max(3.14159265 * d * d, 1e-6);
  float k = (roughness + 1.0) * (roughness + 1.0) * 0.125;
  float G = (nl / (nl * (1.0 - k) + k)) * (nv / (nv * (1.0 - k) + k));
  float F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  return D * G * F / max(4.0 * nv, 1e-3);
}

#endif

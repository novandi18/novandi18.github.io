attribute vec4 aStar;   // index, layer, size, seed
uniform vec3 uStar[STARS];
uniform float uLight[STARS];
uniform vec2 uResolution;

varying vec2 vAt;
varying vec3 vStar;     // light, layer, seed
varying float vSmall;

void main() {
  int i = int(aStar.x + 0.5);
  vec4 centre = viewMatrix * vec4(uStar[i], 1.0);
  float light = uLight[i];
  // Radius of the star's body in the world, but never less than a pixel and a half on screen.
  float body = aStar.z * mix(0.7, 1.25, light);
  float pixel = 2.0 * -centre.z / (projectionMatrix[1][1] * uResolution.y);
  float shown = max(body, 1.5 * pixel * uResolution.y / 1440.0);
  vSmall = body / shown;
  vAt = position.xy * 14.0;
  centre.xy += vAt * shown;
  vStar = vec3(light, aStar.y, aStar.w);
  gl_Position = projectionMatrix * centre;
}

uniform vec3 uCentre;
uniform vec3 uLine;
uniform vec4 uShape;   // size, radius of a ring light, radius of the light, seed

varying vec2 vAt;
varying vec2 vAxis;
varying float vNear;

void main() {
  vec4 centre = modelViewMatrix * vec4(uCentre, 1.0);
  float scale = length(modelViewMatrix[0].xyz);
  vAt = position.xy * uShape.x;
  vAxis = (mat3(modelViewMatrix) * uLine).xy / scale;
  // A sheet of light the camera is about to pass through would cover the frame.
  vNear = smoothstep(0.25, 1.1, -centre.z / (uShape.x * scale));
  gl_Position = projectionMatrix * vec4(centre.xy + vAt * scale, centre.z, 1.0);
}

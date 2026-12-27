varying vec3 vDir;

void main() {
  // View ray through this corner, rotated into world space. The camera also gains a little on the sky,
  // far less than on the stars in front of it: with no parallax at all the last seconds of the chapter,
  // where nothing else is in frame, would play over a photograph. Levels off, so no chapter stretches it.
  vec3 gained = cameraPosition * (0.022 / (1.0 + 0.10 * length(cameraPosition)));
  vec3 ray = vec3(
    (position.x + projectionMatrix[2][0]) / projectionMatrix[0][0],
    (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1],
    -1.0);
  vDir = transpose(mat3(viewMatrix)) * ray + gained;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}

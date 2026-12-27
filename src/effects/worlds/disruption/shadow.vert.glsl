uniform vec3 uSeamMid;
uniform vec3 uSeamN;
uniform vec3 uSeamT;
uniform vec3 uSeamB;

attribute float aPlate;

void main() {
  Plate p = readPlate(int(aPlate + 0.5));
  vec4 world = modelMatrix * vec4(p.pivot + rotateBy(p.turn, position - p.pivot) + p.offset, 1.0);
  gl_Position = vec4(unrollSeam(world.xyz) * 2.0 - 1.0, 1.0);
}

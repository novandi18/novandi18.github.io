attribute vec4 aSurf;   // depth below surface, distance from rim, 0 top / 1 broken side, crack width
attribute float aPlate;

varying vec3 vRest;
varying vec3 vWorld;
varying vec3 vNormalRest;
varying vec4 vSurf;
flat varying vec4 vTurn;
#ifdef CLEFT
flat varying float vPart;
#endif
flat varying vec4 vPlate;  // seed, opening x seam proximity, distance travelled, kind

void main() {
  Plate p = readPlate(int(aPlate + 0.5));
  vec3 local = p.pivot + rotateBy(p.turn, position - p.pivot) + p.offset;
  vRest = position;
  vNormalRest = normal;
  vSurf = aSurf;
  vTurn = p.turn;
  vPlate = vec4(p.seed, p.prox * p.open, p.travel, p.kind);
#ifdef CLEFT
  vPart = p.part;
#endif
  vec4 world = modelMatrix * vec4(local, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}

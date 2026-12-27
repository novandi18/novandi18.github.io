// Rigid motion of one plate, read from the transform table built on the CPU.

uniform highp sampler2D uPlates;
uniform float uTime;
uniform float uPulse;
uniform float uFracture;

// travel: how far the piece has left its own neighbours, as opposed to the half it rides on.
struct Plate { vec3 pivot; vec3 offset; vec4 turn; float seed; float prox; float open; float kind; float travel; float part; };

#ifdef CLEFT
vec4 thenTurn(vec4 b, vec4 a) { return vec4(b.w * a.xyz + a.w * b.xyz + cross(b.xyz, a.xyz), b.w * a.w - dot(b.xyz, a.xyz)); }

// Swings a piece open with its half of the world. Shards over the gorge ride between the two.
void swingOpen(inout Plate p, float part) {
  p.part = part;
  float amount = part * cleftOpen(uFracture);
  vec4 swing = axisAngle(normalize(cross(uOpening, uAcross)), amount * CLEFT_ANGLE);
  vec3 hinge = uOpening * -HINGE_DEPTH;
  p.offset = rotateBy(swing, p.pivot + p.offset - hinge) + hinge + uAcross * (amount * CLEFT_SLIDE) - p.pivot;
  p.turn = thenTurn(swing, p.turn);
}
#endif

Plate readPlate(int id) {
  vec4 a = texelFetch(uPlates, ivec2(0, id), 0);
  vec4 b = texelFetch(uPlates, ivec2(1, id), 0);
  vec4 c = texelFetch(uPlates, ivec2(2, id), 0);
  vec4 d = texelFetch(uPlates, ivec2(3, id), 0);
  Plate p;
  p.pivot = a.xyz; p.seed = a.w; p.prox = c.w; p.kind = d.w;
  float open = clamp((uFracture - b.w) / max(1.0 - b.w, 1e-3), 0.0, 1.0);
  // Opens early and settles: the world is already broken when we arrive.
  open = 1.0 - (1.0 - open) * (1.0 - open);
  p.open = open;
  float swell = sin(uTime * d.z + d.y) * 0.65 + sin(uTime * d.z * 0.37 + d.y * 2.3) * 0.35;
  vec3 up = normalize(a.xyz);
  p.offset = b.xyz * open + up * (swell * d.x + uPulse * 0.022 * c.w * (0.5 + a.w));
  p.travel = length(p.offset);
  if (d.w > 0.5) {
    p.turn = axisAngle(normalize(c.xyz), d.y + uTime * d.z);
  } else {
    vec3 r = c.xyz * (open + swell * 0.035 * c.w);
    float angle = length(r);
    p.turn = axisAngle(r / max(angle, 1e-6), angle);
  }
#ifdef CLEFT
  swingOpen(p, d.w > 0.5 ? clamp(dot(a.xyz, uAcross) / 0.15, -1.0, 1.0) : sign(d.x));
#endif
  return p;
}

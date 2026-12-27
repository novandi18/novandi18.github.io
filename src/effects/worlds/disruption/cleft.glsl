// A world split along the plane square to uAcross and swung open about a hinge at its back.
// CLEFT_ANGLE, CLEFT_SLIDE and CLEFT_GORGE come from the scene; see forms.ts.

const float HINGE_DEPTH = 0.9;

uniform vec3 uAcross;
uniform vec3 uOpening;

// The halves part quickly, then settle.
float cleftOpen(float fracture) {
  float shut = 1.0 - clamp(fracture, 0.0, 1.0);
  return 1.0 - shut * shut;
}

// 1 where the world gapes, 0 where the hinge still holds.
float cleftFront(vec3 q) { return smoothstep(-0.75, 0.25, dot(q, uOpening)); }

// Half the width of the opening at direction q.
float cleftHalf(vec3 q, float open) {
  return open * (CLEFT_ANGLE * (HINGE_DEPTH + dot(q, uOpening)) + CLEFT_SLIDE);
}

// Where the centre of one half ends up. Each half stays part of a perfect sphere around it.
vec3 halfShift(float part, float open) {
  float angle = part * open * CLEFT_ANGLE;
  return HINGE_DEPTH * ((cos(angle) - 1.0) * uOpening + sin(angle) * uAcross) + part * open * CLEFT_SLIDE * uAcross;
}

// The melt has drained into the fissure: a trench whose banks hide behind the parted rock.
float coreRadius(vec3 q, float open) {
  float side = abs(dot(q, uAcross)) - cleftHalf(q, open);
  return CORE_RADIUS - CLEFT_GORGE * (1.0 - smoothstep(0.05, 0.16, side)) * cleftFront(q);
}

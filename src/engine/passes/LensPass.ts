import { NoBlending, ShaderMaterial, Vector2, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Distortion is local by construction: both masks fall to zero, so distant pixels are copied
// unchanged. Offsets are clamped, so the lens can never sample outside the frame.
const FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
uniform float uAspect;
uniform float uTime;
uniform vec2 uSeamA;
uniform vec2 uSeamB;
uniform float uSeamWidth;
uniform float uSeamStrength;
uniform vec2 uShockCenter;
uniform float uShockRadius;
uniform float uShockWidth;
uniform float uShockStrength;
varying vec2 vUv;

float wave(vec2 p) {
  return sin(p.y * 23.0 + uTime * 0.9 + sin(p.y * 9.0 - uTime * 0.6) * 1.7)
       * 0.6 + sin(p.y * 51.0 - uTime * 1.4 + p.x * 17.0) * 0.4;
}

void main() {
  vec2 toAspect = vec2(uAspect, 1.0);
  vec2 p = vUv * toAspect;
  vec2 offset = vec2(0.0);
  float fringe = 0.0;

  // Seam: space is drawn toward the core, with a slow heat-like shimmer.
  if (uSeamStrength > 0.0) {
    vec2 a = uSeamA * toAspect, b = uSeamB * toAspect;
    vec2 ab = b - a;
    float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    vec2 d = p - (a + ab * h);
    float dist = length(d);
    float mask = exp(-(dist * dist) / max(uSeamWidth * uSeamWidth, 1e-6));
    mask *= smoothstep(0.0, 0.18, h) * smoothstep(0.0, 0.18, 1.0 - h);
    vec2 dir = d / max(dist, 1e-4);
    offset += dir * mask * uSeamStrength * (0.55 + 0.45 * wave(p)) * smoothstep(0.0, uSeamWidth * 0.35, dist);
  }

  // Shockwave: one annular ripple, corrected for aspect so it stays circular.
  if (uShockStrength > 0.0) {
    vec2 d = p - uShockCenter * toAspect;
    float dist = length(d);
    float x = (dist - uShockRadius) / max(uShockWidth, 1e-4);
    float ring = exp(-x * x);
    offset -= d / max(dist, 1e-4) * ring * x * uShockStrength;
    fringe = ring * uShockStrength * 0.05;
  }

  // Ease the displacement out toward the frame border: there is nothing beyond it to sample, and
  // clamping alone would repeat the last row of pixels as streaks.
  vec2 border = min(vUv, 1.0 - vUv);
  float inside = smoothstep(0.0, 0.07, border.x) * smoothstep(0.0, 0.09, border.y);
  offset = clamp(offset, vec2(-0.06), vec2(0.06)) * inside / toAspect;
  fringe *= inside;
  vec2 uv = vUv - offset;
  vec3 color = texture2D(tScene, uv).rgb;
  if (fringe > 1e-5) {
    // Continuous dispersion: seven taps with overlapping spectral weights. Splitting only R and B
    // would tear fine sparks into three separate coloured copies.
    vec2 axis = normalize(vUv - uShockCenter + 1e-5) * fringe;
    vec3 sum = vec3(0.0), weight = vec3(0.0);
    for (int i = -3; i <= 3; i++) {
      float x = float(i) / 3.0;
      vec3 w = max(vec3(0.0), 1.0 - abs(vec3(x + 0.55, x, x - 0.55)) * 1.1);
      sum += texture2D(tScene, uv + axis * x).rgb * w;
      weight += w;
    }
    color = sum / weight;
  }
  // A single non-finite texel would be smeared across the frame by bloom: stop it here.
  color = min(max(color, vec3(0.0)), vec3(64.0));
  if (!(color.r + color.g + color.b < 1e4)) color = vec3(0.0);
  gl_FragColor = vec4(color, 1.0);
}
`;

/** Resolves the scene into the composer while applying localized seam lensing and the shockwave. */
export class LensPass extends Pass {
  readonly uniforms = {
    tScene: { value: null as Texture | null },
    uAspect: { value: 16 / 9 },
    uTime: { value: 0 },
    uSeamA: { value: new Vector2(0.5, 0) },
    uSeamB: { value: new Vector2(0.5, 1) },
    uSeamWidth: { value: 0.07 },
    uSeamStrength: { value: 0 },
    uShockCenter: { value: new Vector2(0.5, 0.5) },
    uShockRadius: { value: 0 },
    uShockWidth: { value: 0.09 },
    uShockStrength: { value: 0 },
  };
  private readonly material = new ShaderMaterial({
    uniforms: this.uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  });
  private readonly quad = new FullScreenQuad(this.material);

  constructor(private readonly source: () => Texture) {
    super();
  }

  override setSize(width: number, height: number): void {
    this.uniforms.uAspect.value = width / Math.max(1, height);
  }

  override render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget): void {
    this.uniforms.tScene.value = this.source();
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}

import { NoBlending, ShaderMaterial, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Runs in linear light before OutputPass. The grain is sized to roughly one 8-bit step after the
// sRGB curve, so it doubles as dither and keeps the dark nebula gradients free of banding.
const FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uSeed;
uniform float uGrain;
uniform float uVignette;
uniform float uFade;
uniform float uAspect;
varying vec2 vUv;

uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}

void main() {
  vec3 color = texture2D(tDiffuse, vUv).rgb;
  vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0);
  float falloff = 1.0 / pow(1.0 + dot(q, q) * uVignette, 2.0);
  color *= falloff * uFade;
  vec3 r = vec3(pcg(uvec3(gl_FragCoord.xy, uSeed)) >> 8u) / 16777216.0;
  vec3 r2 = vec3(pcg(uvec3(gl_FragCoord.yx + 4096.0, uSeed)) >> 8u) / 16777216.0;
  vec3 tri = r + r2 - 1.0;
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color += tri * uGrain * (0.00045 + 0.011 * pow(luma, 0.62));
  gl_FragColor = vec4(max(color, 0.0), 1.0);
}
`;

/** Film finishing: vignette, near-invisible grain, and the fade used for direct chapter jumps. */
export class GradePass extends Pass {
  readonly uniforms = {
    tDiffuse: { value: null as Texture | null },
    uSeed: { value: 0 },
    uGrain: { value: 1 },
    uVignette: { value: 0.55 },
    uFade: { value: 1 },
    uAspect: { value: 16 / 9 },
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

  override setSize(width: number, height: number): void {
    this.uniforms.uAspect.value = width / Math.max(1, height);
  }

  override render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}

import {
  ACESFilmicToneMapping,
  HalfFloatType,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SEAM } from '../scenes/incursion/shot';
import type { HeroState } from '../scenes/incursion/state';
import { compileForHdr } from '../utils/compile';
import { bump } from '../utils/math';
import type { SceneFrame } from './contracts';
import { GradePass } from './passes/GradePass';
import { LensPass } from './passes/LensPass';
import { ScenePass } from './passes/ScenePass';

const MSAA_SAMPLES = 4;

/**
 * The only owner of post-processing. Order: scene (MSAA, linear HDR) -> lens -> bloom -> grade ->
 * output (ACES + sRGB, exactly once). Shared by the site and the VFX lab so studies match the page.
 */
export class RenderPipeline {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly lens: LensPass;
  readonly grade = new GradePass();
  private readonly scenePass: ScenePass;
  private readonly output = new OutputPass();
  private readonly drawSize = new Vector2();
  private readonly projected = new Vector3();
  private frameIndex = 0;

  constructor(
    private readonly renderer: WebGLRenderer,
    scene: Scene,
    private readonly camera: PerspectiveCamera,
  ) {
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.setClearColor(0x000000, 1);

    const samples = Math.min(MSAA_SAMPLES, renderer.capabilities.maxSamples);
    this.scenePass = new ScenePass(scene, camera, samples);
    this.lens = new LensPass(() => this.scenePass.texture);
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.2, 0.72, 0.9);

    // Sized in physical pixels with ratio 1, so device pixel ratio is applied exactly once.
    this.composer = new EffectComposer(
      renderer,
      new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false }),
    );
    this.composer.setPixelRatio(1);
    for (const pass of [this.scenePass, this.lens, this.bloom, this.grade, this.output]) {
      this.composer.addPass(pass);
    }
    this.resize();
  }

  /** Compiles every material of the scene against the HDR target it will really be drawn into. */
  async compile(): Promise<void> {
    await compileForHdr(this.renderer, this.scenePass.scene, this.camera);
  }

  /** Matches every target to the renderer's actual drawing buffer. */
  resize(): Vector2 {
    this.renderer.getDrawingBufferSize(this.drawSize);
    this.composer.setSize(Math.max(1, this.drawSize.x), Math.max(1, this.drawSize.y));
    return this.drawSize;
  }

  /** Drives lensing from the dramatic state. Passing null leaves the image undistorted. */
  setHero(frame: SceneFrame, hero: HeroState | null): void {
    const u = this.lens.uniforms;
    u.uTime.value = frame.elapsedSeconds;
    if (!hero || !this.projectSeam()) {
      u.uSeamStrength.value = 0;
      u.uShockStrength.value = 0;
      return;
    }
    const calm = frame.reducedMotion ? 0 : 1;
    u.uSeamStrength.value = (0.0035 + hero.pulse * 0.009) * calm;
    u.uSeamWidth.value = 0.06 + hero.pulse * 0.03;
    u.uShockRadius.value = 0.04 + hero.shock * 1.15;
    u.uShockWidth.value = 0.05 + hero.shock * 0.07;
    u.uShockStrength.value = bump(0, 1, hero.shock) * 0.022 * calm;
  }

  render(deltaSeconds: number, freezeGrain = false): void {
    this.frameIndex = freezeGrain ? 0 : (this.frameIndex + 1) % 4096;
    this.grade.uniforms.uSeed.value = this.frameIndex;
    this.composer.render(deltaSeconds);
  }

  dispose(): void {
    for (const pass of [this.scenePass, this.lens, this.bloom, this.grade, this.output]) pass.dispose();
    this.composer.dispose();
  }

  /** Projects the seam core to screen space. False once it is beside or behind the camera. */
  private projectSeam(): boolean {
    const u = this.lens.uniforms;
    const put = (offset: number, out: Vector2): boolean => {
      const v = this.projected;
      v.set(...SEAM.t).multiplyScalar(offset);
      v.x += SEAM.mid[0];
      v.y += SEAM.mid[1];
      v.z += SEAM.mid[2];
      v.applyMatrix4(this.camera.matrixWorldInverse);
      if (v.z > -0.25) return false;
      v.applyMatrix4(this.camera.projectionMatrix);
      out.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
      return true;
    };
    return (
      put(-SEAM.halfLength, u.uSeamA.value) &&
      put(SEAM.halfLength, u.uSeamB.value) &&
      put(0, u.uShockCenter.value)
    );
  }
}

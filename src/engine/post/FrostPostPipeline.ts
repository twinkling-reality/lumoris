import * as THREE from 'three';
import type { LabTuning } from '../../types';
import type { StateInterpolator } from '../behavior/StateInterpolator';
import type { PointerTracker } from '../input/PointerTracker';
import {
  COMPOSITE_FROST_FRAGMENT,
  FROST_BLUR_FRAGMENT,
  FULLSCREEN_QUAD_VERTEX,
} from '../shaders/frostPost.glsl';

/**
 * Multi-Scale Optical Frosted-Glass Diffusion & 24fps Analog Grain Post-Processing Pipeline.
 * Renders the 3D character into a HalfFloat depth-buffered target, runs separable half & quarter
 * chromatic frost blurs, and composites cleanly onto the studio backdrop with gliding ground mist.
 */
export class FrostPostPipeline {
  public readonly presenceRT: THREE.WebGLRenderTarget;

  private readonly frostHalfA: THREE.WebGLRenderTarget;
  private readonly frostHalfB: THREE.WebGLRenderTarget;
  private readonly frostQuarterA: THREE.WebGLRenderTarget;
  private readonly frostQuarterB: THREE.WebGLRenderTarget;

  private readonly blurScene = new THREE.Scene();
  private readonly blurMat: THREE.ShaderMaterial;

  private readonly compositeScene = new THREE.Scene();
  private readonly compositeMat: THREE.ShaderMaterial;

  constructor(
    quadGeo: THREE.PlaneGeometry,
    width: number,
    height: number,
    pixelRatio: number,
    stateInterp: StateInterpolator,
    groundUv: THREE.Vector2,
    initialGroundPool: number,
    initialTuning: LabTuning
  ) {
    const { physW, physH, rayW, rayH, halfW, halfH, quarterW, quarterH } =
      this.computeSizes(width, height, pixelRatio);

    const rtOpts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };

    // Depth-buffered HalfFloat target (no Retina MSAA overhead -> locked 120 FPS; frost anti-aliases edges!)
    this.presenceRT = new THREE.WebGLRenderTarget(rayW, rayH, {
      ...rtOpts,
      depthBuffer: true,
    });
    this.frostHalfA = new THREE.WebGLRenderTarget(halfW, halfH, rtOpts);
    this.frostHalfB = new THREE.WebGLRenderTarget(halfW, halfH, rtOpts);
    this.frostQuarterA = new THREE.WebGLRenderTarget(quarterW, quarterH, rtOpts);
    this.frostQuarterB = new THREE.WebGLRenderTarget(quarterW, quarterH, rtOpts);

    this.blurMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_QUAD_VERTEX,
      fragmentShader: FROST_BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tSource: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / halfW, 1 / halfH) },
        uDirection: { value: new THREE.Vector2(1, 0) },
        uRadius: { value: 1.15 },
        uChromatic: { value: 1.05 },
      },
    });
    this.blurScene.add(new THREE.Mesh(quadGeo, this.blurMat));

    this.compositeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_QUAD_VERTEX,
      fragmentShader: COMPOSITE_FROST_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tBodyColor: { value: this.presenceRT.texture },
        tFrostMed: { value: this.frostHalfB.texture },
        tFrostWide: { value: this.frostQuarterB.texture },
        uResolution: { value: new THREE.Vector2(physW, physH) },
        uPixelRatio: { value: pixelRatio },
        uTime: { value: 0 },
        uBackdropColor: { value: stateInterp.backdropColor },
        uBackdropDarkness: { value: 0.0 },
        uOpticalFrost: { value: initialTuning.opticalFrost },
        uStateFrostMult: { value: 1.0 },
        uFilmGrain: { value: initialTuning.filmGrain },
        uFramingFull: { value: initialGroundPool },
        uGroundUv: { value: groundUv },
        uGroundScale: { value: 1.0 },
        uReleaseWave: { value: 0.0 },
        uReleaseStrength: { value: 0.0 },
        uRimAqua: { value: stateInterp.rimAqua },
        uShadowPeriwinkle: { value: stateInterp.shadowPeriwinkle },
      },
    });
    this.compositeScene.add(new THREE.Mesh(quadGeo, this.compositeMat));
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    const { physW, physH, rayW, rayH, halfW, halfH, quarterW, quarterH } =
      this.computeSizes(width, height, pixelRatio);

    this.presenceRT.setSize(rayW, rayH);
    this.frostHalfA.setSize(halfW, halfH);
    this.frostHalfB.setSize(halfW, halfH);
    this.frostQuarterA.setSize(quarterW, quarterH);
    this.frostQuarterB.setSize(quarterW, quarterH);

    this.compositeMat.uniforms.uResolution.value.set(physW, physH);
    this.compositeMat.uniforms.uPixelRatio.value = pixelRatio;
  }

  public syncUniforms(
    elapsedTime: number,
    groundPoolAlpha: number,
    groundScale: number,
    interp: StateInterpolator,
    pointer: PointerTracker,
    tuning: LabTuning
  ): void {
    const cu = this.compositeMat.uniforms;
    cu.uTime.value = elapsedTime;
    cu.uBackdropDarkness.value = interp.backdropDarkness;
    cu.uOpticalFrost.value = tuning.opticalFrost;
    cu.uStateFrostMult.value = interp.frostMult;
    cu.uFilmGrain.value = tuning.filmGrain;
    cu.uFramingFull.value = groundPoolAlpha;
    cu.uGroundScale.value = groundScale;
    cu.uReleaseWave.value = pointer.releaseWave;
    cu.uReleaseStrength.value = pointer.releaseStrength;
  }

  public renderComposite(
    renderer: THREE.WebGLRenderer,
    orthoCam: THREE.OrthographicCamera,
    frostScale: number
  ): void {
    const bu = this.blurMat.uniforms;

    // Half-res separable chromatic optical frost blur
    bu.tSource.value = this.presenceRT.texture;
    bu.uTexelSize.value.set(1 / this.frostHalfA.width, 1 / this.frostHalfA.height);
    bu.uDirection.value.set(1, 0);
    bu.uRadius.value = 0.88 + frostScale * 1.38;
    bu.uChromatic.value = 0.65 + frostScale * 1.15;
    renderer.setRenderTarget(this.frostHalfA);
    renderer.render(this.blurScene, orthoCam);

    bu.tSource.value = this.frostHalfA.texture;
    bu.uDirection.value.set(0, 1);
    renderer.setRenderTarget(this.frostHalfB);
    renderer.render(this.blurScene, orthoCam);

    // Quarter-res wide optical feather blur
    bu.tSource.value = this.frostHalfB.texture;
    bu.uTexelSize.value.set(1 / this.frostQuarterA.width, 1 / this.frostQuarterA.height);
    bu.uDirection.value.set(1, 0);
    bu.uRadius.value = 1.40 + frostScale * 2.15;
    bu.uChromatic.value = 0.90 + frostScale * 1.65;
    renderer.setRenderTarget(this.frostQuarterA);
    renderer.render(this.blurScene, orthoCam);

    bu.tSource.value = this.frostQuarterA.texture;
    bu.uDirection.value.set(0, 1);
    renderer.setRenderTarget(this.frostQuarterB);
    renderer.render(this.blurScene, orthoCam);

    // Composite frosted body onto studio backdrop
    renderer.setRenderTarget(null);
    renderer.render(this.compositeScene, orthoCam);
  }

  private computeSizes(width: number, height: number, pixelRatio: number) {
    const physW = Math.max(Math.floor(width * pixelRatio), 2);
    const physH = Math.max(Math.floor(height * pixelRatio), 2);
    const rayScale = Math.min(pixelRatio, 1.5);
    const rayW = Math.max(Math.floor(width * rayScale), 2);
    const rayH = Math.max(Math.floor(height * rayScale), 2);
    const halfW = Math.max(Math.floor(rayW * 0.5), 2);
    const halfH = Math.max(Math.floor(rayH * 0.5), 2);
    const quarterW = Math.max(Math.floor(rayW * 0.25), 2);
    const quarterH = Math.max(Math.floor(rayH * 0.25), 2);
    return { physW, physH, rayW, rayH, halfW, halfH, quarterW, quarterH };
  }

  public dispose(): void {
    this.blurMat.dispose();
    this.compositeMat.dispose();
    this.presenceRT.dispose();
    this.frostHalfA.dispose();
    this.frostHalfB.dispose();
    this.frostQuarterA.dispose();
    this.frostQuarterB.dispose();
  }
}

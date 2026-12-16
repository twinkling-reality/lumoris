import * as THREE from 'three';
import type { LabTuning } from '../../types';
import type { StateInterpolator } from '../behavior/StateInterpolator';
import type { PointerTracker } from '../input/PointerTracker';
import { CHIBI_FRAGMENT_SHADER, CHIBI_VERTEX_SHADER } from '../shaders/chibi.glsl';
import { ChibiAnimator, type ChibiAnimInputs } from './ChibiAnimator';
import { loadChibiAsset } from './chibiLoader';
import { BONE, BONE_COUNT, ChibiRig } from './ChibiRig';

export interface ChibiMaterialState {
  elapsedTime: number;
  breathPhase: number;
  bodyOffset: THREE.Vector3;
  bounceVal: number;
  joyVal: number;
  blushBoost: number;
  surpriseVal: number;
  holdVal: number;
  eyeOpen: number;
  eyeBrowTilt: number;
  eyeGlow: number;
  eyeGazeX: number;
  eyeGazeY: number;
  curiosity: number;
  eyeAsym: number;
  dizzy: number;
  ahaPulse: number;
  listenSide: number;
  listenPulse: number;
  listenPhase: number;
  speakLevel: number;
  speakPhase: number;
  workPhase: number;
  spikeAmp: number;
  jitterAmp: number;
  shimmerAmp: number;
}

/**
 * Owns the frosted-glass Dual-Quaternion Skinned Chibi mesh, its 11-bone rig,
 * skeletal animator, and shader uniforms cleanly decoupled from post-processing and particles.
 */
export class ChibiMesh {
  public readonly scene = new THREE.Scene();
  public readonly material: THREE.ShaderMaterial;
  public readonly animator = new ChibiAnimator();
  public rig: ChibiRig | null = null;

  private mesh: THREE.Mesh | null = null;
  private readonly headWorldQuat = new THREE.Vector4(0, 0, 0, 1);
  private disposed = false;

  constructor(
    stateInterp: StateInterpolator,
    pointer: PointerTracker,
    bodyOffset: THREE.Vector3,
    initialTuning: LabTuning
  ) {
    const defaultDqReal = Array.from({ length: BONE_COUNT }, () => new THREE.Vector4(0, 0, 0, 1));
    const defaultDqDual = Array.from({ length: BONE_COUNT }, () => new THREE.Vector4(0, 0, 0, 0));

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: CHIBI_VERTEX_SHADER,
      fragmentShader: CHIBI_FRAGMENT_SHADER,
      transparent: false,
      depthTest: true,
      depthWrite: true,
      side: THREE.FrontSide,
      uniforms: {
        uBoneDQReal: { value: defaultDqReal },
        uBoneDQDual: { value: defaultDqDual },
        uHeadWorldQuat: { value: this.headWorldQuat },
        uTime: { value: 0 },
        uBreathPhase: { value: 0 },
        uBreathAmp: { value: 1 },
        uBodyOffset: { value: bodyOffset },
        uThink: { value: 0 },
        uListen: { value: 0 },
        uListenSide: { value: 1 },
        uListenPulse: { value: 0 },
        uListenPhase: { value: 0 },
        uSpeak: { value: 0 },
        uSpeakLevel: { value: 0 },
        uSpeakPhase: { value: 0 },
        uWork: { value: 0 },
        uWorkPhase: { value: 0 },
        uAhaPulse: { value: 0 },
        uBounce: { value: 0 },
        uJoy: { value: 0 },
        uBlushBoost: { value: 0 },
        uSurprise: { value: 0 },
        uSpikeAmp: { value: 0 },
        uSpikeFreq: { value: 9 },
        uJitterAmp: { value: 0 },
        uShimmerAmp: { value: 0.10 },
        uContrast: { value: 1.08 },
        uStippleDensity: { value: initialTuning.stippleDensity },
        uStateStippleMult: { value: 1.0 },
        uSaturation: { value: initialTuning.colorSaturation },
        uPresenceAlpha: { value: 1.0 },
        uBackdropDarkness: { value: 0.0 },
        uRimAqua: { value: stateInterp.rimAqua },
        uCoreGold: { value: stateInterp.coreGold },
        uAccentCoral: { value: stateInterp.accentCoral },
        uShadowPeriwinkle: { value: stateInterp.shadowPeriwinkle },
        uEyesOpacity: { value: stateInterp.eyesOpacity },
        uEyeOpen: { value: 1.0 },
        uEyeBrowTilt: { value: 0.0 },
        uEyeGlow: { value: 1.0 },
        uEyeGaze: { value: new THREE.Vector2() },
        uCuriosity: { value: 0.0 },
        uEyeAsym: { value: 0.0 },
        uDizzy: { value: 0.0 },
        uPointerWorld: { value: pointer.world },
        uPointerActive: { value: 0.0 },
        uHold: { value: 0.0 },
        uTouchPoint: { value: pointer.touchPoint },
        uTouchRipple: { value: 0.0 },
        uTouchStrength: { value: 0.0 },
        uReleaseWave: { value: 0.0 },
        uReleaseStrength: { value: 0.0 },
      },
    });
  }

  public load(assetUrl: string, initialInputs: () => ChibiAnimInputs): void {
    loadChibiAsset(assetUrl)
      .then(({ geometry, bones }) => {
        if (this.disposed) {
          geometry.dispose();
          return;
        }
        const rig = new ChibiRig(bones);
        this.rig = rig;
        this.material.uniforms.uBoneDQReal.value = rig.dqReal;
        this.material.uniforms.uBoneDQDual.value = rig.dqDual;
        this.animator.update(rig, initialInputs());

        const mesh = new THREE.Mesh(geometry, this.material);
        mesh.frustumCulled = false;
        this.mesh = mesh;
        this.scene.add(mesh);
      })
      .catch((err) => {
        console.error('[ChibiMesh] Failed to load rigged chibi asset:', err);
      });
  }

  public updatePose(animInputs: ChibiAnimInputs): void {
    if (!this.rig) return;
    this.animator.update(this.rig, animInputs);
    const hq = this.rig.worldQuats[BONE.HEAD];
    this.headWorldQuat.set(hq.x, hq.y, hq.z, hq.w);
  }

  public syncUniforms(
    matState: ChibiMaterialState,
    interp: StateInterpolator,
    pointer: PointerTracker,
    tuning: LabTuning
  ): void {
    const u = this.material.uniforms;
    u.uTime.value = matState.elapsedTime;
    u.uBreathPhase.value = matState.breathPhase;
    u.uBreathAmp.value = interp.breathAmp;
    u.uThink.value = interp.thinkAmount;
    u.uListen.value = interp.listenAmount;
    u.uListenSide.value = matState.listenSide;
    u.uListenPulse.value = matState.listenPulse;
    u.uListenPhase.value = matState.listenPhase;
    u.uSpeak.value = interp.speakAmount;
    u.uSpeakLevel.value = matState.speakLevel;
    u.uSpeakPhase.value = matState.speakPhase;
    u.uWork.value = interp.workAmount;
    u.uWorkPhase.value = matState.workPhase;
    u.uAhaPulse.value = matState.ahaPulse;
    u.uBounce.value = matState.bounceVal;
    u.uJoy.value = matState.joyVal;
    u.uBlushBoost.value = matState.blushBoost;
    u.uSurprise.value = matState.surpriseVal;
    u.uSpikeAmp.value = matState.spikeAmp;
    u.uSpikeFreq.value = interp.spikeFreq;
    u.uJitterAmp.value = matState.jitterAmp;
    u.uShimmerAmp.value = matState.shimmerAmp;
    u.uContrast.value = interp.contrast;
    u.uStippleDensity.value = tuning.stippleDensity;
    u.uStateStippleMult.value = interp.stippleMult;
    u.uSaturation.value = tuning.colorSaturation;
    u.uPresenceAlpha.value = interp.presenceAlpha;
    u.uBackdropDarkness.value = interp.backdropDarkness;

    u.uEyesOpacity.value = interp.eyesOpacity;
    u.uEyeOpen.value = matState.eyeOpen;
    u.uEyeBrowTilt.value = matState.eyeBrowTilt;
    u.uEyeGlow.value = matState.eyeGlow;
    (u.uEyeGaze.value as THREE.Vector2).set(matState.eyeGazeX, matState.eyeGazeY);
    u.uCuriosity.value = matState.curiosity;
    u.uEyeAsym.value = matState.eyeAsym;
    u.uDizzy.value = matState.dizzy;

    u.uPointerActive.value = pointer.active;
    u.uHold.value = matState.holdVal;
    u.uTouchRipple.value = pointer.touchRipple;
    u.uTouchStrength.value = pointer.touchStrength;
    u.uReleaseWave.value = pointer.releaseWave;
    u.uReleaseStrength.value = pointer.releaseStrength;
  }

  public get isReady(): boolean {
    return this.mesh !== null;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    this.material.dispose();
  }
}

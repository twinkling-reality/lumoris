import * as THREE from 'three';
import { BACKDROP_CONFIGS } from '../../config/backdrops';
import {
  MOOD_PRESETS,
  findClosestMoodName,
  normalizePad,
  resolvePadToVisuals,
} from '../../config/moods';
import { ACTIVITY_MODIFIERS } from '../../config/states';
import type {
  Activity,
  BackdropMode,
  FaceMode,
  FeelOptions,
  MoodInput,
  MoodName,
  PadMood,
  RgbTuple,
} from '../../types';
import { clamp, damp, dampColor } from '../math/springs';

function mixRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/**
 * Smoothly blends orthogonal Activity weights + continuous 3D PAD Mood coordinates
 * (with optional hold duration, transition speed, and restingMood auto-return)
 * into all optical, eye, shader, and backdrop parameters with zero hard cuts.
 */
export class StateInterpolator {
  public leanZ = 0;
  public pitchBias = 0;
  public breathSpeed = 1.0;
  public breathAmp = 1.0;
  public spikeAmp = 0;
  public spikeFreq = 9.0;
  public jitterAmp = 0;
  public shimmerAmp = 0.10;
  public contrast = 1.08;
  public frostMult = 1.0;
  public stippleMult = 1.0;
  public particleEnergy = 0.72;
  public particleScatter = 0;
  public presenceAlpha = 1.0;

  public eyeOpen = 1.0;
  public eyeBrowTilt = 0.0;
  public eyeGlow = 1.0;
  public moodJoy = 0.0;
  public blushBoost = 0.0;
  public eyesOpacity: number;

  // Orthogonal Activity blend channels [0..1]
  public thinkAmount = 0;
  public listenAmount = 0;
  public speakAmount = 0;
  public workAmount = 0;
  public restAmount = 0;

  // Continuous 3D PAD coordinates (smoothed)
  public readonly currentPad: PadMood = { ...MOOD_PRESETS.calm.pad };
  private targetPad: PadMood = { ...MOOD_PRESETS.calm.pad };
  private restingPad: PadMood = { ...MOOD_PRESETS.calm.pad };
  private moodTransitionRate = 4.6;
  private moodHoldRemaining = 0;

  public readonly rimAqua = new THREE.Color(...MOOD_PRESETS.calm.visuals.rimAqua);
  public readonly coreGold = new THREE.Color(...MOOD_PRESETS.calm.visuals.coreGold);
  public readonly accentCoral = new THREE.Color(...MOOD_PRESETS.calm.visuals.accentCoral);
  public readonly shadowPeriwinkle = new THREE.Color(
    ...MOOD_PRESETS.calm.visuals.shadowPeriwinkle
  );

  public readonly backdropColor = new THREE.Color(...BACKDROP_CONFIGS.white.rgb);
  public backdropDarkness = 0.0;

  constructor(initialFaceMode: FaceMode) {
    this.eyesOpacity = initialFaceMode === 'eyes' ? 1.0 : 0.0;
  }

  public getTargetPad(): PadMood {
    return { ...this.targetPad };
  }

  public getClosestMoodName(): MoodName {
    return findClosestMoodName(this.targetPad);
  }

  public get tenseFactor(): number {
    return clamp(this.spikeAmp, 0, 1);
  }

  public setRestingMood(mood: MoodInput): void {
    this.restingPad = normalizePad(mood, this.restingPad);
    if (this.moodHoldRemaining <= 0) {
      this.targetPad = { ...this.restingPad };
    }
  }

  public feel(mood: MoodInput, options?: FeelOptions): void {
    this.targetPad = normalizePad(mood, this.targetPad);
    const over = options?.over ?? 0.45;
    this.moodTransitionRate = clamp(2.8 / Math.max(over, 0.08), 1.4, 20.0);
    this.moodHoldRemaining = options?.hold && options.hold > 0 ? options.hold : 0;
  }

  public step(
    dt: number,
    activity: Activity,
    faceMode: FaceMode,
    backdropMode: BackdropMode
  ): void {
    // Auto-return timed mood holds back to restingMood
    if (this.moodHoldRemaining > 0) {
      this.moodHoldRemaining -= dt;
      if (this.moodHoldRemaining <= 0) {
        this.moodHoldRemaining = 0;
        this.targetPad = { ...this.restingPad };
        this.moodTransitionRate = 3.2;
      }
    }

    // Smoothly step 3D PAD coordinates
    const padRate = this.moodTransitionRate;
    this.currentPad.pleasure = damp(this.currentPad.pleasure, this.targetPad.pleasure, padRate, dt);
    this.currentPad.arousal = damp(this.currentPad.arousal, this.targetPad.arousal, padRate, dt);
    this.currentPad.dominance = damp(this.currentPad.dominance, this.targetPad.dominance, padRate, dt);

    const moodVis = resolvePadToVisuals(this.currentPad);
    const actMod = ACTIVITY_MODIFIERS[activity];
    const backdrop = BACKDROP_CONFIGS[backdropMode];
    const rate = 4.6;

    // Orthogonal Activity weights
    this.thinkAmount = damp(this.thinkAmount, activity === 'thinking' ? 1.0 : 0.0, 4.6, dt);
    this.listenAmount = damp(this.listenAmount, activity === 'listening' ? 1.0 : 0.0, 4.8, dt);
    this.speakAmount = damp(this.speakAmount, activity === 'speaking' ? 1.0 : 0.0, 5.2, dt);
    this.workAmount = damp(this.workAmount, activity === 'working' ? 1.0 : 0.0, 4.8, dt);
    this.restAmount = damp(this.restAmount, activity === 'resting' ? 1.0 : 0.0, 4.0, dt);

    // Compose Activity × Mood cleanly
    const tLeanZ = moodVis.leanZ + actMod.leanZAdd;
    const tPitchBias = moodVis.pitchBias + actMod.pitchBiasAdd;
    const tBreathSpeed = clamp(moodVis.breathSpeed * actMod.breathSpeedMult, 0.45, 2.5);
    const tBreathAmp = clamp(moodVis.breathAmp * actMod.breathAmpMult, 0.55, 1.45);
    const tSpikeAmp = activity === 'resting' ? moodVis.spikeAmp * 0.15 : moodVis.spikeAmp;
    const tJitterAmp = activity === 'resting' ? moodVis.jitterAmp * 0.10 : moodVis.jitterAmp;
    const tShimmerAmp = clamp(moodVis.shimmerAmp + actMod.shimmerAdd, 0.02, 1.35);
    const tFrostMult = clamp(moodVis.frostMult * actMod.frostMult, 0.48, 1.55);
    const tStippleMult = clamp(moodVis.stippleMult * actMod.stippleMult, 0.55, 1.38);
    const tParticleEnergy = clamp(moodVis.particleEnergy * actMod.particleEnergyMult, 0.30, 2.55);
    const tParticleScatter = clamp(moodVis.particleScatter + actMod.particleScatterAdd, -0.25, 0.95);
    const tPresenceAlpha = clamp(moodVis.presenceAlpha * actMod.presenceAlphaMult, 0.76, 1.0);

    const tEyeOpen = clamp(moodVis.eyeOpen + actMod.eyeOpenAdd, 0.07, actMod.eyeOpenMax);
    const tEyeBrow = clamp(moodVis.eyeBrowTilt + actMod.eyeBrowAdd, -0.25, 0.85);
    const tEyeGlow = clamp(moodVis.eyeGlow + actMod.eyeGlowAdd, 0.85, 1.45);
    const tMoodJoy = activity === 'resting' ? 0.0 : moodVis.moodJoy;

    this.leanZ = damp(this.leanZ, tLeanZ, rate, dt);
    this.pitchBias = damp(this.pitchBias, tPitchBias, rate, dt);
    this.breathSpeed = damp(this.breathSpeed, tBreathSpeed, rate, dt);
    this.breathAmp = damp(this.breathAmp, tBreathAmp, rate, dt);
    this.spikeAmp = damp(this.spikeAmp, tSpikeAmp, 5.2, dt);
    this.spikeFreq = damp(this.spikeFreq, moodVis.spikeFreq, 4.5, dt);
    this.jitterAmp = damp(this.jitterAmp, tJitterAmp, 5.6, dt);
    this.shimmerAmp = damp(this.shimmerAmp, tShimmerAmp, 4.8, dt);
    this.contrast = damp(this.contrast, moodVis.contrast, rate, dt);
    this.frostMult = damp(this.frostMult, tFrostMult, rate, dt);
    this.stippleMult = damp(this.stippleMult, tStippleMult, rate, dt);
    this.particleEnergy = damp(this.particleEnergy, tParticleEnergy, rate, dt);
    this.particleScatter = damp(this.particleScatter, tParticleScatter, 4.8, dt);
    this.presenceAlpha = damp(this.presenceAlpha, tPresenceAlpha, 3.8, dt);

    this.eyeOpen = damp(this.eyeOpen, tEyeOpen, 6.2, dt);
    this.eyeBrowTilt = damp(this.eyeBrowTilt, tEyeBrow, 5.8, dt);
    this.eyeGlow = damp(this.eyeGlow, tEyeGlow, 5.0, dt);
    this.moodJoy = damp(this.moodJoy, tMoodJoy, 5.4, dt);
    this.blushBoost = damp(this.blushBoost, moodVis.blushBoost, 5.0, dt);
    this.eyesOpacity = damp(this.eyesOpacity, faceMode === 'eyes' ? 1.0 : 0.0, 7.0, dt);

    const tRim = mixRgb(moodVis.rimAqua, actMod.tintRim, actMod.tintMix);
    const tCore = mixRgb(moodVis.coreGold, actMod.tintCore, actMod.tintMix);
    const tCoral = mixRgb(moodVis.accentCoral, actMod.tintCoral, actMod.tintMix);
    const tShadow = mixRgb(moodVis.shadowPeriwinkle, actMod.tintShadow, actMod.tintMix);

    dampColor(this.rimAqua, tRim, 4.2, dt);
    dampColor(this.coreGold, tCore, 4.2, dt);
    dampColor(this.accentCoral, tCoral, 4.2, dt);
    dampColor(this.shadowPeriwinkle, tShadow, 4.2, dt);

    dampColor(this.backdropColor, backdrop.rgb, 5.0, dt);
    this.backdropDarkness = damp(this.backdropDarkness, backdrop.darkness, 5.0, dt);
  }
}

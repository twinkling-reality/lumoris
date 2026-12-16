import * as THREE from 'three';
import type {
  AccentKind,
  AccentOptions,
  Activity,
  FaceMode,
  IdleChoreoMode,
} from '../../types';
import type { ChibiAnimInputs } from '../character/ChibiAnimator';
import type { AudioListener } from '../input/AudioListener';
import type { PointerTracker } from '../input/PointerTracker';
import { SpringScalar, clamp, damp } from '../math/springs';
import { AccentScheduler, createEmptyAccentFrame } from './AccentScheduler';
import { GazeController } from './GazeController';
import { LocomotionController } from './LocomotionController';
import type { StateInterpolator } from './StateInterpolator';

export interface BehaviorFrameOutput {
  animInputs: ChibiAnimInputs;
  holdVal: number;
  joyVal: number;
  blushBoost: number;
  bounceVal: number;
  surpriseVal: number;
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
  groundScale: number;
}

/**
 * Coordinates the character's reactive personality by composing LocomotionController,
 * GazeController (3-tier eye-lead), and AccentScheduler (full-body one-shot gestures)
 * with touch/pet/soothe/dizzy/audio/voice/crafting physics.
 */
export class BehaviorController {
  public readonly locomotion = new LocomotionController();
  public readonly gaze = new GazeController();
  public readonly accents = new AccentScheduler();

  public elapsedTime = 0;
  public breathPhase = 0;

  private readonly holdSpring = new SpringScalar(0, 36, 11.2);
  private readonly pokeRecoil = new SpringScalar(0, 56, 11.0);
  private readonly bounceSpring = new SpringScalar(0, 88, 9.2);
  private readonly bodySpinSpring = new SpringScalar(0, 26, 7.6);

  private isWalkClick = false;
  private isHolding = false;

  // Per-activity reactive signals (all dynamic wave phases are strictly monotonic!)
  private ahaPulse = 0;
  private nextAhaAt = 4.6;
  private thinkLookSign = 1;
  private nextThinkGlanceAt = 2.8;

  private listenSide = 1;
  private listenPulse = 0;
  private listenPhase = 0;
  private listenNod = 0;
  private nextListenNodAt = 2.4;
  private nextListenSwitchAt = 0;
  private nextListenMoveNodAt = 0;

  // Speaking amplitude (.voice(level) override or built-in conversational cadence)
  private externalVoiceLevel: number | null = null;
  private speakLevel = 0;
  private speakPhase = 0;

  // Working monotonic craft weave phase
  private workPhase = 0;

  private tenseThreat = 0;
  private threatSide = 0;
  private sootheEnergy = 0;
  private sleepPeek = 0;

  private petEnergy = 0;
  private surpriseEnergy = 0;
  private dizzyEnergy = 0;
  private spinCelebration = 0;
  private lastClickAt = -10;
  private prevPointerAngle = 0;
  private hasPrevAngle = false;

  private idleChoreoMode: IdleChoreoMode = 'none';
  private idleChoreoUntil = 0;
  private nextIdleChoreoAt = 4.5;

  public get bodyOffset(): THREE.Vector3 {
    return this.locomotion.bodyOffset;
  }

  public get groundUv(): THREE.Vector2 {
    return this.locomotion.groundUv;
  }

  public get bodyX(): number {
    return this.locomotion.x;
  }

  public onActivityChanged(activity: Activity): void {
    if (activity === 'thinking') {
      this.nextAhaAt = this.elapsedTime + 3.8;
      this.nextThinkGlanceAt = this.elapsedTime + 2.6;
    } else if (activity === 'listening') {
      this.listenPulse = 0.85;
      this.listenNod = 0.9;
      this.nextListenNodAt = this.elapsedTime + 2.4;
      this.bounceSpring.velocity += 2.8;
    } else if (activity === 'speaking') {
      this.speakLevel = Math.max(this.speakLevel, 0.55);
      this.bounceSpring.velocity += 2.2;
    } else if (activity === 'working') {
      this.bounceSpring.velocity += 1.8;
    }
  }

  public triggerSettleMotion(): void {
    this.bounceSpring.velocity += 2.4;
  }

  public setVoiceLevel(level: number | null): void {
    this.externalVoiceLevel = level === null ? null : clamp(level, 0, 1);
  }

  public triggerAccent(kind: AccentKind, options?: AccentOptions): void {
    this.accents.trigger(kind, options);
  }

  public onPointerReturn(activity: Activity): void {
    if (activity === 'idle' && this.elapsedTime > 1.8) {
      this.accents.trigger('wave', { lead: 0.08, size: 0.95 });
    }
  }

  public walkTo(worldX: number, worldZ: number, maxRoamX: number, duration = 3.4): void {
    this.locomotion.commandWalkTo(worldX, worldZ, maxRoamX, this.elapsedTime, duration);
    this.bounceSpring.velocity += 3.6;
  }

  public triggerAha(pointer: PointerTracker): void {
    this.ahaPulse = 1.0;
    this.bounceSpring.velocity += 4.6;
    pointer.triggerReleaseWave(1.1);
    this.nextAhaAt = this.elapsedTime + 5.8;
  }

  public handleHold(
    active: boolean,
    activity: Activity,
    tenseFactor: number,
    pointer: PointerTracker,
    maxRoamX: number
  ): void {
    if (active && !this.isHolding) {
      pointer.triggerTouchRipple();
      const isDoubleClick = this.elapsedTime - this.lastClickAt < 0.38;
      this.lastClickAt = this.elapsedTime;

      const distFromBody = Math.hypot(
        pointer.world.x - this.locomotion.x,
        pointer.world.y - 0.14
      );

      if (isDoubleClick) {
        this.isWalkClick = false;
        this.accents.trigger('spin', { lead: 0.08 });
        this.spinCelebration = 1.0;
      } else if (distFromBody > 0.64 && activity !== 'resting') {
        this.isWalkClick = true;
        if (activity === 'listening') {
          this.listenSide = pointer.world.x >= this.locomotion.x ? 1 : -1;
          this.nextListenSwitchAt = this.elapsedTime + 1.4;
          this.listenPulse = 1.0;
          this.listenNod = 1.0;
          pointer.triggerReleaseWave(0.95);
          this.bounceSpring.velocity += 4.2;
          this.locomotion.commandWalkTo(pointer.world.x * 0.42, 0.20, maxRoamX, this.elapsedTime, 2.2);
        } else {
          this.walkTo(pointer.world.x, (pointer.world.y - 0.10) * 0.28, maxRoamX, 3.6);
        }
        this.isHolding = false;
        this.holdSpring.target = 0.0;
        return;
      } else {
        this.isWalkClick = false;
        if (activity === 'thinking') {
          this.triggerAha(pointer);
        } else if (activity === 'resting') {
          this.sleepPeek = 1.0;
          this.bounceSpring.velocity += 1.6;
        } else if (tenseFactor > 0.45) {
          this.pokeRecoil.velocity += 3.2;
          this.bounceSpring.velocity += 4.2;
          this.surpriseEnergy = 1.0;
          this.locomotion.commandSidestepAway(pointer.world.x, maxRoamX, this.elapsedTime);
        } else {
          this.pokeRecoil.velocity += 2.6;
          this.bounceSpring.velocity -= 3.2;
          this.bounceSpring.value -= 0.14;
          this.surpriseEnergy = 1.0;
        }
      }
    } else if (!active) {
      if (this.isWalkClick) {
        this.isWalkClick = false;
        this.isHolding = false;
        this.holdSpring.target = 0.0;
        return;
      }
      if (this.isHolding) {
        pointer.triggerReleaseWave(1.0);
        this.bounceSpring.velocity += 3.6;
      }
    }

    this.isHolding = active;
    this.holdSpring.target = active ? 1.0 : 0.0;
  }

  public buildInitialAnimInputs(activity: Activity, interp: StateInterpolator): ChibiAnimInputs {
    return {
      dt: 0.016,
      time: this.elapsedTime,
      breathPhase: this.breathPhase,
      breathAmp: interp.breathAmp,
      activity,
      tenseFactor: interp.tenseFactor,
      bodyPosX: this.locomotion.x,
      bodyPosZ: this.locomotion.z,
      bodyVelX: 0,
      bodyVelZ: 0,
      walkSpeed: 0,
      walkPhase: 0,
      headLookX: 0,
      headLookY: 0,
      torsoLookX: 0,
      torsoLookY: 0,
      curiosity: 0,
      joy: 0,
      petEnergy: 0,
      surprise: 0,
      dizzy: 0,
      ahaPulse: 0,
      thinkLookSign: this.thinkLookSign,
      listenSide: this.listenSide,
      listenPulse: 0,
      listenNod: 0,
      speakLevel: 0,
      speakPhase: 0,
      workPhase: 0,
      tenseThreat: 0,
      threatSide: 0,
      soothe: 0,
      sleepPeek: 0,
      isHolding: false,
      idleChoreoMode: 'none',
      bounceVal: 0,
      bodySpinVal: 0,
      leanZ: 0,
      pitchBias: 0,
      accent: createEmptyAccentFrame(),
    };
  }

  public step(
    dt: number,
    activity: Activity,
    faceMode: FaceMode,
    maxRoamX: number,
    camera: THREE.PerspectiveCamera,
    interp: StateInterpolator,
    pointer: PointerTracker,
    audio: AudioListener
  ): BehaviorFrameOutput {
    this.elapsedTime += dt;
    this.breathPhase += dt * 1.48 * interp.breathSpeed;
    this.ahaPulse = Math.max(0.0, this.ahaPulse - dt * 1.45);

    const tenseFactor = interp.tenseFactor;

    if (activity === 'thinking') {
      if (this.elapsedTime >= this.nextThinkGlanceAt) {
        this.thinkLookSign = -this.thinkLookSign;
        this.nextThinkGlanceAt = this.elapsedTime + 2.6 + Math.random() * 2.2;
      }
      if (this.elapsedTime >= this.nextAhaAt) {
        this.ahaPulse = 1.0;
        this.bounceSpring.velocity += 2.8;
        this.nextAhaAt = this.elapsedTime + 5.2 + Math.random() * 3.4;
      }
    }

    // Step Speaking voice level & strictly monotonic speakPhase
    if (activity === 'speaking') {
      let targetSpeak: number;
      if (this.externalVoiceLevel !== null) {
        targetSpeak = this.externalVoiceLevel;
      } else {
        // Lifelike multi-harmonic conversational phrase + syllable rhythm
        const phraseEnv = Math.pow(0.5 + 0.5 * Math.sin(this.elapsedTime * 1.15), 0.7);
        const sylA = 0.5 + 0.5 * Math.sin(this.elapsedTime * 7.4 + Math.sin(this.elapsedTime * 2.1));
        const sylB = 0.5 + 0.5 * Math.sin(this.elapsedTime * 11.8 + 1.3);
        const emphasis = Math.pow(0.5 + 0.5 * Math.sin(this.elapsedTime * 2.7), 3.0);
        targetSpeak = clamp(phraseEnv * (0.24 + 0.48 * sylA * (0.65 + 0.35 * sylB) + 0.28 * emphasis), 0.08, 1.0);
      }
      const speakRate = targetSpeak > this.speakLevel ? 14.5 : 7.2;
      this.speakLevel = damp(this.speakLevel, targetSpeak, speakRate, dt);
      this.speakPhase += dt * (0.48 + this.speakLevel * 0.42);
    } else {
      this.speakLevel = damp(this.speakLevel, 0.0, 6.0, dt);
    }

    // Step Working strictly monotonic craft phase
    if (activity === 'working' || interp.workAmount > 0.02) {
      const workCadence = 0.92 + Math.sin(this.elapsedTime * 0.85) * 0.14;
      this.workPhase += dt * workCadence * Math.max(0.25, interp.workAmount);
    }

    // Step One-Shot Full-Body Accent Gestures (with anticipation wind-up)
    const accentFrame = this.accents.step(dt);
    if (accentFrame.bounceImpulse !== 0) {
      this.bounceSpring.velocity += accentFrame.bounceImpulse;
    }
    if (accentFrame.spinImpulse !== 0) {
      this.bodySpinSpring.target += accentFrame.spinImpulse;
      this.spinCelebration = 1.0;
    }
    if (accentFrame.ahaImpulse > 0) {
      this.ahaPulse = Math.max(this.ahaPulse, accentFrame.ahaImpulse);
    }
    if (accentFrame.particleBurst > 0) {
      pointer.triggerReleaseWave(accentFrame.particleBurst);
    }

    const idleTime = this.elapsedTime - pointer.lastMoveTime;
    const isIdle = !pointer.inside || idleTime > 2.8;
    const idleMix = pointer.inside ? clamp((idleTime - 3.6) / 2.2, 0, 1) : 1.0;

    // 1. Spatial Locomotion
    this.locomotion.step(
      dt,
      this.elapsedTime,
      activity,
      tenseFactor,
      isIdle,
      this.petEnergy > 0.15 || this.isHolding,
      maxRoamX,
      pointer,
      camera
    );

    // 2. Autonomous Idle Micro-Choreography
    this.stepIdleChoreography(activity, tenseFactor, idleMix);

    // 3. Reactive Touch/Mood/Accent Joy blend
    const holdVal = clamp(this.holdSpring.step(dt), 0, 1);
    const interactiveJoy = clamp(
      Math.max(holdVal, this.petEnergy * 1.15, this.spinCelebration, accentFrame.joyDelta),
      0,
      1
    );
    const shaderJoyVal = clamp(Math.max(interactiveJoy, interp.moodJoy), 0, 1);

    // 4. 3-Tier Eye-Lead Gaze, Saccades, Double-Blink & Curiosity
    const gazeRes = this.gaze.step({
      dt,
      elapsedTime: this.elapsedTime,
      activity,
      tenseFactor,
      faceMode,
      bodyX: this.locomotion.x,
      bodyZ: this.locomotion.z,
      bodyVelX: this.locomotion.velX,
      walkSpeed: this.locomotion.walkSpeed,
      isClickNavigating: this.locomotion.isClickNavigating(this.elapsedTime),
      thinkLookSign: this.thinkLookSign,
      ahaPulse: this.ahaPulse,
      workPhase: this.workPhase,
      accentGazeX: accentFrame.gazeOffsetX,
      accentGazeY: accentFrame.gazeOffsetY,
      joyVal: shaderJoyVal,
      restAmount: interp.restAmount,
      idleChoreoMode: this.idleChoreoMode,
      pointer,
      camera,
    });

    this.stepMicroInteractions(
      dt,
      activity,
      tenseFactor,
      gazeRes.distToHead,
      gazeRes.liveHeadWorld,
      pointer,
      audio
    );

    // 5. Recoil, Bounce & 360° Spin Springs
    this.pokeRecoil.target = 0;
    const recoil = this.pokeRecoil.step(dt);
    this.bounceSpring.target = 0;
    const bounceVal = clamp(this.bounceSpring.step(dt), -0.45, 0.72);
    const bodySpinVal = this.bodySpinSpring.step(dt);

    if (
      Math.abs(this.bodySpinSpring.target) >= Math.PI * 2 &&
      Math.abs(this.bodySpinSpring.target - this.bodySpinSpring.value) < 0.01 &&
      Math.abs(this.bodySpinSpring.velocity) < 0.01
    ) {
      this.bodySpinSpring.value -= this.bodySpinSpring.target;
      this.bodySpinSpring.target = 0;
    }

    const surpriseVal = clamp(
      Math.max(this.surpriseEnergy, this.ahaPulse * 0.65, accentFrame.surpriseDelta),
      0,
      1.2
    );

    const animInputs: ChibiAnimInputs = {
      dt,
      time: this.elapsedTime,
      breathPhase: this.breathPhase,
      breathAmp: interp.breathAmp,
      activity,
      tenseFactor,
      bodyPosX: this.locomotion.x,
      bodyPosZ: this.locomotion.z,
      bodyVelX: this.locomotion.velX,
      bodyVelZ: this.locomotion.velZ,
      walkSpeed: this.locomotion.walkSpeed,
      walkPhase: this.locomotion.walkPhase,
      headLookX: gazeRes.headLookX,
      headLookY: gazeRes.headLookY,
      torsoLookX: gazeRes.torsoLookX,
      torsoLookY: gazeRes.torsoLookY,
      curiosity: gazeRes.curiosity,
      joy: interactiveJoy,
      petEnergy: this.petEnergy,
      surprise: surpriseVal,
      dizzy: this.dizzyEnergy,
      ahaPulse: this.ahaPulse,
      thinkLookSign: this.thinkLookSign,
      listenSide: this.listenSide,
      listenPulse: this.listenPulse,
      listenNod: this.listenNod,
      speakLevel: this.speakLevel,
      speakPhase: this.speakPhase,
      workPhase: this.workPhase,
      tenseThreat: this.tenseThreat,
      threatSide: this.threatSide,
      soothe: this.sootheEnergy,
      sleepPeek: this.sleepPeek,
      isHolding: this.isHolding,
      idleChoreoMode: this.idleChoreoMode,
      bounceVal: bounceVal + recoil * 0.08,
      bodySpinVal,
      leanZ: interp.leanZ + gazeRes.curiosity * 0.08,
      pitchBias: interp.pitchBias,
      accent: accentFrame,
    };

    const rawEyeOpen =
      interp.eyeOpen +
      gazeRes.curiosity * 0.14 +
      this.sleepPeek * 0.56 +
      this.sootheEnergy * 0.32 +
      this.listenPulse * 0.10 +
      this.speakLevel * 0.08 +
      accentFrame.eyeOpenDelta;

    return {
      animInputs,
      holdVal,
      joyVal: shaderJoyVal,
      blushBoost: interp.blushBoost,
      bounceVal,
      surpriseVal,
      eyeOpen: clamp(rawEyeOpen, 0.06, 1.48) * gazeRes.blinkMult,
      eyeBrowTilt: clamp(
        (interp.eyeBrowTilt + accentFrame.browDelta) * (1.0 - this.sootheEnergy * 0.85),
        -0.25,
        0.95
      ),
      eyeGlow:
        interp.eyeGlow +
        this.ahaPulse * 0.25 +
        this.listenPulse * 0.14 +
        this.speakLevel * 0.16,
      eyeGazeX: gazeRes.gazeX,
      eyeGazeY: gazeRes.gazeY,
      curiosity: clamp(
        gazeRes.curiosity + this.sootheEnergy * 0.45 + this.listenPulse * 0.25,
        0,
        1.2
      ),
      eyeAsym: gazeRes.eyeAsym,
      dizzy: this.dizzyEnergy,
      ahaPulse: this.ahaPulse,
      listenSide: this.listenSide,
      listenPulse: this.listenPulse,
      listenPhase: this.listenPhase,
      speakLevel: this.speakLevel,
      speakPhase: this.speakPhase,
      workPhase: this.workPhase,
      spikeAmp:
        interp.spikeAmp * (1.0 + this.tenseThreat * 0.42) * (1.0 - this.sootheEnergy * 0.78),
      jitterAmp:
        interp.jitterAmp * (1.0 + this.tenseThreat * 0.35) * (1.0 - this.sootheEnergy * 0.85),
      shimmerAmp: interp.shimmerAmp + this.listenPulse * 0.45 + this.speakLevel * 0.28,
      groundScale: clamp(1.0 + bounceVal * 0.35 + interactiveJoy * 0.14, 0.72, 1.35),
    };
  }

  private stepIdleChoreography(
    activity: Activity,
    tenseFactor: number,
    idleMix: number
  ): void {
    if (idleMix > 0.65 && activity === 'idle' && tenseFactor < 0.35) {
      if (this.elapsedTime >= this.nextIdleChoreoAt) {
        const r = Math.random();
        if (r < 0.30) {
          this.idleChoreoMode = 'peek_l';
          this.idleChoreoUntil = this.elapsedTime + 2.2;
        } else if (r < 0.60) {
          this.idleChoreoMode = 'peek_r';
          this.idleChoreoUntil = this.elapsedTime + 2.2;
        } else if (r < 0.80) {
          this.idleChoreoMode = 'stretch';
          this.idleChoreoUntil = this.elapsedTime + 1.9;
        } else {
          this.idleChoreoMode = 'wiggle';
          this.idleChoreoUntil = this.elapsedTime + 1.4;
          this.bounceSpring.velocity += 2.6;
        }
        this.nextIdleChoreoAt = this.elapsedTime + 4.8 + Math.random() * 4.0;
      }
      if (this.elapsedTime > this.idleChoreoUntil) {
        this.idleChoreoMode = 'none';
      }
    } else {
      this.idleChoreoMode = 'none';
    }
  }

  private stepMicroInteractions(
    dt: number,
    activity: Activity,
    tenseFactor: number,
    distToHead: number,
    liveHeadWorld: THREE.Vector3,
    pointer: PointerTracker,
    audio: AudioListener
  ): void {
    const bx = this.locomotion.x;
    const isTense = tenseFactor > 0.45;
    const onCrown =
      pointer.inside &&
      Math.abs(pointer.world.x - bx) < 0.58 &&
      pointer.world.y > 0.44 &&
      pointer.world.y < 0.96;

    const isPetting =
      onCrown &&
      Math.abs(pointer.velocity.x) > 0.35 &&
      Math.abs(pointer.velocity.x) < 5.5 &&
      !isTense;
    this.petEnergy = isPetting
      ? Math.min(1.0, this.petEnergy + dt * 2.4)
      : Math.max(0.0, this.petEnergy - dt * 1.15);

    const isSlowSoothe =
      isTense &&
      onCrown &&
      Math.abs(pointer.velocity.x) > 0.18 &&
      Math.abs(pointer.velocity.x) < 2.4;
    this.sootheEnergy = isSlowSoothe
      ? Math.min(1.0, this.sootheEnergy + dt * 1.15)
      : Math.max(0.0, this.sootheEnergy - dt * 0.55);

    if (activity === 'listening') {
      if (pointer.inside && this.elapsedTime >= this.nextListenSwitchAt) {
        const dxListen = pointer.world.x - bx;
        if (dxListen > 0.56 && this.listenSide !== 1) {
          this.listenSide = 1;
          this.nextListenSwitchAt = this.elapsedTime + 1.6;
        } else if (dxListen < -0.56 && this.listenSide !== -1) {
          this.listenSide = -1;
          this.nextListenSwitchAt = this.elapsedTime + 1.6;
        }
      }

      const micLevel = audio.sample(dt);
      const moveSignal = pointer.inside ? clamp(pointer.speed * 0.28, 0, 0.72) : 0.0;
      const phraseGate = Math.max(0, Math.sin(this.elapsedTime * 1.1));
      const syllable = Math.pow(
        0.5 + 0.5 * Math.sin(this.elapsedTime * 6.2 + Math.sin(this.elapsedTime * 2.4)),
        2.0
      );
      const simSpeech = audio.active ? 0.0 : phraseGate * (0.26 + 0.48 * syllable);

      const targetPulse = clamp(Math.max(micLevel, moveSignal, simSpeech), 0, 1.0);
      this.listenPulse = damp(
        this.listenPulse,
        targetPulse,
        targetPulse > this.listenPulse ? 7.5 : 3.6,
        dt
      );
      // Strictly monotonic phase integration (zero t * f'(t) strobe blowup!)
      this.listenPhase += dt * (0.44 + this.listenPulse * 0.34);

      if (audio.phraseEndTrigger) {
        this.listenNod = 1.0;
        this.bounceSpring.velocity += 1.6;
      } else if (
        moveSignal > 0.58 &&
        this.elapsedTime >= this.nextListenMoveNodAt &&
        this.listenNod < 0.05
      ) {
        this.listenNod = 0.85;
        this.nextListenMoveNodAt = this.elapsedTime + 2.6;
      } else if (!audio.active && this.elapsedTime >= this.nextListenNodAt && this.listenNod < 0.05) {
        this.listenNod = 0.90;
        this.nextListenNodAt = this.elapsedTime + 3.2 + Math.random() * 1.6;
      }
      this.listenNod = Math.max(0.0, this.listenNod - dt * 0.82);
    } else {
      this.listenPulse = damp(this.listenPulse, 0.0, 4.5, dt);
      this.listenNod = Math.max(0.0, this.listenNod - dt * 2.2);
    }

    if (isTense && pointer.inside) {
      const rawThreat = clamp(1.0 - (distToHead - 0.18) / 1.10, 0, 1);
      this.tenseThreat = damp(this.tenseThreat, rawThreat, 6.5, dt);
      this.threatSide = damp(this.threatSide, clamp((bx - pointer.world.x) * 2.2, -1, 1), 6.0, dt);
    } else {
      this.tenseThreat = damp(this.tenseThreat, 0.0, 5.0, dt);
      this.threatSide = damp(this.threatSide, 0.0, 5.0, dt);
    }

    if (pointer.inside && distToHead > 0.18 && distToHead < 1.35) {
      const ang = Math.atan2(
        pointer.world.y - liveHeadWorld.y,
        pointer.world.x - liveHeadWorld.x
      );
      if (this.hasPrevAngle) {
        let dAng = ang - this.prevPointerAngle;
        if (dAng > Math.PI) dAng -= Math.PI * 2;
        if (dAng < -Math.PI) dAng += Math.PI * 2;
        const angVel = Math.abs(dAng) / Math.max(dt, 0.008);
        this.dizzyEnergy =
          angVel > 5.8 && !onCrown
            ? Math.min(1.0, this.dizzyEnergy + dt * 0.85)
            : Math.max(0.0, this.dizzyEnergy - dt * 0.65);
      }
      this.prevPointerAngle = ang;
      this.hasPrevAngle = true;
    } else {
      this.hasPrevAngle = false;
      this.dizzyEnergy = Math.max(0.0, this.dizzyEnergy - dt * 0.85);
    }

    this.sleepPeek = Math.max(0.0, this.sleepPeek - dt * 0.42);
    this.surpriseEnergy = Math.max(0.0, this.surpriseEnergy - dt * 2.6);
    this.spinCelebration = Math.max(0.0, this.spinCelebration - dt * 0.88);
  }
}

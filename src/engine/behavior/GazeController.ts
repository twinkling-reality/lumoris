import * as THREE from 'three';
import type { Activity, FaceMode, IdleChoreoMode } from '../../types';
import type { PointerTracker } from '../input/PointerTracker';
import { SpringScalar, clamp } from '../math/springs';

const HEAD_ANCHOR = new THREE.Vector3(0, 0.44, 0.36);

export interface GazeResult {
  /** Head-tier lagged look target (follows ~70ms behind eyes). */
  headLookX: number;
  headLookY: number;
  /** Torso-tier weightiest follow-through look target (arrives last). */
  torsoLookX: number;
  torsoLookY: number;
  /** Eye-tier fast gaze with saccadic lead differential. */
  gazeX: number;
  gazeY: number;
  curiosity: number;
  eyeAsym: number;
  blinkMult: number;
  distToHead: number;
  liveHeadWorld: THREE.Vector3;
}

/**
 * 3-Tier Eye-Lead Gaze Controller:
 *  1. Eyes dart first (~55ms spring + saccadic lead differential)
 *  2. Head glides second (~75ms follow spring)
 *  3. Torso / shoulders follow last (~150ms weighty spring)
 * Also owns oscillation-free head projection, micro-saccades, asymmetric curiosity,
 * natural ~32% double-blink cadence, and flick-blink reflex.
 */
export class GazeController {
  public readonly liveHeadWorld = new THREE.Vector3(0, 0.44, 0.36);

  private readonly headProjected = new THREE.Vector3();

  // Tier 1: Eyes (fastest, darts immediately to target)
  private readonly eyeGazeX = new SpringScalar(0, 155, 19.0);
  private readonly eyeGazeY = new SpringScalar(0, 155, 19.0);

  // Tier 2: Head (second, smooth follow-through behind eyes)
  private readonly headLookXSpring = new SpringScalar(0, 46, 11.4);
  private readonly headLookYSpring = new SpringScalar(0, 46, 11.4);

  // Tier 3: Torso / shoulders (slowest weighty settle)
  private readonly torsoLookXSpring = new SpringScalar(0, 18, 7.8);
  private readonly torsoLookYSpring = new SpringScalar(0, 18, 7.8);

  private readonly curiositySpring = new SpringScalar(0, 26, 9.2);
  private readonly eyeAsymSpring = new SpringScalar(0, 32, 9.0);

  private saccadeX = 0;
  private saccadeY = 0;
  private nextSaccadeAt = 1.4;
  private nextBlinkAt = 2.6;
  private blinkProgress = -1;
  private doubleBlinkPending = false;
  private lastFlickBlinkAt = -5;

  public step(params: {
    dt: number;
    elapsedTime: number;
    activity: Activity;
    tenseFactor: number;
    faceMode: FaceMode;
    bodyX: number;
    bodyZ: number;
    bodyVelX: number;
    walkSpeed: number;
    isClickNavigating: boolean;
    thinkLookSign: number;
    ahaPulse: number;
    workPhase: number;
    accentGazeX: number;
    accentGazeY: number;
    joyVal: number;
    restAmount: number;
    idleChoreoMode: IdleChoreoMode;
    pointer: PointerTracker;
    camera: THREE.PerspectiveCamera;
  }): GazeResult {
    const {
      dt,
      elapsedTime,
      activity,
      tenseFactor,
      faceMode,
      bodyX,
      bodyZ,
      bodyVelX,
      walkSpeed,
      isClickNavigating,
      thinkLookSign,
      ahaPulse,
      workPhase,
      accentGazeX,
      accentGazeY,
      joyVal,
      restAmount,
      idleChoreoMode,
      pointer,
      camera,
    } = params;

    // Anchor head center strictly to non-rotating body position (zero gaze feedback oscillation!)
    this.liveHeadWorld.set(HEAD_ANCHOR.x + bodyX, HEAD_ANCHOR.y, HEAD_ANCHOR.z + bodyZ);
    this.headProjected.copy(this.liveHeadWorld).project(camera);

    const idleTime = elapsedTime - pointer.lastMoveTime;
    const idleMix = pointer.inside ? clamp((idleTime - 3.6) / 2.2, 0, 1) : 1.0;

    const idleLookX =
      Math.sin(elapsedTime * 0.44) * 0.30 + Math.sin(elapsedTime * 0.93) * 0.12;
    const idleLookY =
      Math.cos(elapsedTime * 0.31) * 0.18 + Math.sin(elapsedTime * 0.71) * 0.08;

    const relCursorX = clamp((pointer.ndc.x - this.headProjected.x) * 1.35, -1.15, 1.15);
    const relCursorY = clamp((pointer.ndc.y - this.headProjected.y) * 1.45, -1.05, 1.05);

    const isTense = tenseFactor > 0.45;
    if (elapsedTime >= this.nextSaccadeAt) {
      const mag = isTense ? 0.22 : 0.075;
      this.saccadeX = (Math.random() - 0.5) * 2 * mag;
      this.saccadeY = (Math.random() - 0.5) * 2 * mag * 0.7;
      this.nextSaccadeAt =
        elapsedTime + (isTense ? 0.4 + Math.random() * 0.7 : 1.6 + Math.random() * 2.4);
    }

    let rawLookX = relCursorX * (1 - idleMix) + idleLookX * idleMix;
    let rawLookY = relCursorY * (1 - idleMix) + idleLookY * idleMix;

    if (walkSpeed > 0.22 && isClickNavigating) {
      rawLookX = clamp(bodyVelX * 0.65, -0.85, 0.85);
      rawLookY = 0.06;
    }

    if (activity === 'thinking') {
      const thinkX = thinkLookSign * (0.46 + Math.sin(elapsedTime * 0.7) * 0.14);
      const thinkY = 0.42 + Math.cos(elapsedTime * 0.55) * 0.10;
      rawLookX = thinkX * (1.0 - ahaPulse * 0.65) + relCursorX * 0.14;
      rawLookY = thinkY * (1.0 - ahaPulse * 0.55);
    } else if (activity === 'working') {
      // Focused tracking of the figure-8 luminous craft between the paws, glancing up if pointer nears
      const craftX = Math.sin(workPhase * 2.2) * 0.30;
      const craftY = -0.34 + Math.sin(workPhase * 4.4) * 0.08;
      const peekCursor = pointer.inside ? (1.0 - idleMix) * 0.24 : 0.0;
      rawLookX = craftX * (1.0 - peekCursor) + relCursorX * peekCursor;
      rawLookY = craftY * (1.0 - peekCursor) + relCursorY * peekCursor;
    } else if (activity === 'speaking') {
      // Warm engaged eye contact with gentle natural conversational glances
      const convX = Math.sin(elapsedTime * 0.62) * 0.14;
      const convY = 0.05 + Math.cos(elapsedTime * 0.48) * 0.07;
      rawLookX = relCursorX * (1 - idleMix) * 0.85 + convX * (0.15 + idleMix * 0.85);
      rawLookY = relCursorY * (1 - idleMix) * 0.80 + convY * (0.20 + idleMix * 0.80);
    }

    if (idleChoreoMode === 'peek_l') {
      rawLookX = -0.78;
      rawLookY = 0.24;
    } else if (idleChoreoMode === 'peek_r') {
      rawLookX = 0.78;
      rawLookY = 0.24;
    }

    const distToHead = pointer.world.distanceTo(this.liveHeadWorld);
    this.curiositySpring.target = pointer.inside ? clamp(1.0 - (distToHead - 0.24) / 1.05, 0, 1) : 0;
    const curiosity = clamp(this.curiositySpring.step(dt), 0, 1);

    let asymTarget = 0.0;
    if (activity === 'listening') {
      asymTarget = rawLookX >= 0 ? 0.68 : -0.68;
    } else if (activity === 'thinking') {
      asymTarget = thinkLookSign * 0.78 * (1.0 - ahaPulse);
    } else if (activity === 'working') {
      asymTarget = Math.sin(workPhase * 2.2) * 0.35;
    } else if (idleChoreoMode === 'peek_l') {
      asymTarget = -0.82;
    } else if (idleChoreoMode === 'peek_r') {
      asymTarget = 0.82;
    } else if (Math.abs(rawLookX) > 0.52 && activity === 'idle') {
      asymTarget = Math.sign(rawLookX) * 0.42;
    }
    this.eyeAsymSpring.target = asymTarget * (1.0 - joyVal) * (1.0 - restAmount);
    const eyeAsym = this.eyeAsymSpring.step(dt);

    // Step 3-tier Eye-Lead springs: Eyes -> Head -> Torso
    const eyeTargetX = clamp(rawLookX + this.saccadeX + accentGazeX, -1.2, 1.2);
    const eyeTargetY = clamp(rawLookY * 0.95 + this.saccadeY + accentGazeY, -1.05, 1.05);
    this.eyeGazeX.target = eyeTargetX;
    this.eyeGazeY.target = eyeTargetY;
    const fastEyeX = this.eyeGazeX.step(dt);
    const fastEyeY = this.eyeGazeY.step(dt);

    this.headLookXSpring.target = clamp(rawLookX + accentGazeX * 0.35, -1.1, 1.1);
    this.headLookYSpring.target = clamp(rawLookY + accentGazeY * 0.35, -1.0, 1.0);
    const headLookX = this.headLookXSpring.step(dt);
    const headLookY = this.headLookYSpring.step(dt);

    this.torsoLookXSpring.target = headLookX;
    this.torsoLookYSpring.target = headLookY;
    const torsoLookX = this.torsoLookXSpring.step(dt);
    const torsoLookY = this.torsoLookYSpring.step(dt);

    // Saccadic eye-lead differential: eyes overshoot ahead right as target shifts,
    // then naturally ease into alignment once the head finishes turning!
    const gazeX = clamp(fastEyeX + (fastEyeX - headLookX) * 0.42, -1.15, 1.15);
    const gazeY = clamp(fastEyeY + (fastEyeY - headLookY) * 0.38, -1.0, 1.0);

    const blinkMult = this.stepBlink(dt, elapsedTime, activity, isTense, faceMode, pointer.speed);

    return {
      headLookX,
      headLookY,
      torsoLookX,
      torsoLookY,
      gazeX,
      gazeY,
      curiosity,
      eyeAsym,
      blinkMult,
      distToHead,
      liveHeadWorld: this.liveHeadWorld,
    };
  }

  private stepBlink(
    dt: number,
    elapsedTime: number,
    activity: Activity,
    isTense: boolean,
    faceMode: FaceMode,
    pointerSpeed: number
  ): number {
    if (
      pointerSpeed > 4.2 &&
      elapsedTime - this.lastFlickBlinkAt > 1.2 &&
      this.blinkProgress < 0 &&
      activity !== 'resting'
    ) {
      this.blinkProgress = 0;
      this.lastFlickBlinkAt = elapsedTime;
    }

    if (faceMode !== 'eyes' || activity === 'resting') return 1.0;

    if (this.blinkProgress < 0 && elapsedTime >= this.nextBlinkAt) {
      this.blinkProgress = 0;
      this.doubleBlinkPending = Math.random() < 0.32;
    }

    if (this.blinkProgress >= 0) {
      this.blinkProgress += dt / 0.19;
      if (this.blinkProgress >= 1) {
        if (this.doubleBlinkPending) {
          this.doubleBlinkPending = false;
          this.blinkProgress = -1;
          this.nextBlinkAt = elapsedTime + 0.14;
        } else {
          this.blinkProgress = -1;
          this.nextBlinkAt =
            elapsedTime +
            (isTense ? 1.6 + Math.random() * 1.8 : 2.6 + Math.random() * 3.0);
        }
      } else {
        const t = this.blinkProgress;
        const c = t < 0.36 ? t / 0.36 : 1 - (t - 0.36) / 0.64;
        const eased = c * c * (3 - 2 * c);
        return 1 - eased * 0.94;
      }
    }
    return 1.0;
  }
}

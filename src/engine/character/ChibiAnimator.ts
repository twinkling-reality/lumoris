import * as THREE from 'three';
import type { Activity, IdleChoreoMode } from '../../types';
import type { AccentFrame } from '../behavior/AccentScheduler';
import { clamp, smoothstep } from '../math/springs';
import { BONE, BONE_COUNT, ChibiRig } from './ChibiRig';

const DEG = Math.PI / 180;

export interface ChibiAnimInputs {
  dt: number;
  time: number;
  breathPhase: number;
  breathAmp: number;
  activity: Activity;
  tenseFactor: number;
  bodyPosX: number;
  bodyPosZ: number;
  bodyVelX: number;
  bodyVelZ: number;
  walkSpeed: number;
  walkPhase: number;
  headLookX: number;
  headLookY: number;
  torsoLookX: number;
  torsoLookY: number;
  curiosity: number;
  joy: number;
  petEnergy: number;
  surprise: number;
  dizzy: number;
  ahaPulse: number;
  thinkLookSign: number;
  listenSide: number;
  listenPulse: number;
  listenNod: number;
  speakLevel: number;
  speakPhase: number;
  workPhase: number;
  tenseThreat: number;
  threatSide: number;
  soothe: number;
  sleepPeek: number;
  isHolding: boolean;
  idleChoreoMode: IdleChoreoMode;
  bounceVal: number;
  bodySpinVal: number;
  leanZ: number;
  pitchBias: number;
  accent: AccentFrame;
}

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _targetQuat = new THREE.Quaternion();
const _spinQuat = new THREE.Quaternion();
const _yAxis = new THREE.Vector3(0, 1, 0);

function setEulerQuat(
  out: THREE.Quaternion,
  rxDeg: number,
  ryDeg: number,
  rzDeg: number,
  order: THREE.EulerOrder = 'XYZ'
): THREE.Quaternion {
  _euler.set(rxDeg * DEG, ryDeg * DEG, rzDeg * DEG, order);
  return out.setFromEuler(_euler);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Procedural Skeletal Animator for the 11-Bone Character Rig.
 * Drives hierarchical bone quaternions across 6 orthogonal Activities, continuous
 * tense mood overlay, full-body AccentScheduler gestures, and 3-tier eye-lead tracking.
 */
export class ChibiAnimator {
  private readonly currentQuats: THREE.Quaternion[];
  private readonly targetQuats: THREE.Quaternion[];
  private rootY = 0;

  private readonly boneRates: readonly number[] = [
    9.5,  // 0: pelvis
    8.5,  // 1: torso
    11.5, // 2: head
    7.8,  // 3: upperArmL
    6.4,  // 4: foreArmL
    7.8,  // 5: upperArmR
    6.4,  // 6: foreArmR
    10.5, // 7: upperLegL
    9.2,  // 8: lowerLegL
    10.5, // 9: upperLegR
    9.2,  // 10: lowerLegR
  ];

  constructor() {
    this.currentQuats = [];
    this.targetQuats = [];
    for (let i = 0; i < BONE_COUNT; i++) {
      this.currentQuats.push(new THREE.Quaternion());
      this.targetQuats.push(new THREE.Quaternion());
    }
    // Initialize cleanly in relaxed Idle arms-down pose so frame 0 never flashes A-pose
    setEulerQuat(this.currentQuats[BONE.UPPER_ARM_L], -6, -8, -44, 'YZX');
    setEulerQuat(this.currentQuats[BONE.FORE_ARM_L], -10, -12, -12, 'YZX');
    setEulerQuat(this.currentQuats[BONE.UPPER_ARM_R], -6, 8, 44, 'YZX');
    setEulerQuat(this.currentQuats[BONE.FORE_ARM_R], -10, 12, 12, 'YZX');
  }

  public update(rig: ChibiRig, inp: ChibiAnimInputs): void {
    const {
      dt,
      time,
      breathPhase,
      breathAmp,
      activity,
      tenseFactor,
      bodyPosX,
      bodyPosZ,
      bodyVelX,
      walkSpeed,
      walkPhase,
      headLookX,
      headLookY,
      torsoLookX,
      torsoLookY,
      curiosity,
      joy,
      petEnergy,
      surprise,
      dizzy,
      ahaPulse,
      thinkLookSign,
      listenSide,
      listenPulse,
      listenNod,
      speakLevel,
      speakPhase,
      workPhase,
      tenseThreat,
      threatSide,
      soothe,
      sleepPeek,
      isHolding,
      idleChoreoMode,
      bounceVal,
      bodySpinVal,
      leanZ,
      pitchBias,
      accent,
    } = inp;

    const breath = Math.sin(breathPhase) * breathAmp;
    const breathLag = Math.sin(breathPhase - 0.65) * breathAmp;
    const idleFloat = Math.sin(breathPhase * 0.85) * 0.022 * breathAmp;

    let pelX = 0, pelY = 0, pelZ = 0;
    let torX = 0, torY = 0, torZ = 0;
    let hedX = 0, hedY = 0, hedZ = 0;

    let uArmLX = -6,  uArmLY = -8,  uArmLZ = -44;
    let fArmLX = -10, fArmLY = -12, fArmLZ = -10;
    let uArmRX = -6,  uArmRY = 8,   uArmRZ = 44;
    let fArmRX = -10, fArmRY = 12,  fArmRZ = 10;

    let uLegLX = 0, uLegLY = 0, uLegLZ = 0;
    let lLegLX = 0;
    let uLegRX = 0, uLegRY = 0, uLegRZ = 0;
    let lLegRX = 0;

    let targetRootY = idleFloat;

    // 1. Activity Base Pose
    if (activity === 'idle') {
      const weightSway = Math.sin(breathPhase * 0.45);
      pelZ = weightSway * 2.6;
      torZ = -weightSway * 1.8;
      torX = -breath * 2.0;

      uArmLZ += breathLag * 5.0;
      uArmRZ -= breathLag * 5.0;
      fArmLY -= Math.sin(breathPhase * 0.85 - 0.5) * 4.5;
      fArmRY += Math.sin(breathPhase * 0.85 - 0.5) * 4.5;

      if (idleChoreoMode === 'wiggle') {
        const wig = Math.sin(time * 12.0);
        uArmLZ = -18 + wig * 14;
        uArmRZ = 18 + wig * 14;
        fArmLZ = 10;
        fArmRZ = -10;
        pelZ += wig * 5.0;
        targetRootY += 0.04;
      } else if (idleChoreoMode === 'stretch') {
        torX = -7;
        hedX = -6;
        uArmLX = -10; uArmLY = -6; uArmLZ = 26;
        fArmLX = -12; fArmLY = -6; fArmLZ = 14;
        uArmRX = -10; uArmRY = 6;  uArmRZ = -26;
        fArmRX = -12; fArmRY = 6;  fArmRZ = -14;
        targetRootY += 0.032;
      }
    } else if (activity === 'listening') {
      const s = listenSide >= 0 ? 1 : -1;
      const groove = Math.sin(time * 2.2);
      const tiptoe = Math.abs(Math.sin(time * 2.2));
      const nodBell = Math.sin(listenNod * Math.PI);
      const nodWave = Math.sin(listenNod * Math.PI * 2.0) * 7.8 * nodBell;
      const gentleBreathNod = Math.sin(breathPhase * 0.9) * 2.6;
      const totalNod = nodWave + gentleBreathNod;
      const cupPulse = Math.sin(time * 3.0) * 2.8 + listenPulse * 7.5;
      const oppLift = listenPulse * 11.0 + nodBell * 8.0 + tiptoe * 4.5;

      pelX = 4 + listenPulse * 3.0;
      pelY = -5 * s + groove * 2.8;
      pelZ = -4 * s + groove * 3.0;
      torX = 6 - breath * 1.4 + listenPulse * 3.5 + Math.max(0, totalNod) * 0.22;
      torY = -5 * s - groove * 1.8;
      torZ = -5 * s - groove * 1.4;

      hedX = 1 + totalNod - listenPulse * 2.5;
      hedY = -6 * s;
      hedZ = (-11.5 - listenPulse * 3.2) * s;

      if (s > 0) {
        uArmLX = -10; uArmLY = -14; uArmLZ = 26 + cupPulse;
        fArmLX = -18; fArmLY = -22; fArmLZ = 58 + cupPulse * 0.6;
        uArmRX = -11; uArmRY = 16 + oppLift * 0.45; uArmRZ = 38 - oppLift;
        fArmRX = -15; fArmRY = 24 + oppLift * 0.55; fArmRZ = 6 - oppLift * 0.35;
      } else {
        uArmRX = -10; uArmRY = 14;  uArmRZ = -26 - cupPulse;
        fArmRX = -18; fArmRY = 22;  fArmRZ = -58 - cupPulse * 0.6;
        uArmLX = -11; uArmLY = -16 - oppLift * 0.45; uArmLZ = -38 + oppLift;
        fArmLX = -15; fArmLY = -24 - oppLift * 0.55; fArmLZ = -6 + oppLift * 0.35;
      }

      uLegLX = -4 - Math.max(0, groove) * 4.5 - listenPulse * 3.2;
      lLegLX = 7 + Math.max(0, groove) * 7.5 + listenPulse * 5.0;
      uLegRX = -4 - Math.max(0, -groove) * 4.5 - listenPulse * 3.2;
      lLegRX = 7 + Math.max(0, -groove) * 7.5 + listenPulse * 5.0;
      targetRootY += 0.018 + tiptoe * (0.014 + listenPulse * 0.014) + nodBell * 0.012;
    } else if (activity === 'thinking') {
      const ponderWave = Math.sin(time * 1.1);
      const tapChin = Math.sin(breathPhase * 0.95) * 3.8;

      pelY = 6 * thinkLookSign;
      pelZ = -3.8 * thinkLookSign + ponderWave * 1.6;
      torX = -3.5;
      torY = 6 * thinkLookSign;
      torZ = 4.2 * thinkLookSign;

      hedX = -10.5 * (1.0 - ahaPulse * 0.85);
      hedY = 14 * thinkLookSign * (1.0 - ahaPulse * 0.7);
      hedZ = -10.5 * thinkLookSign;

      // Viewer-right paw resting cleanly under chin; left paw on hip
      uArmLX = -24; uArmLY = -38; uArmLZ = 4 + tapChin * 0.4;
      fArmLX = -48; fArmLY = -64; fArmLZ = 52 + tapChin;
      uArmRX = -12; uArmRY = 22;  uArmRZ = 34;
      fArmRX = -26; fArmRY = 46;  fArmRZ = 12;

      const footTap = Math.max(0, Math.sin(time * 3.2)) * 8.0 * (1.0 - walkSpeed);
      uLegLX = 4;  lLegLX = 4;
      uLegRX = -6 - footTap * 0.4; lLegRX = 8 + footTap;

      if (ahaPulse > 0.01) {
        const a = ahaPulse;
        torX = lerp(torX, -8, a);
        uArmLX = lerp(uArmLX, -14, a);
        uArmLY = lerp(uArmLY, -18, a);
        uArmLZ = lerp(uArmLZ, 34, a);
        fArmLX = lerp(fArmLX, -12, a);
        fArmLY = lerp(fArmLY, -12, a);
        fArmLZ = lerp(fArmLZ, 18, a);
        targetRootY += a * 0.085;
      }
    } else if (activity === 'speaking') {
      // Rhythmic conversational posture synced to speakLevel & monotonic speakPhase
      const sway = Math.sin(speakPhase * 1.5);
      const cadenceBeat = Math.sin(speakPhase * 5.2);
      const gL = Math.sin(speakPhase * 2.9) * (0.35 + speakLevel * 0.95);
      const gR = Math.sin(speakPhase * 2.9 + 2.35) * (0.35 + speakLevel * 0.95);

      pelX = 3.0 + speakLevel * 2.2;
      pelY = sway * 3.2;
      pelZ = sway * 2.5;
      torX = 4.2 - breath * 1.4 - speakLevel * 3.2;
      torY = -sway * 2.8 + (gL - gR) * 2.6;
      torZ = -sway * 2.2;

      hedX = -2.0 + cadenceBeat * (2.2 + speakLevel * 4.8);
      hedY = sway * 4.5;
      hedZ = sway * (4.2 + speakLevel * 3.4);

      // Open conversational hands (diagonal profile, zero foreshortening)
      const liftL = Math.max(0, gL);
      const liftR = Math.max(0, gR);
      uArmLX = -12 - liftL * 4.5;
      uArmLY = -20 - liftL * 9.0;
      uArmLZ = -18 + gL * 14.5 + speakLevel * 9.0;
      fArmLX = -14 - liftL * 3.5;
      fArmLY = -22 - liftL * 8.0;
      fArmLZ = 18 + gL * 14.0 + speakLevel * 8.5;

      uArmRX = -12 - liftR * 4.5;
      uArmRY = 20 + liftR * 9.0;
      uArmRZ = 18 - gR * 14.5 - speakLevel * 9.0;
      fArmRX = -14 - liftR * 3.5;
      fArmRY = 22 + liftR * 8.0;
      fArmRZ = -18 - gR * 14.0 - speakLevel * 8.5;

      uLegLX = -3 - Math.max(0, sway) * 3.5;
      lLegLX = 6 + Math.max(0, sway) * 5.0;
      uLegRX = -3 - Math.max(0, -sway) * 3.5;
      lLegRX = 6 + Math.max(0, -sway) * 5.0;
      targetRootY += 0.015 + speakLevel * 0.024 + Math.abs(cadenceBeat) * speakLevel * 0.012;
    } else if (activity === 'working') {
      // Focused full-body crafting stance weaving luminous figure-8 motes between busy paws
      const sway = Math.sin(workPhase * 1.1);
      const cyL = Math.sin(workPhase * 2.2);
      const cxL = Math.cos(workPhase * 2.2);
      const cyR = Math.sin(workPhase * 2.2 + 2.5);
      const cxR = Math.cos(workPhase * 2.2 + 2.5);

      pelX = 5.0;
      pelY = sway * 3.0;
      pelZ = sway * 2.2;
      torX = 8.0 - breath * 1.1;
      torY = sway * 4.2;
      torZ = sway * 3.0;

      hedX = 9.5 + Math.sin(workPhase * 2.2) * 2.2;
      hedY = sway * 6.5;
      hedZ = -sway * 4.2;

      // Alternating circular weaving hand motions cleanly framing the tummy workbench
      uArmLX = -15 + cyL * 4.5;
      uArmLY = -26 + cxL * 6.5;
      uArmLZ = -15 + cyL * 7.5;
      fArmLX = -18 + cyL * 5.0;
      fArmLY = -32 + cxL * 6.5;
      fArmLZ = 22 + cyL * 7.0;

      uArmRX = -15 + cyR * 4.5;
      uArmRY = 26 - cxR * 6.5;
      uArmRZ = 15 - cyR * 7.5;
      fArmRX = -18 + cyR * 5.0;
      fArmRY = 32 - cxR * 6.5;
      fArmRZ = -22 - cyR * 7.0;

      uLegLX = -6 - Math.max(0, sway) * 2.5;
      lLegLX = 10 + Math.max(0, sway) * 3.5;
      uLegRX = -6 - Math.max(0, -sway) * 2.5;
      lLegRX = 10 + Math.max(0, -sway) * 3.5;
      targetRootY += -0.012 + Math.abs(Math.sin(workPhase * 2.2)) * 0.012;
    } else if (activity === 'resting') {
      const deepExhale = Math.sin(breathPhase * 0.85);
      pelX = -10 * (1 - sleepPeek * 0.5);
      torX = (10 - deepExhale * 3.4) * (1 - sleepPeek * 0.55);
      hedX = (15 - deepExhale * 3.0) * (1 - sleepPeek * 0.75) - sleepPeek * 4.0;
      hedZ = 9.0 * (1 - sleepPeek * 0.6) + Math.sin(breathPhase * 0.42) * 2.2;

      uArmLX = -10; uArmLY = -22 + sleepPeek * 8; uArmLZ = -44 + breathLag * 4.0 + sleepPeek * 12;
      fArmLX = -14; fArmLY = -34; fArmLZ = -8 + sleepPeek * 10;
      uArmRX = -10; uArmRY = 22 - sleepPeek * 8;  uArmRZ = 44 - breathLag * 4.0 - sleepPeek * 12;
      fArmRX = -14; fArmRY = 34;  fArmRZ = 8 - sleepPeek * 10;

      uLegLX = -24 + Math.sin(breathPhase * 0.6) * 3.5;
      lLegLX = 34;
      uLegRX = -20 - Math.sin(breathPhase * 0.6) * 3.5;
      lLegRX = 30;
      targetRootY = -0.068 + idleFloat * 1.45 + sleepPeek * 0.035;
    }

    // 1b. Orthogonal Tense Mood Posture Overlay (full guard in Idle+Tense, subtle tension on active poses)
    if (tenseFactor > 0.02 && activity !== 'resting') {
      const tf = clamp(tenseFactor, 0, 1);
      const tenseness = clamp((1.0 + tenseThreat * 0.55) * (1.0 - soothe * 0.72), 0.25, 1.55);
      const shiv = Math.sin(time * 28.0) * (1.4 + tenseThreat * 1.6) * (1.0 - soothe * 0.85) * tf;
      const flinchRoll = threatSide * tenseThreat * 9.5 * (1.0 - soothe) * tf;
      const armGuardBlend = activity === 'idle' ? tf : tf * 0.28;

      pelX += 9 * tenseness * tf * (activity === 'idle' ? 1.0 : 0.45);
      pelZ += flinchRoll * 0.45;
      torX += 12 * tenseness * tf * (activity === 'idle' ? 1.0 : 0.45);
      torZ += shiv + flinchRoll * 0.55;
      hedX += (6 * tenseness - soothe * 6.0) * tf * (activity === 'idle' ? 1.0 : 0.5);
      hedZ += flinchRoll * 0.6;

      uArmLX = lerp(uArmLX, -28 * tenseness, armGuardBlend);
      uArmLY = lerp(uArmLY, -46 * tenseness, armGuardBlend);
      uArmLZ = lerp(uArmLZ, (-12 - soothe * 24) + shiv, armGuardBlend);
      fArmLX = lerp(fArmLX, -24 * tenseness, armGuardBlend);
      fArmLY = lerp(fArmLY, -60 * tenseness, armGuardBlend);
      fArmLZ = lerp(fArmLZ, 34 * (1.0 - soothe * 0.7), armGuardBlend);

      uArmRX = lerp(uArmRX, -28 * tenseness, armGuardBlend);
      uArmRY = lerp(uArmRY, 46 * tenseness, armGuardBlend);
      uArmRZ = lerp(uArmRZ, (12 + soothe * 24) - shiv, armGuardBlend);
      fArmRX = lerp(fArmRX, -24 * tenseness, armGuardBlend);
      fArmRY = lerp(fArmRY, 60 * tenseness, armGuardBlend);
      fArmRZ = lerp(fArmRZ, -34 * (1.0 - soothe * 0.7), armGuardBlend);

      uLegLX += -16 * tenseness * tf * (activity === 'idle' ? 1.0 : 0.35);
      lLegLX += 26 * tenseness * tf * (activity === 'idle' ? 1.0 : 0.35);
      uLegRX += -16 * tenseness * tf * (activity === 'idle' ? 1.0 : 0.35);
      lLegRX += 26 * tenseness * tf * (activity === 'idle' ? 1.0 : 0.35);
      targetRootY -= 0.032 * tenseness * tf;
    }

    // 2. Distance-Synced 2-Bone Waddle Walk Cycle
    const ws = clamp(walkSpeed, 0, 1);
    if (ws > 0.005) {
      const s = Math.sin(walkPhase);
      const c = Math.cos(walkPhase);
      targetRootY += Math.abs(s) * 0.068 * ws;

      const travelYaw = clamp(bodyVelX * 18.0, -22, 22) * ws;
      const waddleRoll = s * 7.5 * ws;
      const hipTwist = s * 10.0 * ws;

      pelY += travelYaw + hipTwist;
      pelZ += waddleRoll;
      pelX += 5.5 * ws;

      torY -= hipTwist * 0.72;
      torZ -= waddleRoll * 0.55;
      torX += (4.0 + Math.abs(c) * 2.5) * ws;

      const legSwingL = s * 34.0 * ws;
      const legSwingR = -s * 34.0 * ws;
      const kneeBendL = (Math.max(0, -c) * 32.0 + Math.max(0, s) * 10.0) * ws;
      const kneeBendR = (Math.max(0, c) * 32.0 + Math.max(0, -s) * 10.0) * ws;

      uLegLX = uLegLX * (1 - ws * 0.85) + (-legSwingL);
      lLegLX = lLegLX * (1 - ws * 0.85) + kneeBendL;
      uLegRX = uLegRX * (1 - ws * 0.85) + (-legSwingR);
      lLegRX = lLegRX * (1 - ws * 0.85) + kneeBendR;

      const busyArmL =
        activity === 'thinking' ||
        activity === 'working' ||
        (activity === 'listening' && listenSide >= 0);
      const busyArmR =
        activity === 'working' ||
        (activity === 'listening' && listenSide < 0);
      const armSwingMaskL = busyArmL ? 0.14 : activity === 'speaking' ? 0.35 : 1.0;
      const armSwingMaskR =
        activity === 'thinking' ? 0.45 : busyArmR ? 0.14 : activity === 'speaking' ? 0.35 : 1.0;

      const armFwdL = -s * 28.0 * ws * armSwingMaskL;
      const armFwdR = s * 28.0 * ws * armSwingMaskR;

      uArmLY += armFwdL;
      uArmLX += (-Math.max(0, -armFwdL) * 0.45) * ws * armSwingMaskL;
      fArmLY += (-12.0 - Math.max(0, -armFwdL) * 0.55) * ws * armSwingMaskL;

      uArmRY -= armFwdR;
      uArmRX += (-Math.max(0, armFwdR) * 0.45) * ws * armSwingMaskR;
      fArmRY += (12.0 + Math.max(0, armFwdR) * 0.55) * ws * armSwingMaskR;
    }

    // 3. Expressive Interactive Joy (Hold / Petting / Spin) & Surprise
    if (joy > 0.01) {
      const flutter = Math.sin(time * 9.5) * 6.0 * petEnergy;
      const hasDedicatedArms =
        activity === 'thinking' ||
        activity === 'listening' ||
        activity === 'speaking' ||
        activity === 'working';
      const liftMask = hasDedicatedArms
        ? Math.max(isHolding ? joy : 0, smoothstep(0.40, 0.92, petEnergy))
        : joy;

      if (liftMask > 0.005 && !accent.active) {
        uArmLX = lerp(uArmLX, -14, liftMask);
        uArmLY = lerp(uArmLY, -14, liftMask);
        uArmLZ = lerp(uArmLZ, 28 + flutter, liftMask);
        fArmLX = lerp(fArmLX, -14, liftMask);
        fArmLY = lerp(fArmLY, -10, liftMask);
        fArmLZ = lerp(fArmLZ, 12 + flutter * 0.6, liftMask);

        uArmRX = lerp(uArmRX, -14, liftMask);
        uArmRY = lerp(uArmRY, 14, liftMask);
        uArmRZ = lerp(uArmRZ, -28 - flutter, liftMask);
        fArmRX = lerp(fArmRX, -14, liftMask);
        fArmRY = lerp(fArmRY, 10, liftMask);
        fArmRZ = lerp(fArmRZ, -12 - flutter * 0.6, liftMask);

        const kick = Math.sin(time * 8.5) * 14.0 * liftMask;
        uLegLX += -10 * liftMask + kick;
        lLegLX += 18 * liftMask;
        uLegRX += -10 * liftMask - kick;
        lLegRX += 18 * liftMask;
        targetRootY += liftMask * 0.065;
      }
    }

    if (surprise > 0.01 && !accent.active) {
      uArmLZ += surprise * 26.0;
      uArmRZ -= surprise * 26.0;
      uLegLX -= surprise * 14.0;
      lLegLX += surprise * 24.0;
      uLegRX -= surprise * 14.0;
      lLegRX += surprise * 24.0;
    }

    // 4. Full-Body One-Shot Accent Gestures (with Anticipation Wind-Up)
    if (accent.active) {
      pelX += accent.pelX;
      pelY += accent.pelY;
      pelZ += accent.pelZ;
      torX += accent.torX;
      torY += accent.torY;
      torZ += accent.torZ;
      hedX += accent.hedX;
      hedY += accent.hedY;
      hedZ += accent.hedZ;

      if (accent.armBlendL > 0.001) {
        const bL = clamp(accent.armBlendL, 0, 1);
        uArmLX = lerp(uArmLX, accent.uArmLX, bL);
        uArmLY = lerp(uArmLY, accent.uArmLY, bL);
        uArmLZ = lerp(uArmLZ, accent.uArmLZ, bL);
        fArmLX = lerp(fArmLX, accent.fArmLX, bL);
        fArmLY = lerp(fArmLY, accent.fArmLY, bL);
        fArmLZ = lerp(fArmLZ, accent.fArmLZ, bL);
      }
      if (accent.armBlendR > 0.001) {
        const bR = clamp(accent.armBlendR, 0, 1);
        uArmRX = lerp(uArmRX, accent.uArmRX, bR);
        uArmRY = lerp(uArmRY, accent.uArmRY, bR);
        uArmRZ = lerp(uArmRZ, accent.uArmRZ, bR);
        fArmRX = lerp(fArmRX, accent.fArmRX, bR);
        fArmRY = lerp(fArmRY, accent.fArmRY, bR);
        fArmRZ = lerp(fArmRZ, accent.fArmRZ, bR);
      }

      uLegLX += accent.uLegLX;
      lLegLX += accent.lLegLX;
      uLegRX += accent.uLegRX;
      lLegRX += accent.lLegRX;
      targetRootY += accent.rootYOffset;
    }

    // 5. Additive 3-Tier Eye-Lead Tracking (Eyes -> Head -> Torso)
    const resp =
      activity === 'listening'
        ? 0.62
        : activity === 'resting'
        ? 0.30
        : activity === 'thinking'
        ? 0.45
        : activity === 'working'
        ? 0.52
        : activity === 'speaking'
        ? 0.78
        : 1.0;

    const peekRoll =
      idleChoreoMode === 'peek_l' ? 11.0 : idleChoreoMode === 'peek_r' ? -11.0 : 0.0;
    const petRoll = petEnergy * Math.sin(time * 5.2) * 11.0;
    const petPitch = -petEnergy * 8.5;
    const dizzyRoll = dizzy * Math.sin(time * 8.5) * 16.0;

    // Tier 3: Torso follows last with graceful weight
    torY += torsoLookX * 9.5 * resp;
    torX += (-torsoLookY * 4.8 + curiosity * 4.5) * resp;

    // Tier 2: Head follows ~70ms behind eyes
    const walkHeadTrim = 1.0 - ws * 0.35;
    hedY += headLookX * 24.0 * resp * walkHeadTrim;
    hedX += -headLookY * 16.5 * resp + pitchBias * 57.3 + petPitch;
    hedZ += -headLookX * 8.0 * resp + peekRoll + petRoll + dizzyRoll + (isHolding ? -6.5 : 0.0);

    const spinFrac = clamp(Math.abs(bodySpinVal) / (Math.PI * 2), 0, 1);
    const spinArc = Math.sin(spinFrac * Math.PI) * 0.19;
    targetRootY += bounceVal * 0.075 + spinArc;

    // 6. Slerp All 11 Bones & Solve Hierarchical Dual-Quaternion Rig
    setEulerQuat(this.targetQuats[BONE.PELVIS], pelX, pelY, pelZ, 'YXZ');
    setEulerQuat(this.targetQuats[BONE.TORSO], torX, torY, torZ, 'YXZ');
    setEulerQuat(this.targetQuats[BONE.HEAD], hedX, hedY, hedZ, 'YXZ');

    setEulerQuat(this.targetQuats[BONE.UPPER_ARM_L], uArmLX, uArmLY, uArmLZ, 'YZX');
    setEulerQuat(this.targetQuats[BONE.FORE_ARM_L], fArmLX, fArmLY, fArmLZ, 'YZX');
    setEulerQuat(this.targetQuats[BONE.UPPER_ARM_R], uArmRX, uArmRY, uArmRZ, 'YZX');
    setEulerQuat(this.targetQuats[BONE.FORE_ARM_R], fArmRX, fArmRY, fArmRZ, 'YZX');

    setEulerQuat(this.targetQuats[BONE.UPPER_LEG_L], uLegLX, uLegLY, uLegLZ, 'XYZ');
    setEulerQuat(this.targetQuats[BONE.LOWER_LEG_L], lLegLX, 0, 0, 'XYZ');
    setEulerQuat(this.targetQuats[BONE.UPPER_LEG_R], uLegRX, uLegRY, uLegRZ, 'XYZ');
    setEulerQuat(this.targetQuats[BONE.LOWER_LEG_R], lLegRX, 0, 0, 'XYZ');

    for (let i = 0; i < BONE_COUNT; i++) {
      const alpha = 1 - Math.exp(-this.boneRates[i] * dt);
      this.currentQuats[i].slerp(this.targetQuats[i], alpha);
      rig.localQuats[i].copy(this.currentQuats[i]);
    }

    if (Math.abs(bodySpinVal) > 1e-4) {
      _spinQuat.setFromAxisAngle(_yAxis, bodySpinVal);
      _targetQuat.copy(_spinQuat).multiply(rig.localQuats[BONE.PELVIS]);
      rig.localQuats[BONE.PELVIS].copy(_targetQuat);
    }

    const yAlpha = 1 - Math.exp(-12.0 * dt);
    this.rootY += (targetRootY - this.rootY) * yAlpha;
    rig.rootOffset.set(bodyPosX, this.rootY, bodyPosZ + leanZ * 0.45);
    rig.solve();
  }
}

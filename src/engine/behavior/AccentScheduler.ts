import type { AccentKind, AccentOptions } from '../../types';
import { clamp, smoothstep } from '../math/springs';

export interface AccentFrame {
  active: boolean;
  // Additive spine & head Euler deltas (degrees)
  pelX: number;
  pelY: number;
  pelZ: number;
  torX: number;
  torY: number;
  torZ: number;
  hedX: number;
  hedY: number;
  hedZ: number;
  // Optional arm pose overrides with smooth blend weight [0..1]
  armBlendL: number;
  uArmLX: number;
  uArmLY: number;
  uArmLZ: number;
  fArmLX: number;
  fArmLY: number;
  fArmLZ: number;
  armBlendR: number;
  uArmRX: number;
  uArmRY: number;
  uArmRZ: number;
  fArmRX: number;
  fArmRY: number;
  fArmRZ: number;
  // Optional leg deltas (degrees)
  uLegLX: number;
  lLegLX: number;
  uLegRX: number;
  lLegRX: number;
  // Root hop & expression overlays
  rootYOffset: number;
  gazeOffsetX: number;
  gazeOffsetY: number;
  eyeOpenDelta: number;
  joyDelta: number;
  surpriseDelta: number;
  browDelta: number;
  // One-shot impulses consumed on the frame the main action lands
  bounceImpulse: number;
  spinImpulse: number;
  ahaImpulse: number;
  particleBurst: number;
}

interface ActiveAccent {
  kind: AccentKind;
  elapsed: number;
  leadDuration: number;
  mainDuration: number;
  size: number;
  side: 1 | -1;
  mainFired: boolean;
}

const DEFAULT_SPEC: Record<AccentKind, { lead: number; duration: number; asymmetric: boolean }> = {
  'soft-nod': { lead: 0.08, duration: 0.56, asymmetric: false },
  'hard-nod': { lead: 0.11, duration: 0.72, asymmetric: false },
  shake: { lead: 0.07, duration: 0.78, asymmetric: true },
  tilt: { lead: 0.09, duration: 0.96, asymmetric: true },
  glance: { lead: 0.04, duration: 0.86, asymmetric: true },
  'double-take': { lead: 0.06, duration: 1.06, asymmetric: true },
  wave: { lead: 0.12, duration: 1.32, asymmetric: true },
  aha: { lead: 0.15, duration: 1.08, asymmetric: false },
  point: { lead: 0.12, duration: 1.18, asymmetric: true },
  cheer: { lead: 0.16, duration: 1.15, asymmetric: false },
  shrug: { lead: 0.11, duration: 1.14, asymmetric: true },
  flinch: { lead: 0.03, duration: 0.74, asymmetric: true },
  spin: { lead: 0.16, duration: 1.05, asymmetric: true },
  sigh: { lead: 0.18, duration: 1.28, asymmetric: false },
};

export function createEmptyAccentFrame(): AccentFrame {
  return {
    active: false,
    pelX: 0,
    pelY: 0,
    pelZ: 0,
    torX: 0,
    torY: 0,
    torZ: 0,
    hedX: 0,
    hedY: 0,
    hedZ: 0,
    armBlendL: 0,
    uArmLX: -6,
    uArmLY: -8,
    uArmLZ: -44,
    fArmLX: -10,
    fArmLY: -12,
    fArmLZ: -10,
    armBlendR: 0,
    uArmRX: -6,
    uArmRY: 8,
    uArmRZ: 44,
    fArmRX: -10,
    fArmRY: 12,
    fArmRZ: 10,
    uLegLX: 0,
    lLegLX: 0,
    uLegRX: 0,
    lLegRX: 0,
    rootYOffset: 0,
    gazeOffsetX: 0,
    gazeOffsetY: 0,
    eyeOpenDelta: 0,
    joyDelta: 0,
    surpriseDelta: 0,
    browDelta: 0,
    bounceImpulse: 0,
    spinImpulse: 0,
    ahaImpulse: 0,
    particleBurst: 0,
  };
}

/**
 * Full-body one-shot skeletal gesture scheduler supporting anticipation wind-up (`lead`),
 * automatic left/right alternation, amplitude (`size`), and playback `speed`.
 */
export class AccentScheduler {
  private current: ActiveAccent | null = null;
  private lastSide: 1 | -1 = -1;

  public trigger(kind: AccentKind, options?: AccentOptions): void {
    const spec = DEFAULT_SPEC[kind];
    const speed = clamp(options?.speed ?? 1.0, 0.4, 2.5);
    const size = clamp(options?.size ?? 1.0, 0.35, 1.65);
    const leadDuration = clamp(
      options?.lead !== undefined ? options.lead : spec.lead,
      0.0,
      0.45
    );
    const mainDuration = spec.duration / speed;

    let side: 1 | -1;
    if (options?.side === 'left') {
      side = -1;
    } else if (options?.side === 'right') {
      side = 1;
    } else if (spec.asymmetric) {
      side = this.lastSide === 1 ? -1 : 1;
      this.lastSide = side;
    } else {
      side = 1;
    }

    this.current = {
      kind,
      elapsed: 0,
      leadDuration,
      mainDuration,
      size,
      side,
      mainFired: false,
    };
  }

  public clear(): void {
    this.current = null;
  }

  public step(dt: number): AccentFrame {
    const out = createEmptyAccentFrame();
    const cur = this.current;
    if (!cur) return out;

    cur.elapsed += dt;
    const total = cur.leadDuration + cur.mainDuration;
    if (cur.elapsed >= total) {
      this.current = null;
      return out;
    }

    out.active = true;
    const s = cur.side;
    const sz = cur.size;

    // Phase A: Anticipation wind-up (`lead`)
    if (cur.elapsed < cur.leadDuration && cur.leadDuration > 1e-4) {
      const a = Math.sin((cur.elapsed / cur.leadDuration) * Math.PI) * sz;
      this.evalAnticipation(cur.kind, a, s, out);
      return out;
    }

    // Phase B: Main gesture action
    const u = clamp((cur.elapsed - cur.leadDuration) / cur.mainDuration, 0, 1);
    const env = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.76, u);

    if (!cur.mainFired) {
      cur.mainFired = true;
      this.fireMainImpulses(cur.kind, sz, s, out);
    }

    this.evalMain(cur.kind, u, env, sz, s, out);
    return out;
  }

  private fireMainImpulses(kind: AccentKind, sz: number, side: 1 | -1, out: AccentFrame): void {
    switch (kind) {
      case 'hard-nod':
        out.bounceImpulse = 2.0 * sz;
        break;
      case 'aha':
        out.bounceImpulse = 5.0 * sz;
        out.ahaImpulse = 1.0;
        out.particleBurst = 1.05 * sz;
        break;
      case 'cheer':
        out.bounceImpulse = 6.2 * sz;
        out.particleBurst = 1.15 * sz;
        break;
      case 'spin':
        out.bounceImpulse = 6.6 * sz;
        out.spinImpulse = Math.PI * 2.0 * side;
        out.particleBurst = 1.2 * sz;
        break;
      case 'wave':
        out.bounceImpulse = 2.4 * sz;
        break;
      case 'flinch':
        out.bounceImpulse = -2.8 * sz;
        out.particleBurst = 0.65 * sz;
        break;
      case 'double-take':
        out.bounceImpulse = 2.6 * sz;
        break;
      default:
        break;
    }
  }

  private evalAnticipation(kind: AccentKind, a: number, s: 1 | -1, out: AccentFrame): void {
    switch (kind) {
      case 'soft-nod':
      case 'hard-nod':
        out.hedX = -5.5 * a;
        out.torX = -2.0 * a;
        break;
      case 'shake':
        out.hedY = -6.0 * s * a;
        break;
      case 'tilt':
        out.hedZ = -4.5 * s * a;
        break;
      case 'wave':
      case 'point':
        out.torY = -5.0 * s * a;
        out.hedZ = 4.0 * s * a;
        out.rootYOffset = -0.016 * a;
        break;
      case 'aha':
      case 'cheer':
        out.pelX = 6.0 * a;
        out.torX = 7.0 * a;
        out.uLegLX = -10.0 * a;
        out.lLegLX = 18.0 * a;
        out.uLegRX = -10.0 * a;
        out.lLegRX = 18.0 * a;
        out.rootYOffset = -0.042 * a;
        break;
      case 'spin':
        out.pelY = -16.0 * s * a;
        out.torY = -10.0 * s * a;
        out.uLegLX = -9.0 * a;
        out.lLegLX = 16.0 * a;
        out.uLegRX = -9.0 * a;
        out.lLegRX = 16.0 * a;
        out.rootYOffset = -0.038 * a;
        break;
      case 'shrug':
        out.torX = 3.5 * a;
        out.rootYOffset = -0.015 * a;
        break;
      case 'sigh':
        out.torX = -5.5 * a;
        out.hedX = -5.5 * a;
        out.rootYOffset = 0.026 * a;
        break;
      default:
        break;
    }
  }

  private evalMain(
    kind: AccentKind,
    u: number,
    env: number,
    sz: number,
    s: 1 | -1,
    out: AccentFrame
  ): void {
    switch (kind) {
      case 'soft-nod': {
        const dip = Math.sin(u * Math.PI);
        out.hedX = 14.5 * dip * sz;
        out.torX = 3.2 * dip * sz;
        out.gazeOffsetY = -0.10 * dip * sz;
        break;
      }
      case 'hard-nod': {
        const beat = Math.max(0, Math.sin(u * Math.PI * 2.0)) * (1.0 - u * 0.25);
        out.hedX = 21.0 * beat * sz;
        out.torX = 6.5 * beat * sz;
        out.rootYOffset = -0.018 * beat * sz;
        break;
      }
      case 'shake': {
        const osc = Math.sin(u * Math.PI * 3.0) * env;
        out.hedY = 21.0 * s * osc * sz;
        out.hedZ = -5.0 * s * osc * sz;
        out.torY = 4.0 * s * osc * sz;
        out.browDelta = 0.14 * env * sz;
        break;
      }
      case 'tilt': {
        const holdEnv = smoothstep(0.0, 0.20, u) * smoothstep(1.0, 0.68, u);
        out.hedZ = 17.5 * s * holdEnv * sz;
        out.hedY = 7.0 * s * holdEnv * sz;
        out.torZ = 4.2 * s * holdEnv * sz;
        out.eyeOpenDelta = 0.16 * holdEnv * sz;
        break;
      }
      case 'glance': {
        const holdEnv = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.72, u);
        out.gazeOffsetX = 0.92 * s * holdEnv * sz;
        out.gazeOffsetY = 0.10 * holdEnv * sz;
        out.hedY = 15.0 * s * smoothstep(0.06, 0.28, u) * smoothstep(1.0, 0.68, u) * sz;
        out.hedZ = -4.0 * s * holdEnv * sz;
        break;
      }
      case 'double-take': {
        if (u < 0.34) {
          const p = Math.sin((u / 0.34) * Math.PI);
          out.hedY = -12.0 * s * p * sz;
          out.gazeOffsetX = -0.55 * s * p * sz;
        } else {
          const v = (u - 0.34) / 0.66;
          const snap = smoothstep(0.0, 0.16, v) * smoothstep(1.0, 0.65, v);
          out.hedY = 24.0 * s * snap * sz;
          out.hedZ = -6.5 * s * snap * sz;
          out.torY = 7.0 * s * snap * sz;
          out.gazeOffsetX = 1.0 * s * snap * sz;
          out.surpriseDelta = 0.68 * snap * sz;
          out.eyeOpenDelta = 0.24 * snap * sz;
          out.rootYOffset = 0.032 * Math.sin(v * Math.PI) * sz;
        }
        break;
      }
      case 'wave': {
        const w = smoothstep(0.0, 0.16, u) * smoothstep(1.0, 0.78, u);
        const osc = Math.sin(u * Math.PI * 5.0) * 16.0 * sz;
        out.hedZ = -9.5 * s * w * sz;
        out.torZ = -3.8 * s * w * sz;
        out.joyDelta = 0.62 * w * sz;
        out.rootYOffset = 0.025 * w * sz;
        if (s > 0) {
          out.armBlendL = w;
          out.uArmLX = -12;
          out.uArmLY = -14;
          out.uArmLZ = 28 + osc * 0.45;
          out.fArmLX = -12;
          out.fArmLY = -12;
          out.fArmLZ = 40 + osc;
        } else {
          out.armBlendR = w;
          out.uArmRX = -12;
          out.uArmRY = 14;
          out.uArmRZ = -28 - osc * 0.45;
          out.fArmRX = -12;
          out.fArmRY = 12;
          out.fArmRZ = -40 - osc;
        }
        break;
      }
      case 'aha': {
        const arc = Math.sin(u * Math.PI);
        const w = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.72, u);
        out.torX = -7.5 * w * sz;
        out.hedX = -8.0 * w * sz;
        out.hedZ = -6.0 * w * sz;
        out.eyeOpenDelta = 0.26 * w * sz;
        out.surpriseDelta = 0.42 * w * sz;
        out.joyDelta = 0.32 * w * sz;
        out.rootYOffset = 0.088 * arc * sz;
        out.armBlendL = w;
        out.uArmLX = -14;
        out.uArmLY = -16;
        out.uArmLZ = 34 * sz;
        out.fArmLX = -12;
        out.fArmLY = -12;
        out.fArmLZ = 20 * sz;
        break;
      }
      case 'point': {
        const w = smoothstep(0.0, 0.18, u) * smoothstep(1.0, 0.76, u);
        const beat = Math.sin(u * Math.PI * 2.0) * 4.5 * w;
        out.torY = 10.5 * s * w * sz;
        out.hedY = 15.0 * s * w * sz;
        out.hedZ = -4.5 * s * w * sz;
        out.gazeOffsetX = 0.85 * s * w * sz;
        out.eyeOpenDelta = 0.14 * w * sz;
        if (s > 0) {
          out.armBlendL = w;
          out.uArmLX = -8;
          out.uArmLY = -26;
          out.uArmLZ = 8 + beat;
          out.fArmLX = -8;
          out.fArmLY = -16;
          out.fArmLZ = 6 + beat * 0.5;
        } else {
          out.armBlendR = w;
          out.uArmRX = -8;
          out.uArmRY = 26;
          out.uArmRZ = -8 - beat;
          out.fArmRX = -8;
          out.fArmRY = 16;
          out.fArmRZ = -6 - beat * 0.5;
        }
        break;
      }
      case 'cheer': {
        const hop = Math.sin(u * Math.PI);
        const w = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.76, u);
        const flutter = Math.sin(u * Math.PI * 6.0) * 6.5;
        out.torX = -5.5 * w * sz;
        out.hedX = -6.0 * w * sz;
        out.joyDelta = 0.96 * w * sz;
        out.rootYOffset = 0.115 * hop * sz;
        out.armBlendL = w;
        out.uArmLX = -14;
        out.uArmLY = -12;
        out.uArmLZ = 32 + flutter;
        out.fArmLX = -14;
        out.fArmLY = -10;
        out.fArmLZ = 18 + flutter * 0.6;
        out.armBlendR = w;
        out.uArmRX = -14;
        out.uArmRY = 12;
        out.uArmRZ = -32 - flutter;
        out.fArmRX = -14;
        out.fArmRY = 10;
        out.fArmRZ = -18 - flutter * 0.6;
        const kick = Math.sin(u * Math.PI * 4.0) * 14.0 * w;
        out.uLegLX = -12 * w + kick;
        out.lLegLX = 20 * w;
        out.uLegRX = -12 * w - kick;
        out.lLegRX = 20 * w;
        break;
      }
      case 'shrug': {
        const w = smoothstep(0.0, 0.18, u) * smoothstep(1.0, 0.74, u);
        out.torX = -3.0 * w * sz;
        out.hedZ = 13.5 * s * w * sz;
        out.hedX = -3.5 * w * sz;
        out.gazeOffsetY = 0.24 * w * sz;
        out.browDelta = 0.14 * w * sz;
        out.rootYOffset = 0.018 * w * sz;
        // Palms-out lifted open shrug within verified clean DQS bend envelope
        out.armBlendL = w;
        out.uArmLX = -12;
        out.uArmLY = -18;
        out.uArmLZ = -12;
        out.fArmLX = -18;
        out.fArmLY = -28;
        out.fArmLZ = 28;
        out.armBlendR = w;
        out.uArmRX = -12;
        out.uArmRY = 18;
        out.uArmRZ = 12;
        out.fArmRX = -18;
        out.fArmRY = 28;
        out.fArmRZ = -28;
        break;
      }
      case 'flinch': {
        const w = smoothstep(0.0, 0.10, u) * smoothstep(1.0, 0.56, u);
        out.pelX = -6.0 * w * sz;
        out.torX = 11.5 * w * sz;
        out.hedX = 7.5 * w * sz;
        out.hedZ = 9.0 * s * w * sz;
        out.surpriseDelta = 0.88 * w * sz;
        out.browDelta = 0.30 * w * sz;
        out.rootYOffset = -0.042 * w * sz;
        out.armBlendL = w;
        out.uArmLX = -22;
        out.uArmLY = -36;
        out.uArmLZ = -10;
        out.fArmLX = -20;
        out.fArmLY = -48;
        out.fArmLZ = 26;
        out.armBlendR = w;
        out.uArmRX = -22;
        out.uArmRY = 36;
        out.uArmRZ = 10;
        out.fArmRX = -20;
        out.fArmRY = 48;
        out.fArmRZ = -26;
        out.uLegLX = -14 * w;
        out.lLegLX = 22 * w;
        out.uLegRX = -14 * w;
        out.lLegRX = 22 * w;
        break;
      }
      case 'spin': {
        const w = smoothstep(0.0, 0.16, u) * smoothstep(1.0, 0.72, u);
        out.joyDelta = 0.88 * w * sz;
        out.armBlendL = w;
        out.uArmLX = -12;
        out.uArmLY = -14;
        out.uArmLZ = 26;
        out.fArmLX = -12;
        out.fArmLY = -10;
        out.fArmLZ = 14;
        out.armBlendR = w;
        out.uArmRX = -12;
        out.uArmRY = 14;
        out.uArmRZ = -26;
        out.fArmRX = -12;
        out.fArmRY = 10;
        out.fArmRZ = -14;
        break;
      }
      case 'sigh': {
        const exhale = smoothstep(0.0, 0.24, u) * smoothstep(1.0, 0.65, u);
        out.torX = 10.5 * exhale * sz;
        out.hedX = 12.5 * exhale * sz;
        out.hedZ = 5.0 * exhale * sz;
        out.eyeOpenDelta = -0.58 * exhale * sz;
        out.rootYOffset = -0.032 * exhale * sz;
        out.armBlendL = exhale * 0.65;
        out.uArmLX = -4;
        out.uArmLY = -6;
        out.uArmLZ = -48;
        out.fArmLX = -8;
        out.fArmLY = -10;
        out.fArmLZ = -14;
        out.armBlendR = exhale * 0.65;
        out.uArmRX = -4;
        out.uArmRY = 6;
        out.uArmRZ = 48;
        out.fArmRX = -8;
        out.fArmRY = 10;
        out.fArmRZ = 14;
        break;
      }
    }
  }
}

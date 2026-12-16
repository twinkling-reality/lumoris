import {
  MOOD_NAMES,
  type MoodInput,
  type MoodName,
  type MoodPreset,
  type MoodVisuals,
  type PadMood,
  type RgbTuple,
} from '../types';
import { clamp } from '../engine/math/springs';

/**
 * 8 named emotional anchor points spanning 3D Pleasure-Arousal-Dominance (PAD) space.
 * Any arbitrary continuous { pleasure, arousal, dominance } coordinate blends smoothly
 * across these anchors via Shepard inverse-distance weighting, hitting presets verbatim.
 */
export const MOOD_PRESETS: Record<MoodName, MoodPreset> = {
  calm: {
    id: 'calm',
    label: 'Calm',
    pad: { pleasure: 0.25, arousal: -0.25, dominance: 0.15 },
    swatchHex: '#a5b7ec',
    visuals: {
      breathSpeed: 1.0,
      breathAmp: 1.0,
      spikeAmp: 0.0,
      spikeFreq: 9.0,
      jitterAmp: 0.0,
      shimmerAmp: 0.10,
      contrast: 1.08,
      frostMult: 1.0,
      stippleMult: 1.0,
      particleEnergy: 0.72,
      particleScatter: 0.0,
      presenceAlpha: 1.0,
      eyeOpen: 1.0,
      eyeBrowTilt: 0.0,
      eyeGlow: 1.0,
      moodJoy: 0.0,
      blushBoost: 0.0,
      pitchBias: 0.0,
      leanZ: 0.0,
      rimAqua: [0.84, 0.90, 0.99],
      coreGold: [1.00, 0.85, 0.44],
      accentCoral: [0.99, 0.48, 0.54],
      shadowPeriwinkle: [0.46, 0.50, 0.88],
    },
  },
  warm: {
    id: 'warm',
    label: 'Warm',
    pad: { pleasure: 0.68, arousal: -0.04, dominance: 0.22 },
    swatchHex: '#f6b17a',
    visuals: {
      breathSpeed: 0.94,
      breathAmp: 1.12,
      spikeAmp: 0.0,
      spikeFreq: 8.5,
      jitterAmp: 0.0,
      shimmerAmp: 0.22,
      contrast: 1.04,
      frostMult: 1.08,
      stippleMult: 0.96,
      particleEnergy: 0.82,
      particleScatter: -0.04,
      presenceAlpha: 1.0,
      eyeOpen: 0.98,
      eyeBrowTilt: 0.0,
      eyeGlow: 1.12,
      moodJoy: 0.34,
      blushBoost: 0.36,
      pitchBias: -0.02,
      leanZ: 0.04,
      rimAqua: [0.96, 0.90, 0.86],
      coreGold: [1.00, 0.86, 0.46],
      accentCoral: [1.00, 0.52, 0.52],
      shadowPeriwinkle: [0.62, 0.52, 0.82],
    },
  },
  curious: {
    id: 'curious',
    label: 'Curious',
    pad: { pleasure: 0.36, arousal: 0.44, dominance: 0.08 },
    swatchHex: '#6dd7cc',
    visuals: {
      breathSpeed: 1.24,
      breathAmp: 1.08,
      spikeAmp: 0.0,
      spikeFreq: 11.5,
      jitterAmp: 0.0,
      shimmerAmp: 0.54,
      contrast: 1.09,
      frostMult: 0.94,
      stippleMult: 1.06,
      particleEnergy: 1.18,
      particleScatter: 0.08,
      presenceAlpha: 1.0,
      eyeOpen: 1.20,
      eyeBrowTilt: 0.0,
      eyeGlow: 1.22,
      moodJoy: 0.06,
      blushBoost: 0.14,
      pitchBias: -0.05,
      leanZ: 0.08,
      rimAqua: [0.62, 0.94, 0.92],
      coreGold: [0.99, 0.90, 0.50],
      accentCoral: [0.99, 0.54, 0.58],
      shadowPeriwinkle: [0.40, 0.60, 0.91],
    },
  },
  delighted: {
    id: 'delighted',
    label: 'Delighted',
    pad: { pleasure: 0.94, arousal: 0.74, dominance: 0.46 },
    swatchHex: '#ff9684',
    visuals: {
      breathSpeed: 1.40,
      breathAmp: 1.20,
      spikeAmp: 0.0,
      spikeFreq: 11.0,
      jitterAmp: 0.0,
      shimmerAmp: 0.64,
      contrast: 1.10,
      frostMult: 0.98,
      stippleMult: 1.06,
      particleEnergy: 1.48,
      particleScatter: 0.04,
      presenceAlpha: 1.0,
      eyeOpen: 1.12,
      eyeBrowTilt: 0.0,
      eyeGlow: 1.28,
      moodJoy: 0.76,
      blushBoost: 0.62,
      pitchBias: -0.06,
      leanZ: 0.06,
      rimAqua: [0.96, 0.92, 0.96],
      coreGold: [1.00, 0.89, 0.40],
      accentCoral: [1.00, 0.48, 0.58],
      shadowPeriwinkle: [0.58, 0.52, 0.92],
    },
  },
  unsure: {
    id: 'unsure',
    label: 'Unsure',
    pad: { pleasure: -0.28, arousal: 0.10, dominance: -0.60 },
    swatchHex: '#9c95cf',
    visuals: {
      breathSpeed: 1.14,
      breathAmp: 0.82,
      spikeAmp: 0.08,
      spikeFreq: 12.0,
      jitterAmp: 0.06,
      shimmerAmp: 0.18,
      contrast: 1.04,
      frostMult: 1.10,
      stippleMult: 1.04,
      particleEnergy: 0.96,
      particleScatter: 0.22,
      presenceAlpha: 0.98,
      eyeOpen: 0.88,
      eyeBrowTilt: 0.18,
      eyeGlow: 1.04,
      moodJoy: 0.0,
      blushBoost: 0.06,
      pitchBias: 0.05,
      leanZ: -0.05,
      rimAqua: [0.80, 0.86, 0.99],
      coreGold: [0.96, 0.84, 0.62],
      accentCoral: [0.88, 0.56, 0.74],
      shadowPeriwinkle: [0.44, 0.44, 0.84],
    },
  },
  tense: {
    id: 'tense',
    label: 'Tense',
    pad: { pleasure: -0.82, arousal: 0.88, dominance: -0.32 },
    swatchHex: '#e65a67',
    visuals: {
      breathSpeed: 2.15,
      breathAmp: 0.65,
      spikeAmp: 1.0,
      spikeFreq: 16.5,
      jitterAmp: 0.85,
      shimmerAmp: 0.65,
      contrast: 1.32,
      frostMult: 0.56,
      stippleMult: 1.25,
      particleEnergy: 2.35,
      particleScatter: 0.85,
      presenceAlpha: 1.0,
      eyeOpen: 0.66,
      eyeBrowTilt: 0.74,
      eyeGlow: 1.32,
      moodJoy: 0.0,
      blushBoost: 0.0,
      pitchBias: 0.04,
      leanZ: -0.07,
      rimAqua: [0.64, 0.82, 1.00],
      coreGold: [1.00, 0.70, 0.40],
      accentCoral: [0.98, 0.34, 0.44],
      shadowPeriwinkle: [0.28, 0.30, 0.72],
    },
  },
  shy: {
    id: 'shy',
    label: 'Shy',
    pad: { pleasure: 0.16, arousal: -0.14, dominance: -0.80 },
    swatchHex: '#f59ab2',
    visuals: {
      breathSpeed: 1.06,
      breathAmp: 0.86,
      spikeAmp: 0.0,
      spikeFreq: 8.5,
      jitterAmp: 0.0,
      shimmerAmp: 0.14,
      contrast: 0.98,
      frostMult: 1.15,
      stippleMult: 0.94,
      particleEnergy: 0.68,
      particleScatter: -0.06,
      presenceAlpha: 0.97,
      eyeOpen: 0.84,
      eyeBrowTilt: 0.0,
      eyeGlow: 1.02,
      moodJoy: 0.12,
      blushBoost: 0.78,
      pitchBias: 0.12,
      leanZ: -0.06,
      rimAqua: [0.92, 0.88, 0.98],
      coreGold: [1.00, 0.84, 0.66],
      accentCoral: [1.00, 0.46, 0.60],
      shadowPeriwinkle: [0.58, 0.52, 0.88],
    },
  },
  sleepy: {
    id: 'sleepy',
    label: 'Sleepy',
    pad: { pleasure: 0.10, arousal: -0.88, dominance: -0.36 },
    swatchHex: '#c6c9e5',
    visuals: {
      breathSpeed: 0.58,
      breathAmp: 1.28,
      spikeAmp: 0.0,
      spikeFreq: 6.5,
      jitterAmp: 0.0,
      shimmerAmp: 0.04,
      contrast: 0.82,
      frostMult: 1.36,
      stippleMult: 0.70,
      particleEnergy: 0.38,
      particleScatter: 0.12,
      presenceAlpha: 0.88,
      eyeOpen: 0.24,
      eyeBrowTilt: 0.0,
      eyeGlow: 0.96,
      moodJoy: 0.0,
      blushBoost: 0.12,
      pitchBias: 0.14,
      leanZ: -0.04,
      rimAqua: [0.88, 0.92, 0.98],
      coreGold: [0.98, 0.88, 0.76],
      accentCoral: [0.95, 0.72, 0.78],
      shadowPeriwinkle: [0.66, 0.68, 0.88],
    },
  },
};

const MOOD_LIST: readonly MoodPreset[] = MOOD_NAMES.map((id) => MOOD_PRESETS[id]);

export function normalizePad(input: MoodInput, fallback: PadMood = MOOD_PRESETS.calm.pad): PadMood {
  if (typeof input === 'string') {
    const p = MOOD_PRESETS[input]?.pad ?? fallback;
    return { pleasure: p.pleasure, arousal: p.arousal, dominance: p.dominance };
  }
  return {
    pleasure: clamp(input.pleasure ?? fallback.pleasure, -1, 1),
    arousal: clamp(input.arousal ?? fallback.arousal, -1, 1),
    dominance: clamp(input.dominance ?? fallback.dominance, -1, 1),
  };
}

export function findClosestMoodName(pad: PadMood): MoodName {
  let best: MoodName = 'calm';
  let bestD2 = Infinity;
  for (const preset of MOOD_LIST) {
    const dp = pad.pleasure - preset.pad.pleasure;
    const da = pad.arousal - preset.pad.arousal;
    const dd = pad.dominance - preset.pad.dominance;
    const d2 = dp * dp + da * da + dd * dd;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = preset.id;
    }
  }
  return best;
}

/**
 * Continuously resolves any 3D PAD coordinate into visual/optical/eye parameters
 * via Shepard inverse-distance-cubed interpolation across all 8 named presets.
 */
export function resolvePadToVisuals(pad: PadMood): MoodVisuals {
  const weights: number[] = new Array(MOOD_LIST.length);
  let wSum = 0;

  for (let i = 0; i < MOOD_LIST.length; i++) {
    const p = MOOD_LIST[i].pad;
    const d = Math.hypot(
      pad.pleasure - p.pleasure,
      pad.arousal - p.arousal,
      pad.dominance - p.dominance
    );
    if (d < 1e-4) {
      return MOOD_LIST[i].visuals;
    }
    const w = 1.0 / (d * d * d + 1e-6);
    weights[i] = w;
    wSum += w;
  }

  let breathSpeed = 0;
  let breathAmp = 0;
  let spikeAmp = 0;
  let spikeFreq = 0;
  let jitterAmp = 0;
  let shimmerAmp = 0;
  let contrast = 0;
  let frostMult = 0;
  let stippleMult = 0;
  let particleEnergy = 0;
  let particleScatter = 0;
  let presenceAlpha = 0;
  let eyeOpen = 0;
  let eyeBrowTilt = 0;
  let eyeGlow = 0;
  let moodJoy = 0;
  let blushBoost = 0;
  let pitchBias = 0;
  let leanZ = 0;

  const rim: [number, number, number] = [0, 0, 0];
  const core: [number, number, number] = [0, 0, 0];
  const coral: [number, number, number] = [0, 0, 0];
  const shadow: [number, number, number] = [0, 0, 0];

  const invW = 1.0 / Math.max(wSum, 1e-6);
  for (let i = 0; i < MOOD_LIST.length; i++) {
    const w = weights[i] * invW;
    const v = MOOD_LIST[i].visuals;
    breathSpeed += v.breathSpeed * w;
    breathAmp += v.breathAmp * w;
    spikeAmp += v.spikeAmp * w;
    spikeFreq += v.spikeFreq * w;
    jitterAmp += v.jitterAmp * w;
    shimmerAmp += v.shimmerAmp * w;
    contrast += v.contrast * w;
    frostMult += v.frostMult * w;
    stippleMult += v.stippleMult * w;
    particleEnergy += v.particleEnergy * w;
    particleScatter += v.particleScatter * w;
    presenceAlpha += v.presenceAlpha * w;
    eyeOpen += v.eyeOpen * w;
    eyeBrowTilt += v.eyeBrowTilt * w;
    eyeGlow += v.eyeGlow * w;
    moodJoy += v.moodJoy * w;
    blushBoost += v.blushBoost * w;
    pitchBias += v.pitchBias * w;
    leanZ += v.leanZ * w;

    for (let c = 0; c < 3; c++) {
      rim[c] += v.rimAqua[c] * w;
      core[c] += v.coreGold[c] * w;
      coral[c] += v.accentCoral[c] * w;
      shadow[c] += v.shadowPeriwinkle[c] * w;
    }
  }

  return {
    breathSpeed,
    breathAmp,
    spikeAmp: clamp(spikeAmp, 0, 1.15),
    spikeFreq,
    jitterAmp: clamp(jitterAmp, 0, 1.1),
    shimmerAmp,
    contrast,
    frostMult,
    stippleMult,
    particleEnergy,
    particleScatter,
    presenceAlpha,
    eyeOpen,
    eyeBrowTilt,
    eyeGlow,
    moodJoy: clamp(moodJoy, 0, 1),
    blushBoost: clamp(blushBoost, 0, 1),
    pitchBias,
    leanZ,
    rimAqua: rim as RgbTuple,
    coreGold: core as RgbTuple,
    accentCoral: coral as RgbTuple,
    shadowPeriwinkle: shadow as RgbTuple,
  };
}

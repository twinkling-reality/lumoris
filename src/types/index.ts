export type Activity =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'working'
  | 'resting';

export const ACTIVITIES: readonly Activity[] = [
  'idle',
  'listening',
  'thinking',
  'speaking',
  'working',
  'resting',
] as const;

export const ACTIVITY_LABELS: Record<Activity, string> = {
  idle: 'Idle',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
  working: 'Working',
  resting: 'Resting',
};

export interface PadMood {
  pleasure: number;  // [-1, 1] unpleasant / tense <-> warm / delighted
  arousal: number;   // [-1, 1] sleepy / calm <-> excited / high-energy
  dominance: number; // [-1, 1] shy / unsure <-> confident / assured
}

export type MoodName =
  | 'calm'
  | 'warm'
  | 'curious'
  | 'delighted'
  | 'unsure'
  | 'tense'
  | 'shy'
  | 'sleepy';

export const MOOD_NAMES: readonly MoodName[] = [
  'calm',
  'warm',
  'curious',
  'delighted',
  'unsure',
  'tense',
  'shy',
  'sleepy',
] as const;

export const MOOD_LABELS: Record<MoodName, string> = {
  calm: 'Calm',
  warm: 'Warm',
  curious: 'Curious',
  delighted: 'Delighted',
  unsure: 'Unsure',
  tense: 'Tense',
  shy: 'Shy',
  sleepy: 'Sleepy',
};

export type MoodInput = MoodName | Partial<PadMood>;

export interface FeelOptions {
  /** Hold duration in seconds before automatically returning to restingMood. */
  hold?: number;
  /** Transition time in seconds (default 0.45). */
  over?: number;
  /** Trigger a subtle elastic settle impulse when entering this mood. */
  settleMotion?: boolean;
}

export type AccentKind =
  | 'soft-nod'
  | 'hard-nod'
  | 'shake'
  | 'tilt'
  | 'glance'
  | 'double-take'
  | 'wave'
  | 'aha'
  | 'point'
  | 'cheer'
  | 'shrug'
  | 'flinch'
  | 'spin'
  | 'sigh';

export const ACCENT_KINDS: readonly AccentKind[] = [
  'wave',
  'soft-nod',
  'hard-nod',
  'shake',
  'tilt',
  'aha',
  'point',
  'cheer',
  'shrug',
  'spin',
  'sigh',
  'flinch',
  'glance',
  'double-take',
] as const;

export interface AccentOptions {
  /** Anticipation wind-up duration in seconds before the main gesture lands. */
  lead?: number;
  /** Amplitude multiplier (default 1.0). */
  size?: number;
  /** Playback speed multiplier (default 1.0). */
  speed?: number;
  /** Preferred side for asymmetric gestures (alternates automatically when omitted). */
  side?: 'left' | 'right';
}

export type FaceMode = 'featureless' | 'eyes';

export type BackdropMode = 'white' | 'ice' | 'slate';

export type CameraFraming = 'wide' | 'full' | 'close';

export type IdleChoreoMode = 'none' | 'peek_l' | 'peek_r' | 'wiggle' | 'stretch';

export type RgbTuple = readonly [number, number, number];

export interface LabTuning {
  stippleDensity: number; // Luminous frosted micro-grain & highlight speckles
  opticalFrost: number;   // Velvet backlit optical frost diffusion
  particleDrift: number;  // Calligraphic cursor swirl & orbital arcs
  filmGrain: number;      // 24fps analog 35mm film grain
  colorSaturation: number;
}

export const DEFAULT_TUNING: LabTuning = {
  stippleDensity: 0.55,
  opticalFrost: 0.62,
  particleDrift: 0.58,
  filmGrain: 0.44,
  colorSaturation: 1.08,
};

export interface BackdropConfig {
  id: BackdropMode;
  label: string;
  hex: string;
  rgb: RgbTuple;
  darkness: number;
  uiInk: string;
  uiMuted: string;
  uiSurface: string;
  uiBorder: string;
}

export interface MoodVisuals {
  breathSpeed: number;
  breathAmp: number;
  spikeAmp: number;
  spikeFreq: number;
  jitterAmp: number;
  shimmerAmp: number;
  contrast: number;
  frostMult: number;
  stippleMult: number;
  particleEnergy: number;
  particleScatter: number;
  presenceAlpha: number;
  eyeOpen: number;
  eyeBrowTilt: number;
  eyeGlow: number;
  moodJoy: number;
  blushBoost: number;
  pitchBias: number;
  leanZ: number;
  rimAqua: RgbTuple;
  coreGold: RgbTuple;
  accentCoral: RgbTuple;
  shadowPeriwinkle: RgbTuple;
}

export interface MoodPreset {
  id: MoodName;
  label: string;
  pad: PadMood;
  swatchHex: string;
  visuals: MoodVisuals;
}

export interface ActivityModifier {
  leanZAdd: number;
  pitchBiasAdd: number;
  breathSpeedMult: number;
  breathAmpMult: number;
  shimmerAdd: number;
  frostMult: number;
  stippleMult: number;
  particleEnergyMult: number;
  particleScatterAdd: number;
  presenceAlphaMult: number;
  eyeOpenAdd: number;
  eyeOpenMax: number;
  eyeBrowAdd: number;
  eyeGlowAdd: number;
  tintMix: number;
  tintRim: RgbTuple;
  tintCore: RgbTuple;
  tintCoral: RgbTuple;
  tintShadow: RgbTuple;
}

export interface FramingPreset {
  id: CameraFraming;
  label: string;
  camY: number;
  camZ: number;
  lookY: number;
  groundPool: number;
}

export interface PresenceTelemetry {
  fps: number;
  particleCount: number;
}

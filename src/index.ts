export { PresenceEngine, type PresenceEngineOptions } from './engine/PresenceEngine';
export { BACKDROP_CONFIGS, BACKDROP_ORDER } from './config/backdrops';
export { FRAMING_ORDER, FRAMING_PRESETS } from './config/framing';
export {
  MOOD_PRESETS,
  findClosestMoodName,
  normalizePad,
  resolvePadToVisuals,
} from './config/moods';
export { ACTIVITY_MODIFIERS } from './config/states';
export {
  ACCENT_KINDS,
  ACTIVITIES,
  ACTIVITY_LABELS,
  DEFAULT_TUNING,
  MOOD_LABELS,
  MOOD_NAMES,
  type AccentKind,
  type AccentOptions,
  type Activity,
  type ActivityModifier,
  type BackdropConfig,
  type BackdropMode,
  type CameraFraming,
  type FaceMode,
  type FeelOptions,
  type FramingPreset,
  type IdleChoreoMode,
  type LabTuning,
  type MoodInput,
  type MoodName,
  type MoodPreset,
  type MoodVisuals,
  type PadMood,
  type PresenceTelemetry,
  type RgbTuple,
} from './types';

import type { CameraFraming, FramingPreset } from '../types';

export const CAMERA_FOV_DEG = 34;

export const FRAMING_ORDER: readonly CameraFraming[] = ['full', 'close', 'wide'] as const;

export const FRAMING_PRESETS: Record<CameraFraming, FramingPreset> = {
  full: { id: 'full', label: 'Full', camY: 0.12, camZ: 3.78, lookY: 0.09, groundPool: 1.0 },
  close: { id: 'close', label: 'Close', camY: 0.44, camZ: 2.18, lookY: 0.42, groundPool: 0.0 },
  wide: { id: 'wide', label: 'Wide', camY: 0.10, camZ: 4.80, lookY: 0.07, groundPool: 1.0 },
};

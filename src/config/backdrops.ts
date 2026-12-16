import type { BackdropConfig, BackdropMode } from '../types';

export const BACKDROP_ORDER: readonly BackdropMode[] = ['white', 'ice', 'slate'] as const;

export const BACKDROP_CONFIGS: Record<BackdropMode, BackdropConfig> = {
  white: {
    id: 'white',
    label: 'Pure White',
    hex: '#FFFFFF',
    rgb: [1.0, 1.0, 1.0],
    darkness: 0.0,
    uiInk: '#14171A',
    uiMuted: '#5C6974',
    uiSurface: 'rgba(255, 255, 255, 0.78)',
    uiBorder: 'rgba(20, 23, 26, 0.11)',
  },
  ice: {
    id: 'ice',
    label: 'Ice Slate',
    hex: '#DCE6EC',
    rgb: [220 / 255, 230 / 255, 236 / 255],
    darkness: 0.16,
    uiInk: '#14171A',
    uiMuted: '#4E5D69',
    uiSurface: 'rgba(242, 247, 250, 0.74)',
    uiBorder: 'rgba(20, 23, 26, 0.13)',
  },
  slate: {
    id: 'slate',
    label: 'Deep Slate',
    hex: '#7E9FB0',
    rgb: [126 / 255, 159 / 255, 176 / 255],
    darkness: 0.85,
    uiInk: '#F4F8FA',
    uiMuted: 'rgba(244, 248, 250, 0.72)',
    uiSurface: 'rgba(22, 36, 46, 0.42)',
    uiBorder: 'rgba(244, 248, 250, 0.22)',
  },
};

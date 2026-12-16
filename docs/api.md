# Lumoris API and Integration Guide

This guide documents the headless `PresenceEngine` API exported from `src/index.ts` for embedding Lumoris into web apps, Electron/Tauri shells, or React interfaces.

## Initialization

```ts
import {
  PresenceEngine,
  DEFAULT_TUNING,
  type PresenceEngineOptions,
} from '../src';

const options: PresenceEngineOptions = {
  canvas,
  initialTuning: DEFAULT_TUNING,
  initialActivity: 'idle',
  initialMood: 'calm',
  initialFaceMode: 'eyes',
  initialFraming: 'full',
  assetUrl: '/models/chibi-spirit.bin',
  onTelemetry: ({ fps, particleCount }) => {
    // Emitted approximately every 350ms
  },
};

const engine = new PresenceEngine(options);
```

### `PresenceEngineOptions`

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `canvas` | `HTMLCanvasElement` | required | Target WebGL2 canvas element |
| `initialTuning` | `LabTuning` | required | Initial optical tuning (`DEFAULT_TUNING` recommended) |
| `initialActivity` | `Activity` | `'idle'` | Starting activity state |
| `initialMood` | `MoodInput` | `'calm'` | Starting resting mood (preset name or partial PAD object) |
| `initialFaceMode` | `FaceMode` | `'eyes'` | `'eyes'` or `'featureless'` |
| `initialFraming` | `CameraFraming` | `'full'` | `'wide'`, `'full'`, or `'close'` |
| `assetUrl` | `string` | `'/models/chibi-spirit.bin'` | Public URL to the `CHB4` rigged binary mesh |
| `onTelemetry` | `(t: PresenceTelemetry) => void` | `undefined` | Optional periodic FPS and particle count callback |

## Core Expression Methods

### `setActivity(activity: Activity): void`

Sets the functional state independently of the active mood. Transitions smoothly across skeletal poses, locomotion, gaze rules, and particle formations.

| Activity | Visual and Behavioral Role |
| --- | --- |
| `'idle'` | Relaxed stance, autonomous roaming, subtle breathing, occasional wiggle/stretch/peek |
| `'listening'` | Bilateral cupped-paw-to-ear pose, inward acoustic sound-wave arcs, head-nod acknowledgement |
| `'thinking'` | Paw-to-chin and hand-on-hip pondering, gentle pacing, crown constellation halo, periodic idea spark |
| `'speaking'` | Rhythmic two-hand conversational gestures, warm vocal chest glow, outward bilateral vocal arcs |
| `'working'` | Planted forward crafting stance weaving a luminous figure-8 constellation between raised paws |
| `'resting'` | Settled sleeping posture, closed downward eye arcs, slow-rising dream wisps, gentle wake peek on click |

Switching away from `'listening'` automatically stops an active microphone capture.

### `feel(mood: MoodInput, options?: FeelOptions): void`

Drives emotional temperament in continuous 3D Pleasure-Arousal-Dominance (`PAD`) space.

```ts
// Named preset
engine.feel('delighted');

// Named preset with timed hold (auto-returns to resting mood after 2.4s)
engine.feel('curious', { hold: 2.4, over: 0.35, settleMotion: true });

// Arbitrary continuous PAD coordinate (each axis clamped to [-1, 1])
engine.feel({ pleasure: 0.45, arousal: 0.65, dominance: -0.20 }, { over: 0.5 });
```

#### `FeelOptions`

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `hold` | `number` | `0` (persistent) | Seconds to hold the mood before smoothly returning to `restingMood` |
| `over` | `number` | `0.45` | Transition duration in seconds |
| `settleMotion` | `boolean` | `false` | Adds a subtle elastic settle impulse when entering the mood |

#### Named `MoodName` Presets

| Preset | Pleasure | Arousal | Dominance | Character Visual Effect |
| --- | --- | --- | --- | --- |
| `'calm'` | `+0.25` | `-0.25` | `+0.15` | Balanced pearl-opal rim, sunlit gold core, coral blush, periwinkle depth |
| `'warm'` | `+0.68` | `-0.04` | `+0.22` | Honey-peach warmth, rosy cheeks, subtle happy eye arc |
| `'curious'` | `+0.36` | `+0.44` | `+0.08` | Bright aquamarine rim shimmer, widened eyes, alert forward lean |
| `'delighted'` | `+0.94` | `+0.74` | `+0.46` | Radiant sunlit gold/coral glow, upturned smiling crescents, buoyant breath |
| `'unsure'` | `-0.28` | `+0.10` | `-0.60` | Cool lavender tint, hesitant brow angle, subtle particle scatter |
| `'tense'` | `-0.82` | `+0.88` | `-0.32` | Storm indigo contrast, radial silhouette bristles, micro-shiver, defensive guard |
| `'shy'` | `+0.16` | `-0.14` | `-0.80` | Heightened rose cheek blush, softly lowered bashful gaze, softer frost |
| `'sleepy'` | `+0.10` | `-0.88` | `-0.36` | Dimmed morning mist diffusion, heavy eyelids, slow deep breathing |

### `setRestingMood(mood: MoodInput): void`

Sets the baseline mood that timed `.feel(..., { hold })` calls smoothly return to once their hold expires.

### `accent(kind: AccentKind, options?: AccentOptions): void`

Plays a punctual one-shot skeletal gesture layered over the current Activity and Mood.

```ts
engine.accent('wave', { side: 'right', lead: 0.12 });
engine.accent('point', { side: 'left', size: 1.1, speed: 1.0 });
engine.accent('aha');
```

#### `AccentOptions`

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `lead` | `number` | per-gesture (`0.03..0.18s`) | Anticipation wind-up duration in seconds before the main gesture lands (`0..0.45`) |
| `size` | `number` | `1.0` | Amplitude multiplier (`0.35..1.65`) |
| `speed` | `number` | `1.0` | Playback speed multiplier (`0.4..2.5`) |
| `side` | `'left' \| 'right'` | alternates | Preferred side for asymmetric gestures |

#### Supported `AccentKind` Values

- **Head and Gaze**: `'soft-nod'`, `'hard-nod'`, `'shake'`, `'tilt'`, `'glance'`, `'double-take'`
- **Full-Body Skeletal**: `'wave'`, `'aha'`, `'point'`, `'cheer'`, `'shrug'`, `'flinch'`, `'spin'`, `'sigh'`

## Voice, Audio, and Spatial Control

### `voice(level: number | null): void`

Controls real-time vocal reactivity when `activity === 'speaking'`:
- Pass a normalized RMS/amplitude value in `[0, 1]` from a TTS stream or `AnalyserNode` to drive hand gestures, head cadence beats, vocal glow, and outward wave expansion.
- Pass `null` to use the built-in multi-harmonic conversational speech cadence.

### `setMicEnabled(enabled: boolean): Promise<boolean>`

Requests browser microphone permission (`navigator.mediaDevices.getUserMedia`) and feeds live voice amplitude and end-of-phrase acknowledgement nods into `'listening'`. Resolves to `true` when active, `false` when stopped or denied.

### `walkTo(worldX: number, worldZ?: number): void`

Commands the character to walk to `(worldX, worldZ)` clamped automatically to the current viewport-safe roaming bounds computed by `CameraRig`.

## Camera, Appearance, and Input Methods

| Method | Signature | Notes |
| --- | --- | --- |
| `setFaceMode` | `(mode: 'featureless' \| 'eyes') => void` | Smoothly crossfades luminous optical-parallax eyes |
| `setBackdropMode` | `(mode: 'white' \| 'ice' \| 'slate') => void` | Transitions studio backdrop and contrast adaptation |
| `setFraming` | `(framing: 'wide' \| 'full' \| 'close') => void` | Smoothly interpolates camera distance, elevation, and ground pool |
| `adjustWheelZoom` | `(deltaY: number) => void` | Incremental zoom adjustment around the current framing preset |
| `setTuning` | `(tuning: LabTuning) => void` | Live updates for `stippleDensity`, `opticalFrost`, `particleDrift`, `filmGrain`, `colorSaturation` |
| `updatePointer` | `(clientX: number, clientY: number) => void` | Feeds viewport pointer coordinates into gaze, ripples, petting, and particle swirl |
| `clearPointer` | `() => void` | Signals pointer leave so the character transitions gracefully to autonomous idle behavior |
| `setHold` | `(active: boolean) => void` | Triggers click-to-walk, pokes, double-click spin, or press-and-hold particle coherence |
| `resize` | `(width: number, height: number) => void` | Resizes WebGL renderer, camera aspect, frost post-process targets, and DPR |
| `dispose` | `() => void` | Cancels RAF loop, stops microphone capture, and disposes all geometries, shaders, and render targets |

## Minimal React Integration Pattern

```tsx
import { useEffect, useRef } from 'react';
import { PresenceEngine, DEFAULT_TUNING, type Activity, type MoodName } from '../src';

export function CharacterStage({
  activity,
  mood,
}: {
  activity: Activity;
  mood: MoodName;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PresenceEngine | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new PresenceEngine({
      canvas,
      initialTuning: DEFAULT_TUNING,
      initialActivity: activity,
      initialMood: mood,
    });
    engineRef.current = engine;

    const onResize = () => {
      const rect = canvas.getBoundingClientRect();
      engine.resize(rect.width, rect.height);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setActivity(activity);
  }, [activity]);

  useEffect(() => {
    engineRef.current?.setRestingMood(mood);
    engineRef.current?.feel(mood, { over: 0.4 });
  }, [mood]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: '100%', display: 'block' }}
      onPointerMove={(e) => engineRef.current?.updatePointer(e.clientX, e.clientY)}
      onPointerLeave={() => engineRef.current?.clearPointer()}
      onPointerDown={(e) => {
        engineRef.current?.updatePointer(e.clientX, e.clientY);
        engineRef.current?.setHold(true);
      }}
      onPointerUp={() => engineRef.current?.setHold(false)}
    />
  );
}
```

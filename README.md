# Lumoris

Real-time 3D frosted-glass expressive character engine for WebGL2, built by Twinkling Reality.

Lumoris renders a full-body, 11-bone Dual-Quaternion Skinned character with backlit optical frost diffusion, optical-parallax eyes, and a 12.5K GPGPU particle field at 60 to 120 FPS. Its headless engine decouples **what the character is doing** (`Activity`) from **how it feels** (continuous 3D `PAD` Mood) and **punctual body language** (`accent()` gestures), making it straightforward to embed across voice assistants, desktop companions, creative tools, and agent interfaces.

## Capabilities

- **Orthogonal Activity x 3D PAD Mood**: Combine 6 activities (`idle`, `listening`, `thinking`, `speaking`, `working`, `resting`) with 8 named moods (`calm`, `warm`, `curious`, `delighted`, `unsure`, `tense`, `shy`, `sleepy`) or any continuous `{ pleasure, arousal, dominance }` coordinate in `[-1, 1]`.
- **Full-Body One-Shot Gestures**: Trigger 14 skeletal accents (`wave`, `soft-nod`, `hard-nod`, `shake`, `tilt`, `glance`, `double-take`, `aha`, `point`, `cheer`, `shrug`, `flinch`, `spin`, `sigh`) with anticipation wind-up (`lead`), `size`, `speed`, and automatic left/right alternation.
- **3-Tier Eye-Lead Gaze**: Staggered spring hierarchy where eyes dart first with a saccadic lead differential, the head follows second, and the torso settles last.
- **Live Voice and Microphone Reactivity**: Drive `speaking` hand choreography and outward vocal wave rings via `.voice(level)` (`0..1`), or bind real microphone input in `listening` via `.setMicEnabled(true)`.
- **Direct Tactile Physics**: Hover ripples, crown petting, slow soothing when tense, click-to-walk navigation, press-and-hold particle coherence, double-click 360-degree celebration spin, and pointer-driven particle vortex wakes.

## Quick Start

Requires Node.js 20+ and a WebGL2-capable browser.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the interactive development preview server |
| `npm run typecheck` | Run TypeScript type checks (`tsc --noEmit`) |
| `npm run build` | Type-check and create a production bundle in `dist/` |
| `npm run preview` | Preview the production bundle locally |

## Headless Engine Usage

Import `PresenceEngine` from `src/index.ts` to drive the character programmatically from any application state, agent lifecycle, or audio stream:

```ts
import { PresenceEngine, DEFAULT_TUNING } from './src';

const engine = new PresenceEngine({
  canvas: document.querySelector('canvas')!,
  initialTuning: DEFAULT_TUNING,
  initialActivity: 'idle',
  initialMood: 'calm',
  initialFaceMode: 'eyes',
  initialFraming: 'full',
  assetUrl: '/models/chibi-spirit.bin',
});

// Switch orthogonal activity and continuous mood independently
engine.setActivity('thinking');
engine.feel('curious', { over: 0.4, settleMotion: true });

// Temporarily express a feeling and automatically return to resting mood
engine.feel({ pleasure: 0.9, arousal: 0.7, dominance: 0.4 }, { hold: 2.5 });

// Fire a full-body gesture with anticipation wind-up
engine.accent('point', { side: 'right', lead: 0.12 });

// Drive speaking animations from live TTS amplitude (or null for organic cadence)
engine.setActivity('speaking');
engine.voice(0.72);

// Clean up WebGL resources on unmount
engine.dispose();
```

See [docs/api.md](docs/api.md) for the complete API reference and React integration pattern.

## Interactive Controls

When running the built-in sandbox (`npm run dev`):

| Input | Action |
| --- | --- |
| `1` to `6` or `Left` / `Right` | Switch active `Activity` |
| `M` | Cycle named `Mood` presets |
| `T` | Toggle the `Tune` drawer (`Expression` and `Optics` tabs) |
| `E` | Toggle `Luminous Eyes` vs `Featureless` face mode |
| `F` | Cycle camera framing (`Wide`, `Full`, `Close`) |
| `Space` or press-and-hold | Pull particles inward into focused coherence |
| Click empty canvas | Walk the character to that point |
| Double-click | Trigger a 360-degree celebratory spin |
| Brush across crown | Pet (warm/calm moods) or soothe (tense mood) |
| Mouse wheel | Fine-tune camera zoom |

## Project Structure

```text
public/
  models/chibi-spirit.bin         # 11-bone CHB4 binary rigged character mesh (22.5K verts)
src/
  index.ts                        # Public package barrel exports
  App.tsx                         # Interactive preview shell and keyboard/pointer bindings
  components/LabControls.tsx      # Minimalist Activity, Mood, PAD, Gesture, and Optics HUD
  config/
    backdrops.ts                  # Light/slate studio backdrop presets
    framing.ts                    # Wide, Full, and Close camera presets
    moods.ts                      # 8 PAD mood anchors and Shepard 3D interpolator
    states.ts                     # Orthogonal Activity modifiers
  engine/
    PresenceEngine.ts             # Top-level WebGL2 render loop and headless public API
    behavior/                     # StateInterpolator, BehaviorController, AccentScheduler,
                                  # GazeController, LocomotionController
    camera/CameraRig.ts           # Framing presets, wheel zoom, viewport-safe roaming bounds
    character/                    # CHB4 loader, 11-bone DQS ChibiRig, ChibiAnimator, ChibiMesh
    input/                        # PointerTracker and Web Audio AudioListener
    math/springs.ts               # Second-order damped springs, smoothing, deterministic PRNG
    particles/ParticleField.ts    # 12,544-point GPGPU ping-pong particle simulation
    post/FrostPostPipeline.ts     # Separable chromatic frost diffusion + 24fps film grain
    shaders/                      # GLSL3 shaders (chibi, particles, frostPost, noise)
  types/index.ts                  # Core TypeScript domain contracts
docs/
  api.md                          # Complete headless API and integration reference
  architecture.md                 # Rendering pipeline, rigging, PAD model, and invariants
```

## Documentation

- [API and Integration Guide](docs/api.md): Constructor options, Activity/Mood/Accent methods, audio input, and lifecycle hooks.
- [Technical Architecture](docs/architecture.md): Multi-pass WebGL2 rendering pipeline, `CHB4` binary format, Dual-Quaternion Skinning, PAD interpolation math, and shader phase invariants.

## License

Copyright Twinkling Reality. All rights reserved (`UNLICENSED`, internal repository).

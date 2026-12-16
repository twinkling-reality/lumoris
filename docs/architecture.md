# Lumoris Technical Architecture

This document explains how Lumoris is structured internally, how the 3-pass WebGL2 pipeline achieves frosted-glass optics at 120 FPS, and the invariants maintainers must preserve when extending animations or shaders.

## High-Level Module Graph

```text
PresenceEngine (src/engine/PresenceEngine.ts)
 ├── CameraRig               (framing presets, wheel zoom, frustum-safe roam bounds)
 ├── PointerTracker          (ray-plane projection, velocity, touch/release waves)
 ├── AudioListener           (Web Audio RMS envelope + phrase-end nod detector)
 ├── StateInterpolator       (Activity modifiers x Shepard 3D PAD Mood blender)
 ├── BehaviorController      (coordinates motion, reactions, and phase integrators)
 │    ├── LocomotionController  (3D roaming, click-to-walk, distance-synced gait)
 │    ├── GazeController        (3-tier eye-lead springs, saccades, double-blink)
 │    └── AccentScheduler       (14 full-body one-shot gestures with anticipation)
 ├── ChibiMesh               (CHB4 loader, 11-bone ChibiRig DQS, ChibiAnimator)
 ├── FrostPostPipeline       (HalfFloat RT, 9-tap chromatic blur, 24fps film grain)
 └── ParticleField           (112x112 = 12,544 GPGPU ping-pong particle simulation)
```

Every subsystem has a single responsibility and owns its own WebGL resources and `dispose()` lifecycle. `PresenceEngine` stays a thin orchestrator with no monolithic state machines or inline shader strings.

## 3-Pass WebGL2 Render Pipeline

Each frame executes in three explicit passes with `renderer.autoClear = false`:

1. **Pass 1: Dual-Quaternion Skinned Character (`ChibiMesh` -> `presenceRT`)**
   - Renders the 22,570-vertex rigged mesh into a HalfFloat RGBA render target (`presenceRT`) with depth testing enabled.
   - Performs volume-preserving **Dual-Quaternion Skinning (DQS)** in the vertex shader across 11 hierarchical bones (`pelvis`, `torso`, `head`, `upperArmL/foreArmL`, `upperArmR/foreArmR`, `upperLegL/lowerLegL`, `upperLegR/lowerLegR`) with hemisphere sign alignment (`dot(r0, ri) < 0`).
   - Evaluates domain-warped 4-stop subsurface frosted acrylic shading, baked 20-ray BVH ambient occlusion, optical-parallax eyes in inverse-rotated head space, cheek blush, and activity-specific light phenomena (crown idea glow, mint acoustic waves, warm vocal core radiance, craft workbench under-lighting).
2. **Pass 2: Multi-Scale Chromatic Frost Diffusion (`FrostPostPipeline` -> screen)**
   - Separable 9-tap horizontal + vertical Gaussian blur with subtle RGB chromatic dispersion at half resolution (`frostMed`) and quarter resolution (`frostWide`).
   - Composites sharp interior core + medium prismatic edge frost + wide soft feather over the studio backdrop and foot-tracked atmospheric ground light, followed by 24fps interleaved-gradient-noise film grain.
3. **Pass 3: GPGPU Ping-Pong Particle Field (`ParticleField` -> screen)**
   - Simulates `112 x 112` (`12,544`) particles using two floating-point ping-pong target pairs (`velRTs`, `offRTs`).
   - Splits particles into two roles via seed metadata:
     - **Role 0 (62%)**: ambient mist embers, smooth-vorticity cursor vortex wakes, `listening` head-rim shimmer, `thinking` rising idea sparks, and `working` rising craft sparks.
     - **Role 1 (38%)**: `idle` orbital ribbon, `thinking` 3-ring crown constellation, `listening` inward acoustic wave arcs, `speaking` outward bilateral vocal wave arcs, `working` 3D figure-8 + inner gyro craft loop, and `resting` rising dream wisps.

## Binary Rigged Asset Format (`CHB4`)

`public/models/chibi-spirit.bin` is a compact little-endian binary asset loaded by `src/engine/character/chibiLoader.ts`:

- **Header (20 bytes)**: ASCII magic `"CHB4"`, uint32 `version` (`4`), uint32 `vertexCount`, uint32 `indexCount`, uint32 `boneCount` (`11`).
- **Bone Table (`boneCount x 16` bytes)**: int32 `parentIndex`, float32 `restPos.xyz`.
- **Interleaved Vertex Buffer (`vertexCount x 17` float32s)**:
  - `position.xyz` (3), `normal.xyz` (3), `aSkinIdx` (4 bone indices), `aSkinWeight` (4 manifold-Laplacian diffused anatomical weights summing to `1.0`), `aRigMeta` (`ao`, `headMask`, `torsoW`).
- **Index Buffer (`indexCount` uint32s)**: watertight triangle indices.

## Expression and Motion Systems

### Orthogonal Activity x Continuous 3D PAD Mood

- `src/config/moods.ts` defines 8 anchor presets in 3D `[-1, 1]^3` PAD space (`pleasure`, `arousal`, `dominance`).
- `resolvePadToVisuals(pad)` computes exact anchor hits (`d < 1e-4`) and otherwise applies Shepard inverse-distance-cubed weighting (`1 / d^3`) across all 8 presets for smooth, artifact-free blending anywhere in PAD space.
- `StateInterpolator` steps the smoothed PAD vector independently of the 6 Activity weights (`thinkAmount`, `listenAmount`, `speakAmount`, `workAmount`, `restAmount`) and layers `ACTIVITY_MODIFIERS` on top of the resolved mood visuals.

### 3-Tier Eye-Lead Gaze Hierarchy

In `GazeController`, gaze follows three staggered second-order springs:
1. **Eyes** (`stiffness = 155, damping = 19.0`) react first, amplified by a saccadic lead differential `(fastEye - headLook) * 0.42` that peaks during rapid shifts and naturally re-centers as the head arrives.
2. **Head** (`stiffness = 46, damping = 11.4`) rotates second.
3. **Torso** (`stiffness = 18, damping = 7.8`) follows last.

The head projection anchor uses only non-rotating body translation (`bodyX`, `bodyZ`) so head rotation never feeds back into cursor projection oscillation.

### Bone Rotation Conventions

`ChibiAnimator` drives arm bones in `'YZX'` Euler order and leg bones in `'XYZ'` Euler order:
- Viewer-right arm (`UPPER_ARM_L` / `FORE_ARM_L`, `+X`): `rz > 0` lifts upward, `rz < 0` lowers, `ry < 0` swings forward (`+Z`), `rx < 0` curls raised forearm inward.
- Viewer-left arm (`UPPER_ARM_R` / `FORE_ARM_R`, `-X`): mirrored in `ry` and `rz`.
- Keep sustained arm rotations inside comfortable envelopes (`upperArm` within ~45 degrees, `foreArm` within ~70 degrees) to preserve smooth volume-preserving DQS silhouettes.

## Critical Engineering Invariants

1. **Strictly Monotonic Wave Phases**: Never multiply `uTime` by a dynamically varying uniform (such as `uTime * (a + uPulse * b)`) inside a shader. As `uTime` grows over long sessions, `d/dt [t * f(t)] = f(t) + t * f'(t)` causes violent phase strobing. Always integrate dynamic frequencies monotonically on the CPU (`phase += dt * (base + dynamic * boost)`) and pass `uListenPhase`, `uSpeakPhase`, or `uWorkPhase` to GLSL.
2. **Symmetric Brow Threshold Guard**: Upper-eyelid brow cuts in `chibi.glsl.ts` must only activate for positive furrow angles (`effBrow > 0.05`) so alert/curious negative brow offsets never slice the top of the eye.
3. **Zero Feedback Loop in Gaze Projection**: Never project the rotated head bone position back into screen space for cursor-relative gaze calculation; anchor to body translation (`bodyX`, `bodyZ`) only.
4. **Viewport-Safe Roaming**: Always clamp locomotion targets using `CameraRig.getMaxRoamX()` so the figure never clips off narrow or portrait viewports.

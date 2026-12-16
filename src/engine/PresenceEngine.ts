import * as THREE from 'three';
import type {
  AccentKind,
  AccentOptions,
  Activity,
  BackdropMode,
  CameraFraming,
  FaceMode,
  FeelOptions,
  LabTuning,
  MoodInput,
  PresenceTelemetry,
} from '../types';
import { BehaviorController } from './behavior/BehaviorController';
import { StateInterpolator } from './behavior/StateInterpolator';
import { CameraRig } from './camera/CameraRig';
import { ChibiMesh } from './character/ChibiMesh';
import { AudioListener } from './input/AudioListener';
import { PointerTracker } from './input/PointerTracker';
import { clamp } from './math/springs';
import { ParticleField } from './particles/ParticleField';
import { FrostPostPipeline } from './post/FrostPostPipeline';

export interface PresenceEngineOptions {
  canvas: HTMLCanvasElement;
  initialTuning: LabTuning;
  initialActivity?: Activity;
  initialMood?: MoodInput;
  initialFaceMode?: FaceMode;
  initialFraming?: CameraFraming;
  assetUrl?: string;
  onTelemetry?: (telemetry: PresenceTelemetry) => void;
}

/**
 * Lean top-level WebGL2 orchestrator composing:
 *  - CameraRig (framing, zoom, viewport-safe roaming bounds)
 *  - PointerTracker + AudioListener (input & live voice)
 *  - StateInterpolator (orthogonal Activity x continuous 3D PAD Mood blender)
 *  - BehaviorController (Locomotion, 3-tier eye-lead Gaze, AccentScheduler gestures)
 *  - ChibiMesh (11-bone Dual-Quaternion Skinned frosted-glass character)
 *  - FrostPostPipeline (multi-scale chromatic frost diffusion & 24fps film grain)
 *  - ParticleField (12.5K GPGPU ribbons, acoustic/vocal arcs, crown halo, figure-8 craft & dream wisps)
 */
export class PresenceEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);

  private readonly cameraRig: CameraRig;
  private readonly pointer = new PointerTracker();
  private readonly audio = new AudioListener();
  private readonly stateInterp: StateInterpolator;
  private readonly behavior = new BehaviorController();
  private readonly character: ChibiMesh;
  private readonly post: FrostPostPipeline;
  private readonly particles: ParticleField;

  private activity: Activity;
  private faceMode: FaceMode;
  private backdropMode: BackdropMode = 'white';
  private tuning: LabTuning;

  private rafId = 0;
  private lastFrameTs = 0;
  private fpsFrames = 0;
  private fpsLastEmit = 0;
  private readonly onTelemetry?: (t: PresenceTelemetry) => void;
  private disposed = false;

  constructor(options: PresenceEngineOptions) {
    const {
      canvas,
      initialTuning,
      initialActivity = 'idle',
      initialMood = 'calm',
      initialFaceMode = 'eyes',
      initialFraming = 'full',
      assetUrl = '/models/chibi-spirit.bin',
      onTelemetry,
    } = options;

    this.tuning = { ...initialTuning };
    this.activity = initialActivity;
    this.faceMode = initialFaceMode;
    this.onTelemetry = onTelemetry;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    const hasFloatRT =
      this.renderer.extensions.has('EXT_color_buffer_float') &&
      Boolean(this.renderer.extensions.get('EXT_color_buffer_float'));
    this.renderer.extensions.get('EXT_color_buffer_half_float');
    const simRTType = hasFloatRT ? THREE.FloatType : THREE.HalfFloatType;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(canvas.clientWidth || window.innerWidth, 1);
    const height = Math.max(canvas.clientHeight || window.innerHeight, 1);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);

    this.cameraRig = new CameraRig(initialFraming, width, height);
    this.stateInterp = new StateInterpolator(initialFaceMode);
    this.stateInterp.setRestingMood(initialMood);

    this.character = new ChibiMesh(
      this.stateInterp,
      this.pointer,
      this.behavior.bodyOffset,
      this.tuning
    );
    this.character.load(assetUrl, () =>
      this.behavior.buildInitialAnimInputs(this.activity, this.stateInterp)
    );

    this.post = new FrostPostPipeline(
      this.quadGeo,
      width,
      height,
      pixelRatio,
      this.stateInterp,
      this.behavior.groundUv,
      this.cameraRig.groundPoolAlpha,
      this.tuning
    );

    this.particles = new ParticleField(
      this.renderer,
      this.quadGeo,
      simRTType,
      pixelRatio,
      this.stateInterp,
      this.pointer,
      this.behavior.bodyOffset,
      this.tuning
    );

    this.lastFrameTs = performance.now();
    this.fpsLastEmit = this.lastFrameTs;
    this.animate(this.lastFrameTs);
  }

  // ---------------------------------------------------------------------------
  // App-Ready Headless Character API (Activity x PAD Mood x Accent x Voice)
  // ---------------------------------------------------------------------------

  public setActivity(activity: Activity): void {
    this.activity = activity;
    this.behavior.onActivityChanged(activity);
    if (activity !== 'listening' && this.audio.active) {
      this.audio.stop();
    }
  }

  public feel(mood: MoodInput, options?: FeelOptions): void {
    this.stateInterp.feel(mood, options);
    if (options?.settleMotion) {
      this.behavior.triggerSettleMotion();
    }
  }

  public setRestingMood(mood: MoodInput): void {
    this.stateInterp.setRestingMood(mood);
  }

  public accent(kind: AccentKind, options?: AccentOptions): void {
    this.behavior.triggerAccent(kind, options);
  }

  public voice(level: number | null): void {
    this.behavior.setVoiceLevel(level);
  }

  public setFaceMode(mode: FaceMode): void {
    this.faceMode = mode;
  }

  public setBackdropMode(mode: BackdropMode): void {
    this.backdropMode = mode;
  }

  public setFraming(framing: CameraFraming): void {
    this.cameraRig.setFraming(framing);
  }

  public adjustWheelZoom(deltaY: number): void {
    this.cameraRig.adjustWheelZoom(deltaY);
  }

  public setTuning(tuning: LabTuning): void {
    this.tuning = { ...tuning };
  }

  public async setMicEnabled(enabled: boolean): Promise<boolean> {
    if (!enabled) {
      this.audio.stop();
      return false;
    }
    return this.audio.start();
  }

  public walkTo(worldX: number, worldZ = 0): void {
    this.behavior.walkTo(worldX, worldZ, this.cameraRig.getMaxRoamX());
  }

  public updatePointer(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const returned = this.pointer.updateFromClient(
      clientX,
      clientY,
      rect,
      this.behavior.elapsedTime
    );
    if (returned) {
      this.behavior.onPointerReturn(this.activity);
    }
  }

  public clearPointer(): void {
    this.pointer.clear();
  }

  public setHold(active: boolean): void {
    this.behavior.handleHold(
      active,
      this.activity,
      this.stateInterp.tenseFactor,
      this.pointer,
      this.cameraRig.getMaxRoamX()
    );
  }

  public resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(width, 1);
    const h = Math.max(height, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.cameraRig.resize(w, h);
    this.post.resize(w, h, dpr);
    this.particles.setPixelRatio(dpr);
  }

  // ---------------------------------------------------------------------------
  // Frame Step & Multi-Pass Render Loop
  // ---------------------------------------------------------------------------

  private step(dt: number): void {
    this.stateInterp.step(dt, this.activity, this.faceMode, this.backdropMode);
    this.pointer.step(dt, this.cameraRig.camera);

    const frame = this.behavior.step(
      dt,
      this.activity,
      this.faceMode,
      this.cameraRig.getMaxRoamX(),
      this.cameraRig.camera,
      this.stateInterp,
      this.pointer,
      this.audio
    );

    this.cameraRig.step(dt, this.behavior.bodyX);
    this.character.updatePose(frame.animInputs);

    this.character.syncUniforms(
      {
        elapsedTime: this.behavior.elapsedTime,
        breathPhase: this.behavior.breathPhase,
        bodyOffset: this.behavior.bodyOffset,
        bounceVal: frame.bounceVal,
        joyVal: frame.joyVal,
        blushBoost: frame.blushBoost,
        surpriseVal: frame.surpriseVal,
        holdVal: frame.holdVal,
        eyeOpen: frame.eyeOpen,
        eyeBrowTilt: frame.eyeBrowTilt,
        eyeGlow: frame.eyeGlow,
        eyeGazeX: frame.eyeGazeX,
        eyeGazeY: frame.eyeGazeY,
        curiosity: frame.curiosity,
        eyeAsym: frame.eyeAsym,
        dizzy: frame.dizzy,
        ahaPulse: frame.ahaPulse,
        listenSide: frame.listenSide,
        listenPulse: frame.listenPulse,
        listenPhase: frame.listenPhase,
        speakLevel: frame.speakLevel,
        speakPhase: frame.speakPhase,
        workPhase: frame.workPhase,
        spikeAmp: frame.spikeAmp,
        jitterAmp: frame.jitterAmp,
        shimmerAmp: frame.shimmerAmp,
      },
      this.stateInterp,
      this.pointer,
      this.tuning
    );

    this.post.syncUniforms(
      this.behavior.elapsedTime,
      this.cameraRig.groundPoolAlpha,
      frame.groundScale,
      this.stateInterp,
      this.pointer,
      this.tuning
    );

    this.particles.syncUniforms(
      {
        dt,
        elapsedTime: this.behavior.elapsedTime,
        holdVal: frame.holdVal,
        listenSide: frame.listenSide,
        listenPulse: frame.listenPulse,
        listenPhase: frame.listenPhase,
        speakLevel: frame.speakLevel,
        speakPhase: frame.speakPhase,
        workPhase: frame.workPhase,
        ahaPulse: frame.ahaPulse,
        shimmerAmp: frame.shimmerAmp,
        spikeAmp: frame.spikeAmp,
      },
      this.stateInterp,
      this.pointer,
      this.tuning
    );
  }

  private render(): void {
    const r = this.renderer;

    // Pass 1: 3D Dual-Quaternion Skinned Chibi into HalfFloat target
    r.setRenderTarget(this.post.presenceRT);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    if (this.character.isReady) {
      r.render(this.character.scene, this.cameraRig.camera);
    }

    // Pass 2: Multi-scale optical frost blur & 24fps film grain composite
    const frostScale = Math.max(0.18, this.tuning.opticalFrost * this.stateInterp.frostMult);
    this.post.renderComposite(r, this.orthoCam, frostScale);

    // Pass 3: Reactive 12.5K GPGPU particle field
    this.particles.stepAndRender(r, this.orthoCam, this.cameraRig.camera);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const rawDt = (now - this.lastFrameTs) * 0.001;
    this.lastFrameTs = now;
    const dt = clamp(rawDt, 0.001, 0.05);

    this.step(dt);
    this.render();

    this.fpsFrames++;
    const elapsedFps = now - this.fpsLastEmit;
    if (elapsedFps >= 350) {
      const fps = Math.round((this.fpsFrames * 1000) / elapsedFps);
      this.onTelemetry?.({ fps, particleCount: this.particles.count });
      this.fpsFrames = 0;
      this.fpsLastEmit = now;
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.audio.stop();
    this.quadGeo.dispose();
    this.character.dispose();
    this.post.dispose();
    this.particles.dispose();
    this.renderer.dispose();
  }
}

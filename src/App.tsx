import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LabControls } from './components/LabControls';
import { BACKDROP_CONFIGS } from './config/backdrops';
import { FRAMING_ORDER } from './config/framing';
import { MOOD_PRESETS, findClosestMoodName } from './config/moods';
import { PresenceEngine } from './engine/PresenceEngine';
import {
  ACTIVITIES,
  DEFAULT_TUNING,
  MOOD_NAMES,
  type AccentKind,
  type Activity,
  type BackdropMode,
  type CameraFraming,
  type FaceMode,
  type LabTuning,
  type MoodName,
  type PadMood,
} from './types';

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PresenceEngine | null>(null);

  const [activity, setActivity] = useState<Activity>('idle');
  const [padMood, setPadMood] = useState<PadMood>({ ...MOOD_PRESETS.calm.pad });
  const [activeMoodName, setActiveMoodName] = useState<MoodName>('calm');
  const [faceMode, setFaceMode] = useState<FaceMode>('eyes');
  const [framing, setFraming] = useState<CameraFraming>('full');
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('white');
  const [tuning, setTuning] = useState<LabTuning>({ ...DEFAULT_TUNING });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fps, setFps] = useState(60);
  const [particleCount, setParticleCount] = useState(12544);
  const [isHolding, setIsHolding] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new PresenceEngine({
      canvas,
      initialTuning: DEFAULT_TUNING,
      initialActivity: 'idle',
      initialMood: 'calm',
      initialFaceMode: 'eyes',
      initialFraming: 'full',
      onTelemetry: (telemetry) => {
        setFps(telemetry.fps);
        setParticleCount(telemetry.particleCount);
      },
    });
    engineRef.current = engine;

    const onResize = () => engine.resize(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setActivity(activity);
    if (activity !== 'listening' && micActive) {
      setMicActive(false);
    }
    if (activity !== 'speaking' && voiceMuted) {
      setVoiceMuted(false);
      engineRef.current?.voice(null);
    }
  }, [activity, micActive, voiceMuted]);

  useEffect(() => {
    engineRef.current?.setFaceMode(faceMode);
  }, [faceMode]);

  useEffect(() => {
    engineRef.current?.setFraming(framing);
  }, [framing]);

  useEffect(() => {
    engineRef.current?.setBackdropMode(backdropMode);
  }, [backdropMode]);

  useEffect(() => {
    engineRef.current?.setTuning(tuning);
  }, [tuning]);

  const handleSelectMood = useCallback((mood: MoodName) => {
    const preset = MOOD_PRESETS[mood];
    setActiveMoodName(mood);
    setPadMood({ ...preset.pad });
    engineRef.current?.setRestingMood(preset.pad);
    engineRef.current?.feel(preset.pad, { over: 0.42, settleMotion: true });
  }, []);

  const handleChangePad = useCallback((patch: Partial<PadMood>) => {
    setPadMood((prev) => {
      const next: PadMood = { ...prev, ...patch };
      setActiveMoodName(findClosestMoodName(next));
      engineRef.current?.setRestingMood(next);
      engineRef.current?.feel(next, { over: 0.22 });
      return next;
    });
  }, []);

  const stepMood = useCallback(() => {
    setActiveMoodName((prev) => {
      const idx = MOOD_NAMES.indexOf(prev);
      const next = MOOD_NAMES[(idx + 1) % MOOD_NAMES.length];
      const preset = MOOD_PRESETS[next];
      setPadMood({ ...preset.pad });
      engineRef.current?.setRestingMood(preset.pad);
      engineRef.current?.feel(preset.pad, { over: 0.42, settleMotion: true });
      return next;
    });
  }, []);

  const handleTriggerAccent = useCallback((kind: AccentKind) => {
    engineRef.current?.accent(kind);
  }, []);

  const handleToggleMic = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (micActive) {
      await engine.setMicEnabled(false);
      setMicActive(false);
    } else {
      const ok = await engine.setMicEnabled(true);
      setMicActive(ok);
    }
  }, [micActive]);

  const handleToggleVoiceMute = useCallback(() => {
    setVoiceMuted((prev) => {
      const next = !prev;
      engineRef.current?.voice(next ? 0.0 : null);
      return next;
    });
  }, []);

  const stepActivity = useCallback((delta: -1 | 1) => {
    setActivity((prev) => {
      const idx = ACTIVITIES.indexOf(prev);
      const next = (idx + delta + ACTIVITIES.length) % ACTIVITIES.length;
      return ACTIVITIES[next];
    });
  }, []);

  const handlePatchTuning = useCallback((patch: Partial<LabTuning>) => {
    setTuning((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => {
    setActivity('idle');
    handleSelectMood('calm');
    setFaceMode('eyes');
    setFraming('full');
    setBackdropMode('white');
    setTuning({ ...DEFAULT_TUNING });
    setVoiceMuted(false);
    engineRef.current?.voice(null);
  }, [handleSelectMood]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepActivity(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepActivity(1);
      } else if (e.key >= '1' && e.key <= '6') {
        const idx = parseInt(e.key, 10) - 1;
        if (ACTIVITIES[idx]) setActivity(ACTIVITIES[idx]);
      } else if (e.key === 'm' || e.key === 'M') {
        stepMood();
      } else if (e.key === 't' || e.key === 'T') {
        setDrawerOpen((o) => !o);
      } else if (e.key === 'e' || e.key === 'E') {
        setFaceMode((m) => (m === 'eyes' ? 'featureless' : 'eyes'));
      } else if (e.key === 'f' || e.key === 'F') {
        setFraming((cur) => {
          const i = FRAMING_ORDER.indexOf(cur);
          return FRAMING_ORDER[(i + 1) % FRAMING_ORDER.length];
        });
      } else if (e.key === ' ' && !e.repeat) {
        e.preventDefault();
        setIsHolding(true);
        engineRef.current?.setHold(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        setIsHolding(false);
        engineRef.current?.setHold(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [stepActivity, stepMood]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    engineRef.current?.updatePointer(e.clientX, e.clientY);
  };

  const handlePointerLeave = () => {
    engineRef.current?.clearPointer();
    if (isHolding) {
      setIsHolding(false);
      engineRef.current?.setHold(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    engineRef.current?.updatePointer(e.clientX, e.clientY);
    setIsHolding(true);
    engineRef.current?.setHold(true);
  };

  const handlePointerUp = () => {
    if (isHolding) {
      setIsHolding(false);
      engineRef.current?.setHold(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    engineRef.current?.adjustWheelZoom(e.deltaY);
  };

  const backdrop = BACKDROP_CONFIGS[backdropMode];
  const themeStyle = {
    '--canvas-bg': backdrop.hex,
    '--ui-ink': backdrop.uiInk,
    '--ui-muted': backdrop.uiMuted,
    '--ui-surface': backdrop.uiSurface,
    '--ui-surface-solid': backdropMode === 'slate' ? '#4E6B7B' : '#FFFFFF',
    '--ui-border': backdrop.uiBorder,
    '--ui-active-bg':
      backdropMode === 'slate'
        ? 'rgba(255, 255, 255, 0.18)'
        : 'rgba(20, 23, 26, 0.075)',
  } as React.CSSProperties;

  return (
    <main
      className={`lab-stage${isHolding ? ' holding' : ''}`}
      style={themeStyle}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      <canvas
        ref={canvasRef}
        className="lab-canvas"
        aria-label="Interactive full-body luminous 3D figure"
      />

      <LabControls
        activity={activity}
        onSelectActivity={setActivity}
        onStepActivity={stepActivity}
        moodName={activeMoodName}
        padMood={padMood}
        onSelectMood={handleSelectMood}
        onStepMood={stepMood}
        onChangePad={handleChangePad}
        onTriggerAccent={handleTriggerAccent}
        faceMode={faceMode}
        onChangeFaceMode={setFaceMode}
        framing={framing}
        onChangeFraming={setFraming}
        backdropMode={backdropMode}
        onChangeBackdropMode={setBackdropMode}
        tuning={tuning}
        onChangeTuning={handlePatchTuning}
        onReset={handleReset}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((o) => !o)}
        fps={fps}
        particleCount={particleCount}
        micActive={micActive}
        onToggleMic={handleToggleMic}
        voiceMuted={voiceMuted}
        onToggleVoiceMute={handleToggleVoiceMute}
      />
    </main>
  );
};

export default App;

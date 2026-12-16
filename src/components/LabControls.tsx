import React, { useState } from 'react';
import { BACKDROP_CONFIGS, BACKDROP_ORDER } from '../config/backdrops';
import { FRAMING_ORDER, FRAMING_PRESETS } from '../config/framing';
import { MOOD_PRESETS } from '../config/moods';
import {
  ACTIVITIES,
  ACTIVITY_LABELS,
  MOOD_NAMES,
  type AccentKind,
  type Activity,
  type BackdropMode,
  type CameraFraming,
  type FaceMode,
  type LabTuning,
  type MoodName,
  type PadMood,
} from '../types';

interface LabControlsProps {
  activity: Activity;
  onSelectActivity: (next: Activity) => void;
  onStepActivity: (delta: -1 | 1) => void;
  moodName: MoodName;
  padMood: PadMood;
  onSelectMood: (mood: MoodName) => void;
  onStepMood: () => void;
  onChangePad: (patch: Partial<PadMood>) => void;
  onTriggerAccent: (kind: AccentKind) => void;
  faceMode: FaceMode;
  onChangeFaceMode: (mode: FaceMode) => void;
  framing: CameraFraming;
  onChangeFraming: (framing: CameraFraming) => void;
  backdropMode: BackdropMode;
  onChangeBackdropMode: (mode: BackdropMode) => void;
  tuning: LabTuning;
  onChangeTuning: (patch: Partial<LabTuning>) => void;
  onReset: () => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  fps: number;
  particleCount: number;
  micActive: boolean;
  onToggleMic: () => void;
  voiceMuted: boolean;
  onToggleVoiceMute: () => void;
}

interface SliderSpec {
  key: keyof LabTuning;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderSpec[] = [
  { key: 'stippleDensity', label: 'Frosted Micro-Grain', min: 0, max: 1, step: 0.01 },
  { key: 'opticalFrost', label: 'Optical Frost', min: 0, max: 1, step: 0.01 },
  { key: 'particleDrift', label: 'Orbital Ribbons', min: 0, max: 1, step: 0.01 },
  { key: 'filmGrain', label: 'Film Grain', min: 0, max: 1, step: 0.01 },
  { key: 'colorSaturation', label: 'Color Saturation', min: 0, max: 1.5, step: 0.01 },
];

const PAD_SLIDERS: { key: keyof PadMood; label: string }[] = [
  { key: 'pleasure', label: 'Pleasure' },
  { key: 'arousal', label: 'Arousal' },
  { key: 'dominance', label: 'Dominance' },
];

const ACCENT_BUTTONS: { kind: AccentKind; label: string }[] = [
  { kind: 'wave', label: 'Wave' },
  { kind: 'soft-nod', label: 'Nod' },
  { kind: 'shake', label: 'Shake' },
  { kind: 'tilt', label: 'Tilt' },
  { kind: 'aha', label: 'Aha!' },
  { kind: 'point', label: 'Point' },
  { kind: 'cheer', label: 'Cheer' },
  { kind: 'shrug', label: 'Shrug' },
  { kind: 'spin', label: 'Spin' },
  { kind: 'sigh', label: 'Sigh' },
  { kind: 'flinch', label: 'Flinch' },
  { kind: 'double-take', label: 'Double-Take' },
];

const BACKDROPS = BACKDROP_ORDER;
const FRAMINGS = FRAMING_ORDER.map((id) => FRAMING_PRESETS[id]);

export const LabControls: React.FC<LabControlsProps> = ({
  activity,
  onSelectActivity,
  onStepActivity,
  moodName,
  padMood,
  onSelectMood,
  onStepMood,
  onChangePad,
  onTriggerAccent,
  faceMode,
  onChangeFaceMode,
  framing,
  onChangeFraming,
  backdropMode,
  onChangeBackdropMode,
  tuning,
  onChangeTuning,
  onReset,
  drawerOpen,
  onToggleDrawer,
  fps,
  particleCount,
  micActive,
  onToggleMic,
  voiceMuted,
  onToggleVoiceMute,
}) => {
  const [drawerTab, setDrawerTab] = useState<'expression' | 'optics'>('expression');

  const stopBubble = (e: React.PointerEvent | React.MouseEvent | React.WheelEvent) => {
    e.stopPropagation();
  };

  const formattedParticles = `${(particleCount / 1000).toFixed(1)}K`;
  const activeMoodPreset = MOOD_PRESETS[moodName];

  return (
    <div
      className="lab-hud"
      onPointerDown={stopBubble}
      onPointerUp={stopBubble}
      onClick={stopBubble}
      onWheel={stopBubble}
    >
      {/* Bottom-left subtle clinical telemetry whisper */}
      <div className="lab-telemetry" aria-label="Render telemetry">
        <span className="mono">{fps} FPS</span>
        <span className="telemetry-sep" aria-hidden="true">·</span>
        <span className="mono">{formattedParticles} PTS</span>
      </div>

      {/* Bottom-center editorial Activity cycle + orthogonal Mood chip */}
      <div className="state-dock" role="region" aria-label="Activity and mood selector">
        <div className="state-pill">
          <button
            type="button"
            className="cycle-btn"
            onClick={() => onStepActivity(-1)}
            aria-label="Previous activity"
            title="Previous activity (Left Arrow)"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M8.75 3.25L5 7L8.75 10.75"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <div className="state-readout">
            <span className="state-name" key={activity}>
              {ACTIVITY_LABELS[activity]}
            </span>
            <div className="state-dots" role="tablist" aria-label="Activities">
              {ACTIVITIES.map((act) => (
                <button
                  key={act}
                  type="button"
                  role="tab"
                  aria-selected={act === activity}
                  aria-label={ACTIVITY_LABELS[act]}
                  title={ACTIVITY_LABELS[act]}
                  className={`state-dot${act === activity ? ' active' : ''}`}
                  onClick={() => onSelectActivity(act)}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            className="cycle-btn"
            onClick={() => onStepActivity(1)}
            aria-label="Next activity"
            title="Next activity (Right Arrow)"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M5.25 3.25L9 7L5.25 10.75"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {/* Orthogonal Mood quick-cycle pill */}
        <button
          type="button"
          className="mood-pill"
          onClick={onStepMood}
          title="Cycle mood (M), or customize PAD in Tune"
          aria-label={`Current mood: ${activeMoodPreset.label}. Click to cycle mood.`}
        >
          <span
            className="mood-dot"
            style={{ backgroundColor: activeMoodPreset.swatchHex }}
            aria-hidden="true"
          />
          <span>{activeMoodPreset.label}</span>
        </button>

        {activity === 'listening' && (
          <button
            type="button"
            className={`mic-pill${micActive ? ' active' : ''}`}
            onClick={onToggleMic}
            aria-pressed={micActive}
            title={micActive ? 'Stop live microphone listening' : 'Listen to your live microphone'}
          >
            <span className="mic-dot" aria-hidden="true" />
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <rect x="5" y="1.75" width="4" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.15" />
              <path
                d="M3 6.5C3 8.71 4.79 10.5 7 10.5C9.21 10.5 11 8.71 11 6.5M7 10.5V12.5"
                stroke="currentColor"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            </svg>
            <span>{micActive ? 'Live' : 'Mic'}</span>
          </button>
        )}

        {activity === 'speaking' && (
          <button
            type="button"
            className={`mic-pill${!voiceMuted ? ' voice-live' : ''}`}
            onClick={onToggleVoiceMute}
            aria-pressed={!voiceMuted}
            title={voiceMuted ? 'Resume vocal cadence' : 'Pause vocal amplitude (voice 0)'}
          >
            <span className="mic-dot" aria-hidden="true" />
            <span>{voiceMuted ? 'Quiet' : 'Voice'}</span>
          </button>
        )}
      </div>

      {/* Bottom-right collapsible Fine-Tune Drawer */}
      <div className="drawer-anchor" onPointerMove={stopBubble}>
        <div
          className={`tune-drawer${drawerOpen ? ' open' : ''}`}
          aria-hidden={!drawerOpen}
        >
          {/* Drawer Tab Switcher: Expression (Mood / PAD / Gestures) vs Optics */}
          <div className="segmented-control" role="tablist" aria-label="Tune panels">
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'expression'}
              className={`seg-btn${drawerTab === 'expression' ? ' active' : ''}`}
              onClick={() => setDrawerTab('expression')}
              tabIndex={drawerOpen ? 0 : -1}
            >
              Expression
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={drawerTab === 'optics'}
              className={`seg-btn${drawerTab === 'optics' ? ' active' : ''}`}
              onClick={() => setDrawerTab('optics')}
              tabIndex={drawerOpen ? 0 : -1}
            >
              Optics
            </button>
          </div>

          <div className="drawer-divider" />

          {drawerTab === 'expression' ? (
            <>
              <div className="drawer-section">
                <span className="drawer-label">Mood</span>
                <div className="chip-grid cols-4" role="radiogroup" aria-label="Mood presets">
                  {MOOD_NAMES.map((id) => {
                    const preset = MOOD_PRESETS[id];
                    const active = moodName === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`chip-btn${active ? ' active' : ''}`}
                        onClick={() => onSelectMood(id)}
                        tabIndex={drawerOpen ? 0 : -1}
                      >
                        <span
                          className="chip-dot"
                          style={{ backgroundColor: preset.swatchHex }}
                          aria-hidden="true"
                        />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="drawer-divider" />

              <div className="drawer-section sliders-stack">
                <span className="drawer-label">PAD Emotion Space</span>
                {PAD_SLIDERS.map((s) => {
                  const val = padMood[s.key];
                  const pct = ((val + 1) / 2) * 100;
                  return (
                    <label key={s.key} className="slider-row">
                      <div className="slider-header">
                        <span className="slider-label">{s.label}</span>
                        <span className="slider-value mono">
                          {val >= 0 ? `+${val.toFixed(2)}` : val.toFixed(2)}
                        </span>
                      </div>
                      <div className="slider-track-wrap">
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.02}
                          value={val}
                          onChange={(e) =>
                            onChangePad({ [s.key]: parseFloat(e.target.value) })
                          }
                          style={{ '--fill-pct': `${pct}%` } as React.CSSProperties}
                          tabIndex={drawerOpen ? 0 : -1}
                        />
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="drawer-divider" />

              <div className="drawer-section">
                <span className="drawer-label">Gestures · Accent</span>
                <div className="chip-grid cols-3" role="group" aria-label="One-shot gestures">
                  {ACCENT_BUTTONS.map((btn) => (
                    <button
                      key={btn.kind}
                      type="button"
                      className="chip-btn gesture-btn"
                      onClick={() => onTriggerAccent(btn.kind)}
                      tabIndex={drawerOpen ? 0 : -1}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="drawer-section">
                <span className="drawer-label">Framing</span>
                <div className="segmented-control cols-3" role="radiogroup" aria-label="Camera Framing">
                  {FRAMINGS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      role="radio"
                      aria-checked={framing === f.id}
                      className={`seg-btn${framing === f.id ? ' active' : ''}`}
                      onClick={() => onChangeFraming(f.id)}
                      tabIndex={drawerOpen ? 0 : -1}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="drawer-divider" />

              <div className="drawer-section">
                <span className="drawer-label">Face Mode</span>
                <div className="segmented-control" role="radiogroup" aria-label="Face Mode">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={faceMode === 'featureless'}
                    className={`seg-btn${faceMode === 'featureless' ? ' active' : ''}`}
                    onClick={() => onChangeFaceMode('featureless')}
                    tabIndex={drawerOpen ? 0 : -1}
                  >
                    Featureless
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={faceMode === 'eyes'}
                    className={`seg-btn${faceMode === 'eyes' ? ' active' : ''}`}
                    onClick={() => onChangeFaceMode('eyes')}
                    tabIndex={drawerOpen ? 0 : -1}
                  >
                    Luminous Eyes
                  </button>
                </div>
              </div>

              <div className="drawer-divider" />

              <div className="drawer-section">
                <span className="drawer-label">Backdrop</span>
                <div className="backdrop-grid" role="radiogroup" aria-label="Backdrop Mode">
                  {BACKDROPS.map((id) => {
                    const cfg = BACKDROP_CONFIGS[id];
                    const active = backdropMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`backdrop-chip${active ? ' active' : ''}`}
                        onClick={() => onChangeBackdropMode(id)}
                        tabIndex={drawerOpen ? 0 : -1}
                      >
                        <span
                          className="swatch"
                          style={{ backgroundColor: cfg.hex }}
                          aria-hidden="true"
                        />
                        <span className="backdrop-name">{cfg.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="drawer-divider" />

              <div className="drawer-section sliders-stack">
                {SLIDERS.map((s) => {
                  const val = tuning[s.key];
                  const pct = ((val - s.min) / (s.max - s.min)) * 100;
                  return (
                    <label key={s.key} className="slider-row">
                      <div className="slider-header">
                        <span className="slider-label">{s.label}</span>
                        <span className="slider-value mono">{val.toFixed(2)}</span>
                      </div>
                      <div className="slider-track-wrap">
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={val}
                          onChange={(e) =>
                            onChangeTuning({ [s.key]: parseFloat(e.target.value) })
                          }
                          style={{ '--fill-pct': `${pct}%` } as React.CSSProperties}
                          tabIndex={drawerOpen ? 0 : -1}
                        />
                      </div>
                    </label>
                  );
                })}
              </div>
            </>
          )}

          <div className="drawer-divider" />

          <div className="drawer-footer">
            <button
              type="button"
              className="reset-btn"
              onClick={onReset}
              tabIndex={drawerOpen ? 0 : -1}
            >
              Reset
            </button>
            <span className="drawer-fps mono">{fps} FPS</span>
          </div>
        </div>

        <button
          type="button"
          className={`drawer-toggle${drawerOpen ? ' open' : ''}`}
          onClick={onToggleDrawer}
          aria-expanded={drawerOpen}
          title="Toggle Fine-Tune Drawer (T)"
        >
          <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path
              d="M2 4H12M2 10H12"
              stroke="currentColor"
              strokeWidth="1.15"
              strokeLinecap="round"
            />
            <circle cx="5.2" cy="4" r="1.5" fill="var(--ui-surface-solid)" stroke="currentColor" strokeWidth="1.15" />
            <circle cx="8.8" cy="10" r="1.5" fill="var(--ui-surface-solid)" stroke="currentColor" strokeWidth="1.15" />
          </svg>
          <span>Tune</span>
        </button>
      </div>
    </div>
  );
};

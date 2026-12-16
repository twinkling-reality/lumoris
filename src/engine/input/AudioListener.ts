/**
 * Optional Web Audio API microphone listener for the `Listening` state.
 * Computes smoothed live voice amplitude [0..1] and detects natural phrase pauses
 * so the chibi pulses its acoustic waves to your real voice and nods when you pause.
 */
export class AudioListener {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private timeData: Uint8Array<ArrayBuffer> | null = null;

  public active = false;
  public level = 0;
  public phraseEndTrigger = false;

  private wasSpeaking = false;
  private silentFor = 0;

  public async start(): Promise<boolean> {
    if (this.active) return true;
    if (!navigator.mediaDevices?.getUserMedia) return false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      this.stream = stream;
      this.ctx = ctx;
      this.analyser = analyser;
      this.timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.active = true;
      this.level = 0;
      this.wasSpeaking = false;
      this.silentFor = 0;
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  public stop(): void {
    this.active = false;
    this.level = 0;
    this.wasSpeaking = false;
    this.silentFor = 0;
    this.phraseEndTrigger = false;

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.analyser = null;
    this.timeData = null;
  }

  public sample(dt: number): number {
    this.phraseEndTrigger = false;
    if (!this.active || !this.analyser || !this.timeData) {
      this.level = 0;
      return 0;
    }

    this.analyser.getByteTimeDomainData(this.timeData);
    let sumSq = 0;
    const len = this.timeData.length;
    for (let i = 0; i < len; i++) {
      const v = (this.timeData[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / len);
    const raw = Math.min(1, Math.max(0, (rms - 0.015) * 6.5));
    const rate = raw > this.level ? 22.0 : 7.5;
    this.level += (raw - this.level) * (1 - Math.exp(-rate * dt));

    if (this.level > 0.16) {
      this.wasSpeaking = true;
      this.silentFor = 0;
    } else if (this.wasSpeaking) {
      this.silentFor += dt;
      if (this.silentFor > 0.36) {
        this.wasSpeaking = false;
        this.phraseEndTrigger = true;
      }
    }

    return this.level;
  }
}

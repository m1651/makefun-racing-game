// sound.js — all sound is synthesised with WebAudio, so the game ships no
// audio files: a two-tone beep for the countdown, a chime when a lap lands,
// and a quiet engine hum whose pitch follows the player's speed.

export class SoundEngine {
  constructor() {
    this.context = null;
    this.engineOscillator = null;
    this.engineGain = null;
    this.enabled = true;
  }

  // The browser only lets audio start after a gesture, so the first call
  // that follows one creates the context.
  ensureContext() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      this.context = new AudioContext();
      this.engineOscillator = this.context.createOscillator();
      this.engineOscillator.type = 'sawtooth';
      this.engineOscillator.frequency.value = 55;
      this.engineGain = this.context.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      this.engineOscillator.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.context.destination);
      this.engineOscillator.start();
      return true;
    } catch {
      return false;
    }
  }

  // A short beep at a given pitch and length.
  beep(frequency, seconds = 0.12, volume = 0.18) {
    if (!this.enabled || !this.ensureContext()) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.02);
  }

  countdownBeep(final) {
    this.beep(final ? 880 : 440, final ? 0.35 : 0.12, 0.2);
  }

  lapChime() {
    this.beep(660, 0.1, 0.16);
    window.setTimeout(() => this.beep(990, 0.16, 0.16), 110);
  }

  // Called every frame with the player's speed: the hum rises with it and
  // fades out when the car is parked.
  updateEngine(speed, racing) {
    if (!this.context || !this.engineGain || !this.enabled) return;
    const target = racing ? 0.02 + Math.min(0.05, Math.abs(speed) / 430 * 0.05) : 0;
    this.engineGain.gain.setTargetAtTime(target, this.context.currentTime, 0.08);
    this.engineOscillator.frequency.setTargetAtTime(52 + Math.abs(speed) * 0.22, this.context.currentTime, 0.08);
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled && this.engineGain) this.engineGain.gain.value = 0;
    return this.enabled;
  }
}

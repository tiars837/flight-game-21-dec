// Synthesised sound: radial engine, wind rush, gate chime, stall horn,
// parcel whoosh and the soft thump of a landing. No audio files.
export class AuroraAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.hornOsc = null;
    this.hornGain = null;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    this.engineOsc = [0, 7].map((detune) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start();
      return osc;
    });
    filter.connect(this.engineGain).connect(ctx.destination);
    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band).connect(this.windGain).connect(ctx.destination);
    noise.start();
    // Stall horn.
    this.hornOsc = ctx.createOscillator();
    this.hornOsc.type = 'square';
    this.hornOsc.frequency.value = 392;
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    this.hornOsc.connect(this.hornGain).connect(ctx.destination);
    this.hornOsc.start();
  }

  update(f) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 42 + f.throttle * 96 + f.speed * 0.22;
    for (const osc of this.engineOsc) osc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineGain.gain.setTargetAtTime(f.fuel > 0 ? 0.028 + f.throttle * 0.05 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.11, f.speed * 0.0016), t, 0.15);
    this.hornGain.gain.setTargetAtTime(f.stalled ? 0.035 : 0, t, 0.03);
  }

  blip(freq, dur = 0.16, type = 'sine', gain = 0.09, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  gate() { this.blip(880, 0.22); this.blip(1318, 0.3, 'sine', 0.08, 0.09); }
  pickup() { this.blip(659, 0.16); this.blip(988, 0.24, 'sine', 0.08, 0.1); }
  dropped() { this.blip(520, 0.35, 'triangle', 0.07); this.blip(340, 0.4, 'triangle', 0.05, 0.12); }
  complete() { [523, 659, 784, 1046].forEach((n, i) => this.blip(n, 0.34, 'sine', 0.09, i * 0.13)); }
  thump(hard) { this.blip(hard ? 58 : 84, 0.28, 'sine', hard ? 0.22 : 0.12); }
}

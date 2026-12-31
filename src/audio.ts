import type { Nature } from './core/content.ts';
import { settings } from './settings.ts';
/** All sound is synthesised here: no recordings. */
class Sound {
  private c: AudioContext | null = null; private sfx!: GainNode; private mus!: GainNode; private noise!: AudioBuffer; private rev!: ConvolverNode; private next = 0; private step = 0; mood: 'valley' | 'duel' = 'valley'; private strides = 0;
  start() {
    if (this.c) { void this.c.resume(); return; } const c = this.c = new AudioContext(), out = c.createDynamicsCompressor(); out.connect(c.destination); this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.connect(out); this.mus.connect(out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3); } this.rev = c.createConvolver(); this.rev.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.35; this.rev.connect(wet); wet.connect(this.mus); this.volumes();
    const w = c.createBufferSource(); w.buffer = this.noise; w.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.5; const g = c.createGain(); g.gain.value = 0.035; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.09; lg.gain.value = 0.018; l.connect(lg); lg.connect(g.gain); l.start(); w.connect(f); f.connect(g); g.connect(this.mus); w.start(); this.next = c.currentTime + 0.5;
    setInterval(() => this.music(), 200); document.addEventListener('visibilitychange', () => { void (document.hidden ? c.suspend() : c.resume()); });
  }
  volumes() { if (!this.c) return; this.sfx.gain.value = settings.sound; this.mus.gain.value = settings.music; }
  private pluck(f: number, t: number, v: number, to: AudioNode = this.mus) {
    const c = this.c!, n = Math.round(c.sampleRate / f), len = Math.floor(c.sampleRate * 2.2), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = i < n ? (Math.random() * 2 - 1) * 0.8 : (d[i - n] + d[i - n + 1]) * 0.4985;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v; s.connect(g); g.connect(to); g.connect(this.rev); s.start(t);
  }
  private flute(f: number, t: number, len: number, v: number) { const c = this.c!, o = c.createOscillator(), g = c.createGain(), vib = c.createOscillator(), vg = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.18); vib.frequency.value = 5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + len * 0.6); vib.connect(vg); vg.connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.25); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g); g.connect(this.mus); g.connect(this.rev); o.start(t); vib.start(t); o.stop(t + len); vib.stop(t + len); }
  private music() {
    const c = this.c!; if (c.state !== 'running') return; const sc = [146.8, 155.6, 196, 220, 233.1, 293.7, 311.1, 392];
    while (this.next < c.currentTime + 0.6) { const t = this.next, s = this.step++;
      if (this.mood === 'duel') { if (s % 8 === 0) this.drum(t, 62, 0.5, this.mus); if (s % 8 === 3 || s % 8 === 6) this.drum(t, 84, 0.26, this.mus); if (s % 16 === 11) this.drum(t, 110, 0.2, this.mus); if (s % 16 === 0) this.pluck(sc[Math.floor(Math.random() * 3)], t, 0.18); this.next += 0.24; }
      else { if (Math.random() < 0.55) this.pluck(sc[Math.floor(Math.random() * sc.length)], t, 0.13 + Math.random() * 0.07); if (s % 14 === 5) this.flute(sc[3 + Math.floor(Math.random() * 5)] * 2, t, 3.2, 0.028); if (s % 32 === 0) this.drum(t, 55, 0.18, this.mus); this.next += 0.62; } }
  }
  private drum(t: number, f: number, v: number, to: AudioNode = this.sfx) { const c = this.c!, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.75); o.connect(g); g.connect(to); o.start(t); o.stop(t + 0.8); this.hiss(0.05, 900, v * 0.4, 'lowpass', t, to); }
  private hiss(len: number, f: number, v: number, type: BiquadFilterType = 'bandpass', t = this.c!.currentTime, to: AudioNode = this.sfx, f2 = f) { const c = this.c!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + len * 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + len); }
  private go(f: (t: number) => void) { if (this.c && this.c.state === 'running') f(this.c.currentTime); }
  click() { this.go(t => this.pluck(587, t, 0.12, this.sfx)); }
  sign(i: number, foe: boolean) { this.go(t => { this.hiss(0.09, 900 + i * 420, foe ? 0.3 : 0.45, 'bandpass', t); this.drum(t, 150 + i * 22, foe ? 0.09 : 0.14); }); }
  fizzle() { this.go(() => this.hiss(0.35, 1500, 0.25, 'bandpass', undefined, undefined, 200)); }
  cast(n: Nature) { this.go(t => { if (n === 'fire') this.hiss(1, 300, 1, 'lowpass', t, this.sfx, 1400); if (n === 'water') this.hiss(1, 500, 0.8, 'bandpass', t, this.sfx, 2200); if (n === 'wind') this.hiss(0.9, 900, 0.9, 'bandpass', t, this.sfx, 4200); if (n === 'earth') { this.drum(t, 38, 0.8); this.hiss(0.9, 220, 1, 'lowpass', t); } if (n === 'lightning') for (let i = 0; i < 9; i++) this.hiss(0.05, 3000 + Math.random() * 4000, 0.6, 'highpass', t + i * 0.09 * Math.random() * 2); }); }
  hit(big: boolean) { this.go(t => { this.drum(t, big ? 40 : 58, big ? 1 : 0.7); this.hiss(0.4, 700, 0.6, 'lowpass', t, this.sfx, 120); }); }
  clash() { this.go(t => { this.drum(t, 70, 0.7); for (const f of [523, 1187, 1730]) { const o = this.c!.createOscillator(), g = this.c!.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 1); } }); }
  conquer() { this.go(t => { this.drum(t, 62, 0.7); this.drum(t + 0.16, 62, 0.45); this.hiss(0.3, 1200, 0.2, 'bandpass', t); }); }
  coin() { this.go(t => [880, 1174, 1568].forEach((f, i) => this.pluck(f, t + i * 0.07, 0.1, this.sfx))); }
  swing() { this.go(() => this.hiss(0.16, 1400, 0.35, 'bandpass', undefined, undefined, 4200)); }
  steel() { this.go(t => { this.hiss(0.06, 5200, 0.4, 'highpass', t); for (const f of [2093, 3322, 4710]) { const o = this.c!.createOscillator(), g = this.c!.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.045, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.5); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.5); } }); }
  tread(wet: boolean) { this.strides++; this.go(() => this.hiss(wet ? 0.12 : 0.05, wet ? 1500 : 320 + this.strides % 2 * 60, wet ? 0.12 : 0.17, wet ? 'bandpass' : 'lowpass')); }
  leap() { this.go(() => { this.hiss(0.2, 500, 0.26, 'bandpass', undefined, undefined, 1900); this.hiss(0.05, 260, 0.2, 'lowpass'); }); }
  flicker() { this.go(t => { this.hiss(0.13, 5200, 0.34, 'bandpass', t, undefined, 900); this.hiss(0.3, 1500, 0.16, 'highpass', t + 0.05); }); }
  private wet: GainNode | null = null; private wind: { g: GainNode; f: BiquadFilterNode } | null = null;
  /** Steady background: rain on leaves, and air past the ears at speed. */
  air(rain: number, rush: number) { const c = this.c; if (!c) return; if (!this.wet) { const mk = (type: BiquadFilterType, f: number) => { const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; q.type = type; q.frequency.value = f; g.gain.value = 0; s.connect(q); q.connect(g); g.connect(this.sfx); s.start(0, Math.random()); return { g, f: q }; }; this.wet = mk('highpass', 1700).g; this.wind = mk('bandpass', 600); } const t = c.currentTime; this.wet.gain.setTargetAtTime(rain * 0.11, t, 0.4); this.wind!.g.gain.setTargetAtTime(rush * 0.2, t, 0.12); this.wind!.f.frequency.setTargetAtTime(420 + rush * 900, t, 0.15); }
  poof() { this.go(t => { this.hiss(0.45, 900, 0.5, 'lowpass', t, this.sfx, 180); this.drum(t, 90, 0.2); }); }
  alert() { this.go(t => { this.drum(t, 130, 0.35); this.pluck(311, t, 0.2, this.sfx); this.pluck(330, t + 0.05, 0.16, this.sfx); }); }
  level() { this.go(t => [293.7, 392, 440, 587].forEach((f, i) => this.pluck(f, t + i * 0.11, 0.2, this.sfx))); }
  gong() { this.go(t => [98, 147, 233, 311].forEach((f, i) => { const o = this.c!.createOscillator(), g = this.c!.createGain(); o.frequency.value = f * 1.003; g.gain.setValueAtTime(0.16 / (i + 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 3); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 3); })); }
}
export const sound = new Sound();

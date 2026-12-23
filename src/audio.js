'use strict';
// Everything is filtered noise; no samples.
const audio = {
  ctx: null, muted: false,
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(), n = c.sampleRate * 4, b = this.buf = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 16000; this.lp.Q.value = 1.2;
    this.lp.connect(this.out); this.out.connect(c.destination);
    const layer = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.lp); s.start(0, Math.random() * 3); return { f: fl.frequency, g: g.gain }; };
    this.roar = layer('lowpass', 160, .6); this.wash = layer('bandpass', 700, .4); this.hiss = layer('highpass', 3200, .3); this.wind = layer('bandpass', 420, 2.5);
  },
  set(p, v, k = .12) { p.setTargetAtTime(v, this.ctx.currentTime, k); },
  update(near, speed, carve, tube, air) {
    if (!this.ctx) return;
    this.set(this.roar.g, .5 + near * 1.3); this.set(this.wash.g, .05 + near * .22);
    this.set(this.hiss.g, air ? .004 : speed * .0011 + carve * .075, .05); this.set(this.wind.g, speed * .004 + (air ? .16 : 0)); this.set(this.wind.f, 300 + speed * 16);
    this.set(this.lp.frequency, tube ? 1100 : 16000, tube ? .15 : .06);
  },
  hit(f, dur, vol, type = 'lowpass') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f * .2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(fl).connect(g).connect(this.out); s.start(t, Math.random() * 2, dur + .1);
  },
  mute() { this.muted = !this.muted; if (this.ctx) this.set(this.out.gain, this.muted ? 0 : .8, .03); },
};

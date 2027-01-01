// Everything you hear is synthesised here. Original score: plucked strings, drums, flute and pads.
import { clamp, rand } from './util.js';

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
// Scale tables (semitones). Melodies below are written in scale degrees, so kill notes can always land in key.
const SC = { yo: [0, 2, 5, 7, 9], in: [0, 1, 5, 7, 8], min: [0, 3, 5, 7, 10], hira: [0, 2, 3, 7, 8], maj: [0, 2, 4, 7, 9] };
/* Pattern text: one char per 16th. digits/letters = scale degree (0-9,a-f), '.' = rest, '-' = hold */
export const SONGS = {
  title: { bpm: 72, root: 50, sc: 'hira', ch: [0, 3, 1, 4], lead: ['5---7---8-7-5---', '4---------2-3---', '5---7---a---8-7-', '5-------........'], arp: ['0.2.4.5.4.2.0.2.', '0.3.5.7.5.3.0.3.'], bass: ['0-------0-----0-'], kick: ['x...............'], snr: ['................'], hat: ['................'], flute: 1, pad: 1 },
  alley: { bpm: 112, root: 50, sc: 'min', ch: [0, 0, 3, 4, 0, 0, 2, 4], lead: ['5..5..7.8...7.5.', '4..5....2.......', '5..5..7.8...a.8.', '9---....7.......', 'a..8..7.8..7..5.', '4..5..7.5.......', '2..4..5.7..5..4.', '5---............'], arp: ['0.5.2.5.3.5.2.5.', '0.5.4.5.2.5.4.2.'], bass: ['0..0..0.0.0...0.', '0..0..0.0...0.2.'], kick: ['x.....x...x.....', 'x.....x...x...x.'], snr: ['....o.......o...', '....o.......o.oo'], hat: ['x.xxx.xxx.xxx.xx'], pad: 0.7 },
  bamboo: { bpm: 120, root: 47, sc: 'yo', ch: [0, 1, 3, 0, 4, 3, 1, 0], lead: ['7.5.4.5.7...9...', '8.7.5.4.5.......', '7.5.4.5.7.9.a...', '9.7.5.......4.5.', 'a...9.7.a...9.7.', '5.7.9...7.5.....', '4.5.7.5.4.2.4...', '5-------........'], arp: ['0.2.4.0.2.4.0.2.', '4.2.0.4.2.0.4.2.'], bass: ['0.....0.0.....2.', '0.....0.0..0..0.'], kick: ['x..x..x...x..x..', 'x..x..x...x.x...'], snr: ['....o..o....o...', '....o..o....o.o.'], hat: ['x.x.x.x.x.x.x.xx'], flute: 1, pad: 0.6 },
  pond: { bpm: 96, root: 49, sc: 'hira', ch: [0, 0, 1, 1, 3, 3, 4, 4], lead: ['5-----7---8-----', 'a---8-7-........', '6-----8---a-----', '9---8-6-........', '8---7---5---3---', '5-------....3.5.', '7---8---7---4---', '5-------........'], arp: ['0..3..5..7..5.3.', '0..2..4..7..4.2.'], bass: ['0-----0---0-----', '0-----0---0---4-'], kick: ['x.......x..x....'], snr: ['......o.....o...', '......o.....o..o'], hat: ['..x...x...x...x.'], flute: 1, pad: 1.1 },
  sky: { bpm: 128, root: 52, sc: 'maj', ch: [0, 4, 3, 2, 0, 4, 1, 4], lead: ['5.7.8...a...8.7.', '9.......7.5.....', '8.7.8...5...7.8.', '7.......4.5.7...', '5.7.8...a...c.a.', 'b.......9.7.....', '6.8.a.8.6.8.a.b.', 'c-------........'], arp: ['0.4.2.4.5.4.2.4.', '0.3.2.3.5.3.2.3.'], bass: ['0.0.0.0.0.0.0.0.', '0.0.0.0.0.0.2.2.'], kick: ['x...x...x...x...', 'x...x...x...x.x.'], snr: ['....o.......o...', '....o..o....o.o.'], hat: ['..x...x...x...xx'], pad: 0.9 },
  palace: { bpm: 134, root: 45, sc: 'in', ch: [0, 0, 1, 1, 3, 3, 4, 1], lead: ['5.5.6.5.8...7...', '5.5.6.5.3.......', '6.6.7.6.9...8...', '6.6.7.6.4.......', '8.7.8.9.a...8...', '8.7.5.7.8.......', '9.8.7.6.7.6.5.4.', '6---5---........'], arp: ['0.5.0.6.0.5.0.3.', '0.5.0.4.0.5.0.6.'], bass: ['0.00..0.0.00..0.', '0.00..0.0.0.0.0.'], kick: ['x..x..x.x..x..x.', 'x..x..x.x.x.x.x.'], snr: ['....o.......o..o', '....o..o..o.o.oo'], hat: ['x.xxx.xxx.xxx.xx'], pad: 0.8 },
  boss: { bpm: 146, root: 45, sc: 'min', ch: [0, 0, 4, 4, 2, 2, 3, 4], lead: ['5.5.7.5.8.7.5.4.', '5.......5.7.8.7.', '9.9.a.9.c.a.9.7.', '9.......7.9.a.9.', '7.7.9.7.a.9.7.5.', '7.......5.7.9.a.', '8.8.a.8.b.a.8.7.', '9.a.b.c.d.c.b.9.'], arp: ['0050055050050055', '0050055070050040'], bass: ['0.000.000.000.00', '0.000.000.0.0.0.'], kick: ['x..x..x.x..x..x.', 'x..x..x.x.xxx.x.'], snr: ['....o.......o...', '....o..o.o..o.oo'], hat: ['x.xxx.xxx.xxx.xx'], pad: 0.8, tk: 1 },
  final: { bpm: 154, root: 43, sc: 'hira', ch: [0, 0, 3, 3, 1, 1, 4, 4], lead: ['a.9.8.7.5.7.8.9.', 'a.......8.a.c...', 'd.c.a.8.a.8.7.5.', '8.......7.8.a...', 'b.a.8.6.8.a.b.d.', 'b.......a.b.d...', 'e.d.c.b.9.b.c.d.', 'c.b.9.7.9.b.c.e.'], arp: ['0052005200570052', '0053005300580053'], bass: ['0000.0000.000.00', '0000.000.00.0.00'], kick: ['x.x...x.x.x...x.', 'x.x...x.x.xxx.xx'], snr: ['....o.......o..o', '....o..oo...oooo'], hat: ['xxx.xxx.xxx.xxxx'], pad: 1, tk: 1, flute: 1 },
};
const deg = (ch) => { const v = parseInt(ch, 16); return Number.isNaN(v) ? null : v; };

class AudioEngine {
  constructor() { this.ctx = null; this.vol = { music: 0.7, sfx: 0.85 }; this.song = null; this.level = 1; this.last = {}; this.cache = {}; this.step = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* optional */ }
    const c = new AC({ latencyHint: 'interactive' }); this.setup(c); c.resume();
    this.timer = setInterval(() => this.tick(), 45); document.addEventListener('visibilitychange', () => (document.hidden ? c.suspend() : c.resume()));
    if (this.want) this.play(this.want);
  }
  setup(c) {
    this.ctx = c; const m = c.createDynamicsCompressor(); m.threshold.value = -13; m.ratio.value = 5; m.attack.value = 0.004; m.release.value = 0.16; const out = c.createGain(); out.gain.value = 0.9; m.connect(out); out.connect(c.destination); this.master = m;
    this.mus = c.createGain(); this.duck = c.createGain(); this.musF = c.createBiquadFilter(); this.musF.type = 'lowpass'; this.musF.frequency.value = 18000; this.mus.connect(this.musF); this.musF.connect(this.duck); this.duck.connect(m); this.fx = c.createGain(); this.fx.connect(m);
    const n = c.sampleRate * 1.9 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - t * 0.6); d[i] = lp * (1 - t) ** 3.2 * 0.6; } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.55; this.rev.connect(rg); rg.connect(this.musF); this.revS = c.createGain(); this.revS.gain.value = 0.4; this.revS.connect(this.rev);
    const nl = c.sampleRate * 1.5 | 0; this.noise = c.createBuffer(1, nl, c.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1; this.setVol();
  }
  setVol(v) { if (v) Object.assign(this.vol, v); if (!this.ctx) return; const t = this.ctx.currentTime; this.mus.gain.setTargetAtTime(this.vol.music * 0.8, t, 0.05); this.fx.gain.setTargetAtTime(this.vol.sfx * 1.9, t, 0.02); }
  // --- instruments ---
  pluck(m, bright = 0.5) { // Karplus-Strong string, cached per note
    const key = m + '|' + bright; if (this.cache[key]) return this.cache[key]; const sr = this.ctx.sampleRate, f = mtof(m), n = sr * (m < 55 ? 1.6 : 1.25) | 0, b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0), P = sr / f - 0.5, L = Math.floor(P), fr = P - L, buf = new Float32Array(L + 1); let lp = 0;
    for (let i = 0; i <= L; i++) { lp += ((Math.random() * 2 - 1) - lp) * bright; buf[i] = lp; } const pk = Math.floor(L * 0.17) || 1, ex = buf.slice(); for (let i = 0; i <= L; i++) buf[i] = ex[i] - ex[(i + L + 1 - pk) % (L + 1)] * 0.8;
    let p = 0, prev = 0, mx = 0; const dec = 0.9965 - (m - 40) * 0.00006; for (let i = 0; i < n; i++) { const a = buf[p], q = buf[(p + 1) % (L + 1)], s = (a * (1 - fr * 0.5) + q * fr * 0.5); const o = (s * 0.62 + prev * 0.38) * dec; prev = s; d[i] = a; buf[p] = o; p = (p + 1) % (L + 1); if (Math.abs(a) > mx) mx = Math.abs(a); }
    for (let i = 0; i < n; i++) { const t = i / n; d[i] = d[i] / (mx || 1) * (t > 0.8 ? (1 - t) * 5 : 1); } return (this.cache[key] = b);
  }
  buf(b, t, g, dest, rate = 1, rev = 0) { const c = this.ctx, s = c.createBufferSource(), a = c.createGain(); s.buffer = b; s.playbackRate.value = rate; a.gain.value = g; s.connect(a); a.connect(dest); if (rev) { const r = c.createGain(); r.gain.value = rev; a.connect(r); r.connect(this.rev); } s.start(t); return s; }
  osc(type, f0, f1, t, dur, g, dest, { atk = 0.003, rev = 0, curve = 1 } = {}) { const c = this.ctx, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur * curve); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + atk); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(a); a.connect(dest); if (rev) { const r = c.createGain(); r.gain.value = rev; a.connect(r); r.connect(this.rev); } o.start(t); o.stop(t + dur + 0.02); return o; }
  nz(type, f0, f1, q, t, dur, g, dest, atk = 0.002, rev = 0) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + atk); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(a); a.connect(dest); if (rev) { const r = c.createGain(); r.gain.value = rev; a.connect(r); r.connect(this.rev); } s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  drum(t, g, f = 118, dur = 0.34, dest = this.mus) { this.osc('sine', f, f * 0.42, t, dur, g, dest, { curve: 0.6 }); this.nz('lowpass', 900, 160, 0.6, t, 0.06, g * 0.7, dest); }
  // --- sequencer ---
  play(name, fade = 0.5) { this.want = name; if (!this.ctx) return; if (this.song === name) return; this.song = name; this.step = 0; this.next = this.ctx.currentTime + 0.12 + fade * 0.3; const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(0.15, t); g.linearRampToValueAtTime(1, t + fade); }
  stop(f = 0.4) { this.want = this.song = null; if (this.ctx) this.duck.gain.setTargetAtTime(0, this.ctx.currentTime, f / 3); }
  muffle(on) { if (this.ctx) this.musF.frequency.setTargetAtTime(on ? 620 : 18000, this.ctx.currentTime, on ? 0.05 : 0.18); }
  dip(a = 0.35, d = 0.5) { if (!this.ctx) return; const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(a, t, 0.015); g.setTargetAtTime(1, t + d * 0.4, d * 0.4); }
  note(d, o = 0) { const s = SONGS[this.song || 'alley'], sc = SC[s.sc], n = sc.length; return s.root + 12 * (Math.floor(d / n) + o) + sc[((d % n) + n) % n]; }
  tick() { if (!this.song || this.ctx.state !== 'running') return; const now = this.ctx.currentTime; if (this.next < now - 0.3) this.next = now + 0.05; while (this.next < now + 0.2) { this.sched(this.step, this.next); this.next += 60 / SONGS[this.song].bpm / 4; this.step++; } }
  sched(step, t0) {
    const s = SONGS[this.song], M = this.mus, i = step % 16, bar = Math.floor(step / 16), ch = s.ch[bar % s.ch.length], lv = this.level, bt = 60 / s.bpm / 4, t = t0 + (i % 2 ? bt * 0.08 : 0) + 0.001; const at = (a) => a[bar % a.length][i]; const sect = Math.floor(bar / 8) % 4; const hum = 0.88 + Math.random() * 0.24;
    const a = deg(at(s.arp)); if (a !== null) this.buf(this.pluck(this.note(ch + a, a < 5 && s.root < 47 ? 1 : 1), 0.45), t, (i % 4 ? 0.2 : 0.28) * hum, M, 1, 0.22);
    const b = deg(at(s.bass)); if (b !== null) { const m = this.note(ch + b, 0) - 12, f = mtof(m); const c = this.ctx, o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(260 + lv * 170, t); fl.frequency.exponentialRampToValueAtTime(110, t + 0.24); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + bt * (s.bpm < 100 ? 6 : 2.6)); o.connect(fl); fl.connect(g); g.connect(M); o.start(t); o.stop(t + bt * 7); this.osc('sine', f, f, t, bt * 3, 0.24, M); }
    if (lv >= 1) { if (at(s.kick) === 'x') this.drum(t, 0.62 * hum, 122, 0.36); if (at(s.snr) === 'o') { this.nz('bandpass', 1900, 1300, 0.9, t, 0.13, 0.32 * hum, M, 0.001, 0.1); this.osc('triangle', 330, 190, t, 0.09, 0.16, M); } if (at(s.hat) === 'x') this.nz('highpass', 7800, 8500, 0.7, t, i % 4 === 2 ? 0.09 : 0.035, 0.075 * hum, M); }
    if (lv >= 3 || s.tk) { if ([0, 3, 6, 10, 11, 14].includes(i) && (s.tk || lv >= 3)) this.drum(t, 0.34 * hum, i % 3 ? 176 : 92, 0.3); }
    if (lv >= 2 && i % 4 === 2) this.osc('sine', mtof(this.note(ch + [4, 7, 5, 9][(i >> 2)], 2)), mtof(this.note(ch + [4, 7, 5, 9][(i >> 2)], 2)), t, 0.3, 0.05, M, { rev: 0.5 });
    if (sect !== 2 || s.tk) { const pat = at(s.lead), d = deg(pat); if (d !== null) { const line = s.lead[bar % s.lead.length]; let len = 1; for (let k = i + 1; k < 16 && (line[k] === '-' || (line[k] === '.' && len < 3)); k++) len++; const m = this.note(d, 1); if (s.flute && sect % 2 === 0) this.flute(m, t, Math.max(len * bt, 0.24), 0.17); else { this.buf(this.pluck(m, 0.8), t, 0.46 * hum, M, 1, 0.35); if (lv >= 2 || s.tk) this.buf(this.pluck(m + 12, 0.7), t + 0.012, 0.16, M, 1, 0.3); } } }
    if (i === 0 && s.pad) { const L = bt * 16; for (const k of [0, 2, 4]) for (const dt of [-5, 6]) { const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.detune.value = dt; o.frequency.value = mtof(this.note(ch + k, 1)); f.type = 'lowpass'; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(700 + lv * 260, t + L * 0.5); f.frequency.linearRampToValueAtTime(380, t + L); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03 * s.pad, t + L * 0.25); g.gain.linearRampToValueAtTime(0, t + L * 1.12); o.connect(f); f.connect(g); g.connect(M); g.connect(this.revS); o.start(t); o.stop(t + L * 1.15); } }
  }
  flute(m, t, dur, g) { const c = this.ctx, f = mtof(m), o = c.createOscillator(), o2 = c.createOscillator(), a = c.createGain(), v = c.createOscillator(), vg = c.createGain(), h = c.createGain(); o.type = 'sine'; o2.type = 'triangle'; o.frequency.setValueAtTime(f * 0.965, t); o.frequency.linearRampToValueAtTime(f, t + 0.06); o2.frequency.value = f * 2; h.gain.value = 0.14; v.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.009, t + Math.min(dur, 0.5)); v.connect(vg); vg.connect(o.frequency); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.045); a.gain.setValueAtTime(g * 0.85, t + dur * 0.7); a.gain.linearRampToValueAtTime(0.0001, t + dur + 0.08); o.connect(a); o2.connect(h); h.connect(a); a.connect(this.mus); const r = c.createGain(); r.gain.value = 0.6; a.connect(r); r.connect(this.rev); [o, o2, v].forEach((x) => { x.start(t); x.stop(t + dur + 0.1); }); this.nz('bandpass', f * 2, f * 2.1, 3, t, Math.min(0.2, dur), g * 0.35, this.mus, 0.02); }
  // --- effects ---
  sfx(name, p = 0) {
    if (!this.ctx || this.ctx.state !== 'running' || this.vol.sfx <= 0) return; const t = this.ctx.currentTime, F = this.fx, gap = { kill: 0.022, hit: 0.03, coin: 0.035, shot: 0.05, warn: 0.06 }[name] || 0.02; if (t - (this.last[name] || 0) < gap) return; this.last[name] = t; const j = rand(0.94, 1.06);
    switch (name) {
      case 'dash': this.nz('bandpass', 900 * j, 4600 * j, 1.1, t, 0.14, 0.95, F, 0.012); this.nz('highpass', 5200, 9500, 0.5, t + 0.02, 0.08, 0.3, F); break;
      case 'kill': { // paper shear + snip + in-key pluck that climbs with the combo
        this.nz('highpass', 3200 * j, 6800, 0.6, t, 0.1, 0.52, F, 0.001); this.nz('bandpass', 1500 * j, 480, 1.3, t, 0.17, 0.62, F, 0.001); this.osc('sine', 190, 52, t, 0.16, 0.62, F, { curve: 0.5 }); this.osc('square', 3900 * j, 2500, t, 0.02, 0.09, F);
        const d = 5 + Math.min(p, 14); this.buf(this.pluck(this.note(d, 1), 0.85), t, 0.42, F, 1, 0.3); if (p >= 5) this.buf(this.pluck(this.note(d + 2, 1), 0.85), t + 0.035, 0.24, F, 1, 0.3); break; }
      case 'hit': this.nz('bandpass', 2300 * j, 700, 1.2, t, 0.11, 1, F, 0.001); this.osc('triangle', 240, 80, t, 0.11, 0.5, F); break;
      case 'crit': this.nz('highpass', 2400, 9000, 0.5, t, 0.24, 0.55, F, 0.001, 0.3); this.osc('sine', 150, 38, t, 0.4, 0.85, F, { curve: 0.5 }); [0, 4, 7].forEach((k, i) => this.buf(this.pluck(this.note(9 + k, 1), 0.95), t + i * 0.035, 0.36, F, 1, 0.5)); break;
      case 'perfect': this.osc('sine', 1975, 1975, t, 0.85, 0.16, F, { rev: 0.7 }); this.osc('sine', 2960, 2960, t, 0.6, 0.09, F, { rev: 0.7 }); this.osc('sine', 5210, 5180, t, 0.3, 0.05, F, { rev: 0.5 }); this.nz('highpass', 6000, 9000, 0.7, t, 0.09, 0.25, F); this.osc('sine', 130, 36, t, 0.42, 0.7, F); break;
      case 'block': this.osc('square', 880 * j, 610, t, 0.06, 0.16, F); this.osc('triangle', 1480, 1220, t, 0.2, 0.22, F, { rev: 0.3 }); this.nz('bandpass', 620, 260, 1, t, 0.13, 0.75, F); this.osc('sine', 120, 60, t, 0.14, 0.6, F); break;
      case 'slip': this.nz('bandpass', 2400 * j, 5200, 2.4, t, 0.12, 0.5, F, 0.02); this.osc('sine', 1250 * j, 1900, t, 0.1, 0.1, F, { rev: 0.3 }); break;
      case 'ward': this.osc('triangle', 330, 990, t, 0.3, 0.3, F, { rev: 0.5 }); this.osc('sine', 1480, 1470, t + 0.06, 0.5, 0.14, F, { rev: 0.6 }); this.nz('bandpass', 500, 2400, 1, t, 0.28, 0.5, F, 0.05); break;
      case 'hurt': this.nz('lowpass', 2600, 170, 0.7, t, 0.42, 0.9, F, 0.001); this.osc('sawtooth', 210, 48, t, 0.36, 0.38, F); this.osc('sine', 88, 30, t, 0.55, 0.95, F); this.dip(0.15, 1.1); break;
      case 'coin': this.osc('sine', mtof(this.note(10 + (p % 5), 1)), mtof(this.note(10 + (p % 5), 1)), t, 0.18, 0.17, F, { rev: 0.25 }); break;
      case 'warn': this.osc('triangle', 520, 760, t, 0.14, 0.24, F); break;
      case 'shot': this.nz('bandpass', 700, 1500, 1.6, t, 0.17, 0.7, F, 0.01); this.osc('sine', 430 * j, 190, t, 0.15, 0.2, F); break;
      case 'boom': this.nz('lowpass', 1900, 80, 0.6, t, 0.62, 1, F, 0.001, 0.2); this.osc('sine', 115, 26, t, 0.62, 1, F, { curve: 0.6 }); this.dip(0.5, 0.5); break;
      case 'slam': this.osc('sine', 98, 27, t, 0.55, 1, F, { curve: 0.55 }); this.nz('lowpass', 1100, 110, 0.7, t, 0.3, 0.85, F, 0.001); break;
      case 'spawn': this.nz('bandpass', 1700 * j, 3300, 2.2, t, 0.1, 0.3, F, 0.02); this.nz('bandpass', 2600 * j, 1500, 2.2, t + 0.1, 0.07, 0.09, F, 0.01); break;
      case 'heal': [0, 2, 4, 7].forEach((k, i) => this.osc('sine', mtof(this.note(5 + k, 1)), mtof(this.note(5 + k, 1)), t + i * 0.07, 0.4, 0.15, F, { rev: 0.5 })); break;
      case 'ultready': [0, 5, 10].forEach((k, i) => this.buf(this.pluck(this.note(5 + k, 1), 0.9), t + i * 0.06, 0.4, F, 1, 0.5)); break;
      case 'ult': this.nz('bandpass', 260, 3400, 0.8, t, 0.75, 0.5, F, 0.5); this.osc('sine', 55, 220, t, 0.75, 0.55, F, { atk: 0.5 }); this.dip(0.12, 2.6); break;
      case 'ultcut': this.nz('highpass', 1500, 8200, 0.5, t, 0.5, 0.75, F, 0.001, 0.4); this.osc('sine', 140, 24, t, 1, 1, F, { curve: 0.5 }); for (let i = 0; i < 6; i++) this.buf(this.pluck(this.note(5 + i * 2, 1), 0.95), t + i * 0.028, 0.32, F, 1, 0.5); break;
      case 'card': this.nz('bandpass', 1200, 2800, 1.5, t, 0.13, 0.85, F, 0.02); break;
      case 'ui': this.osc('triangle', 660, 880, t, 0.08, 0.26, F); this.nz('bandpass', 3000, 2000, 1.5, t, 0.03, 0.15, F); break;
      case 'buy': [0, 2, 5].forEach((k, i) => this.buf(this.pluck(this.note(5 + k, 1), 0.9), t + i * 0.05, 0.42, F, 1, 0.3)); break;
      case 'deny': this.osc('triangle', 210, 150, t, 0.15, 0.24, F); break;
      case 'bossin': this.osc('sine', 62, 31, t, 1.6, 0.95, F); this.nz('lowpass', 420, 90, 0.8, t, 1.3, 0.75, F, 0.02, 0.5); this.osc('sawtooth', 92, 62, t + 0.1, 1.1, 0.13, F, { atk: 0.3, rev: 0.6 }); break;
      case 'bossdie': this.nz('highpass', 900, 9000, 0.4, t, 1.1, 0.8, F, 0.001, 0.6); this.osc('sine', 170, 22, t, 1.6, 1, F, { curve: 0.4 }); [0, 2, 4, 7, 9, 12].forEach((k, i) => this.buf(this.pluck(this.note(5 + k, 1), 0.95), t + 0.05 + i * 0.075, 0.45, F, 1, 0.6)); this.dip(0.05, 3); break;
      case 'win': [0, 2, 4, 5, 7, 9, 10].forEach((k, i) => this.buf(this.pluck(this.note(5 + k, 1), 0.9), t + i * 0.1, 0.5, F, 1, 0.6)); break;
      case 'lose': [7, 5, 4, 2, 0].forEach((k, i) => this.buf(this.pluck(this.note(k, 1), 0.5), t + i * 0.19, 0.5, F, 1, 0.6)); break;
      case 'wave': this.drum(t, 0.8, 96, 0.5, F); this.drum(t + 0.17, 0.55, 128, 0.35, F); break;
    }
  }
}
export const audio = new AudioEngine();

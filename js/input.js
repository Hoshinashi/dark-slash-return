// One-thumb controls: flick = dash, tap = dash to point, hold = slow time & aim. Continuous scribbling chains dashes.
import { hyp } from './util.js';
export class Input {
  constructor(el, game) {
    this.g = game; this.p = null; this.el = el; const o = { passive: false };
    el.addEventListener('pointerdown', (e) => this.down(e), o); window.addEventListener('pointermove', (e) => this.move(e), o); window.addEventListener('pointerup', (e) => this.up(e), o); window.addEventListener('pointercancel', (e) => this.up(e, true), o);
    el.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('touchmove', (e) => { if (!e.target.closest || !e.target.closest('.scroll')) e.preventDefault(); }, o); document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('dblclick', (e) => e.preventDefault());
  }
  world(x, y) { const g = this.g, r = this.el.getBoundingClientRect(), c = g.gfx.cam; return [((x - r.left) / r.width - 0.5) * g.W / c.zoom + g.W / 2 + c.x, ((y - r.top) / r.height - 0.5) * g.H / c.zoom + g.H / 2 + c.y]; }
  get k() { return this.g.W / this.el.clientWidth; }
  down(e) { if ((this.p && !e.isPrimary) || e.button > 0) return; e.preventDefault(); const t = performance.now(); this.p = { id: e.pointerId, ax: e.clientX, ay: e.clientY, x: e.clientX, y: e.clientY, t0: t, still: t, lx: e.clientX, ly: e.clientY, lt: t, v: 0, n: 0, last: 0 }; if (this.g.ultS) this.g.ultPoint(...this.world(e.clientX, e.clientY)); }
  move(e) {
    const p = this.p; if (!p || e.pointerId !== p.id) return; e.preventDefault(); const t = performance.now(), g = this.g; p.x = e.clientX; p.y = e.clientY; const dt = Math.max(1, t - p.lt), v = hyp(p.x - p.lx, p.y - p.ly) / dt; p.v = p.v * 0.4 + v * 0.6; p.lx = p.x; p.ly = p.y; p.lt = t;
    if (g.ultS) { if (g.ultS.ph === 'draw') g.ultPoint(...this.world(p.x, p.y)); p.n = 99; return; }
    const dx = p.x - p.ax, dy = p.y - p.ay, d = hyp(dx, dy); if (g.focus) { g.focusAim(dx * this.k, dy * this.k); return; }
    if (p.v < 0.12) { if (p.n && t - p.still > 60) { p.ax = p.x; p.ay = p.y; } return; } p.still = t;
    if (d > (p.n ? 46 : 20) && p.v > (p.n ? 0.42 : 0.22) && t - p.last > 105) { p.n++; p.last = t; p.ax = p.x; p.ay = p.y; g.flick(dx, dy); }
  }
  tick() { const p = this.p; if (!p) return; const g = this.g, t = performance.now(); if (!g.focus && !g.ultS && g.state === 'play' && t - Math.max(p.still, p.last, p.t0) > (p.n ? 190 : 170) && hyp(p.x - p.ax, p.y - p.ay) < 16) { p.ax = p.x; p.ay = p.y; if (!g.focusStart()) p.still = t; } }
  up(e, cancel) {
    const p = this.p; if (!p || e.pointerId !== p.id) return; this.p = null; const g = this.g, d = hyp(p.x - p.ax, p.y - p.ay); if (g.ultS) { if (g.ultS.drawn) g.ultGo(); return; } if (g.focus) { g.focusEnd(!cancel); return; } if (cancel || p.n) return;
    if (d < 15) { if (performance.now() - p.t0 < 260) g.tap(...this.world(p.x, p.y)); } else g.flick(p.x - p.ax, p.y - p.ay);
  }
  drop() { this.p = null; this.g.cancelInput(); }
}

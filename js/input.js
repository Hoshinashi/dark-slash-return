// One-thumb controls. Tap = cut towards that point. Any slide = 凝神: time slows at once, the slide aims, letting go cuts.
// While 凝神 is still recovering a slide falls back to a plain tap at the point where the finger leaves the screen.
import { hyp } from './util.js';
const SLIDE = 14; // css px before a touch counts as a slide
export class Input {
  constructor(el, game) {
    this.g = game; this.p = null; this.el = el; const o = { passive: false };
    el.addEventListener('pointerdown', (e) => this.down(e), o); window.addEventListener('pointermove', (e) => this.move(e), o); window.addEventListener('pointerup', (e) => this.up(e), o); window.addEventListener('pointercancel', (e) => this.up(e, true), o);
    el.addEventListener('contextmenu', (e) => e.preventDefault()); document.addEventListener('touchmove', (e) => { if (!e.target.closest || !e.target.closest('.scroll')) e.preventDefault(); }, o); document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('dblclick', (e) => e.preventDefault());
  }
  world(x, y) { const g = this.g, r = this.el.getBoundingClientRect(), c = g.gfx.cam; return [((x - r.left) / r.width - 0.5) * g.W / c.zoom + g.W / 2 + c.x, ((y - r.top) / r.height - 0.5) * g.H / c.zoom + g.H / 2 + c.y]; }
  get k() { return this.g.W / this.el.clientWidth; }
  down(e) {
    if ((this.p && !e.isPrimary) || e.button > 0) return; e.preventDefault();
    this.p = { id: e.pointerId, ax: e.clientX, ay: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), far: 0, mode: 'tap' };
    if (this.g.ultS) { this.p.mode = 'ult'; this.g.ultPoint(...this.world(e.clientX, e.clientY)); }
  }
  /** 凝神 can end under the finger: gauge empty = the cut was made, this touch is over; hit by an enemy = treat the rest as a plain slide */
  check(p) { if (p.mode === 'focus' && !this.g.focus) p.mode = this.g.focusOut ? 'done' : 'plain'; }
  move(e) {
    const p = this.p; if (!p || e.pointerId !== p.id) return; e.preventDefault(); const g = this.g; p.x = e.clientX; p.y = e.clientY;
    if (g.ultS) { p.mode = 'ult'; if (g.ultS.ph === 'draw') g.ultPoint(...this.world(p.x, p.y)); return; }
    const dx = p.x - p.ax, dy = p.y - p.ay, d = hyp(dx, dy); p.far = Math.max(p.far, d);
    if (p.mode === 'tap' && d > SLIDE) p.mode = g.focusStart() ? 'focus' : 'plain'; this.check(p);
    if (p.mode === 'focus') g.focusAim(dx * this.k, dy * this.k); else if (p.mode === 'plain' && g.canAct) g.aimPt = this.world(p.x, p.y);
  }
  up(e, cancel) {
    const p = this.p; if (!p || e.pointerId !== p.id) return; this.p = null; const g = this.g; g.aimPt = null;
    if (g.ultS) { if (g.ultS.drawn) g.ultGo(); return; } this.check(p); if (cancel) { g.focusEnd(false); return; } if (p.mode === 'done' || p.mode === 'ult') return;
    if (p.mode === 'focus' && p.far > 26) { g.focusEnd(true, performance.now() - p.t0 < 200); return; } // anything shorter is a tap with a shaky thumb; dragging back to the start cancels
    g.focusEnd(false); g.tap(...this.world(p.x, p.y));
  }
  drop() { this.p = null; this.g.cancelInput(); }
}

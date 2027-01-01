// Auto-player: drives the title-screen demo and is used for balance runs (?bot=1).
import { hyp, rand, clamp, lineDiff } from './util.js';
const { sin, cos, atan2, PI } = Math;
export function botThink(g, raw, demo) {
  const h = g.hero; if (h.dead || h.dash || g.ultS) { if (g.ultS && g.ultS.ph === 'draw') { for (const e of g.enemies.slice(0, 14)) if (!e.air) g.ultPoint(e.x, e.y); g.ultGo(); } return; }
  g.bt = (g.bt ?? 0) - raw; if (g.bt > 0) return; const skill = g.botSkill ?? 0.8; g.bt = demo ? rand(0.35, 0.8) : rand(0.16, 0.3) / skill;
  if (!demo) { // dodge first
    const B = g.boss, hot = B ? B.spiky.filter((e) => !e.dead && !e.air && hyp(e.x - h.x, e.y - h.y) < e.r + 30) : []; let bad = hot.length > 0;
    for (const b of g.bullets) if (b.lance && !b.mine && !(b.hold > 0) && hyp(b.x - h.x, b.y - h.y) < 230 && Math.random() < skill) { const a = atan2(b.y - h.y, b.x - h.x); g.dashTo(cos(a), sin(a), g.range); return; }
    for (const z of g.zones) if (z.dur - z.t < 0.45 && g.inZone(z, h.x, h.y, 12)) bad = true; for (const b of g.bullets) if (!b.mine && hyp(b.x + b.vx * 0.2 - h.x, b.y + b.vy * 0.2 - h.y) < 36) bad = true; for (const r of g.rings) { const d = hyp(h.x - r.x, h.y - r.y); if (d - r.r > 0 && d - r.r < 60) { const a = atan2(r.y - h.y, r.x - h.x); if (Math.random() < skill) { g.dashTo(cos(a), sin(a), 150); return; } } }
    if (bad && Math.random() < skill) { let best = null, bs = -1e9; for (let i = 0; i < 12; i++) { const a = i * PI / 6, l = 170, x = clamp(h.x + cos(a) * l, g.b.l, g.b.r), y = clamp(h.y + sin(a) * l, g.b.t, g.b.b); let s = hyp(x - h.x, y - h.y) * 0.2; for (const z of g.zones) if (g.inZone(z, x, y, 10)) s -= 200; for (const b of g.bullets) if (!b.mine && hyp(b.x - x, b.y - y) < 60) s -= 40; if (B) for (const e of B.spiky) if (!e.dead && hyp(e.x - x, e.y - y) < e.r + 30) s -= 90; if (s > bs) { bs = s; best = a; } } g.dashTo(cos(best), sin(best), 170); return; }
    if (g.ult >= 100 && (g.enemies.length > 5 || (g.boss && g.enemies.some((e) => e.boss && !e.air && !e.guard)))) { g.ultStart(); return; } }
  if (!demo && g.boss) { // bosses with a rule of their own
    const B = g.boss, p = B.parry; if (p) { const d = hyp(p.x - h.x, p.y - h.y), a = atan2(p.y - h.y, p.x - h.x); if (p.pf !== p.atk && ((p.st === 'wind' && p.wl < 0.28) || p.st === 'charge') && d < g.range + p.r) { if (Math.random() < skill) g.tap(p.x, p.y); } else if (d < 120) g.dashTo(-cos(a), -sin(a), 110); return; }
    for (const e of g.enemies) { const w = !e.dead && !e.air && B.weakAt(e); if (!w) continue; const ready = h.focusG > 0.3; if (g.reveal <= 0 && !ready) break; let fo = false; if (g.reveal <= 0) { h.focusG -= 0.3; g.reveal = 1.2; fo = true; } const d = hyp(w[0] - h.x, w[1] - h.y); if (d > g.range + 20) break; const q = atan2(w[1] + rand(-14, 14) / skill * 0.6 - h.y, w[0] + rand(-14, 14) / skill * 0.6 - h.x); g.dashTo(cos(q), sin(q), Math.min(g.range, d + 60), { focus: fo }); return; }
  }
  const L = g.links(); if (L.length && Math.random() < 0.8) { const l = L[Math.random() * L.length | 0], mx = (l.ax + l.bx) / 2, my = (l.ay + l.by) / 2, a = atan2(my - h.y, mx - h.x); g.dashTo(cos(a), sin(a), Math.min(g.range, hyp(mx - h.x, my - h.y) + 40)); return; }
  let best = null, bs = 1e9; for (const e of g.enemies) { if (e.air || e.sp < 0.7 || e.guard) continue; const d = hyp(e.x - h.x, e.y - h.y) - (e.st === 'wind' ? 120 : 0) - (e.boss ? 30 : 0); if (d < bs) { bs = d; best = e; } } if (!best) return; const e = best;
  let dir = null; if (e.armor && e.line !== null) dir = e.line; else if (e.boss && e.line !== null && Math.random() < 0.6) dir = e.line; else if (e.type === 'brolly' && e.open > 0.6) dir = e.f;
  if (dir !== null) { const a = atan2(e.y - h.y, e.x - h.x), ok = e.type === 'brolly' ? cos(a - dir) > 0.4 : lineDiff(a, dir) < 0.4; if (!ok) { const s = e.type === 'brolly' ? -1 : (cos(dir) * (h.x - e.x) + sin(dir) * (h.y - e.y) > 0 ? 1 : -1); let tx = e.x + cos(dir) * 105 * s, ty = e.y + sin(dir) * 105 * s; if (tx < g.b.l || tx > g.b.r || ty < g.b.t || ty > g.b.b) { if (e.type !== 'brolly') { tx = e.x - cos(dir) * 105 * s; ty = e.y - sin(dir) * 105 * s; } } const q = atan2(ty - h.y, tx - h.x), l = hyp(tx - h.x, ty - h.y); if (l > 12) { g.dashTo(cos(q), sin(q), Math.min(l, g.range)); return; } } }
  g.tap(e.x + rand(-9, 9), e.y + rand(-9, 9));
}

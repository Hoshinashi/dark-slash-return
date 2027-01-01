// Regular enemies. Rule of the house: nothing hurts you without a telegraph first.
import { TAU, clamp, rand, pick, hyp, turn, damp, angDiff, segDist, lerp } from './util.js';
const { sin, cos, atan2, PI } = Math;

export function wind(e, g, dur) { e.atk++; e.st = 'wind'; e.tw = 0; e.wd = dur * g.windMul; e.wl = e.wd; e.wind = 0; }
export function zoneOf(e, g, o) { e.zone = g.zone({ dur: e.wd / (e.haste || 1), hurt: false, ...o }); return e.zone; }
export function leapTo(e, x, y, dur, high) { e.lp = { x0: e.x, y0: e.y, x1: x, y1: y, t: 0, dur, high }; }
export function leapStep(e, dt) { const l = e.lp; l.t += dt; const k = clamp(l.t / l.dur, 0, 1); e.x = lerp(l.x0, l.x1, k); e.y = lerp(l.y0, l.y1, k); e.z = sin(k * PI) * l.high; e.leg = sin(k * PI); if (k >= 1) { e.z = 0; e.leg = 0; return true; } return false; }
const toHero = (e, g) => { const dx = g.hero.x - e.x, dy = g.hero.y - e.y; return [dx, dy, hyp(dx, dy) || 1, atan2(dy, dx)]; };
const idle = (e, g, a, b) => { e.st = 'idle'; e.cd = rand(a, b); g.release(e); };

export const DEFS = {
  frog: { r: 19, hp: 1, score: 10, cols: [0x6aa84f, 0x8cc764, 0x3f7a45], upd(e, g, dt) {
    const [dx, dy, d, a] = toHero(e, g);
    if (e.st === 'idle') { e.rot = turn(e.rot, a, 6 * dt); e.cd -= dt; if (e.cd <= 0) { if (!e.calm && d < 215 && g.take(e)) { wind(e, g, 0.78); const m = Math.min(d, 205); e.tx = e.x + dx / d * m; e.ty = e.y + dy / d * m; zoneOf(e, g, { kind: 'circle', x: e.tx, y: e.ty, r: 36, dur: e.wd / (e.haste || 1) + 0.3 }); } else if (e.calm) e.cd = 1; else { const q = a + rand(-0.6, 0.6), l = Math.min(rand(55, 90) * g.spd, d * 0.6); e.st = 'hop'; leapTo(e, e.x + cos(q) * l, e.y + sin(q) * l, 0.34, 20); } } }
    else if (e.st === 'hop') { if (leapStep(e, dt)) idle(e, g, 0.35, 0.8); }
    else if (e.st === 'wind') { e.rot = turn(e.rot, atan2(e.ty - e.y, e.tx - e.x), 9 * dt); if (e.wl <= 0) { e.st = 'leap'; leapTo(e, e.tx, e.ty, 0.3, 46); } }
    else if (e.st === 'leap' && leapStep(e, dt)) { if (hyp(g.hero.x - e.x, g.hero.y - e.y) < 38) g.hurt(e.x, e.y); g.puff(e.x, e.y, 3, 0xcfc4e8, 0.4); idle(e, g, 0.8, 1.3); } } },
  moth: { r: 15, hp: 1, score: 8, cols: [0xe9a98f, 0xf6d1ae, 0xb8626a], upd(e, g, dt) {
    const [dx, dy, d, a] = toHero(e, g); e.z = 12 + sin(e.t * 4 + e.ph) * 5;
    if (e.st === 'idle') { const w = a + sin(e.t * 2.2 + e.ph) * 1.1, v = (e.calm ? 0 : 74) * g.spd; e.rot = turn(e.rot, w, 5 * dt); e.x += cos(e.rot) * v * dt; e.y += sin(e.rot) * v * dt; e.cd -= dt; if (!e.calm && e.cd <= 0 && d < 125 && g.take(e)) { wind(e, g, 0.55); e.a = a; zoneOf(e, g, { kind: 'line', x: e.x, y: e.y, a, len: 165, w: 24 }); } }
    else if (e.st === 'wind') { e.rot = turn(e.rot, e.a, 14 * dt); e.x -= cos(e.a) * 16 * dt; e.y -= sin(e.a) * 16 * dt; if (e.wl <= 0) { e.st = 'charge'; e.ct = 0.27; } }
    else if (e.st === 'charge') { e.ct -= dt; e.x += cos(e.a) * 620 * dt; e.y += sin(e.a) * 620 * dt; if (hyp(g.hero.x - e.x, g.hero.y - e.y) < 20) g.hurt(e.x, e.y); if (e.ct <= 0) idle(e, g, 1.2, 2.2); } } },
  lantern: { r: 21, hp: 1, score: 16, cols: [0xe2502e, 0xffc34a, 0x3a2230], upd(e, g, dt) {
    const [dx, dy, d, a] = toHero(e, g); e.z = 14 + sin(e.t * 2 + e.ph) * 5; e.rot = sin(e.t * 1.7 + e.ph) * 0.0; if (e.calm) return;
    if (e.st === 'idle') { const s = d < 170 ? -1 : d > 270 ? 1 : 0; e.x += (dx / d * s - dy / d * 0.7 * e.sd) * 40 * dt; e.y += (dy / d * s + dx / d * 0.7 * e.sd) * 40 * dt; e.cd -= dt; if (e.cd <= 0 && g.take(e)) wind(e, g, 0.85); }
    else if (e.st === 'wind' && e.wl <= 0) { const n = g.threat > 2.2 ? 3 : 1; for (let i = 0; i < n; i++) g.shoot(e.x, e.y - 6, a + (i - (n - 1) / 2) * 0.3, 205); g.audio.sfx('shot'); idle(e, g, 1.7, 2.8); } },
    glow(e, g, E, L) { const R = g.gfx.r, f = 0.5 + 0.5 * e.wind; L.spr(R.glow, e.x, e.y - 6, 300, 300, 0, 0xff9a4a, f, 1); E.spr(R.glow, e.x, e.y - 6, 80 + 50 * e.wind, 80 + 50 * e.wind, 0, 0xffa040, 0.35 + 0.4 * e.wind, 1); } },
  spinner: { r: 19, hp: 1, score: 16, cols: [0x3f8fb8, 0x7cc5d6, 0xf0c25a, 0xe2703f], upd(e, g, dt) {
    const [dx, dy, d, a] = toHero(e, g); e.rot += (e.st === 'charge' ? 26 : 4 + 22 * e.wind) * dt;
    if (e.st === 'idle') { const q = a + e.sd * 0.9; e.x += cos(q) * 52 * g.spd * dt; e.y += sin(q) * 52 * g.spd * dt; e.cd -= dt; if (e.cd <= 0 && !e.calm && g.take(e)) { wind(e, g, 0.72); e.a = a; zoneOf(e, g, { kind: 'line', x: e.x, y: e.y, a, len: 440, w: 34 }); } }
    else if (e.st === 'wind' && e.wl <= 0) { e.st = 'charge'; e.ct = 1.05; e.bn = 1; }
    else if (e.st === 'charge') { const v = 560 * (0.35 + 0.65 * clamp(e.ct * 1.6, 0, 1)); e.x += cos(e.a) * v * dt; e.y += sin(e.a) * v * dt; const b = g.b; if (e.bn > 0 && (e.x <= b.l || e.x >= b.r)) { e.a = PI - e.a; e.bn--; g.shake(2); } if (e.bn > 0 && (e.y <= b.t || e.y >= b.b)) { e.a = -e.a; e.bn--; g.shake(2); } e.ct -= dt; if (hyp(g.hero.x - e.x, g.hero.y - e.y) < 25) g.hurt(e.x, e.y); if (e.ct <= 0) idle(e, g, 1.4, 2.2); } } },
  box: { r: 25, hp: 3, score: 34, armor: 1, cols: [0xc4935a, 0xdcb27a, 0x9a6c3e], init(e) { e.line ??= pick([0, PI / 4, PI / 2, PI * 0.75]); }, upd(e, g, dt) {
    const [dx, dy, d] = toHero(e, g); e.rot = 0; if (e.calm) return; if (e.st === 'idle') { e.x += dx / d * 36 * g.spd * dt; e.y += dy / d * 36 * g.spd * dt; e.cd -= dt; if (e.cd <= 0 && d < 125 && g.take(e)) { wind(e, g, 1); zoneOf(e, g, { kind: 'circle', x: e.x, y: e.y, r: 88 }); } }
    else if (e.st === 'wind' && e.wl <= 0) { if (d < 92) g.hurt(e.x, e.y); g.audio.sfx('slam'); g.shake(8); g.puff(e.x, e.y, 8, 0xdcb27a, 0.5); g.glowAt(e.x, e.y, 240, 0xffb070, 0.3); idle(e, g, 1.6, 2.4); } } },
  pouch: { r: 19, hp: 1, score: 14, cols: [0x3b2a63, 0x5b3f92, 0xe9c46a], upd(e, g, dt) {
    const [dx, dy, d] = toHero(e, g); if (e.calm) return; if (e.st === 'idle') { e.x += (dx / d * 44 + sin(e.t * 1.5 + e.ph) * 24) * g.spd * dt; e.y += (dy / d * 44 + cos(e.t * 1.3 + e.ph) * 24) * g.spd * dt; if (d < 62) { wind(e, g, 0.85); zoneOf(e, g, { kind: 'circle', x: e.x, y: e.y, r: 84 }); } }
    else if (e.st === 'wind' && e.wl <= 0) { e.dead = true; g.explode(e.x, e.y, 84, e); } },
    onDie(e, g, dx, dy) { const x = e.x + dx * 46, y = e.y + dy * 46; g.zone({ kind: 'circle', x, y, r: 80, dur: 0.6, hurt: false, fn: () => g.explode(x, y, 80, e) }); },
    glow(e, g, E, L) { L.spr(g.gfx.r.glow, e.x, e.y, 170, 170, 0, 0x9a6aff, 0.5, 1); } },
  brolly: { r: 24, hp: 1, score: 30, cols: [0xc23a4b, 0xf4e3c4], init(e) { e.open = 1; e.f = 0; }, upd(e, g, dt) {
    const [dx, dy, d, a] = toHero(e, g); if (e.st === 'idle') { e.f = turn(e.f, a, 1.9 * dt); e.open = damp(e.open, 1, 8, dt); const s = d > 200 ? 1 : d < 130 ? -1 : 0; e.x += (dx / d * s - dy / d * 0.6 * e.sd) * 38 * dt; e.y += (dy / d * s + dx / d * 0.6 * e.sd) * 38 * dt; e.cd -= dt; if (!e.calm && e.cd <= 0 && g.take(e)) wind(e, g, 0.95); }
    else if (e.st === 'wind') { e.open = damp(e.open, 0.1, 7, dt); if (e.wl <= 0) { const n = 9 + Math.min(5, g.threat | 0), o = rand(TAU); for (let i = 0; i < n; i++) g.shoot(e.x, e.y, o + i * TAU / n, 150); g.audio.sfx('shot'); e.st = 'rest'; e.cd = 0.9; g.release(e); } }
    else if (e.st === 'rest') { e.cd -= dt; if (e.cd <= 0) idle(e, g, 1.8, 2.8); } },
    shut(e, dx, dy) { return e.open >= 0.6 && Math.abs(angDiff(atan2(-dy, -dx), e.f)) < 1.25; },
    onCut(e, g, dx, dy) { if (e.open < 0.6) return; return this.shut(e, dx, dy) ? 'block' : 'back'; },
    glow(e, g, E) { if (e.open > 0.6 && e.sp >= 1) E.arc(g.gfx.r.beam, e.x, e.y, 41, 11, e.f - 1.2, e.f + 1.2, 0x9fc0ff, 0.9, 1); } },
  kite: { r: 21, hp: 2, score: 32, cols: [0xd9703a, 0xf7b65a, 0x3b8f88, 0x7fd0b8], init(e, g, o) { if (!o.mate) { const m = makeEnemy(g, 'kite', clamp(e.x + (e.x > g.W / 2 ? -150 : 150), g.b.l, g.b.r), e.y, { mate: e }); m.alt = 1; e.mate = m; e.lead = true; g.enemies.push(m); } else e.mate = o.mate; e.lt = rand(1.4, 2.4); }, upd(e, g, dt) {
    const m = e.mate, ok = m && !m.dead; e.z = 16; if (e.st === 'stun') { e.cd -= dt; e.rot += 9 * dt; if (e.cd <= 0) e.st = 'idle'; return; }
    const [, , d, a] = toHero(e, g); if (ok) { const tx = g.hero.x + cos(g.time * 0.75 * e.sd0 + (e.lead ? 0 : PI)) * 150, ty = g.hero.y + sin(g.time * 0.75 * e.sd0 + (e.lead ? 0 : PI)) * 150, q = atan2(ty - e.y, tx - e.x), l = hyp(tx - e.x, ty - e.y); const v = Math.min(118 * g.spd, l * 2); e.x += cos(q) * v * dt; e.y += sin(q) * v * dt; e.rot = turn(e.rot, q, 4 * dt); if (e.lead) { e.lt -= dt; if (e.lk === 1 && e.lt <= 0) { e.lk = 2; e.lt = 1.5; g.audio.sfx('shot'); } else if (e.lk === 2 && e.lt <= 0) { e.lk = 0; e.lt = rand(1.4, 2.2); } else if (!e.lk && e.lt <= 0) { e.lk = 1; e.lt = 0.8 * g.windMul; g.audio.sfx('warn'); } if (e.lk === 2 && segDist(g.hero.x, g.hero.y, e.x, e.y, m.x, m.y) < 13) g.hurt(e.x, e.y); } }
    else { if (e.st === 'idle') { e.rot = turn(e.rot, a, 4 * dt); e.x += cos(e.rot) * 80 * dt; e.y += sin(e.rot) * 80 * dt; e.cd -= dt; if (e.cd <= 0 && d < 260 && g.take(e)) { wind(e, g, 0.65); e.a = a; zoneOf(e, g, { kind: 'line', x: e.x, y: e.y, a, len: 300, w: 32 }); } } else if (e.st === 'wind') { e.rot = turn(e.rot, e.a, 12 * dt); if (e.wl <= 0) { e.st = 'charge'; e.ct = 0.5; } } else if (e.st === 'charge') { e.ct -= dt; e.x += cos(e.a) * 600 * dt; e.y += sin(e.a) * 600 * dt; if (hyp(g.hero.x - e.x, g.hero.y - e.y) < 25) g.hurt(e.x, e.y); if (e.ct <= 0) idle(e, g, 1.1, 1.8); } } } },
  shade: { r: 19, hp: 3, score: 45, cols: [0x2a1c3c, 0x3d2a58, 0xff4a3a], init(e) { e.dash = 0; }, upd(e, g, dt) {
    const [dx, dy, d, a] = toHero(e, g); e.z = 12; if (e.st === 'idle') { e.dash = 0; const q = a + e.sd * 1.35, v = d > 240 ? 130 : 85; const w = d > 240 ? a : q; e.rot = turn(e.rot, a, 8 * dt); e.x += cos(w) * v * g.spd * dt; e.y += sin(w) * v * g.spd * dt; e.cd -= dt; if (e.cd <= 0 && g.take(e)) { wind(e, g, 0.58); e.a = a; e.combo ??= 0; const l = Math.min(d + 90, 330); e.len = l; zoneOf(e, g, { kind: 'line', x: e.x, y: e.y, a, len: l, w: 28 }); } }
    else if (e.st === 'wind') { e.rot = turn(e.rot, e.a, 16 * dt); if (e.wl <= 0) { e.st = 'charge'; e.ct = e.len / 1500; e.dash = 1; g.audio.sfx('dash'); const s = g.slash(e.x, e.y, e.x + cos(e.a) * e.len, e.y + sin(e.a) * e.len, 20, 0xff4a3a, 0.32); s.live = false; } }
    else if (e.st === 'charge') { const x0 = e.x, y0 = e.y; e.ct -= dt; e.x += cos(e.a) * 1500 * dt; e.y += sin(e.a) * 1500 * dt; if (segDist(g.hero.x, g.hero.y, x0, y0, e.x, e.y) < 22) g.hurt(x0, y0); if (e.ct <= 0) { e.dash = 0; if (g.threat > 2.5 && !e.again) { e.again = 1; g.release(e); e.st = 'idle'; e.cd = 0.1; } else { e.again = 0; idle(e, g, 1.1, 1.9); } } } },
    onCut(e, g, dx, dy, ctx, perfect) { if (perfect) e.hp = Math.min(e.hp, 2); }, glow(e, g, E, L) { L.spr(g.gfx.r.glow, e.x, e.y, 150, 150, 0, 0xff4a3a, 0.4, 1); } },
  // boss bodies: behaviour lives in bosses.js
  toad: { r: 46, hp: 30, boss: 1, score: 0, cols: [0x7d6a3a, 0xb99a4a, 0xe6c86a] }, seg: { r: 20, hp: 2, boss: 1, score: 0, cols: [0x4f9a5a, 0x73bd6b, 0xd6b75a] }, dragon: { r: 29, hp: 14, boss: 1, score: 0, cols: [0x2f8a5c, 0x8fd07a, 0xf0c65a] }, koi: { r: 33, hp: 17, boss: 1, score: 0, cols: [0xf7f0e2, 0xd9402e, 0x262238] },
  kiteking: { r: 50, hp: 36, boss: 1, score: 0, cols: [0xd64532, 0xf5b94e, 0x2f4b8f] }, hand: { r: 34, hp: 12, boss: 1, score: 0, cols: [0xe9dcc6, 0xb59a86, 0x4a2f6b] }, mask: { r: 46, hp: 40, boss: 1, score: 0, cols: [0xf3ead8, 0x6a478f, 0xc7362f] },
};
export function makeEnemy(g, type, x, y, o = {}) {
  const d = DEFS[type]; const e = { type, def: d, x, y, r: d.r, hp: d.hp, maxHp: d.hp, rot: rand(TAU), t: rand(3), sp: 0, st: 'idle', cd: rand(0.4, 1.4), tw: 0, wd: 1, wl: 9, wind: 0, flash: 0, recoil: 0, z: 0, kx: 0, ky: 0, cols: d.cols, ph: rand(TAU), sd: Math.random() < 0.5 ? -1 : 1, sd0: 1, line: null, armor: d.armor, boss: d.boss, calm: o.calm, dead: false, atk: 0, pf: -1, ward: o.ward || 0 };
  if (o.line !== undefined) e.line = o.line; d.init && d.init(e, g, o); if (type === 'kite') { e.link = () => (e.lead && e.mate && !e.mate.dead && !e.dead && e.sp >= 1 ? { id: 'k' + e.ph, ax: e.x, ay: e.y - 8, bx: e.mate.x, by: e.mate.y - 8, hot: e.lk, cut: (px, py, dx, dy) => { const m = e.mate; for (const q of [e, m]) { q.st = 'stun'; q.cd = 1.2; q.hp -= 1; q.flash = 1; if (q.hp <= 0) g.kill(q, dx, dy, { crit: true }); } e.lead = false; e.mate = null; m.mate = null; } } : null); }
  return e;
}
DEFS.kite.glow = (e, g, E, L) => { if (!e.lead || !e.mate || e.mate.dead || e.sp < 1) return; const R = g.gfx.r, m = e.mate, k = e.lk || 0; if (k === 2) { E.line(R.beam, e.x, e.y - 8, m.x, m.y - 8, 26, 26, 0xff4b2e, 0.9, 0.9, 1); E.line(R.beam, e.x, e.y - 8, m.x, m.y - 8, 8, 8, 0xffffff, 1, 1, 1); L.line(R.beam, e.x, e.y, m.x, m.y, 130, 130, 0xff6a3a, 0.7, 0.7, 1); } else E.line(R.white, e.x, e.y - 8, m.x, m.y - 8, 1.8, 1.8, k ? 0xff8a5a : 0xfff1cf, k ? 0.5 + 0.5 * sin(g.time * 40) : 0.7, k ? 0.5 + 0.5 * sin(g.time * 40) : 0.7); };

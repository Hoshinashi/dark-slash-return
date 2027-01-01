// Five bosses. Each controller owns one or more "part" enemies, and each teaches one or two rules of its own:
//   toad  連擊護盾        hit it too often in a row and it puffs up behind a ward
//   dragon 碰撞 + 見切    spiny body; once bare, the head only yields to a 見切
//   koi   命鱗 + 兩條血   the scale that matters shows only in 凝神; both fish fuse for a second bar
//   kite  落地上限 + 打回 at most a quarter of its health per fall; paper lances can be cut back at it
//   folder 全部           every rule above in turn, plus a warded elite army
import { TAU, clamp, lerp, rand, pick, hyp, turn, damp, segDist } from './util.js';
import { makeEnemy, wind, leapTo, leapStep } from './enemies.js';
const { sin, cos, atan2, PI } = Math;
const GOLD = 0xffc861;

class Boss {
  constructor(g, sc) { this.g = g; this.sc = sc; this.parts = []; this.t = 0; this.st = 'in'; this.cd = 1; this.last = ''; this.heat = 0; this.wardT = 0; }
  add(type, x, y, hp, o = {}) { const e = makeEnemy(this.g, type, x, y, o); e.hp = e.maxHp = Math.max(1, Math.round(hp * this.sc)); this.parts.push(e); this.g.enemies.push(e); return e; }
  init() { this.max = this.total(); } total() { return this.parts.reduce((s, p) => s + Math.max(0, p.dead ? 0 : p.hp), 0); } bar() { return clamp(this.total() / this.max, 0, 1); }
  get rage() { return this.bar() < 0.5; } go(s, cd = 0) { this.st = s; this.cd = cd; this.sub = 0; }
  choose(list) { const l = list.filter((x) => x !== this.last); return (this.last = pick(l.length ? l : list)); }
  onPart(e, dx, dy) { if (this.parts.every((p) => p.dead)) this.g.bossDown(e.x, e.y, dx, dy); }
  aim(e) { const h = this.g.hero; return atan2(h.y - e.y, h.x - e.x); }
  minions(type, n, cap = 6) { const g = this.g; for (let i = 0; i < n && g.enemies.length < cap + this.parts.length; i++) g.spawn(type, undefined, undefined, { plain: true }); }
  /* hooks the game calls */
  gate() {} // may change q.dmg / q.crit, or refuse the cut: 'block' (bounce), 'slip' (no effect), 'skip' (ignore)
  spare() { return false; } // true = this part does not die yet
  onHit() {} onReturn() {} weakAt() { return null; }
  get bars() { return 1; } get hint() { return ''; } get floor() { return null; } get parry() { return null; } get spiky() { return []; }
  /* 連擊護盾: every cut heats it up, pausing cools it down */
  cool(dt) { this.heat = Math.max(0, this.heat - dt * 1.5); if (this.wardT > 0 && (this.wardT -= dt) <= 0) this.wardOff(); }
  press(e, q, max, dur) { if (this.wardT > 0 || q.ctx.ult) return false; this.heat += q.ctx.echo ? 0.4 : 1; if (this.heat < max) return false; this.heat = 0; this.wardT = dur; const g = this.g; g.audio.sfx('ward'); g.pop('ward', e.x, e.y - e.r - 22, 0.95, 0xbfe9ff); g.gfx.post.shocks.push({ x: e.x, y: e.y, r: 10, s: 0.02, v: 620 }); return true; }
  wardOff() {}
  /* 碰撞: standing against these parts hurts; dashing through them does not */
  touch() { const g = this.g, h = g.hero; if (!h.dash) for (const e of this.spiky) if (!e.dead && e.sp >= 1 && !e.air && !e.hidden && hyp(h.x - e.x, h.y - e.y) < e.r * 0.68 + 9) { g.hurt(e.x, e.y); return; } }
  thorns(S, E) { const R = this.g.gfx.r, T = this.g.time; for (const e of this.spiky) if (!e.dead && e.sp >= 1 && !e.hidden) { const big = e.r > 40, n = big ? 16 : 6, y = e.y - (e.z || 0) * 0.5; for (let i = 0; i < n; i++) { const a = e.rot + (i + 0.5) * TAU / n, r0 = e.r * 0.86, r1 = (big ? e.r * 1.9 : e.r + 11) + 2 * sin(T * 5 + i * 2); S.line(R.white, e.x + cos(a) * r0, y + sin(a) * r0, e.x + cos(a) * r1, y + sin(a) * r1, big ? 17 : 11, 1, 0xd8402c, 1, 1); } E.spr(R.glow, e.x, y, e.r * 3.6, e.r * 3.6, 0, 0xff4b2e, 0.3, 1); } }
  /* 命鱗: a cut only counts if its line runs through the hidden spot */
  through(e, q) { const w = this.weakAt(e), c = q.ctx; return !!w && c.ox !== undefined && Math.abs((w[0] - c.ox) * q.dy - (w[1] - c.oy) * q.dx) < 18 + 4 * this.g.c('wide'); }
  drawWeak(e, S, E, L) { const g = this.g, w = g.reveal > 0 && this.weakAt(e); if (!w) return; const R = g.gfx.r, T = g.time, a = Math.min(1, g.reveal / 0.35), k = 1 + 0.12 * sin(T * 11); E.spr(R.glow, w[0], w[1], 90 * k, 90 * k, 0, 0xff8a1e, 0.45 * a, 1); E.disc(R.white, w[0], w[1], 12, 0x3a1206, a); E.disc(R.white, w[0], w[1], 8 * k, 0xffb01e, a);
    for (let i = 0; i < 4; i++) { const q = T * 1.8 + i * TAU / 4, c = cos(q), s = sin(q); E.arc(R.white, w[0], w[1], 27 * k, 3.5, q + 0.25, q + 1.3, 0xffb01e, a); E.line(R.white, w[0] + c * 20, w[1] + s * 20, w[0] + c * 36, w[1] + s * 36, 4, 1, 0xffb01e, a, a); } L.spr(R.glow, w[0], w[1], 200, 200, 0, GOLD, 0.4 * a, 1); }
  /* 紙槍: cut it head-on and it flies back to whoever threw it */
  lance(e, hold = 0.75) { const g = this.g, a = this.aim(e), v = 345 * g.spd; g.bullets.push({ x: e.x, y: e.y, vx: cos(a) * v, vy: sin(a) * v, r: 14, t: 0, life: 6, c: 0xff6a3a, lance: 1, hold: hold * g.windMul, from: e }); g.audio.sfx('warn'); }
  sendBack(b) { const g = this.g; b.mine = 'refl'; b.target = b.from; b.t = 0; b.life = 3; g.pop('refl', b.x, b.y - 34, 0.9, GOLD); g.audio.sfx('crit'); g.stop(0.08); g.slow(0.22, 0.35); g.shake(8); g.addUlt(6); g.score += 40; g.spark(b.x, b.y, 18, GOLD, 340); g.gfx.post.shocks.push({ x: b.x, y: b.y, r: 8, s: 0.02, v: 700 }); }
  drop(e) { e.st = 'idle'; if (e.zones) e.zones.forEach((z) => (z.dead = true)); }
  under(S, E) { this.thorns(S, E); }
  over() {}
}

class Toad extends Boss {
  constructor(g, sc) { super(g, sc); this.e = this.add('toad', g.W / 2, g.H * 0.27, 56); this.e.rot = PI / 2; this.init(); this.jumps = 0; }
  get hint() { return this.wardT > 0 ? '鼓氣中，先離遠一點' : this.st === 'stun' ? '破綻！沿虛線裁最痛' : '連續猛砍會讓牠鼓氣反擊'; }
  update(dt) {
    const g = this.g, e = this.e, h = g.hero; if (e.sp < 1 || e.dead) return; this.t += dt; this.cool(dt); e.guard = this.wardT > 0; e.scale = damp(e.scale || 1, e.guard ? 1.2 : 1 + this.heat * 0.014, 9, dt);
    e.rage = this.rage; this.cd -= dt * (this.rage && this.st !== 'puff' ? 1.3 : 1); if (this.st !== 'tongue' && this.st !== 'stun' && !e.air) e.rot = turn(e.rot, this.aim(e), 2.4 * dt);
    if (this.st === 'in' || this.st === 'idle') { if (this.cd <= 0) { const m = this.choose(['jump', 'jump2', 'tongue', 'spit']); if (m === 'spit') { this.go('spit'); wind(e, g, 0.7); } else if (m === 'tongue') { this.go('tongue'); wind(e, g, 0.8); this.a = this.aim(e); e.zones = [g.zone({ kind: 'line', x: e.x, y: e.y, a: this.a, len: 430, w: 36, dur: e.wd, hurt: false })]; } else { this.jumps = this.rage ? 3 : 1; this.go('crouch'); wind(e, g, 0.55); } } }
    else if (this.st === 'crouch') { if (e.wl <= 0) { e.st = 'idle'; this.go('up', 0.3); e.line = null; g.audio.sfx('dash'); } }
    else if (this.st === 'up') { e.z += 1500 * dt; e.leg = 1; if (e.z > 120) e.air = true; if (this.cd <= 0) { this.go('fall', (this.rage ? 0.8 : 1.05) * g.windMul); e.hidden = true; const z = g.zone({ kind: 'circle', x: h.x, y: h.y, r: 78, dur: this.cd, lock: 0.34, hurt: false, follow: (q, d) => { q.x = damp(q.x, clamp(h.x, g.b.l, g.b.r), 6, d); q.y = damp(q.y, h.y, 6, d); } }); this.z = z; e.zones = [z]; } }
    else if (this.st === 'fall') { if (this.cd < 0.14) { e.hidden = false; e.x = this.z.x; e.y = this.z.y; e.z = Math.max(0, this.cd / 0.14) * 330; } if (this.cd <= 0) { e.z = 0; e.air = false; e.leg = 0; e.x = this.z.x; e.y = this.z.y; g.audio.sfx('slam'); g.audio.sfx('boom'); g.shake(17); g.puff(e.x, e.y, 14, 0xcfc4e8, 0.6); g.gfx.post.shocks.push({ x: e.x, y: e.y, r: 20, s: 0.03, v: 620 }); if (hyp(h.x - e.x, h.y - e.y) < 80) g.hurt(e.x, e.y); g.rings.push({ x: e.x, y: e.y, r: 60, v: 270, max: 420 }); if (--this.jumps > 0) { this.go('crouch'); wind(e, g, 0.35); } else { this.go('rest', 1.7); e.line = rand(PI); } } }
    else if (this.st === 'rest') { if (this.cd <= 0) { e.line = null; this.go('idle', 0.5); } }
    else if (this.st === 'tongue') { if (!this.sub) { e.rot = turn(e.rot, this.a, 8 * dt); if (e.wl <= 0) { e.st = 'idle'; this.sub = 1; this.cd = 0.55; this.tl = 0; g.audio.sfx('shot'); } } else { this.tl = damp(this.tl, this.cd > 0.2 ? 430 : 0, 18, dt); if (segDist(h.x, h.y, e.x, e.y, e.x + cos(this.a) * this.tl, e.y + sin(this.a) * this.tl) < 24) g.hurt(e.x, e.y); if (this.cd <= 0) { this.tl = 0; this.go('idle', 0.7); } } }
    else if (this.st === 'spit') { if (e.wl <= 0) { e.st = 'idle'; this.minions('frog', this.rage ? 4 : 3); for (let i = 0; i < (this.rage ? 9 : 5); i++) g.shoot(e.x + cos(e.rot) * 40, e.y + sin(e.rot) * 40, e.rot + (i - (this.rage ? 4 : 2)) * 0.27, 190); g.audio.sfx('shot'); this.go('idle', 1.2); } }
    else if (this.st === 'stun') { e.rot += sin(this.t * 20) * 0.02; if (this.cd <= 0) { e.line = null; this.go('idle', 0.4); } }
  }
  onHit(e, q) { const open = this.st === 'rest' || this.st === 'idle' || this.st === 'stun'; if (this.press(e, q, this.st === 'stun' ? 12 : 8, 1.5) && open) { e.line = null; this.go('puff', 9); } }
  wardOff() { const g = this.g, e = this.e; if (this.st !== 'puff') return; g.rings.push({ x: e.x, y: e.y, r: 50, v: 290, max: 330 }); g.audio.sfx('boom'); g.shake(10); g.puff(e.x, e.y, 12, 0xcfc4e8, 0.6); this.go('idle', 0.45); }
  links() { const e = this.e; if (this.st !== 'tongue' || !this.sub || this.tl < 70) return []; return [{ id: 'tongue' + this.t, ax: e.x + cos(this.a) * 62, ay: e.y + sin(this.a) * 62, bx: e.x + cos(this.a) * this.tl, by: e.y + sin(this.a) * this.tl, cut: () => { this.tl = 0; e.hp = Math.max(1, e.hp - 5); e.flash = 1; this.heat = 0; this.go('stun', 2.6); e.line = rand(PI); this.g.pop('stun', e.x, e.y - 74, 0.9, GOLD); } }]; }
  over(S, E) { if (this.st === 'tongue' && this.sub && this.tl > 10) { const e = this.e, R = this.g.gfx.r, c = cos(this.a), s = sin(this.a); S.line(R.white, e.x + c * 50, e.y + s * 50, e.x + c * this.tl, e.y + s * this.tl, 16, 12, 0xd8465a, 1, 1); S.line(R.white, e.x + c * 50, e.y + s * 50, e.x + c * this.tl, e.y + s * this.tl, 5, 4, 0xff9aa0, 1, 1); S.disc(R.white, e.x + c * this.tl, e.y + s * this.tl, 15, 0xe85a6a, 1); E.spr(R.glow, e.x + c * this.tl, e.y + s * this.tl, 90, 90, 0, 0xff5a4a, 0.6, 1); } }
}

class Dragon extends Boss {
  constructor(g, sc) { super(g, sc); this.h = this.add('dragon', g.W / 2, g.b.t + 20, 25); this.h.rot = PI / 2; this.h.free = true; this.segs = []; for (let i = 0; i < 9; i++) { const s = this.add('seg', g.W / 2, g.b.t - 20 - i * 26, 6); s.i = i; s.free = true; this.segs.push(s); } this.init(); this.cd = 2.4; this.ph = 0; this.bare = false; this.need = Math.max(4, Math.round(3.7 + 1.4 * sc)); }
  get hint() { return this.bare ? '龍首只怕見切：等牠衝來再出刀' : `渾身帶刺，別貼著牠　再斷 ${Math.max(0, this.segs.filter((s) => !s.dead).length - 3)} 節`; }
  get spiky() { return [this.h, ...this.segs]; } get parry() { return this.bare && !this.h.dead ? this.h : null; }
  update(dt) {
    const g = this.g, e = this.h, hero = g.hero; if (e.sp < 1) return; this.segs = this.segs.filter((s) => !s.dead); const bare = this.bare; if (!e.dead) e.guard = !bare; e.line = null; this.cd -= dt; const sp = (bare ? 205 : 155) * g.spd;
    if (!e.dead) {
      if (this.st === 'in' || this.st === 'roam') {
        this.ph += dt * 0.8; let tx = clamp(hero.x + cos(this.ph) * 170, g.b.l, g.b.r), ty = clamp(hero.y + sin(this.ph * 1.3) * 210, g.b.t, g.b.b); const hx = hero.x - e.x, hy = hero.y - e.y, hd = hyp(hx, hy) || 1;
        if (hd < 120) { const s = cos(e.rot) * -hy + sin(e.rot) * hx > 0 ? 1 : -1; tx = e.x - hy * s - hx * 0.6; ty = e.y + hx * s - hy * 0.6; } // circle, never creep straight into the player
        e.rot = turn(e.rot, atan2(ty - e.y, tx - e.x), 3 * dt); e.x += cos(e.rot) * sp * dt; e.y += sin(e.rot) * sp * dt; if (this.cd <= 0) { const m = this.choose(['charge', 'leaf', 'charge2']); if (m === 'leaf') { this.go('leaf'); wind(e, g, 0.8); } else { this.n = bare ? 2 : 1; this.mark(bare ? 0.62 : 0.8); } }
      }
      else if (this.st === 'aim') { e.rot = turn(e.rot, this.a, 10 * dt); if (e.wl <= 0) { e.st = 'charge'; this.go('charge', 0.62); g.audio.sfx('dash'); } }
      else if (this.st === 'charge') { e.x += cos(this.a) * 760 * dt; e.y += sin(this.a) * 760 * dt; if (hyp(hero.x - e.x, hero.y - e.y) < 34) g.hurt(e.x, e.y); if (this.cd <= 0) { e.st = 'idle'; this.again(0.5); } }
      else if (this.st === 'reel') { e.rot += 7 * dt; if (this.cd <= 0) this.again(0.6); }
      else if (this.st === 'leaf') { e.x += cos(e.rot) * 60 * dt; e.y += sin(e.rot) * 60 * dt; if (e.wl <= 0) { e.st = 'idle'; for (const s of this.segs) for (const k of [-1, 1]) g.shoot(s.x, s.y, s.rot + k * PI / 2, 125, { c: 0xffa040 }); const n = bare ? 11 : 5; for (let i = 0; i < n; i++) g.shoot(e.x, e.y, this.aim(e) + (i - (n - 1) / 2) * 0.24, 185); g.audio.sfx('shot'); this.go('roam', bare ? rand(0.9, 1.5) : rand(1.8, 2.8)); } }
      e.x = clamp(e.x, g.b.l - 10, g.b.r + 10); e.y = clamp(e.y, g.b.t - 10, g.b.b + 10);
    }
    let p = e, gap = 38; for (const s of this.segs) { const dx = p.x - s.x, dy = p.y - s.y, d = hyp(dx, dy) || 1; if (d > gap) { s.x += dx / d * (d - gap); s.y += dy / d * (d - gap); } s.rot = atan2(dy, dx); p = s; gap = 30; }
    this.touch();
  }
  again(k) { if (--this.n > 0) this.mark(k); else this.go('roam', this.bare ? rand(0.9, 1.5) : rand(1.6, 2.6)); }
  mark(k) { const g = this.g, e = this.h; this.go('aim'); wind(e, g, k); this.a = this.aim(e); e.zones = [g.zone({ kind: 'line', x: e.x, y: e.y, a: this.a, len: 480, w: 50, dur: e.wd, hurt: false })]; }
  gate(e, q) { if (e !== this.h) return; if (q.ctx.ult) { if (q.ctx.pass) return 'skip'; } else if (!q.perfect) return 'block'; q.dmg = Math.max(q.dmg, Math.ceil(e.maxHp / this.need)); }
  onHit(e, q) { if (e === this.h && q.perfect) { this.drop(e); if (this.st === 'leaf') this.n = 0; this.go('reel', 0.55); } }
  onPart(e, dx, dy) {
    const g = this.g; if (e === this.h) { for (const s of this.segs) if (!s.dead) { s.dead = true; g.sever(s, dx, dy); g.scraps(s.x, s.y, 8, s.cols, 240); } g.bossDown(e.x, e.y, dx, dy); return; }
    g.audio.sfx('kill', 6); g.stop(0.06); g.shake(6); g.dropLight(e.x, e.y); if (!this.bare && this.segs.filter((s) => !s.dead).length <= 3) { this.bare = true; g.pop('stun', this.h.x, this.h.y - 60, 0.9, GOLD); g.audio.sfx('crit'); }
  }
  over(S, E) { const e = this.h; if (!this.bare || e.dead) return; const R = this.g.gfx.r, T = this.g.time; for (let i = 0; i < 4; i++) E.arc(R.beam, e.x, e.y, 44, 8, T * 2 + i * TAU / 4, T * 2 + i * TAU / 4 + 1, GOLD, 0.85, 1); }
}

class Koi extends Boss {
  constructor(g, sc) { super(g, sc); this.a = [this.add('koi', g.W * 0.3, g.H * 0.3, 30), this.add('koi', g.W * 0.7, g.H * 0.3, 30)]; this.a[1].alt = 1; this.init(); this.ph = 0; for (const e of this.a) e.free = true; this.cd = 2; this.fused = false; this.w = { e: pick(this.a), s: 0 }; this.wn = 0; this.wt = 6; }
  get bars() { return this.fused ? 1 : 2; }
  get hint() { return this.fused ? '命鱗還在游走，繼續凝神找' : '滑動凝神，才看得見發光的命鱗'; }
  weakAt(e) { const w = this.w; if (!w || w.e !== e || e.dead) return null; const [x, y] = [[38, 0], [-4, -36], [-46, 0], [-4, 36]][w.s], k = (e.scale || 1) * (1 + (e.z || 0) * 0.0016), c = cos(e.rot), s = sin(e.rot); return [e.x + (x * c - y * s) * k, e.y - (e.z || 0) * 0.5 + (x * s + y * c) * k]; }
  move() { const live = this.a.filter((e) => !e.dead); if (!live.length) return; const o = live.find((e) => e !== this.w.e); this.w = { e: o && Math.random() < 0.6 ? o : live.includes(this.w.e) ? this.w.e : live[0], s: (this.w.s + 1 + (Math.random() * 3 | 0)) % 4 }; this.wn = 0; this.wt = 6; }
  gate(e, q) { if (q.ctx.ult) return; if (!this.through(e, q)) return 'slip'; q.dmg += Math.max(2, Math.round(1 + this.sc)); q.crit = true; this.wn++; }
  onHit() { if (this.wn >= 2) this.move(); }
  update(dt) {
    const g = this.g, h = g.hero, live = this.a.filter((e) => !e.dead); this.t += dt; if (this.st === 'fuse') { this.cd -= dt; if (this.cd <= 0) this.fuse(); return; } if (!live.length || live[0].sp < 1) return; const big = this.fused, solo = live.length === 1; this.ph += dt * (solo ? 1 : 0.8); this.wt -= dt; if (this.wt <= 0) this.move();
    this.cd -= dt; const R = Math.min(g.W, g.H) * (big ? 0.26 : 0.34), cx = g.W / 2, cy = lerp(g.H / 2, h.y, 0.3);
    if (this.st === 'in' || this.st === 'swim') { live.forEach((e) => { const i = e.alt ? 1 : 0, t = this.ph + i * PI, tx = cx + cos(t) * R, ty = cy + sin(t) * R * 1.25, q = atan2(ty - e.y, tx - e.x); e.rot = turn(e.rot, q, 5 * dt); const v = Math.min(big ? 200 : 230, hyp(tx - e.x, ty - e.y) * 3); e.x += cos(q) * v * dt; e.y += sin(q) * v * dt; }); if (this.cd <= 0) { const m = this.choose(big ? ['leap', 'spiral', 'pool'] : ['leap', 'spiral', 'cross']); if (m === 'spiral') { this.go('spiral', 2.1); live.forEach((e) => wind(e, g, 0.75)); this.sp = rand(TAU); } else if (m === 'pool') this.pool(live[0]); else { this.go('leap'); this.n = solo ? 3 : m === 'cross' ? 2 : 1; this.mark(live); } } }
    else if (this.st === 'leap') { let done = true; for (const e of live) { if (e.st === 'wind') { done = false; e.rot = turn(e.rot, e.a, 9 * dt); if (e.wl <= 0) { e.st = 'charge'; leapTo(e, e.x + cos(e.a) * e.len, e.y + sin(e.a) * e.len, 0.52, 40); g.audio.sfx('dash'); } } else if (e.st === 'charge') { done = false; const x0 = e.x, y0 = e.y; const fin = leapStep(e, dt); if (segDist(h.x, h.y, x0, y0, e.x, e.y) < (big ? 44 : 32)) g.hurt(x0, y0); if (fin) { e.st = 'idle'; g.rings.push({ x: e.x, y: e.y, r: 20, v: big ? 230 : 190, max: big ? 260 : 170 }); if (big) { const o = rand(TAU); for (let i = 0; i < 7; i++) g.shoot(e.x, e.y, o + i * TAU / 7, 150, { c: i % 2 ? 0xff5a8a : 0xffb04a }); } g.audio.sfx('slam'); g.shake(big ? 10 : 6); } } } if (done) { if (--this.n > 0) this.mark(live, 0.62); else this.go('swim', solo ? 1.1 : 1.8); } }
    else if (this.st === 'spiral') { if (live[0].wl <= 0 || live[0].st !== 'wind') { live.forEach((e) => (e.st = 'idle')); this.sub -= dt; if (this.sub <= 0) { this.sub = 0.13; this.sp += 0.37; for (const e of live) for (let k = 0; k < (solo ? 3 : 2); k++) g.shoot(e.x, e.y, (big && k === 1 ? -this.sp : this.sp * (e.alt === 1 ? -1 : 1)) + k * TAU / (solo ? 3 : 2), 140, { c: e.alt ? 0xff5a8a : 0xff8a3a }); g.audio.sfx('shot'); } } if (this.cd <= 0) { live.forEach((e) => (e.st = 'idle')); this.go('swim', 1.6); } }
    else if (this.st === 'pool') { const e = live[0], a = atan2(e.y - h.y, e.x - h.x), k = e.wl > 0 && e.st === 'wind' ? 105 : 0; g.wind.x = cos(a) * k; g.wind.y = sin(a) * k; e.rot += 7 * dt; if (e.st === 'wind' && e.wl <= 0) { e.st = 'idle'; g.wind.x = g.wind.y = 0; if (hyp(h.x - e.x, h.y - e.y) < 128) g.hurt(e.x, e.y); g.audio.sfx('slam'); g.audio.sfx('boom'); g.shake(14); g.puff(e.x, e.y, 14, 0xbfeaff, 0.6); g.rings.push({ x: e.x, y: e.y, r: 100, v: 260, max: 330 }); this.go('swim', 1.3); } }
    for (const e of live) { e.x = clamp(e.x, g.b.l, g.b.r); e.y = clamp(e.y, g.b.t, g.b.b); }
  }
  pool(e) { const g = this.g; this.go('pool'); wind(e, g, 2); e.zones = [g.zone({ kind: 'circle', x: e.x, y: e.y, r: 120, dur: e.wd, hurt: false })]; g.audio.sfx('ult'); }
  mark(live, k = 0.85) { const g = this.g; live.forEach((e, i) => { wind(e, g, k + i * 0.16); e.a = this.aim(e); e.len = Math.min(430, hyp(g.hero.x - e.x, g.hero.y - e.y) + 130); e.zones = [g.zone({ kind: 'line', x: e.x, y: e.y, a: e.a, len: e.len, w: this.fused ? 72 : 52, dur: e.wd / (e.haste || 1), hurt: false })]; }); }
  onPart(e, dx, dy) {
    const g = this.g, o = this.a.find((q) => !q.dead); if (o) { g.slow(0.5, 0.2); g.shake(14); g.audio.sfx('crit'); o.rage = 1; o.haste = 1.15; this.move(); return; }
    if (this.fused) { g.bossDown(e.x, e.y, dx, dy); return; }
    g.slow(0.8, 0.2); g.shake(16); g.audio.sfx('bossin'); g.calmBullets(); this.go('fuse', 1.5); g.ui.banner('雙鯉合一', '陰陽成一尾'); g.dropLight(e.x, e.y, 'heart');
  }
  fuse() { const g = this.g, e = this.add('koi', g.W / 2, g.H * 0.36, 60); e.alt = 2; e.scale = 1.45; e.r = 46; e.free = true; e.rage = 1; this.fused = true; this.a = [e]; this.max = e.hp; this.w = { e, s: 0 }; this.wn = 0; this.wt = 6; g.audio.sfx('ward'); g.gfx.post.shocks.push({ x: e.x, y: e.y, r: 10, s: 0.03, v: 700 }); g.glowAt(e.x, e.y, 420, 0xffe9a8, 0.6); this.go('swim', 1.6); }
  over(S, E, L) { for (const e of this.a) this.drawWeak(e, S, E, L); if (this.st === 'fuse') { const g = this.g, R = g.gfx.r, k = 1 - this.cd / 1.5; for (let i = 0; i < 2; i++) { const a = this.t * 7 + i * PI, r = 150 * (1 - k) + 12; E.spr(R.glow, g.W / 2 + cos(a) * r, g.H * 0.36 + sin(a) * r, 150, 150, 0, i ? 0x9f8cff : 0xffe9c0, 0.9, 1); } } }
  end() { this.g.wind.x = this.g.wind.y = 0; }
}

class KiteKing extends Boss {
  constructor(g, sc) { super(g, sc); this.e = this.add('kiteking', g.W / 2, g.H * 0.3, 88); this.e.rot = -PI / 2; this.e.free = true; this.init(); this.n = 3; this.ropes = []; this.left = 0; this.rise(); }
  get hint() { const on = this.ropes.filter((r) => r.on).length; return this.st === 'fly' ? `還有 ${on} 條線　紙槍迎面斬，可以打回去` : this.left > 0 ? '落地了！快裁，牠很快會再飛起來' : '牠要起飛了，快退開'; }
  get floor() { return this.st === 'down' && this.left > 0 && this.e.hp > this.left ? (this.e.hp - this.left) / this.max : null; }
  rise() { const g = this.g, b = g.b, e = this.e; e.air = true; e.guard = false; e.line = null; this.go('fly', 1.4); const P = [[b.l, b.b], [b.r, b.b], [b.l, g.H * 0.5], [b.r, g.H * 0.5], [g.W / 2, b.b]].slice(0, this.n); this.ropes = P.map(([x, y], i) => ({ x, y, id: 'r' + this.t + i + Math.random(), on: true })); this.n = Math.min(5, this.n + 1); this.t2 = 0; }
  // one fall never costs it more than a quarter of its health, however hard it is hit
  gate(e, q) { if (this.st !== 'down' || this.left <= 0) return 'block'; q.dmg = Math.min(q.dmg, this.left); this.left -= q.dmg; }
  onHit(e) { if (this.left > 0) return; e.guard = true; e.line = null; this.cd = Math.min(this.cd, 0.55); const g = this.g; g.audio.sfx('ward'); g.pop('ward', e.x, e.y - 74, 0.95, 0xbfe9ff); }
  onReturn(e, dx, dy) { const g = this.g, r = this.ropes.find((q) => q.on); e.flash = 1; e.hp = Math.max(1, e.hp - Math.max(3, Math.round(4 * this.sc))); g.audio.sfx('crit'); g.audio.sfx('slam'); g.stop(0.07); g.shake(11, dx, dy); g.scraps(e.x, e.y - e.z * 0.5, 22, e.cols, 320, dx, dy); g.spark(e.x, e.y - e.z * 0.5, 18, GOLD, 380); if (r) { r.on = false; g.pop('snap', r.x, r.y - 24, 0.7, 0xfff1cf); } }
  update(dt) {
    const g = this.g, e = this.e, h = g.hero; if (e.sp < 1 || e.dead) return; this.t += dt; this.cd -= dt; if (this.st === 'fly') {
      e.z = damp(e.z, 78, 3, dt); this.t2 += dt; const tx = g.W / 2 + sin(this.t * 0.6) * g.W * 0.24, ty = g.H * 0.29 + sin(this.t * 1.1) * 26; e.x = damp(e.x, tx, 2, dt); e.y = damp(e.y, ty, 2, dt); e.rot = turn(e.rot, -PI / 2 + sin(this.t) * 0.25, 3 * dt); if (!this.ropes.some((r) => r.on)) { this.go('down', 5.2); this.left = Math.ceil(this.max / 4); g.pop('stun', e.x, e.y - 70, 1, GOLD); g.audio.sfx('crit'); g.wind.x = g.wind.y = 0; for (const b of g.bullets) if (b.lance && !b.mine) g.popBullet(b); return; }
      if (this.cd <= 0) { const m = this.choose(['bolt', 'fan', 'gust', 'lance']); this.cd = (this.rage ? 2.1 : 2.8) * g.windMul; if (m === 'bolt') { const n = this.rage ? 7 : 5; for (let i = 0; i < n; i++) g.timers.push({ t: i * 0.24, f: () => { if (e.dead) return; const x = i % 2 ? rand(g.b.l, g.b.r) : h.x + rand(-20, 20), y = i % 2 ? rand(g.H * 0.35, g.b.b) : h.y + rand(-20, 20); g.zone({ kind: 'circle', x, y, r: 48, dur: 0.85 * g.windMul, hold: 0.1, fn: () => { g.audio.sfx('slam'); g.shake(5); g.glowAt(x, y, 230, 0xffd070, 0.3); } }); } }); } else if (m === 'fan') { const n = this.rage ? 11 : 7, a = this.aim(e); for (let i = 0; i < n; i++) g.shoot(e.x, e.y, a + (i - (n - 1) / 2) * 0.2, 205); g.audio.sfx('shot'); } else if (m === 'lance') { for (let i = 0; i < (this.rage ? 2 : 1); i++) g.timers.push({ t: i * 0.9, f: () => this.st === 'fly' && !e.dead && this.lance(e) }); } else { const a = rand(TAU); g.wind.x = cos(a) * 95; g.wind.y = sin(a) * 95; g.audio.sfx('ult'); g.timers.push({ t: 2, f: () => { g.wind.x = g.wind.y = 0; } }); for (let i = 0; i < 9; i++) g.timers.push({ t: 0.5 + i * 0.15, f: () => { if (!e.dead) g.shoot(g.W / 2 - cos(a) * 400 + rand(-190, 190) * sin(a), g.H / 2 - sin(a) * 400 + rand(-190, 190) * cos(a), a, 190, { x: clamp(g.W / 2 - cos(a) * 600 + rand(-g.W / 2, g.W / 2) * Math.abs(sin(a)), -20, g.W + 20), y: clamp(g.H / 2 - sin(a) * 600 + rand(-g.H / 2, g.H / 2) * Math.abs(cos(a)), -20, g.H + 20) }); } }); } } }
    else if (this.st === 'down') { const was = e.z; e.z = Math.max(0, e.z - 420 * dt); if (was > 0 && e.z === 0) { e.air = false; e.line = rand(PI); g.audio.sfx('slam'); g.shake(14); g.puff(e.x, e.y, 12, 0xf6ead0, 0.6); } e.rot += sin(this.t * 14) * 0.012; if (e.y < g.H * 0.42) e.y += 60 * dt; if (this.cd <= 0) { g.rings.push({ x: e.x, y: e.y, r: 40, v: 300, max: 430 }); g.audio.sfx('boom'); g.shake(9); this.rise(); } }
  }
  links() { const e = this.e; if (this.st !== 'fly' || this.t2 < 1.1) return []; return this.ropes.filter((r) => r.on).map((r) => ({ id: r.id, ax: e.x, ay: e.y - e.z * 0.5, bx: r.x, by: r.y, cut: () => { r.on = false; e.flash = 0.7; e.hp = Math.max(1, e.hp - 1); this.g.addUlt(3); } })); }
  under(S, E) { const e = this.e, R = this.g.gfx.r, T = this.g.time; if (this.st === 'fly' && !e.dead && (this.t2 > 1.1 || sin(T * 40) > 0)) // ropes flicker until they are taut enough to cut
    for (const r of this.ropes) if (r.on) { const y = e.y - e.z * 0.5, w = sin(T * 9 + r.x) * 1.2; E.line(R.beam, e.x, y, r.x, r.y, 15, 15, GOLD, 0.5, 0.5, 1); E.line(R.white, e.x, y, r.x + w, r.y, 2.6, 2.6, 0xfff1cf, 0.95, 0.95); for (let i = 0; i < 3; i++) { const k = ((T * 0.4 + i / 3) % 1); E.spr(R.scissor, lerp(e.x, r.x, 0.25 + k * 0.6), lerp(y, r.y, 0.25 + k * 0.6), 15, 15, 0, 0xffe9a8, sin(k * PI) * 0.7); } S.disc(R.white, r.x, r.y, 9, 0xd64532, 1); S.disc(R.white, r.x, r.y, 4, 0xfff1cf, 1); } }
}

/* 夜匠. First bar: hands, then the mask. Second bar: four quarters, each under a rule the earlier bosses taught. */
const RULES = ['eye', 'army', 'parry', 'all'];
const RULE_TEXT = { eye: ['命眼', '凝神，才看得見'], army: ['紙兵成軍', '先裁散護著他的紙兵'], parry: ['目不轉睛', '只有見切，才裁得動'], all: ['整夜壓下', '裁到天亮為止'] };
class Folder extends Boss {
  constructor(g, sc) { super(g, sc); this.m = this.add('mask', g.W / 2, g.H * 0.22, 64); this.m.rot = 0; this.m.free = true; this.hands = []; this.max = this.m.hp; this.round = 0; this.newHands(15); this.cd = 1.6; this.turnN = 0; this.p2 = false; this.q = 0; this.shift = 0; this.w = 0; this.wn = 0; this.wt = 6; this.squad = []; this.at = 1.4; }
  newHands(hp) { const g = this.g; this.hands = [-1, 1].map((s) => { const e = this.add('hand', g.W / 2 + s * g.W * 0.32, g.H * 0.3, hp); e.side = s; e.free = true; e.rot = PI / 2; e.job = null; return e; }); }
  bar() { return clamp((this.m.dead ? 0 : this.m.hp) / this.max, 0, 1); }
  get rule() { return this.p2 ? RULES[this.q] : ''; } get low() { return this.max * (1 - (this.q + 1) / 4); }
  get bars() { return this.p2 ? 1 : 2; } get floor() { return this.p2 && this.q < 3 ? 1 - (this.q + 1) / 4 : null; }
  get parry() { return this.rule === 'parry' && this.shift <= 0 ? this.m : null; } get spiky() { return this.p2 && this.shift <= 0 && this.st !== 'broken' ? [this.m] : []; }
  get hint() {
    if (!this.p2) return this.hands.some((e) => !e.dead) ? '先裁掉雙手，面具才會露出破綻' : '面具露出來了　連續猛砍會起護盾'; if (this.shift > 0) return RULE_TEXT[this.rule].join('　');
    return { eye: '滑動凝神，找出發光的命眼', army: this.st === 'broken' ? '陣勢散了！快裁面具' : `紙兵還有 ${this.squad.filter((e) => !e.dead).length + this.toCome()} 隻`, parry: '等面具撲來的瞬間出刀', all: '紙槍迎面斬，打回去牠會暈' }[this.rule];
  }
  weakAt(e) { if (e !== this.m || this.rule !== 'eye' || this.shift > 0) return null; const [x, y] = [[-40, -14], [0, -48], [40, -14], [0, 52]][this.w]; return [e.x + x, e.y - (e.z || 0) * 0.5 + y]; }
  gate(e, q) {
    if (e !== this.m || !this.p2) return; if (this.shift > 0) return 'block'; const r = this.rule, quarter = this.max / 4;
    if (r === 'eye' && !q.ctx.ult) { if (!this.through(e, q)) return 'slip'; q.dmg += Math.max(2, Math.round(1 + this.sc)); q.crit = true; this.wn++; }
    if (r === 'parry') { if (q.ctx.ult) { if (q.ctx.pass) return 'skip'; } else if (!q.perfect) return 'block'; q.dmg = Math.max(q.dmg, Math.ceil(quarter / (this.sc > 1.2 ? 5 : 4))); }
    if (this.q < 3) q.dmg = Math.min(q.dmg, Math.max(0, e.hp - this.low)); if (q.dmg <= 0) return 'block';
  }
  onHit(e, q) {
    if (e !== this.m) return; if (!this.p2) { this.press(e, q, 9, 1.5); return; } if (this.q < 3 && e.hp <= this.low + 0.01) { this.next(); return; }
    if (this.rule === 'eye' && this.wn >= 2) this.moveEye(); if (this.rule === 'parry' && q.perfect) { this.drop(e); this.go('stun', 0.7); } if (this.rule === 'all' && this.st !== 'stun') this.press(e, q, 8, 1.4);
  }
  spare(e) { // the first bar is only the mask's outer fold
    if (e !== this.m || this.p2) return false; const g = this.g; this.p2 = true; this.q = 0; e.maxHp = e.hp = this.max = Math.round(96 * this.sc); for (const q of this.hands) if (!q.dead) { q.dead = true; g.sever(q, rand(-1, 1), 0.7); } this.hands = []; g.slow(1, 0.15); g.shake(20); g.audio.sfx('bossdie'); g.audio.sfx('bossin'); g.gfx.post.flash = [1, 0.9, 0.8, 0.6]; g.dropLight(e.x, e.y, 'heart'); this.enter(2.4, '真面目', '整個夜晚，都聽他的'); return true;
  }
  next() { const g = this.g; this.q++; g.slow(0.5, 0.2); g.shake(14); g.audio.sfx('crit'); g.audio.sfx('bossin'); if (this.rule === 'all' && g.diffId !== 'hard') g.dropLight(this.m.x, this.m.y, 'heart'); this.enter(1.9, ...RULE_TEXT[this.rule]); }
  enter(t, a, b) { const g = this.g, m = this.m; this.shift = t; this.drop(m); m.line = null; this.heat = 0; this.wardT = 0; g.calmBullets(); g.ui.banner(a, b); g.rings.push({ x: m.x, y: m.y, r: 40, v: 260, max: 300 }); g.audio.sfx('boom'); this.go('float'); this.at = 0.9; this.wn = 0; if (this.rule === 'army') this.muster(2); }
  moveEye() { this.w = (this.w + 1 + (Math.random() * 3 | 0)) % 4; this.wn = 0; this.wt = 6; }
  /* 紙兵: elites with paper wards, in volleys */
  muster(n) { this.volley = n; this.squad = []; this.queue = 0; this.gapT = 0; }
  toCome() { return this.queue + Math.max(0, this.volley) * this.size; } get size() { return { soft: 6, norm: 8, hard: 10 }[this.g.diffId] || 8; }
  elite(type) { const e = this.g.spawn(type, undefined, undefined, { elite: pick(['gold', 'swift', 'swift']), ward: 1 }); this.squad.push(e); return e; }
  army(dt) {
    const g = this.g, m = this.m, live = this.squad.filter((e) => !e.dead).length; if (this.st === 'broken') { if (this.cd <= 0) { m.line = null; this.go('float'); this.muster(1); g.rings.push({ x: m.x, y: m.y, r: 40, v: 290, max: 420 }); g.audio.sfx('boom'); } return; }
    if (this.queue > 0) { this.gapT -= dt; if (this.gapT <= 0 && g.enemies.length < 18) { this.gapT = 0.16; this.queue--; this.elite(pick(['moth', 'moth', 'frog', 'frog', 'spinner', 'lantern', 'shade'])); } }
    else if (live <= 2) { if (this.volley > 0) { this.volley--; this.queue = this.size; } else { this.go('broken', 5.5); m.line = rand(PI); this.drop(m); g.pop('stun', m.x, m.y - 80, 1, GOLD); g.audio.sfx('crit'); } }
  }
  update(dt) {
    const g = this.g, m = this.m; this.t += dt; if (m.sp < 1 || m.dead) return; this.cd -= dt; m.rot = 0; this.cool(dt); if (!this.p2) { this.first(dt); return; }
    g.dark = damp(g.dark, this.rule === 'all' ? 1 : 0.45, 2, dt); m.rage = this.rule === 'all' || this.rule === 'parry'; if (this.shift > 0) { this.shift -= dt; m.guard = true; m.x = damp(m.x, g.W / 2, 3, dt); m.y = damp(m.y, g.H * 0.28, 3, dt); return; } this.second(dt); this.touch();
  }
  second(dt) {
    const g = this.g, m = this.m, h = g.hero, r = this.rule; this.at -= dt; this.wt -= dt; if (r === 'eye' && this.wt <= 0) this.moveEye(); if (r === 'army') this.army(dt); m.guard = (r === 'army' && this.st !== 'broken') || this.wardT > 0;
    if (this.st === 'lunge') { const x0 = m.x, y0 = m.y; m.x = clamp(m.x + cos(this.a) * 840 * dt, g.b.l, g.b.r); m.y = clamp(m.y + sin(this.a) * 840 * dt, g.b.t, g.b.b); if (segDist(h.x, h.y, x0, y0, m.x, m.y) < 46) g.hurt(x0, y0); if (this.cd <= 0) { m.st = 'idle'; this.go('float'); this.at = this.pace; } return; }
    if (this.st === 'stun' || this.st === 'broken') { m.x += sin(this.t * 22) * 0.5; m.y = damp(m.y, clamp(m.y, g.H * 0.24, g.H * 0.6), 3, dt); if (this.st === 'stun' && this.cd <= 0) { m.line = null; this.go('float'); this.at = 0.6; } return; }
    if (this.st === 'wind') { if (m.wl > 0) return; if (this.kind === 'lunge') { m.st = 'charge'; this.go('lunge', 0.5); g.audio.sfx('dash'); } else { m.st = 'idle'; this.fire(this.kind, r === 'all'); this.go('float'); this.at = this.pace; } return; }
    let tx = g.W / 2 + sin(this.t * 0.8) * g.W * 0.27, ty = g.H * (r === 'army' ? 0.15 : 0.32) + sin(this.t * 1.3) * (r === 'army' ? 8 : 44); if (r === 'parry') { const a = atan2(m.y - h.y, m.x - h.x); tx = clamp(h.x + cos(a) * 210, g.b.l + 30, g.b.r - 30); ty = clamp(h.y + sin(a) * 210, g.b.t + 30, g.b.b - 60); } const d = hyp(tx - m.x, ty - m.y) || 1, v = Math.min(d * 2.5, 170) * dt; m.x += (tx - m.x) / d * v; m.y += (ty - m.y) / d * v;
    if (this.at <= 0) { this.kind = this.choose({ eye: ['radial', 'aimed', 'zones'], army: ['aimed'], parry: ['lunge', 'lunge2', 'radial'], all: ['lunge', 'radial', 'zones', 'lance', 'call'] }[r]).replace('2', ''); this.go('wind'); wind(m, g, this.kind === 'lunge' ? 0.78 : 0.8); if (this.kind === 'lunge') { this.a = this.aim(m); m.zones = [g.zone({ kind: 'line', x: m.x, y: m.y, a: this.a, len: 440, w: 78, dur: m.wd, hurt: false })]; } }
  }
  get pace() { return { eye: 1.7, army: 2.8, parry: 0.85, all: 1.15 }[this.rule]; }
  wardOff() { const g = this.g, m = this.m; g.rings.push({ x: m.x, y: m.y, r: 50, v: 290, max: 330 }); g.audio.sfx('boom'); g.shake(8); }
  onReturn(e, dx, dy) { const g = this.g; e.flash = 1; e.hp = Math.max(1, e.hp - Math.max(4, Math.round(5 * this.sc))); g.audio.sfx('crit'); g.audio.sfx('slam'); g.stop(0.08); g.shake(12, dx, dy); g.scraps(e.x, e.y, 20, e.cols, 320, dx, dy); g.pop('stun', e.x, e.y - 80, 0.95, GOLD); this.drop(e); this.heat = 0; this.wardT = 0; e.line = rand(PI); this.go('stun', 1.8); }
  first(dt) {
    const g = this.g, m = this.m, h = g.hero, hs = this.hands.filter((e) => !e.dead); g.dark = 0; m.rage = false; m.guard = hs.length > 0 || this.wardT > 0;
    const open = !hs.length, ty = open ? g.H * 0.33 : g.H * 0.2; m.x = damp(m.x, g.W / 2 + sin(this.t * (open ? 0.9 : 0.5)) * g.W * (open ? 0.26 : 0.12), 2, dt); m.y = damp(m.y, ty + sin(this.t * 1.7) * 14, 2, dt);
    if (open) { if (this.st !== 'open') { this.go('open', 12); this.at = 1.4; m.line = rand(PI); g.pop('stun', m.x, m.y - 80, 1, GOLD); g.audio.sfx('crit'); } this.at -= dt; if (m.st !== 'wind' && this.at <= 0) { wind(m, g, 0.8); this.kind = this.choose(['radial', 'aimed', 'zones', 'call']); } if (m.st === 'wind' && m.wl <= 0) { m.st = 'idle'; this.at = 1.6; this.fire(this.kind); } if (this.cd <= 0 && this.round < 2) { this.round++; m.line = null; this.newHands(10); this.go('hands', 1.4); g.rings.push({ x: m.x, y: m.y, r: 40, v: 290, max: 480 }); g.audio.sfx('boom'); } return; }
    if (this.st === 'open' || this.st === 'in') this.go('hands', 1);
    for (const e of hs) { if (e.sp < 1) continue; const j = e.job; if (!j) { const bx = g.W / 2 + e.side * g.W * 0.33, by = g.H * 0.34 + sin(this.t * 2 + e.side) * 16; e.x = damp(e.x, bx, 3.4, dt); e.y = damp(e.y, by, 3.4, dt); e.rot = turn(e.rot, PI / 2, 4 * dt); e.fist = damp(e.fist || 0, 0, 6, dt); e.z = damp(e.z, 20, 5, dt); continue; } j.t += dt;
      if (j.k === 'slam') { if (j.p === 0) { e.fist = damp(e.fist || 0, 1, 9, dt); e.z = damp(e.z, 90, 7, dt); e.x = damp(e.x, j.z.x, 9, dt); e.y = damp(e.y, j.z.y, 9, dt); if (e.wl <= 0) { j.p = 1; j.t = 0; e.st = 'idle'; } } else if (j.p === 1) { e.z = Math.max(0, e.z - 1300 * dt); if (e.z <= 0) { j.p = 2; j.t = 0; g.audio.sfx('slam'); g.shake(12); g.puff(e.x, e.y, 9, 0xcfc4e8, 0.6); if (hyp(h.x - e.x, h.y - e.y) < 68) g.hurt(e.x, e.y); if (this.round) g.rings.push({ x: e.x, y: e.y, r: 40, v: 240, max: 250 }); } } else if (j.t > 0.95) e.job = null; }
      else if (j.k === 'sweep') { if (j.p === 0) { e.x = damp(e.x, j.x0, 9, dt); e.y = damp(e.y, j.y, 9, dt); e.z = damp(e.z, 8, 6, dt); e.rot = turn(e.rot, j.d > 0 ? 0 : PI, 9 * dt); if (e.wl <= 0) { j.p = 1; e.st = 'charge'; g.audio.sfx('dash'); } } else { const x0 = e.x; e.x += j.d * 980 * dt; if (segDist(h.x, h.y, x0, e.y, e.x, e.y) < 38) g.hurt(x0, e.y); if (j.d > 0 ? e.x > g.b.r : e.x < g.b.l) { e.st = 'idle'; e.job = null; } } } }
    if (this.cd <= 0) { const free = hs.filter((e) => !e.job && e.sp >= 1); if (free.length) { const e = pick(free), k = this.choose(['slam', 'sweep', 'slam2']); if (k === 'sweep') { const d = h.x > g.W / 2 ? 1 : -1; wind(e, g, 0.95); e.job = { k: 'sweep', p: 0, t: 0, d, x0: d > 0 ? g.b.l : g.b.r, y: clamp(h.y, g.b.t + 20, g.b.b - 10) }; e.zones = [g.zone({ kind: 'line', x: d > 0 ? 0 : g.W, y: e.job.y, a: d > 0 ? 0 : PI, len: g.W, w: 70, dur: e.wd, hurt: false })]; } else { wind(e, g, 1.05); const z = g.zone({ kind: 'circle', x: h.x, y: h.y, r: 66, dur: e.wd + 0.07, lock: 0.36, hurt: false, follow: (q, d) => { q.x = damp(q.x, h.x, 6, d); q.y = damp(q.y, h.y, 6, d); } }); e.job = { k: 'slam', p: 0, t: 0, z }; e.zones = [z]; } this.turnN++; if (this.turnN % 3 === 0) this.fire('aimed'); if (this.turnN % 5 === 0) this.minions(pick(['moth', 'frog']), 3, 5); } this.cd = (this.round ? 1.15 : 1.5) * g.windMul; }
  }
  fire(k, last) { const g = this.g, m = this.m, h = g.hero, a = this.aim(m); if (k === 'radial') { const n = last ? 20 : 15, gapA = Math.floor(rand(n)); for (let i = 0; i < n; i++) if ((i - gapA + n) % n > 2) g.shoot(m.x, m.y, i * TAU / n, 150, { turn: last ? 0.28 : 0 }); } else if (k === 'aimed') for (let i = 0; i < 5; i++) g.shoot(m.x, m.y, a + (i - 2) * 0.22, 215); else if (k === 'lance') { this.lance(m, 0.5); g.timers.push({ t: 0.8, f: () => this.rule === 'all' && this.st !== 'stun' && !m.dead && this.lance(m, 0.5) }); } else if (k === 'call') { if (last) { for (let i = 0; i < 4 && g.enemies.length < 7; i++) this.elite(pick(['moth', 'frog', 'shade'])); } else this.minions('moth', 5, 6); } else for (let i = 0; i < (last ? 7 : 5); i++) { const q = i ? rand(TAU) : 0, d = i ? rand(70, 180) : 0; g.zone({ kind: 'circle', x: clamp(h.x + cos(q) * d, g.b.l, g.b.r), y: clamp(h.y + sin(q) * d, g.b.t, g.b.b), r: 48, dur: (0.85 + i * 0.09) * g.windMul, hold: 0.1, fn: (z) => { g.audio.sfx('slam'); g.shake(4); g.glowAt(z.x, z.y, 220, 0xffb060, 0.3); } }); } g.audio.sfx('shot'); }
  onPart(e, dx, dy) { const g = this.g; if (e === this.m) g.bossDown(e.x, e.y, dx, dy); else { g.slow(0.3, 0.25); g.shake(13); g.audio.sfx('crit'); for (let i = 0; i < 3; i++) g.dropLight(e.x, e.y); } }
  over(S, E, L) { const m = this.m; if (m.dead) return; this.drawWeak(m, S, E, L); if (this.parry) { const R = this.g.gfx.r, T = this.g.time; for (let i = 0; i < 4; i++) E.arc(R.beam, m.x, m.y, 74, 9, T * 2 + i * TAU / 4, T * 2 + i * TAU / 4 + 1, GOLD, 0.85, 1); } }
  end() { const g = this.g; g.dark = 0; if (g.mode === 'story') g.dawn = true; }
}
export function makeBoss(g, id, sc) { return new ({ toad: Toad, dragon: Dragon, koi: Koi, kiteking: KiteKing, folder: Folder }[id])(g, sc); }

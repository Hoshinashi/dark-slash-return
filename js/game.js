import { TAU, clamp, lerp, rand, randi, pick, hyp, damp, angDiff, lineDiff, segDist, segCross, easeOut, easeIO, backOut, mix } from './util.js';
import { Pen, split, ART, HERO_ART, THEMES, paintBackdrop } from './art.js';
import { HEROES, SHOP, CARDS, CHAPTERS, DIFFS, ENDLESS, TIPS } from './data.js';
import { DEFS, makeEnemy } from './enemies.js';
import { makeBoss } from './bosses.js';
import { botThink } from './bot.js';

const sin = Math.sin, cos = Math.cos, atan2 = Math.atan2;
const RED = 0xff4b2e, GOLD = 0xffc861, CREAM = 0xfff1cf;
const FOCUS_MIN = 0.25, ULT_BOSS_CUTS = 3, SWAP_COST = 10, WARD_FROM = 21; // gauge needed to slide into 凝神; cuts one 燕返 can land on a boss; lights for the first card swap; endless wave from which elites carry a ward

export class Game {
  constructor(gfx, audio, save, ui) {
    Object.assign(this, { gfx, audio, save, ui, W: 480, H: 854, state: 'title', time: 0 }); this.pen = new Pen(); this.pen2 = new Pen();
    this.parts = []; for (let i = 0; i < 520; i++) this.parts.push({ on: false }); this.pi = 0; this.wipe(); this.newHero('swallow');
  }
  wipe() { this.enemies = []; this.bullets = []; this.zones = []; this.rings = []; this.debris = []; this.slashes = []; this.pops = []; this.lights = []; this.timers = []; this.boss = null; this.queue = []; for (const p of this.parts) p.on = false; this.hs = 0; this.slowT = 0; this.slowK = 1; this.shk = 0; this.sx = this.sy = 0; this.punchZ = 0; this.hurtFx = 0; this.focus = null; this.aimPt = null; this.reveal = 0; this.frostT = 0; this.revengeT = 0; this.cp = null; this.svT = 0; this.ultS = null; this.splitFx = null; this.dark = 0; this.dawn = false; this.wind = { x: 0, y: 0 }; this.gfx.post.shocks = []; this.gfx.post.flash = [1, 1, 1, 0]; }
  resize(W, H) { const fx = W / this.W, fy = H / this.H; this.W = W; this.H = H; const t = Math.max(56, H * 0.075); this.b = { l: 34, r: W - 34, t, b: H - 38 }; const all = [this.hero, ...this.enemies]; for (const o of all) if (o) { o.x = clamp(o.x * fx, this.b.l, this.b.r); o.y = clamp(o.y * fy, this.b.t, this.b.b); } this.setTheme(this.theme || 'alley', true); }
  setTheme(k, force) { if (this.theme === k && !force) return; this.theme = k; const key = `${k}|${this.W | 0}|${this.H | 0}`; if (this.bdKey !== key) { this.bdKey = key; const [a, b] = paintBackdrop(k, this.W, this.H); this.gfx.setBackdrop(a, b); } }

  /* ---------- run setup ---------- */
  newHero(id) { const h = HEROES[id], S = this.save.shop, D = this.D || DIFFS.norm; const hp = h.hp + (S.heart || 0) + D.heart; this.hero = { id, def: h, x: this.W / 2, y: this.H * 0.62, vx: 0, vy: 0, rot: -Math.PI / 2, hp, maxHp: hp, inv: 0, cool: 0, dash: null, flap: 0, open: 0.5, shield: 0, shT: 0, focusG: 1, dead: false, trail: [], bite: 0, z: 10 }; }
  /** r: a saved run to pick up again (see saveRun) */
  start(mode, chapter, diff, hero, r) {
    this.wipe(); this.mode = mode; this.diffId = diff; this.D = DIFFS[diff]; this.chapter = chapter; this.cards = {}; this.newHero(hero); this.demo = false;
    Object.assign(this, { score: 0, kills: 0, combo: 0, comboT: 0, maxCombo: 0, earned: 0, ult: 0, taken: 0, perfects: 0, wave: 0, reach: 0, runT: 0, revived: false, rested: false, threat: mode === 'endless' ? 0 : (chapter - 1) * 0.9, tok: 0, state: 'play', phase: 'intro', phT: 0 });
    if (r) { const v = { ...r, ...r.from, reach: this.reachOf(r) }; for (const k of ['score', 'kills', 'maxCombo', 'earned', 'ult', 'taken', 'perfects', 'runT', 'revived', 'rested', 'reach']) this[k] = v[k] ?? this[k]; for (const c of CARDS) if (r.cards[c.id]) this.cards[c.id] = Math.min(c.max, r.cards[c.id]); this.wave = r.wave - 1; this.hero.hp = clamp(v.hp, 1, this.hero.maxHp); }
    this.applyTheme(mode === 'endless' ? CHAPTERS[(this.wave / 5 | 0) % 5] : CHAPTERS[chapter - 1]); this.audio.play(this.C.song); this.audio.level = 1; this.ui.banner(this.C.name, r ? `接續　${this.place(r.wave)}` : mode === 'endless' ? '長夜　無盡' : this.C.sub);
    const pend = r ? r.pend : !!this.save.shop.start; this.snap(this.wave + 1, pend, pend && r && Array.isArray(r.deal) ? { deal: r.deal, swaps: r.swaps | 0 } : {}); if (pend) this.timers.push({ t: 1.6, f: () => this.offer(true) });
  }
  place(w) { return this.mode === 'endless' ? `第 ${w} 更` : w > this.C.waves.length ? this.C.bossName : `第 ${w} 波`; }

  /* ---------- saved run: written at every checkpoint, so closing the page mid-fight costs at most one wave ----------
     A wave that is picked up again is fought from its start, so lights, hearts and the rest go back to what they were then (`from`); otherwise reopening the page would pay them twice. */
  get tally() { const { score, kills, maxCombo, earned, ult, perfects } = this; return { score, kills, maxCombo, earned, ult, perfects, hp: this.hero.hp }; }
  snap(wave, pend, more) { if (this.mode !== 'story' && this.mode !== 'endless') return; this.cp = { wave, pend, ...more }; this.saveRun(); }
  saveRun() {
    const h = this.hero; if (!this.cp || this.state === 'end' || h.dead || h.hp < 1) return; this.svT = 0; const { mode, chapter, score, kills, maxCombo, earned, ult, taken, perfects, runT, revived, rested, reach } = this;
    this.save.run = { v: 1, mode, chapter, diff: this.diffId, hero: h.id, ...this.cp, cards: { ...this.cards }, hp: h.hp, score, kills, maxCombo, earned, ult, taken, perfects, runT, revived, rested, reach }; this.persist();
  }
  /** furthest wave a run has started. r: this run or a saved one; older saves only know the wave they wait at */
  reachOf(r) { return r.reach ?? Math.max(0, r.wave - (r.pend ? 1 : 0)); }
  /** lights a run pays when it ends now; the long night adds 4 per wave */
  payOf(r) { return Math.round((r.earned || 0) + (r.mode === 'endless' ? 4 * this.reachOf(r) : 0)); }
  get payout() { return this.payOf(this); }
  /** long-night records: kept however the run ends */
  keepBest(r) { if (r.mode !== 'endless') return; const e = this.save.endless; e.score = Math.max(e.score, r.score || 0); e.wave = Math.max(e.wave, this.reachOf(r)); }
  /** put a run down without a result screen. r: this run or the saved one */
  bank(r = this) { this.save.lights += this.payOf(r); this.keepBest(r); this.earned = 0; this.cp = null; this.save.run = null; this.persist(); }
  settle() { if (this.phase === 'won' && this.mode === 'story') this.finish(true); else this.finish(false, true); }
  pickAt(w) { return this.mode === 'endless' ? w % 2 === 0 || w % 5 === 0 : w === 1 || w === 3 || w === 5; }
  applyTheme(c) { this.C = c; this.setTheme(c.theme); this.debris = this.debris.filter((d) => !d.rest); }
  startDemo() { this.wipe(); this.D = DIFFS.norm; this.cards = {}; this.newHero(this.save.hero); Object.assign(this, { mode: 'demo', demo: true, state: 'title', phase: 'demo', score: 0, combo: 0, comboT: 0, maxCombo: 0, kills: 0, earned: 0, ult: 0, wave: 0, threat: 0, tok: 0, taken: 0, perfects: 0, runT: 0 }); this.C = CHAPTERS[0]; this.setTheme('alley'); this.demoT = 0.6; }
  startTutorial() { this.wipe(); this.D = DIFFS.soft; this.cards = {}; this.newHero(this.save.hero); Object.assign(this, { mode: 'tut', demo: false, state: 'play', phase: 'tut', tutN: -1, tutT: 0, score: 0, combo: 0, comboT: 0, maxCombo: 0, kills: 0, earned: 0, ult: 0, wave: 0, threat: 0, tok: 0, taken: 0, perfects: 0, runT: 0 }); this.applyTheme(CHAPTERS[0]); this.audio.play('alley'); this.tutNext(); }
  c(id) { return this.cards[id] || 0; }
  get range() { return 232 * this.hero.def.range * (1 + 0.05 * (this.save.shop.range || 0)) * (1 + 0.2 * this.c('long')); }
  get windMul() { return this.D.wind * Math.max(0.44, 1 - 0.027 * this.threat); }
  get spd() { return this.D.spd * (1 + Math.min(0.35, 0.014 * this.threat)); }
  take(e) { const lim = this.D.tok - 1 + Math.min(6, this.threat * 0.6 | 0); if (this.tok >= lim) return false; this.tok++; e.token = true; return true; }
  release(e) { if (e.token) { e.token = false; this.tok--; } }

  /* ---------- waves ---------- */
  buildWave() {
    const q = []; this.wT = 0; if (this.mode === 'endless') { const n = this.wave; let B = 7 + n * 2.3; const pool = ENDLESS.filter((e) => e[1] <= n); let at = 0; while (B > 0) { let tot = 0; for (const p of pool) tot += p[3]; let r = rand(tot), p = pool[0]; for (const k of pool) { r -= k[3]; if (r <= 0) { p = k; break; } } const cnt = p[0] === 'moth' ? randi(5, 9) : p[0] === 'frog' ? randi(3, 6) : randi(1, 2 + Math.min(2, n / 10 | 0)); const gap = p[0] === 'moth' ? 0.2 : Math.max(0.35, 0.9 - n * 0.015); for (let i = 0; i < cnt; i++) q.push({ at: at + i * gap, type: p[0] }); B -= cnt * p[2]; at += cnt * gap * 0.7 + 1; } }
    else for (const [type, n, gap, delay] of this.C.waves[this.wave - 1]) for (let i = 0; i < n; i++) q.push({ at: delay + i * gap, type });
    q.sort((a, b) => a.at - b.at); this.queue = q; this.wTotal = q.length || 1; this.wKills = 0;
  }
  nextWave() {
    this.wave++; this.reach = Math.max(this.reach, this.wave); const last = this.mode === 'endless' ? this.wave % 5 === 0 : this.wave > this.C.waves.length;
    if (last && this.mode === 'story' && this.diffId !== 'hard' && !this.rested && this.hero.hp < this.hero.maxHp) { this.rested = true; this.heal(1); } // one breather before the boss, and only one however often the run is reopened; given before the snapshot, so reopening keeps it
    this.snap(this.wave, false, { from: this.tally });
    if (this.mode === 'endless') { this.threat = this.wave * 0.55 + Math.max(0, this.wave - 12) * 0.4; if (this.wave % 5 === 1 && this.wave > 1) { const c = CHAPTERS[((this.wave - 1) / 5 | 0) % 5]; this.applyTheme(c); this.audio.play(c.song); this.ui.banner(c.name, `長夜 第 ${this.wave} 更${this.wave === WARD_FROM ? '　菁英帶上護盾了' : ''}`); } }
    if (last) { this.phase = 'bossin'; this.phT = 0; const bi = this.mode === 'endless' ? ((this.wave / 5 | 0) - 1) % 5 : this.chapter - 1; this.bossDef = CHAPTERS[bi]; this.audio.play(bi === 4 ? 'final' : 'boss', 0.2); this.audio.sfx('bossin'); this.ui.bossIntro(this.bossDef.bossName, this.bossDef.bossSub); this.shake(9); return; }
    this.phase = 'wave'; this.buildWave(); this.audio.sfx('wave'); this.ui.wave(this.mode === 'endless' ? `第 ${this.wave} 更` : `${this.wave} / ${this.C.waves.length}`);
  }
  updateFlow(dt, raw, edt) {
    this.phT += dt; const alive = this.enemies.length;
    if (this.phase === 'intro' && this.phT > 1.9 && this.state === 'play') this.nextWave();
    else if (this.phase === 'wave') {
      this.wT += dt * (alive <= 2 ? 3 : 1); const cap = (this.mode === 'endless' ? 12 + this.wave * 0.5 : 12 + this.chapter) | 0;
      while (this.queue.length && this.queue[0].at <= this.wT && this.enemies.length < Math.min(cap, 28)) this.spawn(this.queue.shift().type);
      if (!this.queue.length && !this.enemies.length) { this.phase = 'cleared'; this.phT = 0; this.calmBullets(); this.snap(this.wave + 1, this.pickAt(this.wave)); }
    } else if (this.phase === 'cleared' && this.phT > 0.75) { this.phase = 'gap'; this.phT = 0; if (this.pickAt(this.wave)) this.offer(); }
    else if (this.phase === 'gap' && this.phT > 0.35) this.nextWave();
    else if (this.phase === 'bossin' && this.phT > 1.9) { this.phase = 'boss'; const sc = this.mode === 'endless' ? 1 + (this.wave - 5) * 0.075 : 1; this.boss = makeBoss(this, this.bossDef.boss, sc * this.D.bhp); this.ui.bossBar(this.bossDef.bossName); this.meet(this.bossDef.boss, this.bossDef.boss + '2'); }
    else if (this.phase === 'boss' && this.boss) { this.boss.update(edt); }
    else if (this.phase === 'won' && this.phT > 2.6) { this.phase = 'done'; if (this.mode === 'endless') { this.ui.bossBar(null); this.phase = 'cleared'; this.phT = 0; if (this.hero.hp < this.hero.maxHp) { this.hero.hp++; this.audio.sfx('heal'); } } else this.finish(true); }
    else if (this.phase === 'demo') { this.demoT -= dt; if (this.demoT <= 0 && this.enemies.length < 6) { this.spawn(pick(['frog', 'moth', 'moth', 'lantern', 'spinner'])); this.demoT = rand(0.4, 1); } }
    else if (this.phase === 'tut') this.updateTut(raw);
  }
  spawn(type, x, y, o = {}) {
    const b = this.b, h = this.hero; if (x === undefined) for (let i = 0; i < 12; i++) { x = rand(b.l + 14, b.r - 14); y = rand(b.t + 14, b.b - 14); if (hyp(x - h.x, y - h.y) > 150) break; }
    const e = makeEnemy(this, type, x, y, o); if (o.elite) { e.elite = o.elite; if (o.elite === 'swift') e.haste = 1.4; } else if (!o.plain && this.mode !== 'demo' && this.mode !== 'tut') { const p = (this.D.elite || 0) + (this.mode === 'endless' ? Math.min(0.5, this.wave * 0.014) : 0.03 * (this.chapter - 1)); if (Math.random() < p) { e.elite = pick(['gold', 'swift', 'ply']); if (e.elite === 'ply') e.hp = e.maxHp = e.hp + 1 + (this.wave > 24 ? 1 : 0); if (e.elite === 'swift') e.haste = 1.4; if (this.mode === 'endless' && this.wave >= WARD_FROM && Math.random() < Math.min(0.8, 0.35 + (this.wave - WARD_FROM) * 0.03)) e.ward = 1; } } this.enemies.push(e); this.meet(type); this.audio.sfx('spawn'); this.puff(x, y, 4, 0xcfc4e8, 0.4); return e;
  }
  /** the title demo, the tutorial and the bot leave no trace in the 圖鑑 */
  get real() { return !(this.demo || this.auto || this.mode === 'tut'); }
  /** one more of these cut, for good: unlike the run's own numbers this never goes back to the start of a wave */
  note(id) { if (this.real) this.save.book[id] = (this.save.book[id] || 0) + 1; }
  meet(id, key = id) { if (!this.real || this.save.seen[key] || !TIPS[id]) return; this.save.seen[key] = 1; this.persist(); this.ui.tip(id, ...TIPS[id]); }
  /** folds that can still be picked */
  get pool() { return CARDS.filter((c) => this.c(c.id) < c.max && (c.id !== 'mend' || this.hero.hp < this.hero.maxHp)); }
  /** three folds at random; the ones in `old` only come back when there is nothing else left */
  deal(old = []) { const out = []; for (const l of [this.pool.filter((c) => !old.includes(c)), this.pool.filter((c) => old.includes(c))]) while (out.length < 3 && l.length) out.push(l.splice(Math.random() * l.length | 0, 1)[0]); return out; }
  /** The three folds are written into the saved run, so reopening the page shows the same ones.
      Swapping them costs lights, a little more each time within one pick: this run's lights first, then the savings. */
  offer(first) {
    if (this.state !== 'play' || this.hero.dead) return; const cp = this.cp || {}, pool = this.pool; let out = (cp.deal || []).map((id) => pool.find((c) => c.id === id)).filter(Boolean); if (!out.length) out = this.deal(); if (!out.length) return;
    this.state = 'pick'; this.cancelInput(); this.audio.muffle(true);
    const take = (c) => { this.cards[c.id] = this.c(c.id) + 1; if (c.id === 'mend') this.heal(2); this.audio.muffle(false); this.audio.sfx('buy'); this.state = 'play'; this.hero.inv = Math.max(this.hero.inv, 0.6); if (first) this.phT = 0; if (this.cp) this.snap(this.cp.wave, false); };
    const show = () => {
      cp.deal = out.map((c) => c.id); this.saveRun(); const s = this.save, cost = SWAP_COST * (1 + (cp.swaps || 0)), run = Math.floor(this.earned), have = run + Math.floor(s.lights);
      this.ui.pick(out, this.cards, take, pool.length > 3 && { cost, have, go: () => { if (have < cost) return false; const a = Math.min(run, cost); this.earned -= a; s.lights -= cost - a; cp.swaps = (cp.swaps || 0) + 1; out = this.deal(out); this.audio.sfx('buy'); show(); return true; } });
    }; show();
  }
  finish(win, early) {
    if (this.state === 'end') return; this.state = 'end'; this.cp = null; this.save.run = null; const s = this.save; s.runs++; s.kills += this.kills; let stars = 0; let bonus = 0;
    if (this.mode === 'story') { if (win) { stars = 1 + (this.taken <= 2 ? 1 : 0) + (this.taken === 0 || this.maxCombo >= 40 ? 1 : 0); const k = `${this.chapter}-${this.diffId}`; const first = !s.stars[k]; bonus = Math.round((60 + this.chapter * 40) * this.D.light * (first ? 1.5 : 0.5)); s.stars[k] = Math.max(s.stars[k] || 0, stars); s.chapter = Math.max(s.chapter, Math.min(5, this.chapter + 1)); if (this.chapter === 5) s.cleared = true; s.best[k] = Math.max(s.best[k] || 0, this.score); } }
    else { bonus = 4 * this.reach; this.newBest = this.score > s.endless.score; this.keepBest(this); }
    this.earned = Math.round(this.earned + bonus); s.lights += this.earned; this.persist(); this.audio.stop(0.6); this.audio.sfx(win ? 'win' : early ? 'buy' : 'lose'); this.ui.result({ win, stars, bonus, early }); if (early) this.phase = 'done';
  }

  /* ---------- controls ---------- */
  get canAct() { return (this.state === 'play' || this.state === 'title') && !this.hero.dead && !this.ultS; }
  cancelInput() { this.focus = null; this.aimPt = null; this.buf = null; }
  /** where to cut a creature: its centre, or a weak spot that 凝神 has just shown */
  spot(e) { return (this.reveal > 0 && e.boss && this.boss && this.boss.weakAt(e)) || [e.x, e.y]; }
  assist(a) { const h = this.hero; let best = null, bd = 0.24; for (const e of this.enemies) { if (e.air || e.sp < 0.4) continue; const [x, y] = this.spot(e), d = hyp(x - h.x, y - h.y); if (d > this.range + e.r + 20 || d < 12) continue; const k = Math.abs(angDiff(atan2(y - h.y, x - h.x), a)); if (k < bd) { bd = k; best = [x, y]; } } return best ? a + angDiff(atan2(best[1] - h.y, best[0] - h.x), a) * 0.72 : a; }
  /** where the scissor marks sit, past both ends of a dotted line */
  marks(e) { const q = e.r * 1.75 + 16, c = cos(e.line) * q, s = sin(e.line) * q; return [[e.x - c, e.y - s], [e.x + c, e.y + s]]; }
  /** Cuts towards the creature nearest the tap. On a scissor mark of cardboard that a straight cut would only bounce off, it flies to that end of the line instead. */
  tap(x, y) {
    if (!this.canAct) return; const h = this.hero; let t = null, bd = 46, end = null;
    for (const e of this.enemies) { if (e.air) continue; const d = hyp(e.x - x, e.y - y) - e.r * 0.6; if (d < bd) { bd = d; t = e; end = null; } if (e.armor && e.sp >= 1 && this.refuses(e, e.x - h.x, e.y - h.y)) for (const m of this.marks(e)) { const k = hyp(m[0] - x, m[1] - y); if (k < 30 && k - 12 < bd) { bd = k - 12; t = e; end = m; } } }
    const [tx, ty] = end ? [clamp(end[0], this.b.l, this.b.r), clamp(end[1], this.b.t, this.b.b)] : t ? this.spot(t) : [x, y], dx = tx - h.x, dy = ty - h.y, l = hyp(dx, dy); if (l < 8) return;
    this.dashTo(dx / l, dy / l, Math.min(this.range, l + (t && !end ? t.r + 34 : 0)), end ? { past: t } : {});
  }
  focusStart() { if (!this.canAct || this.state !== 'play' || this.hero.focusG < FOCUS_MIN) return false; this.focus = { dx: 0, dy: 0, len: 0 }; this.focusOut = false; return true; }
  focusAim(dx, dy) { if (!this.focus) return; const l = hyp(dx, dy), m = this.range * 1.12; if (l < 1) { this.focus.len = 0; return; } this.focus.dx = dx / l; this.focus.dy = dy / l; this.focus.len = Math.min(m, l * 1.8); }
  /** quick: a fast swipe gets the same gentle aim help a tap does; a deliberate aim is left exactly as drawn */
  focusEnd(go, quick) { const f = this.focus; this.focus = null; if (!f || !go || f.len <= 34 || !this.canAct) return; this.hero.focusG = Math.max(0, this.hero.focusG - 0.1); const a = quick ? this.assist(atan2(f.dy, f.dx)) : atan2(f.dy, f.dx); this.dashTo(cos(a), sin(a), f.len, { focus: true }); }
  ultStart() { if (!this.canAct || this.state !== 'play' || this.ult < 100 || this.hero.dash) return false; this.cancelInput(); this.ult = 0; this.ultS = { ph: 'draw', pts: [[this.hero.x, this.hero.y]], len: 0, max: 1500 + 200 * this.c('return'), t: 3.4, drawn: false }; this.audio.sfx('ult'); this.audio.muffle(true); this.ui.ultHint(true); return true; }
  ultPoint(x, y) { const u = this.ultS; if (!u || u.ph !== 'draw') return; const p = u.pts[u.pts.length - 1]; x = clamp(x, this.b.l, this.b.r); y = clamp(y, this.b.t, this.b.b); const d = hyp(x - p[0], y - p[1]); if (d < 9) return; if (u.len + d > u.max) { this.ultGo(); return; } u.len += d; u.pts.push([x, y]); u.drawn = true; }
  ultGo() { const u = this.ultS; if (!u || u.ph !== 'draw') return; this.ui.ultHint(false); this.audio.muffle(false); if (!u.drawn || u.len < 60) { this.ultS = null; this.ult = 75; return; } u.ph = 'run'; u.d = 0; u.i = 0; u.speed = Math.max(2300, u.len / 0.55); u.doom = new Map(); this.audio.sfx('dash'); }

  /* ---------- dash ---------- */
  /** o.past: a creature to slip past without touching it, stopping dead at the far end */
  dashTo(dx, dy, len, o = {}) {
    const h = this.hero; if (h.dash || h.cool > 0) { this.buf = { dx, dy, len, o, t: 0.2 }; return; } const b = this.b; let l = len; if (dx > 0) l = Math.min(l, (b.r - h.x) / dx); else if (dx < 0) l = Math.min(l, (b.l - h.x) / dx); if (dy > 0) l = Math.min(l, (b.b - h.y) / dy); else if (dy < 0) l = Math.min(l, (b.t - h.y) / dy); l = Math.max(l, 14);
    h.dash = { sx: h.x, sy: h.y, dx, dy, len: l, t: 0, dur: Math.max(0.05, l / 2900), hit: new Set(o.past ? [o.past] : []), kills: 0, hits: 0, focus: !!o.focus, drift: o.past ? 0 : 110 }; h.rot = atan2(dy, dx); h.vx = h.vy = 0; h.dash.sl = this.slash(h.x, h.y, h.x, h.y, 26, o.focus ? 0xbfe9ff : GOLD); this.audio.sfx('dash'); this.puff(h.x, h.y, 2, 0xe8dcff, 0.3); if (this.phase === 'tut') this.tutEvt(o.focus ? 'focus' : 'dash');
  }
  get width() { return (13 * this.hero.def.width + (this.hero.id === 'swallow' && this.combo >= 10 ? 7 : 0)) * (1 + 0.35 * this.c('wide')); }
  slash(x0, y0, x1, y1, w, col, dur = 0.3) { const s = { x0, y0, x1, y1, w, col, t: 0, dur, live: true }; this.slashes.push(s); return s; }
  updateDash(dt) {
    const h = this.hero, d = h.dash; const x0 = h.x, y0 = h.y; d.t += dt; const k = clamp(d.t / d.dur, 0, 1); h.x = d.sx + d.dx * d.len * k; h.y = d.sy + d.dy * d.len * k; d.sl.x1 = h.x; d.sl.y1 = h.y;
    this.sweep(x0, y0, h.x, h.y, d.dx, d.dy, this.width, d); if (!h.dash) return; if (k >= 1) this.endDash();
  }
  endDash(block) {
    const h = this.hero, d = h.dash; h.dash = null; d.sl.live = false; const whiff = !d.hits; h.cool = (block ? 0.24 : whiff ? 0.25 * Math.pow(0.6, this.c('quick')) : 0.05) * h.def.cd; h.inv = Math.max(h.inv, block ? 0.35 : 0.14); h.open = 1; h.vx = d.dx * (block ? -330 : d.drift); h.vy = d.dy * (block ? -330 : d.drift);
    if (d.kills >= 2) { this.pop('multi', h.x, h.y - 46, 0.62, GOLD); this.popNum(d.kills, h.x + 46, h.y - 46, 0.9, GOLD); this.score += d.kills * d.kills * 10; this.addUlt(d.kills * 2); }
    if (block) return; const fdx = d.dx, fdy = d.dy;
    if (this.c('echo') && d.len > 50) { const D = { ...d }; this.timers.push({ t: 0.3, f: () => { this.slash(D.sx, D.sy, D.sx + fdx * D.len, D.sy + fdy * D.len, 22, 0x9fc4ff).live = false; this.audio.sfx('dash'); this.sweep(D.sx, D.sy, D.sx + fdx * D.len, D.sy + fdy * D.len, fdx, fdy, this.width, { hit: new Set(), echo: true, dmg: this.c('echo'), kills: 0, hits: 0 }); } }); }
    const wh = this.c('whirl') + (h.id === 'crane' ? 1 : 0); if (wh) this.whirl(h.x, h.y, 50 + wh * 17); 
    if (this.c('gale') && d.len > 60) this.bullets.push({ mine: 'gale', x: h.x, y: h.y, vx: fdx * 640, vy: fdy * 640, r: 20 + 12 * this.c('gale'), t: 0, life: 0.2 + 0.14 * this.c('gale'), hit: new Set() });
  }
  whirl(x, y, R) { this.slashes.push({ arc: true, x, y, R, t: 0, dur: 0.26, col: GOLD, a: rand(TAU) }); const ctx = { hit: new Set(), echo: true, dmg: 1, kills: 0, hits: 0 }; for (const e of [...this.enemies]) if (hyp(e.x - x, e.y - y) < R + e.r * 0.7) { const a = atan2(e.y - y, e.x - x) + Math.PI / 2; this.cut(e, cos(a), sin(a), ctx); } for (const b of this.bullets) if (!b.mine && hyp(b.x - x, b.y - y) < R) this.popBullet(b); }
  sweep(x0, y0, x1, y1, dx, dy, w, ctx) {
    for (const e of [...this.enemies]) { if (e.dead || e.air || ctx.hit.has(e) || e.sp < 0.4) continue; const d = segDist(e.x, e.y, x0, y0, x1, y1); if (d < (ctx.doom ? this.ultR(e) : e.r + w)) { ctx.hit.add(e); ctx.ox = x1; ctx.oy = y1; if (ctx.doom) { let q = ctx.doom.get(e); if (!q) ctx.doom.set(e, q = { n: 0, at: -1e9 }); if (ctx.at - q.at > 70) { q.n++; if (!this.refuses(e, dx, dy)) { e.flash = 1; this.spark(e.x, e.y, 5, GOLD, 200); } } q.at = ctx.at; continue; } if (this.cut(e, dx, dy, ctx) === 'block' && ctx === this.hero.dash) { const h = this.hero, bx = e.x - dx * (e.r + 15), by = e.y - dy * (e.r + 15); h.x = clamp(bx, this.b.l, this.b.r); h.y = clamp(by, this.b.t, this.b.b); ctx.sl && (ctx.sl.x1 = h.x, ctx.sl.y1 = h.y); this.endDash(true); return; } } }
    for (const b of this.bullets) if (!b.mine && !b.dead && segDist(b.x, b.y, x0, y0, x1, y1) < b.r + w + 6) { if (b.lance && b.hold > 0) continue; if (b.lance && ctx === this.hero.dash && this.boss && -(dx * b.vx + dy * b.vy) / (hyp(b.vx, b.vy) || 1) > 0.78) this.boss.sendBack(b); else this.popBullet(b); ctx.hits++; this.addUlt(1.5); this.score += 5; }
    for (const L of this.links()) { if (ctx.hit.has(L.id)) continue; const p = segCross(x0, y0, x1, y1, L.ax, L.ay, L.bx, L.by); if (p) { ctx.hit.add(L.id); ctx.hits++; this.spark(p[0], p[1], 14, CREAM, 300); this.pop('snap', p[0], p[1] - 24, 0.7, CREAM); this.audio.sfx('crit'); this.stop(0.06); this.shake(5); L.cut(p[0], p[1], dx, dy); } }
  }
  links() { const out = []; for (const e of this.enemies) if (e.link) { const l = e.link(); l && out.push(l); } if (this.boss && this.boss.links) out.push(...this.boss.links()); return out; }
  popBullet(b) { b.dead = true; this.spark(b.x, b.y, 5, 0xffb070, 170); this.scraps(b.x, b.y, 2, [0xffd9a0, 0xff7a4a], 90); }

  /* ---------- cutting ---------- */
  get lineTol() { return 0.52 + 0.2 * this.c('crease'); }
  /** some bodies only yield one way, whatever cuts them: cardboard along its dotted line, an open umbrella anywhere but its face */
  oneWay(e) { return !!(e.armor || e.def.shut); }
  refuses(e, dx, dy) { return !!((e.armor && lineDiff(atan2(dy, dx), e.line) >= this.lineTol) || (e.def.shut && e.def.shut(e, dx, dy))); }
  /** how close the 燕返 path must come; a one-way body has to be cut as squarely as with a plain slash */
  ultR(e) { return e.r + (this.oneWay(e) ? Math.min(24, this.width) : 24); }
  /** the ways a drawn path P runs through a creature, one per pass: from where it enters to the farthest point it reaches inside */
  passes(P, e) {
    const R = this.ultR(e), out = []; let q = null; const end = () => { if (q && q.d > e.r * 0.5) out.push([q.x / q.d, q.y / q.d]); q = null; };
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, ay] = P[i], dx = P[i + 1][0] - ax, dy = P[i + 1][1] - ay, fx = ax - e.x, fy = ay - e.y, a = dx * dx + dy * dy, b = fx * dx + fy * dy, s = Math.sqrt(Math.max(0, b * b - a * (fx * fx + fy * fy - R * R)));
      const t0 = Math.max(0, (-b - s) / a), t1 = Math.min(1, (-b + s) / a); if (!(t0 < t1)) { end(); continue; }
      if (t0 > 0) end(); q ??= { ox: ax + dx * t0, oy: ay + dy * t0, d: 0 }; const x = ax + dx * t1 - q.ox, y = ay + dy * t1 - q.oy, d = hyp(x, y); if (d > q.d) Object.assign(q, { x, y, d }); if (t1 < 1) end();
    }
    end(); return out;
  }
  cut(e, dx, dy, ctx) {
    if (e.dead || e.air || e.sp < 0.4) return; const h = this.hero, def = DEFS[e.type]; let dmg = ctx.dmg || 1; const dir = atan2(dy, dx); if (ctx.focus) dmg += 1 + this.c('calm'); // a 凝神 cut always bites deeper
    // one 見切 per attack: the same wind-up can only be read once, so a creature held still by 凍墨 cannot be farmed
    const perfect = !ctx.echo && !ctx.ult && e.pf !== e.atk && ((e.st === 'wind' && e.wl < (h.id === 'owl' ? 0.55 : 0.3)) || e.st === 'leap' || e.st === 'charge'); let crit = false;
    if (e.line !== null && e.line !== undefined && !ctx.ult) { if (lineDiff(dir, e.line) < this.lineTol) { crit = true; dmg += 2 + 2 * this.c('crease'); } else if (e.armor && !ctx.echo) { return this.block(e, dx, dy); } else if (e.armor) return; }
    if (!ctx.ult && def.onCut) { const r = def.onCut(e, this, dx, dy, ctx, perfect); if (r === 'block') return ctx.echo ? undefined : this.block(e, dx, dy); if (r === 'back') { crit = true; dmg += 2; this.pop('back', e.x, e.y - 38, 0.62, GOLD); } if (r === 'skip') return; }
    if (e.guard && (!ctx.ult || e.boss)) return ctx.echo || ctx.ult ? undefined : this.block(e, dx, dy); if (this.revengeT > 0) dmg *= 2; if (perfect) dmg += h.id === 'owl' ? 3 : 1;
    if (e.ward > 0) { e.ward--; e.flash = 1; e.recoil = 1; ctx.hits++; this.audio.sfx('block'); this.spark(e.x, e.y, 14, 0xbfe9ff, 280, dx, dy); this.scraps(e.x, e.y, 6, [0xf7f0e2, 0xbfe9ff], 200, dx, dy); if (!ctx.ult && !perfect) return 'hit'; }
    if (e.boss && this.boss) { const q = { dmg, crit, perfect, ctx, dx, dy }, r = this.boss.gate(e, q); if (r === 'block') return ctx.echo || ctx.ult ? undefined : this.block(e, dx, dy); if (r === 'slip') return this.slip(e, dx, dy, ctx); if (r) return; dmg = q.dmg; crit = q.crit; }
    if (perfect) { e.pf = e.atk; this.perfects++; this.addUlt(9); this.score += 30; this.pop('perfect', e.x, e.y - 44, 0.78, 0xffffff); this.audio.sfx('perfect'); this.slow(0.32, 0.3); this.gfx.post.shocks.push({ x: e.x, y: e.y, r: 10, s: 0.02, v: 900 }); this.gfx.post.ab = 0.012; if (this.c('frost')) { this.frostT = 0.6 + 0.5 * this.c('frost'); } if (this.phase === 'tut') this.tutEvt('perfect'); }
    ctx.hits++; e.hp -= dmg; e.flash = 1; e.lastCut = [dx, dy]; e.recoil = 1; e.kx = dx * 90; e.ky = dy * 90; this.addUlt(e.boss ? 2.6 : 1.2);
    if (crit && !perfect) { this.pop('sever', e.x, e.y - 40, 0.66, GOLD); this.audio.sfx('crit'); }
    if (e.hp <= 0 && !(e.boss && this.boss && this.boss.spare(e, dx, dy))) { this.kill(e, dx, dy, { crit, perfect, ctx }); ctx.kills++; }
    else { this.audio.sfx(crit ? 'crit' : 'hit'); this.stop(e.boss ? 0.045 : 0.035); this.shake(crit ? 7 : 3.5, dx, dy); this.scraps(e.x, e.y, e.boss ? 9 : 5, e.cols, 210, dx, dy); this.spark(e.x, e.y, 6, GOLD, 260, dx, dy); const s = this.slash(e.x - dx * e.r * 1.5, e.y - dy * e.r * 1.5, e.x + dx * e.r * 1.5, e.y + dy * e.r * 1.5, 13, 0xffffff, 0.22); s.live = false; this.score += 4 * dmg; e.boss && this.boss && this.boss.onHit(e, { dmg, crit, perfect, ctx }); if (e.type === 'box' || e.elite === 'ply') this.shed(e, dx, dy); }
    if (this.demo) this.gfx.post.ab *= 0.3; return crit ? 'crit' : 'hit';
  }
  slip(e, dx, dy, ctx) { if (!ctx.echo) ctx.hits++; if (this.time - (e.slipT || 0) < 0.12) return; e.slipT = this.time; e.recoil = 0.4; this.audio.sfx('slip'); this.pop('slip', e.x, e.y - e.r - 6, 0.55, 0xbcd0e8); this.spark(e.x, e.y, 5, 0xbfd0ff, 200, dx, dy); }
  block(e, dx, dy) { this.audio.sfx('block'); this.pop('block', e.x, e.y - 34, 0.6, 0xc9d3ff); this.stop(0.05); this.shake(6, -dx, -dy); this.spark(e.x - dx * e.r, e.y - dy * e.r, 12, 0xbfd0ff, 280, -dx, -dy); e.recoil = 0.6; this.vib(14); if (this.phase === 'tut') this.tutEvt('block'); return 'block'; }
  drawEntity(p, e) { const a = ART[e.art || e.type], s = (e.scale || 1) * (e.z ? 1 + e.z * 0.0016 : 1), u = e.sp < 1 ? backOut(clamp(e.sp, 0, 1)) : 1, q = 1 + 0.16 * (e.recoil || 0) * sin(this.time * 60); p.reset(e.x, e.y - (e.z || 0) * 0.5, e.rot + (1 - u) * 2.4, s * u * q, s * (e.sp < 1 ? Math.max(0.06, u * clamp(e.sp * 1.6 - 0.4, 0, 1)) : 1) / q); if (e.sp < 0.35) ART.scrap(p, e); else a(p, e); }
  polysOf(e) { this.drawEntity(this.pen2, e); return this.pen2.collect(); }
  shed(e, dx, dy) { const ps = this.polysOf(e).slice(0, 6); this.addDebris(ps, dy * 160, -dx * 160, 0.7, e); }
  addDebris(polys, vx, vy, pow, o = {}) { if (!polys.length) return; let cx = 0, cy = 0, n = 0; for (const q of polys) for (let i = 0; i < q.p.length; i += 2) { cx += q.p[i]; cy += q.p[i + 1]; n++; } cx /= n; cy /= n; for (const q of polys) for (let i = 0; i < q.p.length; i += 2) { q.p[i] -= cx; q.p[i + 1] -= cy; } if (this.debris.length > 64) this.debris.splice(0, this.debris.length - 64); this.debris.push({ polys, x: cx, y: cy, vx, vy, rot: 0, vr: rand(-7, 7) * pow, ax: rand(TAU), fl: 0, vf: rand(5, 11) * pow * (Math.random() < 0.5 ? -1 : 1), z: o.z || 4, vz: rand(90, 190) * pow, t: 0, life: rand(5, 8), burn: !!o.burn, rest: false, big: !!o.boss, edge: o.edge }); }
  sever(e, dx, dy, extra) { // the real thing: clip every facet by the line you drew
    const ps = this.polysOf(e), ox = e.x + rand(-4, 4), oy = e.y - (e.z || 0) * 0.5 + rand(-4, 4); let sets = split(ps, ox, oy, dx, dy).map((s, i) => [s, i ? 1 : -1]); const o = { z: e.z, burn: this.c('ember') > 0, boss: e.boss, edge: 1 };
    const push = e.boss ? 150 : rand(95, 150); for (const [s, k] of sets) { const nx = -dy * -k, ny = dx * -k; if (extra) { for (const [q, m] of split(s, ox + dx * rand(-6, 6), oy + dy * rand(-6, 6), -dy + dx * 0.35, dx + dy * 0.35).map((q, i) => [q, i ? 1 : -1])) this.addDebris(q, nx * push + dx * m * -130 + dx * 60, ny * push + dy * m * -130 + dy * 60, 1.25, o); } else this.addDebris(s, nx * push + dx * 110, ny * push + dy * 110, 1, o); }
  }
  kill(e, dx, dy, { crit, perfect, ctx = {}, quiet } = {}) {
    if (e.dead) return; e.dead = true; this.release(e); if (e.zone) e.zone.dead = true; if (e.zones) e.zones.forEach((z) => (z.dead = true)); this.sever(e, dx, dy, crit || perfect || ctx.ult); this.scraps(e.x, e.y, e.boss ? 26 : 11, e.cols, 260, dx, dy); this.spark(e.x, e.y, crit || perfect ? 16 : 8, GOLD, 330, dx, dy);
    const L = e.r * 2.6; const s = this.slash(e.x - dx * L, e.y - dy * L, e.x + dx * L, e.y + dy * L, crit ? 22 : 15, 0xffffff, 0.26); s.live = false; this.glowAt(e.x, e.y, 110, GOLD, 0.2); if (e.def.onDie) e.def.onDie(e, this, dx, dy);
    if (e.boss) { this.boss && this.boss.onPart(e, dx, dy); return; }
    this.note(e.type); this.combo++; this.comboT = 2.7 + (this.demo ? 5 : 0); this.maxCombo = Math.max(this.maxCombo, this.combo); this.kills++; this.wKills++; const mul = 1 + Math.min(4, this.combo * 0.08); this.score += Math.round(e.def.score * mul * (e.elite ? 2 : 1) * (perfect ? 2 : 1)); this.addUlt(3.2 + (perfect ? 3 : 0)); this.audio.sfx('kill', this.combo); this.stop(perfect ? 0.1 : crit ? 0.085 : 0.042); this.shake(crit || perfect ? 8 : 4.5, dx, dy); this.punchZ = Math.max(this.punchZ, crit || perfect ? 0.045 : 0.018); this.vib(crit || perfect ? 26 : 12); if (!this.demo) this.ui.combo(this.combo);
    if (!this.demo && this.mode !== 'tut') { let n = (e.elite === 'gold' ? 6 : 0) + (Math.random() < 0.55 ? 1 : 0) + (e.def.score > 20 ? 1 : 0); while (n--) this.dropLight(e.x, e.y); if (this.hero.hp < this.hero.maxHp && Math.random() < (this.hero.hp === 1 ? 0.045 : 0.014)) this.dropLight(e.x, e.y, 'heart'); }
    const h = this.hero; if (h.id === 'bat' && !this.demo && ++h.bite >= 22) { h.bite = 0; this.heal(1); }
    const em = this.c('ember'); if (em && !ctx.burnt) { const R = 44 + em * 16; this.timers.push({ t: 0.16, f: () => { this.glowAt(e.x, e.y, R * 2.4, 0xff8a3a, 0.4); this.spark(e.x, e.y, 14, 0xff9a4a, 240); for (const q of [...this.enemies]) if (q !== e && !q.air && hyp(q.x - e.x, q.y - e.y) < R + q.r) { const a = atan2(q.y - e.y, q.x - e.x); this.cut(q, cos(a), sin(a), { echo: true, burnt: true, hit: new Set(), dmg: 1, kills: 0, hits: 0 }); } } }); }
    const st = this.c('star'); if (st && Math.random() < 0.05 + 0.25 * st && !ctx.star) { let t = null, bd = 1e9; for (const q of this.enemies) if (!q.dead && !q.air) { const d = hyp(q.x - e.x, q.y - e.y); if (d < bd) { bd = d; t = q; } } if (t) this.bullets.push({ mine: 'star', x: e.x, y: e.y, vx: dx * 260, vy: dy * 260, r: 11, t: 0, life: 1.6, target: t, hit: new Set([e]) }); }
    if (!quiet && this.phase === 'wave' && !this.queue.length && !this.enemies.some((q) => !q.dead)) { this.slow(0.55, 0.22); this.punchZ = 0.09; this.gfx.post.shocks.push({ x: e.x, y: e.y, r: 10, s: 0.028, v: 800 }); }
    if (this.phase === 'tut') this.tutEvt('kill', e);
  }
  heal(n) { const h = this.hero; h.hp = Math.min(h.maxHp, h.hp + n); this.pop('heal', h.x, h.y - 44, 0.6, 0xffc2b0); this.audio.sfx('heal'); this.ui.hearts(true); }
  addUlt(n) { if (this.demo || this.ultS) return; const was = this.ult; this.ult = Math.min(100, this.ult + n * 0.62 * this.hero.def.ult * (1 + 0.12 * (this.save.shop.ult || 0) + 0.35 * this.c('return'))); if (was < 100 && this.ult >= 100) { this.audio.sfx('ultready'); if (this.phase === 'tut') this.tutEvt('ultfull'); } }
  bossDown(x, y, dx, dy) {
    const b = this.boss; this.boss = null; this.note(this.bossDef.boss); this.phase = 'won'; this.phT = 0; this.slow(1.5, 0.12); this.stop(0.16); this.shake(20); this.audio.sfx('bossdie'); this.audio.stop(1.4); this.vib([40, 60, 120]); this.splitFx = { x: this.W / 2 + (x - this.W / 2) * 0.6, y: lerp(this.H / 2, y, 0.7), nx: -dy, ny: dx, t: 0 }; this.gfx.post.flash = [1, 0.96, 0.85, 0.75]; this.score += 1000 + 400 * (this.chapter || 1); this.dark = 0; for (const e of [...this.enemies]) this.kill(e, rand(-1, 1), 0.6, { quiet: true, ctx: { star: true, burnt: true } }); this.calmBullets(); for (let i = 0; i < 26; i++) this.dropLight(x + rand(-50, 50), y + rand(-50, 50)); this.scraps(x, y, 60, [0xfff1cf, GOLD, 0xe0452f, 0x3f5cb4], 420); this.ui.bossBar(null, true); this.wind.x = this.wind.y = 0; if (b && b.end) b.end(); if (this.mode === 'endless') this.snap(this.wave + 1, true);
  }
  calmBullets() { for (const b of this.bullets) if (!b.mine) this.popBullet(b); this.zones.forEach((z) => (z.dead = true)); this.rings.length = 0; }
  dropLight(x, y, kind = 'light') { const a = rand(TAU), v = rand(60, 190); this.lights.push({ x, y, vx: cos(a) * v, vy: sin(a) * v, t: rand(-0.15, 0.1), kind }); }

  /* ---------- hero damage ---------- */
  hurt(x, y) {
    const h = this.hero; if (h.dead || h.inv > 0 || h.dash || this.ultS || this.phase === 'won' || this.phase === 'done' || this.demo || this.state !== 'play') return false; const a = atan2(h.y - y, h.x - x); h.vx = cos(a) * 260; h.vy = sin(a) * 260; this.focus = null;
    if (h.shield) { h.shield = 0; h.shT = 0; h.inv = 1; this.audio.sfx('block'); this.spark(h.x, h.y, 20, 0xbfe9ff, 300); this.shake(6); return true; }
    if (this.mode !== 'tut') h.hp--; this.taken++; h.inv = 1.5; this.combo = 0; this.comboT = 0; this.ui.combo(0); this.hurtFx = 1; this.stop(0.11); this.slow(0.3, 0.35); this.shake(15); this.gfx.post.ab = 0.03; this.audio.sfx('hurt'); this.vib(90); this.scraps(h.x, h.y, 16, [0xf6ead0, 0x3f5cb4, 0xe0452f], 260); this.ui.hearts();
    if (this.c('revenge')) { this.revengeT = 3; this.calmBullets(); this.whirl(h.x, h.y, 140); this.gfx.post.shocks.push({ x: h.x, y: h.y, r: 10, s: 0.03, v: 800 }); }
    if (h.hp <= 0) { if (this.save.shop.revive && !this.revived) { this.revived = true; h.hp = 2; h.inv = 3; this.calmBullets(); this.whirl(h.x, h.y, 210); this.gfx.post.flash = [1, 0.9, 0.7, 0.6]; this.gfx.post.shocks.push({ x: h.x, y: h.y, r: 10, s: 0.05, v: 900 }); this.audio.sfx('heal'); this.ui.banner('重摺', '紙有摺痕，仍能飛'); this.ui.hearts(true); } else this.die(a); } this.saveRun(); return true;
  }
  die(a) { const h = this.hero; h.dead = true; h.dash = null; this.cancelInput(); this.slow(1.6, 0.16); this.shake(18); HERO_ART[h.id](this.pen2.reset(h.x, h.y, h.rot, 1.05), 0, { flap: 0, open: 0.8 }); for (const [s, k] of split(this.pen2.collect(), h.x, h.y, cos(a), sin(a)).map((s, i) => [s, i ? 1 : -1])) this.addDebris(s, -sin(a) * -k * 60, cos(a) * -k * 60, 0.6, { edge: 1 }); this.audio.stop(1); this.audio.sfx('bossdie'); this.audio.dip(0, 2); this.timers.push({ t: 0.75, f: () => this.finish(false) }); }

  /* ---------- fx helpers ---------- */
  stop(t) { if (!this.demo) this.hs = Math.max(this.hs, t); }
  slow(t, k) { if (this.demo) return; this.slowT = Math.max(this.slowT, t); this.slowK = k; }
  shake(m, dx = 0, dy = 0) { if (this.demo || !this.save.set.shake) return; this.shk = Math.min(22, Math.max(this.shk, m)); this.sx += dx * m * 0.9; this.sy += dy * m * 0.9; }
  vib(p) { if (this.save.set.vib && !this.demo && !this.auto && navigator.vibrate) try { navigator.vibrate(p); } catch { /* unsupported */ } }
  part() { const p = this.parts[this.pi]; this.pi = (this.pi + 1) % this.parts.length; p.on = true; p.t = 0; return p; }
  scraps(x, y, n, cols, v, dx = 0, dy = 0) { for (let i = 0; i < n; i++) { const p = this.part(), a = rand(TAU), s = rand(0.25, 1) * v; p.k = 0; p.x = x + rand(-8, 8); p.y = y + rand(-8, 8); p.vx = cos(a) * s + dx * v * 0.7; p.vy = sin(a) * s + dy * v * 0.7; p.life = rand(0.6, 1.5); p.s = rand(2.5, 6.5); p.c = pick(cols); p.r = rand(TAU); p.vr = rand(-12, 12); p.f = rand(TAU); p.vf = rand(8, 20); } }
  spark(x, y, n, c, v, dx = 0, dy = 0) { for (let i = 0; i < n; i++) { const p = this.part(), a = rand(TAU), s = rand(0.3, 1.2) * v; p.k = 1; p.x = x; p.y = y; p.vx = cos(a) * s + dx * v; p.vy = sin(a) * s + dy * v; p.life = rand(0.16, 0.42); p.s = rand(1.5, 3.4); p.c = c; } }
  puff(x, y, n, c, a = 0.5) { for (let i = 0; i < n; i++) { const p = this.part(), q = rand(TAU), s = rand(10, 50); p.k = 2; p.x = x; p.y = y; p.vx = cos(q) * s; p.vy = sin(q) * s; p.life = rand(0.35, 0.7); p.s = rand(20, 38); p.c = c; p.a = a; p.r = q; } }
  glowAt(x, y, s, c, life) { const p = this.part(); p.k = 3; p.x = x; p.y = y; p.vx = p.vy = 0; p.life = life; p.s = s; p.c = c; }
  pop(w, x, y, s, c) { if (!this.demo) this.pops.push({ w, x: clamp(x, 60, this.W - 60), y: Math.max(y, 50), s, c, t: 0 }); }
  popNum(n, x, y, s, c) { if (!this.demo) this.pops.push({ n: String(n), x: Math.min(x, this.W - 20), y: Math.max(y, 50), s, c, t: 0 }); }
  /** telegraphed danger area. kind circle|line; fn runs when it fires */
  zone(o) { const z = Object.assign({ t: 0, dur: 0.8, hold: 0, hitR: 1 }, o); this.zones.push(z); this.audio.sfx('warn'); return z; }
  inZone(z, x, y, pad = 0) { return z.kind === 'circle' ? hyp(x - z.x, y - z.y) < z.r + pad : segDist(x, y, z.x, z.y, z.x + cos(z.a) * z.len, z.y + sin(z.a) * z.len) < z.w / 2 + pad; }
  shoot(x, y, a, v, o = {}) { if (this.bullets.length > 150) return; this.bullets.push(Object.assign({ x, y, vx: cos(a) * v * this.spd, vy: sin(a) * v * this.spd, r: 8, t: 0, life: 7, c: 0xff6a3a }, o)); }
  explode(x, y, R, src) { this.audio.sfx('boom'); this.shake(12); this.stop(0.05); this.glowAt(x, y, R * 4, 0xff8a3a, 0.45); this.gfx.post.shocks.push({ x, y, r: 8, s: 0.028, v: 620 }); this.puff(x, y, 9, 0x4a2f6b, 0.7); this.scraps(x, y, 16, [0x5b3f92, 0x3b2a63, 0xffb15a], 330); this.spark(x, y, 18, 0xffa24a, 420); for (const e of [...this.enemies]) if (e !== src && !e.air && hyp(e.x - x, e.y - y) < R + e.r * 0.6) { const a = atan2(e.y - y, e.x - x); this.cut(e, cos(a), sin(a), { echo: true, dmg: 2, hit: new Set(), kills: 0, hits: 0 }); } if (hyp(this.hero.x - x, this.hero.y - y) < R + 4) this.hurt(x, y); }

  /* ---------- update ---------- */
  update(raw) {
    raw = Math.min(raw, 0.05); this.time += raw; if (this.state === 'play' && (this.svT += raw) > 5) this.saveRun(); const live = this.state === 'play' || this.state === 'title' || this.state === 'end'; if (!live) { this.camUpdate(raw); return; }
    let k = 1; if (this.hs > 0) { this.hs -= raw; k = 0; } else { if (this.slowT > 0) { this.slowT -= raw; k = this.slowK; } if (this.focus) k *= 0.2; } if (this.ultS) k = this.ultS.ph === 'draw' ? 0.03 : 0.06; const dt = raw * k; this.k = k;
    if (this.state === 'play' && this.phase !== 'done') this.runT += dt; const h = this.hero; const hdt = this.hs > 0 ? 0 : raw * (this.slowT > 0 && !h.dash ? Math.max(this.slowK, 0.5) : this.focus ? 0.4 : 1);
    if (this.demo) botThink(this, raw, true); else if (this.auto && this.state === 'play') botThink(this, raw, false);
    this.reveal = this.focus ? 1.2 : Math.max(0, this.reveal - raw); this.updateHero(hdt, raw); if (this.ultS) this.updateUlt(raw);
    if (dt > 0) {
      if (this.frostT > 0) this.frostT -= dt; if (this.revengeT > 0) this.revengeT -= dt; const edt = this.frostT > 0 ? dt * 0.04 : dt; for (const e of this.enemies) this.updateEnemy(e, edt, dt); this.separate(edt);
      for (const z of this.zones) { z.t += edt; if (z.follow && z.t < z.dur - (z.lock ?? 0.3)) z.follow(z, edt); if (z.t >= z.dur && !z.fired) { z.fired = true; z.fn && z.fn(z); if (z.hurt !== false && this.inZone(z, h.x, h.y, 5)) this.hurt(z.x, z.y); if (!z.hold) z.dead = true; else z.end = z.t + z.hold; } if (z.fired && z.hold) { if (z.hurt !== false && this.inZone(z, h.x, h.y, 5)) this.hurt(z.x, z.y); if (z.t > z.end) z.dead = true; } }
      this.updateBullets(dt, edt); for (const r of this.rings) { r.r += r.v * edt; if (r.r > r.max) r.dead = true; if (Math.abs(hyp(h.x - r.x, h.y - r.y) - r.r) < 11 && this.hurt(r.x, r.y)) r.dead = true; }
      this.updateLights(dt); if (this.comboT > 0 && this.phase !== 'boss' && this.state === 'play') { this.comboT -= dt * (this.enemies.length ? 1 : 0.3); if (this.comboT <= 0) { this.combo = 0; this.ui.combo(0); } }
      if (this.C.wind && this.phase === 'wave') { const a = this.time * 0.23; this.wind.x = cos(a) * 26 * Math.max(0, sin(this.time * 0.7)); this.wind.y = sin(a) * 16; } else if (this.phase !== 'boss') this.wind.x = this.wind.y = 0; this.updateFlow(dt, raw, edt);
    }
    for (const t of [...this.timers]) { t.t -= dt; if (t.t <= 0) { this.timers.splice(this.timers.indexOf(t), 1); t.f(); } }
    this.updateFx(raw, Math.max(dt, raw * 0.12)); const alive = (o) => !o.dead; this.enemies = this.enemies.filter(alive); this.zones = this.zones.filter(alive); this.rings = this.rings.filter(alive); this.bullets = this.bullets.filter(alive);
    this.audio.level = this.phase === 'boss' ? 3 : this.combo >= 14 ? 3 : this.combo >= 5 ? 2 : 1; this.camUpdate(raw);
  }
  updateHero(dt, raw) {
    const h = this.hero; h.flap += raw * (h.dash ? 0 : this.focus ? 5 : 11); if (h.dead) return; h.inv = Math.max(0, h.inv - dt); h.cool -= dt; h.open = damp(h.open, this.focus ? 1 : 0.35, 9, raw);
    if (h.dash) this.updateDash(dt); else if (!this.ultS) { h.vx *= Math.exp(-7 * dt); h.vy *= Math.exp(-7 * dt); h.x += (h.vx + this.wind.x * 1.3) * dt; h.y += (h.vy + this.wind.y * 1.3) * dt; if (this.focus && this.focus.len > 10) h.rot += angDiff(atan2(this.focus.dy, this.focus.dx), h.rot) * Math.min(1, raw * 18); }
    h.x = clamp(h.x, this.b.l, this.b.r); h.y = clamp(h.y, this.b.t, this.b.b); const fm = h.def.focus * (1 + 0.2 * (this.save.shop.focus || 0)) * (1 + 0.35 * this.c('calm')); if (this.focus) { h.focusG -= raw / (1.9 * fm); if (h.focusG <= 0) { h.focusG = 0; this.focusOut = true; this.focusEnd(true); } } else h.focusG = Math.min(1, h.focusG + dt * 0.3);
    if (this.buf) { this.buf.t -= raw; if (!h.dash && h.cool <= 0 && !this.ultS) { const b = this.buf; this.buf = null; this.dashTo(b.dx, b.dy, b.len, b.o); } else if (this.buf.t <= 0) this.buf = null; }
    if (this.c('shield') && !h.shield) { h.shT += dt; if (h.shT > (this.c('shield') > 1 ? 10 : 16)) { h.shield = 1; h.shT = 0; this.audio.sfx('card'); } }
  }
  updateUlt(raw) {
    const u = this.ultS, h = this.hero; if (u.ph === 'draw') { u.t -= raw; if (u.t <= 0) this.ultGo(); return; }
    if (u.ph === 'run') { let step = u.speed * raw; while (step > 0 && u.i < u.pts.length - 1) { const [ax, ay] = [h.x, h.y], [bx, by] = u.pts[u.i + 1], d = hyp(bx - ax, by - ay) || 0.001, s = Math.min(d, step), dx = (bx - ax) / d, dy = (by - ay) / d; h.x += dx * s; h.y += dy * s; h.rot = atan2(dy, dx); u.d += s; this.sweep(ax, ay, h.x, h.y, dx, dy, 24, { hit: new Set(), doom: u.doom, at: u.d, hits: 0 }); step -= s; if (s >= d - 0.001) u.i++; } if (u.i >= u.pts.length - 1) { u.ph = 'hold'; u.t = 0.34; h.open = 1; } return; }
    if (u.ph === 'hold') { u.t -= raw; h.open = 1; if (u.t <= 0) { this.ultS = null; h.inv = 0.9; h.dash = null; this.audio.sfx('ultcut'); this.shake(16); this.stop(0.09); this.gfx.post.flash = [1, 0.97, 0.88, 0.6]; this.gfx.post.ab = 0.02; this.vib([30, 30, 60]); let n = 0, left = ULT_BOSS_CUTS; const cut = (e, pass, way) => { if (e.dead || e.air) return; const a = rand(TAU), [dx, dy] = way || [cos(a), sin(a)]; this.cut(e, dx, dy, { ult: true, pass, dmg: e.boss ? 4 : 6, hit: new Set(), kills: 0, hits: 0 }); }; const all = [...u.doom].filter(([e]) => !e.dead && !e.air); for (const [e] of all) if (!e.boss) {
        if (!this.oneWay(e)) { cut(e); n++; continue; } const ways = this.passes(u.pts, e), way = ways.find(([x, y]) => !this.refuses(e, x, y)); if (way) { cut(e, 0, way); n++; } else if (ways.length) this.block(e, ...ways[0]);
      }
      // however often the path crosses a boss, and however many parts it has, only the first few cuts count
      const body = all.filter(([e]) => e.boss && !e.guard); for (let r = 0; r < ULT_BOSS_CUTS; r++) for (const [e, q] of body) if (left > 0 && q.n > r) { const i = ULT_BOSS_CUTS - left--; n++; if (i) this.timers.push({ t: i * 0.08, f: () => cut(e, i) }); else cut(e, i); } if (!body.length && all.some(([e]) => e.boss)) { const e = all.find(([q]) => q.boss)[0]; this.pop('block', e.x, e.y - e.r, 0.8, 0xc9d3ff); this.audio.sfx('block'); } if (n > 1) this.popNum(n, this.W / 2, this.H * 0.4, 2.2, GOLD); if (this.phase === 'tut') this.tutEvt('ult'); } }
  }
  updateEnemy(e, dt, wdt) {
    if (e.dead) return; e.t += dt; e.flash = Math.max(0, e.flash - wdt * 7); e.recoil = Math.max(0, e.recoil - wdt * 6); if (e.sp < 1) { e.sp += wdt / 0.55; return; } if (e.kx) { e.x += e.kx * dt; e.y += e.ky * dt; e.kx *= Math.exp(-9 * dt); e.ky *= Math.exp(-9 * dt); }
    if (e.st === 'wind') { e.tw += dt * (e.haste || 1); e.wind = clamp(e.tw / e.wd, 0, 1); e.wl = e.wd - e.tw; } else e.wind = Math.max(0, e.wind - dt * 5); if (!e.boss) { e.x += this.wind.x * dt * 0.6; e.y += this.wind.y * dt * 0.6; } e.def.upd && e.def.upd(e, this, dt * (e.haste || 1)); if (!e.free) { e.x = clamp(e.x, this.b.l, this.b.r); e.y = clamp(e.y, this.b.t, this.b.b); }
  }
  separate(dt) { const E = this.enemies; for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const a = E[i], b = E[j]; if (a.boss || b.boss || a.st === 'leap' || b.st === 'leap' || a.st === 'charge' || b.st === 'charge') continue; const dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy) || 1, m = a.r + b.r; if (d < m) { const f = (m - d) * 4 * dt / d; a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f; } } }
  updateBullets(dt, edt) {
    const h = this.hero, m = 30; for (const b of this.bullets) { const d = b.mine ? dt : edt; b.t += d; if (b.t > b.life) { b.dead = true; continue; } if (b.mine === 'star') { const t = b.target; if (t && !t.dead) { const a = atan2(t.y - b.y, t.x - b.x), s = 300 + b.t * 700; b.vx = damp(b.vx, cos(a) * s, 9, d); b.vy = damp(b.vy, sin(a) * s, 9, d); } else if (this.enemies.length) b.target = pick(this.enemies); } if (b.turn) { const a = atan2(b.vy, b.vx) + b.turn * d, s = hyp(b.vx, b.vy); b.vx = cos(a) * s; b.vy = sin(a) * s; } if (b.hold > 0) { b.hold -= d; b.t = 0; const e = b.from, a = atan2(h.y - b.y, h.x - b.x), s = hyp(b.vx, b.vy); if (!e || e.dead) { b.dead = true; continue; } b.vx = cos(a) * s; b.vy = sin(a) * s; b.x = e.x + cos(a) * (e.r + 22); b.y = e.y - (e.z || 0) * 0.5 + sin(a) * (e.r + 22); if (b.hold <= 0) this.audio.sfx('dash'); continue; }
      if (b.mine === 'refl') { const e = b.target; if (!e || e.dead || !this.boss) { b.dead = true; continue; } const ty = e.y - (e.z || 0) * 0.5, a = atan2(ty - b.y, e.x - b.x); b.vx = cos(a) * 1050; b.vy = sin(a) * 1050; b.x += b.vx * d; b.y += b.vy * d; if (hyp(e.x - b.x, ty - b.y) < e.r + 14) { b.dead = true; this.boss.onReturn(e, cos(a), sin(a)); } continue; }
      b.x += b.vx * d; b.y += b.vy * d;
      if (b.mine) { const l = hyp(b.vx, b.vy) || 1; for (const e of this.enemies) if (!b.hit.has(e) && !e.dead && !e.air && hyp(e.x - b.x, e.y - b.y) < e.r + b.r) { b.hit.add(e); this.cut(e, b.vx / l, b.vy / l, { echo: true, star: true, hit: b.hit, dmg: 1, kills: 0, hits: 0 }); if (b.mine === 'star') { b.dead = true; break; } } }
      else { if (b.x < -m || b.y < -m || b.x > this.W + m || b.y > this.H + m) b.dead = true; else if (hyp(b.x - h.x, b.y - h.y) < b.r + 9 && this.hurt(b.x - b.vx, b.y - b.vy)) b.dead = true; } }
  }
  updateLights(dt) { const h = this.hero; for (const l of this.lights) { l.t += dt; const d = hyp(h.x - l.x, h.y - l.y) || 1; if (l.t > 0.45 && !h.dead) { const s = 260 + (l.t - 0.45) * 900; l.vx = damp(l.vx, (h.x - l.x) / d * s, 9, dt); l.vy = damp(l.vy, (h.y - l.y) / d * s, 9, dt); } else { l.vx *= Math.exp(-3 * dt); l.vy *= Math.exp(-3 * dt); } l.x += l.vx * dt; l.y += l.vy * dt; if (d < 24 && l.t > 0.3) { l.dead = true; if (l.kind === 'heart') this.heal(1); else { this.earned += this.D.light * (1 + 0.12 * (this.save.shop.luck || 0) + 0.4 * this.c('greed')); this.audio.sfx('coin', this.kills); this.spark(l.x, l.y, 2, GOLD, 90); } } } this.lights = this.lights.filter((l) => !l.dead); }
  updateFx(raw, dt) {
    for (const p of this.parts) { if (!p.on) continue; const d = p.k === 3 ? raw : dt; p.t += d; if (p.t > p.life) { p.on = false; continue; } p.x += p.vx * d; p.y += p.vy * d; const f = Math.exp(-(p.k === 1 ? 5 : 3.6) * d); p.vx *= f; p.vy *= f; if (p.k === 0) { p.r += p.vr * d; p.f += p.vf * d; p.vy += 26 * d; } }
    for (const d of this.debris) { d.t += dt; if (d.rest) continue; d.x += d.vx * dt; d.y += d.vy * dt; const f = Math.exp(-2.3 * dt); d.vx *= f; d.vy *= f; d.rot += d.vr * dt; d.vz -= 420 * dt; d.z += d.vz * dt; d.fl += d.vf * dt; if (d.z <= 0) { d.z = 0; if (d.vz < -60) { d.vz *= -0.28; d.vr *= 0.5; d.vf *= 0.45; } else { d.rest = true; d.fl = Math.round(d.fl / Math.PI) * Math.PI; } } } this.debris = this.debris.filter((d) => d.t < d.life);
    for (const s of this.slashes) if (!s.live) s.t += Math.max(dt, raw * 0.35); this.slashes = this.slashes.filter((s) => s.t < s.dur); for (const p of this.pops) p.t += raw; this.pops = this.pops.filter((p) => p.t < 0.85); const P = this.gfx.post; for (const s of P.shocks) { s.r += s.v * raw; s.s *= Math.exp(-3.4 * raw); } P.shocks = P.shocks.filter((s) => s.s > 0.0015 && s.r < 1600);
  }
  camUpdate(raw) {
    const P = this.gfx.post, c = this.gfx.cam, h = this.hero, th = THEMES[this.theme]; this.shk *= Math.exp(-9 * raw); this.sx *= Math.exp(-13 * raw); this.sy *= Math.exp(-13 * raw); this.punchZ *= Math.exp(-7 * raw); this.hurtFx *= Math.exp(-2.6 * raw); P.ab *= Math.exp(-6 * raw); P.flash[3] *= Math.exp(-5.5 * raw);
    this.cx = damp(this.cx || 0, (h.x - this.W / 2) * 0.05, 4, raw); this.cy = damp(this.cy || 0, (h.y - this.H / 2) * 0.04, 4, raw); c.x = this.cx + this.sx + rand(-1, 1) * this.shk; c.y = this.cy + this.sy + rand(-1, 1) * this.shk; c.rot = rand(-1, 1) * this.shk * 0.0009; const tz = this.focus ? 1.035 : this.ultS ? 0.985 : 1; this.zm = damp(this.zm || 1, tz, 10, raw); c.zoom = this.zm + this.punchZ;
    const mono = this.focus && this.boss && this.boss.w !== undefined ? 0.75 : this.focus || (this.ultS && this.ultS.ph !== 'hold') ? 0.35 : this.hero.dead ? 0.2 : this.frostT > 0 ? 0.55 : 1; P.sat = damp(P.sat, mono, 12, raw); this.dk = damp(this.dk || 0, this.dark, 2, raw); const dm = (this.focus ? 0.66 : this.ultS ? 0.5 : 1) * (1 - this.dk * 0.62) * (this.demo ? 0.8 : 1); this.dw = damp(this.dw || 0, this.dawn ? 1 : 0, 1.1, raw); P.amb = th.amb.map((a, i) => damp(P.amb[i], a * dm + this.dw * [0.75, 0.5, 0.2][i], 10, raw)); const low = h.hp === 1 && !h.dead && !this.demo ? 0.35 + 0.15 * sin(this.time * 5) : 0, r = Math.max(this.hurtFx, low); P.vig = [lerp(th.vig[0], 0.75, r), lerp(th.vig[1], 0.06, r), lerp(th.vig[2], 0.05, r), lerp(0.62, 0.95, r)];
    if (this.splitFx) { const s = this.splitFx; s.t += raw; const t = s.t, o = t < 0.16 ? easeOut(t / 0.16) : t < 1.15 ? 1 + (t - 0.16) * 0.25 : Math.max(0, 1.25 * (1 - easeIO((t - 1.15) / 0.4))); P.split = { x: s.x, y: s.y, nx: s.nx, ny: s.ny, slide: 0.045 * o, gap: 0.013 * o, edge: Math.min(1, o) }; if (t > 1.55) { this.splitFx = null; P.split = null; P.flash = [1, 0.95, 0.8, 0.35]; } } else P.split = null;
  }

  /* ---------- render ---------- */
  render() {
    const G = this.gfx, S = G.scene, E = G.glow, L = G.light, R = G.r, p = this.pen, h = this.hero, T = this.time; G.begin();
    for (const d of this.debris) if (d.rest) this.drawDebris(d, S, E);
    for (const s of this.slashes) if (!s.arc) { const k = s.t / s.dur; S.line(R.blade, s.x0, s.y0, s.x1, s.y1, 5 * (1 - k), 5 * (1 - k), 0x0a0618, 0.55 * (1 - k), 0.55 * (1 - k)); }
    for (const z of this.zones) this.drawZone(z, S, E, L);
    for (const r of this.rings) { const a = 1 - r.r / r.max; E.arc(R.beam, r.x, r.y, r.r, 26, 0, TAU, RED, 0.35 + a * 0.6, 1); E.arc(R.beam, r.x, r.y, r.r, 9, 0, TAU, 0xffe0b0, 0.4 + a * 0.6, 1); L.arc(R.beam, r.x, r.y, r.r, 80, 0, TAU, 0xff7a4a, 0.5 * a, 1); }
    if (this.boss && this.boss.under) this.boss.under(S, E, L);
    for (const e of this.enemies) this.drawEnemy(e, S, E, L);
    if (this.boss && this.boss.over) this.boss.over(S, E, L);
    this.drawHero(S, E, L);
    for (const d of this.debris) if (!d.rest) this.drawDebris(d, S, E);
    for (const q of this.parts) { if (!q.on) continue; const k = q.t / q.life; if (q.k === 0) { const w = q.s, hh = q.s * Math.abs(cos(q.f)) + 0.4; S.spr(R.white, q.x, q.y, w * 1.5, hh, q.r, mix(q.c, 0xffffff, 0.25 * (cos(q.f) > 0.6 ? 1 : 0)), Math.min(1, (1 - k) * 3)); } else if (q.k === 1) { const v = hyp(q.vx, q.vy), l = Math.max(6, v * 0.045); E.spr(R.beam, q.x, q.y, l, q.s * 2.2 * (1 - k), atan2(q.vy, q.vx), q.c, 1 - k * k, 1); } else if (q.k === 2) S.spr(R.puff, q.x, q.y, q.s * (1 + k * 1.8), q.s * (1 + k * 1.8), q.r, q.c, (1 - k) * q.a); else { const s = q.s * (0.6 + easeOut(k) * 0.6); E.spr(R.glow, q.x, q.y, s, s, 0, q.c, (1 - k) * 0.6, 1); L.spr(R.glow, q.x, q.y, s * 2.2, s * 2.2, 0, q.c, (1 - k) * 0.6, 1); } }
    for (const l of this.lights) { const f = 1 + 0.15 * sin(T * 14 + l.x); if (l.kind === 'heart') { E.spr(R.glow, l.x, l.y, 60 * f, 60 * f, 0, 0xff6a5a, 0.8, 1); p.reset(l.x, l.y, 0, 0.8 * f); p.quad(0xe0452f, 0.2, 0, 12, -13, -2, -7, -11, 0, -5); p.quad(0xe0452f, -0.1, 0, 12, 0, -5, 7, -11, 13, -2); p.emit(E, { sh: 0 }); } else { E.spr(R.glow, l.x, l.y, 40 * f, 40 * f, 0, 0xffa040, 0.6, 1); E.spr(R.flame, l.x, l.y - 2, 13, 17 * f, l.vx * 0.001, 0xffe0a0, 1); L.spr(R.glow, l.x, l.y, 130, 130, 0, 0xffb060, 0.4, 1); } }
    for (const b of this.bullets) this.drawBullet(b, S, E, L);
    for (const s of this.slashes) this.drawSlash(s, E, L);
    this.drawUltPath(E, L); this.ambient(E, L, T);
    for (const q of this.pops) { const k = q.t / 0.85, z = q.s * (q.t < 0.1 ? 1.7 - 0.7 * easeOut(q.t / 0.1) : 1), a = k > 0.6 ? (1 - k) / 0.4 : 1, y = q.y - easeOut(k) * 18; if (q.w) { const r = R[q.w]; E.spr(r, q.x, y, r.w * z, r.h * z, -0.06, q.c, a); } else { let X = q.x; for (const ch of q.n) { const r = R['n' + ch]; if (!r) continue; E.spr(r, X, y, r.w * z, r.h * z, 0, q.c, a); X += (r.w - 14) * z; } } }
    G.end();
  }
  ambient(E, L, T) { const R = this.gfx.r, W = this.W, H = this.H, k = this.theme; for (let i = 0; i < 18; i++) { const s = i * 97.13, q = (T * (0.025 + (i % 5) * 0.007) + s) % 1; let x = ((s * 7.7) % W), y; if (k === 'sky') { x = (q * (W + 120) - 60); y = ((s * 13.7) % H) + sin(T + i) * 20; E.line(R.beam, x - 40, y, x, y + 4, 1, 2, 0xfff0d0, 0, 0.35, 1); } else if (k === 'bamboo') { y = q * (H + 40) - 20; x += sin(T * 0.8 + i) * 34; E.spr(R.beam, x, y, 10, 5, T * 1.3 + i, 0xd8e08a, 0.5); } else { y = H - q * (H + 40) + 20; x += sin(T * 0.7 + i * 2) * 22; const a = sin(q * Math.PI) * 0.75; E.spr(R.glow, x, y, 13, 13, 0, k === 'pond' ? 0xbfeaff : 0xffb050, a, 1); } } if (k === 'alley' || k === 'palace') for (let i = 0; i < 6; i++) { const x = i % 2 ? W - 6 : 6, y = H * (0.14 + (i >> 1) * 0.35), f = 0.55 + 0.08 * sin(T * 3 + i * 2); L.spr(R.glow, x, y, 430, 430, 0, k === 'alley' ? 0xff9a48 : 0xff6a4a, f, 1); E.spr(R.glow, x, y, 90, 90, 0, 0xff9a40, 0.35, 1); } }
  drawEnemy(e, S, E, L) {
    if (e.hidden) return; const R = this.gfx.r, p = this.pen; this.drawEntity(p, e); const el = e.elite, wf = e.wind > 0 && e.st === 'wind' ? (sin(this.time * (18 + e.wind * 30)) > 0 ? 0.32 * e.wind : 0) : 0; p.emit(S, { sh: 7 + (e.z || 0) * 0.5, flash: Math.min(1, Math.max(e.flash, wf)) * (e.boss ? 0.5 : 1), fc: e.flash > wf ? 0xffffff : 0xffd0a0, edge: el === 'gold' ? 0xffc94d : el === 'swift' ? 0x7fe0ff : el === 'ply' ? 0xff8a7a : 0xfff3d8, ew: (el ? 3 : 1.6) * (e.boss ? 1.5 : 1), sa: e.z > 40 ? 0.22 : 0.42 });
    if (e.st === 'wind' && e.wind > 0.05) { const near = e.wl < 0.3; E.spr(R.ring, e.x, e.y, e.r * (4.4 - 2 * e.wind), e.r * (4.4 - 2 * e.wind), 0, near ? 0xffffff : RED, near ? 1 : 0.55 * e.wind + 0.15, 1); if (near) E.spr(R.glow, e.x, e.y, e.r * 4, e.r * 4, 0, 0xffd9a0, 0.45, 1); }
    if (e.line !== null && e.line !== undefined && e.sp >= 1 && !e.air) { const l = e.r * 1.75, n = 7, cx = cos(e.line), cy = sin(e.line), z = (e.z || 0) * 0.5, pulse = 0.75 + 0.25 * sin(this.time * 7); for (let i = -n; i <= n; i += 2) { const a = i / n * l; E.line(R.white, e.x + cx * (a - l / n * 0.5), e.y - z + cy * (a - l / n * 0.5), e.x + cx * (a + l / n * 0.5), e.y - z + cy * (a + l / n * 0.5), 3.4, 3.4, 0xffe9a8, pulse, pulse); } const q = l + 16; E.spr(R.scissor, e.x - cx * q, e.y - z - cy * q, 21, 21, e.line, 0xffe9a8, pulse); E.spr(R.scissor, e.x + cx * q, e.y - z + cy * q, 21, 21, e.line + Math.PI, 0xffe9a8, pulse); }
    if (e.guard) E.arc(R.beam, e.x, e.y - (e.z || 0) * 0.5, e.r * 1.35, 12, 0, TAU, 0x9fc0ff, 0.55 + 0.2 * sin(this.time * 6), 1); if (e.ward > 0 && e.sp >= 1) { const a = this.time * 1.6 + e.ph; for (let i = 0; i < 3; i++) E.arc(R.beam, e.x, e.y - (e.z || 0) * 0.5, e.r * 1.5, 9, a + i * TAU / 3, a + i * TAU / 3 + 1.5, 0xbfe9ff, 0.85, 1); } if (e.maxHp > 1 && !e.boss && e.hp > 0) for (let i = 0; i < e.maxHp; i++) E.spr(R.dot, e.x + (i - (e.maxHp - 1) / 2) * 9, e.y + e.r + 13, 7, 7, 0, i < e.hp ? 0xffe0a0 : 0x3a3050, 0.95);
    e.def.glow && e.def.glow(e, this, E, L, S);
  }
  drawHero(S, E, L) {
    const h = this.hero, R = this.gfx.r, T = this.time; if (h.dead) return; const blink = h.inv > 0.2 && !h.dash && !this.ultS && sin(T * 42) > 0.2 && this.state === 'play'; const bob = sin(T * 3.1) * 2.5, x = h.x, y = h.y + bob; HERO_ART[h.id](this.pen.reset(x, y - 5, h.rot, 1.06), T, { flap: h.flap, dash: h.dash || (this.ultS && this.ultS.ph === 'run') ? 1 : 0, open: h.open }); if (!blink) this.pen.emit(S, { sh: 15, edge: 0xfff6e0, ew: 2, flash: this.revengeT > 0 ? 0.25 : 0, fc: 0xff6a3a });
    L.spr(R.glow, x, y, 640, 640, 0, 0xffd9a0, 0.62, 1); E.spr(R.glow, x, y, 110, 110, 0, 0xffc070, 0.16, 1); if (h.shield) { E.arc(R.beam, x, y, 33, 9, T * 2, T * 2 + TAU, 0xbfe9ff, 0.8, 1); }
    if (!this.demo && this.state === 'play' && !h.dash) { const g = h.focusG; if (g < 1 || this.focus) E.arc(R.white, x, y, 41, 3, -Math.PI / 2, -Math.PI / 2 + TAU * g, this.focus || g >= FOCUS_MIN ? 0x9fdcff : 0x8f86ad, 0.75); }
    if (this.aimPt) { const [ax, ay] = this.aimPt, l = hyp(ax - x, ay - h.y); for (let d = 40; d < l - 16; d += 18) { const k = d / l; E.spr(R.dot, lerp(x, ax, k), lerp(h.y, ay, k), 5, 5, 0, 0xcfc4e8, 0.7); } E.spr(R.ring, ax, ay, 38, 38, 0, 0xcfc4e8, 0.8, 1); }
    const f = this.focus; if (f && f.len > 10) { const ex = x + f.dx * f.len, ey = h.y + f.dy * f.len, ok = f.len > 34 ? 1 : 0.35; for (let d = 34; d < f.len; d += 16) E.line(R.white, x + f.dx * d, h.y + f.dy * d, x + f.dx * Math.min(d + 9, f.len), h.y + f.dy * Math.min(d + 9, f.len), 3, 3, 0xfff1cf, ok, ok); E.line(R.beam, x, h.y, ex, ey, 46, 46, 0xffc861, 0.05, 0.3 * ok, 1); E.spr(R.ring, ex, ey, 46, 46, 0, 0xfff1cf, ok, 1); }
  }
  drawDebris(d, S, E) { const p = this.pen, fade = clamp((d.life - d.t) / 0.9, 0, 1), c = cos(d.fl), sq = Math.sign(c || 1) * Math.max(0.12, Math.abs(c)), ca = cos(d.ax), sa = sin(d.ax), a = ca * ca + sa * sa * sq, b = ca * sa * (1 - sq), e = sa * sa + ca * ca * sq, cr = cos(d.rot), sr = sin(d.rot), k = 0.85 + 0.15 * fade; const m = [(cr * a - sr * b) * k, (sr * a + cr * b) * k, (cr * b - sr * e) * k, (sr * b + cr * e) * k, d.x, d.y - d.z]; p.reset(d.x, d.y - d.z); for (const q of d.polys) p.raw(q, m); const hot = d.edge ? Math.max(0, 1 - d.t * 2.6) : 0; p.emit(S, { sh: d.rest ? 2 : 3 + d.z * 0.8, sa: 0.34, a: fade * (d.rest ? 0.92 : 1), ew: 1.4 + hot * 2, edge: mix(0xfff0d2, 0xffb040, hot), flash: d.rest ? Math.min(0.58, (d.rt = (d.rt || 0) + 0.03)) : hot * 0.35 + (d.burn ? 0.12 : 0), fc: d.rest ? THEMES[this.theme].floor2 : 0xffe0a0 }); if (hot > 0) E.spr(this.gfx.r.glow, d.x, d.y - d.z, 80, 80, 0, 0xffb050, hot * 0.5, 1); if (d.burn && d.t < 1.4) E.spr(this.gfx.r.flame, d.x, d.y - d.z - 6, 20, 26 + 5 * sin(this.time * 30), 0, 0xffa040, 0.75 * (1 - d.t / 1.4), 1); }
  drawZone(z, S, E, L) {
    const R = this.gfx.r, k = clamp(z.t / z.dur, 0, 1), late = z.dur - z.t < 0.22, a = 0.16 + 0.2 * k, c = late ? 0xffb090 : RED; if (z.quiet) return;
    if (z.kind === 'circle') { S.disc(R.white, z.x, z.y, z.r, RED, a * 1.2); S.disc(R.white, z.x, z.y, z.r * k, RED, 0.34); E.arc(R.white, z.x, z.y, z.r, late ? 4 : 2.4, 0, TAU, c, 0.9); L.spr(R.glow, z.x, z.y, z.r * 4, z.r * 4, 0, 0xff5a3a, 0.35 + 0.4 * k, 1); if (z.fired) E.disc(R.white, z.x, z.y, z.r, 0xffb070, 0.5, 1); }
    else { const dx = cos(z.a), dy = sin(z.a), x1 = z.x + dx * z.len, y1 = z.y + dy * z.len; S.line(R.white, z.x, z.y, x1, y1, z.w, z.w, RED, a, a); S.line(R.white, z.x, z.y, z.x + dx * z.len * k, z.y + dy * z.len * k, z.w, z.w, RED, 0.3, 0.42); for (const s of [-1, 1]) { const ox = -dy * z.w / 2 * s, oy = dx * z.w / 2 * s; E.line(R.white, z.x + ox, z.y + oy, x1 + ox, y1 + oy, 2.2, 2.2, c, 0.75, 0.5); } if (z.fired) { E.line(R.beam, z.x, z.y, x1, y1, z.w * 2, z.w * 2, 0xffa060, 1, 1, 1); L.line(R.beam, z.x, z.y, x1, y1, z.w * 6, z.w * 6, 0xff8a4a, 1, 1, 1); } }
  }
  drawBullet(b, S, E, L) {
    const R = this.gfx.r, a = atan2(b.vy, b.vx), T = this.time; if (b.mine === 'gale') { const k = 1 - b.t / b.life; E.arc(R.beam, b.x - cos(a) * b.r, b.y - sin(a) * b.r, b.r * 1.3, 15, a - 1, a + 1, 0xbfe9ff, k, 1); E.arc(R.beam, b.x - cos(a) * b.r * 1.5, b.y - sin(a) * b.r * 1.5, b.r * 1.3, 8, a - 0.8, a + 0.8, 0xffffff, k, 1); return; }
    if (b.lance) { const back = b.mine, g = back ? 1 : clamp(1 - (b.hold || 0) / 0.7, 0.2, 1), c = back ? 0x9fdcff : 0xff6a3a, ca = cos(a), sa = sin(a); E.spr(R.glow, b.x, b.y, 120 * g, 120 * g, 0, c, 0.3, 1); E.line(R.beam, b.x - ca * 110 * g, b.y - sa * 110 * g, b.x - ca * 24 * g, b.y - sa * 24 * g, 3, 26 * g, c, 0, 0.7, 1); this.pen.reset(b.x, b.y, a, 1.4 * g); this.pen.quad(0xd64532, 0.15, -30, -5, 6, -7, 6, 0, -30, 0); this.pen.quad(0xd64532, -0.1, -30, 0, 6, 0, 6, 7, -30, 5); this.pen.tri(0xfff3d8, 0.2, 34, 0, 4, -13, 4, 0); this.pen.tri(0xfff3d8, -0.1, 34, 0, 4, 0, 4, 13); this.pen.emit(S, { sh: 12, edge: back ? 0xbfe9ff : 0xffe9a8, ew: 2.6 }); if (!back) { for (let i = 0; i < 5; i++) E.line(R.white, b.x + ca * (42 + i * 14), b.y + sa * (42 + i * 14), b.x + ca * (49 + i * 14), b.y + sa * (49 + i * 14), 3, 3, 0xffe9a8, 0.9 - i * 0.13, 0.9 - i * 0.13); E.spr(R.scissor, b.x + ca * 122, b.y + sa * 122, 21, 21, a + Math.PI, 0xffe9a8, 0.9); } L.spr(R.glow, b.x, b.y, 200, 200, 0, c, 0.3, 1); return; }
    if (b.mine) { this.pen.reset(b.x, b.y, T * 22, 0.5); ART.spinner(this.pen, b); this.pen.emit(S, { sh: 6 }); E.spr(R.glow, b.x, b.y, 50, 50, 0, 0x9fdcff, 0.5, 1); return; }
    const f = 1 + 0.12 * sin(T * 24 + b.x); E.spr(R.glow, b.x, b.y, b.r * 7 * f, b.r * 7 * f, 0, b.c, 0.75, 1); E.line(R.beam, b.x - cos(a) * b.r * 3.4, b.y - sin(a) * b.r * 3.4, b.x, b.y, 2, b.r * 2, b.c, 0, 0.9, 1); this.pen.reset(b.x, b.y, a, b.r / 9); this.pen.quad(0xfff3d8, 0, 12, 0, 0, -7, -9, 0, 0, 7); this.pen.emit(E, { sh: 0, edge: b.c, ew: 2.4 }); L.spr(R.glow, b.x, b.y, 130, 130, 0, b.c, 0.5, 1);
  }
  drawSlash(s, E, L) {
    const R = this.gfx.r, k = s.t / s.dur, a = 1 - k; if (s.arc) { const n = easeOut(k); E.arc(R.beam, s.x, s.y, s.R * (0.55 + 0.45 * n), 30 * a, s.a, s.a + TAU * Math.min(1, 0.3 + n), s.col, a, 1); E.arc(R.beam, s.x, s.y, s.R * (0.55 + 0.45 * n), 10 * a, s.a, s.a + TAU * Math.min(1, 0.3 + n), 0xffffff, a, 1); L.spr(R.glow, s.x, s.y, s.R * 4, s.R * 4, 0, s.col, a, 1); return; }
    const dx = s.x1 - s.x0, dy = s.y1 - s.y0, l = hyp(dx, dy); if (l < 4) return; const ux = dx / l, uy = dy / l, w = s.w * (s.live ? 1 : a), q = s.live ? 6 : 6 + 22 * easeOut(k), x0 = s.x0 + ux * l * 0.35 * k, y0 = s.y0 + uy * l * 0.35 * k; E.line(R.blade, x0, y0, s.x1 + ux * q, s.y1 + uy * q, w * 2.6, w * 2.6, s.col, 0.25 + 0.3 * a, 0.75 * a, 1); E.line(R.blade, x0, y0, s.x1 + ux * q, s.y1 + uy * q, w * 0.9, w * 0.9, 0xffffff, 0.7 * a, a, 1); L.line(R.beam, s.x0, s.y0, s.x1, s.y1, 150, 200, s.col, 0.16 * a, 0.42 * a, 1);
  }
  drawUltPath(E, L) { const u = this.ultS; if (!u) return; const R = this.gfx.r, P = u.pts; const W = u.ph === 'hold' ? 5 + 18 * Math.max(0, u.t / 0.34) : u.ph === 'run' ? 20 : 9; for (let i = 0; i < P.length - 1; i++) { const [a, b] = P[i], [c, d] = P[i + 1], done = u.ph === 'run' ? i <= u.i : u.ph === 'hold'; E.line(R.beam, a, b, c, d, W * (done ? 2 : 1.3), W * (done ? 2 : 1.3), done ? GOLD : 0x7fb8ff, 0.4, 0.4, 1); E.line(R.beam, a, b, c, d, W * 0.45, W * 0.45, 0xffffff, 0.8, 0.8, 1); L.line(R.beam, a, b, c, d, 90, 90, GOLD, 0.12, 0.12, 1); } if (u.ph === 'draw') { const [x, y] = P[P.length - 1]; E.spr(R.ring, x, y, 54, 54, 0, 0xffffff, 0.9, 1); E.arc(R.white, x, y, 34, 4, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - u.len / u.max), GOLD, 1); } }

  /* ---------- tutorial ---------- */
  tutNext() {
    const n = ++this.tutN, u = this.ui, b = this, cx = this.W / 2, H = this.H; this.tutDone = false; this.tutT = 0; const S = (t, x, y, o = {}) => { const e = this.spawn(t, x, y, { plain: true, ...o }); return e; };
    const steps = [() => u.tut('點一下，就斬向那裡', '移動和攻擊都用點的，試三次', 'tap'), () => { u.tut('點在妖怪身上', '裁開這兩隻紙蛙', 'tap'); S('frog', cx - 75, H * 0.42, { calm: 1 }); S('frog', cx + 75, H * 0.42, { calm: 1 }); }, () => { u.tut('滑動＝凝神：時間變慢，傷害 +1', '瞄準後放開。點一下裁不斷的厚紙，這樣一刀就斷', 'swipe'); b.hero.focusG = 1; for (let i = -1; i < 2; i++) { const e = S('moth', cx + i * 62, H * 0.34 + i * 26, { calm: 1, elite: 'ply' }); e.hp = e.maxHp = 2; } }, () => { u.tut('妖怪亮起白圈的瞬間出刀＝「見切」', '傷害更高、蓄力更快', 'time'); S('frog', cx, H * 0.36); }, () => { u.tut('紙箱很硬，只能沿著虛線裁', '點剪刀記號，飛到虛線那一端，再點紙箱', 'tap'); S('box', cx, H * 0.4, { calm: 1, line: Math.PI / 2 }); }, () => { u.tut('燕返已滿！按右下角的剪刀', '時間靜止，畫一條路徑，一口氣全部裁開', 'ult'); b.ult = 100; for (let i = 0; i < 7; i++) S(i % 2 ? 'frog' : 'lantern', cx + cos(i * TAU / 7) * 130, H * 0.42 + sin(i * TAU / 7) * 150, { calm: 1 }); }, () => { u.tut(null); this.phase = 'done'; this.save.tut = true; this.persist(); this.combo = 0; u.combo(0); /* the count would sit under the title */ u.banner('夜，才正要開始', ''); this.timers.push({ t: 1.8, f: () => this.ui.tutEnd() }); }];
    steps[n] && steps[n]();
  }
  tutOk(d = 0.7) { if (this.tutDone) return; this.tutDone = true; this.audio.sfx('buy'); this.timers.push({ t: d, f: () => this.tutNext() }); }
  tutEvt(ev, e) { const n = this.tutN; if (n === 0 && ev === 'dash' && ++this.tutT >= 3) this.tutOk(); if ((n === 1 || n === 2 || n === 4) && ev === 'kill' && !this.enemies.some((q) => !q.dead)) this.tutOk(); if (n === 3 && ev === 'perfect') this.tutOk(); else if (n === 3 && ev === 'kill') this.timers.push({ t: 0.7, f: () => !this.tutDone && this.tutN === 3 && this.spawn('frog', this.W / 2, this.H * 0.36, { plain: true }) }); if (n === 5 && ev === 'ult') this.timers.push({ t: 0.3, f: () => { for (const q of [...this.enemies]) this.kill(q, 1, 0.3, { quiet: true }); this.tutOk(0.8); } }); }
  updateTut() { if (this.tutN === 5 && !this.ultS && this.ult < 100 && !this.tutDone && this.enemies.length > 3) this.ult = 100; if (this.tutN === 5 && !this.enemies.length && !this.tutDone) this.tutOk(); }
}

import { Gfx } from './gfx.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { audio } from './audio.js';
import { save, persist } from './save.js';
import { CHAPTERS } from './data.js';

const NEWS = 1; // raise this, and rewrite ui.news, to announce something once
const cv = document.getElementById('c'), q = new URLSearchParams(location.search), local = ['localhost', '127.0.0.1'].includes(location.hostname);
function boot() {
  let gfx; try { gfx = new Gfx(cv); } catch (e) { document.getElementById('ui').innerHTML = '<div class="err"><h1>無法啟動畫面</h1><p>這個瀏覽器沒有開啟 WebGL 2。請更新瀏覽器，或改用最新版 Chrome / Safari。</p></div>'; console.error(e); return; }
  audio.vol = { music: save.set.music, sfx: save.set.sfx }; const ui = new UI(audio), g = new Game(gfx, audio, save, ui); g.persist = persist; ui.game = g; const inp = new Input(cv, g);
  const qual = () => { gfx.quality = save.set.quality === 'low' ? 0.62 : 1; gfx.auto = save.set.quality === 'auto'; };
  const size = () => { const w = window.innerWidth, h = window.innerHeight; if (w < 10 || h < 10) return; const s = Math.sqrt(440000 / (w * h)); const W = w * s, H = h * s; gfx.resize(w, h, W, H); if (Math.abs(W - g.W) > 1 || Math.abs(H - g.H) > 1 || !g.b) g.resize(W, H); };
  qual(); size(); let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(size, 90); });
  let run = null; const begin = (mode, ch, diff = save.diff, hero = save.hero, r) => { run = { mode, ch, diff, hero }; ui.pauseMode = false; ui.hide(); ui.hud(true); audio.muffle(false); g.start(mode, ch, diff, hero, r); lock(true); };
  // one unfinished run is kept; starting another one pays its lights out first
  const drop = () => { if (save.run) { save.lights += Math.round(save.run.earned || 0); save.run = null; persist(); } };
  const ask = (fresh, back) => { const r = save.run; ui.askRun(r, { go: () => begin(r.mode, r.chapter, r.diff, r.hero, r), fresh: () => { drop(); fresh(); }, back }); };
  const play = (mode, ch) => (save.run ? ask(() => begin(mode, ch), () => (mode === 'story' ? ui.chapters() : ui.title())) : begin(mode, ch));
  let wl = null; const lock = async (on) => { try { if (on && !wl && navigator.wakeLock) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => (wl = null)); } else if (!on && wl) { wl.release(); wl = null; } } catch { /* optional */ } };
  const pause = () => { if (g.state !== 'play' || g.hero.dead) return; g.saveRun(); g.state = 'pause'; inp.drop(); audio.muffle(true); ui.pause(); };
  ui.on = { home: () => { ui.hud(false); if (g.mode !== 'demo') { g.startDemo(); audio.muffle(false); audio.play('title'); lock(false); } }, play, resumeRun: () => ask(() => ui.title(), () => ui.title()), settle: () => { ui.pauseMode = false; audio.muffle(false); g.settle(); }, tut: () => { ui.hide(); ui.hud(true); g.startTutorial(); run = null; }, tutSkip: () => { save.tut = true; persist(); ui.tut(null); ui.title(); }, tutEnd: () => { ui.title(); ui.chapters(); }, pause, resume: () => { ui.hide(); ui.pauseMode = false; audio.muffle(false); g.state = 'play'; g.hero.inv = Math.max(g.hero.inv, 0.7); }, quit: () => { ui.pauseMode = false; audio.muffle(false); if (g.mode === 'tut') { save.tut = true; persist(); } ui.title(); }, retry: () => { ui.pauseMode = false; audio.muffle(false); audio.song = null; if (run) { if (g.state === 'pause') g.bank(); begin(run.mode, run.ch, run.diff, run.hero); } else ui.on.tut(); }, next: () => begin('story', Math.min(5, g.chapter + 1), run.diff, run.hero), heroChanged: () => { if (g.mode === 'demo') g.newHero(save.hero); }, quality: () => { qual(); size(); }, ult: () => { audio.init(); if (g.ultStart()) inp.p = null; } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { g.saveRun(); pause(); } }); window.addEventListener('pagehide', () => g.saveRun()); window.addEventListener('blur', () => !g.auto && pause()); ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach((e) => window.addEventListener(e, () => audio.init(), { passive: true }));
  window.addEventListener('keydown', (e) => { if (e.repeat) return; if (e.code === 'Space') { e.preventDefault(); ui.on.ult(); } if (e.code === 'Escape' || e.code === 'KeyP') (g.state === 'pause' ? ui.on.resume() : pause()); });
  // auto quality: average 80 frames without the 10 worst, so a one-off hitch (loading, a call) never costs sharpness
  let last = 0, ts = [], tried = 0; const frame = (t) => { requestAnimationFrame(frame); if (g.manual) return; const dt = last ? (t - last) / 1000 : 0.016; last = t; g.update(dt); if (g.mode !== 'demo') ui.sync(g); g.render(); if (gfx.auto && dt < 0.2) { if (ts.push(dt) >= 80) { const f = ts.sort((a, b) => a - b).slice(0, 70).reduce((a, b) => a + b) / 70; if (tried && f > tried * 0.93) { gfx.quality = Math.min(1, gfx.quality + 0.15); gfx.auto = false; size(); } else if (f > 0.0215 && gfx.quality > 0.6) { tried = f; gfx.quality -= 0.15; size(); } else tried = 0; ts = []; } } };
  const pickUp = () => { if (save.run) { if (CHAPTERS[save.run.chapter - 1] || save.run.mode === 'endless') ui.on.resumeRun(); else { save.run = null; persist(); } } };
  // players from before the new controls are told once; newcomers learn them in the tutorial
  const told = () => { save.news = NEWS; persist(); }; ui.title(); if (save.news < NEWS && save.tut) ui.news({ ok: () => { told(); ui.title(); pickUp(); }, tut: () => { told(); ui.on.tut(); } }); else { if (save.news < NEWS) told(); pickUp(); } requestAnimationFrame(frame); document.body.classList.add('ok');
  if (local) { window.__g = g; window.__ui = ui; window.__a = audio; window.__inp = inp; if (q.has('bot')) g.auto = true; }
  else if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();

// 《裁夜》自動測試。用法見 dev/README.md。
// 遊戲開在 iframe 裡，由這支程式操作；重新載入 iframe 就等於玩家關掉再打開。
// 只在本機網址執行：在正式網站上執行會動到玩家的存檔。
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const KEY = 'caiye.save.v1', opt = new URLSearchParams(location.hash.slice(1));
const $ = (s) => document.querySelector(s), frame = $('#game');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let W, g, ui, errors = [];

/* ---------- 工具 ---------- */
const check = (cond, msg) => { if (!cond) throw new Error(msg); };
const near = (a, b, d = 0.01) => Math.abs(a - b) <= d;
const goTo = (url) => new Promise((r) => { frame.onload = r; frame.src = url; });
const text = (s) => { const e = W.document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
const click = (s) => { const e = W.document.querySelector(s); check(e, `找不到按鈕 ${s}`); e.click(); };
const stored = () => JSON.parse(localStorage.getItem(KEY));

/** 開啟遊戲。save：不填＝沿用目前存檔（等於關掉重開）、null＝全新玩家、物件＝指定存檔 */
async function open(save) {
  await goTo('about:blank'); // 離開頁面時遊戲會自己存檔
  if (save === null) localStorage.removeItem(KEY); else if (save) localStorage.setItem(KEY, JSON.stringify(save));
  await goTo('../index.html'); W = frame.contentWindow;
  for (let i = 0; i < 50 && !W.__g; i++) await sleep(100);
  check(W.__g, '遊戲沒有啟動（可能是瀏覽器沒有 WebGL 2）');
  g = W.__g; ui = W.__ui; g.manual = true; g.audio.sfx = () => {}; // manual：停掉畫面迴圈，改由測試推進時間
  W.addEventListener('error', (e) => errors.push(e.message)); W.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
}
const PLAYER = { tut: true, chapter: 5, lights: 100 }; // 玩過教學的玩家

/** 推進遊戲時間（秒）；until 成立就提早停，回傳是否成立 */
function step(sec, until, each) {
  for (let i = 0; i < sec * 60; i++) { each && each(i); g.update(1 / 60); if (i % 240 === 0) { ui.sync(g); g.render(); } if (until && until()) return true; } return false;
}
/** 開一局。bot＝交給自動玩家 */
function play(mode, chapter, { hp, bot = false, skill = 0.8, diff = 'norm', cards = {} } = {}) {
  ui.hide(); ui.hud(true); g.start(mode, chapter, diff, 'swallow'); g.auto = bot; g.botSkill = skill; g.cards = { ...cards }; ui.last = {}; if (hp) g.hero.hp = g.hero.maxHp = hp;
}
const autoPick = () => { ui.pick = (cards, own, take) => take(cards[Math.random() * cards.length | 0]); };
function toBoss(chapter, o) { play('story', chapter, { hp: 99, ...o }); g.wave = g.C.waves.length; g.phase = 'gap'; g.phT = 1; check(step(10, () => g.boss && g.boss.parts.every((p) => p.sp >= 1)), '魔王沒有登場'); }
const left = () => (g.boss ? g.boss.bar() : 0);

/* ---------- 測試 ---------- */
const T = {
  async 開啟遊戲() {
    await open(null); check(text('#scr').includes('啟程'), '沒有看到標題選單');
    g.update(1 / 60); g.render(); return '標題正常';
  },

  async 滿版() { // iPhone 從主畫面開啟時，畫面先少一截，約一秒後才長高：遊戲要跟著補滿，進行中的一局也不能亂掉
    const H = +frame.height, full = () => { const r = W.document.querySelector('#c').getBoundingClientRect(), u = W.document.querySelector('#ult').getBoundingClientRect(); return Math.abs(r.top) < 1 && Math.abs(r.bottom - W.innerHeight) < 1 && Math.abs(g.W / g.H - W.innerWidth / W.innerHeight) < 0.01 && W.innerHeight - u.bottom < 60; };
    try {
      frame.height = H - 62; await open(PLAYER); ui.on.play('story', 1); g.hero.inv = 1e9; step(3); check(full(), '畫面較矮時沒有鋪滿'); const n = g.enemies.length, k = g.score; frame.height = H; await sleep(300); check(full(), '畫面長高後，底部還留著空白'); check(g.enemies.length === n && g.score === k && g.hero.y <= g.b.b && g.enemies.every((e) => e.y <= g.b.b + 60), '畫面長高後，戰場亂掉了'); step(2);
    } finally { frame.height = H; }
    const M = W.matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches, pos = W.getComputedStyle(W.document.documentElement).position; check(M || pos === 'fixed', '用瀏覽器開啟時，不該套用主畫面 App 的版面'); return '長高 62 點後補滿，瀏覽器版面不受影響';
  },

  async 觸控操作() {
    await open(PLAYER); play('story', 1, { hp: 9 }); g.phase = 'test'; g.hero.inv = 1e9; // test：不出怪
    const log = [], dash = g.dashTo.bind(g); g.dashTo = (x, y, l, o = {}) => { log.push({ a: Math.atan2(y, x), focus: !!o.focus }); dash(x, y, l, o); };
    const ev = (t, x, y) => (t === 'pointerdown' ? W.document.getElementById('c') : W).dispatchEvent(new W.PointerEvent(t, { pointerId: 1, clientX: x, clientY: y, button: 0, isPrimary: true, bubbles: true, cancelable: true }));
    const slide = (x0, y0, x1, y1) => { ev('pointerdown', x0, y0); for (let i = 1; i <= 6; i++) ev('pointermove', x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6); };
    const w = W.innerWidth, h = W.innerHeight, took = () => log.splice(0);

    ev('pointerdown', w * 0.65, h * 0.47); ev('pointerup', w * 0.65, h * 0.47); let d = took(); check(d.length === 1 && !d[0].focus, '點一下應該斬一次，而且不是凝神'); step(0.6);
    slide(w * 0.5, h * 0.7, w * 0.5, h * 0.6); check(g.focus, '滑動應該立刻進入凝神'); step(0.05); check(near(g.k, 0.2), '凝神時時間應該變慢'); ev('pointerup', w * 0.5, h * 0.6); d = took(); check(d.length === 1 && d[0].focus, '放開後應該出凝神斬'); step(0.6);
    g.hero.focusG = 0.05; g.hero.x = g.W / 2; g.hero.y = g.H * 0.8; slide(w * 0.3, h * 0.8, w * 0.7, h * 0.6); check(!g.focus && g.aimPt, '凝神沒恢復時，滑動不該進入凝神');
    const to = W.__inp.world(w * 0.7, h * 0.6), want = Math.atan2(to[1] - g.hero.y, to[0] - g.hero.x); ev('pointerup', w * 0.7, h * 0.6); d = took(); check(d.length === 1 && !d[0].focus && near(d[0].a, want, 0.02), '應該斬向手指離開的位置'); step(0.6);
    g.hero.focusG = 0.3; slide(w * 0.5, h * 0.7, w * 0.3, h * 0.7); step(1.5); d = took(); check(!g.focus && d.length === 1 && d[0].focus, '凝神用完時應該自動出刀一次'); ev('pointermove', w * 0.2, h * 0.5); ev('pointerup', w * 0.2, h * 0.5); check(!took().length, '同一次觸控不該再出第二刀'); step(0.6);
    g.hero.focusG = 1; slide(w * 0.5, h * 0.6, w * 0.5 + 16, h * 0.6 + 2); ev('pointerup', w * 0.5 + 16, h * 0.6 + 2); d = took(); check(d.length === 1 && !d[0].focus, '手抖的點擊應該算點擊');
    return '點擊、滑動、凝神沒恢復、凝神用完、手抖，都正確';
  },

  async 傷害規則() {
    await open(PLAYER); const out = [];
    for (const calm of [0, 1, 2]) for (const focus of [false, true]) {
      play('story', 1, { hp: 9, cards: calm ? { calm } : {} }); g.phase = 'test'; g.hero.inv = 1e9; const e = g.spawn('moth', g.hero.x + 80, g.hero.y, { plain: true, calm: 1 }); e.hp = e.maxHp = 9; step(1); e.x = g.hero.x + 80; e.y = g.hero.y; e.kx = e.ky = 0; g.dashTo(1, 0, 150, { focus }); step(0.35);
      const dmg = 9 - e.hp, want = focus ? 2 + calm : 1; check(dmg === want, `凝神摺法 ${calm} 級、${focus ? '凝神斬' : '點擊'}：傷害 ${dmg}，應為 ${want}`); out.push(dmg);
    }
    play('story', 1, { hp: 9, cards: { frost: 1 } }); g.phase = 'test'; g.hero.inv = 1e9; const e = g.spawn('frog', g.hero.x + 60, g.hero.y, { plain: true, calm: 1 }); e.hp = e.maxHp = 50; step(1); Object.assign(e, { st: 'wind', atk: 1, wd: 1, tw: 0.8, wl: 0.2, tx: e.x, ty: e.y });
    for (let i = 0; i < 4; i++) { g.hero.x = e.x - 60; g.hero.y = e.y; g.hero.cool = 0; g.dashTo(1, 0, 120); step(0.12); } check(g.perfects === 1, `同一次出招見切了 ${g.perfects} 次，應為 1 次`);
    return `點擊／凝神斬傷害依序 ${out.join('、')}；同一次出招只見切一次`;
  },

  async 單向敵人() { // 紙箱只能沿虛線裁，撐開的傘只有正面擋刀；燕返和紙飛鏢也要守規則
    await open(PLAYER); const U = Math.PI / 2, out = [];
    const put = (type, o = {}) => { play('story', 1, { hp: 9 }); g.phase = 'test'; g.hero.inv = 1e9; g.hero.x = 60; g.hero.y = g.H * 0.85; const e = g.spawn(type, g.W / 2, g.H * 0.4, { plain: true, calm: 1, ...(type === 'box' ? { line: U } : {}) }); step(1); Object.assign(e, { x: g.W / 2, y: g.H * 0.4, kx: 0, ky: 0 }, o); return e; };
    const brolly = (o) => put('brolly', { open: 1, f: U, ...o }); // 傘面朝下，玩家在下方
    const ult = (e, pts) => { g.hero.dash = null; g.ult = 100; check(g.ultStart(), '燕返沒有發動'); for (const [x, y] of pts) g.ultPoint(e.x + x, e.y + y); g.ultGo(); step(1.5); return e.dead; };
    const up = [[0, 130], [0, -130]], down = [[130, 130], [130, -130], [0, -130], [0, 130]], side = [[-130, 0], [130, 0]];
    for (const [name, make, pts, want] of [
      ['紙箱：沿虛線', () => put('box'), up, true], ['紙箱：橫切', () => put('box'), side, false], ['紙箱：斜 45 度', () => put('box'), [[-100, 100], [100, -100]], false], ['紙箱：稍微歪', () => put('box'), [[-25, 120], [25, -120]], true],
      ['紙箱：從旁邊 42 外擦過', () => put('box'), [[42, 130], [42, -130]], false], ['紙箱：先橫切再沿虛線', () => put('box'), [...side, [130, -130], [0, -130], [0, 130]], true],
      ['傘：正面', () => brolly(), up, false], ['傘：背後', () => brolly(), down, true], ['傘：收起時從正面', () => brolly({ open: 0.1, st: 'rest', cd: 9 }), up, true], ['紙蛙：任何方向', () => put('frog'), side, true],
    ]) { const r = ult(make(), pts); check(r === want, `燕返裁${name}：${r ? '裁開了' : '沒裁開'}，結果應該相反`); out.push(name); }
    const dart = (e, a) => { e.hp = e.maxHp = 9; const c = Math.cos(a), s = Math.sin(a); g.bullets.push({ mine: 'star', x: e.x - c * 60, y: e.y - s * 60, vx: c * 400, vy: s * 400, r: 11, t: 0, life: 1.6, target: e, hit: new Set() }); step(0.5); return 9 - e.hp; };
    for (const [name, make, a, want] of [['紙箱：沿虛線', () => put('box'), U, true], ['紙箱：橫向', () => put('box'), 0, false], ['傘：正面', () => brolly(), -U, false], ['傘：背後', () => brolly(), U, true]]) { const d = dart(make(), a); check(d > 0 === want, `紙飛鏢打${name}：傷害 ${d}`); }
    // 點剪刀記號：裁不開的位置就飛到那一端，已經對準就直接裁
    const tap = (x, y) => { g.hero.cool = 0; g.hero.dash = null; g.tap(x, y); step(0.5); }, Q = 25 * 1.75 + 16; let n = 0;
    for (const line of [0, Math.PI / 4]) for (const s of [-1, 1]) for (const r of [40, 130]) for (let k = 0; k < 8; k++) {
      const e = put('box', { line }), a = k * Math.PI / 4 + 0.01; Object.assign(g.hero, { x: e.x + r * Math.cos(a), y: e.y + r * Math.sin(a), vx: 0, vy: 0 }); const ok = !g.refuses(e, -Math.cos(a), -Math.sin(a)), mx = e.x + s * Q * Math.cos(line), my = e.y + s * Q * Math.sin(line); let hits = 0; g.block = () => hits++; tap(mx, my); delete g.block;
      const at = `虛線 ${Math.round(line * 57.3)} 度、玩家在 ${k * 45} 度 ${r} 外`; check(!hits, `${at}：點剪刀記號被擋下`); if (ok) { check(e.dead, `${at}：已經對準，點剪刀應該直接裁開`); continue; }
      check(!e.dead && Math.hypot(g.hero.x - mx, g.hero.y - my) < 3, `${at}：沒有飛到剪刀那一端`); tap(e.x, e.y); check(e.dead, `${at}：飛過去之後點紙箱，應該裁開`); n++;
    }
    { const e = put('box', { line: 0 }); e.x = g.b.l + 30; g.hero.x = e.x; g.hero.y = e.y + 120; tap(e.x - Q, e.y); check(!e.dead && Math.abs(g.hero.y - e.y) < 3 && g.hero.x < e.x, '剪刀記號在邊界外時，應該停在邊界上'); tap(e.x, e.y); check(e.dead, '從邊界應該裁得開'); }
    { const e = put('box', { line: U }); g.hero.x = e.x; g.hero.y = e.y + 45; tap(e.x, e.y + 85); check(!e.dead && g.hero.y > e.y + 70, '對準時往外點，應該是後退，不是攻擊'); }
    { const e = put('box', { line: U }); g.hero.x = e.x - 120; g.hero.y = e.y; tap(e.x, e.y); check(!e.dead, '從側面直接點紙箱，仍然要被擋下'); }
    return `燕返 ${out.length} 種路徑、紙飛鏢 4 種角度、點剪刀記號 ${n} 種位置，都正確`;
  },

  async 長夜護盾() {
    await open(PLAYER); const rate = (w) => { play('endless', 0, { hp: 9 }); g.hero.inv = 1e9; g.wave = w; let n = 0; for (let i = 0; i < 2000; i++) { if (g.spawn('frog').ward) n++; g.enemies.length = 0; } return n / 20; };
    const r = [20, 21, 30, 40].map(rate); check(r[0] === 0, '第 20 更不該有護盾'); check(r[1] > 0 && r[3] > r[1], '護盾應該從第 21 更開始並逐漸增加');
    play('story', 5, { hp: 9 }); g.wave = 4; for (let i = 0; i < 1000; i++) { check(!g.spawn('frog').ward, '故事模式的一般敵人不該有護盾'); g.enemies.length = 0; }
    return `第 20、21、30、40 更，帶護盾的敵人占 ${r.map((v) => v.toFixed(0) + '%').join('、')}`;
  },

  async 魔王漏洞() {
    await open(PLAYER); const out = [];
    for (const c of [1, 2, 3, 5]) { // 燕返在魔王身上狂畫
      toBoss(c); step(2.5); const a = left(); g.hero.dash = null; g.ult = 100; g.ultStart(); for (let k = 0; k < 4; k++) for (const e of g.enemies.filter((q) => q.boss)) { g.ultPoint(e.x - 70, e.y - 20); g.ultPoint(e.x + 70, e.y + 20); } g.ultGo(); step(2);
      const lost = a - left(); check(lost < 0.3, `第 ${c} 章魔王被一次燕返砍掉 ${(lost * 100).toFixed(0)}% 血`); out.push((lost * 100).toFixed(0) + '%');
    }
    toBoss(4); step(1.4); for (const l of g.boss.links()) l.cut(); step(0.04); const a = left(); let t = 0; // 赤鳶王落地後連點
    while (g.boss && g.boss.st === 'down' && t < 600) { const e = g.boss.e; if (t % 8 === 0 && !e.air) { const s = t % 16 ? 1 : -1; if (e.line != null) { g.hero.x = e.x + Math.cos(e.line) * 90 * s; g.hero.y = e.y + Math.sin(e.line) * 90 * s; } g.hero.cool = 0; g.hero.dash = null; g.tap(e.x, e.y); } g.update(1 / 60); t++; }
    const fall = a - left(); check(fall > 0 && fall <= 0.26, `赤鳶王一次落地掉了 ${(fall * 100).toFixed(0)}% 血，上限應為 25%`);
    toBoss(1, { cards: { frost: 2 } }); // 凍墨連續見切千摺蟾 10 秒
    for (let i = 0; g.boss && i < 600; i++) { const e = g.boss.e; if (!e.air && !e.guard && !g.hero.dash && ((e.st === 'wind' && e.wl < 0.28) || g.frostT > 0)) { g.hero.cool = 0; if (Math.hypot(e.x - g.hero.x, e.y - g.hero.y) > 190) { g.hero.x = e.x; g.hero.y = Math.min(g.b.b, e.y + 120); } g.tap(e.x, e.y); } g.update(1 / 60); }
    check(g.boss, '凍墨 10 秒內就打倒了千摺蟾'); return `一次燕返掉血 ${out.join('、')}；赤鳶王一次落地掉 ${(fall * 100).toFixed(0)}%；凍墨 10 秒後千摺蟾還剩 ${(left() * 100).toFixed(0)}%`;
  },

  async 五隻魔王() {
    await open(PLAYER); autoPick(); const out = [];
    for (const c of [1, 2, 3, 4, 5]) { toBoss(c, { hp: 40, bot: true, skill: 0.7, cards: { long: 1, whirl: 1, crease: 1 } }); const t0 = g.runT; check(step(240, () => g.phase === 'won' || g.hero.dead) && g.phase === 'won', `第 ${c} 章魔王沒有被打倒`); out.push(`${(g.runT - t0).toFixed(0)} 秒`); await sleep(0); }
    return `自動玩家（40 顆心）打倒時間：${out.join('、')}`;
  },

  async 長夜魔王() {
    await open(PLAYER); autoPick();
    for (const w of [5, 10, 15, 20, 25, 30, 40, 50]) { play('endless', 0, { hp: 80, bot: true, skill: 0.9, cards: { long: 3, whirl: 3, crease: 2, echo: 2, wide: 2, frost: 2, calm: 2, star: 2 } }); g.wave = w - 1; g.phase = 'gap'; g.phT = 1; check(step(240, () => g.phase === 'won' || g.hero.dead) && g.phase === 'won', `第 ${w} 更的魔王沒有被打倒`); await sleep(0); }
    return '第 5 到 50 更的魔王都能打倒';
  },

  async 教學() {
    await open(null); ui.on.tut(); step(0.7); let n = 0, seen = -1; const steps = [];
    while (g.mode === 'tut' && g.state === 'play' && n++ < 60 * 90) {
      if (g.tutN !== seen) { seen = g.tutN; if (!W.document.querySelector('#tut').hidden) steps.push(text('#tut p')); }
      const h = g.hero, es = g.enemies.filter((e) => !e.dead && !e.air && e.sp >= 1);
      if (!h.dash && !(h.cool > 0) && !g.tutDone) {
        if (seen === 0 && n % 40 === 0) g.tap(h.x + (n % 80 ? 90 : -90), h.y - 20);
        else if ((seen === 1 || seen === 4) && es[0] && n % 25 === 0) { const e = es[0]; if (e.line != null) { h.x = e.x - Math.cos(e.line) * 90; h.y = e.y - Math.sin(e.line) * 90; } g.tap(e.x, e.y); }
        else if (seen === 2 && es[0] && !g.focus && n % 50 === 0) { g.focusStart(); g.focusAim((es[0].x - h.x) / 1.8, (es[0].y - h.y) / 1.8); step(0.05); g.focusEnd(true, false); }
        else if (seen === 3) { const e = es.find((q) => q.st === 'wind' && q.wl < 0.25); if (e) g.tap(e.x, e.y); else if (es[0] && Math.hypot(es[0].x - h.x, es[0].y - h.y) > 170 && n % 50 === 0) g.dashTo(es[0].x - h.x, es[0].y - h.y, 60); }
        else if (seen === 5 && g.ult >= 100 && !g.ultS && es.length > 2) { g.ultStart(); for (const e of es) { g.ultPoint(e.x - 50, e.y); g.ultPoint(e.x + 50, e.y); } g.ultGo(); }
      }
      g.update(1 / 60);
    }
    check(g.save.tut, `教學停在第 ${seen + 1} 步：${steps[steps.length - 1]}`);
    const D = W.document, h = D.querySelector('#ban h2'), r = D.createRange(); r.selectNodeContents(h); check(text('#ban h2') === '夜，才正要開始' && new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size === 1 && h.scrollWidth <= W.innerWidth, '教學結尾的大字應該只有一行，也不超出畫面');
    check(!D.querySelector('#combo').classList.contains('on'), '教學結尾的大字底下不該還有連斬數字'); return `走完 ${steps.length} 步，結尾大字一行`;
  },

  async 圖鑑() {
    const D = () => W.document, look = () => { ui.title(); click('[data-a=book]'); return Object.fromEntries([...D().querySelectorAll('.mon')].map((m) => [m.querySelector('canvas').dataset.m, { no: m.classList.contains('no'), text: m.innerText.replace(/\s+/g, ' '), cv: m.querySelector('canvas') }])); };
    const px = (cv) => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, moves = async (cv) => { await sleep(200); let a = px(cv); for (let i = 0; i < 20; i++) { await sleep(60); const b = px(cv); if (b.some((v, k) => v !== a[k])) return true; a = b; } return false; };
    const { TIPS } = await import('../js/data.js'), ids = Object.keys(TIPS), boss = ids.slice(-5), dark = (l) => Object.keys(l).filter((k) => l[k].no).join();

    // 全新玩家：14 格全是會動的黑影，不透露名字
    await open(null); let l = look(); check(ids.length === 14 && Object.keys(l).join() === ids.join(), '圖鑑沒有收錄全部 14 種妖怪'); check(dark(l) === ids.join(), '全新玩家不該看到任何妖怪'); check(!ids.some((k) => text('#scr').includes(TIPS[k][0])), '還沒遇過的妖怪不該露出名字');
    await sleep(200); const d = px(l.frog.cv); let ink = 0, lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) { ink++; if (Math.max(d[i], d[i + 1], d[i + 2]) > 20) lit++; } check(ink > 300 && !lit, `影子應該全黑：${ink} 點裡有 ${lit} 點不是黑的`); check(await moves(l.frog.cv), '影子應該會動');
    const gone = l.frog.cv; click('[data-a=title]'); await sleep(80); gone.width = gone.width; await sleep(150); check(!px(gone).some((v) => v), '離開圖鑑後，動畫應該停下來');

    // 遇過就亮起來；裁開算一隻，菁英也算同一種；重打同一波，數量只增不減
    await open(PLAYER); ui.on.play('story', 1); g.hero.inv = 1e9; step(6, () => g.enemies.length > 2); l = look(); check(!l.frog.no && l.frog.text.includes(TIPS.frog[1]) && l.frog.text.includes('裁開 0 隻') && l.moth.no, `遇到紙蛙後，圖鑑不對：${l.frog.text}`); check(await moves(l.frog.cv), '遇過的妖怪應該會動');
    ui.hide(); ui.on.play('story', 1); if (D().querySelector('[data-k=go]')) click('[data-k=go]'); g.hero.inv = 1e9; step(6, () => g.enemies.length > 1); g.spawn('frog', 200, 200, { elite: 'gold' }); const fr = g.enemies.filter((e) => e.type === 'frog' && !e.dead); for (const e of fr) { g.kill(e, 1, 0); g.kill(e, 1, 0); } ui.on.pause(); check(stored().book.frog === fr.length, `裁開 ${fr.length} 隻紙蛙，存檔記了 ${stored().book.frog}`);
    await open(); click('[data-k=go]'); check(g.kills === 0 && g.save.book.frog === fr.length, '接續後，這一局的擊殺回到開頭，圖鑑的數量要留著');
    // 菁英說明：四種都在、會動，新玩家不會先看到紙蛙長相，寫的數字和遊戲規則相同
    const els = () => [...D().querySelectorAll('.el')], green = (cv) => { const d = px(cv); let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250 && d[i + 1] > d[i] + 25 && d[i + 1] > d[i + 2] + 25) n++; return n; };
    look(); check(els().map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join() === '藍色輪廓 速度是 1.4 倍,紅色輪廓 多 1 到 2 點血,金色輪廓 多掉 6 個燈火,旋轉光圈 擋下第一刀', `菁英說明不對：${els().map((e) => e.innerText).join()}`); for (const e of els()) check(await moves(e.querySelector('canvas')), '菁英的示範應該會動'); check(els().every((e) => green(e.querySelector('canvas')) > 100), '遇過紙蛙後，示範應該是亮的');
    await open({ ...PLAYER, seen: {} }); look(); await sleep(250); check(els().length === 4 && els().every((e) => !green(e.querySelector('canvas'))), '還沒遇過紙蛙，示範應該是黑影');
    play('endless', 0); g.enemies.length = 0; const hps = (w) => { g.wave = w; const s = new Set(); for (let i = 0; i < 400; i++) { const e = g.spawn('frog', 200, 200); if (e.elite === 'ply') s.add(e.maxHp); } g.enemies.length = 0; return [...s].join(); }; check(hps(20) === '2' && hps(25) === '3', '紅色輪廓的血量和圖鑑寫的不同'); check(g.spawn('frog', 200, 200, { elite: 'swift' }).haste === 1.4, '藍色輪廓的速度和圖鑑寫的不同');
    const drop = (o) => { const r = W.Math.random; W.Math.random = () => 0.99; g.lights.length = 0; g.kill(g.spawn('frog', 200, 200, { plain: 1, ...o }), 1, 0); W.Math.random = r; return g.lights.length; }, warded = g.spawn('frog', 200, 200, { elite: 'gold', ward: 1 }); check(drop({ elite: 'gold' }) - drop({}) === 6, '金色輪廓的燈火和圖鑑寫的不同'); check(warded.ward === 1, '護盾應該是擋一刀');
    // 五隻魔王：整隻打倒才算一次，零件不算
    for (let c = 1; c <= 5; c++) { await open({ ...PLAYER, chapter: 1, book: { moth: 1234 } }); toBoss(c); check(g.save.seen[boss[c - 1] + '2'] && !g.save.book[boss[c - 1]], '魔王登場時就該列入圖鑑，但還沒打倒'); g.hero.inv = 1e9; for (let i = 0; i < 9 && g.boss; i++) { for (const p of [...g.boss.parts]) if (g.boss && !p.dead) { const n = g.boss.parts.length; g.kill(p, 1, 0); if (g.boss && g.boss.parts.length > n) break; } step(2, () => !g.boss); } check(!g.boss, `第 ${c} 章魔王沒有倒下`); const b = g.save.book; check(b[boss[c - 1]] === 1 && Object.keys(b).every((k) => ids.includes(k)), `第 ${c} 章打倒魔王後，圖鑑記成 ${JSON.stringify(b)}`); g.finish(true); l = look(); check(l[boss[c - 1]].text.includes('打倒 1 次') && l.moth.text.includes('裁開 1,234 隻'), '畫面上的數量不對'); }

    // 首頁示範、教學、自動玩家都不算
    await open(PLAYER); const none = (who) => { for (const e of [...g.enemies]) g.kill(e, 1, 0); check(g.kills > 0 && !Object.keys(g.save.book).length, `${who}裁開的不該算進圖鑑`); }; step(4, () => g.enemies.length); none('首頁示範'); g.startTutorial(); g.kills = 0; g.spawn('frog', 200, 200); none('教學'); play('story', 1, { bot: true }); g.spawn('frog', 200, 200); none('自動玩家');
    // 改版前的存檔：遇過的直接亮起來，通關過的魔王也算；清除進度後全部變回影子
    await open({ ...PLAYER, chapter: 3, kills: 900, seen: { frog: 1, toad: 1, lantern: 1 }, stars: { '1-norm': 3 } }); l = look(); check(dark(l) === ids.filter((k) => !['frog', 'lantern', 'toad', 'dragon'].includes(k)).join(), `舊存檔應該亮起紙蛙、燈籠妖、千摺蟾、百節竹龍：還暗著 ${dark(l)}`); check(text('.note').includes('見過 4 / 14 種') && text('.note').includes('加入後起算'), '舊玩家應該看到數量從何時起算');
    click('[data-a=title]'); click('[data-a=settings]'); click('[data-a=wipe]'); click('[data-a=wipe]'); check(dark(look()) === ids.join() && !text('.note').includes('起算'), '清除進度後，圖鑑應該變回全新');
    return '14 種都有、影子會動不露名、菁英說明和規則相符、數量含菁英和魔王、示範與教學不算、舊存檔相容';
  },

  async 存檔與接續() {
    await open(PLAYER); ui.on.play('story', 3); g.hero.inv = 1e9; Object.assign(g, { wave: 3, phase: 'gap', phT: 1, earned: 37.4, score: 4321 }); g.cards = { echo: 1, long: 2 }; g.hero.hp = 2; step(0.5); check(g.wave === 4, '沒有進到第 4 波');
    await open(); check(text('#scr').includes('上次的夜，還沒裁完'), '重開後沒有詢問是否接續'); click('[data-k=go]'); const got = { ch: g.chapter, wave: g.wave + 1, hp: g.hero.hp, earned: Math.round(g.earned), cards: JSON.stringify(g.cards) };
    check(got.ch === 3 && got.wave === 4 && got.hp === 2 && got.earned === 37 && got.cards === '{"echo":1,"long":2}', `接續的內容不對：${JSON.stringify(got)}`);
    ui.on.pause(); check(W.document.querySelectorAll('.fold').length === 2, '暫停畫面應該列出兩張摺法'); click('[data-a=quit]'); check(text('#scr').includes('接續上次') && stored().run, '回首頁後應該保留進度');
    click('[data-a=resumeRun]'); click('[data-k=go]'); ui.on.pause(); const bank = g.save.lights, pay = g.payout; click('[data-a=settle]'); check(g.state === 'pause', '提早結算應該要按兩次'); click('[data-a=settle]'); check(g.save.lights === bank + pay && !stored().run, '提早結算的燈火不對，或進度沒有清掉');
    check(text('.res .pb.big') === '回到主畫面' && !W.document.querySelector('.res [data-a=retry]'), `提早結算後，紅色按鈕應該是回到主畫面：${text('.res .pb.big')}`); click('.res .pb.big'); check(text('#scr').includes('啟程') && !text('#scr').includes('接續上次') && g.mode === 'demo', '沒有回到主畫面');
    ui.on.play('story', 1); g.finish(false); check(text('.res .pb.big') === '再來一次', '倒下時，紅色按鈕應該維持再來一次'); ui.on.play('story', 1); g.phase = 'won'; g.settle(); check(text('.res .pb.big') === '下一章', '打贏魔王後才提早結算，應該算過關'); ui.on.play('story', 5); g.phase = 'won'; g.settle(); check(text('.res h1') === '天亮了' && text('.res .pb.big') === '回到主畫面', '打贏最後一章後提早結算，應該算過關，並能回到主畫面');
    ui.on.play('story', 5); g.hero.hp = 1; Object.assign(g, { wave: 5, phase: 'gap', phT: 1 }); step(0.1); check(g.hero.hp === 2, '魔王前應該補 1 顆心'); await open(); click('[data-k=go]'); g.hero.inv = 1e9; step(3); check(g.hero.hp === 2 && g.wave === 6, '重開後應該還是 2 顆心：不再補一次，也不會少掉補的那顆');
    // 同一波重開再打，不能重複賺
    await open(PLAYER); ui.on.play('story', 1); Object.assign(g, { wave: 4, phase: 'gap', phT: 1, earned: 20, score: 500, kills: 30, ult: 40 }); g.hero.hp = 2; step(0.1); const half = (i) => { g.hero.hp = [3, 1, 2][i]; Object.assign(g, { earned: g.earned + 9, score: g.score + 300, kills: g.kills + 15, ult: g.ult + 30 }); g.saveRun(); };
    for (let i = 0; i < 3; i++) { half(i); await open(); check(text('[data-k=fresh]').includes('29 燈火'), `放下這局應該帶走已撿到的 29 燈火：${text('[data-k=fresh]')}`); click('[data-k=go]'); const v = [g.earned, g.score, g.kills, g.ult, g.hero.hp].join(); check(v === '20,500,30,40,2', `第 ${i + 1} 次重開後，燈火、分數、擊殺、燕返、紙心是 ${v}`); g.hero.inv = 1e9; check(step(4, () => g.phase === 'wave'), '沒有進到第 5 波'); }
    Object.assign(g, { queue: [], earned: 33 }); g.enemies.length = 0; step(0.3); await open(); click('[data-k=go]'); check(g.earned === 33, `打完的波次，燈火應該保留：${g.earned}`);
    // 長夜不管怎麼離開，紀錄和每更 4 燈火都要留下
    for (const how of ['提早結算', '重來', '放下這局', '倒下']) {
      await open(PLAYER); ui.on.play('endless', 0); Object.assign(g, { wave: 30, phase: 'gap', phT: 1, earned: 50, score: 9999 }); g.hero.inv = 1e9; step(0.1); check(g.wave === 31, '沒有進到第 31 更'); let bank = 100 + 50 + 31 * 4;
      if (how === '放下這局') { await open(); click('[data-k=back]'); click('[data-a=endless]'); check(text('[data-k=fresh]').includes(`${bank - 100} 燈火`), '按鈕上的燈火不對'); const run = JSON.stringify(stored().run), kept = () => JSON.stringify(stored().run) === run && g.save.lights === 100; click('[data-k=fresh]'); check(kept() && text('[data-k=fresh]').includes('確定放下'), '放下這局應該要再確認一次'); click('[data-k=fresh]'); check(kept(), '連點兩下不該直接放下這局'); click('[data-k=back]'); click('[data-a=endless]'); check(kept() && text('[data-k=fresh]').includes('放下這局'), '離開後，確認狀態應該取消'); click('[data-k=fresh]'); await sleep(450); click('[data-k=fresh]'); }
      else if (how === '倒下') g.finish(false); else { ui.on.pause(); click(how === '重來' ? '[data-a=retry]' : '[data-a=settle]'); if (how === '提早結算') click('[data-a=settle]'); }
      const s = stored(); check(s.endless.wave === 31 && s.endless.score === 9999 && s.lights === bank, `長夜「${how}」後，紀錄 ${s.endless.wave} 更、${s.endless.score} 分、存款 ${s.lights}，應為 31、9999、${bank}`);
    }
    const old = { v: 1, mode: 'endless', chapter: 0, diff: 'norm', hero: 'swallow', wave: 13, pend: true, cards: {}, hp: 2, score: 700, kills: 9, maxCombo: 5, earned: 12.4, ult: 0, taken: 0, perfects: 0, runT: 60 };
    await open({ ...PLAYER, news: 1, run: old }); click('[data-k=go]'); check(Math.round(g.earned) === 12 && g.hero.hp === 2 && g.reach === 12, '改版前存下的單局沒有正確接續');
    await open({ lights: 77, chapter: 3, tut: true, stars: { '1-norm': 2 } }); check(g.save.lights === 77 && g.save.chapter === 3, '舊版存檔的進度不見了');
    return '接續、回首頁、提早結算、魔王前補心、重開不重複賺、長夜紀錄、舊版存檔，都正確';
  },

  async 選牌與換牌() {
    const ids = () => (g.cp.deal || []).join(), run = { v: 1, mode: 'story', chapter: 2, diff: 'norm', hero: 'swallow', wave: 2, pend: true, cards: {}, hp: 3, score: 0, kills: 0, maxCombo: 0, earned: 7.6, ult: 0, taken: 0, perfects: 0, runT: 0 };
    const resume = async (save) => { await open(save); click('[data-k=go]'); check(step(4, () => g.state === 'pick'), '沒有出現選牌畫面'); await sleep(400); }; // 選牌畫面剛出現的 0.35 秒內不接受點擊
    await resume({ ...PLAYER, lights: 25, run }); const first = ids(); await resume(); check(ids() === first, '重開後三張牌變了');
    click('.swap'); const second = ids(); check(!second.split(',').some((c) => first.includes(c)), '換到了相同的牌'); check(near(g.earned, 0.6) && g.save.lights === 22, `第一次換牌扣款不對：本局 ${g.earned}、存款 ${g.save.lights}`);
    await sleep(400); click('.swap'); click('.swap'); check(g.save.lights === 2, `第二次應扣 20，連點也只扣一次；存款剩 ${g.save.lights}`); const third = ids();
    await sleep(400); click('.swap'); check(g.save.lights === 2 && ids() === third, '燈火不夠時不該換牌'); await resume(); check(ids() === third && text('.swap').includes('30'), '重開後牌或價格被重置');
    click('.card'); await sleep(400); check(g.state === 'play' && Object.keys(g.cards).length + (third.includes('mend') ? 1 : 0) >= 1 && !g.save.run.deal, '選完牌後狀態沒有清掉');
    return '重開同牌、價格 10／20／30、扣款順序、連點、燈火不足，都正確';
  },

  async 音訊() { // 離線算出每首曲子和音效，只檢查有沒有聲音、有沒有壞值；好不好聽要用耳朵
    const { audio, SONGS } = await import('../js/audio.js'), Engine = audio.constructor, bad = [];
    const peak = (b) => { let p = 0; for (const v of b.getChannelData(0)) { if (v !== v) return NaN; p = Math.max(p, Math.abs(v)); } return p; }, test = (n, p) => { if (!(p > 0.01)) bad.push(`${n}=${p}`); };
    for (const [n, s] of Object.entries(SONGS)) { const c = new OfflineAudioContext(2, 44100 * 6, 44100), a = new Engine(); a.setup(c); a.song = n; a.level = n === 'title' ? 0 : 2; const d = 60 / s.bpm / 4; for (let i = 0; i * d < 5; i++) a.sched(i, 0.05 + i * d); test(n, peak(await c.startRendering())); }
    for (const n of ['dash', 'kill', 'hit', 'crit', 'perfect', 'block', 'slip', 'ward', 'hurt', 'coin', 'warn', 'shot', 'boom', 'slam', 'spawn', 'heal', 'ultready', 'ult', 'ultcut', 'card', 'ui', 'buy', 'deny', 'bossin', 'bossdie', 'win', 'lose', 'wave']) { const c = new OfflineAudioContext(2, 66150, 44100), a = new Engine(); a.setup(c); Object.defineProperty(c, 'state', { value: 'running' }); a.song = 'alley'; a.last[n] = -9; a.sfx(n, 6); test(n, peak(await c.startRendering())); }
    check(!bad.length, `沒有聲音或數值錯誤：${bad.join('、')}`); return `${Object.keys(SONGS).length} 首曲子和 28 個音效都有聲音`;
  },
};

/** 平衡數據：自動玩家打 n 局，不算通過或失敗 */
async function balance(n) {
  await open(PLAYER); autoPick(); const skill = +(opt.get('skill') || 0.8), diff = opt.get('diff') || 'norm';
  for (const c of (opt.get('ch') || '1,2,3,4,5').split(',').map(Number)) { // 0＝長夜
    const r = []; for (let k = 0; k < n; k++) { let win = null; g.finish = (v) => { win = v; g.state = 'end'; }; play(c ? 'story' : 'endless', c, { bot: true, skill, diff }); step(900, () => win !== null); r.push({ win, t: g.runT, wave: g.wave }); await sleep(0); }
    const t = r.map((q) => q.t).sort((a, b) => a - b)[n >> 1]; add(true, c ? `第 ${c} 章` : '長夜', c ? `${r.filter((q) => q.win).length} 勝／${n} 局，一局約 ${t.toFixed(0)} 秒` : `到第 ${r.map((q) => q.wave).join('、')} 更`);
  }
}

/* ---------- 執行 ---------- */
const rows = []; function add(ok, name, info) { rows.push({ ok, name, info }); const li = document.createElement('li'); li.className = ok ? 'ok' : 'no'; li.innerHTML = '<b></b><span></span><small></small>'; li.children[0].textContent = ok ? '通過' : '失敗'; li.children[1].textContent = name; li.children[2].textContent = info; $('#log').append(li); }
async function main() {
  if (!LOCAL) { frame.remove(); $('#sum').textContent = '測試只能在本機網址（localhost）執行，以免動到玩家的存檔。'; return; }
  const [w, h] = (opt.get('size') || '390x844').split('x'); frame.width = w; frame.height = h; const kept = localStorage.getItem(KEY), t0 = performance.now();
  if (opt.get('bal')) { $('#sum').textContent = '平衡測試執行中…'; await balance(+opt.get('bal')); }
  else for (const [name, fn] of Object.entries(T)) { if (opt.get('only') && !opt.get('only').split(',').includes(name)) continue; $('#sum').textContent = `執行中：${name}`; errors = []; try { const info = await fn(); check(!errors.length, `程式錯誤：${errors.join('；')}`); add(true, name, info); } catch (e) { add(false, name, e.message + (e.stack ? '\n' + e.stack.split('\n').slice(1, 3).join('\n') : '')); } }
  await goTo('about:blank'); if (kept === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, kept); // 還原本機原本的存檔
  const bad = rows.filter((r) => !r.ok).length; $('#sum').textContent = `${bad ? `${bad} 項失敗` : '全部完成'}，共 ${rows.length} 項，${((performance.now() - t0) / 1000).toFixed(0)} 秒`; window.result = { ok: !bad, rows };
}
main();

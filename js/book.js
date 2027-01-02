// 妖怪圖鑑: every creature as a moving paper figure, or as a black shadow until it has been met.
import { Pen, ART } from './art.js';
import { CHAPTERS, TIPS } from './data.js';
import { TAU, clamp, css, lerp, mix, hyp, easeIO } from './util.js';
const { sin, cos, atan2, PI } = Math, UP = -PI / 2;

const pen = new Pen(), INK = '#05030c';
/** rises and settles once: 0 before `from`, 1 halfway, 0 again after `len` */
const hump = (c, from, len) => { const k = (c - from) / len; return k > 0 && k < 1 ? sin(k * PI) : 0; };
/** waits on one side, turns round, winds up, then crosses to the other side. half: how far from the middle */
const cross = (t, every, go, len, half) => { const n = t / every | 0, c = t % every, s = n % 2 ? 1 : -1, k = clamp((c - go) / len, 0, 1); return { x: lerp(s, -s, k) * half, rot: (s > 0 ? PI : 0) - PI * (1 - easeIO(clamp(c / 0.45, 0, 1))), wind: k ? 0 : clamp((c - go + 0.7) / 0.7, 0, 1), air: sin(k * PI) }; };

/** id: [how many units tall the picture is, (put, t, W) => …]. Moves follow the ones in the game; put(type, x, y, rot, scale, o) draws one figure, (0,0) is the middle, W the width in units. */
const SCENE = {
  frog: [84, (put, t) => { const m = cross(t, 2.5, 1.7, 0.36, 22); put('frog', m.x, 4 - m.air * 9, m.rot, 1 + m.air * 0.14, { leg: m.air, wind: m.wind }); }],
  moth: [72, (put, t) => put('moth', sin(t * 0.9) * 20, sin(t * 1.8) * 7 - 2, UP + cos(t * 0.9) * 0.45)],
  lantern: [92, (put, t) => put('lantern', sin(t * 0.8) * 9, sin(t * 2) * 3.5 - 6, 0, 1, { wind: hump(t % 3.2, 1.4, 1.1) })],
  spinner: [76, (put, t) => put('spinner', -cos(t * 1.6) * 14, 0, 7 * t - 3 * sin(t * 1.6))],
  box: [92, (put, t, W, lit) => { const w = hump(t % 3.4, 1.6, 1); put('box', sin(w * 30) * w, 1, 0, 1, { wind: w }); if (lit) put((p) => { for (let i = -4; i <= 4; i++) p.quad(0xfff3d8, 0, i * 9 - 3, -1, i * 9 + 3, -1, i * 9 + 3, 1, i * 9 - 3, 1); }, 0, 1, -PI / 4); }],
  pouch: [72, (put, t) => put('pouch', sin(t * 1.3) * 7, cos(t * 1.1) * 4, 0, 1, { wind: hump(t % 3.6, 1.8, 1.1) })],
  brolly: [88, (put, t) => { const c = t % 4.6; put('brolly', sin(t * 0.8) * 7, 0, UP + sin(t * 0.7) * 0.5, 1, { open: 1 - 0.9 * clamp((c - 2.4) / 0.4, 0, 1) * clamp((4.4 - c) / 0.3, 0, 1) }); }],
  kite: [114, (put, t) => { const q = [-1, 1].map((s) => [s * (35 + sin(t * 1.1) * 4), -18 + sin(t * 1.7 + s) * 6]), [a, b] = q, h = clamp(hump(t % 3.4, 1.7, 1.2) * 2, 0, 1); put((p) => p.quad(mix(0xfff1cf, 0xff4b2e, h), 0, 0, -1 - h, hyp(b[0] - a[0], b[1] - a[1]), -1 - h, hyp(b[0] - a[0], b[1] - a[1]), 1 + h, 0, 1 + h), a[0], a[1], atan2(b[1] - a[1], b[0] - a[0])); q.forEach(([x, y], i) => put('kite', x, y, UP + sin(t * 1.3 + i * 2) * 0.16, 1, { alt: i, t: t + i })); }],
  shade: [104, (put, t, W) => { const m = cross(t, 2.8, 2, 0.24, Math.min(W / 2 - 46, 88)); put('shade', m.x, sin(t * 2.4) * 3, m.rot, 0.9, { dash: m.air, wind: m.wind }); }],
  toad: [190, (put, t) => { const c = t % 4.2, a = hump(c, 2.9, 0.6); put('toad', 0, -1 + a * 8, PI / 2 + sin(t * 0.7) * 0.2, 0.96, { wind: hump(c, 0.8, 2), leg: a * 0.55 }); }],
  dragon: [216, (put, t, W) => { const A = W / 2 - 62, at = (u) => [A * sin(u), 44 * sin(2 * u)], dir = (u) => [A * cos(u), 88 * cos(2 * u)], line = []; let u = t * 0.62; for (let i = 0; i < 10; i++) { const [x, y] = at(u), [vx, vy] = dir(u); line.push([x, y, atan2(vy, vx)]); for (let j = 0; j < 3; j++) { const [a, b] = dir(u); u -= (i ? 27 : 34) / 3 / hyp(a, b); } } for (let i = 9; i > 0; i--) put('seg', ...line[i], 0.92, { i }); put('dragon', ...line[0], 0.95, { wind: hump(t % 3, 1.4, 1) }); }],
  koi: [210, (put, t, W) => { const A = Math.min(W / 2 - 78, 104), B = 38; for (const i of [0, 1]) { const a = t * 0.75 + i * PI; put('koi', A * cos(a), B * sin(a) - 3, atan2(B * cos(a), -A * sin(a)), 0.95, { alt: i, t: t + i }); } }],
  kiteking: [230, (put, t) => put('kiteking', sin(t * 0.7) * 14, -33 + sin(t * 1.4) * 6, UP + sin(t * 0.9) * 0.14, 0.92)],
  folder: [208, (put, t, W) => { const X = Math.min(W / 2 - 52, 132), c = t % 4; for (const s of [-1, 1]) put('hand', s * X, -21 + sin(t * 1.3 + s) * 9, PI / 2 - s * 0.16, 0.92, { side: s, fist: hump(c, s > 0 ? 1 : 2.2, 1.1) }); put('mask', 0, 17 + sin(t * 1.1) * 4, 0, 1, { wind: hump(c, 1, 2.3) }); }],
};

/** 菁英: what the outlines mean. The colours are the ones seen on the field, after its light and shade */
export const ELITES = [
  { id: 'swift', name: '藍色輪廓', desc: '速度是 1.4 倍', col: '#68aaf2' }, { id: 'ply', name: '紅色輪廓', desc: '多 1 到 2 點血', col: '#e56c78' },
  { id: 'gold', name: '金色輪廓', desc: '多掉 6 個燈火', col: '#e6a24a' }, { id: 'ward', name: '旋轉光圈', desc: '擋下第一刀', col: '#fff3d8' },
];
/** a frog hopping on the spot, to wear the outlines */
const HOP = [74, (put, t) => { const a = hump(t % 1.8, 1, 0.42); put('frog', 0, 1 - a * 5, UP, 1 + a * 0.05, { leg: a * 0.35 }); }];

/** everything there is to list, in the order it turns up */
export const MONS = Object.keys(TIPS).map((id) => { const c = CHAPTERS.find((q) => q.boss === id); return { id, name: TIPS[id][0], tip: TIPS[id][1], boss: c && c.id, sub: c && c.bossSub }; });
/** has the player met it? Bosses are noted under id + '2', and a cleared chapter counts for saves older than that */
export const met = (save, m) => !!(save.seen[m.id] || save.seen[m.id + '2'] || save.book[m.id] || (m.boss && (save.chapter > m.boss || Object.keys(save.stars).some((k) => k.startsWith(m.boss + '-')))));

/** one frame. lit: false draws only the black shadow. el: an entry of ELITES, drawn in place of the creature's own scene */
export function paint(cv, id, t, lit, el) {
  if (el && el.id === 'swift') t *= 1.4; const x = cv.getContext('2d'), [V, scene] = el ? HOP : SCENE[id], k = cv.height / V; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.lineJoin = 'round';
  const trace = (q) => { x.beginPath(); for (let i = 0; i < q.p.length; i += 2) x.lineTo(q.p[i], q.p[i + 1]); x.closePath(); }, at = (dy) => x.setTransform(k, 0, 0, k, cv.width / 2, cv.height / 2 + dy * k);
  scene((type, px, py, rot = 0, s = 1, o = {}) => {
    pen.reset(px, py, rot, s); typeof type === 'function' ? type(pen) : ART[type](pen, { t, rot, ph: 0, ...o }); const ps = pen.collect(), ew = typeof type === 'function' ? 0 : V * (!el ? 0.03 : el.id === 'ward' ? 0.045 : 0.085);
    if (!lit) { at(0); if (el) { x.strokeStyle = el.col; x.lineWidth = ew; for (const q of ps) { trace(q); x.stroke(); } } x.fillStyle = x.strokeStyle = INK; x.lineWidth = 1; for (const q of ps) { trace(q); x.fill(); x.stroke(); } return; }
    if (ew) { at(V * 0.035); x.fillStyle = 'rgba(12,6,34,.5)'; x.beginPath(); for (const q of ps) { const n = q.p.length; let a = 0; for (let i = 0; i < n; i += 2) a += q.p[i] * q.p[(i + 3) % n] - q.p[(i + 2) % n] * q.p[i + 1]; for (let i = 0; i < n; i += 2) { const j = a < 0 ? n - 2 - i : i; i ? x.lineTo(q.p[j], q.p[j + 1]) : x.moveTo(q.p[j], q.p[j + 1]); } x.closePath(); } x.fill(); } // all facets wound the same way, so the shadow is one even shape
    at(0); if (ew) { x.strokeStyle = el ? el.col : '#fff3d8'; x.lineWidth = ew; for (const q of ps) { trace(q); x.stroke(); } }
    for (const q of ps) { trace(q); x.fillStyle = css(q.s >= 0 ? mix(q.c, 0xffffff, Math.min(1, q.s * 0.4)) : mix(q.c, 0, Math.min(1, -q.s * 0.5))); x.fill(); }
  }, t, cv.width / k, lit);
  if (el) { at(0); if (el.id === 'ply') { x.fillStyle = '#ffe0a0'; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 4.5, 29, 3, 0, TAU); x.fill(); } } if (el.id === 'ward') { x.strokeStyle = '#d3ecff'; x.lineWidth = 2.6; for (let i = 0; i < 3; i++) { const a = t * 1.6 + i * TAU / 3; x.beginPath(); x.arc(0, 0, 29, a, a + 1.5); x.stroke(); } } }
}

/** keeps the pictures inside `root` moving, only those on screen, until the page is replaced */
export function animate(root) {
  const cs = [...root.querySelectorAll('canvas[data-m]')], io = new IntersectionObserver((l) => l.forEach((e) => (e.target.on = e.isIntersecting))); cs.forEach((c) => { c.on = true; io.observe(c); });
  let last = 0; const tick = (now) => {
    if (!cs[0].isConnected) { io.disconnect(); return; } requestAnimationFrame(tick); if (now - last < 30) return; last = now; const r = Math.min(window.devicePixelRatio || 1, 2);
    cs.forEach((c, i) => { if (!c.on) return; const w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } paint(c, c.dataset.m, now / 1000 + i * 1.3, c.dataset.lit === '1', ELITES.find((e) => e.id === c.dataset.el)); });
  }; requestAnimationFrame(tick);
}

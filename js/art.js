// Origami art. Every creature is a set of flat paper facets, so any of them can be cut along any line.
import { TAU, rgb, mix, clamp, rand, rng, css, lerp } from './util.js';

export class Pen {
  constructor() { this.d = new Float64Array(60000); this.stack = []; this.reset(0, 0, 0); }
  reset(x, y, rot = 0, sx = 1, sy = sx) { this.n = 0; this.count = 0; const c = Math.cos(rot), s = Math.sin(rot); this.m = [c * sx, s * sx, -s * sy, c * sy, x, y]; this.stack.length = 0; this.ox = x; this.oy = y; return this; }
  push(x, y, rot = 0, sx = 1, sy = sx) { const m = this.m; this.stack.push(m); const c = Math.cos(rot), s = Math.sin(rot), a = c * sx, b = s * sx, e = -s * sy, f = c * sy; this.m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * e + m[2] * f, m[1] * e + m[3] * f, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; return this; }
  pop() { this.m = this.stack.pop(); return this; }
  _h(n, c, s) { const d = this.d; d[this.n++] = n; d[this.n++] = c; d[this.n++] = s; this.count++; }
  _p(x, y) { const m = this.m, d = this.d; d[this.n++] = m[0] * x + m[2] * y + m[4]; d[this.n++] = m[1] * x + m[3] * y + m[5]; }
  tri(c, s, a, b, e, f, g, h) { this._h(3, c, s); this._p(a, b); this._p(e, f); this._p(g, h); return this; }
  quad(c, s, a, b, e, f, g, h, i, j) { this._h(4, c, s); this._p(a, b); this._p(e, f); this._p(g, h); this._p(i, j); return this; }
  ngon(c, s, x, y, r, n, rot = 0, sq = 1) { this._h(n, c, s); for (let i = 0; i < n; i++) { const a = rot + TAU * i / n; this._p(x + Math.cos(a) * r, y + Math.sin(a) * r * sq); } return this; }
  raw(p, m) { const q = p.p; this._h(q.length / 2, p.c, p.s); for (let i = 0; i < q.length; i += 2) { this.d[this.n++] = m[0] * q[i] + m[2] * q[i + 1] + m[4]; this.d[this.n++] = m[1] * q[i] + m[3] * q[i + 1] + m[5]; } }
  /** o: {sh, sa, edge, ew, flash, fc, a, dark} */
  emit(B, o = {}) {
    const d = this.d, N = this.n, a = o.a ?? 1, sh = o.sh ?? 8, ew = o.ew ?? 1.6, E = 90;
    if (sh > 0) { const k = rgb(0x0a0820, (o.sa ?? 0.42) * a); for (let i = 0; i < N;) { const n = d[i]; const p = i + 3; for (let j = 1; j < n - 1; j++) for (const q of [0, j, j + 1]) B.v(d[p + q * 2] + sh * 0.55, d[p + q * 2 + 1] + sh, 0, 0, k, E); i = p + n * 2; } }
    if (ew > 0) { const k = rgb(mix(o.edge ?? 0xfff3d8, o.fc ?? 0xffffff, o.flash ?? 0), a); for (let i = 0; i < N;) { const n = d[i], p = i + 3; let cx = 0, cy = 0; for (let j = 0; j < n; j++) { cx += d[p + j * 2]; cy += d[p + j * 2 + 1]; } cx /= n; cy /= n; for (let j = 1; j < n - 1; j++) for (const q of [0, j, j + 1]) { const x = d[p + q * 2], y = d[p + q * 2 + 1], l = Math.hypot(x - cx, y - cy) || 1; B.v(x + (x - cx) / l * ew, y + (y - cy) / l * ew, x * 0.011, y * 0.011, k, E); } i = p + n * 2; } }
    const ox = this.ox, oy = this.oy;
    for (let i = 0; i < N;) {
      const n = d[i], c = d[i + 1], s = d[i + 2], p = i + 3; let cx = 0, cy = 0; for (let j = 0; j < n; j++) { cx += d[p + j * 2]; cy += d[p + j * 2 + 1]; } cx /= n; cy /= n;
      let R = c >> 16, G = (c >> 8) & 255, Bl = c & 255; const f = o.flash ?? 0, fc = o.fc ?? 0xffffff, al = (a * 255) << 24;
      const vert = (q) => { const x = d[p + q * 2], y = d[p + q * 2 + 1]; const g = 1 + s * 0.42 + clamp((-(x - cx) * 0.5 - (y - cy) * 0.85) * 0.012, -0.16, 0.16); let r = R * g, gg = G * g, b = Bl * g; if (f) { r = lerp(r, fc >> 16, f); gg = lerp(gg, (fc >> 8) & 255, f); b = lerp(b, fc & 255, f); } B.v(x, y, (x - ox) * 0.011 + c * 1e-7, (y - oy) * 0.011, (al | (clamp(b, 0, 255) << 16) | (clamp(gg, 0, 255) << 8) | clamp(r, 0, 255)) >>> 0, E); };
      for (let j = 1; j < n - 1; j++) { vert(0); vert(j); vert(j + 1); } i = p + n * 2;
    }
  }
  collect() { const out = [], d = this.d; for (let i = 0; i < this.n;) { const n = d[i]; out.push({ c: d[i + 1], s: d[i + 2], p: Array.from(d.subarray(i + 3, i + 3 + n * 2)) }); i += 3 + n * 2; } return out; }
}

function clip(poly, px, py, nx, ny) { const q = poly.p, n = q.length / 2, out = []; for (let i = 0; i < n; i++) { const ax = q[i * 2], ay = q[i * 2 + 1], j = (i + 1) % n, bx = q[j * 2], by = q[j * 2 + 1]; const da = (ax - px) * nx + (ay - py) * ny, db = (bx - px) * nx + (by - py) * ny; if (da >= 0) out.push(ax, ay); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push(ax + (bx - ax) * t, ay + (by - ay) * t); } } return out.length >= 6 ? { c: poly.c, s: poly.s, p: out } : null; }
/** split facets by a line through (px,py) with direction (dx,dy) */
export function split(polys, px, py, dx, dy) { const nx = -dy, ny = dx, A = [], B = []; for (const p of polys) { const a = clip(p, px, py, nx, ny), b = clip(p, px, py, -nx, -ny); a && A.push(a); b && B.push(b); } return [A, B]; }

const sin = Math.sin, cos = Math.cos;
/* ---------- heroes (facing +x) ---------- */
export const HERO_ART = {
  swallow(p, t, o) { bird(p, t, o, { top: 0x2c3f86, top2: 0x3f5cb4, dark: 0x1b2558, belly: 0xf6ead0, mark: 0xe0452f, tail: 1 }); },
  crane(p, t, o) { bird(p, t, o, { top: 0xf4ecdc, top2: 0xffffff, dark: 0x2a2a38, belly: 0xf7f1e3, mark: 0xd8362c, tail: 0.55, span: 1.22, neck: 1 }); },
  bat(p, t, o) { bird(p, t, o, { top: 0x6b2f58, top2: 0x94406f, dark: 0x35183a, belly: 0xd98a86, mark: 0xffc04a, tail: 0.35, span: 1.05, jag: 1 }); },
  owl(p, t, o) { bird(p, t, o, { top: 0x8a5a34, top2: 0xb98147, dark: 0x4f3220, belly: 0xf2dcb0, mark: 0xffc94d, tail: 0.5, span: 1, fat: 1 }); },
  shade(p, t, o) { bird(p, t, o, { top: 0x2a1c3c, top2: 0x3d2a58, dark: 0x140d20, belly: 0x57406e, mark: 0xff4a3a, tail: 1 }); },
};
function bird(p, t, { flap = 0, dash = 0, open = 0.5 }, k) {
  const f = 0.62 + 0.38 * cos(flap), sp = (k.span || 1) * lerp(f, 0.55, dash), sw = lerp(0, 14, dash), T = k.tail, fat = k.fat ? 1.35 : 1;
  for (const s of [-1, 1]) {
    // scissor tail
    const a = (0.1 + open * 0.34) * s; p.push(-10, 0, a); p.tri(k.dark, 0.1, 4, 0, -34 * T - 4, -3.5 * s, -12, 4 * s); p.tri(k.top, 0.25 * s, 4, 0, -12, 4 * s, -5, 6 * s); p.pop();
    // wings
    const w = s * sp;
    if (k.jag) { p.tri(k.top2, 0.12 - 0.2 * s, 10, 3 * s, -2, 30 * w, -4 - sw, 4 * s); p.tri(k.top, -0.1 * s, -2, 30 * w, -14 - sw, 26 * w, -4 - sw, 4 * s); p.tri(k.dark, 0.1, -14 - sw, 26 * w, -18 - sw, 13 * w, -4 - sw, 4 * s); }
    else { p.quad(k.top2, 0.1 - 0.22 * s, 12, 3 * s, 3 - sw * 0.5, 20 * w, -10 - sw, 21 * w, -7, 4 * s); p.tri(k.top, -0.05 - 0.15 * s, 3 - sw * 0.5, 20 * w, -22 - sw * 1.4, 40 * w, -10 - sw, 21 * w); p.tri(k.dark, 0.15, -10 - sw, 21 * w, -20 - sw, 24 * w, -7, 4 * s); }
  }
  if (k.neck) { p.quad(k.belly, 0, 14, -4, 30, -1.8, 30, 1.8, 14, 4); p.tri(k.mark, 0, 28, -3, 28, 3, 34, 0); p.tri(k.dark, 0.2, 33, -1.4, 33, 1.4, 41, 0); }
  else { p.tri(k.dark, 0.3, 19, -3, 19, 3, 27, 0); }
  p.quad(k.top, 0.28, 21, 0, 8, -8 * fat, -14, 0, 8, 0); p.quad(k.top, -0.12, 21, 0, 8, 0, -14, 0, 8, 8 * fat);
  if (k.fat) { for (const s of [-1, 1]) { p.ngon(k.belly, 0, 12, 5.4 * s, 5, 6); p.ngon(k.dark, 0, 13, 5.2 * s, 2.4, 6); } p.tri(k.mark, 0, 17, -2, 17, 2, 23, 0); }
  else { p.tri(k.mark, 0.05, 20, -2.6, 20, 2.6, 11, 0); p.tri(k.belly, 0, 11, -4, 11, 4, 2, 0); }
}

/* ---------- enemies (facing +x). o:{t, wind(0..1), open, look, hp} ---------- */
export const ART = {
  frog(p, o) {
    const l = o.leg || 0, w = o.wind || 0, a = 0x6aa84f, b = 0x8cc764, c = 0x3f7a45;
    for (const s of [-1, 1]) { p.quad(c, 0.1 * s, -4, 7 * s, -14 - l * 16, 17 * s, -22 - l * 22, 13 * s + l * 3 * s, -10, 3 * s); p.tri(b, -0.1, -14 - l * 16, 17 * s, -8 - l * 22, 25 * s, -22 - l * 22, 13 * s); p.tri(b, -0.2, 9, 9 * s, 20 + l * 8, 19 * s, 5, 14 * s); }
    const k = 1 + w * 0.16; p.quad(a, 0.25, 20, 0, 2, -15 * k, -17, 0, 2, 0); p.quad(a, -0.15, 20, 0, 2, 0, -17, 0, 2, 15 * k); p.tri(b, 0.2, 20, 0, 7, -10, 7, 0); p.tri(b, -0.05, 20, 0, 7, 0, 7, 10);
    for (const s of [-1, 1]) { p.ngon(0xfff3d0, 0, 10, 8.5 * s, 4.6, 6); p.ngon(0x1c1830, 0, 11.4, 8.5 * s, 2.3, 5); }
  },
  moth(p, o) {
    const f = 0.35 + 0.65 * Math.abs(cos(o.t * 13 + (o.ph || 0))), a = 0xe9a98f, b = 0xf6d1ae, c = 0xb8626a;
    for (const s of [-1, 1]) { const w = s * f; p.quad(a, 0.1 * s, 7, 2 * s, 10, 24 * w, -4, 22 * w, -5, 2 * s); p.tri(b, 0, 7, 9 * w, 8, 20 * w, 0, 14 * w); p.tri(c, 0.15 * s, -4, 3 * s, -5, 17 * w, -18, 14 * w); }
    p.quad(0x5b3346, 0.2, 14, 0, 0, -4, -15, 0, 0, 4); p.tri(0xfff0d0, 0, 12, -2.5, 20, -8, 9, -1); p.tri(0xfff0d0, 0, 12, 2.5, 20, 8, 9, 1);
  },
  lantern(p, o) {
    const w = o.wind || 0, c1 = mix(0xe2502e, 0xffc34a, w * 0.6), k = 1 + w * 0.12 + 0.03 * sin(o.t * 5);
    p.push(0, 0, -o.rot || 0); p.quad(0x3a2230, 0, -8, -26, 8, -26, 10, -19, -10, -19); p.quad(0x3a2230, 0, -9, 18, 9, 18, 7, 24, -7, 24);
    const X = [-21, -12, -4, 4, 12, 21]; for (let i = 0; i < 5; i++) { const a = X[i] * k, b = X[i + 1] * k, h0 = i === 0 ? 9 : 20, h1 = i === 4 ? 9 : 20; p.quad(i % 2 ? mix(c1, 0xffe0a0, 0.28) : c1, (2 - i) * 0.09, a, -h0, b, -h1, b, h1, a, h0); }
    p.tri(0x2b1428, 0, -11, -5, -3, -1, -11, 2); p.tri(0x2b1428, 0, 11, -5, 3, -1, 11, 2); p.quad(0x2b1428, 0, -7, 8, 0, 6 - w * 3, 7, 8, 0, 11 + w * 4); p.tri(0xd8a23c, 0, -3, 24, 3, 24, 0, 37 + sin(o.t * 4) * 2); p.pop();
  },
  spinner(p, o) { const cs = [0x3f8fb8, 0x7cc5d6, 0xf0c25a, 0xe2703f]; for (let i = 0; i < 4; i++) { p.push(0, 0, i * TAU / 4); p.tri(cs[i % 2 ? 2 : 0], 0.15, 0, 0, 27, -2, 19, 15); p.tri(cs[i % 2 ? 3 : 1], -0.1, 0, 0, 27, -2, 12, -13); p.pop(); } p.ngon(0xfff3d8, 0, 0, 0, 6, 6); p.ngon(0xc7362f, 0, 0, 0, 3, 6); },
  box(p, o) {
    const w = o.wind || 0, a = 0xc4935a, b = 0xdcb27a, c = 0x9a6c3e, e = 23 + w * 3; p.push(0, 0, -o.rot || 0);
    p.quad(b, -0.1, -e, -e, e, -e, e * 0.8, -e - 9 - w * 6, -e * 0.8, -e - 9 - w * 6); p.quad(c, 0, -e, e, e, e, e * 0.8, e + 7, -e * 0.8, e + 7);
    p.quad(a, 0.12, -e, -e, 0, -e, 0, e, -e, e); p.quad(a, -0.06, 0, -e, e, -e, e, e, 0, e); p.quad(b, 0.05, -e, -4, e, -4, e, 4, -e, 4);
    p.quad(0x2a1a22, 0, -14, -14, -4, -12, -4, -7, -14, -8); p.quad(0x2a1a22, 0, 14, -14, 4, -12, 4, -7, 14, -8); p.ngon(0xffd36a, 0, -8, -10.4, 2, 5); p.ngon(0xffd36a, 0, 8, -10.4, 2, 5); p.pop();
  },
  pouch(p, o) {
    const w = o.wind || 0, k = 1 + 0.05 * sin(o.t * 6) + w * 0.34 + w * 0.08 * sin(o.t * 50), a = mix(0x3b2a63, 0xff5a3c, w * 0.8), b = mix(0x5b3f92, 0xffa24a, w * 0.8); p.push(0, 0, 0, k, k);
    for (let i = 0; i < 7; i++) { const q = i * TAU / 7, r = (i + 1) * TAU / 7; p.tri(i % 2 ? a : b, 0.18 * cos(q + 2), 0, 0, cos(q) * 19, sin(q) * 19, cos(r) * 19, sin(r) * 19); }
    p.tri(0xe9c46a, 0, -5, 0, 5, 0, 0, -11); p.tri(0xe9c46a, -0.2, -5, 0, 5, 0, 0, 9); p.ngon(0xffe9b0, 0, 0, 0, 4, 6); p.pop();
  },
  brolly(p, o) {
    const q = o.open ?? 1, R = lerp(13, 34, q), A = 0xc23a4b, B = 0xf4e3c4; for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + o.t * 0.4, b = (i + 1) * TAU / 10 + o.t * 0.4; p.tri(i % 2 ? A : B, 0.16 * cos(a + 2.2), 0, 0, cos(a) * R, sin(a) * R, cos(b) * R, sin(b) * R); }
    p.ngon(0x3a2230, 0, 0, 0, 5, 8); p.ngon(0xffcf5a, 0, 0, 0, 2.6, 6); if (q < 0.7) { p.ngon(0xfff3d0, 0, 7, -4, 3, 6); p.ngon(0xfff3d0, 0, 7, 4, 3, 6); }
  },
  kite(p, o) { const a = o.alt ? 0x3b8f88 : 0xd9703a, b = o.alt ? 0x7fd0b8 : 0xf7b65a; p.tri(a, 0.2, 27, 0, 3, -20, 3, 0); p.tri(b, -0.05, 27, 0, 3, 0, 3, 20); p.tri(b, 0.05, 3, -20, -24, 0, 3, 0); p.tri(a, -0.2, 3, 0, -24, 0, 3, 20); p.ngon(0xfff3d8, 0, 10, 0, 5, 4); p.ngon(0x1c1830, 0, 11, 0, 2.6, 5); for (let i = 1; i < 4; i++) { const y = sin(o.t * 6 - i) * 4 * i * 0.6; p.tri(i % 2 ? a : b, 0, -20 - i * 10, y, -28 - i * 10, y - 5, -28 - i * 10, y + 5); } },
  shade(p, o) { HERO_ART.shade(p, o.t, { flap: o.t * 9, dash: o.dash || 0, open: 0.4 + (o.wind || 0) * 0.6 }); },
  toad(p, o) {
    const w = o.wind || 0, l = o.leg || 0, a = 0x7d6a3a, b = 0xb99a4a, c = 0x4c4a2c, g = 0xe6c86a;
    for (const s of [-1, 1]) { p.quad(c, 0.1 * s, -14, 26 * s, -48 - l * 34, 52 * s, -66 - l * 40, 34 * s, -34, 12 * s); p.tri(b, -0.15, -48 - l * 34, 52 * s, -30 - l * 40, 74 * s, -66 - l * 40, 34 * s); p.quad(c, 0.2, 26, 30 * s, 52 + l * 18, 56 * s, 40 + l * 18, 62 * s, 14, 38 * s); }
    const k = 1 + w * 0.12 + 0.02 * sin(o.t * 3); p.quad(a, 0.3, 58, 0, 18, -46 * k, -52, -20, 0, 0); p.quad(a, 0, 18, -46 * k, -26, -42 * k, -52, -20, 0, 0); p.quad(a, -0.12, 58, 0, 0, 0, -52, 20, 18, 46 * k); p.quad(a, -0.25, 18, 46 * k, 0, 0, -52, 20, -26, 42 * k); p.quad(a, 0, 0, 0, -52, -20, -60, 0, -52, 20);
    for (let i = 0; i < 6; i++) { const X = -34 + (i % 3) * 21, Y = (i < 3 ? -1 : 1) * (13 + (i % 2) * 9); p.tri(b, 0.2, X - 8, Y, X + 5, Y - 7, X + 5, Y); p.tri(c, 0.2, X - 8, Y, X + 5, Y, X + 5, Y + 7); }
    p.tri(g, 0.1, 58, 0, 32, -24, 34, 0); p.tri(g, -0.1, 58, 0, 34, 0, 32, 24);
    for (const s of [-1, 1]) { p.ngon(0xfff0c0, 0, 30, 26 * s, 12, 8); p.ngon(o.rage ? 0xd8362c : 0x241a30, 0, 33, 26 * s, 6.5, 6); p.ngon(0xffffff, 0, 35, 24 * s, 2, 4); }
  },
  seg(p, o) { const a = o.i % 2 ? 0x4f9a5a : 0x73bd6b, b = 0x2d6b48; for (const s of [-1, 1]) { const q = sin(o.t * 12 + o.i) * 6; p.tri(0xd6b75a, 0.1, 4, 14 * s, -6, 14 * s, q - 6, 33 * s); } p.quad(a, 0.22, 19, -7, 0, -21, -19, -8, 0, 0); p.quad(a, -0.15, 19, 7, 0, 0, -19, 8, 0, 21); p.quad(b, 0.2, 19, -7, 0, 0, 19, 7, 23, 0); p.quad(b, 0, -19, -8, 0, 0, -19, 8, -23, 0); },
  dragon(p, o) {
    const w = o.wind || 0, a = 0x2f8a5c, b = 0x8fd07a, g = 0xf0c65a, j = 6 + w * 9;
    for (const s of [-1, 1]) { p.tri(g, 0.1, -8, 16 * s, -46, 30 * s, -16, 8 * s); p.tri(0xd6452f, 0, 8, 22 * s, -30, 46 * s, -10, 16 * s); p.quad(b, 0.15 * -s, 10, 4 * s, 46, j * s, 40, (j + 11) * s, 6, 24 * s); p.tri(0xfff3d8, 0, 44, j * s, 38, (j + 1) * s, 40, (j - 6) * s); p.quad(g, 0, 40, (j + 8) * s, 58, (j + 22) * s + sin(o.t * 5) * 5, 56, (j + 25) * s + sin(o.t * 5) * 5, 34, (j + 10) * s); }
    p.quad(a, 0.25, 34, 0, 8, -24, -28, -14, -10, 0); p.quad(a, -0.12, 34, 0, -10, 0, -28, 14, 8, 24); p.tri(b, 0.1, 34, 0, 2, -9, 2, 9);
    for (const s of [-1, 1]) { p.ngon(0xfff3d0, 0, 14, 13 * s, 6.5, 6); p.ngon(0xc7362f, 0, 16, 13 * s, 3.4, 5); }
  },
  koi(p, o) {
    // alt 1 = the dark one; alt 2 = both fused, half light and half dark
    const W = o.alt === 1 ? 0x262238 : 0xf7f0e2, W2 = o.alt ? 0x262238 : W, M = o.alt === 2 ? 0xffc94d : o.alt ? 0xf3ead8 : 0xd9402e, sw = (i) => sin(o.t * 6 - i * 0.9) * (3 + i * 3.4);
    const pt = [[46, 0], [26, 17], [2, 22], [-22, 16], [-44, 7]], q = [0, 0.3, 1, 2, 3].map(sw);
    p.tri(M, 0.2, -42, q[4], -78, q[4] - 24 + q[3], -60, q[4]); p.tri(W, -0.2, -42, q[4], -60, q[4], -78, q[4] + 24 + q[3]);
    for (const s of [-1, 1]) { p.tri(M, 0.15 * -s, 22, 14 * s, 2, 44 * s + q[1], -4, 18 * s); p.tri(W, 0, -14, 14 * s, -30, 30 * s + q[2], -32, 12 * s + q[2]); }
    for (let i = 0; i < 4; i++) { const [x0, h0] = pt[i], [x1, h1] = pt[i + 1]; p.quad(W, 0.2 - i * 0.05, x0, q[i], x0, q[i] - h0, x1, q[i + 1] - h1, x1, q[i + 1]); p.quad(W2, -0.1 - i * 0.03, x0, q[i], x1, q[i + 1], x1, q[i + 1] + h1, x0, q[i] + h0); }
    p.tri(M, 0.1, 30, -12, 10, -18, 14, 2); p.tri(M, 0, -4, 16 + q[2], -26, 8 + q[2], -10, -6 + q[2]); p.tri(M, 0.1, 6, 5, 18, 12, -2, 12); for (const s of [-1, 1]) p.ngon(o.alt ? 0xffcf5a : 0x1c1830, 0, 32, 10 * s, 3.2, 6);
  },
  kiteking(p, o) {
    const a = 0xd64532, b = 0xf5b94e, c = 0x2f4b8f, d = 0xf6ead0, f = sin(o.t * 3) * 4; for (const s of [-1, 1]) { p.quad(c, 0.2 * -s, 20, 10 * s, 34, 88 * s + f, 4, 104 * s + f, -16, 14 * s); p.quad(b, 0.1, -16, 14 * s, 4, 104 * s + f, -20, 92 * s + f, -30, 20 * s); p.tri(d, 0, 18, 32 * s, 24, 70 * s + f, 4, 52 * s); p.tri(a, 0.1 * s, -34, 8 * s, -96, 40 * s + f, -60, 6 * s); for (let i = 0; i < 3; i++) p.tri(i % 2 ? b : a, 0, -90 - i * 14, 38 * s + f + sin(o.t * 7 - i) * 5, -104 - i * 14, 32 * s + f + sin(o.t * 7 - i) * 5, -104 - i * 14, 45 * s + f + sin(o.t * 7 - i) * 5); }
    p.quad(a, 0.25, 62, 0, 14, -30, -62, 0, 14, 0); p.quad(a, -0.12, 62, 0, 14, 0, -62, 0, 14, 30); p.tri(b, 0.1, 62, 0, 34, -14, 34, 14); p.tri(c, 0.4, 76, 0, 56, -6, 56, 6); for (const s of [-1, 1]) { p.ngon(d, 0, 30, 12 * s, 7, 6); p.ngon(0x1c1830, 0, 32, 11 * s, 3.6, 5); }
  },
  hand(p, o) { const m = o.side, a = 0xe9dcc6, b = 0xb59a86, w = o.fist || 0; p.quad(0x4a2f6b, 0.1, -22, -20, -58, -30, -58, 30, -22, 20); p.quad(0xd8a23c, 0, -22, -21, -30, -23, -30, 23, -22, 21); p.quad(a, 0.2, 24, -25, -24, -21, -24, 0, 24, 0); p.quad(a, -0.12, 24, 0, -24, 0, -24, 21, 24, 25); for (let i = 0; i < 4; i++) { const y = -19 + i * 12.6, l = [32, 40, 38, 28][m > 0 ? i : 3 - i] * (1 - w * 0.55); p.quad(i % 2 ? a : mix(a, b, 0.35), 0.1, 22, y - 5.4, 22 + l, y - 3.6, 22 + l, y + 3.6, 22, y + 5.4); p.tri(b, 0, 22 + l, y - 3.6, 22 + l + 11 * (1 - w), y, 22 + l, y + 3.6); } p.quad(b, 0.1, -8, 21 * m, 16, 46 * m * (1 - w * 0.4), 24, 38 * m * (1 - w * 0.4), 14, 19 * m); },
  mask(p, o) {
    const w = o.wind || 0, a = 0xf3ead8, b = 0xcdbba6, r = 0xc7362f; p.push(0, 0, -o.rot || 0);
    for (let i = 0; i < 9; i++) { const q = Math.PI + i * Math.PI / 8, l = 88 + sin(o.t * 2 + i) * 5 + (i % 2) * 14; p.tri(i % 2 ? 0x4a2f6b : 0x6a478f, 0.15 * cos(q), cos(q - 0.17) * 42, sin(q - 0.17) * 42, cos(q + 0.17) * 42, sin(q + 0.17) * 42, cos(q) * l, sin(q) * l); }
    p.quad(a, 0.22, 0, -52, -46, -28, -40, 22, 0, 0); p.quad(a, 0, 0, -52, 0, 0, 40, 22, 46, -28); p.tri(b, 0.3, -40, 22, 0, 62, 0, 0); p.tri(b, 0, 40, 22, 0, 0, 0, 62); p.tri(0xffcf5a, 0.1, 0, -46, -10, -30, 10, -30); p.tri(r, 0, 0, -18, -10, -30, 10, -30);
    for (const s of [-1, 1]) { p.quad(0x1b1026, 0, 8 * s, -4, 34 * s, -14 - w * 4, 30 * s, 2 + w * 3, 12 * s, 4); p.ngon(o.rage ? 0xff5236 : 0xffcf5a, 0, 21 * s, -4, 3.6 + w * 2, 6); p.tri(r, 0, 12 * s, 9, 30 * s, 9, 18 * s, 34); } p.quad(0x1b1026, 0, -11, 34, 0, 30 - w * 2, 11, 34, 0, 39 + w * 8); p.pop();
  },
  scrap(p, o) { p.quad(0xf3e6cc, 0.1, -12, -10, 11, -13, 13, 9, -10, 12); },
};

/* ---------- paper light-box backdrops ---------- */
export const THEMES = {
  alley: { deep: 0xf2b45c, floor: 0x5a4a86, floor2: 0x3c3568, layers: [0x7a5f9c, 0x5c4a86, 0x43386f, 0x2e2857], front: 0x1a1638, amb: [0.8, 0.72, 0.92], vig: [0.04, 0.02, 0.1] },
  bamboo: { deep: 0xe9e08a, floor: 0x3f7a6a, floor2: 0x255650, layers: [0x5c9a76, 0x427d66, 0x2f6055, 0x1f4644], front: 0x112c2f, amb: [0.74, 0.84, 0.78], vig: [0.01, 0.07, 0.08] },
  pond: { deep: 0xe6f1ea, floor: 0x8fb0b4, floor2: 0x5b8291, layers: [0x7ba2ad, 0x5a8298, 0x42657f, 0x2d4a65], front: 0x192c45, amb: [0.72, 0.76, 0.84], vig: [0.02, 0.05, 0.12] },
  sky: { deep: 0xffd9a0, floor: 0xd9826a, floor2: 0xa4566c, layers: [0xe08a78, 0xb96677, 0x8d4f74, 0x643c68], front: 0x3f2750, amb: [0.7, 0.6, 0.68], vig: [0.12, 0.03, 0.12] },
  palace: { deep: 0xffc95e, floor: 0x7c2f45, floor2: 0x501f3b, layers: [0xa8434e, 0x7d3049, 0x592542, 0x3b1a38], front: 0x220f2b, amb: [0.8, 0.66, 0.78], vig: [0.08, 0.01, 0.06] },
};
export function paintBackdrop(key, W, H) {
  const th = THEMES[key], M = 30, w = W + M * 2, h = H + M * 2, S = Math.min(2, 2000 / Math.max(w, h)), R = rng(key.length * 977 + key.charCodeAt(0)); const mk = () => { const c = document.createElement('canvas'); c.width = w * S | 0; c.height = h * S | 0; const x = c.getContext('2d'); x.scale(S, S); return [c, x]; };
  const [cf, x] = mk(); const cx = w / 2, cy = h / 2; let g = x.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.62); g.addColorStop(0, css(th.floor)); g.addColorStop(1, css(th.floor2)); x.fillStyle = g; x.fillRect(0, 0, w, h);
  const shadow = (b, o, a = 0.45) => { x.shadowColor = `rgba(6,4,24,${a})`; x.shadowBlur = b * S; x.shadowOffsetX = o * 0.5 * S; x.shadowOffsetY = o * S; };
  const poly = (pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
  const L = (c, t) => css(t > 0 ? mix(c, 0xffffff, t) : mix(c, 0x000000, -t));
  // ---- floor motifs (low contrast) ----
  if (key === 'alley') { shadow(3, 1.5, 0.35); for (let r = 0, y = 10; y < h; y += 46, r++) for (let X = (r % 2) * -40; X < w; X += 80) { const q = R() * 0.09 - 0.045; x.fillStyle = L(mix(th.floor, th.floor2, Math.min(1, Math.hypot(X + 38 - cx, y + 21 - cy) / (h * 0.55))), q); poly([[X + 2 + R() * 3, y + 2 + R() * 2], [X + 76 - R() * 3, y + 2 + R() * 3], [X + 77 - R() * 2, y + 42 - R() * 2], [X + 2 + R() * 2, y + 43 - R() * 3]]); x.fill(); } }
  if (key === 'bamboo') { shadow(4, 2, 0.3); for (let i = 0; i < 26; i++) { const X = R() * w, Y = R() * h, r = 24 + R() * 46; x.fillStyle = L(mix(th.floor, th.floor2, R() * 0.5), R() * 0.08); x.beginPath(); for (let k = 0; k <= 10; k++) { const a = k * TAU / 10, q = r * (0.85 + R() * 0.2); x.lineTo(X + cos(a) * q, Y + sin(a) * q * 0.9); } x.fill(); } for (let i = 0; i < 70; i++) { const X = R() * w, Y = R() * h, a = R() * TAU, l = 9 + R() * 14; x.fillStyle = L(i % 5 ? 0x5c9a78 : 0xc9c178, -0.12 + R() * 0.1); poly([[X, Y], [X + cos(a + 0.25) * l * 0.55, Y + sin(a + 0.25) * l * 0.55], [X + cos(a) * l, Y + sin(a) * l], [X + cos(a - 0.25) * l * 0.55, Y + sin(a - 0.25) * l * 0.55]]); x.fill(); } }
  if (key === 'pond') { shadow(0, 0, 0); x.lineWidth = 1.6; for (let i = 0; i < 16; i++) { const X = R() * w, Y = R() * h, n = 2 + (R() * 4 | 0); for (let k = 1; k <= n; k++) { x.strokeStyle = `rgba(240,250,250,${0.16 - k * 0.02})`; x.beginPath(); x.ellipse(X, Y, k * 17, k * 13, 0, R(), R() + 5); x.stroke(); } } shadow(6, 4, 0.4); for (let i = 0; i < 13; i++) { const e = i / 13 * TAU, X = cx + cos(e) * w * (0.36 + R() * 0.1), Y = cy + sin(e) * h * (0.38 + R() * 0.08), r = 16 + R() * 20, a = R() * TAU; x.fillStyle = L(0x5d9a86, -0.15 + R() * 0.2); x.beginPath(); x.moveTo(X, Y); x.arc(X, Y, r, a, a + 5.7); x.fill(); if (i % 4 === 0) for (let k = 0; k < 8; k++) { const q = k * TAU / 8; x.fillStyle = L(0xf2b7bd, k % 2 ? 0.2 : 0); poly([[X, Y], [X + cos(q - 0.3) * 9, Y + sin(q - 0.3) * 9], [X + cos(q) * 16, Y + sin(q) * 16], [X + cos(q + 0.3) * 9, Y + sin(q + 0.3) * 9]]); x.fill(); } } }
  if (key === 'sky') { shadow(12, 6, 0.22); for (let i = 0; i < 15; i++) { const X = R() * w, Y = i / 15 * h + R() * 40, k = 0.7 + R() * 0.9; x.fillStyle = L(mix(th.floor, th.deep, 0.12 + R() * 0.24), 0); x.beginPath(); x.moveTo(X - 80 * k, Y + 16 * k); x.lineTo(X + 80 * k, Y + 16 * k); x.arc(X + 58 * k, Y, 20 * k, 1, -1.8, true); x.arc(X + 20 * k, Y - 14 * k, 27 * k, 0.2, -2.6, true); x.arc(X - 24 * k, Y - 8 * k, 24 * k, 0, -2.6, true); x.arc(X - 60 * k, Y + 2 * k, 16 * k, 0, -4, true); x.fill(); } }
  if (key === 'palace') { shadow(0, 0, 0); const u = 58; for (let i = -1; i < w / u + 1; i++) for (let j = -1; j < h / u + 1; j++) { const X = i * u, Y = j * u, s = (i % 2 ? 1 : -1) * 13, s2 = -s, f = mix(th.floor, th.floor2, Math.min(1, Math.hypot(X - cx, Y - cy) / (h * 0.55))); x.fillStyle = L(f, (i + j) % 2 ? 0.055 : -0.09); poly([[X, Y + s], [X + u, Y + s2], [X + u, Y + u + s2], [X, Y + u + s]]); x.fill(); } x.strokeStyle = 'rgba(255,205,110,.17)'; x.lineWidth = 2; for (const r of [92, 100, 168]) { x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); } for (let k = 0; k < 24; k++) { const a = k * TAU / 24; x.beginPath(); x.moveTo(cx + cos(a) * 104, cy + sin(a) * 104); x.lineTo(cx + cos(a + 0.13) * 164, cy + sin(a + 0.13) * 164); x.stroke(); } }
  shadow(0, 0, 0); g = x.createRadialGradient(cx, cy * 0.94, 0, cx, cy, Math.max(w, h) * 0.48); g.addColorStop(0, css(th.deep, 0.34)); g.addColorStop(1, css(th.deep, 0)); x.fillStyle = g; x.fillRect(0, 0, w, h);
  // ---- stacked cut-paper frames: each one is a sheet with a hole ----
  const hole = (c, ins, seed) => { const r = rng(seed * 131 + 7), pts = []; const st = key === 'pond' ? 26 : key === 'sky' ? 44 : key === 'palace' ? 30 : key === 'bamboo' ? 24 : 38; const per = [[ins, ins, w - ins, ins], [w - ins, ins, w - ins, h - ins], [w - ins, h - ins, ins, h - ins], [ins, h - ins, ins, ins]];
    c.moveTo(-60, -60); c.lineTo(w + 60, -60); c.lineTo(w + 60, h + 60); c.lineTo(-60, h + 60); c.closePath();
    per.forEach(([a, b, d, e], side) => { const l = Math.hypot(d - a, e - b), n = Math.round(l / st), ux = (d - a) / l, uy = (e - b) / l, ox = uy, oy = -ux; for (let i = 0; i < n; i++) { const t = i / n * l, z = l / n, X = a + ux * t, Y = b + uy * t; const P = (s, o) => pts.push([X + ux * s + ox * o, Y + uy * s + oy * o]);
      if (key === 'pond' || key === 'sky') { const A = (key === 'sky' ? 0.62 + r() * 0.5 : 0.8) * z * 0.5; for (let k = 0; k <= 6; k++) { const q = Math.PI * k / 6; P(z / 2 - cos(q) * z / 2, -sin(q) * A); } }
      else if (key === 'palace') { P(0, 0); P(z * 0.5, -12 - (i % 2) * 7); } else if (key === 'bamboo') { const d2 = 6 + r() * 24, sk = r() * z * 0.6; P(0, 0); P(z * 0.3 + sk, -d2); P(z * 0.62, 2); } else { const d2 = side % 2 ? r() * 15 : r() * 20; P(0, -d2); P(z * 0.72, -d2); P(z * 0.72, -d2 * 0.2); P(z, -d2 * 0.2); } } });
    pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); };
  th.layers.forEach((col, i) => { shadow(16, 8, 0.6); x.fillStyle = css(col); x.beginPath(); hole(x, M + 27 - i * 8, i + 1); x.fill('evenodd'); shadow(0, 0, 0); x.strokeStyle = css(mix(col, th.deep, 0.62 - i * 0.09), 0.95); x.lineWidth = 1.6; x.stroke(); });
  // ---- front layer, parallax over the action ----
  const [cr, y] = mk(); y.shadowColor = 'rgba(4,2,18,.75)'; y.shadowBlur = 20 * S; y.shadowOffsetY = 8 * S; y.fillStyle = css(th.front); y.beginPath(); hole(y, M - 12, 9); y.fill('evenodd'); y.shadowColor = 'transparent'; y.strokeStyle = css(mix(th.front, th.deep, 0.3), 0.7); y.lineWidth = 1.2; y.stroke();
  // fibre
  x.globalAlpha = 0.05; for (let i = 0; i < 900; i++) { x.strokeStyle = R() < 0.5 ? '#fff' : '#000'; x.lineWidth = 0.6; const X = R() * w, Y = R() * h, a = R() * TAU; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + cos(a) * 12, Y + sin(a) * 12); x.stroke(); }
  return [cf, cr];
}

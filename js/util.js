export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const hyp = Math.hypot;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
/** Difference between two undirected lines, 0..PI/2 */
export const lineDiff = (a, b) => { const d = Math.abs(angDiff(a, b)); return d > Math.PI / 2 ? Math.PI - d : d; };
export const turn = (a, b, max) => a + clamp(angDiff(b, a), -max, max);
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeIn = (t) => t * t * t;
export const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const backOut = (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  return hyp(px - ax - dx * t, py - ay - dy * t);
}
export function segCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-6) return null;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [ax + (bx - ax) * t, ay + (by - ay) * t] : null;
}
export const rgb = (hex, a = 1) => (((clamp(a, 0, 1) * 255) << 24) | ((hex & 255) << 16) | (hex & 0xff00) | (hex >> 16)) >>> 0;
export function mix(h1, h2, t) {
  const r = lerp(h1 >> 16, h2 >> 16, t), g = lerp((h1 >> 8) & 255, (h2 >> 8) & 255, t), b = lerp(h1 & 255, h2 & 255, t);
  return (r << 16) | (g << 8) | b;
}
export const css = (hex, a = 1) => `rgba(${hex >> 16},${(hex >> 8) & 255},${hex & 255},${a})`;
export function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

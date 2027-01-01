const KEY = 'caiye.save.v1';
const DEF = { lights: 0, shop: {}, heroes: ['swallow'], hero: 'swallow', chapter: 1, stars: {}, best: {}, seen: {}, endless: { score: 0, wave: 0 }, kills: 0, runs: 0, tut: false, diff: 'norm', run: null, news: 0, set: { music: 0.7, sfx: 0.85, vib: true, shake: true, quality: 'auto', left: false } };
export const save = structuredClone(DEF);
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && typeof d === 'object') { for (const k in DEF) if (d[k] !== undefined && typeof d[k] === typeof DEF[k]) save[k] = k === 'set' || k === 'endless' ? { ...DEF[k], ...d[k] } : d[k]; } } catch { /* storage unavailable: play without saving */ }
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ignore */ } }
export function wipe() { const { set, news } = save; Object.assign(save, structuredClone(DEF), { set, news }); persist(); }

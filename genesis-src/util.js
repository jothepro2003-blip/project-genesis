'use strict';
// ============================================================
//  UTILITIES — RNG, noise, heap, language, colours
// ============================================================
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
let _rng = mulberry32(12345);
const rnd = () => _rng();
function seedRng(s) { _rng = mulberry32(s >>> 0); }
const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const rrange = (a, b) => a + rnd() * (b - a);
const pick = a => a[Math.floor(rnd() * a.length)];
const chance = p => rnd() < p;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function weightedPick(items, wf) {
  let s = 0; const w = items.map(i => { const v = Math.max(0, wf(i)); s += v; return v; });
  if (s <= 0) return null;
  let r = rnd() * s;
  for (let i = 0; i < items.length; i++) { r -= w[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}
function hash2(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const fmt = n => { n = Math.round(n); if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2) + 'M'; if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(1) + 'k'; return n.toLocaleString('en-US'); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function roman(n) { const m = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let r = ''; for (const [v, s] of m) while (n >= v) { r += s; n -= v; } return r; }

// ---------- Simplex noise (2D) ----------
function makeSimplex(rng) {
  const perm = new Uint8Array(512), p = [];
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const GX = [1, -1, 1, -1, 1, -1, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1, -1];
  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  return (x, y) => {
    const s = (x + y) * F2; const i = Math.floor(x + s), j = Math.floor(y + s); const t = (i + j) * G2;
    const x0 = x - (i - t), y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n = 0, tt, g;
    tt = 0.5 - x0 * x0 - y0 * y0; if (tt > 0) { g = perm[ii + perm[jj]] & 7; tt *= tt; n += tt * tt * (GX[g] * x0 + GY[g] * y0); }
    tt = 0.5 - x1 * x1 - y1 * y1; if (tt > 0) { g = perm[ii + i1 + perm[jj + j1]] & 7; tt *= tt; n += tt * tt * (GX[g] * x1 + GY[g] * y1); }
    tt = 0.5 - x2 * x2 - y2 * y2; if (tt > 0) { g = perm[ii + 1 + perm[jj + 1]] & 7; tt *= tt; n += tt * tt * (GX[g] * x2 + GY[g] * y2); }
    return 70 * n;
  };
}
function fbm(noise, x, y, oct, lac = 2, gain = 0.5) { let a = 1, f = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f); n += a; a *= gain; f *= lac; } return s / n; }
function ridged(noise, x, y, oct) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(noise(x * f, y * f)); v *= v; s += v * a; n += a; a *= 0.5; f *= 2; } return s / n; }

// ---------- Min-heap ----------
// binary min-heap of integer values by number key, on typed arrays (no garbage, no array growth on every push)
class MinHeap {
  constructor(cap = 1024) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  get size() { return this.n; }
  clear() { this.n = 0; }
  push(v, k) {
    if (this.n === this.k.length) { const K2 = new Float64Array(this.n * 2), V2 = new Int32Array(this.n * 2); K2.set(this.k); V2.set(this.v); this.k = K2; this.v = V2; }
    const K = this.k, V = this.v; let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v; const top = V[0]; const n = --this.n; const lk = K[n], lv = V[n];
    if (n > 0) {
      let i = 0;
      while (true) { let l = 2 * i + 1; if (l >= n) break; const r = l + 1; if (r < n && K[r] < K[l]) l = r; if (K[l] >= lk) break; K[i] = K[l]; V[i] = V[l]; i = l; }
      K[i] = lk; V[i] = lv;
    }
    return top;
  }
  peekKey() { return this.k[0]; }
}

// ---------- Procedural languages ----------
const L_ONS = ['b', 'c', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z', 'th', 'sh', 'kh', 'ch', 'gr', 'dr', 'br', 'tr', 'st', 'sk', 'ph', 'zh', 'j', 'w', 'y', 'q', 'x', 'gh', 'cr', 'fl', 'vr'];
const L_VOW1 = ['a', 'e', 'i', 'o', 'u'];
const L_VOW2 = ['ae', 'ai', 'au', 'ei', 'ia', 'io', 'ou', 'y', 'aa', 'ea', 'ui', 'oa', 'ie'];
const L_FIN = ['n', 'r', 's', 'l', 'm', 'th', 'k', 'd', 'x', 'sh', 'nd', 'rk', 'st', 't', 'ng', 'rn', 'z', 'ld', 'sh', 'v'];
const L_SUF = ['ia', 'or', 'heim', 'grad', 'os', 'an', 'ur', 'eth', 'ara', 'is', 'um', 'dor', 'gard', 'mar', 'wen', 'ka', 'tep', 'ul', 'ost', 'ix', 'ine', 'ad', 'ova', 'ech', 'abad', 'polis', 'ton', 'burg', 'mere', 'thal', 'kesh', 'zan', 'oth', 'iel', 'mund', 'ar', 'en', 'ir', 'a', 'o'];
function makeLanguage() {
  const ons = shuffle(L_ONS.slice()).slice(0, rint(6, 11));
  const basic = shuffle(['n', 'r', 'l', 's', 't', 'k', 'm', 'd', 'v']).slice(0, 3);
  basic.forEach(c => { if (!ons.includes(c)) ons.push(c); });
  const vows = shuffle(L_VOW1.slice()).slice(0, rint(3, 5));
  const dip = shuffle(L_VOW2.slice()).slice(0, rint(0, 2));
  return {
    ons, vows, dip, dipP: rrange(0, 0.25),
    fins: shuffle(L_FIN.slice()).slice(0, rint(2, 5)), codaP: rrange(0.15, 0.5),
    vStart: rrange(0, 0.3),
    suf: shuffle(L_SUF.slice()).slice(0, rint(3, 5)),
    finP: rrange(0.25, 0.65)
  };
}
function mutateLanguage(L) {
  const n = JSON.parse(JSON.stringify(L));
  if (chance(0.7)) n.ons[rint(0, n.ons.length - 1)] = pick(L_ONS);
  if (chance(0.5)) n.vows[rint(0, n.vows.length - 1)] = pick(L_VOW1);
  if (chance(0.6)) n.suf[rint(0, n.suf.length - 1)] = pick(L_SUF);
  return n;
}
function _vow(L) { return (L.dip.length && chance(L.dipP)) ? pick(L.dip) : pick(L.vows); }
function word(L, min = 1, max = 3) {
  const n = rint(min, max);
  let w = (chance(L.vStart) ? '' : pick(L.ons)) + _vow(L);
  for (let i = 1; i < n; i++) {
    let on = pick(L.ons); if (on.length > 1 && chance(0.6)) on = on[0];
    if (chance(L.codaP)) w += pick(L.fins).slice(0, 1);
    w += on + _vow(L);
  }
  if (chance(L.finP)) w += pick(L.fins);
  w = w.replace(/([aeiouy]{2})[aeiouy]+/g, '$1').replace(/([^aeiouy]{2})[^aeiouy]+/g, '$1').replace(/(.)\1\1+/g, '$1$1');
  if (w.length < 3) w += pick(L.vows) + pick(L.fins);
  return cap(w.slice(0, 10));
}
const USED_NAMES = new Set();
function uniqueName(fn) { for (let i = 0; i < 30; i++) { const n = fn(); if (!USED_NAMES.has(n)) { USED_NAMES.add(n); return n; } } return fn() + ' ' + roman(rint(2, 4)); }
function cityName(L) { return uniqueName(() => chance(0.5) ? (word(L, 1, 2) + pick(L.suf)).replace(/([aeiouy])([aeiouy])([aeiouy])/g,'$1$3') : word(L, 2, 3)); }
function personName(L) { return word(L, 1, 2 + (chance(0.3) ? 1 : 0)); }
function makeAdj(root) {
  const base = root.replace(/[aeiouy]+$/, '');
  const last = root.slice(-1);
  if ('aeiou'.includes(last)) return root + pick(['n', 'n', 'ns', 'ri']).replace('ns', 'n');
  return base + pick(['ian', 'ese', 'an', 'ic', 'ite', 'ari', 'ish', 'i']);
}

// ---------- colours ----------
function hsl2rgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = n => { const k = (n + h * 12) % 12; const a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
const rgbStr = (c, a = 1) => a === 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shadeRgb = (c, f) => [clamp(c[0] * f, 0, 255) | 0, clamp(c[1] * f, 0, 255) | 0, clamp(c[2] * f, 0, 255) | 0];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

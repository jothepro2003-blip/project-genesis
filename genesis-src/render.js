'use strict';
// ============================================================
//  RENDERER — camera, overlays, cities, units, particles
//  Performance notes:
//   * terrain is a pre-painted canvas; overlays are rebuilt only when territory changes,
//     using ImageData writes (one pass over tiles) instead of per-tile path calls
//   * trade routes are batched into a few Path2D objects in world space
//   * emoji/badges/city clusters are rendered once into sprite canvases and blitted
//   * everything is viewport-culled and drawn with zoom-dependent level of detail
// ============================================================
const R = {
  cv: null, ctx: null, W: 0, H: 0, dpr: 1, cam: { x: 0, y: 0, z: 6 }, mode: 'political',
  ovFill: null, ovBorder: null, _cityLast: new Map(), _sprBudget: 8, hiVer: 0, _hiBudget: 2, terGen: 0, terVer: 0, ovVer: 0, base: null, baseKey: '', baseDirty: [], _hiMiss: new Set(), _lastKey: '', ovDirty: true, ovT: 0, ovBorderImg: null,
  parts: [], shake: 0, clouds: null, sel: null, hover: null, brush: null, fly: null, labels: [], view: { l: 66, t: 50, r: 0, b: 0 }, alpha: 0, time: 0,
  routePaths: null, routeT: 0, ping: null, pins: [], pinT: 0, hoverPin: null, frameMs: 0,
};
let OS = 4; // border overlay px per tile (finer on small worlds, which are viewed closer)
// ---------------- recovering from a graphics reset ----------------
// When the graphics driver or the browser's GPU process restarts, canvases kept on the graphics card come
// back blank. The game keeps the terrain pixels in memory, so everything can be repainted.
function recoverCanvases(why) {
  try {
    if (terrainCanvas && timg) { tctx.putImageData(timg, 0, 0); drawGlyphs(0, 0, M.W - 1, M.H - 1); if (typeof makeTerrainTiles === 'function') { makeTerrainTiles(); terrainTilesPut(0, 0, M.W - 1, M.H - 1); } R.terVer++; }
    SPR.clear(); R.baseKey = ''; R.base = null; R._ovJob = null; OVB.lab = null; R.ovFill = null; R.ovBorder = null; R.ovDirty = true; R.ovT = 0;
    buildClouds(); UI.recovered = (UI.recovered || 0) + 1;
    console.warn('Project Genesis: repainted the map after a graphics reset (' + why + ')');
  } catch (e) { reportError(e, 'recover canvases'); }
}
// every couple of seconds, check a few terrain pixels: a wiped canvas reads back fully transparent
let _gfxT = 0;
function gfxWatchdog(now) {
  if (now - _gfxT < 2500 || !terrainCanvas || !timg) return; _gfxT = now;
  try {
    if (tctx.isContextLost && tctx.isContextLost()) return; // wait until it is back
    let blank = 0;
    for (let k = 0; k < 3; k++) { const px = (Math.random() * terrainCanvas.width) | 0, py = (Math.random() * terrainCanvas.height) | 0; if (tctx.getImageData(px, py, 1, 1).data[3] === 0) blank++; }
    if (blank === 3) recoverCanvases("blank terrain detected");
  } catch (e) { /* reading back can fail mid-reset; try again next time */ }
}
function initRender() {
  R.cv = document.getElementById('map'); R.ctx = R.cv.getContext('2d', { alpha: false });
  R.cv.addEventListener('contextrestored', () => recoverCanvases('map context restored'));
  resizeRender(); window.addEventListener('resize', () => { resizeRender(); setTimeout(resizeRender, 60); });
  buildClouds();
}
function resizeRender() {
  R.dpr = Math.min(R.dprMax || 2, window.devicePixelRatio || 1); R.W = window.innerWidth; R.H = window.innerHeight;
  R.cv.width = Math.round(R.W * R.dpr); R.cv.height = Math.round(R.H * R.dpr); R.cv.style.width = R.W + 'px'; R.cv.style.height = R.H + 'px';
  const tools = document.getElementById('tools'), top = document.getElementById('top'), side = document.getElementById('side');
  const l = 0, t = top ? top.getBoundingClientRect().bottom : 50;
  const r = side && getComputedStyle(side).display !== 'none' ? side.getBoundingClientRect().left : R.W;
  const b = tools ? tools.getBoundingClientRect().top : R.H;
  R.view = { l, t, r, b: b > t + 100 ? b : R.H };
  if (typeof onLayout === 'function') onLayout();
}
function viewCenter() { return [(R.view.l + R.view.r) / 2, (R.view.t + R.view.b) / 2]; }
function minZoom() { return Math.min((R.view.r - R.view.l) / M.W, (R.view.b - R.view.t) / M.H) * 0.9; }
function fitCamera() { R.cam.z = minZoom() / 0.9 * 0.97; R.cam.x = M.W / 2; R.cam.y = M.H / 2; }
function w2s(x, y) { const [cx, cy] = viewCenter(); return [cx + (x - R.cam.x) * R.cam.z, cy + (y - R.cam.y) * R.cam.z]; }
function s2w(sx, sy) { const [cx, cy] = viewCenter(); return [(sx - cx) / R.cam.z + R.cam.x, (sy - cy) / R.cam.z + R.cam.y]; }
function zoomAt(sx, sy, f) {
  const [wx, wy] = s2w(sx, sy);
  R.cam.z = clamp(R.cam.z * f, minZoom(), 56);
  const [nx, ny] = s2w(sx, sy); R.cam.x += wx - nx; R.cam.y += wy - ny; clampCam();
}
function clampCam() { R.cam.x = clamp(R.cam.x, 0, M.W); R.cam.y = clamp(R.cam.y, 0, M.H); }
function flyTo(x, y, z) { R.fly = { x, y, z: z || Math.max(R.cam.z, 9) }; }
// violet pulses where the rival god has just acted (independent of your own ping)
function rivalMark(x, y) { (R.rmarks || (R.rmarks = [])).push({ x, y, t0: R.time }); if (R.rmarks.length > 6) R.rmarks.shift(); }
function drawRivalMarks(ctx) {
  if (!R.rmarks || !R.rmarks.length) return;
  R.rmarks = R.rmarks.filter(m => R.time - m.t0 < 9);
  for (const m of R.rmarks) {
    const t = Math.max(0, R.time - m.t0), fade = clamp(9 - t, 0, 1); const [sx, sy] = w2s(m.x + 0.5, m.y + 0.5);
    for (let k = 0; k < 2; k++) { const ph = (t * 0.6 + k / 2) % 1; ctx.globalAlpha = (1 - ph) * fade * 0.9; ctx.strokeStyle = '#b47cff'; ctx.lineWidth = 3 - ph * 2; ctx.beginPath(); ctx.arc(sx, sy, 10 + ph * 40, 0, 6.283); ctx.stroke(); }
    ctx.globalAlpha = fade; blit(ctx, emojiSprite('👁️', 20), sx, sy - 26 - Math.sin(R.time * 3) * 2, 1);
  }
  ctx.globalAlpha = 1;
}
function pingAt(x, y, text, col) { R.ping = { x, y, t0: R.time, text, col: col || '#ffe28a' }; }

// ---------------- sprites ----------------
const SPR = new Map();
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
// sprites are made at the screen's own pixel density, so blitting them is a plain copy instead of a resample
function sprK() {
  const k = R.dpr || 1;
  if (R._sprK !== k) { R._sprK = k; SPR.clear(); if (typeof LBL !== 'undefined') { LBL.clear(); MRK.clear(); } }
  return k;
}
function sprCanvas(w, h) {
  const k = sprK(), c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k));
  const x = c.getContext('2d'); x.scale(k, k); return { c, x, w: c.width / k, h: c.height / k };
}
function sprite(key, w, h, draw) {
  sprK(); let s = SPR.get(key); if (s) return s;
  const m = sprCanvas(w, h), c = m.c, x = m.x; draw(x, w, h); s = { c, w: m.w, h: m.h }; SPR.set(key, s);
  if (SPR.size > 900) { let n = 0; for (const kk of SPR.keys()) { if (kk.startsWith('city|')) { SPR.delete(kk); if (++n > 300) break; } } }
  return s;
}
function blit(ctx, s, x, y, scale = 1) {
  if (scale === 1) { const d = R.dpr || 1; ctx.drawImage(s.c, Math.round((x - s.w / 2) * d) / d, Math.round((y - s.h / 2) * d) / d, s.w, s.h); return; }
  ctx.drawImage(s.c, x - s.w * scale / 2, y - s.h * scale / 2, s.w * scale, s.h * scale);
}
function emojiSprite(e, size) {
  return sprite(`e|${e}|${size}`, size * 1.3, size * 1.3, (x, w, h) => { x.font = `${size}px ${EMOJI_FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, w / 2, h / 2 + size * 0.06); });
}
// defence-rank shield: filled in the rank's colour, with a gem for Diamond
function shieldSprite(t, size) {
  const T = DEF_TIERS[t];
  return sprite(`sh|${t}|${size}`, size + 4, size + 6, (x, w, h) => {
    const cx = w / 2, top = 2, bw = size * 0.42, bh = size + 1;
    const path = () => { x.beginPath(); x.moveTo(cx, top); x.lineTo(cx + bw, top + bh * 0.18); x.lineTo(cx + bw * 0.92, top + bh * 0.55); x.quadraticCurveTo(cx + bw * 0.6, top + bh * 0.88, cx, top + bh); x.quadraticCurveTo(cx - bw * 0.6, top + bh * 0.88, cx - bw * 0.92, top + bh * 0.55); x.lineTo(cx - bw, top + bh * 0.18); x.closePath(); };
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.save(); x.translate(0.8, 1.2); path(); x.fill(); x.restore();
    const g = x.createLinearGradient(0, top, 0, top + bh); g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, T.c); g.addColorStop(1, shadeHex(T.c, 0.55));
    path(); x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(20,16,12,0.9)'; x.lineWidth = 1.2; x.stroke();
    x.fillStyle = 'rgba(20,16,12,0.75)'; x.font = `bold ${Math.round(size * 0.5)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(t === 7 ? '♛' : t === 6 ? '★' : t === 5 ? '◆' : ['', 'I', 'II', 'III', 'IV'][t], cx, top + bh * 0.46);
  });
}
function shadeHex(hex, k) { const n = parseInt(hex.slice(1), 16); const r = (n >> 16) * k, g = ((n >> 8) & 255) * k, b = (n & 255) * k; return `rgb(${r | 0},${g | 0},${b | 0})`; }
// round status badge: coloured disc + emoji
function badgeSprite(e, col, size = 15) {
  return sprite(`b|${e}|${col}|${size}`, size + 4, size + 4, (x, w, h) => {
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.beginPath(); x.arc(w / 2, h / 2 + 1, size / 2 + 1, 0, 6.283); x.fill();
    x.fillStyle = col; x.beginPath(); x.arc(w / 2, h / 2, size / 2, 0, 6.283); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 1.2; x.stroke();
    x.font = `${size * 0.62}px ${EMOJI_FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, w / 2, h / 2 + size * 0.05);
  });
}
const BADGE = { siege: ['⚔️', '#c0392b'], plague: ['☠️', '#6a8f2a'], famine: ['🥀', '#c77d2e'], unrest: ['🔥', '#b33f2a'], wonder: ['🏛️', '#b8902a'] };
function pinSprite(cat) {
  const col = CAT[cat].c, icon = CAT[cat].icon;
  return sprite(`p|${cat}`, 26, 34, (x, w, h) => {
    x.fillStyle = 'rgba(0,0,0,0.45)'; x.beginPath(); x.ellipse(w / 2, h - 2.5, 5, 2, 0, 0, 6.283); x.fill();
    x.fillStyle = 'rgba(16,18,26,0.95)'; x.strokeStyle = col; x.lineWidth = 2;
    x.beginPath(); x.arc(w / 2, 12, 10.5, Math.PI * 0.8, Math.PI * 2.2); x.lineTo(w / 2, h - 3); x.closePath(); x.fill(); x.stroke();
    x.font = `12px ${EMOJI_FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(icon, w / 2, 12.5);
  });
}

// ---------------- clouds ----------------
function buildClouds() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const img = x.createImageData(S, S); const n = makeSimplex(mulberry32(99));
  const f = (u, v) => fbm(n, u, v, 5);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S;
    const a = f(u * 4, v * 4) * (1 - u) * (1 - v) + f((u - 1) * 4, v * 4) * u * (1 - v) + f(u * 4, (v - 1) * 4) * (1 - u) * v + f((u - 1) * 4, (v - 1) * 4) * u * v;
    const val = clamp((a + 0.05) * 2.6, 0, 1);
    const o = (j * S + i) * 4; img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = 255; img.data[o + 3] = val * val * 200;
  }
  x.putImageData(img, 0, 0); R.clouds = c;
}

// ---------------- overlays ----------------
// colour of a tile in each map mode → [r,g,b,a(0..255)] or null
function diploSel() { return R.sel && R.sel.type === 'civ' ? R.sel.id : (R.sel && R.sel.type === 'city' && cityMap.get(R.sel.id) ? cityMap.get(R.sel.id).civ : (G.patron >= 0 && G.civs[G.patron].alive ? G.patron : -1)); }
function foodColor(c) {
  if (c.starving > 2) return [200, 40, 40];
  const r = c.foodBal / Math.max(1, c.pop);
  if (r < 0) return [235, 120, 40];
  if (r < 0.15) return [225, 200, 70];
  return [70, 190, 80];
}
const STAB_COL = s => hsl2rgb(clamp(s, 0, 100) * 1.2, 0.8, 0.48);
// budget (ms): the drawing loop passes a few ms so a big rebuild is spread over frames (the old overlay stays on screen
// until the new one is complete); direct calls finish at once.
// world-tile rectangles [x0, y0, x1, y1) of the cached map background that need repainting ('full' = all of it)
function baseDirty(r) { if (typeof R === 'undefined' || !R.baseDirty) return; if (R.baseDirty.length > 64) R.baseDirty = ['full']; else R.baseDirty.push(r); }
function buildOverlay(budget = Infinity) {
  const fin = (rect) => {
    R.ovFill.getContext('2d').putImageData(R.ovFillImg, 0, 0);
    if (rect === 'full') R.ovBorder.getContext('2d').putImageData(R.ovBorderImg, 0, 0);
    else if (rect) R.ovBorder.getContext('2d').putImageData(R.ovBorderImg, 0, 0, rect[0], rect[1], rect[2], rect[3]);
    R.ovVer++; R._ovJob = null;
    if (rect === 'full' || !(R.mode === 'political' || R.mode === 'terrain')) baseDirty('full');
    else if (rect) baseDirty([rect[0] / OS, rect[1] / OS, (rect[0] + rect[2]) / OS, (rect[1] + rect[3]) / OS]);
  };
  if (R._ovJob) { OVB.deadline = performance.now() + budget; const r = R._ovJob.next(); if (r.done) fin(r.value); return; }
  OS = M.W * M.H <= 16000 ? 8 : M.W * M.H <= 30000 ? 6 : 4;
  R.ovDirty = false; R.ovT = performance.now();
  const W = M.W, H = M.H, N = M.N, mode = R.mode;
  if (!R.ovFill || R.ovFill.width !== W || R.ovFill.height !== H) { R.ovFill = document.createElement('canvas'); R.ovFill.width = W; R.ovFill.height = H; R.ovFillImg = R.ovFill.getContext('2d').createImageData(W, H); }
  if (!R.ovBorder || R.ovBorder.width !== W * OS) { R.ovBorder = document.createElement('canvas'); R.ovBorder.width = W * OS; R.ovBorder.height = H * OS; R.ovBorderImg = R.ovBorder.getContext('2d').createImageData(W * OS, H * OS); OVB.lab = null; }
  const civT = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) { const o = M.owner[i]; if (o >= 0) { const c = cityMap.get(o); if (c) civT[i] = c.civ; } }
  // label centroids
  const acc = {};
  for (let i = 0; i < N; i++) { const c = civT[i]; if (c < 0 || isWater(i)) continue; const a = acc[c] || (acc[c] = [0, 0, 0]); a[0] += i % W; a[1] += (i / W) | 0; a[2]++; }
  R.labels = Object.keys(acc).map(k => { const a = acc[k]; return { civ: +k, x: a[0] / a[2] + 0.5, y: a[1] / a[2] + 0.5, n: a[2] }; });
  // --- fill (1 px per tile, drawn smoothed)
  const fd = R.ovFillImg.data; fd.fill(0);
  const sel = mode === 'diplomacy' ? diploSel() : -1;
  const cityCol = new Map();
  for (let i = 0; i < N; i++) {
    const o = M.owner[i]; const city = o >= 0 ? cityMap.get(o) : null; const water = isWater(i);
    let c = null, a = 0;
    if (mode === 'economy') { if (water && !city) continue; const t = clamp(tileFood(i) / 70, 0, 1); c = hsl2rgb(lerp(10, 120, t), 0.7, lerp(0.38, 0.45, t)); a = water ? 60 : 130; }
    else if (!city) continue;
    else {
      const civ = G.civs[city.civ];
      if (mode === 'political') continue; // drawn as a smooth wash with the borders
      else if (mode === 'terrain') continue;
      else if (mode === 'gods') { const gc = godsColor(city, civ); c = gc[0]; a = gc[1]; if (water) a *= 0.4; }
      else if (mode === 'religion') { if (city.faith < 0) { c = [150, 150, 150]; a = 70; } else { c = G.religions[city.faith].color; a = 125; } if (water) a *= 0.4; }
      else if (mode === 'food') { let cc = cityCol.get(city.id); if (!cc) { cc = foodColor(city); cityCol.set(city.id, cc); } c = cc; a = water ? 45 : 135; }
      else if (mode === 'stability') { let cc = cityCol.get(city.id); if (!cc) { cc = STAB_COL(city.stab); cityCol.set(city.id, cc); } c = cc; a = water ? 45 : 130; }
      else if (mode === 'diplomacy') {
        if (sel < 0) { c = civ.color; a = 64; }
        else if (civ.id === sel) { c = [255, 215, 90]; a = 150; }
        else { const r = G.rels.get(relKey(sel, civ.id)); if (!r || !r.met) { c = [120, 120, 120]; a = 80; } else if (r.war || civ.horde) { c = [230, 40, 40]; a = 160; } else if (r.ally) { c = [60, 200, 255]; a = 150; } else { c = hsl2rgb(clamp((r.v + 100) / 200, 0, 1) * 120, 0.75, 0.45); a = 120; } }
        if (water) a *= 0.4;
      }
    }
    if (!c) continue;
    const p = i * 4; fd[p] = c[0]; fd[p + 1] = c[1]; fd[p + 2] = c[2]; fd[p + 3] = a;
  }
  // --- borders (OS px per tile): smooth national outlines, war fronts in red, and in political mode a soft wash
  R._ovJob = smoothBordersGen(civT, mode, R._ovFull); R._ovFull = false;
  OVB.deadline = performance.now() + budget; const r = R._ovJob.next(); if (r.done) fin(r.value);
}

// Smooth borders. Each nation's land is turned into a blurred "how much of this is mine" field; a pixel
// belongs to whichever nation's field is highest there, and the outline is drawn where the top two fields
// meet. Staircase tile edges come out as smooth curves, and the line sits on land, hugging the coast.
// Incremental borders. A border pixel depends only on ownership within 5 tiles, so after the first build only the
// tiles near land that changed hands (or near a front whose war state flipped) are repainted.
const K9 = [1, 8, 28, 56, 70, 56, 28, 8, 1].map(v => v / 256); // two passes of [1 4 6 4 1]/16
const OVB = { lab: null, wars: new Set(), gkey: '', vas: new Map(), cols: new Map(), gen: 1, mark: null };
function smoothBordersInc(civT, mode, forceFull) { OVB.deadline = Infinity; return smoothBordersGen(civT, mode, forceFull).next().value; }
function* smoothBordersGen(civT, mode, forceFull) {
  const W = M.W, H = M.H, N = M.N, BW = W * OS, BH = H * OS;
  const bd = R.ovBorderImg.data;
  const lab = new Int32Array(N), box = new Map();
  for (let i = 0; i < N; i++) {
    const c = isWater(i) && M.biome[i] !== B.LAKE ? -1 : civT[i]; lab[i] = c; if (c < 0) continue; // lakes belong to the land around them
    const x = i % W, y = (i / W) | 0; let b = box.get(c); if (!b) box.set(c, b = [x, y, x, y]);
    if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
  }
  const civs = [...box.keys()].sort((a, b) => a - b);
  const gkey = [mode, OS, W, H].join(',');
  const vas = new Map(); for (const c of civs) { const v = G.civs[c].vassalOf; vas.set(c, v != null && G.civs[v] && G.civs[v].alive ? v : -1); }
  const cols = new Map(); for (const c of civs) cols.set(c, String(G.civs[c].color));
  const wars = new Set();
  for (let a = 0; a < civs.length; a++) for (let b = a + 1; b < civs.length; b++) if (atWar(civs[a], civs[b])) wars.add(civs[a] * 4096 + civs[b]);
  const full = forceFull || !OVB.lab || OVB.lab.length !== N || OVB.gkey !== gkey;
  let mark = OVB.mark; if (!mark || mark.length !== N) mark = OVB.mark = new Uint8Array(N);
  let rx0 = W, ry0 = H, rx1 = -1, ry1 = -1, nd = 0;
  const markBox = (x0, y0, x1, y1) => {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1); if (x1 < x0 || y1 < y0) return;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (!mark[i]) { mark[i] = 1; nd++; } }
    if (x0 < rx0) rx0 = x0; if (y0 < ry0) ry0 = y0; if (x1 > rx1) rx1 = x1; if (y1 > ry1) ry1 = y1;
  };
  if (full) { mark.fill(1); nd = N; rx0 = 0; ry0 = 0; rx1 = W - 1; ry1 = H - 1; bd.fill(0); }
  else {
    mark.fill(0);
    const pl = OVB.lab;
    for (let i = 0; i < N; i++) if (pl[i] !== lab[i]) { const x = i % W, y = (i / W) | 0; markBox(x - 5, y - 5, x + 5, y + 5); if (nd > N * 0.6) break; }
    const flip = []; for (const k of wars) if (!OVB.wars.has(k)) flip.push(k); for (const k of OVB.wars) if (!wars.has(k)) flip.push(k);
    // a war began or ended: only the line where the two nations meet changes colour
    for (const k of flip) {
      const ca = (k / 4096) | 0, cb = k % 4096, a = box.get(ca), b = box.get(cb); if (!a || !b) continue;
      const x0 = Math.max(0, Math.max(a[0], b[0]) - 2), y0 = Math.max(0, Math.max(a[1], b[1]) - 2), x1 = Math.min(W - 1, Math.min(a[2], b[2]) + 2), y1 = Math.min(H - 1, Math.min(a[3], b[3]) + 2);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const l = lab[y * W + x]; if (l !== ca) continue; let near = false;
        for (let dy = -2; dy <= 2 && !near; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -2; dx <= 2; dx++) { const xx = x + dx; if (xx >= 0 && xx < W && lab[yy * W + xx] === cb) { near = true; break; } } }
        if (near) markBox(x - 4, y - 4, x + 4, y + 4);
      }
    }
    // a nation that became (or stopped being) a vassal changes its stripes: repaint its land
    for (const [c, v] of vas) if ((OVB.vas.get(c) ?? -1) !== v) { const b = box.get(c); markBox(b[0] - 5, b[1] - 5, b[2] + 5, b[3] + 5); }
    // a nation given a new colour (clashing neighbours are recoloured every 5 years): repaint it and its vassals' stripes
    for (const [c, col] of cols) if (OVB.cols.has(c) && OVB.cols.get(c) !== col) { for (const [v, o] of vas) if (v === c || o === c) { const b = box.get(v); markBox(b[0] - 5, b[1] - 5, b[2] + 5, b[3] + 5); } }
    if (nd > N * 0.6) { mark.fill(1); nd = N; rx0 = 0; ry0 = 0; rx1 = W - 1; ry1 = H - 1; }
  }
  OVB.lab = lab; OVB.wars = wars; OVB.gkey = gkey; OVB.vas = vas; OVB.cols = cols;
  if (!nd) return null;
  // blurred ownership of nation q at tile centre i, computed on demand and cached for this build
  const gen = ++OVB.gen;
  const FA = OVB.fa || (OVB.fa = []), SA = OVB.sa || (OVB.sa = []);
  for (const q of civs) if (!FA[q] || FA[q].length !== N) { FA[q] = new Float32Array(N); SA[q] = new Uint32Array(N); }
  const fieldAt = (q, i) => (SA[q][i] === gen ? FA[q][i] : fieldCalc(q, i));
  const fieldCalc = (q, i) => {
    const x = i % W, y = (i / W) | 0; let v = 0;
    for (let dy = -4; dy <= 4; dy++) {
      const yy = y + dy < 0 ? 0 : y + dy >= H ? H - 1 : y + dy, row = yy * W; let rs = 0;
      for (let dx = -4; dx <= 4; dx++) { const xx = x + dx < 0 ? 0 : x + dx >= W ? W - 1 : x + dx; if (lab[row + xx] === q) rs += K9[dx + 4]; }
      v += rs * K9[dy + 4];
    }
    FA[q][i] = v; SA[q][i] = gen; return v;
  };
  const WAR = [255, 45, 35], RIM = [255, 252, 240];
  const wash = mode === 'political', LW = mode === 'political' ? 0.16 : 0.11, WA = 58;
  const colOf = new Map(); const col = c => { let v = colOf.get(c); if (!v) colOf.set(c, v = G.civs[c].color); return v; };
  const lordOf = new Map(); const lord = c => { if (!lordOf.has(c)) { const v = G.civs[c].vassalOf; lordOf.set(c, v != null && G.civs[v] && G.civs[v].alive ? G.civs[v].color : null); } return lordOf.get(c); };
  const war2 = (a, b) => wars.has(a < b ? a * 4096 + b : b * 4096 + a);
  const put = (p, c, a) => { bd[p] = c[0]; bd[p + 1] = c[1]; bd[p + 2] = c[2]; bd[p + 3] = a; };
  const washPut = (p, px, py, l, a) => { const lc = lord(l); if (lc && (px + py) % 9 < 3) put(p, lc, a + 70); else put(p, col(l), a); };
  const plain = (x, y, l) => { for (let dy = -2; dy <= 2; dy++) { const ny = y + dy; if (ny < 0 || ny >= H) continue; for (let dx = -2; dx <= 2; dx++) { const nx = x + dx; if (nx < 0 || nx >= W) continue; if (lab[ny * W + nx] !== l) return false; } } return true; };
  const cand = [0, 0, 0, 0, 0], ca = [0, 0, 0, 0, 0], cb = [0, 0, 0, 0, 0], cc = [0, 0, 0, 0, 0], cd = [0, 0, 0, 0, 0];
  for (let ty = ry0; ty <= ry1; ty++) { if (performance.now() > OVB.deadline) yield 0; for (let tx = rx0; tx <= rx1; tx++) {
    const t = ty * W + tx; if (!mark[t]) continue; const l = lab[t];
    if (!full) for (let py = ty * OS; py < ty * OS + OS; py++) { const r0 = (py * BW + tx * OS) * 4; bd.fill(0, r0, r0 + OS * 4); }
    if (plain(tx, ty, l)) {
      if (l < 0 || !wash) continue;
      for (let py = ty * OS; py < ty * OS + OS; py++) for (let px = tx * OS; px < tx * OS + OS; px++) washPut((py * BW + px) * 4, px, py, l, WA);
      continue;
    }
    for (let py = ty * OS; py < ty * OS + OS; py++) {
      const fy = (py + 0.5) / OS - 0.5; let iy = Math.floor(fy), wy = fy - iy; if (iy < 0) { iy = 0; wy = 0; } const iy1 = Math.min(H - 1, iy + 1);
      for (let px = tx * OS; px < tx * OS + OS; px++) {
        const fx = (px + 0.5) / OS - 0.5; let ix = Math.floor(fx), wx = fx - ix; if (ix < 0) { ix = 0; wx = 0; } const ix1 = Math.min(W - 1, ix + 1);
        const a = iy * W + ix, b = iy * W + ix1, c2 = iy1 * W + ix, d = iy1 * W + ix1;
        let nc = 0; const la = lab[a], lb = lab[b], lc2 = lab[c2], ld = lab[d];
        if (la >= 0) cand[nc++] = la;
        if (lb >= 0 && lb !== la) cand[nc++] = lb;
        if (lc2 >= 0 && lc2 !== la && lc2 !== lb) cand[nc++] = lc2;
        if (ld >= 0 && ld !== la && ld !== lb && ld !== lc2) cand[nc++] = ld;
        if (l >= 0 && l !== la && l !== lb && l !== lc2 && l !== ld) cand[nc++] = l;
        if (!nc) continue;
        let sum = 0, best = -1, bv = -1, sec = -1, sv = -1;
        for (let k = 0; k < nc; k++) {
          const q = cand[k];
          const v = (fieldAt(q, a) * (1 - wx) + fieldAt(q, b) * wx) * (1 - wy) + (fieldAt(q, c2) * (1 - wx) + fieldAt(q, d) * wx) * wy;
          sum += v;
          if (v > bv) { sec = best; sv = bv; best = q; bv = v; } else if (v > sv) { sec = q; sv = v; }
        }
        const none = Math.max(0, 1 - sum); // unowned land and the sea
        const p = (py * BW + px) * 4;
        if (none > bv) { const dd = none - bv; if (dd < LW * 0.55) put(p, RIM, Math.round(150 * (1 - dd / (LW * 0.55)))); continue; }
        let other = sec, ov = sv; if (none > ov) { other = -1; ov = none; }
        const dd = bv - ov, war = other >= 0 && war2(best, other), lw = war ? LW * 1.35 : LW;
        if (dd < lw) { const k = clamp((lw - dd) / 0.035, 0, 1); const c = war ? WAR : col(best); const base = wash ? WA : 0; put(p, c, Math.round(base + (245 - base) * k)); }
        else if (wash) washPut(p, px, py, best, Math.round(WA + 55 * clamp(1 - (dd - lw) / 0.5, 0, 1)));
      }
    }
  } }
  return full ? 'full' : [rx0 * OS, ry0 * OS, (rx1 - rx0 + 1) * OS, (ry1 - ry0 + 1) * OS];
}

// ---------------- particles ----------------
function addP(p) { if (R.parts.length < 1400) R.parts.push(p); }
function onScreen(x, y, pad = 60) { const [sx, sy] = w2s(x, y); return sx > R.view.l - pad && sy > R.view.t - pad && sx < R.view.r + pad && sy < R.H + pad; }
const AMBIENT_FX = new Set(['found', 'faith', 'war', 'capture', 'gold', 'bless', 'heal', 'wonder', 'revolt', 'battle']);
function fx(type, x, y, data, cb) {
  if (x == null || y == null) { if (cb) cb(); return; }
  const cx = x + 0.5, cy = y + 0.5;
  const vis = onScreen(cx, cy);
  if (typeof sndFx === 'function') try { sndFx(type, x, y, vis); } catch (e) { }
  const fast = typeof UI !== 'undefined' && UI.speed >= 4;
  // declutter: routine (non-divine) ambient effects are skipped at world zoom or high speed
  if (!(G && G._inPower) && AMBIENT_FX.has(type)) {
    // routine effects: at most one every 0.6 s, only when zoomed in, never at high speed — the map stays calm
    const now = performance.now();
    if (fast || R.cam.z < 7 || R.parts.length > 120 || now - (R._ambT || 0) < 600) { if (cb) cb(); return; }
    R._ambT = now;
  }
  switch (type) {
    case 'bomb': if (!vis || R.cam.z < 3) return; for (let k = 0; k < 6; k++) { const ox = rrange(-1, 1), oy = rrange(-1, 1); addP({ t: 'ring', x: cx + ox, y: cy + oy, life: -k * 0.12, max: 0.5, r0: 1, r1: 9, c: '#ffb347', w: 2 }); addP({ t: 'smoke', x: cx + ox, y: cy + oy, vx: rrange(-0.2, 0.2), vy: rrange(-0.6, -0.2), life: -k * 0.12, max: rrange(1.2, 2.2), r: rrange(3, 6), c: '50,45,40' }); } break;
    case 'nuke':
      R.shake = 22; addP({ t: 'flash', life: 0, max: 1.1 });
      for (let k = 0; k < 4; k++) addP({ t: 'ring', x: cx, y: cy, life: -k * 0.2, max: 2.2, r0: 8, r1: 220 + k * 60, c: k ? '#ffcc66' : '#ffffff', w: 6 - k });
      for (let k = 0; k < 90; k++) addP({ t: 'spark', x: cx, y: cy, vx: rrange(-7, 7), vy: rrange(-9, 2), life: 0, max: rrange(0.8, 2), c: pick(['#ffee88', '#ff9933', '#ff5511', '#ffffff']) });
      for (let k = 0; k < 60; k++) { const h = rnd(); addP({ t: 'smoke', x: cx + rrange(-0.8, 0.8) * (1 - h), y: cy - h * 5, vx: rrange(-0.3, 0.3), vy: rrange(-0.6, -0.1), life: -rnd() * 0.6, max: rrange(4, 7), r: rrange(8, 18) * (h > 0.75 ? 1.6 : 1), c: h > 0.75 ? '120,90,70' : '90,80,75' }); }
      addP({ t: 'icon', x: cx, y: cy, life: 0, max: 3, s: '☢️' }); break;
    case 'battle': if (!vis || R.parts.length > 900 || R.cam.z < 4) return; for (let k = 0; k < 5; k++) addP({ t: 'spark', x: cx, y: cy, vx: rrange(-1.5, 1.5), vy: rrange(-2, 0.5), life: 0, max: rrange(0.3, 0.7), c: pick(['#ffdd66', '#ff8833', '#ff4422', '#ffffff']) }); break;
    case 'found': if (vis && !fast && R.cam.z > 5) addP({ t: 'ring', x: cx, y: cy, life: 0, max: 1.2, r0: 2, r1: 18, c: data ? rgbStr(data) : '#fff', w: 1.5 }); break;
    case 'capture': if (!vis) return; addP({ t: 'ring', x: cx, y: cy, life: 0, max: 1.4, r0: 4, r1: 32, c: data ? rgbStr(data) : '#f44', w: 2.5 }); addP({ t: 'flag', x: cx, y: cy, life: 0, max: 2, c: data ? rgbStr(data) : '#f44' }); break;
    case 'war': if (!vis) return; addP({ t: 'ring', x: cx, y: cy, life: 0, max: 1.4, r0: 4, r1: 26, c: '#ff3322', w: 2 }); break;
    case 'destroy': if (!vis) return; for (let k = 0; k < 16; k++) addP({ t: 'smoke', x: cx + rrange(-0.5, 0.5), y: cy + rrange(-0.5, 0.5), vx: rrange(-0.3, 0.3), vy: rrange(-0.9, -0.2), life: 0, max: rrange(1.5, 3), r: rrange(3, 7), c: '60,55,50' }); break;
    case 'revolt': if (!vis) return; for (let k = 0; k < 14; k++) addP({ t: 'spark', x: cx + rrange(-0.6, 0.6), y: cy, vx: rrange(-0.4, 0.4), vy: rrange(-2.5, -0.8), life: 0, max: rrange(0.6, 1.4), c: pick(['#ff5522', '#ffaa22', '#ff2200']) }); addP({ t: 'icon', x: cx, y: cy, life: 0, max: 2, s: '✊' }); break;
    case 'bless': case 'heal': case 'gold': {
      const col = type === 'gold' ? ['#ffd700', '#fff4a0'] : type === 'heal' ? ['#ff9ad5', '#ffffff', '#a8ffde'] : ['#ffe680', '#ffffff', '#fff0b0'];
      for (let k = 0; k < 40; k++) { const a = rnd() * 6.28, d = rnd() * (type === 'gold' ? 1.5 : 7); addP({ t: 'glint', x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: 0, vy: rrange(-0.8, -0.2), life: -rnd() * 0.8, max: rrange(1, 2), c: pick(col) }); }
      addP({ t: 'ring', x: cx, y: cy, life: 0, max: 1.6, r0: 4, r1: 90, c: col[0], w: 2 }); break;
    }
    case 'faith': if (!vis) return; addP({ t: 'ring', x: cx, y: cy, life: 0, max: 2, r0: 4, r1: 60, c: '#d6a8ff', w: 2.5 }); addP({ t: 'icon', x: cx, y: cy, life: 0, max: 2.5, s: '🕯️' }); break;
    case 'wonder': if (!vis) return; for (let k = 0; k < 16; k++) addP({ t: 'ray', x: cx, y: cy, a: k / 16 * 6.283, life: 0, max: 2.2 }); addP({ t: 'icon', x: cx, y: cy, life: 0, max: 2.6, s: '🏛️' }); break;
    case 'plague': for (let k = 0; k < 24; k++) addP({ t: 'smoke', x: cx + rrange(-1.5, 1.5), y: cy + rrange(-1, 1), vx: rrange(-0.2, 0.2), vy: rrange(-0.4, -0.1), life: -rnd(), max: rrange(2, 3.5), r: rrange(4, 9), c: '120,200,60' }); break;
    case 'meteor': R.parts.push({ t: 'meteor', x: cx, y: cy, life: 0, max: 1.1, cb }); return;
    case 'impact':
      R.shake = 16; addP({ t: 'flash', life: 0, max: 0.6 });
      for (let k = 0; k < 3; k++) addP({ t: 'ring', x: cx, y: cy, life: -k * 0.15, max: 1.4, r0: 6, r1: 140 + k * 40, c: k ? '#ffcc66' : '#ffffff', w: 5 - k });
      for (let k = 0; k < 70; k++) addP({ t: 'spark', x: cx, y: cy, vx: rrange(-6, 6), vy: rrange(-7, 3), life: 0, max: rrange(0.6, 1.6), c: pick(['#ffee88', '#ff9933', '#ff5511', '#ffffff']) });
      for (let k = 0; k < 40; k++) addP({ t: 'smoke', x: cx + rrange(-2, 2), y: cy + rrange(-2, 2), vx: rrange(-0.6, 0.6), vy: rrange(-0.8, -0.1), life: -rnd() * 0.5, max: rrange(2.5, 5), r: rrange(6, 14), c: '70,60,55' });
      break;
    case 'quake': if (vis || (G && G._inPower)) R.shake = 12; for (let k = 0; k < 4; k++) addP({ t: 'ring', x: cx, y: cy, life: -k * 0.25, max: 1.5, r0: 6, r1: 160, c: '#c9a26b', w: 3 }); break;
    case 'volcano': if (vis || (G && G._inPower)) R.shake = 10; for (let k = 0; k < 60; k++) addP({ t: 'spark', x: cx, y: cy, vx: rrange(-2.5, 2.5), vy: rrange(-6, -2), life: 0, max: rrange(0.8, 2), c: pick(['#ff3300', '#ff8800', '#ffcc00']) }); for (let k = 0; k < 30; k++) addP({ t: 'smoke', x: cx, y: cy, vx: rrange(-0.5, 0.5), vy: rrange(-1.2, -0.4), life: -rnd(), max: rrange(3, 6), r: rrange(6, 14), c: '50,45,45' }); break;
    case 'drought': addP({ t: 'ring', x: cx, y: cy, life: 0, max: 2.5, r0: 10, r1: 13, wr: true, c: 'rgba(255,170,60,0.25)', w: 0 }); for (let k = 0; k < 30; k++) addP({ t: 'glint', x: cx + rrange(-10, 10), y: cy + rrange(-10, 10), vx: 0, vy: -0.3, life: -rnd(), max: 2, c: '#ffb347' }); break;
    case 'flood': for (let k = 0; k < 4; k++) addP({ t: 'ring', x: cx, y: cy, life: -k * 0.3, max: 1.8, r0: 6, r1: 120, c: '#5ab4ff', w: 3 }); for (let k = 0; k < 40; k++) addP({ t: 'glint', x: cx + rrange(-8, 8), y: cy + rrange(-8, 8), vx: 0, vy: 0.5, life: -rnd(), max: 1.5, c: '#9fd8ff' }); break;
    case 'fire': for (let k = 0; k < 20; k++) addP({ t: 'spark', x: cx + rrange(-2, 2), y: cy + rrange(-2, 2), vx: rrange(-0.3, 0.3), vy: rrange(-2, -0.5), life: 0, max: rrange(0.5, 1.2), c: pick(['#ff5500', '#ffaa00']) }); break;
    case 'lightning': if (vis) R.shake = 6; addP({ t: 'bolt', x: cx, y: cy, life: 0, max: 0.5, seed: rnd() }); addP({ t: 'bolt', x: cx, y: cy, life: -0.15, max: 0.45, seed: rnd() }); addP({ t: 'flash', life: 0, max: 0.35 }); break;
  }
  if (cb) cb();
}
function drawParticles(dt) {
  const ctx = R.ctx, z = R.cam.z;
  const keep = [];
  for (const p of R.parts) {
    p.life += dt; if (p.life < 0) { keep.push(p); continue; }
    if (p.life > p.max) { if (p.t === 'meteor') { fx('impact', p.x - 0.5, p.y - 0.5); if (p.cb) p.cb(); } continue; }
    keep.push(p);
    const k = p.life / p.max;
    if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.t === 'spark') p.vy += 3 * dt; }
    const [sx, sy] = w2s(p.x, p.y);
    switch (p.t) {
      case 'spark': ctx.fillStyle = p.c; ctx.globalAlpha = 1 - k; ctx.fillRect(sx - 1.2, sy - 1.2, 2.4, 2.4); break;
      case 'glint': { ctx.fillStyle = p.c; ctx.globalAlpha = Math.sin(k * Math.PI); const s = 1 + Math.sin(k * 20) * 0.8; ctx.fillRect(sx - s, sy - s, s * 2, s * 2); break; }
      case 'smoke': ctx.fillStyle = `rgba(${p.c},${0.45 * (1 - k)})`; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(sx, sy, p.r * (0.5 + k) * Math.max(0.6, z / 10), 0, 6.283); ctx.fill(); break;
      case 'ring': { ctx.globalAlpha = 1 - k; const r = lerp(p.r0, p.r1, 1 - Math.pow(1 - k, 2)) * (p.wr ? z : 1); if (p.wr) { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.fill(); } else { ctx.strokeStyle = p.c; ctx.lineWidth = p.w; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.stroke(); } break; }
      case 'icon': ctx.globalAlpha = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4); blit(ctx, emojiSprite(p.s, 22), sx, sy - 18 - k * 20); break;
      case 'flag': { ctx.globalAlpha = 1 - k; ctx.fillStyle = p.c; ctx.strokeStyle = '#000'; ctx.lineWidth = 1; const fy = sy - 26 - k * 10; ctx.fillRect(sx, fy, 14, 9); ctx.strokeRect(sx, fy, 14, 9); ctx.beginPath(); ctx.moveTo(sx, fy); ctx.lineTo(sx, fy + 20); ctx.stroke(); break; }
      case 'ray': { ctx.globalAlpha = (1 - k) * 0.8; ctx.strokeStyle = '#ffe28a'; ctx.lineWidth = 2; const r0 = 8 + k * 30, r1 = 20 + k * 70; ctx.beginPath(); ctx.moveTo(sx + Math.cos(p.a) * r0, sy + Math.sin(p.a) * r0); ctx.lineTo(sx + Math.cos(p.a) * r1, sy + Math.sin(p.a) * r1); ctx.stroke(); break; }
      case 'meteor': {
        const e = k * k; const startX = sx - 600, startY = sy - 700; const hx = lerp(startX, sx, e), hy = lerp(startY, sy, e);
        const g = ctx.createLinearGradient(hx - 120, hy - 140, hx, hy); g.addColorStop(0, 'rgba(255,120,30,0)'); g.addColorStop(1, 'rgba(255,240,180,1)');
        ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(hx - 140, hy - 163); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, 6, 0, 6.283); ctx.fill();
        if (Math.random() < 0.6) addP({ t: 'smoke', x: s2w(hx, hy)[0], y: s2w(hx, hy)[1], vx: 0, vy: 0, life: 0, max: 0.8, r: 5, c: '255,150,60' });
        break;
      }
      case 'bolt': {
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 3; ctx.shadowColor = '#9cf'; ctx.shadowBlur = 14;
        const rng = mulberry32((p.seed * 1e9) | 0); let x = sx + (rng() - 0.5) * 80, y = sy - 420; ctx.beginPath(); ctx.moveTo(x, y);
        while (y < sy) { y += 24 + rng() * 20; x += (rng() - 0.5) * 34; x = lerp(x, sx, (y - (sy - 420)) / 420 * 0.35); ctx.lineTo(Math.min(y, sy) === sy ? sx : x, Math.min(y, sy)); }
        ctx.stroke(); ctx.shadowBlur = 0; break;
      }
      case 'flash': ctx.globalAlpha = (1 - k) * 0.55; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, R.W, R.H); break;
    }
  }
  ctx.globalAlpha = 1;
  R.parts = keep;
}

// ---------------- trade routes (batched, world-space paths) ----------------
function buildRoutePaths() {
  R.routeT = performance.now();
  const eco = R.mode === 'economy';
  const rs = [...G.routes.values()].filter(r => r.v > 3).sort((a, b) => b.v - a.v).slice(0, eco ? 420 : 160);
  const buckets = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  const mx = rs.length ? rs[0].v : 1;
  rs.forEach(r => {
    const a = cityMap.get(r.a), b = cityMap.get(r.b); if (!a || !b) return;
    const k = Math.min(3, Math.floor(Math.sqrt(r.v / mx) * 4));
    const ax = a.x + 0.5, ay = a.y + 0.5, bx = b.x + 0.5, by = b.y + 0.5;
    const p = buckets[k]; p.moveTo(ax, ay); p.quadraticCurveTo((ax + bx) / 2 + (ay - by) * 0.12, (ay + by) / 2 + (bx - ax) * 0.12, bx, by);
  });
  R.routePaths = buckets; R.routeN = rs.length;
}
function drawRoutes(ctx, z) {
  const eco = R.mode === 'economy';
  if (!(eco || (R.mode === 'political' && z >= 7))) return;
  if (!R.routePaths || performance.now() - R.routeT > 1500 || R.routeMode !== R.mode) { R.routeMode = R.mode; buildRoutePaths(); }
  const [ox, oy] = w2s(0, 0);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z);
  ctx.lineCap = 'round';
  const widths = eco ? [1, 1.6, 2.4, 3.4] : [0.8, 1, 1.3, 1.6], alphas = eco ? [0.35, 0.55, 0.75, 0.95] : [0.18, 0.25, 0.32, 0.4];
  for (let k = 0; k < 4; k++) {
    ctx.strokeStyle = `rgba(255,214,110,${alphas[k]})`; ctx.lineWidth = widths[k] / z;
    if (eco) { ctx.setLineDash([4 / z, 4 / z]); ctx.lineDashOffset = -R.time * 10 / z; }
    ctx.stroke(R.routePaths[k]);
  }
  ctx.setLineDash([]); ctx.restore();
}

// ---------------- main draw ----------------
const ROOF = [[150, 108, 66], [168, 118, 70], [182, 92, 60], [176, 84, 58], [140, 64, 52], [120, 72, 64], [96, 98, 110], [170, 182, 196], [196, 200, 210]];
function drawWorld(dt) {
  const t0 = performance.now();
  const ctx = R.ctx, z = R.cam.z;
  R.time += dt;
  if (typeof drainTerrainQ === 'function') drainTerrainQ(R._busy ? 1 : UI.speed || z >= HIRES_Z ? 3 : 8);
  if (R.fly) { const f = 1 - Math.pow(0.02, dt); R.cam.x = lerp(R.cam.x, R.fly.x, f); R.cam.y = lerp(R.cam.y, R.fly.y, f); R.cam.z = lerp(R.cam.z, R.fly.z, f); if (Math.abs(R.cam.x - R.fly.x) < 0.05 && Math.abs(R.cam.z - R.fly.z) < 0.05) R.fly = null; }
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  let shx = 0, shy = 0; if (R.shake > 0.2) { shx = rrange(-R.shake, R.shake); shy = rrange(-R.shake, R.shake); R.shake *= Math.pow(0.03, dt); }
  ctx.translate(shx, shy);
  R._sprBudget = 2; // a town that changed keeps its old picture until its turn (new towns are always drawn)
  R._chkBudget = 6; R._hiBudget = 6; R._hiT = null;
  // close-up pieces that were not built last frame (out of time): repaint their spot so they get another turn
  if (R._hiMiss.size) { for (const k of R._hiMiss) { const [cx, cy] = k.split('|').map(Number); baseDirty([cx * HIRES_N, cy * HIRES_N, cx * HIRES_N + HIRES_N, cy * HIRES_N + HIRES_N]); } R._hiMiss.clear(); }
  const [ox, oy] = w2s(0, 0);
  // blit only the visible part of each world-sized layer (viewport culling for the big canvases)
  const [wx0, wy0] = s2w(R.view.l, R.view.t), [wx1, wy1] = s2w(R.W, R.H);
  const cx0 = clamp(Math.floor(wx0) - 1, 0, M.W), cy0 = clamp(Math.floor(wy0) - 1, 0, M.H), cx1 = clamp(Math.ceil(wx1) + 1, 0, M.W), cy1 = clamp(Math.ceil(wy1) + 1, 0, M.H);
  if (R._ovJob || (R.ovDirty && performance.now() - R.ovT > (R._busy ? 1500 : typeof UI !== 'undefined' && UI.speed >= 3 ? 650 : 300))) buildOverlay(R._busy || (typeof UI !== 'undefined' && UI.speed >= 3) ? 4 : 8); // full-map rebuild: less often at high speed
  // The map background (sea, terrain, territory fill, borders) is several full-screen blends — the main cost when
  // zoomed in. While the camera is still and nothing on the map changed, paint it once and reuse it every frame.
  const paintBase = (c, ox, oy, fast, b) => {
    const [x0, y0, x1, y1] = b ? [Math.max(cx0, b[0]), Math.max(cy0, b[1]), Math.min(cx1, b[2]), Math.min(cy1, b[3])] : [cx0, cy0, cx1, cy1];
    if (x1 <= x0 || y1 <= y0) return;
    const layer = (img, k) => c.drawImage(img, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, ox + x0 * z, oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z);
    c.fillStyle = '#0e2747'; c.fillRect(-20, -20, R.W + 40, R.H + 40); // a dirty-rect repaint is clipped by the caller
    // upscaling uses the cheap bilinear filter; the expensive 'high' filter only matters when shrinking
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = fast || z > M.S ? 'low' : 'medium';
    if (R._noTiles) layer(terrainCanvas, M.S); else drawTerrainTiles(c, x0, y0, x1, y1, ox, oy, z, R.dpr || 1);
    if (z >= HIRES_Z) drawHiresTerrain(c, z, ox, oy, x0, y0, x1, y1);
    if (R.ovFill) { c.globalAlpha = 1; layer(R.ovFill, 1); layer(R.ovBorder, OS); }
  };
  // The map background (sea, terrain, territory, borders) is cached in R.base. Panning shifts the cached picture by
  // whole pixels and paints only the strip that came into view; zooming or a map change repaints it all.
  const d = R.dpr || 1, vkey = [z.toFixed(4), R.W, R.H, d, R.terGen, R.mode].join('|');
  if (!R.base || R.base.width !== R.cv.width || R.base.height !== R.cv.height) {
    R.base = document.createElement('canvas'); R.base.width = R.cv.width; R.base.height = R.cv.height;
    R.base2 = document.createElement('canvas'); R.base2.width = R.cv.width; R.base2.height = R.cv.height; R.baseKey = '';
  }
  const zooming = R._lastZ !== undefined && Math.abs(R._lastZ - z) > 1e-4; R._lastZ = z;
  const full = (fast) => { R.baseDirty.length = 0; const bc = R.base.getContext('2d', { alpha: false }); bc.setTransform(d, 0, 0, d, 0, 0); paintBase(bc, ox, oy, fast); R.baseOx = ox; R.baseOy = oy; R.baseKey = vkey; R.baseFast = !!fast; };
  const _pt0 = performance.now(); R.perf = R.perf || { full: 0, strip: 0, dirty: 0, n: 0 };
  if (R.baseKey !== vkey) full(zooming);
  else {
    const dx = Math.round((ox - R.baseOx) * d), dy = Math.round((oy - R.baseOy) * d), moved = Math.abs(ox - R._lastOx) + Math.abs(oy - R._lastOy) > 1e-3;
    if (dx || dy) {
      if (Math.abs(dx) > R.cv.width * 0.7 || Math.abs(dy) > R.cv.height * 0.7) full(true);
      else {
        const nc = R.base2.getContext('2d', { alpha: false }); nc.setTransform(1, 0, 0, 1, 0, 0); nc.drawImage(R.base, dx, dy);
        R.baseOx += dx / d; R.baseOy += dy / d;
        nc.setTransform(d, 0, 0, d, 0, 0); nc.save(); nc.beginPath();
        const W = R.W, H = R.H, ex = dx / d, ey = dy / d;
        const W1 = R.cv.width / d, H1 = R.cv.height / d, sx1 = Math.ceil(ex + 1), sy1 = Math.ceil(ey + 1), sx2 = Math.floor(W1 + ex - 1), sy2 = Math.floor(H1 + ey - 1);
        if (ex > 0) nc.rect(0, 0, sx1, H1); else if (ex < 0) nc.rect(sx2, 0, W1 - sx2, H1);
        if (ey > 0) nc.rect(0, 0, W1, sy1); else if (ey < 0) nc.rect(0, sy2, W1, H1 - sy2);
        nc.clip(); paintBase(nc, R.baseOx, R.baseOy, R.baseFast); nc.restore();
        const t = R.base; R.base = R.base2; R.base2 = t;
      }
    } else if (!moved && (R.baseFast || R.baseOx !== ox || R.baseOy !== oy)) full(false); // settled: one exact, full-quality repaint
  }
  R.perf.strip += performance.now() - _pt0; const _pt1 = performance.now();
  // parts of the map that changed (repainted terrain, new borders, a sharpened close-up piece): repaint just those
  if (R.baseDirty.length) {
    const L = R.baseDirty; R.baseDirty = []; let area = 0, all = false;
    for (const r of L) { if (r === 'full') { all = true; break; } area += Math.max(0, Math.min(cx1, r[2]) - Math.max(cx0, r[0])) * Math.max(0, Math.min(cy1, r[3]) - Math.max(cy0, r[1])); }
    if (all || area > (cx1 - cx0) * (cy1 - cy0) * 0.6) full(R.baseFast);
    else {
      const bc = R.base.getContext('2d', { alpha: false }); bc.setTransform(d, 0, 0, d, 0, 0);
      for (const r of L) { const b = [Math.floor(r[0]) - 1, Math.floor(r[1]) - 1, Math.ceil(r[2]) + 1, Math.ceil(r[3]) + 1]; const X0 = Math.floor((R.baseOx + b[0] * z) * d) / d, Y0 = Math.floor((R.baseOy + b[1] * z) * d) / d, X1 = Math.ceil((R.baseOx + b[2] * z) * d) / d, Y1 = Math.ceil((R.baseOy + b[3] * z) * d) / d;
        bc.save(); bc.beginPath(); bc.rect(X0, Y0, X1 - X0, Y1 - Y0); bc.clip(); paintBase(bc, R.baseOx, R.baseOy, R.baseFast, [b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3]); bc.restore(); } // source wider than the clip, so the filter sees the same neighbours
    }
  }
  R.perf.dirty += performance.now() - _pt1; R.perf.n++;
  R._lastOx = ox; R._lastOy = oy;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  if (R.shake > 0.2) ctx.translate(Math.round(shx * d), Math.round(shy * d));
  ctx.drawImage(R.base, 0, 0); ctx.restore();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
  // visible tile window
  const [vx0, vy0] = s2w(R.view.l, R.view.t), [vx1, vy1] = s2w(R.view.r, R.view.b);
  R.vis = { x0: vx0 - 2, y0: vy0 - 2, x1: vx1 + 2, y1: vy1 + 2 };
  // resource icons in economy mode
  if (R.mode === 'economy' && z >= 6) {
    const sz = clamp(z * 0.8, 10, 20);
    for (let y = Math.max(0, vy0 | 0); y < Math.min(M.H, vy1 + 1); y++) for (let x = Math.max(0, vx0 | 0); x < Math.min(M.W, vx1 + 1); x++) { const i = y * M.W + x, r = M.res[i], wk = M.work ? M.work[i] : 0; if (wk) { const [sx, sy] = w2s(x + 0.5, y + 0.5); blit(ctx, emojiSprite(WORKS[WORK_K[wk]].icon, 14), sx, sy, sz / 14 * (0.8 + M.workLv[i] * 0.15)); } else if (resShown(r)) { const [sx, sy] = w2s(x + 0.5, y + 0.5); blit(ctx, emojiSprite(RES[r].icon, 14), sx, sy, sz / 14); } }
  }
  // fires & volcano smoke
  if (G._fires && G._fires.length) {
    for (const i of G._fires) { const x = i % M.W, y = (i / M.W) | 0; if (x < R.vis.x0 || x > R.vis.x1 || y < R.vis.y0 || y > R.vis.y1) continue; const [sx, sy] = w2s(x, y); const fl = 0.5 + 0.5 * Math.sin(R.time * 12 + i); ctx.fillStyle = `rgba(255,${(90 + fl * 90) | 0},20,${0.55 + fl * 0.3})`; ctx.fillRect(sx, sy, z, z); if (Math.random() < 0.03 * dt * 60) addP({ t: 'smoke', x: x + 0.5, y: y + 0.5, vx: 0.1, vy: -0.6, life: 0, max: 2, r: 4, c: '60,55,50' }); }
  }
  if (G.volcanoes) for (const v of G.volcanoes) if (v.until > G.tick && Math.random() < dt * 8 && onScreen(v.x, v.y)) addP({ t: 'smoke', x: v.x + 0.5, y: v.y + 0.3, vx: rrange(0.1, 0.4), vy: rrange(-0.9, -0.4), life: 0, max: rrange(2, 4), r: rrange(4, 8), c: '70,62,60' });
  drawRoutes(ctx, z);
  // selection: province highlight
  if (R.sel && R.sel.type === 'city' && z < 12) { // up close the town's ring and plots mark the selection instead
    const c = cityMap.get(R.sel.id);
    if (c) { ctx.fillStyle = 'rgba(255,240,160,0.22)'; for (const t of c.tiles) { const [sx, sy] = w2s(t % M.W, (t / M.W) | 0); ctx.fillRect(sx, sy, z + 0.5, z + 0.5); } }
  }
  drawScenery(ctx, z);
  drawRuins(ctx, z);
  drawDeposits(ctx, z);
  drawWorks(ctx, z);
  drawWalls(ctx, z);
  drawForts(ctx, z);
  layoutNationLabels(z);
  drawCities(ctx, z);
  drawFallout(ctx, z);
  drawCataSign(ctx, z);
  drawTrenches(ctx, z);
  drawUnits(ctx, z);
  drawAir(ctx, z);
  sweepUVis();
  drawParticles(dt);
  drawLabels(ctx, z);
  drawPins(ctx, z);
  if (typeof nuclearWinter === 'function' && nuclearWinter()) { ctx.fillStyle = 'rgba(110,112,120,0.22)'; ctx.fillRect(R.view.l, R.view.t, R.W, R.H); }
  // clouds
  const ca = clamp((7 - z) / 5, 0, 1) * 0.45 * (UI.clouds ? 1 : 0);
  if (ca > 0.01) {
    ctx.globalAlpha = ca; const cs = 512 * Math.max(1, z / 4); const off = (R.time * 6) % cs;
    const [wx0, wy0] = [ox - cs + off, oy - cs + off * 0.3 % cs];
    for (let y = wy0; y < oy + M.H * z; y += cs) for (let x = wx0; x < ox + M.W * z; x += cs) if (x + cs > R.view.l && x < R.view.r && y + cs > R.view.t && y < R.H) ctx.drawImage(R.clouds, x, y, cs, cs);
    ctx.globalAlpha = 1;
  }
  drawRivalMarks(ctx); drawPing(ctx);
  // brush cursor
  if (R.brush) { const [sx, sy] = w2s(R.brush.x, R.brush.y); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(sx, sy, R.brush.r * z, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  R.frameMs = R.frameMs * 0.9 + (performance.now() - t0) * 0.1;
}
function inVis(x, y) { const v = R.vis; return x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1; }
function drawRuins(ctx, z) {
  if (z < 4) return;
  const s = clamp(z * 0.35, 3, 9);
  const spr = sprite(`ruin|${Math.round(s)}`, s * 2.4, s * 2.4, (x, w, h) => {
    const cx = w / 2, cy = h / 2; x.fillStyle = '#7a7066'; x.strokeStyle = '#2a2420'; x.lineWidth = 1;
    x.fillRect(cx - s, cy - s * 0.2, s * 0.5, s * 0.9); x.strokeRect(cx - s, cy - s * 0.2, s * 0.5, s * 0.9);
    x.fillRect(cx + s * 0.4, cy - s * 0.7, s * 0.5, s * 1.4); x.strokeRect(cx + s * 0.4, cy - s * 0.7, s * 0.5, s * 1.4);
    x.fillRect(cx - s * 0.3, cy + s * 0.3, s * 1.2, s * 0.4);
  });
  ctx.globalAlpha = 0.85;
  for (const r of G.ruins) {
    if (!inVis(r.x, r.y)) continue; const [sx, sy] = w2s(r.x + 0.5, r.y + 0.5);
    blit(ctx, spr, sx, sy);
    if (z >= 12) { ctx.font = `italic ${clamp(z * 0.5, 9, 12)}px Georgia,serif`; ctx.fillStyle = 'rgba(230,220,200,0.85)'; ctx.textAlign = 'center'; ctx.fillText(`ruins of ${r.name}`, sx, sy + s * 1.9); }
  }
  ctx.globalAlpha = 1;
}
// ---------------- city art (toy diorama) ----------------
// A city is drawn once per (size, era, walls, defence rank, buildings, zoom bucket) into a sprite: fields around
// it, a ring wall whose top is the colour of its defence rank, houses in the style of its age, a keep for a
// capital and a domed temple if it has one. Houses keep a readable size; bigger cities get more of them.
const CITY_RT = [0.45, 0.65, 0.88, 1.12, 1.38, 1.65, 1.95, 2.3]; // footprint radius in tiles, by size class
const CITY_SQ = 0.68; // the diorama is seen from above at an angle: rings are squashed vertically
function cityFoot(c, z) { return CITY_RT[c.sc] * z; }
function cityStyle(era) {
  if (era <= 1) return { k: 'hut', wall: ['#c9a06a', '#b78a55'], roof: ['#e1b85a', '#d4a548', '#c99a3e'], stone: '#8a6438', palisade: true };
  if (era <= 4) return { k: 'house', wall: ['#f2e3c6', '#e9d3a6', '#f6ecd8', '#ead9b8'], roof: ['#c0533a', '#a8452f', '#d0683e', '#b85e3a'], stone: '#cbbfa8' };
  if (era === 5) return { k: 'house', wall: ['#f6f2ea', '#efe8dc', '#f8f6f0'], roof: ['#4a6f9e', '#5a6676', '#c25a3a', '#3f5f8a'], stone: '#d8d4cc' };
  if (era === 6) return { k: 'brick', wall: ['#b5654a', '#a85a44', '#c27358', '#9a5a48'], roof: ['#4a4a52', '#5a5560', '#3e3e46'], stone: '#a9a7a4', chimney: true };
  return { k: 'block', wall: ['#e6e8ec', '#d5dae2', '#c8d0da', '#f0f0f2'], roof: ['#5a6270', '#6c7480', '#4a5260'], stone: '#b4b6bc', glass: true };
}
function citySprite(c, civ, z) {
  const zb = Math.round(Math.log(z) / Math.log(1.2));
  const zq = Math.pow(1.2, zb);
  const dt = defTier(c), sanct = c.sanct != null && c.faith === c.sanctF ? 1 : 0;
  const pb = Math.floor(Math.log2(Math.max(1, c.pop)) * 2); // houses grow in steps as the city grows
  const key = `city|${c.id}|${c.sc}|${pb}|${civ.era}|${c.b.walls}|${dt}|${c.b.temple ? 1 : 0}${sanct}|${civ.capital === c.id ? 1 : 0}|${zb}|${civ.id}`;
  // zooming used to rebuild every visible city drawing in one frame (a visible hitch): build a few per frame
  // and keep showing the city's previous drawing, rescaled, until its turn comes
  const have = SPR.get(key); if (have) return have;
  const prev = R._cityLast.get(c.id);
  if (prev && R._sprBudget <= 0) return prev;
  R._sprBudget--;
  const made = citySpriteBuild(c, civ, key, zq, dt, sanct); made.zq = zq; R._cityLast.set(c.id, made); return made;
}
function _shade(hex, k) { return shadeHex(hex, k); }
function citySpriteBuild(c, civ, key, zq, dt, sanct) {
  const st = cityStyle(civ.era), cap = civ.capital === c.id;
  const Rp = cityFoot(c, zq), field = c.sc >= 1 ? zq * (0.55 + c.sc * 0.06) : zq * 0.3;
  const hw = clamp(zq * 0.26, 4.5, 13) * (c.sc <= 1 ? 0.9 : 1); // house width in px
  const top = hw * 4.5 + (cap ? hw * 3 : 0);
  const size = Math.ceil((Rp + field) * 2 + 8), H = Math.ceil(size * CITY_SQ + top + 10);
  const spr = sprite(key, size, H, (x, w, h) => {
    const cx = w / 2, cy = h - (Rp + field) * CITY_SQ - 5; // ground centre (houses rise above it)
    let seed = c.id * 9973 + 17; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pickc = a => a[Math.floor(rnd() * a.length)];
    const civc = civ.color, tint = (hex, k) => { const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return '#' + [lerp(r, civc[0], k), lerp(g, civc[1], k), lerp(b, civc[2], k)].map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); };
    const landAt = (dx, dy) => { const tx = Math.floor(c.x + 0.5 + dx / zq), ty = Math.floor(c.y + 0.5 + dy / zq / CITY_SQ); if (!inB(tx, ty)) return false; const i = ty * M.W + tx; return isLand(i) && M.biome[i] !== B.MOUNTAIN && M.biome[i] !== B.SNOW; };
    // --- fields: a patchwork ring around the settlement
    const nf = c.sc === 0 ? 3 : 6 + c.sc * 4;
    const fcols = ['#e8cf5a', '#c9df6a', '#d7a94c', '#a8d25a', '#efe08a', '#b9d870'];
    for (let k = 0; k < nf; k++) {
      const a = rnd() * 6.283, r = Rp * 1.02 + rnd() * field * 0.9, fx = Math.cos(a) * r, fy = Math.sin(a) * r;
      if (!landAt(fx, fy)) continue;
      const fw = hw * (1.6 + rnd() * 1.6), fh = hw * (1.0 + rnd() * 0.8), rot = (rnd() - 0.5) * 0.7;
      x.save(); x.translate(cx + fx, cy + fy * CITY_SQ); x.rotate(rot);
      x.fillStyle = 'rgba(60,50,20,0.22)'; x.fillRect(-fw / 2 + 1, -fh / 2 + 1.5, fw, fh);
      x.fillStyle = fcols[k % fcols.length]; x.fillRect(-fw / 2, -fh / 2, fw, fh);
      if (fh > 5) { x.strokeStyle = 'rgba(120,100,40,0.32)'; x.lineWidth = 0.8; for (let l = -fh / 2 + 2.5; l < fh / 2; l += 3) { x.beginPath(); x.moveTo(-fw / 2 + 1, l); x.lineTo(fw / 2 - 1, l); x.stroke(); } }
      x.restore();
    }
    // --- the settled ground
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, Rp * 1.05); g.addColorStop(0, 'rgba(170,140,95,0.55)'); g.addColorStop(0.8, 'rgba(160,130,90,0.4)'); g.addColorStop(1, 'rgba(160,130,90,0)');
    x.save(); x.scale(1, CITY_SQ); x.fillStyle = g; x.beginPath(); x.arc(cx, cy / CITY_SQ, Rp * 1.05, 0, 6.283); x.fill(); x.restore();
    // --- drawing helpers
    const shadow = (px, py, ww) => { x.fillStyle = 'rgba(30,25,10,0.28)'; x.beginPath(); x.ellipse(px + ww * 0.25, py + 1, ww * 0.75, ww * 0.3, 0, 0, 6.283); x.fill(); };
    const house = (px, py, ww, hh, wall, roof) => {
      shadow(px, py, ww); const d = ww * 0.42;
      x.fillStyle = _shade(wall, 0.74); x.beginPath(); x.moveTo(px + ww / 2, py); x.lineTo(px + ww / 2 + d, py - d * 0.5); x.lineTo(px + ww / 2 + d, py - d * 0.5 - hh); x.lineTo(px + ww / 2, py - hh); x.fill();
      x.fillStyle = wall; x.fillRect(px - ww / 2, py - hh, ww, hh);
      if (ww > 6) { x.fillStyle = 'rgba(60,40,20,0.7)'; x.fillRect(px - ww * 0.11, py - hh * 0.5, ww * 0.22, hh * 0.5); }
      const rh = ww * 0.55;
      x.fillStyle = _shade(roof, 0.78); x.beginPath(); x.moveTo(px, py - hh - rh); x.lineTo(px + d, py - hh - rh - d * 0.5); x.lineTo(px + ww / 2 + d + 1, py - hh - d * 0.5); x.lineTo(px + ww / 2 + 1, py - hh); x.closePath(); x.fill();
      x.fillStyle = roof; x.beginPath(); x.moveTo(px - ww / 2 - 1, py - hh); x.lineTo(px, py - hh - rh); x.lineTo(px + ww / 2 + 1, py - hh); x.closePath(); x.fill();
    };
    const hut = (px, py, ss, roof) => {
      shadow(px, py, ss);
      x.fillStyle = pickc(st.wall); x.fillRect(px - ss / 2, py - ss * 0.5, ss, ss * 0.5);
      x.fillStyle = roof; x.beginPath(); x.moveTo(px - ss * 0.68, py - ss * 0.42); x.lineTo(px, py - ss * 1.3); x.lineTo(px + ss * 0.68, py - ss * 0.42); x.closePath(); x.fill();
      x.fillStyle = _shade(roof, 0.82); x.beginPath(); x.moveTo(px, py - ss * 1.3); x.lineTo(px + ss * 0.68, py - ss * 0.42); x.lineTo(px + ss * 0.12, py - ss * 0.42); x.closePath(); x.fill();
      if (ss > 6) { x.fillStyle = '#5a3c22'; x.fillRect(px - ss * 0.1, py - ss * 0.3, ss * 0.2, ss * 0.3); }
    };
    const block = (px, py, ww, hh, wall, roof, glass, chimney) => { // flat-roofed brick or modern block
      shadow(px, py, ww); const d = ww * 0.42;
      x.fillStyle = _shade(wall, 0.72); x.beginPath(); x.moveTo(px + ww / 2, py); x.lineTo(px + ww / 2 + d, py - d * 0.5); x.lineTo(px + ww / 2 + d, py - d * 0.5 - hh); x.lineTo(px + ww / 2, py - hh); x.fill();
      x.fillStyle = wall; x.fillRect(px - ww / 2, py - hh, ww, hh);
      x.fillStyle = roof; x.beginPath(); x.moveTo(px - ww / 2, py - hh); x.lineTo(px + ww / 2, py - hh); x.lineTo(px + ww / 2 + d, py - hh - d * 0.5); x.lineTo(px - ww / 2 + d, py - hh - d * 0.5); x.closePath(); x.fill();
      if (ww > 5) { x.fillStyle = glass ? 'rgba(90,150,210,0.85)' : 'rgba(250,230,160,0.75)'; for (let wy = py - hh + 2; wy < py - 2.5; wy += glass ? 3 : 4) for (let wx = px - ww / 2 + 1.5; wx < px + ww / 2 - 1.5; wx += 3) x.fillRect(wx, wy, 1.4, 1.4); }
      if (chimney) { x.fillStyle = '#5a4a44'; x.fillRect(px + ww * 0.15, py - hh - d * 0.5 - hw * 0.9, ww * 0.16, hw * 0.9); }
    };
    const tower = (px, py, ww, hh, stone, capc, flat) => {
      shadow(px, py, ww);
      x.fillStyle = _shade(stone, 0.72); x.fillRect(px, py - hh, ww / 2, hh);
      x.fillStyle = stone; x.fillRect(px - ww / 2, py - hh, ww / 2, hh);
      x.fillStyle = _shade(stone, 1.08); for (let i = -ww / 2; i < ww / 2 - 0.5; i += ww / 3) x.fillRect(px + i, py - hh - ww * 0.22, ww / 6, ww * 0.22);
      if (capc && !flat) { x.fillStyle = capc; x.beginPath(); x.moveTo(px - ww / 2 - 1, py - hh - 1); x.lineTo(px, py - hh - ww * 1.1); x.lineTo(px + ww / 2 + 1, py - hh - 1); x.closePath(); x.fill(); }
      else if (capc) { x.fillStyle = capc; x.fillRect(px - ww / 2, py - hh - 2, ww, 2); }
    };
    const flag = (px, py, col, hh) => { x.strokeStyle = '#4a3a2a'; x.lineWidth = Math.max(1, hw * 0.14); x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - hh); x.stroke(); x.fillStyle = col; x.beginPath(); x.moveTo(px, py - hh); x.quadraticCurveTo(px + hw * 0.6, py - hh - hw * 0.2, px + hw * 1.1, py - hh + hw * 0.25); x.lineTo(px, py - hh + hw * 0.65); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 0.6; x.stroke(); };
    // --- the wall: drawn in two halves so the houses stand inside it
    const walls = c.b.walls || 0, rx = Rp * 0.98, ry = Rp * 0.98 * CITY_SQ;
    const rank = dt >= 1 ? DEF_TIERS[dt].c : null;
    const stone = st.stone, th = hw * (0.75 + walls * 0.15), towers = st.palisade ? 0 : walls >= 1 ? 2 + walls * 2 : 0;
    const wallHalf = back => {
      if (!walls) return;
      const seg = 40;
      for (let k = 0; k < seg; k++) {
        const a0 = k / seg * 6.283, a1 = (k + 1) / seg * 6.283, mid = (a0 + a1) / 2, isBack = Math.sin(mid) < 0;
        if (back !== isBack) continue;
        if (!isBack && Math.abs(mid - Math.PI / 2) < 0.2) continue; // the gate
        const x0 = cx + Math.cos(a0) * rx, y0 = cy + Math.sin(a0) * ry, x1 = cx + Math.cos(a1) * rx, y1 = cy + Math.sin(a1) * ry;
        x.fillStyle = isBack ? _shade(stone, 0.8) : stone;
        x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.lineTo(x1, y1 - th); x.lineTo(x0, y0 - th); x.closePath(); x.fill();
        if (st.palisade) { x.fillStyle = _shade(stone, 0.65); x.beginPath(); x.moveTo(x0, y0 - th); x.lineTo((x0 + x1) / 2, (y0 + y1) / 2 - th - hw * 0.35); x.lineTo(x1, y1 - th); x.closePath(); x.fill(); }
        const band = rank || _shade(stone, 1.1);
        x.fillStyle = band; x.beginPath(); x.moveTo(x0, y0 - th); x.lineTo(x1, y1 - th); x.lineTo(x1, y1 - th - Math.max(1.6, hw * 0.3)); x.lineTo(x0, y0 - th - Math.max(1.6, hw * 0.3)); x.closePath(); x.fill();
      }
      for (let t = 0; t < towers; t++) {
        const a = t / towers * 6.283 + 0.4, isBack = Math.sin(a) < 0; if (back !== isBack) continue;
        tower(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry + 1, hw * 1.15, th * 2.1, stone, rank || _shade(stone, 0.75), st.k === 'brick' || st.k === 'block');
      }
      if (!back && !st.palisade) { tower(cx - hw * 1.1, cy + ry + 1, hw, th * 1.9, stone, rank || _shade(stone, 0.75), st.k === 'brick' || st.k === 'block'); tower(cx + hw * 1.1, cy + ry + 1, hw, th * 1.9, stone, rank || _shade(stone, 0.75), st.k === 'brick' || st.k === 'block'); }
    };
    wallHalf(true);
    // --- houses (sunflower layout: evenly spread, deterministic), plus landmarks
    const rin = Rp * (walls ? 0.8 : 0.95);
    const area = Math.PI * rin * rin * CITY_SQ;
    const pf = clamp((c.pop - SIZE_T[c.sc]) / Math.max(1, (SIZE_T[c.sc + 1] || SIZE_T[c.sc] * 2) - SIZE_T[c.sc]), 0, 1);
    const n = clamp(Math.round(area / (hw * hw * 1.9) * (0.7 + pf * 0.3)), c.sc === 0 ? 2 : 4, 80);
    const items = [];
    for (let k = 0; k < n; k++) { const r = Math.sqrt((k + 0.5) / n) * rin, a = k * 2.39996 + c.id; items.push(['h', cx + Math.cos(a) * r + (rnd() - 0.5) * hw * 0.4, cy + Math.sin(a) * r * CITY_SQ, r / rin]); }
    const keepAt = cap ? [cx - hw * 0.4, cy - hw * 0.2] : null, templeAt = c.b.temple || sanct ? [cx + rin * 0.42, cy + rin * 0.18 * CITY_SQ] : null;
    const clear = (it, p, d) => !p || Math.hypot(it[1] - p[0], (it[2] - p[1]) / CITY_SQ) > d;
    let list = items.filter(it => clear(it, keepAt, hw * 1.6) && clear(it, templeAt, hw * (sanct ? 2.4 : 1.7)));
    if (keepAt) list.push(['k', keepAt[0], keepAt[1], 0]);
    if (templeAt) list.push(['t', templeAt[0], templeAt[1], 0]);
    list.sort((a, b) => a[2] - b[2]);
    for (const [kind, px, py, rr] of list) {
      if (kind === 'h') {
        const centre = 1 - rr, tall = c.sc >= 4 ? 1 + centre * (c.sc - 3) * 0.35 : 1;
        const ww = hw * (0.85 + rnd() * 0.35), hh = hw * (0.8 + rnd() * 0.5) * tall;
        if (st.k === 'hut') hut(px, py, ww * 1.05, pickc(st.roof));
        else if (st.k === 'house') house(px, py, ww, hh, pickc(st.wall), tint(pickc(st.roof), 0.2));
        else if (st.k === 'brick') block(px, py, ww, hh * 1.1, pickc(st.wall), pickc(st.roof), false, rnd() < 0.35);
        else block(px, py, ww, hh * (1 + centre * 1.4), pickc(st.wall), pickc(st.roof), true, false);
      } else if (kind === 'k') { // the capital's keep (a domed hall in the modern ages) with the nation's flag
        if (st.k === 'brick' || st.k === 'block') { block(px, py, hw * 2.4, hw * 1.6, '#eeeae2', '#d8d2c4', false, false); x.fillStyle = '#d9b44a'; x.beginPath(); x.arc(px + hw * 0.4, py - hw * 2.0, hw * 0.75, Math.PI, 0); x.fill(); flag(px + hw * 0.4, py - hw * 2.7, civ.colorStr, hw * 1.6); }
        else { tower(px, py, hw * 2.2, hw * 3.6, st.k === 'hut' ? '#a8865a' : '#d2ccc0', civ.colorStr, false); flag(px, py - hw * 3.6 - hw * 2.3, civ.colorStr, hw * 1.7); }
      } else { // a temple (bigger, with columns, for a sanctuary); its dome takes the colour of the city's faith
        const fc = c.faith >= 0 && G.religions[c.faith] ? G.religions[c.faith].color : [233, 185, 60];
        const ww = hw * (sanct ? 3 : 2.2);
        house(px, py, ww, hw * (sanct ? 1.5 : 1.1), '#f4efe6', '#f4efe6');
        if (sanct) { x.fillStyle = '#ffffff'; for (let k2 = 0; k2 < 5; k2++) x.fillRect(px - ww / 2 + 1 + k2 * (ww - 3) / 4, py - hw * 1.5, 1.2, hw * 1.5); }
        x.fillStyle = rgbStr(fc); x.beginPath(); x.arc(px, py - hw * (sanct ? 2.2 : 1.7), ww * 0.32, Math.PI, 0); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.45)'; x.beginPath(); x.arc(px - ww * 0.1, py - hw * (sanct ? 2.3 : 1.8), ww * 0.12, Math.PI, 0); x.fill();
      }
    }
    wallHalf(false);
    if (!cap && c.sc >= 2) flag(cx + rx * 0.55, cy - ry * 0.4, civ.colorStr, hw * 2.2); // a banner over every town
  });
  spr.gy = (spr.h - (Rp + field) * CITY_SQ - 5) - spr.h / 2; // the ground centre, relative to the sprite centre
  return spr;
}
// ---- cached city markers and name labels (drawing ~300 of each from scratch every frame was the main cost when zoomed out)
const LBL = new Map();
function lruGet(m, key, make, cap = 1600) {
  let v = m.get(key); if (v) return v; v = make(); m.set(key, v);
  if (m.size > cap) { let n = 0; for (const k of m.keys()) { m.delete(k); if (++n > 300) break; } }
  return v;
}
function labelSprite(t, fs, cap, plaque, col, pop) {
  return lruGet(LBL, `${t}|${fs}|${cap ? 1 : 0}|${plaque ? 1 : 0}|${col}|${pop ? 1 : 0}`, () => {
    const font = pop ? `11px system-ui,sans-serif` : `${cap ? '700' : '600'} ${fs}px Georgia,'Palatino Linotype',serif`;
    const mc = (R._mctx || (R._mctx = document.createElement('canvas').getContext('2d'))); mc.font = font; const tw = mc.measureText(t).width;
    const pw = plaque ? tw + 14 : tw + 8, ph = plaque ? fs + 9 : fs + 8;
    const m = sprCanvas(pw, ph), c = m.c, x = m.x;
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (plaque) { // a cream plaque edged in the nation's colour, like a toy-town name board
      const bw = tw + 14 - 3, bh = fs + 6;
      x.fillStyle = 'rgba(30,22,10,0.35)'; x.fillRect(1.5 + 1.5, 1 + 2, bw, bh);
      x.fillStyle = '#f6eed8'; x.fillRect(1.5, 1, bw, bh);
      x.strokeStyle = col; x.lineWidth = 2; x.strokeRect(2.5, 2, bw - 2, bh - 2);
      x.fillStyle = '#2a2016'; x.fillText(t, pw / 2, 1 + bh / 2 + 0.5);
    } else { x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,0.75)'; x.strokeText(t, pw / 2, ph / 2); x.fillStyle = pop ? '#eef2f4' : cap ? '#ffe9a6' : '#f4efe4'; x.fillText(t, pw / 2, ph / 2); }
    return { c, w: m.w, h: m.h, tw };
  });
}
const MRK = new Map();
function markerSprite(col, rad, inner, cap, dt, fort, god, shz) {
  return lruGet(MRK, `${col}|${rad}|${inner ? 1 : 0}|${cap ? 1 : 0}|${dt}|${fort ? 1 : 0}|${god}|${shz}`, () => {
    // tight box: only as large as the furthest thing drawn
    let e = rad + 1.5;
    if (god) e = Math.max(e, rad + 5.5);
    if (cap) e = Math.max(e, rad + 4 + Math.max(3, rad * 0.6) + 1.5);
    if (dt >= 1) { e = Math.max(e, rad + 2.5 + (1.6 + dt * 0.55) / 2 + 0.5); if (dt >= 4) e = Math.max(e, rad + 3.5 + (5 + dt) / 2 + 0.5); if (fort) e = Math.max(e, rad + 6 + dt * 0.4); }
    if (dt >= 1 && shz) e = Math.max(e, rad * 0.78 + 3 + (shz + 6) / 2 + 0.5);
    const R0 = Math.ceil(e + 0.5), m = sprCanvas(R0 * 2, R0 * 2), c = m.c, x = m.x, w = m.w;
    const sx = R0, sy = R0;
    x.fillStyle = col; x.strokeStyle = 'rgba(10,10,10,0.85)'; x.lineWidth = 1.3; x.beginPath(); x.arc(sx, sy, rad, 0, 6.283); x.fill(); x.stroke();
    if (inner) { x.fillStyle = '#fff'; x.beginPath(); x.arc(sx, sy, rad * 0.42, 0, 6.283); x.fill(); }
    if (cap) drawStar(x, sx, sy - rad - 4, Math.max(3, rad * 0.6), '#ffd84a');
    if (god) { x.strokeStyle = god === 1 ? 'rgba(255,226,120,0.85)' : 'rgba(180,124,255,0.9)'; x.lineWidth = god === 1 ? 1.2 : 1.4; x.setLineDash([2, 2]); x.beginPath(); x.arc(sx, sy, rad + 4, 0, 6.283); x.stroke(); x.setLineDash([]); }
    if (dt >= 1) {
      const T = DEF_TIERS[dt], rr = rad + 2.5;
      if (dt >= 4) { x.strokeStyle = T.g; x.lineWidth = 5 + dt; x.beginPath(); x.arc(sx, sy, rr + 1, 0, 6.283); x.stroke(); }
      x.strokeStyle = 'rgba(15,12,10,0.75)'; x.lineWidth = 1.6 + dt * 0.55; x.beginPath(); x.arc(sx, sy, rr, 0, 6.283); x.stroke();
      x.strokeStyle = T.c; x.lineWidth = 0.8 + dt * 0.45; x.beginPath(); x.arc(sx, sy, rr, 0, 6.283); x.stroke();
      if (fort) { x.lineWidth = 1.2; x.setLineDash([3, 2]); x.beginPath(); x.arc(sx, sy, rr + 3 + dt * 0.4, 0, 6.283); x.stroke(); x.setLineDash([]); }
      if (shz) { const sh = shieldSprite(dt, shz); x.drawImage(sh.c, sx + rad * 0.78 + 3 - sh.w / 2, sy + rad * 0.62 + 3 - sh.h / 2, sh.w, sh.h); }
    }
    return { c, w, h: m.h };
  });
}
function drawCities(ctx, z) {
  const big = z >= CITY_DRAWN_Z;
  const sorted = [];
  for (const c of G.cities) if (inVis(c.x, c.y)) sorted.push(c);
  sorted.sort((a, b) => a.y - b.y);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const labels = [];
  const selId = R.sel && R.sel.type === 'city' ? R.sel.id : -1;
  const selCiv = R.sel && R.sel.type === 'civ' ? R.sel.id : -1;
  for (const c of sorted) {
    const civ = civOf(c); const [sx, sy] = w2s(c.x + 0.5, c.y + 0.5);
    const cap = civ.capital === c.id;
    let rad;
    if (big) {
      const spr = citySprite(c, civ, z), k = z / spr.zq;
      blit(ctx, spr, sx, sy - spr.gy * k, k);
      rad = CITY_RT[c.sc] * z * 0.9;
    } else {
      if (z < 3.2 && c.sc < 2 && !cap) { ctx.fillStyle = civ.colorStr; ctx.fillRect(sx - 1, sy - 1, 2, 2); continue; }
      rad = clamp((1.6 + c.sc * 1.05) * Math.sqrt(z / 5), 1.8, 9);
      // the whole marker (disc, capital star, god's ring, defence-rank rings and shield) is one cached image
      const dt = defTier(c), ringOn = dt >= 1 && (z >= 5.5 || (dt >= 3 && z >= 3)), fort = ringOn && (c.fortY || 0) > G.year;
      const god = civ.id === G.patron && (c.sc >= 1 || cap) ? 1 : G.gods && G.gods.rival && civ.id === G.gods.rival.chosen && (c.sc >= 1 || cap) ? 2 : 0;
      const shz = ringOn && z >= 4 ? Math.round(clamp(z * 0.9, 11, 18)) : 0, rq = Math.round(rad * 2) / 2, inner = c.sc >= 2 || z > 6;
      const ms = markerSprite(civ.colorStr, rq, inner, cap, ringOn ? dt : 0, fort, god, shz);
      blit(ctx, ms, sx, sy);
      if (god === 2 && cap && z >= 2) blit(ctx, emojiSprite('👁️', 13), sx, sy - rad - 16, 1);
    }
    if (!big) { /* the god's ring is part of the cached marker */ }
    else if (civ.id === G.patron && (big || c.sc >= 1 || cap)) { ctx.strokeStyle = 'rgba(255,226,120,0.85)'; ctx.lineWidth = 1.2; ctx.setLineDash([2, 2]); ctx.beginPath(); if (big) ctx.ellipse(sx, sy, rad + 4, (rad + 4) * CITY_SQ, 0, 0, 6.283); else ctx.arc(sx, sy, rad + 4, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); }
    else if (G.gods && G.gods.rival && civ.id === G.gods.rival.chosen && (big || c.sc >= 1 || cap)) { ctx.strokeStyle = 'rgba(180,124,255,0.9)'; ctx.lineWidth = 1.4; ctx.setLineDash([2, 2]); ctx.beginPath(); if (big) ctx.ellipse(sx, sy, rad + 4, (rad + 4) * CITY_SQ, 0, 0, 6.283); else ctx.arc(sx, sy, rad + 4, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); if (cap && z >= 2) blit(ctx, emojiSprite('👁️', 13), sx, sy - rad - 16, 1); }
    // war camps stand beside their city (one per barracks level); a shrine and, below drawing zoom, a sanctuary too
    const shr = z >= 4.5 && G.gods && G.gods.shrines && G.gods.shrines.length && G.gods.shrines.some(sh => sh.c === c.id && shrineLive(sh));
    if (big) {
      const nb = c.b.barracks || 0, foot = CITY_RT[c.sc] * z;
      for (let k = 0; k < nb; k++) {
        const a = 0.25 + k * 0.95 + (c.id % 6) * 0.9, ex = sx + Math.cos(a) * (foot + z * 0.75), ey = sy + Math.sin(a) * (foot + z * 0.75) * CITY_SQ;
        const cs = campSprite(k === 2 || nb >= 3 && k === nb - 1 ? 2 : 1, civ, z); blit(ctx, cs, ex, ey - cs.gy * (z / cs.zq), z / cs.zq);
      }
      if (shr) { const ts = shrineSprite(z); blit(ctx, ts, sx - foot - z * 0.55, sy - foot * 0.3 - ts.gy * (z / ts.zq), z / ts.zq); }
    } else if (z >= 4.5 && (c.sanct != null || shr)) {
      const esz = Math.round(clamp(z * 1.3, 14, 22));
      if (c.sanct != null && c.faith === c.sanctF) blit(ctx, emojiSprite('🕍', Math.round(esz * 1.1)), sx - rad - esz * 0.5, sy - rad - esz * 0.5);
      if (shr) { const hx = sx + rad + esz * 0.6, hy = sy - rad - esz * 0.6; ctx.fillStyle = 'rgba(30,20,8,0.7)'; ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx, hy, esz * 0.8, 0, 6.283); ctx.fill(); ctx.stroke(); blit(ctx, emojiSprite('⛩️', Math.round(esz * 1.2)), hx, hy); }
    }
    // defence rank: a ring in the rank's colour (Bronze .. Diamond), doubled while Fortify is active, and a shield badge
    { const dt = defTier(c);
      if (big && dt >= 1 && !c.b.walls) {
        const T = DEF_TIERS[dt], rr = rad + 2.5, fort = (c.fortY || 0) > G.year;
        if (dt >= 4) { ctx.strokeStyle = T.g; ctx.lineWidth = 5 + dt; ctx.beginPath(); ctx.arc(sx, sy, rr + 1, 0, 6.283); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(15,12,10,0.75)'; ctx.lineWidth = 1.6 + dt * 0.55; ctx.beginPath(); ctx.arc(sx, sy, rr, 0, 6.283); ctx.stroke();
        ctx.strokeStyle = T.c; ctx.lineWidth = 0.8 + dt * 0.45; ctx.beginPath(); ctx.arc(sx, sy, rr, 0, 6.283); ctx.stroke();
        if (fort) { ctx.lineWidth = 1.2; ctx.setLineDash([3, 2]); ctx.beginPath(); ctx.arc(sx, sy, rr + 3 + dt * 0.4, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); }
      }
      if (big && dt >= 1) blit(ctx, shieldSprite(dt, Math.round(clamp(z * 0.5, 11, 15))), sx + rad * 0.95, sy + rad * CITY_SQ * 0.75);
    }
    // status badges (at most two, most urgent first)
    if (z >= 3 && (z >= 5 || c.sc >= 2 || cap)) {
      const bs = [];
      if (G.tick - c.besieged < 3) bs.push('siege');
      if (c.plague > 0) bs.push('plague');
      if (c.starving > 2) bs.push('famine');
      if (c.stab < 20) bs.push('unrest');
      if (bs.length) {
        const bsz = clamp(z * 1.1, 12, 18), off = big ? rad + bsz * 0.5 : rad + bsz * 0.7 + (cap ? 6 : 0);
        bs.slice(0, 2).forEach((b, k, arr) => { const [e, col] = BADGE[b]; blit(ctx, badgeSprite(e, col, bsz), sx + (k - (arr.length - 1) / 2) * (bsz + 2), sy - off - Math.sin(R.time * 3 + k) * 1.2); });
      }
      // under siege: how much of the town's wall still stands
      if (G.tick - c.besieged < 3 && (c.b.walls || 0) > 0) { const bw = clamp(z * 2.2, 22, 44), by = sy - (big ? rad + 4 : rad + 5) - clamp(z * 1.1, 12, 18) - 6, hp = clamp((c.whp ?? 100) / 100, 0, 1); ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(sx - bw / 2 - 1, by - 1, bw + 2, 5); ctx.fillStyle = hp > 0.5 ? '#c9c1ae' : hp > 0 ? '#e0a060' : '#e05040'; ctx.fillRect(sx - bw / 2, by, bw * Math.max(hp, 0.04), 3); }
    }
    // name labels are collected and placed after, largest first
    const want = c.id === selId || z >= 11 || (z >= 8.5 && c.sc >= 1) || (z >= 6.5 && (c.sc >= 2 || cap)) || (z >= 4.5 && (cap || c.sc >= 3)) || (z >= 3.2 && cap && c.sc >= 3) || (civ.id === selCiv && z >= 3 && (cap || c.sc >= 2 || z >= 6));
    if (want) labels.push([c, sx, sy, rad, cap]);
    if (c.id === selId) {
      const rr = rad + 6 + Math.sin(R.time * 4) * 2;
      ctx.strokeStyle = '#ffe680'; ctx.lineWidth = 2; ctx.beginPath(); if (big) ctx.ellipse(sx, sy, rr, rr * CITY_SQ, 0, 0, 6.283); else ctx.arc(sx, sy, rr, 0, 6.283); ctx.stroke();
      if (big && c.sc >= 2) drawPlots(ctx, c, sx, sy, z);
    }
  }
  // collision-avoided city names
  labels.sort((a, b) => (b[0].id === selId) - (a[0].id === selId) || b[4] - a[4] || b[0].pop - a[0].pop);
  const placed = R._cityBoxes = (R._natL || []).map(L => L.box);
  for (const [c, sx, sy, rad, cap] of labels) {
    const fs = clamp(9 + c.sc * 1.1 + (z > 12 ? 2 : 0), 10, 16);
    const vas = civOf(c).vassalOf != null, nm = (vas ? '⛓ ' : '') + (cap && big ? '★ ' : '') + c.name; // vassal towns wear a chain
    const lab = labelSprite(nm, fs, cap, big, big ? civOf(c).colorStr : '');
    const showPop = z >= 12;
    const w = lab.tw + 6, hh = fs + (showPop ? 14 : 2) + (big ? 6 : 0);
    const ly = big ? sy + rad * CITY_SQ + fs * 0.9 + 4 : sy + rad + fs * 0.75 + 2;
    const box = [sx - w / 2, ly - fs / 2, sx + w / 2, ly - fs / 2 + hh];
    if (c.id !== selId && placed.some(p => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) continue;
    placed.push(box);
    blit(ctx, lab, sx, ly + (big ? 0.5 : 0));
    if (showPop) { // drawn directly: the number changes every month, a cached picture per value would churn
      const PS = R._popS || (R._popS = new Map()); let e = PS.get(c.id); if (!e || e[0] !== G.tick) { if (PS.size > 3000) PS.clear(); PS.set(c.id, e = [G.tick, fmt(c.pop)]); }
      const py = ly + (big ? 15 : 12); ctx.font = '11px system-ui,sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(e[1], sx, py); ctx.fillStyle = '#eef2f4'; ctx.fillText(e[1], sx, py);
    }
  }
}
// ---------------- sharp terrain at close zoom ----------------
// The world terrain image has only M.S px per tile, so coasts look stepped when zoomed far in. Above HIRES_Z the
// visible area is repainted from the same terrain recipe at HIRES_S px per tile, in cached 8x8-tile pieces
// (one piece per frame; until a piece is ready the coarse image shows through).
const HIRES_Z = 13, HIRES_S = 16, HIRES_N = 4, HIRES = new Map(); // 4x4-tile pieces: one costs ~10 ms to make, not ~40
function hiresPiece(cx, cy) {
  const bv = terBlockVer ? terBlockVer[((cy * HIRES_N) >> 3) * Math.ceil(M.W / 8) + ((cx * HIRES_N) >> 3)] : 0, key = cx + '|' + cy;
  let p = HIRES.get(key); if (p) { HIRES.delete(key); HIRES.set(key, p); if (p.v === bv && p.gen === R.terGen) return p; }
  const n = HIRES_N, S = HIRES_S, x0 = cx * n, y0 = cy * n, x1 = Math.min(M.W - 1, x0 + n - 1), y1 = Math.min(M.H - 1, y0 + n - 1);
  // with terrain workers: ask for it and keep showing the old piece (or the coarse map) until it arrives
  if (twInit() && TW.ok && !TW.sync) {
    if (HI_FLY.has(key)) return p || null;
    if (TW.busy >= TW.ws.length * 4 + 4) { R._hiMiss.add(key); return p || null; }
    HI_FLY.add(key); R._hiMiss.delete(key); const gen = R.terGen;
    twJob(x0, y0, x1, y1, S, (data, w, h) => { HI_FLY.delete(key); if (gen === R.terGen) hiresFinish(key, x0, y0, x1, y1, new ImageData(data, w, h), bv); }, () => HI_FLY.delete(key));
    return p || null;
  }
  if (R._hiBudget <= 0 || (R._hiT && performance.now() - R._hiT > 6)) { R._hiMiss.add(key); return p || null; } R._hiBudget--; R._hiMiss.delete(key); // a repainted piece keeps showing its old self until rebuilt
  const w = (x1 - x0 + 1) * S, h = (y1 - y0 + 1) * S;
  const img = new ImageData(w, h);
  terrainPixels({ data: img.data, S, w, ox: x0 * S, oy: y0 * S }, x0, y0, x1, y1);
  return hiresFinish(key, x0, y0, x1, y1, img, bv);
}
const HI_FLY = new Set(); // close-up pieces being made by a terrain worker
function hiresFinish(key, x0, y0, x1, y1, img, bv) {
  const S = HIRES_S, w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  x.putImageData(img, 0, 0);
  x.save(); x.translate(-x0 * S, -y0 * S); drawGlyphs(Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(M.W - 1, x1 + 1), Math.min(M.H - 1, y1 + 1), x, S); x.restore();
  const p = { c: cv, x0, y0, w, h, v: bv, gen: R.terGen };
  HIRES.delete(key); HIRES.set(key, p); while (HIRES.size > (R._hiCap || 320)) HIRES.delete(HIRES.keys().next().value);
  R.hiVer++; baseDirty([x0, y0, x1 + 1, y1 + 1]);
  return p;
}
function drawHiresTerrain(c, z, ox, oy, cx0, cy0, cx1, cy1) {
  const n = HIRES_N, k = z / HIRES_S;
  // nearest pieces first, so the centre of the screen sharpens first
  const want = [], mx = (cx0 + cx1) / 2, my = (cy0 + cy1) / 2;
  for (let py = Math.floor(cy0 / n); py <= Math.floor((cy1 - 1) / n); py++) for (let px = Math.floor(cx0 / n); px <= Math.floor((cx1 - 1) / n); px++) want.push([Math.hypot(px * n + n / 2 - mx, py * n + n / 2 - my), px, py]);
  want.sort((a, b) => a[0] - b[0]);
  R._hiCap = Math.max(320, want.length * 2 + 40); if (R._hiT == null) R._hiT = performance.now(); // build pieces for up to ~6 ms a frame (shared by every repaint in it)
  for (const [, px, py] of want) {
    const p = hiresPiece(px, py); if (!p) continue;
    c.drawImage(p.c, ox + p.x0 * z, oy + p.y0 * z, p.w * k + 0.5, p.h * k + 0.5);
  }
}
// ---------------- close-zoom scenery: toy trees and peaks ----------------
// Drawn per 8x8-tile chunk into a cached canvas at the current zoom step (a few chunks are built per frame).
// Tiles under a town are left clear; the chunk key carries the nearby towns' sizes so it redraws as they grow.
const CHK = new Map(), CHK_N = 8, CHK_LAST = new Map(); // CHK_LAST: a chunk's last drawing at any zoom, shown while its new one waits
function chunkSprite(cx, cy, zb, zq) {
  const near = [];
  for (const c of G.cities) if (c.x > cx * CHK_N - 4 && c.x < (cx + 1) * CHK_N + 4 && c.y > cy * CHK_N - 4 && c.y < (cy + 1) * CHK_N + 4) near.push(c);
  const bv = terBlockVer ? terBlockVer[cy * Math.ceil(M.W / 8) + cx] : 0, key = `${cx}|${cy}|${zb}|${bv}|${R.terGen}|${near.map(c => c.id + ':' + c.sc).join(',')}`;
  let s = CHK.get(key); if (s) { CHK.delete(key); CHK.set(key, s); return s; } // keep recently used chunks at the back
  if (R._chkBudget <= 0) return null; R._chkBudget--;
  const pad = 1, n = CHK_N, size = (n + pad * 2) * zq, k = Math.min(2, R.dpr || 1);
  const cv = document.createElement('canvas'); cv.width = Math.ceil(size * k); cv.height = Math.ceil(size * k);
  const x = cv.getContext('2d'); x.scale(k, k);
  const items = [];
  const tx0 = cx * n, ty0 = cy * n;
  for (let ty = ty0 - pad; ty < ty0 + n + pad; ty++) for (let tx = tx0 - pad; tx < tx0 + n + pad; tx++) {
    if (!inB(tx, ty)) continue;
    const i = ty * M.W + tx, b = M.biome[i], cb = M.cbiome[i];
    let kind = 0;
    if (b === B.FOREST || (b === B.HILLS && cb === B.FOREST)) kind = 1;
    else if (b === B.JUNGLE || (b === B.HILLS && cb === B.JUNGLE)) kind = 2;
    else if (b === B.TAIGA || (b === B.HILLS && cb === B.TAIGA)) kind = 3;
    else if (b === B.MOUNTAIN) kind = 4;
    else if ((b === B.GRASS || b === B.PLAINS || b === B.SAVANNA) && hash2(tx * 13, ty * 7) < 0.12) kind = 5; // a lone tree
    if (!kind) continue;
    let blocked = false; for (const c of near) if (Math.hypot(tx + 0.5 - c.x - 0.5, (ty + 0.5 - c.y - 0.5)) < CITY_RT[c.sc] + 0.75) { blocked = true; break; }
    if (blocked) continue;
    const cnt = kind === 4 ? 1 : kind === 5 ? 1 : kind === 2 ? 4 : 3;
    for (let m = 0; m < cnt; m++) {
      const ox = kind === 4 ? (hash2(tx * 2, ty) - 0.5) * 0.3 : (hash2(tx * 5 + m, ty * 3) - 0.5) * 0.85, oy = kind === 4 ? 0.1 : (hash2(tx * 3, ty * 5 + m) - 0.5) * 0.85;
      items.push([(tx - tx0 + pad + 0.5 + ox) * zq, (ty - ty0 + pad + 0.5 + oy) * zq, kind, hash2(tx + m * 7, ty * 11 + m), i]);
    }
  }
  items.sort((a, b) => a[1] - b[1]);
  const u = zq;
  for (const [px, py, kind, h, i] of items) {
    if (kind === 1 || kind === 2 || kind === 5) { // round toy tree: trunk, shadow, two-tone canopy
      const r = u * (kind === 2 ? 0.2 : 0.17) * (0.8 + h * 0.45) * (kind === 5 ? 1.15 : 1);
      x.fillStyle = 'rgba(25,40,15,0.28)'; x.beginPath(); x.ellipse(px + r * 0.5, py + r * 0.15, r * 1.05, r * 0.42, 0, 0, 6.283); x.fill();
      x.fillStyle = '#6b4a2a'; x.fillRect(px - r * 0.14, py - r * 0.9, r * 0.28, r * 0.9);
      const base = kind === 2 ? [40, 118, 52] : kind === 5 ? [92, 160, 64] : [62, 140, 58];
      const v = 0.88 + h * 0.24;
      x.fillStyle = `rgb(${base[0] * v | 0},${base[1] * v | 0},${base[2] * v | 0})`; x.beginPath(); x.arc(px, py - r * 1.55, r, 0, 6.283); x.fill();
      x.fillStyle = `rgba(255,255,210,0.22)`; x.beginPath(); x.arc(px - r * 0.3, py - r * 1.85, r * 0.5, 0, 6.283); x.fill();
      x.fillStyle = 'rgba(10,40,10,0.18)'; x.beginPath(); x.arc(px + r * 0.35, py - r * 1.3, r * 0.6, 0, 6.283); x.fill();
    } else if (kind === 3) { // pine: stacked cones
      const r = u * 0.15 * (0.8 + h * 0.45);
      x.fillStyle = 'rgba(20,35,25,0.28)'; x.beginPath(); x.ellipse(px + r * 0.6, py + r * 0.1, r * 1.0, r * 0.38, 0, 0, 6.283); x.fill();
      x.fillStyle = '#5a3e24'; x.fillRect(px - r * 0.12, py - r * 0.6, r * 0.24, r * 0.6);
      const snow = M.temp[i] < 0.22;
      for (let l = 0; l < 3; l++) {
        const yb = py - r * 0.4 - l * r * 0.9, w = r * (1.05 - l * 0.25);
        x.fillStyle = l % 2 ? '#2f6a4e' : '#28604a'; x.beginPath(); x.moveTo(px - w, yb); x.lineTo(px, yb - r * 1.5); x.lineTo(px + w, yb); x.closePath(); x.fill();
        x.fillStyle = 'rgba(0,0,0,0.15)'; x.beginPath(); x.moveTo(px, yb - r * 1.5); x.lineTo(px + w, yb); x.lineTo(px + w * 0.2, yb); x.closePath(); x.fill();
        if (snow) { x.fillStyle = 'rgba(245,248,252,0.85)'; x.beginPath(); x.moveTo(px - w * 0.35, yb - r * 1.0); x.lineTo(px, yb - r * 1.5); x.lineTo(px + w * 0.35, yb - r * 1.0); x.closePath(); x.fill(); }
      }
    } else { // mountain peak: a lit and a shaded face, snow on high or cold peaks
      const hgt = (M.elev[i] - SEA) / (1 - SEA), sz = u * (0.55 + h * 0.3) * (0.8 + hgt * 0.5);
      x.fillStyle = 'rgba(30,25,20,0.25)'; x.beginPath(); x.ellipse(px + sz * 0.25, py + sz * 0.05, sz * 0.7, sz * 0.22, 0, 0, 6.283); x.fill();
      x.fillStyle = '#a89c8c'; x.beginPath(); x.moveTo(px - sz * 0.6, py); x.lineTo(px - sz * 0.05, py - sz); x.lineTo(px + sz * 0.6, py); x.closePath(); x.fill();
      x.fillStyle = '#7c7064'; x.beginPath(); x.moveTo(px - sz * 0.05, py - sz); x.lineTo(px + sz * 0.6, py); x.lineTo(px + sz * 0.1, py); x.closePath(); x.fill();
      if (hgt > 0.6 || M.temp[i] < 0.32) { x.fillStyle = '#f6f8fb'; x.beginPath(); x.moveTo(px - sz * 0.05, py - sz); x.lineTo(px + sz * 0.2, py - sz * 0.6); x.lineTo(px + sz * 0.02, py - sz * 0.66); x.lineTo(px - sz * 0.12, py - sz * 0.55); x.lineTo(px - sz * 0.27, py - sz * 0.62); x.closePath(); x.fill(); }
    }
  }
  s = { c: cv, w: size, h: size };
  CHK.set(key, s);
  while (CHK.size > (R._chkCap || 90)) CHK.delete(CHK.keys().next().value); // the cap always covers the whole screen, or pieces would be rebuilt forever
  return s;
}
const SCENERY_Z = 11;
function drawScenery(ctx, z) {
  if (z < SCENERY_Z || R.mode === 'terrain_off') return;
  const zb = Math.round(Math.log(z) / Math.log(1.25)), zq = Math.pow(1.25, zb), k = z / zq;
  const v = R.vis, n = CHK_N;
  const a = clamp((z - SCENERY_Z) / 2, 0, 1); // fade in over the first two zoom steps
  ctx.globalAlpha = a;
  const cy0 = Math.max(0, Math.floor(v.y0 / n)), cy1 = Math.min(Math.floor((M.H - 1) / n), Math.floor(v.y1 / n));
  const cx0 = Math.max(0, Math.floor(v.x0 / n)), cx1 = Math.min(Math.floor((M.W - 1) / n), Math.floor(v.x1 / n));
  R._chkCap = Math.max(90, (cy1 - cy0 + 1) * (cx1 - cx0 + 1) * 2 + 20);
  for (let cy = cy0; cy <= cy1; cy++)
    for (let cx = cx0; cx <= cx1; cx++) {
      let s = chunkSprite(cx, cy, zb, zq);
      const lk = cx + '|' + cy;
      if (s) { s.zq = zq; CHK_LAST.set(lk, s); } else s = CHK_LAST.get(lk); // not built yet: show its last drawing, rescaled
      if (!s) continue;
      const kk = z / s.zq, [sx, sy] = w2s(cx * n - 1, cy * n - 1);
      ctx.drawImage(s.c, sx, sy, s.w * kk, s.h * kk);
    }
  ctx.globalAlpha = 1;
}
const CITY_DRAWN_Z = 7; // from this zoom cities are drawn as little towns, below it as map dots
// a war camp: a ring of tents with a banner, or a timber fort for the third barracks
function campSprite(kind, civ, z) {
  const zb = Math.round(Math.log(z) / Math.log(1.25)), zq = Math.pow(1.25, zb);
  const s = sprite(`camp|${kind}|${civ.id}|${civ.era}|${zb}`, zq * 1.6, zq * 1.5, (x, w, h) => {
    const cx = w / 2, cy = h * 0.72, u = zq * 0.16;
    x.fillStyle = 'rgba(150,120,70,0.45)'; x.beginPath(); x.ellipse(cx, cy, w * 0.46, w * 0.46 * CITY_SQ, 0, 0, 6.283); x.fill();
    if (kind === 2) { // fort: square palisade with corner towers
      const fw = w * 0.62, fh = fw * CITY_SQ, wall = civ.era >= 2 ? '#a9a39a' : '#8a6438';
      x.fillStyle = shadeHex(wall.length === 7 ? wall : '#8a6438', 0.8); x.fillRect(cx - fw / 2, cy - fh / 2 - u * 2, fw, u * 2);
      x.fillStyle = wall; x.fillRect(cx - fw / 2, cy + fh / 2 - u * 2, fw, u * 2); x.fillRect(cx - fw / 2, cy - fh / 2 - u * 2, u, fh + u * 2); x.fillRect(cx + fw / 2 - u, cy - fh / 2 - u * 2, u, fh + u * 2);
      for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.fillStyle = shadeHex(wall, 0.9); x.fillRect(cx + px * fw / 2 - u * 1.1, cy + py * fh / 2 - u * 4, u * 2.2, u * 4); x.fillStyle = civ.colorStr; x.fillRect(cx + px * fw / 2 - u * 1.1, cy + py * fh / 2 - u * 4.6, u * 2.2, u * 0.8); }
    } else {
      const tent = (px, py, ss) => { x.fillStyle = 'rgba(30,25,10,0.3)'; x.beginPath(); x.ellipse(px + ss * 0.2, py + 1, ss * 0.7, ss * 0.25, 0, 0, 6.283); x.fill(); x.fillStyle = '#efe6cf'; x.beginPath(); x.moveTo(px - ss * 0.6, py); x.lineTo(px, py - ss); x.lineTo(px + ss * 0.6, py); x.closePath(); x.fill(); x.fillStyle = '#cfc4a6'; x.beginPath(); x.moveTo(px, py - ss); x.lineTo(px + ss * 0.6, py); x.lineTo(px + ss * 0.1, py); x.closePath(); x.fill(); x.fillStyle = civ.colorStr; x.fillRect(px - ss * 0.08, py - ss * 0.35, ss * 0.16, ss * 0.35); };
      tent(cx - u * 2.6, cy - u * 0.8, u * 3); tent(cx + u * 2.4, cy - u * 1.2, u * 3); tent(cx, cy + u * 1.4, u * 3.4);
    }
    x.strokeStyle = '#4a3a2a'; x.lineWidth = Math.max(1, u * 0.4); x.beginPath(); x.moveTo(cx, cy - u); x.lineTo(cx, cy - u * 7); x.stroke();
    x.fillStyle = civ.colorStr; x.beginPath(); x.moveTo(cx, cy - u * 7); x.lineTo(cx + u * 3, cy - u * 6.2); x.lineTo(cx, cy - u * 5.2); x.fill();
  });
  s.zq = zq; s.gy = s.h * 0.72 - s.h / 2; return s;
}
// a shrine: a red gate on a little stone base with lanterns
function shrineSprite(z) {
  const zb = Math.round(Math.log(z) / Math.log(1.25)), zq = Math.pow(1.25, zb);
  const s = sprite(`shrine|${zb}`, zq * 1.1, zq * 1.2, (x, w, h) => {
    const cx = w / 2, cy = h * 0.8, u = zq * 0.12;
    x.fillStyle = 'rgba(30,25,10,0.3)'; x.beginPath(); x.ellipse(cx + u, cy + 1, w * 0.42, w * 0.14, 0, 0, 6.283); x.fill();
    x.fillStyle = '#c9c2b4'; x.fillRect(cx - w * 0.36, cy - u, w * 0.72, u * 1.4);
    x.fillStyle = '#c8402e'; x.fillRect(cx - u * 2.6, cy - u * 6, u * 0.8, u * 5.2); x.fillRect(cx + u * 1.8, cy - u * 6, u * 0.8, u * 5.2);
    x.fillRect(cx - u * 3.4, cy - u * 5.2, u * 6.8, u * 0.6);
    x.fillStyle = '#2a1c14'; x.beginPath(); x.moveTo(cx - u * 4.2, cy - u * 6.6); x.quadraticCurveTo(cx, cy - u * 6.1, cx + u * 4.2, cy - u * 6.6); x.lineTo(cx + u * 3.8, cy - u * 5.9); x.lineTo(cx - u * 3.8, cy - u * 5.9); x.closePath(); x.fill();
    x.fillStyle = '#ffd76a'; x.beginPath(); x.arc(cx, cy - u * 2.4, u * 0.9, 0, 6.283); x.fill();
    x.fillStyle = 'rgba(255,215,106,0.25)'; x.beginPath(); x.arc(cx, cy - u * 2.4, u * 2.2, 0, 6.283); x.fill();
  });
  s.zq = zq; s.gy = s.h * 0.8 - s.h / 2; return s;
}
// building plots (Round 5 will fill them): free land tiles of the selected city's province, marked with a dashed square
function drawPlots(ctx, c, sx, sy, z) {
  const foot = CITY_RT[c.sc] * 1.05, n = Math.min(2 + c.sc, 6), got = [];
  for (const t of c.tiles) {
    const tx = t % M.W, ty = (t / M.W) | 0, d = Math.hypot(tx - c.x, (ty - c.y));
    if (d < foot + 0.8 || d > foot + 3.2 || !isLand(t) || M.biome[t] === B.MOUNTAIN) continue;
    got.push([d + ((t * 7919) % 97) / 97, tx, ty]);
  }
  got.sort((a, b) => a[0] - b[0]);
  const used = [];
  ctx.save(); ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [, tx, ty] of got) {
    if (used.length >= n) break; if (used.some(([ux, uy]) => Math.abs(ux - tx) + Math.abs(uy - ty) < 2)) continue; used.push([tx, ty]);
    const [px, py] = w2s(tx + 0.5, ty + 0.5), q = z * 0.62;
    ctx.fillStyle = 'rgba(255,248,220,0.28)'; ctx.fillRect(px - q / 2, py - q / 2 * CITY_SQ, q, q * CITY_SQ);
    ctx.strokeStyle = 'rgba(255,248,220,0.9)'; ctx.strokeRect(px - q / 2, py - q / 2 * CITY_SQ, q, q * CITY_SQ);
    ctx.fillStyle = 'rgba(255,248,220,0.95)'; ctx.font = `bold ${Math.round(clamp(z * 0.4, 10, 18))}px system-ui,sans-serif`; ctx.fillText('+', px, py);
  }
  ctx.restore();
}
// resource deposits shown on the map at close zoom: a small drawn marker per kind
const DEPOSIT_ART = { Iron: ['#6a6a72', '#9a9aa4', 'rock'], Gold: ['#7a6a40', '#f4c542', 'rock'], Gems: ['#6a6070', '#b86cf0', 'rock'], Marble: ['#c8c4bc', '#f4f2ee', 'rock'],
  Horses: ['#8a5a32', '#5a3a1e', 'horse'], Wheat: ['#e8c850', '#c9a83a', 'sheaf'], Fish: ['#e8f4fa', '#5ab0d0', 'fish'], Spices: ['#c8402e', '#5a8a3a', 'bush'],
  Wine: ['#6a2a5a', '#4a8a3a', 'bush'], Furs: ['#8a6a4a', '#c8a882', 'bundle'], Incense: ['#d8c8a8', '#a08060', 'bundle'], Silk: ['#f0d8e8', '#c86aa0', 'bundle'], Oil: ['#1c1a1a', '#4a4a64', 'rock'] };
function depositSprite(r, z) {
  const zb = Math.round(Math.log(z) / Math.log(1.25)), zq = Math.pow(1.25, zb), R0 = RES[r], art = DEPOSIT_ART[R0.name] || ['#888', '#ccc', 'rock'];
  const s = sprite(`dep|${r}|${zb}`, zq * 0.7, zq * 0.6, (x, w, h) => {
    const cx = w / 2, cy = h * 0.72, u = zq * 0.07, [a, b, k] = art;
    x.fillStyle = 'rgba(30,25,10,0.3)'; x.beginPath(); x.ellipse(cx + u, cy + 1, w * 0.36, w * 0.12, 0, 0, 6.283); x.fill();
    if (k === 'rock') { x.fillStyle = a; x.beginPath(); x.moveTo(cx - u * 4, cy); x.lineTo(cx - u * 2, cy - u * 4); x.lineTo(cx + u * 1, cy - u * 5); x.lineTo(cx + u * 4, cy - u * 1.5); x.lineTo(cx + u * 3.5, cy); x.closePath(); x.fill(); x.fillStyle = b; for (const [ox, oy] of [[-1.5, -2], [1, -3], [1.8, -1]]) { x.beginPath(); x.moveTo(cx + ox * u, cy + oy * u - u); x.lineTo(cx + ox * u + u * 0.9, cy + oy * u); x.lineTo(cx + ox * u, cy + oy * u + u); x.lineTo(cx + ox * u - u * 0.9, cy + oy * u); x.fill(); } }
    else if (k === 'sheaf') { x.strokeStyle = b; x.lineWidth = u * 0.6; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + i * u * 1.2, cy - u * 5); x.stroke(); } x.fillStyle = a; for (let i = -2; i <= 2; i++) { x.beginPath(); x.ellipse(cx + i * u * 1.2, cy - u * 5.3, u * 0.7, u * 1.4, i * 0.2, 0, 6.283); x.fill(); } }
    else if (k === 'fish') { x.fillStyle = b; x.beginPath(); x.ellipse(cx, cy - u * 2, u * 3, u * 1.4, 0, 0, 6.283); x.fill(); x.beginPath(); x.moveTo(cx + u * 2.5, cy - u * 2); x.lineTo(cx + u * 4.3, cy - u * 3.3); x.lineTo(cx + u * 4.3, cy - u * 0.7); x.fill(); x.fillStyle = a; x.beginPath(); x.arc(cx - u * 1.8, cy - u * 2.3, u * 0.45, 0, 6.283); x.fill(); }
    else if (k === 'horse') { x.fillStyle = a; x.fillRect(cx - u * 2.5, cy - u * 3.5, u * 4.5, u * 2); x.fillRect(cx - u * 2.3, cy - u * 1.6, u * 0.7, u * 1.6); x.fillRect(cx + u * 1.1, cy - u * 1.6, u * 0.7, u * 1.6); x.beginPath(); x.moveTo(cx + u * 1.6, cy - u * 3.3); x.lineTo(cx + u * 3.4, cy - u * 5.6); x.lineTo(cx + u * 4.0, cy - u * 4.6); x.lineTo(cx + u * 2.4, cy - u * 2.4); x.fill(); x.fillStyle = b; x.fillRect(cx + u * 1.9, cy - u * 5, u * 0.6, u * 2); }
    else if (k === 'bush') { x.fillStyle = b; x.beginPath(); x.arc(cx - u * 1.3, cy - u * 2, u * 2, 0, 6.283); x.arc(cx + u * 1.3, cy - u * 2.3, u * 2.1, 0, 6.283); x.arc(cx, cy - u * 3.6, u * 1.9, 0, 6.283); x.fill(); x.fillStyle = a; for (const [ox, oy] of [[-1.5, -2.4], [1.2, -1.6], [0.2, -3.8], [1.8, -3]]) { x.beginPath(); x.arc(cx + ox * u, cy + oy * u, u * 0.6, 0, 6.283); x.fill(); } }
    else { x.fillStyle = a; x.beginPath(); x.ellipse(cx, cy - u * 1.8, u * 3.2, u * 1.8, 0, 0, 6.283); x.fill(); x.fillStyle = b; x.fillRect(cx - u * 0.4, cy - u * 3.6, u * 0.8, u * 3.6); x.beginPath(); x.ellipse(cx - u * 1.2, cy - u * 2.4, u * 1.2, u * 0.8, 0, 0, 6.283); x.fill(); }
  });
  s.zq = zq; s.gy = s.h * 0.72 - s.h / 2; return s;
}
function drawDeposits(ctx, z) {
  if (z < 10 || R.mode === 'economy') return;
  const v = R.vis;
  for (let y = Math.max(0, v.y0 | 0); y < Math.min(M.H, v.y1 + 1); y++) for (let x = Math.max(0, v.x0 | 0); x < Math.min(M.W, v.x1 + 1); x++) {
    const i = y * M.W + x, r = M.res[i]; if (r < 0 || (M.work && M.work[i]) || !resShown(r)) continue;
    if (M.owner[i] >= 0) { const c = cityMap.get(M.owner[i]); if (c && Math.hypot(x - c.x, y - c.y) < CITY_RT[c.sc] + 0.9) continue; } // hidden under a town
    const s = depositSprite(r, z), k = z / s.zq, [sx, sy] = w2s(x + 0.5, y + 0.65);
    blit(ctx, s, sx, sy - s.gy * k, k);
  }
}
function drawStar(ctx, x, y, r, col) {
  ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function armyRadius(u, z) { return clamp(clamp(z * 0.35, 2.5, 9) * (0.8 + Math.log10(Math.max(10, u.soldiers)) * 0.35), 5, 16); }
function bustleHide(u) { // map bustle: draw a share of the caravans and only the bigger migrant columns
  const B = BUSTLE[UI.bustle] || BUSTLE.calm;
  if (u.type === 'caravan') return u.id % B.car !== 0;
  if (u.type === 'migrant') return (u.pop || 0) < B.mig * (u.reason === 'war' || u.reason === 'famine' ? 0.5 : 1);
  return false;
}
function drawUnits(ctx, z) {
  const a = R.alpha;
  const eco = R.mode === 'economy';
  const selCiv = R.sel && R.sel.type === 'civ' ? R.sel.id : -1;
  for (const u of G.units) {
    if (u.dead) continue;
    const isArmy = u.type === 'army';
    if (!isArmy && z < (eco ? 3 : 5)) continue;
    if (!isArmy && !eco && bustleHide(u)) continue;
    const v = smoothPos(u.id, lerp(u.ox, u.x, a) + 0.5, lerp(u.oy, u.y, a) + 0.5), x = v.x, y = v.y;
    if (!inVis(x, y)) continue;
    const civ = G.civs[u.civ]; const [sx, sy] = w2s(x, y);
    const s = clamp(z * 0.35, 2.5, 9);
    if (isArmy) {
      if (z < 2.6 && u.soldiers < 400) continue;
      const sz = armyRadius(u, z);
      if (drawArmyFigure(ctx, u, civ, v, sx, sy, z)) { /* drawn troops / warship */ }
      else {
      if (civ.patronArms > G.year) { ctx.fillStyle = 'rgba(255,215,90,0.28)'; ctx.beginPath(); ctx.arc(sx, sy, sz * 1.5 + Math.sin(R.time * 4) * 1.5, 0, 6.283); ctx.fill(); }
      if (u.sea) { ctx.fillStyle = '#5b3a1e'; ctx.beginPath(); ctx.moveTo(sx - sz * 1.2, sy); ctx.lineTo(sx + sz * 1.2, sy); ctx.lineTo(sx + sz * 0.8, sy + sz * 0.6); ctx.lineTo(sx - sz * 0.8, sy + sz * 0.6); ctx.fill(); ctx.fillStyle = civ.colorStr; ctx.beginPath(); ctx.moveTo(sx, sy - sz * 1.3); ctx.lineTo(sx + sz * 0.8, sy - sz * 0.2); ctx.lineTo(sx, sy - sz * 0.2); ctx.fill(); }
      else {
        ctx.fillStyle = civ.colorStr; ctx.strokeStyle = civ.horde ? '#ff3b2f' : '#111'; ctx.lineWidth = civ.horde ? 2 : 1.4;
        ctx.beginPath(); ctx.moveTo(sx - sz * 0.75, sy - sz * 0.8); ctx.lineTo(sx + sz * 0.75, sy - sz * 0.8); ctx.lineTo(sx + sz * 0.75, sy); ctx.quadraticCurveTo(sx + sz * 0.6, sy + sz * 0.7, sx, sy + sz); ctx.quadraticCurveTo(sx - sz * 0.6, sy + sz * 0.7, sx - sz * 0.75, sy); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = u.state === 'return' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, sz * 0.14); ctx.beginPath();
        if (u.state === 'return') { ctx.moveTo(sx - sz * 0.35, sy - sz * 0.2); ctx.lineTo(sx + sz * 0.35, sy - sz * 0.2); } // retreating: a plain bar
        else if (sz < 7) { ctx.moveTo(sx - sz * 0.35, sy - sz * 0.45); ctx.lineTo(sx + sz * 0.35, sy + sz * 0.35); ctx.moveTo(sx + sz * 0.35, sy - sz * 0.45); ctx.lineTo(sx - sz * 0.35, sy + sz * 0.35); }
        ctx.stroke();
        // zoomed in: the shield shows what kind of army it is (warband 🪓 … armoured division ⚙️)
        if (sz >= 7 && u.state !== 'return') { const es = emojiSprite(MIL_AGES[milAge(civ)].icon, 14); blit(ctx, es, sx, sy - sz * 0.05, sz * 0.95 / 14); }
      }
      }
      if (u.state === 'siege' && z < ARMY_DRAWN_Z && Math.random() < 0.06) fx('battle', u.x + rrange(-0.3, 0.6), u.y + rrange(-0.3, 0.6));
      if (z >= 8 || (z >= 4.5 && u.soldiers >= 800) || u.civ === selCiv) { ctx.font = `600 ${clamp(z * 0.5, 9, 12)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; const ly = z >= ARMY_DRAWN_Z ? sy - figP(z) * (u.sea ? 1.75 : 1.6) - 4 : sy - sz - 6; const t = fmt(u.soldiers); ctx.strokeText(t, sx, ly); ctx.fillStyle = '#fff'; ctx.fillText(t, sx, ly); }
      if (u.target >= 0 && u.state === 'move' && (u.civ === selCiv || (R.hover && R.hover.u === u))) { const tc = cityMap.get(u.target); if (tc) { const [tx, ty] = w2s(tc.x + 0.5, tc.y + 0.5); ctx.strokeStyle = 'rgba(255,60,40,0.6)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]); } }
    } else {
      if (drawCivilian(ctx, u, civ, v, sx, sy, z)) continue;
      if (u.sea) { ctx.fillStyle = '#7a5530'; ctx.beginPath(); ctx.moveTo(sx - s, sy); ctx.lineTo(sx + s, sy); ctx.lineTo(sx + s * 0.6, sy + s * 0.5); ctx.lineTo(sx - s * 0.6, sy + s * 0.5); ctx.fill(); ctx.fillStyle = '#f2ecdc'; ctx.beginPath(); ctx.moveTo(sx, sy - s * 1.2); ctx.lineTo(sx + s * 0.7, sy - s * 0.1); ctx.lineTo(sx, sy - s * 0.1); ctx.fill(); continue; }
      if (u.type === 'caravan') { ctx.fillStyle = u.good === 'food' ? '#9fd86a' : '#e8c66a'; ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 1; ctx.fillRect(sx - s * 0.6, sy - s * 0.4, s * 1.2, s * 0.8); ctx.strokeRect(sx - s * 0.6, sy - s * 0.4, s * 1.2, s * 0.8); }
      else if (u.type === 'settler') { ctx.fillStyle = '#fff'; ctx.strokeStyle = civ.colorStr; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx - s * 0.7, sy + s * 0.4); ctx.lineTo(sx, sy - s * 0.7); ctx.lineTo(sx + s * 0.7, sy + s * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else if (u.type === 'migrant') { ctx.fillStyle = u.reason === 'famine' || u.reason === 'war' ? 'rgba(255,190,150,0.9)' : 'rgba(220,220,230,0.85)'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(sx + (k - 1) * s * 0.5, sy + (k % 2) * s * 0.3, s * 0.25, 0, 6.283); ctx.fill(); } }
    }
  }
}
function layoutNationLabels(z) {
  const out = []; R._natL = out;
  if (z > 13 || !UI.labels) return out;
  const Ls = R.labels.slice().sort((a, b) => b.n - a.n);
  const ctx = R.ctx;
  for (const L of Ls) {
    const civ = G.civs[L.civ]; if (!civ || !civ.alive || L.n < 8) continue;
    const fs = clamp(Math.sqrt(L.n) * z * 0.2, 9, 30);
    if (fs < 9.5) continue;
    const [sx, sy] = w2s(L.x, L.y);
    if (sx < R.view.l - 200 || sy < -50 || sx > R.view.r + 200 || sy > R.H + 50) continue;
    const t = (z < 8 ? civ.root : civ.name).toUpperCase();
    ctx.font = `700 ${fs}px Georgia,'Palatino Linotype','Book Antiqua',serif`;
    const sp = fs * 0.16;
    const w = ctx.measureText(t).width + sp * t.length, hgt = fs;
    const box = [sx - w / 2, sy - hgt / 2, sx + w / 2, sy + hgt / 2];
    if (out.some(p => box[0] < p.box[2] && box[2] > p.box[0] && box[1] < p.box[3] && box[3] > p.box[1])) continue;
    out.push({ civ, t, fs, sp, sx, sy, box });
  }
  return out;
}
function drawLabels(ctx, z) {
  if (z > 13 || !UI.labels || !R._natL) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const L of R._natL) {
    ctx.font = `700 ${L.fs}px Georgia,'Palatino Linotype','Book Antiqua',serif`;
    try { ctx.letterSpacing = `${L.sp.toFixed(1)}px`; } catch (e) { }
    ctx.globalAlpha = clamp((13 - z) / 5, 0, 0.85) * (R.mode === 'political' || R.mode === 'terrain' || R.mode === 'diplomacy' ? 1 : 0.7);
    ctx.lineWidth = Math.max(2, L.fs * 0.13); ctx.strokeStyle = 'rgba(10,8,6,0.6)'; ctx.strokeText(L.t, L.sx, L.sy);
    ctx.fillStyle = rgbStr(mixRgb(L.civ.color, [255, 255, 255], 0.55)); ctx.fillText(L.t, L.sx, L.sy);
    try { ctx.letterSpacing = '0px'; } catch (e) { }
  }
  ctx.globalAlpha = 1;
  if (R.mode === 'terrain' && z < 6) {
    ctx.font = `italic 600 ${clamp(z * 4, 14, 30)}px Georgia,serif`;
    for (const ms of M.masses) if (ms.name) { const [sx, sy] = w2s(ms.cx + 0.5, ms.cy + 0.5); ctx.globalAlpha = 0.55; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.strokeText(ms.name, sx, sy); ctx.fillStyle = '#f2ead6'; ctx.fillText(ms.name, sx, sy); }
    ctx.globalAlpha = 1;
  }
}
// ---------------- event pins & locator ----------------
// Pins mark the places of recent major events (last ~15 years) so history has a geography.
function refreshPins() {
  R.pinT = performance.now();
  const out = []; const A = G.annals;
  const BB = BUSTLE[UI.bustle] || BUSTLE.calm;
  for (let k = A.length - 1; k >= 0 && out.length < BB.pins; k--) {
    const e = A[k]; if (G.year - e.y > BB.pinY) break; if (e.x == null) continue;
    if (UI.pinFilter && !catOK(e)) continue;
    if (out.some(o => Math.abs(o.x - e.x) < 2.5 && Math.abs(o.yy - e.yy) < 2.5)) continue;
    out.push(e);
  }
  R.pins = out;
}
function drawPins(ctx, z) {
  if (!UI.pins) { for (const e of R.pins) e._sx = null; return; }
  if (performance.now() - R.pinT > 700) refreshPins();
  for (const e of R.pins) {
    if (!inVis(e.x, e.yy)) { e._sx = null; continue; }
    const [sx, sy] = w2s(e.x + 0.5, e.yy + 0.5);
    const age = G.year - e.y; const hov = R.hoverPin === e;
    ctx.globalAlpha = hov ? 1 : clamp(1 - age / 16, 0.35, 0.95);
    const sc = hov ? 1.2 : z < 4 ? 0.8 : 1;
    blit(ctx, pinSprite(e.cat), sx, sy - 15 * sc, sc);
    e._sx = sx; e._sy = sy - 15 * sc;
  }
  ctx.globalAlpha = 1;
}
function drawPing(ctx) {
  const p = R.ping; if (!p) return;
  const t = R.time - p.t0; if (t > 7) { R.ping = null; return; }
  const [sx, sy] = w2s(p.x + 0.5, p.y + 0.5);
  for (let k = 0; k < 3; k++) {
    const ph = ((t * 0.8 + k / 3) % 1);
    ctx.globalAlpha = (1 - ph) * clamp(7 - t, 0, 1); ctx.strokeStyle = p.col; ctx.lineWidth = 3 - ph * 2;
    ctx.beginPath(); ctx.arc(sx, sy, 8 + ph * 46, 0, 6.283); ctx.stroke();
  }
  ctx.globalAlpha = clamp(7 - t, 0, 1);
  ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 6.283); ctx.fill();
  if (p.text) {
    ctx.font = '600 13px Georgia,serif'; const tx = p.text.length > 90 ? p.text.slice(0, 88) + '…' : p.text;
    const w = Math.min(520, ctx.measureText(tx).width + 20);
    const bx = clamp(sx - w / 2, R.view.l + 6, R.view.r - w - 6), by = sy - 74;
    ctx.fillStyle = 'rgba(14,17,26,0.92)'; ctx.strokeStyle = p.col; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, w, 26, 7) : ctx.rect(bx, by, w, 26); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, by + 26); ctx.lineTo(sx, sy - 10); ctx.stroke();
    ctx.fillStyle = '#f5ecd6'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(tx, bx + 10, by + 13, w - 20);
    ctx.textAlign = 'center';
  }
  ctx.globalAlpha = 1;
}

// ---------------- minimap ----------------
function drawMinimap(cv) {
  const ctx = cv.getContext('2d'); const w = cv.width, h = cv.height;
  ctx.fillStyle = '#0e2747'; ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(terrainCanvas, 0, 0, w, h);
  if (R.ovFill) { ctx.drawImage(R.ovFill, 0, 0, w, h); ctx.drawImage(R.ovBorder, 0, 0, w, h); }
  const sx = w / M.W, sy = h / M.H;
  for (const c of G.cities) { const civ = civOf(c); if (civ.capital === c.id) { ctx.fillStyle = '#fff'; ctx.fillRect(c.x * sx - 1.5, c.y * sy - 1.5, 3, 3); } }
  ctx.fillStyle = '#ff3b2f'; for (const u of G.units) if (u.type === 'army' && !u.dead && u.soldiers > 150) ctx.fillRect(u.x * sx - 1, u.y * sy - 1, 2.2, 2.2);
  if (R.ping) { const [px, py] = [R.ping.x * sx, R.ping.y * sy]; ctx.strokeStyle = '#ffe28a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 6 + Math.sin(R.time * 6) * 2, 0, 6.283); ctx.stroke(); }
  const [x0, y0] = s2w(R.view.l, R.view.t), [x1, y1] = s2w(R.view.r, R.view.b);
  ctx.strokeStyle = '#ffe28a'; ctx.lineWidth = 1.5; ctx.strokeRect(x0 * sx, y0 * sy, (x1 - x0) * sx, (y1 - y0) * sy);
}

// trench lines: brown zig-zags along contested borders (fading once the war is over)
// fallout zones: the poisoned ground at ground zero fades over 80 years; the drifting cloud (30 years) sickens the
// cities under it; for 15 years a dashed line shows where the missile came from
function drawFallout(ctx, z) {
  if (!G.fallout || !G.fallout.length) return;
  for (const f of G.fallout) {
    const age = G.year - f.y0; if (age > 80) continue;
    const k = 1 - age / 80, [sx, sy] = w2s(f.x + 0.5, f.y + 0.5), r = 3.5 * z;
    if (f.fx != null && age <= 15 && (f.fx !== f.x || f.fy !== f.y)) {
      const [ax, ay] = w2s(f.fx + 0.5, f.fy + 0.5), lk = 1 - age / 15;
      ctx.strokeStyle = `rgba(255,90,60,${0.75 * lk})`; ctx.lineWidth = 1.6; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(sx, sy); ctx.stroke(); ctx.setLineDash([]);
      if (z >= 2) { ctx.fillStyle = `rgba(255,90,60,${0.9 * lk})`; ctx.beginPath(); ctx.arc(ax, ay, 3.5, 0, 6.283); ctx.fill(); }
    }
    if (inVis(f.x + 0.5, f.y + 0.5)) {
      ctx.fillStyle = `rgba(150,170,40,${0.32 * k})`; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = `rgba(210,220,60,${0.7 * k})`; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
      if (z >= 3) { ctx.globalAlpha = 0.4 + 0.6 * k; blit(ctx, emojiSprite('☢️', 14), sx + r * 0.7, sy - r * 0.7, clamp(z / 8, 0.9, 1.6)); ctx.globalAlpha = 1; }
    }
    if (f.cx != null && age <= FALLOUT_YEARS && age >= 1) {
      const ck = 1 - age / FALLOUT_YEARS, [cx, cy] = w2s(f.cx + 0.5, f.cy + 0.5), cr = falloutR(f) * z;
      const g = ctx.createRadialGradient(cx, cy, cr * 0.1, cx, cy, cr);
      g.addColorStop(0, `rgba(120,140,40,${0.35 * ck})`); g.addColorStop(1, 'rgba(120,140,40,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 6.283); ctx.fill();
    }
  }
}
// a coming catastrophe: a pulsing warning ring over the place it will strike
function drawCataSign(ctx, z) {
  const q = G.cata; if (!q) return;
  const [sx, sy] = w2s(q.x + 0.5, q.y + 0.5), pulse = 0.5 + 0.5 * Math.sin(R.time * 3), r = Math.max(18, 12 * z);
  ctx.strokeStyle = `rgba(255,110,60,${0.45 + 0.4 * pulse})`; ctx.lineWidth = 2.5; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = `rgba(255,110,60,${0.06 + 0.06 * pulse})`; ctx.fill();
  blit(ctx, emojiSprite(CATA[q.k].icon, 22), sx, sy - r - 12, 1);
  if (z >= 2) { ctx.font = '600 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd2b8'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3; const t = `${CATA[q.k].n} — ${Math.max(0, q.due - G.year)}y`; ctx.strokeText(t, sx, sy - r - 30); ctx.fillText(t, sx, sy - r - 30); }
}
// cities and tiles under fallout, for tooltips
function falloutAt(x, y) {
  if (!G.fallout) return null;
  for (const f of G.fallout) {
    const age = G.year - f.y0; if (age > 80) continue;
    if (Math.hypot(x - f.x, y - f.y) <= 3.5) return { f, gz: true };
    if (f.cx != null && age <= FALLOUT_YEARS && Math.hypot(x - f.cx, y - f.cy) <= falloutR(f)) return { f, gz: false };
  }
  return null;
}
function falloutTip(fa) {
  const f = fa.f;
  return `<br><span class="warc">☢️ ${fa.gz ? 'Poisoned ground' : 'Drifting fallout'} from the nuclear strike on ${esc(f.tgt || 'this place')} (${f.y0})</span>${f.byName ? `<br>Launched by the <b>${esc(f.byName)}</b>${f.from ? ` from ${esc(f.from)}` : ''}${f.victim && f.victim !== f.byName ? ` at the ${esc(f.victim)}` : ''}` : ''}`;
}
function drawTrenches(ctx, z) {
  if (!G.trench || z < 2.2) return;
  const W = M.W; let n = 0;
  ctx.lineWidth = Math.max(1, z * 0.16); ctx.lineCap = 'round';
  for (const k in G.trench) {
    const i = +k, x = i % W, y = (i / W) | 0; if (!inVis(x + 0.5, y + 0.5)) continue;
    const t = G.trench[k]; const fade = t.end ? Math.max(0.15, 1 - (G.year - t.end) / 9) : 1;
    const [sx, sy] = w2s(x, y), q = z;
    ctx.strokeStyle = `rgba(74,52,30,${0.85 * fade})`; ctx.beginPath();
    ctx.moveTo(sx + q * 0.1, sy + q * 0.5); ctx.lineTo(sx + q * 0.3, sy + q * 0.25); ctx.lineTo(sx + q * 0.5, sy + q * 0.7); ctx.lineTo(sx + q * 0.7, sy + q * 0.3); ctx.lineTo(sx + q * 0.9, sy + q * 0.55); ctx.stroke();
    if (z >= 7 && fade > 0.5) { ctx.strokeStyle = `rgba(190,180,160,${0.6 * fade})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx + q * 0.12, sy + q * 0.82); ctx.lineTo(sx + q * 0.88, sy + q * 0.82); ctx.stroke(); ctx.lineWidth = Math.max(1, z * 0.16); }
    if (++n > 2500) break;
  }
  ctx.lineCap = 'butt';
}
// aircraft: airships (slow blimps), bombers, and nuclear missiles with a smoke trail
function drawAir(ctx, z) {
  if (!G.air || !G.air.length) return;
  const a = R.alpha;
  for (const p of G.air) {
    const v = smoothPos('a' + p.id, lerp(p.ox, p.x, a) + 0.5, lerp(p.oy, p.y, a) + 0.5, 14), x = v.x, y = v.y; if (!inVis(x, y)) continue;
    const civ = G.civs[p.civ]; const [sx, sy] = w2s(x, y); const s = clamp(z * 0.7, 6, 18);
    const tx = p.back ? p.fx : p.tx, ty = p.back ? p.fy : p.ty, ang = Math.atan2(ty - p.y, tx - p.x);
    ctx.save(); ctx.translate(sx, sy);
    if (p.kind === 'missile') {
      const [ox, oy] = w2s(p.fx + 0.5, p.fy + 0.5); ctx.restore();
      const g = ctx.createLinearGradient(ox, oy, sx, sy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,240,200,0.9)');
      ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(sx, sy); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, 3, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ff5522'; ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, 6.283); ctx.fill();
      continue;
    }
    // a shadow on the ground sells the altitude
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(s * 0.5, s * 1.2, s * 0.8, s * 0.25, 0, 0, 6.283); ctx.fill();
    ctx.rotate(ang);
    if (p.kind === 'airship') {
      ctx.fillStyle = '#d8d2c4'; ctx.strokeStyle = civ.colorStr; ctx.lineWidth = Math.max(1.2, s * 0.18);
      ctx.beginPath(); ctx.ellipse(0, 0, s * 1.15, s * 0.45, 0, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = civ.colorStr; ctx.fillRect(-s * 0.3, s * 0.4, s * 0.6, s * 0.22);
      ctx.beginPath(); ctx.moveTo(-s * 1.05, 0); ctx.lineTo(-s * 1.5, -s * 0.45); ctx.lineTo(-s * 1.5, s * 0.45); ctx.fill();
    } else {
      ctx.fillStyle = civ.colorStr; ctx.strokeStyle = '#111'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(s * 1.0, 0); ctx.lineTo(-s * 0.2, -s * 1.0); ctx.lineTo(-s * 0.45, -s * 1.0); ctx.lineTo(-s * 0.1, -s * 0.15); ctx.lineTo(-s * 0.8, -s * 0.12); ctx.lineTo(-s * 1.0, -s * 0.45); ctx.lineTo(-s * 1.0, s * 0.45); ctx.lineTo(-s * 0.8, s * 0.12); ctx.lineTo(-s * 0.1, s * 0.15); ctx.lineTo(-s * 0.45, s * 1.0); ctx.lineTo(-s * 0.2, s * 1.0); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
}
// ---------------- works (Round 5a): mines, quarries, lumber camps, pastures, plantations, oil wells ----------------
// Drawn in the toy-diorama style; each grows with its level (1: early, 2: Iron Age on, 3: Industrial Era on).
const PLANT_COL = { Spices: '#d2402e', Wine: '#7a2a6a', Silk: '#f0a8d0', Incense: '#c8a070', Gems: '#b86cf0' };
function workSprite(kind, r, lv, z) {
  const zb = Math.round(Math.log(z) / Math.log(1.25)), zq = Math.pow(1.25, zb), rn = r >= 0 ? RES[r].name : '';
  const s = sprite(`wk|${kind}|${rn}|${lv}|${zb}`, zq * 1.25, zq * 1.2, (x, w, h) => {
    const cx = w / 2, cy = h * 0.8, u = zq * 0.075;
    const P = (pts, f, st) => { x.beginPath(); x.moveTo(cx + pts[0] * u, cy + pts[1] * u); for (let k = 2; k < pts.length; k += 2) x.lineTo(cx + pts[k] * u, cy + pts[k + 1] * u); x.closePath(); if (f) { x.fillStyle = f; x.fill(); } if (st) { x.strokeStyle = st; x.lineWidth = u * 0.5; x.stroke(); } };
    const R0 = (x0, y0, ww, hh, f) => { x.fillStyle = f; x.fillRect(cx + x0 * u, cy + y0 * u, ww * u, hh * u); };
    const C = (x0, y0, rr, f) => { x.fillStyle = f; x.beginPath(); x.arc(cx + x0 * u, cy + y0 * u, rr * u, 0, 6.283); x.fill(); };
    const L = (x0, y0, x1, y1, col, lw) => { x.strokeStyle = col; x.lineWidth = lw * u; x.beginPath(); x.moveTo(cx + x0 * u, cy + y0 * u); x.lineTo(cx + x1 * u, cy + y1 * u); x.stroke(); };
    x.fillStyle = 'rgba(25,20,10,0.28)'; x.beginPath(); x.ellipse(cx + u, cy + u * 0.6, w * 0.4, w * 0.12, 0, 0, 6.283); x.fill();
    if (kind === 'mine') {
      const glint = rn === 'Gold' ? '#ffd84a' : rn === 'Gems' ? '#c88cff' : rn === 'Iron' ? '#b8bcc8' : '#9a9aa0';
      P([-7, 0, -4, -5, 0, -6.5, 4, -5, 7, 0], '#8a6a46', 'rgba(40,25,10,0.5)'); P([-4.5, 0, -3, -3, 3, -3.5, 5, 0], '#a07c52');
      P([-1.8, 0, -1.8, -2.6, 0, -3.4, 1.8, -2.6, 1.8, 0], '#1e140c'); L(-2.2, 0, -2.2, -2.8, '#c49058', 0.8); L(2.2, 0, 2.2, -2.8, '#c49058', 0.8); L(-2.6, -2.9, 2.6, -2.9, '#c49058', 0.9);
      if (lv >= 2) { L(2, 0.2, 7.5, 0.2, '#5a4a3a', 0.5); R0(4.6, -1.6, 2.6, 1.4, '#6a5a4a'); C(4.4 + 0.6, 0, 0.5, '#2a2a2a'); C(6.7, 0, 0.5, '#2a2a2a'); C(5.2, -1.9, 0.6, glint); C(6.2, -1.8, 0.5, glint); }
      else { C(3.4, -0.6, 0.6, glint); C(4.3, -0.4, 0.45, glint); }
      if (lv >= 3) { L(-6, 0, -4.5, -10, '#7a8088', 0.7); L(-3, 0, -4.5, -10, '#7a8088', 0.7); L(-5.5, -4, -3.4, -4, '#7a8088', 0.5); L(-5, -7, -3.9, -7, '#7a8088', 0.5); C(-4.5, -10, 1, '#a0a8b0'); R0(5.6, -9, 1.2, 6, '#7a5040'); C(6.2, -10, 1.1, 'rgba(120,120,120,0.55)'); }
    } else if (kind === 'quarry') {
      const st = rn === 'Marble' ? ['#f2efe8', '#d8d2c6', '#bdb5a8'] : ['#b8b2a6', '#9a9488', '#7e786c'];
      P([-7, 0, -6, -3, 6, -3.2, 7, 0], st[2]); P([-5.5, -3, -4.6, -5.4, 4.6, -5.6, 5.5, -3.1], st[1]);
      if (lv >= 2) P([-3.8, -5.4, -3.2, -7.4, 3.2, -7.5, 3.8, -5.5], st[0]);
      R0(-6.5, -1.6, 2.2, 1.6, st[0]); R0(-4.1, -1.6, 2.2, 1.6, st[0]); R0(-5.3, -3.2, 2.2, 1.6, st[1]);
      if (lv >= 2) { L(4.5, 0, 4.5, -8.5, lv >= 3 ? '#7a8088' : '#8a6038', 0.8); L(4.5, -8.5, 0.5, -7, lv >= 3 ? '#7a8088' : '#8a6038', 0.7); L(0.6, -7, 0.6, -4.5, '#3a3a3a', 0.3); R0(-0.2, -4.6, 1.6, 1.1, st[0]); }
      if (lv >= 3) { R0(5.4, -2.2, 2, 2.2, '#c8a030'); C(5.8, 0, 0.5, '#222'); C(7, 0, 0.5, '#222'); }
    } else if (kind === 'lumber') {
      for (const [ox, oy] of [[-5.2, -0.9], [-3.2, -0.9], [-1.2, -0.9], [-4.2, -2.7], [-2.2, -2.7], [-3.2, -4.5]]) { C(ox, oy, 1.05, '#8a5a30'); C(ox, oy, 0.6, '#d8a868'); }
      R0(2.4, -1.6, 1.8, 1.6, '#7a4a28'); L(3.3, -1.6, 4.6, -3.6, '#5a3a20', 0.45); P([4.4, -3.9, 5.6, -3.4, 5, -2.8], '#c8ccd2');
      if (lv >= 2) { P([1.2, -2, 1.2, -5.6, 4, -7.6, 6.8, -5.6, 6.8, -2], '#9a6a40'); P([0.6, -5.4, 4, -8.2, 7.4, -5.4], '#6a3a20'); R0(3.4, -4.4, 1.2, 2.4, '#3a2410'); }
      if (lv >= 3) { R0(5.6, -10, 1.1, 4.6, '#6a4a3a'); C(6.1, -10.8, 1, 'rgba(130,130,130,0.55)'); C(0.4, -3.6, 1.6, '#5a4a3a'); C(0.4, -3.6, 1.1, '#9a8a7a'); }
    } else if (kind === 'pasture') {
      x.strokeStyle = '#8a6038'; x.lineWidth = u * 0.5; x.beginPath(); x.ellipse(cx, cy - u * 1.6, u * 6.5, u * 2.6, 0, 0, 6.283); x.stroke();
      for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; L(Math.cos(a) * 6.5, -1.6 + Math.sin(a) * 2.6, Math.cos(a) * 6.5, -2.8 + Math.sin(a) * 2.6, '#6a4424', 0.5); }
      R0(-3, -3.4, 4, 1.6, '#7a4a28'); R0(-2.8, -1.9, 0.6, 1.5, '#7a4a28'); R0(0.4, -1.9, 0.6, 1.5, '#7a4a28'); P([0.6, -3.2, 2.2, -5.2, 2.8, -4.4, 1.6, -2.6], '#7a4a28');
      if (lv >= 2) { P([2.6, -1.4, 2.6, -5, 4.8, -6.6, 7, -5, 7, -1.4], '#b8402e'); R0(4.1, -3.8, 1.4, 2.4, '#5a2010'); }
      if (lv >= 3) { R0(-7, -6, 2.2, 4.6, '#c8c0b0'); P([-7.2, -6, -5.9, -7.4, -4.6, -6], '#7a7a80'); }
    } else if (kind === 'plant') {
      if (rn === 'Furs') { P([-4, 0, -4, -3.6, 0, -6.4, 4, -3.6, 4, 0], '#7a5030'); P([-4.8, -3.4, 0, -7, 4.8, -3.4], '#4a2e18'); R0(-0.8, -2.4, 1.6, 2.4, '#2a1a0c'); P([4.6, -3, 6.6, -2.4, 6, -0.4, 4.8, -0.8], '#c8a070'); }
      else { const dc = PLANT_COL[rn] || '#d2402e'; for (let row = 0; row < 3; row++) for (let k = -3; k <= 3; k++) { const px = k * 1.9 + (row % 2) * 0.9, py = -0.8 - row * 1.6; C(px, py, 0.95, '#3e7a32'); C(px + 0.3, py - 0.3, 0.35, dc); } }
      if (lv >= 2) { R0(4.8, -4.4, 2.6, 2.6, '#c8a878'); P([4.5, -4.4, 6.1, -6, 7.7, -4.4], '#8a5a30'); }
      if (lv >= 3) { R0(-7.6, -5, 3.2, 3, '#b0a090'); P([-7.8, -5, -6, -6.6, -4.2, -5], '#6a6a70'); }
    } else if (kind === 'well') {
      C(1.5, -0.2, 2.2, 'rgba(20,16,12,0.7)');
      if (lv <= 2) { const col = lv >= 2 ? '#7a8088' : '#8a6038'; L(-3, 0, 0, -11, col, 0.7); L(3, 0, 0, -11, col, 0.7); for (const yy of [-3, -6, -8.6]) { const ww = 3 * (1 + yy / 11); L(-ww, yy, ww, yy, col, 0.45); } L(-2.2, -3, 1.6, -6, col, 0.35); L(2.2, -3, -1.6, -6, col, 0.35); C(0, -11, 0.6, '#3a3a3a'); }
      else { R0(-5, -1.2, 6, 1.2, '#4a4a50'); L(-3.4, -1.2, -2, -5.4, '#5a5a62', 0.8); L(-0.6, -1.2, -2, -5.4, '#5a5a62', 0.8); P([-6.4, -5.2, 2.4, -6.6, 2.4, -5.4, -6.4, -4.4], '#3a3a40'); P([2, -7, 4, -6.6, 4, -3.2, 2.6, -3.6], '#3a3a40'); L(3.4, -3.4, 3.4, -0.4, '#222', 0.3); R0(4.2, -4.2, 3, 4.2, '#c8c8cc'); C(5.7, -4.2, 1.5, '#d8d8dc'); }
    }
  });
  s.zq = zq; s.gy = s.h * 0.8 - s.h / 2; return s;
}
const WKL = { v: -1, m: null, list: [] }; // the tiles that hold works, rebuilt only when works change
function drawWorks(ctx, z) {
  if (z < 7 || !M.work) return;
  if (WKL.v !== (G.workVer || 0) || WKL.m !== M.work) { WKL.v = G.workVer || 0; WKL.m = M.work; WKL.list = []; for (let i = 0; i < M.N; i++) if (M.work[i]) WKL.list.push(i); }
  const v = R.vis;
  for (const i of WKL.list) {
    const x = i % M.W, y = (i / M.W) | 0; if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) continue;
    const k = M.work[i]; if (!k) continue;
    if (M.owner[i] >= 0) { const c = cityMap.get(M.owner[i]); if (c && Math.hypot(x - c.x, y - c.y) < CITY_RT[c.sc] + 0.35) continue; } // swallowed by the town
    const s = workSprite(WORK_K[k], M.res[i], M.workLv[i], z), kk = z / s.zq, [sx, sy] = w2s(x + 0.5, y + 0.7);
    blit(ctx, s, sx, sy - s.gy * kk, kk);
  }
}

// ---------------- national walls & forts (Round 5b) ----------------
// Walls are joined tile to tile into lines, cached as one shape per material and rebuilt only when a
// section is built, upgraded, breached or mended (G.wallVer). Breached sections leave a gap of rubble.
const WLR = { v: -1, arr: null, by: null, rubble: null, towers: [] };
const WALL_CHUNK = 16;
function wallShapes() {
  if (WLR.v === (G.wallVer || 0) && WLR.arr === M.wall) return WLR;
  WLR.v = G.wallVer || 0; WLR.arr = M.wall; WLR.by = []; WLR.towers = []; WLR.chunks = new Map(); WLR.tiers = new Set();
  if (!M.wall) return WLR;
  const W = M.W, H = M.H, up = i => M.wall[i] && M.wallHp[i] > 0, CH = WALL_CHUNK;
  // paths are kept per 16×16 block of tiles so a frame only traces the walls on screen
  const chunk = (x, y) => { const k = ((y / CH) | 0) * 4096 + ((x / CH) | 0); let c = WLR.chunks.get(k); if (!c) { c = { x0: ((x / CH) | 0) * CH, y0: ((y / CH) | 0) * CH, P: {}, rubble: null }; WLR.chunks.set(k, c); } return c; };
  for (let i = 0; i < M.N; i++) {
    if (!M.wall[i]) continue;
    const x = i % W, y = (i / W) | 0, cx = x + 0.5, cy = y + 0.5, C = chunk(x, y);
    if (!M.wallHp[i]) { if (!C.rubble) C.rubble = new Path2D(); const rb = C.rubble; rb.moveTo(cx - 0.18, cy); rb.arc(cx - 0.18, cy, 0.07, 0, 6.283); rb.moveTo(cx + 0.15, cy + 0.12); rb.arc(cx + 0.15, cy + 0.12, 0.06, 0, 6.283); rb.moveTo(cx + 0.05, cy - 0.15); rb.arc(cx + 0.05, cy - 0.15, 0.05, 0, 6.283); continue; }
    const pk = M.wall[i] * 2 + (M.wallHp[i] < 50 ? 1 : 0); WLR.tiers.add(M.wall[i]);
    const p = C.P[pk] || (C.P[pk] = new Path2D()), civ = M.wallCiv[i];
    let links = 0;
    const link = (nx, ny) => { if (nx < 0 || ny < 0 || nx >= W || ny >= H) return; const j = ny * W + nx; if (!up(j) || M.wallCiv[j] !== civ) return; p.moveTo(cx, cy); p.lineTo(nx + 0.5, ny + 0.5); links++; };
    link(x + 1, y); link(x, y + 1);
    const rW = x + 1 < W && up(i + 1), dW = y + 1 < H && up(i + W), lW = x > 0 && up(i - 1);
    if (!rW && !dW) link(x + 1, y + 1);
    if (!lW && !dW) link(x - 1, y + 1);
    // a lone section, or the end of a line: a short stub so it still reads as a wall
    let nb = 0; for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (nx >= 0 && ny >= 0 && nx < W && ny < H && up(ny * W + nx) && M.wallCiv[ny * W + nx] === civ) nb++; }
    if (!nb) { p.moveTo(cx - 0.3, cy); p.lineTo(cx + 0.3, cy); }
    if ((x * 7 + y * 13) % 4 === 0 && nb >= 1) WLR.towers.push(i);
  }
  for (let k = 1; k < WALL_TIERS.length; k++) WLR.by.push(k);
  return WLR;
}
function drawWalls(ctx, z) {
  if (!M.wall || z < 2.5) return;
  const S = wallShapes(); const [ox, oy] = w2s(0, 0);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z); ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
  const close = z >= 8, w = close ? 0.24 : clamp(3.2 / z, 0.2, 0.6);
  const v = R.vis, vis = []; // the blocks of walls on screen (a link may reach one tile into the next block)
  for (const C of S.chunks.values()) if (C.x0 + WALL_CHUNK + 1 >= v.x0 && C.x0 - 1 <= v.x1 && C.y0 + WALL_CHUNK + 1 >= v.y0 && C.y0 - 1 <= v.y1) vis.push(C);
  for (const k of S.by) {
    if (!S.tiers.has(k)) continue;
    const T = WALL_TIERS[k];
    for (const dmg of [0, 1]) {
      const pk = k * 2 + dmg, ps = []; for (const C of vis) if (C.P[pk]) ps.push(C.P[pk]); if (!ps.length) continue;
      const strokeAll = () => { for (const p of ps) ctx.stroke(p); };
      const body = dmg ? shadeHex(T.c, 0.72) : T.c, top = dmg ? shadeHex(T.top, 0.8) : T.top;
      // cast shadow, then the wall face (dark edge + body), then the walkway on top
      ctx.save(); ctx.translate(0.05, 0.13); ctx.strokeStyle = 'rgba(10,8,4,0.38)'; ctx.lineWidth = w * 1.3; strokeAll(); ctx.restore();
      ctx.strokeStyle = shadeHex(T.c, 0.5); ctx.lineWidth = w * 1.3; strokeAll();
      ctx.strokeStyle = body; ctx.lineWidth = w; strokeAll();
      ctx.save(); ctx.translate(0, -w * 0.18);
      ctx.strokeStyle = top; ctx.lineWidth = w * 0.42; strokeAll();
      if (z >= 9) { // battlements (stakes for a palisade), only up close: dashed lines are slow to draw
        const d = k === 1 ? [0.05, 0.05] : [0.08, 0.07];
        ctx.setLineDash(d); ctx.strokeStyle = shadeHex(T.c, 0.45); ctx.lineWidth = w * 0.3; strokeAll(); ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }
  if (z >= 4.5) {
    if (close) { ctx.fillStyle = 'rgba(120,112,100,0.9)'; for (const C of vis) if (C.rubble) ctx.fill(C.rubble); }
    // towers along the walls; up close they fly the owner's colours
    const ts = close ? 0.3 : clamp(4.2 / z, 0.28, 0.6);
    for (const i of S.towers) {
      if (!M.wallHp[i]) continue;
      const x = i % M.W, y = (i / M.W) | 0; if (x < R.vis.x0 || x > R.vis.x1 || y < R.vis.y0 || y > R.vis.y1) continue;
      const T = WALL_TIERS[M.wall[i]], civ = G.civs[M.wallCiv[i]], cx = x + 0.5, cy = y + 0.5, s = ts * (M.wall[i] === 1 ? 0.8 : 1), lift = s * 0.55;
      ctx.fillStyle = 'rgba(10,8,4,0.4)'; ctx.fillRect(cx - s + 0.05, cy - s + 0.13, s * 2, s * 2);
      ctx.fillStyle = shadeHex(T.c, 0.5); ctx.fillRect(cx - s - 0.02, cy - s - lift - 0.02, s * 2 + 0.04, s * 2 + lift * 0.4 + 0.04);
      ctx.fillStyle = T.c; ctx.fillRect(cx - s, cy - s - lift, s * 2, s * 2 + lift * 0.4);
      ctx.fillStyle = T.top; ctx.fillRect(cx - s, cy - s - lift, s * 2, s * 0.7);
      if (close && civ && M.wall[i] > 1) { ctx.strokeStyle = '#2a2018'; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(cx, cy - s - lift); ctx.lineTo(cx, cy - s - lift - 0.4); ctx.stroke(); ctx.fillStyle = civ.colorStr; ctx.beginPath(); ctx.moveTo(cx, cy - s - lift - 0.4); ctx.lineTo(cx + 0.24, cy - s - lift - 0.32); ctx.lineTo(cx, cy - s - lift - 0.24); ctx.fill(); }
    }
  }
  ctx.restore();
}
function fortSprite(era, col, p) {
  return sprite(`fort|${era}|${col}|${p}`, p * 2.2, p * 2.2, (x, w, h) => {
    const cx = w / 2, gy = h * 0.78, u = p / 10;
    x.fillStyle = 'rgba(20,24,16,0.3)'; x.beginPath(); x.ellipse(cx, gy + u, p * 0.95, p * 0.32, 0, 0, 6.283); x.fill();
    if (era <= 1) { // wooden stockade: a ring of stakes round a hut
      x.fillStyle = '#8a6036'; x.fillRect(cx - 4 * u, gy - 7 * u, 8 * u, 6 * u); x.fillStyle = '#b5482e'; x.beginPath(); x.moveTo(cx - 5 * u, gy - 7 * u); x.lineTo(cx, gy - 11 * u); x.lineTo(cx + 5 * u, gy - 7 * u); x.fill();
      x.fillStyle = '#6e4a2a'; for (let k = -8; k <= 8; k += 2) { x.beginPath(); x.moveTo(cx + k * u - u * 0.8, gy); x.lineTo(cx + k * u, gy - 6 * u + Math.abs(k) * 0.15 * u); x.lineTo(cx + k * u + u * 0.8, gy); x.fill(); }
    } else if (era <= 4) { // stone keep with battlements
      x.fillStyle = '#8e8676'; x.fillRect(cx - 8 * u, gy - 6 * u, 16 * u, 6 * u); x.fillStyle = '#a49c8a'; x.fillRect(cx - 4 * u, gy - 13 * u, 8 * u, 13 * u);
      x.fillStyle = '#d8cfb8'; for (let k = -4; k < 4; k += 2) x.fillRect(cx + k * u, gy - 15 * u, u * 1.2, 2 * u); for (let k = -8; k < 8; k += 2.5) x.fillRect(cx + k * u, gy - 7.5 * u, u * 1.2, 1.5 * u);
      x.fillStyle = '#3a3028'; x.fillRect(cx - u, gy - 4 * u, 2 * u, 4 * u);
    } else if (era <= 6) { // brick star fort
      x.fillStyle = '#8d5038'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, r = (k % 2 ? 5 : 9) * u; x.lineTo(cx + Math.cos(a) * r, gy - 4 * u + Math.sin(a) * r * 0.45); } x.closePath(); x.fill();
      x.fillStyle = '#cf8d6c'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, r = (k % 2 ? 3.5 : 7) * u; x.lineTo(cx + Math.cos(a) * r, gy - 5 * u + Math.sin(a) * r * 0.45); } x.closePath(); x.fill();
      x.fillStyle = '#6a6460'; x.fillRect(cx - 2 * u, gy - 9 * u, 4 * u, 4 * u);
    } else { // concrete bunkers
      x.fillStyle = '#5c6167'; x.beginPath(); x.ellipse(cx, gy - 3 * u, 8 * u, 4 * u, 0, Math.PI, 0); x.fill(); x.fillRect(cx - 8 * u, gy - 3 * u, 16 * u, 3 * u);
      x.fillStyle = '#1d2024'; x.fillRect(cx - 5 * u, gy - 4 * u, 10 * u, 1.2 * u);
      x.strokeStyle = '#8a8f96'; x.lineWidth = u * 0.6; x.beginPath(); for (let k = -10; k <= 10; k += 2) { x.moveTo(cx + k * u, gy + u); x.lineTo(cx + (k + 1) * u, gy); } x.stroke();
    }
    // the flag
    x.strokeStyle = '#2a2018'; x.lineWidth = u * 0.7; x.beginPath(); x.moveTo(cx + 2 * u, gy - 10 * u); x.lineTo(cx + 2 * u, gy - 18 * u); x.stroke();
    x.fillStyle = col; x.beginPath(); x.moveTo(cx + 2 * u, gy - 18 * u); x.lineTo(cx + 8 * u, gy - 16 * u); x.lineTo(cx + 2 * u, gy - 14 * u); x.fill();
  });
}
function drawForts(ctx, z) {
  if (!G.forts || !G.forts.length || z < 2) return;
  for (const f of G.forts) {
    if (f.hp <= 0 || !inVis(f.x + 0.5, f.y + 0.5)) continue;
    const civ = G.civs[f.civ]; if (!civ) continue;
    const [sx, sy] = w2s(f.x + 0.5, f.y + 0.5);
    if (z < 5) { ctx.fillStyle = civ.colorStr; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.rect(sx - 3.5, sy - 3.5, 7, 7); ctx.fill(); ctx.stroke(); continue; }
    const p = Math.round(clamp(z * 0.9, 8, 34)), s = fortSprite(f.era || civ.era || 0, civ.colorStr, p);
    ctx.drawImage(s.c, sx - s.w / 2, sy - s.h * 0.78, s.w, s.h);
    if (f.hp < 100) { const bw = p * 1.4; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - bw / 2, sy + p * 0.35, bw, 3); ctx.fillStyle = f.hp > 50 ? '#9fd86a' : '#f08a50'; ctx.fillRect(sx - bw / 2, sy + p * 0.35, bw * f.hp / 100, 3); }
  }
}

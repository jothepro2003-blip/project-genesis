'use strict';
// ============================================================
//  UNITS ON THE MAP (Round 4b): smooth movement, drawn armies, ships, carts and wagons
//  Everything here is render-only: it reads G.units / G.air and never changes the simulation.
// ============================================================

// ---------- smooth movement ----------
// Each unit has a visual position that glides after its simulated one, so corners are rounded and
// several ticks in one frame do not make it jump. Facing (left/right) and a walk phase come with it.
const UVIS = new Map();
let _uvisSweep = 0;
function smoothPos(key, tx, ty, snapD = 8) {
  let v = UVIS.get(key);
  const now = R.time;
  if (!v || Math.abs(tx - v.x) + Math.abs(ty - v.y) > snapD) { v = { x: tx, y: ty, f: v ? v.f : 1, ph: 0, lt: now, mv: 0 }; UVIS.set(key, v); return v; }
  const dt = clamp(now - v.lt, 0, 0.1); v.lt = now;
  const rate = 11 + (typeof UI !== 'undefined' ? UI.speed : 1) * 6;
  const k = 1 - Math.exp(-dt * rate);
  const nx = v.x + (tx - v.x) * k, ny = v.y + (ty - v.y) * k;
  const dx = nx - v.x, d = Math.hypot(dx, ny - v.y);
  if (dx > 0.0025) v.f = 1; else if (dx < -0.0025) v.f = -1;
  v.ph += d * 7; v.mv = v.mv * 0.85 + (dt > 0 ? d / dt : 0) * 0.15; // tiles per second, smoothed
  v.x = nx; v.y = ny;
  return v;
}
function sweepUVis() {
  if (R.time - _uvisSweep < 3) return; _uvisSweep = R.time;
  for (const [k, v] of UVIS) if (R.time - v.lt > 3) UVIS.delete(k);
}

// ---------- sprite cache ----------
const USPR = new Map();
function uSprite(key, w, h, draw) {
  let s = USPR.get(key); if (s) return s;
  const c = document.createElement('canvas'), k = 2; c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const x = c.getContext('2d'); x.scale(k, k); x.lineCap = 'round'; x.lineJoin = 'round'; draw(x, w, h);
  s = { c, w, h }; USPR.set(key, s);
  if (USPR.size > 700) { let n = 0; for (const kk of USPR.keys()) { USPR.delete(kk); if (++n > 200) break; } }
  return s;
}
// draw a sprite whose anchor (ground point) is (ax, ay) inside it; f = -1 mirrors it
function uBlit(ctx, s, sx, sy, ax, ay, f = 1, rot = 0) {
  if (f === 1 && !rot) { ctx.drawImage(s.c, sx - ax, sy - ay, s.w, s.h); return; }
  ctx.save(); ctx.translate(sx, sy); if (rot) ctx.rotate(rot); ctx.scale(f, 1); ctx.drawImage(s.c, -ax, -ay, s.w, s.h); ctx.restore();
}
const hex2 = n => n.toString(16).padStart(2, '0');
function rgbHex(c) { return '#' + hex2(clamp(c[0] | 0, 0, 255)) + hex2(clamp(c[1] | 0, 0, 255)) + hex2(clamp(c[2] | 0, 0, 255)); }
function mixHex(c, d, k) { return rgbHex([c[0] + (d[0] - c[0]) * k, c[1] + (d[1] - c[1]) * k, c[2] + (d[2] - c[2]) * k]); }
const toRgb = c => Array.isArray(c) ? c : c[0] === '#' ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)] : (c.match(/\d+/g) || [128, 128, 128]).slice(0, 3).map(Number);
const SKIN = ['#e9b98f', '#c98e62', '#a8714a', '#f0c9a2'];

// ---------- figures (all face right; gy = ground line; p = figure height in px) ----------
function uShadow(x, cx, gy, w, p) { x.fillStyle = 'rgba(20,24,16,0.28)'; x.beginPath(); x.ellipse(cx, gy, w * p, 0.09 * p, 0, 0, 6.283); x.fill(); }
function footman(x, cx, gy, p, age, col, fr, skin) {
  const ph = fr * Math.PI / 2, sw = Math.sin(ph) * 0.11 * p, bob = Math.abs(Math.sin(ph)) * 0.04 * p;
  const dark = mixHex(toRgb(col), [20, 20, 20], 0.55), hy = gy - 0.36 * p - bob;
  uShadow(x, cx, gy, 0.2, p);
  // legs
  x.strokeStyle = age >= 4 ? '#2a2a30' : '#5a3b22'; x.lineWidth = 0.09 * p;
  x.beginPath(); x.moveTo(cx - 0.04 * p, hy); x.lineTo(cx - 0.04 * p + sw, gy - 0.02 * p); x.moveTo(cx + 0.04 * p, hy); x.lineTo(cx + 0.04 * p - sw, gy - 0.02 * p); x.stroke();
  // body (tunic / coat / uniform in the nation's colour; later ages wear drab with a coloured band)
  const body = age >= 5 ? (age >= 6 ? '#55603e' : '#6b6a4a') : col;
  x.fillStyle = body; x.strokeStyle = 'rgba(20,16,12,0.85)'; x.lineWidth = 0.05 * p;
  x.beginPath(); x.roundRect ? x.roundRect(cx - 0.15 * p, hy - 0.38 * p, 0.3 * p, 0.42 * p, 0.08 * p) : x.rect(cx - 0.15 * p, hy - 0.38 * p, 0.3 * p, 0.42 * p); x.fill(); x.stroke();
  if (age >= 5) { x.fillStyle = col; x.fillRect(cx - 0.15 * p, hy - 0.27 * p, 0.3 * p, 0.08 * p); }
  if (age === 4) { x.strokeStyle = '#f2ecdc'; x.lineWidth = 0.05 * p; x.beginPath(); x.moveTo(cx - 0.12 * p, hy - 0.36 * p); x.lineTo(cx + 0.12 * p, hy - 0.02 * p); x.stroke(); }
  // head
  const hx = cx + 0.02 * p, hyy = hy - 0.5 * p;
  x.fillStyle = skin; x.beginPath(); x.arc(hx, hyy, 0.12 * p, 0, 6.283); x.fill(); x.strokeStyle = 'rgba(20,16,12,0.7)'; x.lineWidth = 0.04 * p; x.stroke();
  // headgear
  if (age === 0) { x.fillStyle = '#3a2614'; x.beginPath(); x.arc(hx, hyy - 0.03 * p, 0.12 * p, Math.PI, 0); x.fill(); }
  else if (age === 1 || age === 2) {
    x.fillStyle = '#c99a4a'; x.beginPath(); x.arc(hx, hyy - 0.01 * p, 0.135 * p, Math.PI, 0); x.fill();
    if (age === 2) { x.fillStyle = '#c8322a'; x.beginPath(); x.ellipse(hx - 0.02 * p, hyy - 0.16 * p, 0.12 * p, 0.05 * p, 0, 0, 6.283); x.fill(); }
  } else if (age === 4) { x.fillStyle = '#1e1c1c'; x.beginPath(); x.moveTo(hx - 0.2 * p, hyy - 0.06 * p); x.lineTo(hx + 0.2 * p, hyy - 0.06 * p); x.lineTo(hx, hyy - 0.22 * p); x.closePath(); x.fill(); }
  else if (age >= 5) { x.fillStyle = age >= 6 ? '#47512f' : '#5d6340'; x.beginPath(); x.arc(hx, hyy - 0.02 * p, 0.14 * p, Math.PI, 0); x.fill(); x.fillRect(hx - 0.19 * p, hyy - 0.03 * p, 0.38 * p, 0.04 * p); }
  // weapon and shield
  x.lineWidth = 0.06 * p;
  if (age === 0) { x.strokeStyle = '#6b4320'; x.lineWidth = 0.09 * p; x.beginPath(); x.moveTo(cx + 0.12 * p, hy - 0.2 * p); x.lineTo(cx + 0.32 * p, hy - 0.62 * p); x.stroke(); x.fillStyle = '#8c8c8c'; x.beginPath(); x.moveTo(cx + 0.3 * p, hy - 0.66 * p); x.lineTo(cx + 0.42 * p, hy - 0.58 * p); x.lineTo(cx + 0.28 * p, hy - 0.52 * p); x.fill(); }
  else if (age === 1 || age === 3) {
    x.strokeStyle = '#7a5530'; x.beginPath(); x.moveTo(cx + 0.18 * p, gy - 0.05 * p); x.lineTo(cx + 0.18 * p, hy - 0.95 * p); x.stroke();
    x.fillStyle = '#d8d8d8'; x.beginPath(); x.moveTo(cx + 0.18 * p, hy - 1.08 * p); x.lineTo(cx + 0.23 * p, hy - 0.94 * p); x.lineTo(cx + 0.13 * p, hy - 0.94 * p); x.fill();
    x.fillStyle = col; x.strokeStyle = '#c99a4a'; x.lineWidth = 0.05 * p; x.beginPath(); x.arc(cx + 0.1 * p, hy - 0.17 * p, 0.16 * p, 0, 6.283); x.fill(); x.stroke();
    x.fillStyle = '#c99a4a'; x.beginPath(); x.arc(cx + 0.1 * p, hy - 0.17 * p, 0.04 * p, 0, 6.283); x.fill();
  } else if (age === 2) {
    x.strokeStyle = '#cfcfcf'; x.lineWidth = 0.05 * p; x.beginPath(); x.moveTo(cx + 0.05 * p, hy - 0.2 * p); x.lineTo(cx + 0.4 * p, hy - 0.42 * p); x.stroke();
    x.fillStyle = col; x.strokeStyle = '#e0c050'; x.lineWidth = 0.04 * p; x.beginPath(); x.roundRect ? x.roundRect(cx + 0.04 * p, hy - 0.44 * p, 0.16 * p, 0.46 * p, 0.04 * p) : x.rect(cx + 0.04 * p, hy - 0.44 * p, 0.16 * p, 0.46 * p); x.fill(); x.stroke();
  } else {
    // musket / rifle held across the body, pointing forward and up
    x.strokeStyle = age >= 5 ? '#2a2620' : '#5a3a1e'; x.lineWidth = 0.065 * p; x.beginPath(); x.moveTo(cx - 0.12 * p, hy - 0.08 * p); x.lineTo(cx + 0.42 * p, hy - 0.42 * p); x.stroke();
    x.strokeStyle = '#3a3a3a'; x.lineWidth = 0.035 * p; x.beginPath(); x.moveTo(cx + 0.3 * p, hy - 0.35 * p); x.lineTo(cx + 0.5 * p, hy - 0.48 * p); x.stroke();
  }
  return dark;
}
function horseman(x, cx, gy, p, col, fr, skin, horde) {
  const ph = fr * Math.PI / 2, lg = Math.sin(ph) * 0.12 * p, bob = Math.abs(Math.cos(ph)) * 0.04 * p;
  uShadow(x, cx, gy, 0.42, p);
  const by = gy - 0.42 * p - bob, horse = horde ? '#6b4a2a' : '#7a5232';
  x.strokeStyle = shadeHex(horse.length === 7 ? horse : '#7a5232', 0.7); x.lineWidth = 0.08 * p;
  x.beginPath();
  x.moveTo(cx - 0.25 * p, by + 0.08 * p); x.lineTo(cx - 0.25 * p - lg, gy); x.moveTo(cx - 0.15 * p, by + 0.08 * p); x.lineTo(cx - 0.15 * p + lg, gy);
  x.moveTo(cx + 0.2 * p, by + 0.08 * p); x.lineTo(cx + 0.2 * p + lg, gy); x.moveTo(cx + 0.28 * p, by + 0.08 * p); x.lineTo(cx + 0.28 * p - lg, gy); x.stroke();
  x.fillStyle = horse; x.strokeStyle = 'rgba(20,16,12,0.8)'; x.lineWidth = 0.045 * p;
  x.beginPath(); x.ellipse(cx, by, 0.36 * p, 0.14 * p, 0, 0, 6.283); x.fill(); x.stroke();
  // neck and head
  x.beginPath(); x.moveTo(cx + 0.24 * p, by - 0.06 * p); x.lineTo(cx + 0.42 * p, by - 0.34 * p); x.lineTo(cx + 0.55 * p, by - 0.28 * p); x.lineTo(cx + 0.36 * p, by + 0.02 * p); x.closePath(); x.fill(); x.stroke();
  x.strokeStyle = '#2a1a0e'; x.lineWidth = 0.06 * p; x.beginPath(); x.moveTo(cx - 0.36 * p, by - 0.02 * p); x.lineTo(cx - 0.48 * p, by + 0.16 * p); x.stroke();
  // caparison in the nation's colour (knights) / bare (horde)
  if (!horde) { x.fillStyle = col; x.beginPath(); x.moveTo(cx - 0.2 * p, by - 0.1 * p); x.lineTo(cx + 0.12 * p, by - 0.1 * p); x.lineTo(cx + 0.1 * p, by + 0.16 * p); x.lineTo(cx - 0.22 * p, by + 0.16 * p); x.closePath(); x.fill(); }
  // rider
  const ry = by - 0.1 * p;
  x.fillStyle = horde ? '#8a5a34' : '#9aa0a8'; x.strokeStyle = 'rgba(20,16,12,0.85)'; x.lineWidth = 0.045 * p;
  x.beginPath(); x.roundRect ? x.roundRect(cx - 0.1 * p, ry - 0.34 * p, 0.2 * p, 0.34 * p, 0.06 * p) : x.rect(cx - 0.1 * p, ry - 0.34 * p, 0.2 * p, 0.34 * p); x.fill(); x.stroke();
  if (!horde) { x.fillStyle = col; x.fillRect(cx - 0.1 * p, ry - 0.26 * p, 0.2 * p, 0.14 * p); }
  x.fillStyle = horde ? skin : '#a8aeb6'; x.beginPath(); x.arc(cx + 0.01 * p, ry - 0.44 * p, 0.11 * p, 0, 6.283); x.fill(); x.stroke();
  if (horde) { x.fillStyle = '#4a3020'; x.beginPath(); x.moveTo(cx - 0.12 * p, ry - 0.46 * p); x.lineTo(cx + 0.12 * p, ry - 0.46 * p); x.lineTo(cx, ry - 0.64 * p); x.fill();
    x.strokeStyle = '#5a3a1e'; x.lineWidth = 0.04 * p; x.beginPath(); x.arc(cx + 0.16 * p, ry - 0.24 * p, 0.2 * p, -1.2, 1.2); x.stroke(); }
  else {
    x.strokeStyle = '#6b4a2a'; x.lineWidth = 0.05 * p; x.beginPath(); x.moveTo(cx - 0.1 * p, ry - 0.12 * p); x.lineTo(cx + 0.75 * p, ry - 0.42 * p); x.stroke();
    x.fillStyle = col; x.beginPath(); x.moveTo(cx + 0.6 * p, ry - 0.37 * p); x.lineTo(cx + 0.56 * p, ry - 0.22 * p); x.lineTo(cx + 0.44 * p, ry - 0.3 * p); x.fill();
  }
}
function tank(x, cx, gy, p, col, fr, modern) {
  uShadow(x, cx, gy, 0.6, p);
  const hull = mixHex(toRgb(col), [80, 92, 60], modern ? 0.45 : 0.62), L = 0.62 * p, ty = gy - 0.13 * p;
  x.fillStyle = '#2b2b2b'; x.beginPath(); x.roundRect ? x.roundRect(cx - L, ty - 0.1 * p, 2 * L, 0.22 * p, 0.1 * p) : x.rect(cx - L, ty - 0.1 * p, 2 * L, 0.22 * p); x.fill();
  x.fillStyle = '#6a6a6a'; for (let k = 0; k < 5; k++) { const wx = cx - L * 0.8 + k * L * 0.4; x.beginPath(); x.arc(wx, ty + 0.01 * p, 0.06 * p, 0, 6.283); x.fill(); }
  x.strokeStyle = '#1a1a1a'; x.lineWidth = 0.03 * p; x.beginPath(); for (let k = 0; k < 8; k++) { const tx = cx - L + ((k + fr * 0.5) % 8) * L / 4; x.moveTo(tx, ty - 0.1 * p); x.lineTo(tx, ty - 0.06 * p); } x.stroke();
  x.fillStyle = hull; x.strokeStyle = 'rgba(15,15,10,0.85)'; x.lineWidth = 0.045 * p;
  x.beginPath(); x.moveTo(cx - L * 1.02, ty - 0.08 * p); x.lineTo(cx - L * 0.9, ty - 0.3 * p); x.lineTo(cx + L * 0.85, ty - 0.3 * p); x.lineTo(cx + L * 1.05, ty - 0.08 * p); x.closePath(); x.fill(); x.stroke();
  // turret, barrel and a band in the nation's colour
  if (modern) { x.beginPath(); x.moveTo(cx - 0.32 * p, ty - 0.3 * p); x.lineTo(cx - 0.26 * p, ty - 0.48 * p); x.lineTo(cx + 0.22 * p, ty - 0.48 * p); x.lineTo(cx + 0.3 * p, ty - 0.3 * p); x.closePath(); x.fill(); x.stroke(); }
  else { x.beginPath(); x.ellipse(cx - 0.02 * p, ty - 0.33 * p, 0.25 * p, 0.14 * p, 0, Math.PI, 0); x.fill(); x.stroke(); }
  x.strokeStyle = '#22261a'; x.lineWidth = 0.07 * p; x.beginPath(); x.moveTo(cx + 0.2 * p, ty - 0.4 * p); x.lineTo(cx + (modern ? 0.95 : 0.8) * p, ty - 0.42 * p); x.stroke();
  x.fillStyle = col; x.fillRect(cx - L * 0.7, ty - 0.24 * p, L * 0.5, 0.08 * p);
}
function engine(x, cx, gy, p, age, fr) {
  uShadow(x, cx, gy, 0.4, p);
  x.strokeStyle = 'rgba(20,16,12,0.85)'; x.lineWidth = 0.045 * p;
  if (age <= 3) { // catapult / trebuchet: a wooden frame with a throwing arm
    x.fillStyle = '#8a6236'; x.fillRect(cx - 0.4 * p, gy - 0.2 * p, 0.8 * p, 0.1 * p); x.strokeRect(cx - 0.4 * p, gy - 0.2 * p, 0.8 * p, 0.1 * p);
    x.fillStyle = '#5a3a1e'; for (const wx of [-0.28, 0.28]) { x.beginPath(); x.arc(cx + wx * p, gy - 0.08 * p, 0.08 * p, 0, 6.283); x.fill(); }
    x.strokeStyle = '#7a5530'; x.lineWidth = 0.07 * p; x.beginPath(); x.moveTo(cx - 0.15 * p, gy - 0.2 * p); x.lineTo(cx, gy - 0.6 * p); x.lineTo(cx + 0.15 * p, gy - 0.2 * p); x.stroke();
    const a = age === 3 ? -0.9 : -0.6; x.lineWidth = 0.06 * p; x.beginPath(); x.moveTo(cx, gy - 0.55 * p); x.lineTo(cx + Math.cos(a + Math.PI) * 0.5 * p, gy - 0.55 * p + Math.sin(a + Math.PI) * 0.5 * p); x.lineTo(cx + Math.cos(a) * 0.4 * p, gy - 0.55 * p + Math.sin(a) * 0.4 * p); x.stroke();
  } else { // cannon / field gun
    x.fillStyle = '#6b4a2a'; x.beginPath(); x.moveTo(cx - 0.4 * p, gy - 0.12 * p); x.lineTo(cx + 0.05 * p, gy - 0.28 * p); x.lineTo(cx + 0.1 * p, gy - 0.12 * p); x.closePath(); x.fill(); x.stroke();
    x.strokeStyle = age >= 5 ? '#3c4230' : '#1e1e1e'; x.lineWidth = 0.13 * p; x.beginPath(); x.moveTo(cx - 0.12 * p, gy - 0.28 * p); x.lineTo(cx + 0.45 * p, gy - 0.42 * p); x.stroke();
    x.fillStyle = '#4a3420'; x.strokeStyle = '#2a1a0e'; x.lineWidth = 0.04 * p; x.beginPath(); x.arc(cx, gy - 0.14 * p, 0.14 * p, 0, 6.283); x.fill(); x.stroke();
  }
}
function bannerman(x, cx, gy, p, col, fr) {
  uShadow(x, cx, gy, 0.12, p);
  x.strokeStyle = '#4a3420'; x.lineWidth = 0.06 * p; x.beginPath(); x.moveTo(cx, gy); x.lineTo(cx, gy - 1.35 * p); x.stroke();
  const fl = Math.sin(fr * Math.PI / 2) * 0.06 * p;
  x.fillStyle = col; x.strokeStyle = 'rgba(20,16,12,0.85)'; x.lineWidth = 0.04 * p;
  x.beginPath(); x.moveTo(cx, gy - 1.33 * p); x.quadraticCurveTo(cx + 0.25 * p, gy - 1.33 * p + fl, cx + 0.5 * p, gy - 1.28 * p); x.lineTo(cx + 0.5 * p, gy - 0.98 * p); x.quadraticCurveTo(cx + 0.25 * p, gy - 1.02 * p - fl, cx, gy - 1.0 * p); x.closePath(); x.fill(); x.stroke();
}

// ---------- army formations ----------
// what an army is made of, by military age: [kind, count]
function armyRoster(age, n, horde, siege) {
  if (horde) return [['rider', n]];
  const L = [];
  if (age === 3) { const k = Math.ceil(n / 2); L.push(['rider', k], ['foot', n - k]); }
  else if (age >= 6) { const k = Math.max(1, Math.round(n / (age === 7 ? 2.5 : 3))); L.push(['tank', k], ['foot', n - k]); }
  else L.push(['foot', n]);
  if (siege && n >= 4 && age >= 2 && age <= 5) L.push(['engine', 1]);
  return L;
}
const ITEM_W = { foot: 0.58, rider: 1.0, tank: 1.5, engine: 1.0 };
function formationSprite(age, col, n, fr, p, horde, siege) {
  const key = `F|${age}|${col}|${n}|${fr}|${p}|${horde ? 1 : 0}|${siege ? 1 : 0}`;
  const roster = armyRoster(age, n, horde, siege);
  // flatten front (cavalry/tanks) to back (foot, engines); lay out in columns of up to 3 rows
  const items = []; for (const [k, c] of roster) for (let i = 0; i < c; i++) items.push(k);
  const order = { tank: 0, rider: 0, foot: 1, engine: 2 };
  items.sort((a, b) => order[a] - order[b]);
  const rows = items.length <= 2 ? items.length : items.length <= 6 ? 2 : 3;
  const cols = []; for (let i = 0; i < items.length; i += Math.max(1, rows)) cols.push(items.slice(i, i + Math.max(1, rows)));
  const colW = cols.map(c => Math.max(...c.map(k => ITEM_W[k])));
  const totW = colW.reduce((a, b) => a + b, 0) + 0.6; // +banner
  const w = (totW + 1.0) * p, h = 2.2 * p, ax = w / 2, ay = 1.75 * p;
  const s = uSprite(key, w, h, (x) => {
    // positions: column 0 is the front (right side)
    const pos = []; let cxp = ax + totW * p / 2 - colW[0] * p / 2;
    cols.forEach((c, ci) => {
      c.forEach((k, ri) => { const dy = (ri - (c.length - 1) / 2) * 0.3 * p, off = (ri % 2) * 0.12 * p; pos.push({ k, x: cxp - off, y: ay + dy - 0.08 * p, ri }); });
      if (ci + 1 < cols.length) cxp -= (colW[ci] + colW[ci + 1]) / 2 * p;
    });
    pos.push({ k: 'banner', x: cxp - (colW[colW.length - 1] / 2 + 0.3) * p, y: ay - 0.1 * p });
    pos.sort((a, b) => a.y - b.y);
    pos.forEach((q, i) => {
      const f = (fr + i) % 4, skin = SKIN[i % SKIN.length];
      if (q.k === 'foot') footman(x, q.x, q.y, p, Math.min(age, 6), col, f, skin);
      else if (q.k === 'rider') horseman(x, q.x, q.y, p, col, f, skin, horde);
      else if (q.k === 'tank') tank(x, q.x, q.y, p, col, fr, age === 7);
      else if (q.k === 'engine') engine(x, q.x, q.y, p, age, fr);
      else bannerman(x, q.x, q.y, p, col, fr);
    });
  });
  s.ax = ax; s.ay = ay; return s;
}
function armyFigures(soldiers) { return clamp(Math.round(Math.log10(Math.max(30, soldiers)) * 2.4 - 2.6), 1, 9); }
const ARMY_DRAWN_Z = 6;

// ---------- ships ----------
// warships by military age; merchant ships by era
function shipClass(civ, army, id = 0) {
  if (army) { const a = milAge(civ); return a <= 1 ? 'galley' : a === 2 ? 'trireme' : a === 3 ? 'cog' : a === 4 ? 'galleon' : a === 5 ? 'ironclad' : a === 6 ? (id % 3 ? 'battleship' : 'destroyer') : (id % 3 === 0 ? 'carrier' : id % 3 === 1 ? 'submarine' : 'battleship'); }
  const e = civ.era || 0; return e <= 2 ? 'galley' : e <= 4 ? 'cog' : e === 5 ? 'galleon' : e === 6 ? 'steamer' : 'freighter';
}
function shipSprite(kind, col, fr, p) {
  const key = `S|${kind}|${col}|${fr}|${p}`;
  const w = 2.6 * p, h = 2.2 * p, ax = w / 2, ay = 1.6 * p;
  const s = uSprite(key, w, h, (x) => {
    const cx = ax, wl = ay; x.strokeStyle = 'rgba(15,12,10,0.85)'; x.lineWidth = 0.045 * p;
    const hull = (L, H, c, stern = 0.15, bow = 0.3) => { x.fillStyle = c; x.beginPath(); x.moveTo(cx - L, wl - H); x.lineTo(cx + L + bow * p, wl - H * 1.1); x.quadraticCurveTo(cx + L * 0.9, wl + 0.02 * p, cx + L * 0.6, wl + 0.06 * p); x.lineTo(cx - L * 0.85, wl + 0.06 * p); x.quadraticCurveTo(cx - L - stern * p, wl - H * 0.3, cx - L, wl - H); x.closePath(); x.fill(); x.stroke(); };
    const mast = (mx, top) => { x.strokeStyle = '#4a3420'; x.lineWidth = 0.06 * p; x.beginPath(); x.moveTo(mx, wl - 0.2 * p); x.lineTo(mx, wl - top * p); x.stroke(); x.strokeStyle = 'rgba(15,12,10,0.85)'; x.lineWidth = 0.045 * p; };
    const flag = (mx, top) => { const fl = Math.sin(fr * Math.PI / 2) * 0.04 * p; x.fillStyle = col; x.beginPath(); x.moveTo(mx, wl - top * p); x.lineTo(mx + 0.3 * p, wl - (top - 0.07) * p + fl); x.lineTo(mx, wl - (top - 0.15) * p); x.fill(); };
    const sail = (mx, top, bot, half, c, stripe) => { const bl = Math.sin(fr * Math.PI / 2) * 0.03 * p; x.fillStyle = c; x.beginPath(); x.moveTo(mx - half * p, wl - top * p); x.quadraticCurveTo(mx + 0.05 * p + bl, wl - (top + bot) / 2 * p, mx - half * p, wl - bot * p); x.lineTo(mx + half * p, wl - bot * p); x.quadraticCurveTo(mx + half * p + 0.12 * p + bl, wl - (top + bot) / 2 * p, mx + half * p, wl - top * p); x.closePath(); x.fill(); x.stroke(); if (stripe) { x.fillStyle = stripe; x.fillRect(mx - half * p * 0.9, wl - (top + bot) / 2 * p - 0.05 * p, half * p * 1.9, 0.1 * p); } };
    const oars = (n, y0) => { x.strokeStyle = '#6b4a2a'; x.lineWidth = 0.035 * p; x.beginPath(); for (let k = 0; k < n; k++) { const ox = cx - 0.55 * p + k * 1.1 * p / Math.max(1, n - 1), sw = Math.sin(fr * Math.PI / 2 + k * 0.4) * 0.1 * p; x.moveTo(ox, wl - y0 * p); x.lineTo(ox - 0.1 * p + sw, wl + 0.16 * p); } x.stroke(); x.strokeStyle = 'rgba(15,12,10,0.85)'; x.lineWidth = 0.045 * p; };
    if (kind === 'galley') { oars(5, 0.1); hull(0.7 * p, 0.2 * p, '#8a5a30'); mast(cx, 1.05); sail(cx, 1.0, 0.35, 0.3, '#efe6cf', col); }
    else if (kind === 'trireme') { oars(7, 0.12); oars(6, 0.05); hull(0.95 * p, 0.24 * p, '#6e4426', 0.15, 0.35); x.fillStyle = col; x.fillRect(cx - 0.8 * p, wl - 0.2 * p, 1.6 * p, 0.06 * p); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + 0.95 * p, wl - 0.16 * p, 0.04 * p, 0, 6.283); x.fill(); mast(cx, 1.15); sail(cx, 1.1, 0.4, 0.36, col, '#efe6cf'); }
    else if (kind === 'cog') { hull(0.8 * p, 0.38 * p, '#7a5230'); x.fillStyle = '#6a4426'; x.fillRect(cx - 0.85 * p, wl - 0.6 * p, 0.4 * p, 0.24 * p); x.strokeRect(cx - 0.85 * p, wl - 0.6 * p, 0.4 * p, 0.24 * p); mast(cx, 1.4); sail(cx, 1.3, 0.55, 0.36, '#f2ecdc'); x.strokeStyle = col; x.lineWidth = 0.1 * p; x.beginPath(); x.moveTo(cx, wl - 1.2 * p); x.lineTo(cx, wl - 0.65 * p); x.moveTo(cx - 0.22 * p, wl - 0.95 * p); x.lineTo(cx + 0.22 * p, wl - 0.95 * p); x.stroke(); flag(cx, 1.4); }
    else if (kind === 'galleon') { hull(1.0 * p, 0.42 * p, '#6a3e22', 0.25); x.fillStyle = '#e8c66a'; x.fillRect(cx - 0.9 * p, wl - 0.3 * p, 1.8 * p, 0.04 * p); x.fillStyle = '#1a1a1a'; for (let k = 0; k < 6; k++) x.fillRect(cx - 0.75 * p + k * 0.3 * p, wl - 0.22 * p, 0.08 * p, 0.08 * p); for (const [mx, t] of [[-0.5, 1.3], [0.05, 1.6], [0.55, 1.25]]) { mast(cx + mx * p, t); sail(cx + mx * p, t - 0.1, t * 0.62, 0.24, '#f5f0e2'); sail(cx + mx * p, t * 0.6, 0.5, 0.27, '#f5f0e2'); } flag(cx + 0.05 * p, 1.6); }
    else if (kind === 'ironclad' || kind === 'steamer') {
      hull(1.0 * p, 0.32 * p, kind === 'ironclad' ? '#3a3e44' : '#5a3a2a', 0.1); x.fillStyle = kind === 'ironclad' ? '#2a2c30' : '#eae2d0'; x.fillRect(cx - 0.4 * p, wl - 0.55 * p, 0.7 * p, 0.24 * p); x.strokeRect(cx - 0.4 * p, wl - 0.55 * p, 0.7 * p, 0.24 * p);
      x.fillStyle = '#222'; x.fillRect(cx - 0.1 * p, wl - 0.95 * p, 0.18 * p, 0.42 * p); x.fillStyle = col; x.fillRect(cx - 0.1 * p, wl - 0.88 * p, 0.18 * p, 0.1 * p);
      mast(cx + 0.55 * p, 1.1); flag(cx + 0.55 * p, 1.1);
      if (kind === 'ironclad') { x.fillStyle = '#2a2c30'; x.beginPath(); x.arc(cx + 0.55 * p, wl - 0.32 * p, 0.14 * p, Math.PI, 0); x.fill(); x.strokeStyle = '#111'; x.lineWidth = 0.06 * p; x.beginPath(); x.moveTo(cx + 0.6 * p, wl - 0.38 * p); x.lineTo(cx + 0.95 * p, wl - 0.4 * p); x.stroke(); }
    } else if (kind === 'destroyer') {
      hull(1.12 * p, 0.26 * p, '#6c747c', 0.05, 0.4); x.fillStyle = '#80888f'; x.fillRect(cx - 0.35 * p, wl - 0.5 * p, 0.6 * p, 0.24 * p); x.strokeRect(cx - 0.35 * p, wl - 0.5 * p, 0.6 * p, 0.24 * p);
      x.fillRect(cx - 0.2 * p, wl - 0.7 * p, 0.3 * p, 0.2 * p); x.strokeRect(cx - 0.2 * p, wl - 0.7 * p, 0.3 * p, 0.2 * p);
      x.fillStyle = '#5a6168'; x.fillRect(cx - 0.62 * p, wl - 0.62 * p, 0.16 * p, 0.32 * p); x.fillStyle = col; x.fillRect(cx - 0.62 * p, wl - 0.56 * p, 0.16 * p, 0.08 * p);
      for (const tx of [0.6, -0.85]) { x.fillStyle = '#5a6168'; x.beginPath(); x.arc(cx + tx * p, wl - 0.26 * p, 0.1 * p, Math.PI, 0); x.fill(); x.strokeStyle = '#3a3e44'; x.lineWidth = 0.05 * p; x.beginPath(); x.moveTo(cx + tx * p, wl - 0.3 * p); x.lineTo(cx + (tx + (tx > 0 ? 0.32 : -0.3)) * p, wl - 0.32 * p); x.stroke(); }
      x.strokeStyle = '#3a3e44'; x.lineWidth = 0.04 * p; x.beginPath(); x.moveTo(cx - 0.05 * p, wl - 0.7 * p); x.lineTo(cx - 0.05 * p, wl - 1.05 * p); x.stroke(); flag(cx - 0.05 * p, 1.05);
    } else if (kind === 'battleship') { // big guns in three turrets, a tall bridge
      hull(1.3 * p, 0.3 * p, '#5e666e', 0.05, 0.45); x.fillStyle = '#727a82';
      x.fillRect(cx - 0.3 * p, wl - 0.62 * p, 0.55 * p, 0.32 * p); x.strokeRect(cx - 0.3 * p, wl - 0.62 * p, 0.55 * p, 0.32 * p);
      x.fillRect(cx - 0.15 * p, wl - 0.9 * p, 0.28 * p, 0.28 * p); x.strokeRect(cx - 0.15 * p, wl - 0.9 * p, 0.28 * p, 0.28 * p);
      x.fillStyle = '#4e555c'; x.fillRect(cx - 0.55 * p, wl - 0.78 * p, 0.18 * p, 0.38 * p);
      for (const tx of [0.75, 0.45, -0.85]) { x.fillStyle = '#4e555c'; x.beginPath(); x.arc(cx + tx * p, wl - 0.3 * p, 0.13 * p, Math.PI, 0); x.fill(); x.strokeStyle = '#2e3236'; x.lineWidth = 0.06 * p; x.beginPath(); x.moveTo(cx + tx * p, wl - 0.34 * p); x.lineTo(cx + (tx + (tx > 0 ? 0.35 : -0.35)) * p, wl - 0.4 * p); x.stroke(); }
      x.strokeStyle = '#3a3e44'; x.lineWidth = 0.04 * p; x.beginPath(); x.moveTo(cx, wl - 0.9 * p); x.lineTo(cx, wl - 1.3 * p); x.stroke(); flag(cx, 1.3);
    } else if (kind === 'submarine') { // mostly under the water: a dark back and a conning tower
      x.fillStyle = 'rgba(30,50,70,0.35)'; x.beginPath(); x.ellipse(cx, wl + 0.02 * p, 1.15 * p, 0.16 * p, 0, 0, 6.283); x.fill();
      x.fillStyle = '#2b3138'; x.beginPath(); x.ellipse(cx, wl - 0.04 * p, 1.0 * p, 0.12 * p, 0, Math.PI, 0); x.fill(); x.stroke();
      x.fillStyle = '#353c44'; x.beginPath(); x.moveTo(cx - 0.2 * p, wl - 0.1 * p); x.lineTo(cx - 0.12 * p, wl - 0.5 * p); x.lineTo(cx + 0.2 * p, wl - 0.5 * p); x.lineTo(cx + 0.26 * p, wl - 0.1 * p); x.closePath(); x.fill(); x.stroke();
      x.strokeStyle = '#555'; x.lineWidth = 0.035 * p; x.beginPath(); x.moveTo(cx + 0.05 * p, wl - 0.5 * p); x.lineTo(cx + 0.05 * p, wl - 0.75 * p); x.stroke(); flag(cx + 0.05 * p, 0.75);
    } else if (kind === 'carrier') { // a flat deck, the island, and aircraft on it
      hull(1.35 * p, 0.32 * p, '#5a626a', 0.02, 0.25); x.fillStyle = '#6b737b'; x.fillRect(cx - 1.35 * p, wl - 0.44 * p, 2.9 * p, 0.12 * p); x.strokeRect(cx - 1.35 * p, wl - 0.44 * p, 2.9 * p, 0.12 * p);
      x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = 0.025 * p; x.setLineDash([0.12 * p, 0.1 * p]); x.beginPath(); x.moveTo(cx - 1.2 * p, wl - 0.38 * p); x.lineTo(cx + 1.3 * p, wl - 0.38 * p); x.stroke(); x.setLineDash([]); x.strokeStyle = 'rgba(15,12,10,0.85)'; x.lineWidth = 0.045 * p;
      x.fillStyle = '#7a828a'; x.fillRect(cx + 0.45 * p, wl - 0.82 * p, 0.3 * p, 0.38 * p); x.strokeRect(cx + 0.45 * p, wl - 0.82 * p, 0.3 * p, 0.38 * p);
      x.fillStyle = '#c9cdd2'; for (const px of [-0.9, -0.5, -0.1]) { x.beginPath(); x.moveTo(cx + px * p, wl - 0.5 * p); x.lineTo(cx + (px + 0.22) * p, wl - 0.46 * p); x.lineTo(cx + px * p, wl - 0.42 * p); x.closePath(); x.fill(); x.fillRect(cx + (px + 0.04) * p, wl - 0.52 * p, 0.04 * p, 0.12 * p); }
      flag(cx + 0.6 * p, 1.1); x.strokeStyle = '#3a3e44'; x.beginPath(); x.moveTo(cx + 0.6 * p, wl - 0.82 * p); x.lineTo(cx + 0.6 * p, wl - 1.1 * p); x.stroke();
    } else { // freighter: a long hull with containers
      hull(1.1 * p, 0.3 * p, '#2e4a6a', 0.08, 0.3); const cc = ['#c8502a', '#e0b030', '#3a8a5a', col, '#5a7ab0'];
      for (let k = 0; k < 6; k++) { x.fillStyle = cc[k % cc.length]; x.fillRect(cx - 0.75 * p + k * 0.22 * p, wl - 0.5 * p - (k % 2) * 0.12 * p, 0.2 * p, 0.2 * p + (k % 2) * 0.12 * p); }
      x.fillStyle = '#eee'; x.fillRect(cx - 1.0 * p, wl - 0.75 * p, 0.25 * p, 0.45 * p); x.strokeRect(cx - 1.0 * p, wl - 0.75 * p, 0.25 * p, 0.45 * p);
    }
  });
  s.ax = ax; s.ay = ay; return s;
}

// ---------- land convoys ----------
function cartSprite(kind, col, cargo, fr, p, era) {
  const motor = era >= 6;
  const key = `C|${kind}|${col}|${cargo}|${fr}|${p}|${motor ? 1 : 0}`;
  const w = 2.2 * p, h = 1.6 * p, ax = w / 2, ay = 1.25 * p;
  const s = uSprite(key, w, h, (x) => {
    const cx = ax, gy = ay; x.strokeStyle = 'rgba(15,12,10,0.85)'; x.lineWidth = 0.045 * p;
    uShadow(x, cx, gy, 0.7, p);
    const wheel = wx => { x.fillStyle = motor ? '#222' : '#5a3a1e'; x.beginPath(); x.arc(wx, gy - 0.12 * p, 0.12 * p, 0, 6.283); x.fill(); x.strokeStyle = motor ? '#888' : '#a07a4a'; x.lineWidth = 0.03 * p; const a = fr * 0.8; x.beginPath(); x.moveTo(wx + Math.cos(a) * 0.1 * p, gy - 0.12 * p + Math.sin(a) * 0.1 * p); x.lineTo(wx - Math.cos(a) * 0.1 * p, gy - 0.12 * p - Math.sin(a) * 0.1 * p); x.stroke(); x.strokeStyle = 'rgba(15,12,10,0.85)'; x.lineWidth = 0.045 * p; };
    if (motor) {
      x.fillStyle = kind === 'settler' ? col : '#7a7f86'; x.fillRect(cx - 0.65 * p, gy - 0.55 * p, 0.85 * p, 0.38 * p); x.strokeRect(cx - 0.65 * p, gy - 0.55 * p, 0.85 * p, 0.38 * p);
      if (kind === 'caravan') { x.fillStyle = cargo; x.fillRect(cx - 0.6 * p, gy - 0.7 * p, 0.75 * p, 0.16 * p); }
      x.fillStyle = shadeHex('#7a7f86', 0.8); x.beginPath(); x.moveTo(cx + 0.22 * p, gy - 0.17 * p); x.lineTo(cx + 0.22 * p, gy - 0.48 * p); x.lineTo(cx + 0.45 * p, gy - 0.48 * p); x.lineTo(cx + 0.6 * p, gy - 0.3 * p); x.lineTo(cx + 0.6 * p, gy - 0.17 * p); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#9fd8ff'; x.fillRect(cx + 0.3 * p, gy - 0.44 * p, 0.12 * p, 0.1 * p);
      wheel(cx - 0.45 * p); wheel(cx + 0.38 * p);
      return;
    }
    // draught animal (an ox for carts, a horse for settler wagons)
    const ph = fr * Math.PI / 2, lg = Math.sin(ph) * 0.08 * p, ox = cx + 0.55 * p, oy = gy - 0.3 * p;
    x.strokeStyle = '#3a2a1a'; x.lineWidth = 0.06 * p; x.beginPath(); for (const [dx, s2] of [[-0.15, 1], [-0.08, -1], [0.12, -1], [0.18, 1]]) { x.moveTo(ox + dx * p, oy + 0.06 * p); x.lineTo(ox + dx * p + lg * s2, gy); } x.stroke();
    x.fillStyle = kind === 'settler' ? '#7a5232' : '#a89070'; x.strokeStyle = 'rgba(15,12,10,0.85)'; x.lineWidth = 0.045 * p;
    x.beginPath(); x.ellipse(ox, oy, 0.24 * p, 0.12 * p, 0, 0, 6.283); x.fill(); x.stroke(); x.beginPath(); x.ellipse(ox + 0.26 * p, oy - 0.06 * p, 0.09 * p, 0.07 * p, 0, 0, 6.283); x.fill(); x.stroke();
    x.strokeStyle = '#5a3a1e'; x.beginPath(); x.moveTo(cx + 0.1 * p, gy - 0.25 * p); x.lineTo(ox - 0.15 * p, oy); x.stroke(); x.strokeStyle = 'rgba(15,12,10,0.85)';
    if (kind === 'settler') { // covered wagon with the nation's pennant
      x.fillStyle = '#7a5230'; x.fillRect(cx - 0.55 * p, gy - 0.32 * p, 0.7 * p, 0.14 * p); x.strokeRect(cx - 0.55 * p, gy - 0.32 * p, 0.7 * p, 0.14 * p);
      x.fillStyle = '#f2ead6'; x.beginPath(); x.moveTo(cx - 0.55 * p, gy - 0.32 * p); x.quadraticCurveTo(cx - 0.55 * p, gy - 0.75 * p, cx - 0.2 * p, gy - 0.75 * p); x.quadraticCurveTo(cx + 0.15 * p, gy - 0.75 * p, cx + 0.15 * p, gy - 0.32 * p); x.closePath(); x.fill(); x.stroke();
      x.strokeStyle = '#4a3420'; x.beginPath(); x.moveTo(cx - 0.2 * p, gy - 0.75 * p); x.lineTo(cx - 0.2 * p, gy - 1.05 * p); x.stroke(); x.fillStyle = col; x.beginPath(); x.moveTo(cx - 0.2 * p, gy - 1.05 * p); x.lineTo(cx + 0.08 * p, gy - 0.98 * p); x.lineTo(cx - 0.2 * p, gy - 0.9 * p); x.fill();
    } else { // ox cart heaped with goods
      x.fillStyle = '#8a6236'; x.fillRect(cx - 0.5 * p, gy - 0.34 * p, 0.62 * p, 0.14 * p); x.strokeRect(cx - 0.5 * p, gy - 0.34 * p, 0.62 * p, 0.14 * p);
      x.fillStyle = cargo; for (const [dx, r] of [[-0.35, 0.12], [-0.15, 0.14], [0.02, 0.11]]) { x.beginPath(); x.arc(cx + dx * p, gy - 0.38 * p, r * p, Math.PI, 0); x.fill(); x.stroke(); }
    }
    wheel(cx - 0.35 * p); wheel(cx + 0.02 * p);
  });
  s.ax = ax; s.ay = ay; return s;
}
function walkersSprite(col, fr, p, sad) {
  const key = `W|${col}|${fr}|${p}|${sad ? 1 : 0}`;
  const w = 1.8 * p, h = 1.4 * p, ax = w / 2, ay = 1.15 * p;
  const s = uSprite(key, w, h, (x) => {
    [[-0.4, -0.06], [0.05, 0.08], [0.45, -0.04]].forEach(([dx, dy], i) => {
      const cx = ax + dx * p, gy = ay + dy * p, f = (fr + i) % 4, ph = f * Math.PI / 2, sw = Math.sin(ph) * 0.08 * p, sc = i === 1 ? 0.75 : 0.9, q = p * sc;
      uShadow(x, cx, gy, 0.14, q);
      x.strokeStyle = '#4a3420'; x.lineWidth = 0.08 * q; x.beginPath(); x.moveTo(cx, gy - 0.32 * q); x.lineTo(cx + sw, gy); x.moveTo(cx, gy - 0.32 * q); x.lineTo(cx - sw, gy); x.stroke();
      x.fillStyle = sad ? '#9a8a7a' : ['#b0705a', '#6a8ab0', '#8aa060'][i]; x.strokeStyle = 'rgba(15,12,10,0.8)'; x.lineWidth = 0.05 * q;
      x.beginPath(); x.roundRect ? x.roundRect(cx - 0.13 * q, gy - 0.7 * q, 0.26 * q, 0.4 * q, 0.07 * q) : x.rect(cx - 0.13 * q, gy - 0.7 * q, 0.26 * q, 0.4 * q); x.fill(); x.stroke();
      x.fillStyle = SKIN[i]; x.beginPath(); x.arc(cx, gy - 0.82 * q, 0.11 * q, 0, 6.283); x.fill(); x.stroke();
      x.fillStyle = '#c8a878'; x.beginPath(); x.ellipse(cx - 0.17 * q, gy - 0.6 * q, 0.1 * q, 0.14 * q, 0, 0, 6.283); x.fill(); x.stroke(); // a bundle on the back
    });
  });
  s.ax = ax; s.ay = ay; return s;
}

// ---------- drawing ----------
const figP = z => Math.round(clamp(z * 0.9, 8, 36));
function drawWake(ctx, sx, sy, f, p, spd) {
  if (spd < 0.05) return;
  const k = clamp(spd / 2, 0.25, 1), back = -f;
  ctx.strokeStyle = `rgba(255,255,255,${0.55 * k})`; ctx.lineWidth = Math.max(1, p * 0.06);
  ctx.beginPath();
  ctx.moveTo(sx + back * 0.7 * p, sy + 0.02 * p); ctx.lineTo(sx + back * 1.7 * p, sy - 0.22 * p);
  ctx.moveTo(sx + back * 0.7 * p, sy + 0.08 * p); ctx.lineTo(sx + back * 1.7 * p, sy + 0.3 * p);
  ctx.stroke();
  ctx.fillStyle = `rgba(255,255,255,${0.35 * k})`; ctx.beginPath(); ctx.ellipse(sx + f * 1.05 * p, sy + 0.04 * p, 0.18 * p, 0.06 * p, 0, 0, 6.283); ctx.fill();
}
// a besieging army lobs stones / shot / shells at the town; a clash throws sparks
function drawSiegeFire(ctx, u, sx, sy, z, age) {
  const tc = cityMap.get(u.target); if (!tc) return;
  const [tx, ty] = w2s(tc.x + 0.5, tc.y + 0.5);
  if (Math.abs(tx - sx) + Math.abs(ty - sy) > 40 * z) return;
  const per = age >= 6 ? 0.9 : 1.7, ph = ((R.time + u.id * 0.37) % per) / per;
  if (ph < 0.62) {
    const t = ph / 0.62, px = sx + (tx - sx) * t, py = sy + (ty - sy) * t - Math.sin(t * Math.PI) * Math.max(14, z * 1.4);
    ctx.fillStyle = age <= 3 ? '#6a5a48' : '#222'; ctx.strokeStyle = 'rgba(255,240,210,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, Math.max(2.2, z * 0.13), 0, 6.283); ctx.fill(); ctx.stroke();
    if (age >= 4 && t < 0.12) { ctx.fillStyle = `rgba(255,220,140,${1 - t / 0.12})`; ctx.beginPath(); ctx.arc(sx + (tx > sx ? 1 : -1) * z * 0.5, sy - z * 0.25, z * 0.2, 0, 6.283); ctx.fill(); }
  } else {
    const t = (ph - 0.62) / 0.38, r = (0.2 + t * 0.6) * z;
    ctx.fillStyle = `rgba(90,80,70,${0.6 * (1 - t)})`; ctx.beginPath(); ctx.arc(tx + Math.sin(u.id) * z * 0.4, ty - t * z * 0.4, r, 0, 6.283); ctx.fill();
    if (t < 0.3) { ctx.fillStyle = `rgba(255,170,60,${0.9 * (1 - t / 0.3)})`; ctx.beginPath(); ctx.arc(tx + Math.sin(u.id) * z * 0.4, ty, r * 0.6, 0, 6.283); ctx.fill(); }
  }
}
function drawClash(ctx, sx, sy, p, id) {
  for (let k = 0; k < 3; k++) {
    const ph = (R.time * 3 + k / 3 + id * 0.13) % 1, a = (id * 7 + k * 2.1 + Math.floor(R.time * 3 + k / 3) * 1.7) % 6.283;
    const r = p * (0.3 + ph * 0.5), x = sx + Math.cos(a) * p * 0.5, y = sy - p * 0.4 + Math.sin(a) * p * 0.25;
    ctx.strokeStyle = `rgba(255,${200 - k * 40},80,${1 - ph})`; ctx.lineWidth = Math.max(1, p * 0.06);
    ctx.beginPath(); for (let j = 0; j < 4; j++) { const b = j * Math.PI / 2 + a; ctx.moveTo(x + Math.cos(b) * r * 0.2, y + Math.sin(b) * r * 0.2); ctx.lineTo(x + Math.cos(b) * r * 0.5, y + Math.sin(b) * r * 0.5); } ctx.stroke();
  }
}
// returns true if it drew the army (so the caller skips the old shield marker)
function drawArmyFigure(ctx, u, civ, v, sx, sy, z) {
  if (z < ARMY_DRAWN_Z) return false;
  const p = figP(z), moving = v.mv > 0.05 && u.state !== 'siege';
  const fr = moving ? Math.floor(v.ph) & 3 : 0;
  let f = v.f;
  if (u.state === 'siege' && u.target >= 0) { const tc = cityMap.get(u.target); if (tc) f = tc.x + 0.5 >= v.x ? 1 : -1; }
  const age = civ.horde ? 3 : milAge(civ);
  if (u.sea) {
    const s = shipSprite(shipClass(civ, true, u.id), civ.colorStr, Math.floor(R.time * 2 + u.id) & 3, p);
    const bob = Math.sin(R.time * 2 + u.id) * 0.03;
    drawWake(ctx, sx, sy, f, p, v.mv);
    uBlit(ctx, s, sx, sy, s.ax, s.ay, f, bob);
  } else {
    const n = armyFigures(u.soldiers);
    const s = formationSprite(age, civ.colorStr, n, fr, p, civ.horde, hasU(civ, 'siege'));
    if (civ.patronArms > G.year) { ctx.fillStyle = 'rgba(255,215,90,0.25)'; ctx.beginPath(); ctx.ellipse(sx, sy, s.w * 0.55, p * 0.45, 0, 0, 6.283); ctx.fill(); }
    // a toy base plate in the nation's colour keeps the army readable on busy ground and over towns
    ctx.fillStyle = civ.colorStr; ctx.globalAlpha = 0.38; ctx.beginPath(); ctx.ellipse(sx, sy + p * 0.12, s.w * 0.42, p * 0.32, 0, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = civ.horde ? '#ff3b2f' : 'rgba(20,16,12,0.7)'; ctx.lineWidth = civ.horde ? 2 : 1.2; ctx.stroke(); ctx.globalAlpha = 1;
    if (u.state === 'return') ctx.globalAlpha = 0.72;
    uBlit(ctx, s, sx, sy + p * 0.15, s.ax, s.ay, f);
    ctx.globalAlpha = 1;
    // Strategic forces fly helicopter gunships over the column
    if (age >= 7 && u.soldiers >= 400 && !civ.horde) { const hs = heliSprite(civ.colorStr, Math.floor(R.time * 12) & 3, p); const hy = sy - p * (1.9 + Math.sin(R.time * 1.7 + u.id) * 0.12); uBlit(ctx, hs, sx + f * p * 0.7, hy, hs.ax, hs.ay, f); }
  }
  if (u.engaged) drawClash(ctx, sx, sy, p, u.id);
  if (u.state === 'siege' && u.target >= 0 && age >= 2) drawSiegeFire(ctx, u, sx, sy - p * 0.3, z, age);
  return true;
}
function drawCivilian(ctx, u, civ, v, sx, sy, z) {
  if (z < ARMY_DRAWN_Z) return false;
  const p = Math.round(figP(z) * 0.85), moving = v.mv > 0.05, fr = moving ? Math.floor(v.ph) & 3 : 0;
  if (u.sea) {
    const s = shipSprite(shipClass(civ, false), civ.colorStr, Math.floor(R.time * 2 + u.id) & 3, Math.round(p * 0.8));
    drawWake(ctx, sx, sy, v.f, p * 0.8, v.mv); uBlit(ctx, s, sx, sy, s.ax, s.ay, v.f, Math.sin(R.time * 2 + u.id) * 0.03); return true;
  }
  if (u.type === 'caravan' || u.type === 'settler') {
    const cargo = u.good === 'food' ? '#9fd86a' : u.good === 'ore' ? '#9a9aa4' : '#e8c66a';
    const s = cartSprite(u.type, civ.colorStr, cargo, fr, p, civ.era || 0); uBlit(ctx, s, sx, sy + p * 0.2, s.ax, s.ay, v.f); return true;
  }
  if (u.type === 'migrant') { const s = walkersSprite(civ.colorStr, fr, p, u.reason === 'famine' || u.reason === 'war'); uBlit(ctx, s, sx, sy + p * 0.2, s.ax, s.ay, v.f); return true; }
  return false;
}

// helicopter gunship: body, tail boom, skids and a spinning rotor (4 frames)
function heliSprite(col, fr, p) {
  const w = 2.0 * p, h = 1.1 * p, ax = w / 2, ay = h * 0.6;
  const s = uSprite(`H|${col}|${fr}|${p}`, w, h, (x) => {
    const cx = ax, cy = ay; x.strokeStyle = 'rgba(15,12,10,0.85)'; x.lineWidth = 0.04 * p;
    x.fillStyle = 'rgba(20,24,16,0.18)'; x.beginPath(); x.ellipse(cx, cy + 0.42 * p, 0.45 * p, 0.06 * p, 0, 0, 6.283); x.fill();
    x.fillStyle = '#4f5a48'; x.beginPath(); x.moveTo(cx - 0.15 * p, cy - 0.02 * p); x.lineTo(cx - 0.85 * p, cy - 0.1 * p); x.lineTo(cx - 0.9 * p, cy - 0.26 * p); x.lineTo(cx - 0.8 * p, cy - 0.06 * p); x.lineTo(cx - 0.15 * p, cy + 0.06 * p); x.fill();
    x.beginPath(); x.ellipse(cx + 0.08 * p, cy, 0.34 * p, 0.17 * p, 0, 0, 6.283); x.fill(); x.stroke();
    x.fillStyle = '#9fc6d8'; x.beginPath(); x.ellipse(cx + 0.26 * p, cy - 0.04 * p, 0.12 * p, 0.08 * p, 0, 0, 6.283); x.fill();
    x.fillStyle = col; x.fillRect(cx - 0.12 * p, cy - 0.04 * p, 0.14 * p, 0.08 * p);
    x.strokeStyle = '#2a2e28'; x.lineWidth = 0.035 * p; x.beginPath(); x.moveTo(cx - 0.2 * p, cy + 0.26 * p); x.lineTo(cx + 0.35 * p, cy + 0.26 * p); x.moveTo(cx - 0.05 * p, cy + 0.12 * p); x.lineTo(cx - 0.08 * p, cy + 0.26 * p); x.moveTo(cx + 0.2 * p, cy + 0.12 * p); x.lineTo(cx + 0.22 * p, cy + 0.26 * p); x.stroke();
    x.beginPath(); x.moveTo(cx + 0.05 * p, cy - 0.17 * p); x.lineTo(cx + 0.05 * p, cy - 0.27 * p); x.stroke();
    const r = [0.95, 0.55, 0.2, 0.55][fr]; x.strokeStyle = 'rgba(40,40,40,0.75)'; x.lineWidth = 0.05 * p; x.beginPath(); x.moveTo(cx + 0.05 * p - r * p, cy - 0.28 * p); x.lineTo(cx + 0.05 * p + r * p, cy - 0.28 * p); x.stroke();
    x.strokeStyle = 'rgba(40,40,40,0.6)'; x.beginPath(); x.arc(cx - 0.88 * p, cy - 0.16 * p, 0.12 * p, 0, 6.283); x.stroke();
  });
  s.ax = ax; s.ay = ay; return s;
}

// Patch 4b.2 (lag): the faster drawing must look exactly like the slow way, and the old freezes must be gone.
// usage: node p4c.js
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (name, c, info) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);
  await p.evaluate(() => { closeModal(); newGame({ seed: 777, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; TW.sync = true; while (G.year < 250) simTick(); }); // checks 1-4 draw synchronously; 4c checks the workers

  // 1) incremental borders: after each stretch of history, the patched overlay equals a full rebuild, byte for byte
  const inc = await p.evaluate(() => {
    R.mode = 'political'; R._ovFull = true; buildOverlay(); const out = { steps: 0, bad: 0, wars: new Set(), ms: [] };
    for (let k = 0; k < 40; k++) {
      for (let m = 0; m < 6; m++) simTick();
      const t = performance.now(); buildOverlay(); out.ms.push(performance.now() - t);
      const A = new Uint8ClampedArray(R.ovBorderImg.data); R._ovFull = true; buildOverlay(); const B = R.ovBorderImg.data;
      for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) { out.bad++; }
      out.steps++; out.wars.add(OVB.wars.size);
    }
    out.ms.sort((a, b) => a - b); return { steps: out.steps, badBytes: out.bad, warStates: [...out.wars], p50: +out.ms[out.ms.length >> 1].toFixed(1), max: +out.ms[out.ms.length - 1].toFixed(1) };
  });
  ok('borders: each partial rebuild is identical to a full rebuild', inc.badBytes === 0 && inc.steps === 40, inc);

  // 2) cached map background: after panning (shifted picture + strips) and after play (repainted patches), it equals a fresh repaint
  const base = await p.evaluate(() => {
    const g = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const res = [];
    const big = G.cities.slice().sort((a, b) => b.pop - a.pop)[2];
    for (const [z, mode] of [[0, 'political'], [9, 'political'], [7, 'religion']]) {
      setMode(mode); if (z) { R.cam.x = big.x; R.cam.y = big.y; R.cam.z = z; } else fitCamera(); R.fly = null;
      for (let k = 0; k < 40; k++) drawWorld(0.016);
      for (let k = 0; k < 90; k++) { R.cam.x += 0.137 * Math.sin(k / 7); R.cam.y += 0.091 * Math.cos(k / 5); if (k % 3 === 0) simTick(); R.ovT = 0; drawWorld(0.016); }
      for (let k = 0; k < 6; k++) drawWorld(0.016); while (R._ovJob) drawWorld(0.016); drawWorld(0.016); drawWorld(0.016);
      const A = new Uint8ClampedArray(g(R.base)); R.baseKey = ''; drawWorld(0.016); const B = g(R.base);
      let bad = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 30) bad++;
      res.push({ z: z || 'world', mode, badPx: bad, of: A.length / 4 });
    }
    return res;
  });
  ok('map background: cached picture equals a fresh repaint after panning and play', base.every(r => r.badPx <= r.of * 0.0005), base);

  // 3) terrain repaints are queued and drawn a few ms a frame: a quake no longer stops the clock for 40-70 ms
  const q = await p.evaluate(() => {
    while (TERQ.size || TERQ_U.size) drainTerrainQ(1000);
    const ms = []; const cs = G.cities.slice(0, 12);
    for (let k = 0; k < 6; k++) { const c = cs[k * 2]; const t = performance.now(); Powers.quake(c.x + 2, c.y + 1, true); ms.push(performance.now() - t); }
    const queued = TERQ.size + TERQ_U.size; const d = []; let n = 0;
    while ((TERQ.size || TERQ_U.size) && n++ < 400) { const t = performance.now(); drainTerrainQ(3); d.push(performance.now() - t); }
    d.sort((a, b) => a - b);
    return { quakeMs: ms.map(v => +v.toFixed(1)), queued, drainFrames: d.length, drainMax: +d[d.length - 1].toFixed(1), left: TERQ.size + TERQ_U.size };
  });
  ok('natural quakes queue their repaint; the queue drains in small slices', Math.max(...q.quakeMs) < 30 && q.queued > 0 && q.left === 0 && q.drainMax < 20, q);

  // 4) the god's own brush is still drawn at once (urgent lane), not left in the queue
  const br = await p.evaluate(() => {
    const c = G.cities[5]; brushApply('desert', c.x + 3, c.y + 3, 3); const before = TERQ_U.size; let f = 0; while (TERQ_U.size && f < 10) { drawWorld(0.016); f++; } return { queuedUrgent: before, framesToShow: f, left: TERQ_U.size };
  });
  ok('the brush shows within 3 frames', br.queuedUrgent > 0 && br.left === 0 && br.framesToShow <= 3, br);

  // 4c) terrain workers: the very same pixels as the main thread (both detail levels), and a quake's queued repaint lands through them
  const wk = await p.evaluate(async () => {
    TW.sync = false; const okW = twInit() && TW.ok; if (!okW) return { okW };
    let bad = 0, regions = 0; const rnd = mulberry32(99);
    for (let k = 0; k < 24; k++) {
      const S = k % 2 ? M.S : HIRES_S, x0 = (rnd() * (M.W - 6)) | 0, y0 = (rnd() * (M.H - 6)) | 0, x1 = x0 + 3, y1 = y0 + 3, w = 4 * S;
      const main = new Uint8ClampedArray(w * 4 * S * 4); terrainPixels({ data: main, S, w, ox: x0 * S, oy: y0 * S }, x0, y0, x1, y1);
      const got = await new Promise(r => twJob(x0, y0, x1, y1, S, d => r(d), () => r(null)));
      if (!got || got.length !== main.length) { bad += main.length; continue; }
      for (let i = 0; i < main.length; i++) if (main[i] !== got[i]) bad++; regions++;
    }
    for (const c of G.cities.slice(20, 26)) Powers.quake(c.x, c.y, true);
    const queued = TERQ.size; let fr = 0;
    while ((TERQ.size || TQ_FLY.size) && fr++ < 600) { drainTerrainQ(3); await new Promise(r => setTimeout(r, 5)); }
    return { okW, workers: TW.ws.length, regions, badBytes: bad, queued, rounds: fr, left: TERQ.size + TQ_FLY.size };
  });
  ok('terrain workers: identical pixels to the main thread, and queued repaints land through them', wk.okW && wk.regions === 24 && wk.badBytes === 0 && wk.queued > 0 && wk.left === 0, wk);

  // 5) frame cost at world view, still and panning; and nothing slower than ~50 ms over a few seconds of speed 3
  const fr = await p.evaluate(async () => {
    fitCamera(); R.fly = null; setMode('political'); for (let k = 0; k < 60; k++) drawWorld(0.016);
    const flush = () => R.ctx.getImageData(0, 0, 1, 1);
    const T = (n, mv) => { flush(); const t = performance.now(); for (let k = 0; k < n; k++) { if (mv) R.cam.x += (k % 2 ? 0.3 : -0.3); drawWorld(0.016); flush(); } return +((performance.now() - t) / n).toFixed(1); };
    // speed 3 first: the timing below reads pixels back, which makes the browser move the canvas off the GPU (a one-off pause)
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ft = []; let last = performance.now(); let on = true; const f = t => { ft.push(t - last); last = t; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f);
    setSpeed(3); await new Promise(r => setTimeout(r, 4000)); setSpeed(0); on = false;
    const still = T(40), pan = T(40, true);
    ft.sort((a, b) => a - b); return { stillMs: still, panMs: pan, frames: ft.length, p50: +ft[ft.length >> 1].toFixed(1), p99: +ft[Math.floor(ft.length * 0.99)].toFixed(1), max: +ft[ft.length - 1].toFixed(1) };
  });
  ok('world view: still < 16 ms, panning < 20 ms a frame (software rendering)', fr.stillMs < 16 && fr.panMs < 20, fr);
  ok('speed 3 at world view: no frame over 120 ms', fr.max < 120, fr);

  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  console.log(`\n${pass}/${pass + fail} passed`); await b.close(); process.exit(fail ? 1 : 0);
})();

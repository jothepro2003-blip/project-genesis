// Visual + performance probe: screenshots at several zoom levels and frame times while panning.
// usage: node look.js <tag> [seed] [size]
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs');
const tag = process.argv[2] || 'now', seed = +(process.argv[3] || 4004), size = process.argv[4] || 'small';
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  const info = await p.evaluate(([seed, size]) => { closeModal(); newGame({ seed, size, type: 'continents', civs: 7, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 260) simTick(); R.ovDirty = true; buildOverlay(); UI.clouds = false;
    const cap = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; window._c = cap; return { year: G.year, cities: G.cities.length, W: M.W, H: M.H, cap: cap.name, pop: Math.round(cap.pop) }; }, [seed, size]);
  const res = {};
  for (const z of [2.5, 5, 9, 16, 30]) {
    await p.evaluate((z) => { const c = window._c; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = z; R.fly = null; clampCam(); }, z);
    await p.waitForTimeout(700);
    await p.screenshot({ path: path.join(__dirname, 'out', `look_${tag}_z${z}.png`) });
    if (z === 16 || z === 30) { const vp = p.viewportSize(); await p.screenshot({ path: path.join(__dirname, 'out', `look_${tag}_z${z}_crop.png`), clip: { x: 312 + 0 * vp.width, y: 250, width: 640, height: 420 } }); }
    // pan for ~1.5 s and record the frame cost the game measures itself
    const ms = await p.evaluate(async (z) => { const c = window._c; const t = []; for (let k = 0; k < 40; k++) { R.cam.x = c.x + 0.5 + Math.sin(k / 6) * 6 / Math.sqrt(z); R.cam.y = c.y + 0.5 + Math.cos(k / 7) * 4 / Math.sqrt(z); const t0 = performance.now(); drawWorld(0.016); t.push(performance.now() - t0); await new Promise(r => setTimeout(r, 5)); } t.sort((a, b) => a - b); return { med: +t[20].toFixed(1), p90: +t[36].toFixed(1) }; }, z);
    res['z' + z] = ms;
    if (z >= 16) res['z' + z + 'warm'] = await p.evaluate(async (z) => { const c = window._c; const t = []; for (let k = 0; k < 40; k++) { R.cam.x = c.x + 0.5 + Math.sin(k / 6) * 6 / Math.sqrt(z); R.cam.y = c.y + 0.5 + Math.cos(k / 7) * 4 / Math.sqrt(z); const t0 = performance.now(); drawWorld(0.016); t.push(performance.now() - t0); await new Promise(r => setTimeout(r, 5)); } t.sort((a, b) => a - b); return { med: +t[20].toFixed(1), p90: +t[36].toFixed(1) }; }, z);
  }
  console.log(JSON.stringify({ tag, info, ms: res, errs }));
  await b.close();
})();

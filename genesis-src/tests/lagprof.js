// Lag: frame-time distribution and long freezes (>50 ms) while paused / speed 1 / speed 3, at world and close zoom,
// plus how long a click takes to be handled. usage: node lagprof.js [size]
const { chromium } = require('playwright'); const path = require('path');
const size = process.argv[2] || 'medium', bustle = process.argv[3] || 'calm';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);
  await p.evaluate(([size, bustle]) => { closeModal(); if (typeof setBustle === 'function') setBustle(bustle); newGame({ seed: 777, size, type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 400) simTick();
    window._ft = []; let last = performance.now(); const f = t => { window._ft.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
    window._lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window._lt.push(e.duration); }).observe({ entryTypes: ['longtask'] }); } catch (e) { } }, [size, bustle]);
  const out = {};
  for (const [zn, z] of [['world', 0], ['z9', 9], ['z16', 16]]) for (const s of [0, 1, 3]) {
    await p.evaluate(([z, s]) => { if (z) { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[3]; R.cam.x = c.x; R.cam.y = c.y; R.cam.z = z; } else fitCamera(); R.fly = null; setSpeed(s); }, [z, s]);
    await p.waitForTimeout(1500); await p.evaluate(() => { window._ft = []; window._lt = []; });
    // a few clicks during the run: time from mousedown to the next painted frame
    const clicks = [];
    for (let k = 0; k < 4; k++) { await p.waitForTimeout(700); clicks.push(await p.evaluate(() => new Promise(res => { const t0 = performance.now(); clickMap(800, 450); requestAnimationFrame(() => res(Math.round(performance.now() - t0))); }))); }
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => { const a = window._ft.slice(1).sort((x, y) => x - y); const q = f => +a[Math.floor(a.length * f)].toFixed(1); return { fps: Math.round(1000 / (a.reduce((x, y) => x + y, 0) / a.length)), p50: q(0.5), p90: q(0.9), p99: q(0.99), max: +a[a.length - 1].toFixed(0), longTasks: window._lt.length, worstLong: Math.round(Math.max(0, ...window._lt)) }; });
    out[`${zn}/speed${s}`] = { ...r, clickToFrame: clicks };
  }
  for (const [k, v] of Object.entries(out)) console.log(k.padEnd(14), JSON.stringify(v));
  await b.close();
})();

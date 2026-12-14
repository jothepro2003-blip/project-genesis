// Where does the time go? Sim cost per month/year-end, render cost, real years per second at each speed, and a CPU profile.
// usage: node speedprof.js [size]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const size = process.argv[2] || 'medium';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);
  const st = await p.evaluate((size) => {
    closeModal(); newGame({ seed: 777, size, type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true;
    const t0 = performance.now(); while (G.year < 400) simTick(); const ff = performance.now() - t0;
    const mon = [], yr = []; for (let k = 0; k < 12 * 20; k++) { const a = performance.now(), y = G.month === 11; simTick(); (y ? yr : mon).push(performance.now() - a); }
    const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p90 = a => +a.slice().sort((x, y) => x - y)[Math.floor(a.length * 0.9)].toFixed(2);
    fitCamera(); for (let k = 0; k < 30; k++) drawWorld(0.016); const r0 = performance.now(); for (let k = 0; k < 30; k++) drawWorld(0.016); const draw = (performance.now() - r0) / 30;
    return { W: M.W, H: M.H, cities: G.cities.length, civs: G.civs.filter(c => c.alive).length, units: G.units.length, ff400ms: Math.round(ff), msPerYearFF: +(ff / 400).toFixed(1), month: avg(mon), monthP90: p90(mon), yearEnd: avg(yr), yearEndP90: p90(yr), drawWorldMs: +draw.toFixed(2) };
  }, size);
  console.log('SIM', JSON.stringify(st));
  // real loop: simulated years per second at each speed
  const real = {};
  for (const s of [1, 3, 4, 5]) {
    const y0 = await p.evaluate(s => { setSpeed(s); return G.year + G.month / 12; }, s); const t0 = Date.now();
    await p.waitForTimeout(6000);
    const y1 = await p.evaluate(() => G.year + G.month / 12); real['speed' + s] = { yrsPerSec: +((y1 - y0) / ((Date.now() - t0) / 1000)).toFixed(2), ...(await p.evaluate(s => ({ target: +(SPEEDS[s] / 12).toFixed(2), fps: Math.round(1000 / UI._ft), z: +R.cam.z.toFixed(1) }), s)) };
  }
  console.log('REAL', JSON.stringify(real));
  // CPU profile 8 s at speed 5
  const cdp = await p.context().newCDPSession(p); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  await p.waitForTimeout(8000);
  const { profile } = await cdp.send('Profiler.stop'); await p.evaluate(() => setSpeed(0));
  const self = {}, byId = new Map(profile.nodes.map(n => [n.id, n])); const dt = {};
  const counts = {}; for (const s of profile.samples) counts[s] = (counts[s] || 0) + 1;
  let tot = 0; for (const [id, c] of Object.entries(counts)) { const n = byId.get(+id); const k = n.callFrame.functionName || '(anon)'; self[k] = (self[k] || 0) + c; tot += c; }
  const top = Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${(v / tot * 100).toFixed(1)}% ${k}`);
  console.log('PROFILE self-time (speed 5):\n' + top.join('\n'));
  console.log('ERRS', errs.slice(0, 3)); await b.close();
})();

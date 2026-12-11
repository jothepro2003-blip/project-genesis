// Plays the game at speed for a while and reports where frame time goes (JS only: this browser has no GPU).
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL || ('file://' + path.resolve(__dirname, '../../' + (process.argv[2] || 'index.html')))); await p.waitForTimeout(process.env.URL ? 4000 : 1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; for (let k = 0; k < 12 * 150; k++) simTick(); const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; R.cam.x = c.x; R.cam.y = c.y; R.cam.z = 14; });
  await p.waitForTimeout(2000);
  await p.evaluate(() => { G3.perf = {}; setSpeed(+(window._spd || 3)); });
  await p.waitForTimeout(20000);
  const r = await p.evaluate(() => { setSpeed(0); const o = {}; for (const [k, q] of Object.entries(G3.perf)) o[k] = `n${q.n} avg${(q.sum / q.n).toFixed(1)} max${q.max.toFixed(0)} >8ms:${q.over8}`; return { year: G.year, perf: o, polT: G3.polT, polMaxBoxes: G3.perf.pol && G3.perf.pol.boxes, full: G3._fulls }; });
  console.log(JSON.stringify(r, null, 1)); console.log('errors', errs.slice(0, 3)); await b.close();
})();

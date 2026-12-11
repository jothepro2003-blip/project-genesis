const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../../index.html')); await p.waitForTimeout(1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; for (let k = 0; k < 12 * 200; k++) simTick(); document.querySelectorAll('.panel,#side,#chron,#legend,.toast').forEach(e => e.style.visibility = 'hidden'); });
  await p.waitForTimeout(1500);
  await p.keyboard.press('g'); await p.waitForTimeout(500);
  const out = process.argv[2] || '/home/user/shots3d/war';
  require('fs').mkdirSync(out, { recursive: true });
  const shots = { table: () => { fitCamera(); R.cam.z = minZoom(); G3.setView(0.5, 0.35); }, wide: () => { fitCamera(); G3.setView(0.2, 0.1); }, close: () => { const c = G.cities[0]; R.cam.x = 3; R.cam.y = M.H * 0.5; R.cam.z = 14; G3.setView(1.2, 0.35); } };
  for (const [n, f] of Object.entries(shots)) { await p.evaluate(`(${f})()`); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${n}.png` }); }
  const back = await p.evaluate(() => { G3.setWarRoom(false); return G3.war; });
  console.log('war off again:', back === false, 'errors', errs.slice(0, 4)); await b.close();
})();

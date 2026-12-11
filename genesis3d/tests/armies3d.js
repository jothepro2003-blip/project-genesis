// Needs the site served over http (python3 -m http.server 8765 in the repo root) so the models in assets/ load.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } }); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/GL Driver|Canvas2D/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(3000);
  await p.evaluate(() => { localStorage.removeItem('genesis.war3d'); closeModal(); newGame({ seed: 4242, size: 'small', type: 'continents', civs: 4, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); document.querySelectorAll('.panel,#side,#chron,#legend,.toast,#labels3d').forEach(e => e.style.visibility = 'hidden');
    let best = null; for (let y = 5; y < M.H - 5 && !best; y++) for (let x = 5; x < M.W - 8; x++) { let ok = true; for (let dy = 0; dy < 3 && ok; dy++) for (let dx = 0; dx < 5; dx++) { const i = (y + dy) * M.W + x + dx; if (isWater(i) || M.elev[i] > 0.6) { ok = false; break; } } if (ok) { best = [x, y]; break; } }
    G3._armyShow = [best[0] + 0.3, best[1] + 0.3]; R.cam.x = best[0] + 1.6; R.cam.y = best[1] + 1.0; R.cam.z = 150; G3.setView(0.5, -0.45); });
  await p.waitForTimeout(3000); await p.screenshot({ path: '/home/user/shots3d/armies.png' });
  console.log(errs, await p.evaluate(() => JSON.stringify(G3.assets.failed))); await b.close();
})();

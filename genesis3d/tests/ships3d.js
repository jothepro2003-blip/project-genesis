// Needs http (python3 -m http.server 8765 in the repo root) for the designer's models; from file:// it shows the built-in ships.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL || ('file://' + path.resolve(__dirname, '../../index.html'))); await p.waitForTimeout(process.env.URL ? 4000 : 1500);
  await p.evaluate(z => { window.__Z = z; }, process.env.Z || 56); await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'small', type: 'continents', civs: 4, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true;
    document.querySelectorAll('.panel,#side,#chron,#legend').forEach(e => e.style.visibility = 'hidden');
    let best = null; outer: for (let y = 10; y < M.H - 10; y++) for (let x = 10; x < M.W - 10; x++) { let ok = true; for (let dy = -3; dy <= 4 && ok; dy++) for (let dx = -2; dx <= 6 && ok; dx++) if (!isWater((y + dy) * M.W + x + dx)) ok = false; if (ok) { best = [x, y]; break outer; } }
    G3._showcase = [best[0] + 0.5, best[1] + 0.5]; R.cam.x = best[0] + 2; R.cam.y = best[1] + 1.2; R.cam.z = +(window.__Z || 56); G3.setView(0.7, 0.3); });
  await p.waitForTimeout(3000); await p.screenshot({ clip: process.env.CLIP ? JSON.parse(process.env.CLIP) : undefined, path: process.argv[2] || '/home/user/shots3d/ships.png' }); console.log(errs, await p.evaluate(() => JSON.stringify(G3.assets))); await b.close();
})();

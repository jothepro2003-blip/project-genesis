const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + path.resolve(__dirname, '../../Genesis3D.html')); await p.waitForTimeout(1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'small', type: 'continents', civs: 6, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; for (let k = 0; k < 12 * 120; k++) simTick(); document.querySelectorAll('.panel,#side,#chron,#legend').forEach(e => e.style.visibility = 'hidden'); });
  await p.waitForTimeout(1500);
  for (const [n, z] of [['car_close', 70], ['car_mid', 22], ['car_far', 8]]) {
    await p.evaluate(z => { const cs = G.units.filter(u => !u.dead && u.type !== 'army'); let best = null, bn = -1; for (const u of cs) { const n = cs.filter(v => Math.abs(v.x - u.x) < 5 && Math.abs(v.y - u.y) < 3).length; if (n > bn) { bn = n; best = u; } } R.cam.x = best.x + 0.5; R.cam.y = best.y + 0.5; R.cam.z = z; G3.setView(0.5, 0.1); }, z);
    await p.waitForTimeout(2000); await p.screenshot({ path: '/home/user/shots3d/r2/' + n + '.png' });
    console.log(n, await p.evaluate(() => G3.zoomT));
  }
  console.log(errs); await b.close();
})();

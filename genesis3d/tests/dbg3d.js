const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../../Genesis3D.html')); await p.waitForTimeout(1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'small', type: 'continents', civs: 6, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; for (let k = 0; k < 12 * 60; k++) simTick(); });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; c.b.walls = 4; c.towers = 2; c.b.barracks = 3; c.fortY = G.year + 20; c.nwall = 1; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 40; G3.setView(0.3, 0.1); select('city', c.id); });
  await p.waitForTimeout(2500); await p.screenshot({ path: '/home/user/shots3d/r2/dbg.png' });
  console.log(JSON.stringify(await p.evaluate(() => G3.dbg())), errs.slice(0, 6).map(s => s.slice(0, 400)));
  await b.close();
})();

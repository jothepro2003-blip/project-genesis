const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await p.goto('file://' + path.resolve(__dirname, '../../Genesis3D.html')); await p.waitForTimeout(1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); for (let k = 0; k < 12 * 400; k++) simTick(); });
  await p.waitForTimeout(2000);
  for (let i = 0; i < 3; i++) console.log(JSON.stringify(await p.evaluate(() => G3.prof())));
  await b.close();
})();

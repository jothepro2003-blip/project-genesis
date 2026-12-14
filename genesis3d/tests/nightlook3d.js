// Screenshots for the look of borders, town lights and the far islands, by day and at night.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 750 } }); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL || 'http://localhost:8765/index.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { localStorage.removeItem('genesis.war3d'); closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); for (let i = 0; i < 600; i++) simTick(); setSpeed(0); document.querySelectorAll('.panel,#side,#chron,#legend,.toast').forEach(e => e.style.visibility = 'hidden'); G3.setWarRoom(false); });
  const out = process.argv[2] || '/home/user/shots3d/nl'; const info = {};
  const shots = [['day_mid', 0.3, () => { fitCamera(); R.cam.z = 9; G3.setView(0.4, 0); }], ['night_mid', 0.82, () => { fitCamera(); R.cam.z = 9; G3.setView(0.4, 0); }],
    ['night_far', 0.82, () => { fitCamera(); G3.setView(0, 0); }], ['day_far', 0.3, () => { fitCamera(); G3.setView(0, 0); }],
    ['isles', 0.3, () => { fitCamera(); R.cam.z = 5; R.cam.x = 8; R.cam.y = 10; G3.setView(-2.3, 0.75); }], ['isles_dusk', 0.66, () => { fitCamera(); R.cam.z = 5; R.cam.x = 8; R.cam.y = 10; G3.setView(-2.3, 0.75); }]];
  for (const [n, t, f] of shots) { await p.evaluate(t => G3.timeOfDay(t), t); await p.evaluate(`(${f})()`); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}_${n}.png` }); }
  info.far = await p.evaluate(() => G3._far);
  console.log(JSON.stringify(info), errs); await b.close();
})();

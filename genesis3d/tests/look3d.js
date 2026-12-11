// Screenshots of the 3D look test at several camera positions.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../../Genesis3D.html')); await p.waitForTimeout(1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; for (let k = 0; k < 12 * 260; k++) simTick(); }).catch(e => errs.push('setup ' + e));
  await p.waitForTimeout(3000);
  const out = process.argv[2] || '/home/user/shots3d';
  const views = [['1_world', () => { fitCamera(); G3.setView(0, 0); }], ['2_region', () => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; R.cam.x = c.x + 0.5; R.cam.y = c.y + 3; R.cam.z = 9; G3.setView(0.5, 0.05); }], ['3_city', () => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 30; G3.setView(-0.6, 0.15); }], ['4_army', () => { const u = G.units.filter(u => u.type === 'army' && !u.dead).sort((a, b) => b.soldiers - a.soldiers)[0]; if (u) { R.cam.x = u.x + 0.5; R.cam.y = u.y + 0.5; R.cam.z = 40; G3.setView(1.2, 0.2); } }]];
  for (const [n, f] of views) {
    await p.evaluate(`(${f})()`); await p.waitForTimeout(2500);
    const t0 = Date.now(); await p.screenshot({ path: `${out}/${n}.png` });
    console.log(n, JSON.stringify(await p.evaluate(() => G3.stats())));
  }
  const ms = await p.evaluate(async () => { try { drawWorld(0.016); } catch (e) { return 'ERR ' + e.stack.split('\n').slice(0,4).join(' | '); } const t = []; for (let k = 0; k < 10; k++) { const a = performance.now(); drawWorld(0.016); t.push(performance.now() - a); } return t.map(x => x.toFixed(0)).join(' '); });
  console.log('draw ms (software GL):', ms);
  console.log('errors', errs.slice(0, 5).map(s => s.slice(0, 300)));
  await b.close();
})();

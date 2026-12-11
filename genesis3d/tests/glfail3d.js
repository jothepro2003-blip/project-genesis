const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const res = []; const ok = (n, c, d) => res.push(`${c ? 'PASS' : 'FAIL'} | ${n} | ${JSON.stringify(d || {})}`);
  // 1) a browser with 3D switched off: the game runs in 2D and says why
  let b = await chromium.launch({ args: ['--disable-webgl', '--disable-webgl2'] });
  let p = await b.newPage({ viewport: { width: 1400, height: 850 } }); let errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + path.resolve(__dirname, '../../index.html')); await p.waitForTimeout(2500);
  const r1 = await p.evaluate(() => { closeModal(); newGame({ seed: 7, size: 'small', type: 'continents', civs: 4, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); return { banner: !!document.getElementById('glfail'), on: G3.on }; });
  await p.waitForTimeout(1500); await p.screenshot({ path: '/home/user/shots3d/glfail.png' });
  ok('no 3D: a clear message shows and the 2D game runs', r1.banner && !r1.on && errs.length === 0, { r1, errs: errs.slice(0, 2) });
  await b.close();
  // 2) the graphics context is lost mid-game: drawing pauses, then comes back lighter
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  p = await b.newPage({ viewport: { width: 1400, height: 850 } }); errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + path.resolve(__dirname, '../../index.html')); await p.waitForTimeout(1500);
  await p.evaluate(() => { localStorage.removeItem('genesis.glLost'); closeModal(); newGame({ seed: 7, size: 'small', type: 'continents', civs: 4, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(1); });
  await p.waitForTimeout(2000);
  await p.evaluate(() => { window._lc = document.getElementById('gl3d').getContext('webgl2').getExtension('WEBGL_lose_context'); _lc.loseContext(); });
  await p.waitForTimeout(800);
  const lost = await p.evaluate(() => G3.lost);
  await p.evaluate(() => _lc.restoreContext()); await p.waitForTimeout(3000);
  const after = await p.evaluate(() => ({ lost: G3.lost, q: G3.quality, mark: localStorage.getItem('genesis.glLost') }));
  await p.screenshot({ path: '/home/user/shots3d/glrestored.png' });
  ok('context lost: pauses, then recovers at lighter quality', lost === true && after.lost === false && after.q >= 2 && errs.length === 0, { lost, after, errs: errs.slice(0, 2) });
  await p.evaluate(() => localStorage.removeItem('genesis.glLost'));
  console.log(res.join('\n')); await b.close();
})();

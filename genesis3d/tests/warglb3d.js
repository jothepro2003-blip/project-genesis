// The designer's War Room. Needs http (python3 -m http.server 8765 in the repo root).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } }); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/GL Driver|Canvas2D/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(process.env.URL || 'http://localhost:8765/index.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { localStorage.removeItem('genesis.war3d'); closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); document.querySelectorAll('.panel,#side,#chron,#legend,.toast').forEach(e => e.style.visibility = 'hidden'); G3.setWarRoom(true); });
  for (let i = 0; i < 30; i++) { if (await p.evaluate(() => G3.warRoomGLB())) break; await p.waitForTimeout(1000); }
  const info = await p.evaluate(() => ({ glb: !!(window.G3 && G3.warRoomGLB && G3.warRoomGLB()), failed: G3.assets.failed }));
  const out = process.argv[2] || '/home/user/shots3d/wr';
  for (const [n, f] of [['table', () => { fitCamera(); R.cam.z = minZoom(); G3.setView(0.5, 0.35); }], ['low', () => { fitCamera(); R.cam.z = minZoom(); G3.setView(2.2, 0.75); }], ['map', () => { fitCamera(); G3.setView(0.2, 0.2); }], ['wide', () => { fitCamera(); R.cam.z = minZoom(); G3.setView(0, 0.95); }]]) {
    await p.evaluate(`(${f})()`); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}_${n}.png` });
  }
  console.log(JSON.stringify(info), errs); await b.close();
})();

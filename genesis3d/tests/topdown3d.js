// Looking straight down, zoomed all the way out, in the War Room and on the open map: the map must show, not a wall of brown.
// Needs http (python3 -m http.server 8765 in the repo root) for the War Room models.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 750 } }); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL || 'http://localhost:8765/index.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { localStorage.removeItem('genesis.war3d'); closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); document.querySelectorAll('.panel,#side,#chron,#legend,.toast').forEach(e => e.style.visibility = 'hidden'); });
  const out = process.argv[2] || '/home/user/shots3d/top'; const res = {};
  for (const war of [true, false]) {
    await p.evaluate(w => G3.setWarRoom(w), war);
    if (war) for (let i = 0; i < 30; i++) { if (await p.evaluate(() => G3.warRoomGLB())) break; await p.waitForTimeout(1000); }
    for (const [n, t] of [['top', -2], ['tilt', 0]]) {
      await p.evaluate(t => { fitCamera(); R.cam.z = minZoom(); G3.setView(0, t); }, t); await p.waitForTimeout(2500);
      const f = `${out}_${war ? 'war' : 'map'}_${n}.png`; await p.screenshot({ path: f });
      // share of the screen showing the map (blue sea or green/sand land) rather than brown wood or stone
      const png = (await p.screenshot()).toString('base64');
      res[(war ? 'war_' : 'map_') + n] = await p.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const g = document.createElement('canvas'); g.width = 120; g.height = 75; const x = g.getContext('2d'); x.drawImage(im, 0, 0, 120, 75); const d = x.getImageData(0, 0, 120, 75).data; let m = 0; for (let i = 0; i < d.length; i += 4) { const r = d[i], gg = d[i + 1], bb = d[i + 2]; if (bb > r + 10 || gg > r + 5) m++; } return +(m / (d.length / 4)).toFixed(2); }, png);
    }
  }
  const ok = res.war_top > 0.05 && res.war_tilt > 0.05 && res.map_top > 0.3; // before the fix the War Room showed only the roof (0)
  console.log(ok ? 'PASS' : 'FAIL', '| top-down, zoomed out, the map shows |', JSON.stringify(res), errs); await b.close();
})();

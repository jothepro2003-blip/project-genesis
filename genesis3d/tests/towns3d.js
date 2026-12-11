// Towns built from the designer's models (needs http: python3 -m http.server 8765 in the repo root).
// usage: node towns3d.js [outPrefix]
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1300, height: 820 } }); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/GL Driver|Canvas2D/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(process.env.URL || 'http://localhost:8765/index.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { localStorage.setItem('genesis.gfx', 'high'); localStorage.removeItem('genesis.war3d'); });
  await p.reload(); await p.waitForTimeout(2500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 77, size: 'medium', type: 'continents', civs: 10, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 300) simTick(); document.querySelectorAll('.panel,#side,#chron,#legend,.toast').forEach(e => e.style.visibility = 'hidden'); });
  for (let i = 0; i < 40; i++) { if (await p.evaluate(() => G3.townModels())) break; await p.waitForTimeout(1000); }
  const info = await p.evaluate(() => ({ models: G3.townModels(), failed: G3.assets.failed.filter(n => /house|bld|wall|tower/.test(n)), eras: [...new Set(G.civs.filter(c => c.alive).map(c => c.era))] }));
  const out = process.argv[2] || '/home/user/shots3d/town';
  // one city per age band: the biggest of each
  const picks = await p.evaluate(() => { const by = {}; for (const c of G.cities) { const e = G.civs[c.civ].era; if (!by[e] || c.pop > by[e].pop) by[e] = c; } return Object.entries(by).map(([e, c]) => [+e, c.x, c.y, c.name, Math.round(c.pop), G.civs[c.civ].capital === c.id]); });
  for (const [e, x, y, name] of picks) {
    await p.evaluate(([x, y, z]) => { R.cam.x = x + 0.5; R.cam.y = y + 0.5; R.cam.z = z; G3.setView(0.7, 0.85); }, [x, y, +(process.env.Z || 70)]); await p.waitForTimeout(2500);
    await p.screenshot({ path: `${out}_era${e}.png` });
  }
  console.log(JSON.stringify(info), JSON.stringify(picks), errs); await b.close();
})();

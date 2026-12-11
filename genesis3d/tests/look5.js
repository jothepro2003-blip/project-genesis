const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: +(process.env.DSF || 1) });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../../index.html')); await p.waitForTimeout(1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; G.month = 4; for (let k = 0; k < 12 * 200; k++) simTick(); document.querySelectorAll('.panel,#side,#chron,#legend').forEach(e => e.style.visibility = 'hidden'); });
  await p.waitForTimeout(2500);
  const out = process.argv[2] || '/home/user/shots3d/r3'; require('fs').mkdirSync(out, { recursive: true });
  const views = {
    forest: () => { let best = 0, bv = -1; for (let i = 0; i < M.N; i++) { if (M.biome[i] !== B.FOREST) continue; const x = i % M.W, y = (i / M.W) | 0; let n = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const j = (y + dy) * M.W + x + dx; if (j >= 0 && j < M.N && M.biome[j] === B.FOREST) n++; } if (n > bv) { bv = n; best = i; } } R.cam.x = best % M.W + 0.5; R.cam.y = ((best / M.W) | 0) + 2.5; R.cam.z = 50; G3.setView(0.4, 0.3); },
    mid: () => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[2]; R.cam.x = c.x + 2; R.cam.y = c.y + 2; R.cam.z = 22; G3.setView(0.3, 0.15); },
    grass: () => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[3]; R.cam.x = c.x + 3.5; R.cam.y = c.y + 2.5; R.cam.z = 56; G3.setView(0.6, 0.25); },
    world: () => { fitCamera(); R.cam.z *= 0.75; G3.setView(0, 0); },
    region: () => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[1]; R.cam.x = c.x; R.cam.y = c.y + 2; R.cam.z = 14; G3.setView(0.4, 0.05); },
    slope: () => { let best = null, bv = -1; for (const c of G.cities) { let lo = 1e9, hi = -1e9; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = c.x + dx, y = c.y + dy; if (x < 0 || y < 0 || x >= M.W || y >= M.H) continue; const e = M.elev[y * M.W + x]; lo = Math.min(lo, e); hi = Math.max(hi, e); } if (hi - lo > bv && c.pop > 1500) { bv = hi - lo; best = c; } } window._slope = best.name; R.cam.x = best.x + 0.5; R.cam.y = best.y + 0.5; R.cam.z = 60; G3.setView(0.8, 0.2); },
    road: () => { const cs = G.units.filter(u => !u.dead && u.type !== 'army'); let best = null, bn = -1; for (const u of cs) { const n = cs.filter(v => Math.abs(v.x - u.x) < 5 && Math.abs(v.y - u.y) < 3).length; if (n > bn) { bn = n; best = u; } } R.cam.x = best.x + 0.5; R.cam.y = best.y + 0.5; R.cam.z = 40; G3.setView(0.5, 0.12); },
  };
  for (const [n, f] of Object.entries(views).filter(([n]) => !process.env.ONLY || process.env.ONLY.split(",").includes(n))) { await p.evaluate(`(${f})()`); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${n}.png` }); }
  console.log('slope town', await p.evaluate(() => window._slope), 'errors', errs.slice(0, 4));
  await b.close();
})();

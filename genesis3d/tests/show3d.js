// Showcase shots for round 2: the same town through the ages and defence ranks, selection, caravans, map modes.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../../Genesis3D.html')); await p.waitForTimeout(1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; for (let k = 0; k < 12 * 260; k++) simTick(); }).catch(e => errs.push('setup ' + e));
  await p.waitForTimeout(2500);
  const out = process.argv[2] || '/home/user/shots3d/r2'; require('fs').mkdirSync(out, { recursive: true });
  const shot = async (n, clip) => { await p.waitForTimeout(2200); await p.screenshot({ path: `${out}/${n}.png`, clip }); };
  const mid = { x: 400, y: 150, width: 900, height: 560 };
  // a big town to dress up
  await p.evaluate(() => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[2]; window._c = c; window._era0 = G.civs[c.civ].era; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 34; G3.setView(-0.5, 0.12); document.querySelectorAll('.panel,#side,#chron').forEach(e => e.style.visibility = 'hidden'); });
  const setTier = t => p.evaluate(t => { const c = window._c; c.b.walls = t >= 1 ? (t >= 3 ? 4 : 1) : 0; c.towers = t >= 4 ? Math.min(2, t - 3) : 0; c.b.barracks = t >= 6 ? 3 : 0; c.fortY = t >= 7 ? G.year + 20 : 0; c.nwall = t >= 4 ? 0 : 0; if (t === 7) c.nwall = 1; return defTier(c); }, t);
  for (const era of [0, 3, 5, 7]) { await p.evaluate(e => { G.civs[window._c.civ].era = e; }, era); console.log('age', era, 'tier', await setTier(0)); await shot('age' + era, mid); }
  await p.evaluate(() => { G.civs[window._c.civ].era = 4; });
  for (const t of [1, 3, 5, 7]) { console.log('tier', t, '->', await setTier(t)); await shot('tier' + t, mid); }
  await p.evaluate(() => { G.civs[window._c.civ].era = 6; }); await setTier(7); await shot('tier7_era6', mid);
  await p.evaluate(() => { G.civs[window._c.civ].era = window._era0; });
  // selection: a town, then its nation
  await p.evaluate(() => { const c = window._c; select('city', c.id); R.cam.z = 12; G3.setView(0, 0.05); }); await shot('sel_city');
  await p.evaluate(() => { select('civ', window._c.civ); R.cam.z = 7; }); await shot('sel_civ');
  await p.evaluate(() => select(null));
  // caravans: centre on the busiest stretch of road
  await p.evaluate(() => { const cs = G.units.filter(u => !u.dead && u.type !== 'army'); let best = null, bn = -1; for (const u of cs) { const n = cs.filter(v => Math.abs(v.x - u.x) < 6 && Math.abs(v.y - u.y) < 4).length; if (n > bn) { bn = n; best = u; } } window._busy = bn; if (best) { R.cam.x = best.x + 0.5; R.cam.y = best.y + 0.5; R.cam.z = 26; G3.setView(0.4, 0.15); } });
  await shot('caravans');
  console.log('travellers', JSON.stringify(await p.evaluate(() => ({ busy: window._busy, types: G.units.reduce((m, u) => (u.dead || (m[u.type] = (m[u.type] || 0) + 1), m), {}), st: G3.stats() }))));
  // every map mode at a regional view
  await p.evaluate(() => { const c = window._c; R.cam.x = c.x + 0.5; R.cam.y = c.y + 2; R.cam.z = 6; G3.setView(0, 0); });
  for (const m of ['political', 'terrain', 'religion', 'gods', 'economy', 'food', 'stability', 'diplomacy']) { await p.evaluate(m => { if (m === 'diplomacy') select('civ', window._c.civ); setMode(m); }, m); await p.waitForTimeout(1500); await shot('mode_' + m); }
  console.log('errors', errs.slice(0, 5).map(s => s.slice(0, 300)));
  await b.close();
})();

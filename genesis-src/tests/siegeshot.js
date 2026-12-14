// Screenshot: a besieging army (with siege guns firing) next to a town, plus a fleet at sea. Staged in a sandbox world.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  const r = await p.evaluate(() => {
    closeModal(); newGame({ seed: 4004, size: 'small', type: 'continents', civs: 7, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 200) simTick();
    UI.clouds = false; document.querySelectorAll('#chronicle,#legend,.toast').forEach(e => e.style.display = 'none');
    // pick a coastal town and a neighbour of another nation
    const tgt = G.cities.filter(c => c.coastal || c.harbor || (c.b && c.b.harbor)).sort((a, b) => b.pop - a.pop)[0] || G.cities[0];
    const att = G.cities.filter(c => c.civ !== tgt.civ).sort((a, b) => Math.hypot(a.x - tgt.x, a.y - tgt.y) - Math.hypot(b.x - tgt.x, b.y - tgt.y))[0];
    const civ = G.civs[att.civ]; civ.era = 5; Object.assign(civ.mods.unlock, { siege: true, cannon: true });
    const a = makeArmy(att.civ, att, 9000, 1.1); a.x = a.ox = tgt.x - 3.2; a.y = a.oy = tgt.y + 0.6; a.target = tgt.id; a.state = 'siege'; a.path = []; a.pi = 0;
    a.t = idx(Math.round(a.x), Math.round(a.y));
    // a ship nearby on water
    let sea = -1; for (let d = 4; d < 14 && sea < 0; d++) for (let dy = -d; dy <= d && sea < 0; dy++) for (let dx = -d; dx <= d; dx++) { const x = tgt.x + dx, y = tgt.y + dy; if (x < 0 || y < 0 || x >= M.W || y >= M.H) continue; if (isWater(idx(x, y))) { sea = idx(x, y); break; } }
    if (sea >= 0) { const s = makeArmy(att.civ, att, 3000, 1); s.x = s.ox = sea % M.W; s.y = s.oy = (sea / M.W) | 0; s.t = sea; s.sea = true; s.state = 'move'; s.path = []; s.pi = 0; s.target = -1; s.ox -= 0.3; }
    G.units = G.units.filter(u => u.type !== 'army' || u === a || u.sea);
    R.cam.x = tgt.x - 0.6; R.cam.y = tgt.y + 0.2; R.cam.z = 22; R.fly = null; clampCam();
    return { tgt: tgt.name, sea };
  });
  for (let k = 0; k < 150; k++) await p.evaluate(k => { R.time += 0.016; drawWorld(0.016); }, k);
  await p.evaluate(() => {
    window.requestAnimationFrame = () => 0; const a = G.units.find(u => u.state === 'siege'), tc = cityMap.get(a.target);
    R.cam.x = tc.x - 1.8; R.cam.y = tc.y + 0.4; R.cam.z = 26; R.fly = null; clampCam();
    for (let k = 0; k < 160; k++) drawWorld(0.016);
    const per = 1.7; R.time = Math.ceil(R.time / per) * per - a.id * 0.37 % per + per * 0.3; // mid-flight
    while (((R.time + a.id * 0.37) % per) / per > 0.4 || ((R.time + a.id * 0.37) % per) / per < 0.25) R.time += 0.01;
    drawWorld(0.0); });
  await p.screenshot({ path: require('path').join(__dirname, 'out', 'r4b_siege.png'), clip: { x: 300, y: 150, width: 1000, height: 620 } });
  console.log(JSON.stringify({ errs, r })); await b.close();
})();

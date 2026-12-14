// Close-ups of drawn cities: one shot per age style and size, for checking the city art.
// usage: node cityart.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4004, size: 'small', type: 'continents', civs: 7, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 200) simTick(); R.ovDirty = true; buildOverlay(); UI.clouds = false; document.querySelectorAll('#chron,#legend,.toast').forEach(e => e.style.display = 'none'); });
  const cases = [[0, 1, 0], [1, 3, 1], [3, 4, 2], [5, 5, 3], [6, 6, 3], [8, 7, 3]]; // era, size class, walls
  for (const [era, sc, walls] of cases) {
    await p.evaluate(([era, sc, walls]) => {
      const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0], civ = civOf(c);
      civ.era = era; c.sc = sc; c.pop = SIZE_T[sc] * 1.3; c.b.walls = walls; c.b.barracks = 2; c.b.temple = 1;
      R._cityLast.clear(); for (const k of [...SPR.keys()]) if (k.startsWith('city|') || k.startsWith('camp|')) SPR.delete(k);
      R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.3; R.cam.z = 34; R.fly = null; clampCam(); R.sel = era === 5 ? null : { type: 'city', id: c.id };
    }, [era, sc, walls]);
    for (let k = 0; k < 40; k++) await p.evaluate(() => drawWorld(0.016));
    await p.screenshot({ path: path.join(__dirname, 'out', `city_e${era}_s${sc}.png`), clip: { x: 392, y: 230, width: 480, height: 360 } });
  }
  console.log(JSON.stringify({ errs })); await b.close();
})();

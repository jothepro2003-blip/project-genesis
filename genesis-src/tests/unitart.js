// Gallery of the Round 4b unit art (armies by military age, ships, convoys) + an in-game close-up of a real army.
// usage: node unitart.js
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4004, size: 'small', type: 'continents', civs: 7, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 120) simTick(); });
  await p.evaluate(() => {
    const cv = document.createElement('canvas'); cv.id = 'gal'; cv.width = 1500; cv.height = 860; cv.style = 'position:fixed;left:0;top:0;z-index:999;background:#7fae5c';
    document.body.appendChild(cv); const x = cv.getContext('2d');
    x.fillStyle = '#5fa0c8'; x.fillRect(0, 560, 1500, 300);
    const cols = ['rgb(200,60,50)', 'rgb(60,110,200)', 'rgb(230,190,60)'];
    x.font = '600 13px sans-serif'; x.fillStyle = '#123';
    MIL_AGES.forEach((a, i) => { const s = formationSprite(i, cols[i % 3], 7, 1, 26, false, i >= 2); const cx = 100 + (i % 4) * 360, cy = 150 + Math.floor(i / 4) * 200; x.drawImage(s.c, cx - s.ax, cy - s.ay, s.w, s.h); x.fillStyle = '#123'; x.fillText(a.n, cx - 40, cy + 30); });
    const hs = formationSprite(3, 'rgb(150,90,50)', 6, 2, 26, true, false); x.drawImage(hs.c, 1240 - hs.ax, 500 - hs.ay, hs.w, hs.h); x.fillText('Horde', 1200, 530);
    ['galley', 'trireme', 'cog', 'galleon', 'ironclad', 'steamer', 'destroyer', 'freighter'].forEach((k, i) => { const s = shipSprite(k, cols[i % 3], 1, 34); const cx = 90 + i * 180, cy = 700; x.drawImage(s.c, cx - s.ax, cy - s.ay, s.w, s.h); x.fillStyle = '#fff'; x.fillText(k, cx - 25, cy + 40); });
    [['caravan', 2], ['settler', 2], ['caravan', 7], ['settler', 7]].forEach(([k, e], i) => { const s = cartSprite(k, cols[i % 3], '#9fd86a', 1, 30, e); const cx = 100 + i * 220, cy = 520; x.drawImage(s.c, cx - s.ax, cy - s.ay, s.w, s.h); });
    const w = walkersSprite('rgb(1,2,3)', 1, 30, false); x.drawImage(w.c, 980 - w.ax, 520 - w.ay, w.w, w.h);
  });
  await p.screenshot({ path: path.join(__dirname, 'out', 'unit_gallery.png'), clip: { x: 0, y: 0, width: 1500, height: 860 } });
  await p.evaluate(() => document.getElementById('gal').remove());
  // a real army in the world, close up, with smooth movement over a few frames
  const info = await p.evaluate(() => {
    let a = G.units.find(u => u.type === 'army' && !u.dead && !u.sea);
    if (!a) { const c = G.cities.slice().sort((x, y) => y.pop - x.pop)[0]; a = makeArmy(c.civ, c, 4000, 1.1); }
    a.soldiers = 6000; R.cam.x = a.x + 0.5; R.cam.y = a.y + 0.2; R.cam.z = 26; R.fly = null; clampCam(); UI.clouds = false;
    document.querySelectorAll('#chronicle,#legend,.toast').forEach(e => e.style.display = 'none');
    return { id: a.id, civ: a.civ, age: milAge(G.civs[a.civ]) };
  });
  for (let k = 0; k < 30; k++) await p.evaluate(() => drawWorld(0.016));
  await p.screenshot({ path: path.join(__dirname, 'out', 'unit_ingame.png'), clip: { x: 500, y: 250, width: 600, height: 400 } });
  console.log(JSON.stringify({ errs, info }));
  await b.close();
})();

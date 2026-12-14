// Graphics setting: Low turns off shadows, ground/ship texture and grass; it is remembered; High restores.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: require('./env').args }); const p = await b.newPage({ viewport: { width: 1200, height: 800 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/GL Driver|Canvas2D/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '../../index.html')).href); await p.waitForTimeout(2500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 7, size: 'small', type: 'continents', civs: 4, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); });
  await p.waitForTimeout(2000);
  const st = () => p.evaluate(() => ({ gfx: G3.gfx, q: G3.quality, label: document.querySelector('[data-gfx]').textContent }));
  const out = [await st()];
  await p.click('[data-gfx]'); await p.waitForTimeout(800); out.push(await st());
  await p.reload(); await p.waitForTimeout(2500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 7, size: 'small', type: 'continents', civs: 4, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); });
  await p.waitForTimeout(2000); out.push(await st());
  await p.screenshot({ path: require('./env').shots() + '/gfx_low.png' });
  await p.click('[data-gfx]'); await p.waitForTimeout(800); out.push(await st());
  await p.click('[data-gfx]'); await p.waitForTimeout(1500); out.push(await p.evaluate(() => ({ gfx: G3.gfx, q: G3.quality, pr: G3._pr && G3._pr() })));
  await p.evaluate(() => { R.cam.z = 18; }); await p.waitForTimeout(1500);
  console.log(JSON.stringify(out));
  const ok = out[0].gfx === 'auto' && out[1].gfx === 'low' && out[1].q >= 4 && out[2].gfx === 'low' && out[2].q >= 4 && out[3].gfx === 'high' && out[3].q <= 1 && out[4].gfx === 'ultra' && out[4].q === -1;
  console.log(ok ? 'PASS' : 'FAIL', 'errors', errs); await b.close();
})();

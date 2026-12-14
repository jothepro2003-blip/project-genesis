require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); 
  await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  await p.screenshot({ path: 'g_new.png' });
  await p.evaluate(() => { closeModal(); newGame({ seed: 4040, size: 'small', type: 'continents', civs: 7, rival: 'wrathful' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); for (let i = 0; i < 12 * 150; i++) simTick(); G.gods.belief = 240; UI.tab = 'god'; renderPanel(true); setMode('gods'); });
  await p.waitForTimeout(600); await p.screenshot({ path: 'g_panel.png' });
  // force a prayer
  const pr = await p.evaluate(() => { const c = alive().filter(c => !c.horde && citiesOf(c.id).length)[0]; addDev(c, 0, 40); let pp = null; for (let i = 0; i < 30 && !pp; i++) pp = makePrayer(c); if (pp) { G.gods.prayer = pp; showPrayer(); } setSpeed(2); return pp && pp.k; });
  await p.waitForTimeout(1500); await p.screenshot({ path: 'g_prayer.png' });
  // measure slowdown: months advanced in 2s with prayer open
  const m0 = await p.evaluate(() => G.tick); await p.waitForTimeout(2000); const m1 = await p.evaluate(() => G.tick);
  await p.click('#prYes'); await p.waitForTimeout(300);
  const st = await p.evaluate(() => ({ open: !!G.gods.prayer, el: !!document.querySelector('#prayer:not(.hide)'), log: G.log.slice(-2).map(e => e.t) }));
  const m2 = await p.evaluate(() => G.tick); await p.waitForTimeout(2000); const m3 = await p.evaluate(() => G.tick);
  // poor state: tray
  await p.evaluate(() => { G.gods.belief = 5; setSpeed(0); }); await p.waitForTimeout(400); await p.screenshot({ path: 'g_poor.png' });
  const nb = await p.evaluate(() => { const c = alive()[0]; const r = Powers.golden(c); return [r, UI.toasts ? 1 : 0]; });
  console.log({ pr, during: m1 - m0, after: m3 - m2, st, nb, errs });
  await b.close();
})();

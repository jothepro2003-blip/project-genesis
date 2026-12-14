require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const W = +(process.argv[2] || 1920), H = +(process.argv[3] || 1080);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: W, height: H } });
  const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + (e.stack||'').split('\n')[1])); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(1500);
  await p.screenshot({ path: require('path').join(__dirname, 'out') + '/' + 's_dialog.png' });
  await p.click('#nwGo'); await p.waitForTimeout(500);
  await p.evaluate(() => { for (let i = 0; i < 12 * 120; i++) simTick(); });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: require('path').join(__dirname, 'out') + '/' + 's_main.png' });
  for (const m of ['political','terrain','religion','economy','food','stability','diplomacy']) { await p.evaluate(m => setMode(m), m); await p.waitForTimeout(300); }
  for (const t of ['world','nations','wars','faith','god','inspect']) { await p.evaluate(t => { UI.tab = t; renderPanel(true); }, t); await p.waitForTimeout(150); }
  console.log(JSON.stringify(errs.slice(0, 20), null, 1));
  await b.close();
})();

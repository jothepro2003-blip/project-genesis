// Patch 7.15: the divine-action buttons in the side panel are locked and greyed out like the toolbar's, for powers
// of a later age; they unlock when the age comes.
const { chromium } = require('playwright'); const path = require('path');
const res = []; const ok = (n, c, d) => { res.push(c); console.log((c ? 'PASS | ' : 'FAIL | ') + n + ' | ' + JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);
  await p.evaluate(() => { closeModal(); newGame({ seed: 5150, size: 'small', type: 'continents', civs: 6, sandbox: false }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 8) simTick(); G.gods.belief = 5000; });
  const look = () => p.evaluate(() => {
    const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; doAct('city:' + c.id); renderPanel(true);
    const civ = civOf(c); const out = [];
    for (const sel of [() => doAct('city:' + c.id), () => doAct('civ:' + civ.id)]) { sel(); renderPanel(true);
      document.querySelectorAll('#side button[data-act^="pow:"]').forEach(bt => { const k = bt.dataset.act.split(':')[1]; out.push({ k, dis: bt.disabled, lockedCls: bt.classList.contains('locked'), locked: isLocked(k), lk: (bt.querySelector('.lk') || {}).textContent || '' }); }); }
    return { year: G.year, out };
  });
  const a = await look();
  const lockedOnes = a.out.filter(o => o.locked);
  ok('early on, some panel powers are of a later age', lockedOnes.length > 0, lockedOnes.map(o => o.k));
  ok('every locked power is greyed out and cannot be pressed, with its unlock year', a.out.every(o => o.dis === o.locked && o.lockedCls === o.locked && (!o.locked || /🔒\d+/.test(o.lk))), a.out.filter(o => o.dis !== o.locked || o.lockedCls !== o.locked));
  const before = await p.evaluate(k => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; doAct('civ:' + civOf(c).id); renderPanel(true); const bt = document.querySelector(`#side button[data-act^="pow:${k}:"]`); const b0 = G.gods.belief, d0 = (G.gods.deeds || []).length; bt.click(); return { spent: b0 - G.gods.belief, deeds: (G.gods.deeds || []).length - d0 }; }, (lockedOnes.find(o => ['golden', 'enlighten', 'peace', 'assassinate'].includes(o.k)) || {}).k);
  ok('clicking a locked button does nothing', before.spent === 0 && before.deeds === 0, before);
  await p.evaluate(() => { while (G.year < 330) simTick(); G.gods.belief = 5000; });
  const c = await look();
  const still = c.out.filter(o => o.dis);
  ok('once their age has come, the same buttons work', c.out.filter(o => o.locked).length === 0 && c.out.every(o => !o.lockedCls), { year: c.year, still: still.map(o => o.k) });
  ok('no page errors', errs.length === 0, errs);
  console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED'); await b.close();
})();

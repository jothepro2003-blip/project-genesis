// Patch 3.3 checks: rival strength, the rival's deeds, Call to Arms, Holy Scripture, shrines, the early belief floor.
const { chromium } = require('playwright');
const path = require('path');
require('fs').mkdirSync(path.join(__dirname, 'out'), { recursive: true });
const OUT = f => path.join(__dirname, 'out', f);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  const out = []; const chk = (n, ok, d) => out.push(`${ok ? 'PASS' : 'FAIL'} | ${n} | ${d || ''}`);

  // new-world dialog: Rival strength
  await p.evaluate(() => { closeModal(); showNewWorld(false); });
  await p.waitForTimeout(300);
  let r = await p.evaluate(() => ({ opts: [...document.querySelectorAll('#nwDiff option')].map(o => o.value), cur: $('#nwDiff').value }));
  chk('New world: Rival strength Easy / Normal / Hard (Normal by default)', r.opts.join() === 'easy,normal,hard' && r.cur === 'normal', JSON.stringify(r));
  await p.evaluate(() => { $('#nwDiff').value = 'hard'; });
  await p.evaluate(() => { $('#nwGo').click(); });
  await p.waitForTimeout(2500);
  r = await p.evaluate(() => ({ diff: G.gods.diff, opt: G.opts.difficulty }));
  chk('Choosing Hard starts a Hard world', r.diff === 'hard' && r.opt === 'hard', JSON.stringify(r));

  // the rival's income follows the difficulty
  r = await p.evaluate(() => {
    const res = {};
    for (const d of ['easy', 'normal', 'hard']) {
      closeModal(); newGame({ seed: 5150, size: 'small', type: 'continents', civs: 7, rival: 'cunning', goal: 'dominion', difficulty: d }); afterLoadOrStart(); fateChooses(); setSpeed(0); G._noCards = true;
      while (G.year < 40) simTick();
      const gs = G.gods, rv = gs.rival; res[d] = { diff: gs.diff, inc: Math.round(rv.income * 10) / 10, edge: diffOf().edge, you: Math.round(gs.income), floor: Math.round(gs.floor * 10) / 10 };
    }
    return res;
  });
  chk('Rival belief edge: Easy ×1.0, Normal ×1.3, Hard ×1.6', r.easy.edge === 1 && r.normal.edge === 1.3 && r.hard.edge === 1.6, JSON.stringify(r));
  chk('Early belief floor: you earn at least 14 a year before year 150', r.easy.you >= 14 && r.normal.you >= 14, `you: ${r.easy.you}, ${r.normal.you}, ${r.hard.you}`);

  // rival pace: count its acts over 200 years on each difficulty (same seed)
  r = await p.evaluate(() => {
    const res = {};
    for (const d of ['easy', 'hard']) {
      closeModal(); newGame({ seed: 777, size: 'small', type: 'continents', civs: 7, rival: 'wrathful', goal: 'dominion', difficulty: d }); afterLoadOrStart(); fateChooses(); setSpeed(0); G._noCards = true;
      while (G.year < 200) simTick();
      res[d] = { acts: G.gods.rival.acts.length, spent: G.gods.rival.spentAll || 0 };
    }
    return res;
  });
  chk('Hard rival spends more belief than Easy over 200 years', r.hard.spent > r.easy.spent, JSON.stringify(r));

  // a contest world for the rest
  await p.evaluate(() => { closeModal(); newGame({ seed: 4004, size: 'small', type: 'continents', civs: 7, rival: 'wrathful', goal: 'dominion' }); buildTerrainCanvas(); afterLoadOrStart(); fateChooses(); setSpeed(0); G._noCards = true; while (G.year < 30) simTick(); G.gods.rival.next = 1e9; G.gods.omens = []; closeModal(); });
  r = await p.evaluate(() => { UI.tab = 'god'; renderPanel(true); return { inc: G.gods.income, txt: document.querySelector('.incl') ? document.querySelector('.incl').textContent : '' }; });
  chk('The God tab names the early minimum', /early minimum/.test(r.txt) || r.inc > 14, JSON.stringify(r).slice(0, 160));

  // Holy Scripture
  r = await p.evaluate(() => {
    const gs = G.gods; gs.belief = 500; const f = mainFaith(YOU);
    const p0 = {}; p0[f] = 10; godsSpread(G.cities.find(c => cityGod(c) !== YOU), p0, 0);
    const b0 = gs.belief; const ok = buyScripture(); const paid = b0 - gs.belief;
    const p1 = {}; p1[f] = 10; godsSpread(G.cities.find(c => cityGod(c) !== YOU), p1, 0);
    buyScripture(); buyScripture(); const last = buyScripture();
    return { ok, paid, before: p0[f], after: p1[f], tier: gs.scripture, fourth: last, mult: scriptureMult() };
  });
  chk('Holy Scripture costs 80 and makes your faith pull 25% harder', r.ok && r.paid === 80 && Math.abs(r.after - r.before * 1.25) < 0.01, JSON.stringify(r));
  chk('Three tiers, then complete (×1.8)', r.tier === 3 && r.fourth === false && r.mult === 1.8, JSON.stringify(r));

  // shrines
  await p.evaluate(() => { window._toasts = []; const ot = window.toast; window.toast = (m, c) => { window._toasts.push(String(m).slice(0, 160)); return ot(m, c); }; });
  r = await p.evaluate(() => {
    const gs = G.gods; gs.belief = 500;
    const notMine = G.cities.find(c => cityGod(c) !== YOU && !civOf(c).horde);
    const bad = Powers.shrine(notMine);
    const nn = c => G.cities.filter(o => o !== c && Math.abs(o.x - c.x) + Math.abs(o.y - c.y) <= SHRINE_R).length; const mine = G.cities.filter(c => cityGod(c) === YOU).sort((a, b) => nn(b) - nn(a) || b.pop - a.pop);
    const b0 = gs.belief; const ok = Powers.shrine(mine[0]); const paid = b0 - gs.belief;
    const second = mine[1] ? Powers.shrine(mine[1]) : 'none';
    const near = G.cities.filter(c => c !== mine[0] && Math.abs(c.x - mine[0].x) + Math.abs(c.y - mine[0].y) <= SHRINE_R).sort((a, b) => Math.abs(a.x - mine[0].x) + Math.abs(a.y - mine[0].y) - Math.abs(b.x - mine[0].x) - Math.abs(b.y - mine[0].y))[0];
    let lift = null;
    if (near) { const pr = {}; const sv = gs.missions; gs.missions = []; const sc = gs.scripture; gs.scripture = 0; godsSpread(near, pr, 0); gs.missions = sv; gs.scripture = sc; lift = Math.round((pr[mine[0].faith] || 0) * 10) / 10; }
    return { bad, ok, paid, second, cap: shrineCap(), lift, nn: nn(mine[0]), nmine: mine.length, id: mine[0].id, toasts: window._toasts.slice(-2) };
  });
  chk('Shrine needs a city of your faith', r.bad === false && r.toasts.some(t => /must stand in a city of your faith/.test(t)), r.toasts[0]);
  chk('Shrine costs 50; one in the Dawn', r.ok === true && r.paid === 50 && r.second === false && r.cap === 1, JSON.stringify(r).slice(0, 200));
  chk('A shrine draws nearby cities to your faith', r.lift > 0, 'presence ' + r.lift);
  const sid = r.id;
  await p.evaluate((id) => { const c = cityMap.get(id); select('city', c.id); R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 9; R.fly = null; UI.clouds = false; UI.tab = 'god'; renderPanel(true); }, sid);
  await p.waitForTimeout(500);
  r = await p.evaluate(() => ({ t: [...document.querySelectorAll('#pbody h3')].map(h => h.textContent), rs: (document.querySelector('#pbody') || {}).textContent || '' }));
  chk('God tab: Scripture & Shrines section', r.t.some(t => /Scripture/.test(t)) && /Shrines: 1 of 1/.test(r.rs), r.t.join(' | ').slice(0, 160));
  await p.screenshot({ path: OUT('p33_shrine.png') });

  // Call to Arms
  r = await p.evaluate(() => {
    const gs = G.gods; gs.belief = 500; const me = peopleOf(YOU);
    const cs = citiesOf(me.id); for (const c of cs) c.garrison = 0;
    const b0 = gs.belief; const ok = Powers.callArms(me); const paid = b0 - gs.belief;
    const full = cs.every(c => c.garrison >= c.pop * 0.025 * 1.7 - 0.01);
    const again = Powers.callArms(me);
    return { ok, paid, full, armsY: me.armsY - G.year, again, rally: TOOLS.some(t => t.k === 'rally'), tool: TOOLS.some(t => t.k === 'callArms' && t.t === 'civ') };
  });
  chk('Call to Arms fills every garrison and gives +25% defence for 10 years', r.ok === true && r.paid === 40 && r.full && r.armsY === 10, JSON.stringify(r));
  chk('Call to Arms waits 12 years; Rally Troops left the dock', r.again === false && !r.rally && r.tool, JSON.stringify(r));

  // the rival's deeds
  r = await p.evaluate(() => {
    const gs = G.gods, rv = gs.rival; rv.belief = 600; rv.next = 1e9;
    const mine = peopleOf(RIVAL) || alive().find(c => c.id !== G.patron && !c.horde);
    const ok1 = rivalAct('favor', mine, 'test', `${rv.name} fills with contentment its people.`);
    const ok2 = rivalAct('callArms', mine, 'test', `${rv.name} calls its people to arms.`);
    UI.tab = 'god'; renderPanel(true);
    const txt = document.querySelector('#pbody').textContent;
    const last = rv.acts[rv.acts.length - 1];
    return { ok1, ok2, last: { k: last.k, c: last.c }, spent: rv.spentAll, shown: /Rival’s deeds/.test(txt) && /✨40/.test(txt) };
  });
  chk('The rival’s deeds list what each act cost', r.ok1 && r.ok2 && r.last.k === 'callArms' && r.last.c === 40 && r.shown, JSON.stringify(r));
  await p.screenshot({ path: OUT('p33_deeds.png') });

  console.log(out.join('\n')); console.log('ERR', errs); await b.close();
})();

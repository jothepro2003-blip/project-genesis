// Cleanup round checks: a steward that works (also after a win) and reports, belief that shows when it is full,
// softer late-game income, the tithe (gold → belief), the plain gold/oil explainer, and a new challenge after a win.
// usage: node p5c.js
const { chromium } = require('playwright'); const path = require('path');
const results = []; const ok = (name, pass, info) => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'} ${name} ${info ? JSON.stringify(info) : ''}`); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4004, size: 'small', type: 'continents', civs: 7, goal: 'dominion', rival: 'wrathful' }); buildTerrainCanvas(); afterLoadOrStart(); fateChooses(); setSpeed(0); G._noCards = true; while (G.year < 160) simTick(); });

  // 1) income: the tithe is paid in gold and counted as belief; above 45 a year counts half
  const inc = await p.evaluate(() => {
    const gs = G.gods; const payers = alive().filter(c => civGod(c) === YOU && c.ledPrev && c.ledPrev.out.tithe > 0);
    const raw = gs.inc.reduce((a, v) => a + v, 0);
    return { inc: gs.inc.map(Math.round), raw: Math.round(raw), income: +gs.income.toFixed(2), soft: +softIncome(raw).toFixed(2), payers: payers.length, gold: Math.round((gs.titheGold || [0])[0]) };
  });
  ok('nations of your faith pay a tithe in gold, which comes to you as belief', inc.payers > 0 && inc.inc[3] > 0 && inc.gold > 0, inc);
  ok('income above 45 a year counts half', inc.income === inc.soft && (inc.raw <= 45 || inc.income < inc.raw), inc);

  // 2) the belief store shows when it is full
  const full = await p.evaluate(() => {
    const gs = G.gods; gs.belief = 100; updateTop(true); const before = document.querySelector('#wstats .belief')?.className || '';
    gs.belief = BELIEF_CAP; updateTop(true);
    const pill = document.querySelector('#wstats .belief'); UI.tab = 'god'; renderPanel(true); const html = $('#pbody').innerHTML;
    // crossing the cap during a year shows a toast
    gs.belief = BELIEF_CAP * 0.97 - 0.5; const t0 = document.querySelectorAll('.toast').length; G._noCards = false; while (G.month !== 11) simTick(); simTick(); G._noCards = true;
    const toasts = [...document.querySelectorAll('.toast')].map(t => t.textContent).filter(t => /belief is full/.test(t)).length;
    return { before: /full/.test(before), cls: pill ? pill.className : '', tag: pill ? /FULL/.test(pill.textContent) : false, panel: /Your belief is full/.test(html), toasts };
  });
  ok('the belief counter glows and says FULL at the cap; the God tab says so too', !full.before && /full/.test(full.cls) && full.tag && full.panel, full);
  ok('a message appears when belief fills up', full.toasts >= 1, { toasts: full.toasts });

  // 3) the nation panel explains gold and oil in plain words, with the tithe
  const ex = await p.evaluate(() => {
    const me = peopleOf(YOU); select('civ', me.id); UI.tab = 'inspect'; renderPanel(true); const h = $('#pbody').innerHTML;
    UI.tab = 'god'; renderPanel(true); const g = $('#pbody').innerHTML;
    return { explain: /Gold and oil, in short/.test(h), tithe: /tithe/.test(h), godTithe: /💰 <b>Tithe:<\/b>/.test(g) };
  });
  ok('nation panel explains gold and oil and the tithe; God tab lists who pays it', ex.explain && ex.tithe && ex.godTithe, ex);

  // 4) the steward: works after a win, spends a full store, and reports what it did
  const st = await p.evaluate(() => {
    const gs = G.gods; setSteward('balanced'); endContest(true, 'a test victory'); closeModal();
    gs.belief = BELIEF_CAP; const lg = G.log.length;
    for (let k = 0; k < 12 * 3; k++) simTick();
    const lines = G.log.slice(lg).filter(e => /Your steward/.test(e.text)).map(e => e.text);
    UI.tab = 'god'; renderPanel(true); const html = $('#pbody').innerHTML;
    return { lines: lines.slice(0, 3), n: lines.length, belief: Math.round(gs.belief), panel: /What it did lately/.test(html) };
  });
  ok('after a win the steward keeps acting and writes what it did in the chronicle', st.n >= 2, st);
  ok('with a full store it spends instead of wasting belief', st.belief < 600 * 0.9, { belief: st.belief });
  ok('the steward panel lists its recent actions', st.panel, { panel: st.panel });

  // 5) a new challenge in the same world
  const ch = await p.evaluate(() => {
    const gs = G.gods; const g0 = gs.goal, d0 = gs.diff;
    showOutcome(); const btn = !!document.getElementById('ocNext'); closeModal();
    const r = newChallenge();
    for (let k = 0; k < 12 * 5; k++) simTick();
    UI.tab = 'god'; renderPanel(true); const html = $('#pbody').innerHTML;
    return { btn, r, from: g0, to: gs.goal, diff: [d0, gs.diff], outcome: gs.outcome, rivalPeople: peopleOf(RIVAL) ? peopleOf(RIVAL).name : null, laurels: (gs.laurels || []).length, panel: /Victories in this world/.test(html), reckon: gs.reckon };
  });
  ok('after a win, a New challenge button starts the other goal against a stronger rival that has a people', ch.btn && ch.r && ch.to !== ch.from && ch.diff[1] !== ch.diff[0] && !ch.outcome && !!ch.rivalPeople && ch.laurels === 1 && ch.panel, ch);

  // 6) save / load keeps the steward log, laurels and the tithe
  const sl = await p.evaluate(async () => {
    const a = { st: (G.gods.stewLog || []).length, la: (G.gods.laurels || []).length, goal: G.gods.goal };
    await restore(saveData()); for (let k = 0; k < 13; k++) simTick();
    return { a, b: { st: (G.gods.stewLog || []).length, la: (G.gods.laurels || []).length, goal: G.gods.goal } };
  });
  ok('save and load keep the steward log, victories and the new goal', sl.a.la === sl.b.la && sl.a.goal === sl.b.goal && sl.b.st >= 1, sl);
  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  await b.close();
})();

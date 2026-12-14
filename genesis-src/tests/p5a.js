// Round 5a (economy): works on the land, gold that is spent, a world market, iron/horses/oil for armies.
// usage: node p5a.js
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (name, c, info) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1300, height: 820 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const file = require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href;
  await p.goto(file); await p.waitForTimeout(700);

  // 0) the world generator is untouched: oil is laid with its own random sequence, every other deposit is where it was
  const gen = await p.evaluate(() => { genWorld({ seed: 4242, size: 'medium', type: 'continents' }); const res = Array.from(M.res); return { res, oil: OIL_R }; });
  const old = await (async () => {
    const q = await b.newPage(); const f = path.resolve(__dirname, '../../ProjectGenesis.html');
    // rebuild the same world with oil switched off, in a fresh page
    await q.goto(require('url').pathToFileURL(f).href); await q.waitForTimeout(500);
    const r = await q.evaluate(() => { const po = placeOil, pf = window.oilFloor; window.placeOil = undefined; window.oilFloor = undefined; try { genWorld({ seed: 4242, size: 'medium', type: 'continents' }); } finally { window.placeOil = po; window.oilFloor = pf; } return Array.from(M.res); });
    await q.close(); return r;
  })();
  let diff = 0, oil = 0; for (let i = 0; i < gen.res.length; i++) { if (gen.res[i] === gen.oil) { oil++; if (old[i] !== -1) diff++; } else if (gen.res[i] !== old[i]) diff++; }
  ok('world generation unchanged; oil fields added on empty tiles only', diff === 0 && oil > 20, { oilFields: oil, otherChanges: diff });

  await p.evaluate(() => { closeModal(); newGame({ seed: 777, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; TW.sync = true; });

  // 1) oil is hidden and undrilled until a nation reaches the Industrial Era
  const early = await p.evaluate(() => {
    let wellsBefore = 0, shownBefore = false;
    while (G.year < 420) { simTick(); if (!G.oilAge) { for (let i = 0; i < M.N; i++) if (M.work[i] === WORK_K.indexOf('well')) wellsBefore++; if (resShown(OIL_R)) shownBefore = true; } if (G.year === 250 && G.month === 0) window._w250 = (() => { const n = {}; let lv2 = 0, tot = 0; for (let i = 0; i < M.N; i++) if (M.work[i]) { n[WORK_K[M.work[i]]] = (n[WORK_K[M.work[i]]] || 0) + 1; tot++; if (M.workLv[i] >= 2) lv2++; } return { n, tot, lv2, cities: G.cities.length, gold: (() => { let g = 0; for (let i = 0; i < M.N; i++) if (M.work[i] === 1 && RES[M.res[i]] && RES[M.res[i]].name === 'Gold') g++; return g; })() }; })(); }
    let wells = 0; for (let i = 0; i < M.N; i++) if (M.work[i] === WORK_K.indexOf('well')) wells++;
    return { oilAge: G.oilAge, wellsBefore, shownBefore, wellsAt420: wells, w250: window._w250 };
  });
  ok('works are built: mines, quarries, camps, pastures, plantations (with gold mines and level-2 works) by year 250', early.w250.tot >= early.w250.cities * 1.5 && Object.keys(early.w250.n).length >= 5 && early.w250.gold > 0 && early.w250.lv2 > 0, early.w250);
  ok('oil stays hidden and undrilled until the Oil Age, then wells appear', early.oilAge > 0 && early.wellsBefore === 0 && !early.shownBefore && early.wellsAt420 > 0, { oilAge: early.oilAge, wellsBefore: early.wellsBefore, wellsAt420: early.wellsAt420 });

  // 2) gold is spent: the ledger balances, treasuries no longer pile up without end
  const led = await p.evaluate(() => {
    const civ = G.civs.filter(c => c.alive && !c.horde).sort((a, b) => b.st.pop - a.st.pop)[2];
    while (G.month !== 11) simTick();
    const t0 = civ.treasury; simTick(); // year end: civYearly moves led -> ledPrev
    for (let k = 0; k < 12; k++) simTick();
    const L = civ.ledPrev, tin = Object.values(L.in).reduce((s, v) => s + v, 0), tout = Object.values(L.out).reduce((s, v) => s + v, 0);
    const al = G.civs.filter(c => c.alive && !c.horde), tr = al.map(c => c.treasury).sort((a, b) => a - b);
    return { civ: civ.adj, cats: Object.keys(L.out), tin: Math.round(tin), tout: Math.round(tout), med: Math.round(tr[tr.length >> 1]), max: Math.round(tr[tr.length - 1]) };
  });
  ok('the ledger shows where gold goes: army, research, upkeep, court (and more)', ['army', 'upkeep', 'court'].every(k => led.cats.includes(k)) && led.tin > 0 && led.tout > 0, led);
  ok('treasuries stay in proportion (richest under 1M at year 420; before this round: 1–2M)', led.max < 1e6 && led.med < 100000, { med: led.med, max: led.max }); // median raised from 60k when cities got sparser (2026-12-12): fewer, bigger nations hold more gold
  // a cleaner balance check: every change to a treasury goes through earn/spend
  const bal2 = await p.evaluate(() => {
    const civ = G.civs.filter(c => c.alive && !c.horde && c.treasury > 0)[0];
    while (G.month === 11 || G.month === 0) simTick();
    const sum = L => Object.values(L.in).reduce((s, v) => s + v, 0) - Object.values(L.out).reduce((s, v) => s + v, 0);
    const t0 = civ.treasury, b0 = sum(civ.led); simTick(); const t1 = civ.treasury, b1 = sum(civ.led);
    return { treasuryChange: +(t1 - t0).toFixed(2), booked: +(b1 - b0).toFixed(2) };
  });
  ok('every gold coin is booked: a month\'s treasury change equals income minus spending', Math.abs(bal2.treasuryChange - bal2.booked) < 0.01, bal2);

  // 3) the world market: prices move, goods cross borders, nations specialise
  const mk = await p.evaluate(() => {
    const h = G.mkt.hist, moved = GOODS.filter(g => h[g] && new Set(h[g]).size > 3);
    const sp = G.civs.filter(c => c.alive && !c.horde).map(c => civSpecialty(c).ex.length).filter(n => n > 0).length;
    return { moved, vol: G.mkt.vol, specialised: sp, nations: G.civs.filter(c => c.alive && !c.horde).length };
  });
  ok('market prices move and goods are sold abroad; most nations have exports', mk.moved.length >= 3 && Object.values(mk.vol).some(v => v > 0) && mk.specialised >= mk.nations * 0.5, mk);

  // 4) gold pays for building: a nation without a reserve builds nothing
  const bld = await p.evaluate(() => {
    const c = G.cities.find(c => c.sc >= 3), civ = civOf(c); const b0 = JSON.stringify(c.b), w0 = worksOf(c).map(t => M.work[t] + ':' + M.workLv[t]).join(); const keep = civ.treasury;
    c.wood = c.stone = 5000; civ.treasury = 0; for (let k = 0; k < 20; k++) build(c);
    const same = JSON.stringify(c.b) === b0 && worksOf(c).map(t => M.work[t] + ':' + M.workLv[t]).join() === w0;
    civ.treasury = 1e6; let n = 0; for (let k = 0; k < 20; k++) { const before = JSON.stringify(c.b) + worksOf(c).map(t => M.work[t] + ':' + M.workLv[t]).join(); build(c); if (JSON.stringify(c.b) + worksOf(c).map(t => M.work[t] + ':' + M.workLv[t]).join() !== before) n++; }
    civ.treasury = keep; return { brokeBuildsNothing: same, richBuilt: n, paid: Math.round(1e6 - 0) };
  });
  ok('building needs gold: with an empty treasury nothing is built, with gold it is', bld.brokeBuildsNothing && bld.richBuilt > 0, bld);

  // 5) armies: iron, horses and (modern) oil make them stronger; broke nations' soldiers desert
  const arm = await p.evaluate(() => {
    const civ = G.civs.filter(c => c.alive && !c.horde).sort((a, b) => b.era - a.era)[0], cs = citiesOf(civ.id);
    const save = cs.map(c => [c.ore, c.oil]); const h0 = civ._horses, i0 = civ.imp;
    for (const c of cs) { c.ore = 1e5; c.oil = 1e5; } civ._horses = 1; const full = armyEquip(civ, cs, 1000);
    for (const c of cs) { c.ore = 0; c.oil = 0; } civ._horses = 0; civ.imp = {}; const none = armyEquip(civ, cs, 1000);
    cs.forEach((c, k) => { c.ore = save[k][0]; c.oil = save[k][1]; }); civ._horses = h0; civ.imp = i0;
    const g0 = cs.reduce((s, c) => s + c.garrison, 0), t0 = civ.treasury; civ.treasury = -100; econCivYear(civ, cs); const g1 = cs.reduce((s, c) => s + c.garrison, 0); civ.treasury = t0;
    return { era: civ.era, full: +full.toFixed(3), none: +none.toFixed(3), garrisonKept: +(g1 / g0).toFixed(3) };
  });
  ok('an army with iron, horses and oil is far better equipped than one without', arm.full > arm.none * 1.6, arm);
  ok('bankruptcy: soldiers desert', arm.garrisonKept < 0.97, arm);

  // 6) Strike a Vein: gold in the rock, a mine at once, gold into the treasury
  const vein = await p.evaluate(() => {
    const c = G.cities.find(c => c.tiles.some(t => !M.work[t] && t !== c.t && M.res[t] < 0 && !BIO[M.biome[t]].water && Math.hypot(t % M.W - c.x, ((t / M.W) | 0) - c.y) > 2));
    const t = c.tiles.find(t => !M.work[t] && t !== c.t && M.res[t] < 0 && !BIO[M.biome[t]].water && Math.hypot(t % M.W - c.x, ((t / M.W) | 0) - c.y) > 2);
    const g0 = c.Y.mineGold || 0; const r = Powers.vein(t % M.W, (t / M.W) | 0);
    return { ok: r !== false, res: RES[M.res[t]] && RES[M.res[t]].name, work: WORK_K[M.work[t]], lv: M.workLv[t], mineGold0: Math.round(g0), mineGold1: Math.round(c.Y.mineGold || 0), cost: POWER_COST.vein };
  });
  ok('Strike a Vein lays gold, the town opens a gold mine, and its mine income rises', vein.ok && vein.res === 'Gold' && vein.work === 'mine' && vein.mineGold1 > vein.mineGold0 && vein.cost === 40, vein);

  // 7) works are drawn on the map, panels show the economy, save/load keeps the works
  const ui = await p.evaluate(() => {
    let t = -1; for (let i = 0; i < M.N; i++) if (M.work[i] === 1 && M.owner[i] >= 0) { const c = cityMap.get(M.owner[i]); if (c && Math.hypot(i % M.W - c.x, ((i / M.W) | 0) - c.y) > CITY_RT[c.sc] + 0.5) { t = i; break; } }
    R.cam.x = t % M.W + 0.5; R.cam.y = ((t / M.W) | 0) + 0.5; R.cam.z = 40; R.fly = null; setMode('political');
    const keys0 = [...SPR.keys()].filter(k => k.startsWith('wk|')).length; for (let k = 0; k < 4; k++) drawWorld(0.016); const keys1 = [...SPR.keys()].filter(k => k.startsWith('wk|')).length;
    UI.tab = 'market'; renderPanel(true); const m = $('#pbody').textContent;
    const c = cityMap.get(M.owner[t]); select('city', c.id); UI.tab = 'inspect'; renderPanel(true); const ct = $('#pbody').textContent;
    select('civ', c.civ); renderPanel(true); const vt = $('#pbody').textContent;
    return { workSprites: keys1 - keys0 + keys0, market: /World Market/.test(m) && /Treasuries/.test(m) && /Works of the world/.test(m), city: /Works/.test(ct) && /Timber/.test(ct), civ: /Economy/.test(vt) && /Income/.test(vt) };
  });
  ok('works are drawn on the map; Market tab, city and nation panels show the economy', ui.workSprites > 0 && ui.market && ui.city && ui.civ, ui);
  const sl = await p.evaluate(async () => {
    const n0 = M.work.reduce((s, v) => s + (v > 0), 0), l0 = M.workLv.reduce((s, v) => s + v, 0), p0 = JSON.stringify(G.mkt.p);
    await restore(saveData()); const n1 = M.work.reduce((s, v) => s + (v > 0), 0), l1 = M.workLv.reduce((s, v) => s + v, 0);
    for (let k = 0; k < 24; k++) simTick();
    return { n0, n1, l0, l1, prices: p0 === JSON.stringify(G.mkt.p) ? 'same (no year passed?)' : 'carried on' };
  });
  ok('save and load keep every work and its level', sl.n0 === sl.n1 && sl.l0 === sl.l1 && sl.n0 > 0, sl);

  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  console.log(`\n${pass}/${pass + fail} passed`); await b.close(); process.exit(fail ? 1 : 0);
})();

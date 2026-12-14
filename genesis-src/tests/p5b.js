// Round 5b checks (national walls and forts were removed 2026-12-12; these now check they stay gone): sieges, Fortify ranks, decree gold,
// oil on every world, map bustle, the performance readout. usage: node p5b.js
const { chromium } = require('playwright'); const path = require('path');
const results = []; const ok = (name, pass, info) => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'} ${name} ${info ? JSON.stringify(info) : ''}`); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);

  // 1) oil on every big landmass, whatever the climate
  const oil = await p.evaluate(() => {
    closeModal(); const out = [];
    for (const [seed, type, size] of [[1, 'continents', 'medium'], [3, 'archipelago', 'medium'], [6, 'inland', 'tiny'], [2, 'pangaea', 'small']]) {
      genWorld({ seed, size, type }); const per = new Map(); for (let i = 0; i < M.N; i++) if (M.res[i] === OIL_R) per.set(M.mass[i], (per.get(M.mass[i]) || 0) + 1);
      out.push(M.masses.filter((m, k) => m.size >= 250 && !per.get(k)).length);
    }
    return out;
  });
  ok('every landmass of 250+ tiles has oil', oil.every(n => n === 0), { landmassesWithout: oil });

  // a world at year 260
  const w = await p.evaluate(() => {
    newGame({ seed: 11, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true;
    while (G.year < 260) simTick();
    let n = 0, offLand = 0, vsFriend = 0; const civs = new Set();
    for (let i = 0; i < M.N; i++) if (M.wall[i]) { n++; civs.add(M.wallCiv[i]); if (tileCiv(i) !== M.wallCiv[i]) offLand++; }
    return { n, nations: civs.size, offLand, forts: G.forts.filter(f => f.hp > 0).length, ranks: G.cities.reduce((m, c) => Math.max(m, defTier(c)), 0) };
  });
  ok('no nation builds national walls or forts any more', w.n === 0 && w.forts === 0, w);

  // 3) a walled town: the walls fall before the garrison does
  const sg = await p.evaluate(() => {
    const c = G.cities.filter(c => (c.b.walls || 0) >= 2 && c.pop > 1500 && !G.civs[c.civ].horde).sort((a, b) => cityWallStr(b) - cityWallStr(a))[0]; // the best-walled big town
    const foe = G.civs.find(o => o.alive && !o.horde && o.id !== c.civ && !atWar(o.id, c.civ) && citiesOf(o.id).length > 1);
    Powers.war(foe, civOf(c));
    const u = makeArmy(foe.id, citiesOf(foe.id)[0], Math.max(3000, c.garrison * 2.5), 1); u.t = c.t; u.x = c.x; u.y = c.y; u.state = 'siege'; u.target = c.id; u.siegeT = G.tick;
    c.whp = 100; const g0 = c.garrison;
    let monthsToBreach = -1, endMonth = -1, g3 = 0, whp3 = 0, captured = false;
    for (let m = 0; m < 120; m++) { if (u.dead || u.soldiers < 12) { endMonth = m; break; } siegeTick(u, c); if (m === 2) { g3 = c.garrison; whp3 = c.whp; } if (monthsToBreach < 0 && c.whp <= 0) monthsToBreach = m + 1; if (c.civ === foe.id) { captured = true; endMonth = m + 1; break; } }
    return { town: c.name, walls: c.b.walls, rank: DEF_TIERS[defTier(c)].n, wallStrength: Math.round(cityWallStr(c)), wallsAfter3Months: Math.round(whp3), garrisonStart: Math.round(g0), garrisonAfter3Months: Math.round(g3), monthsToBreach, captured, endMonth };
  });
  ok('a walled town holds for months: after 3 months of siege its walls still stand and much of the garrison lives', sg.wallsAfter3Months > 0 && sg.garrisonAfter3Months > sg.garrisonStart * 0.4 && (sg.endMonth < 0 || sg.endMonth > 6), sg);

  // 4) Fortify climbs past Diamond: towers, Master, Grandmaster (sandbox lifts the size cap)
  const fo = await p.evaluate(() => {
    const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; const seen = [DEF_TIERS[defTier(c)].n];
    for (let k = 0; k < 9; k++) { Powers.fortify(c); seen.push(DEF_TIERS[defTier(c)].n); }
    select('city', c.id); UI.tab = 'inspect'; renderPanel(true); const html = $('#pbody').innerHTML;
    return { seen: [...new Set(seen)], towers: c.towers, panel: /rings? of towers/.test(html) };
  });
  ok('Fortify climbs to Master and Grandmaster with towers, shown in the city panel', fo.seen.includes('Master') && fo.seen.includes('Grandmaster') && fo.towers === 2 && fo.panel, fo);

  // 6) decrees spend gold on their aim; the decree panel says how much
  const dg = await p.evaluate(() => {
    const me = G.civs.filter(c => c.alive && !c.horde && citiesOf(c.id).length >= 6).sort((a, b) => b.st.pop - a.st.pop)[0];
    setPatron(me); ensureGods(); G.gods.chosen = me.id; G.gods.people = me.id;
    const out = {};
    for (const d of ['fortify', 'prosper', 'expand', 'crusade']) {
      G.gods.decree = d; G.gods.decreeY = -99; me.treasury = Math.max(me.treasury, 20000);
      if (d === 'crusade') { me.siegeTrain = -1; if (!G.wars.some(w => w.att.includes(me.id) || w.def.includes(me.id))) for (const o of G.civs) { if (!o.alive || o.horde || o.id === me.id || atWar(o.id, me.id)) continue; Powers.war(me, o); if (findWar(me.id, o.id)) break; } } // a siege train is bought once, in wartime
      for (let k = 0; k < 24; k++) simTick();
      const L = me.ledPrev && me.ledPrev.out || {}; out[d] = Math.round(L[DECREES[d].gold] || 0);
    }
    UI.tab = 'god'; renderPanel(true); out.panel = /Last year the decree spent/.test($('#pbody').innerHTML);
    return out;
  });
  ok('Fortify, Prosper and Crusade decrees spend gold on walls, grain and a siege train', dg.fortify > 0 && dg.prosper > 0 && dg.crusade > 0, dg);
  ok('the decree panel shows what the decree spent', dg.panel, { panel: dg.panel });

  // 7) armies that turn back say why; no peace before a blow is struck while armies are still marching
  const tb = await p.evaluate(() => {
    const me = G.civs[G.patron]; const msgs = []; const ol = log; window.log = function (cat, text) { if (/turn for home|finds no enemy town/.test(text)) msgs.push(text); return ol.apply(this, arguments); };
    let w = G.wars.find(w => w.att.includes(me.id) || w.def.includes(me.id));
    if (!w) for (const o of G.civs) { if (!o.alive || o.horde || o.id === me.id || atWar(o.id, me.id)) continue; Powers.war(me, o); w = findWar(me.id, o.id); if (w) break; }
    for (const u of G.units) if (u.type === 'army' && u.civ === me.id && !u.dead) { u.state = 'move'; u.start = Math.max(u.start, 500); }
    if (!G.units.some(u => u.type === 'army' && u.civ === me.id && !u.dead)) { const u = makeArmy(me.id, citiesOf(me.id)[0], 800, 1); u.state = 'move'; }
    if (w) endWar(w, null, 'treaty');
    for (const w3 of G.wars.slice()) if (w3.att.includes(me.id) || w3.def.includes(me.id)) endWar(w3, null, 'treaty'); // every war, so the armies have no enemy left
    for (let k = 0; k < 14; k++) simTick();
    window.log = ol;
    // a fresh war with armies on the march and no fighting yet: no treaty for 10 years
    let w2 = null; for (const o of G.civs) { if (!o.alive || o.horde || o.id === me.id || atWar(o.id, me.id)) continue; Powers.war(me, o); w2 = findWar(me.id, o.id); if (w2) break; }
    if (!w2) return { msgs: msgs.slice(0, 2), ended: -1 }; w2.ordY = 0; const u2 = makeArmy(me.id, citiesOf(me.id)[0], 900, 1); u2.state = 'move'; u2.target = -1;
    let ended = 0; for (let k = 0; k < 40; k++) { u2.state = 'move'; u2.dead = false; w2.fought = 0; warYear(w2); if (!G.wars.includes(w2)) { ended = 1; break; } }
    return { msgs: msgs.slice(0, 2), ended };
  });
  ok('when peace sends your armies home, the chronicle says so', tb.msgs.some(m => /is over, so the .* armies in the field turn for home/.test(m)), tb.msgs);
  ok('no treaty while armies are still marching and no blow has been struck', tb.ended === 0, { ended: tb.ended });

  // 10) map bustle and the performance readout
  const bu = await p.evaluate(async () => {
    setBustle('calm'); const cars = G.units.filter(u => u.type === 'caravan'); const hidCalm = cars.filter(bustleHide).length;
    setBustle('busy'); const hidBusy = cars.filter(bustleHide).length; setBustle('calm');
    togglePerf(); await new Promise(r => setTimeout(r, 900)); const box = document.getElementById('perfBox'); const txt = box ? box.textContent : ''; togglePerf();
    return { caravans: cars.length, hidCalm, hidBusy, perf: /fps/.test(txt) && /drawing/.test(txt), btn: !!document.getElementById('btnBustle') };
  });
  ok('Calm map bustle draws a share of the caravans; Busy draws them all', bu.caravans > 10 && bu.hidCalm > bu.caravans * 0.5 && bu.hidBusy === 0 && bu.btn, bu);
  ok('the ` key performance readout shows fps and drawing time', bu.perf, { perf: bu.perf });

  // 11) national walls and forts are gone: no Outpost power, no walls in the panel or legend, nothing drawn
  const pn = await p.evaluate(() => {
    const civ = G.civs.filter(c => c.alive && !c.horde).sort((a, b) => b.st.pop - a.st.pop)[0]; select('civ', civ.id); UI.tab = 'inspect'; renderPanel(true);
    const html = $('#pbody').innerHTML; setMode('political'); renderLegend(true); for (let k = 0; k < 5; k++) drawWorld(0.016);
    return { panelWalls: /wall sections/.test(html), legend: /National walls/.test(document.body.innerHTML), outpost: TOOLS.some(t => t.k === 'outpost'), shapes: wallShapes().chunks.size };
  });
  ok('walls and forts are gone from the panel, the legend, the toolbar and the map', !pn.panelWalls && !pn.legend && !pn.outpost && pn.shapes === 0, pn);
  ok('no page errors', errs.length === 0, errs.slice(0, 3));

  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  await b.close();
})();

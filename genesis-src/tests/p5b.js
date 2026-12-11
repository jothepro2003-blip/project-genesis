// Round 5b checks: walls, sieges, Fortify ranks, forts/Outpost, decree gold, armies that turn back (and say why),
// oil on every world, map bustle, the performance readout. usage: node p5b.js
const { chromium } = require('playwright'); const path = require('path');
const results = []; const ok = (name, pass, info) => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'} ${name} ${info ? JSON.stringify(info) : ''}`); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + path.resolve(__dirname, '../../ProjectGenesis.html')); await p.waitForTimeout(700);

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
  ok('nations raise walls along their borders, on their own land (a few left on land lost this year)', w.n > 300 && w.nations >= 5 && w.offLand < w.n * 0.02, w);
  ok('AI nations build forts on the frontier', w.forts >= 5, { forts: w.forts });

  // 2) an army stops at an enemy wall, batters it down over months, then marches on
  const br = await p.evaluate(() => {
    // find a wall tile of nation D with a tile of nation A next to it
    let wt = -1, A = -1, D = -1;
    for (let i = 0; i < M.N && wt < 0; i++) if (M.wall[i] && M.wallHp[i] > 0) { const x = i % M.W, y = (i / M.W) | 0; for (let k = 0; k < 4; k++) { const j = (y + DY8[k]) * M.W + x + DX8[k]; const o = j >= 0 && j < M.N ? tileCiv(j) : -1; if (o >= 0 && o !== M.wallCiv[i] && !G.civs[o].horde && !BIO[M.biome[j]].water) { wt = i; A = o; D = M.wallCiv[i]; break; } } }
    if (wt < 0) return { err: 'no wall' };
    if (!atWar(A, D)) Powers.war(G.civs[A], G.civs[D]);
    const x = wt % M.W, y = (wt / M.W) | 0; let from = -1;
    for (let k = 0; k < 4 && from < 0; k++) { const j = (y + DY8[k]) * M.W + x + DX8[k]; if (tileCiv(j) === A) from = j; }
    const beyond = (2 * y - ((from / M.W) | 0)) * M.W + (2 * x - from % M.W); // the tile past the wall
    const home = nearestCity(from % M.W, (from / M.W) | 0, c => c.civ === A);
    const u = makeArmy(A, home, 3000, 1); u.t = from; u.x = u.ox = from % M.W; u.y = u.oy = (from / M.W) | 0; u.path = [wt, beyond]; u.pi = 0; u.state = 'move'; u.target = -2; u.nextRT = 1e9; u.order = null;
    // drive it by hand: move, and batter while blocked
    let months = 0, fortM = 0, passed = false, hp0 = M.wallHp[wt], hpMid = -1;
    for (let m = 0; m < 160 && !passed; m++) {
      if (u.breachF) { breachTick(u); fortM++; }
      else if (u.breach != null) { breachTick(u); months++; if (months === 1) hpMid = M.wallHp[wt]; }
      else { moveAlong(u); if (u.t === wt || u.t === beyond) passed = true; if (u.stuck) break; }
    }
    return { A: G.civs[A].name, D: G.civs[D].name, tier: WALL_TIERS[M.wall[wt]].n, hp0, hpAfter1: hpMid, months, fortMonths: fortM, passed, hpNow: M.wallHp[wt], pi: u.pi, at: u.t, wt, beyond, stuck: !!u.stuck, beyondWall: M.wall[beyond], spd: u.speed };
  });
  ok('an army is stopped by an enemy wall, batters it down over several months, then passes', br.passed && br.months >= 2 && br.hpAfter1 < br.hp0 && br.hpNow === 0, br);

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

  // 5) Outpost: builds a fort; an enemy army near it must take it first; a nation's fort cap holds outside sandbox
  const op = await p.evaluate(() => {
    const civ = G.civs.filter(c => c.alive && !c.horde).sort((a, b) => b.st.pop - a.st.pop)[1];
    let t = -1; for (let i = 0; i < M.N && t < 0; i++) if (tileCiv(i) === civ.id && !fortSite(civ, i) && !citiesNear(i % M.W, (i / M.W) | 0, 3).length) t = i;
    const n0 = G.forts.length; const r = Powers.outpost(t % M.W, (t / M.W) | 0); const f = G.forts[G.forts.length - 1];
    const foe = G.civs.find(o => o.alive && !o.horde && o.id !== civ.id && citiesOf(o.id).length);
    if (!atWar(foe.id, civ.id)) Powers.war(foe, civ);
    const u = makeArmy(foe.id, citiesOf(foe.id)[0], 2000, 1); const x = f.x + 3, y = f.y; u.t = y * M.W + x; u.x = u.ox = x; u.y = u.oy = y; u.path = [y * M.W + x - 1, y * M.W + x - 2, y * M.W + x - 3]; u.pi = 0; u.state = 'move';
    for (let k = 0; k < 6 && !u.breachF; k++) moveAlong(u); const blocked = !!u.breachF;
    let m = 0; while (u.breachF && m < 80) { breachTick(u); m++; }
    // the cap, outside sandbox
    G.gods.sandbox = false; const cap = maxForts(civ); const have0 = G.forts.filter(q => q.hp > 0 && q.civ === civ.id).length; let refused = false, extra = 0;
    for (let k = 0; k < cap + 2; k++) { let tt = -1; for (let i = 0; i < M.N && tt < 0; i++) if (tileCiv(i) === civ.id && !fortSite(civ, i)) tt = i; if (tt < 0) break; const ok = Powers.outpost(tt % M.W, (tt / M.W) | 0); if (!ok) { refused = true; break; } extra++; }
    const have = G.forts.filter(q => q.hp > 0 && q.civ === civ.id).length; G.gods.sandbox = true;
    return { built: r === true && G.forts.length > n0, name: f.name, blocked, monthsToTake: m, fortHp: f.hp, cap, have0, have, extra, refused };
  });
  ok('Outpost raises a fort that stops an enemy army until it is stormed', op.built && op.blocked && op.monthsToTake >= 2 && op.fortHp === 0, op);
  ok('outside sandbox a nation holds no more forts than its cap', op.refused && (op.have0 >= op.cap ? op.extra === 0 : op.have <= op.cap), { cap: op.cap, before: op.have0, built: op.extra });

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

  // 8) walls left deep inside a nation are taken down
  const inner = await p.evaluate(() => {
    const civ = G.civs.filter(c => c.alive && !c.horde).sort((a, b) => b.st.pop - a.st.pop)[0]; const cap = cityMap.get(civ.capital);
    const tc = new Int16Array(M.N).fill(-1); for (const c of G.cities) for (const i of c.tiles) tc[i] = c.civ;
    const deep = i => { const x = i % M.W, y = (i / M.W) | 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const j = (y + dy) * M.W + x + dx; if (j < 0 || j >= M.N || tc[j] !== civ.id) return false; } return true; };
    let t = -1; for (const c of citiesOf(civ.id)) { t = c.tiles.find(i => i !== c.t && !BIO[M.biome[i]].water && deep(i)) ?? -1; if (t >= 0) break; } if (t < 0) return { skipped: 'no tile deep inside' }; M.wall[t] = 2; M.wallHp[t] = 100; M.wallCiv[t] = civ.id;
    for (let k = 0; k < 12 * 14; k++) simTick();
    return { wallLeft: M.wall[t], hp: M.wallHp[t], stillOwned: tileCiv(t) === civ.id };
  });
  ok('a wall deep inside its own nation is quarried away within ~12 years', !inner.skipped && (inner.wallLeft === 0 || !inner.stillOwned), inner);

  // 9) save / load keeps walls, wall damage and forts
  const sl = await p.evaluate(async () => {
    let n = 0, hp = 0; for (let i = 0; i < M.N; i++) if (M.wall[i]) { n++; hp += M.wallHp[i]; } const forts = G.forts.length;
    await restore(saveData());
    let n2 = 0, hp2 = 0; for (let i = 0; i < M.N; i++) if (M.wall[i]) { n2++; hp2 += M.wallHp[i]; }
    return { n, n2, hp, hp2, forts, forts2: G.forts.length };
  });
  ok('save and load keep walls, their damage and forts', sl.n === sl.n2 && sl.hp === sl.hp2 && sl.forts === sl.forts2 && sl.n > 0, sl);

  // 10) map bustle and the performance readout
  const bu = await p.evaluate(async () => {
    setBustle('calm'); const cars = G.units.filter(u => u.type === 'caravan'); const hidCalm = cars.filter(bustleHide).length;
    setBustle('busy'); const hidBusy = cars.filter(bustleHide).length; setBustle('calm');
    togglePerf(); await new Promise(r => setTimeout(r, 900)); const box = document.getElementById('perfBox'); const txt = box ? box.textContent : ''; togglePerf();
    return { caravans: cars.length, hidCalm, hidBusy, perf: /fps/.test(txt) && /drawing/.test(txt), btn: !!document.getElementById('btnBustle') };
  });
  ok('Calm map bustle draws a share of the caravans; Busy draws them all', bu.caravans > 10 && bu.hidCalm > bu.caravans * 0.5 && bu.hidBusy === 0 && bu.btn, bu);
  ok('the ` key performance readout shows fps and drawing time', bu.perf, { perf: bu.perf });

  // 11) panels and legend render, walls drawn at close zoom, no page errors
  const pn = await p.evaluate(() => {
    const civ = G.civs.filter(c => c.alive && !c.horde).sort((a, b) => b.st.pop - a.st.pop)[0]; select('civ', civ.id); UI.tab = 'inspect'; renderPanel(true);
    const html = $('#pbody').innerHTML; setMode('political'); renderLegend(true);
    let t = -1; for (let i = 0; i < M.N; i++) if (M.wall[i] && M.wallHp[i]) { t = i; break; }
    R.cam.x = t % M.W + 0.5; R.cam.y = ((t / M.W) | 0) + 0.5; R.cam.z = 12; for (let k = 0; k < 5; k++) drawWorld(0.016);
    return { walls: /wall sections/.test(html), legend: /National walls/.test(document.body.innerHTML), shapes: wallShapes().by.length };
  });
  await p.screenshot({ path: path.resolve(__dirname, 'out/p5b_walls.png') }).catch(() => { });
  ok('nation panel lists its walls and forts; legend explains them; walls drawn', pn.walls && pn.legend && pn.shapes === 5, pn);
  ok('no page errors', errs.length === 0, errs.slice(0, 3));

  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  await b.close();
})();

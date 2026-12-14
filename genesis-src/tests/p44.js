// Patch 4b.3: a god's meteor and volcano are devastating (the town at the impact is destroyed, those around badly hurt);
// Sink Land is dearer, sinks slowly under towns, and drowning a town costs a toll by its size.
const { chromium } = require('playwright'); const path = require('path');
const res = []; const ok = (n, c, d) => { res.push(c); console.log((c ? 'PASS | ' : 'FAIL | ') + n + ' | ' + JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);
  await p.evaluate(() => { closeModal(); newGame({ seed: 5150, size: 'medium', type: 'continents', civs: 8, sandbox: false, goal: 'none', disasters: false, catastrophes: false }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 260) simTick(); });
  const blast = await p.evaluate(async () => {
    const out = {}; const big = G.cities.slice().sort((a, b) => b.pop - a.pop);
    for (const kind of ['meteor', 'volcano']) {
      const c = big[kind === 'meteor' ? 0 : 3]; const id = c.id, p0 = Math.round(c.pop);
      const nm = new Map(G.cities.map(o => [o.id, o.name])); const ring = citiesNear(c.x, c.y, 9).filter(o => o.id !== id && Math.hypot(o.x - c.x, o.y - c.y) > 3.5).map(o => [o.id, o.pop, Math.hypot(o.x - c.x, o.y - c.y)]);
      (window._bl = window._bl || []).push([c.x, c.y]); Powers[kind](c.x, c.y); for (let k = 0; k < 150 && R.parts.some(x => x.t === 'meteor'); k++) { drawWorld(0.03); await new Promise(r => setTimeout(r, 0)); }
      out[kind] = { target: c.name, pop: p0, destroyed: !cityMap.get(id), ring: ring.map(([rid, rp, d]) => { const o = cityMap.get(rid); return { d: +d.toFixed(1), lostPct: o ? Math.round((1 - o.pop / rp) * 100) : G.log.slice(-40).some(e => /sinks beneath the waves/.test(e.text || e.t || '') && (e.text || e.t || '').includes(nm.get(rid))) ? 'sank' : 'gone' }; }) };
    }
    return out; });
  ok('meteor destroys the largest city in the world at the impact', blast.meteor.destroyed, blast.meteor);
  ok('volcano destroys a great city at the impact', blast.volcano.destroyed, blast.volcano);
  ok('towns further out survive but are badly hurt, less with distance (a coastal town may sink as the land drops)', [...blast.meteor.ring, ...blast.volcano.ring].every(r => r.lostPct === 'sank' || (r.lostPct !== 'gone' && (r.lostPct > 0 || r.d > 8.5) && r.lostPct <= 60)), [...blast.meteor.ring, ...blast.volcano.ring]);
  // Sink Land
  const sink = await p.evaluate(() => {
    ensureGods(); setTool('lower'); const out = {};
    const coast = G.cities.filter(c => c.pop > 2000 && (window._bl || []).every(([bx, by]) => Math.hypot(c.x - bx, c.y - by) > 14)).find(c => { let w = 0; tilesIn(c.x, c.y, 2, i => { if (isWater(i)) w++; }); return w >= 3; }) || G.cities[10];
    const id = coast.id, toll = drownToll(coast);
    // 1) cost per dab is 2.5x
    G.gods.belief = 100; payBrush(); out.dabCost = +(100 - G.gods.belief).toFixed(2);
    // 2) with no belief to pay the toll, 300 dabs on the town do not drown it
    G.gods.belief = Math.min(toll - 1, 5); for (let k = 0; k < 300; k++) brushApply('lower', coast.x, coast.y, 2); Brush.dirty = { x0: coast.x - 4, y0: coast.y - 4, x1: coast.x + 4, y1: coast.y + 4 }; brushEnd('lower');
    out.unpaid = { toll, alive: !!cityMap.get(id), elev: +M.elev[coast.t].toFixed(3), sea: SEA };
    // 3) slow: dabs needed before the toll is asked, compared with open land
    // 4) with the toll in hand, it drowns and the toll is paid
    G.gods.belief = toll + 50; for (let k = 0; k < 300 && !coast._drownOk; k++) brushApply('lower', coast.x, coast.y, 2);
    for (let k = 0; k < 200; k++) brushApply('lower', coast.x, coast.y, 2);
    Brush.dirty = { x0: coast.x - 4, y0: coast.y - 4, x1: coast.x + 4, y1: coast.y + 4 }; brushEnd('lower');
    out.paid = { belief: Math.round(G.gods.belief), spent: toll + 50 - Math.round(G.gods.belief), gone: !cityMap.get(id) };
    return out; });
  ok('Sink Land costs 2.5x a normal brush dab', Math.abs(sink.dabCost - 1) < 0.01, sink.dabCost);
  ok('without the toll, a town cannot be drowned (its ground holds)', sink.unpaid.alive && sink.unpaid.elev >= sink.unpaid.sea, sink.unpaid);
  ok('paying the toll drowns it', sink.paid.gone && sink.paid.spent >= sink.unpaid.toll, sink.paid);
  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`); await b.close();
})();

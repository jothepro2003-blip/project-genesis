// Patch 4b.1: sandbox has no waits or caps for the player; a god's meteor treats every town the same (no sinking).
const { chromium } = require('playwright'); const path = require('path');
const res = []; const ok = (n, c, d) => { res.push(c); console.log((c ? 'PASS | ' : 'FAIL | ') + n + ' | ' + JSON.stringify(d)); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4004, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none', disasters: false, catastrophes: false }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 300) simTick(); G._actor = 0; });
  ok('sandbox: Fortify the same small town again and again, straight to Grandmaster (Master and Grandmaster added in 5b)', ...await p.evaluate(() => { const c = G.cities.filter(c => c.sc <= 2).sort((a, b) => b.pop - a.pop)[0]; const tiers = []; for (let k = 0; k < 8; k++) { Powers.fortify(c); tiers.push(defTier(c)); } return [tiers[tiers.length - 1] === DEF_TIER_MAX, { size: SIZE_N[c.sc], tiers }]; }));
  ok('sandbox: Call to Arms twice in the same year', ...await p.evaluate(() => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; const civ = civOf(c); const a1 = Powers.callArms(civ); const a2 = Powers.callArms(civ); return [a1 !== false && a2 !== false, { a1, a2 }]; }));
  ok('sandbox: missions and shrines have no cap', ...await p.evaluate(() => [missionCap() >= 99 && shrineCap() >= 99 && missionCap(RIVAL) < 99, { you: missionCap(), rival: missionCap(RIVAL) }]));
  ok('sandbox: meteor and volcano have no cooldown', ...await p.evaluate(() => { pay(YOU, 'meteor'); return [cdLeft(YOU, 'meteor') === 0 && canPay(YOU, 'meteor') && canPay(YOU, 'volcano'), {}]; }));
  const met = await p.evaluate(async () => {
    const out = []; const cs = G.cities.slice().sort((a, b) => a.pop - b.pop);
    for (const q of [0.1, 0.25, 0.45, 0.65, 0.85, 0.98]) { const c = cs[Math.floor(q * (cs.length - 1))]; if (!cityMap.get(c.id)) continue; const p0 = c.pop, id = c.id;
      Powers.meteor(c.x, c.y); for (let k = 0; k < 120 && R.parts.some(x => x.t === 'meteor'); k++) { drawWorld(0.03); await new Promise(r => setTimeout(r, 0)); }
      const c1 = cityMap.get(id); out.push({ n: c.name, pop: Math.round(p0), lost: c1 ? Math.round((1 - c1.pop / p0) * 100) : 'gone' }); }
    return out; });
  ok('meteor: every town hit dead-centre is destroyed, whatever its size (Patch 4b.3)', met.every(m => m.lost === 'gone'), met);
  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`); await b.close();
})();

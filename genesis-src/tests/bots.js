// usage: node bots.js <strategies comma> <seeds> <years> [rival]
const { chromium } = require('playwright');
const strats = (process.argv[2] || 'passive,spam,champion').split(','), nSeeds = +(process.argv[3] || 4), years = +(process.argv[4] || 300), rivalArg = process.argv[5] || 'cycle';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  const pers = ['wrathful', 'trickster', 'benevolent', 'cunning'];
  const res = [];
  for (const strat of strats) for (let s = 0; s < nSeeds; s++) {
    const rival = rivalArg === 'cycle' ? pers[s % 4] : rivalArg;
    const r = await p.evaluate(([strat0, seed, years, rival, goal, diff]) => {
      const faith = strat0 === 'faith', strat = faith ? 'smart' : strat0;
      closeModal(); setSpeed(0);
      newGame({ seed, size: 'small', type: 'continents', civs: 7, rival, goal, difficulty: diff }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0);
      G.gods.choosing = true;
      // everyone picks the second-largest tribe at random-ish: deterministic choice = a random tribe
      choosePeople(pick(alive().filter(c => !c.horde)));
      const trace = []; let spent = 0, b40 = ''; G._noCards = true;
      const myFaithCities = () => G.cities.filter(c => cityGod(c) === YOU);
      for (let y = 0; y < years && !G.gods.outcome; y++) {
        for (let m = 0; m < 12; m++) simTick();
        const gs = G.gods; const me = peopleOf(YOU);
        for (const pr of gs.prayers.slice()) { if ((strat === 'champion' || strat === 'smart') && gs.belief >= powerCost(pr.k) + 40) answerPrayer(pr.id, true); else if (strat !== 'passive') ignorePrayer(pr.id, false); }
        if (y === 40) b40 = Math.round(gs.belief) + '/' + Math.round(gs.income);
        if (strat === 'spam') { // prophet into the biggest cities not of your faith, as often as affordable
          while (gs.belief >= POWER_COST.prophet) { const t = G.cities.filter(c => cityGod(c) !== YOU && !civOf(c).horde).sort((a, b) => b.pop - a.pop)[0]; if (!t) break; const b0 = gs.belief; Powers.prophet(t); if (gs.belief === b0) break; spent += b0 - gs.belief; }
        }
        if ((strat === 'champion' || strat === 'smart') && me) {
          const keep = 40; const B = () => gs.belief - keep;
          // protect: ward your people if rival preachers or plots are near; bless arms in war; heal/feed
          const rm = gs.missions.some(m => m.g === RIVAL && m.until > G.year && citiesOf(me.id).some(c => Math.abs(c.x - m.x) + Math.abs(c.y - m.y) <= MISSION_R));
          if (!isWarded(me.id) && (rm || G.year % 10 === 0) && B() >= POWER_COST.ward) Powers.ward(me);
          if (me._atWar && me.patronArms <= G.year && B() >= POWER_COST.blessArms) Powers.blessArms(me);
          // missionaries at the frontier: the biggest city not of your faith nearest your faith
          if (B() >= powerCost('prophet') && (strat === 'smart' || G.year % 3 === 0)) {
            const mine = myFaithCities();
            const t = G.cities.filter(c => cityGod(c) !== YOU && !civOf(c).horde).map(c => { let d = 1e9; for (const m of mine) d = Math.min(d, Math.abs(m.x - c.x) + Math.abs(m.y - c.y)); return [c, Math.sqrt(c.pop) / (1 + d / 5)]; }).sort((a, b) => b[1] - a[1])[0];
            if (t) Powers.prophet(t[0]);
          }
          // Round 2 tools: dispel omens against your people, fortify besieged cities, a decree, vassals, marches
          for (const o of (gs.omens || []).slice()) if (B() >= o.cost && (o.civ === me.id || (o.tgt.a && o.tgt.a.includes(me.id)))) dispelOmen(o.id);
          if (strat === 'smart') {
            if (!gs.decree || G.year - (gs.decreeY || 0) >= 10) setDecree(G.year < 60 ? 'expand' : me._atWar ? 'fortify' : 'crusade');
            const sg = citiesOf(me.id).find(c => G.tick - c.besieged < 12 && (c.fortY || 0) <= G.year); if (sg && B() >= POWER_COST.fortify) Powers.fortify(sg);
            if (!isLocked('submit') && B() >= POWER_COST.submit) { const wk = alive().find(o => o !== me && !o.horde && o.vassalOf == null && !isChosen(o.id) && rel(me.id, o.id).met && milPower(me) >= milPower(o) * 2.5); if (wk && B() >= powerCost('submit')) Powers.submit(me, wk); }
            if (G.year % 8 === 0 && B() >= POWER_COST.march + 20) {
              const src = citiesOf(me.id).sort((a, b) => b.pop - a.pop)[0];
              const tg = src && G.cities.filter(c => c.civ !== me.id && !civOf(c).horde && !inCradle(c.civ) && civOf(c).vassalOf !== me.id && milPower(civOf(c)) < milPower(me) * 0.8).map(c => [c, Math.abs(c.x - src.x) + Math.abs(c.y - src.y)]).sort((a, b) => a[1] - b[1])[0];
              if (tg && tg[1] < 25) Powers.march(src, tg[0]);
            }
          }
          // an engaged player also wins land: war on a weaker neighbour, with blessed arms
          if (strat === 'smart' && !me._atWar && G.year % 12 === 0 && B() >= POWER_COST.war + POWER_COST.blessArms) {
            const v = alive().filter(o => o !== me && !o.horde && rel(me.id, o.id).met && rel(me.id, o.id).border > 0 && milPower(o) * 1.3 < milPower(me)).sort((a, b) => milPower(a) - milPower(b))[0];
            if (v) { Powers.war(me, v); Powers.blessArms(me); }
          }
          // Patch 3.3: buy scripture, keep shrines where they reach the most unconverted cities
          if (faith) {
            const S = SCRIPTURE[gs.scripture || 0]; if (S && mainFaith(YOU) >= 0 && gs.belief >= S.cost + 70) buyScripture();
            if (gs.shrines.filter(sh => shrineLive(sh)).length < shrineCap() && B() >= POWER_COST.shrine + 30) {
              const sc = c => G.cities.filter(o => cityGod(o) !== YOU && Math.abs(o.x - c.x) + Math.abs(o.y - c.y) <= SHRINE_R).reduce((t, o) => t + Math.sqrt(o.pop), 0);
              const t = myFaithCities().filter(c => !gs.shrines.some(sh => sh.c === c.id && shrineLive(sh))).map(c => [c, sc(c)]).sort((a, b) => b[1] - a[1])[0];
              if (t && t[1] > 0) Powers.shrine(t[0]);
            }
          }
          // grow: golden age / enlighten your people now and then
          if (G.year % 15 === 7 && B() >= POWER_COST.golden) Powers.golden(me);
        }
        if (y % 25 === 24) trace.push(`${G.year}:${Math.round(gs.share[0] * 100)}/${Math.round(gs.share[1] * 100)}${gs.rival ? "b" + Math.round(gs.rival.belief) : ""}`);
      }
      const o = G.gods.outcome;
      return { strat: strat0, seed, rival, result: o ? (o.win ? 'WIN' : 'LOSS') + ' y' + o.y : 'none y' + G.year, why: o ? o.why.slice(0, 60) : '', trace: trace.join(' '), b40, conv: (G.gods.convY||0)+'/'+(G.gods.convR||0), vas: G.patron>=0 ? alive().filter(v=>v.vassalOf===G.patron).length : 0, myc: G.patron>=0 ? citiesOf(G.patron).length : 0, omens: G.gods.dispelled||0, firstHarm: G.gods.rival ? G.gods.rival.firstHarm : null, acts: G.gods.rival ? G.gods.rival.acts.length : 0 };
    }, [strat, 1000 + s * 77, years, rival, process.env.GOAL || 'dominion', process.env.DIFF || 'normal']);
    res.push(r); console.log(JSON.stringify(r));
  }
  const sum = {}; for (const r of res) { const k = r.strat; sum[k] = sum[k] || { WIN: 0, LOSS: 0, none: 0, yrs: [] }; const w = r.result.split(' ')[0]; sum[k][w]++; sum[k].yrs.push(r.result.split('y')[1]); }
  console.log(JSON.stringify(sum)); console.log('ERR', errs.slice(0, 4)); await b.close();
})();

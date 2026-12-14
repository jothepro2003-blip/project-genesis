const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
 p.on('pageerror', e => console.log('ERR', e.message, (e.stack||'').split('\n')[1]));
 await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
 for (const seed of [1077, 2001, 3003, 4004]) {
 const r = await p.evaluate((seed) => { closeModal(); newGame({ seed, size: 'small', type: 'continents', civs: 7, rival: 'cunning', goal: 'empire' }); buildTerrainCanvas(); afterLoadOrStart(); G._noCards = true; fateChooses(); setSpeed(0);
   const out = [];
   for (const Y of [15, 70, 160]) {
     while (G.year < Y) simTick();
     const me = peopleOf(YOU); if (!me) { out.push(Y + ': no people'); continue; }
     G.gods.belief = 500;
     // biggest own city, nearest foreign non-rival city
     const src = citiesOf(me.id).sort((a, b) => b.pop - a.pop)[0];
     const tgt = G.cities.filter(c => c.civ !== me.id && !civOf(c).horde && c.civ !== G.gods.rival.chosen).sort((a, b) => (Math.abs(a.x - src.x) + Math.abs(a.y - src.y)) - (Math.abs(b.x - src.x) + Math.abs(b.y - src.y)))[0];
     const tciv = tgt.civ, n0 = citiesOf(me.id).length;
     const _t = []; const ot = window.toast; window.toast = (m) => _t.push(String(m).slice(0, 120)); const res = Powers.march(src, tgt); window.toast = ot;
     const u = G.units.filter(u => u.order === tgt.id && !u.dead).pop();
     const s0 = u ? Math.round(u.soldiers) : 0;
     let took = null;
     for (let m = 0; m < 12 * 12 && took == null; m++) { simTick(); if (tgt.civ === me.id) took = G.year; }
     out.push(`${Y}: msg=${_t.join("|")} srcpop=${Math.round(src.pop)} res=${res} army=${s0} took=${took} tgtNow=${G.civs[tgt.civ]?.name} warOn=${atWar(me.id, tciv)} cities ${n0}->${citiesOf(me.id).length} faith=${cityGod(tgt)}`);
   }
   return out; }, seed);
 console.log(seed, '\n ' + r.join('\n '));
 }
 await b.close(); })();

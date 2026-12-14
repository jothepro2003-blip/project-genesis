// Patch 4a.2 checks: missions counter, vassal term and stripes, meteor/volcano cooldown and damage cap,
// dock memory, favourites, right-click menu, steward.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  const R0 = await p.evaluate(() => { closeModal(); newGame({ seed: 4004, size: 'small', type: 'continents', civs: 7, goal: 'dominion' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true;
    G.gods.choosing = true; const me = alive().filter(c => !c.horde).sort((a, b) => b.st.pop - a.st.pop)[0]; choosePeople(me);
    for (let i = 0; i < 12 * 305; i++) simTick(); if (!peopleOf(YOU)) setPatron(alive().filter(c => !c.horde).sort((a, b) => b.st.pop - a.st.pop)[0]); return { year: G.year }; });
  await p.waitForTimeout(2500);
  const out = [];
  const ok = (n, v, d) => { out.push(`${v ? 'PASS' : 'FAIL'} | ${n} | ${JSON.stringify(d)}`); };
  // 1 missions counter on the Prophet button
  let r = await p.evaluate(() => { G.gods.belief = 5000; updateAfford(); const bt = document.querySelector('#tools [data-tool="prophet"] .mc'); return { txt: bt && bt.textContent, line: missionsLine() }; });
  ok('Prophet button shows missions used of the cap', r.txt && /^\d+\/\d+$/.test(r.txt), r);
  // 2 vassal term
  r = await p.evaluate(() => { const me = peopleOf(YOU), v = alive().find(o => o !== me && !o.horde && o.vassalOf == null); v.vassalOf = me.id; v.vassalY = G.year - VASSAL_YEARS; vassalYear(); return { freed: v.vassalOf == null, left: vassalYearsLeft(v) }; });
  ok('a vassal is released after 450 years', r.freed, r);
  r = await p.evaluate(() => { const me = peopleOf(YOU), v = alive().find(o => o !== me && !o.horde && o.vassalOf == null); v.vassalOf = me.id; v.vassalY = G.year; select('civ', v.id); renderPanel(true); const html = document.querySelector('#pbody').innerHTML; return { shows: /Vassal of/.test(html), left: vassalYearsLeft(v) }; });
  ok('the nation panel says whose vassal it is and for how long', r.shows && r.left === 450, r);
  // 3 meteor cooldown and cap
  await p.evaluate(() => { G.gods.belief = 5000; const c = G.cities.filter(c => c.civ !== peopleOf(YOU).id).sort((a, b) => b.pop - a.pop)[0]; window._m = { pop0: c.pop, id: c.id }; G._actor = 0; Powers.meteor(c.x, c.y); setSpeed(1); });
  await p.waitForTimeout(4000);
  r = await p.evaluate(() => { setSpeed(0); const after = cityMap.get(_m.id), pop0 = _m.pop0; const left = cdLeft(YOU, 'meteor'); const b0 = G.gods.belief; const c = after || G.cities[0]; const again = Powers.meteor(c.x + 3, c.y);
    return { pop0: Math.round(pop0), after: after ? Math.round(after.pop) : 'destroyed', lostPct: after ? Math.round((1 - after.pop / pop0) * 100) : 100, hurt: after ? after.hist.slice(-2) : [], left, again, paid: b0 - G.gods.belief }; });
  ok('a god-cast meteor dead-centre destroys even a big city (Patch 4b.3)', r.after === 'destroyed' && r.pop0 > 5000, r);
  ok('meteor then waits 63 years', r.left >= 60 && r.again === 'nobelief' && r.paid === 0, r);
  r = await p.evaluate(() => { updateAfford(); const e = document.querySelector('#tools [data-tool="meteor"] .cdn'); return { badge: e && e.textContent }; });
  ok('the Meteor button shows the countdown', /^⏳6\dy$/.test(r.badge || ''), r);
  // 4 dock: group button picks last tool
  r = await p.evaluate(() => { setTool('quake'); setTool('inspect'); const g = document.querySelector('.dgroup[data-group="Wrath"] .dgbtn'); g.querySelector('.tl').click(); return { tool: UI.tool, tray: UI.tray || null }; });
  ok('one click on a dock group picks your last tool from it', r.tool === 'quake' && !r.tray, r);
  r = await p.evaluate(() => { const g = document.querySelector('.dgroup[data-group="Wrath"] .dgbtn'); g.querySelector('.tl').click(); const t1 = UI.tray; closeTray(); return { tray: t1 }; });
  ok('clicking it again opens the tray', r.tray === 'Wrath', r);
  // 5 favourites
  r = await p.evaluate(() => { localStorage.removeItem('genesis.favs'); UI.favs = []; toggleFav('smite'); toggleFav('heal'); setTool('inspect'); window.dispatchEvent(new KeyboardEvent('keydown', { key: '@', code: 'Digit2', shiftKey: true })); return { favs: UI.favs.slice(), tool: UI.tool, buttons: document.querySelectorAll('#favs .fav').length }; });
  ok('favourites pin and Shift+2 picks the second', r.tool === 'heal' && r.buttons === 2, r);
  // 6 right-click menu
  r = await p.evaluate(() => { setTool('inspect'); const c = G.cities.filter(c => c.civ !== peopleOf(YOU).id).sort((a, b) => b.pop - a.pop)[0]; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 10; R.fly = null; drawWorld(0.016); const [sx, sy] = w2s(c.x + 0.5, c.y + 0.5);
    openCtxMenu(sx, sy); const m = document.querySelector('#ctxmenu'); const items = [...m.querySelectorAll('.ctxi')].map(b => b.textContent);
    const rv = [...m.querySelectorAll('.ctxi')].find(b => /Incite Revolt/.test(b.textContent)); const al = [...m.querySelectorAll('.ctxi')].find(b => /Ally them/.test(b.textContent));
    G.gods.belief = 5000; const b0 = G.gods.belief; rv.click(); const paid = b0 - G.gods.belief;
    return { n: items.length, hasRevolt: !!rv, hasAlly: !!al, paid, toolAfter: UI.tool, open: !!document.querySelector('#ctxmenu') }; });
  ok('right-click lists powers for the city and nation, with "Ally them with your people"', r.hasRevolt && r.hasAlly && r.n > 10, r);
  ok('choosing one acts at once and puts the power back down', r.paid > 0 && r.toolAfter === 'inspect' && !r.open, r);
  // 7 steward
  r = await p.evaluate(() => { setSteward('balanced'); G.gods.belief = 800; const b0 = G.gods.belief, d0 = G.deeds.length; for (let i = 0; i < 12 * 10; i++) simTick(); return { spent: Math.round(b0 + 0 - G.gods.belief), deeds: G.deeds.length - d0, steward: G.gods.steward }; });
  ok('the steward spends belief and acts over 10 years', r.deeds > 0 || r.spent > 0, r);
  r = await p.evaluate(() => { UI.tab = 'god'; renderPanel(true); return { has: /Steward/.test(document.querySelector('#pbody').innerHTML) }; });
  ok('the God tab has the steward switch', r.has, r);
  console.log(out.join('\n')); console.log('ERR', JSON.stringify(errs)); await b.close();
})();

const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '../../ProjectGenesis.html')).href + ''); await p.waitForTimeout(800);
  const out = [];
  const chk = (n, ok, d) => { out.push(`${ok ? 'PASS' : 'FAIL'} | ${n} | ${d || ''}`); };
  await p.evaluate(() => { closeModal(); newGame({ seed: 1077, size: 'small', type: 'continents', civs: 7, rival: 'wrathful', goal: 'dominion' }); buildTerrainCanvas(); afterLoadOrStart(); startChoosing(); });
  await p.waitForTimeout(300);
  let r = await p.evaluate(() => ({ view: UI.cf.view, choosing: G.gods.choosing, lockedSmite: document.querySelector('#tools [data-tool="smite"]').classList.contains('locked'), lockedHeal: document.querySelector('#tools [data-tool="heal"]').classList.contains('locked') }));
  await p.evaluate(() => updateAfford());
  r = await p.evaluate(() => ({ view: UI.cf.view, lockedSmite: document.querySelector('#tools [data-tool="smite"]').classList.contains('locked'), lockedHeal: document.querySelector('#tools [data-tool="heal"]').classList.contains('locked'), meteorTitle: document.querySelector('#tools [data-tool="meteor"]').title.slice(0, 40) }));
  chk('contest opens on Your story', r.view === 'story', r.view);
  chk('smite locked, heal open in Dawn', r.lockedSmite && !r.lockedHeal, JSON.stringify(r));
  await p.evaluate(() => { fateChooses(); });
  r = await p.evaluate(() => { const b0 = G.gods.belief; const c = G.cities.find(c => c.civ !== G.patron); const res = Powers.smite(c); return { res, spent: b0 - G.gods.belief }; });
  chk('locked smite refused, nothing spent', r.res === 'nobelief' && r.spent === 0, JSON.stringify(r));
  r = await p.evaluate(() => { setTool('meteor'); return UI.tool; });
  chk('locked tool cannot be picked', r !== 'meteor', r);
  // cradle: war on chosen refused
  r = await p.evaluate(() => { const o = alive().find(c => c.id !== G.patron && !c.horde); const w = declareWar(o.id, G.patron, { k: 'conquest', t: 'test' }); return !!w; });
  chk('Cradle: no war on your people before 60', r === false);
  // open the dock tray to show locks
  await p.click('.dgroup[data-group="Wrath"] .dgbtn'); await p.waitForTimeout(200);
  await p.screenshot({ path: 'out/ag_locked.png' });
  await p.evaluate(() => closeTray());
  // run to 61: age card appears
  await p.evaluate(() => { setSpeed(0); while (G.year < 61) simTick(); });
  r = await p.evaluate(() => { const T = () => document.querySelector('#godcard .gc-h')?.textContent || ''; let n = 0; while (UI.cardOpen && !/Kings/.test(T()) && n++ < 8) nextCard(); return { open: UI.cardOpen, title: T(), speed: UI.speed, q: UI.cardQ.length }; });
  chk('Age of Kings card shown', r.open && /Kings/.test(r.title || ''), JSON.stringify(r));
  await p.screenshot({ path: 'out/ag_card.png' });
  await p.evaluate(() => { while (UI.cardOpen) nextCard(); });
  r = await p.evaluate(() => { const o = alive().find(c => c.id !== G.patron && !c.horde && c.id !== G.gods.rival.chosen); return !!declareWar(o.id, G.patron, { k: 'conquest', t: 'test' }); });
  chk('after 60 your people can be attacked', r === true);
  // prayers: tray, no slowdown
  r = await p.evaluate(() => { const civ = peopleOf(YOU); let pr = null; for (let k = 0; k < 30 && !pr; k++) pr = makePrayer(civ); if (pr) G.gods.prayers.push(pr); updatePrayerTray(); return { n: G.gods.prayers.length, shown: document.querySelector('#prayers').classList.contains('show') }; });
  chk('prayer tray shows', r.shown && r.n > 0, JSON.stringify(r));
  await p.evaluate(() => { setSpeed(2); }); await p.waitForTimeout(1500);
  r = await p.evaluate(() => ({ tps: UI.effTPS, speed: UI.speed }));
  chk('time not slowed by an open prayer', r.tps > 6, JSON.stringify(r));
  await p.evaluate(() => { setSpeed(0); UI.tab = 'god'; renderPanel(true); UI.cf.view = 'story'; renderChronicle(true); });
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'out/ag_tray_story.png' });
  r = await p.evaluate(() => { const n = G.gods.prayers.length; G.gods.belief = 500; setAutoPray(true); return { before: n, after: G.gods.prayers.length, answered: G.gods.answered }; });
  chk('auto-answer clears affordable prayers', r.after < r.before || r.before === 0, JSON.stringify(r));
  r = await p.evaluate(() => { const ys = G.gods.prayers.length; G.gods.prayers.push(Object.assign(makePrayer(peopleOf(YOU)) || { k: 'heal', civId: G.patron, civ: G.patron, icon: '', text: 'x', id: 999, cost: 25 }, { until: G.year })); setAutoPray(false); G.gods.belief = 0; const ig = G.gods.ignored; prayerYear(); return { ignored: G.gods.ignored - ig }; });
  chk('prayers expire in game years', r.ignored >= 1, JSON.stringify(r));
  // story filter: an unrelated event is hidden
  r = await p.evaluate(() => { const rel = new Set([G.patron, G.gods.rival.chosen]); const other = G.civs.find(c => c.alive && !c.horde && !rel.has(c.id) && civGod(c) == null); if (!other) return 'none'; return storyOK({ cat: 'war', civs: [other.id] }) === false && storyOK({ cat: 'war', civs: [G.patron] }) === true; });
  chk('story filter', r === true || r === 'none', String(r));
  // Empire: no switching
  await p.evaluate(() => { closeModal(); newGame({ seed: 2001, size: 'small', type: 'continents', civs: 7, rival: 'benevolent', goal: 'empire' }); buildTerrainCanvas(); afterLoadOrStart(); fateChooses(); while (UI.cardOpen) nextCard(); });
  r = await p.evaluate(() => { const me = G.patron; const o = alive().find(c => c.id !== me && !c.horde && c.id !== G.gods.rival.chosen); o.religion = G.civs[me].religion; return { ok: choosePeople(o), patron: G.patron === me }; });
  chk('Empire: cannot switch people', !r.ok && r.patron, JSON.stringify(r));
  r = await p.evaluate(() => { while (G.year < 110) simTick(); while (UI.cardOpen) nextCard(); const me = G.civs[G.patron]; for (const c of citiesOf(me.id).slice()) destroyCity(c, 'test'); for (let m = 0; m < 24; m++) simTick(); return { outcome: G.gods.outcome && G.gods.outcome.why }; });
  chk('Empire: people lost after 100 = defeat', r.outcome && /Empire/.test(r.outcome), JSON.stringify(r));
  await p.evaluate(() => { while (UI.cardOpen) nextCard(); closeModal(); });
  // sandbox: nothing locked
  await p.evaluate(() => { newGame({ seed: 5, size: 'small', type: 'continents', civs: 7, rival: 'none', sandbox: true }); buildTerrainCanvas(); afterLoadOrStart(); updateAfford(); });
  r = await p.evaluate(() => ({ locked: document.querySelectorAll('#tools .tool.locked').length, meteor: isLocked('meteor') }));
  chk('sandbox: nothing locked', r.locked === 0 && !r.meteor, JSON.stringify(r));
  console.log(out.join('\n')); console.log('ERR', errs); await b.close();
})();

const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  const out = []; const chk = (n, ok, d) => out.push(`${ok ? 'PASS' : 'FAIL'} | ${n} | ${d || ''}`);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4004, size: 'small', type: 'continents', civs: 7, rival: 'wrathful', goal: 'empire' }); buildTerrainCanvas(); afterLoadOrStart(); fateChooses(); setSpeed(0); G._noCards = true; while (G.year < 75) simTick(); G._noCards = false; G.gods.belief = 600; });
  // March by clicking: own city, then a foreign city
  const pick = await p.evaluate(() => { const me = peopleOf(YOU); const src = citiesOf(me.id).sort((a, b) => b.pop - a.pop)[0]; const tgt = G.cities.filter(c => c.civ !== me.id && !civOf(c).horde && !inCradle(c.civ) && (c.garrison || 0) + c.pop * 0.035 < 60 && citiesOf(c.civ).length <= 8 && findPath(src.t, c.t, me.mods.naval, 16000)).sort((a, b) => (Math.abs(a.x - src.x) + Math.abs(a.y - src.y)) - (Math.abs(b.x - src.x) + Math.abs(b.y - src.y)))[0];
    R.cam.x = (src.x + tgt.x) / 2 + 0.5; R.cam.y = (src.y + tgt.y) / 2 + 0.5; R.cam.z = 9; R.fly = null; return { src: src.id, tgt: tgt.id }; });
  await p.waitForTimeout(300);
  const scr = await p.evaluate(({ src, tgt }) => { const f = c => { const r = R.cv.getBoundingClientRect(); const [sx, sy] = w2s(c.x + 0.5, c.y + 0.5); return [sx + r.left, sy + r.top]; }; return { a: f(cityMap.get(src)), b: f(cityMap.get(tgt)) }; }, pick);
  await p.evaluate(() => setTool('march'));
  await p.mouse.click(scr.a[0], scr.a[1]); await p.waitForTimeout(150);
  const hint = await p.evaluate(() => $('#hintText').textContent);
  chk('March: first click picks the source', /Marching from/.test(hint), hint.slice(0, 80));
  await p.mouse.click(scr.b[0], scr.b[1]); await p.waitForTimeout(150);
  let r = await p.evaluate(({ tgt }) => { const u = G.units.find(u => u.order === tgt && !u.dead); return { army: u ? Math.round(u.soldiers) : 0, war: !!u && atWar(u.civ, cityMap.get(tgt).civ) }; }, pick);
  chk('March: second click sends an army and declares war', r.army > 0 && r.war, JSON.stringify(r));
  await p.evaluate(() => { setSpeed(0); for (let m = 0; m < 6; m++) simTick(); });
  await p.screenshot({ path: __dirname + '/out/r2_march.png' });
  r = await p.evaluate(({ tgt }) => { for (let m = 0; m < 120 && cityMap.get(tgt).civ !== G.patron; m++) simTick(); const c = cityMap.get(tgt); return { taken: c.civ === G.patron, faith: cityGod(c), peopleFaith: civGod(peopleOf(YOU)), myFaith: mainFaith(YOU) }; }, pick);
  chk('March takes the city; Holy War converts it (when its people\'s state faith is a god\'s)', r.taken && (r.peopleFaith == null || r.faith === r.peopleFaith), JSON.stringify(r));
  // fortify, barracks, sanctuary
  r = await p.evaluate(() => { const me = peopleOf(YOU); G.gods.belief = 600; const c = citiesOf(me.id).sort((a, b) => b.pop - a.pop)[0]; const w0 = c.b.walls, b0 = c.b.barracks || 0, t0 = defTier(c), capd = t0 >= defTierCap(c); const f = Powers.fortify(c), bb = Powers.barracks(c), s = Powers.sanctuary(c); return { f, bb, s, walls: [w0, c.b.walls], barr: [b0, c.b.barracks], sanct: c.sanct, sc: c.sc, fortY: (c.fortY || 0) - G.year, tier: [t0, defTier(c)], capd }; });
  chk('Fortify / Barracks / Sanctuary', (r.capd ? r.f === false : r.f !== false && r.tier[1] === r.tier[0] + 1) && (r.bb !== false ? r.barr[1] === r.barr[0] + 1 : r.sc < 2) && (r.s !== false ? r.sanct === 0 : r.sc < 3), JSON.stringify(r));
  // decree
  r = await p.evaluate(() => { const a = setDecree('crusade'), b = setDecree('prosper'); return { a, b, d: G.gods.decree }; });
  chk('Decree set, and locked for 10 years', r.a && !r.b && r.d === 'crusade', JSON.stringify(r));
  // submission
  r = await p.evaluate(() => { const me = peopleOf(YOU); G.gods.belief = 600; const weak = alive().filter(o => o !== me && !o.horde && !isChosen(o.id) && rel(me.id, o.id).met).sort((a, b) => milPower(a) - milPower(b))[0]; if (!weak) return 'none'; const strong = milPower(me) >= milPower(weak) * 2.5; const ok = Powers.submit(me, weak); return { strong, ok: ok !== false, vassal: weak.vassalOf === me.id, faith: civGod(weak), lordFaith: civGod(me), cost: powerCost('submit') }; });
  chk('Submission: works only when strong enough; vassal takes its overlord\'s faith', r === 'none' || (r.strong ? r.vassal && r.faith === r.lordFaith : !r.vassal), JSON.stringify(r));
  // omen: force the rival to aim a plague at your people, check the tray and dispel
  r = await p.evaluate(() => { while (G.year < 160) simTick(); const me = peopleOf(YOU); const c = citiesOf(me.id).sort((a, b) => b.pop - a.pop)[0]; delete G.gods.wards[me.id]; G.gods.rival.belief = 600; G.gods._prepaid = false; const ok = rivalAct('plague', c, 'test', 'test plague'); updatePrayerTray(); return { ok, omens: G.gods.omens.length, tray: !!document.querySelector('#prayers .pt-r.om'), card: UI.cardOpen }; });
  chk('Rival blow becomes an omen in the tray', r.ok && r.omens >= 1 && r.tray, JSON.stringify(r));
  await p.evaluate(() => { let n = 0; while (UI.cardOpen && n++ < 10) { if (/omen/i.test(document.querySelector('#godcard .gc-h')?.textContent || '')) break; nextCard(); } });
  await p.screenshot({ path: __dirname + '/out/r2_omen_card.png' });
  await p.evaluate(() => { while (UI.cardOpen) nextCard(); UI.tab = 'god'; renderPanel(true); });
  await p.waitForTimeout(200);
  await p.screenshot({ path: __dirname + '/out/r2_tray_god.png' });
  r = await p.evaluate(() => { G.gods.belief = 600; const o = G.gods.omens[G.gods.omens.length - 1]; const ok = dispelOmen(o.id); return { ok, left: G.gods.omens.filter(x => x.id === o.id).length }; });
  chk('Dispel removes the omen', r.ok && r.left === 0, JSON.stringify(r));
  r = await p.evaluate(() => { const me = peopleOf(YOU); const c = citiesOf(me.id)[0]; G.gods.rival.belief = 600; rivalAct('plague', c, 't', 't'); const id = G.gods.omens[G.gods.omens.length - 1].id; G.gods.wards[me.id] = G.year + 12; const p0 = c.plague; for (let m = 0; m < 12 * 4; m++) simTick(); return { gone: !G.gods.omens.some(o => o.id === id), plagued: c.plague > 0 && !p0 }; });
  chk('A ward set in time turns the omen aside', r.gone && !r.plagued, JSON.stringify(r));
  // city steps
  r = await p.evaluate(() => ({ n: SIZE_N.length, t: SIZE_T.join(','), lbl: SIZE_N[sizeClass(3000)] }));
  chk('8 city sizes', r.n === 8 && r.lbl === 'Large Town', JSON.stringify(r));
  r = await p.evaluate(() => { const c = alive().map(c => temperOf(c)); return { kinds: [...new Set(c)].length, all: c.every(t => TEMPERS[t]) }; });
  chk('temperaments assigned', r.all && r.kinds >= 2, JSON.stringify(r));
  // barracks camps on the map: zoom on the city with barracks
  await p.evaluate(() => { G._noCards = true; while (UI.cardOpen) nextCard(); });
  await p.evaluate(() => { const c = G.cities.filter(c => c.civ === G.patron && c.b.barracks).sort((a, b) => b.b.barracks - a.b.barracks)[0] || citiesOf(G.patron)[0]; Powers.barracks(c); Powers.barracks(c); R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 12; R.fly = null; select('city', c.id); });
  await p.waitForTimeout(400);
  const cc = await p.evaluate(() => { const c = cityMap.get(R.sel.id); const [sx, sy] = w2s(c.x + .5, c.y + .5); return { sx, sy, n: c.b.barracks }; });
  chk('barracks camps: city has camps', cc.n >= 1, JSON.stringify(cc));
  await p.screenshot({ path: __dirname + '/out/r2_camps.png', clip: { x: cc.sx - 160, y: cc.sy - 120, width: 320, height: 240 } });
  // the hint box no longer covers the prayer/omen tray while a tool is picked
  await p.evaluate(() => { while (UI.cardOpen) nextCard(); const pr = makePrayer(peopleOf(YOU)); if (pr) G.gods.prayers.push(pr); else G.gods.prayers.push({ id: 999, k: 'favor', civ: G.patron, civId: G.patron, icon: '🙏', text: 'test prayer', cost: 10, until: G.year + 5 }); updatePrayerTray(); setTool('march'); }); await p.waitForTimeout(400);
  const ov = await p.evaluate(() => { const a = $('#hint').getBoundingClientRect(), t = $('#prayers').getBoundingClientRect(); const vis = $('#prayers').classList.contains('show') && getComputedStyle($('#prayers')).display !== 'none'; return { vis, overlap: vis && a.bottom > t.top && a.top < t.bottom && a.right > t.left && a.left < t.right }; });
  chk('hint box clear of the tray', !ov.overlap, JSON.stringify(ov));
  await p.screenshot({ path: __dirname + '/out/r2_hint_tray.png', clip: { x: 0, y: 40, width: 1000, height: 330 } });
  await p.evaluate(() => setTool('inspect'));
  console.log(out.join('\n')); console.log('ERR', errs); await b.close();
})();

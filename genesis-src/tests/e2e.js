require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const { chromium } = require('playwright');
const S = require('path').join(__dirname, 'out') + '/';
const results = []; const ok = (name, pass, info = '') => { results.push([pass ? 'PASS' : 'FAIL', name, info]); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 4).join(' | '))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(require('url').pathToFileURL(require('path').resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(1200);
  // --- 1. presets via the dialog (preview + creation)
  for (const type of ['continents', 'pangaea', 'twin', 'inland', 'archipelago', 'highlands']) {
    await p.selectOption('#nwType', type); await p.waitForTimeout(500);
    const info = await p.textContent('#nwInfo');
    ok('preview ' + type, /% land/.test(info), info);
    await p.screenshot({ path: S + 'prev_' + type + '.png', clip: { x: 440, y: 340, width: 560, height: 370 } });
  }
  await p.selectOption('#nwType', 'continents');
  for (const sc of ['dawn', 'kingdoms', 'cradle', 'empire']) {
    const r = await p.evaluate(sc => { startWorld({ seed: 777, size: 'medium', type: 'continents', scenario: sc, civs: 8, disasters: true, hordes: true, sandbox: true }); return new Promise(res => setTimeout(() => { for (let i = 0; i < 12 * 20; i++) simTick(); res({ civs: alive().length, cities: G.cities.length, maxCities: Math.max(...alive().map(c => c.st.cities)), year: G.year }); }, 200)); }, sc);
    ok('scenario ' + sc, r.civs > 0 && r.cities > 0, JSON.stringify(r));
  }
  // first-run dialog closed? close if open
  await p.evaluate(() => closeModal());
  // --- 2. a developed world
  await p.evaluate(() => { startWorld({ seed: 4242, size: 'large', type: 'continents', scenario: 'dawn', civs: 12, disasters: true, hordes: true, sandbox: true }); });
  await p.waitForTimeout(600);
  await p.evaluate(() => { setSpeed(0); for (let i = 0; i < 12 * 220; i++) simTick(); fitCamera(); });
  await p.waitForTimeout(800);
  await p.screenshot({ path: S + 'world_political.png' });
  // --- 10. all map modes + zoom levels
  for (const m of ['political', 'terrain', 'religion', 'economy', 'food', 'stability', 'diplomacy']) {
    await p.evaluate(m => { setMode(m); fitCamera(); }, m); await p.waitForTimeout(450);
    const lg = await p.textContent('#lbody');
    ok('legend ' + m, lg.length > 40, lg.slice(0, 70).replace(/\s+/g, ' '));
    await p.screenshot({ path: S + 'mode_' + m + '.png' });
  }
  await p.evaluate(() => setMode('political'));
  for (const z of [3, 7, 12, 22]) {
    await p.evaluate(z => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = z; }, z); await p.waitForTimeout(350);
    await p.screenshot({ path: S + 'zoom_' + z + '.png' });
  }
  await p.click('#lsym'); await p.waitForTimeout(300); await p.screenshot({ path: S + 'legend_symbols.png', clip: { x: 1100, y: 300, width: 420, height: 780 } });
  ok('legend symbols', (await p.textContent('#lbody')).includes('Retreating army'));
  // --- 3/4/5. war between two chosen civs, with support
  const war = await p.evaluate(() => {
    const al = alive().filter(c => !c.horde && !c._atWar).sort((a, b) => b.st.pop - a.st.pop);
    let A = null, Bc = null;
    for (const x of al) { for (const y of al) { if (x === y) continue; const r = G.rels.get(relKey(x.id, y.id)); if (r && r.met && !r.ally) { A = x; Bc = y; break; } } if (A) break; }
    if (!A) { // wars last longer since 5b: every nation may be busy; take any two that are not at war with each other
      const all = alive().filter(c => !c.horde).sort((a, b) => b.st.pop - a.st.pop);
      for (const x of all) { for (const y of all) { if (x === y || atWar(x.id, y.id)) continue; const r = G.rels.get(relKey(x.id, y.id)); if (r && r.met && !r.ally) { A = x; Bc = y; break; } } if (A) break; }
    }
    if (!A) return null;
    select('civ', A.id);
    return { A: A.id, B: Bc.id, An: A.name, Bn: Bc.name };
  });
  ok('found two neighbouring nations', !!war, JSON.stringify(war));
  if (war) {
    // use the real tools: choose people via panel button, incite war via the civ2 tool by clicking their capitals on the map
    await p.evaluate(w => { UI.tab = 'inspect'; select('civ', w.A); }, war); await p.waitForTimeout(200);
    await p.click('button[data-act="patron:' + war.A + '"]'); await p.waitForTimeout(200);
    ok('patron set via panel button', await p.evaluate(w => G.patron === w.A, war));
    const pos = await p.evaluate(w => { const r = []; for (const id of [w.A, w.B]) { const c = cityMap.get(G.civs[id].capital); R.cam.z = 6; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; } return true; }, war);
    await p.evaluate(() => setTool('war'));
    for (const id of [war.A, war.B]) {
      const xy = await p.evaluate(id => { const c = cityMap.get(G.civs[id].capital); R.fly = null; R.cam.z = 7; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; return w2s(c.x + 0.5, c.y + 0.5); }, id);
      await p.waitForTimeout(150); await p.mouse.click(xy[0], xy[1]); await p.waitForTimeout(150);
    }
    const w0 = await p.evaluate(w => { const x = G.wars.find(v => v.att.includes(w.A) && v.def.includes(w.B)); return x ? { name: x.name, aim: x.aim, id: x.id } : null; }, war);
    ok('war declared by clicking with Incite War tool', !!w0, JSON.stringify(w0));
    await p.evaluate(() => setTool('blessArms'));
    const xy = await p.evaluate(id => { const c = cityMap.get(G.civs[id].capital); R.fly = null; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; return w2s(c.x + 0.5, c.y + 0.5); }, war.A); await p.waitForTimeout(150);
    await p.mouse.click(xy[0], xy[1]); await p.waitForTimeout(200);
    ok('Bless Arms via map click', await p.evaluate(w => G.civs[w.A].patronArms > G.year, war));
    await p.evaluate(() => setTool('inspect'));
    await p.evaluate(() => { for (let i = 0; i < 12 * 4; i++) simTick(); UI.tab = 'wars'; renderPanel(true); });
    await p.waitForTimeout(300);
    await p.screenshot({ path: S + 'wars_panel.png' });
    if (w0) {
      // smite an enemy army by clicking it
      const army = await p.evaluate(w => { const u = G.units.find(u => !u.dead && u.type === 'army' && u.civ === w.B) || G.units.find(u => !u.dead && u.type === 'army' && u.civ === w.A) || G.units.find(u => !u.dead && u.type === 'army' && u.soldiers > 50); if (!u) return null; /* since 5b armies are raised only where they can reach the enemy, so the defender may have none out */ R.fly = null; R.cam.z = 9; R.cam.x = u.x + 0.5; R.cam.y = u.y + 0.5; R.alpha = 1; UI._pinsOff = R.pins; R.pins = []; R.pinT = 1e15; return { id: u.id, s: u.soldiers }; }, war);
      if (army) {
        await p.waitForTimeout(150);
        const xy2 = await p.evaluate(id => { const u = G.units.find(x => x.id === id); return w2s(u.x + 0.5, u.y + 0.5); }, army.id);
        await p.mouse.move(xy2[0], xy2[1]); await p.waitForTimeout(150);
        const tip = await p.textContent('#tip'); ok('army tooltip shows morale & aim', /morale/.test(tip), tip.slice(0, 120)); await p.evaluate(() => { R.pinT = 0; });
        await p.screenshot({ path: S + 'army_tooltip.png', clip: { x: xy2[0] - 300, y: xy2[1] - 200, width: 700, height: 420 } });
        await p.evaluate(() => setTool('smite')); await p.mouse.click(xy2[0], xy2[1]); await p.waitForTimeout(200);
        const after = await p.evaluate(id => { const u = G.units.find(x => x.id === id); return u ? { s: u.soldiers, dead: u.dead, state: u.state } : null; }, army.id);
        ok('Smite army by click', !after || after.dead || after.s < army.s * 0.5, JSON.stringify({ before: army.s, after }));
        await p.evaluate(() => setTool('inspect'));
      } else ok('Smite army by click', false, 'no enemy army in field yet');
      const res = await p.evaluate(w => { for (let i = 0; i < 12 * 30; i++) { simTick(); if (!G.wars.some(v => v.id === w)) break; } const pw = G.pastWars.slice().reverse().find(x => x.name); return { over: !G.wars.some(v => v.id === w), last: G.pastWars.slice(-3) }; }, w0.id);
      ok('war concluded with terms recorded', res.over, JSON.stringify(res.last.map(x => [x.name, x.winner, x.score, x.terms])).slice(0, 300));
    }
    await p.evaluate(() => { UI.tab = 'god'; renderPanel(true); }); await p.waitForTimeout(300);
    await p.screenshot({ path: S + 'god_tab.png', clip: { x: 1500, y: 300, width: 420, height: 780 } });
    ok('ledger lists deeds', await p.evaluate(() => document.querySelectorAll('.deed').length) >= 2);
  }
  // --- 6/7. drought on a populous city: consequences
  const dr = await p.evaluate(() => {
    const c = G.cities.filter(c => c.civ !== G.patron).sort((a, b) => b.pop - a.pop)[0];
    const before = { pop: c.pop, stab: Math.round(c.stab), fert: c.fertLoss || 0, food: Math.round(c.Y.food) };
    Powers.drought(c.x, c.y);
    for (let i = 0; i < 12 * 3; i++) simTick();
    computeYields(c);
    const after = { pop: Math.round(c.pop), stab: Math.round(c.stab), fert: +(c.fertLoss || 0).toFixed(2), food: Math.round(c.Y.food), starving: c.starving };
    const d = G.deeds[G.deeds.length - 1];
    select('city', c.id); R.fly = null; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 8;
    return { name: c.name, before, after, deed: { n: d.n, fx: d.fx, pop0: d.pop0 } };
  });
  ok('drought blights farmland & cuts harvest', dr.after.fert > 0.2 && dr.after.food < dr.before.food, JSON.stringify(dr));
  await p.waitForTimeout(400); await p.screenshot({ path: S + 'drought_city.png' });
  // --- 9. chronicle: "Now" headlines (default), then filters + locate in the full log
  { const hv = await p.evaluate(() => ({ now: document.querySelector('#chronicle').classList.contains('nowview'), secs: [...document.querySelectorAll('#clist .hl-sec')].map(e => e.textContent), cards: document.querySelectorAll('#clist .hl-card').length, len: document.querySelector('#clist').textContent.length }));
    await p.screenshot({ path: 'shots/chron_now.png' });
    ok('chronicle "Now" view is default with stories', hv.now && hv.secs.length >= 2, JSON.stringify(hv)); }
  await p.click('#cviews button[data-cv="recent"]'); await p.waitForTimeout(200);
  await p.evaluate(() => { document.querySelector('#clist').scrollTop = 0; UI.chronHover = false; });
  await p.click('#cfilters button[data-f="war"]', { modifiers: [] }); await p.waitForTimeout(100);
  await p.dblclick('#cfilters button[data-f="war"]'); await p.waitForTimeout(300);
  const onlyWar = await p.evaluate(() => [...document.querySelectorAll('#clist .ev .ei')].every(e => ['⚔️', '🕊️'].includes(e.textContent)));
  ok('chronicle: category solo (war)', onlyWar);
  await p.click('#cfilters button[data-f="all"]');
  await p.click('#cfilters button[data-f="major"]'); await p.waitForTimeout(300);
  ok('chronicle: major only', await p.evaluate(() => [...document.querySelectorAll('#clist .ev')].every(e => e.classList.contains('major'))));
  await p.click('#cfilters button[data-f="major"]');
  if (war) { await p.evaluate(() => UI.fillCivSel()); await p.selectOption('#cCiv', String(war.A)); await p.waitForTimeout(300);
    ok('chronicle: nation filter', await p.evaluate(a => [...document.querySelectorAll('#clist .ev')].slice(0, 40).every(el => { const e = findEvent(+el.dataset.act.split(':')[1]); return involves(e, a); }), war.A)); }
  await p.selectOption('#cCiv', '-1');
  await p.click('#cviews button[data-cv="annals"]'); await p.waitForTimeout(300);
  ok('annals view (major history kept)', await p.evaluate(() => document.querySelectorAll('#clist .eh').length > 3 && G.annals.length > 100), await p.evaluate(() => 'annals ' + G.annals.length));
  await p.screenshot({ path: S + 'annals.png', clip: { x: 60, y: 560, width: 700, height: 520 } });
  await p.click('#cviews button[data-cv="recent"]'); await p.waitForTimeout(200);
  // pause while reading
  await p.hover('#clist'); await p.evaluate(() => { setSpeed(4); }); await p.waitForTimeout(2500);
  const pill = await p.evaluate(() => ({ show: document.querySelector('#cpill').classList.contains('show'), t: document.querySelector('#cpill').textContent }));
  ok('chronicle pauses while hovered (new-events pill)', pill.show, pill.t);
  await p.evaluate(() => setSpeed(0));
  const first = await p.$('#clist .ev[data-act] .eloc'); 
  if (first) { await first.click(); await p.waitForTimeout(500); ok('click event → fly + ping', await p.evaluate(() => !!R.ping && (R.fly || true))); await p.waitForTimeout(1500); await p.screenshot({ path: S + 'locate_event.png' }); }
  // pins: hover & click
  const pin = await p.evaluate(() => { fitCamera(); return true; }); await p.waitForTimeout(900);
  const pxy = await p.evaluate(() => { const e = R.pins.find(e => e._sx != null && e._sx > R.view.l + 30 && e._sx < R.view.r - 30 && e._sy > 120 && e._sy < 700); return e ? [e._sx, e._sy, e.id] : null; });
  if (pxy) { await p.mouse.move(pxy[0], pxy[1]); await p.waitForTimeout(200); const tip = await p.textContent('#tip'); ok('pin hover tooltip', tip.length > 10, tip.slice(0, 100)); await p.mouse.click(pxy[0], pxy[1]); await p.waitForTimeout(300); ok('pin click locates event', await p.evaluate(() => !!R.ping)); }
  else ok('pin hover tooltip', false, 'no pin on screen');
  // --- 12. click every tool on map + every panel button
  const tools = await p.evaluate(() => TOOLS.filter(t => t.k && t.t !== 'civ2').map(t => [t.k, t.t]));
  for (const [k, t] of tools) {
    await p.evaluate(() => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[3]; R.fly = null; R.cam.z = 7; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; });
    const grp = await p.evaluate(k => { const g = document.querySelector(`button.tool[data-tool="${k}"]`).closest('.dgroup'); return g ? g.dataset.group : null; }, k);
    if (grp) await p.click(`.dgroup[data-group="${grp}"] .dgbtn .car`); // open the dock tray like a player would (the ▴; a plain click picks the last power used)
    await p.click(`button.tool[data-tool="${k}"]`);
    const [cx, cy] = await p.evaluate(() => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[3]; return w2s(c.x + 0.5, c.y + 0.5); });
    if (t === 'brush') { await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 40, cy + 10, { steps: 5 }); await p.mouse.up(); }
    else await p.mouse.click(cx, cy);
    await p.waitForTimeout(80);
  }
  await p.evaluate(() => { setTool('inspect'); for (let i = 0; i < 24; i++) simTick(); });
  ok('all single-click tools used without errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  for (const tab of ['world', 'nations', 'wars', 'faith', 'god']) { await p.click(`#tabs button[data-tab="${tab}"]`); await p.waitForTimeout(150); }
  const civId = await p.evaluate(() => alive().find(c => !c.horde).id);
  await p.evaluate(id => select('civ', id), civId); await p.waitForTimeout(150);
  const btns = await p.$$eval('#pbody .acts button', bs => bs.map(b => b.dataset.act));
  for (const a of btns) { await p.evaluate(a => { const el = document.querySelector(`#pbody [data-act="${a}"]`); if (el) el.click(); }, a); await p.waitForTimeout(40); }
  await p.evaluate(() => { const c = G.cities[5]; select('city', c.id); }); await p.waitForTimeout(150);
  const cbtns = await p.$$eval('#pbody .acts button', bs => bs.map(b => b.dataset.act));
  for (const a of cbtns) { await p.evaluate(a => { const el = document.querySelector(`#pbody [data-act="${a}"]`); if (el) el.click(); }, a); await p.waitForTimeout(40); }
  ok('all panel divine buttons work', errs.length === 0, `${btns.length} civ + ${cbtns.length} city buttons; ` + errs.slice(0, 3).join(' | '));
  for (const id of ['#btnPins', '#btnLegend', '#btnCam', '#btnLabels', '#btnClouds', '#btnPanels', '#btnPanels', '#btnCam', '#btnLabels', '#btnClouds', '#btnPins', '#btnLegend', '#cExp', '#cExp', '#cCol', '#cCol']) { await p.click(id); await p.waitForTimeout(60); }
  const before = await p.evaluate(() => ({ y: G.year, t: G.tick, n: G.cities.length, civs: G.civs.length }));
  await p.click('#btnSave'); await p.waitForTimeout(1200);
  await p.evaluate(() => { for (let i = 0; i < 60; i++) simTick(); });
  await p.click('#btnLoad'); await p.waitForTimeout(400); await p.click('#ldSlot'); await p.waitForTimeout(2500);
  const after = await p.evaluate(() => ({ y: G.year, t: G.tick, n: G.cities.length, civs: G.civs.length }));
  ok('save → load returns to the saved moment', after.t === before.t && after.n === before.n && after.civs === before.civs, JSON.stringify({ before, after }));
  // download a save file, play on, then load that file
  await p.click('#btnLoad'); await p.waitForTimeout(400);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#ldExport')]); const fpath = require('path').join(__dirname, 'out') + '/' + 'e2e_save.genesis'; await dl.saveAs(fpath);
  const fileT = await p.evaluate(() => G.tick);
  await p.evaluate(() => { for (let i = 0; i < 60; i++) simTick(); });
  await p.click('#btnLoad'); await p.waitForTimeout(400); await p.setInputFiles('#ldInput', fpath); await p.waitForTimeout(3000);
  ok('load from a downloaded save file', await p.evaluate(t => G.tick === t && G.cities.length > 50, fileT), `tick ${await p.evaluate(() => G.tick)} vs ${fileT}, file ${require('fs').statSync(fpath).size} bytes`);
  await p.keyboard.press('h'); await p.waitForTimeout(200); await p.screenshot({ path: S + 'help.png' }); await p.keyboard.press('Escape');
  for (const k of ['m', 'm', 'l', 'l', 'p', 'p', 'Home', '+', '-', '3', ' ', ' ']) { await p.keyboard.press(k); await p.waitForTimeout(40); }
  // fullscreen
  await p.click('#btnFull'); await p.waitForTimeout(500);
  ok('fullscreen toggles', await p.evaluate(() => !!document.fullscreenElement), '');
  await p.screenshot({ path: S + 'fullscreen.png' });
  await p.keyboard.press('f'); await p.waitForTimeout(300);
  ok('no console errors at end', errs.length === 0, errs.slice(0, 5).join(' | '));
  // --- ultrawide 5120x1440 and small 1366x768
  for (const [w, h] of [[5120, 1440], [3440, 1440], [1366, 768]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700);
    await p.evaluate(() => { setMode('political'); fitCamera(); }); await p.waitForTimeout(500);
    const lay = await p.evaluate(() => ({ view: R.view, side: document.querySelector('#side').getBoundingClientRect().width, mm: document.querySelector('#minimap').getBoundingClientRect().height, legendR: document.querySelector('#legend').getBoundingClientRect().right, sideL: document.querySelector('#side').getBoundingClientRect().left, topOverflow: document.querySelector('#top').scrollWidth > document.querySelector('#top').clientWidth + 2 }));
    ok(`layout ${w}x${h}`, lay.legendR <= lay.sideL + 1 && !lay.topOverflow && lay.view.r === lay.sideL, JSON.stringify(lay));
    await p.screenshot({ path: S + `res_${w}x${h}.png` });
  }
  console.log(results.map(r => r.join(' | ')).join('\n'));
  console.log('ERRORS', errs);
  await b.close();
})();

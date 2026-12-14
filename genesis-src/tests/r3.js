// Round 3 checks: nation cap, defence ranks, nukes (by clicks), fallout, nuclear winter, catastrophes, goal rules.
const { chromium } = require('playwright');
const path = require('path');
require('fs').mkdirSync(path.join(__dirname, 'out'), { recursive: true });
const OUT = f => path.join(__dirname, 'out', f);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(800);
  const out = []; const chk = (n, ok, d) => out.push(`${ok ? 'PASS' : 'FAIL'} | ${n} | ${d || ''}`);

  // new-world dialog: the two new settings
  await p.evaluate(() => { closeModal(); showNewWorld(false); });
  await p.waitForTimeout(300);
  let r = await p.evaluate(() => ({ max: !!$('#nwMaxCivs'), cata: !!$('#nwCata'), desc: ($('#nwMaxD') || {}).textContent }));
  chk('New world: Most nations and Great catastrophes settings', r.max && r.cata && /nations at once/.test(r.desc || ''), JSON.stringify(r));
  await p.screenshot({ path: OUT('r3_newworld.png') });
  await p.evaluate(() => closeModal());

  // nation cap
  r = await p.evaluate(() => { newGame({ seed: 777, size: 'medium', type: 'continents', civs: 6, maxCivs: 6, sandbox: true, goal: 'none' }); afterLoadOrStart(); setSpeed(0); G._noCards = true; let mx = 0; while (G.year < 350) { simTick(); mx = Math.max(mx, nationCount()); } return { cap: nationCap(), max: mx, now: nationCount(), founded: G.civs.length }; });
  chk('Nation cap holds (hordes that settle may add one or two)', r.cap === 6 && r.max <= 8, JSON.stringify(r));

  // contest world for the rest
  await p.evaluate(() => { newGame({ seed: 4004, size: 'small', type: 'continents', civs: 7, rival: 'wrathful', goal: 'empire' }); buildTerrainCanvas(); afterLoadOrStart(); fateChooses(); setSpeed(0); G._noCards = true; while (G.year < 320) simTick(); G.gods.belief = 5000; G.gods.rival.next = 1e9; G.gods.omens = []; closeModal(); });
  r = await p.evaluate(() => ({ asc: [ASC_YEARS, ASC_FROM], target: GOALS.empire.target }));
  chk('Longer matches: hold 80 years from year 220; Empire 35%', r.asc[0] === 80 && r.asc[1] === 220 && r.target === 0.35, JSON.stringify(r));

  // defence ranks
  r = await p.evaluate(() => { if (!citiesOf(G.patron).length) setPatron(G.civs.filter(c => c.alive && !c.horde).sort((a, b) => b.st.pop - a.st.pop)[0]); /* this seeded history can now end with your people gone by year 320 */ const cs = citiesOf(G.patron).sort((a, b) => b.pop - a.pop); const c = cs.find(x => defTier(x) < defTierCap(x) - 1) || cs[0]; /* since 5b nations build towers themselves, so pick a town with room to rise */ c.fortCD = 0; c.fortY = 0; const t0 = defTier(c), a = Powers.fortify(c), t1 = defTier(c), b2 = Powers.fortify(c); G.year += FORTIFY_CD; let n = 0; while (Powers.fortify(c) && n < 8) { G.year += FORTIFY_CD; n++; } const capBlock = fortifyBlock(c); G.year -= FORTIFY_CD * (n + 1); return { t0, t1, a, second: b2, top: defTier(c), cap: defTierCap(c), capBlock: capBlock.slice(0, 80), id: c.id }; });
  chk('Fortify raises one rank, then waits 15 years', r.a === true && r.t1 === r.t0 + 1 && r.second === false, JSON.stringify(r));
  chk('Fortify stops at the rank the city size allows', r.top === r.cap && /as strong as/.test(r.capBlock), JSON.stringify(r));
  await p.evaluate((id) => { const c = cityMap.get(id); select('city', c.id); UI.tab = 'inspect'; renderPanel(true); R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 9; R.fly = null; UI.clouds = false; }, r.id);
  await p.waitForTimeout(400);
  r = await p.evaluate(() => ({ row: ($('.defrow') || {}).textContent || '' }));
  chk('City panel shows the defence rank', /Bronze|Silver|Gold|Platinum|Diamond/.test(r.row), r.row.slice(0, 90));
  await p.screenshot({ path: OUT('r3_tiers.png') });

  // nukes by clicks: your people get the bomb
  const pick = await p.evaluate(() => { const me = peopleOf(YOU); me.techs = 40; recomputeMods(me); const src = citiesOf(me.id).sort((a, b) => b.pop - a.pop)[0];
    const tgt = G.cities.filter(c => c.civ !== me.id && !civOf(c).horde && civOf(c).vassalOf !== me.id && me.vassalOf !== c.civ && Math.hypot(c.x - src.x, c.y - src.y) < 40).sort((a, b) => Math.hypot(a.x - src.x, a.y - src.y) - Math.hypot(b.x - src.x, b.y - src.y))[0];
    R.cam.x = (src.x + tgt.x) / 2 + 0.5; R.cam.y = (src.y + tgt.y) / 2 + 0.5; R.cam.z = Math.min(9, 900 / Math.max(10, Math.hypot(src.x - tgt.x, src.y - tgt.y))); R.fly = null; me.nukeY = -99; return { src: src.id, tgt: tgt.id, tname: tgt.name, sname: src.name, me: me.name }; });
  await p.waitForTimeout(300);
  const scr = await p.evaluate(({ src, tgt }) => { const f = c => { const r = R.cv.getBoundingClientRect(); const [sx, sy] = w2s(c.x + 0.5, c.y + 0.5); return [sx + r.left, sy + r.top]; }; return { a: f(cityMap.get(src)), b: f(cityMap.get(tgt)) }; }, pick);
  await p.evaluate(() => { window._toasts = []; const ot = window.toast; window.toast = (m, c) => { window._toasts.push(String(m).slice(0, 140)); return ot(m, c); }; setTool('nuke'); });
    await p.mouse.click(scr.a[0], scr.a[1]); await p.waitForTimeout(150);
  const hint = await p.evaluate(() => $('#hintText').textContent);
  await p.mouse.click(scr.b[0], scr.b[1]); await p.waitForTimeout(150);
  r = await p.evaluate(() => ({ air: G.air.filter(a => a.kind === 'missile').length }));
  chk('Nuke by clicks: launch city, then target', /Launching from/.test(hint) && r.air >= 1, hint.slice(0, 60) + ' ' + JSON.stringify(r));
  r = await p.evaluate(({ tname }) => { for (let m = 0; m < 24 && G.air.some(a => a.kind === 'missile'); m++) simTick(); const f = G.fallout && G.fallout[G.fallout.length - 1]; const L = G.log.filter(e => /nuclear missile/.test(e.text || '')).slice(-1)[0]; return { f: f && { by: f.byName, from: f.from, tgt: f.tgt }, log: L && L.text.slice(0, 160), tip: f ? falloutTip(falloutAt(f.x, f.y)).replace(/<[^>]+>/g, '') : '', again: Powers.nuke(cityMap.get(G.cities.find(c => c.civ === G.patron).id), G.cities.find(c => c.civ !== G.patron)) }; }, pick);
  chk('A nuclear strike names who launched it and from where', r.f && r.f.by === pick.me && r.f.from === pick.sname && /Launched by/.test(r.tip) && new RegExp(pick.sname).test(r.log || ''), JSON.stringify(r));
  chk('One launch per nation every 10 years', r.again === false, '');
  await p.evaluate(() => setTool('inspect'));
  // nuclear winter after three strikes
  r = await p.evaluate(() => { const me = peopleOf(YOU), src = citiesOf(me.id)[0]; for (let n = 0; n < 2; n++) { me.nukeY = -99; const t = G.cities.filter(c => c.civ !== me.id && !civOf(c).horde && civOf(c).vassalOf !== me.id && Math.hypot(c.x - src.x, c.y - src.y) < 70)[n + 2]; if (t) Powers.nuke(src, t); for (let m = 0; m < 24; m++) simTick(); }
    const f = G.fallout[0]; const moved = Math.hypot(f.cx - f.x, f.cy - f.y); return { winter: nuclearWinter(), nw: G.nwinter, moved: Math.round(moved * 10) / 10 }; });
  chk('Fallout drifts; three strikes bring nuclear winter', r.winter && r.moved > 0.5, JSON.stringify(r));
  await p.evaluate(() => { const f = G.fallout[0]; R.cam.x = f.x; R.cam.y = f.y; R.cam.z = 6; R.fly = null; });
  await p.waitForTimeout(400);
  await p.screenshot({ path: OUT('r3_nuke.png') });

  // catastrophe: announced, lessened from the tray, then strikes
  r = await p.evaluate(() => { G.opts.disasters = true; G.cata = null; G.nextCata = G.year + CATA_WARN; let n = 0; while (!G.cata && n++ < 24) simTick(); updatePrayerTray(); const q = G.cata; return { q: q && { k: q.k, due: q.due - G.year, near: q.near }, tray: !!document.querySelector('#prayers [data-pr^="cata:"]') }; });
  chk('A catastrophe is announced 4 years ahead, in the tray', r.q && r.q.due >= 3 && r.tray, JSON.stringify(r));
  await p.evaluate(() => { const q = G.cata; R.cam.x = q.x; R.cam.y = q.y; R.cam.z = 4; R.fly = null; });
  await p.waitForTimeout(300);
  await p.screenshot({ path: OUT('r3_cata.png') });
  r = await p.evaluate(() => { const b0 = G.gods.belief; document.querySelector('#prayers [data-pr^="cata:"]').click(); const les = G.cata && G.cata.lessened, paid = b0 - G.gods.belief; const k = G.cata.k; let n = 0; while (G.cata && n++ < 80) simTick(); const last = (G.catas || []).slice(-1)[0]; return { les, paid, struck: !!last && last.k === k && last.half, next: G.nextCata - G.year }; });
  chk('Lessen costs 120 and the catastrophe strikes at half strength', r.les && r.paid === 120 && r.struck && r.next >= 85, JSON.stringify(r));

  console.log(out.join('\n')); console.log('ERR', errs); await b.close();
})();

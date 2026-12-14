// Round 4b checks: smooth movement, drawn units, sound & music.
const { chromium } = require('playwright'); const path = require('path');
const res = []; const ok = (n, c, d) => { res.push({ n, ok: !!c, d }); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? '  ' + JSON.stringify(d) : '')); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../ProjectGenesis.html')).href); await p.waitForTimeout(700);
  await p.evaluate(() => { closeModal(); newGame({ seed: 777, size: 'small', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; while (G.year < 150) simTick(); UI.clouds = false; });
  ok('sound button in the top bar', await p.$('#btnSound'));
  ok('audio not started before a gesture', !(await p.evaluate(() => AUD.ready)));
  await p.mouse.click(800, 450); await p.waitForTimeout(300);
  const st = await p.evaluate(() => ({ ready: AUD.ready, state: AUD.ctx && AUD.ctx.state, music: AUD.on.music }));
  ok('first click starts audio, music on by default', st.ready && st.state === 'running' && st.music, st);
  await p.evaluate(() => setSpeed(1)); await p.waitForTimeout(4500);
  const mn = await p.evaluate(() => ({ notes: AUD.seq.notes, style: musicInfo(), voices: AUD.voices }));
  ok('music is playing (notes scheduled)', mn.notes > 3, mn);
  ok('sound effect plays', await p.evaluate(() => { AUD.last = {}; return sfx('horn', null, null); }));
  await p.keyboard.press('v');
  ok('V mutes: effects silent, setting saved', await p.evaluate(() => { AUD.last = {}; return AUD.muted && !sfx('horn') && JSON.parse(localStorage.getItem('genesis.audio')).muted === true; }));
  await p.keyboard.press('v');
  await p.click('#btnSound'); ok('sound popover opens', await p.$('#audiopop')); await p.mouse.click(700, 500);
  // offline renders: every style, peace and war, must be audible and not clip
  const lv = await p.evaluate(async () => { const out = []; for (const era of [0, 2, 4, 7]) for (const war of [false, true]) { const r = await renderMusicOffline(20, era, war); out.push({ era, war, peak: +r.peak.toFixed(3), rms: +r.rms.toFixed(4), notes: r.notes, style: r.style }); } return out; });
  ok('music levels: audible and below clipping in every age, peace and war', lv.every(r => r.peak < 0.99 && r.rms > 0.004), lv);
  const sl = await p.evaluate(async () => { const out = {}; for (const k of Object.keys(SFX)) { const r = await renderSfxOffline(k, 2); out[k] = +r.peak.toFixed(3); } return out; });
  ok('every sound effect audible and below clipping', Object.values(sl).every(v => v > 0.01 && v < 0.99), sl);
  // smooth movement: drive the real frame loop with a steady 60 fps clock and compare the drawn path with the raw one
  const mv = await p.evaluate(async () => {
    setSpeed(0);
    const c = G.cities.slice().sort((x, y) => y.pop - x.pop)[0], t = G.cities.filter(o => o !== c && !isWater(o.t)).sort((x, y) => Math.hypot(x.x - c.x - 22, x.y - c.y - 10) - Math.hypot(y.x - c.x - 22, y.y - c.y - 10))[0];
    const a = spawnUnit('settler', c.civ, c.t, t.t, { pop: 100, fromName: c.name, home: c.id }); if (!a) return null;
    window._raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; // stop the live loop: we tick frames ourselves
    R.cam.z = 12; R.fly = null;
    const out = {}; let now = performance.now() + 1000;
    for (const spd of [1, 3]) {
      setSpeed(spd); const sm = [], raw = [];
      for (let n = 0; n < 240 && !a.dead; n++) { R.cam.x = a.x + 0.5; R.cam.y = a.y + 0.5; now += 1000 / 60; frame(now); const v = UVIS.get(a.id); if (v) sm.push([v.x, v.y]); raw.push([lerp(a.ox, a.x, R.alpha) + 0.5, lerp(a.oy, a.y, R.alpha) + 0.5]); }
      const st = P => { const turns = [], acc = []; for (let i = 2; i < P.length; i++) { const d1 = [P[i - 1][0] - P[i - 2][0], P[i - 1][1] - P[i - 2][1]], d2 = [P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]]; const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); acc.push(Math.abs(l2 - l1)); if (l1 > 1e-4 && l2 > 1e-4) turns.push(Math.acos(clamp((d1[0] * d2[0] + d1[1] * d2[1]) / (l1 * l2), -1, 1)) * 57.3); } const steps = P.slice(1).map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1])); return { maxStep: +Math.max(0, ...steps).toFixed(3), maxTurnDeg: +Math.max(0, ...turns).toFixed(1), meanSpeedChange: +(acc.reduce((x, y) => x + y, 0) / Math.max(1, acc.length)).toFixed(4) }; };
      out['speed' + spd] = { smooth: st(sm), raw: st(raw) };
    }
    setSpeed(0); return out;
  });
  ok('smooth movement: corners rounded (smaller max turn), no jumps', mv && ['speed1', 'speed3'].every(k => mv[k].smooth.maxTurnDeg <= mv[k].raw.maxTurnDeg + 0.1 && mv[k].smooth.meanSpeedChange < 0.03), mv);
  // render cost with drawn units in view
  const rc = await p.evaluate(async () => {
    const out = {};
    for (const z of [5, 9, 16]) {
      const a = G.units.filter(u => u.type === 'army' && !u.dead)[0] || G.units[0]; R.cam.x = a.x; R.cam.y = a.y; R.cam.z = z; clampCam();
      for (let k = 0; k < 150; k++) { drawWorld(0.016); if (k % 5 === 0) await new Promise(r => setTimeout(r, 4)); } // let terrain workers deliver close-up pieces
      const t0 = performance.now(); for (let k = 0; k < 60; k++) drawWorld(0.016); out['z' + z] = +((performance.now() - t0) / 60).toFixed(2);
    }
    out.units = G.units.filter(u => !u.dead).length; out.sprites = USPR.size; return out;
  });
  ok('warm frame cost with drawn units stays low (< 8 ms)', Object.entries(rc).filter(([k]) => k[0] === 'z').every(([, v]) => v < 8), rc);
  // run the game at every speed for a while, zoomed in on armies, sound on
  await p.evaluate(() => { R.cam.z = 9; window.requestAnimationFrame = window._raf; requestAnimationFrame(loop); });
  for (const s of [1, 3, 5]) { await p.evaluate(s => setSpeed(s), s); await p.waitForTimeout(2500); }
  const fin = await p.evaluate(() => ({ year: G.year, sfx: AUD.sfxN, voices: AUD.voices, uvis: UVIS.size }));
  ok('no page errors while playing with sound at every speed', errs.length === 0, { errs: errs.slice(0, 3), ...fin });
  console.log(`\n${res.filter(r => r.ok).length}/${res.length} passed`);
  await b.close();
})();

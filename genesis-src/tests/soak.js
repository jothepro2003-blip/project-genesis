require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
// Real-loop soak: speed 5, random UI interaction, save/load cycles. Records page errors, stalls and loop death.
const { chromium } = require('playwright');
const url = process.argv[2] || require('url').pathToFileURL(require('path').resolve(__dirname, '../../ProjectGenesis.html')).href;
const secs = +(process.argv[3] || 180), size = process.argv[4] || 'small', seed = +(process.argv[5] || 777);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push({ t: Date.now(), m: e.message, s: (e.stack || '').split('\n').slice(0, 4).join(' | ') }));
  p.on('console', m => { if (m.type() === 'error') errs.push({ t: Date.now(), m: 'console: ' + m.text().slice(0, 300) }); });
  await p.goto(url); await p.waitForTimeout(800);
  await p.evaluate(([size, seed]) => { closeModal(); newGame({ seed, size, type: 'continents', civs: 7, disasters: true, hordes: true, sandbox: true }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(5);
    window._frames = 0; window._maxGap = 0; let last = performance.now();
    const f = t => { window._frames++; const g = t - last; last = t; if (g > window._maxGap) window._maxGap = g; requestAnimationFrame(f); }; requestAnimationFrame(f); }, [size, seed]);
  await p.keyboard.press('Shift'); // a key press starts the audio (sound and music run during the soak)
  const t0 = Date.now(); let lastFrames = 0, lastYear = 0, saves = 0, loads = 0, loadFails = [], stalls = [];
  const tabs = ['world', 'civs', 'wars', 'faith', 'god', 'inspect'];
  const modes = ['political', 'terrain', 'religion', 'economy', 'food', 'unrest', 'diplomacy'];
  let i = 0; const powers = {};
  while (Date.now() - t0 < secs * 1000) {
    i++;
    try {
      const act = i % 9;
      if (act === 0) await p.evaluate(m => setMode(m), modes[i % modes.length]);
      else if (act === 1) await p.evaluate(t => { UI.tab = t; renderPanel(true); }, tabs[i % tabs.length]);
      else if (act === 2) await p.evaluate(() => { const c = G.cities[(Math.random() * G.cities.length) | 0]; if (c) { R.sel = { type: 'city', id: c.id }; UI.tab = 'inspect'; renderPanel(true); R.fly = null; R.cam.x = c.x; R.cam.y = c.y; R.cam.z = 6 + Math.random() * 20; } });
      else if (act === 3) await p.evaluate(() => { const al = G.civs.filter(c => c.alive); const c = al[(Math.random() * al.length) | 0]; if (c) { R.sel = { type: 'civ', id: c.id }; UI.tab = 'inspect'; renderPanel(true); } });
      else if (act === 4) { for (let k = 0; k < 8; k++) await p.mouse.move(100 + Math.random() * 1100, 80 + Math.random() * 650); }
      else if (act === 5) await p.evaluate(v => { UI.cf.view = v; renderChronicle(true); }, ['now', 'recent', 'annals'][i % 3]);
      else if (act === 6) await p.evaluate(() => { R.cam.z = 2 + Math.random() * 28; });
      else if (act === 7 && i % 27 === 7) {
        // save → load round trip in the live loop
        const r = await p.evaluate(async () => { const y = G.year, t = G.tick, nc = G.cities.length, nciv = G.civs.filter(c => c.alive).length; await saveGame(); const slot = await readSlot(); const sz = slot ? (slot.z ? slot.z.length : slot.json.length) : 0; const savedY = slot ? slot.year : -1; await restore(slot.z ? await gunz(slot.z) : slot.json); return { y, savedY, sz, after: G.year, okTick: G.tick === t, nc, nc2: G.cities.length, nciv, nciv2: G.civs.filter(c => c.alive).length }; });
        saves++; loads++; if (r.savedY !== r.y || r.after !== r.y || !r.okTick || r.nc !== r.nc2) loadFails.push(r); else if (loads <= 2 || loads % 5 === 0) console.log('save/load ok', JSON.stringify(r));
        await p.evaluate(() => setSpeed(5));
      }
      else if (act === 8) { const r = await p.evaluate(() => { const ts = TOOLS.filter(t => t.t !== 'none'); const t = ts[(Math.random() * ts.length) | 0]; setTool(t.k); const pickC = () => G.cities[(Math.random() * G.cities.length) | 0];
          let n = 0; for (let k = 0; k < (t.t === 'civ2' ? 2 : 1); k++) { const c = pickC(); if (!c) break; R.fly = null; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; const [sx, sy] = w2s(c.x + 0.5, c.y + 0.5); clickMap(sx, sy); n++; }
          setTool('inspect'); return t.k; }); powers[r] = (powers[r] || 0) + 1; }
    } catch (e) { errs.push({ t: Date.now(), m: 'driver: ' + e.message.slice(0, 200) }); }
    await p.waitForTimeout(250);
    if (i % 20 === 0) {
      const s = await p.evaluate(() => ({ f: window._frames, gap: Math.round(window._maxGap), y: G.year, ld: !!(window._loopDead) }));
      const df = s.f - lastFrames; lastFrames = s.f; await p.evaluate(() => { window._maxGap = 0; });
      if (df < 5 || s.gap > 1500) stalls.push({ at: Math.round((Date.now() - t0) / 1000), frames: df, maxGap: s.gap, y: s.y });
      if (s.y === lastYear && s.y > 0) stalls.push({ at: Math.round((Date.now() - t0) / 1000), simStuck: true, y: s.y });
      lastYear = s.y;
      if (i % 80 === 0) console.log(`${Math.round((Date.now() - t0) / 1000)}s year ${s.y} frames/5s ${df} maxGap ${s.gap}ms errs ${errs.length}`);
    }
  }
  const fin = await p.evaluate(() => ({ y: G.year, cities: G.cities.length, civs: G.civs.filter(c => c.alive).length }));
  console.log('POWERS', JSON.stringify(powers)); console.log('FINAL', JSON.stringify(fin), 'inGameErrors', JSON.stringify(await p.evaluate(() => UI.errLog || [])), 'saves', saves, 'loadFails', JSON.stringify(loadFails.slice(0, 3)));
  console.log('AUDIO', JSON.stringify(await p.evaluate(() => typeof AUD === 'undefined' ? null : { ready: AUD.ready, state: AUD.ctx && AUD.ctx.state, notes: AUD.seq && AUD.seq.notes, sfx: AUD.sfxN, voices: AUD.voices, now: musicInfo() })));
  console.log('STALLS', JSON.stringify(stalls.slice(0, 10)));
  const uniq = {}; for (const e of errs) uniq[e.m] = uniq[e.m] || e; console.log('ERRORS', errs.length, JSON.stringify(Object.values(uniq).slice(0, 8), null, 1));
  await b.close();
})();

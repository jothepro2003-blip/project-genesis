// Clicks and powers land on the 3D ground.
const { chromium } = require('playwright'); const path = require('path');
const ok = (n, c, d) => console.log((c ? 'PASS | ' : 'FAIL | ') + n + ' | ' + JSON.stringify(d));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(process.env.URL || ('file://' + path.resolve(__dirname, '../../Genesis3D.html'))); await p.waitForTimeout(process.env.URL ? 4000 : 1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; for (let k = 0; k < 12 * 120; k++) simTick(); });
  await p.waitForTimeout(2000);
  const c = await p.evaluate(() => { const c = G.cities.slice().sort((a, b) => b.pop - a.pop)[0]; R.cam.x = c.x + 0.5; R.cam.y = c.y + 0.5; R.cam.z = 24; return { id: c.id, x: c.x, y: c.y }; });
  await p.waitForTimeout(1500);
  const sp = await p.evaluate(c => w2s(c.x + 0.5, c.y + 0.5), c);
  const back = await p.evaluate(sp => s2w(sp[0], sp[1]), sp);
  ok('screen -> ground -> screen round trip lands on the same spot', Math.hypot(back[0] - c.x - 0.5, back[1] - c.y - 0.5) < 0.35, { city: [c.x + 0.5, c.y + 0.5], back });
  await p.mouse.click(sp[0], sp[1]); await p.waitForTimeout(400);
  const sel = await p.evaluate(() => R.sel);
  ok('clicking a 3D city selects it', sel && sel.type === 'city' && sel.id === c.id, sel);
  // a meteor (sandbox) changes the 3D ground
  const ring = c => { let s = 0; for (let a = 0; a < 6.28; a += 0.4) for (const r of [1.6, 2.4, 3.2]) s += G3.hAt(c.x + 0.5 + Math.cos(a) * r, c.y + 0.5 + Math.sin(a) * r); return s; };
  const h0 = await p.evaluate(`(${ring})(${JSON.stringify(c)})`);
  await p.evaluate(() => { closeTray && closeTray(); setTool('meteor'); });
  await p.mouse.click(sp[0], sp[1]); await p.evaluate(async () => { for (let k = 0; k < 120 && R.parts.some(x => x.t === 'meteor'); k++) { drawWorld(0.03); await new Promise(r => setTimeout(r, 0)); } }); await p.waitForTimeout(1500);
  const after = await p.evaluate(`({ h: (${ring})(${JSON.stringify(c)}), gone: !cityMap.get(${c.id}) })`);
  ok('a meteor clicked on the 3D map strikes there and dents the ground', after.gone && Math.abs(after.h - h0) > 0.05, { h0, ...after });
  const fps = await p.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
  console.log('fps in this software-rendering test browser:', fps.toFixed(1));
  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  await b.close();
})();

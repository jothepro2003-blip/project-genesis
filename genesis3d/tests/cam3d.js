const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: require('./env').args });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../../index.html')).href); await p.waitForTimeout(1500);
  await p.evaluate(() => { closeModal(); newGame({ seed: 4242, size: 'medium', type: 'continents', civs: 8, sandbox: true, goal: 'none' }); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(0); G._noCards = true; for (let k = 0; k < 12 * 200; k++) simTick(); const c = G.cities[0]; R.cam.x = c.x; R.cam.y = c.y; R.cam.z = 20; });
  await p.waitForTimeout(1500);
  const res = [];
  const ok = (n, c, d) => { res.push(`${c ? 'PASS' : 'FAIL'} | ${n} | ${JSON.stringify(d)}`); };
  // right-drag turns the map and does not pan it
  let s0 = await p.evaluate(() => ({ x: R.cam.x, y: R.cam.y, yaw: G3.getYaw() }));
  await p.mouse.move(800, 450); await p.mouse.down({ button: 'right' }); for (let i = 1; i <= 10; i++) await p.mouse.move(800 + i * 15, 450); await p.mouse.up({ button: 'right' });
  await p.waitForTimeout(300);
  let s1 = await p.evaluate(() => ({ x: R.cam.x, y: R.cam.y, yaw: G3.getYaw(), menu: !!document.querySelector('#ctxmenu') }));
  ok('right-drag turns the map, no pan, no menu', Math.abs(s1.yaw - s0.yaw) > 0.5 && Math.abs(s1.x - s0.x) < 0.01 && !s1.menu, { s0, s1 });
  // a plain right-click still opens the menu
  // on the city, so there is a nation under the cursor however far the turn went (the menu only opens on a nation)
  const rc = await p.evaluate(() => { const c = G.cities[0]; return w2s(c.x + 0.5, c.y + 0.5); });
  await p.mouse.click(rc[0], rc[1], { button: 'right' }); await p.waitForTimeout(300);
  ok('right-click opens the menu', await p.evaluate(() => !!document.querySelector('#ctxmenu')), {});
  await p.keyboard.press('Escape');
  // clicking still selects a city after turning
  const sel = await p.evaluate(() => { const c = G.cities[0]; const [sx, sy] = w2s(c.x + 0.5, c.y + 0.5); return [sx, sy]; });
  await p.mouse.click(sel[0], sel[1]); await p.waitForTimeout(300);
  ok('click selects a city on the turned map', await p.evaluate(() => !!(R.sel && R.sel.type === 'city')), {});
  await p.screenshot({ path: require('./env').shots() + '/cam_ui.png' });
  // grab-the-ground panning on a turned, tilted view: the spot pressed stays under the cursor
  await p.evaluate(() => { G3.setView(2.2, 0.2); const c = G.cities[2]; R.cam.x = c.x; R.cam.y = c.y; R.cam.z = 24; select(null); });
  await p.waitForTimeout(400);
  const g0 = await p.evaluate(() => s2w(800, 500));
  await p.mouse.move(800, 500); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(800 - i * 10, 500 - i * 12); await p.mouse.up();
  await p.waitForTimeout(200);
  const g1 = await p.evaluate(() => s2w(680, 356));
  ok('dragging keeps the grabbed spot under the cursor on a turned map', Math.hypot(g1[0] - g0[0], g1[1] - g0[1]) < 0.35, { g0, g1 });
  // W moves the way the view faces
  const before = await p.evaluate(() => [R.cam.x, R.cam.y, G3.getYaw()]);
  await p.keyboard.down('w'); await p.waitForTimeout(400); await p.keyboard.up('w');
  const after = await p.evaluate(() => [R.cam.x, R.cam.y]);
  const fx = -Math.sin(before[2]), fy = -Math.cos(before[2]), mx = after[0] - before[0], my = after[1] - before[1];
  ok('W moves forward in the direction the view faces', (mx * fx + my * fy) / Math.hypot(mx, my) > 0.95, { mx, my, fx, fy });
  // chronicle camera: films an event close up
  await p.evaluate(() => { $('#btnCam').click(); });
  await p.waitForTimeout(6500); // past the "touched the map" pause
  await p.evaluate(() => { const c = G.cities[5]; G3.cine({ x: c.x, yy: c.y, text: 'test', cat: 'war' }); });
  await p.waitForTimeout(3500);
  const z = await p.evaluate(() => R.cam.z); ok('chronicle camera zooms in on an event', z > 22, { z });
  await p.screenshot({ path: require('./env').shots() + '/cam_cine.png' });
  console.log(res.join('\n')); console.log('errors', errs.slice(0, 3)); await b.close();
})();

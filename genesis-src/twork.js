// ---------------- terrain pixels in background workers ----------------
// Making terrain pixels (the diorama recipe in terrainPixels) is the heaviest drawing work left on the main thread:
// queued terrain repaints and the sharp close-up pieces. Up to three workers run the very same code (its source is
// copied in), so the pixels are identical; the main thread only pastes the result and draws the small glyphs on top.
// If a worker cannot start, everything falls back to drawing on the main thread as before.
const TW = { ws: [], ok: false, next: 0, seq: 0, jobs: new Map(), sync: false, sent: [], busy: 0 };
function twInit() {
  if (TW.tried) return TW.ok; TW.tried = true;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return false;
  const src = [
    'const clamp = ' + clamp.toString() + ';', 'const lerp = ' + lerp.toString() + ';', 'const smooth = ' + smooth.toString() + ';',
    hash2.toString(), mulberry32.toString(), makeSimplex.toString(),
    'const SEA = ' + SEA + ';', 'const TEXN = makeSimplex(mulberry32(777)), TEXN2 = makeSimplex(mulberry32(4242));',
    'let M = null, tileR = null, tileG = null, tileB = null, _evBuf = null;',
    terrainPixels.toString(),
    `onmessage = e => {
      const d = e.data;
      if (d.t === 'sync') { M = { W: d.W, H: d.H, S: d.S, elev: d.elev, lake: d.lake, temp: d.temp }; tileR = d.r; tileG = d.g; tileB = d.b; return; }
      const w = (d.x1 - d.x0 + 1) * d.S, h = (d.y1 - d.y0 + 1) * d.S, data = new Uint8ClampedArray(w * h * 4);
      terrainPixels({ data, S: d.S, w, ox: d.x0 * d.S, oy: d.y0 * d.S }, d.x0, d.y0, d.x1, d.y1);
      postMessage({ id: d.id, buf: data.buffer, w, h }, [data.buffer]);
    };`].join('\n');
  try {
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const n = Math.max(1, Math.min(3, ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2) - 1));
    for (let k = 0; k < n; k++) {
      const w = new Worker(url); w._k = k; w._pend = 0;
      w.onmessage = e => twDone(w, e.data);
      w.onerror = e => { console.warn('Project Genesis: terrain worker failed, drawing on the main thread', e.message); TW.ok = false; for (const j of TW.jobs.values()) j.fail && j.fail(); TW.jobs.clear(); };
      TW.ws.push(w); TW.sent.push(-1);
    }
    TW.ok = true;
  } catch (e) { TW.ok = false; }
  return TW.ok;
}
// a new world, or terrain data changed: workers get fresh copies before their next job (the arrays are small)
function twSyncAll() { for (let k = 0; k < TW.sent.length; k++) TW.sent[k] = -1; }
TW.ver = 0; // bumped whenever elevation, lakes, temperature or tile colours may have changed
function twSend(w) {
  if (TW.sent[w._k] === TW.ver && TW.syncGen === R.terGen) return;
  w.postMessage({ t: 'sync', W: M.W, H: M.H, S: M.S, elev: M.elev, lake: M.lake, temp: M.temp, r: tileR, g: tileG, b: tileB });
  TW.sent[w._k] = TW.ver; TW.syncGen = R.terGen;
}
// ask for the pixels of tiles x0..x1, y0..y1 at S px per tile; done(data, w, h) runs when they are ready
function twJob(x0, y0, x1, y1, S, done, fail) {
  if (!twInit() || TW.sync || !TW.ok) return false;
  let w = TW.ws[0]; for (const o of TW.ws) if (o._pend < w._pend) w = o; // least busy
  twSend(w);
  const id = ++TW.seq; TW.jobs.set(id, { done, fail, gen: R.terGen }); w._pend++; TW.busy++;
  w.postMessage({ id, x0, y0, x1, y1, S });
  return true;
}
function twDone(w, d) {
  w._pend--; TW.busy--;
  const j = TW.jobs.get(d.id); TW.jobs.delete(d.id); if (!j || j.gen !== R.terGen) return; // a job from an older world
  j.done(new Uint8ClampedArray(d.buf), d.w, d.h);
}

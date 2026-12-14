// Runs the main test suites in parallel and reports pass/fail and time.
// Usage: node genesis3d/tests/suite.js [3d|2d|all] [-j N] [test names...]
// Starts its own server on 8765 (unless one is already running). Logs go to shots/log/<test>.txt.
// SOFTGL=1 makes the 3D tests use software rendering.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs');
const root = path.resolve(__dirname, '../..');
const T3 = ['run3d', 'click3d', 'cam3d', 'gfx3d', 'war3d', 'glfail3d', 'towns3d', 'warglb3d', 'topdown3d', 'ships3d'];
const T2 = ['smoke', 'p43', 'r3', 'r2ui', 'p5b', 'p44', 'ages', 'p5c', 'p5a', 'p715'];
const a = process.argv.slice(2); let jobs = 4, which = 'all'; const names = [];
for (let i = 0; i < a.length; i++) { if (a[i] === '-j') jobs = +a[++i]; else if (['3d', '2d', 'all'].includes(a[i])) which = a[i]; else names.push(a[i]); }
let list = names.length ? names : (which === '3d' ? T3 : which === '2d' ? T2 : [...T3, ...T2]);
const file = n => (T2.includes(n) || !fs.existsSync(path.join(__dirname, n + '.js')))
  ? path.join(root, 'genesis-src/tests', n + '.js') : path.join(__dirname, n + '.js');
const logs = path.join(root, 'shots', 'log'); fs.mkdirSync(logs, { recursive: true });
function run(n) {
  return new Promise(ok => {
    const t0 = Date.now(), f = file(n), is3d = f.startsWith(__dirname);
    const env = { ...process.env }; if (is3d) env.URL = env.URL || 'http://localhost:8765/index.html'; else delete env.URL;
    const out = fs.openSync(path.join(logs, n + '.txt'), 'w');
    const c = spawn(process.execPath, [f], { cwd: root, env, stdio: ['ignore', out, out] });
    const kill = setTimeout(() => c.kill(), 10 * 60 * 1000);
    c.on('exit', code => {
      clearTimeout(kill); fs.closeSync(out);
      const txt = fs.readFileSync(path.join(logs, n + '.txt'), 'utf8');
      const bad = code !== 0 || /\bFAIL\b/.test(txt);
      console.log((bad ? 'FAIL ' : 'ok   ') + n.padEnd(10) + ((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's');
      ok(!bad);
    });
  });
}
(async () => {
  let srv; try { srv = await require('./serve').start(8765); } catch (e) { /* a server is already running */ }
  const t0 = Date.now(), q = [...list], res = [];
  await Promise.all(Array.from({ length: Math.min(jobs, q.length) }, async () => { while (q.length) res.push(await run(q.shift())); }));
  const failed = res.filter(r => !r).length;
  console.log(`${res.length - failed}/${res.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)}s` + (process.env.SOFTGL === '1' ? ' (software GL)' : ''));
  if (srv) srv.close(); process.exit(failed ? 1 : 0);
})();

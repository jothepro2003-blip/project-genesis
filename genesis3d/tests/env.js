// Shared test settings for the 3D tests.
// GPU by default; SOFTGL=1 forces SwiftShader software rendering (machines with no GPU, e.g. cloud sessions).
const path = require('path'), fs = require('fs');
const soft = process.env.SOFTGL === '1';
const args = soft
  ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  : ['--enable-gpu', '--ignore-gpu-blocklist'];
// Default screenshot folder: <repo>/shots/<sub> (ignored by git). Created on demand.
function shots(sub) { const d = path.join(__dirname, '..', '..', 'shots', sub || ''); fs.mkdirSync(d, { recursive: true }); return d; }
const page = (process.env.URL || 'file://' + path.resolve(__dirname, '../../index.html'));
module.exports = { args, soft, shots, page };

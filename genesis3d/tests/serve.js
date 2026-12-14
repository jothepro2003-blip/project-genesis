// Static server for the repo root (3D tests need http to load models). Usage: node genesis3d/tests/serve.js [port]
// Used instead of `python3 -m http.server`, whose small listen queue refuses connections when several tests run at once.
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
function start(port) {
  const srv = http.createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split('?')[0]); if (rel.endsWith('/')) rel += 'index.html';
    const f = path.join(root, rel);
    if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (err, data) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': types[path.extname(f).toLowerCase()] || 'application/octet-stream' }); res.end(data);
    });
  });
  return new Promise((ok, fail) => { srv.on('error', fail); srv.listen(port, () => ok(srv)); });
}
if (require.main === module) { const port = +process.argv[2] || 8765; start(port).then(() => console.log('serving', root, 'on http://localhost:' + port)); }
module.exports = { start };

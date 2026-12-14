#!/bin/sh
# Build the 3D edition: the game's scripts + the Three.js renderer, in one HTML file.
cd "$(dirname "$0")"
npx esbuild src/main.js --bundle --format=iife --outfile=out/r3d.js --log-level=warning || exit 1
# python3 on Linux/macOS; on Windows python3 may be missing or the Microsoft Store stub, so fall back to python.
export PYTHONUTF8=1
PY=python3; "$PY" -c 'import sys' 2>/dev/null || PY=python
"$PY" - <<'PY'
S = '../genesis-src/'
src = ''.join(open(S + f + '.js').read() + '\n' for f in ['util', 'world', 'data', 'sim', 'politics', 'economy', 'walls', 'powers', 'warfare', 'gods', 'render', 'twork', 'units', 'audio', 'ui', 'panels'])
src = src.replace("R.cv.getContext('2d', { alpha: false })", "R.cv.getContext('2d', { alpha: true })")
html = open(S + 'shell.html').read()
html = html.replace('/*STYLE*/', open(S + 'style.css').read() + '\n' + open('src/style3d.css').read()).replace('/*SCRIPT*/', src)
r3d = open('out/r3d.js').read()
html = html.replace('</body>', '<script>' + r3d.replace('</script', '<\\/script') + '</script>\n</body>')
open('../Genesis3D.html', 'w', newline='').write(html)
open('../index.html', 'w', newline='').write(html)  # the website's front page is the 3D game
print('built', len(html), 'bytes')
PY

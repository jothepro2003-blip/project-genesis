#!/bin/sh
# Build the 3D edition: the game's scripts + the Three.js renderer, in one HTML file.
cd "$(dirname "$0")"
npx esbuild src/main.js --bundle --format=iife --outfile=out/r3d.js --log-level=warning || exit 1
python3 - <<'PY'
S = '../genesis-src/'
src = ''.join(open(S + f + '.js').read() + '\n' for f in ['util', 'world', 'data', 'sim', 'politics', 'economy', 'walls', 'powers', 'warfare', 'gods', 'render', 'twork', 'units', 'audio', 'ui', 'panels'])
src = src.replace("R.cv.getContext('2d', { alpha: false })", "R.cv.getContext('2d', { alpha: true })")
html = open(S + 'shell.html').read()
html = html.replace('/*STYLE*/', open(S + 'style.css').read() + '\n' + open('src/style3d.css').read()).replace('/*SCRIPT*/', src)
r3d = open('out/r3d.js').read()
html = html.replace('</body>', '<script>' + r3d.replace('</script', '<\\/script') + '</script>\n</body>')
open('../Genesis3D.html', 'w').write(html)
open('../index.html', 'w').write(html)  # the website's front page is the 3D game
print('built', len(html), 'bytes')
PY

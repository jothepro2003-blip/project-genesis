#!/bin/sh
# Inline all sources into a single self-contained HTML file.
cd "$(dirname "$0")"
python3 - <<'EOF'
src = ''.join(open(f + '.js').read() + '\n' for f in ['util', 'world', 'data', 'sim', 'politics', 'economy', 'walls', 'powers', 'warfare', 'gods', 'render', 'twork', 'units', 'audio', 'ui', 'panels'])
html = open('shell.html').read()
html = html.replace('/*STYLE*/', open('style.css').read()).replace('/*SCRIPT*/', src)
open('../ProjectGenesis.html', 'w').write(html)
print('built', len(html), 'bytes')
EOF

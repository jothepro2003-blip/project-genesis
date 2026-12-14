#!/bin/sh
# Inline all sources into a single self-contained HTML file.
cd "$(dirname "$0")"
# python3 on Linux/macOS; on Windows python3 may be missing or the Microsoft Store stub, so fall back to python.
export PYTHONUTF8=1
PY=python3; "$PY" -c 'import sys' 2>/dev/null || PY=python
"$PY" - <<'EOF'
src = ''.join(open(f + '.js').read() + '\n' for f in ['util', 'world', 'data', 'sim', 'politics', 'economy', 'walls', 'powers', 'warfare', 'gods', 'render', 'twork', 'units', 'audio', 'ui', 'panels'])
html = open('shell.html').read()
html = html.replace('/*STYLE*/', open('style.css').read()).replace('/*SCRIPT*/', src)
open('../ProjectGenesis.html', 'w', newline='').write(html)
print('built', len(html), 'bytes')
EOF

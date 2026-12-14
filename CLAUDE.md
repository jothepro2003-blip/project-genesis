# Project Genesis: notes for Claude

A civilisation god game. The 2D game is the source of truth; the 3D edition wraps the same game scripts with a Three.js renderer. GitHub Pages serves `main` from the repo root, and `index.html` is the 3D game.

Read `GOAL.md` (what every patch did, newest at the bottom) and `IDEAS.md` (the to-do and ideas list) before changing anything.

## Working with the owner
- Give plain, honest opinions with no hype. Say when an idea is weak and why. Recommend one option rather than listing a menu. Bring your own ideas each round.
- Keep `IDEAS.md` current: mark items done, and add ideas that come up but aren't acted on yet.
- Add a short section to `GOAL.md` for each patch (Patch 7.16 is the latest at the time of writing).
- The owner swears casually; that is fine. They often speak by voice, so messages can be loose: work out what they mean.
- When they say "don't start until I say", answer the questions and wait.
- Report honestly. If you couldn't check something (for example frame rate), say so.

## Layout
- `genesis-src/`: the game (plain JS files, `shell.html`, `style.css`). `build.sh` produces `ProjectGenesis.html`, the 2D game.
- `genesis3d/src/render3d.js`: the 3D renderer (about 2,100 lines). `genesis3d/build.sh` bundles it with esbuild, inlines the game scripts from `genesis-src/`, and writes `Genesis3D.html` and `index.html`.
- `assets/*.glb`: 3D models (ships, houses, walls, towers, and the War Room `room_hall/table/props`, which is v3, baked and drawn unlit). `ASSETS.md` describes them.
- Tests: `genesis-src/tests/*.js` (2D, Playwright, load `ProjectGenesis.html` from file://) and `genesis3d/tests/*.js` (3D).

## Build
Always rebuild both after a change; the 3D file includes the game scripts.
```
cd genesis-src && sh build.sh
cd genesis3d && bash build.sh      # needs `npm install` in genesis3d once (esbuild, three)
```
Both builds call `python3`, falling back to `python` (Windows), with UTF-8 forced and LF output. `.gitattributes` keeps LF line endings on Windows checkouts too.

## Test
- Playwright with Chromium: `npm install` in the repo root (playwright is a devDependency) and `npx playwright install chromium` once.
- **Suite runner:** `node genesis3d/tests/suite.js [3d|2d|all] [-j N] [names...]` runs tests in parallel (default 4 at a time; 3 suits the owner's laptop for 3D), serves the repo on 8765 itself, and writes logs to `shots/log/`. Screenshots default to `shots/` (git-ignored).
- 3D tests use the GPU by default (`genesis3d/tests/env.js`). `SOFTGL=1` forces SwiftShader software rendering, for machines without a GPU (cloud sessions).
- 3D tests that load models need http: `node genesis3d/tests/serve.js` (port 8765; Python's http.server refuses connections when several tests run at once on Windows), then `URL=http://localhost:8765/index.html node genesis3d/tests/<test>.js [out-path]`. Without URL some tests fall back to file://, where models cannot load (expected).
- Main 3D tests: `run3d click3d cam3d gfx3d war3d glfail3d towns3d warglb3d topdown3d`, plus `ships3d` (needs URL). `nightlook3d` only takes screenshots.
- Main 2D tests: `smoke p43 r3 r2ui p5b p44 ages p5c p5a p715`.
- While iterating, run only the tests that touch the change. Run the full suite once before pushing. Never push untested work.
- Look at the screenshots you take; many checks are visual.

## Push and verify
- Fetch before pushing: the owner sometimes uploads files directly on GitHub. Rebase on `origin/main` if needed.
- Push to `main`, then confirm the "pages build and deployment" run for that commit succeeded (`gh run list -R jothepro2003-blip/project-genesis -L 3`) before saying it is live.
- No AI model names or identifiers in any shipped file: `grep -ciE "claud[e]-|op[u]s|sonn[e]t" index.html Genesis3D.html ProjectGenesis.html GOAL.md IDEAS.md ASSETS.md` must give 0 for every file. Commit messages are fine.
- Never commit secrets.

## Running on the owner's Windows PC (the point of moving off the cloud: a real GPU)
Setup was done on 2026-12-13: the repo lives in `C:\Users\My Laptop\Projects\project-genesis`; Git, Node 24 and Python 3.12 (per-user, `%LOCALAPPDATA%\Programs\Python\Python312`) are installed. The GPU is an Intel Iris Xe (integrated): headless Chromium renders the game on it through ANGLE/D3D11 at about 50 fps, against about 0.5 fps in SwiftShader. `gh` is not installed: check Pages runs with `curl -s "https://api.github.com/repos/jothepro2003-blip/project-genesis/actions/runs?per_page=3"`. A shell started before Python was installed may not have it on PATH.
What the setup did, for reference:
1. Clone `https://github.com/jothepro2003-blip/project-genesis` if it isn't already here. Pushing uses the owner's own GitHub sign-in (Git Credential Manager or GitHub Desktop).
2. Make sure Git for Windows (Git Bash), Node.js LTS and Python 3 are installed. Run the `.sh` build scripts from Git Bash. On Windows `python3` may be missing or point at the Microsoft Store stub; `python` may be the working command. Adjust the build scripts to work with either, without breaking Linux.
3. **Make the 3D tests use the GPU.** 18 files in `genesis3d/tests/` launch Chromium with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, which forces software rendering (about 2 fps; that is what made cloud sessions slow). Make those flags apply only when an environment variable such as `SOFTGL=1` is set, so the tests use the real GPU by default and real frame rates can be measured. Keep `--ignore-gpu-blocklist`.
4. 17 test files have default output paths under `/home/user/...`. Make the defaults portable (for example `os.tmpdir()` or a `shots/` folder in .gitignore) so tests run on Windows without arguments.
5. Speed: use smaller screenshots where detail doesn't matter, shorter fixed waits, and run independent tests in parallel.

## Open items (also in IDEAS.md)
- Done in Patch 7.16: moonlit nights and calmer border glow. `nightlook3d` takes the day and night screenshots to check them.
- Plateaus: waiting on the owner's ideas for a defensive mechanic.
- Garrisons fall fast behind walls: a balance call for the owner.

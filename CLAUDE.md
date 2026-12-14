# Project Genesis: notes for Claude

A civilisation god game. The 2D game is the source of truth; the 3D edition wraps the same game scripts with a Three.js renderer. GitHub Pages serves `main` from the repo root, and `index.html` is the 3D game.

Read `GOAL.md` (what every patch did, newest at the bottom) and `IDEAS.md` (the to-do and ideas list) before changing anything.

## Working with the owner
- Give plain, honest opinions with no hype. Say when an idea is weak and why. Recommend one option rather than listing a menu. Bring your own ideas each round.
- Keep `IDEAS.md` current: mark items done, and add ideas that come up but aren't acted on yet.
- Add a short section to `GOAL.md` for each patch (Patch 7.15 is the latest at the time of writing).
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
Both builds call `python3`.

## Test
- Playwright with Chromium: `npm i -D playwright` and `npx playwright install chromium` once.
- 3D tests that load models need http: run `python3 -m http.server 8765` in the repo root (in the background), then `URL=http://localhost:8765/index.html node genesis3d/tests/<test>.js <out-path>`. Without URL some tests fall back to file://, where models cannot load (expected).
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
First-session setup, done once (ask the owner before installing anything):
1. Clone `https://github.com/jothepro2003-blip/project-genesis` if it isn't already here. Pushing uses the owner's own GitHub sign-in (Git Credential Manager or GitHub Desktop).
2. Make sure Git for Windows (Git Bash), Node.js LTS and Python 3 are installed. Run the `.sh` build scripts from Git Bash. On Windows `python3` may be missing or point at the Microsoft Store stub; `python` may be the working command. Adjust the build scripts to work with either, without breaking Linux.
3. **Make the 3D tests use the GPU.** 18 files in `genesis3d/tests/` launch Chromium with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, which forces software rendering (about 2 fps; that is what made cloud sessions slow). Make those flags apply only when an environment variable such as `SOFTGL=1` is set, so the tests use the real GPU by default and real frame rates can be measured. Keep `--ignore-gpu-blocklist`.
4. 17 test files have default output paths under `/home/user/...`. Make the defaults portable (for example `os.tmpdir()` or a `shots/` folder in .gitignore) so tests run on Windows without arguments.
5. Speed: use smaller screenshots where detail doesn't matter, shorter fixed waits, and run independent tests in parallel.

## Open items (also in IDEAS.md)
- Next job when this file was written: nights in 3D are too dark, and the border glow contrasts too much with the dark land. Brighten the night land (moonlight, not near-black) via `DN_NIGHT` / `dnMix` in `render3d.js`. Cut the night border glow (`BGLOW_NIGHT`, now 1.05) by about 35–40%, with a smaller, softer halo (`borderGlow()`). Keep the daytime glow (`BGLOW_DAY` 0.5) about the same. Check by day and at night with `nightlook3d`.
- Plateaus: waiting on the owner's ideas for a defensive mechanic.
- Garrisons fall fast behind walls: a balance call for the owner.

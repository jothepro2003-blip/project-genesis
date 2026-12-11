# Project Genesis — Handoff

This file is for picking the project up in a new place (for example the Claude desktop app, or another person). Paste or attach it at the start of a new conversation, along with the source folder.

## What it is
A god-game civilisation simulator that ships as **one self-contained HTML file** (`ProjectGenesis.html`). Nations settle a generated world, grow, trade, worship, wage war and collapse on their own. The player watches, inspects, and intervenes with divine powers paid for in belief, against an AI rival god.

## Build
```
sh build.sh            # writes ../ProjectGenesis.html and checks that it parses
```
`build.sh` inlines `style.css` and the JS files into `shell.html`. **Order matters**:

`util, world, data, sim, politics, powers, warfare, gods, render, ui, panels`

Everything is plain global functions and objects: no modules and no bundler. A function defined in a later file overrides one with the same name in an earlier file. This has bitten us before (a duplicate `ordinal()`), so grep for a name before adding it.

## Files
| File | What's in it |
|---|---|
| `util.js` | RNG (seeded `rand`/`rint`/`pick`), maths, DOM helpers (`$`, `esc`), toast |
| `world.js` | Terrain generation, presets, climate, tiles (`M.*` typed arrays) |
| `data.js` | Tables: techs, ages, names, event categories (`CAT`), map-mode colours |
| `sim.js` | Monthly tick `simTick()`: cities, growth, food, plague, fires, logging (`log()`) |
| `politics.js` | Yearly `worldYear()`: rulers, stability, revolts, religion, diplomacy, wars start/end, `killCiv` |
| `powers.js` | All divine powers in `Powers.*`, plus `wrapPowers()` (belief payment, deeds ledger, devotion hooks) |
| `warfare.js` | Armies, fronts, sieges, navies, era units (trenches, airships, bombers, nukes), rise-and-fall systems |
| `gods.js` | Ages of the Gods + the Champion's War: ages and power locks (`AGES`, `unlockYear`, `isLocked`, checked in `canPay`/`payBrush`/`setTool`), Cradle years (`inCradle`, used by `declareWar`), Chosen bonuses (`isChosen`, used in sim.js/politics.js), pause cards (`godCard`/`nextCard`, triggered by `watchStory`), the Your-story filter (`storyOK`), the prayer tray (`gs.prayers`, `updatePrayerTray`, `setAutoPray`), missionary conversions (`godsConverted`, called from `religionSpread`); choosing your people, faith ownership (`godOfRel`, `cityGod`), belief income, missionaries (`godMission`/`godsSpread`), wards, heartland resistance (`godsResist`), goals/ascendancy/reckoning (`checkOutcome`), rival AI (`rivalYear`), prayers, God tab UI |
| `render.js` | Canvas rendering: terrain canvas, overlays per map mode, armies, pins |
| `ui.js` | Frame loop, input, top bar, dock/trays, map modes, chronicle |
| `economy.js` | Round 5a economy: oil (`placeOil`, hidden until `G.oilAge`), works on tiles (`M.work` kind index into `WORK_K`, `M.workLv` 1–3, `setWork`/`workOptions`/`buildWork`/`damageWorks`/`worksYield`), ledger (`earn`/`spend` into `civ.led`, rolled to `civ.ledPrev` in `econCivYear`), world market (`G.mkt`, `marketYear`), army supplies (`armyEquip`, `affordSoldiers`, `hireMercenaries`), bankruptcy, Market tab and economy panels |
| `walls.js` | Round 5b national walls, forts and town-wall sieges (notes below) |
| `panels.js` | Side panel tabs (World/Nations/Wars/Faiths/God/Inspect), New World dialog, save/load, help |

## Key concepts
- **Time:** 1 tick = 1 month. `SPEEDS = [0,4,10,24,60,150]` months per real second. Yearly logic runs in `worldYear()` and `godsYear()`.
- **State:** the whole game is in `G` (civs, cities, wars, religions, log, gods). The renderer state is in `R`, the UI state in `UI`.
- **Powers:** `Powers.<key>(target...)`. A call goes through the wrapper, which:
  1. checks and pays belief (`canPay`/`pay`);
  2. records deeds;
  3. calls `afterDivineAct`.
  
  `G._actor = 1` while the rival acts. `natural === true` is used for natural events that skip the cost.
- **Save/load:** JSON of `G`, gzipped via `CompressionStream`, stored in IndexedDB (`genesis`/`saves`/`slot1`). If that fails it falls back to localStorage, and then to a file download. `restore()` rolls back if a load fails.
- **Robustness:** `frame()` and `simTick()` are wrapped in try/catch, and `reportError` keeps the loop alive.

## Testing
The scripts in `tests/` use Playwright with headless Chromium (`npm i playwright`, then `npx playwright install chromium` if you don't have a browser). They load `../../ProjectGenesis.html` relative to the script (the built file next to `genesis-src`); soak scripts also take a file URL as the first argument. Screenshots and logs go to `tests/out/`.
- `e2e.js`: 45-check browser suite (world gen, powers via clicks, panels, chronicle, save/load, file load, layouts). Uses `sandbox: true`.
- `soak.js` / `soakb.js`: real game loop at top speed with random clicks and powers, plus save/reload. Args: `url secs size seed`. `soakb` uses belief and a rival.
- `bots.js`: strategy bots (passive, spam, champion, smart) for balance: `node bots.js passive,smart 4 400` (set GOAL=empire for the Empire goal).
- `godsui.js`: old prayer card test (prayers are now a tray; superseded by `ages.js`).
- `ages.js`: Ages of the Gods UI walkthrough (locks, cards, Cradle, prayer tray, story filter, Empire rules, sandbox), with screenshots.
- `smoke.js`: quick load-and-run check.
- `r2ui.js`: Round 2 checks (March by clicks, Holy War, Fortify/Barracks/Sanctuary, decree lock, submission, omen + Dispel + ward, city sizes, temperaments, camps, hint/tray layout), with screenshots.
- `r3.js`: Round 3 checks (new-world settings, nation cap, goal rules, defence ranks, Nuke by clicks and its attribution, fallout and nuclear winter, catastrophe warning, Lessen and strike), with screenshots.
- `p33.js`: Patch 3.3 checks (Rival strength, belief floor, Scripture, Shrines, Call to Arms, the rival's deeds).
- `march.js`: March from your biggest city on the nearest foreign city at years 15, 70 and 160, on 4 seeds.

## Roadmap (agreed with the user)
1. ~~Round 1: The Gods: belief, rival god, prayers, pacing~~ (done)
1b. ~~The Champion's War: belief from faith, champion start, stronger rival, goals~~ (done)
1c. ~~Ages of the Gods: power locks by age, Cradle years, pause cards, Your story, prayer tray, scaled missions, income ramp, Empire no-heir, Reckoning 800~~ (done; balance needs real play-testing — knobs at the top of gods.js: GOALS, AGES, ASC_*, RECKONING, RIVAL_EDGE, CRADLE_Y, INCOME_RAMP_Y, MISSION_*, and the mission formula in godsSpread)
1d. ~~Patch 3.2 (small fixes after play-test): slower clock, Space resumes at speed 1, rival acts every 5–8 years with weaker missions, Chosen head start and fewer revolts, city-loss reasons~~ (done)
2. ~~Round 2: Hands-on conquest, defence and faith~~ (done; see README "Round 2"). What was built:
   - March (two clicks: city from, city to; works for any nation);
   - Barracks camps that orbit their city;
   - Fortify and Sanctuary;
   - Holy War (conquests convert at once);
   - Demand Submission with vassals (tribute, break-free);
   - alliances spread faith;
   - telegraphed rival acts (omens, Dispel, a ward re-checked when the blow lands);
   - Decrees;
   - nation temperaments;
   - a mission cap per age;
   - 8 city sizes with doubled thresholds and buildings gated by size.
   - **Not built from the plan:** border forts; buildings such as gold mines, oil fields, factories and allied bases. They are still open.
   - **Knobs:**
     - gods.js: POWER_COST (march, submit, fortify, barracks, sanctuary), OMEN_YEARS, DECREES / DECREE_YEARS, TEMPERS and the weights in temperOf, missionCap, the vassal break-free and tribute in vassalYear, and the rival's submit/fortify/barracks odds in rivalYear;
     - powers.js: the March soldier formula in Powers.march, and the Submit ratios (2.5×, 1.3× in war);
     - data.js: SIZE_N, SIZE_T, SIZE_REQ;
     - politics.js: the temperament and decree multipliers in warYear and the war-declaration chance.
3. ~~Round 3: Rules, nukes, difficulty and catastrophes~~ (done; see README "Round 3").
   - **What was built:**
     - Most nations at once (NATION_CAP, nationCap/atNationCap/joinNeighbour in politics.js);
     - defence ranks Bronze to Diamond (DEF_TIERS, DEF_TIER_CAP, FORTIFY_CD and defTier in data.js; fortifyBlock and Powers.fortify in powers.js; drawn in render.js drawCities with shieldSprite);
     - the AI's barracks are capped in sim.js build();
     - nukes name the launcher (launchMissile and nuclearStrike in warfare.js);
     - player Powers.nuke;
     - drifting fallout and nuclear winter (falloutYear, FALLOUT_YEARS, WINTER_STRIKES, WINTER_WINDOW, nuclearWinter; food ×0.67);
     - the storyteller (CATA, storytellerYear, unleashCata, cataToll, lessenCata in powers.js);
     - harder goals.
   - **Balance knobs:**
     - ASC_YEARS 80, ASC_FROM 220 (gods.js);
     - GOALS (Empire 0.35);
     - RIVAL_EDGE 1.3;
     - MAX_VASSALS 3;
     - Submission 3× / 1.5×;
     - the March soldier formula;
     - +25% defence for Chosen People (sim.js);
     - the rival's vassal limit and action pace in rivalYear.
   - **Bot results:** smart Dominion 3–1, Empire 2–2. Dominion is still the easier goal.
3b. ~~Patch 3.3: fairness and early faith~~ (done; see README "Patch 3.3"). The user felt the rival cheated, Rally was useless and Dominion stalled for want of early belief.
   - **What was built:**
     - Rival strength (DIFFICULTY in gods.js: edge = belief multiplier, pace = wait between acts; `G.gods.diff`, chosen on the new-world screen);
     - the rival's deeds: rivalNote records each act with its cost, `r.spent`/`r.spentAll` totals; rivalDeedsHtml in the God tab;
     - Call to Arms (Powers.callArms, civ target; `civ.armsY` gives +25% defence in sim.js siege; `civ.armsCD` 12 years). Rally Troops left the dock but Powers.rally still exists;
     - Holy Scripture (SCRIPTURE tiers, buyScripture, scriptureMult applied in godsSpread);
     - Shrines (Powers.shrine, `G.gods.shrines`, shrineCap = 1 + age index, SHRINE_R 9; presence added in godsSpread; credit in godsConverted; drawn in render.js);
     - early belief floor EARLY_FLOOR 14 before INCOME_RAMP_Y (you only).
   - `tests/p33.js` checks all of it; `bots.js` has a `faith` strategy (smart + scripture + shrines) and reads DIFF=easy|normal|hard.
4. **Round 4: Map redesign, aesthetics and sound.** The user likes the elevated terrain but finds the look plain and wants it to look like a polished game: real-looking structures, a richer map. Sound and music synthesised with Web Audio, no files, simple analog sounds.
   - The user chose the **toy diorama** style (mock-up: diorama_mockup.html in the delivered files) and split the round in two.
   - ~~**4a: land, cities, borders**~~ (done). What was built:
     - brighter terrain;
     - bicubic elevation, so the hillshade has no tile seams;
     - biome colours sampled through a noise warp;
     - turquoise shallows with surf;
     - sharp terrain at close zoom: `HIRES_*` and `terrainPixels()` in world.js;
     - toy trees and peaks: `chunkSprite` / `drawScenery`, from z 11;
     - smooth borders with a wash: `smoothBorders`;
     - drawn cities: `citySprite` / `citySpriteBuild`, `CITY_RT`, `cityStyle(era)`, wall tops in the defence-rank colour, keep, temple, fields;
     - drawn camps and shrines;
     - deposits: `depositSprite`, from z 10;
     - building plots: `drawPlots`, shown for the selected city, a placeholder for Round 5;
     - plaque labels.
     - Zoom thresholds: CITY_DRAWN_Z 7, SCENERY_Z 11, HIRES_Z 13.
     - Check the art with `tests/look.js <tag>` (frame times and shots) and `tests/cityart.js` (one close-up per age).
   - ~~**Patch 4a.1 and 4a.2**~~ (done):
     - **Redraw fixes:** the cause of the "scan line" redraw was the chunk caches being smaller than the screen. `R._chkCap` and `R._hiCap` now grow with the visible count; terrain blocks are versioned with `terBlockVer`.
     - **Dock and menus:** dock memory (`UI.lastInGroup`); favourites (`UI.favs`, localStorage `genesis.favs`, Shift+1–6); right-click menu (`openCtxMenu`).
     - **Prophets and vassals:** `missionsLine()`; `VASSAL_YEARS` 450; vassal stripes in `smoothBorders`; `vassalLine()` in panels.js.
     - **Catastrophes:** `POWER_CD` {meteor 63, volcano 50} with `cdLeft()` checked in `canPay`; `godBlast` / `GOD_BLAST_MAX` 0.3 for god-cast meteor and volcano.
     - **Steward:** `stewardYear()` / `setSteward()` in gods.js.
     - **Tests:** `tests/p42.js`.
   - **Still open from the user's notes:** city defences with levels (like Clash of Clans), and why the player's nation attacks poorly. Both are planned for Round 5, where the building plots become defence slots.
   - ~~**4b: movement, armies, sound**~~ (done):
     - **units.js (render only):**
       - `smoothPos` / `UVIS`: eased visual positions, facing and walk phase for units and aircraft;
       - formations by military age: `formationSprite`, `armyRoster`, `footman`, `horseman`, `tank`, `engine`;
       - `shipSprite` / `shipClass`; `cartSprite`; `walkersSprite`;
       - `drawSiegeFire` and `drawClash`;
       - from `ARMY_DRAWN_Z` (6×). `figP(z)` sets the figure size; the cache is `USPR`.
     - **audio.js:**
       - `AUD` state, saved in localStorage `genesis.audio`;
       - `audioUnlock` on the first gesture; `buildBus` (compressor and reverb);
       - instruments (`pluck`, `flute`, `pad`, `bellNote`, `bassNote`, `drum`, `brass`, `noiseHit`);
       - generative music: `MSTYLES` per age, a war mode, `musicStep` / `musicPump`;
       - `SFX` table; `sndFx` (called from `fx()`) and `sndLog` (called from `onLog`);
       - the 🔊 popover; `V` mutes;
       - `renderMusicOffline` / `renderSfxOffline` for level tests.
     - **Tests:** `tests/p4b.js`, `tests/unitart.js`, `tests/siegeshot.js`.
   - ~~**Patch 4b.2: lag, step 1**~~ (done). How the drawing stays fast; keep these in mind when changing it:
     - **Borders** (`smoothBordersGen` in render.js) are incremental. `OVB` holds the last labels, wars and vassals, and only tiles within 5 of a change are repainted. `buildOverlay(budget)` runs as a generator job (`R._ovJob`) a few ms a frame. `R._ovFull = true` forces a full rebuild.
     - **Map background** is cached in `R.base`. Panning shifts it and paints the exposed strips; `baseDirty(rect)` queues world-tile patches; zooming or a mode change repaints everything. Anything that changes terrain, overlay or close-up pieces must call `baseDirty` (renderTerrain, the overlay finish and hiresPiece already do).
     - **Terrain** repaints go through `TERQ`, which holds 4×4-tile blocks (`queueTerrain`). `TERQ_U` is the urgent lane, for the player's brush and powers only. The world image is mirrored into tiles (`TT`, `drawTerrainTiles`) to avoid the browser's copy-on-write of the whole image.
     - **Sprites:** city markers and labels are cached (`markerSprite`, `labelSprite`) at `R.dpr`, and `blit` at scale 1 snaps to device pixels. Changed towns rebuild at 2 a frame.
     - **Input priority:** `R._busy` (drag, wheel or click within 350 ms) shrinks the sim budget and defers background work.
     - **MinHeap** is typed-array based; the simulation is unchanged, with the same history for the same seed.
     - **Tests:** `tests/p4c.js` (visual equality and freeze checks), `tests/lagprof.js`, `tests/speedprof.js`.
     - ~~**Step 2**~~ (done, Patch 4b.3). Not a simulation worker: the sim measured only ~8 of ~45 ms at z16/speed 3. Instead `twork.js` (built after render) runs `terrainPixels` in 1-3 Blob workers whose source is built from the real functions' `toString()`, so the pixels are identical.
       - `TW.ver` must be bumped whenever elev, lake, temp or tile colours change (queueTerrain, repaintTerrainBox, renderTerrain and buildTerrainCanvas do it). Workers get a fresh copy of the arrays before their next job.
       - `drainTerrainQ` hands non-urgent `TERQ` blocks to workers (`TQ_FLY` holds in-flight blocks, at most 4 per worker) and pastes results with `applyTerrainPixels`. `TQ_STAMP` drops a result if a main-thread draw touched the block meanwhile. Urgent (`TERQ_U`) stays synchronous.
       - `hiresPiece` requests pieces via `twJob` (`HI_FLY`), and `hiresFinish` builds the canvas.
       - `TW.sync = true` forces the old synchronous path (tests that need TERQ to drain inside one evaluate must set it; p4c does).
       - Balance in the same patch: `godBlast(x, y, R, why, what, add, core, ring)` destroys towns within `core` (meteor 2.5, volcano 3.3). Sink Land: 2.5x dab cost, `SINK_TOWN_RATE`, and a drowning toll via `payDrown` (powers.js). Tests: `tests/p44.js`.
5. **Round 5: Economy rework (after the map redesign).** The user's added ideas (2026-12-09):
   - city sieges in depth;
   - tiered late-game units: naval tiers, submarines, tanks, helicopters, so the late game is strategic;
   - a Clash-of-Clans layer where the player chooses where cities, outposts and army bases go.
   Also from earlier: city defence levels, and why the player's nation attacks poorly.
 Gold and materials are tracked but do nothing; every statistic shown should have a purpose. Planned:
   - gold mines and other resource structures;
   - a global economy where nations specialise in resources and trade them;
   - gold and materials spent on real things.
   The user expects this to be the biggest round.
6. **Later:**
   - ideologies and governments;
   - faith monuments and holy cities;
   - Destiny mode;
   - timelapse (not wanted yet).
   - Deferred and may be revisited: an Electron desktop wrapper; moving the simulation into a Web Worker.

## Economy notes (Round 5a)
- Every treasury change must go through `earn(civ, cat, v)` / `spend(civ, cat, v)`; p5a checks that the ledger balances exactly. Categories are in `LEDGER_IN` and `LEDGER_OUT`.
- Any change to `M.work` must call `setWork` or bump `G.workVer`; render.js caches the list of work tiles (`WKL`) keyed on it.
- Balance knobs:
  - `GOOD_BASE` (prices);
  - `workCost` (lv² scaling);
  - `WORK_LV_ERA`;
  - `maxWorks`;
  - upkeep and bankruptcy in `econCivYear`;
  - `ARMY_GOLD`, and the 0.1/soldier army pay plus the 4% court skim in politics.js;
  - research grants (6% of the treasury) in politics.js;
  - consumption rates in econCivYear;
  - the yield multipliers in sim.js computeYields.

## Walls and sieges notes (Round 5b)
- Tile arrays `M.wall` (tier 0–5 into `WALL_TIERS`; 0 = none), `M.wallHp` (0–100) and `M.wallCiv` (Int16 builder). They are saved as base64 like the work arrays. After any change call `bumpWalls()`; render.js caches wall shapes (`wallShapes()`) keyed on `G.wallVer`. Forts live in `G.forts` (render key `G.fortVer`); `fortZone()` maps each fort tile and its 8 neighbours to the fort.
- `wallsYear()` (called from `worldYear` after the per-nation loop) does all the yearly work. It builds a typed owner table once, then: takes over captured walls, decays unowned ones, quarries interior walls (no foreign land within 3 tiles), pays upkeep, repairs sections not hit for 10 months (`WALLHIT`), upgrades to the era's tier, and raises new sections on border tiles that face non-friends. It also builds AI forts, towers (`c.towers`, at most 2), siege trains (`civ.siegeTrain`) and sets the `c.nwall` cover flag.
- Wall paths are cached per 16×16-tile block (`WALL_CHUNK`, `WLR.chunks`); `drawWalls` strokes only blocks on screen. One world-sized path made zoomed-in frames about 2× slower. Battlements (dashed strokes, slow) are drawn only from zoom 9.
- An army stops at an enemy wall or fort in `moveAlong` → `wallBlocks` (sets `u.breach` or `u.breachF`). `armyTick` calls `breachTick(u)` each month until it falls. Route-finding ignores walls on purpose: a detour cost made pathing about 2.7× slower.
- Town walls: `c.whp` (0–100) must be battered to 0 in `siegeTick` before the garrison takes full losses (`cityWallStr`). A town with intact walls can still fall by blockade (after 6 months) and storm (att > 2× def).
- Balance knobs:
  - `WALL_TIERS` strengths;
  - `fortStr`;
  - the `30·sqrt(power)·siegePower/str` battering formula;
  - `WALL_MIN_TOWNS`, and the wall cap and build rate in `wallsYear`;
  - `maxForts`;
  - the decree spending rates.
- Measured in real games (2 seeds to year 400): a wall section falls in a median of 3 months; an army stopped by a fort spends a median of 5 months (1 in 10 takes 17–22). Town captures per 400 years stay about the same as in 5a.
- Map bustle (`UI.bustle`, `BUSTLE`, `bustleHide`) only hides drawn units and pins; the simulation never reads it. The `` ` `` key opens `#perfBox` (`perfSample`/`togglePerf`).

## Belief, tithe, steward and challenges (cleanup round)
- Constants in gods.js: `BELIEF_CAP` (600), `SOFT_INC` (45; income above counts half, via `softIncome`), `FAITH_INC` (42), `TITHE_RATE` (3% of a faithful nation's last-year gold income, spent into the ledger as 'tithe'), `TITHE_K`/`TITHE_MAX` (belief = 0.47·√gold, at most 30).
- `gs.inc` has four parts: base, faith, people, tithe. `gs.incRaw` is their sum and `gs.income` the softened total. The rival uses the same formula times its edge.
- `stewardYear()` runs yearly unless the player is still choosing a people, including after an outcome. It records `gs.stewLog` (last 8 years) and logs one chronicle line per year. "Rich" mode (store ≥ 70% of the cap) drops the reserve and allows up to 7 acts.
- `newChallenge()` is called after a win:
  - it pushes the outcome to `gs.laurels`;
  - swaps the goal and raises `gs.diff` one step;
  - sets `gs.reckon` (now + 350) in place of `RECKONING`;
  - revives the rival, and if no nation is free it takes the strongest non-vassal nation and founds its faith there.

## Working notes
- Layouts must keep working from 1280×720 up to 5120×1440. The user cares about pacing (events shouldn't flash by) and about the game never freezing.
- After every change, run the e2e suite and at least one soak test before delivering.
- Report measured numbers honestly.
- `README.md` (one folder up) has the full changelog and the tests performed in each round.

# Project Genesis: the goal

## What this is
Project Genesis is a god game. You watch nations rise, fight, trade and pray in a living world, and you are a god who shapes it with powers: miracles, disasters, blessings and wars. A rival god plays against you for the souls of the world.

It started as a single web page. It now has a real 3D view as well.

## Where we are (11 December 2026)
- **`ProjectGenesis.html`**: the full game in flat 2D, the tested and stable version. Double-click it to play in a browser.
- **`Genesis3D.html`**: the same game drawn in real 3D (Three.js): mountains, water, forests, towns, fields, clouds and armies. Clicks and powers work on the 3D ground. This is the new direction and is still being polished.
- The player's verdict on the current game: "pretty good, runs pretty solidly, pretty fast."
- The owner's verdict on 3D: much faster than 2D and looks much better. They plan to **stay with the browser version** (a desktop app now looks unneeded; a website later is likely).
- 3D round 2 (11 December 2026), done:
  - real-looking water;
  - towns change with the nation's age (huts → gable houses and keeps → brick and domes → glass towers);
  - walls grow, add towers and a second ring, and take the defence-rank colour as a town is fortified; a glowing ward from Diamond up;
  - a gold ring and light beam on the selected town, rings round a selected nation's towns, a white ring under the mouse;
  - every map mode works again; smooth borders with red war fronts;
  - wagons, walkers and boats for caravans, settlers and migrants, sized to stay visible at any zoom;
  - national walls and forts in 3D.
- 3D round 3 (11 December 2026), done:
  - smoother play: border and nation colours redraw only where they change, about once a second; towns and fields catch up every few seconds; automatic quality drops resolution, then shadow detail, on slow computers;
  - richer 3D terrain palette; the nation tint fades when zoomed in;
  - fields keep their colour, seasons only nudge it;
  - towns sit on levelled ground on hills;
  - the sea fades into open ocean past the map edge (no hard box);
  - caravans at true size, hidden when zoomed far out.
- Ideas the owner liked but not built yet: towns on mountains and snowy peaks (needs a game-rule change, not just drawing).
- Live website: https://jothepro2003-blip.github.io/project-genesis/ (GitHub Pages, from `main`). `genesis3d/build.sh` writes both `Genesis3D.html` and `index.html`.

## Where we're going
The owner wants this to be **more than they ever hoped it could be**: it should look amazing and run smoothly, with the sky as the limit.

1. **On the web.** The owner now prefers the browser version (a desktop app is on hold). Later it may go on a website.
2. **The 3D look, finished everywhere:**
   - real soldiers, ships, tanks and planes;
   - 3D explosions, fire, lightning and nukes;
   - event pins and effects in 3D (they are still flat 2D on top).
3. **Atmosphere:** day and night, weather, glow, and quality settings so it runs on weaker computers too.
4. **No lag, even late in the game and at top speed.** Move the simulation into a background thread (Web Worker) so drawing and clicking never wait for it.
5. **A new look for the menus and panels** to match the 3D world.

## How the owner likes to work
- Explain things **plainly and simply**. No jargon; say what it means for the game.
- **Be honest.** Report measured numbers, say what wasn't tested and what is still rough.
- Show the work: send the playable file and screenshots after each round.
- The owner play-tests and sends notes; each round answers those notes.

---

## For Claude: how to pick this up
- **Read first:** `genesis-src/HANDOFF.md` explains how the game's code fits together. `README.md` is the round-by-round history with measurements.
- **The 2D game (`genesis-src/`):**
  - Plain JavaScript files, all global (no modules), joined into one page.
  - Build order: util, world, data, sim, politics, economy, walls, powers, warfare, gods, render, twork, units, audio, ui, panels.
  - `sh build.sh` writes `../ProjectGenesis.html` (needs Python 3).
- **The 3D layer (`genesis3d/`):**
  - `src/render3d.js` draws the world with Three.js. It takes over `drawWorld`, `s2w` and `w2s`, so the game's own camera, clicks and powers work on the 3D ground.
  - Effects, pins and the brush ring are still drawn by the 2D canvas, on top of the 3D view.
  - To build: `npm install`, then `sh build.sh`. This bundles the game's scripts from `../genesis-src/` together with the renderer into `../Genesis3D.html`.
- **Keep the folder layout as it is:** `genesis-src/` and `genesis3d/` side by side. Each build script finds the other folder by that layout.
- **Tests:** Playwright scripts in `genesis-src/tests/` and `genesis3d/tests/`, run with `node <name>.js`.
  - The 3D tests start Chromium with SwiftShader (software graphics). Frame rates from them mean nothing for real hardware; on a real machine, measure with the in-game ` key readout.
- **Desktop app:** the plan is to wrap the built page in Electron (or Tauri). The simulation runs the same in an app as in a browser. Real speed gains come from the Web Worker and the GPU renderer.
- **Rule:** never put model names in the game files or the docs.

## 3D round 4: mood and texture (2026-12-11)
The user felt the map was flat, too bright and had harsh shadows, and missed the "texture" of the 2D map. They also wanted darker, war-fitting tones that still look like the real world. Done:
- Earthier palette: olive meadows, dark woods, ochre steppe, umber rock, deeper trees with some autumn ones.
- Ground texture in the terrain shader: dry/lush patches, fine grain, layered rock on slopes, small bumps that catch the light.
- Softer shadows (shadow intensity 0.55), more fill light, slightly lower sun, exposure 0.98.
- Muted sky and haze; darker, less neon water with less glare and calmer lagoon foam.
- A soft dark vignette at the screen edges.

## 3D round 5: life and camera (2026-12-11)
User feedback after round 4: a huge improvement overall. They wanted swaying grass (without lag); fields as little squares looked odd on the textured land; boats and other moving pieces were weak; borders looked odd; clouds were ellipses; the Chronicle Camera should zoom in cinematically and follow marching troops; and the map should be turnable. They offered to make 3D assets with another designer. Done:
- Farmland painted into the ground shader: each farmed tile is a patchwork of plots with furrows, hedge gaps and fallow plots (also cheaper: field updates went from ~10.7 to ~2.6 ms).
- Swaying grass tufts close up, placed and animated entirely on the GPU (off when zoomed out or on low quality).
- Fluffy cumulus clouds made of soft billboard puffs; clouds drift a little faster while paused.
- 11 real ship models (galley, trireme, cog, galleon, ironclad, steamer, destroyer, battleship, carrier, submarine, freighter), with sails and flags in the owner's colour.
- Borders: a painted look, fading to half strength close up.
- Chronicle Camera: only films telling events (wars, disasters, revolts, wonders...), swoops low and circles; between events it rides behind the largest marching army. Touching the map hands control back for 6 s.
- Turning the map: right-drag (a right-click still opens the menu), plus a compass widget (⟲ ⟳, click the needle to face north) and the , . keys.
- ASSETS.md lists the models the user's designer could make (.glb, Y-up, +Z forward, low poly, a "team" material for nation colour).
Still code-built: soldiers (capsules), aircraft (drawn in 2D), wagons.

## 3D round 6: getting around, trees, war room (2026-12-11)
Feedback: the camera was too spinny; dragging only made sense facing north; they doubted the grass; trees lacked texture; clouds praised. New idea: the whole world as a war table in a war room (Game of Thrones style). Done:
- Grab-the-ground dragging (like Google Earth): the spot you press stays under the cursor whatever way the view faces. WASD/arrows move the way the view faces.
- Calmer camera: slower turning; the Chronicle Camera circles slowly and no longer swings round behind armies.
- Grass shows from a middle zoom over a wider area, taller and clearer; none on rivers.
- Trees: tiered firs, clumped broadleaf crowns, leaf texture, shading deep in the crown, small bumps.
- War Room view (🏰 button by the compass, or G): the world sits in a carved oak frame with a brass edge on a great table, with candles, markers and a dagger, in a dark stone hall with nation banners. The sea ends at the frame; you can zoom out further to see the room. The choice is remembered.

## Patch 6.1: 3D that never silently falls back (2026-12-11)
The user saw the site "revert to 2D". The file on GitHub was the 3D build, so the 3D view must have failed to start on their machine (probably the browser blocked WebGL after the heavier round-6 graphics strained the GPU), and the game silently showed the 2D map. Now:
- If 3D can't start, a clear message says why, how to fix it (fully restart the browser; chrome://gpu), and offers "Try 3D again".
- If the graphics card drops the 3D view mid-game, drawing pauses and comes back at lighter quality (no grass, lighter trees), remembered until a later session runs 10 good minutes.
- Lighter by default: 2048 shadow map (was 4096), cheaper leaf shading, about 30% fewer grass tufts.

## Patch 6.2: computers without a graphics card, ship detail (2026-12-11)
On the user's computer without a graphics card the 3D still did not start after a Chrome restart. On a computer with one it runs smoothly. Asked for: a lighter version for such computers instead of 2D, texture on the ships, and an answer for the designer about nation banners. Done:
- When 3D can't start, the message now checks what the browser offers (WebGL 2, WebGL 1, or none, and the graphics chip it reports) and gives matching steps: turn on "Use graphics acceleration when available", enable chrome://flags/#ignore-gpu-blocklist, or try Edge or Firefox. The game needs WebGL 2; a browser that offers no WebGL can't be helped by any 3D setting.
- Graphics button by the compass: Auto / Low / High, remembered. Low: no shadows, no grass, no ground, leaf or ship texture, normal pixel density. High: every effect, never lowered automatically.
- Ships get painted-on detail made in the shader (no image files): planks on wooden hulls, plates, rust and grime on steel, weave and sewn panels on sails. Off in Low.
- The compass bar is centred over the map area so the legend no longer covers it on narrower screens.

## 3D round 7: who is where, how many people, a fuller world (2026-12-11)
Feedback: hard to see where nations are, especially your own; no way to see how many people live in a city (important for war); clouds vanish in the war room, which is far too dark; the world floats alone in an empty sea (wanted land beyond the edge, out of reach); more for strong graphics cards. The designer's 60 models were said to be on GitHub, but they had not arrived in the repository yet.
- Your nation: a gold tint and edge over all your land at every zoom, ★ before its name and its cities' names, gold-framed city tags. ★ button by the compass (or the Home key) flies to your capital.
- Nation colours stay stronger when zoomed in; your nation's name stays readable close up.
- City tags show the number of people and size pips; ♛ marks capitals, ⚔ and a red edge a city under siege, a thin red edge a nation at war. Your cities and cities at war show from further out. Tags never cover each other: the most important (capitals, your cities, bigger places) win.
- War room: clouds stay, kept inside the frame like a spell over the table; the hall is lit by tall windows and daylight instead of near darkness.
- Islands and coasts with turquoise shallows lie all round the playable world, out of reach (hidden in the war room).
- Graphics: Ultra setting for strong graphics cards (picture drawn at 1.5x or more, 4096 shadow map, thicker grass reaching further), never lowered automatically.
- The designer's first 60 models arrived (moved to `assets/`). Ships (all 12, including a new oil tanker that carries some of the oil-age trade) and armies (one look per military age, cannon and tanks among the men later, a banner at the head) now use them. They load from `assets/` on the website; if a file can't load (for example the HTML opened from disk), the code-built model stays. Low graphics keeps the simple soldier figures. Aircraft, carts, buildings, towers, walls, resources and nature models are next.
- ASSETS.md: status of the models, and a prompt for the designer to build a proper War Room hall.

## Patch 7.1: the designer's War Room, map edge, who your enemies are (2026-12-11)
Feedback: the map on the war-room table was far too bright; the map still had a hard edge; the God panel was congested and it was hard to tell who the enemy is.
- War Room: the designer's hall, table and props (`assets/room_*.glb`) load the first time the War Room opens. The table frames the real map; candle flames flicker and light the table. The room lights itself, so the map is lit normally again. The code-built room is the fallback.
- Map edge: the last tiles of open water deepen into the ocean and the water turns fully opaque there, so the straight line at the border is gone.
- God panel: ⚔️ Friends & Foes near the top (the rival's people, nations at war with your people and how each war goes, allies, nations that worship the rival). Long explanations fold away behind ▸ and stay open once opened. Both 2D and 3D.
- 3D map: enemy nations' names glow red with ⚔; the rival's people glow violet with 👁.

## Patch 7.2: a War Room that doesn't look like Lego (2026-12-12)
Feedback: the designer's room (kept under 30,000 triangles) looked flat and plastic: no texture, no dramatic light.
- Surfaces are painted on in the shader, by material: wood grain with rings and streaks, veined polished marble, woven carpet with a diamond lattice, brushed gold with engraving and tarnish, stone blocks with mortar, mottled plaster, leather, parchment. Grime gathers where walls meet the floor. No new files, no extra triangles.
- Metal and marble reflect a soft room environment instead of looking like plastic.
- Light: a pool of light round the table; the hall darkens with distance and height. Sunbeams with drifting dust fall through the back windows. Table, chairs and props cast shadows.

## Patch 7.3: no more national walls or outposts (2026-12-12)
- Nations no longer build walls along their borders or forts on the frontier; walls and forts in old saves vanish in the first year. The Outpost power is gone from the toolbar, the Age of Dawn and the steward.
- Towns keep their own walls, Fortify, towers and siege trains. The yearly wall pass no longer scans every tile, so it costs less.

## Patch 7.4: towns from the designer's models (2026-12-12)
- On High and Ultra, towns are now built from the designer's models. Houses change with the age: huts, then timber, stone, brick, and apartment blocks in the middle of modern towns, with towers at the heart of big cities in the last age.
- Each town has one landmark at its centre: a temple in early ages, then a castle for capitals and a cathedral (or a factory in the industrial age) for other towns, and a skyscraper in the modern age. Houses make room around it. Roofs take a little of the nation's colour.
- Town walls and towers use the designer's stone, brick and concrete models. Modern walls get half as many towers, set lower, so they don't look like a prison. Early-age palisades stay code-built.
- Low graphics (and Auto when it drops to Low) keeps the old built-in shapes, because a big world has around 8,000 houses.
- New test: `genesis3d/tests/towns3d.js` (needs http) shoots the biggest town of each age.

## Patch 7.5: new concrete wall and tower (2026-12-12)
- The designer's new concrete wall replaces the ribbed one: a solid panel with a plinth, a joint band, a coping cap and razor wire, built to be squeezed round a town. The matching guard tower has a cabin, a searchlight and a flag in the defence rank's colour.
- The workarounds for the old pieces (extra-thick segments, short towers) are gone; modern walls still get half as many towers as older walls.

## Patch 7.6: islands all the way round (2026-12-12)
- The islands beyond the map edge are spread evenly round all four sides and the corners, so the horizon has land whichever way the camera turns.
- Removed the unused screenshots folder.

## Patch 7.7: every walled town shows its walls (2026-12-12)
- Bug: some Gold and Platinum towns had no walls. Two causes:
  - The 3D view could only draw a fixed number of wall pieces. A large late-game world asked for more (about 22,000 concrete pieces against room for 14,000; 28,000 plain blocks against 24,000), and the towns drawn last silently lost theirs. The limits are raised, and the designer's walls use about 30% fewer, longer segments.
  - Next to a lake or the sea, part of the ring (and some houses) sat below the water. Walls now stand in the water like a harbour wall, and houses are not placed under water.
- `G3._cityUse()` lists any piece type that runs out of room (empty when all is well).

## Patch 7.9: back to the original War Room (2026-12-12)
- War Room v2 (Patch 7.8) was tried and taken out: it looked bad in game. The v1 room is back, with its shader surfaces, sunbeams and lighting from Patch 7.2.

## Patch 7.10: fewer, bigger cities (2026-12-12)
- New cities must keep further from existing ones: small 7.5 tiles (was 6.6), medium 8 (was 5.6), large 7.8 (was 5.4); tiny stays 7.5.
- Measured at year 300: medium worlds have about 166 cities instead of 281, large about 293 instead of 453. The number of nations and wars stays about the same, and a typical city has about twice the people, so towns look like towns.
- Provinces reach further to match (they already scale with the gap).

## Patch 7.11: better mountains (2026-12-12)
- Mountains in 3D get sharp crests, spurs and gullies from ridged noise, added only where the ground is already high (no change to lowlands, coasts or towns, which keep their flat ground). The roughness varies across the map, so some ranges are craggy and some gentler.
- Snow sits along the crests; bare rock shows on the steep faces.
- The ground texture on cliffs runs up the face instead of being stretched into vertical smears, and the rock banding is softer and less regular.
- Looks only: the simulation's terrain is unchanged.

## Patch 7.12: day and night (2026-12-12)
- In 3D the world now turns through day and night in real time: about 7 minutes in all, mostly day, then a warm orange dusk with the sun low and long shadows, a short blue moonlit night, and a dawn.
- At night each town glows with a warm pool of light and twinkling windows, bigger and brighter with more people; a town under siege glows red. From far out the whole map shows where the people live.
- The sea, the sky, the clouds, the grass and the far islands all darken and take the moon's colour; the sun's glint on the water becomes the moon's.
- The ☾ button on the compass turns the cycle off (always day) and back on; the choice is remembered. The War Room always stays in its own light.
- `G3.timeOfDay(t)` fixes the time for screenshots and tests (0.3 day, 0.7 dusk, 0.82 night); `G3.timeOfDay(null)` lets it run again.

## Patch 7.13: small fixes (2026-12-12)
- A town on a tiny island is walled round its own houses (a little sea fort) instead of a ring standing out at sea.
- The "belief is full" message test now starts just under the line; the message itself always worked in play.

## Patch 7.14: War Room v3 (2026-12-14)
- A new War Room hall, table and props (made in Blender, light baked into the textures) replace the v1 room files in `assets/` (same names, same size and layout; v1 is still in the git history).
- The baked parts are drawn unlit, exactly as painted: no game lighting, tone mapping, fog or civ tint. The banners keep their own red-and-gold crest.
- The candle flames (24 on the walls, 4 on the table, 1 on the desk) still glow and flicker; the flicker now reaches the flames in all three files, not only one.
- The table still stretches to fit the map on every world size (checked tiny and large).
- The normal and roughness maps are taken out of the files, since an unlit room never uses them: 11 MB down to 6.6 MB to download the first time the War Room opens.
- The window sunbeams are gone with v3 (the windows are part of the baked texture); the code-built room is still the fallback without http.

## Patch 7.15: what you see from above, glowing borders, locked buttons, real far islands (2026-12-14)
- **War Room from above:** zoomed all the way out or looking straight down, the camera went above the hall's roof and the screen was brown. Now the hall is cut away like a doll's house: anything between the camera and the table goes, and from above the roof the roof and the upper walls lift off, so you look down into the room at the table. Normal views are unchanged.
- **Glowing borders:** every national border now glows in the nation's own colour (war fronts in red), with a soft halo. Faint by day, vivid at night, so you can tell who is who in the dark.
- **Town lights:** they no longer swell as you zoom out. Each is a tighter pool over the town itself with more lit windows, so towns look like towns instead of big blobs of light.
- **Side panel powers:** the divine-action buttons for a city or nation follow the same age locks as the toolbar: a power of a later age is greyed out, shows 🔒 and its unlock year, and cannot be pressed (they always refused when cast; now they look it). A power you cannot afford is dimmed; one still gathering strength is locked with a countdown in its tooltip.
- **Far islands:** remade like the real land: noise-shaped with ridged mountains, coloured from the map's own lowlands, with the same rock, snow and sand rules and the same painted ground detail. The sea knows how deep it is round them, so they get the same turquoise shallows and rolling surf as the map's coasts (the old flat halo is gone).
- New tests: `genesis3d/tests/topdown3d.js` (War Room and map seen from straight above, zoomed out) and `genesis-src/tests/p715.js` (panel powers locked by age). `genesis3d/tests/nightlook3d.js` takes day and night screenshots.

## Patch 7.16: moonlit nights, calmer border glow, testing on a real graphics card (2026-12-13)
- **Nights in 3D are moonlight, not black:** the moon is brighter (0.95, was 0.55) and the sky light stronger (0.78, was 0.42) with a lighter ground bounce, so hills, coasts and fields stay readable in a cool blue-grey. The sea, clouds and grass darken less (night dim 0.46/0.52/0.68, was 0.30/0.36/0.52), and the fog and horizon are a little lighter to match. Measured on the test world, the middle of the screen at night is about 45% brighter (median 30 → 43 out of 255). Daytime is unchanged.
- **Border glow at night cut by about 38%** (strength 0.65, was 1.05), with a narrower, fainter halo (blur 1.6 px at half strength instead of 2.5 px at 0.8). Borders still show clearly who owns what in the dark without glaring. The daytime glow keeps its strength (0.5); with the smaller halo it looks the same in the screenshots.
- **Development moved to the owner's Windows PC:** the 3D tests now use the graphics card by default (`SOFTGL=1` brings back software rendering for machines without one), write screenshots to `shots/` instead of Linux-only paths, and build file URLs that work on Windows. New `genesis3d/tests/suite.js` runs the tests in parallel with its own small server (`serve.js`); the builds fall back to `python` and always write LF line endings. On the PC's Intel Iris Xe the game renders at about 50 fps in the test browser against 0.5 fps in software, and all ten main 3D tests pass in about 2 minutes.
- `cam3d`'s right-click test now clicks on a city: it clicked the middle of the screen, which after the turn could be sea, where no menu opens (the game was fine).

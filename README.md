# Project Genesis 2.0 — Civilization Simulator

A god-game civilisation simulator in a single HTML file. Nations settle a procedurally generated world, farm, trade, research, worship, wage war and collapse, all on their own. You can watch, inspect anything, champion one people, or step in with 31 divine powers.

The original round-1 version is kept unchanged for comparison in `original/`: `ProjectGenesis_v1.html`, its README and its source.

## How to launch

1. Double-click **`ProjectGenesis.html`**. It opens in your browser. There is nothing to install and no server or internet connection is needed.
2. Pick a world shape, scenario, size (Tiny to Large; the default is Small), climate and seed (a live preview updates as you change them), then click **Begin Genesis**.

It's built for desktop Chrome or Edge, and should also work in Firefox and Safari (see "Testing" for what was actually checked). It supports any window from 1280×720 up to 5120×1440 (32:9), windowed or fullscreen.

## Controls

| Action | How |
|---|---|
| Pan / zoom | Drag (right-drag also works while a power is active), WASD or arrows. Mouse wheel or `+`/`-`. `Home` fits the world |
| Pause / speed | `Space`, `1`–`5`. The top bar shows the actual simulated years per second |
| Map modes | Top bar buttons, or `M` (Shift+M goes back): Political · Terrain · Religion · Economy · Food · Unrest · Diplomacy · Gods |
| Legend | `L` or 🧭. It explains the current mode's colours; **Map symbols** explains every icon |
| Event pins | `P` or 📍. Pins mark major events of the last 15 years. Hover for details, click to fly there and inspect |
| Inspect | Click a city, territory or army. Hover anything for a tooltip |
| Champion a people | 👑 tool, or **👑 Make Chosen** on any nation. Then open the ✨ **God** tab |
| God powers | The **dock at the bottom**: 🔍 Inspect plus five families — 👑 Patron (incl. 📯 March, 📣 Call to Arms, 🏰 Fortify, ⛺ Barracks, ⛩️ Shrine, 🕍 Sanctuary) · ⛰️ Shape · ☄️ Wrath · 🌾 Bless · 🏕️ Fate. Click a family (or press `Q` `E` `R` `T` `Y` `U`) to open its tray, pick a power, click the map (brushes: drag). `Esc` closes the tray / puts the power down |
| Nuke | ☢️ **Nuke** (Wrath, Age of Ruin): click a city of a nation with Nuclear Fission, then the target |
| Defend a nation | 📣 **Call to Arms** (Patron): click a nation to fill every garrison at once, +25% defence for 10 years |
| Spread your faith | 🕯️ Prophet · ⛩️ **Shrine** on a city of your faith · 📜 **Scripture** button in the ✨ God tab |
| Attack a city | 📯 **March**: click a city to march from, then a city of another nation to march on (works for any nation) |
| Omens and prayers | The tray at the top-left lists the rival's coming blows (**Dispel**) and your people's prayers |
| Fullscreen / clear view | `F` or ⛶ · `Tab` or 🗔 hides the side panels |
| Chronicle camera | `C` or 🎥 follows major events automatically |
| Help · Save · Load · New world | `H` / ❔ · 💾 · 📂 · 🌍 |
| Sound and music | 🔊 in the top bar (volumes, music/effects on or off) · `V` mutes everything |
| Map bustle | `B` or 👥: Calm (default) · Normal · Busy. It sets how many caravans, migrants and pins are drawn |
| Performance readout | `` ` `` (the key left of 1): fps, slowest frame, drawing and simulation time |
| Outpost | 🏯 **Outpost** (Patron): click any nation's land to build it a fort |

## Cleanup round: making it make sense (this patch)

No new systems this time. This round makes what's already there work for you and explain itself.

### 🤖 The steward actually works now
- **Bug fixed:** the steward switched itself off the moment the contest was won, so after your victory it did nothing. It now keeps working after a win and in free play.
- **It does more:**
  - heals plague and ends famines in towns of your faith;
  - calls your people to arms when a town is besieged, and fortifies it;
  - gives your people knowledge and golden ages;
  - rains gold on an empty treasury;
  - calms restless cities;
  - raises forts in wartime;
  - and everything it did before (prophets, shrines, scripture, marches, vassals).
- **It doesn't waste belief:** it keeps 40 in reserve, but when your store is nearly full it spends freely.
- **It tells you what it did:** each year it writes one line in the chronicle, e.g. "🤖 Your steward healed the plague in Unuska, fortified Vroqaitu (60 belief)". The ✨ God tab lists its last five years.

### ✨ Belief: you can see when it's full, and the late game is calmer
- At the cap (600) the belief counter in the top bar **glows** and says **FULL** (on narrow screens just the glow). A message pops up when it fills. The God tab shows a store bar and how much belief has been lost to a full store.
- **Income above 45 a year now counts half.** Before this patch a late-game god earned about 90 a year and refilled the whole store in under 7 years. Now it's about 67 a year: still strong, but each big miracle matters more. The rival god follows the same rule.
- Early and mid-game income (under 45 a year) is unchanged.

### 💰 Gold now matters to you: the tithe
- Every nation whose state faith is yours gives **3% of its gold income** to your temples, and that becomes **belief**. A rich nation (mines, oil, trade) gives you more, a bankrupt one gives nothing. The rival god gets a tithe from its own nations the same way.
- Numbers from a test game: about +2 belief a year early on, +8 by year 160, about +20 by year 200.
- To make room, the part of income that comes from your faith's share went from at most 55 to at most 42.
- The ✨ God tab shows who pays you and how much. Each nation's panel now has a short **"💡 Gold and oil, in short"** box saying what its money and oil are for, and whether it pays you a tithe.

### ⚔️ Something to do after you win
The victory window now offers **New challenge**. You keep the same world and take on the other goal (Dominion → Empire, or Empire → Dominion). The rival god comes back one step stronger (Normal → Hard) with a people of its own. The new contest must be decided within 350 years. Your earlier victories are listed in the God tab. "Keep playing (no goal)" and "New world" are still there.

### Measured
- **Balance vs the rival** (bot players, 4 worlds each, 700 years):

  | Bot | This patch | 5b |
  |---|---|---|
  | Smart bot | won 3 of 4 | won 2 of 4 |
  | Do-nothing bot | lost all 4 | lost all 4 |

  An earlier round also gave the smart bot 3 of 4. With 4 worlds this is within chance: the balance hasn't moved in any clear way.
- **Top-bar fix:** on screens 1400 px wide, the "you vs rival" score was partly cut off. It now fits, and the income figure moves into the tooltip.

### Tests
- New `tests/p5c.js`: 11/11.
  - The tithe is paid and counted, and income above 45 counts half.
  - The full glow and its message.
  - The gold and oil box.
  - The steward after a win, spending a full store, and its report.
  - The New challenge button, and a rival that gets a people.
  - Save/load keeps all of it.
  - No errors.
- All older suites pass: e2e 45/45, p5b 18/18, p5a 14/14, p4c 8/8, p44 7/7, p43 6/6, r3, p42, ages, r2ui, p33.
- Four old tests needed small fixes. The tithe changes how each seeded world plays out, so a few tests landed on a different town or army than before. None of the fixes loosens what the game must do:
  - e2e: the smite test now looks for any big army if none is on the expected side.
  - p5b: the siege test picks the best-walled big town; the peace test ends all of your wars, not just one, before checking that your armies go home.
  - p44: the sink test picks a coastal town far from the meteor and volcano craters made earlier in the same test. A town almost 9 tiles from a blast may now lose nothing.
- Soak test: 300 s, medium world, speed 5, random play, sound on. It reached year 1312 with 27 save/load cycles, 0 errors and 0 stalls.

## Round 5b: Walls, sieges and war depth

This round answers your play-test notes.

### National walls 🧱
- When a nation has **3 or more towns**, it starts building walls on its own along borders with other nations. It doesn't build them against allies, vassals or its overlord. You never place walls yourself.
- The material depends on the age: **palisade** (Stone Age) → **stone wall** → **castle wall** → **bastion line** → **concrete line**. Old sections are rebuilt in the new material over time.
- An enemy army that reaches a wall **stops and batters it** until that section falls. Then it marches through the gap. Cannon, tanks and siege trains do this much faster.
- After the fighting stops, the owner **repairs** damaged sections. Walls left deep inside a nation (because its borders moved) are slowly taken down.
- Walls cost gold to build and to keep up. A nation that can't pay lets them crumble.
- Zoom in to see them. The nation panel shows a line such as "🧱 104 wall sections (concrete line) · 95% intact · 🏯 8 forts".

### Forts and the new 🏯 Outpost power (Patron family, 35 belief)
- Bigger nations build **forts** on their frontier: a stockade, then a keep, a star fort and finally a bunker. An enemy army that comes next to a fort has to storm it before it can march on.
- **Outpost** lets you place a fort yourself on any nation's land. Outside sandbox, each nation has a limit on its number of forts.

### Sieges take longer
- A walled town's **own walls** must now be battered down before its garrison takes full losses. While the walls stand, defenders lose only a quarter as many men. After 6 months the town starts to go hungry.
- A town under siege shows a **wall bar** over it, and its panel shows how intact its walls are (e.g. "walls 64% intact").

### Fortify now actually fortifies
Each use now does something visible, in this order:
1. adds a wall level;
2. gives +30% defence for a while;
3. adds a ring of **towers** (up to two).

It also mends the town's walls. Two new defence ranks sit above Diamond: **Master** and **Grandmaster**.

### Gold now follows your decree
Each decree spends part of the treasury on its aim:
- **Fortify:** walls, forts and towers.
- **Expand:** bigger settler parties.
- **Crusade:** a siege train, which breaks walls faster.
- **Prosper:** grain for the hungriest towns.

The ✨ God tab shows what the decree spent last year ("💰 Last year the decree spent …").

### Armies no longer turn back without a word
I followed every army that turned for home in 24 test wars:
- about 1,000 turned back because a **peace treaty** had just been signed;
- about 540 because they **couldn't reach any enemy town** (another continent and no fleet);
- about 190 because they **lost a battle**.

Now:
- Nations no longer sign peace while their armies are still marching and no battle has been fought yet.
- A war you start with **Incite War** runs for at least 8 years before peace talks.
- Armies are only raised in towns that can actually reach the enemy.
- When one of *your* nation's armies turns back, the chronicle says why, e.g. "🕊️ The War of … is over, so the Ulsari armies in the field turn for home."

Incited wars used to last a median of about 3 years. Now the median is 4, and the longer ones run 6–7 years.

### Oil on every world
Every landmass of 250 tiles or more now has at least a few oil fields, whatever its climate. I checked 7 test worlds; every big landmass had oil.

### A calmer map (👥 button or `B`)
- **Calm** is the new default. It draws only part of the caravans and small migrant groups, and fewer old event pins. **Normal** and **Busy** show more.
- This only changes what is drawn; the simulation is the same.
- Honest note on lag: in my test browser, Calm and Busy ran at the same frame rate. The slowness I measured here comes from the test machine's software graphics, so I could not reproduce your lag.

### Performance readout (`` ` `` key, the one left of 1)
It shows frames per second, the slowest frame, drawing time, simulation time and how many things are on the map. If the game feels laggy, a screenshot of this box tells me where the time goes.

### Stronger unit tiers
- Late ages now field **battleships and destroyers**, then **carriers and submarines**.
- Large modern armies are escorted by **helicopter gunships**.

### What changed, measured (4 test worlds, 400 years each)
- **Wall breaking:** a wall section falls in a median of 3 months. An army stopped by a fort spends a median of 5 months there, and 1 in 10 takes 17–22 months.
- **Towns still change hands:** about as often as before (3 worlds: 400/226/284 captures, against 447/155/252 in 5a). More sieges now fail against the walls (25–57 per world, against 5–29).
- **Simulation speed:** about **14% slower** on average, because of the extra war logic. Wartime is the slowest part.
- **Frame rate** (my test browser, medium world, same machine, 5a → 5b):

  | View | 5a | 5b |
  |---|---|---|
  | Zoomed in, paused | 45 fps | 36 fps |
  | Whole world, fastest speed | 40 fps | 36 fps |
  | Zoomed in, fastest speed | 29 fps | 25 fps |

  This browser's numbers move by ±5 fps from run to run. The first wall drawing cut the zoomed-in frame rate to 24 fps; I fixed that before delivery (walls are now drawn only for the part of the map on screen). The remaining gap at top speed is the extra war simulation.

### Tests
- New `tests/p5b.js`: 18/18 (walls built on borders, an army batters through, town walls hold for months, Fortify to Grandmaster, Outpost and fort limit, decree gold, turn-home messages, no peace before a blow, interior walls taken down, save/load, bustle, perf readout, no errors).
- All older suites pass: e2e 45/45, p5a 14/14, p4c 8/8, p44 7/7, p43 6/6, r3, p42, ages, r2ui, p33. `p4b` passes 11–12 of 12: its close-zoom timing check fails about one run in two in my test browser. The 5a build gives the same timings in that spot, so it isn't new.
- Some old tests needed small updates because wars now run longer and towns get towers on their own (e.g. a test that needed two nations at peace, and the Fortify test, which now expects Grandmaster).
- 5-minute soak at top speed on a medium world: 1,310 years, 27 save/load cycles, 0 errors, no stalls.

## Round 5a: Economy

Before this round, gold and materials piled up and did nothing: a big nation could sit on a million gold. Now towns build things that make money and materials, nations trade with each other, and nearly everything costs gold.

### Mines, quarries and other works on the map
Each town builds **works** on the tiles around it. They are drawn on the map once you zoom in a little.
- ⛏️ **Mines** (gold, silver, iron and so on), 🪨 **quarries**, 🪓 **lumber camps**, 🐎 **pastures**, 🌿 **plantations** (spice, vineyards, incense…), and 🛢️ **oil wells**.
- Each work has 3 levels. Level 2 arrives in the Iron Age and level 3 in the Industrial Era. The name changes with the level: an Iron Mine becomes a Deep Iron Mine, then an Industrial Iron Mine.
- A town gets more work slots as it grows: from 1 for a small village up to 8.
- Works cost gold and stone to build, and more for each upgrade.
- War, sieges, meteors, volcanoes and quakes can damage or wreck them.

### Oil
- **Oil** is a new resource, mostly under deserts, tundra, swamps and wasteland. It stays hidden until the first nation reaches the Industrial era. That moment is the **Oil Age**, and the chronicle announces it.
- After that, wells are built and armies of that era need oil to fight at full strength.
- The world map itself did not change: oil was added without moving any mountain, river or deposit.

### The world market (new 💰 Market tab)
- Timber, stone, iron ore, horses, luxuries and oil each have a **world price**. The price rises when more is wanted than is offered, and falls when there is a surplus.
- A town that runs short buys from its own nation first. Once a nation has Currency (Iron Age), or a market or harbour, it can also buy from foreign nations.
- Nations end up **specialising**. The tab shows each nation's main exports and imports, and the top seller of each good.
- Price shocks (for example a war that cuts off iron) are announced in the chronicle.

### What gold is spent on
The Market tab and each nation's panel show a **purse**: last year's income and spending, line by line.
- **Income:** taxes, caravan trade, mines and deposits, exports, plunder, tribute and gifts from the gods.
- **Spending:** buildings (farms, temples, walls and so on now cost gold), works, upkeep of buildings, raising and paying armies, mercenaries, research grants (spending gold speeds up research), imports, wonders, tribute, and court corruption.
- A nation keeps a reserve and will not build when it is short.
- A nation that runs out of gold goes **bankrupt**. Its buildings fall into disrepair, its garrisons and armies shrink (mercenaries leave first), and stability drops.
- **Materials matter too.** Towns use up timber and stone as they live, and armies need iron (and horses, and later oil). Running out causes a "Shortages" stability penalty, and armies without supplies fight at about a third of their strength.

### New power: ⛏️ Strike a Vein (Bless group, 40 belief)
Click a tile to raise a rich gold vein. If the tile is in a town's land, the town builds a gold mine there at once.

### What changed, measured
I measured 4 worlds at year 400, before and after:

| | Before | After |
|---|---|---|
| Typical nation's treasury | 30–37k gold | 11–19k gold |
| Richest nation | 1.0–2.1 million | 230–550k |
| Years a nation spent bankrupt (whole world) | 1–5 | 58–134 |
| Techs discovered | 28–32 | 26–29 |
| Works on the map | — | about 1,050–1,200 |
| Oil Age begins | — | year 145–188 |

**Speed:**
- The simulation is about 5–15% slower per century of game time.
- Close zoom showed a few fewer frames per second in my runs. The new map art itself costs about 1 ms a frame, so most of that gap is run-to-run noise.
- Works are drawn from a cached list, so a big map with no works on screen costs almost nothing.

### Tests
- New `tests/p5a.js` passes 14/14. It checks:
  - world generation is unchanged and oil is placed;
  - works are built, and wells only appear after the Oil Age;
  - the purse balances to the coin;
  - prices move and goods are traded;
  - bankrupt nations stop building;
  - army supplies, and desertion when unpaid;
  - Strike a Vein;
  - the panels, and that save/load keeps the works.
- All earlier suites pass:
  - p44 7/7, p43 6/6, p4b 12/12, p4c 8/8, p42 13/13;
  - ages 15/15, r2ui 13/13, r3 12/12, p33 15/15, e2e 45/45.
- A 5-minute soak at top speed with random clicks gave 0 errors and 0 stalls.
- I also fixed an older bug: a nation's border sometimes kept its old colour after it was recoloured.

## Patch 4b.3: Lag, step 2, and fairer god powers

### Meteor and volcano now wipe a city out
They have long cooldowns, so they now hit hard:
- **Falling star (meteor):** any town within about 2½ tiles of the impact is destroyed outright, whatever its size. Towns further out lose up to 60% of their people and some wall levels.
- **Volcano:** any town within about 3 tiles is buried and destroyed. Towns further out lose up to 50%.
The chronicle records each town "wiped from the earth", and the toast lists what was destroyed.

### Sink Land no longer deletes a city for a few points
- A Sink Land dab costs 2.5 times a normal brush dab (1.0 belief instead of 0.4).
- Land within about 1½ tiles of a town sinks at a third of the speed.
- A town will not go under the sea unless you pay a **drowning toll**: 30 belief plus 1 for every 120 people, up to 300. Until it is paid, the ground under the town holds just above the water. If you cannot pay, you are told so and the town stays dry.
- In sandbox mode the toll is free.

### Lag, step 2: terrain drawing moved to background threads
Before building step 2, I measured where the time goes in the heaviest case, close zoom at speed 3. The simulation was only about 8 ms of a ~45 ms frame. Moving the whole simulation into a background worker would be a very large and risky rewrite (every panel, power and click reads the world directly), and it would save the smallest share. Most of the frame was spent drawing: making terrain pixels for the close-up pieces and for repaints after quakes, brushes and fires. So step 2 moves that work instead.

- **Terrain pixels are made in up to three background workers** (one fewer than your CPU's cores, at most three). They run exactly the same recipe as before, so the picture is identical, checked byte for byte. The main thread only pastes the finished pixels in and draws the small glyphs (trees, hills) on top.
- **Close-up pieces** are requested from the workers. Until a piece arrives, you see the old piece, or the slightly softer map, for a frame or two.
- **Your own brush and powers** still draw at once on the main thread, so they show immediately. A worker result that arrives after a newer brush stroke on the same spot is thrown away rather than drawn over it.
- If the browser cannot start a worker, everything is drawn on the main thread as before.
- At speed 3, the full-map border rebuild now takes 4 ms slices instead of 8.

**Measured** (`tests/lagprof.js`, medium world, year 400, headless Chromium with software rendering; "longest" is the longest single frame):

| View | Before step 1 | After step 1 | After step 2 (now) |
|---|---|---|---|
| World, paused | 43 fps | 44 fps, 50 ms | 53 fps, 50 ms |
| World, speed 1 | 35 fps, 141 ms | 41 fps, 50 ms | 53 fps, 50 ms |
| World, speed 3 | 25 fps, 184 ms | 48 fps, 50 ms | 45 fps, 50 ms |
| Zoom 9, paused | 57 fps | 52 fps, 50 ms | 52 fps, 50 ms |
| Zoom 9, speed 1 | 55 fps, 112 ms | 45 fps, 50 ms | 52 fps, 33 ms |
| Zoom 9, speed 3 | 43 fps, 162 ms | 48 fps, 33 ms | 46 fps, 67 ms |
| Zoom 16, paused | 38 fps, 63 ms | 52 fps, 50 ms | 52 fps, 50 ms |
| Zoom 16, speed 1 | 37 fps, 205 ms | 54 fps, 33 ms | 46 fps, 67 ms |
| **Zoom 16, speed 3** | **22 fps, 298 ms** | **20 fps, 67 ms** | **36 fps, 67 ms** |

The big win is the case that was still heavy: close zoom at speed 3 went from 20 to 36 fps. The average work per frame there dropped from about 16 ms to about 11 ms (`p7`, same view, workers on vs off). Some rows moved a few fps up or down between runs; that is run-to-run noise in this headless test, not a real change, since nothing else in those views changed.

**What is left:** at close zoom and speed 3, the remaining cost is mostly the border rebuild (about 10 ms when borders move a lot) and the rare frame where many towns change at once. If it still feels heavy on your machine, the next step would be moving the border drawing into a worker too.

**Tests:**
- `tests/p4c.js` 8/8. New check: worker pixels are identical to the main thread's (24 regions at both detail levels, 0 differing bytes), and a quake's queued repaint lands through the workers.
- `tests/p44.js` 7/7 (new). It checks that a meteor destroys the largest city, a volcano destroys a great city, towns further out lose 0-60%, a Sink Land dab costs 1.0, an unpaid town holds, and paying the toll drowns it.
- p42's old meteor check ("a meteor no longer destroys a big city") was turned around to match the new rule.
- All suites pass: p43 6/6, p42 13/13, p4b 12/12, e2e 45/45, ages 15/15, r2ui 13/13, r3 12/12, p33 15/15.
- 300 s soak on a medium world at top speed reached year 2437, with 29 save/load cycles, 0 errors and 0 stalls.

## Patch 4b.2: Lag, step 1

This patch is about lag: stutter, freezes, and the map feeling hard to click and look at. How fast the years pass is unchanged. Nothing about the game itself changed: the same seed plays out exactly the same history as before (checked over 250 years).

**What made it lag, and what was done**
- **Borders were rebuilt for the whole world, several times a second.** One rebuild took 30–180 ms and caused every big freeze. Now only the land near a change is redrawn. That is usually 1–13 ms, and the result is identical to a full rebuild, byte for byte. A full rebuild, which now happens only when you switch map mode, is spread over several frames, and the old borders stay on screen until the new ones are ready.
- **The whole map background was repainted every frame while you dragged it.** Now the picture is shifted and only the strip that comes into view is painted. When something on the map changes, such as land repainted or borders moved, only that patch is redrawn.
- **About 300 town markers and names were drawn from scratch every frame** when zoomed out. Each is now drawn once and reused, at your screen's own sharpness.
- **Quakes, volcanoes and falling stars repainted their terrain mid-turn,** costing 40–75 ms each. They now join the repaint queue, which spends a few milliseconds a frame. Your own brush strokes and powers jump the queue and show within a frame or two.
- **The terrain image is kept in tiles,** so repainting one spot no longer makes the browser copy the whole world image.
- **The close-up terrain is built in smaller pieces,** about 10 ms each instead of about 40.
- **Your input comes first.** While you drag, zoom or click, the simulation and the background work take a smaller share of each frame. Hover tooltips are worked out once a frame instead of on every mouse movement.
- **Faster route finding and territory spread.** Route finding and territory spread no longer create work for the garbage collector. Simulating 250 years in one go took 4.4 s instead of 8.2 s.

**Measured** (`tests/lagprof.js`, medium world, year 400, headless Chromium with software rendering, so a real graphics card should do better; "worst" is the longest freeze):

| View | Before: fps, worst freeze | After: fps, longest frame |
|---|---|---|
| World, paused | 43 fps | 44 fps, 50 ms |
| World, speed 1 | 35 fps, 141 ms | 41 fps, 50 ms |
| World, speed 3 | 25 fps, 184 ms | 48 fps, 50 ms |
| Zoom 9, paused | 57 fps | 52 fps, 50 ms |
| Zoom 9, speed 1 | 55 fps, 112 ms | 45 fps, 50 ms |
| Zoom 9, speed 3 | 43 fps, 162 ms | 48 fps, 33 ms |
| Zoom 16, paused | 38 fps, freezes up to 63 ms | 52 fps, 50 ms |
| Zoom 16, speed 1 | 37 fps, 205 ms | 54 fps, 33 ms |
| Zoom 16, speed 3 | 22 fps, 298 ms | 20 fps, 67 ms |

Other measurements:
- Dragging the map at world view costs about 6 ms a frame, down from about 21.
- A click shows on screen within 7–45 ms.
- The year-end turn averages 4–5 ms; its rare spikes are about half what they were (about 15–28 ms, down from 30–35).

**Still to do:** close zoom (z16) at speed 3 is better but still the heaviest case, because new and changing towns and close-up terrain are drawn in high detail. Step 2, running the simulation in a background worker, would help there if it still feels heavy on your machine.

**Tests:** - `tests/p4c.js` 7/7. It checks that the borders and the cached background are identical to a full redraw, that quakes no longer freeze the game, that the brush shows at once, and frame times.
- Older suites all still pass: p43 6/6, p4b 12/12, p42 13/13, e2e 45/45, ages 15/15, r2ui 13/13, r3 12/12, p33 15/15.
- 300 s soak on a medium world at top speed reached year 2278, with 28 save/load cycles, 0 errors and 0 stalls.

## Patch 4b.1: Sandbox without limits, a predictable meteor

**Sandbox: no waits, no caps for you.** The rival god still plays by the rules.
- **Fortify** works again at once (the 15-year wait is gone), and any town can climb all the way to Diamond. Once the walls are as high as they go, Fortify adds the +30% defence, then a level-3 army base.
- **Call to Arms** has no 12-year wait.
- **Meteor and Volcano** have no cooldown (already true; unchanged).
- **Missions and Shrines** have no cap (the Prophet button shows n/∞).
- **Nukes:** no 10-year wait between launches and no 70-tile range limit. A nation still needs Nuclear Fission.
- **Decrees** can be changed at any time.
- **Forge Alliance** works between nations that have not met.

**The meteor, explained and made consistent.** A meteor you cast (or the rival casts):
- takes **30% of the people of a town at the impact point**, falling off with distance to nothing at 10 tiles;
- knocks down one wall level within about 4 tiles;
- wipes out only a **hamlet under 400 people** within 2 tiles of the impact;
- is **not** softened by walls or defence rank; only distance matters.

**Why it seemed random: coastal towns sank.** The crater lowered the ground, the hollow filled with water as a lake, and any town standing in it "sank beneath the waves", which is a 100% loss. In a test before the fix, 2 of 7 towns hit dead-centre vanished this way and the other 5 lost exactly 30%. Now the ground under and around each town keeps its height, and all 6 towns tested lose exactly 30%.

After a strike, a message lists what it did to each town, for example "☄️ Cese −30% (1,663), a wall level". Natural falling stars and the storyteller's Falling Sky can still erase a town; those are disasters, not your power.

**Tests:**
- `tests/p43.js` 6/6.
- Older suites all still pass: p42 13/13, e2e 45/45, ages 15/15, r3 12/12, p33 15/15, p4b 12/12.
- `tests/lagprof.js` and `tests/speedprof.js` measure lag (frame times, long freezes) and where the CPU time goes. They are groundwork for the next patch.

## Round 4b: Armies, ships and sound

**Drawn armies (from 6× zoom).** Instead of a shield, each army is a little formation of soldiers standing on a base plate in its nation's colour. Its look follows the nation's military age:
- warband: clubs and axes;
- spear host: bronze helmets, spears and round shields in the nation's colour;
- legion: crested helmets, tall shields, and a catapult once siege is known;
- feudal host: knights on horses with lances, and spearmen;
- musket regiment: tricorns, muskets and a cannon;
- rifle division: helmets, rifles and a field gun;
- armoured division and strategic forces: tanks, with infantry behind.

Hordes ride as horse archers with a red ring. The number of figures grows with the army (100 soldiers ≈ 2 figures, 1,000 ≈ 5, 10,000 ≈ 7, up to 9). Below 6× zoom the old shield marker is still used, so the world view stays readable.

**What armies do on screen.**
- Marching figures walk, with legs and flags moving, and turn to face where they are going.
- Retreating armies are drawn faded.
- In a field battle, sparks fly over both armies.
- **Sieges:** a besieging army faces the town. From the Legion age on, its engines lob stones, then shot, then shells into the town, with a muzzle flash, an arc and a puff of smoke where they land.

**Ships.** Fleets carrying armies are drawn as warships of their age: galley, trireme, cog, galleon, ironclad, destroyer. Merchant and settler ships follow the nation's era: galley, cog, galleon, steamer, container freighter. Ships bob on the water, leave a white wake and fly the nation's flag.

**Convoys on land.**
- Trade caravans are ox carts heaped with their goods, and trucks from the Industrial era.
- Settlers travel in covered wagons with their nation's pennant.
- Migrants walk with bundles on their backs, in grey when fleeing famine or war.

**Smooth movement.** Every unit and aircraft now glides after its simulated position instead of following it exactly. Corners are rounded, and several game months passing in one frame no longer make units jump. Measured on a settler crossing a continent at a steady 60 frames a second:
- the sharpest turn between two frames dropped from 28.9° to 6.6° at normal speed, and from 32.6° to 13.5° at speed 3;
- the largest step in one frame is unchanged, so nothing jumps.

**Sound and music.** Everything is synthesised in the browser, with no sound files.
- **Music is on by default.** Browsers only allow sound after your first click or key press, so it starts then.
- **Each age has its own music:**
  - Ancient: lyre and hand drum over a drone;
  - Classical: harp and flute;
  - Medieval and Renaissance: harpsichord and flute;
  - Industrial and Modern: electric piano and bass.
- **War changes the music.** When your people go to war, it turns minor and darker, with a marching drum, and a little faster.
- **Pieces last about a minute and a half,** with 10 to 24 seconds of quiet between them, so the music doesn't get tiring.
- **Sound effects:**
  - battles, which sound different by age: clashing blades, musket volleys, shell bursts;
  - towns founded and captured;
  - war horns when your people go to war, a chime for peace, a fanfare for your discoveries, wonders, revolts;
  - every god power: thunder, meteor whoosh and impact, earthquake rumble, eruption, flood, fire, blessings, plague, nuke;
  - tool clicks and god cards.
- **Effects are placed on the map.** Ordinary ones play only when they're on screen and you're zoomed in, never at high speed. Effects are panned left or right by where they happen, and battles are quieter when you're zoomed out.
- **🔊 in the top bar** opens music and effects on/off switches, volume sliders, the name of the music style playing now, and Mute everything. `V` mutes and unmutes. Settings are remembered.

### Tests for Round 4b (`tests/p4b.js`, 12/12)
- **Audio starts on the first click, with music on.** Notes are being scheduled, `V` mutes and saves the setting, and the popover opens.
- **Music is recorded offline for every age, in peace and war, and none of it clips:**

  | Age | Peak (peace) | Peak (war) | RMS (peace) | RMS (war) |
  |---|---|---|---|---|
  | Ancient | 0.22 | 0.35 | 0.031 | 0.044 |
  | Classical | 0.22 | 0.31 | 0.043 | 0.056 |
  | Medieval & Renaissance | 0.20 | 0.32 | 0.043 | 0.053 |
  | Industrial & Modern | 0.21 | 0.32 | 0.036 | 0.049 |

- **All 26 sound effects are recorded offline:** every one is audible and below clipping. The loudest is the nuke at 0.82; the nuke was turned down after one run peaked at 0.994.
- **Smooth movement:** the numbers above.
- **Frame cost with drawn units in view, once warmed up, small world, ~100–130 units:** 0.5 ms at 5×, 1.0 ms at 9×, 1.0–1.2 ms at 16×. Drawing the units takes about 0.4 ms of that.
- **Cold start is not cheap.** The first ~60 frames at a new close-zoom spot cost more (about 37 ms on average when frames are forced back to back) while trees and sharp terrain are built. This was already the case before this round.
- **The game was played at speeds 1, 3 and 5,** zoomed in on armies with sound on, with no page errors.
- **Soak test:** 300 s on a medium world at speed 5, with random clicks and actions and sound and music on. It reached year 1296 with 26 save/load cycles, 0 errors and 0 stalls. Audio was running throughout: 444 music notes and 914 effects. A first run made while other test suites were sharing the machine logged one 1.6 s hitch. The run on its own logged none.
- **Older suites, all passing:** p42 13/13, e2e 45/45, ages 15/15, r2ui 13/13, r3 12/12, p33 15/15.
- **Art checks:** `tests/unitart.js` (a gallery of every army, ship and convoy, plus an in-game close-up) and `tests/siegeshot.js` (a staged siege).

## Patch 4a.2: Quicker controls and fairer catastrophes

**The "scan line" refresh, fixed properly.** Patch 4a.1 only fixed half of it. The real cause: when zoomed in (from 11×), the screen needed more pieces of the tree layer than its cache kept (90). So every frame it threw away pieces it still needed and rebuilt six of them, forever, even with nothing happening. The sharp-terrain layer did the same on large screens. The caches now grow to fit the screen. Measured with the camera still: before, 360 piece rebuilds in 60 frames at 11×, 13× and 16×; after, 0 at every zoom and screen size tested (1600×900, 2560×1440, 1920×1080 at 2× pixel density). Also:
- disasters off-screen no longer shake your view;
- sharp terrain fills in faster (up to 6 ms of building per frame instead of one piece);
- while you zoom, trees keep showing their last drawing until the new one is ready.

**Controls**
- **Dock memory:** one click on a power family picks the power you last used from it. Click again, or click the ▴, to open the full tray.
- **Favourites:** right-click any power in a tray to pin it beside the dock (up to 6). **Shift+1–6** picks them. They are remembered between games.
- **Right-click a city or nation** for a menu of the powers that fit it, with their costs:
  - powers on the city;
  - powers on the nation;
  - "with your people": ally them, declare war on them, make them submit;
  - two-step powers that start there (March from here…, Incite War…).
  - A one-off power from the menu acts at once and is put back down.

**Prophets:** the Prophet button shows how many missions are abroad against the limit (for example **2/4**). Its tooltip and the God tab say when the next one ends.

**Vassals**
- A vassal is now bound for at most **450 years**. It can still break free sooner if its overlord grows weak.
- Vassals are easy to see:
  - their land is striped with the overlord's colour on the political map;
  - their towns' names carry a ⛓;
  - the nation and city panels say "Vassal of … since year … — bound for N more years";
  - an overlord's panel lists its vassals;
  - the God tab shows the years left for each of yours.

**Meteor and volcano**
- **Cooldowns:** each god may hurl a meteor once every **63 years** ("the heavens spare only one falling star a lifetime") and raise a volcano once every **50**. The rival is bound by the same rule. The button shows a countdown (⏳63y). Sandbox worlds have no cooldowns.
- **Damage:**
  - when a god casts them, they no longer erase a city;
  - the town at the centre loses about 30% of its people and a wall level, and towns farther out lose less;
  - only a hamlet under 400 people at the very centre is wiped out;
  - a god's crater stays dry, so it does not drown the town.
  - Measured on a 24,587-person city: a meteor killed 30%. With a volcano the city lost 30% at once, and about half after two years, because ash and burnt farmland bring famine and unrest.
- Natural strikes and the storyteller's catastrophes (Falling Sky, supervolcano) are as deadly as before.

**🤖 Steward (autopilot), in the God tab: Off · Faith · Balanced · Conquest.** Once a year it acts for you, using the same logic as the test bots:
- answers prayers and dispels omens against your people;
- wards them against rival preachers, blesses their arms in war, and fortifies besieged cities;
- sets decrees;
- Faith style: sends prophets, buys scripture, places shrines;
- Conquest style: demands submission, marches, wars on weaker neighbours, builds barracks.
- It keeps 40 belief in reserve and makes at most three moves a year. You can still act yourself at any time.

**Not in this patch:** city defences with levels ("like Clash of Clans") and a look at why your nation's attacks go badly. As agreed, those belong to Round 5 with the economy, where the building plots become defence slots.

## Patch 4a.1
- **Fixed the "scan line" refresh.** Any repaint of a patch of land (a fire, a power, a terraform) used to make the close-zoom terrain and trees rebuild the whole screen, one piece per frame, which looked like an old TV refreshing. Now only the pieces around the repaint are rebuilt, and each keeps showing its old image until the new one is ready.
- **Fixed "60% is below the goal of 60%".** When the whole number would equal the goal, the share is shown with one decimal (for example 59.8%).

## Round 4a: The toy diorama, part 1

The map now looks like a painted tabletop model (the style you picked from the mock-up). This round, 4a, covers the land, cities and borders. Round 4b, next, covers movement, armies and sound, with music on by default.

**Land**
- Brighter, warmer terrain colours. The sea now runs from turquoise shallows with a white surf line out to deep blue.
- Smooth relief. Hills and mountains are shaded from a curved height surface, so there are no square seams along tile edges.
- Biome patches have soft, natural edges instead of tile squares.
- When you zoom in far (from about 13× zoom), the visible area is repainted at three times the detail, so coasts stay smooth curves instead of stair-steps. It sharpens from the centre outwards over a fraction of a second.
- Further in (from 11× zoom), forests fill with little round trees and pines, mountains get rocky peaks with snow caps, and lone trees dot the grassland.
- Resource deposits are drawn on the map from 10× zoom: ore rocks, gold, gems, horses, wheat sheaves, fish, spice bushes and so on.

**Borders**
- Each nation's land has a soft colour wash and one clean, smooth outline. The outline turns red where two nations are at war.

**Cities** (drawn from 7× zoom; dots below that, as before)
- **Size:** each city is a little town that grows with its size class (8 sizes) and fills in more houses as its population rises. Fields spread around it.
- **Age** changes the buildings:
  - Stone and Bronze: thatched huts;
  - Iron to Renaissance: cream houses with red roofs;
  - Industrial: white houses with slate roofs;
  - Modern: brick blocks with chimneys;
  - Information and Atomic: glass towers.
  - Roofs take a hint of the nation's colour.
- **Walls** are a real ring around the town, with towers and a gate. The top of the wall is painted in the city's **defence-rank colour** (Bronze, Silver, Gold, Platinum, Diamond). Early-age walls are wooden palisades.
- **Landmarks:**
  - a capital has a keep flying the nation's flag (a domed hall in the modern ages);
  - a temple has a dome in its faith's colour;
  - a Sanctuary is a bigger, columned temple.
- **Around the town:** war camps are drawn as tents with a banner (a timber fort at the third barracks), and shrines as a red gate. They no longer use emoji discs and dashed lines.
- **Names** sit on a cream plaque edged in the nation's colour.
- **Building plots:** select a town of size 3 or more and up to six dashed "+" plots appear on free land nearby. They are placeholders: Round 5's economy will let you build on them.

**Speed** (median time to draw a frame while panning, small world, year 260; same test as before, `tests/look.js`):

| Zoom | Before | After |
|---|---|---|
| 2.5× | 0.8 ms | 0.7 ms |
| 5× | 1.3 ms | 1.0 ms |
| 9× | 2.0 ms | 1.7 ms |
| 16× | 1.8 ms | 2.2 ms (7.3 ms while sharp terrain is being built) |
| 30× | 0.8 ms | 1.1 ms |

Each sharp-terrain piece takes about 7 ms to build, one per frame. That is the only noticeable cost, and it lasts until the visible area has been built once.

## Patch 3.3: Fairness and early faith

After play-testing Round 3 you reported four things:
- the rival seemed to cheat (Gold-rank cities, always one Enlighten ahead);
- Rally Troops was useless;
- Dominion conversion was too hard;
- without early converts there was too little belief to act.

### Is the rival cheating? What it really does
The rival follows the same rules and pays the same prices you do. Its one advantage is belief income: on Normal it earns 30% more than its share would give it. It is now open about this:
- **Rival's deeds** in the ✨ God tab lists its last 12 acts, what each cost, and its total spending by power. Its belief income is shown next to its belief.
- **Measured** (4 worlds, year 300, a player who does nothing):
  - The rival spends most of its belief on missionaries: 4,500–5,700 of it on Prophet. Next come golden ages, Enlighten and Shower of Gold (240–560 each).
  - Its people were one era ahead of yours in 3 of 4 worlds (era 7 against 6). That is the Enlighten and golden ages it buys, not a cheat.
  - Gold-rank cities: the rival's people had 4–5 of them, while you and everyone else had none. They come from the rival fortifying its cities under siege, which you can do too. Every nation's cities are mostly Silver.

### Rival strength (new-world screen)
| Setting | Rival's belief | How often it acts |
|---|---|---|
| 🌱 Easy | the same as yours (×1.0) | 40% less often |
| ⚖️ Normal (default) | ×1.3 | as before |
| 💀 Hard | ×1.6 | 25% more often |

### 📣 Call to Arms (replaces Rally Troops in the dock)
- Click a nation. Every one of its cities fills its garrison at once, to 1.5× its wartime size. Half of the new soldiers come out of the townsfolk.
- Its defenders fight at **+25% for 10 years**.
- Costs 40. Each nation can be called once every 12 years. Unlocked in the Age of Dawn.
- It is also a button on your people's panel, on every nation panel and on every war card. Defend with Call to Arms; attack with 📯 March.
- The rival may use it when its people are invaded.
- Rally Troops is gone from the dock and from the city panel.

### 📜 Holy Scripture (✨ God tab, "Scripture & Shrines")
Bought once per tier and kept for the whole game. Each tier makes every faith of yours pull harder on every city:

| Tier | Cost | Your faith spreads |
|---|---|---|
| Holy Scripture | 80 | +25% |
| Illuminated Gospels | 150 | +50% |
| Canon of the Faith | 250 | +80% |

### ⛩️ Shrines (Patron family, or the city panel)
- Raise one in a city of your faith for 50. For as long as that city keeps your faith, it draws the cities within 9 tiles toward it, like a small mission that never ends.
- Conversions it makes are logged ("Pilgrims from the shrine at …").
- You can keep 1 shrine in the Dawn, and one more with each age (up to 4).
- A shrine is drawn as ⛩️ beside its city, and the map-symbols legend lists it.

### Early belief floor
Until year 150 your belief income is at least **14 a year**, so you can afford a prophet within a few years of starting. The income line says "early minimum" while it applies. Only you get the floor; the rival has its edge.

### Bot results (700 years, Dominion, 4 small worlds, one rival personality per world)
| Bot | Difficulty | Wins–losses | Years |
|---|---|---|---|
| passive (does nothing) | Normal | 0–4 | all lost by 300 |
| smart (Round 3 bot) | Normal | 3–1 | 268, 300, 300; lost at 346 |
| faith (smart + Scripture + Shrines) | Easy | 3–1 | 282, 300, 339; lost at 383 |
| faith | Normal | 3–1 | 300, 300, 341; lost at 481 |
| faith | Hard | 2–1, 1 undecided at 700 | 210, 300; lost at 363 |

What this shows, honestly:
- Four worlds are too few to show a clear effect from Scripture and Shrines on win rate. The same Benevolent world (seed 1154) was the hardest for the bots with or without them.
- With the floor, the bots had 70–190 belief banked by year 40 (they spend as they go).
- Hard is harder: one world lost and one undecided by year 700.
- A player who does nothing still always loses.

## Round 3: Rules, nukes, catastrophes and a harder contest (previous round)

### Most nations at once
- **A new setting on the new-world screen:** *Most nations at once*. The default depends on world size: Tiny 6, Small 10, Medium 14, Large 18. You can choose 4–30 or No limit.
- Once the world is full, no new tribes appear, and cities that rebel or break away **join a neighbouring nation** instead of founding a new one. They prefer an enemy of their old rulers. With no neighbour within reach, the unrest burns out.
- The World tab shows nations now against the limit (for example "9 / 10").
- Measured on one Large world (seed 777): 18 nations alive at year 500 with the default cap, against 50 before. With the cap set to 8, it stayed at 8.
- Barbarian hordes don't count against the limit, but they can't arise once the world holds more than two nations over it. A horde that takes a city and settles can push the count one or two past the cap.

### Defence ranks (Fortify reworked)
- Every city has a **defence rank: Bronze, Silver, Gold, Platinum or Diamond**. It shows on the map as a ring in the rank's colour (Platinum and Diamond glow) and a shield badge, plus a dashed ring while Fortify is active. It also appears in the city panel, on hover, and under **Map symbols**.
- **Points:**
  - any walls: 1;
  - level-3 walls: +1;
  - level-4 walls: +1;
  - a level-III army base: +1;
  - an active Fortify: +1.
- **City size caps the rank:**

  | Size | Highest rank |
  |---|---|
  | Hamlet | Bronze |
  | Village | Silver |
  | Town, Large Town | Gold |
  | City, Large City | Platinum |
  | Great City, Metropolis | Diamond |

- Each rank adds 6% to the city's defence, on top of walls.
- **Fortify now raises a city exactly one rank.** It adds walls, or once the walls are as high as they go, +30% defence for 20 years. After that, **the same city waits 15 years**. Fortify is refused, and costs nothing, when the city is already at its size's best rank; the message says what size it must grow to.
- **AI nations no longer build army bases everywhere.** They build barracks I normally, II at war or under a martial decree, and III only in the capital under one. By year 200 on a Small world most cities are Bronze or Silver, and Gold and above mark real investment.
- Below zoom 12, the map shows one camp per city (⛺, or 🏯 for an army base). The selected city shows them all.

### Nukes
- **Every nuclear strike says who launched it and from where:** "☢️ A nuclear missile of the Thaistin Empire, launched from Sothgrad, strikes Skaost (Chyxfori Empire)…".
  - A dashed red line joins the launch city to ground zero for 15 years.
  - Hovering the poisoned ground, the drifting cloud or a city under it shows the target, the year, the launcher and the launch city.
- **☢️ Nuke power** (Wrath tray, ✨220, Age of Ruin), in two clicks:
  - click a city of any nation that has Nuclear Fission, then a target city within 70 tiles;
  - the missile flies, the target is destroyed or gutted, and the land is poisoned;
  - war is declared if needed;
  - each nation can launch once every 10 years;
  - the victim never forgets, and the whole world turns against the launcher.
- **Fallout drifts on the wind for 30 years.** Cities under the cloud lose people and stability each year; the chronicle reports the first few it reaches.
- **Nuclear winter:** three strikes within 25 years darken the sky. Every harvest in the world falls by a third for 6 + 3 years per strike, the map greys over, and the World tab shows it.

### The storyteller: great catastrophes
- About **every 90–160 years** (the first between years 140 and 200), the world suffers one great catastrophe, **announced 4 years ahead**. It appears in the chronicle, on a card, in the omen tray, and as a pulsing ring on the map with a countdown. Types:
  - **The Great Sundering:** a chain of five great earthquakes along a fault.
  - **The Mountain of Fire:** a supervolcano and its neighbours, then a volcanic winter of 10 years.
  - **The Great Deluge:** the sea drowns the coastal cities of a region.
  - **The Falling Sky:** five falling stars.
  - **The Great Dying:** a severe pandemic breaking out in four distant cities at once.
  - **The Long Thirst:** droughts across a region for five years.
- A god can **lessen** a coming catastrophe from the tray for ✨120. It then strikes at half strength, and a lessened supervolcano brings no winter.
- On tested Small worlds, one catastrophe killed 2–7% of the **whole world's** population at the moment it struck, concentrated in one region. A pandemic or drought keeps killing for years afterwards.
- It can be turned off with **Great catastrophes** on the new-world screen. Turning off natural disasters also turns it off.

### A harder, longer contest
- **You must hold the goal for 80 years** (it was 40), counting from year 220 at the earliest, so no goal win comes before year 300.
- **Empire needs 35%** of the world's cities (it was 30%).
- **March armies are smaller,** and draw 20% of nearby garrisons (it was 30%).
- **Demand Submission needs 3× strength** (or 1.5× while winning a war against the nation), and a realm can hold **at most 3 vassals**.
- **The rival is stronger:**
  - it earns 1.3× your belief (it was 1.15×);
  - it acts every 4–6 years in the Age of Ruin (2–4 when desperate);
  - it holds at most 1 vassal before year 300 and 2 after, one more if it is the Cunning god. Before this fix it had made nearly every nation kneel by year 150.
- **Chosen People (both gods') defend at +25%,** so destroying the other god's people is no early shortcut.

**Bot results** (Small worlds, 4 seeds, up to 700 years):

| Bot | Dominion 60% | Empire 35% |
|---|---|---|
| Passive (does nothing) | 0 wins, 4 losses (years 296–301) | 0 wins, 4 losses (years 140–283: its people were conquered) |
| Smart | 3 wins, 1 loss (wins at 252, 300, 300) | 2 wins, 2 losses (wins at 408 and 435) |

Before this round the smart bot won every Empire game at year 240 and 3 of 4 Dominion games.
- **Empire** is now a real contest.
- **Dominion** is still the easier goal for a bot that acts perfectly every year: two of its wins came at year 300, the earliest allowed, and the third came at year 252 by wiping out the rival's people and faith.
- If Dominion still feels easy in real play, the next knobs are the Dominion target (60%) and RIVAL_EDGE, both at the top of `gods.js`.

### Fixes
- Demand Submission's refusal message always quoted the wartime ratio; it now quotes the right one.
- March and Nuke now say when the target is the launcher's vassal or overlord, which can't be attacked, instead of a bare "cannot go to war".

**Tests** (headless Chromium, no human play-testing):
- browser suite 45/45;
- Ages walkthrough 15/15;
- Round 2 checks 13/13 (the Fortify check was updated for ranks);
- new Round 3 checks (`tests/r3.js`) 12/12:
  - the new-world settings;
  - the nation cap;
  - goal rules;
  - Fortify rank, cooldown and size cap;
  - the panel rank;
  - Nuke by clicks;
  - launcher named in the log and hover;
  - the 10-year cooldown;
  - drifting fallout and nuclear winter;
  - a catastrophe announced in the tray, lessened, and striking at half strength;
- a Medium-world soak (240 s at speed 5, to year 1178) with 0 errors, 22 exact save/loads and no stalls.

Screenshots: `screenshots/r3_tiers.png`, `r3_nuke.png`, `r3_cata.png`, `r3_newworld.png`.

## Round 2: Hands-on conquest, defence and faith (previous round)

This round makes you a player in the wars, not a spectator. You choose which city attacks which. You can build defences. Faith now also spreads by the sword, by vassals and by allies. The rival warns you before it strikes.

### Warfare: March
- **📯 March** (Patron tab, ✨15, open from the Dawn) works in two clicks: first a city to march from, then a city of another nation to march on. It works for **any nation**, not just yours, so you can still steer other peoples' wars.
- The army is drawn from the city and its barracks, plus 30% of the garrisons of the same nation's cities within 10 tiles. It holds its order for up to 15 years, marches straight at the target and besieges it until it falls.
- War is declared if needed, and a war started this way is hard to end for 10 years.
- The note says how many soldiers march and roughly how many defenders wait, and warns you when the army looks too small.
- A target overseas, with no road and no navy, is refused with a message, and nothing is spent.
- **This fixes the Round 2 bug report.** Before, you couldn't attack anyone, because Incite War was locked until year 150 while the AI could declare war from year 60. March is open from the start; Incite War is still in the Age of Kings.
- **🎺 Rally Troops** is kept as a secondary tool. It raises a field army that finds its own target. It now needs a city of at least 150 people, and explains itself when it can't act (for example, Cradle years, or no war to fight).

### Barracks: army camps
- **⛺ Barracks** (✨30, needs a Town or larger, up to 3 levels) adds a camp that orbits its city on the map: ⛺ ⛺ 🏯 in the nation's colour, visible when zoomed in.
- Each level makes armies marching from that city bigger (+80 soldiers and +4% of the population) and raises the garrison.
- AI nations build barracks too, especially under the Fortify or Crusade decrees.

### Defences
- **🏰 Fortify** (✨35): +1 wall level (up to 3, or 4 for a City or larger), garrison refilled, and +30% defence for 20 years. A gold ring around the city shows it.
- **🕍 Sanctuary** (✨80, needs a Large Town): a holy site that makes nearby cities of its faith twice as hard to convert.
- The rival now fortifies its own besieged cities.

### Holy War, vassals and alliances
- **Holy War:** every city your Chosen People take converts to your faith at once. The rival's people do the same for its faith.
- **⛓️ Demand Submission** (✨60 +30 per vassal you already have, Age of Kings): a nation at most 1/2.5 your people's strength (1/1.3 if you are winning a war against it) becomes your vassal:
  - the war ends;
  - it takes your faith in most of its cities;
  - it joins your wars;
  - it pays 3 belief a year.
- In Empire, a vassal's cities count half toward your share. A vassal breaks free if its overlord's strength falls below 1.1× its own (15% chance a year). The other god's Chosen People never submit. The rival demands submission too.
- **Alliances spread faith:** allies and vassals of your people slowly drift to your faith.

### Telegraphed rival acts (omens)
- The rival no longer strikes out of nowhere. Each harmful act is announced as an **omen** 2–3 years ahead, for example "Qorvath gathers a plague against Velka — 3 years". The first omen shows a card, and omens list at the top of the prayer tray.
- You can **Dispel** an omen for 60% of the power's cost, or **Ward** the target in time. The ward is checked when the blow lands.
- The rival pays up front, so a dispelled blow costs it belief.

### Decrees and temperaments
- **Decrees** (God tab) set your Chosen People's focus, and can be changed every 10 years:
  - 🏕️ Expand: twice the settlers.
  - 🏰 Fortify: +60% garrisons, walls and barracks first, +6 stability.
  - 🌾 Prosper: +20% births, +6 stability.
  - ⚔️ Crusade: holy wars three times as likely, armies +15%, −4 stability.
  - The rival picks decrees for its people too.
- **Temperaments:** every nation is Aggressive, Peaceful, Reserved, Antagonistic, Mercantile or Zealous. Temperament changes how often it starts wars, how quickly it makes peace, how far it expands and how hard its faith spreads. Each nation's temperament shows in its panel.

### Prophet rework
- Missions are capped at 2 + the current age (Dawn 2, Kings 3, Wrath 4, Ruin 5), so spamming Prophet stops working.
- Faith now also spreads by conquest, vassals, alliances and sanctuaries. In the bot runs below, pure Prophet spam won no games.

### Slower cities
- City sizes go from 5 to 8: Hamlet, Village, Town, Large Town, City, Large City, Great City, Metropolis.
- The population needed for each size has roughly doubled (300 / 1,000 / 2,500 / 5,000 / 10,000 / 20,000 / 40,000).
- Some buildings need a size: walls a Village, temples, markets and barracks a Town, libraries a Large Town.
- The city panel shows progress to the next size, and your cities growing a size appear in the chronicle.

### Small fixes
- The tool hint box no longer covers the omen/prayer tray. The tray steps down while a tool is picked.

### Changes from the plan
- City size gates buildings and powers, not army raising.
- Sanctuary needs a Large Town rather than a Great City, so it is usable in the Age of Kings.
- Border forts weren't built; Fortify and barracks cover defence.
- The rival uses Incite War and its own marches through the war AI, not the March power.

**Bot results** (Small worlds, 4 seeds, 500 years; bots use March, Fortify, Submission, decrees and Dispel where they can):

| Bot | Dominion 60% | Empire 30% |
|---|---|---|
| Passive (does nothing) | 0 wins, 4 losses | 0 wins, 4 losses |
| Prophet spam | 0 wins, 4 losses | — |
| Smart | 3 wins, 1 loss (cunning rival) | 4 wins, 0 losses |

The smart bot acts every year with perfect timing, so it is far stronger than a person pausing to think. All its Empire wins came at year 240, the earliest possible (hold 30% for 40 years from year 200). It took 2–3 vassals and dispelled 4–14 omens per game. If Empire now feels too easy in real play, the main knobs are the March soldier formula and the Submission ratio.

**Tests** (headless Chromium, no human play-testing):
- browser suite 45/45;
- Ages walkthrough 15/15 (one check now pages past an omen card queued ahead of the age card);
- Round 2 checks (`tests/r2ui.js`) 13/13;
- March tests on 4 seeds: every reachable target taken within about 3 years, and overseas targets refused;
- a Small-world soak (180 s at speed 5, to year 1480): 0 errors, 18 exact save/loads, no stalls.

Screenshots: `screenshots/r2_march.png`, `r2_camps.png`, `r2_omen_card.png`, `r2_tray_god.png`, `r2_hint_tray.png`.

## Patch 3.2: play-test fixes (previous patch)

Small fixes after the Ages of the Gods play-test. The bigger changes it deferred are in Round 2 above.

- **Slower clock.** New worlds start at ▶ (about 3 seconds per game year; it was ▶▶, about 1.2 seconds). **Space now resumes at normal speed ▶**, not the last speed used.
- **The rival acts far less often:** every 5–8 years (3–5 when desperate), down from every 2–4 (1–3). It preaches once per turn (twice only if it is the Benevolent god and behind), and acts twice only with more than 450 belief (was 350).
- **Missionaries are weaker**, and the rival's are 25% weaker than yours.
- **Your Chosen People get a head start** when you choose them in a contest: +30% people, a bigger garrison and stability of at least 70. Chosen People (both gods') revolt far less often (8% chance a year when a city is at breaking point, against 20% for other nations).
- **Why you lose cities.** Each year the game checks which of your people's cities changed hands and tells you why: conquered, lost by treaty, rose in revolt, broke away, or destroyed. This appears in the Story chronicle, as a note, and under "Recent losses" in the God tab (click to fly there).

**Bot results after the patch** (Small worlds, 4 seeds, 500 years):

| Bot | Dominion 60% | Empire 30% |
|---|---|---|
| Passive | 0 wins, 4 losses (years 240–435) | 0 wins, 4 losses (years 159–357) |
| Smart | 3 wins, 0 losses, 1 contested at year 500 | 1 win, 2 losses, 1 contested |

Before the patch, smart was 2–1–1 in Dominion and 0–3–1 in Empire.

**Tests:** browser suite 45/45, Ages walkthrough 15/15, and a Small-world soak (150 s at speed 5, to year 1269) with 0 errors, 16 exact save/loads and no stalls.

## Ages of the Gods (previous round)

This round answers the last play-test: faith that could not spread, a rival that wrecked you in the first minute, Empire mode that religion could bypass, runaway early belief, an unreadable chronicle, and prayers that slowed the game.

**The ages (contest modes only; Sandbox and Free play have every power).** The same schedule binds the rival.
- 🌅 **Age of Dawn, year 0:** Choose Your People, Prophet, Ward, Harvest, Heal, Divine Favour, Shower of Gold, Long Life, Rally Troops, Bless Arms, Grow Forest, Verdant Bloom.
- 👑 **Age of Kings, year 60:** Golden Age, Enlighten, Raise Land, Forge Alliance, Impose Peace, Sow Discord, Incite Revolt, Smite Army, Wildfire, Drought.
- ⚡ **Age of Wrath, year 150:** Smite on cities (now 60 belief; Smite on an army stays 30), Plague, Great Flood, Earthquake, Strike Down Ruler, Incite War, Seed a People, Desertify, Sink Land.
- ☄️ **Age of Ruin, year 300:** Meteor, Volcano, Horde.
- Locked powers are dimmed in the dock and show "🔒 year X". The God tab shows the current age, the next one and what it unlocks.

**The Cradle years.** Until year 60 no nation can declare war on either god's Chosen People. Chosen People (both gods') also get +30% births, +15% food and room to grow, +60% settler expansion and +10 stability (was +5), so raising a village into a kingdom is realistic.

**Pause cards.** These stop the game with a card you dismiss (Continue, Enter, Esc or Space):
- a new age, listing what unlocked;
- your people destroyed, or an heir taking up your cause;
- the rival's faith passing 15%, 30% or 45% (its people's share of cities in Empire); the marks it starts above are not announced;
- an ascendancy starting or broken, for either god;
- the rival's people declaring war on yours;
- the Reckoning 50 years away.
Untick "Pause for big moments" on any card to turn them into short notes (the choice is kept in the browser).

**Prayers no longer slow the game.** They wait in a small tray at the top-left for 5 game years, up to 3 at a time. Each row has the cost, an Answer button, ✕ to ignore, and a click on the text flies to the place. Tick **auto-answer** (in the tray or the God tab) to answer every prayer you can afford, keeping 10 belief spare.

**"Your story" chronicle.** A contest opens the chronicle on **👑 Story**: only events about your people, the nations of your faith, the rival and its people and faith, and every divine act. **All** is the full feed, one click away. Missionary conversions are now logged ("Your missionaries from X convert Y…"), and the God tab counts conversions per mission and in total for both gods.

**Other rule changes**
- **Missionaries scale with resistance.** A mission's strength now grows with how strongly the target city holds its faith, so missions convert at any stage. They are strongest within about 3 tiles of the target. A god's own heartland still holds fast.
- **Income ramp.** The faith and people parts of belief start at 25% and reach 100% by year 150, for both gods (the 6 base is always full).
- **Empire mode:** no heir and no switching. Lose your people before year 100 and you choose again; after it, you lose. The rival follows the same rule.
- **The Reckoning moves to year 800.**
- **Dominion goal raised to 60%** (was 40%). Once faith could spread, the two gods split almost the whole world between them, and 40% was reached automatically; every bot game ended at year 240.
- **The rival's belief edge is cut to +15%** (was +35%).

**Bot results (Small worlds, 4 seeds, one per rival temperament, 500 years):**

| Bot | Dominion 60% | Empire 30% |
|---|---|---|
| Passive (does nothing) | 0 wins, 4 losses (years 215–293) | 0 wins, 4 losses (years 155–312) |
| Spam (Prophet at the biggest cities) | 2 wins, 2 losses | not run |
| Smart (missions, wards, prayers, wars) | 2 wins, 1 loss, 1 still contested at year 500 | 0 wins, 3 losses, 1 contested |

- The rival's first harmful act came between years 60 and 79 in every game (it was year 1–5 before).
- No game was lost before year 155.
- Missionaries converted 7–40 cities per game for the bots, and 8–56 for the rival.
- Belief at year 40 for a player who never spends was 490–600 (the cap); income was 7–15 a year, against 13–25 for an active player.
- Empire is clearly the hard mode: the smart bot plays for faith, not conquest. A human who wages wars should do better, but this is unverified.

## The Champion's War (previous round)

This round rebuilds the gods around **your champion nation and its faith**. Round 1 let you buy a nation's worship by clicking it, and had no goal.

**How a game goes**
1. **Choose your people.** When you create a world, the game pauses and asks you to click a nation, or press 🎲 *Let fate decide*. Your faith is born in their capital. The rival god chooses a people of its own, usually far away, with its own faith. The other nations keep their **old gods**: native faiths that both of you have to win over.
2. **Belief** pays for miracles. Every year you earn:
   - 6 base;
   - plus up to 55 for the share of the world that follows your faith;
   - plus up to 25 for the size of your Chosen People.
   The ✨ God tab and the top-bar tooltip show this breakdown. Blessing a stranger no longer buys their worship.
3. **Faith spreads city by city** through the religion simulation: from neighbours, temples, trade, conquest, and:
   - **🕯️ Prophet:** sends missionaries to a city. For 12 years your faith spreads much more strongly within 9 tiles. Strong local faiths and temples resist. Each mission you already have running makes the next one cost 30 more (60, 90, 120…), so spamming wears thin. If your faith has died out, a prophet founds it anew (for 30).
   - **Answered prayers:** make that nation preach 50% harder for 15 years.
   - **🧿 Ward** (new, 40): for 12 years the rival's curses, plots and preachers cannot touch a nation. The rival still pays half for trying.
   - **Heartlands:** each god's own people hold fast to its faith. Their cities are 2.5× harder to convert, so you take the rival's heartland by conquest, not by preaching.
4. **The rival** acts every 2–4 years (1–3 when desperate):
   - It preaches every turn it can afford to, aiming at your frontier cities, and preaches twice when behind.
   - Then it acts by personality. Wrathful sends plague, fire and quakes at your people. Trickster turns your neighbours against you, sparks revolts in newly conquered cities, kills your rulers and breaks your alliances. Benevolent out-preaches you and answers prayers you ignore. Cunning builds up its own people and sends them to war against yours.
   - It grows desperate, with harder blows coming faster, when you pull ahead.
   - It **earns 35% more belief than you**, so if you leave it alone, it wins.
5. **Goals** (picked in the New World dialog):
   - **🕯️ Dominion:** your faith is followed by 40% of the world's people.
   - **👑 Empire:** your Chosen People rule 30% of the world's cities.
   - **Ascendancy:** reaching the goal (from year 200) starts it, and you must hold the goal for 40 years. The rival wins the same way, and you're warned when it starts.
   - **Reckoning:** if nobody has won by year 500, the god nearer its goal wins.
   - **Defeat:** you lose if your people fall and no city keeps your faith. Before year 200 you get to choose a new people instead.
   - **Sandbox:** free powers, no goal. A victory or defeat screen lets you keep playing freely.
6. **Prayers** now come only from your people and nations of your faith.

**UI**
- **The God tab** shows:
  - the goal;
  - race bars with the goal line and an ascendancy countdown;
  - your belief broken down;
  - your people, your faith and your missions;
  - warded nations and nations of your faith;
  - the rival and its recent acts (click one to see where it happened);
  - a short how-to-play.
- **👁️ Gods map mode** colours each city by its faith's god.
- **The top bar** shows your share vs the rival's, and the goal.
- **Older saves** load as free play (no goal).

**Tests for this round** (headless Chromium; no human play-testing yet)
- **Bot players** on Small worlds (7 nations), 4–6 seeds each, rival personalities rotated:
  - **passive:** chooses, then does nothing;
  - **spam:** sends Prophets whenever it can afford them, at the biggest cities;
  - **champion:** answers prayers, wards its people, blesses its armies, sends a frontier mission every 3 years;
  - **smart:** like champion but preaches whenever affordable and wars on weaker neighbours.
- **Tuning history:**
  - The first version was broken: every game ended at year 20, and spam won 3 of 4.
  - Changes made in response: old gods, weaker and escalating missions, heartlands, ascendancy, a stronger rival, the reckoning.
- **Results with the final rules** (Dominion):
  - **Passive:** never won. Lost or stalled in every game, with the rival ahead.
  - **Smart:** won 2, lost 1, stalled 3 of 6 by year 400. With the Reckoning at year 500, those stalled games now end.
  - **Champion:** won 1, lost 3, stalled 2 of 6 against the rival.
  - **Spam:** won 1, lost 1, and fell short in 2 of 4. This run used the earlier 50% goal and wasn't repeated at 40%.
  - In close games, shares swung back and forth for centuries (e.g. 48% vs 43%).
  - **Empire:** no bot won it in 400 years. The bots barely use war, so it needs real conquest.
- **Browser suite: 45/45.**
- **Soak tests:**
  - A Medium world played through to the end screen.
  - A Large world, with the end screen skipped, ran to year 963 at top speed: no errors, and all 38 save/loads exact.
- **Caveat:** the balance is tuned on bots and a handful of seeds. It needs your play-testing.

## Round 1 of the next phase: The Gods (replaced by the Champion's War above)

**Belief is your power source**
- Every power now costs belief. The cost appears on each power button, and buttons you can't afford are dimmed. Light powers are cheap: Rally Troops costs 6, a lightning Smite 30, a brush dab 0.4. Big ones cost more: Meteor 90, Volcano 80, Plague 70.
- You earn belief every year from the people devoted to you: 3 plus up to 80 a year, depending on how much of the world's population follows you. You can store up to 600. The top bar shows ✨ belief and income, plus a **You % vs Rival %** score.
- **Devotion** is tracked per nation, for you and for the rival:
  - Helping a nation wins it over.
  - Striking a nation turns it toward the rival, unless it already fears you.
  - Striking your own faithful shakes their faith.
  - Devotion fades slowly unless it's fed. A religion whose nations are devoted to one god becomes that god's faith.
- **Sandbox** (a checkbox in the New World dialog): every power is free, as before. Devotion and the rival still run.

**A rival god**
- It's on by default. Choose its personality in the New World dialog:
  - 🔥 **Wrathful**: smites your faithful.
  - 🎭 **Trickster**: assassinations, revolts, discord and engineered wars.
  - 🌿 **Benevolent**: steals your followers with kindness.
  - ♟️ **Cunning**: picks a chosen people, blesses it, and sends it to war against yours.
  - **Random** or **None** are also options.
- It earns and spends belief by the same rules as you. It acts every 4–10 years, and its acts appear in the chronicle with 👁️.
- The ✨ **God** tab shows the Contest of Gods: both shares, your belief and income, the rival's card and its recent acts, and who follows whom.
- The new 👁️ **Gods** map mode colours each nation gold (yours) or violet (the rival's), with deeper colour for stronger devotion.

**Prayers**
- About every 5–10 years, a nation that is devoted to you (or one that's desperate) prays. The reasons: famine, plague, a losing war or siege, unrest, an ageing ruler (new power: ⏳ **Long Life**), or wanting a golden age, knowledge or a strike on an enemy city.
- A card appears at the top of the screen. **Answer** pays the belief and performs the miracle, which earns a lot of devotion. **Ignore** disappoints them, and the rival may answer in your place and take their devotion.
- You have 30 real seconds to decide, and the game slows to a crawl while you do. The timer stops while paused.

**Fix (1.1): rival and you can't share a people; clearer rival acts**
- If you made the rival's own people your Chosen People, you both championed the same nation. Now claiming its people takes them from it: it rages, loses its hold on them, and picks a new people at once.
- **Every rival act now shows on the map**: a violet pulse with 👁️ at the city it struck (or the capital of the nation it touched), a 👁️ notice you can click to fly there, and a pin.
- The rival's people have violet rings on their cities and 👁️ over their capital, the counterpart of the gold rings on your people.
- In the ✨ God tab, click any of the rival's recent acts to see where it happened.

**Fix (1.2): the map losing its terrain**
- After a while the screen could dim, then come back with much of the terrain missing: only rectangles of land, plus borders and cities. This happens when the graphics driver or the browser's graphics process resets. The browser then hands back blank images, and the game kept drawing them.
- The game now checks the terrain image every 2.5 seconds and listens for the browser's "graphics restored" signal. When the image has been wiped, it repaints the terrain and rivers, map overlays, clouds and icons from memory, usually within 3 seconds.
- Tested by wiping the images during play (headless Chromium can't trigger a real driver reset). The terrain came back on its own, with no change in frame rate.

**Pacing**
- Alliances made with the Alliance power now last 80 years instead of 15, and natural pacts last 40.
- Truces after a war last 18–32 years.

**Tests for this round** (headless Chromium):
- **Contest runs:** 300 years with each rival personality, with a scripted player that answers about 70% of prayers.
  - Every personality behaved as designed:
    - Wrathful mostly smote your faithful.
    - The Trickster mostly assassinated rulers and stirred revolts.
    - The Benevolent rival mostly blessed.
    - Cunning built up one chosen empire.
  - About 50 prayers per game; the rival stole 3–9.
  - The final shares varied: you were ahead against Benevolent (35% vs 17%) and behind against Cunning (6% vs 29%).
  - After these runs the rival was slowed from every 2–4 years to every 4–10.
- **Prayer UI:** while a card was open, the game ran 4 months in 2 seconds at speed 2, against 20 months normally. Answering closed the card and paid the cost. A power with too little belief refuses with a toast.
- **Browser suite: 45/45** (now run in a Sandbox world, since it fires dozens of powers).
- **Soak tests (5 minutes each, real game loop at top speed, random clicks and powers, saves and reloads every ~7 seconds):**
  - A Medium world in Sandbox mode and a Large world with belief and a random rival: no errors, and all 67 save/load round trips exact.
  - The soak test's stall check fired once: the year didn't change for 5 seconds while a prayer was open. Frames kept drawing; this is the intended slowdown.
- **Screenshots:** `screenshots/r1_prayer.png`, `screenshots/r1_gods_panel.png`.

## Update 3.1: Freeze and save/load fixes

**Freezes: three causes found and fixed**
1. **Endless wildfires** were the big one. After the first wildfire, fire kept spreading through grassland forever: 200–330 tiles burned non-stop for centuries. Every month the game repainted a box of terrain spanning all the fires, often most of the map. On a Large world that made each month take 70–230 ms instead of 2–3 ms, so the game crawled for decades and looked frozen.
   - Grass fires now spread much less, and burnt ground can't burn again for 30 years, so wildfires burn for 1–8 years and go out.
   - Only small blocks around burnt tiles are repainted.
   - Result: a Large world now runs 500 years in 29 s, where 176 years used to take over 4 minutes.
2. **One error stopped the game for good.** If anything went wrong while drawing a frame or running a month, the game loop never scheduled the next frame. The map stayed on screen, but time stopped. Now the loop always continues. Errors are logged to the browser console, and a small notice appears (at most once a minute).
3. **A real crash behind that:** when a nation was wiped out mid-war, the war stayed on the books for up to a year with nobody on one side. Opening the Wars panel, or the new trench and nuke code, then crashed. Such wars now end the moment the nation falls.

**Save / Load**
- **Why Load seemed broken:** saves were plain text in browser storage, which is capped at about 5 MB. A Medium world passed that around year 940 and a Large world around year 510. After that, saving failed and Load restored the last save that fit, which could be decades old.
- **Saves are now compressed** (about 5× smaller: a Large world at year 1,400 is 1.7 MB) and kept in the browser's database storage, which holds far more. They also skip diplomacy records for long-dead nations.
- **📂 now opens a menu:**
  - load your last save (shows its year and when it was saved);
  - load from a save file;
  - download the current world as a file. Use a file to back up, move to another computer, or play where the browser blocks storage (for example inside some preview windows). If saving to the browser fails, the world is downloaded as a file automatically.
- A save that can't be read no longer breaks the running world; it stays as it was.
- A small lookup table is now reset on load; before, armies hunting other armies could chase stale copies after a load.

**Tests for this round** (headless Chromium):
- **Real-play soak:** Small, Medium and Large worlds, 7 minutes each at top speed, through the real game loop. The test clicks, hovers and switches panels and map modes, uses random divine powers, and saves and reloads every ~7 seconds.
  - Old build: time stopped in all three runs, and once saves passed 5 MB, Load restored older years.
  - New build: across 4 runs, no errors, no stalls, and 151 save/load round trips, each returning to the exact month saved.
- **Browser suite: 45/45, three runs in a row.** The save test is now strict: save, play on, load, and require the exact saved moment. A new test downloads a save file and loads it back.
- **Mid-war collapse:** destroying a nation mid-war, then opening every panel, crashed the old build and runs cleanly on the new one.

## Update 3: Warfare by age, Rise and fall

**War changes with the ages**
- **Every nation's armies match its technology.** There are eight military ages, from 🪓 warbands through 🗡️ spear hosts, 🏹 legions, 🐎 feudal hosts, 💣 musket regiments, 🎖️ rifle divisions and ⚙️ armoured divisions to 🚀 strategic forces. Zoomed in, each army's shield shows its glyph; hovering an army names its kind.
- **The technology gap counts.** Each military age of advantage gives +22% in battle, up to +66%, so muskets beat spears.
- **Walls against siege.** Walls are worth more once castles arrive (Medieval). Siege engines (Engineering) cut their value to 65%, cannon (Gunpowder) to 30%, and industrial artillery to 15%. The chronicle notes the first time a nation batters down walls.
- **Trenches.** When both sides of a war have Industrialization, armies dig trench lines along the front (dark zig-zags on the map). An army in its own trench fights at +60%, but only +15% against tanks (Combustion). The lines fade about 8 years after the war ends.
- **Air raids.** Airships (Steam Power) and bombers (Flight) fly from the nation's cities to bomb enemy cities in range. Raids kill people, thin the garrison and lower stability, and bombers can wreck buildings. Defenders with their own aircraft can shoot raiders down. The chronicle reports at most one raid every 4 years per war, and the war's card in the 📰 Now view counts its raids.
- **Nuclear weapons: a new ☢️ Atomic Age** (Rocketry, Nuclear Fission). A nuclear power that is losing badly, or whose capital is under siege, may launch a missile at the enemy's biggest city. An enemy with its own bombs makes that four times less likely.
  - A strike wrecks or erases the city and turns the land around it to wasteland.
  - The site carries a ☢ fallout marker for 80 years.
  - Every other nation's opinion of the attacker falls.
- **Late techs cost less.** The cost of each tech after the 28th now rises by 5% instead of 31%. This makes the Atomic Age reachable around year 450–550.

**Rise and fall: no more one-nation worlds**
- **The hegemon is feared.** When one nation holds over a third of the world's people, every other nation trusts it less each year and trusts each other more.
- **Grand Coalitions form.** Above 40%, up to five of the strongest other powers ally and declare war on the hegemon together, at most once every 20 years. Each coalition gets one chronicle line and a "grand coalition" tag on its war card.
- **Home continents.** Each nation keeps its home landmass, and settlers now prefer it; before, other continents scored higher.
  - From the Classical era, cities overseas take a −8 "Overseas colony" stability penalty.
  - From the Renaissance, unhappy colonies can declare independence as a new nation. The mother country may fight to keep them.
- **Great empires fracture.** A realm of 18+ cities with low average stability may lose its farthest provinces to a breakaway state. The overstretch penalty now keeps growing past 24 cities, up to −28.
- **The nation panel shows all of this:** its army type and military technology, ⛵ colonies, 🌍 world hegemon status and Grand Coalition membership.

**Measured effect.** Headless runs, small worlds, seeds 101–505. The figure is the share of all cities held by the largest nation.

| Year | Before (2.2) | After |
|---|---|---|
| 450 | 47 / 45 / 99 / 56 / 37% | 39 / 31 / 31 / 24 / 21% |
| 550 | 54 / 61 / 99 / 57 / 62% | 23 / 31 / 37 / 24 / 28% |

On tiny worlds, all five seeds used to end with a single nation by year 550. Now 3–6 nations survive, and the largest holds 35–55% of cities.

## Update 2.2

**Zooming in is smoother**
- **The map background is painted once and reused** while the camera is still. Sea, terrain, territory colours and borders are several full-screen layers; before, they were redrawn every frame even when nothing on them changed, and that was the main cost when zoomed in.
- **Cheaper image filter when zoomed in.** Upscaling now uses the cheap bilinear filter; the expensive "high quality" filter was on before.
- **City drawings are rebuilt a few per frame while zooming,** reusing each city's previous drawing in the meantime. Before, every visible city's drawing was rebuilt in the same frame at each zoom step.
- **Automatic standard resolution:** on high-DPI screens, if frames stay slower than 30 ms for about 2 seconds, the map drops to standard resolution and tells you so.

**Smaller worlds**
- **New "Tiny" size** (104×66 tiles).
- **The default is now "Small"** with 7 peoples (was Medium with 9).
- **Smaller worlds space cities further apart,** so there are fewer, larger provinces.

  | Size (year 250, seed 4242) | Before | Now |
  |---|---|---|
  | Tiny | — | ~4–6 nations, ~50 cities |
  | Small | 157 cities | ~120 cities |
  | Medium | 277 cities | ~266 cities |
  | Large | 435 cities | 435 cities (unchanged) |

- **Simulation cost per month** on Tiny is about 0.3–0.4 ms, against 3.8 ms on Large.
- **Borders are drawn at a finer resolution on small worlds,** which are viewed closer, as one clean line in each nation's own colour. The old dark-plus-colour double line looked striped up close. The colour clash threshold was also raised, and a duplicate green was removed from the palette.

**Alliances hold**
- **Alliances you forge are sacred for 50 years.** Neither side can attack the other, their friendship can't fall below "friendly", and each automatically joins the other's defensive wars. The alliance badge shows ✨ and the years left.
- **Alliances the nations make themselves are sworn for 25 years.** Breaking one early is a rare **betrayal**: the betrayer's cities lose stability, it loses prestige, and every other nation trusts it less.
- **Test:** allying the two most hostile bordering nations, then running 40 years, on 6 seeds. Before, 1 of 6 alliances survived; now 6 of 6.

**📯 Rally Troops** (in the Patron family)
- Click a city, as often as you like. Each click musters a fresh army there and sends it straight at the nearest enemy city.
- If the nation is at peace, it marches on the neighbour it hates most (a declared war). Sacred allies are never targeted.
- Each muster drains half its soldiers from the city's people, so spamming it has a cost.
- Repeated rallies from one city show as a single "Rally Troops ×N" entry in the deeds ledger.
- Also available as a button on every city panel.
- **Test:** 5 clicks raised 5 armies that marched on the nearest enemy city, and two enemy cities fell within 3 years.

**Chronicle: the "📰 Now" view (default)**
Instead of a scrolling log, it shows a handful of stories, refreshed every 2.5 seconds:
- **Wars now:** one card per war with the sides, the year, the score bar, who has the edge and the latest news. It's tagged *holy war* or *👑 your people* where that applies. Click a card to fly to the front.
- **State of the world:** sieges, famines, plagues and cities near revolt, grouped by nation instead of one line per city, plus golden ages.
- **Faiths:** the top faiths' share and which nations hold them as state faith, plus a count of holy wars.
- **Headlines:** the last 5 major non-war events.
- **This decade so far:** wars begun, treaties, realms fallen, cities founded, famines, disasters.

The full log (Recent) and the Annals are still one click away.

**Faith, visible where you look**
- **City tooltip:** the city's faith, whether it's a holy city, and the stability penalty if it follows a minority faith.
- **Nation panel:** who shares its faith (friendlier relations), its rival faiths (tension and holy-war risk for pious peoples), and how many of its own cities follow another faith.

**Other**
- Routine map effects (growth, trade and faith pulses) are limited to one every 0.6 s and only appear when zoomed in.
- War-front borders are thinner.
- The army tooltip's supply line is now rounded (it showed 16 decimals).

**Round 2.2 tests** (headless Chromium, same limits as before)
- **Browser suite: 44 of 44 checks pass with no console errors.** The new check confirms the "Now" view is the default and shows its sections. The chronicle filter tests now switch to Recent first.
- **Zoomed in at zoom 10–16, speed 3, large world:** 20 → 30 fps median, p95 frame 83 → 50–67 ms.
- **Zoom animation (zoom 4 → 22 → 4):** worst frame 100 → 83 ms, total 4.6 → 4.0 s.
- **Default Small world at zoom 16, speed 3:** 30 fps, p95 67 ms. Tiny: 30 fps, p95 33 ms. Headless rendering caps the frame rate at about 30 fps.
- The real-GPU effect of the background cache can't be measured here; it should be larger than in headless runs, because full-screen blending is what a real GPU pays for.

## Update 2.1

**Bottom tool dock (replaces the tall left toolbar)**
- All 31 tools are still there (Inspect + 30 powers), now grouped into a single bar along the bottom of the map: one Inspect button and five family buttons (Patron 2 · Shape 5 · Wrath 9 · Bless 7 · Fate 7).
- Clicking a family opens a tray above it with every power in that family, each with its icon **and name**. Moving the mouse to another family while a tray is open switches trays, like a menu bar.
- A family button shows the icon of the power you last used from it and lights up gold while one of its powers is in your hand. The right end of the dock says which power you're holding, with a ✕ to put it down.
- Keyboard: `Q` Inspect, `E` `R` `T` `Y` `U` open the five families. `Esc` closes a tray first, then drops the power.
- The map now uses the full width on the left. The chronicle and legend sit just above the dock. Family names show down to 1180 px wide windows; below that, icons only.

**Nation colours**
- Nations now get colours from a curated 31-colour palette that varies brightness and saturation as well as hue. Before, every nation was a mid-brightness, similar-saturation hue.
- Each new nation takes the colour **perceptually farthest** (CIE Lab distance) from every living nation's colour.
- Breakaway states no longer inherit a near-copy of their parent's hue. They're pushed *away* from the parent's colour.
- Every 5 years, and on start or load, any two **bordering** nations whose colours are too close get fixed: the younger one is repainted in a colour far from all its neighbours. A nation can therefore occasionally change colour; this is deliberate.
- Political map: the territory fill is stronger (alpha 88 → 128). Borders between two nations are now drawn double, with a dark ink line plus a full-colour line on each side, so adjacent realms separate clearly even when both colours are mid-tones.

**Performance under heavy action**
Each change below was measured headlessly before and after; see Testing.
- **Disasters no longer freeze the game.** Earthquakes, volcanoes and meteors used to cost 88–393 ms each (a visible stall). In the final measurement they cost 28–89 ms:
  - terrain is repainted only in the 16×16 chunks that changed, instead of one bounding box that could cover a third of the map;
  - the river recomputation reuses cached moisture noise and drops two full-map sorts (output verified identical);
  - only travellers whose road was actually cut get re-routed;
  - natural disasters let the yearly territory cycle catch up instead of recomputing all territory at once.
- **Smarter frame budget.** The simulation now predicts each tick's cost, and treats the heavy year-end tick separately. It won't start a tick that would blow the frame's time budget, so frames don't overshoot.
- **Chronicle:** new events are prepended instead of rebuilding all 220 entries every half-second. Per-frame cost dropped from 2.1–2.7 ms to 0.3–0.7 ms.
- **Political overlay** is rebuilt at most every 0.65 s at speeds 3–5 (was every 0.3 s). Each rebuild is a full-map pass.
- **Simulation:**
  - a spatial grid for city lookups (trade partners, army targets, disaster radius) replaces full scans of ~480 cities;
  - armies skip enemy cities on another landmass when they have no ships, and remember unreachable targets for two years instead of re-running failed 16,000-node path searches;
  - chasing armies re-plan their route at most every 3 months;
  - an id map replaces the linear unit search;
  - caravan raids are only checked for armies at war;
  - the path cache is larger (30,000 entries) and reuses the reverse road;
  - cities prefer their established trade partner.
- **Bug fixed on the way:** `powers.js` defined a second, slower `citiesNear` that silently replaced the fast one.

## Changelog (v1 → v2)

**Performance**
- Territory recomputation is time-sliced across the year instead of one big spike.
- The pathfinding cache is now a true LRU of 9,000 entries; v1's 1,500-entry cache thrashed.
- Overlays are rendered as ImageData layers instead of thousands of per-tile paths.
- City clusters and icons are cached sprites. Trade routes are batched into four paths.
- The big terrain and overlay canvases are blitted only for the visible area (viewport culling), and LOD applies to cities, units and labels.
- An adaptive per-frame simulation budget, with an "actual speed" readout.

**Map clarity**
- Nation names are laid out first, and city names avoid them.
- Fewer labels at low zoom; at most 2 status badges per city.
- Routine visual effects are suppressed at world zoom and high speed.
- Civilian units appear only when zoomed in.

**Terrain**
- New pixel-level painter: hillshading from elevation, detail noise, water depth gradients with shoreline foam, snow caps, smoothed biome blending and anti-aliased coasts.
- Fertility changes (drought, ash, harvests) visibly repaint the land and recover over time.

**Legends**
- A legend panel for every map mode, with dynamic content (nations, faiths, whose relations are shown).
- A full symbol key and tooltips on everything.

**Chronicle**
- Category filters (click to toggle, double-click to solo), a nation filter, and ★ major-only.
- 📜 **Annals** permanently keeps every major event (log trimming never touches them).
- Every entry shows date (month), 📍 place, participants and a "why" line.
- Click an entry to fly there with a labelled ping.
- The list pauses while you read it, with a "N new events" pill.
- Expand and collapse.

**Warfare**
- War aims (named target cities) and a war score built from captures, aims held, battles and casualties.
- Manpower pools, war weariness, morale, supply lines and attrition (worse in hostile land, in winter and during famine at home).
- Terrain and home-ground modifiers. Retreat and rout.
- Armies now intercept enemy armies on their own soil and relieve sieges.
- Armies are fewer and larger, raised from the whole realm.
- Recapturing a city cancels the enemy's gain.
- Peace terms follow the score: reparations, tribute (15 years), cession of target cities, or annexation. Terms are recorded in war history.

**Divine intervention**
- **Chosen People** (patron) system: +5 stability, a gold ring on the map, rank tracking and 7 prophecy goals.
- **Bless Arms**: +50% strength, less attrition and full levies for 15 years.
- **Smite** now hits armies (kills 60%, routs the rest).
- **Ledger of Divine Deeds** tracks the population before and after each act, plus the famines, revolts, wars and refugee waves that followed in the affected lands.
- Drought now cuts harvests for decades, because damaged soil recovers slowly, causing famine, unrest and migration.

**World generation**
- Six presets that verifiably match their descriptions: Continents, Pangaea, Twin Continents, Inland Sea, Archipelago, Highlands.
- Four climate sliders: land, temperature, rainfall, relief.
- Four starting scenarios: Dawn of Peoples, Age of Kingdoms, Cradle of Civilisation, Twilight of an Empire.
- Live preview in the dialog.

**Layout**
- Responsive side panel, chronicle and legend; fullscreen; a hide-panels mode.
- Correct layout from 1366×768 to 5120×1440.

**Fixes**
- Contradictory double battle reports.
- "Worn down by 1 years of war".
- Rebellion reasons computed after secession.
- Map view width ignoring the side panel (position:fixed bug).

## Major technical improvements

- **Separating simulation from rendering.** The simulation gets a capped time budget each frame (12–22 ms by speed). If it can't keep up, it runs slower rather than freezing the display, and the top bar shows the real years per second.
- **Spatial and temporal partitioning.** City updates are staggered across 12 months. Territory is flooded for 1/12 of cities each month and committed once a year. The path cache is an LRU.
- **Cached rendering.** Terrain is one prerendered canvas, repainted only where land changes. Overlays are two ImageData layers rebuilt on change. Sprites cover settlements, badges, pins and emoji.
- **Measured.** Same 350-year large world (seed 4242, about 476 cities and 476 units), in headless Chromium:

  | Measure | v1 | v2 |
  |---|---|---|
  | Tick median | 4.9 ms | 4.7 ms |
  | Tick p95 | 36 ms | 10.7 ms |
  | Tick worst | 197 ms | 24 ms |
  | Map-draw JavaScript at zoom 10 | 46–95 ms | about 1–2 ms per frame |
  | Overlay rebuild on mode switch | — | 9–13 ms |

## Testing actually performed

### Ages of the Gods tests
Headless Chromium (Playwright) only; no human play-testing.
- **Bots:** see the table above (`tests/bots.js`).
- **New UI walkthrough (`tests/ages.js`), 15 of 15 checks pass:**
  - a contest opens on Your story;
  - Smite is locked and Heal open in the Dawn, a locked power spends nothing, and a locked tool can't be picked;
  - no war on your people before year 60, and war is possible after it;
  - the Age of Kings card appears;
  - the prayer tray shows, time runs at full speed with prayers open, auto-answer clears affordable prayers, and prayers expire in game years;
  - the story filter hides unrelated events;
  - Empire refuses a switch, and losing your people after year 100 is defeat;
  - Sandbox has nothing locked.
- **Browser suite: 45 of 45 checks pass,** with no console errors.
- **Soak (Medium world, real loop at speed 5, 280 s, with random UI actions and cards dismissed as they come):** year 1426 reached, 0 errors, 25 exact save/load round trips, no stalls, 10 cards shown.
- **Screenshots:** `screenshots/ag_locked.png`, `ag_card.png`, `ag_tray_story.png`.

### Patch 4a.2 tests
- **`tests/p42.js` (new), 13 checks:**
  - the Prophet counter;
  - the 450-year vassal release and the panel text;
  - meteor damage capped at 30% and its 63-year cooldown and countdown;
  - dock memory, tray reopening, favourites with Shift+2;
  - right-click menu contents and a one-off cast from it;
  - the steward spending belief, and the steward switch in the God tab.
- **Results:**
  - p42 13/13;
  - e2e 45/45 (one step updated: it now opens a tray with the ▴, since a plain click picks the last power);
  - ages 15/15;
  - r2ui 13/13;
  - r3 12/12;
  - p33 15/15.
  - No page errors in any of them.
- **Soak test:** 300 s, medium world. It reached year 1142 with 25 save/load cycles, 0 errors and 0 stalls.

### Round 4a tests
- **Earlier suites, all passing:**
  - e2e;
  - ages;
  - r2ui;
  - r3 (12/12);
  - p33 (15/15).
  - None of them reported a page error.
- **`godsui.js` doesn't run:** it calls a test helper that was removed in an earlier round. It was already out of date before this round.
- **Soak test:** 300 s, medium world, speed 5 with random interaction. It reached year 1091 with 306 cities, 25 save/load cycles, 0 errors and 0 stalls.
- **`tests/look.js`:** frame times and screenshots; the table is in the Round 4a section above.
- **`tests/cityart.js` (new):** one close-up per age and size for checking the city art by eye. No pixel comparisons are automated.

### Patch 3.3 tests
- `tests/p33.js`: 15 checks: the Rival strength setting and that Hard starts a Hard world; the belief edge on each difficulty; the early floor; a Hard rival spends more than an Easy one (6,440 vs 3,795 belief in 200 years); Scripture's cost, its +25% and its three tiers; Shrine's faith rule, cost, Dawn limit and pull on a neighbour; the God tab section; Call to Arms filling every garrison, +25% for 10 years and its 12-year wait; Rally Troops gone from the dock; the rival's deeds with costs.
- The earlier suites all pass again: e2e 45/45, ages 15/15, r2ui 13/13, r3 12/12.

### Round 3 tests
All runs used headless Chromium (Playwright); there was no human play-testing.
- **Browser suite: 44 of 44 checks pass, with no console errors.** Two map-click checks had to be adjusted: the changed world layout put a chronicle pin or another capital under the clicked spot. One of four runs hit "no enemy army in the field yet", a timing case in the unseeded test; the next two runs passed.
- **Long runs (550 years × 5 seeds × tiny and small, old and new builds):** no errors.
  - Average tick is 1.2–3.4 ms (2.2: 1.6–3.5 ms).
  - The worst single tick is 59–173 ms (2.2: 59–156 ms). The spikes come from secessions and nuclear strikes.
  - Small worlds, events per 550 years: 5–14 trench wars, 13–61 raid reports, 0–14 colonial revolts and 0–9 imperial fractures.
  - Nukes were used in 2 of 5 small-world seeds (2–3 strikes each). Tiny worlds didn't reach the Atomic Age by year 550.
- **Zoomed-in frame rate is unchanged from 2.2:** a median of 30 fps at every zoom level.
- **Screenshots:** `screenshots/v3_trenches.png`, `v3_airship.png`, `v3_bomber.png`, `v3_nuke.png`, `v3_nuke_after.png`.

### Round 2.1 tests
All headless Chromium (Playwright), in the same container. No human play-testing and no real GPU.
- **The full browser suite (43 checks) still passes with no console errors.** The tool test now opens each family tray by clicking it, then clicks every tool and uses it on the map. Layouts at 5120×1440, 3440×1440 and 1366×768 put the dock at the bottom, with the map view ending at the dock's top edge.
- **Dock:** all 31 tool buttons are present; trays open on click, `E` opens Patron, `Esc` closes the tray and then drops the power. Screenshots: `screenshots/v2_1_dock_*.png`.
- **Colours:** three seeds, 250 years each (19–39 living nations, 30–88 bordering pairs). No bordering pair was below the clash threshold. The closest neighbouring pair was ΔE 39–41. The previous build had no such check, so there's no "before" number.
- **Disaster cost** (large world, year 300, ~470 units, same seed):

  | | Quake | Volcano | Meteor |
  |---|---|---|---|
  | Before (3 runs) | 88–377 ms | 100–377 ms | 222–393 ms |
  | After | 28–42 ms | 87–89 ms | 71 ms |
- **Tick cost by month, 30 years of a war-heavy late game:** p99 23.5 → 8.9 ms; worst tick 123 → 11 ms. In this run no natural disaster fired, so disasters were timed separately in the table above.
- **Real-time loop, 1920×1080, 6–8 simultaneous wars:**
  - Speed 3 at world zoom: JavaScript per frame went from about 16 ms (sim 8.8, chronicle 2.1, draw 3.6) to about 11.5 ms (sim 7.0, chronicle 0.4, draw 3.5).
  - Speed 5: frame-rate median 15 → 20 fps, p95 frame 100 → 83 ms.
  - Zoomed on a front at speed 3: 15 → 30 fps median.
  - Headless software rendering adds roughly 30–40 ms per frame on its own, so the fps here is far below what a real GPU would show. The relative change is what matters. Runs aren't perfectly repeatable (the wars differ), so treat these as indicative.
  - **Trade-off:** at speed 5 the simulation got 5.6 simulated years/s before and 4.2 after in this headless run. Smoother frames cost some raw speed there, because the old loop overshot its budget. On a real GPU, the frame takes less of the budget, so more of it goes to the simulation.

### Round 2 tests

All of it was automated, in a cloud container with **headless Chromium** (Playwright) and Node.js. No human play-testing, no real GPU, and **no Firefox or Safari testing** was done.

**Browser suite, 43 checks, all passing, no console errors**
- **Presets (1):** preview for all 6 world shapes. Land and mountain shares and landmass counts match (Twin: 2 masses; Pangaea and Inland: 1; Highlands: 16% mountains).
- **Scenarios (1):** all 4 scenarios start and run, with the correct size of starting realms (Empire: one 22-city realm).
- **War via the real tools (3, 5):** chose a patron with the panel button; declared war by clicking two capitals with Incite War; blessed arms by clicking on the map; smote an enemy army by clicking it (513 → 205 soldiers, routed).
- **War outcome (4):** the war ended with recorded terms, e.g. "+50: 13.6k gold in reparations, tribute for 15 years". An annexation by treaty was also observed.
- **Drought (6, 7):** on the largest city, within 3 years:
  - Farmland fertility −44%.
  - Harvest 14,223 → 7,941.
  - Stability 99 → 47.
  - Population 9,864 → 6,817.
  - Three refugee waves and a famine, all attributed to the deed in the ledger.
- **Inspection and legends (8):** legends for all 7 modes and the symbol key; civ, city and God panels; army tooltip with morale, supply and war aim.
- **Chronicle (9):**
  - Category solo, major-only and nation filter.
  - Annals view (381 major events after 221 years).
  - Pause on hover ("176 new events" pill).
  - Click an entry → fly and ping.
  - Pin hover and click.
- **Map views (10):** all 7 modes; zoom 3, 7, 12 and 22; fullscreen; layout at 5120×1440, 3440×1440, 1920×1080 and 1366×768 (no overlap, no top-bar overflow).
- **Controls (12):**
  - Every single-click tool and the brushes on the map.
  - Every divine button on the civ and city panels.
  - Every toggle button.
  - Save → load round trip, including annals, deeds and patron.
  - The keyboard shortcuts.

**Does supporting a civ matter? (5)** A controlled A/B test, headless, 10 seeds. An underdog attacks a neighbour 1.1–2.3× stronger; the only difference between the two runs is Chosen People + Bless Arms.

| | Underdog wins | Losses | Stalemates | Mean war score |
|---|---|---|---|---|
| Unsupported | 0 | 5 | 5 | −24 |
| Blessed | 3 | 3 | 4 | +10 |

Support turns likely defeats into wins or draws, but doesn't guarantee victory against a much stronger foe.

**Autonomous development and scale (2, 11)**
- 300–400-year headless runs on several seeds: dozens of nations, about 490 cities, about 550 moving units and 130+ wars, with causal annals (famine wars, holy wars, secessions with listed causes).
- Tick p99 of 8–11 ms.

**Real-time loop (12)**
- Speed 3 on the large 350-year world: the simulation keeps its target pace; JavaScript work is about 12 ms per frame.
- At speed 5 the adaptive budget delivers about 4.9 simulated years per second instead of the nominal ~12, and the speed readout shows this.
- Headless software rendering caps the measured frame rate at 15–20 fps. Real-GPU frame rates were not measured.

## Remaining limitations

- Tested only in headless Chromium. Firefox and Safari should work (standard Canvas 2D and DOM only) but weren't verified, and frame rates on real hardware weren't measured.
- On large, late-game worlds, speed 5 can't reach its nominal rate; the simulation itself is the bottleneck, and the top bar shows the real rate. The simulation still runs on the main thread; moving it to a Web Worker would be the next big step and wasn't attempted.
- After a natural disaster, borders can take up to a year (game time) to settle onto the reshaped land.
- Very crowded Large worlds (20+ nations) can still put two similar colours near each other; the palette has 30 colours.
- To keep neighbours distinct, a nation's colour can change (at most once per 5 game years) when a clashing neighbour appears.
- Divine support shifts the odds; it doesn't guarantee victory. A blessed nation against a 2× stronger, well-placed foe can still lose.
- Wars between nations separated by sea rely on naval technology and often end in stalemate.
- Nuclear war depends on a nation reaching the Atomic Age while losing a war, so many games never see one.
- Coalitions, colonial revolts and fractures are tuned on 5 seeds per size and may feel too frequent or too rare on Large worlds.
- One save slot in the browser (plus any number of downloaded save files). Saving or loading a Large world pauses the game for about a second.
- The gods' balance (mission strength, the rival's 15% belief edge, the 60%/30% goals, the age years) is tuned on bot players and 4 Small-world seeds per mode; Medium and Large worlds weren't bot-tested. Empire may be too hard. Expect to adjust it after real play: the knobs are at the top of `genesis-src/gods.js`.
- Desktop mouse and keyboard only. No sound.
- Emoji icons depend on the system's emoji font.
- The simulation is abstract and not historically calibrated.

Screenshots from the automated test run are in `screenshots/`. The source is in `genesis-src/`; rebuild with `sh genesis-src/build.sh`.

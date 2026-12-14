# Project Genesis: ideas and agenda

Everything we have talked about but not built yet lives here, so nothing goes missing. When you ask "what do we do next?", the answer comes from this file. Each round, finished items move to GOAL.md and new ideas get added here.

Marks: ★ = you love it · ? = maybe, decide later · (designer) = needs models from the designer.

---

## Tonight (2026-12-11): done
1. ✔ **War Room:** the designer's hall, table and props are in the game (they load the first time you open the War Room; the code-built room stays as the fallback).
2. ✔ **War Room:** the map on the table is back to normal brightness; the room lights itself, so it stays bright.
3. ✔ **Map edge:** the last tiles of open water deepen into the ocean, so there is no shallow rim and no straight line at the border. (A tiny white fleck can still show where a coast runs into the very edge.)
4. ✔ **God panel:** a new ⚔️ Friends & Foes box near the top: the rival's people (👁️ RIVAL), every nation at war with your people and whether you are winning, your allies, and the nations that worship the rival. Long explanations (how to win, where belief comes from, the steward, how to play, older rival deeds, recent losses) are now folded away; click ▸ to open, and the panel remembers. On the 3D map, enemy nations' names glow red with ⚔, the rival's people violet with 👁.
5. ✔ This file.

## Tomorrow's agenda
1. ✔ **Remove outposts** (done 2026-12-12).
2. ✔ **Remove national walls** (done 2026-12-12; towns keep their own walls, towers and siege trains).
3. ✔ **Towns from the designer's models** (Patch 7.4; High and Ultra only, Low keeps the built-in shapes): huts → timber → stone → brick → apartments → skyscrapers by age; castles, cathedrals, temples and factories as landmarks; the designer's walls and towers ring the town by its Fortify level.
4. ⏸ **Neighbouring towns merge into one city mass**: on hold (2026-12-12). The user's view: the real problem is too many cities on the map, so fix that first (see below).
7. ✔ **Islands on every side of the map** (Patch 7.6): they were placed on a random side each, so one side could be bare when you turned round; now spread evenly round the whole map, corners included.
8. ✔ **Fewer cities** (Patch 7.10): minimum gap between cities raised (small 6.6→7.5, medium 5.6→8, large 5.4→7.8; tiny unchanged at 7.5). Medium at year 300: about 166 cities instead of 281; large: about 293 instead of 453. Nations and wars about the same; the typical city has about twice the people.
9. **World generation**: ✔ better-looking mountains (Patch 7.11: ridged crests, spurs and gullies; snow follows the ridges; rock texture runs up cliff faces instead of smearing). Still to do: high plateaus a kingdom can sit on above the rest (cliffs round them, passes in), ideally with a defensive benefit.
5. ✔ **Day and night** (Patch 7.12): a 7-minute cycle with a warm dusk and a short moonlit night; towns glow by population (red under siege); ☾ button turns it off. Ideas left: moon on the water as a proper reflection, lit roads between towns, a slower or faster cycle setting.
6. ✔ **War Room touch-up** (done 2026-12-12): painted-on wood grain, veined marble, woven carpet with a diamond lattice, engraved and tarnished gold, stone blocks, plaster and leather; real reflections on metal and marble; light pools round the table and the hall falls into warm shadow; sunbeams with drifting dust through the back windows; chairs and table cast shadows. Same model, no extra triangles. Next step if it still isn't enough: small texture images from the designer.

---

## Waiting on the designer
- ✖ **War Room v2:** tried 2026-12-12 and dropped. The baked v2 room looked bad in game, so we went back to the v1 room (with the shader touch-up from Patch 7.2). No more work with this designer is planned.
- ✔ **Concrete wall redesign:** arrived 2026-12-12 with a matching tower (Patch 7.5).
- ✔ **War Room v3:** baked room from Blender, in the game 2026-12-14 (Patch 7.14), drawn unlit with flickering candles.
- ✔ **Patch 7.15 (2026-12-14):** War Room seen from above, glowing borders, smaller town lights, age-locked panel buttons, far islands that match the map.
- ✔ **Patch 7.16 (2026-12-13):** nights are moonlit instead of near-black; the night border glow is about 38% weaker with a narrower halo. Ideas left: let the owner judge the night in play (it may want to go a touch darker or bluer); a moon in the sky.

## Found while testing
- **Treasuries after fewer cities:** with fewer, bigger nations the median treasury at year 420 went up (one test seed: 21k → 64k; others mixed). The richest stay under 1M. Watch it; trim gold if nations sit on piles.
- ✔ (Patch 7.13) **Tiny island towns:** a town on a one-tile island shows as a wall ring standing in the sea with hardly any houses (houses are no longer drawn under water). Better: shrink the ring to the island, or no ring.
- ✔ (Patch 7.13: the test started too far below the line for the test world's income; the game was fine) **"A message appears when belief fills up" (p5c) fails**, and did before this round too: the toast never shows.
- **Small garrisons fall fast even behind intact walls.** A town with 262 defenders against 3,000 soldiers lost its whole garrison in two months while its walls still stood at 82%, then fell. Behind intact walls defenders still take a quarter of normal losses, so a small garrison runs out quickly. Worth a look: maybe defenders behind standing walls should barely die at all, so the walls really have to come down (or the town starve) first.

## Big ideas

### ★ Day and night, with city lights
Every few minutes the world turns to night. Cities glow by population: a big city is a bright blaze, a village a few sparks. You can see where the people are at a glance, and burning cities under siege glow red. The sea darkens and the moon reflects on it.

### ★ Seasons
Snow creeps down from the mountains in winter, trees turn orange in autumn, fields go green → gold → brown. Ties into famine and winter campaigns.

### ★ Cities that show how they're doing
A thriving city grows spires, markets and monuments; a starving one looks run-down (empty fields, smoke, broken roofs); a sacked city has burned districts; a fallen one becomes ruins. The long-term goal: zoom into one city and actually look around it (streets, landmarks, walls), not a cramped heap of houses.

### Cities that grow into one mass (the Agar.io idea, looks only)
Each city is a patch of town that grows with its population. Neighbouring cities of the same nation grow into each other and form one continuous city mass, so the map shows a few great cities instead of hundreds of dots. (The game-mechanic version, where cities actually merge, was set aside: it would mean less to fight over and a huge rewrite.)

### War leaves scars
Scorched battlefields, burned districts, and ruins of razed cities that stay on the map for centuries. The map tells the world's history.

### ? Time-lapse at the end of a game
Watch the whole world, from the first tribes to the end, in about 60 seconds. Good for sharing.

### A round world edge with life beyond it
The playable world fades into the sea and into out-of-reach lands; on the bigger settings, things seem to happen out there (ships, smoke, lights).

---

## Cleanup (after the next few patches)
- Go through the whole game together and **remove what nobody notices**. There is a lot to read.
- **The God panel** is the worst offender: too long, too dense. Shorter, grouped, with the important things (your enemies, your belief, what you can do now) on top.
- Fewer numbers on screen; every number shown must matter.

## Looks
- **The designer's models still to put in:** resources (mine, quarry, lumber camp, windmill, oil well), carts (horse, ox, wagon), walker, truck, aircraft (biplane, fighter, bomber, jet, helicopter, airship), trees (pine, oak, palm, jungle), rocks.
- Propellers and rotors spin (the designer named them `spin`).
- The 3D look is less unified than the 2D look right now; it should come together as the designer's models replace the code-built shapes.
- Ultra graphics can keep growing: more grass, better water, more detail up close.

## Game
- City defences with levels, "like Clash of Clans" (partly done with Fortify ranks; revisit once walls are rethought).
- The player's own attacks feel weak (from an earlier play test).
- Clash-of-Clans-style start: choose where your first cities go (from Round 5 notes; on hold).
- Belief and late-game power still want tuning now and then.

## Designer
- **Sent:** the War Room (arrived 2026-12-11).
- **Next to ask for:** ruins and burned houses (for war scars and fallen cities); market stalls, spires and monuments (for thriving cities); winter versions of trees (or we tint them in code); night-time window glow on houses (a material named `window`).

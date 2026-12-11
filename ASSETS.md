# Project Genesis: 3D asset wish list

This is the list of models the game could use, plus the file format they need. Everything on the map is currently built out of simple shapes in code. Real models can replace any of these one at a time, so nothing needs to arrive all at once.

## Status (2026-12-11)

The first 60 models arrived in `assets/` and follow the format below exactly (white `team` materials, `spin` parts, flat colours, light). In the game now:
- **Ships:** all 12, including the new tanker (it carries some of the trade in the oil age).
- **Armies:** all ten models, one look per military age, with cannon and tanks among the men in later ages, and the banner at the head of each army. Low graphics keeps the simple figures.
- **Not yet used:** aircraft, carts, walker, truck, houses, landmarks, resources, towers, walls, trees and rocks. These come next.

## Next request: the War Room (an environment)

The war room is an optional view in which the whole world sits as a model on a great table in a hall. The current room is a placeholder. Prompt for the designer:

> Please design a **war room hall** for a god game: the world map sits as a model on a large table in the middle of the room, and the camera looks down at the table from above at an angle (so the floor, the lower walls and the table matter most; the ceiling is rarely seen).
>
> **Feel:** a grand, *bright* hall, not a dungeon. Think a sunlit cathedral or royal map room: tall arched windows with daylight streaming in, pale stone, warm wood, brass, banners. Detailed and rich, like the hall in a high-end 3D chess game.
>
> **Pieces (separate `.glb` files, same format as before; may use textures up to 1024 px here):**
> - `room_table.glb`: the table. Its top has a **rectangular opening, 1 × 0.66 units** (the map is fitted into it; the game stretches the table a little to match each world's shape), with a raised carved frame round the opening. Table about 1.6 × 1.25 units overall, standing on the floor. Pivot at the centre of the opening, at the height of the frame's top edge.
> - `room_hall.glb`: floor, walls, pillars, arched windows (window glass as a material named `window` so the game can make it glow), doors. Roughly 6 × 6 units of floor around the table, walls about 3 units tall. Pivot at floor level under the table's centre.
> - `room_props.glb` (optional): candles (flames as a material named `flame`), chairs, map rolls, chests, weapon racks, a globe, an inkwell and quill, banner poles (cloth on a material named `team`, one per nation; up to 8).
>
> **Limits:** about 30,000 triangles for the whole room; it is only drawn once, so it can be much richer than the units.
> **Lighting:** the game adds daylight and candle light; please don't bake dark shadows into textures.

## Format (please read first)

- **File type:** `.glb` (binary glTF), one model per file. Blender exports it for free (File → Export → glTF 2.0, format "glTF Binary"). Most AI 3D generators can also export `.glb`.
- **Orientation:** Y is up, and the model faces **+Z** (glTF's default). The pivot point sits at the centre of the bottom: the ground contact for land units, the **waterline** for ships.
- **Size:** real-world proportions are fine; the game rescales everything. A ship 30 m long or 300 m long both work.
- **Keep them light:** hundreds of these can be on screen at once.
  - Ships, tanks and planes: 300 to 2,000 triangles each.
  - Soldiers, wagons and small items: 100 to 600 triangles each.
  - Buildings: 200 to 1,500 triangles each.
  - AI generators usually make 50,000+ triangles. Ask for "low poly", or reduce it in Blender with the Decimate modifier.
- **Colours:** flat colours per material are ideal (the game's look is clean low-poly). If there are textures, use one small texture (512×512 or less) per model.
- **Nation colour:** any part that should take the owning nation's colour (sails, flags, stripes, banners, tank markings) should be **white** and use a material named **`team`**. The game tints it automatically.
- **Animation:** not needed. The game moves, bobs and tilts the models itself. Spinning parts (propellers, rotors) are welcome as separate objects named `spin`.

## Priority 1: ships (by age)

| File name | What it is | Used from |
|---|---|---|
| `ship_galley.glb` | Small oared boat, one square sail | Stone and Bronze Age |
| `ship_trireme.glb` | Long war galley, banks of oars, bronze ram | Classical |
| `ship_cog.glb` | Round-bellied merchant ship, one big square sail, castles fore and aft | Medieval |
| `ship_galleon.glb` | Three-masted sailing warship with cannon ports | Renaissance |
| `ship_ironclad.glb` | Low armoured steam warship, one gun turret, funnel | Industrial (war) |
| `ship_steamer.glb` | Paddle or screw steamer, white cabin, funnel | Industrial (trade) |
| `ship_destroyer.glb` | Slim, fast grey warship | Modern |
| `ship_battleship.glb` | Big grey warship, three turrets, tall bridge | Modern |
| `ship_carrier.glb` | Aircraft carrier, flat deck, island on the right | Atomic and later |
| `ship_submarine.glb` | Submarine (mostly underwater: just the back and tower show) | Atomic and later |
| `ship_freighter.glb` | Container ship, coloured containers, bridge at the back | Modern (trade) |
| `ship_tanker.glb` | Oil tanker (new; for the oil trade) | Oil Age |

## Priority 2: armies (by military age)

Armies march as a small block of figures under a banner. The figures are currently plain capsules.

| File name | What it is |
|---|---|
| `army_tribal.glb` | Warrior with club or spear, hides |
| `army_bronze.glb` | Spearman with round shield |
| `army_legion.glb` | Heavy infantry, big shield, helmet |
| `army_knight.glb` | Mounted knight, lance, team-coloured tabard |
| `army_musket.glb` | Musketeer / line infantry, team-coloured coat |
| `army_cannon.glb` | Field cannon on wheels (artillery) |
| `army_rifle.glb` | Rifleman, early 1900s |
| `army_tank_early.glb` | First tank, boxy |
| `army_tank.glb` | Modern tank |
| `army_banner.glb` | Banner on a pole (cloth is `team`) |

## Priority 3: aircraft

| File name | What it is |
|---|---|
| `air_airship.glb` | Zeppelin-style airship |
| `air_biplane.glb` | Biplane |
| `air_fighter.glb` | Propeller fighter |
| `air_jet.glb` | Jet fighter |
| `air_bomber.glb` | Heavy bomber |
| `air_helicopter.glb` | Attack helicopter (rotor as `spin`) |

## Priority 4: travellers on the roads

| File name | What it is |
|---|---|
| `cart_ox.glb` | Ox pulling a cart (trade caravan, early) |
| `cart_wagon.glb` | Covered settler wagon with horses |
| `cart_horse.glb` | Horse-drawn goods wagon |
| `truck.glb` | Lorry / truck (modern trade) |
| `walker.glb` | Plain villager on foot (migrants) |

## Later: buildings and nature

These can wait until after the units. Towns are built from parts:
- houses in 3 or 4 styles by age (hut, timber house, stone house, brick, apartment block);
- a keep or castle, a temple, a cathedral, a factory and a skyscraper;
- wall segments and towers (stone, brick, concrete);
- a mine entrance, a quarry, a lumber camp, an oil derrick and a windmill;
- trees (oak, pine, palm, jungle) and rocks.

## How to hand them over

Put the `.glb` files in a folder named `assets/` in the GitHub repository, or send them to Claude in a session. Claude will load them into the game, size them, and keep the code-built shape as a fallback for anything still missing.

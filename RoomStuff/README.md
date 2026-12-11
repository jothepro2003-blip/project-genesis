# War Room v2 — baked lighting

Three glTF binaries plus a bake-check render. Units are the v1 units
(1 unit = the width of the map inset), Y up, as exported for three.js.

| file | contents |
|---|---|
| `room_hall.glb` | floor, walls, pillars, gothic windows, wainscot, cornice, ceiling beams, carpet |
| `room_table.glb` | the table only |
| `room_props.glb` | 8 chairs, 4 table candles, globe, writing desk, chest, scroll barrel, weapon rack, wall map, 2 sconces, 2 banners, 7 flames |
| `warroom_bake_check.png` | the baked result drawn unlit, from inside the room |

## Placement

```js
hall.position.set(0, 0, 0);     // floor at Y=0, centred under the table
table.position.set(0, 0.50, 0); // the table file's own origin is the map surface
props.position.set(0, 0, 0);
```

* Hall interior is exactly 6.5 × 6.5 × 3.1. The wall shell reaches ±3.55 on the
  three window walls, because the reveals give the openings their depth — that
  is outside the 6.5 footprint but behind the inner faces, never in shot.
* In `room_table.glb` the map surface is Y = 0 and the inset is **empty**:
  1.00 × 0.66 centred on the origin, nothing baked on it. The flat lip runs out
  to ±0.525 × ±0.355, where the raised trim starts, so a map plane drawn at
  Y = 0 filling 1.00 × 0.66 meets wood on every edge.
* The legs reach Y = −0.50, not −0.45. Your two numbers (top 0.5 above the
  floor, legs 0.45 below the top) left the table floating 0.05 up, so the legs
  were lengthened — that was the least load-bearing of the three figures. If v1
  really had the gap, shorten the legs rather than moving the table.

## Lighting

Baked into base colour with Cycles — low warm sun raking through the windows,
cool sky fill at each opening, and a point light per candle. Corners and the
ceiling fall into shadow. **Draw the room unlit** (`MeshBasicMaterial`, or your
own unlit shader); a lit shader would double the lighting.

Deliberately not baked:

* `flame` — 7 meshes, `flame_01`…`flame_07`, emissive orange. Animate freely.
* `team` — `banner_cloth_1`, `banner_cloth_2`. White, for tinting.

## Materials

`warroom_hall`, `warroom_table`, `warroom_props` each carry one atlas set:
base colour (baked), metallic-roughness and normal, all power-of-two JPEG,
on a single UV set. Metallic is flattened to 0 — the room ships unlit, so it
would only mislead. The normal and roughness maps are there if you ever light
it live; nothing reads them in unlit mode.

The banner cloth also carries `COLOR_0`: a *relative* shading term — the folds
and falloff baked from the same lighting, then rescaled into 0.30–1.0 so a tint
still shows through. It is **opt-in**; three.js ignores vertex colours unless
you set `material.vertexColors = true`. Switch it on and the tinted banner sits
in the room instead of reading as a flat glowing slab; leave it off and you get
exactly the plain white `team` material you asked for.

## Budgets

| | triangles | size |
|---|---|---|
| hall | 2,852 | 1.27 MB |
| table | 1,636 | 0.34 MB |
| props | 10,580 | 1.72 MB |
| **total** | **15,068** | **3.33 MB** |

Against 100k triangles and 20 MB, so there is a lot of headroom: say the word
and the atlases can go up a size, or the geometry can carry more carving.

## When the table's depth is stretched

The table is modelled at 1.61 × 1.26 (ratio 0.78, just above your 0.6–0.75
range). Decoration on the long faces is flat strapwork, and the only round
studs sit on those long faces, where their footprint lies in the X-Y plane and
a depth scale cannot turn them into ellipses. The short end faces carry plain
bands with no studs.

Things in `room_props.glb` that are positioned relative to the table's depth
are separate nodes so you can move them with it:

* `candle_table_pxpz`, `candle_table_pxnz`, `candle_table_nxpz`, `candle_table_nxnz`
* `chair_01`…`chair_08` (01–06 are the long sides, 07 and 08 the ends)

## Grade

The bake was graded once after the fact (gain 0.46, gamma 1.19, slight warm
tint) to land on the reference mood. It is applied to the base-colour atlases
only, so if you want it lighter or cooler it is a one-pass change on three JPEGs
rather than another bake.

## Known gaps

* No volumetric light shafts — a bake only lands on surfaces. The pools of sun
  on the floor and the carpet are baked; if you want visible beams in the air
  they need a volume or billboard pass in-engine.
* In the check render the map inset reads as a hole onto the carpet below,
  which is correct: the game draws the map there.

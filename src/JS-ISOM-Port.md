# The JavaScript ISOM port

`src/core.js` is a JavaScript port of Chkdraft's ISOM logic. It turns CV5 data plus a tileset's hardcoded terrain-type table and adjacency map into the isomLinks table, paints diamonds with Chkdraft's propagation, and runs tile conversion with stack walking. Every prototype page, the brush sample generator, the coverage experiments and the layout optimizer run on it.

This document describes its data inputs and API, maps it to Chkdraft's functions, lists where it differs from Chkdraft, and explains how to use it as a reference and test oracle for a Python port ([Tileset-FileFormat-Changes.md §3.3–§3.4](../plans/Tileset-FileFormat-Changes.md#33-add-an-isom-module-pymsfileformatstilesetisompy)).

Paths are relative to the repository root. `mc/` is `Chkdraft/src/mapping_core/`.

---

## 1. Data inputs

| File | Made by | Contents |
|---|---|---|
| `data/tables.json` | Transcribed from `mc/sc.h:3357-3840` | Per tileset table (`Badlands`, `Space`, `Installation`, `Ashworld`, `Jungle`, `Desert`, `Arctic`, `Twilight`): `types` (one `TerrainTypeInfo` per terrain type: `index`, `isomValue`, `sort`, `linkId`, `name`) and `adjacency` (the compressed adjacency map). Desert, Ice and Twilight carry `adjFrom: "Jungle"`. |
| `data/generated/data_all.js` | `tools/extract_all.py <tileset dir>` | `TILESETS` and `TABLES` (the contents of `tables.json`) as JavaScript constants. |

`TILESETS[key]` (keys `badlands`, `platform`, `install`, `ashworld`, `jungle`, `Desert`, `Ice`, `Twilight`):

| Property | Meaning |
|---|---|
| `label`, `table`, `default` | Display name, the `TABLES` key to use, the default brush's terrain type |
| `groups` | The first 1024 CV5 groups. Each is `[type, linkL, linkT, linkR, linkB, stackL, stackT, stackR, stackB, slots[16]]`, or `null` for CV5 groups of terrain type 0 and 1 (not ISOM terrain). `slots` hold atlas indices, with **−1 for the null tile (megatile 0)**. |
| `flags` | Group flags of all 1024 CV5 groups |
| `atlas`, `atlasIds`, `cols` | A lossless WebP sheet of every megatile used by the CV5 groups in `groups` (64 megatiles across), and the real megatile id of each atlas index |

`tools/extract_all.py` reads CV5, VX4, VR4 and WPE from the folder of tileset files extracted from the game MPQs (`TILESET_DIR`). It needs Pillow, and writes `data/generated/data_all.js`.

## 2. API

`core.js` defines `ISOM` (`module.exports` under Node, a global in the pages).

**Constants and helpers:** `SOFT` (48), `L` (hard links BL…RH = 49–56), `ID` (LinkIds 255–258), `QUADS` (`tl tr br bl`: the NW, NE, SE and SW quadrants), `OPP`, `PROJ` (which rect sides each quadrant writes, with quadrant flags), `QLINKS` (the two links each quadrant keeps), `SHAPES` (the 14 shape templates), `EDGE_FLAG_NAMES`, `linkName`, `linkIdName`, `edgeLink(row, side)`.

**`buildTables(rawGroups, types, adjacency)`** builds and returns:

| Property | Meaning |
|---|---|
| `groups[i]` | `{ index, type, links: {left, top, right, bottom}, stack: {…}, mega[16] }` |
| `types`, `N` | The terrain-type table's entries, with transition entries given `name` (`Outer / Inner`), `outer` (outer brush) and `inner` (inner brush) |
| `typeMap` | The expanded N × N first-step table (`populateTerrainTypeMap`) |
| `hashToGroups`, `groupHash` | Link key → left halves, and each left half's link key |
| `rows`, `rowInfo` | The isomLinks table, and per isomLinks row `{kind: 'pad' / 'solid' / 'shape', shape, quadGroups}` saying which CV5 group filled each shape quadrant |
| `totalSolid` | Number of isomLinks rows up to the last solid isomLinks row |
| `transitions[type]` | `{ index, start (first isomLinks row), outer, inner, groups }` |
| `brushes` | Terrain types with `sort >= 0`, in brush sort order |
| `byType[type]` | Left halves of each terrain type |

**`new IsomMap(T, tileW, tileH, fieldType, seed)`** creates a map filled with the brush `fieldType` and runs tile conversion on it:

| Member | Meaning |
|---|---|
| `w`, `h`, `rects`, `tiles` | Rect grid size `(tileW/2+1) × (tileH+1)`, rect sides `l t r b` per rect (`Uint16Array`), map tiles as `16*group + slot` |
| `place(x, y, type)` | Paint one diamond: set its ISOM value, queue neighbouring diamonds, run propagation, regenerate changed map tiles. Returns `false` for invalid diamonds or terrain types. |
| `central(x, y)`, `inBounds`, `side` | Read a diamond's ISOM value / bounds / a raw rect side |
| `loadNeighbors`, `countMatches`, `search`, `findBest`, `radiallyUpdate` | The propagation steps |
| `rectHash(x, y)`, `updateTileFromIsom(x, y)`, `updateTilesFromIsom()` | Tile conversion, including stack walking |
| `randomSubtile(g)` | Choice between the common slots and the rare slots (a rare slot with probability 1/20) |
| `clone()` | Copy of the map |
| `log`, `snapshots` | Set `log = []` to record `paint`, `visit`, `skip` and `tile` events, with search traces. Set `snapshots = true` to attach copies of rects and map tiles to each event. ISOM.html's step-by-step painting uses this. |
| `IsomMap.fromMapCoordinates(px, py)` | Pixel → diamond, ported from Chkdraft |

A stroke with brush size > 1 is a loop of `place` calls over the rotated square `(x+dx−dy, y+dx+dy)`, as in `t_cover.js`.

**Brush tree.** `core.js` itself has no brush tree. The pages (`views.js`, `nav.js`, `painter.js`) and `tools/ctx.js` each build the same one: root brush = the brush with the most transitions, BFS in brush sort order, `parent` (parent brush) and `edge` (parent transition) per brush. `tools/ctx.js` also has `need(brush)`, the brush's list of tile pairs.

## 3. Mapping to Chkdraft

| `core.js` | Chkdraft |
|---|---|
| `buildTables`: first-step table | `populateTerrainTypeMap`, `mc/sc.cpp:1762-1804` |
| `buildTables`: link keys | `Tiles::loadIsom`, `mc/sc.cpp:1916-1952` |
| `buildTables`: isomLinks rows, shapes, post-passes | `generateIsomLinks` and `populate*`, `mc/sc.cpp:1806-1914`, `4369-4504` |
| `SHAPES`, `quadMatches` | `ShapeDefinitions`, `ShapeQuadrant::matches`, `mc/sc.h:3125-3285` |
| `place`, `setDiamond` | `placeIsomTerrain`, `setDiamondIsomValues`, `mc/scenario.cpp:4231-4270`, `7902-7920` |
| `loadNeighbors`, `countMatches`, `search`, `findBest`, `radiallyUpdate` | `loadNeighborInfo`, `countNeighborMatches`, `findBestMatchIsomValue`, `radiallyUpdateTerrain`, `mc/scenario.cpp:7923-8026` |
| `rectHash` | `IsomRect::getHash`, `mc/chk.h:259-277` |
| `updateTileFromIsom`, `updateTilesFromIsom` | same names, `mc/scenario.cpp:454-560`, `4301-4317` |
| `randomSubtile` | `IsomCache::getRandomSubtile`, `mc/chk.h:2107-2122` |

## 4. Differences from Chkdraft

- **RNG.** A seeded xorshift stands in for C `rand()`. The *CV5 groups* of map tiles match Chkdraft, but slot choices don't, so compare CV5 groups, not slots.
- **1024 CV5 groups.** Only the first 1024 CV5 groups are loaded, which matches `Cv5Dat::MaxTileGroups`.
- **CV5 groups of terrain type 0 and 1 are dropped** from `TILESETS.groups`, as they never take part in ISOM.
- **Megatile 0 becomes −1** in the data, which both ends the common slots and draws the null tile. That reproduces Chkdraft's behaviour, including Space Platform's Space brush, whose slots all hold the null tile.
- **No Modified or Visited editor flag persistence across calls** beyond what `place` does. Like Chkdraft, each `place` clears the editor flags after regenerating map tiles.
- **Legacy constants.** `twilightTypes` / `twilightAdjacency` are an early hardcoded copy of the Twilight terrain-type table and adjacency map. The pages use `TABLES` instead.
- **Tables verified against ScmDraft.** `buildTables` reproduces ScmDraft's hardcoded tables (`CIsoTables.h` in ScmDraft 2's ISOM sources (`ScmDraft2-Isom/`, a local snapshot that is not part of this repository)) exactly for all 8 tilesets: every isomLinks row word, every ISOM value and the adjacency maps ([ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md) §2).
- **Painting not diffed against Chkdraft itself.** Painting was checked by internal consistency: every isomLinks table builds with no unfilled quadrants on all 14 CV5s, painting never produces a hole, every vanilla tile pair is reachable, and every brush sample and brush template layout reproduces its expected tile pairs. A map-tile-by-map-tile comparison with maps saved by Chkdraft or StarEdit (ignoring slots) has not been done, and would be the next step before relying on it as ground truth.

## 5. Using it as a test oracle

A Python port can be checked against dumps from `core.js`:

```js
// node, from tools/ (ctx.js loads core.js and data/generated/data_all.js)
const { I, ctx } = require('./ctx.js');
const ts = ctx.TILESETS.Twilight, tb = ctx.TABLES[ts.table];
const T = I.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
// 1. tables: isomLinks rows and which CV5 group fills each shape quadrant (shape, quadrant)
const shapes = T.rowInfo.map((r, v) => r.kind === 'shape' ? [v, r.shape, r.quadGroups] : null).filter(Boolean);
// 2. painting: replay a brush template layout and dump the CV5 group of each map tile (slot-independent)
const m = new I.IsomMap(T, 18, 12, 2, 1);
for (const [x, y, b] of [[9, 7, 5], [7, 9, 3] /* … */]) m.place(x, y, b);
const groupsOnMap = Array.from(m.tiles, t => t >> 4);
```

Useful fixtures:
- **Tables:** ScmDraft's `CIsoTables.h` is an independent fixture for `rows`, ISOM values and adjacency maps. Beyond that, use `rows`, `rowInfo` shape assignments, each transition's outer and inner brush, and `hashToGroups` for each of the 8 tilesets.
- **Painting:** the 7 brush template layouts replayed for every brush in `worksFor` (`data/optimizer/layouts/*.json` include the resolved `strokes`), compared as the CV5 groups of map tiles. Together they cover all 87 brushes and every tile pair.
- **Propagation traces:** with `m.log = []`, the per-diamond `visit` events (previous ISOM value, chosen ISOM value, search ranges) pin down propagation step by step.

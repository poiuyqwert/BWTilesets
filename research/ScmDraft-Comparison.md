# ScmDraft 2 vs Chkdraft: ISOM implementation comparison

`ScmDraft2-Isom/` is a local snapshot of ScmDraft 2's ISOM code, not part of this repository: `CIsoMap.cpp/.h` (painting, propagation, tile conversion, resize), `MapIsomData.cpp/.h` (the rect grid and the first-step table) and `CIsoTables.h` (hardcoded per-tileset tables). This document compares it with Chkdraft, which the rest of these docs use as the reference ([ISOM.md](../docs/ISOM.md)).

Paths: `scm/` is that `ScmDraft2-Isom/` folder, `mc/` is `Chkdraft/src/mapping_core/`.

**Summary.**
- Chkdraft's ISOM code is a near line-by-line port of ScmDraft's. The algorithms are the same, so everything [ISOM.md](../docs/ISOM.md) §6 says about Chkdraft also describes ScmDraft, apart from the differences in §4.
- ScmDraft hardcodes the isomLinks tables. Chkdraft builds them from the CV5. The JS port's builder reproduces ScmDraft's tables exactly for all 8 tilesets (§2).
- So ScmDraft ignores CV5 link and shape edits when it propagates. That puts a stricter rule on custom tilesets (§3).

---

## 1. Function map

| ScmDraft (`scm/`) | Chkdraft (`mc/`) |
|---|---|
| `CIsoMap::PlaceTerrain` / `InternalPlaceIsom` | `Scenario::placeIsomTerrain` (`scenario.cpp:4231`) |
| `CIsoMap::SetDiamondIsom` / `SetTileIsom` | `setDiamondIsomValues` / `setIsomValue` (`scenario.cpp:7895-7920`) |
| `CIsoMap::GetDiamondNeedsUpdate` / `EnqueueTileUpdate` | `diamondNeedsUpdate` |
| `CIsoMap::SearchForMatch` | `radiallyUpdateTerrain` + `findBestMatchIsomValue` + `searchForBestMatch` (`scenario.cpp:7958-8026`) |
| `CIsoMap::PrepareSearchNode` | `loadNeighborInfo` |
| `CIsoMap::TestIsomValue` | `countNeighborMatches` |
| `CIsoMap::FinalizeTerrain` / `InternalFinalizeTerrain` | `updateTilesFromIsom` (`scenario.cpp:4301`) |
| `CIsoMap::PlaceFinalTerrain` | `updateTileFromIsom` (`scenario.cpp:454`) |
| `CIsoMap::MakeHash` / `GetTileHash` | `IsomRect::getHash` (`chk.h:259`) |
| `CIsoMap::FinalizeResize` | `Scenario::resizeIsom` (`scenario.cpp:4319`) |
| `CIsoMap::CopyFrom` / `MapIsomData::CopyFrom` | `Scenario::copyIsomFrom` (`scenario.cpp:4272`) |
| `MapIsomData::GenerateMatchPathTable` | `Tiles::populateTerrainTypeMap` (`sc.cpp:1762`) |
| `MapIsomData::IsomRect` (`ISOM_FLAG_EDITED` 0x0001, `ISOM_FLAG_SKIPPED` 0x8000) | `Chk::IsomRect` (`Modified`, `Visited`) |
| `CIsoTables.h`: `*IsomTbl`, `*MatchTbl`, `*IndexToIsom` | isomLinks from `generateIsomLinks`; `compressedTerrainTypeMaps`; `TerrainTypeInfo.isomValue` |
| `CTileset::GetHashArray`, `GetRandomSubtile`, group-side link keys | `Tiles::loadIsom`, `IsomCache::getRandomSubtile`. **Not in the snapshot**, so ScmDraft's version can't be checked. |

These are the same in both editors (checked by reading both):
- **Rects:** the rect layout and quadrant flags (`EdgeFlags`; `SetIsomValue` writes `(v<<4) | (dir<<2) | (sub<<1)`), and the diamond → rect projection.
- **Editor flags:** the Modified editor flag is bit 0 of `rect.left`, and a rect's map tiles are regenerated when `left | right` has it.
- **Footprint:** a square of brush size N, shifted for even brush sizes, with only the diamonds on its outer border queuing neighbours.
- **Search:** the three propagation scan starts, the `countNeighborMatches` rules (LinkIds ≥ 255 need the same terrain type), strict `>` so the earliest isomLinks row wins ties, and "best == previous value → stop".
- **First-step table:** the BFS that builds it, one `from` terrain type at a time from high to low.
- **Resize:** the sort order of the border diamonds (`x+y`, then `|x−y|`, then `x`).
- **Tile conversion:** skip the rect grid's last column and last map row; prefer the stack variant whose stack top fits the CV5 group above; walk up the stack; re-apply the slot at the top; walk down, recomputing the link key where the stack breaks; keep the existing right half unless the rect's link key was recomputed.

## 2. The hardcoded tables equal the CV5-derived ones

ScmDraft's isomLinks rows are 13 DWORDs:

```
[type, NW.right, NW.bottom, NW.linkId, NE.left, NE.bottom, NE.linkId,
       SE.left,  SE.top,    SE.linkId, SW.top,  SW.right,  SW.linkId]
```

- Links are read at `dir*3 + sub + 1`, with `dir` from the quadrant flags' upper two bits (rect side bits 2–3) and `sub` from rect side bit 1.
- LinkIds are read at `(dir+1)*3`.
- This is Chkdraft's `ShapeLinks` layout, in the same quadrant order.

**Comparison.** The vanilla CV5s were run through `core.js`'s `buildTables` and compared with `CIsoTables.h`:

| Tileset | isomLinks rows | isomLinks row words | `IndexToIsom` vs `TerrainTypeInfo.isomValue` | `MatchTbl` vs adjacency |
|---|---|---|---|---|
| Badlands | 125 | identical | identical | identical |
| Space Platform | 150 | identical | identical | identical |
| Installation | 106 | identical | identical | identical |
| Ashworld | 125 | identical | identical | identical |
| Jungle | 185 | identical | identical | identical |
| Desert / Ice / Twilight | 185 | identical to Jungle's | identical | identical |

- ScmDraft's own comment says the tables "can probably be generated algorithmically". Chkdraft's `generateIsomLinks` and its post-passes do exactly that.
- The JS port's table builder now agrees with a second, independent source.
- ScmDraft uses Jungle's *whole* table set for Desert, Ice and Twilight (`TileSetIsomMatchingData` entries 5–7). Chkdraft only shares the adjacency map and builds the isomLinks rows from each CV5. The isomLinks rows come out the same, so on vanilla data the two editors agree.

**Reproducing.** Run this from `tools/`, with `SCM` set to the `ScmDraft2-Isom/` folder:

```js
// node
const fs=require('fs'),{I,ctx}=require('./ctx.js');
const src=fs.readFileSync(process.env.SCM+'/CIsoTables.h','utf8'), arr={};
for(const m of src.matchAll(/DWORD (\w+)\[\]\s*=\s*\{([^}]*)\}/g))
  arr[m[1]]=m[2].split(',').map(s=>s.trim()).filter(Boolean).map(s=>parseInt(s,16));
const J=['JungleIsomData','JungleMatchTbl','JungleIndexToIsom'];
const scm={badlands:['BadlandsIsomTbl','BadlandsMatchTbl','BadlandsIndexToIsom'],
  platform:['SpaceIsoTbl','SpaceMatchTbl','SpaceIndexToIsom'],install:['InstallIsoTable','InstallMatchTbl','InstallIndexToIsom'],
  ashworld:['AshworldIsoTbl','AshworldMatchTbl','AshworldIndexToIsom'],jungle:J,Desert:J,Ice:J,Twilight:J};
for(const k in scm){
  const ts=ctx.TILESETS[k],tb=ctx.TABLES[ts.table];
  const T=I.buildTables(ts.groups,JSON.parse(JSON.stringify(tb.types)),tb.adjacency);
  const [it,mt,ix]=scm[k].map(n=>arr[n]);
  const rows=T.rows.map(c=>[c.tt,c.tl.right,c.tl.bottom,c.tl.id,c.tr.left,c.tr.bottom,c.tr.id,
    c.br.left,c.br.top,c.br.id,c.bl.top,c.bl.right,c.bl.id].map(v=>v||0)).flat();
  console.log(k, JSON.stringify(rows)===JSON.stringify(it),
    JSON.stringify(mt)===JSON.stringify(tb.adjacency),
    ix.every((v,i)=>v===T.types[i].isomValue) && ix.length===T.N);
}
```

Every line should print `true true true`. `CIsoTables.h` is also a ready-made fixture for the Python `ISOMTables` tests ([ISOM.md](../docs/ISOM.md) §Testing).

## 3. Rule for custom tilesets

- **What ScmDraft reads from where.**
  - Propagation and the rect-side link key (`MakeHash`) read only the hardcoded tables.
  - The CV5 is used only to look up CV5 groups for a link key (`CTileset::GetHashArray`) and to pick slots.
- **What Chkdraft reads.** It rebuilds isomLinks from the CV5 every time it loads.

So a custom tileset that changes CV5 link values, terrain-type numbers or transition shapes can still paint correctly in Chkdraft. In ScmDraft, its rect-side link keys still use the vanilla links, so its CV5 groups aren't found: map tiles come out as 0 or as the wrong CV5 group.

**Rule:** to stay compatible with ScmDraft, a custom CV5 must produce *exactly* the vanilla isomLinks table for its tileset. These can still change freely:
- megatiles and slots;
- stack variants (extra CV5 groups that share a link key but differ in stack top);
- group flags.

A PyTILE check could compare the table built from the CV5 with the vanilla one ([Tileset-FileFormat-Changes.md](../plans/Tileset-FileFormat-Changes.md) §2 and §4).

## 4. Differences

### Behaviour

| Area | ScmDraft | Chkdraft | Impact |
|---|---|---|---|
| Rect-side link key threshold | `MakeHash` (`CIsoMap.cpp:1096`) skips rect sides with a link `< 0x30`, so it adds the terrain type for links `>= 48` | `getHash` uses `> SoftLinks` (48), but its group-side link key (`sc.cpp:1931`) uses `>= 48` | The data says `> 48` is correct: hard links are exactly 49–56 and soft links stop at 37. ScmDraft's `>= 0x30` is an off-by-one, and Chkdraft's port fixed it in the rect-side link key but kept it in the group-side link key, which creates the `>=48` / `>48` mismatch ([ISOM.md](../docs/ISOM.md) §5). None of this triggers on vanilla data, which has no link 48. |
| Scan bound | `while (curIsomVal < isomDataTableLength)`, but the length counts DWORDs (13 × isomLinks rows) | bounded by `isomLinks.size()` | ScmDraft can read past the table when scanning the last transition, and on every search-until-end scan. Chkdraft fixed this. |
| Range checks | `PrepareSearchNode` reads `isomDataTbl[val*13+…]` before its range check; `MakeHash` doesn't check at all | values out of range are treated as isomLinks row 0 | Only matters for corrupt ISOM. Chkdraft's `getHash` also leaves out the `<<6` for an out-of-range rect side, so the rest of that link key is shifted. |
| Load | `MapIsomData::Load` rejects any section that isn't exactly `w*h*4` words | pads a short section with zeros | They handle malformed maps differently. |
| Failure return | `PlaceTerrain` / `InternalPlaceIsom` `return false` from an `HRESULT` function, and `false` is `S_OK` | returns `bool false` | ScmDraft reports success when nothing was painted. |

### Resize

| Area | ScmDraft `FinalizeResize` | Chkdraft `resizeIsom` | Impact |
|---|---|---|---|
| Final "mark changed" loop | inside test `y >= top && y < bottom`, which is correct | `rectCoords.y < innerArea.top \|\| rectCoords.y < innerArea.bottom` (`scenario.cpp` ≈4483), a typo for `>=` | Chkdraft marks nearly every diamond Modified and regenerates the whole map. The damage is hidden because `GuiMap::setDimensions` copies the old map tiles back over the kept area afterwards, so it only wastes work. |
| fixBorders neighbour filter | queues a neighbour unless it is inside the half-open `[left,right) × [top,bottom)` | queues it only if it is outside the inclusive `[left,right] × [top,bottom]` | Makes no difference: neighbours on the boundary are already Modified and get filtered out. Chkdraft's UI always passes `fixBorders = false` anyway (`chkdraft/ui/main_windows/gui_map.cpp:337`). |
| `matchDistance` | computed for each border diamond, but the sort that would use it is commented out. Its loop never ends if `matchPathCache` has no path. | removed | Dead code that could hang. |
| Inner area | not clamped | clamped with `min(isomWidth/Height, …)` | Chkdraft is safer. |
| `CIsoMap::CopyFrom` (undo path) | halves `xOffsetTiles`, then passes the result to `MapIsomData::CopyFrom`, which halves it again. It then zeroes map rows and rect columns at or beyond the source size, ignoring the offset. | `copyIsomFrom` halves the offset once and zeroes nothing | A ScmDraft bug in this snapshot, hit when resizing with an x offset while undo is recorded. |

Naming: ScmDraft's `PlaceTerrain(tileGroupID, …)` actually takes a terrain type, which it uses as an index into `tileToIsomTbl`.

## 5. Behaviour both share that the other docs missed

**Diamonds can be visited more than once.**
- A diamond's Visited editor flag lives in bit 15 of `rect(x, y).right`. That rect side belongs to the *lower-right* neighbouring diamond's NW quadrant (`TopLeft`).
- Writing an ISOM value replaces the whole rect side word. In ScmDraft, `SetTileIsom` also calls `ClearDirVisited`.
- So when propagation rewrites diamond `(x+1, y+1)`, diamond `(x, y)` becomes unvisited again and is processed again the next time it is queued. ScmDraft's comment notes this: "it appears that sometimes the same node needs to be visited multiply times?".
- Measured with `core.js` (20 maps of 40 × 30, 150 random single-diamond paints each):

| Tileset | Paints with at least one revisit | Extra visits |
|---|---|---|
| Badlands | 617 / 2931 | 751 |
| Jungle | 822 / 2931 | 1192 |
| Space Platform | 669 / 2931 | 779 |

A port that keeps a separate "visited" set gives different results in about a quarter of paints.

**Search until end.**
- When a propagation scan's starting terrain type is 0, it runs from `types[0].isomValue` to the end of the table, instead of stopping at the first isomLinks row of another terrain type. ScmDraft does this with its `searchStartGroup != 0` guard, Chkdraft with `searchUntilEnd`.
- The first propagation scan starts at terrain type 0 when `typeMap[maxModified][prevType]` is 0, for example when the diamond's previous ISOM value is a pad isomLinks row.
- The second propagation scan starts at terrain type 0 when no modified neighbouring diamond has a nonzero terrain type.
- This is why terrain-type table entry 0's `isomValue` matters. In Jungle it is 14, just past the solid isomLinks rows.

**isomLinks row 0 is never written.** A best match of isomLinks row 0 is treated as "no match" and the diamond is left alone. Its neighbouring diamonds are still queued.

**Fill values have no quadrant flags.**
- New maps and areas filled during a resize get `(value << 4) | Modified` on all four rect sides, with quadrant flags 0. This is Chkdraft's code; ScmDraft's `InitializeToValue` takes a raw word whose callers are not in the snapshot.
- For solid isomLinks rows the links resolve the same way, but the raw words differ from what painting writes.
- Keep this in mind when comparing map files byte for byte.

## 6. Not covered by the snapshot

These live in `CTileset` and the UI, which are not included:
- the group-side link key;
- the order of the link key → CV5 group candidate list, which matters because the first candidate wins;
- `GetRandomSubtile`;
- what callers pass as `fixBorders`;
- whether ScmDraft copies kept map tiles back after a resize.

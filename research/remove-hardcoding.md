# Removing hardcoded terrain data from the map editor

Every ISOM map editor (StarEdit, ScmDraft, Chkdraft) carries per-tileset terrain tables in its code. Because of that, a tileset only gets ISOM painting if it is laid out like one of the 8 vanilla tileset kinds. This document works out how much of that data can be read from the tileset files instead, how to do it, and what has to stay hardcoded.

How ISOM works is explained in [ISOM.md](../docs/ISOM.md). The hardcoded tables are described in its §4.

Paths: `mc/` is `Chkdraft/src/mapping_core/`, and `BWTilesets/` is this repository. Everything here was checked on all 8 vanilla tilesets.

---

## 1. Summary

| Hardcoded data (`mc/sc.h:3348-3852`) | What it is for | Can it come from the tileset files? |
|---|---|---|
| `terrainTypeMap` (the adjacency map) | Which terrain types may border each other; picks where propagation searches first | **Yes.** CV5 links plus a stack test reproduce every vanilla adjacency map exactly (§2). |
| Which terrain types are brushes and which are transitions | The `N/2` split of `TerrainTypeInfo` | **Yes.** Brushes are the terrain types whose groups have four equal soft links (§3.1). |
| Each transition's outer and inner brush | Joins transitions to brushes | **Already derived.** Chkdraft reads it from the CV5 (§3.2). |
| `TerrainTypeInfo.linkId` | Matching brushes across diamonds | **Yes.** Any distinct number per brush paints identically; the brush's CV5 soft link works (§3.3). |
| `TerrainTypeInfo.isomValue` | The value saved in every map's `ISOM` section | **No.** It is a file-format numbering that existing maps depend on (§3.4). |
| `TerrainTypeInfo.name` | Brush names in the UI | **No.** No tileset file holds names (§3.5). |
| `TerrainTypeInfo.brushSortOrder` | Brush order in the UI | **No**, but it is only a UI preference (§3.5). |
| `defaultBrushIndex` | Brush for new maps | **No.** Only 5 of 8 match an obvious rule (§3.6). |
| The 14 shape templates, hard link codes, LinkIds 255–258 | ISOM's geometry | Not tileset data. These are engine constants and stay in code (§3.7). |

What has to stay per tileset is small: the ISOM value of each terrain type, plus brush names, sort order and default brush (§4).

---

## 2. Removing `terrainTypeMap`

### 2.1 What it does

`terrainTypeMap` is a compressed adjacency list per tileset (`mc/sc.h:3398` for Badlands): each terrain type followed by the terrain types that may sit directly next to it. At load, `populateTerrainTypeMap` (`mc/sc.cpp:1762-1804`) expands it into the N×N first-step table: "first step from terrain type A toward terrain type B". Propagation uses that table to decide which transition to try first when a painted brush meets old terrain (`findBestMatchIsomValue`, `mc/scenario.cpp:7980-7999`).

All values in it are terrain types (CV5 word 0), never links. Desert, Ice and Twilight reuse Jungle's adjacency map.

### 2.2 The rule

Two terrain types may border each other when they share a brush and their map tiles still fit together where they meet:

1. **A brush may touch every transition it is part of.**
2. **A transition may touch its two brushes.**
3. **Two transitions may touch when they share a brush**, unless painting them next to each other:
   - leaves a cliff transition's face rows hanging over a map row that has no under-cliff tile pair for them,
   - draws a null tile where a group's stack expects a real megatile, or
   - makes their face rows run into each other: a stack crosses from each transition into the other.

The first two parts, and the "share a brush" part of the third, come from CV5 links alone. The three exceptions come from CV5 stack connectors and slots, and they can only be found by painting test scenes.

### 2.3 Computing it

1. **Find the brushes and transitions** (§3.1), and each transition's outer and inner brush (§3.2).
2. **List the candidates.** Every brush with every transition that uses it, every transition with its two brushes, and every two transitions that share a brush.
3. **Test each transition pair that shares brush X.** Let A and B be their other brushes.
   - Paint scenes on a small map (32×24 map tiles) filled with X. In each, paint a blob of A and a blob of B close together, using an adjacency map built from steps 1–2 that lets every candidate touch.
   - Vary the arrangement (6 layouts: one above the other, next to each other, and a wider gap, each both ways), the blob size (1–3 diamonds), the paint order and the random seed (3 seeds). That makes 108 scenes; keep the ones where the two transitions actually touch (72 per transition pair on vanilla data).
   - In each kept scene, check the converted map tiles:
     - **Stack break:** a map tile whose stack bottom is not matched by the stack top of the map tile below it, or the reverse.
     - **Hole:** a map tile whose rect's link key found no CV5 group (map tile 0).
     - **Null tile:** a map tile showing megatile 0, the null tile, from a group that has other, real megatiles. A stack reuses one slot number from top to bottom, so a group with fewer filled slots than the rest of its stack draws null tiles. Groups made only of null tiles, such as Space Platform's Space brush, draw them on purpose.
     - **Stacks crossing transitions:** a map tile of one transition whose stack bottom continues into a map tile of the other transition with the matching stack top. Count them for each direction.
   - **Exclude the transition pair** if any scene has a stack break, hole or null tile, or if stacks cross in both directions. Stacks crossing one way are fine: that is a cliff transition hanging onto the other transition's under-cliff tile pairs.
4. **Write the adjacency lists** in the compressed format and expand them with `populateTerrainTypeMap` unchanged. On vanilla data the order inside a list does not change the expanded table, so any order works.

`BWTilesets/tools/stack_rule.js` does step 3 for every vanilla tileset and compares each verdict with the hardcoded adjacency map.

### 2.4 Results

| Tileset | Transition pairs | Hardcoded adjacency map excludes | Rule matches |
|---|---|---|---|
| Badlands | 17 | 1 | 17/17 |
| Space Platform | 29 | 7 | 29/29 |
| Installation | 9 | 0 | 9/9 |
| Ashworld | 13 | 0 | 13/13 |
| Jungle | 23 | 2 | 23/23 |
| Desert | 23 | 2 | 23/23 |
| Ice | 23 | 2 | 23/23 |
| Twilight | 23 | 2 | 23/23 |

- The rule agrees with the hardcoded adjacency map on all 160 transition pairs: it allows all 144 allowed transition pairs and excludes all 16 excluded ones.
- The expanded N×N first-step table built from the rule equals Chkdraft's for every tileset, with 0 differing cells.
- The direction check was repeated with blobs placed at a slant from each other, blobs up to 4 diamonds and 5 seeds (1,420 scenes per transition pair). No allowed transition pair ever had stacks crossing both ways.

Why each of the 16 exclusions holds:

| Reason | Transition pairs (terrain types) |
|---|---|
| A face row hangs over a map row with no under-cliff tile pair (stack breaks in 42 of 72 scenes, up to 24 map tiles) | Badlands 27–31 (`Dirt / Asphalt` with `Asphalt / Structure`); Jungle family 23–32 and 24–33 (the Temple, Compound, Outpost and Basilica walls); Space Platform 17–19, 18–19, 18–21, 19–20 |
| Null tiles, and the face rows run into each other | Space Platform 17–18 (the Low Platform and Rusty Pit transitions), 18–20 (the Rusty Pit and Space transitions) |
| The face rows run into each other | Space Platform 17–20 (the Low Platform and Space transitions) |

### 2.5 Rules that were tried and rejected

- **CV5 links alone** (every two transitions that share a brush may touch). This adds 16 transition pairs that the hardcoded adjacency map leaves out.
- **VF4 ground heights and walkability.** The rule was "a flat transition from a walkable brush to X may not touch a cliff transition rising from X". It removes 9 of the 16 extra transition pairs, but none of Space Platform's 7, where cliff transitions of identical heights are treated differently. It also wrongly excludes Ice terrain types 34–35 (`Ice / Snow` with `Snow / High Snow`), which paints cleanly because the shore has under-cliff tile pairs for the cliff transition.
- **Stack breaks without null tiles or the direction check.** This leaves Space Platform 17–18, 17–20 and 18–20 allowed.
- **Other transition contact measurements**, taken over every transition pair from all five tileset files. None of these separates Space Platform 17–20 from the allowed transition pairs:
  - VF4: walkable height steps, ramps, blocks sight minitile flags, tiny walkable islands;
  - CV5: group flags height steps, groups of unrelated terrain types, megatile and group adjacencies never seen when a transition is painted alone;
  - painting: brush erosion;
  - VX4/VR4/WPE: pixel seams between map tiles. 17–20 scores only slightly above the allowed transition pairs, too close to use.

### 2.6 Limits

- **The rule needs the ISOM engine.** Step 3 paints scenes, so the adjacency map can only be built by an editor that already has painting. No purely static test was found: every transition reuses the same stack connectors (0–3), so whether two stacks meet depends on the geometry.
- **The scenes are not exhaustive.** A custom tileset could have a problem that only shows in a layout the scenes don't cover. The wider 1,420-scene run agreed with the 108-scene one on all vanilla data.
- **ScmDraft keeps its own table.** ScmDraft hardcodes `terrainTypeMap` and the isomLinks rows ([ScmDraft-Comparison.md](ScmDraft-Comparison.md) §3), so a custom tileset that changes the derived adjacency map paints differently there. Note that its compatibility rule lists stack variants as free to change, but stack connectors now feed the adjacency map.
- **The Jungle family is built separately.** Desert, Ice and Twilight share Jungle's hardcoded adjacency map. Built from their own CV5s, each gives the same adjacency map as Jungle.

---

## 3. The other hardcoded data

### 3.1 Brushes and transitions

`TerrainTypeInfo` splits its N entries in half: terrain types `1..N/2` are brushes and the rest are transitions. The CV5 shows the same split directly:

- A **brush**'s groups have four equal soft links (1–48).
- A **transition**'s groups mix soft and hard links.
- Terrain types 0 and 1 are not ISOM terrain (1 is doodads).

On all 8 tilesets this finds exactly the brushes and transitions that have a nonzero `isomValue` in the tables.

N and the `N/2` split still matter, but only through the ISOM value numbering: entry 0's ISOM value and terrain type `N/2+1` (whose ISOM value is 0) set where two of the three propagation scans start ([ISOM.md](../docs/ISOM.md) §6). They come with the numbering in §3.4.

### 3.2 Outer and inner brush

Chkdraft already finds which two brushes a transition joins from the CV5 (`populateLinkIdsToSolidBrushes`, `mc/sc.cpp:4369-4504`):

- The **outer brush** is the brush whose brush link equals the left link of the EdgeNW NE shape quadrant.
- The **inner brush** is the brush whose brush link equals the right link of the EdgeNW SE shape quadrant.

Nothing about this is hardcoded.

### 3.3 LinkIds

- **What they are.** Each brush has a LinkId (1–254). Propagation compares the LinkIds of touching quadrants of neighbouring diamonds, only for equality.
- **Why any numbering works.** LinkIds are never saved in maps, so the numbers themselves don't matter.
- **Checked.** I gave every brush a new, distinct LinkId and repainted 20 random 40-stroke maps per tileset. They gave the same ISOM data as the vanilla LinkIds in every run.
- **What to do.** Use each brush's own CV5 soft link as its LinkId:
  - On all 8 tilesets the brushes' soft links are distinct, and they lie in 1–48, so they never collide with 255–258.
  - No numbering step or table is needed: Chkdraft already reads that link when it builds the brush's solid isomLinks row (`generateIsomLinks`, `mc/sc.cpp`).
  - The soft-link numbering itself was not run through the 20-map test above. It qualifies because it is distinct per brush.
- **The vanilla LinkIds are just editor numbers.** They are not the soft links: Badlands Dirt, High Dirt, Water and Mud have LinkIds 1, 2, 3, 4 but soft links 1, 4, 5, 15. They follow ISOM value order only in Installation and Ashworld.
- **What stays.** The four same-type LinkIds 255–258 (`TRBL_NW`, `TRBL_SE`, `TLBR_NE`, `TLBR_SW`) are part of the shape templates, not tileset data.

### 3.4 ISOM values

The ISOM value (`isomValue`) is the number written into bits 4–14 of each rect side of every rect (`IsomRect`) in a map's `ISOM` section ([ISOM.md](../docs/ISOM.md) §2). It is also the index of an isomLinks row:

- brushes get one solid isomLinks row each;
- transitions get 14 consecutive shape isomLinks rows, one per shape;
- the gaps between them are pad isomLinks rows.

It cannot be derived:

- **Existing maps depend on it.** A map saved by StarEdit, ScmDraft or Chkdraft only reloads correctly with the same numbering.
- **It doesn't follow the CV5.** In Badlands, transitions first appear in the CV5 in the terrain type order 34, 35, 20, 21, 28, …, but their ISOM values follow 34, 35, 20, 28, 21, …. The gaps differ per tileset (Space Platform has pad isomLinks rows 3, 5–7 and 15–23).

Rules that were tried on all 8 tilesets and don't reproduce it (Jungle, Desert, Ice and Twilight share one terrain-type table):

- **Brushes by terrain type, by brush link, or by vanilla LinkId.** None matches. In Badlands, the brushes with ISOM values 1–9 have terrain types 2, 3, 5, 6, 14, 15, 7, 18, 4 and brush links 1, 4, 5, 2, 10, 11, 3, 14, 15.
- **Transitions by the larger ISOM value of their two brushes.** This holds for Space Platform and Installation only. It fails in Badlands (`Dirt / Asphalt` comes after `Dirt / Rocky Ground` and `High Dirt / High Grass`), in Ashworld, and in the Jungle family (terrain type 28, whose brushes' larger ISOM value is 6, comes before terrain type 29, whose larger one is 5).
- **Entry 0's ISOM value.** It is usually the isomLinks row right after the last brush's (Badlands 10, Installation 8, Ashworld 9, Jungle family 14). Space Platform is the exception: its entry 0 is 3, a pad isomLinks row between brushes.

What to do:

- **Vanilla tilesets:** keep one list per tileset of the ISOM value of each terrain type. This is the only terrain data that can't be dropped.
- **New tilesets:** a numbering can be generated, for example brushes in terrain-type order and then 14 isomLinks rows per transition. Maps made that way are only readable by editors that generate the same numbering.

### 3.5 Brush names and sort order

- **Names.** No tileset file contains brush names; the CV5 only has numbers. Transition names can be generated as "Outer / Inner", as the JS port does. Brush names have to come from somewhere else: a table per tileset, or a small file shipped with a custom tileset.
- **Sort order.** It only orders the brush list. Without data, brushes can be listed in ISOM value order or in brush-tree order (each brush under its parent brush).

### 3.6 Default brush

`defaultBrushIndex` is the brush a new map is filled with. It is a design choice, not a property of the terrain. Choosing the brush with the most transitions matches 5 of the 8 vanilla defaults:

| Tileset | Hardcoded default | Brush with the most transitions |
|---|---|---|
| Badlands, Space Platform, Ashworld, Ice, Twilight | (same) | (same) |
| Installation | Floor | Substructure |
| Jungle | Jungle | Dirt |
| Desert | Sand Dunes | Dirt |

So keep it per tileset, and fall back to the root brush for a new tileset.

### 3.7 Engine constants

These describe how ISOM works, not any tileset. They are the same in every editor and every tileset, so they stay in code:

- the 14 shape templates (`mc/sc.h:3161-3285`) and their order;
- the hard link codes 49–56 and the soft-link limit (48);
- LinkIds 255–258;
- the quadrant flags layout (`EdgeFlags`);
- the 1024-group limit for ISOM groups.

---

## 4. What remains

After §2 and §3, the hardcoded terrain data per tileset shrinks to:

1. **ISOM values**, one per terrain type, needed to read and write maps.
2. **Brush names**, for the UI.
3. **Brush sort order and default brush**, which are optional preferences with fallbacks.

Everything else comes from the CV5:
- brushes and transitions;
- outer and inner brushes;
- LinkIds (each brush's soft link);
- the isomLinks rows (as Chkdraft already does);
- the adjacency map (§2).

The tileset kind (which of the 8 vanilla tilesets it is) is only needed to pick the remaining lists. A custom tileset could carry them in a small sidecar file next to the CV5.

---

## 5. Reproducing

From `tools/`, after `data/generated/data_all.js` has been built (`extract_all.py`, see the [README](../README.md)):

```bash
node stack_rule.js
```

It prints the per-tileset scores above.

`tools/derive_adjacency.py` shows the CV5-links-only adjacency map and how it differs from the hardcoded one.

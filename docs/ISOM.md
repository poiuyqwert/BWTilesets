# ISOM: how StarCraft's isometric terrain works, and how PyTILE could edit it

This report explains ISOM ("isometric") terrain. It is based on Chkdraft's implementation (`Chkdraft/src/mapping_core/`) and on an audit of all 8 vanilla tilesets and their `-nc` twins ([Vanilla-Tileset-Audit.md](../research/Vanilla-Tileset-Audit.md)). It then maps those findings onto PyMS's tileset format, and recommends how PyTILE could give these values a proper editor.

Paths outside this repository are relative to a workspace that holds checkouts of `Chkdraft/` and `PyMS/`:
- `Chkdraft/src/mapping_core/` is shortened to `mc/`.
- `PyMS/PyMS/` is shortened to `pyms/`.

Related documents:
- [glossary.md](glossary.md): the settled terrain and tileset vocabulary, ISOM included. This report uses its terms; the glossary's "Renamed from" index maps older names to them.
- [ISOM.html](../src/explainers/ISOM.html): interactive explainer of the same material, driven by real Twilight data.
- [Tileset-FileFormat-Changes.md](../plans/Tileset-FileFormat-Changes.md): the FileFormats part of §9, expanded with later findings.
- [PyTILE-Redesign.md](../plans/PyTILE-Redesign.md): the PyTILE part of §9, plus a plan for a new editor built from scratch.
- [Vanilla-Tileset-Audit.md](../research/Vanilla-Tileset-Audit.md): what holds across all vanilla tilesets (formerly this report's appendix).
- [ISOM-Reachability.md](../research/ISOM-Reachability.md): which tile pairs painting can produce, and the tile pairs that need a third brush.
- [Brush-Sample-Layouts.md](../research/Brush-Sample-Layouts.md): the smallest maps that show every tile pair of each brush, and how they were found.
- [ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md): ScmDraft 2's ISOM code compared with Chkdraft's. Chkdraft's is a port of it, and the tables are identical.
- [remove-hardcoding.md](../research/remove-hardcoding.md): which hardcoded terrain tables can be derived from the tileset files, including the full adjacency map (`terrainTypeMap`).

---

## 1. Overview

A StarCraft map stores terrain twice:

- **TILE / MTXM**: one 16-bit value per 32×32 map tile, `group_index * 16 + megatile_slot` (CV5 group and slot). This is what the game renders.
- **ISOM section**: a grid of *diamonds*. Each diamond is 128×64 px and covers four map tiles' worth of area in a diamond pattern. Each diamond holds an **ISOM value**. Map editors (StarEdit, SCMDraft, Chkdraft) let users paint ISOM diamonds, and then derive TILE/MTXM from the diamonds using data in the tileset's CV5.

The ISOM data model has five parts:

| Concept | Where it lives | What it is |
|---|---|---|
| **Terrain type** | CV5 word 0 (PyMS `type`) | Which terrain a CV5 group belongs to. Either a *brush* (Dirt, High Dirt, Water…) or a *transition* between two brushes (the `Dirt / High Dirt` cliff transition, the `Water / Dirt` shore…). |
| **Links** | CV5 words 2–5 (PyMS `edge_left/up/right/down`) | One value per link side. They let the editor find the CV5 group that fits a given combination of quadrants. |
| **Stack connectors** | CV5 words 7 and 9 (PyMS `piece_up/down`) | Stack top and stack bottom. Words 6 and 8 (`piece_left/right`), the left stack word and right stack word, are unused. They chain CV5 groups vertically into stacks, such as the face rows of a cliff transition. |
| **isomLinks table** | Derived at load time from CV5 plus hardcoded tables | One isomLinks row per ISOM value. Each isomLinks row says which terrain type it is and which two links each quadrant has. |
| **Terrain-type table** and **adjacency map** | Hardcoded in the editor; *not in any tileset file* | Per tileset kind: brush names, the ISOM value for each terrain type, LinkIds, and which terrain types may border which (the adjacency map). |

The game itself never reads the ISOM section; it only uses TILE/MTXM. ISOM is purely an editor construct. It is saved in the CHK so editors can keep editing the terrain isometrically.

---

## 2. The CHK `ISOM` section

### Size and indexing

- `isomWidth = tileWidth/2 + 1`, `isomHeight = tileHeight + 1`. The section is `isomWidth * isomHeight` *rects* (Chkdraft's `IsomRect`) of 8 bytes each (`mc/chk.h:1477-1479`, `mc/chk.h:2075-2076`).
- Index: `y * isomWidth + x`.
- Rect `(x, y)` covers the tile pair at map tiles `(2x, y)` and `(2x+1, y)`, a 64×32 px area.
- The extra last column and map row of rects never produce map tiles (`mc/scenario.cpp:457`).
- Chkdraft pads a short ISOM section with zeros on load and never rebuilds it.

### IsomRect

```cpp
// mc/chk.h:157-313
struct IsomRect {
    uint16_t left, top, right, bottom;
    enum EditorFlag { Modified = 0x0001, Visited = 0x8000, ClearAll = 0x7FFE };
};
```

Each of the four `uint16_t` rect sides is laid out as:

| Bits | Meaning |
|---|---|
| 0 | The Modified editor flag (`Modified`). Scratch state for painting; cleared before saving (`mc/scenario.cpp:4312`). |
| 1–3 | Quadrant flags (`EdgeFlags`): which quadrant of which diamond wrote this rect side, and which of that quadrant's two links it refers to (`mc/sc.h:3023-3037`). |
| 4–14 | The **ISOM value**, the index of an isomLinks row. |
| 15 | The Visited editor flag (`Visited`), only on the right rect side. Diamond `(x, y)` stores its Visited editor flag in `rect(x, y).right`, but that rect side belongs to the lower-right neighbouring diamond `(x+1, y+1)`, so rewriting that diamond clears the flag (§6). |

Quadrant flags values (`EdgeFlags`): `TopLeft_Right=0x0, TopLeft_Bottom=0x2, TopRight_Left=0x4, TopRight_Bottom=0x6, BottomRight_Left=0x8, BottomRight_Top=0xA, BottomLeft_Top=0xC, BottomLeft_Right=0xE`.

### Diamonds and rects

- A diamond `(x, y)` is only valid when `(x + y)` is even. Its centre is at pixel `(64x, 32y)` (`mc/chk.h:180-227`).
- It overlaps four rects, one per quadrant:

| Diamond quadrant | Rect | Rect sides it writes (`ProjectedQuadrant`, `mc/sc.h:3048-3055`) |
|---|---|---|
| NW quadrant (`TopLeft`) | `(x-1, y-1)` | right, bottom |
| NE quadrant (`TopRight`) | `(x, y-1)` | left, bottom |
| SE quadrant (`BottomRight`) | `(x, y)` | left, top |
| SW quadrant (`BottomLeft`) | `(x-1, y)` | top, right |

Each rect is therefore split by a slanted line between two diamonds:

```
 rect (x,y) with x+y even  "/"         rect (x,y) with x+y odd  "\"
 +---------------+                     +---------------+
 | left,top    / |                     | \    top,right|
 |           /   |                     |   \           |
 |         /     |                     |     \         |
 |   / right,bot |                     | left,bot  \   |
 +---------------+                     +---------------+
 left,top  = diamond (x,y)     SE quadrant   top,right = diamond (x+1,y) SW quadrant
 right,bot = diamond (x+1,y+1) NW quadrant   left,bot  = diamond (x,y+1) NE quadrant
```

- The four *rect sides* of a rect are its four outer borders. The slanted line splits the rect into two quadrants of two different diamonds, and each quadrant writes the two rect sides it touches. Those rect sides lie on arms of the cross through that diamond's centre, so the two rect sides that share a border line, one in each neighbouring rect, are written by the same diamond (two of its neighbouring quadrants). Their links do not always match across the border: on the corner tile pairs of a cliff transition the two quadrants use different hard links.
- To turn a rect's four rect sides into four **links**, look up `isomLinks[value >> 4]` and use the quadrant flags (`EdgeFlags`) to pick one of the eight links stored in that isomLinks row (`ShapeLinks::getEdgeLink`, `mc/sc.h:3102-3113`).
- Those four links are exactly what a CV5 group's four links must equal. This is the core idea of ISOM: **a CV5 group describes one rect (one tile pair) by the links of the two diamonds that meet in it.**
- A diamond's own ISOM value is read from `rect(x, y).left >> 4` (`getCentralIsomValue`, `mc/scenario.h:682`).

---

## 3. CV5 fields as ISOM uses them

Chkdraft's view of a CV5 group (`mc/sc.h:2953-2988`) next to PyMS's names (`pyms/FileFormats/Tileset/CV5.py:36-200`):

| Word | Chkdraft | PyMS (terrain / doodad property) | ISOM meaning |
|---|---|---|---|
| 0 | `terrainType` | `type` | Terrain type: index into the tileset's terrain-type table. 0 = not part of ISOM (not necessarily empty: CV5 group 1 is the creep group in every tileset, and some tilesets have direct tiles), 1 = doodad. |
| 1 | `flags` | `flags` | Group flags. Not used by ISOM. |
| 2–5 | `links.left/top/right/bottom` (`enum class Link`) | `basic_edge_left/up/right/down` | Links, see below. |
| 6 | `stackConnections.left` | `basic_piece_left` | Left stack word. **Unused** (always 0 in every vanilla tileset). |
| 7 | `stackConnections.top` | `basic_piece_up` | Stack top. 0 = nothing stacked above. Otherwise it must equal the stack bottom of the CV5 group above. |
| 8 | `stackConnections.right` | `basic_piece_right` | Right stack word. **Unused** (always 0 in every vanilla tileset). |
| 9 | `stackConnections.bottom` | `basic_piece_down` | Stack bottom: the stack connector to the CV5 group below (0 = none). |
| 10–25 | `megaTileIndex[16]` | `megatile_ids` | The 16 slots: common slots, a null tile gap, then rare slots. The null tile (megatile 0) is also a real, all-black megatile (see §3). |

### Links (`mc/sc.h:2892-2909`)

| Value | Name | Meaning |
|---|---|---|
| 0 | None | No link |
| 1–48 | soft links | Names the terrain on that link side. Soft links match each other regardless of exact value during shape detection, and can match across terrain types. |
| 49 | BL | bottom-left (hard) |
| 50 | TR | top-right (hard) |
| 51 | BR | bottom-right (hard) |
| 52 | TL | top-left (hard) |
| 53 | FR | far-right (hard) |
| 54 | FL | far-left (hard) |
| 55 | LH | left-hand (hard) |
| 56 | RH | right-hand (hard) |

What the mix of soft and hard links says about a CV5 group (`mc/sc.h:2935-2945`):
- **All soft links** (typically all four equal): a brush's tile pair. In vanilla Desert, Dirt (terrain type 2) uses link 1 on all link sides, Tar (terrain type 5) uses 5, Rocky Ground (terrain type 15) uses 11, and so on.
- **A mix of soft and hard links**: a *shape group*, which fills *shape quadrants* of a transition's shapes. The hard links say which part of the shape it is.
- **All hard links**: a *junction*. Excluded from shape detection, but still reachable through the link key (§5).

### Other CV5 conventions

**Tile pairs.** CV5 groups come in tile pairs:
- ISOM only reads the *left half*, the even CV5 group (`mc/sc.cpp:1812`, `1922`).
- The right half, CV5 group `g+1`, provides the right map tile of the rect (`mc/scenario.cpp:497-498`): left map tile = `16*g + sub`, right map tile = `16*(g+1) + sub`.
- In every vanilla tileset, the two halves of each tile pair have identical terrain type, links and stack connectors, and the same pattern of null tiles.
- Group flags are *not* guaranteed to match. Installation CV5 groups 240/241 differ only in group flags: `0x0281` on the left, `0x8281` (special placeable group flag) on the right. Group flags are per CV5 group, so an editor must keep them per half.

**Slots.**
- `IsomCache::getRandomSubtile` (`mc/chk.h:2107-2122`) counts the common slots up to the first null tile (`0`), then the rare slots after that gap.
- It picks a rare slot with a 1-in-20 chance, otherwise a common one.
- If there are no common slots at all, it falls back to slot 0.
- **The null tile is a real megatile.** Megatile 0 is all black, and a null tile in a slot both ends the common slots and is drawn if chosen. Space Platform's Space brush (CV5 group 2) has all 16 slots set to 0: that is how empty space is drawn. An editor must not treat the null tile as absent when it is the CV5 group's intended picture.
- Every stack row of a stack uses the same slot number (§6), so stacked CV5 groups should keep their slots in the same order. Badlands has 24 `Dirt / Grass` stack connector joins between a 3-slot and a 5-slot CV5 group. About 600 painting runs never produced a blank map tile from this, but it is worth a warning in a slot editor.

**Group cap.**
- `generateIsomLinks` only considers the first 1024 CV5 groups (`Cv5Dat::MaxTileGroups`, `mc/sc.h:4020`).
- In every vanilla tileset, terrain CV5 groups (all but doodads) sit below 1024 and doodads start at exactly CV5 group 1024.
- PyMS allows up to 4096 CV5 groups (`CV5.MAX_ID = 4095`).

**Encoding limits.** Links and terrain types are packed into **6-bit** link key fields (§5), so values must be ≤ 63 for lookups to work.

---

## 4. Hardcoded tables (not stored in the tileset)

### TerrainTypeInfo (`mc/sc.h:3348-3355`)

```cpp
struct TerrainTypeInfo {
    uint16_t index;          // == CV5 terrainType
    uint16_t isomValue;      // value written to ISOM, and the isomLinks row it indexes
    int16_t  brushSortOrder; // >= 0 means user-visible brush
    LinkId   linkId;         // cross-type matching id for solid brushes
    std::string_view name;
};
```

Each tileset kind has a terrain-type table, an array indexed by terrain type (`mc/sc.h:3357-3840`). With `N` entries:
- **Terrain types `1..N/2` are brushes.** Each has a name, its own single ISOM value, a brush sort order and a `LinkId`.
- **Terrain types `> N/2` are transitions.** Their `isomValue` is the *first of 14 consecutive isomLinks rows*, one per shape.
- Entry 0's `isomValue` is where a search that starts at terrain type 0 begins. That search runs to the end of the table (§6). Terrain type `N/2+1` has `isomValue = 0`.

| Tileset | N | Brushes (terrain type → ISOM value) | Transitions (terrain type → first ISOM value) |
|---|---|---|---|
| Badlands (`sc.h:3359`) | 36 | Dirt 2→1, High Dirt 3→2, Mud 4→9, Water 5→3, Grass 6→4, High Grass 7→7, Asphalt 14→5, Rocky Ground 15→6, Structure 18→8 | 20→41, 21→69, 22→111, 27→83, 28→55, 31→97, 34→13, 35→27 |
| Space Platform (`sc.h:3420`) | 22 | Space 2→1, Platform 3→2, Plating 4→11, High Platform 5→4, High Plating 6→12, Solar Array 7→8, Low Platform 8→9, Rusty Pit 9→10, Elevated Catwalk 10→13, Dark Platform 11→14 | 13→136, 14→94, 15→108, 16→52, 17→66, 18→80, 19→122, 20→24, 21→38 |
| Installation (`sc.h:3486`) | 16 | Substructure 2→1, Floor 3→2, Substructure Plating 4→4, Plating 5→5, Roof 6→3, Bottomless Pit 7→7, Substructure Panels 8→6 | 10→50, 11→64, 12→22, 13→36, 14→78, 15→92 |
| Ashworld (`sc.h:3537`) | 18 | Dirt 2→2, Lava 3→3, High Dirt 4→5, High Lava 5→6, Shale 6→4, High Shale 7→7, Magma 8→1, Broken Rock 9→8 | 11→55, 12→69, 13→83, 14→97, 15→111, 16→41, 17→27 |
| Jungle (`sc.h:3593`) | 36 | Dirt 2→1, High Dirt 3→2, Mud 4→13, Water 5→3, Jungle 8→4, Raised Jungle 9→5, High Jungle 10→9, Ruins 11→7, High Ruins 12→10, High Raised Jungle 13→11, Rocky Ground 15→6, Temple 16→8, High Temple 17→12 | 22→171, 23→45, 24→115, 25→87, 26→129, 28→59, 29→73, 30→143, 32→101, 33→157, 34→17, 35→31 |
| Desert / Ice / Twilight (`sc.h:3674/3728/3782`) | 36 | Same indices and values as Jungle, with different names. Desert: Dirt, High Dirt, Dried Mud, Tar, Sand Dunes, Sandy Sunken Pit, High Sand Dunes, Crags, High Crags, High Sandy Sunken Pit, Rocky Ground, Compound, High Compound. | Same as Jungle |

- Default brushes: Badlands Dirt, Space Platform Platform, Installation Floor, Ashworld Dirt, Jungle Jungle, Desert Sand Dunes, Ice Snow, Twilight Dirt (`mc/sc.h:3836-3839`).
- Desert, Ice and Twilight carry `// TODO: Copy jungle & update names?` and reuse Jungle's adjacency map.
- The vanilla CV5 files confirm the layout. In all 8 tilesets, each brush has exactly one tile pair, with four equal soft links. In the Jungle family (Jungle, Desert, Ice, Twilight), the transitions (terrain types 22–35) have between 28 and 88 CV5 groups each.

### Terrain-type adjacency map

This is the compressed `terrainTypeMap`, e.g. Badlands at `mc/sc.h:3398-3417`.
- Format: one list per terrain type, `type, neighbour, neighbour, …, 0`, ending with an extra `0`.
- Example: `5, 35, 0` means Water (terrain type 5) is only adjacent to terrain type 35, a transition. `35, 5, 2, 20, …, 0` means terrain type 35 touches Water, Dirt and other Dirt-based transitions.
- Reading these lists, Badlands' transitions *appear* to be: terrain type 34 = `Dirt / High Dirt`, 35 = `Water / Dirt`, 20 = `Dirt / Grass`, 27 = `Dirt / Asphalt`, 28 = `Dirt / Rocky Ground`, 21 = `High Dirt / High Grass`, 31 = `Asphalt / Structure`, 22 = `Dirt / Mud`. These names are inferred; they do not appear in the code.
- At load, `populateTerrainTypeMap` (`mc/sc.cpp:1762-1804`) expands this into the N×N first-step table by breadth-first search. `map[from*N + to]` is the **first step** on the shortest path from terrain type `from` to `to`. The propagation search uses this table (§6).

### LinkId (`mc/sc.h:2912-2925`)

A LinkId is a single number per diamond quadrant, used when comparing a diamond with its neighbours:
- `1..254` can match quadrants of other terrain types. Brushes take theirs from `TerrainTypeInfo.linkId`.
- `TRBL_NW=255`, `TRBL_SE=256`, `TLBR_NE=257`, `TLBR_SW=258` only match within the *same* terrain type. They join a transition's shapes to each other.

CV5 *links* and *LinkIds* are different numbering spaces. For example, Desert Dried Mud has brush link 15 but LinkId 4.

### The 14 shape templates (`mc/sc.h:3161-3285`)

Every transition has exactly 14 shapes, in this order:

| # | Shape | # | Shape |
|---|---|---|---|
| 0 | EdgeNorthWest | 7 | JutOutWest |
| 1 | EdgeNorthEast | 8 | JutInEast |
| 2 | EdgeSouthEast | 9 | JutInWest |
| 3 | EdgeSouthWest | 10 | JutInNorth |
| 4 | JutOutNorth | 11 | JutInSouth |
| 5 | JutOutEast | 12 | Horizontal |
| 6 | JutOutSouth | 13 | Vertical |

**What a shape template specifies.** For each of its four shape quadrants, a shape template gives:
- the hard links expected on each link side (unset link sides must be soft),
- an optional hardcoded LinkId (255–258),
- `isStackTop`, which means only CV5 groups with stack top 0 (`stack.top == 0`) may fill this shape quadrant.

For example, EdgeNorthWest:

```cpp
.setTopRight   ({right=BR, bottom=BR, linkId=TRBL_NW, isStackTop})
.setBottomRight({left=BR,  top=BR})
.setBottomLeft ({right=BR, bottom=FR, linkId=TRBL_NW, isStackTop})
// TopLeft unset: an outside quadrant, filled from neighbours later
```

**Matching rule** (`ShapeQuadrant::matches`, `mc/sc.h:3125-3133`):
- On every link side, the CV5 group's link equals the shape template's link, **or** both are soft (≤ 48).
- In addition, `noStackAbove || !isStackTop` must hold.

**Customising.** These shape templates, the terrain-type tables (`TerrainTypeInfo`) and the adjacency maps are what make vanilla tilesets paint correctly. A custom tileset must either reuse the same terrain-type numbering and shapes, or the editor's tables must change. No tileset file can express new brushes. Most of these tables can be derived from the CV5 instead; [remove-hardcoding.md](../research/remove-hardcoding.md) shows how and what has to stay.

ScmDraft is stricter. It hardcodes the whole isomLinks table, which matches the table built from the vanilla CV5s, and reads the CV5 only to look up CV5 groups. A custom CV5 that changes links, terrain types or shapes paints in Chkdraft but not in ScmDraft. To work in both editors, the table built from the CV5 must equal the vanilla one ([ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md) §3).

---

## 5. Tables derived from CV5 at load (`Tiles::loadIsom`, `mc/sc.cpp:1916-1952`)

### 1. Link key

Every left half gets a group-side link key, and the link key maps to a list of CV5 group indices:

```cpp
hash = (((left << 6 | top) << 6 | right) << 6 | bottom) << 6;
if (left >= 48 || top >= 48 || right >= 48 || bottom >= 48)
    hash |= terrainType;
```

- The list exists because stack variants share a link key.
- `IsomRect::getHash` (`mc/chk.h:259-277`) builds the rect-side link key the same way from a rect's four links. It ORs in the terrain type of the last rect side whose link is hard.
- Note the slight mismatch: the group-side link key uses `>= 48` and the rect-side link key uses `> 48`. A CV5 group whose only "high" link is soft link 48 gets the terrain type mixed into its link key, but a rect with those links does not, so that CV5 group can never be found.
- **`> 48` is the correct threshold.** The vanilla data puts the hard links at exactly 49–56 (one value per hard link, used by every tileset), soft links never go above 37, and Chkdraft's own `SoftLinks = 48` marks 48 as the last soft value. So the group-side link key's `>= 48` is the off-by-one, and the fix belongs there (`left > 48 || …`). ScmDraft's rect-side `MakeHash` has the same off-by-one (`< 0x30` → skip, i.e. `>= 48`), and the Chkdraft author also considers it an off-by-one carried over from StarEdit or ScmDraft. No vanilla group uses link 48, so the two thresholds give identical link keys on vanilla data, and a port should use `> 48` for both link keys ([ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md) §4).

### 2. `generateIsomLinks` (`mc/sc.cpp:1806-1914`)

This builds the **isomLinks table**. Each isomLinks row is a `ShapeLinks` (`mc/sc.h:3060-3114`): a terrain type plus, per quadrant, two links and a LinkId.

**Brushes.**
- Pad the table with pad isomLinks rows up to the brush's `isomValue`.
- Take the *first* CV5 group of that terrain type and write one solid isomLinks row. Every quadrant gets that CV5 group's links (NW quadrant {right, bottom}, NE quadrant {left, bottom}, SE quadrant {left, top}, SW quadrant {top, right}) and the brush's LinkId.

**Transitions.** For each one, append 14 shape isomLinks rows with the transition's terrain type. Then, for every shape group of that terrain type, test each shape quadrant:
- On a match, copy the CV5 group's two relevant links into that isomLinks row's quadrant.
- Record the CV5 group index (`ShapeTileGroup`). If several CV5 groups match, the last one wins.

**Post-passes** (`mc/sc.cpp:4369-4504`):

| Pass | What it does |
|---|---|
| `populateJutInEastWest` | If no CV5 group fills the JutInEast/JutInWest shape quadrants that use RH and LH links, they become borrowed quadrants and take links from EdgeNE/EdgeSE and EdgeNW/EdgeSW. FlatNoFlanks transitions such as `Dirt / Rocky Ground` rely on this. |
| `populateEmptyQuadrantLinks` | Fill outside quadrants, which a shape leaves unset (e.g. in Edge and JutOut shapes), from adjacent links. |
| `populateHardcodedLinkIds` | Copy the shape template LinkIds that are ≥ 255. |
| `populateLinkIdsToSolidBrushes` | Find the **outer brush**, whose brush link equals the left link of the EdgeNW NE shape quadrant, and the **inner brush**, whose brush link equals the right link of the EdgeNW SE shape quadrant. Write their LinkIds into the shape quadrants that lie wholly in the outer or the inner brush. **This is how a transition learns which two brushes it joins. It is inferred entirely from the CV5 links.** |

### 3. Brush list

Brushes are the terrain-type table entries with `brushSortOrder >= 0`, sorted by it.

### Crash risks in Chkdraft

Chkdraft assumes vanilla-shaped data:
- `terrainTypeTileGroups[brush][0]` is read without checking that the brush has any CV5 groups.
- `shapeTileGroups[...]` may still be `0xFFFF` for an unfilled quadrant, and is then used as a CV5 index.

A PyMS port should report both cases instead of crashing. They are also the most likely mistakes in a custom tileset (see §9d).

---

## 6. Algorithms

### Painting a brush (`Scenario::placeIsomTerrain`, `mc/scenario.cpp:4231-4270`)

1. Reject the paint if the brush's ISOM value is 0 or out of range, the diamond is invalid, or the isomLinks row's terrain type is 0.
2. For each diamond in the brush footprint (`x+ox-oy, y+ox+oy`, a rotated square), call `setDiamondIsomValues`. This writes `(value << 4) | edgeFlags` into the two rect sides of each of the four rects and sets the Modified editor flag (`mc/scenario.cpp:7902-7920`).
3. Queue the neighbouring diamonds of the footprint's outermost diamonds that need an update: in bounds, not Modified, ISOM value ≠ 0.
4. Run `radiallyUpdateTerrain`.

The Chkdraft UI always paints with brush size 1 (`Chkdraft/src/chkdraft/mapping/clipboard.cpp:175`).

### Propagation (`mc/scenario.cpp:7923-8026`)

`radiallyUpdateTerrain` is a breadth-first search. For each queued, unvisited diamond:
- set its Visited editor flag,
- compute `findBestMatchIsomValue`,
- if that returns a new ISOM value, write it and queue its eligible neighbouring diamonds. A best match of isomLinks row 0 means "no match": nothing is written, but the neighbouring diamonds are still queued.

**Revisits.** The Visited editor flag is not permanent. A diamond's Visited editor flag is bit 15 of `rect(x, y).right`, which belongs to the lower-right neighbouring diamond's NW quadrant. Writing an ISOM value replaces the whole rect side word, so rewriting `(x+1, y+1)` clears the flag on `(x, y)`, and `(x, y)` is processed again if it is queued again. In the JS port this happens in about 20–28% of random paints. A port must keep this behaviour to match Chkdraft and ScmDraft ([ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md) §5).

**`loadNeighborInfo`**
- For each neighbouring diamond (UL, UR, LR, LL), record its ISOM value, its Modified editor flag, and the LinkId of its *opposite* quadrant.
- Track `maxModifiedOfFour`, the highest terrain type among modified neighbouring diamonds.

**`countNeighborMatches(row)`**
- For each quadrant, the neighbouring diamond's LinkId must equal the isomLinks row's LinkId. LinkIds ≥ 255 additionally require the same terrain type.
- A mismatch with an already-Modified neighbouring diamond disqualifies the isomLinks row (score 0). Otherwise the score counts the matches.

**`findBestMatchIsomValue`** scans for the highest score. Strict `>` means the earliest isomLinks row wins ties. It runs three propagation scans:
1. Starting at the first-step table entry `terrainTypeMap[maxModifiedOfFour][prevType]`, the first step from the painted terrain type toward the old terrain type.
2. Starting at `maxModifiedOfFour`.
3. Starting at terrain type `N/2+1`, which effectively scans isomLinks row 0 and every solid isomLinks row.

**Scan range.** Each propagation scan normally stops at the first isomLinks row of a different terrain type. There are two exceptions:
- The third propagation scan also continues through lower terrain types.
- A propagation scan that starts at terrain type 0 runs from `types[0].isomValue` to the end of the table. This happens in the first propagation scan when `terrainTypeMap[maxModified][prevType]` is 0 (e.g. the previous ISOM value is a pad isomLinks row), and in the second propagation scan when no modified neighbouring diamond has a nonzero terrain type.

**Result.** If the best isomLinks row equals the current ISOM value, propagation stops at this diamond.

### Tile conversion (`updateTileFromIsom`, `mc/scenario.cpp:454-560`)

This runs for every changed rect whose left or right rect side has the Modified editor flag (`updateTilesFromIsom`, `mc/scenario.cpp:4301-4317`).

1. Build the rect-side link key from the rect's four links with `IsomRect::getHash`, then look the link key up in `hashToTileGroup`.
2. If there is no match (a hole), write map tile 0 for both map tiles.
3. Of the candidates, take the first, or the stack variant whose stack top equals the stack bottom of the CV5 group in the map row above.
4. Pick a slot (from the common slots or the rare slots, see §3). Write `16*g+sub` and `16*(g+1)+sub`.
5. Walk *up* while each CV5 group's stack top equals the stack bottom of the CV5 group above it, then re-apply the same slot at the stack's top.
6. Walk *down*. Where the stack breaks, recompute that rect's link key and choose the stack variant whose stack top matches. The whole stack (e.g. the face rows of a cliff) uses one consistent slot.

### Other operations

- **New map** (`mc/scenario.cpp:591-613`): every rect side becomes `(brushValue << 4) | Modified`, then tile conversion runs on every rect. The quadrant flags are 0 on all four rect sides, so the raw words differ from what painting writes, although the links resolve the same way for a brush.
- **Resize** (`mc/scenario.cpp:4272-4506`, `chkdraft/ui/main_windows/gui_map.cpp:309-366`):
  - fill with a brush,
  - copy the old rect grid at an offset,
  - extend diamonds that straddle the border,
  - optionally run propagation along the border (Chkdraft's UI always passes `fixBorders = false`),
  - regenerate map tiles. A typo in Chkdraft's final marking loop regenerates the whole map, but `GuiMap::setDimensions` then copies the old map tiles back over the kept area. ScmDraft only regenerates the new area and the border.
- **No inverse.** Nothing rebuilds the ISOM section from TILE/MTXM. Maps whose ISOM section is absent or garbage can't be edited isometrically in Chkdraft.

---

## 7. Chkdraft's ISOM UI (for reference)

- **Terrain palette.** A tree of brushes (`Chkdraft/src/chkdraft/ui/chkd_controls/isom_tree.cpp:15-25`), with the "Isometrical" terrain mode (`chkdraft/ui/main_windows/main_toolbar.cpp:94`).
- **Painting.** Click or drag to paint diamonds at brush size 1, with a red diamond outline as the cursor preview.
- **Brush pickers.** The New Map, Dimensions and Map Properties dialogs have brush pickers built from `tileset.brushes`.
- **Debug overlay.** "Display ISOM values" (`ID_TERRAIN_DISPLAYISOMVALUES`) draws each rect's four ISOM values (`(v & 0x7FF0) >> 4`) and the slanted lines that split the rects (`chkdraft/mapping/sc_gdi_graphics.cpp:652-700`).

Chkdraft has no ISOM editor for tilesets. It only consumes the data.

---

## 8. Current state in PyMS

- **No ISOM code anywhere.** There is no `CHKSectionISOM` in `pyms/FileFormats/CHK/Sections/`; there are TILE, MTXM, DD2 and others.
- **CV5 model.** `CV5Group` keeps the ISOM words as dual-purpose private fields: `_edge_left_or_overlay_id` … `_piece_down_or_unknown8` (`pyms/FileFormats/Tileset/CV5.py:39-46`). The public names are `basic_edge_*` / `basic_piece_*` (`CV5.py:89-143`).
  - "edge" is really **links**.
  - "piece" is really the **stack connectors**, plus the unused left stack word and right stack word.
- **Text format.** `Serialize.py` exports them as `edge` / `piece` with `left/up/right/down` sub-keys (`pyms/FileFormats/Tileset/Serialize.py:141-152`). Copy-settings config has `edge_types` / `piece_types` (`pyms/PyTILE/Config.py:103-104`).
- **PyTILE UI.**
  - "Edge Types*" and "Piece Types*" are raw integer entries (`pyms/PyTILE/PyTILE.py:346-359`), with the tooltip "Unsure if StarEdit actually uses these".
  - The tooltip of the **Right** Edge Types entry is a copy-paste error: it says "to the left".
  - The Piece Types description ("0 can match any…") does not match what Chkdraft does with these words.
- **Help docs.** `Help/Programs/PyTILE/Tile_Groups.md` (Edge Types / Piece Types) and `Help/Files/Tilesets/CV5.md` both describe these fields as uncertain.
- **Terrain type.** The Type entry's tooltip says "0 for unused/unplaceable, 1 for doodads, 2+ for basic terrain and edges". Terrain type 0 is really "not part of ISOM": CV5 group 1 is the creep group, and some tilesets have direct tiles. The tooltip also gives no names.
- **Tileset identity.** `Tileset.cv5_path` is known, but nothing records a tileset's *tileset kind*. ISOM needs that to choose a terrain-type table and adjacency map.

---

## 9. Recommendations: an ISOM editor for PyTILE

The aim is to turn the eight "unknown" words into named, validated, visual data. Raw values stay reachable, so unusual or modded tilesets lose nothing. The work is split into independent phases, each useful on its own.

### 9a. FileFormats layer (no UI)

**1. CV5 naming.**
- In `CV5Group`, add properties named for what the fields mean: `isom_link_left/top/right/bottom` and `stack_top` / `stack_bottom` (also keep the left stack word and right stack word as `stack_left` / `stack_right` for raw access).
- Decide whether to rename the existing `basic_edge_*` / `basic_piece_*` or replace them. Don't add parallel aliases (see the *no superfluous abstractions* rule).
- Keep the `Serialize` keys backward compatible on import: still accept `edge` / `piece` even if new exports use `links` / `stack`.

**2. New module `pyms/FileFormats/Tileset/ISOM.py`.** It must not import UIKit. It holds:
- `ISOMLink` (0, soft 1–48, BL…RH) and `ISOMLinkId` (255–258) enums.
- `TerrainTypeInfo` and the **8 terrain-type tables**: names, ISOM values, brush sort orders, LinkIds and compressed adjacency maps, copied from `mc/sc.h:3357-3840`. Write the tables out explicitly per tileset, following *explicit per-kind over generic*.
- The 14 shape templates (`mc/sc.h:3204-3285`).
- An `ISOMTables` class, loaded from a `CV5` plus a tileset kind. It ports `loadIsom` / `generateIsomLinks` and the post-passes, and exposes:
  - the isomLinks rows,
  - the link key → CV5 groups map,
  - for each transition, the CV5 group assigned to each shape quadrant `(shape, quadrant)`,
  - the inferred outer and inner brush,
  - a list of **issues** instead of crashes (see 9d).
- Keep it read-only: it analyses the CV5 and never mutates it.

**3. Tileset kind.**
- Infer it from the CV5 filename: `badlands`, `platform`, `install`, `ashworld`, `jungle`, `desert`, `ice`, `twilight`, plus `-nc` twins.
- Fall back to a per-file user choice, persisted in PyTILE's config and offered as a dropdown in the ISOM UI.

**4. Later: `CHKSectionISOM`.** Combine it with a port of painting, propagation and tile conversion (`updateTileFromIsom`). This enables a sandbox (9e), and later ISOM editing or validation in PyMS map tools.

### 9b. Replace the "Edge Types" / "Piece Types" panels in the group editor

In `PyTILE.py`, replace the two panels with an **ISOM** panel (or two clearly named ones). It contains:

| Control | Details |
|---|---|
| **Terrain Type** | `UI.EntryDropDown` (dropdown plus raw entry). Entries: `0 – Not ISOM` (the creep group or direct tiles), `1 – Doodad`, then brush names, then `34 – Dirt / High Dirt`. The transition labels come from the inferred outer and inner brushes. |
| **Links** Left / Top / Right / Bottom | `EntryDropDown`s offering `None (0)`, `Soft n`, `BL (49)` … `RH (56)`, with tooltips explaining soft vs hard links. Keep raw entry for out-of-range values. |
| **Stack connectors** Top / Bottom | Entries plus read-only text such as "Stacks under: CV5 groups 38, 40" / "Stacks over: …", computed from CV5 groups whose stack bottom / stack top match. |
| Left stack word, right stack word | Shown as "Unused (raw)". Could live in a collapsed Advanced section. |
| **Tile pair** | A label such as "Left half; right half is CV5 group N+1" or "Right half; ISOM reads CV5 group N's settings". Warn if the two halves differ, and add an **Apply to tile pair** button. In vanilla, the two halves of a tile pair always share terrain type, links and stack connectors (group flags can differ), so editing only one half is a common mistake. |
| **ISOM use** | Read-only, from `ISOMTables`. Examples: "Brush: Dirt (ISOM value 1)", "Terrain type 34 · EdgeNW NE shape quadrant", "Not placed by ISOM (link key unreachable)". |

Other changes in the same pass:
- Update the Copy Group Settings categories and their config names.
- Fix the Right-tooltip typo.
- Rewrite `Help/Programs/PyTILE/Tile_Groups.md` and `Help/Files/Tilesets/CV5.md` from §3 of this report.

### 9c. ISOM Browser dialog (new `pyms/PyTILE/ISOMBrowser.py`)

Model it on `Placeability.py`, which already shows grids of `megatile_to_photo` images, each labelled with its CV5 group id, and double-click-to-pick through `TilePalette`.

**Layout.**
- **Left:** a list of terrain types for the tileset kind: brushes first in brush sort order, then transitions. Each list entry has an issue badge.
- **Right, for a brush:** its tile pair (the first CV5 group of that terrain type), its ISOM value, its LinkId, and the transitions it borders. Those come from the adjacency map and the outer and inner brush inference.
- **Right, for a transition:** a grid of the **14 shapes**. Each shape is drawn as a 2×2 square of tile pairs, one per shape quadrant, with the diamond outline overlaid.
  - Filled quadrants show the matched CV5 group's tile pair in its first slot, and its CV5 group number.
  - Shape quadrants with no CV5 group are highlighted: red for an unfilled quadrant (the shape requires it), grey for one a post-pass fills (an outside quadrant or borrowed quadrant).
  - Shape quadrants matched by several CV5 groups are marked as ambiguous.

**Behaviour.**
- Double-clicking a shape quadrant selects that CV5 group in the main window. Shift+double-click could open a `TilePalette` to pick a CV5 group, and then copy the shape template's hard links onto it.
- Add a **Stacks** view: stacks of CV5 groups joined by stack connectors, drawn vertically, so the face rows of cliffs can be checked by eye.
- Open it from a new **ISOM** menu next to Group / MegaTile (`PyTILE.py:182-303`), with a toolbar button.
- Store window geometry in `PyTILEConfig` like the other dialogs.

### 9d. Validation report

Run `ISOMTables` and list issues in a `UI.ReportList`. Double-clicking an issue selects the offending CV5 group. Checks worth implementing (all come from §3–§6):

| Area | Checks |
|---|---|
| Brushes and tile pairs | A brush with no CV5 groups (Chkdraft would index an empty list). A tile pair whose halves differ in terrain type, links, stack connectors or null-tile pattern. Differing group flags are informational only: vanilla Installation has one such tile pair. |
| Out-of-range values | A CV5 group whose terrain type is not in the terrain-type table, or whose table entry has ISOM value 0. Links or terrain types > 63, which break the 6-bit link key. A soft link of exactly 48 on a CV5 group with no hard links (unreachable in Chkdraft because of its `>=48` / `>48` link key mismatch, and treated as hard by ScmDraft). |
| Transition shapes | A transition with unfilled quadrants, especially in EdgeNW/NE/SE/SW, which the post-passes index unchecked. Several CV5 groups matching one shape quadrant (last wins). Outer or inner brush not detected, so propagation never joins the transition to its brushes. |
| Link keys | CV5 groups that share a link key and a stack top (only the first is reachable). CV5 groups whose four links never occur in a valid rect, i.e. no two adjacent diamonds' isomLinks rows produce them, so ISOM can never place them. This is informational: they may still be placed by hand or as "rect" terrain. |
| Stacks | A stack bottom with no CV5 group whose stack top matches. A non-zero stack top with no CV5 group above whose stack bottom matches it. |
| Slots | Rare slots with no common slots (slot 0 holds the null tile). Stacked CV5 groups whose slot counts differ, which can let the stack walk use a slot the other CV5 group doesn't have. Don't flag a CV5 group of all null tiles as empty: it may intentionally draw the null tile, like the Space brush. |

### 9e. ISOM sandbox (stretch goal)

A small scratch map inside PyTILE, about 16×16 map tiles. The user picks brushes from the tileset's brush list and paints diamonds. The ported painting, propagation and tile conversion then render the result live from the tileset's own megatiles.

- This is the only true end-to-end test that a tileset's ISOM data behaves in a map editor.
- It also makes link and stack connector edits immediately visible.
- An optional overlay mirrors Chkdraft's "Display ISOM values" debug view.

### 9f. Open questions

- **Editable terrain-type tables?** Mods with new terrain types would need custom terrain-type tables. StarEdit and Chkdraft hardcode them, so a custom table (e.g. a sidecar file per tileset) would only help editors that read it. Recommendation: hardcode the vanilla tables first, and design `ISOMTables` to accept a table object so this can be added later.
- **StarEdit parity.** Chkdraft is the reference used here. Whether its output is byte-identical to StarEdit's was not verified. ScmDraft parity is mostly settled: Chkdraft's ISOM code is a port of ScmDraft's, and the isomLinks tables are identical ([ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md)).

### Testing

**Unit tests** in `pyms/Tests/Tileset/test_isom.py`:
- Run `ISOMTables` over the vanilla CV5s in the folder of tileset files extracted from the game MPQs (`TILESET_DIR`).
- Assert that every brush and transition resolves with no issues.
- Check known assignments, e.g. that the isomLinks row count and specific shape quadrant → CV5 group entries match values dumped once from Chkdraft.

**Sandbox tests** (if the sandbox is built): paint a fixed brush sequence on a small map with a seeded RNG, and compare TILE output with a Chkdraft-generated fixture.

**UITests** in `pyms/UITests/PyTILE/`:
- Open the ISOM Browser and select a transition.
- Double-click a shape quadrant and check that the main window selection follows.
- Check that the group editor's dropdowns round-trip raw values.

### Suggested order

1. **9a**: `ISOM.py` with the tables and analysis, plus tests. Risk-free, and it is the source for everything else.
2. **9b**: named fields in the group editor, plus the Help rewrite. This gives the biggest usability gain for the smallest UI change.
3. **9d**: the validation report.
4. **9c**: the browser.
5. **9e**: the sandbox.

---

## Appendix: audit of the vanilla tilesets

Moved to [Vanilla-Tileset-Audit.md](../research/Vanilla-Tileset-Audit.md).

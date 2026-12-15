# Possible changes to the Tileset FileFormat

This document collects what the ISOM research found about PyMS's tileset file format (`pyms/FileFormats/Tileset/`), and proposes changes to it. It expands [ISOM.md §9a](../docs/ISOM.md#9a-fileformats-layer-no-ui) with everything learned since then: the audit of all vanilla tilesets, the JavaScript ISOM port behind the prototypes, the brush sample coverage experiments and the brush template layouts.

The UI side (PyTILE, or a new editor) is in [PyTILE-Redesign.md](PyTILE-Redesign.md). How ISOM works is explained in [ISOM.md](../docs/ISOM.md) and [ISOM.html](../src/explainers/ISOM.html).

Paths: `pyms/` is `PyMS/PyMS/`, `mc/` is `Chkdraft/src/mapping_core/`, and `BWTilesets/` is this repository.

---

## 1. Where the format is today

| File | Class | Notes |
|---|---|---|
| `CV5.py` | `CV5`, `CV5Group` | 26 words per CV5 group. Words 2–9 are stored in dual-purpose private fields (`_edge_left_or_overlay_id` … `_piece_down_or_unknown8`) and exposed twice: as `basic_edge_*` / `basic_piece_*` (the links and stack connectors) for terrain and as `doodad_*` for doodads. `CV5.MAX_ID = 4095`. |
| `VF4.py` | `VF4`, `VF4Megatile` | The minitile flags of each megatile. |
| `VX4.py` | `VX4`, `VX4Megatile`, `VX4Minitile` | Megatile → 16 minitile references, with the expanded (`.vx4ex`) form. Has a megatile hash lookup for de-duplication. |
| `VR4.py` | `VR4` | Minitile images, with image hash lookups (plain and flipped). |
| `DDDataBIN.py` | `DDDataBIN` | 512 doodads × 256 placeability words, fixed 262,144 bytes. |
| `Tileset.py` | `Tileset` | Bundles the five files plus the `.wpe` palette. Graphics import/export (BMP sheets) and group/megatile settings import/export (Serialize text). |
| `Serialize.py` | `TileGroupDef`, `DoodadGroupDef`, `MegatileDef` | Text format. Terrain links and stack connectors are written as `edge` / `piece` with `left/up/right/down` sub-keys. |

What is missing or misleading, from the ISOM point of view:

- **No ISOM code at all.** No terrain-type tables, no shape templates, no analysis, no painting, and no `CHKSectionISOM` in `pyms/FileFormats/CHK/Sections/`.
- **Misleading names.** `edge` is really the **links**; `piece` is really the **stack connectors**, of which only up/down (stack top/stack bottom) are used. See [ISOM.md §3](../docs/ISOM.md#3-cv5-fields-as-isom-uses-them).
- **No tileset kind.** Nothing records which of the 8 tileset kinds a file set is, but ISOM needs it to choose the hardcoded terrain-type table.
- **File-shaped model.** The classes mirror the files one-to-one. Concepts users actually work with (a *tile pair*, a whole *doodad*, a *brush*, a *transition*) only exist implicitly.
- **A UI dependency in FileFormats.** `Tileset.py` imports `PIL.ImageTk` for `megatile_to_photo` / `minitile_to_photo`. These are Tk helpers, not file-format code.

---

## 2. Facts the format has to respect

All of these were checked on the 8 vanilla tilesets and their `-nc` twins (14 CV5 files). Details are in [Vanilla-Tileset-Audit.md](../research/Vanilla-Tileset-Audit.md).

- **Terrain works in tile pairs.** ISOM reads only the left half (the even CV5 group); the right half (the odd CV5 group) covers the other map tile of the same rect and always uses the same slot number. Terrain type, links, stack connectors and null tile pattern are identical within every vanilla tile pair. **Group flags can differ** (Installation CV5 groups 240/241), so group flags must stay per half.
- **Group numbers are stable identifiers.** Maps store `16 × CV5 group + slot`, and doodad ids. Nothing may renumber groups implicitly.
- **Terrain below 1024, doodads from 1024.** True in every vanilla tileset. Chkdraft only reads the first 1024 groups for ISOM, while PyMS allows 4096.
- **Terrain type 0 means "not part of ISOM", not "unused".** CV5 group 1 is the creep group in every tileset, and Badlands, Ashworld and Installation have 24, 54 and 32 direct tiles (terrain type 0 groups with real art).
- **Megatile 0, the null tile, is a real megatile.** It is all black, and Space Platform's Space brush uses nothing else. A null tile in a slot also ends the common slots.
- **The terrain-type tables are not in the files.** Brush names, ISOM values, LinkIds and the adjacency map are hardcoded per tileset kind in every map editor. Desert, Ice and Twilight share Jungle's numbering. A tileset only gets ISOM painting by being laid out like one of the 8 vanilla tileset kinds.
- **Links and terrain types must stay ≤ 63** (6-bit link key fields), and soft link 48 should be avoided. Hard links are 49–56, so the correct threshold is `> 48`, but Chkdraft's group-side link key uses `>=48` (its rect-side link key correctly uses `>48`), and ScmDraft's rect-side link key uses `>=48`. A group with link 48 is unreachable in Chkdraft and treated as hard in ScmDraft. PyMS should use `> 48` for both keys; soft links 38–47 are unused by vanilla and behave the same in every editor ([ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md) §4).
- **ScmDraft ignores CV5 link edits.** ScmDraft hardcodes the isomLinks tables, which equal the tables built from the vanilla CV5s. A custom CV5 that changes links, terrain types or transition shapes still paints in Chkdraft, but not in ScmDraft. To work in both, the table built from the CV5 must equal the vanilla one ([ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md) §3).
- **The left stack word and right stack word (CV5 words 6 and 8) are always 0**; stack top and stack bottom only use 0–3 in vanilla, and every shared link key is told apart by stack top.
- **`-nc` twins share all CV5 settings** with their regular file. Only megatile references, VX4/VR4 graphics and palette entries ~1–22 (the colour-cycling range) differ.
- **Every vanilla tile pair is a reachable pair.** Random painting reached all of them, though some needed ~9,000 strokes, so no vanilla tile pair is dead data.

---

## 3. Proposed changes

The changes are ordered so each step is useful on its own. Steps 1–3 are small and safe; 4–6 are the larger redesign.

### 3.1 Name the CV5 fields for what they are

- In `CV5Group`, replace the `basic_edge_*` / `basic_piece_*` properties with names that say what they mean, for example `link_left/top/right/bottom` and `stack_top` / `stack_bottom`, plus raw access to the unused `stack_left` / `stack_right`. Replace rather than alias (no parallel names).
- Keep the doodad properties (`doodad_overlay_id`, `doodad_width` …) as they are.
- `Serialize`: export as `links` / `stack`, but still accept `edge` / `piece` on import so existing settings files keep working. Settle on `top/bottom` or `up/down` and use it everywhere.
- Add `ISOMLink` (0, soft 1–48, hard BL/TR/BR/TL/FR/FL/LH/RH = 49–56) and `ISOMLinkId` (255–258) enums, so code and UI can show names instead of numbers.

### 3.2 Record the tileset kind

- Add a `TilesetKind` (Badlands, Space Platform, Installation, Ashworld, Jungle, Desert, Ice, Twilight).
- Infer it from the CV5 file name (`badlands`, `platform`, `install`, `ashworld`, `jungle`, `desert`, `ice`, `twilight`, with or without `-nc`), and let callers override it. The file format has nowhere to store it, so a UI would persist the override in its own config.

### 3.3 Add an ISOM module (`pyms/FileFormats/Tileset/ISOM.py`)

A read-only analysis of a CV5 for a given tileset kind. No UI imports. It holds:

- **The 8 terrain-type tables** (`TerrainTypeInfo` per terrain type: ISOM value, brush sort order, LinkId, name) and the 8 compressed adjacency maps, copied from `mc/sc.h:3357-3840`. Written out per tileset, not generated. `BWTilesets/data/tables.json` holds the same tables in machine-readable form.
- **The 14 shape templates** (`mc/sc.h:3161-3285`).
- **`ISOMTables`**, built from a `CV5` + tileset kind, porting `loadIsom` / `generateIsomLinks` and the post-passes. It exposes:
  - the isomLinks rows and the link key → groups lookup;
  - for each transition: the group in every shape quadrant, which JutIn shapes have borrowed quadrants, and the inferred outer and inner brush;
  - the **brush tree** the prototypes use (root brush = the brush with the most transitions, BFS by brush sort order, each brush's parent brush and parent transition);
  - for each brush, its **tile pair list**: its own tile pair plus every tile pair of its parent transition, split into *shape pairs* (fill a shape quadrant) and *stack pairs* (only reachable by continuing a stack);
  - a list of **issues** instead of exceptions (the checks in [ISOM.md §9d](../docs/ISOM.md#9d-validation-report)).
- `BWTilesets/src/core.js` is a complete, tested JavaScript port of the same logic (`buildTables` = `generateIsomLinks` + post-passes; `IsomMap.place` = painting + propagation; tile conversion with stack walking). It is the quickest reference for a Python port, function by function.

### 3.4 Add painting and the CHK `ISOM` section

- Port painting (`placeIsomTerrain`), propagation (`findBestMatchIsomValue` and friends) and tile conversion to the TILE section (`updateTileFromIsom`), with a seedable RNG for the common/rare slot choice. `core.js`'s `IsomMap` is the reference.
- Add `CHKSectionISOM` (the rect grid, [ISOM.md §2](../docs/ISOM.md#2-the-chk-isom-section)) so map tools can read, write and later validate ISOM.
- This is what makes a live preview possible in an editor, and the brush template layouts (§3.7) testable in Python.

### 3.5 A model layer on top of the file layer

Keep two layers:

- **File layer:** today's `CV5`, `VF4`, `VX4`, `VR4`, `DDDataBIN` and palette classes, unchanged in spirit and lossless.
- **Model layer:** `Tileset` builds logical objects on load and writes them back on save:

| Object | Holds |
|---|---|
| `TilePair` | Left half's CV5 group index, terrain type, links, stack connectors, group flags *per half*, 16 slots of (left, right) megatiles. Group flags or settings that differ between halves are kept and reported, not merged. |
| `Doodad` | Doodad id, width × height, the `height` consecutive groups, one per map row of the doodad, overlay (sprite/unit, flipped), string id, and its placeability from `dddata.bin`. |
| `DirectTile` | Terrain type 0 tile pairs: the creep group and direct tiles. Edited like tile pairs, without links or stack connectors. |
| Art | Megatiles (VX4 + VF4 minitile flags), minitiles (VR4), palette, with where-used indexes. |
| Allocation | Free group ranges, so a new tile pair or doodad can find room without renumbering anything. |

Rules for the model layer:
- **Lossless round trips.** Custom tilesets will have tile pairs whose halves differ, groups that are half doodad and half terrain, and junk in unused groups. The model must carry all of it.
- **Stable indices.** No automatic renumbering. A "compact" operation may exist, as an explicit command that warns it breaks existing maps.
- Follow the existing conventions: instance `load()` / `new()` raising `PyMSError`, one explicit class per kind (no generic "group kind" enum), and no UIKit imports.

### 3.6 Whole-tileset package import/export

A folder (or zip) that represents a complete tileset, so users can build new tilesets instead of patching existing ones:

- **`tileset.txt`** in the existing Serialize style: the tileset kind, brushes, transitions, tile pairs (settings plus slot references), doodads, direct tiles and the minitile flags of each megatile.
- **Images:** one sheet per brush and per transition laid out by tile pair and slot, one PNG per doodad, the palette, and the minitile flag layers (walkable, height, …) as masks or text grids. A file of `-nc` twin art differences per tile pair.
- **Import:** quantise to the palette, de-duplicate minitiles (including flipped) and megatiles with the existing hash lookups, allocate groups, then run the ISOM checks.
- **Guarantee:** export → import → save reproduces the original files byte for byte. This is the test that keeps the package honest.
- **Limit:** a new tileset only gets ISOM painting if it is laid out like one of the 8 vanilla tileset kinds, so the package records which one, and "new tileset" starts from a vanilla tileset kind.
- SC:R HD tileset graphics live in separate files and are out of scope.

The PyMOD tileset plan ([Tileset-PyMOD-Plan.md](Tileset-PyMOD-Plan.md)) designs a source-folder build for tilesets without changing FileFormats, and lists the limitations it hit. A package format like this one would remove most of them, so the two should be designed together.

### 3.7 Brush sample layouts as data

The optimizer in `BWTilesets/tools/` found, for every brush in every vanilla tileset, a small list of diamond clicks that produces **every tile pair** of that brush's parent transition. Brushes are grouped into 7 brush templates, each sharing one layout ([Brush-Sample-Layouts.md](../research/Brush-Sample-Layouts.md), [batches.md](../research/batches.md)), and each layout is written in **role tokens** rather than specific brushes:

- `B` = the brush, `P` = its parent brush (the base brush the map starts as),
- `nP:in:37` = a neighbour of P that is the inner brush of their transition and has 37 tile pairs (High Dirt for Twilight Water), `nB:…` likewise for neighbours of B.

| Brush template | Map (map tiles) | Clicks | Brushes |
|---|---|---|---|
| Root | 2 × 1 | 0 | 8 |
| Speckle | 8 × 5 | 4 | 23 |
| Patch | 10 × 9 | 9 | 26 |
| Plateau | 14 × 9 | 11 | 18 |
| Pit | 14 × 10 | 11 | 1 |
| Raised Floor | 18 × 11 | 12 | 1 |
| Basin | 18 × 12 | 15 | 9 |

The layouts are in `BWTilesets/data/optimizer/layouts/*.json`, each with the role token → brush mapping that works for every listed brush. For the format, they are useful in two ways:

- **Test fixtures.** Painting each layout with the Python port must produce every tile pair of every listed brush, the same as the JavaScript port. That exercises tables, shapes, stack walking and propagation on all 87 brushes in a few hundred map tiles.
- **Shipped data for editors.** An editor can show "this brush and all its tile pairs" by replaying a layout, resolving the role tokens with the brush tree from `ISOMTables`. Resolution rule used by the optimizer (`BWTilesets/tools/roles.js`): exact role token first, then the same relation, inner or outer, with the closest tile pair count. Bottomless Pit, for example, falls back from `nP:in:37` to Floor (`nP:in:45`).

---

## 4. Testing

- **Round trips:** load and save every vanilla CV5, VF4, VX4/VX4EX, VR4, `dddata.bin` and WPE in the folder of tileset files extracted from the game MPQs (`TILESET_DIR`) and compare bytes. Once the model layer exists, do the same through it.
- **ISOM analysis:** `ISOMTables` reports no issues on any vanilla tileset, finds every outer/inner brush, and matches isomLinks row counts and shape quadrant → group assignments dumped from `core.js`. Its isomLinks rows, ISOM values and adjacency map also equal ScmDraft's hardcoded tables in `CIsoTables.h` from ScmDraft 2's ISOM sources (`ScmDraft2-Isom/`, a local snapshot that is not part of this repository). Validation can reuse the same comparison to warn when a custom CV5 would not paint in ScmDraft.
- **Painting:** with a fixed seed, painted maps match `core.js` output map tile for map tile.
- **Coverage:** every brush template layout produces all tile pairs for every brush in its `worksFor` list (§3.7).
- **Package:** export → import → save is byte-identical for all 14 vanilla tilesets.

## 5. Open questions

- **Editable terrain-type tables.** Mods with new terrain types would need their own tables. Map editors hardcode them, so a sidecar table only helps editors that read it. Suggestion: hardcode the vanilla tables first, but have `ISOMTables` take a table object so custom tables can be added later.
- **Group cap.** Keep allowing 4096 groups, but warn when terrain sits at or above 1024, since Chkdraft (and probably StarEdit) ignore it for ISOM.
- **StarEdit parity.** Everything here follows Chkdraft. Whether Chkdraft's output is byte-identical to StarEdit's was not verified. ScmDraft parity is mostly settled ([ScmDraft-Comparison.md](../research/ScmDraft-Comparison.md)): Chkdraft's ISOM code is a port of ScmDraft's, and the isomLinks tables are identical. The differences are bug fixes and unusual cases.
- **Where the Tk image helpers go.** Moving `megatile_to_photo` / `minitile_to_photo` out of `Tileset.py` into PyTILE or a UI utility module would make FileFormats free of Tk.

## 6. Suggested order

1. CV5 property names, enums and Serialize compatibility (§3.1), and the tileset kind (§3.2).
2. `ISOM.py` with terrain-type tables, shape templates, analysis and issues (§3.3), with tests against `core.js` dumps.
3. Painting and `CHKSectionISOM` (§3.4), with the layout coverage tests (§3.7).
4. The model layer (§3.5) with round-trip tests.
5. Package import/export (§3.6).

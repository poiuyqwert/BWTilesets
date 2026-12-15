# Terrain and tileset glossary

This is the settled vocabulary for StarCraft terrain and tilesets in PyMS: the tileset files and their data (CV5, VF4, VX4, VR4, WPE, dddata.bin), map terrain (the CHK TILE, MTXM and ISOM sections), ISOM painting, and the tools that work with them, including PyTILE, FileFormats, and the research docs, prototypes and tools in this repository. It lives here because this is where most of the terms were worked out, but it is not specific to ISOM. Each term has exactly one meaning, and each meaning has exactly one term. When older text uses a different name, the **Replaces** column, and the [Renamed from](#renamed-from) index at the end, map it to the term used here.

Some docs and prototypes still use the old names; they are being updated to match. When this glossary and another document disagree, the glossary wins.

[glossary.html](../site/docs/glossary.html) is the same content as a searchable page.

---

## Rules

**Always qualify.** Every term is written with its qualifier, every time. No overloaded word stands for a longer term, even when the context seems clear: write "tile pair", never "pair"; "rect side" or "link side", never "side"; "isomLinks row" or "stack row", never "row"; "group flags", never "flags"; "shape template", never "template". The words edge, side, pair, row, flags, template and missing are never terms on their own. Abbreviations that can only mean one thing are fine: the hard link names (BL … RH) and the shape short forms (EdgeNW, JutOutN …).

**Writing conventions.**
- Numbered items keep their term: `CV5 group 34`, `terrain type 34`. Transitions are named `Outer / Inner`, e.g. the `Water / Dirt` transition.
- Quadrants are written "NW quadrant", "NE quadrant", "SE quadrant", "SW quadrant". Hard links are written by name: BL, TR, BR, TL, FR, FL, LH, RH.
- Shapes may use the short forms EdgeNW, JutOutN, and so on. A shape quadrant is written shape, quadrant, then "shape quadrant": "EdgeNW NE shape quadrant".
- The compact strings of a link signature (`o`, `i`, `f1` …) appear only inside a link signature in code font, never as words in prose.
- Tilesets use their display names: Badlands, Space Platform, Installation, Ashworld, Jungle, Desert, Ice, Twilight. File keys (`platform`, `install`, `ice`) appear only in code and paths.
- When quoting Chkdraft or ScmDraft source, keep their identifiers in code font (`EdgeFlags`, `TopLeft`, `terrainTypeMap`, `Arctic`). The prose around them uses the terms here.

---

## Tileset files and data

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **tileset** | One terrain set: a CV5, VF4, VX4, VR4 and WPE file plus dddata.bin, sharing one name (e.g. `badlands`). | tileset kind | — |
| **megatile** | A 32 × 32 px image, made of 4 × 4 minitiles (one VX4 entry). CV5 group slots hold megatile ids. | slot, map tile | — |
| **minitile** | An 8 × 8 px image from the VR4, with its own minitile flags in the VF4. | — | — |
| **CV5 group** | One 52-byte entry of a tileset's CV5 file: terrain type, group flags, four links, four stack words and 16 slots. Written `CV5 group 34`. | tile pair (two groups) | ▤34; #34; group 34 |
| **terrain type** | CV5 word 0, an index into the tileset's terrain-type table. 0 = not part of ISOM, 1 = doodad, 2 … N/2 = brushes, above N/2 = transitions. Written `terrain type 34`. | brush, transition (kinds of terrain type) | t34; Type 34; transition type; type index; type 34 |
| **terrain-type table** | The editor's hardcoded per-tileset table, indexed by terrain type: name, ISOM value, brush sort order and LinkId (Chkdraft's `TerrainTypeInfo`). Not stored in any tileset file. | adjacency map | hard-coded terrain table |
| **direct tile** | A CV5 group of terrain type 0 that has real megatiles. It is placed as map tiles directly, never by ISOM. | creep group | placed; special tile; not-ISOM tile |
| **creep group** | CV5 group 1 in every tileset: terrain type 0, holding the creep megatiles. | direct tile | — |
| **null group** | CV5 group 0 in every tileset: terrain type 0, no links or stack connectors, and the null tile in all 16 slots. A map tile value of 0 points at it. | null tile, hole | — |
| **doodad** | A run of CV5 groups of terrain type 1. In vanilla tilesets they start at CV5 group 1024. ISOM never reads them. | — | — |
| **padding group** | A CV5 group of terrain type 0 with the null tile in all 16 slots that only fills space: in vanilla, every CV5 group after the last transition block up to CV5 group 1023 (Badlands CV5 groups 496–1023). Terrain type 0 alone does not make a group a padding group. | null group, direct tile | unused group (as a group kind) |
| **tile pair** | The two adjacent map tiles ISOM places in one rect: the left map tile from CV5 group g (even) and the right map tile from CV5 group g + 1 (odd), both using the same slot. | transition pair | piece; group pair; terrain pair; brush pair; ground pair; plain pair; placeable tile pair; even/odd pair |
| **left half** | The even CV5 group of a tile pair. ISOM reads only the left half's type, links and stack connectors. | left map tile (what it draws) | even group |
| **right half** | The odd CV5 group of a tile pair. In vanilla it repeats the left half's type, links and stack connectors, but its group flags may differ (Installation CV5 group 241). | — | odd group |
| **slot** | One of the 16 megatile positions in a CV5 group (words 10–25). A map tile stores `16 × CV5 group + slot`. Every stack row of a stack uses the same slot number. | megatile (what the slot holds) | variant; subtile; megatile slot |
| **common slots** | The slots before the first null tile. ISOM picks one of them 19 times in 20, and falls back to slot 0 when there are none. | rare slots | common run |
| **rare slots** | The slots after the null-tile gap. ISOM picks one of them 1 time in 20. | common slots | rare run |
| **null tile** | Megatile 0, a real all-black tile. In a slot it ends the common slots, but it is still drawn when chosen: Space Platform's Space brush is null tiles in all 16 slots. | hole (map tile 0) | black tile; empty slot; empty megatile |
| **group flags** | CV5 word 1: walkable, height, buildable, creep and the special-placeable bits. They are per CV5 group, so the two halves of a tile pair can differ. | minitile flags | flags |
| **minitile flags** | The VF4 bits of each minitile: walkability, height and blocks-view. | group flags | flags |
| **transition block** | A run of consecutive CV5 groups that belongs to one transition. A transition usually has one; a host transition has a second, add-on transition block. | brush template | block |
| **add-on transition block** | A 16-group transition block that holds another cliff transition's under-cliff tile pairs. It has its host transition's terrain type and sits after the main transition blocks. | — | cliff-foot add-on; add-on block |
| **transition block template** | The fixed group layout a transition block follows. Flat family: FlatNoFlanks, Flat, FlatLoose. Cliff family: Cliff, CliffReordered, CliffLoose, CliffLooseStackedFlanks, CliffInlineUnderCliff. | shape template, brush template | template; block template; family |
| **tileset kind** | Which of the 8 vanilla tilesets a tileset is: Badlands, Space Platform, Installation, Ashworld, Jungle, Desert, Ice, Twilight. It selects the editor's hardcoded tables. | — | layout; Arctic (say Ice) |
| **-nc twin** | The `-nc` copy of a vanilla tileset ([Vanilla-Tileset-Audit.md](../research/Vanilla-Tileset-Audit.md)). | — | -nc variant |
| **Jungle family** | Jungle, Desert, Ice and Twilight, which share one terrain-type table layout and adjacency map. | — | — |

## Map terrain and grid

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **map tile** | One 32 × 32 px cell of the map, stored as a 16-bit value `16 × CV5 group + slot` in the TILE and MTXM sections. | megatile, rect | tile (alone) |
| **MTXM section** | The CHK section of map tiles that the game draws. | TILE section | — |
| **TILE section** | The CHK section holding the editor's copy of the map tiles. | MTXM section | — |
| **ISOM section** | The CHK section holding the rect grid. The game never reads it; editors use it to keep painting the terrain isometrically. | — | — |
| **ISOM** | Isometric terrain painting: the editor system that paints diamonds of brushes and derives map tiles from them through the CV5. Editor-only; the game uses only the map tiles. | ISOM value | isometric terrain |
| **diamond** | The ISOM unit you paint: 128 × 64 px, centred on pixel (64x, 32y), valid only where x + y is even. It holds one ISOM value. | rect | cell |
| **quadrant** | A quarter of a diamond, cut by the cross through its centre. Each quadrant lies in one rect and writes two of that rect's rect sides. | shape quadrant | triangle; `TopLeft/TopRight/BottomRight/BottomLeft`; TL/TR/BR/BL (as quadrants) |
| **rect** | Chkdraft's IsomRect: one cell of the CHK ISOM grid, 64 × 32 px, covering the tile pair at map tiles (2x, y) and (2x + 1, y). A slanted line splits it between quadrants of two diamonds. The grid is (map width in map tiles / 2 + 1) × (map height in map tiles + 1) rects. | diamond | pair grid; rectangle; cell |
| **rect side** | One of a rect's four 16-bit words: left, top, right or bottom. It holds an ISOM value (bits 4–14), quadrant flags (bits 1–3) and editor flags (bits 0 and 15). | link | edge; rect edge |
| **quadrant flags** | Bits 1–3 of a rect side: which quadrant wrote the rect side, and which of that quadrant's two links it refers to (e.g. the NW quadrant's right link). Chkdraft's `EdgeFlags`. | group flags | `EdgeFlags`; edge flags |
| **editor flags** | The Modified (bit 0) and Visited (bit 15, right side only) bits of a rect side. They are scratch state for painting and are cleared before saving. | — | flags |
| **ISOM value** | The number painted into a diamond and stored in its rect sides. It indexes an isomLinks row. A brush has one ISOM value; a transition has 14 consecutive ones, one per shape. | terrain type | isom index; `isomValue` (in prose) |
| **isomLinks table** | The table the editor builds from the CV5 and its hardcoded tables at load time. It has one isomLinks row per ISOM value. | terrain-type table | ISOM tables; isomLinks (bare) |
| **isomLinks row** | One entry of the isomLinks table: a terrain type, plus two links and a LinkId per quadrant. Its kind is pad, solid (a brush) or shape (one of a transition's 14). | face row, foot row, map row | row |
| **hole** | A rect whose four links match no group's link key. Tile conversion writes map tile 0 there. | null tile | missing group |
| **brush size** | The size of the painting footprint, 1–3: a rotated square of diamonds. Chkdraft's UI always uses 1. | brush | extent |
| **stroke** | One click or drag of the brush. It writes one or more placements. | — | — |
| **placement** | One diamond written by a stroke. | — | step; cell |
| **map border** | The outer boundary of the map. | Edge shapes | edge |
| **map row** | One horizontal line of the map's map tile or diamond grid. | isomLinks row | row |

## Link model

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **link** | One of a CV5 group's words 2–5, named by its link side. A rect's four links come from the two diamonds that meet in it, and a group fits that rect when its links are the same. | LinkId; connection | edge type; `edge_left/up/right/down`; `basic_edge_*`; up/down; L/U/R/D |
| **link side** | Which of a CV5 group's four links is meant: left, top, right or bottom. A rect side with the same name sits at the same place. | rect side | side; up/down; L/U/R/D |
| **soft link** | A link value from 1 to 48. It names the terrain on that link side. In shape matching any soft link matches any other soft link. Vanilla tilesets use 1–37. | brush link (a kind of soft link) | — |
| **brush link** | The soft link on all four link sides of a brush's tile pair, e.g. Desert Dirt uses 1. A link signature writes a transition's outer and inner brush links as `o` and `i`. | LinkId | brush pair link |
| **face link** | A soft link that no brush uses, carried only by one cliff transition's face rows. Each cliff has four, unique to that cliff, written `f1` to `f4` in a link signature. | brush link | cliff-face link |
| **hard link** | A link value from 49 to 56. It marks which part of a transition shape a group is. There are eight, BL to RH, using Chkdraft's names. | quadrant | — |
| **LinkId** | The id stored per quadrant in an isomLinks row. Propagation compares it with the opposite quadrant of each neighbouring diamond. 1–254 can match other terrain types (a brush's comes from its terrain-type table entry). 255–258 (`TRBL_NW`, `TRBL_SE`, `TLBR_NE`, `TLBR_SW`) only match the same transition. It is a separate numbering from links, and is never shortened to "link" or "id". | link | link id; `brushId`; match id |
| **link key** | The lookup key built from four links (6 bits each), with the terrain type mixed in when a link is hard. It is computed for every group (the group-side key) and for every rect (the rect-side key). A rect is drawn with a group whose key is the same. A link counts as hard when it is above 48, for both the group-side key and the rect-side key (Chkdraft's group-side key uses ≥ 48, an off-by-one; see [ISOM.md](ISOM.md) §5). | LinkId | ISOM hash; lookup key; rect hash; group hash; hash |
| **stack connector** | A group's stack top or stack bottom word (CV5 words 7 and 9); 0 means none. A group stacks under another when its top equals the other's bottom. Codes 1–3 mean the same in every tileset: 1 = plain stack row join, 2 = the join beside an FR or LH link, 3 = the join beside an FL or RH link. Words 6 and 8 (left and right) are unused. | stack (the chain) | piece; piece types; `basic_piece_*`; stack value; stack code; stack connection |
| **left stack word** | CV5 word 6, the stack word on the left link side. Always 0 in vanilla; ISOM never reads it. PyMS calls it `basic_piece_left`. | stack connector | piece left |
| **right stack word** | CV5 word 8, the stack word on the right link side. Always 0 in vanilla; ISOM never reads it. PyMS calls it `basic_piece_right`. | stack connector | piece right |
| **stack** | A vertical chain of tile pairs joined by stack connectors, e.g. the face rows of a cliff. All its stack rows use one slot number. | stack connector | stack chain |
| **link signature** | A compact notation for a CV5 group's four links and stack connectors, used by the CV5 layout tool, e.g. `o,f2,BR,BR 2/1`: `o` and `i` are the transition's outer and inner brush links, `f1` to `f4` its face links, hard links by name, then stack top/stack bottom. Notation only, never prose. | — | sig |
| **stack row** | One level of a stack: a single tile pair, joined to the stack rows above and below by stack connectors. Face rows and foot rows are kinds of stack row. | isomLinks row, map row | row |
| **stack variant** | One of several groups that share a link key and differ only in stack connectors. Tile conversion picks the one whose stack top matches the stack row above. | — | stack alternative |
| **stack partner** | A group that can sit directly above or below a stacked group: its stack connector matches (the lower group's stack top equals the upper group's stack bottom) and it has the same link on the shared link side (the lower group's top link equals the upper group's bottom link). | stack variant, stack row | — |
| **in-shape stack** | In Shape Templates, a stack that a shape shows whole as one of its columns: an upper shape quadrant's tile pair directly over the lower one's, joined by stack connectors. | overhanging stack | inner stacks |
| **overhanging stack** | In Shape Templates, a stack that continues past the stack rows of the shape being drawn. | in-shape stack, outer/inner brush | outer stacks |
| **adjacency map** | The hardcoded per-tileset list of which terrain types may border which (Chkdraft's compressed `terrainTypeMap`). The CV5 links plus the stack rule reproduce it exactly ([remove-hardcoding.md](../research/remove-hardcoding.md)). | first-step table | `terrainTypeMap` (in prose); adjacency; match table |
| **first-step table** | The N × N expansion of the adjacency map, built by breadth-first search. Entry (from, to) is the first terrain type on the shortest path from one to the other. Propagation's first scan starts there. | adjacency map | `typeMap`; match path table |
| **transition pair** | Two transitions that share a brush, e.g. `Dirt / High Dirt` and `Water / Dirt`. The adjacency map decides whether they may touch. | tile pair | pair; shared-brush pair |
| **transition contact** | A place on a map where map tiles of two different transitions meet. | junction | junction (as a place); meet |

## Brushes, transitions and shapes

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **brush** | A solid terrain type the user picks and paints, e.g. Dirt or Water. It has one ISOM value and a LinkId; in vanilla tilesets, exactly one tile pair with four equal soft links. | brush size | solid; solid brush; plain terrain; plain tiles |
| **transition** | A terrain type that joins an outer brush to an inner brush. It owns 14 consecutive isomLinks rows (one per shape) and a transition block of CV5 groups. Written `Outer / Inner`, e.g. `Water / Dirt`. | transition pair | Outer → Inner; Dirt ↔ High Dirt |
| **outer brush** | The transition's brush whose brush link is the left link of its EdgeNW NE shape quadrant: usually the lower or surrounding ground, e.g. Water in `Water / Dirt`. | parent brush, base brush | low side; o (in prose) |
| **inner brush** | The transition's brush whose brush link is the right link of its EdgeNW SE shape quadrant, e.g. High Dirt in `Dirt / High Dirt`. | child brush | high side; i (in prose) |
| **flat transition** | A transition without face rows. Its transition block follows a Flat-family template. Its diagonals, corners and flanks may still form stacks two stack rows deep, so having stack connectors does not make a transition a cliff transition, e.g. Badlands `Dirt / Grass`. | cliff transition | flat (as no stack connectors) |
| **cliff transition** | A transition with face rows (it uses face links). Its transition block follows a Cliff-family template. | Plateau brush template | tall; cliff (as any stacked transition) |
| **shore** | A cliff transition whose outer brush is water-like, e.g. `Water / Dirt` or `Tar / Dirt`. | Basin brush template | Shore (as a brush) |
| **host transition** | A cliff transition whose transition blocks also hold another cliff transition's under-cliff tile pairs, so that cliff can stand on it. They are in an add-on transition block, or inline in a CliffInlineUnderCliff transition block. Its outer brush is water-like, a pit or a lower floor, e.g. Badlands `Water / Dirt`, Space Platform `Space / Platform`. | shore | host; water or pit transition | host |
| **high-ground counterpart** | The high-ground copy of a low-ground brush or transition, e.g. High Grass for Grass, and `High Dirt / High Grass` for `Dirt / Grass`. A transition and its high-ground counterpart use the same transition block template and are stored next to each other (Ashworld's Shale transitions have direct tiles between them). | -nc twin | twin (as high ground); high-ground twin |
| **default brush** | The brush a new map of a tileset kind is filled with (hardcoded per tileset kind in the editor). | root brush | — |
| **brush tree** | All brushes of a tileset as a tree. It is rooted at the brush with the most transitions and built breadth-first in brush sort order. | — | — |
| **root brush** | The brush tree's root, e.g. Twilight Dirt or Space Platform Platform. | — | most-connected brush; root |
| **parent brush** | A brush's parent in the brush tree. A brush sample's base brush is its parent brush. | outer brush, inner brush | parent; P |
| **child brush** | A brush's child in the brush tree. It may be the inner or the outer brush of its parent transition: Water is Dirt's child but is the outer brush of `Water / Dirt`. | inner brush | child |
| **parent transition** | The transition between a brush and its parent brush. | — | edge transition; `parentEdge` |
| **shape** | One of a transition's 14 diamond configurations, in Chkdraft's order and names: EdgeNorthWest, EdgeNorthEast, EdgeSouthEast, EdgeSouthWest, JutOutNorth/East/South/West, JutInEast/West/North/South, Horizontal, Vertical. Short forms are EdgeNW, JutOutN, and so on. Chkdraft names JutIn east/west the other way round from north/south. | — | — |
| **shape template** | A shape's definition: for each quadrant, the hard links required on each link side (unset link sides must be soft), an optional LinkId of 255–258, and whether only groups with stack top 0 may fill it. | transition block template | template |
| **shape quadrant** | One of the four quadrants of a shape template. That makes 56 per transition, written e.g. "EdgeNW NE shape quadrant". A shape group fills it when its links match. It is a position in a shape template, not a quadrant on a map. | quadrant | — |
| **shape group** | A CV5 group with a mix of soft and hard links, which can fill shape quadrants. Groups with all soft or all hard links are never shape groups. | junction | shape quadrant (as a group) |
| **group role** | What part of a transition a group is, judged from its links: diagonal, corner, flank, face, under-face, junction or under-cliff (plus brush and direct tile outside transitions). | — | role |
| **face row** | A middle stack row of a cliff stack: hard links on top and the cliff's face links below, e.g. link signature `TL,TL,f1,f1` under the TL diagonal. | isomLinks row | face (as a row) |
| **foot row** | The bottom stack row of a cliff stack: the cliff's face links on top and the outer brush's links below, e.g. link signature `f1,f1,o,o`. A stack under a TL or TR diagonal is diagonal, face row, foot row. | under-cliff | foot |

## Samples and tools

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **brush sample** | A small map, first filled with the base brush, with the brush painted on it. It shows every tile pair the brush produces against its base brush: its own tile pair plus its parent transition's shape pairs and stack pairs. | brush template | sample; stamp; painting; pattern; set; scene |
| **base brush** | The brush a brush sample is filled with before painting: the brush's parent brush. The root brush's sample is all base brush. | outer brush | field |
| **shape pair** | A tile pair of a brush sample that fills at least one shape quadrant. | shape group | shape piece |
| **stack pair** | A tile pair of a brush sample that fills no shape quadrant and only appears by continuing a stack from the stack row above. | stack variant | stack piece |
| **unshown** | Describes a tile pair that a brush sample has not shown yet. | undrawn pair | missing; not on your map |
| **reachable pair** | A tile pair that painting can produce at all. | — | — |
| **role token** | A placeholder in a brush template's layout that names a brush by its role, so one layout replays in any tileset: `B` the brush, `P` its parent brush, `nP:in:<n>`, `nP:out:<n>`, `nB:in:<n>` and `nB:out:<n>` neighbouring brushes, by whether they are the inner or outer brush of their transition and by their tile pair count. | group role | token |
| **brush template** | A class of brushes that share one minimal brush sample layout (in role tokens). The class is set by whether the brush is the inner or outer brush of its parent transition, and by what that transition's transition block holds: FlatNoFlanks, Flat/FlatLoose, a Cliff-family template, or a Cliff-family template plus under-cliff tile pairs (a host transition). The optimizer computes it from the brush's count of shape pairs and stack pairs. | transition block template | batch; optimized layout |
| **undrawn pair** | A tile pair that ISOM can place but that the Shape Templates Pattern tab never draws. The Undrawn pairs modal on the Shape Templates page lists each with a small painting that produces it. | unshown | missing pair |
| **propagation** | The breadth-first search after painting that rewrites neighbouring diamonds to their best-matching ISOM value, in three scans. A diamond can be visited again when its Visited bit is overwritten. | — | radial update |
| **tile conversion** | Turning each changed rect's links into a tile pair of map tiles through the link key, then walking stacks up and down. | — | ISOM → tiles |
| **connection** | A line between two brushes in the navigator's graph view, standing for one transition. | link | edge (graph); link (graph) |

## Term lists

The individual members of terms that come in fixed sets. Each set's parent term is defined in the sections above.

### Tileset files

The files of one tileset.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **CV5** | The tileset file of CV5 groups: one per entry, 52 bytes each. | — | — |
| **VF4** | The tileset file of minitile flags: 16 words of minitile flags per megatile. | group flags | — |
| **VX4** | The tileset file that builds megatiles: 16 minitile references per megatile, each with a horizontal-flip bit. `.vx4ex` is the expanded form with wider references. | — | — |
| **VR4** | The tileset file of minitile images: 8 × 8 px each, as palette indices. | — | — |
| **WPE** | The tileset's 256-colour palette. | — | palette file |
| **dddata.bin** | The doodad placeability file: for each of 512 doodads, 256 words of placeability data. | doodad | — |

### Tileset kinds

The 8 vanilla tilesets. The size N of each terrain-type table decides which terrain types are brushes (2 … N/2) and which are transitions (above N/2).

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **Badlands** | Tileset kind with file key `badlands`. Its terrain-type table has 36 entries; its default brush is Dirt. | — | — |
| **Space Platform** | Tileset kind with file key `platform`. Its terrain-type table has 22 entries; its default brush and root brush are both Platform. | — | Space; platform (in prose) |
| **Installation** | Tileset kind with file key `install`. Its terrain-type table has 16 entries; its default brush is Floor. | — | install (in prose) |
| **Ashworld** | Tileset kind with file key `ashworld`. Its terrain-type table has 18 entries; its default brush is Dirt. | — | — |
| **Jungle** | Tileset kind with file key `jungle`, in the Jungle family. Its terrain-type table has 36 entries; its default brush is Jungle. | — | — |
| **Desert** | Tileset kind with file key `desert`, in the Jungle family. Same terrain-type numbering as Jungle, with its own names; its default brush is Sand Dunes. | — | — |
| **Ice** | Tileset kind with file key `ice`, in the Jungle family. Same terrain-type numbering as Jungle; its default brush is Snow. Chkdraft calls it `Arctic`. | — | Arctic; ice (in prose) |
| **Twilight** | Tileset kind with file key `twilight`, in the Jungle family. Same terrain-type numbering as Jungle; its default brush and root brush are both Dirt. | — | — |

### Group flags

The named bits of a CV5 group's group flags (PyMS `CV5Flag`). Bits `0x0002`, `0x0008` and `0x0020` have no known meaning. Several are recalculated by the game from the minitile flags, so their CV5 value is only a default.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **walkable group flag** | Group flag `0x0001`. The map tile is walkable. The game recalculates it from the minitile flags. | walkable minitile flag | — |
| **unwalkable group flag** | Group flag `0x0004`. The map tile is not walkable. The game recalculates it from the minitile flags. | — | — |
| **has doodad cover group flag** | Group flag `0x0010`. The map tile is covered by a doodad. | — | — |
| **creep group flag** | Group flag `0x0040`. Creep. Zerg can build here when it is combined with the temporary creep group flag. | creep group | — |
| **unbuildable group flag** | Group flag `0x0080`. Nothing can be built here. | — | — |
| **blocks view group flag** | Group flag `0x0100`. The map tile blocks line of sight. The game recalculates it from the minitile flags. | blocks sight minitile flag | — |
| **mid ground group flag** | Group flag `0x0200`. Mid ground level. The game recalculates it from the minitile flags. | mid ground minitile flag | — |
| **high ground group flag** | Group flag `0x0400`. High ground level. The game recalculates it from the minitile flags. | high ground minitile flag | — |
| **occupied group flag** | Group flag `0x0800`. Unbuildable until the building standing on it is removed. | — | — |
| **receding creep group flag** | Group flag `0x1000`. Creep that is receding. | has sprite overlay doodad flag | creep receding |
| **cliff edge group flag** | Group flag `0x2000`. The map tile is a cliff edge. The game recalculates it from the minitile flags. | has unit overlay doodad flag | — |
| **temporary creep group flag** | Group flag `0x4000`. Creep that Zerg can build on when combined with the creep group flag. | overlay flipped doodad flag | creep temp |
| **special placeable group flag** | Group flag `0x8000`. Beacons and start locations can be placed here. In vanilla Installation it is the only difference between CV5 groups 240 and 241. | — | — |

### Doodad flags

Doodads reuse three group flag bits with their own meaning (PyMS `CV5DoodadFlag`).

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **has sprite overlay doodad flag** | Group flag `0x1000` on a doodad's CV5 groups. The doodad has a Sprites.dat overlay. The game does not clear it, so it also acts as the receding creep group flag. | receding creep group flag | — |
| **has unit overlay doodad flag** | Group flag `0x2000` on a doodad's CV5 groups. The doodad has a Units.dat overlay. | cliff edge group flag | — |
| **overlay flipped doodad flag** | Group flag `0x4000` on a doodad's CV5 groups. The overlay is flipped (unused). The game does not clear it, so it also acts as the temporary creep group flag. | temporary creep group flag | — |

### Minitile flags

The bits of each minitile's VF4 word (PyMS `VF4Flag`). The game derives several group flags from them.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **walkable minitile flag** | Minitile flag `0x0001` in the VF4. Units can walk on this minitile. | walkable group flag | — |
| **mid ground minitile flag** | Minitile flag `0x0002` in the VF4. Mid ground level. | mid ground group flag | — |
| **high ground minitile flag** | Minitile flag `0x0004` in the VF4. High ground level. | high ground group flag | — |
| **blocks sight minitile flag** | Minitile flag `0x0008` in the VF4. The minitile blocks line of sight. | blocks view group flag | — |
| **ramp minitile flag** | Minitile flag `0x0010` in the VF4. The minitile is part of a ramp. | — | — |

### Transition block templates

The 8 layouts vanilla transition blocks follow ([CV5-Group-Layout.md](../research/CV5-Group-Layout.md) §4), in two families. Within a family the templates differ only in stack connectors or group order, never in links. Terrain types listed are where each is used.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **FlatNoFlanks** | Flat-family template of 28 CV5 groups (14 tile pairs): Flat without the 10 tile pairs that use LH or RH, so it keeps the diagonals, corners and two junctions. Its JutInEast and JutInWest shape quadrants are borrowed quadrants. Used by Badlands terrain type 28; Ashworld 13, 14; Jungle family 25, 26, 28, 29, 30. | — | FlatNoSides |
| **Flat** | Flat-family template of 48 CV5 groups (24 tile pairs): diagonals in two stack rows, stacked corners and flanks, and 8 junctions. Used by Badlands terrain types 20, 21, 22; Jungle family 22, 23, 24. | flat transition | — |
| **FlatLoose** | Flat-family template with Flat's tile pairs but fewer stack connectors: corners and flanks unstacked. Used by Badlands terrain type 27; Space Platform 13–16; Installation 10, 11, 14; Ashworld 11, 12, 15. | — | — |
| **Cliff** | Cliff-family template of 72 CV5 groups (36 tile pairs): Flat's parts plus face rows and foot rows under the TL and TR diagonals and the corners, and under-face tile pairs; flanks unstacked. Used by Badlands terrain type 31; Space Platform 17, 18, 19, 21; Ashworld 16, 17; Jungle family 32, 33. | cliff transition | — |
| **CliffReordered** | Cliff-family template with exactly Cliff's 36 tile pairs in a different order. Used by Badlands terrain types 34, 35; Jungle family 34, 35. | — | — |
| **CliffLoose** | Cliff-family template: Cliff with the four lower diagonal CV5 groups unstacked and fewer stack connectors on under-face tile pairs and junctions. Used by Installation terrain types 12, 15. | — | — |
| **CliffLooseStackedFlanks** | Cliff-family template: CliffLoose with its flank tile pairs, and the junctions that use LH or RH, stacked as in Flat. Used by Installation terrain type 13. | — | CliffLooseStackedSides |
| **CliffInlineUnderCliff** | Cliff-family template of 88 CV5 groups: Cliff followed by 8 under-cliff tile pairs, stored inline instead of in an add-on transition block. Used by Space Platform terrain type 20. | add-on transition block | CliffInlineFoot |

### Quadrants

The four quadrants of a diamond.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **NW quadrant** | The upper-left quarter of diamond (x, y). It writes the right and bottom rect sides of rect (x − 1, y − 1). Chkdraft's `TopLeft`. | TL | TL quadrant; `TopLeft`; NW (alone) |
| **NE quadrant** | The upper-right quarter. It writes the left and bottom rect sides of rect (x, y − 1). Chkdraft's `TopRight`. | TR | TR quadrant; `TopRight`; NE (alone) |
| **SE quadrant** | The lower-right quarter. It writes the left and top rect sides of rect (x, y). Chkdraft's `BottomRight`. | BR | BR quadrant; `BottomRight`; SE (alone) |
| **SW quadrant** | The lower-left quarter. It writes the top and right rect sides of rect (x − 1, y). Chkdraft's `BottomLeft`. | BL | BL quadrant; `BottomLeft`; SW (alone) |

### Quadrant flags

The 8 values of a rect side's quadrant flags (bits 1–3).

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **NW right quadrant flag** | Quadrant flags value `0x0`: the rect side was written by the NW quadrant as its right link. Chkdraft's `TopLeft_Right`. | — | `TopLeft_Right` |
| **NW bottom quadrant flag** | Quadrant flags value `0x2`: the rect side was written by the NW quadrant as its bottom link. Chkdraft's `TopLeft_Bottom`. | — | `TopLeft_Bottom` |
| **NE left quadrant flag** | Quadrant flags value `0x4`: the rect side was written by the NE quadrant as its left link. Chkdraft's `TopRight_Left`. | — | `TopRight_Left` |
| **NE bottom quadrant flag** | Quadrant flags value `0x6`: the rect side was written by the NE quadrant as its bottom link. Chkdraft's `TopRight_Bottom`. | — | `TopRight_Bottom` |
| **SE left quadrant flag** | Quadrant flags value `0x8`: the rect side was written by the SE quadrant as its left link. Chkdraft's `BottomRight_Left`. | — | `BottomRight_Left` |
| **SE top quadrant flag** | Quadrant flags value `0xA`: the rect side was written by the SE quadrant as its top link. Chkdraft's `BottomRight_Top`. | — | `BottomRight_Top` |
| **SW top quadrant flag** | Quadrant flags value `0xC`: the rect side was written by the SW quadrant as its top link. Chkdraft's `BottomLeft_Top`. | — | `BottomLeft_Top` |
| **SW right quadrant flag** | Quadrant flags value `0xE`: the rect side was written by the SW quadrant as its right link. Chkdraft's `BottomLeft_Right`. | — | `BottomLeft_Right` |

### Editor flags

The two editor flags of a rect side.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **Modified editor flag** | Bit 0 of a rect side. Set when painting writes the rect side; tile conversion runs on rects whose left or right rect side has it. Cleared before saving. | — | Modified |
| **Visited editor flag** | Bit 15, used only on the right rect side. Propagation sets it on diamond (x, y) in rect (x, y)'s right rect side, which the diamond (x + 1, y + 1) also writes, so rewriting that diamond clears it and diamond (x, y) can be visited again. | — | Visited |

### isomLinks row kinds

Each isomLinks row is one of three kinds.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **pad isomLinks row** | An isomLinks row with terrain type 0 that fills a gap before a brush's ISOM value. Row 0 is one; a best match of row 0 means no match. | — | pad |
| **solid isomLinks row** | A brush's single isomLinks row, at its ISOM value: the brush tile pair's links and the brush's LinkId in every quadrant. | — | solid |
| **shape isomLinks row** | One of a transition's 14 isomLinks rows, one per shape, filled from the shape groups that match its shape template. | — | shape (row kind) |

### Hard links

The 8 hard links, by Chkdraft's names.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **BL** | Hard link 49, "bottom-left". Found on diagonal and under-face groups. | SW quadrant | — |
| **TR** | Hard link 50, "top-right". Found on diagonal groups. | NE quadrant | — |
| **BR** | Hard link 51, "bottom-right". Found on diagonal and under-face groups. | SE quadrant | — |
| **TL** | Hard link 52, "top-left". Found on diagonal groups. | NW quadrant | — |
| **FR** | Hard link 53, "far-right". Found on corner groups. | — | — |
| **FL** | Hard link 54, "far-left". Found on corner groups. | — | — |
| **LH** | Hard link 55, "left-hand". Found on flank groups. | — | — |
| **RH** | Hard link 56, "right-hand". Found on flank groups. | — | — |

### Same-type LinkIds

The four LinkIds above 254, which join a transition's shapes to each other. Each is set on these shape quadrants by the shape templates.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **TRBL_NW** | Same-type LinkId 255: only matches a quadrant of the same transition. Set by the shape templates on: EdgeNW NE and SW, JutOutN SW, JutOutW NE, JutInE SW, JutInN NE, Horizontal SW, Vertical NE shape quadrants. | — | — |
| **TRBL_SE** | Same-type LinkId 256: only matches a quadrant of the same transition. Set by the shape templates on: EdgeSE NE and SW, JutOutE SW, JutOutS NE, JutInW NE, JutInS SW, Horizontal NE, Vertical SW shape quadrants. | — | — |
| **TLBR_NE** | Same-type LinkId 257: only matches a quadrant of the same transition. Set by the shape templates on: EdgeNE NW and SE, JutOutN SE, JutOutE NW, JutInW SE, JutInN NW, Horizontal SE, Vertical NW shape quadrants. | — | — |
| **TLBR_SW** | Same-type LinkId 258: only matches a quadrant of the same transition. Set by the shape templates on: EdgeSW NW and SE, JutOutS NW, JutOutW SE, JutInE NW, JutInS SE, Horizontal NW, Vertical SE shape quadrants. | — | — |

### Stack connector codes

The stack connector values used in vanilla tilesets. They mean the same in every tileset.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **stack connector 1** | The plain join between a stack row and the one above or below it. | — | — |
| **stack connector 2** | The join on the side of an FR or LH link. | — | — |
| **stack connector 3** | The join on the side of an FL or RH link. | — | — |

### Group roles

The group roles of a transition's CV5 groups. Outside transitions, a CV5 group is a brush tile pair, a direct tile or a doodad.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **diagonal** | Group role: its hard links are only BL, TR, BR or TL, with brush links on the other link sides. | Edge shapes | edge (role) |
| **corner** | Group role: it has an FR or FL link. | — | — |
| **flank** | Group role: it has an LH or RH link, with brush links. | rect side | side (role) |
| **face** | Group role: a stack row of a cliff stack that carries the cliff's own face links. Face rows and foot rows both have this role. | face link | cliff face row |
| **under-face** | Group role: a tile pair directly under a face row, shaped like a diagonal. It has a face link on top, an outer brush link, and BL or BR hard links (some have FL or FR on the bottom link side). | under-cliff | face-edge; face edge |
| **junction** | Group role: all four links hard. Chkdraft places one on the rect where two shapes meet. It is in no isomLinks row and is reached only through its link key. | transition contact | all hard links; junction pair |
| **under-cliff** | Group role: it carries another cliff's face links. It is the tile pair a cliff stands on when its foot row meets this transition, and is stored in the host transition's add-on transition block (or inline, in CliffInlineUnderCliff). | under-face; foot row | cliff-foot; shore-under-cliff; foot piece |

### Shapes

The 14 shapes of every transition, in Chkdraft's order, and their three kinds. Shapes are named from the inner brush's side.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **Edge shape** | One of shapes 0–3 (EdgeNorthWest, EdgeNorthEast, EdgeSouthEast, EdgeSouthWest). Each has three shape quadrants and one outside quadrant. | map border | edge (alone) |
| **JutOut shape** | One of shapes 4–7: an outward point of the inner brush, reaching into the outer brush. Each has two shape quadrants and two outside quadrants. | JutIn shape | — |
| **JutIn shape** | One of shapes 8–11: an inward point of the inner brush, where the outer brush reaches in. All four shape quadrants are defined. Chkdraft names the east and west ones the other way round from north and south. | JutOut shape | — |
| **EdgeNorthWest** | Shape 0 (short form EdgeNW), an Edge shape. Its NE, SE and SW shape quadrants are defined; NW is an outside quadrant. Its outer and inner brush are read from it. | — | — |
| **EdgeNorthEast** | Shape 1 (short form EdgeNE), an Edge shape. Its NW, SE and SW shape quadrants are defined; NE is an outside quadrant. | — | — |
| **EdgeSouthEast** | Shape 2 (short form EdgeSE), an Edge shape. Its NW, NE and SW shape quadrants are defined; SE is an outside quadrant. | — | — |
| **EdgeSouthWest** | Shape 3 (short form EdgeSW), an Edge shape. Its NW, NE and SE shape quadrants are defined; SW is an outside quadrant. | — | — |
| **JutOutNorth** | Shape 4 (short form JutOutN), a JutOut shape. Its SE and SW shape quadrants are defined. | — | — |
| **JutOutEast** | Shape 5 (short form JutOutE), a JutOut shape. Its NW and SW shape quadrants are defined. | — | — |
| **JutOutSouth** | Shape 6 (short form JutOutS), a JutOut shape. Its NW and NE shape quadrants are defined. | — | — |
| **JutOutWest** | Shape 7 (short form JutOutW), a JutOut shape. Its NE and SE shape quadrants are defined. | — | — |
| **JutInEast** | Shape 8 (short form JutInE), a JutIn shape. Its NE and SE shape quadrants use RH links. When no CV5 group fills them they are borrowed quadrants, taking their links from the EdgeNE SW and EdgeSE NW shape quadrants. | — | — |
| **JutInWest** | Shape 9 (short form JutInW), a JutIn shape. Its NW and SW shape quadrants use LH links. When no CV5 group fills them they are borrowed quadrants, taking their links from the EdgeNW SE and EdgeSW NE shape quadrants. | — | — |
| **JutInNorth** | Shape 10 (short form JutInN), a JutIn shape. All four shape quadrants are defined. | — | — |
| **JutInSouth** | Shape 11 (short form JutInS), a JutIn shape. All four shape quadrants are defined. | — | — |
| **Horizontal** | Shape 12. All four shape quadrants are defined, each with a same-type LinkId. | — | — |
| **Vertical** | Shape 13. All four shape quadrants are defined, each with a same-type LinkId. | — | — |

### Shape quadrant states

What a shape quadrant holds after the isomLinks table is built.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **filled quadrant** | A shape quadrant that a shape group matches. If several groups match, the last one wins. | — | pair |
| **outside quadrant** | A shape quadrant that the shape leaves unset. A load-time pass fills its links from the neighbouring quadrants. | unfilled quadrant | unset; outside this shape |
| **borrowed quadrant** | A JutInEast or JutInWest quadrant with no group of its own. It takes its links from Edge shapes (EdgeNE and EdgeSE, or EdgeNW and EdgeSW). FlatNoFlanks transitions depend on it. | — | borrowed side |
| **unfilled quadrant** | A required shape quadrant that no group matches. In a custom tileset this is an error. | outside quadrant | missing; no pair |

### Brush templates

The 7 brush templates of the vanilla tilesets ([batches.md](../research/batches.md)).

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **Root brush template** | Brush template for the root brush (no parent transition). | root brush | Field batch; Field |
| **Speckle brush template** | Brush template for the inner brush of a FlatNoFlanks transition, e.g. Rocky Ground. | — | Speckle batch |
| **Patch brush template** | Brush template for the inner brush of a Flat or FlatLoose transition, e.g. Mud. | — | Patch batch |
| **Plateau brush template** | Brush template for the inner brush of a cliff transition that is not a host transition, e.g. High Dirt. | cliff transition | Cliff batch; Cliff (as a batch) |
| **Pit brush template** | Brush template for the outer brush of a cliff transition that is not a host transition, e.g. Space Platform Rusty Pit. | — | Pit batch |
| **Raised Floor brush template** | Brush template for the inner brush of a host transition, e.g. Installation Floor. | — | Raised Floor batch |
| **Basin brush template** | Brush template for the outer brush of a host transition, e.g. Water. | shore | Shore batch; Shore (as a batch) |

### Role tokens

The role tokens of a brush template layout ([Brush-Sample-Layouts.md](../research/Brush-Sample-Layouts.md) §4).

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **B role token** | The brush whose brush sample this is. | — | B |
| **P role token** | The brush's parent brush: the base brush the map starts filled with. | — | P |
| **nP role token** | `nP:in:<n>` or `nP:out:<n>`: a brush next to the parent brush (not the brush itself) that is the inner or outer brush of its transition with the parent brush and has n tile pairs. | — | nP |
| **nB role token** | `nB:in:<n>` or `nB:out:<n>`: the same for a brush next to the brush itself (not the parent brush). | — | nB |

### Propagation scans

Propagation runs three scans for each diamond and keeps the isomLinks row with the best score; the earliest row wins ties.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **first propagation scan** | Starts at the first-step table entry from the highest terrain type among modified neighbours toward the diamond's previous terrain type. | — | scan 1 |
| **second propagation scan** | Starts at the highest terrain type among modified neighbours. | — | scan 2 |
| **third propagation scan** | Starts at terrain type N/2 + 1, which in effect scans row 0 and every solid isomLinks row; it also continues through lower terrain types. | — | scan 3 |

### Shape Templates tabs

The tabs of the Shape Templates prototype page.

| Term | Definition | Not to be confused with | Replaces |
|---|---|---|---|
| **Diamond tab** | Shape Templates tab that draws the 14 shapes around the brush, each on the side its inner brush shape quadrants point toward. | — | Diamond |
| **Diamond Stacks tab** | Shape Templates tab with the Diamond tab's layout and each shape's overhanging stacks drawn in place. | — | dstacks |
| **Pattern tab** | The Shape Templates tab that replays the Badlands High Dirt brush sample on any transition. | brush template | sets; Jut in / out; Jut in / out sets; Stacks tab |

---

## Renamed from

Every older name, and the term to use instead. Where a name had several meanings, each is listed.

| Older name | Use instead |
|---|---|
| ▤34 | **CV5 group** |
| #34 | **CV5 group** |
| add-on block | **add-on transition block** |
| adjacency | **adjacency map** |
| all hard links | **junction** |
| Arctic | **Ice** |
| Arctic (say Ice) | **tileset kind** |
| B | **B role token** |
| `basic_edge_*` | **link** |
| `basic_piece_*` | **stack connector** |
| batch | **brush template** |
| BL quadrant | **SW quadrant** |
| black tile | **null tile** |
| block | **transition block** |
| block template | **transition block template** |
| borrowed side | **borrowed quadrant** |
| `BottomLeft` | **SW quadrant** |
| `BottomLeft_Right` | **SW right quadrant flag** |
| `BottomLeft_Top` | **SW top quadrant flag** |
| `BottomRight` | **SE quadrant** |
| `BottomRight_Left` | **SE left quadrant flag** |
| `BottomRight_Top` | **SE top quadrant flag** |
| BR quadrant | **SE quadrant** |
| brush pair | **tile pair** |
| brush pair link | **brush link** |
| `brushId` | **LinkId** |
| cell | **diamond**, **rect**, **placement** |
| child | **child brush** |
| Cliff (as a batch) | **Plateau brush template** |
| cliff (as any stacked transition) | **cliff transition** |
| Cliff batch | **Plateau brush template** |
| cliff face row | **face** |
| cliff-face link | **face link** |
| cliff-foot | **under-cliff** |
| cliff-foot add-on | **add-on transition block** |
| CliffInlineFoot | **CliffInlineUnderCliff** |
| CliffLooseStackedSides | **CliffLooseStackedFlanks** |
| common run | **common slots** |
| creep receding | **receding creep group flag** |
| creep temp | **temporary creep group flag** |
| Diamond | **Diamond tab** |
| Dirt ↔ High Dirt | **transition** |
| dstacks | **Diamond Stacks tab** |
| edge | **rect side**, **map border** |
| edge (alone) | **Edge shape** |
| edge (graph) | **connection** |
| edge (role) | **diagonal** |
| edge flags | **quadrant flags** |
| edge transition | **parent transition** |
| edge type | **link** |
| `edge_left/up/right/down` | **link** |
| `EdgeFlags` | **quadrant flags** |
| empty megatile | **null tile** |
| empty slot | **null tile** |
| even group | **left half** |
| even/odd pair | **tile pair** |
| extent | **brush size** |
| face (as a row) | **face row** |
| face edge | **under-face** |
| face-edge | **under-face** |
| family | **transition block template** |
| field | **base brush** |
| Field | **Root brush template** |
| Field batch | **Root brush template** |
| flags | **group flags**, **minitile flags**, **editor flags** |
| flat (as no stack connectors) | **flat transition** |
| FlatNoSides | **FlatNoFlanks** |
| foot | **foot row** |
| foot piece | **under-cliff** |
| ground pair | **tile pair** |
| group 34 | **CV5 group** |
| group hash | **link key** |
| group pair | **tile pair** |
| hard-coded terrain table | **terrain-type table** |
| hash | **link key** |
| high side | **inner brush** |
| high-ground twin | **high-ground counterpart** |
| host | **host transition** |
| i (in prose) | **inner brush** |
| ice (in prose) | **Ice** |
| inner stacks | **in-shape stack** |
| install (in prose) | **Installation** |
| ISOM hash | **link key** |
| isom index | **ISOM value** |
| ISOM tables | **isomLinks table** |
| ISOM → tiles | **tile conversion** |
| isometric terrain | **ISOM** |
| isomLinks (bare) | **isomLinks table** |
| `isomValue` (in prose) | **ISOM value** |
| junction (as a place) | **transition contact** |
| junction pair | **junction** |
| Jut in / out | **Pattern tab** |
| Jut in / out sets | **Pattern tab** |
| L/U/R/D | **link**, **link side** |
| layout | **tileset kind** |
| link (graph) | **connection** |
| link id | **LinkId** |
| lookup key | **link key** |
| low side | **outer brush** |
| match id | **LinkId** |
| match path table | **first-step table** |
| match table | **adjacency map** |
| meet | **transition contact** |
| megatile slot | **slot** |
| missing | **unshown**, **unfilled quadrant** |
| missing group | **hole** |
| missing pair | **undrawn pair** |
| Modified | **Modified editor flag** |
| most-connected brush | **root brush** |
| nB | **nB role token** |
| -nc variant | **-nc twin** |
| NE (alone) | **NE quadrant** |
| no pair | **unfilled quadrant** |
| not on your map | **unshown** |
| not-ISOM tile | **direct tile** |
| nP | **nP role token** |
| NW (alone) | **NW quadrant** |
| o (in prose) | **outer brush** |
| odd group | **right half** |
| optimized layout | **brush template** |
| outer stacks | **overhanging stack** |
| Outer → Inner | **transition** |
| outside this shape | **outside quadrant** |
| P | **parent brush**, **P role token** |
| pad | **pad isomLinks row** |
| painting | **brush sample** |
| pair | **transition pair**, **filled quadrant** |
| pair grid | **rect** |
| palette file | **WPE** |
| parent | **parent brush** |
| `parentEdge` | **parent transition** |
| Patch batch | **Patch brush template** |
| pattern | **brush sample** |
| piece | **tile pair**, **stack connector** |
| piece left | **left stack word** |
| piece right | **right stack word** |
| piece types | **stack connector** |
| Pit batch | **Pit brush template** |
| placeable tile pair | **tile pair** |
| placed | **direct tile** |
| plain pair | **tile pair** |
| plain terrain | **brush** |
| plain tiles | **brush** |
| platform (in prose) | **Space Platform** |
| radial update | **propagation** |
| Raised Floor batch | **Raised Floor brush template** |
| rare run | **rare slots** |
| rect edge | **rect side** |
| rect hash | **link key** |
| rectangle | **rect** |
| role | **group role** |
| root | **root brush** |
| row | **isomLinks row**, **map row**, **stack row** |
| sample | **brush sample** |
| scan 1 | **first propagation scan** |
| scan 2 | **second propagation scan** |
| scan 3 | **third propagation scan** |
| scene | **brush sample** |
| SE (alone) | **SE quadrant** |
| set | **brush sample** |
| sets | **Pattern tab** |
| shape (row kind) | **shape isomLinks row** |
| shape piece | **shape pair** |
| shape quadrant (as a group) | **shape group** |
| shared-brush pair | **transition pair** |
| Shore (as a batch) | **Basin brush template** |
| Shore (as a brush) | **shore** |
| Shore batch | **Basin brush template** |
| shore-under-cliff | **under-cliff** |
| side | **link side** |
| side (role) | **flank** |
| sig | **link signature** |
| solid | **brush**, **solid isomLinks row** |
| solid brush | **brush** |
| Space | **Space Platform** |
| special tile | **direct tile** |
| Speckle batch | **Speckle brush template** |
| stack alternative | **stack variant** |
| stack chain | **stack** |
| stack code | **stack connector** |
| stack connection | **stack connector** |
| stack piece | **stack pair** |
| stack value | **stack connector** |
| Stacks tab | **Pattern tab** |
| stamp | **brush sample** |
| step | **placement** |
| subtile | **slot** |
| SW (alone) | **SW quadrant** |
| t34 | **terrain type** |
| tall | **cliff transition** |
| template | **transition block template**, **shape template** |
| terrain pair | **tile pair** |
| `terrainTypeMap` (in prose) | **adjacency map** |
| tile (alone) | **map tile** |
| TL quadrant | **NW quadrant** |
| TL/TR/BR/BL (as quadrants) | **quadrant** |
| token | **role token** |
| `TopLeft` | **NW quadrant** |
| `TopLeft/TopRight/BottomRight/BottomLeft` | **quadrant** |
| `TopLeft_Bottom` | **NW bottom quadrant flag** |
| `TopLeft_Right` | **NW right quadrant flag** |
| `TopRight` | **NE quadrant** |
| `TopRight_Bottom` | **NE bottom quadrant flag** |
| `TopRight_Left` | **NE left quadrant flag** |
| TR quadrant | **NE quadrant** |
| transition type | **terrain type** |
| triangle | **quadrant** |
| twin (as high ground) | **high-ground counterpart** |
| Type 34 | **terrain type** |
| type 34 | **terrain type** |
| type index | **terrain type** |
| `typeMap` | **first-step table** |
| unset | **outside quadrant** |
| unused group (as a group kind) | **padding group** |
| up/down | **link**, **link side** |
| variant | **slot** |
| Visited | **Visited editor flag** |
| water or pit transition | **host transition** |

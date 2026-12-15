# Audit of the vanilla tilesets

What holds, and what doesn't, across every vanilla StarCraft tileset, from the ISOM point of view. These findings are the constraints behind [Tileset-FileFormat-Changes.md](../plans/Tileset-FileFormat-Changes.md) and [PyTILE-Redesign.md](../plans/PyTILE-Redesign.md). Terms (links, stack connectors, shapes, LinkIds) are explained in [ISOM.md](../docs/ISOM.md).

**Method.** The tileset files were extracted from the game MPQs into a tileset folder (`TILESET_DIR`). Each CV5 was read directly, then run through Chkdraft's isomLinks table builder with Chkdraft's own terrain-type table and adjacency map for that tileset. The painting test painted every brush onto every other brush, three runs each. Reachability of individual tile pairs is covered separately in [ISOM-Reachability.md](ISOM-Reachability.md).

This covers all 14 CV5 files: Badlands, Space Platform, Installation, Ashworld, Jungle, Desert, Ice and Twilight, plus the `-nc` twins of all except Space Platform and Installation. Each was checked with Chkdraft's own terrain-type table and adjacency map for that tileset.

**Holds in every tileset:**
- **CV5 groups:**
  - Terrain CV5 groups (all but doodads) all sit below 1024, and doodads start at exactly CV5 group 1024.
  - No CV5 group below 1024 has terrain type 1 (doodad), and CV5 group 0 is the null group.
- **Tile pairs:** in every tile pair, the left half and right half have identical terrain type, links, stack connectors and null-tile pattern. Group flags are the exception, below.
- **Brushes:** every brush has exactly one tile pair, with four equal soft links. Example: Desert CV5 group 2 is terrain type 2 Dirt with links `1,1,1,1`.
- **Links:**
  - Soft links in use are 1–37; every hard link 49–56 is used.
  - No value exceeds 63, and soft link 48 is never used, so the `>=48` / `>48` link key mismatch never triggers.
- **Stack connectors:**
  - The left stack word and right stack word (CV5 words 6 and 8) are always 0; stack top and stack bottom only use 0–3.
  - Every set of CV5 groups sharing a link key (16–38 per tileset) is told apart by stack top.
- **isomLinks tables:**
  - Every tileset builds with no unfilled quadrants, and every transition finds its outer and inner brush.
  - Borrowed quadrants (in JutInEast and JutInWest) are used by Badlands terrain type 28, Ashworld terrain types 13 and 14, and Jungle family terrain types 25, 26, 28, 29 and 30.
- **Shared tables:** Desert, Ice (Chkdraft's `Arctic`) and Twilight share Jungle's terrain-type numbering and adjacency map.
- **Painting test:** painting every brush onto every other brush (about 2,800 strokes in total) never produced a hole, i.e. a rect with no matching CV5 group.
- **Doodads:**
  - A doodad's CV5 groups are contiguous, one per map row it covers, and its height equals their count.
  - Sizes are within 1–16, with no megatiles beyond the doodad's width.
  - Ids are dense and appear in ascending order.
  - Every tileset has a 262,144-byte `dddata.bin`.

**Exceptions and corrections:**
- **Group flags can differ within a tile pair.** Installation CV5 groups 240/241 have group flags `0x0281` / `0x8281`; the right half alone has the special placeable group flag.
- **The null tile is a real megatile.** Space Platform's Space brush (CV5 group 2) has all slots set to megatile 0 and draws black space with it.
- **Terrain type 0 does not mean unused.**
  - CV5 group 1 (creep group flag `0x40`) is the creep group in every tileset.
  - Badlands, Ashworld and Installation also have 24, 54 and 32 other terrain type 0 CV5 groups with real megatiles, some walkable or high ground. These are direct tiles, placed as map tiles outside ISOM.
- **Mismatched stack slot counts.** Badlands has 24 `Dirt / Grass` stack connector joins between a 3-slot and a 5-slot CV5 group.

**`-nc` twins.**
- Their CV5 settings are identical to the regular files; only megatile references differ, and Ice-nc's CV5 is byte-identical to Ice's.
- The palettes differ only in roughly entries 1–22, the colour-cycling range, and the VX4/VR4 graphics differ.
- ISOM data is unaffected.

**Transition example (Desert):** CV5 group 36 is terrain type 34 with links `BR,BR,4,4` and stack top 1. CV5 group 38 is also terrain type 34, with links `1,1,BR,BR` and stack bottom 1, so CV5 group 36 stacks directly under CV5 group 38.

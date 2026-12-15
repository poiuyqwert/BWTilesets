# Where groups sit in the vanilla CV5 files

This study asks whether the vanilla tilesets place their CV5 groups in a fixed layout. Where do the brushes go, does each group role of a transition (diagonals, corners, faces, stacks, junctions) have its own area, and do those areas sit in set positions relative to each other and to their brushes?

**Short answer: yes, very strictly.** Every tileset uses the same five sections, in the same order. Every transition is one contiguous transition block that follows one of eight transition block templates in two families, the Flat family and the Cliff family. Every transition block template has the same internal sub-sections in a fixed order. The only tile pairs stored outside their transition's transition block are the under-cliff tile pairs, which are 16-group add-on transition blocks added after the main transition blocks.

Terms (soft and hard links, stack top/stack bottom, outer and inner brush) are explained in [ISOM.md](../docs/ISOM.md) §3–5. Group numbers below are CV5 group indices. Transition block templates are described by their **left halves** (the even CV5 groups), because the two halves of every tile pair are identical apart from group flags ([Vanilla-Tileset-Audit.md](Vanilla-Tileset-Audit.md)).

Paths are relative to the repository root.

---

## 1. Method and images

`tools/cv5_group_layout.py` reads the 8 base CV5 files from the folder of tileset files extracted from the game MPQs (`TILESET_DIR`) and gives each group a **group role** from its terrain type and links. It then cuts the terrain area into transition blocks: a transition block is a run of groups with the same transition's terrain type. Each transition block is reduced to a **transition block template** by rewriting every group's links:
- `o` is the transition's outer brush link and `i` its inner brush link. The outer and inner brush are found the way ISOM finds them, from the groups that fill EdgeNorthWest.
- Hard links keep their names (`BR`, `FR`, `LH`, …).
- Any other soft link is a **face link** `f1`, `f2`, …, numbered in order of first use within the transition block.
- Each rewritten group also keeps its stack top and stack bottom.

Transition blocks with identical layouts are counted as one transition block template, across all tilesets. The script prints everything this report states and also writes the images.

```bash
cd tools
python3 cv5_group_layout.py <tileset dir>
```

**Viewer.** Open [CV5GroupLayout.html](../site/prototypes/CV5GroupLayout.html), a self-contained page built by `tools/build_site.py group_layout` from the data this script writes. It shows one tileset at a time as a strip of its real megatiles: one column per CV5 group and one line of megatiles per slot. Only CV5 groups 0–1023 are shown: the doodads from 1024 on add nothing to the layout. The two halves of each tile pair therefore sit next to each other, so each slot's line of a tile pair shows its two map tiles as ISOM places them in a rect. Its features:
- one of the colour schemes below, laid over the megatiles; the "Colour overlay" slider runs from megatiles only (0%) to plain colour (100%);
- zoom (slider, or <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + wheel) up to 32×, where megatiles are full size, and sideways scrolling. The strip area is always exactly as tall as the strip at 32×, so zooming never moves the page and it never scrolls vertically;
- **Fit width**, which zooms so the shown groups exactly fill the strip's width (the zoom can then be fractional). It stays fitted when you change tileset, resize the window or toggle the next option, until you zoom by hand;
- **hide padding groups**, which ends the strip at the last group before the padding groups that run up to CV5 group 1023 (Badlands, for example, stops at 495);
- a full-size megatile panel for the hovered or pinned group: its tile pair as two columns, one slot's tile pair per line, then the hovered slot's tile pair at 2×, and that megatile at 4×;
- transition block labels in a ruler above the strip;
- the scheme's legend, with group or slot counts;
- a details panel for the hovered group: links (named after their brush or cliff transition), stack connectors, group flags, slots and megatile ids, transition block, transition block template offset and link signature, and the shape quadrants it fills.

Hovering highlights what is related in the current scheme. Clicking a group or a legend entry pins the highlight. The mouse wheel scrolls the strip sideways.

| Scheme | Colours | Hover highlights |
|---|---|---|
| Role | One hue per group role (table below). Neighbouring transition blocks and tile pairs alternate light/dark. | Every group with the same group role |
| Brush | One hue per brush. A transition takes the hue of its child brush, the one it adds to the brush tree; the shade is its group role. | A brush's tile pair and every transition using that brush, or a transition and its two brushes |
| Transition block template | One hue per transition block template (§4); the shade is the group role. | The same offset in every transition block using that transition block template |
| Stack | Stack connectors. Hue is the stack connector (1 blue, 2 green, 3 orange, mixed stack connectors in between); dark means stack bottom only, light means stack top only. | Groups of the same terrain type that can sit directly above or below |
| Stack partners | Where a stacked group finds the groups that can sit directly above or below it (matching stack connector and the same link on the shared link side): all in the neighbouring tile pair, one elsewhere in its transition block, or only in another transition block (§4.3). | Those groups, and which transition blocks they are in |
| Links | The four links instead of megatiles: columns 0–3 are the left link, 4–7 top, 8–11 right, 12–15 bottom. Outer brush link, inner brush link, own face link, another cliff transition's face link and each hard link have their own colour. | Groups with exactly the same four links (stack variants share a link key) |
| ISOM shape | Which shape quadrants (NW, NE, SE, SW quadrant) a group can fill (hue), and in how many of the 14 shapes (lightness). Groups with all soft links, and junctions (all links hard), are grey and dark red. | Groups of the transition block that fill the same shapes |
| Height / flags | Ground level from the group flags (hue), walkability (lightness) and buildability (saturation). | Groups with identical group flags |
| Slots | Common slots coloured by the group's common slot count; rare slots white. | Groups with the same common/rare counts |
| Megatile id | Megatile id as a gradient, per slot. | Every slot showing the same megatile |
| Megatile reuse | Per slot, the widest place the same megatile is used again: nowhere, the same group, the tile pair's other half, elsewhere in the transition block, or another transition block or brush. | Every slot showing the same megatile |

**Images.** The same colour schemes are also written as plain images, without megatiles, in `research/images/group_layout/<scheme>/`:
- `<tileset>.png` is 16 px tall (one pixel per slot), with one column per CV5 group from 0 to 1023 (no doodads). Each tile pair is two neighbouring columns, so it reads as a column of tile pairs as ISOM places them, one per slot.
- `<tileset>@4x.png` is the same uncut strip at 4×.
- `legend.png` is the scheme's legend.

Black means the slot holds megatile 0, the null tile, in every scheme except Links. Padding groups are therefore all black, and so is Space Platform's Space brush (CV5 group 2), which really is drawn with megatile 0.

![legend](images/group_layout/role/legend.png)

| Group role | Meaning |
|---|---|
| brush | A brush's tile pair: four equal soft links. |
| direct tile | Terrain type 0 with real megatiles, placed directly and not by ISOM. CV5 group 1, the creep group, is drawn brown. |
| diagonal | Transition group whose hard links are only `BL`/`TR`/`BR`/`TL`, with brush links on its other link sides. |
| corner | Transition group with an `FR` or `FL` link. |
| flank | Transition group with an `LH` or `RH` link and brush links. |
| face | Face row or foot row of a cliff stack: uses a soft link that is not a brush link, a face link (`f1`…`f4`). |
| under-face | A tile pair shaped like a diagonal, directly under a face row, with a face link on top, a brush link and `BL`/`BR`/`FL`/`FR` links (§4.2). |
| junction | All four links hard. Chkdraft places one on the rect where two shapes meet; it is in no isomLinks row. The Shape Templates page uses the same name. |
| under-cliff | Uses the face links of *another* cliff transition (§5). |

The Role scheme for every tileset, at 4×:

**Badlands**

![Badlands](images/group_layout/role/badlands@4x.png)

**Space Platform**

![Space Platform](images/group_layout/role/platform@4x.png)

**Installation**

![Installation](images/group_layout/role/install@4x.png)

**Ashworld**

![Ashworld](images/group_layout/role/ashworld@4x.png)

**Jungle**

![Jungle](images/group_layout/role/jungle@4x.png)

**Desert**

![Desert](images/group_layout/role/desert@4x.png)

**Ice**

![Ice](images/group_layout/role/ice@4x.png)

**Twilight**

![Twilight](images/group_layout/role/twilight@4x.png)

---

## 2. The five sections

Every tileset is laid out like this:

| # | Section | CV5 groups | Contents |
|---|---|---|---|
| 1 | Header | 0–1 | CV5 group 0 is the null group (terrain type 0, all slots 0). CV5 group 1 is the creep group. |
| 2 | Brushes | from 2 | One tile pair per brush, packed together. |
| 3 | Direct tiles | right after the brushes | Terrain type 0 tile pairs with real megatiles (all except Space Platform). |
| 4 | Transitions | until the last transition block | One transition block per transition, then the 16-group add-on transition blocks, then sometimes one more transition block. |
| 5 | Padding groups, doodads | to 1023, from 1024 | Padding groups: terrain type 0, all slots 0, up to CV5 group 1023. Doodads always start at exactly CV5 group 1024. |

| Tileset | Brushes | Direct tiles | Transitions | Padding groups | Doodads |
|---|---|---|---|---|---|
| Badlands | 2–21 (but 14–15 are direct tiles) | 14–15, 22–43 | 44–495 | 496–1023 | 1024–1664 |
| Space Platform | 2–21 | — | 22–605 | 606–1023 | 1024–1512 |
| Installation | 2–15 | 16–47 | 48–439 | 440–1023 | 1024–1264 |
| Ashworld | 2–17 | 18–47, 316–327, 356–367 | 48–431 | 432–1023 | 1024–1261 |
| Jungle, Desert, Ice, Twilight | 2–27 | 28–35 | 36–623 | 624–1023 | 1024–1577 / 1519 / 1414 / 1493 |

The Jungle family (Jungle, Desert, Ice, Twilight) have **identical layouts**: the same transition blocks at the same offsets with the same transition block templates. Only the art and slot counts differ. The CV5s of the `-nc` twins have the same layout and the same null tiles as their regular files.

Exceptions to the sections:
- **Badlands CV5 groups 14–15** are direct tiles inside the brush section, between Rocky Ground and Asphalt.
- **Ashworld** has 12 direct tiles after each of its two 28-group Shale transition blocks: CV5 groups 316–327 after terrain type 13 and 356–367 after terrain type 14. These are terrain type 0 with 4 slots each, the only direct tiles inside a transition section.

---

## 3. Brushes and the order of transition blocks

- Brushes are **not** stored in terrain-type order, nor in Chkdraft's brush sort order. (Ashworld happens to be in terrain-type order.)
- Walk the transition blocks in order from the root brush (the brush with the most transitions). Each transition block introduces one new brush. How that order compares with the order of the brushes' tile pairs differs per tileset:
  - **Badlands:** exactly the order of its brushes' tile pairs. High Dirt, Water, Grass, High Grass, Rocky Ground, Asphalt, Structure, Mud. Both lists start after Dirt.
  - **Jungle family:** the brushes' tile pairs list the low-ground brushes first, then their high-ground counterparts (Jungle, Rocky, Raised Jungle, Ruins, Temple, then High Jungle, High Ruins, …). The transition blocks keep each low-ground brush and its high-ground counterpart together instead: Jungle then High Jungle, Ruins then High Ruins, and so on.
  - **Space Platform, Installation and Ashworld** follow neither order.
    - Space Platform stores its four flat transitions first, then its cliff transitions.
    - Ashworld stores its two cliff transitions first, then its flat transitions.
    - Installation stores two cliff transitions, then three flat transitions, then its pit cliff transition (terrain type 15).
  - **Badlands and the Jungle family** also start with their two CliffReordered cliff transitions (§4).
- **High-ground counterparts sit next to each other.**
  - A transition and its high-ground counterpart (for example `Dirt / Grass` and `High Dirt / High Grass`) are always neighbouring transition blocks with the same transition block template. The one gap: Ashworld's Shale transitions, terrain types 13 and 14, have direct tiles between them.
  - Their terrain types are usually consecutive as well: Badlands 20/21, Jungle family 23/24, 25/26, 29/30, 32/33, Ashworld 11/12, 13/14.
  - Installation's `Substructure / Substructure Plating` (terrain type 10) and `Floor / Plating` (terrain type 11) follow the same pattern. So does Space Platform's `High Platform / High Plating` (terrain type 15), which sits just before `Platform / Plating` (terrain type 14).
- **The last brush is added last.**
  - Badlands' and the Jungle family's last brush tile pair is Mud / Dried Mud / Moguls (terrain type 4). Its transition (terrain type 22) is the last transition block, after the add-on transition block.
  - Ashworld's last brush, Broken Rock (terrain type 9), likewise has the last transition block (terrain type 15), after the add-on transition block.
  - In each case the brush and its transition are at the end of both lists, which suggests they were added after the rest of the file was laid out.

---

## 4. The transition block templates

Each transition block follows one of 8 transition block templates (below). They fall into two families: the **Flat family** (28 or 48 groups) and the **Cliff family** (72, or 88 with under-cliff tile pairs built in). Each name says what sets the transition block template apart from the base one of its family, and **Loose** always means the same groups with fewer stack connectors. In each family the transition block templates differ only in **stack connectors** or in **order**; their links never differ.

| Transition block template | CV5 groups | Family | Used by (terrain types) |
|---|---|---|---|
| FlatNoFlanks | 28 | Flat, no flank tile pairs | Badlands 28; Ashworld 13, 14; Jungle family 25, 26, 28, 29, 30 |
| Flat | 48 | Flat, corners and flanks stacked | Badlands 20, 21, 22; Jungle family 22, 23, 24 |
| FlatLoose | 48 | Flat, fewer stack connectors | Badlands 27; Space Platform 13–16; Installation 10, 11, 14; Ashworld 11, 12, 15 |
| Cliff | 72 | Cliff | Badlands 31; Space Platform 17, 18, 19, 21; Ashworld 16, 17; Jungle family 32, 33 |
| CliffReordered | 72 | Cliff, reordered | Badlands 34, 35; Jungle family 34, 35 |
| CliffLoose | 72 | Cliff, fewer stack connectors | Installation 12, 15 |
| CliffLooseStackedFlanks | 72 | Cliff, fewer stack connectors, stacked flanks | Installation 13 |
| CliffInlineUnderCliff | 88 | Cliff + another cliff transition's under-cliff tile pairs | Space Platform 20 |

### 4.1 Flat and FlatLoose, 24 tile pairs

Offsets are from the transition block start. Stack connectors are stack top/stack bottom, given as **Flat** first and then **FlatLoose**.

| Offset | Sub-section | Groups (links: left, top, right, bottom) | Stack connectors, Flat | Stack connectors, FlatLoose |
|---|---|---|---|---|
| +0 … +14 | **Diagonals**: 4 stacks of two stack rows, in the order BR, BL, TL, TR | `o,o,BR,BR` / `BR,BR,i,i`, `BL,o,o,BL` / `i,BL,BL,i`, `i,i,TL,TL` / `TL,TL,o,o`, `TR,i,i,TR` / `o,TR,TR,o` | 0/1 then 1/0 | same |
| +16 … +22 | **Corners**, FR then FL, each two stack rows | `o,o,BR,FR` / `o,FR,TR,o`, `BL,o,o,FL` / `TL,FL,o,o` | 0/2, 2/0, 0/3, 3/0 | all 0/0 |
| +24 … +30 | **Flanks**, LH then RH, each two stack rows | `i,i,LH,LH` / `i,LH,LH,i`, `RH,i,i,RH` / `RH,RH,i,i` | 0/2, 2/0, 0/3, 3/0 | all 0/0 |
| +32 … +46 | **Junctions** (all four links hard) | `BR,BR,TL,TL` `TR,BL,BL,TR` `BR,BR,LH,LH` `RH,BL,BL,RH` `TR,LH,LH,TR` `RH,RH,TL,TL` `RH,LH,LH,RH` `RH,RH,LH,LH` | 1/1 1/1 1/2 1/3 2/1 3/1 2/3 3/2 | 1/1 1/1 1/0 1/0 0/1 0/1 0/0 0/0 |

**FlatNoFlanks** is Flat without the 10 tile pairs that use LH or RH. It keeps the diagonals and corners, and only the first two junctions (`BR,BR,TL,TL` and `TR,BL,BL,TR`). These are exactly the transitions whose JutInEast and JutInWest shape quadrants ISOM has to borrow ([Vanilla-Tileset-Audit.md](Vanilla-Tileset-Audit.md): Badlands terrain type 28, Ashworld 13/14, Jungle family 25/26/28/29/30).

**Stack connectors have fixed meanings across all tilesets.**
- 1 is the plain stack row join.
- 2 is the join beside an FR or LH link.
- 3 is the join beside an FL or RH link.

### 4.2 Cliff, 36 tile pairs

The Cliff transition block template has the same five sub-sections as the Flat one. Its diagonals and corners gain face rows and foot rows, and one extra sub-section is added: the under-face tile pairs.

| Offset | Sub-section | Groups (Cliff's order) |
|---|---|---|
| +0 … +6 | **Lower diagonals**: BR and BL, two stack rows each | `o,o,BR,BR` 0/1, `BR,BR,i,i` 1/0, `BL,o,o,BL` 0/1, `i,BL,BL,i` 1/0 |
| +8 … +18 | **Diagonals with a cliff face**: TL and TR, three stack rows each (diagonal, face row, foot row) | `i,i,TL,TL` 0/1 → `TL,TL,f1,f1` 1/1 → `f1,f1,o,o` 1/0; `TR,i,i,TR` 0/1 → `f2,TR,TR,f2` 1/1 → `o,f2,f2,o` 1/0 |
| +20 … +30 | **Corners** FR and FL, each a corner plus a face row and a foot row | `o,o,BR,FR` 0/0, `f3,FR,TR,f2` 0/2, `o,f2,f2,o` 2/0, `BL,o,o,FL` 0/0, `TL,FL,f4,f1` 0/3, `f1,f1,o,o` 3/0 |
| +32 … +38 | **Flanks**, unstacked | `i,i,LH,LH` `i,LH,LH,i` `RH,i,i,RH` `RH,RH,i,i`, all 0/0 |
| +40 … +54 | **Under-face pairs**: BL and BR tile pairs shaped like diagonals, under a face row (face link on top) | `BL,f1,o,BL` 1/1, `o,f2,BR,BR` 1/1, `BL,f1,o,BL` 3/1, `o,f2,BR,BR` 2/1, then the same with FL or FR as the bottom link: 1/0, 1/0, 3/0, 2/0 |
| +56 … +70 | **Junctions**, the same 8 as the Flat transition block template | stack connectors 1/1 1/1 1/0 1/0 0/1 0/1 0/0 0/0 |

- Each cliff transition uses **four face links**: `f1`/`f2` for the face rows under the TL and TR diagonals, and `f3`/`f4` for the corners. The values are unique to each cliff transition and come in runs of four, e.g. Badlands terrain type 34 uses 30–33, terrain type 35 uses 34–37 and terrain type 31 uses 26–29.
- Face links never reuse a brush link's value.
  - Badlands, Installation, Ashworld and the Jungle family number all face links above their brush links: 26–37, 8–19, 9–16 and 18–37.
  - Space Platform interleaves them: brush links 1–8, 13 and 18, face links 9–12, 14–17 and 19–30.
- **CliffReordered** has exactly the same 36 tile pairs as Cliff in a different order:
  - every two-stack-row diagonal at +0 … +6 has its two stack rows swapped;
  - the TR diagonal's three stack rows come before the TL diagonal's;
  - RH comes before LH in the flanks;
  - the under-face tile pairs and junctions are reordered.
  - CliffReordered is used only by the `Dirt / High Dirt` cliff transition (terrain type 34) and the shore (terrain type 35) of Badlands and the Jungle family, i.e. the first two transition blocks of those files.
- **CliffLoose** (Installation terrain types 12 and 15) is Cliff with stack connectors 0/0 on the four lower diagonal groups (+0 … +6) and fewer stack connectors on the under-face tile pairs and junctions. **CliffLooseStackedFlanks** (Installation terrain type 13) is CliffLoose with its flank tile pairs, and the junctions that use LH or RH, stacked as in Flat. Plain Cliff's flanks are not stacked.
- **CliffInlineUnderCliff** (Space Platform terrain type 20, `Space / Platform`) is Cliff followed by 8 under-cliff tile pairs at +72 … +86. They are the under-cliff tile pairs of the `Platform / High Platform` cliff transition that stands on this shore, stored inside the host transition's transition block instead of in a separate add-on transition block (§5).

### 4.3 Stacks stay inside their sub-section

In the diagonal, corner and flank sub-sections, face rows and foot rows included, a stacked group's stack partner is always in the **neighbouring tile pair**:
- stacks of two stack rows are stored top stack row first (bottom stack row first for CliffReordered's lower diagonals);
- the three-stack-row diagonals and corners of a cliff transition are stored as consecutive tile pairs.

A **stack partner** is a group that can sit directly above or below: its stack connector matches, and it has the same link on the shared link side (the lower group's top link equals the upper group's bottom link). The Stack partners scheme colours every transition group by where its stack partners are, and the script prints the counts per group role. In every tileset:
- every stacked **diagonal**, **corner**, **flank** and **face** group has its stack partners in the neighbouring tile pair;
- every **under-face** group has its stack partners elsewhere in its transition block, never next to it;
- most stacked **junctions** do too; only a few have them in the neighbouring tile pair (6 in Badlands and in each Jungle-family tileset, 2 in Installation, none in Space Platform or Ashworld);
- every **under-cliff** group has its upper stack partners only in another transition block, the cliff transition standing on it. That includes Space Platform's under-cliff tile pairs stored inside their host transition's transition block;
- no stacked group lacks a stack partner.

So the under-face, junction and under-cliff groups connect stack rows of *other* sub-sections or transition blocks, and their position does not pair them.

---

## 5. Under-cliff tile pairs: the only groups outside their transition block

Host transitions need extra tile pairs where a neighbouring cliff transition comes down onto them ([ISOM-Reachability.md](ISOM-Reachability.md)). These are always 8 tile pairs with the same links. Here `f` is the cliff transition's face link on that half of the cliff, the one the face row under its TR or TL diagonal uses:

| Links | Stack connectors |
|---|---|
| `TR,f,f,TR` | 1/1, 2/1 |
| `f,f,TL,TL` | 1/1, 3/1 |
| `RH,f,f,RH` | 2/0, 1/0 |
| `f,f,LH,LH` | 3/0, 1/0 |

Their `f` links are face links **of the cliff transition above them**, not of their own transition. Each one belongs to the transition (the host transition) whose inner brush is the cliff transition's outer brush. Their position is predictable:

| Tileset | CV5 groups | Host transition | Cliff transition above | Stored |
|---|---|---|---|---|
| Badlands | 432–447 | terrain type 35, `Water / Dirt` | terrain type 34, `Dirt / High Dirt` | own add-on transition block, after the last cliff transition (terrain type 31), before the last brush's transition block (terrain type 22) |
| Jungle family | 560–575 | terrain type 35, `Water (Tar, Ice) / Dirt (Snow)` | terrain type 34, `Dirt / High Dirt` | own add-on transition block, after the last cliff transition (terrain type 33), before terrain type 22 |
| Ashworld | 368–383 | terrain type 17, `Magma / Dirt` | terrain type 16, `Dirt / High Dirt` | own add-on transition block, after the Shale transition blocks and their direct tiles, before terrain type 15 |
| Installation | 408–423 | terrain type 12, `Substructure / Floor` | terrain type 13, `Floor / Roof` | own add-on transition block, after every main transition block |
| Installation | 424–439 | terrain type 15, `Bottomless Pit / Substructure` | terrain type 12, `Substructure / Floor` | own add-on transition block, last |
| Space Platform | 214–229 | terrain type 17, `Low Platform / Platform` | terrain type 21, `Platform / High Platform` | own add-on transition block, after the flat transitions' transition blocks and before the first cliff transition (terrain type 21) |
| Space Platform | 374–389 | terrain type 20, `Space / Platform` | terrain type 21, `Platform / High Platform` | **inside** its host transition's transition block, as its last 16 CV5 groups (transition block template CliffInlineUnderCliff) |

- In every case the cliff transition's outer brush is the host transition's inner brush.
- Each add-on transition block has the host transition's terrain type, so ISOM sees two separate transition blocks of the same terrain type. In Badlands, for example, terrain type 35 is at CV5 groups 116–187 and again at 432–447.
- Every host transition is itself a cliff transition, with a Cliff-family transition block.
  - The host transitions into water or a pit (the parent transitions of the Basin brush template's brushes) use a Cliff-family transition block template with face links of their own, for the drop.
  - Installation terrain type 12 (`Substructure / Floor`) is an ordinary cliff transition, and also the host transition for the `Floor / Roof` cliff transition's under-cliff tile pairs.

---

## 6. Slots

- **Brushes** have the most variety. They use up to 13 common slots. Every tileset except Installation gives some brushes rare slots.
- **Within a transition block, every group usually uses the same slot count.**
- The exceptions are mostly the CliffReordered cliff transitions.
  - In terrain type 34, and in terrain type 35 except in Ice, the 4 flank groups use 3 slots and the last 2 junctions use 1.
  - Their other groups use 7 common and 5 rare slots in Badlands and Jungle, 7 + 1 in Desert and Twilight, and 6 + 0 in Ice.
- The other transition blocks with mixed counts are the Badlands flat transitions `Dirt / Grass` and its high-ground counterpart, terrain types 20 and 21 (4 groups with 3 slots, the rest with 5), Installation terrain type 12 and Space Platform terrain type 18.
- **Rare slots in transitions exist only in the CliffReordered transition blocks** (terrain types 34 and 35, and terrain type 35's add-on transition block) of Badlands, Jungle, Desert and Twilight. Space Platform, Installation and Ashworld have no rare transition slots at all.

---

## 7. What this means for custom tilesets and editors

- A tool can recognise a vanilla-style transition block from its first group and its length:
  - 28, 48 or 72/88 CV5 groups tells the family;
  - the stack connectors on the corner groups tell Flat from FlatLoose;
  - the order of the first two groups tells Cliff from CliffReordered.
- Matching any group against the transition block template table then gives its group role: diagonal, corner, flank, face, under-face or junction.
- A new transition laid out by copying a transition block template, with only the outer brush link, inner brush link and face link values changed, keeps the vanilla structure that ISOM's shape matching expects ([ISOM.md](../docs/ISOM.md) §4).
- Stack connectors 2 and 3 have fixed meanings (the join beside an FR or LH link, and the join beside an FL or RH link), so a new transition block should reuse them the same way.
- Under-cliff tile pairs are the one dependency between transition blocks. A new cliff transition whose outer brush is a host transition's inner brush needs a new 16-group add-on transition block for that host transition. The add-on transition block can go anywhere, as the vanilla files show, but it must use the new cliff transition's `f1`/`f2` face links.

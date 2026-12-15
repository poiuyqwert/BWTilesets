# ISOM reachability: which tile pairs painting can produce

ISOM painting picks tile pairs from the CV5 by matching links. This document collects what the experiments found about *which* tile pairs painting can actually produce, how easily, and what that means for previews, brush samples and tests. Terms are explained in [ISOM.md](../docs/ISOM.md). All experiments use Chkdraft's painting code on the vanilla tilesets.

---

## 1. Every vanilla tile pair is reachable

**Method** (`tools/t_cover.js`). For each tileset:
- 60 maps of 40 × 30 map tiles, each starting as a random brush;
- 250 random strokes per map (14,659–15,000 in total): a random brush, a random valid diamond, and a square footprint of brush size 1–3;
- after every stroke, record the left half of every tile pair on the map.

"Tile pairs" here means the left halves below CV5 group 1024 whose terrain type is greater than 1. Stack variants count separately; random slot choices don't.

| Tileset | Tile pairs | Reached by painting | Last new tile pair found at stroke |
|---|---|---|---|
| Badlands | 235 | 235 | 8,844 |
| Space Platform | 302 | 302 | 4,242 |
| Installation | 203 | 203 | 2,671 |
| Ashworld | 188 | 188 | 1,187 |
| Jungle / Desert / Ice / Twilight | 307 each | 307 | 8,844 |

- No vanilla tile pair is dead data: every one appears through ordinary painting.
- Some tile pairs are **hard to reach**. Badlands and the Jungle family needed close to 9,000 random strokes before the last one appeared, so these tile pairs only show up in quite specific arrangements (§3).
- The earlier audit painting test (every brush onto every other brush, about 2,800 strokes) never produced a **hole**, i.e. a rect with no matching CV5 group ([Vanilla-Tileset-Audit.md](Vanilla-Tileset-Audit.md)).

## 2. Nested rectangles miss about a third of the tile pairs

The navigator's **Map** view (`src/prototypes/navigator/overview.js`) paints each brush as a rectangle nested inside its parent brush, enlarging rectangles until every brush keeps some area of its own and every transition appears. Measured against §1:

| Tileset | In the Map view | Not in it | Not in it, by terrain type (terrain type: count) |
|---|---|---|---|
| Badlands | 154 / 235 | 81 | 35: 19 · 31: 14 · 34: 12 · 20, 21, 27: 8 each · 22, 28: 6 each |
| Space Platform | 189 / 302 | 113 | 20: 24 · 17: 22 · 18: 14 · 21: 13 · 19: 12 · 14, 15: 8 each · 13, 16: 6 each |
| Installation | 125 / 203 | 78 | 15: 24 · 12: 21 · 13: 12 · 11: 8 · 10, 14: 6 each · 4: 1 |
| Ashworld | 127 / 188 | 61 | 17: 24 · 16: 14 · 15: 7 · 11, 12: 6 each · 13, 14: 2 each |
| Jungle family | 216 / 307 | 91 | 35: 24 · 32, 33: 14 each · 34: 12 · 24: 8 · 23: 7 · 22: 6 · 25, 28, 29: 2 each |

A rectangle only ever produces its four straight borders and its four convex points. Nested rectangles never produce:
- **inward points and notches** (the JutIn shapes);
- **the Horizontal and Vertical strip shapes**;
- **many stack variants**, e.g. Twilight CV5 group 60, which only appears under a corner tile pair of a cliff transition;
- **transition contacts**, including all the under-cliff tile pairs (§3).

The largest gaps are always the cliff transitions: the Basin brush's parent transition (24 tile pairs not shown) and the building and high-ground cliff transitions. A complete overview therefore has to be built by **painting** for coverage, as the brush samples are ([Brush-Sample-Layouts.md](Brush-Sample-Layouts.md)), not by stacking rectangles.

## 3. Tile pairs that need a third brush

Most of a brush's tile pairs come from painting the brush on its parent brush alone. The exceptions are the **under-cliff tile pairs of the Basin brush template's brushes**. In every tileset, these outer brushes with 45 tile pairs (Water, Tar, Ice, Magma, Space, Low Platform, Bottomless Pit) have stack pairs that only appear where a cliff transition of a neighbouring brush comes down to the shore.

**Twilight example.** Water (terrain type 5) sits on Dirt (terrain type 2); High Dirt (terrain type 3) is another child brush of Dirt. The tile pairs at CV5 groups 560–574 (4 shape pairs and 4 stack pairs) need High Dirt.

- **There is always Dirt between Water and High Dirt.** They aren't neighbours in the brush tree, so ISOM always puts two transition diamonds between them: a `Dirt / High Dirt` cliff diamond next to the High Dirt, and a `Water / Dirt` shore diamond next to the Water.
- **The tile pairs appear only when those two transition diamonds touch.** That happens when the Water diamond is **exactly 3 diamond steps** from the High Dirt diamond, **below** it.
  - 2 steps or fewer: the later paint overwrites the earlier one.
  - 4 or more: a Dirt diamond separates them, giving the shore's ordinary tile pairs.
  - Below only, because a cliff transition's map tiles hang into the map row below (stack bottom 1), and the shore's tile pair under them must be an under-cliff tile pair with stack top 1. A cliff's upper border has no stack connectors.
- Water placements around a single High Dirt diamond (diamond offsets; +y is down):

| Water at | Tile pairs (CV5 group) |
|---|---|
| (−3, +3) / (+3, +3) | 564, 572 / 566, 574 |
| (−4, +2) / (+4, +2) | 568 / 570 |
| (−2, +4) / (+2, +4) | 560, 564 / 562, 566 |
| (−1, +5) / (+1, +5) | 560 / 562 |

- **Several Water diamonds around one cliff merge** into one shore and lose tile pairs (a full ring below one cliff only gave 560–566). Getting all 8 by hand takes three separate single-diamond cliffs: one with water at (±3, +3), one at (±4, +2) and one at (±2, +4).

**Evidence from the generated brush samples.** Removing a third brush's strokes from a generated brush sample and recounting shows how many tile pairs depend on it. For the outer brushes of shores, removing the cliff neighbour (High Dirt, High Platform, Floor) lost 8–11 tile pairs, and removing the small inner brush neighbour (Rocky Ground, Crevices, Mud) lost 1–3. Some other brushes also lost a few tile pairs, e.g. Twilight Crushed Rock lost 5 without Basilica and Ashworld Lava 3 without Broken Rock. But the Patch brush template's layout needs no third brush at all, so those losses came from how the generated brush samples happened to be packed. This is approximate, because removing strokes also changes the geometry around them. The brush template layouts confirm it: the Speckle and Patch brush templates use only the B and P role tokens, while the Basin brush template needs exactly one cliff neighbour ([Brush-Sample-Layouts.md §6](Brush-Sample-Layouts.md#6-results)).

## 4. Implications

- **Editors.** A preview or overview of a tileset should be painted for coverage, not laid out as rectangles. The brush template layouts show every tile pair of a brush in 2–216 map tiles.
- **Validation.** "Is this CV5 group reachable?" can't be answered from a brush-on-parent-brush test alone. A checker must include transition contacts with a third brush, or use a painting search like §1.
- **Tests.** The layouts (or a fixed-seed random painting run) exercise hard-to-reach tile pairs, stack walking and transition contacts in a small map. That makes them good fixtures for a Python port.
- **Custom tilesets.** A new tileset that follows the vanilla transition block templates inherits these properties. In particular, each host transition needs under-cliff tile pairs for every cliff transition that can stand on it, or painting will fall back to the host transition's ordinary tile pairs there.

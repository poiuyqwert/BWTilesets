# PyTILE: improving it, or building a new tileset editor

This document gathers the PyTILE design work from the ISOM research. It covers two paths:

- **Incremental:** changes to today's PyTILE that give the ISOM parts of a CV5 group proper editors (§3).
- **From scratch:** a new tileset editor organised around terrain, tile pairs and doodads instead of raw groups (§4–§7).

Background: [Vanilla-Tileset-Audit.md](../research/Vanilla-Tileset-Audit.md), [ISOM-Reachability.md](../research/ISOM-Reachability.md) and [Brush-Sample-Layouts.md](../research/Brush-Sample-Layouts.md). The format changes both paths depend on are in [Tileset-FileFormat-Changes.md](Tileset-FileFormat-Changes.md) (referred to as **FF §n** below). How ISOM works is in [ISOM.md](../docs/ISOM.md) and [ISOM.html](../src/explainers/ISOM.html). The prototypes referred to are built into `site/prototypes/`.

Paths: `pyms/` is `PyMS/PyMS/`.

---

## 1. What is wrong with PyTILE today

- **ISOM data is presented as unknowns.** The group editor has "Edge Types*" and "Piece Types*" panels of raw integers, the links and stack connectors (`pyms/PyTILE/PyTILE.py:346-359`), with the tooltip "Unsure if StarEdit actually uses these". The right link's tooltip says "to the left", and the Piece Types description doesn't match what map editors do with the stack connectors.
- **The Type entry gives no terrain type names.** Its tooltip calls 0 "unused/unplaceable", but terrain type 0 is "not part of ISOM" (the creep group, direct tiles).
- **Everything is a group.** Terrain and doodads share one megatile-group palette. A rect of terrain is really a *tile pair* of groups, and a doodad is really *several consecutive* groups, but neither is shown that way.
- **Relationships are invisible.** Which brushes border which, which tile pairs fill a transition's 14 shapes, and which groups stack into a cliff's face rows can't be seen anywhere.
- **No way to see the result.** Nothing shows what painting with the tileset would produce, which is the only end-to-end test of its ISOM data.
- **Building a new tileset is impractical.** Import/export works on graphics sheets and settings text for ranges of ids, not on a tileset as a whole.

## 2. Constraints any editor must respect

These come from the audit of all vanilla tilesets; FF §2 has the full list.

- Terrain is edited as **tile pairs** (even CV5 group = left half, odd = right half, same slot number). Settings are shared, but **group flags can differ per half**.
- **Group numbers never change silently**: maps store `16 × CV5 group + slot`.
- **Terrain type 0 is not "unused"**, and **megatile 0 (the null tile) is a real megatile**.
- The **terrain-type table is fixed per tileset kind** and hardcoded in map editors. A tileset only gets ISOM painting by being laid out like one of the 8 vanilla tileset kinds.
- `-nc` twins share all settings with their regular tileset; only art and palette differ.

---

## 3. Incremental path: changes to today's PyTILE

These are [ISOM.md §9b–§9e](../docs/ISOM.md#9b-replace-the-edge-types--piece-types-panels-in-the-group-editor), summarised. They need FF §3.1–§3.4.

| Step | Change | Depends on |
|---|---|---|
| Group editor | Replace the Edge/Piece panels with an **ISOM** panel: a named Terrain Type dropdown (`0 – Not ISOM`, `1 – Doodad`, brush names, `Transition 34 (Dirt / High Dirt)`); link dropdowns (`None`, `Soft n`, `BL (49)` … `RH (56)`); Stack top/Stack bottom with "stacks under / over" group lists; a Tile pair label with an **Apply to tile pair** button; a read-only **shape quadrant** label ("Transition 34 · EdgeNW NE shape quadrant"). Fix the tooltip typo, rename the copy-settings categories, rewrite `Help/Programs/PyTILE/Tile_Groups.md` and `Help/Files/Tilesets/CV5.md`. | FF §3.1, §3.2 |
| Validation report | Run the ISOM analysis and list issues in a `UI.ReportList`; double-click selects the group. | FF §3.3 |
| ISOM Browser | A dialog modelled on `Placeability.py`: terrain types on the left, a 14-shape grid per transition on the right, a Stacks view of cliff stacks, double-click to select a group. | FF §3.3 |
| Sandbox | A small paintable map rendering the tileset's own megatiles. | FF §3.4 |

This path is the least disruptive and can ship step by step. It doesn't address the "everything is a group" problem.

---

## 4. From scratch: organising the editor

### 4.1 Workspaces

Three options were considered:

- **A. One tab per kind of thing:** Brushes · Transitions · Doodads · Direct tiles · Art library · Check · Preview. Simple, but a transition only makes sense next to the two brushes it joins, and a single tab hides that.
- **B. A terrain navigator plus tabs.** One **Terrain** workspace with a navigator of brushes and transitions; everything else in its own tab. **Recommended.**
- **C. Document style:** one canvas with IDE-like panels. The most flexible, the most work, and a poor fit for Tk.

With option B the top level is:

| Workspace | Covers |
|---|---|
| **Terrain** | Navigator → Brush editor / Transition editor / Stack editor |
| **Doodads** | One entry per doodad (w × h), not per group |
| **Direct tiles** | Terrain type 0 tile pairs: the creep group and direct tiles, labelled "not ISOM" |
| **Art library** | Megatiles, minitiles, palette, where-used |
| **Check** | Live validation list, with an issue count always visible |
| **Preview** | ISOM painting sandbox |

### 4.2 The terrain navigator: views explored

**Prototype:** [TerrainNavigator.html](../site/prototypes/TerrainNavigator.html). It loads all 8 tilesets and has seven interchangeable navigator views over the same brush and transition editors. Findings from using it:

| View | What it is | Verdict |
|---|---|---|
| **Graph** | Brushes as boxes, transitions as connections, laid out from the root brush | Shows structure well, needs a custom canvas. Line style marks transitions with stacks. |
| **Diamonds** | The same tree top-to-bottom, each brush and transition drawn as an ISOM diamond of real megatiles | Attractive, but large. |
| **Map** | One generated map containing every brush and transition, nested as rectangles; hover names, click opens | The most intuitive to explore, but **incomplete**: rectangles never produce JutIn notches, strip shapes, many stack variants or transition contacts. It shows only ~62–70% of the tile pairs painting can produce (e.g. Twilight 216 of 307; see [ISOM-Reachability.md §2](../research/ISOM-Reachability.md#2-nested-rectangles-miss-about-a-third-of-the-tile-pairs)). |
| **Matrix** | Brush × brush grid; each entry holds the transition, or how many steps apart the brushes are and what painting goes through | Best for spotting which brushes can't meet directly. |
| **Outline** | Collapsible list brush → transition → brush | Maps directly onto a Tk `Treeview`; the cheapest to build. |
| **Gallery** | Cards: brushes, then transitions grouped by outer brush | The "brushes / transitions" tab idea as one view. |
| **Brushes** | A tree of brushes only. Each brush shows its brush sample, painted on its parent brush, that contains **every** tile pair of its parent transition; hover/click diamonds to open the brush or transition at that shape. The root brush's brush sample is all base brush. | Best for "show me everything this brush can produce". Each transition belongs to exactly one brush (its child brush), so nothing is shown twice. |

**Recommendation:** an Outline-style tree (cheap in Tk) whose brush entries open a **Brushes-style brush sample** in the editor pane, with Matrix as a secondary view for reachability. The Graph view is worth it only if a custom canvas widget is planned anyway.

### 4.3 Brush samples: use the brush template layouts

The Brushes view first used generated brush samples: a greedy search over random candidate brush samples, up to 76 × 51 map tiles. **Prototype:** [IsomSamplePainter.html](../site/prototypes/IsomSamplePainter.html) was built to paint smaller ones by hand, with a live checklist of which tile pairs are shown on the map. It also has a tab showing the generated brush sample with the same checklist, export/import, and import of the optimizer's layout files.

What painting brush samples taught:

- A brush's **tile pair list** is its own tile pair plus every tile pair of its parent transition, split into *shape pairs* (fill a shape quadrant) and *stack pairs* (only reachable by continuing a stack from the stack row above).
- **Some tile pairs need a third brush.** The under-cliff tile pairs of every Basin brush template brush only appear where a cliff transition of a neighbouring brush comes down to the shore. In Twilight, Water and High Dirt always have a diamond of the cliff transition and a diamond of the shore between them. The under-cliff tile pairs appear only when the Water diamond is exactly **3 diamond steps below** a High Dirt diamond: closer and the later paint overwrites the earlier, further and Dirt alone separates them. Several Water diamonds around one cliff merge and lose tile pairs, so three separate cliffs are needed.
- The simulated-annealing optimizer (`tools/`, described in [Brush-Sample-Layouts.md](../research/Brush-Sample-Layouts.md)) then found minimal layouts for every brush. It groups them into **7 brush templates, each sharing one layout** expressed in role tokens (FF §3.7):

| Brush template | Map | Brushes |
|---|---|---|
| Root (root brushes) | 2 × 1 | 8 |
| Speckle (12 shape pairs + 2 stack pairs) | 8 × 5 | 23 |
| Patch (16 + 8) | 10 × 9 | 26 |
| Plateau (20 + 16, inner) | 14 × 9 | 18 |
| Pit (20 + 16, outer) | 14 × 10 | 1 |
| Raised Floor (20 + 24, inner) | 18 × 11 | 1 |
| Basin (20 + 24, outer) | 18 × 12 | 9 |

For comparison, the generated Twilight Water brush sample was 68 × 50 (3,400 map tiles) and the first hand-painted one 70 × 24; the Basin brush template's layout is 216 map tiles. An editor should replay these layouts for its brush samples. They are small enough to show every tile pair at a readable zoom, and resolving role tokens through the brush tree makes them work for any tileset laid out like a vanilla tileset kind.

---

## 5. From scratch: the editors

Most of these appear, read-only, in `TerrainNavigator.html`.

**Brush editor**
- The tile pair as one 64 × 32 unit, with a 16-column slot strip marking common slots, the null tile gap and rare slots.
- The brush link named automatically ("Dirt surface"); LinkId and ISOM value shown read-only from the tileset kind's terrain-type table.
- Group flags edited per half, "same on both halves" by default.
- A tiling preview using the real common/rare choice (1 in 20 rare), with Re-roll.
- The brush's brush sample (§4.3) and its transitions, each saying whether this brush is the outer or inner brush.

**Transition editor**
- A **shape matrix**: the 14 shapes rendered in context, each shape quadrant showing its matched tile pair. Unfilled, ambiguous and **borrowed** quadrants are marked: JutInEast and JutInWest shape quadrants filled from Edge shapes, e.g. Twilight `Crushed Rock / Flagstones`.
- Dropping a tile pair onto a shape quadrant writes the shape template's hard links.
- An editable per-shape diagram of arms and LinkIds (the diamond anatomy from ISOM.html).
- Sub-tabs as in the prototype: **Shapes**, **Stacks**, **Pairs** (each tile pair with its links, stack connectors and how many shape quadrants it fills).

**Stack editor**
- A column view of each stack with the stack connectors between stack rows.
- Stack variants: groups that share a link key, listed with the stack top that tells them apart.
- A warning when stacked groups have different slot counts (Badlands has 24 cases in Grass and Dirt transitions).

**Doodad editor**
- The whole w × h doodad, with the placeability grid overlaid. This replaces the Placeability dialog.
- Overlay sprite/unit, name from `stat_txt.tbl`, doodad flags.
- Group allocation handled by the model layer (FF §3.5): find a free run of `height` groups and grow or shrink it.

**Direct tiles**
- Terrain type 0 tile pairs, the creep group first, edited like brushes without links or stack connectors, never reported as unused.

**Art library**
- Where-used for every megatile and minitile; a duplicate finder that also catches flipped minitiles; minitile flags painted as overlays; the palette with the colour-cycling range marked; `-nc` twin art next to each other.

**Preview**
- The painting sandbox: pick a brush, paint, step through a stroke, and overlay ISOM values, links and LinkIds. `ISOM.html` §8 shows the step-through, and `IsomSamplePainter.html` shows painting with map border resizing, undo, crop and a tile pair checklist.
- One click away from every other editor ("preview this transition").

---

## 6. From scratch: features across the editor

- **Tileset kind chosen up front**: guessed from the file name, overridable (FF §3.2). It decides the terrain-type table, brush names and transition names.
- **Stable group numbers**; "Compact" is a separate command with a warning.
- **-nc twin groups**: a tileset and its `-nc` twin open together; settings edited once, art and palette per twin.
- **Consistent value styling**: group numbers, ISOM values, links, LinkIds, stack connectors and slots each get their own look everywhere, with hover reminders, as in `ISOM.html`.
- **Cross-links**: every group, megatile, brush, transition and shape quadrant reference is clickable. Back/Forward history and a breadcrumb trail, as in the navigator prototype.
- **Undo/redo** across all workspaces, with descriptive entries ("Set links of tile pair 38").
- **Continuous checking** feeding the Check workspace, every issue linking to its location.
- **Soft link names**, derived from the brush that owns each soft link and editable, stored in editor config since the format can't hold them.
- **Whole-tileset import/export** using the package format (FF §3.6), and "new tileset from kind".

---

## 7. From scratch: architecture

- **Data:** the model layer (FF §3.5) for editing, the ISOM module (FF §3.3) for analysis and the brush tree, painting (FF §3.4) for brush samples and preview. The editor never touches raw CV5 words except in an "Advanced / raw" view.
- **UI toolkit:** stay on Tk/UIKit for consistency with PyMS. Everything prototyped is a tree, lists, canvases of megatile images and simple vector overlays, all doable in Tk. The graph and diamond views are the only ones that need real custom drawing.
- **Rendering:** megatile previews go through a cache of `PhotoImage`s keyed by megatile, like `megatile_to_photo` today, but living in the UI package (FF §5).
- **Reference implementation:** `src/core.js` (ISOM tables, painting, tile conversion), `src/prototypes/navigator/views.js` / `nav.js` (navigator views and editors) and `src/prototypes/painter/painter.js` (brush sample painting, tile pair checklist, layout import).
- **Tests:** UITests per workspace (navigation follows selection, editors round-trip raw values, Check issues select their location), on top of the FileFormats tests in FF §4.

---

## 8. Decisions to make

1. **Path:** incremental (§3), from scratch, or incremental first while the model layer is built.
2. **Navigation:** option B (navigator plus tabs) or option A (flat tabs), and which navigator view (§4.2).
3. **New app or replace:** a new editor beside PyTILE avoids breaking users but means two editors for a while.
4. **`-nc` twins:** support -nc twin groups from the start, or later.
5. **Custom terrain tables:** skip, or design the table as data now (FF §5).

## 9. Suggested roadmap (from scratch)

1. **Foundation:** FF §3.1–§3.5 with round-trip, ISOM and layout-coverage tests. No UI.
2. **Main window:** workspaces, the Terrain navigator, Brush editor, Direct tiles, and the Check panel.
3. **Terrain editing:** Transition and Stack editors, with brush samples from the brush template layouts.
4. **Doodads and art:** Doodad editor and Art library.
5. **Preview** sandbox.
6. **Package** import/export and "new tileset from kind".
7. **-nc twins and polish:** `-nc` twin groups, value styling, Help docs.

## Appendix: prototype index

| Prototype | Where | Shows |
|---|---|---|
| ISOM explainer | [`src/explainers/ISOM.html`](../src/explainers/ISOM.html) | How ISOM works, step by step, on real Twilight data. Section 8 is a paint-and-step sandbox. |
| Terrain navigator | [`site/prototypes/TerrainNavigator.html`](../site/prototypes/TerrainNavigator.html) | Option B workspace: 7 navigator views, read-only Brush and Transition editors, tileset switching, Back/Forward. |
| ISOM sample painter | [`site/prototypes/IsomSamplePainter.html`](../site/prototypes/IsomSamplePainter.html) | Paint a brush sample with a live tile pair checklist; compare with the generated brush sample; export/import maps; import optimized layouts. |
| Painter maps | `data/maps/` | Twilight Water: the first hand-painted map (70 × 24) and two optimizer results (20 × 14, 18 × 12); the Badlands High Dirt sample used by the Shape Templates Pattern tab. |
| Brush template layouts | `data/optimizer/layouts/` | One layout in role tokens per brush template, with the brushes it was verified on. |
| Sources | `src/`, `tools/`, `data/` | Everything needed to rebuild the pages and rerun the generator and optimizer (see the [README](../README.md)). |

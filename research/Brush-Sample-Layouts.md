# Minimal brush sample layouts

A **brush sample** is a small map that shows every tile pair a brush can produce where it meets its base brush. This document records how the smallest known brush samples were found for every brush of every vanilla tileset: the brush templates, the role-token layout format, the optimizer, the results and how to rerun it.

Related: [ISOM-Reachability.md](ISOM-Reachability.md) explains *why* some tile pairs are hard to produce. [PyTILE-Redesign.md §4.3](../plans/PyTILE-Redesign.md#43-brush-samples-use-the-brush-template-layouts) and [Tileset-FileFormat-Changes.md §3.7](../plans/Tileset-FileFormat-Changes.md#37-brush-sample-layouts-as-data) describe how editors and tests could use the layouts.

Paths are relative to the repository root.

---

## 1. Definitions

- **Brush tree.** Every page and script uses the same brush tree. The root brush is the brush with the most transitions (Dirt in Twilight, Platform in Space Platform). The brush tree is built breadth-first, visiting neighbours in brush sort order. Each brush other than the root brush has a **parent brush** P and a **parent transition** (the transition between it and P).
- **Base brush.** A brush sample starts as a map filled with P, its base brush, and the brush B is painted on top. The root brush's brush sample is all base brush.
- **Tile pairs of a brush.** B's own tile pair, plus every tile pair whose left half's terrain type is B's parent transition. They split into:
  - **shape pairs**, which fill at least one shape quadrant of the transition's 14 shapes;
  - **stack pairs**, which fill no shape quadrant and only appear by continuing a stack from the stack row above (stack top ≠ 0).
- A transition's tile pairs are counted only in the brush sample of its child brush. The root brush's other transitions appear in their own child brushes' brush samples, so each tile pair is shown exactly once.

## 2. How the brush samples got smaller

| Stage | Twilight Water brush sample | Map tiles |
|---|---|---|
| Generated brush sample in the navigator: greedy set cover over random candidate brush samples, a hunt phase for unshown tile pairs, then packing | 68 × 50 | 3,400 |
| Hand-painted in [IsomSamplePainter.html](../site/prototypes/IsomSamplePainter.html) (`data/maps/isom-Twilight-Water-70x24.json`). The shore's diagonal tile pairs appeared 11–22 times each, under-cliff tile pairs once each, and 226 of 352 placements were outside the map, left over from cropping. | 70 × 24 | 1,680 |
| Single-brush simulated annealing, first good result (`data/maps/…-20x14-optimized.json`) | 20 × 14 | 280 |
| Same, second seed (`data/maps/…-18x12-optimized.json`), later the Basin brush template's layout | 18 × 12 | 216 |

Across all tilesets the generated brush samples ranged from about 14 × 17 map tiles for brushes with simple parent transitions to 76 × 51 for Basin brush template brushes, with their under-cliff tile pairs.

## 3. Brush templates

Brushes with the same kind of parent transition should be able to share one layout, so the optimizer only has to solve one representative per brush template. The brush template key (`tools/batches.js`) is:

- whether B is the **outer brush** (lower, e.g. water) or the **inner brush** (raised or inset) of its parent transition, and
- the number of **shape pairs** and **stack pairs** of that transition.

| Brush template | Key | Tile pairs | Brushes | Representative |
|---|---|---|---|---|
| Root | root | 1 | 8 | Twilight Dirt |
| Speckle | inner, 12 shape pairs + 2 stack pairs | 15 | 23 | Twilight Crevices |
| Patch | inner, 16 + 8 | 25 | 26 | Twilight Mud |
| Plateau | inner, 20 + 16 | 37 | 18 | Twilight High Dirt |
| Pit | outer, 20 + 16 | 37 | 1 (Space Platform Rusty Pit) | — |
| Raised Floor | inner, 20 + 24 | 45 | 1 (Installation Floor) | — |
| Basin | outer, 20 + 24 | 45 | 9 | Twilight Water |

Full member lists are in [batches.md](batches.md) and `data/generated/batches.json`. The key is a heuristic. Verification against every member (§5) is what decides whether a brush template really shares a layout, and the Plateau brush template needed a second optimizer round to make it so.

## 4. Role tokens

A layout is a list of single-diamond clicks `[x, y, token]` painted in order on a W × H map that starts filled with P. Role tokens name roles, not specific brushes, so one layout can run in any tileset:

| Role token | Meaning |
|---|---|
| `B` | the brush |
| `P` | its parent brush, the base brush |
| `nP:in:<n>`, `nP:out:<n>` | a brush next to P (not B) that is the inner or outer brush of its transition with P, and has `n` tile pairs |
| `nB:in:<n>`, `nB:out:<n>` | the same for brushes next to B (not P) |

Resolving a role token for a given tileset and brush (`tools/roles.js`): use an exact match if there is one. Otherwise use the same relation, inner or outer, with the closest tile pair count. When several brushes match, try them in sort order; verification tries up to 64 combinations and keeps the best. For example, Twilight Water's `nP:in:37` is High Dirt. Installation has no neighbour of Substructure that is an inner brush with 37 tile pairs, so Bottomless Pit falls back to Floor (`nP:in:45`).

## 5. The optimizer

**Search** (`tools/batch_opt.js`): simulated annealing over the ordered click list, on a fixed map size.

- **Moves:** add a click (30%), delete one (20%), move one by one diamond step (25%), change a click's role token (15%), swap two clicks (10%).
- **Palette:** B weighted ×3, P, and every neighbour role token of the representative.
- **Score:** tile pairs shown summed over all targets × 100, minus the number of clicks. Coverage dominates, and ties go to fewer clicks.
- **Temperature:** 60 × 0.002^(iteration / iterations).

**Resumable state.** Each job is one brush template, map size and seed, saved to `data/optimizer/progress/<batch>/<W>x<H>_s<seed>.json` every 250 iterations and on SIGINT/SIGTERM. The file holds the iteration, RNG state, current and best layout, targets, per-target coverage and elapsed time. Running the same command again resumes; a larger iteration count extends a finished job; extra `tileset/brush` arguments add targets.

**Orchestration** (`tools/run_batches.js`), per brush template without a layout file:

1. **Size search.** Run the starting sizes with seeds 1 and 2, six jobs at a time. From the smallest complete size, try (W−2, H), (W, H−1), (W, H−2) and (W−2, H−1). Repeat until no smaller size completes. If nothing completes, grow by 2 × 2.
2. **Verify** the smallest complete layout against every member brush of the brush template, using role resolution.
3. **Resume with failures.** If some members fall short, add them as targets to the same job and extend it by another full run of iterations, up to 4 rounds. Then try the next complete size.
4. **Write** `data/optimizer/layouts/<batch>.json`. If no size works for every member, write the best partial layout with a `failsFor` list.

| Brush template | Iterations per job | Starting sizes |
|---|---|---|
| Speckle | 8,000 | 8×6, 6×6, 6×4, 4×4 |
| Patch | 15,000 | 10×8, 8×8, 8×6, 6×6 |
| Plateau, Pit | 30,000 | 14×10, 12×10, 12×8, 10×8 |
| Raised Floor | 40,000 | 18×12, 16×12, 16×10, 14×10 |
| Basin | — | seeded with the single-brush 18 × 12 result, verified only |

## 6. Results

| Brush template | Layout | Map tiles | Clicks | Role tokens used | Best smaller attempts | Works for |
|---|---|---|---|---|---|---|
| Root | 2 × 1 | 2 | 0 | — | — | 8 / 8 |
| Speckle | 8 × 5 | 40 | 4 | B, P | 6 × 5: 14/15, 8 × 4: 12/15 | 23 / 23 |
| Patch | 10 × 9 | 90 | 9 | B, P | 10 × 8: 24/25, 10 × 7: 24/25, 8 × 9: 23/25 | 26 / 26 |
| Plateau | 14 × 9 | 126 | 11 | B, P, `nP:in:25`, `nP:out:45` | 12 × 10: 35/37, 12 × 9: 35/37, 14 × 8: 34/37 | 18 / 18 |
| Pit | 14 × 10 | 140 | 11 | B, P, `nP:in:25`, `nP:out:45` | 12 × 10: 36/37, 14 × 9: 36/37 | 1 / 1 |
| Raised Floor | 18 × 11 | 198 | 12 | B, P, `nB:in:37`, `nP:out:45` | 16 × 11: 44/45, 16 × 12: 43/45 | 1 / 1 |
| Basin | 18 × 12 | 216 | 15 | B, P, `nP:in:37` | 16 × 12: 43/45, 16 × 10: 42/45 (single-brush runs) | 9 / 9 |

Observations:

- **The Speckle and Patch brush templates need no third brush.** Their layouts paint only B and P, so they transfer to every tileset unchanged.
- **The Plateau brush template needed the resume step.** The first 14 × 9 layout covered the High Dirt–style cliff transitions, but only 20/37 for the building cliff transitions (Temple, Compound, Outpost, Basilica, Structure, Elevated Catwalk and their High versions) and 31/37 for Installation Roof. Adding those 11 brushes as targets and running 30,000 more iterations (about 5 minutes) gave a single 14 × 9 layout covering all 18.
- **Seeds matter at the smallest sizes.** The Pit brush template's 14 × 10 and the Raised Floor brush template's 18 × 11 were each found by only one of two seeds; the Plateau brush template completed at 12 × 11 with one seed and not the other. More seeds could shrink these by a map row or two.
- **Run times** on a loaded laptop, six jobs in parallel: Speckle brush template 30–50 s per job, Patch brush template 2–5 min, Plateau and Pit brush templates 15–20 min, Raised Floor brush template 30–40 min. The whole run took about 6 hours.
- **Which neighbours the layouts use:** the Basin brush template needs a cliff transition next to the base brush (High Dirt), for the under-cliff tile pairs ([ISOM-Reachability.md §3](ISOM-Reachability.md#3-tile-pairs-that-need-a-third-brush)). The Plateau and Pit brush templates paint a small inner-brush neighbour of the base brush (e.g. Mud) and an outer-brush neighbour with 45 tile pairs (e.g. Water). The Raised Floor brush template paints its own child brush Roof, and Bottomless Pit.

## 7. File formats

**`data/optimizer/layouts/<batch>.json`** (`format: "isom-optimized-layout"`, version 1; the files keep the older names, so the Root, Plateau and Basin brush templates' layouts are `Field.json`, `Cliff.json` and `Shore.json`):

| JSON key | Meaning |
|---|---|
| `batch`, `key`, `pieces` | Brush template name, brush template key, tile pairs per brush |
| `w`, `h`, `tiles` | Map size in map tiles |
| `clicks` | `[x, y, token]` diamond clicks, in painting order |
| `roles` | Plain-language meaning of each role token used |
| `source` | The progress file the layout came from |
| `worksFor`, `failsFor` | One entry per tested brush: `tileset`, `label`, `brush`, `parent`, `pieces` (e.g. `"37/37"`), `mapping` (role token → brush name), and `strokes` (the clicks resolved to that tileset's brushes, one click per stroke) |

`IsomSamplePainter.html` imports these files directly. If the layout lists the open brush it loads at once; otherwise it shows a picker of the listed brushes.

**Painter map files** (`format: "isom-sample-painter"`): `tileset`, `brush`, `w`, `h` and `strokes` (a list of strokes, each a list of `[x, y, brushId]`), plus informational keys (`brushName`, `field` (the base brush), `transition`, `pieces`).

## 8. Rerunning and extending

```bash
cd tools
node batches.js                       # recompute brush templates
node run_batches.js                   # every brush template without a layout file
node run_batches.js Pit "Raised Floor"
node batch_opt.js Pit 12 10 3 30000   # a single extra job (seed 3)
```

- To redo a brush template, delete its `data/optimizer/layouts/` file. Existing progress files are resumed rather than restarted, so for a fresh search use new seeds or remove that brush template's progress folder.
- Ideas not tried yet: more seeds at the smallest failing sizes; non-rectangular cost (count only painted map tiles); allowing brush sizes larger than 1 as moves; a portable layout for custom tilesets that reuse a vanilla layout.

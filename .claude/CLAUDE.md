# CLAUDE.md

## Purpose

This repository holds the research on StarCraft tilesets and ISOM terrain painting behind PyMS's tileset format (`FileFormats/Tileset`) and tileset editor (PyTILE). It covers how ISOM works (from Chkdraft's code), what holds across the vanilla tilesets, browser prototypes of a new tileset editor, and the minimal brush sample layouts. The writing is in markdown. Every markdown file, the explainers and the prototypes are built into `site/`, which GitHub Pages serves.

The work feeds into PyMS. It is not PyMS code. Nothing here is imported by PyMS.

## Structure

See `README.md` for the full table. In short:

| Path | What it is | Edited by hand? |
|---|---|---|
| `docs/` | Reference: `glossary.md` (the vocabulary) and `ISOM.md` (how ISOM works) | Yes |
| `research/` | Studies: each gives its method and what it found. `research/images/` is written by `tools/cv5_group_layout.py`. `research/batches.md` is written by `tools/batches.js`. | Yes, except those generated files |
| `plans/` | Proposed changes to PyMS, built on the research | Yes |
| `src/core.js` | JavaScript port of Chkdraft's ISOM logic, shared by the pages and the node tools | Yes |
| `src/prototypes/<page>/` | Templates and scripts of each prototype page | Yes |
| `src/explainers/` | Hand-written interactive explainer pages | Yes |
| `src/docs_template.html` | The page template markdown is rendered into | Yes |
| `data/tables.json`, `data/maps/` | Hand-made inputs: Chkdraft's transcribed terrain-type tables and adjacency maps, and painter maps | Yes |
| `data/generated/` | Generated data the pages and tools load | No: regenerate with `tools/` |
| `data/optimizer/` | Optimizer layouts and resumable progress | No: written by `tools/run_batches.js` / `batch_opt.js` |
| `tools/` | Every script that extracts, generates, analyses or builds | Yes |
| `site/` | Built output that GitHub Pages serves | **Never**: rebuild with `tools/build_site.py` |

Put new writing in the folder that matches what it is: settled reference in `docs/`, a study with a method and findings in `research/`, a proposed change to PyMS in `plans/`. Add every new page to its table in `README.md`. That table is also the site's index page.

## How to work

- **Edit sources, never built output.** Everything in `site/` is generated, and so is `data/generated/`. A hand edit there is lost on the next rebuild. To change a prototype, edit `src/prototypes/<page>/` (or `src/core.js`) and rebuild. If a built page was edited by hand, back-port the edit to the sources first and check with `cmp` that the rebuild matches.
- **Rebuild after every change** that a page shows, with only the parts you touched:
  ```bash
  python3 tools/build_site.py                          # everything
  python3 tools/build_site.py glossary docs            # parts: glossary docs explainers navigator painter shapes group_layout
  ```
  Then commit the sources and `site/` together.
- **Watch the build's warnings.** `build_site.py` prints a warning for every markdown link whose target is not part of the site. Fix each one; don't leave broken links.
- **Write markdown links for browsing the repo**, relative to the file: `[ISOM.md](../docs/ISOM.md)`, `[IsomSamplePainter.html](../site/prototypes/IsomSamplePainter.html)`, `[ISOM.html](../src/explainers/ISOM.html)`. `build_site.py` rewrites them to the built pages.
- **Tileset files are not in the repository.** Scripts that read the game's tileset files (`extract_all.py`, `cv5_group_layout.py`, `derive_adjacency.py`) take the extracted tileset folder as their first argument, or from `TILESET_DIR`. Anything derived from them is committed in `data/generated/`, so the site builds without them. If the folder isn't available, say so instead of guessing at the data.
- **Node tools load data through `tools/ctx.js`.** Don't copy its `vm` loading of `data_all.js` into a new script; `require('./ctx.js')` instead.
- **Verify claims against the data.** When a doc states a fact about the vanilla tilesets, check it with a script over `data/generated/data_all.js` (via `ctx.js` and `src/core.js`) or the tileset files, and say how it was checked. Keep the method next to the finding in `research/` docs.
- **Setup:** Python 3 with `pip install -r requirements.txt`, Node 24 (`.tool-versions`).

## The glossary is mandatory

`docs/glossary.md` is the settled vocabulary for all terrain and tileset work: tileset files, map terrain, ISOM and the editors. Each term has exactly one meaning, and each meaning has exactly one term. When the glossary and another document disagree, the glossary wins. Use it as it is: changing it needs the user's approval (see below).

### Before writing

- **Read `docs/glossary.md` before writing or editing any doc, explainer, prototype UI text, code comment or identifier about terrain or tilesets.** At least read its Rules section and the sections the topic touches.
- Look up every terrain or tileset concept you are about to name. Use the glossary's term, exactly as written.
- If a word you meant to use is in the **Replaces** column or the **Renamed from** index, use the term it maps to instead.

### While writing

Follow the glossary's Rules. In particular:

- **Always qualify.** Write the full term every time, even when the context seems clear: "tile pair", never "pair"; "group flags", never "flags"; "shape template", never "template"; "rect side" or "link side", never "side". Edge, side, pair, row, flags, template and missing are never terms on their own.
- Numbered items keep their term: `CV5 group 34`, `terrain type 34`. Transitions are written `Outer / Inner`, e.g. the `Water / Dirt` transition.
- Tilesets use their display names (Badlands, Space Platform, Installation, Ashworld, Jungle, Desert, Ice, Twilight). File keys such as `platform`, `install`, `ice` appear only in code and paths.
- Chkdraft and ScmDraft identifiers stay in code font (`terrainTypeMap`, `EdgeFlags`, `Arctic`); the prose around them uses the glossary's terms.
- **Check what you wrote.** Before finishing, re-read the new text for unqualified words and for older names from the Replaces column.

### When a term seems missing or wrong

- **Use the glossary as it is.** Don't add, rename, redefine or remove terms on your own, and don't invent a name in a doc or page instead. First try to say it with the existing terms.
- **If you really think a term needs to be added or changed, consult the user before making any change**, to the glossary or to text that would use the new term. Propose the term, its definition, what it is not to be confused with, the names it replaces, and why the existing terms don't cover it. Wait for the user's approval.
- Once the user approves:
  - Put the new row in the table of the section it belongs to: `| **term** | Definition | Not to be confused with | Replaces |`. Members of a fixed set go in that set's table under Term lists.
  - When renaming, list the old name in the new term's **Replaces** column (separate several with `;`), and update the docs and pages that use the old name.
  - Never edit the **Renamed from** section by hand. `tools/build_glossary.py` rewrites it from the Replaces columns.
  - Rebuild: `python3 tools/build_site.py glossary`, then the parts whose pages use the term. The prototypes inline the term list, so they need rebuilding too.

### Tooltips on every page

Every HTML page marks glossary terms and shows their definition on hover, through `site/assets/glossary-terms.js` (generated by `tools/build_glossary.py`; never edit it). Every new page must have them:

- **Markdown pages** get them from `src/docs_template.html`. Nothing to do.
- **Prototypes** inline the script: the template has `<script>__GLOSSARY__</script>` followed by `<script>GlossaryTerms.init({ href: '../docs/glossary.html' });</script>`, and the page's build function in `tools/build_site.py` replaces `__GLOSSARY__` with `glossary_terms()`. A new prototype copies both.
- **Explainers** load it: `<script src="../assets/glossary-terms.js"></script>` followed by `<script>GlossaryTerms.init({ href: '../docs/glossary.html' });</script>`.
- `href` is the path from the built page to `site/docs/glossary.html`.
- Terms are marked inside `p, li, dd, td, figcaption, blockquote, .note, .legend, .lede` and any element with `data-terms`. Put UI text that should show tooltips (panel notes, legends, hover cards) in one of those, or add `data-terms`. Text in links, buttons, form controls, code, headings, SVG and canvas is skipped, and so is anything inside `data-no-terms`. Use `data-no-terms` where a highlight would get in the way, such as dense controls.
- Content added after load is marked too, so dynamic panels need no extra call.
- Check a new or changed page in a browser: terms are highlighted, and hovering one shows its definition and links to the glossary.

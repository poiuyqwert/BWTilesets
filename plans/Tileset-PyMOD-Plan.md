# Add Tileset support to PyMOD

> **Status:** plan only, not implemented (`PyMS/PyMOD/Source/` has no tileset source yet). Written in an earlier session and moved here from the workspace root. Its "Limitations" section lists what the current `FileFormats/Tileset` API can't express; [Tileset-FileFormat-Changes.md](Tileset-FileFormat-Changes.md) §3.5–§3.6 (model layer and whole-tileset package) would remove most of them, so the two should be designed together.

## Context

PyMOD (the mod-project build tool) currently has no Tileset support — a grep for `tileset|cv5|vf4|vx4|vr4|dddata` across `PyMS/PyMOD/` finds nothing. The `FileFormats/Tileset` package (Tileset/CV5/VF4/VX4/VR4/DDDataBIN) is complete and already on the unified `load(AnyInputBytes)`/`save(AnyOutputBytes)` API. The goal: a `<name>.cv5/` source folder in a mod project compiles into the six tileset component files, built from a **full source form** (group-graphics BMPs + PyTILE settings text) with **optional base binaries**, `.wpe` included in outputs. **`FileFormats/Tileset` must not be modified** — where its API limits the source-form approach, design around it and report the limitation (see "Limitations" section, which must be reported to the user on completion).

Tilesets are PyMOD's first *multi-file-output* format beyond AIScript: one source folder emits `<name>.cv5/.vf4/.vx4|.vx4ex/.vr4/.wpe` plus `<name>/dddata.bin` (a subpath). Verified: `CopyArtifact` and `PackageMPQ.handle_source_file` both skip missing `output_files()` entries and handle subpaths (relpath → `name\dddata.bin` MPQ name); `CleanupIntermediates` deletes intermediates not in `meta.used_outputs`, which solves stale `.vx4`↔`.vx4ex` form switches automatically as long as the emitted form is chosen deterministically *before* the meta check.

## Source folder convention (`<name>.cv5/`)

| File | Role |
|---|---|
| `*.bmp` (sorted, excluding `palette.bmp`) | Group graphics: 512px wide, height multiple of 32; each 32px strip = one CV5 group. Plain name → CV5 groups **appended** in sorted order. Name ending ` <start>-<end>.bmp` → **replaces** those CV5 group ids (height must equal `(end-start+1)*32`). |
| `groups.txt` / `groups <start>-<end>.txt` | PyTILE group-settings text (`TileGroup:` and/or `DoodadGroup:` entries; a `DoodadGroup` entry makes its target group a doodad group). Plain form applies positionally to all group ids produced by this build's graphics; ranged form applies to that explicit id range. |
| `megatiles.txt` / `megatiles <start>-<end>.txt` | PyTILE megatile-settings text. Plain form applies to the concatenation of `cv5.get_group(gid).megatile_ids` for the build's groups (16 per group, row-major); ranged form to that megatile id range. |
| `palette.*` | Optional explicit palette via `Palette.load()` (auto-detects formats). Priority: `palette.*` > base `.wpe` > first graphics BMP's palette. |
| `<name>.cv5` + `.vf4` + `.vx4ex`/`.vx4` + `.vr4` + `.wpe` + `<name>/dddata.bin` | Optional base binaries (DAT-style, named like the folder). **All-or-nothing** — partial base → `CompileError` listing missing components (`Tileset.load` needs all six). `.vx4ex` preferred when both exist. |
| `config.json` | Compile settings (below). |

Other `.txt` files → compile-log warning (silent typos like `group.txt` are a debugging trap). No base → start from `Tileset().new_file()`. No graphics/settings/base at all → DAT-style "no input files" warning + skip. Base-only is a valid passthrough build.

### `config.json` schema (defaults)
- `expanded: false` — expand VX4 (`vx4.expand()`) after load/new_file, emit `.vx4ex`. Implied true when base provides `.vx4ex`.
- `minitiles_reuse_duplicates: true` → `minitiles_reuse_duplicates_old/new` (+flipped)
- `megatiles_reuse_duplicates: false` → `megatiles_reuse_duplicates_old/new`
- `reuse_null_tile: true` → `mini/megatiles_reuse_null_with_id = 0` (else `None`)
- `minitiles_expand_allowed` is NOT exposed — always `False` so the output form is deterministic; overflow with `expanded: false` → `CompileError` telling the user to set `"expanded": true`.

## Files

### 1. Create `PyMS/PyMOD/Source/Tileset.py` (new)
`class Tileset(File)`, modeled on [Source/GRP.py](https://github.com/poiuyqwert/PyMS/blob/PyMOD/PyMS/PyMOD/Source/GRP.py) + [Source/DAT.py](https://github.com/poiuyqwert/PyMS/blob/PyMOD/PyMS/PyMOD/Source/DAT.py)'s base-file pattern:
- `RE_TILESET_NAME = re.compile(r'.+?\.cv5$')`; `matches()` returns 1 on match.
- `display_name()` → `f'{self.name} (tileset)'` (AIScript precedent for multi-output clarity).
- `base_name()` → `self.name[:-len('.cv5')]`.
- `output_files()` → `[<name>.cv5, <base>.vf4, <base>.vx4, <base>.vx4ex, <base>.vr4, <base>.wpe, os.path.join(base, 'dddata.bin')]` — both VX4 forms listed; consumers skip missing files.
- Input helpers (pure `os.listdir`/`os.path.isfile` path logic, mockable): `graphics_paths()`, `group_settings_paths()`, `megatile_settings_paths()`, `unrecognized_text_paths()`, `palette_path()`, plus `RE_GRAPHICS_IDS = re.compile(r' (\d+)-(\d+)\.bmp$')` and `RE_SETTINGS_NAME = re.compile(r'^(groups|megatiles)(?: (\d+)-(\d+))?\.txt$')`.
- Base binaries: `@dataclass BasePaths` (six paths, `all()`, `vx4_expanded()`), `base_paths() -> BasePaths | None` (None when no component exists), `missing_base_components() -> list[str]`.

### 2. Modify `PyMS/PyMOD/Source/__init__.py`
Import + append `Tileset` to `ITEM_TYPES`.

### 3. Create `PyMS/PyMOD/CompileStep/CompileTileset.py` (new)
`class CompileTileset(BaseCompileStep)`, bucket `make_intermediates`, nested `@dataclass Config(JSON.Decodable)` with `from_json`/`default` ([CompileGRP.py](https://github.com/poiuyqwert/PyMS/blob/PyMOD/PyMS/PyMOD/CompileStep/CompileGRP.py) pattern) plus `import_graphics_options() -> ImportGraphicsOptions` mapping the config fields (`minitiles_expand_allowed=False` always).

`execute()` (FileFormats calls wrapped `try/except Exception → CompileError(..., internal_exception=e)`):
1. Gather graphics/settings paths; log counts; warn per unrecognized `.txt`.
2. Partial base (`missing_base_components()` non-empty) → `CompileError` listing present vs missing.
3. No graphics, settings, or base → warn + return `None`.
4. Load config; `inputs` = bmps + txts + palette + base files + `config.json` (if present).
5. `expanded = config.expanded or (base and base.vx4_expanded())`; compute the six `outputs` (cv5 first, one VX4 form); `meta.check_requires_update(inputs, outputs)` short-circuit.
6. Build: `Tileset().load(base.cv5, vf4=..., vx4=..., ...)` with explicit kwargs, else `new_file()`; expand vx4 if requested.
7. Palette: `palette.*` → `Palette().load` + `tileset.wpe.load_palette(...)`; else no base → first BMP's palette.
8. Per sorted BMP: validate (512 wide, height%32, ranged height matches range, range within `cv5.group_count()`), then `import_graphics(TileType.group, [path], ids=range or None, options=...)`, accumulating `ordered_group_ids` (ranged → the range; plain → returned `new_ids`). One call per BMP so ids stay attributable (replace-mode returns `[]`).
9. Group settings per file: ids = filename range, else `ordered_group_ids` (plain file with no graphics → `CompileError`). **Doodad support:** before importing, pre-scan the text for entry headers (`TileGroup:` / `DoodadGroup:` at column 0 — entries map positionally to ids) and set each target's `group.type`: `CV5Group.TYPE_DOODAD` for `DoodadGroup` entries, and back to `0` for `TileGroup` entries currently typed doodad (log conversions). `CV5Group.type` is a public attribute, so this is PyMOD-side only; it makes the settings text authoritative for group type and unblocks `import_group_settings`'s type-match check (which would otherwise reject `DoodadGroup` entries on freshly imported groups, since `import_graphics` creates `type = 0` and `DoodadGroupDef` has no `type` field). Then `import_group_settings(path, ids)`.
10. Megatile settings per file: ids = filename range, else concat of `cv5.get_group(gid).megatile_ids` over `ordered_group_ids`; `import_megatile_settings(path, ids)`.
11. `tileset.save(outputs[0])` — auto-derives exactly the other five paths and mkdirs the dddata dir.
12. `meta.update_metas(inputs, outputs)`. Comment noting the opposite VX4 form is deliberately absent from outputs so `CleanupIntermediates` collects it.

### 4. Modify `PyMS/PyMOD/CompileStep/DetermineSourceFiles.py`
Import `CompileTileset`; add `elif isinstance(source_file, Source.Tileset): steps.append(CompileTileset(self.compile_thread, source_file))` before the `else` fall-through.

### 5. Docs: `PyMS/Help/Programs/PyMOD.md`
Add `*.cv5` to the source-types table + a Tileset section: folder convention, config table, all-or-nothing base rule, keep-megatile-0-the-null-tile recommendation, doodad limitation.

## Tests

Conventions (from `Tests/PyMOD/test_compile_dat.py`, `test_compile_lo.py`, `test_source_detection.py`): no disk writes — fake `ROOT_PATH`, mock `os.listdir`/`os.path.isfile`, patch meta methods and FileFormats `load`/`save` (`autospec=True` to capture instances), drain `output_queue` for log assertions, `CompileError`/`PyMSError` asserted with `assertIn` on a distinctive message substring. Committed fixtures `Tests/Tileset/two_groups.bmp`/`three_groups.bmp` are reusable read-only inputs.

New `Tests/PyMOD/test_compile_tileset.py`:
- Source paths: sorted bmp inputs excluding `palette.bmp`/`config.json`; settings detection (`groups.txt`, ranged forms in; `notes.txt`/`group.txt` out); `output_files()` lists all components incl. both VX4 forms + dddata subpath; base detection (all present, `.vx4ex` preferred; partial → missing list; none → None).
- Config: defaults; `import_graphics_options()` mapping incl. `minitiles_expand_allowed is False` and `reuse_null_tile=False → None`.
- Compile step: no-inputs skip warning; meta-unchanged skip; append compile from `two_groups.bmp` (save called with intermediates cv5 path, instance has 2 groups × 16 megatile_ids); group settings get graphics-import ids in order; ranged files get their ranges; megatile settings ids = concat of groups' megatile_ids; a `DoodadGroup` entry in settings text sets the target group's `type` to `TYPE_DOODAD` and applies doodad fields (and a `TileGroup` entry converts a doodad-typed group back to 0); plain `groups.txt` without graphics → CompileError; partial base → CompileError; expanded vs not → `.vx4ex`/`.vx4` in outputs passed to meta calls; ranged-bmp height mismatch → CompileError; import/save failure → CompileError + `update_metas` not called; palette priority (palette.* overrides, first-BMP fallback); DetermineSourceFiles schedules CompileTileset.
- `test_source_detection.py`: `matches('badlands.cv5') == 1`, `matches('.cv5') == 0`, `matches('badlands.cv5.bak') == 0`.

## Verification

From `/Users/zzahos/Projects/Personal/PyMS/PyMS`:
1. `pyenv exec python -m unittest discover -t . -s PyMS/Tests -p 'test_*.py'` (SFmpq failures expected on macOS).
2. `pylint` with the `.vscode/settings.json` args; `pyenv exec mypy --no-incremental PyMS/`.
3. End-to-end: in the sample PyMOD project (`PyMS_support/Mod/` in the PyMS workspace), create a scratch `test.cv5/` source (copy `Tests/Tileset/two_groups.bmp` in), run a compile via the PyMOD UI or `compile_project.py`, and confirm the six outputs land in `.build/` (then remove the scratch source — don't commit changes to the sample project).

## Limitations of the unmodified Tileset API (report to user)

1. **All-or-nothing base binaries** — `Tileset.load` requires all six components; can't base on just a `.cv5` or `.wpe`. Surfaced as a CompileError listing missing files.
2. **Doodad group settings ARE authorable from source, but only via a PyMOD-side workaround; dddata placeability maps are not.** `DoodadGroupDef` covers every doodad field, but has no `type` field, `TileGroupDef`'s encoder rejects type 1, `import_graphics` creates groups as type 0, and `import_group_settings` raises when a `DoodadGroup` entry targets a non-doodad group — so with the Tileset API alone, new doodad groups are impossible. PyMOD works around it by pre-scanning entry headers and setting the public `CV5Group.type` attribute before import. A cleaner fix would be Tileset-side (e.g. an import option or a `type`-carrying definition). Separately, `dddata.bin` (each doodad's 16×16 placeability map, 512 entries) has no text form at all — a from-scratch doodad's `dddata_id` references an all-zero map unless base binaries provide it.
3. **Settings text is positional** — `IDMode.comment` means ids in exported text are comments the importer ignores; PyMOD supplies ids via graphics order or filename ranges, and reordering entries in a file silently retargets them.
4. **Replace-mode `import_graphics` returns no ids** and megatile ids are never returned — reconstructed from filename ranges and `cv5.get_group().megatile_ids`.
5. **Group `megatile_ids` wiring has no text form** — CV5 groups can only be (re)pointed at megatiles via graphics import.
6. **Null-tile dedup collisions** — with `*_reuse_null_with_id = 0`, megatiles identical to megatile 0 (the null tile) collapse to id 0, so positional megatile settings can overwrite megatile 0's minitile flags; mitigated by megatile dedup defaulting off + docs recommending megatile 0 stay the null tile.
7. **Graphics are BMP-only; palette has no text form** — hence `palette.*` / first-BMP-palette convention.
8. **Implicit VX4 expansion is content-dependent** (`minitiles_expand_allowed` fires mid-import), which would make outputs nondeterministic — forbidden in favor of the explicit `expanded` config.

# Brush templates

The brushes of all tilesets, grouped into brush templates by their parent transition: whether the brush is its outer or inner brush, and how many shape pairs and stack pairs it has (the key: `outer` or `inner`, shape pairs, stack pairs). The brushes of one brush template share one minimal brush sample layout. Each brush template's files in `data/generated/batches.json`, `data/optimizer/layouts/` and `data/optimizer/progress/` keep the older name given in the File name column.

| Brush template | File name | Key | Tile pairs | Representative | Brushes |
|---|---|---|---|---|---|
| Root | Field | root | 1 | Twilight Dirt | **Badlands:** Dirt<br>**Space Platform:** Platform<br>**Installation:** Substructure<br>**Ashworld:** Dirt<br>**Jungle:** Dirt<br>**Desert:** Dirt<br>**Ice:** Snow<br>**Twilight:** Dirt |
| Patch | Patch | inner:16:8 | 25 | Twilight Mud | **Badlands:** Mud, Grass, High Grass, Asphalt<br>**Space Platform:** Dark Platform, Plating, Solar Array, High Plating<br>**Installation:** Substructure Plating, Plating, Substructure Panels<br>**Ashworld:** Lava, Broken Rock, High Lava<br>**Jungle:** Mud, Jungle, High Jungle<br>**Desert:** Dried Mud, Sand Dunes, High Sand Dunes<br>**Ice:** Moguls, Dirt, High Dirt<br>**Twilight:** Mud, Crushed Rock, High Crushed Rock |
| Plateau | Cliff | inner:20:16 | 37 | Twilight High Dirt | **Badlands:** High Dirt, Structure<br>**Space Platform:** High Platform, Elevated Catwalk<br>**Installation:** Roof<br>**Ashworld:** High Dirt<br>**Jungle:** Temple, High Dirt, High Temple<br>**Desert:** Compound, High Dirt, High Compound<br>**Ice:** Outpost, High Snow, High Outpost<br>**Twilight:** Basilica, High Dirt, High Basilica |
| Basin | Shore | outer:20:24 | 45 | Twilight Water | **Badlands:** Water<br>**Space Platform:** Space, Low Platform<br>**Installation:** Bottomless Pit<br>**Ashworld:** Magma<br>**Jungle:** Water<br>**Desert:** Tar<br>**Ice:** Ice<br>**Twilight:** Water |
| Speckle | Speckle | inner:12:2 | 15 | Twilight Crevices | **Badlands:** Rocky Ground<br>**Ashworld:** Shale, High Shale<br>**Jungle:** Rocky Ground, Ruins, Raised Jungle, High Ruins, High Raised Jungle<br>**Desert:** Rocky Ground, Crags, Sandy Sunken Pit, High Crags, High Sandy Sunken Pit<br>**Ice:** Rocky Snow, Grass, Water, High Grass, High Water<br>**Twilight:** Crevices, Flagstones, Sunken Ground, High Flagstones, High Sunken Ground |
| Pit | Pit | outer:20:16 | 37 | Space Platform Rusty Pit | **Space Platform:** Rusty Pit |
| Raised Floor | Raised Floor | inner:20:24 | 45 | Installation Floor | **Installation:** Floor |

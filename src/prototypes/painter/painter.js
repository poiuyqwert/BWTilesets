// ===== Brush sample painter: paint a brush sample and track which tile pairs of its parent transition it shows =====
const { QUADS, QUAD_NAMES, SHAPES } = ISOM;
const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
};
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const TS_ORDER = ['badlands', 'platform', 'install', 'ashworld', 'jungle', 'Desert', 'Ice', 'Twilight'];
const atlasImgs = {};
let T, curKey, atlas, COLS;
let root, parent, parentTransition, order; // brush tree
let brush, baseBrush, tt;       // the brush sample's brush, its base brush (its parent brush, painted first, everywhere), their parent transition
let W = 24, H = 16, S = 24;     // map size in tiles, pixels per tile
let strokes = [];               // each stroke: [[x, y, brush], ...] diamond placements
let paintWith, size = 1;
let m, present, tilePairs, baseGroups;
let mode = 'paint';             // 'paint': your map; 'generated': the navigator's generated brush sample, read-only
let paintPresent = new Set();    // the tile pairs on your painted map, remembered while looking at the generated one
let lockGroup = null, hoverGroup = null, hoverTile = null, cursor = null;

const typeName = t => (T.types[t] && T.types[t].name) || `type ${t}`;

// ---- art ----
function drawMega(ctx, mg, x, y, s) {
  if (mg < 0 || mg === undefined) { ctx.fillStyle = '#000'; ctx.fillRect(x, y, s, s); return; }
  ctx.drawImage(atlas, (mg % COLS) * 32, Math.floor(mg / COLS) * 32, 32, 32, x, y, s, s);
}
function drawTile(ctx, t, x, y, s) { const g = T.groups[t >> 4]; drawMega(ctx, g ? g.mega[t & 15] : -1, x, y, s); }
function pairImg(g, s = 32) {
  const c = el('canvas', { class: 'art' }); c.width = 2 * s; c.height = s;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  drawMega(ctx, T.groups[g].mega[0], 0, 0, s); drawMega(ctx, T.groups[g + 1].mega[0], s, 0, s); return c;
}

// ---- tileset and brush tree (same brush tree as the navigator: rooted at the root brush) ----
function loadTileset(key, then) {
  const ts = TILESETS[key];
  const finish = () => {
    curKey = key; atlas = atlasImgs[key]; COLS = ts.cols;
    const tb = TABLES[ts.table];
    T = ISOM.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
    const nb = {}; for (const b of T.brushes) nb[b.index] = [];
    for (const tr of Object.values(T.transitions)) { nb[tr.outer].push({ tr, other: tr.inner }); nb[tr.inner].push({ tr, other: tr.outer }); }
    root = T.brushes.reduce((a, b) => nb[b.index].length > nb[a.index].length ? b : a).index;
    parent = {}; parentTransition = {}; order = [];
    const kids = { [root]: [] }; const seen = new Set([root]); const q = [root];
    while (q.length) { const n = q.shift(); for (const { tr, other } of nb[n].slice().sort((a, b) => T.types[a.other].sort - T.types[b.other].sort)) if (!seen.has(other)) { seen.add(other); parent[other] = n; parentTransition[other] = tr; kids[n].push(other); kids[other] = []; q.push(other); } }
    const walk = (n, d) => { order.push([n, d]); for (const k of kids[n]) walk(k, d + 1); };
    walk(root, 0);
    for (const b of T.brushes) if (!seen.has(b.index)) order.push([b.index, 0]);
    $('ts').value = key;
    const bs = $('brush'); bs.innerHTML = '';
    for (const [n, d] of order) bs.append(el('option', { value: n }, ' '.repeat(d) + typeName(n)));
    then();
  };
  if (atlasImgs[key]) return finish();
  const img = new Image(); img.onload = () => { atlasImgs[key] = img; finish(); }; img.src = ts.atlas;
}

// ---- drafts are kept per tileset and brush in this browser ----
const draftKey = () => `isom-painter:${curKey}:${brush}`;
function saveDraft() { try { localStorage.setItem(draftKey(), JSON.stringify({ W, H, strokes })); } catch (e) { /* storage unavailable */ } }
function loadDraft() { try { const d = JSON.parse(localStorage.getItem(draftKey()) || 'null'); if (d && d.W && d.H && Array.isArray(d.strokes)) return d; } catch (e) { /* storage unavailable */ } return null; }

function selectBrush(b) {
  brush = b; baseBrush = parent[b] ?? b; tt = parentTransition[b] ? parentTransition[b].index : null; paintWith = b; lockGroup = null;
  const d = loadDraft();
  if (d) { W = d.W; H = d.H; strokes = d.strokes; } else { W = 24; H = 16; strokes = []; }
  $('brush').value = b;
  buildTilePairs(); palette(); rebuild();
}

// ---- the tile pairs to collect: every tile pair of the parent transition, plus the brush's own tile pair ----
function buildTilePairs() {
  const roles = {};
  if (tt !== null) {
    const tr = T.transitions[tt];
    for (let s = 0; s < 14; s++) for (const q of QUADS) { const g = T.rowInfo[tr.start + s].quadGroups[q]; if (g >= 0) (roles[g] = roles[g] || []).push({ s, q }); }
  }
  tilePairs = [];
  for (let g = 2; g < T.groups.length; g += 2) {
    const gt = T.groups[g].type;
    if (gt === brush) tilePairs.push({ g, section: 'brush', label: `${typeName(brush)} brush`, order: -1 });
    else if (tt !== null && gt === tt) {
      const r = roles[g], st = T.groups[g].stack;
      const stack = st.top || st.bottom ? ` · stack ${st.top}/${st.bottom}` : '';
      if (r) tilePairs.push({ g, section: 'shape', label: r.map(({ s, q }) => `${SHAPES[s].name} ${QUAD_NAMES[q]}`).join(', ') + stack, order: r[0].s * 4 + QUADS.indexOf(r[0].q) });
      else tilePairs.push({ g, section: 'stack', label: `Stack pair · stack top ${st.top} / stack bottom ${st.bottom}`, order: 100 + g });
    }
  }
  tilePairs.sort((a, b) => a.order - b.order || a.g - b.g);
  const plain = new ISOM.IsomMap(T, 8, 4, baseBrush, 1);
  baseGroups = new Set([...plain.tiles].map(t => (t >> 4) & ~1));
}

// ---- painting ----
function cells(x, y, s, b) { const out = []; for (let dx = -s; dx <= s; dx++) for (let dy = -s; dy <= s; dy++) out.push([x + dx - dy, y + dx + dy, b]); return out; }
function apply(list) { for (const [x, y, b] of list) if (m.inBounds(x, y) && (x + y) % 2 === 0) m.place(x, y, b); }
function paintedMap() { const pm = new ISOM.IsomMap(T, W, H, baseBrush, 3); const keep = m; m = pm; for (const s of strokes) apply(s); m = keep; return pm; }
function rebuild() {
  if (mode === 'paint') { m = paintedMap(); }
  else {
    paintPresent = new Set([...paintedMap().tiles].map(t => (t >> 4) & ~1));
    const smp = SAMPLES[curKey] && SAMPLES[curKey][brush];
    m = smp ? new ISOM.IsomMap(T, smp.w, smp.h, smp.parent, 3) : new ISOM.IsomMap(T, 16, 10, brush, 3);
    if (smp) apply(smp.strokes);
  }
  refresh();
}
function refresh() {
  present = new Set([...m.tiles].map(t => (t >> 4) & ~1));
  if (mode === 'paint') paintPresent = present;
  draw(); renderList(); renderStatus();
}

// ---- map canvas ----
const cv = $('map'), ctx = cv.getContext('2d');
function draw() {
  const W = m.tileW, H = m.tileH;
  cv.width = W * S; cv.height = H * S; cv.style.width = W * S + 'px';
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(ctx, m.tiles[y * W + x], x * S, y * S, S);
  if ($('grid').checked) {
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if ((x + y) % 2 === 0) diamond(x, y), ctx.stroke();
  }
  if ($('dim').checked) { // dim everything that is not a tile pair of this brush sample
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x += 2) { const g = (m.tiles[y * W + x] >> 4) & ~1; if (!tilePairs.some(p => p.g === g)) ctx.fillRect(x * S, y * S, 2 * S, S); }
  }
  const hl = hoverGroup ?? lockGroup;
  if (hl !== null) {
    ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x += 2) if (((m.tiles[y * W + x] >> 4) & ~1) === hl) ctx.strokeRect(x * S + 1, y * S + 1, 2 * S - 2, S - 2);
  }
  if (cursor) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    for (const [x, y] of cells(cursor[0], cursor[1], size - 1, 0)) if (m.inBounds(x, y)) { diamond(x, y); ctx.stroke(); }
  }
}
function diamond(x, y) { const k = S / 32, cx = x * 64 * k, cy = y * 32 * k; ctx.beginPath(); ctx.moveTo(cx - 64 * k, cy); ctx.lineTo(cx, cy - 32 * k); ctx.lineTo(cx + 64 * k, cy); ctx.lineTo(cx, cy + 32 * k); ctx.closePath(); }
function mouse(e) {
  const r = cv.getBoundingClientRect();
  const px = (e.clientX - r.left) / r.width * m.tileW * 32, py = (e.clientY - r.top) / r.height * m.tileH * 32;
  return { d: ISOM.IsomMap.fromMapCoordinates(px, py), t: [Math.floor(px / 32), Math.floor(py / 32)] };
}
let painting = null; // the stroke being drawn
function paintAt(d) {
  const b = painting.b; const key = d.join(',');
  if (painting.last === key) return; painting.last = key;
  const list = cells(d[0], d[1], size - 1, b).filter(([x, y]) => m.inBounds(x, y));
  painting.list.push(...list); apply(list); refresh();
}
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('mousedown', e => {
  e.preventDefault();
  if (mode !== 'paint') return;
  painting = { b: e.button === 2 ? baseBrush : paintWith, list: [], last: null };
  paintAt(mouse(e).d);
});
addEventListener('mouseup', () => { if (!painting) return; if (painting.list.length) { strokes.push(painting.list); saveDraft(); renderStatus(); } painting = null; });
cv.addEventListener('mousemove', e => {
  const { d, t } = mouse(e); cursor = d; hoverTile = t;
  if (painting) paintAt(d); else draw();
  renderHover();
});
cv.addEventListener('mouseleave', () => { cursor = null; hoverTile = null; draw(); renderHover(); });

// ---- size ----
// Diamonds sit where x + y is even, so the left map border moves 4 map tiles (2 diamonds) at a time and the top one 2 map tiles.
function resize(border, dir) {
  if (border === 'right') W = Math.max(4, W + 2 * dir);
  if (border === 'bottom') H = Math.max(2, H + dir);
  if (border === 'left') { if (W + 4 * dir < 4) return; W += 4 * dir; shift(2 * dir, 0); }
  if (border === 'top') { if (H + 2 * dir < 2) return; H += 2 * dir; shift(0, 2 * dir); }
  saveDraft(); rebuild();
}
function shift(dx, dy) { strokes = strokes.map(s => s.map(([x, y, b]) => [x + dx, y + dy, b])); }
// trim the map to what has been painted, keeping a margin of base brush
function crop() {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!baseGroups.has((m.tiles[y * W + x] >> 4) & ~1)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return;
  const cl = Math.floor((x0 - 2) / 4), ct = Math.floor((y0 - 2) / 2);
  shift(-2 * cl, -2 * ct);
  x1 -= 4 * cl; y1 -= 2 * ct;
  W = Math.max(4, x1 + 3); W += W % 2; H = Math.max(2, y1 + 3);
  strokes = strokes.map(s => s.filter(([x, y]) => x >= -4 && y >= -4)).filter(s => s.length);
  saveDraft(); rebuild();
}

// ---- side panels ----
function palette() {
  const box = $('palette'); box.innerHTML = '';
  const list = [brush, ...(baseBrush !== brush ? [baseBrush] : []), ...T.brushes.map(b => b.index).filter(b => b !== brush && b !== baseBrush)];
  for (const b of list) {
    const img = pairImg(T.byType[b][0], 16);
    const btn = el('button', { class: 'pb', 'aria-pressed': paintWith === b, title: b === brush ? 'This brush (left click)' : b === baseBrush ? 'Its parent brush, the base brush (right click paints this too)' : 'Another brush, for tile pairs that need other terrain nearby', onclick: () => { paintWith = b; palette(); } }, img, el('span', {}, typeName(b) + (b === brush ? ' · this brush' : b === baseBrush ? ' · base brush' : '')));
    box.append(btn);
    if (b === baseBrush && list.length > 2) box.append(el('div', { class: 'note', style: 'margin-top:4px' }, 'Other brushes'));
  }
}
function renderStatus() {
  const got = tilePairs.filter(p => present.has(p.g)).length;
  const smp = SAMPLES[curKey] && SAMPLES[curKey][brush];
  $('size').textContent = `${W} × ${H} map tiles`;
  const mine = tilePairs.filter(p => paintPresent.has(p.g)).length;
  if (mode === 'generated') {
    $('status').innerHTML = !smp
      ? `<b>${esc(typeName(brush))}</b> is the root brush: it has no parent transition, so its generated brush sample is all base brush.`
      : `<b>${got} / ${tilePairs.length}</b> tile pairs in the generated brush sample (${m.tileW} × ${m.tileH} = ${m.tileW * m.tileH} map tiles)<br><span class="note">Your painted map has ${mine} / ${tilePairs.length}. The tile pairs it has not shown yet are marked <span class="unshown-tag">unshown</span> in the list.</span>`;
    $('undo').disabled = !strokes.length; $('generated').disabled = !smp;
    return;
  }
  $('status').innerHTML = tt === null
    ? `<b>${esc(typeName(brush))}</b> is the root brush: it has no parent transition. Only its own tile pair is listed.`
    : `<b>${got} / ${tilePairs.length}</b> tile pairs on the map${got === tilePairs.length ? ' <span class="ok">· complete</span>' : ''}<br><span class="note">Parent transition ${esc(typeName(tt))} (terrain type ${tt}): ${esc(typeName(brush))} painted onto the base brush ${esc(typeName(baseBrush))}. Map ${W} × ${H} = ${W * H} map tiles${smp ? `; the generated brush sample is ${smp.w} × ${smp.h} = ${smp.w * smp.h}` : ''}.</span>`;
  $('undo').disabled = !strokes.length; $('generated').disabled = !smp;
}
function renderList() {
  const box = $('pair-list'); box.innerHTML = '';
  let section = null;
  const heads = { brush: 'Brush tile pair', shape: 'Shape pairs (the shape quadrants each one fills)', stack: 'Stack pairs (placed only to continue a stack from the stack row above)' };
  const onlyUnshown = mode === 'generated' && $('onlyunshown').checked;
  for (const p of tilePairs) {
    const unshown = mode === 'generated' && !paintPresent.has(p.g);
    if (onlyUnshown && !unshown) continue;
    if (p.section !== section) { section = p.section; box.append(el('h4', {}, heads[section])); }
    const on = present.has(p.g);
    const row = el('div', { class: 'pair-row' + (on ? ' on' : ' off') + (lockGroup === p.g ? ' lock' : ''), 'data-g': p.g, title: on ? `Tile pair of CV5 group ${p.g}: on the map. Hover to find it; click to keep it highlighted.` : `Tile pair of CV5 group ${p.g}: not on the map yet.` },
      el('span', { class: 'dot' }, on ? '✓' : '·'), pairImg(p.g, 20), el('span', { class: 'gnum' }, `▤${p.g}`), el('span', { class: 'lbl' }, p.label, unshown ? el('span', { class: 'unshown-tag' }, 'unshown') : null));
    row.addEventListener('mouseenter', () => { hoverGroup = p.g; draw(); });
    row.addEventListener('mouseleave', () => { hoverGroup = null; draw(); });
    row.addEventListener('click', () => { lockGroup = lockGroup === p.g ? null : p.g; renderList(); draw(); if (lockGroup !== null) reveal(lockGroup); });
    box.append(row);
  }
}
// scroll the map so the first place a tile pair appears is in view
function reveal(g) {
  const W = m.tileW, H = m.tileH, wrap = cv.parentElement;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x += 2) if (((m.tiles[y * W + x] >> 4) & ~1) === g) {
    wrap.scrollTo({ left: (x + 1) * S - wrap.clientWidth / 2, top: (y + 0.5) * S - wrap.clientHeight / 2 }); return;
  }
}
function renderHover() {
  const out = $('hover');
  document.querySelectorAll('.pair-row.hov').forEach(e => e.classList.remove('hov'));
  if (!hoverTile || !m) { out.textContent = mode === 'paint' ? 'Left click paints the selected brush, right click paints the base brush. Drag to keep painting.' : 'Hover the map to identify a tile pair, or hover a listed tile pair to find it on the map.'; return; }
  const W = m.tileW, H = m.tileH;
  const [x, y] = hoverTile; if (x < 0 || y < 0 || x >= W || y >= H) return;
  const g = (m.tiles[y * W + x] >> 4) & ~1, p = tilePairs.find(q => q.g === g);
  out.textContent = `Map tile ${x}, ${y} · tile pair of CV5 group ${g} (${typeName(T.groups[g].type)})${p ? ' · ' + p.label : ''}`;
  if (p) { const r = document.querySelector(`.pair-row[data-g="${g}"]`); if (r) r.classList.add('hov'); }
}

// ---- tabs ----
function setMode(k) {
  mode = k; lockGroup = null; painting = null; cursor = null; hoverTile = null;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === k);
  $('paintctl').hidden = k !== 'paint'; $('genctl').hidden = k !== 'generated'; $('unshownrow').hidden = k !== 'generated';
  cv.style.cursor = k === 'paint' ? 'crosshair' : 'default';
  rebuild();
}
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => setMode(b.dataset.mode);
$('onlyunshown').onchange = renderList;

// ---- controls ----
for (const k of TS_ORDER) $('ts').append(el('option', { value: k }, TILESETS[k].label));
$('ts').onchange = () => loadTileset($('ts').value, () => selectBrush(+$('brush').options[Math.min(1, $('brush').options.length - 1)].value));
$('brush').onchange = () => selectBrush(+$('brush').value);
for (const b of document.querySelectorAll('[data-border]')) b.onclick = () => resize(b.dataset.border, +b.dataset.dir);
for (const b of document.querySelectorAll('[data-size]')) b.onclick = () => { size = +b.dataset.size; document.querySelectorAll('[data-size]').forEach(x => x.setAttribute('aria-pressed', x === b)); };
$('zoom').onchange = () => { S = +$('zoom').value; draw(); };
$('grid').onchange = draw; $('dim').onchange = draw;
$('undo').onclick = () => { strokes.pop(); saveDraft(); rebuild(); };
$('clear').onclick = () => { strokes = []; saveDraft(); rebuild(); };
$('crop').onclick = crop;
$('generated').onclick = () => { if (mode !== 'paint') return; const smp = SAMPLES[curKey][brush]; if (!smp) return; W = smp.w; H = smp.h; strokes = [smp.strokes.map(s => s.slice())]; saveDraft(); rebuild(); };
// ---- export / import: a map is its size plus its strokes, tied to a tileset and brush ----
// The file format keeps its original keys: `field` is the base brush, `pieces` the tile pairs shown.
function exportData() {
  const got = tilePairs.filter(p => paintPresent.has(p.g)).length;
  return { format: 'isom-sample-painter', version: 1, tileset: curKey, brush, brushName: typeName(brush), field: baseBrush, fieldName: typeName(baseBrush), transition: tt, w: W, h: H, pieces: `${got}/${tilePairs.length}`, strokes };
}
function flash(id, text, back) { $(id).textContent = text; setTimeout(() => { $(id).textContent = back; }, 1600); }
// A brush template layout from the optimizer (format 'isom-optimized-layout') lists every tileset + brush it was
// tested on, each with its own strokes. Use the one for the current tileset and brush if listed, otherwise let the user pick.
// Its `batch` key holds the brush template's file name (Field, Shore, ...), shown here by its brush template name.
const BRUSH_TEMPLATE_NAMES = { Field: 'Root', Speckle: 'Speckle', Patch: 'Patch', Cliff: 'Plateau', Pit: 'Pit', 'Raised Floor': 'Raised Floor', Shore: 'Basin' };
function importLayout(d) {
  const entries = [...(d.worksFor || []).map(e => ({ ...e, ok: true })), ...(d.failsFor || []).map(e => ({ ...e, ok: false }))]
    .filter(e => TILESETS[e.tileset] && Array.isArray(e.strokes));
  if (!entries.length) throw new Error('This layout lists no tileset and brush to paint it on.');
  const open = e => {
    const go = () => {
      const b = T.brushes.find(x => x.name === e.brush);
      if (!b) { alert(`${e.brush} does not exist in ${TILESETS[e.tileset].label}.`); return; }
      importData(JSON.stringify({ tileset: e.tileset, brush: b.index, w: d.w, h: d.h, strokes: e.strokes }));
    };
    if (e.tileset !== curKey) loadTileset(e.tileset, go); else go();
  };
  const here = entries.find(e => e.tileset === curKey && e.brush === typeName(brush));
  if (here) return open(here);
  const dlg = $('layoutpick'), list = $('layoutlist');
  $('layouttitle').textContent = `${d.batch ? `${BRUSH_TEMPLATE_NAMES[d.batch] || d.batch} brush template` : 'Brush template'} layout · ${d.w} × ${d.h} map tiles · ${d.pieces || '?'} tile pairs`;
  list.innerHTML = '';
  for (const e of entries) {
    const label = TILESETS[e.tileset].label;
    const roles = Object.entries(e.mapping || {}).filter(([k]) => k !== 'B' && k !== 'P').map(([, v]) => v);
    list.append(el('button', { class: 'pick' + (e.ok ? '' : ' fails'), onclick: () => { dlg.close(); open(e); } },
      el('b', {}, `${label}: ${e.brush}`), el('span', {}, ` on ${e.parent}${roles.length ? ' · uses ' + roles.join(', ') : ''} · ${e.pieces} tile pairs`)));
  }
  dlg.showModal();
}
function importData(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Error('Not JSON.'); }
  if (d && d.format === 'isom-optimized-layout') return importLayout(d);
  if (!d || !TILESETS[d.tileset] || !Number.isInteger(d.brush) || !Number.isInteger(d.w) || !Number.isInteger(d.h) || !Array.isArray(d.strokes)) throw new Error('Not a painter map: it needs tileset, brush, w, h and strokes.');
  // "Copy strokes" and the generated brush samples hold one flat list of placements; a saved map holds a list of strokes
  let st = d.strokes;
  if (st.length && typeof st[0][0] === 'number') st = [st];
  if (!st.every(s => Array.isArray(s) && s.every(c => Array.isArray(c) && c.length === 3 && c.every(Number.isInteger)))) throw new Error('Strokes must be lists of [x, y, brush].');
  const apply = () => {
    if (!T.types[d.brush]) { alert(`Brush ${d.brush} does not exist in ${TILESETS[d.tileset].label}.`); return; }
    if (mode !== 'paint') setMode('paint');
    selectBrush(d.brush);
    W = Math.max(2, d.w + d.w % 2); H = Math.max(1, d.h); strokes = st;
    saveDraft(); rebuild();
  };
  if (d.tileset !== curKey) loadTileset(d.tileset, apply); else apply();
}
function importText(text, btn, label) { try { importData(text); flash(btn, 'Imported', label); } catch (e) { alert(`Could not import: ${e.message}`); } }
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify(exportData(), null, 1)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `isom-${curKey}-${typeName(brush).replace(/\W+/g, '_')}-${W}x${H}.json` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('import').onclick = () => $('importfile').click();
$('layoutcancel').onclick = () => $('layoutpick').close();
$('importfile').onchange = async () => { const f = $('importfile').files[0]; if (f) importText(await f.text(), 'import', 'Import file'); $('importfile').value = ''; };
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(exportData())); flash('copy', 'Copied', 'Copy'); } catch (e) { flash('copy', 'Copy failed', 'Copy'); }
};
$('paste').onclick = async () => {
  let text; try { text = await navigator.clipboard.readText(); } catch (e) { text = prompt('Paste a map here:'); }
  if (text) importText(text, 'paste', 'Paste');
};
// drop a map file anywhere on the page
addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', async e => { const f = e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); importText(await f.text(), 'import', 'Import file'); });
loadTileset('Twilight', () => selectBrush(TILESETS.Twilight && T.brushes.find(b => b.name === 'Water') ? T.brushes.find(b => b.name === 'Water').index : order[1][0]));

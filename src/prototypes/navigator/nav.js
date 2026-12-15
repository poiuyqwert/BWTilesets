// ===== Terrain navigator prototype =====
let T, TS, curKey;
const { QUADS, QUAD_NAMES, SHAPES, linkName } = ISOM;
let COLS = 64;
const SIDES = ['left', 'top', 'right', 'bottom'];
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
const attr = s => esc(s).replace(/"/g, '&quot;');
const tipLines = (...a) => a.filter(Boolean).join('\n');
let atlas = null; const atlasImgs = {};

// ---- names ----
const typeName = tt => (T.types[tt] && T.types[tt].name) || `terrain type ${tt}`;
const shortName = tt => typeName(tt);
let softNames = {};
function softName(l) {
  if (softNames[l]) return softNames[l];
  for (const tr of Object.values(T.transitions)) for (const g of tr.groups) { const L = T.groups[g].links; if ([L.left, L.top, L.right, L.bottom].includes(l)) return `a face link of ${typeName(tr.index)}`; }
  return 'unused';
}
const linkIdShort = id => !id ? '—' : id >= 255 ? ISOM.linkIdName(id).replace('_', ' ') : (T.types.find(t => t.linkId === id && t.sort >= 0) || { name: id }).name;
const FLAGS = [[0x0001, 'Walkable'], [0x0004, 'Unwalkable'], [0x0080, 'Unbuildable'], [0x0800, 'Occupied'], [0x0040, 'Creep'], [0x1000, 'Receding creep'], [0x4000, 'Temporary creep'],
  [0x0200, 'Mid ground'], [0x0400, 'High ground'], [0x0010, 'Has doodad cover'], [0x0100, 'Blocks view'], [0x2000, 'Cliff edge'], [0x8000, 'Special placeable']];

// ---- value chips ----
const chip = (kind, icon, text, tip, extra = '') => `<span class="v v-${kind}" data-tip="${attr(tip)}" ${extra}><i aria-hidden="true">${icon}</i>${esc(text)}</span>`;
const K = {
  isom: v => chip('isom', '◆', v, tipLines(`ISOM value ${v}`, 'What painting writes into a diamond; it indexes an isomLinks row.')),
  type: tt => chip('type', '⬢', tt, tipLines(`Terrain type ${tt}: ${typeName(tt)}`, 'CV5 word 0, an index into the editor\'s terrain-type table.')),
  group: g => chip('group', '▤', g, tipLines(`CV5 group ${g}${g % 2 ? ' (right half)' : ' (left half)'}`, `One entry of ${TS.label}'s CV5 file.`)),
  slot: s => chip('slot', '⊡', s, `Slot ${s} (0–15)`),
  link: l => l > 48 ? chip('hard', '↔', linkName(l), tipLines(`Hard link ${linkName(l)} (${l})`, 'Marks which part of a transition shape the CV5 group is.'))
    : chip('soft', '↔', l, tipLines(`Soft link ${l}: ${softName(l)}`, 'Names plain terrain on this link side.')),
  linkId: id => chip('linkid', '⋈', linkIdShort(id), id >= 255 ? tipLines(`LinkId ${id}`, 'Only matches the same transition.') : tipLines(`LinkId ${id}: ${linkIdShort(id)} brush`, 'Matches any quadrant with the same LinkId.')),
  stack: c => chip('stack', '⇕', c, tipLines(`Stack connector ${c}`, c ? `Goes under a CV5 group whose stack bottom is ${c}.` : 'None.')),
  brush: tt => chip('brush', '■', typeName(tt), tipLines(`${typeName(tt)} brush`, 'Click to open it.'), `data-go="brush:${tt}"`),
  trans: tt => chip('type', '⬢', `${tt} ${typeName(tt)}`, tipLines(`${typeName(tt)} transition (terrain type ${tt})`, 'Click to open it.'), `data-go="trans:${tt}" style="cursor:pointer"`),
};

// ---- tooltip ----
const tip = $('tip');
function showTip(text, x, y) {
  tip.textContent = text; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let left = x + 14, top = y + 16;
  if (left + r.width > innerWidth - 8) left = x - r.width - 10;
  if (top + r.height > innerHeight - 8) top = y - r.height - 12;
  tip.style.left = Math.max(8, left) + 'px'; tip.style.top = Math.max(8, top) + 'px';
}
document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t.getAttribute('data-tip'), e.clientX, e.clientY); });
document.addEventListener('mousemove', e => { if (!tip.hidden) { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t.getAttribute('data-tip'), e.clientX, e.clientY); } });
document.addEventListener('mouseout', e => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t && !t.contains(e.relatedTarget)) tip.hidden = true; });
// clickable chips navigate
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-go]'); if (!t) return;
  const [kind, id, shape] = t.dataset.go.split(':');
  go({ ts: curKey, kind, id: +id, shape: shape === undefined ? null : +shape });
});

// ---- art ----
function drawMega(ctx, m, x, y, s) {
  if (m < 0 || m === undefined) { ctx.fillStyle = '#000'; ctx.fillRect(x, y, s, s); return; }
  ctx.drawImage(atlas, (m % COLS) * 32, Math.floor(m / COLS) * 32, 32, 32, x, y, s, s);
}
function drawTile(ctx, t, x, y, s) { const g = T.groups[t >> 4]; drawMega(ctx, g ? g.mega[t & 15] : -1, x, y, s); }
function drawPair(ctx, g, sub, x, y, s) { drawMega(ctx, T.groups[g].mega[sub], x, y, s); drawMega(ctx, T.groups[g + 1].mega[sub], x + s, y, s); }
function pairCanvas(g, sub = 0, s = 48) {
  const c = el('canvas', { class: 'art' }); c.width = 2 * s; c.height = s;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; drawPair(ctx, g, sub, 0, 0, s); return c;
}
let thumbCache = new Map();
function brushThumb(tt) {
  if (thumbCache.has(tt)) return thumbCache.get(tt);
  const c = pairCanvas(T.byType[tt][0], 0, 32); const u = c.toDataURL(); thumbCache.set(tt, u); return u;
}
function mapCanvas(m, x0, y0, w, h, scale = 1) {
  const c = el('canvas', { class: 'art' }); c.width = w * 32 * scale; c.height = h * 32 * scale;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) drawTile(ctx, m.tiles[(y0 + y) * m.tileW + x0 + x], x * 32 * scale, y * 32 * scale, 32 * scale);
  return { c, ctx };
}
let shapeMaps = new Map();
function shapeCanvas(v) {
  const row = T.rows[v], tr = T.transitions[row.tt];
  let m = shapeMaps.get(v);
  if (!m) {
    m = new ISOM.IsomMap(T, 12, 8, tr ? tr.outer : row.tt, 3);
    m.resetChanged(); m.setDiamond(3, 3, v);
    const q = []; for (const k of QUADS) { const [nx, ny] = ISOM.IsomMap.neighbor(3, 3, k); if (m.needsUpdate(nx, ny)) q.push([nx, ny]); }
    m.radiallyUpdate(q); m.updateTilesFromIsom();
    shapeMaps.set(v, m);
  }
  const { c, ctx } = mapCanvas(m, 2, 1, 8, 4, 1);
  ctx.translate(-64, -32);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.rect(64, 32, 256, 128); ctx.moveTo(128, 96); ctx.lineTo(192, 128); ctx.lineTo(256, 96); ctx.lineTo(192, 64); ctx.closePath(); ctx.fill('evenodd');
  ctx.strokeStyle = '#ffc56b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(128, 96); ctx.lineTo(192, 64); ctx.lineTo(256, 96); ctx.lineTo(192, 128); ctx.closePath(); ctx.stroke();
  return c;
}

// ---- graph model (rebuilt for each tileset) ----
let transitions, nbrs, root, layout, children, parentTransition;
function buildModel() {
  transitions = Object.values(T.transitions);
  // a cliff transition has face rows: soft links that no brush uses (face links); the rest are flat transitions
  const brushLinks = new Set(T.brushes.map(b => T.groups[T.byType[b.index][0]].links.left));
  for (const tr of transitions) {
    tr.stacked = tr.groups.some(g => T.groups[g].stack.top || T.groups[g].stack.bottom);
    tr.cliff = tr.groups.some(g => SIDES.some(k => { const l = T.groups[g].links[k]; return l > 0 && l <= ISOM.SOFT && !brushLinks.has(l); }));
  }
  nbrs = {};
  for (const b of T.brushes) nbrs[b.index] = [];
  for (const tr of transitions) { nbrs[tr.outer].push({ tr, other: tr.inner }); nbrs[tr.inner].push({ tr, other: tr.outer }); }
  root = T.brushes.reduce((a, b) => nbrs[b.index].length > nbrs[a.index].length ? b : a).index;
  layout = {}; children = {}; parentTransition = {};
  const seen = new Set([root]); const q = [root]; children[root] = [];
  while (q.length) {
    const n = q.shift();
    const list = nbrs[n].slice().sort((a, b) => (T.types[a.other].sort) - (T.types[b.other].sort));
    for (const { tr, other } of list) if (!seen.has(other)) { seen.add(other); children[n].push(other); children[other] = []; parentTransition[other] = tr; q.push(other); }
  }
  let row = 0;
  const place = (n, d) => {
    if (!children[n].length) { layout[n] = { d, r: row++ }; return; }
    children[n].forEach(c => place(c, d + 1));
    const rs = children[n].map(c => layout[c].r);
    layout[n] = { d, r: (Math.min(...rs) + Math.max(...rs)) / 2 };
  };
  place(root, 0);
  // brushes not reachable from the root (none in vanilla) go in their own column
  for (const b of T.brushes) if (!layout[b.index]) layout[b.index] = { d: 0, r: row++ };
  layout.rows = row;
}
const TS_ORDER = ['badlands', 'platform', 'install', 'ashworld', 'jungle', 'Desert', 'Ice', 'Twilight'];
function loadTileset(key, then) {
  const ts = TILESETS[key];
  const finish = () => {
    TS = ts; curKey = key; COLS = ts.cols; atlas = atlasImgs[key];
    const tb = TABLES[ts.table];
    T = ISOM.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
    softNames = {};
    for (const b of T.brushes) softNames[T.groups[T.byType[b.index][0]].links.left] = `${b.name}'s brush link`;
    thumbCache = new Map(); shapeMaps = new Map(); vcache = {}; collapsed.clear(); sampleBrush = null;
    buildModel();
    $('ts-title').textContent = `Tileset Editor · ${ts.label}`;
    $('ts-select').value = key;
    then();
  };
  if (atlasImgs[key]) return finish();
  const img = new Image(); img.onload = () => { atlasImgs[key] = img; finish(); }; img.src = ts.atlas;
}
const NODE_W = 126, NODE_H = 36, COL_W = 196, ROW_H = 50, PAD = 14;
const nodeXY = tt => [PAD + layout[tt].d * COL_W, PAD + layout[tt].r * ROW_H];

// ---- navigation state ----
let state = null; const hist = []; let hpos = -1; let ws = 'terrain';
let subtab = 'shapes', seed = 3;
function show(s) {
  if (s.ts !== curKey) { loadTileset(s.ts, () => show(s)); return; }
  ws = 'terrain'; state = s; render();
}
function go(s, push = true) {
  if (s.ts === curKey) {
    if (s.kind === 'brush' && !T.types[s.id]) return;
    if (s.kind === 'trans' && !T.transitions[s.id]) return;
  }
  if (push) { hist.splice(hpos + 1); hist.push(s); hpos = hist.length - 1; }
  show(s);
}
function openTileset(key) { go({ ts: key, kind: 'brush', id: TILESETS[key].default, shape: null }); }
$('back').onclick = () => { if (hpos > 0) { hpos--; show(hist[hpos]); } };
$('fwd').onclick = () => { if (hpos < hist.length - 1) { hpos++; show(hist[hpos]); } };
const sel = $('ts-select');
for (const k of TS_ORDER) sel.append(el('option', { value: k }, TILESETS[k].label));
sel.onchange = () => openTileset(sel.value);
document.addEventListener('keydown', e => { if (e.altKey && e.key === 'ArrowLeft') $('back').click(); if (e.altKey && e.key === 'ArrowRight') $('fwd').click(); });

const WORKSPACES = [
  ['terrain', 'Terrain'], ['doodads', 'Doodads'], ['special', 'Direct tiles'], ['art', 'Art library'], ['check', 'Check'], ['preview', 'Preview'],
];
const PLACEHOLDER = {
  doodads: 'One entry per doodad (width × height), with its full image, placeability grid, overlay and name. Not part of this prototype.',
  special: 'CV5 groups of terrain type 0 that ISOM never places: the creep group (CV5 group 1) and the direct tiles. Not part of this prototype.',
  art: 'Megatiles, minitiles and the WPE palette, with where-used lists and minitile flags painting. Not part of this prototype.',
  check: 'The live validation list. Every vanilla tileset passes every ISOM check, hence the 0 badge. Not part of this prototype.',
  preview: 'The ISOM painting sandbox from the explainer page. Not part of this prototype.',
};
function renderTabs() {
  const box = $('ws'); box.innerHTML = '';
  for (const [k, n] of WORKSPACES) box.append(el('button', { 'aria-pressed': ws === k, onclick: () => { ws = k; render(); }, html: esc(n) + (k === 'check' ? '<span class="badge">0</span>' : '') }));
  $('back').disabled = hpos <= 0; $('fwd').disabled = hpos >= hist.length - 1;
}

// ---- graph view ----
let hoverKey = null;
function graphSvg() {
  const W = PAD * 2 + (Math.max(...Object.values(layout).filter(o => o.d !== undefined).map(o => o.d)) * COL_W) + NODE_W;
  const H = PAD * 2 + (layout.rows - 1) * ROW_H + NODE_H;
  let s = `<svg class="graph" viewBox="0 0 ${W} ${H}" style="max-width:${Math.round(W * 1.1)}px;margin:0 auto" role="img" aria-label="Terrain graph: brushes joined by transitions">`;
  const related = new Set();
  if (hoverKey) {
    const [k, id] = hoverKey.split(':'); const n = +id;
    if (k === 'brush') { related.add('brush:' + n); for (const { tr, other } of nbrs[n]) { related.add('trans:' + tr.index); related.add('brush:' + other); } }
    else { const tr = T.transitions[n]; related.add('trans:' + n); related.add('brush:' + tr.outer); related.add('brush:' + tr.inner); }
  }
  const dim = key => hoverKey && !related.has(key) ? ' dim' : '';
  for (const tr of transitions) {
    const [a, b] = [tr.outer, tr.inner];
    const [pa, pb] = layout[a].d <= layout[b].d ? [a, b] : [b, a];
    const [x1, y1] = nodeXY(pa), [x2, y2] = nodeXY(pb);
    const sx = x1 + NODE_W, sy = y1 + NODE_H / 2, ex = x2, ey = y2 + NODE_H / 2, mx = (sx + ex) / 2;
    const sel = state && state.kind === 'trans' && state.id === tr.index;
    const key = 'trans:' + tr.index;
    const label = `⬢${tr.index}`;
    s += `<g class="connection ${tr.cliff ? 'cliff' : 'flat'}${sel ? ' sel' : ''}${dim(key)}" data-key="${key}">
      <path d="M${sx},${sy} C${sx + 30},${sy} ${ex - 90},${ey} ${ex - 52},${ey} L${ex},${ey}"/>
      <g class="pill" data-go="trans:${tr.index}" data-tip="${attr(transTip(tr))}">
        <rect x="${ex - 52}" y="${ey - 10}" width="44" height="20" rx="10"/>
        <text x="${ex - 30}" y="${ey + 4}" text-anchor="middle" font-size="11" font-family="IBM Plex Mono, monospace" style="fill:var(--k-type)">${label}</text>
      </g></g>`;
  }
  for (const b of T.brushes) {
    const [x, y] = nodeXY(b.index), key = 'brush:' + b.index;
    const sel = state && state.kind === 'brush' && state.id === b.index;
    const name = b.name.length > 9 && b.name.includes(' ') ? [b.name.slice(0, b.name.lastIndexOf(' ')), b.name.slice(b.name.lastIndexOf(' ') + 1)] : [b.name];
    s += `<g class="node${sel ? ' sel' : ''}${dim(key)}" data-key="${key}" data-go="brush:${b.index}" data-tip="${attr(brushTip(b.index))}">
      <rect class="box" x="${x}" y="${y}" width="${NODE_W}" height="${NODE_H}" rx="7"/>
      <image href="${brushThumb(b.index)}" x="${x + 5}" y="${y + 6}" width="48" height="24" style="image-rendering:pixelated"/>
      ${name.map((t, i) => `<text x="${x + 59}" y="${y + (name.length === 1 ? 22 : 16 + i * 12)}" font-size="${name.length === 1 ? (b.name.length > 10 ? 10 : 12) : 11}" font-weight="600" style="fill:var(--fg)">${esc(t)}</text>`).join('')}
    </g>`;
  }
  return s + '</svg>';
}
function renderGraph(box) {
  box.innerHTML = graphSvg();
  const svg = box.querySelector('svg');
  svg.addEventListener('mouseover', e => { const g = e.target.closest('[data-key]'); const k = g ? g.dataset.key : null; if (k !== hoverKey) { hoverKey = k; renderGraph(box); } });
  svg.addEventListener('mouseleave', () => { if (hoverKey) { hoverKey = null; renderGraph(box); } });
}

// ---- editors ----
function crumbs() {
  const parts = [`<a data-go="brush:${root}">Terrain</a>`];
  if (state.kind === 'brush') parts.push(`<span>${esc(typeName(state.id))} brush</span>`);
  else {
    const tr = T.transitions[state.id];
    parts.push(`<a data-go="brush:${tr.outer}">${esc(typeName(tr.outer))}</a>`, `<span>${esc(typeName(state.id))}</span>`);
    if (subtab === 'shapes' && state.shape != null) parts.push(`<span>${SHAPES[state.shape].name}</span>`);
  }
  return `<div class="crumbs">${parts.join('<span class="sep">›</span>')}</div>`;
}
function brushEditor(tt) {
  const b = T.types[tt], g = T.byType[tt][0], G = T.groups[g];
  const box = el('div', { class: 'pane' });
  box.innerHTML = crumbs() + `<div class="edhead"><div class="note">Brush</div><h2>${esc(b.name)}</h2>
    <div class="chips">${K.type(tt)} ${K.isom(b.isomValue)} ${K.linkId(b.linkId)} ${K.link(G.links.left)} <span class="note">tile pair</span> ${K.group(g)} ${K.group(g + 1)}</div></div>`;
  // tiling preview
  const prev = el('div', { class: 'section' });
  prev.append(el('div', { class: 'chips', html: `<h3>Tiling preview</h3><span class="note">this brush alone, as ISOM fills it: mostly common slots, occasionally rare slots</span>` }));
  const m = new ISOM.IsomMap(T, 20, 6, tt, seed);
  const { c } = mapCanvas(m, 0, 0, 20, 6); c.style.width = '100%';
  prev.append(c, el('div', {}, el('button', { onclick: () => { seed++; render(); } }, 'Re-roll')));
  box.append(prev);
  // slots
  const slots = el('div', { class: 'section' });
  slots.append(el('h3', {}, 'Slots (left and right halves of the tile pair)'));
  const grid = el('div', { class: 'slotgrid' });
  const Lm = G.mega; let common = 0; for (; common < 16 && Lm[common] !== -1; ++common);
  const kind = i => i < common ? 'common' : Lm[i] === -1 ? 'gap' : 'rare';
  grid.append(el('div', {}, 'slot'));
  for (let i = 0; i < 16; i++) grid.append(el('div', { class: 'hd', html: K.slot(i) }));
  const row = (lbl, w, draw) => { grid.append(el('div', { html: lbl })); for (let i = 0; i < 16; i++) { const cv = el('canvas'); cv.width = w; cv.height = 32; const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; draw(ctx, i); grid.append(el('div', { class: kind(i), 'data-tip': `Slot ${i}: ${kind(i)}` }, cv)); } };
  row(`${K.group(g)}`, 32, (ctx, i) => drawMega(ctx, Lm[i], 0, 0, 32));
  row(`${K.group(g + 1)}`, 32, (ctx, i) => drawMega(ctx, T.groups[g + 1].mega[i], 0, 0, 32));
  row('tile pair', 64, (ctx, i) => drawPair(ctx, g, i, 0, 0, 32));
  slots.append(el('div', { class: 'tablewrap' }, grid), el('p', { class: 'note', html: common ? `${common} common slots (green), ${Lm.slice(common + 1).filter(x => x !== -1).length} rare slots (dashed). A null tile ends the common slots.` : 'No common slots: every slot holds a null tile, so ISOM always uses slot 0, which draws the null tile (all black). That is intended here.' }));
  // group flags + transitions side by side
  const two = el('div', { class: 'section', style: 'display:grid;gap:14px' });
  const fl = el('div', { style: 'display:grid;gap:6px' });
  fl.append(el('h3', {}, 'Group flags, per half'));
  const fg = el('div', { class: 'flags' });
  fg.append(el('span', { class: 'h' }, 'group flag'), el('span', { class: 'h', html: 'left' }), el('span', { class: 'h' }, 'right'));
  const fL = TS.flags[g], fR = TS.flags[g + 1];
  for (const [bit, name] of FLAGS) {
    fg.append(el('span', {}, name));
    for (const f of [fL, fR]) { const cb = el('input', { type: 'checkbox', disabled: '' }); cb.checked = !!(f & bit); fg.append(el('span', {}, cb)); }
  }
  fl.append(fg, el('p', { class: 'note' }, fL === fR ? 'Both halves have the same group flags.' : 'The two halves have different group flags.'));
  const cn = el('div', { style: 'display:grid;gap:6px;min-width:0' });
  cn.append(el('h3', {}, `Transitions (${nbrs[tt].length})`));
  for (const { tr, other } of nbrs[tt]) {
    const role = tr.outer === tt ? 'outer brush' : 'inner brush';
    const cv = shapeCanvas(tr.start + (tr.outer === tt ? 0 : 2));
    cn.append(el('div', { class: 'conn' }, cv, el('div', { style: 'display:grid;gap:4px;min-width:0', html: `<div>${K.trans(tr.index)}</div><div class="note">with ${K.brush(other)}: this brush is the ${role}; ${tr.cliff ? 'cliff transition' : 'flat transition'}</div><div><button data-go="trans:${tr.index}">Open</button></div>` })));
  }
  two.append(cn, fl);
  box.append(slots, two);
  return box;
}
function transEditor(id) {
  const tr = T.transitions[id];
  const box = el('div', { class: 'pane' });
  const stackVals = [...new Set(tr.groups.flatMap(g => [T.groups[g].stack.top, T.groups[g].stack.bottom]).filter(Boolean))].sort();
  box.innerHTML = crumbs() + `<div class="edhead"><div class="note">${tr.cliff ? 'Cliff transition' : 'Flat transition'}${tr.stacked ? ' · uses stack connectors' : ''}</div><h2>${esc(typeName(id))}</h2>
    <div class="chips">${K.type(id)} ${K.isom(tr.start)}–${K.isom(tr.start + 13)} <span class="note">outer brush</span> ${K.brush(tr.outer)} <span class="note">inner brush</span> ${K.brush(tr.inner)} <span class="note">${tr.groups.length} tile pairs</span>
    ${tr.stacked ? `<span class="note">stack connectors</span> ${stackVals.map(K.stack).join(' ')}` : ''}</div></div>`;
  const borrowed = [];
  for (let s = 0; s < 14; s++) for (const q of QUADS) if (!SHAPES[s][q].outside && T.rowInfo[tr.start + s].quadGroups[q] < 0) borrowed.push(`${SHAPES[s].name} ${QUAD_NAMES[q]} shape quadrant`);
  if (borrowed.length) box.append(el('div', { class: 'info-strip', html: `<b>Borrowed quadrants.</b> ${borrowed.length} shape quadrants have no CV5 group of their own: the ${borrowed.map(esc).join(', ')}. Their links are taken from Edge shapes, which Chkdraft does on purpose for this kind of transition (FlatNoFlanks).` }));
  // preview
  const pv = el('div', { class: 'section' });
  pv.append(el('div', { class: 'chips', html: `<h3>In context</h3><span class="note">${esc(typeName(tr.inner))} painted onto ${esc(typeName(tr.outer))}</span>` }));
  const m = new ISOM.IsomMap(T, 22, 9, tr.outer, seed);
  for (const [x, y] of [[9, 3], [10, 4], [8, 4], [9, 5], [11, 5], [12, 4], [10, 6]]) m.place(x, y, tr.inner);
  const { c } = mapCanvas(m, 0, 0, 22, 9); c.style.width = '100%';
  pv.append(c, el('div', {}, el('button', { onclick: () => { seed++; render(); } }, 'Re-roll')));
  box.append(pv);
  // sub tabs
  const st = el('div', { class: 'section' });
  const tabs = el('div', { class: 'subtabs' });
  for (const [k, n] of [['shapes', 'Shapes'], ['stacks', 'Stacks'], ['pairs', `Tile pairs (${tr.groups.length})`]]) tabs.append(el('button', { 'aria-pressed': subtab === k, onclick: () => { subtab = k; render(); } }, n));
  st.append(tabs);
  if (subtab === 'shapes') {
    const grid = el('div', { class: 'shapes' });
    for (let s = 0; s < 14; s++) {
      const v = tr.start + s;
      const card = el('button', { class: 'shape' + (state.shape === s ? ' sel' : ''), onclick: () => go({ kind: 'trans', id, shape: s }) }, shapeCanvas(v), el('span', { class: 'nm' }, SHAPES[s].name), el('span', { class: 'lb', html: `ISOM value ${K.isom(v)}` }));
      grid.append(card);
    }
    st.append(grid);
    if (state.shape != null) {
      const v = tr.start + state.shape, row = T.rows[v], info = T.rowInfo[v];
      let h = `<h3>${SHAPES[state.shape].name} ${K.isom(v)}</h3><div class="tablewrap"><table><thead><tr><th>Shape quadrant</th><th>Tile pair</th><th>Links</th><th>LinkId</th></tr></thead><tbody>`;
      for (const q of QUADS) {
        const [a, b] = ISOM.QLINKS[q], g = info.quadGroups[q];
        h += `<tr><td><span class="q q-${q}">${QUAD_NAMES[q]}</span></td><td>${g >= 0 ? `<canvas data-pair="${g}"></canvas> ${K.group(g)}` : `<span class="note">${SHAPES[state.shape][q].outside ? 'outside quadrant' : 'borrowed quadrant'}</span>`}</td><td>${a} ${K.link(row[q][a])} ${b} ${K.link(row[q][b])}</td><td>${K.linkId(row[q].linkId)}</td></tr>`;
      }
      const d = el('div', { style: 'display:grid;gap:6px', html: h + '</tbody></table></div>' });
      d.querySelectorAll('canvas[data-pair]').forEach(cv => { const p = pairCanvas(+cv.dataset.pair, 0, 24); p.style.cssText = 'width:64px;vertical-align:middle;display:inline-block'; cv.replaceWith(p); });
      st.append(d);
    } else st.append(el('p', { class: 'note' }, 'Select a shape to see which tile pair fills each shape quadrant.'));
  } else if (subtab === 'stacks') {
    if (!tr.stacked) st.append(el('p', { class: 'note' }, 'None of this transition\'s tile pairs use stack connectors, so none of them forms a stack.'));
    const box2 = el('div', { class: 'connectors' });
    for (const n of stackVals) {
      const above = tr.groups.filter(g => T.groups[g].stack.bottom === n), below = tr.groups.filter(g => T.groups[g].stack.top === n);
      const thumbs = list => { const t = el('div', { class: 'thumbs' }); for (const g of list) { const p = pairCanvas(g, 0, 40); t.append(el('div', { class: 'thumb' }, p, el('span', { html: K.group(g) }))); } return t; };
      box2.append(el('div', { class: 'connector' }, el('div', { html: `<h3>Stack connector ${K.stack(n)}</h3><span class="note">any tile pair in the first line can sit directly above any tile pair in the second</span>` }),
        el('div', { class: 'note' }, `stack bottom = ${n} (${above.length})`), thumbs(above), el('div', { class: 'note' }, `stack top = ${n} (${below.length})`), thumbs(below)));
    }
    st.append(box2);
  } else {
    const grid = el('div', { class: 'pairs' });
    const fills = {};
    for (let s = 0; s < 14; s++) for (const q of QUADS) { const g = T.rowInfo[tr.start + s].quadGroups[q]; if (g >= 0) (fills[g] = fills[g] || []).push(`${SHAPES[s].name} ${QUAD_NAMES[q]} shape quadrant`); }
    for (const g of tr.groups) {
      const G = T.groups[g];
      grid.append(el('div', { class: 'paircard' }, pairCanvas(g, 0, 48), el('div', { html: `${K.group(g)} ${G.stack.top || G.stack.bottom ? `⇕ ${K.stack(G.stack.top)}/${K.stack(G.stack.bottom)}` : ''}<div>${SIDES.map(k => K.link(G.links[k])).join(' ')}</div><div class="note" data-tip="${attr((fills[g] || ['No shape quadrant (reached only through the link key)']).join('\n'))}">${fills[g] ? `fills ${fills[g].length} shape quadrant${fills[g].length > 1 ? 's' : ''}` : 'no shape quadrant'}</div>` })));
    }
    st.append(grid);
  }
  box.append(st);
  return box;
}

// ---- render ----
function render() {
  renderTabs();
  const w = $('workspace'); w.innerHTML = '';
  if (ws !== 'terrain') {
    const n = WORKSPACES.find(x => x[0] === ws)[1];
    w.append(el('div', { class: 'pane placeholder' }, el('h2', {}, n), el('p', {}, PLACEHOLDER[ws]), el('div', {}, el('button', { onclick: () => { ws = 'terrain'; render(); } }, 'Back to Terrain'))));
    return;
  }
  const main = el('div', { class: 'main' + (WIDE_VIEWS.has(view) ? ' wide' : '') });
  main.append(navigatorPane(), state.kind === 'brush' ? brushEditor(state.id) : transEditor(state.id));
  w.append(main);
}
go({ ts: 'Twilight', kind: 'trans', id: 34, shape: 0 });

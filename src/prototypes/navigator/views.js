// ===== Alternative displays of the brushes and transitions =====
const VIEWS = [
  ['graph', 'Graph', 'Brushes as boxes joined by connections, one per transition, laid out as the brush tree from the root brush.'],
  ['diamonds', 'Diamonds', 'The same brush tree, top to bottom, with every brush and every transition drawn as an ISOM diamond of its own terrain. Transitions sit between the brushes they join.'],
  ['map', 'Map', 'One small generated map that contains every brush and every transition, each brush nested inside the one it borders. Hover to identify, click to open.'],
  ['matrix', 'Matrix', 'Every brush against every other. A cell shows the transition that joins them (outer brush down the left, inner brush across the top); an empty cell says how many transitions apart they are.'],
  ['brushes', 'Brushes', 'Only the brushes, as the brush tree. Pick one to see its generated brush sample, which shows every tile pair of its parent transition. Hover a diamond to identify it, click to open it.'],
  ['outline', 'Outline', 'An indented list of the brush tree, like a file tree. Each brush lists the transitions to its child brushes. Easy to build with a standard tree widget.'],
  ['gallery', 'Gallery', 'Two shelves of cards: the brushes, then the transitions grouped by their outer brush.'],
];
const WIDE_VIEWS = new Set(['diamonds', 'map', 'matrix', 'brushes']);
let sampleBrush = null; // the brush whose brush sample the Brushes view shows (reset per tileset)
let view = 'graph';
let vcache = {};
const collapsed = new Set();

// ---- shared pictures ----
function cached(key, make) { return vcache[key] || (vcache[key] = make()); }
function clipDiamond(ctx, cx, cy, hw, hh) { ctx.beginPath(); ctx.moveTo(cx - hw, cy); ctx.lineTo(cx, cy - hh); ctx.lineTo(cx + hw, cy); ctx.lineTo(cx, cy + hh); ctx.closePath(); ctx.clip(); }
function brushDiamond(tt) {
  return cached('bd' + tt, () => {
    const m = new ISOM.IsomMap(T, 6, 4, tt, 2);
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.translate(-64, -32);
    clipDiamond(ctx, 128, 64, 64, 32);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) drawTile(ctx, m.tiles[y * 6 + x], x * 32, y * 32, 32);
    return c.toDataURL();
  });
}
function transDiamond(tr) {
  return cached('td' + tr.index, () => {
    shapeCanvas(tr.start); const m = shapeMaps.get(tr.start);
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.translate(-128, -64);
    clipDiamond(ctx, 192, 96, 64, 32);
    for (let y = 0; y < m.tileH; y++) for (let x = 0; x < m.tileW; x++) drawTile(ctx, m.tiles[y * m.tileW + x], x * 32, y * 32, 32);
    return c.toDataURL();
  });
}
function transThumb(tr) {
  return cached('tt' + tr.index, () => {
    const m = new ISOM.IsomMap(T, 12, 8, tr.outer, 5);
    for (const [x, y] of [[5, 3], [6, 4], [4, 4], [5, 5]]) m.place(x, y, tr.inner);
    const c = document.createElement('canvas'); c.width = 224; c.height = 128;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.translate(-64, -48);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) drawTile(ctx, m.tiles[y * 12 + x], x * 32, y * 32, 32);
    return c.toDataURL();
  });
}
function brushArea(tt) {
  return cached('bf' + tt, () => {
    const m = new ISOM.IsomMap(T, 8, 4, tt, 2);
    const c = document.createElement('canvas'); c.width = 192; c.height = 96;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.translate(-32, -16);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) drawTile(ctx, m.tiles[y * 8 + x], x * 32, y * 32, 32);
    return c.toDataURL();
  });
}
const isSel = key => state && ((key === 'brush:' + state.id && state.kind === 'brush') || (key === 'trans:' + state.id && state.kind === 'trans'));
function relatedKeys(key) {
  const out = new Set(); if (!key) return out;
  const [k, id] = key.split(':'); const n = +id;
  out.add(key);
  if (k === 'brush') for (const { tr, other } of nbrs[n]) { out.add('trans:' + tr.index); out.add('brush:' + other); }
  else { const tr = T.transitions[n]; out.add('brush:' + tr.outer); out.add('brush:' + tr.inner); }
  return out;
}
function brushTip(tt) { const b = T.types[tt]; return tipLines(`${b.name} brush`, `Terrain type ${tt} · ISOM value ${b.isomValue}`, `${nbrs[tt].length} transition${nbrs[tt].length === 1 ? '' : 's'}`, 'Click to open.'); }
function transTip(tr) { return tipLines(`${typeName(tr.index)} transition (terrain type ${tr.index})`, `Outer brush ${typeName(tr.outer)}, inner brush ${typeName(tr.inner)}`, tr.cliff ? 'Cliff transition: it has face rows.' : 'Flat transition: no face rows.', tr.stacked ? 'Uses stack connectors.' : 'No stack connectors.', 'Click to open.'); }

// ---- Diamonds: the brush tree on the ISOM grid ----
function renderDiamonds(box) {
  const pos = tt => [layout[tt].r * 132, layout[tt].d * 150];
  const pts = Object.keys(layout).filter(k => k !== 'rows').map(k => pos(+k));
  const minX = Math.min(...pts.map(p => p[0])) - 70, maxX = Math.max(...pts.map(p => p[0])) + 140, minY = Math.min(...pts.map(p => p[1])) - 40, maxY = Math.max(...pts.map(p => p[1])) + 60;
  const rel = relatedKeys(hoverKey);
  const dim = key => hoverKey && !rel.has(key) ? ' style="opacity:.25"' : '';
  const poly = (x, y, hw, hh) => `${x - hw},${y} ${x},${y - hh} ${x + hw},${y} ${x},${y + hh}`;
  let s = `<svg class="graph" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" style="max-width:${Math.round((maxX - minX) * 1.05)}px;margin:0 auto" role="img" aria-label="Brushes and transitions as ISOM diamonds">`;
  for (const tr of transitions) {
    const [a, b] = [pos(tr.outer), pos(tr.inner)];
    s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" style="stroke:${tr.cliff ? 'var(--conn-cliff)' : 'var(--conn-flat)'};stroke-width:2${tr.cliff ? '' : ';stroke-dasharray:5 4'}"${dim('trans:' + tr.index)}/>`;
  }
  for (const tr of transitions) {
    const [p0, p1] = layout[tr.outer].d < layout[tr.inner].d ? [pos(tr.outer), pos(tr.inner)] : [pos(tr.inner), pos(tr.outer)], x = p0[0] + (p1[0] - p0[0]) * 0.68, y = p0[1] + (p1[1] - p0[1]) * 0.6, key = 'trans:' + tr.index;
    s += `<g data-key="${key}" data-go="trans:${tr.index}" data-tip="${attr(transTip(tr))}" style="cursor:pointer"${dim(key)}>
      <image href="${transDiamond(tr)}" x="${x - 40}" y="${y - 20}" width="80" height="40" style="image-rendering:pixelated"/>
      <polygon points="${poly(x, y, 40, 20)}" style="fill:none;stroke:${isSel(key) ? 'var(--sel)' : 'var(--line)'};stroke-width:${isSel(key) ? 3 : 1.2}"/>
      <text x="${x + 44}" y="${y + 4}" font-size="11" font-family="IBM Plex Mono, monospace" style="fill:var(--k-type);paint-order:stroke;stroke:var(--panel2);stroke-width:3px">⬢${tr.index}</text></g>`;
  }
  for (const b of T.brushes) {
    const [x, y] = pos(b.index), key = 'brush:' + b.index;
    s += `<g data-key="${key}" data-go="brush:${b.index}" data-tip="${attr(brushTip(b.index))}" style="cursor:pointer"${dim(key)}>
      <image href="${brushDiamond(b.index)}" x="${x - 56}" y="${y - 28}" width="112" height="56" style="image-rendering:pixelated"/>
      <polygon points="${poly(x, y, 56, 28)}" style="fill:none;stroke:${isSel(key) ? 'var(--sel)' : 'var(--diamond, var(--accent))'};stroke-width:${isSel(key) ? 3.5 : 1.5}"/>
      <text x="${x}" y="${y + 44}" text-anchor="middle" font-size="12" font-weight="600" style="fill:var(--fg)">${esc(b.name)}</text></g>`;
  }
  box.innerHTML = s + '</svg>';
  hookHover(box, () => renderDiamonds(box));
}
function hookHover(box, rerender) {
  const root = box.firstElementChild;
  root.addEventListener('mouseover', e => { const g = e.target.closest('[data-key]'); const k = g ? g.dataset.key : null; if (k !== hoverKey) { hoverKey = k; rerender(); } });
  root.addEventListener('mouseleave', () => { if (hoverKey) { hoverKey = null; rerender(); } });
}

// ---- Map: one generated map containing everything ----
function rowAt(m, dx, dy) { if (!m.inBounds(dx, dy) || (dx + dy) % 2) return null; return m.central(dx, dy); }
function mapBase(m, S) {
  const base = document.createElement('canvas'); base.width = m.tileW * S; base.height = m.tileH * S;
  const ctx = base.getContext('2d'); ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < m.tileH; y++) for (let x = 0; x < m.tileW; x++) drawTile(ctx, m.tiles[y * m.tileW + x], x * S, y * S, S);
  return base;
}
// a map canvas: hover a diamond to identify it (and light up the rest of its terrain type), click to open it
function interactiveMap(box, m, base, S, { style = '', overlay = null, focus = null } = {}) {
  const k = S / 32;
  const c = el('canvas', { class: 'art', style: 'width:100%;cursor:crosshair;border-radius:6px;' + style });
  c.width = base.width * 2; c.height = base.height * 2;
  box.append(c);
  const ctx = c.getContext('2d');
  let hover = null; // {dx, dy, v}
  const typeOfKey = key => key ? +key.split(':')[1] : null;
  const diamond = (dx, dy) => { const cx = dx * 64 * k, cy = dy * 32 * k; ctx.beginPath(); ctx.moveTo(cx - 64 * k, cy); ctx.lineTo(cx, cy - 32 * k); ctx.lineTo(cx + 64 * k, cy); ctx.lineTo(cx, cy + 32 * k); ctx.closePath(); };
  const draw = () => {
    ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0);
    const selT = state ? state.id : null;
    const hovT = hover ? T.rows[hover.v].tt : typeOfKey(hoverKey);
    for (let dy = 0; dy < m.h; dy++) for (let dx = 0; dx < m.w; dx++) {
      const v = rowAt(m, dx, dy); if (v === null) continue;
      const tt = T.rows[v].tt;
      if (tt === hovT) { diamond(dx, dy); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill(); }
      if (tt === selT) { diamond(dx, dy); ctx.fillStyle = 'rgba(255,197,107,.22)'; ctx.fill(); }
      if (tt === focus && !hover) { diamond(dx, dy); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 0.75; ctx.stroke(); }
    }
    if (hover) { diamond(hover.dx, hover.dy); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
    if (overlay) overlay(ctx);
  };
  const at = e => {
    const r = c.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width * m.tileW * 32, py = (e.clientY - r.top) / r.height * m.tileH * 32;
    const [dx, dy] = ISOM.IsomMap.fromMapCoordinates(px, py); const v = rowAt(m, dx, dy);
    return v === null ? null : { dx, dy, v };
  };
  c.addEventListener('mousemove', e => {
    hover = at(e); draw();
    if (hover) { const row = T.rows[hover.v], info = T.rowInfo[hover.v]; showTip(info.kind === 'solid' ? tipLines(`${typeName(row.tt)} brush`, 'Click to open.') : tipLines(`${typeName(row.tt)} · ${SHAPES[info.shape].name}`, `terrain type ${row.tt}, ISOM value ${hover.v}`, 'Click to open this shape.'), e.clientX, e.clientY); }
    else tip.hidden = true;
  });
  c.addEventListener('mouseleave', () => { hover = null; tip.hidden = true; draw(); });
  c.addEventListener('click', e => {
    const h = at(e); if (!h) return; const row = T.rows[h.v], info = T.rowInfo[h.v];
    if (info.kind === 'solid') go({ ts: curKey, kind: 'brush', id: row.tt, shape: null });
    else { subtab = 'shapes'; go({ ts: curKey, kind: 'trans', id: row.tt, shape: info.shape }); }
  });
  draw();
}
function renderMap(box) {
  const ov = cached('overview', () => { const res = Overview.build(ISOM, T, children, root); return { ...res, base: mapBase(res.map, 16) }; });
  const S = 16;
  box.innerHTML = '';
  // brush labels at the centre of each brush's own area (leaves) or at the top of its area (parents)
  interactiveMap(box, ov.map, ov.base, S, { overlay: ctx => {
    ctx.font = '600 12px "IBM Plex Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const b of T.brushes) {
      const bx = ov.box[b.index]; const leaf = !bx.rows;
      const lx = (bx.x + bx.w / 2) * S, ly = leaf ? (bx.y + bx.h / 2) * S : (bx.y + 1.6) * S;
      const t = b.name; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(t, lx, ly); ctx.fillStyle = '#fff'; ctx.fillText(t, lx, ly);
    }
  } });
}

// ---- Brushes: the brush tree, and the selected brush's brush sample ----
function brushSample(tt) {
  return cached('sample' + tt, () => {
    const smp = SAMPLES[curKey][tt];
    let m;
    if (!smp) m = new ISOM.IsomMap(T, 16, 10, tt, 3); // the root brush: all base brush
    else { m = new ISOM.IsomMap(T, smp.w, smp.h, smp.parent, 3); for (const [x, y, b] of smp.strokes) if (m.inBounds(x, y)) m.place(x, y, b); }
    return { map: m, base: mapBase(m, 16), smp };
  });
}
function renderBrushes(box) {
  if (sampleBrush === null || !T.types[sampleBrush]) sampleBrush = state && state.kind === 'brush' ? state.id : state && state.kind === 'trans' ? [T.transitions[state.id].outer, T.transitions[state.id].inner].find(b => parentTransition[b] && parentTransition[b].index === state.id) ?? root : root;
  const rows = [];
  const brushRow = (tt, depth) => {
    const kids = children[tt] || [], open = !collapsed.has(tt);
    rows.push(`<div class="orow brush${tt === sampleBrush ? ' sel' : ''}" style="--d:${depth}" data-pick="${tt}" data-tip="${attr(tipLines(`${typeName(tt)} brush`, parentTransition[tt] ? `Brush sample: every tile pair of its parent transition ${typeName(parentTransition[tt].index)} (terrain type ${parentTransition[tt].index}).` : 'The root brush: its brush sample is all base brush.', 'Click to show its brush sample and open it.'))}">
      <button class="tw" data-toggle="${tt}" aria-label="${open ? 'Collapse' : 'Expand'}" ${kids.length ? '' : 'disabled style="visibility:hidden"'}>${open ? '▾' : '▸'}</button>
      <img src="${brushArea(tt)}" alt=""><b>${esc(typeName(tt))}</b></div>`);
    if (open) for (const k of kids) brushRow(k, depth + 1);
  };
  brushRow(root, 0);
  for (const b of T.brushes) if (!layout[b.index] || (b.index !== root && !parentTransition[b.index])) brushRow(b.index, 0);
  const { map: m, base, smp } = brushSample(sampleBrush);
  const name = typeName(sampleBrush);
  let head;
  if (!smp) head = `<h4>${esc(name)}</h4><p class="note">${esc(name)} is the root brush: it has no parent brush, so its brush sample is all base brush, with no transition. Pick a child brush to see its parent transition.</p>`;
  else {
    const tr = T.transitions[smp.tt], pairs = smp.pieces.length;
    head = `<h4>${esc(name)} on ${esc(typeName(smp.parent))}</h4>
      <p class="note">Every tile pair of the parent transition <span class="v v-type" data-go="trans:${tr.index}" data-tip="${attr(transTip(tr))}" style="cursor:pointer"><i>⬢</i>${tr.index}</span> ${esc(typeName(tr.index))}: ${pairs} tile pairs, ignoring which slot each one shows. The transition's diamonds are outlined; other terrain is only there because some tile pairs need it${tr.cliff ? ' (face rows over the outer brush, for example)' : ''}.</p>`;
  }
  box.innerHTML = `<div class="brushview"><div class="outline btree">${rows.join('')}</div><div class="bsample">${head}<div class="bcanvas"></div></div></div>`;
  box.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const n = +b.dataset.toggle; collapsed.has(n) ? collapsed.delete(n) : collapsed.add(n); renderBrushes(box); }));
  box.querySelectorAll('[data-pick]').forEach(r => r.addEventListener('click', () => { sampleBrush = +r.dataset.pick; go({ ts: curKey, kind: 'brush', id: sampleBrush, shape: null }); }));
  interactiveMap(box.querySelector('.bcanvas'), m, base, 16, { style: `max-width:${m.tileW * 24}px`, focus: smp ? smp.tt : null });
}

// ---- Matrix ----
function renderMatrix(box) {
  const bs = T.brushes, idx = {}; bs.forEach((b, i) => idx[b.index] = i);
  const dist = (a, b) => { const seen = new Map([[a, null]]); const q = [a]; while (q.length) { const n = q.shift(); if (n === b) break; for (const { other } of nbrs[n]) if (!seen.has(other)) { seen.set(other, n); q.push(other); } } const path = []; let n = b; while (n !== null && n !== undefined) { path.unshift(n); n = seen.get(n); } return path; };
  let h = `<div class="tablewrap"><table class="matrix"><thead><tr><th class="axes"><span>outer brush ↓</span><span>inner brush →</span></th>`;
  for (const b of bs) h += `<th><div class="mh" data-go="brush:${b.index}" data-tip="${attr(brushTip(b.index))}"><img src="${brushDiamond(b.index)}" alt=""><span>${esc(b.name)}</span></div></th>`;
  h += '</tr></thead><tbody>';
  for (const a of bs) {
    h += `<tr><th><div class="mr" data-go="brush:${a.index}" data-tip="${attr(brushTip(a.index))}"><img src="${brushDiamond(a.index)}" alt=""><span>${esc(a.name)}</span></div></th>`;
    for (const b of bs) {
      if (a.index === b.index) { h += `<td class="self${isSel('brush:' + a.index) ? ' sel' : ''}" data-go="brush:${a.index}" data-tip="${attr(brushTip(a.index))}"><img src="${brushDiamond(a.index)}" alt=""></td>`; continue; }
      const tr = transitions.find(t => t.outer === a.index && t.inner === b.index);
      const rev = transitions.find(t => t.outer === b.index && t.inner === a.index);
      if (tr) h += `<td class="tr${isSel('trans:' + tr.index) ? ' sel' : ''}" data-go="trans:${tr.index}" data-tip="${attr(transTip(tr))}"><img src="${transThumb(tr)}" alt=""><span>⬢${tr.index}</span></td>`;
      else if (rev) h += `<td class="rev" data-go="trans:${rev.index}" data-tip="${attr(tipLines(transTip(rev), `Shown at ${typeName(rev.outer)} ↓ / ${typeName(rev.inner)} →, because ${typeName(rev.outer)} is its outer brush.`))}">↙ ⬢${rev.index}</td>`;
      else { const p = dist(a.index, b.index); h += `<td class="far" data-tip="${attr(`No transition joins these directly.\nPainting one next to the other goes through ${p.slice(1, -1).map(typeName).join(', then ') || '—'}.`)}">${p.length - 1}</td>`; }
    }
    h += '</tr>';
  }
  box.innerHTML = h + '</tbody></table></div>';
}

// ---- Outline ----
function renderOutline(box) {
  const rows = [];
  const brushRow = (tt, depth) => {
    const kids = children[tt] || [];
    const open = !collapsed.has(tt);
    rows.push(`<div class="orow brush${isSel('brush:' + tt) ? ' sel' : ''}" style="--d:${depth}" data-go="brush:${tt}" data-tip="${attr(brushTip(tt))}">
      <button class="tw" data-toggle="${tt}" aria-label="${open ? 'Collapse' : 'Expand'}" ${kids.length ? '' : 'disabled style="visibility:hidden"'}>${open ? '▾' : '▸'}</button>
      <img src="${brushArea(tt)}" alt=""><b>${esc(typeName(tt))}</b><span class="note">${kids.length ? `${kids.length} child brush${kids.length === 1 ? '' : 'es'}` : ''}</span></div>`);
    if (!open) return;
    for (const k of kids) {
      const tr = parentTransition[k];
      rows.push(`<div class="orow trans${isSel('trans:' + tr.index) ? ' sel' : ''}" style="--d:${depth + 1}" data-go="trans:${tr.index}" data-tip="${attr(transTip(tr))}">
        <span class="tw"></span><img src="${transThumb(tr)}" alt=""><span class="v v-type"><i>⬢</i>${tr.index}</span><span>${esc(typeName(tr.index))}</span><span class="note">${tr.cliff ? 'cliff transition' : 'flat transition'}</span></div>`);
      brushRow(k, depth + 2);
    }
  };
  brushRow(root, 0);
  box.innerHTML = `<div class="outline">${rows.join('')}</div>`;
  box.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const n = +b.dataset.toggle; collapsed.has(n) ? collapsed.delete(n) : collapsed.add(n); renderOutline(box); }));
}

// ---- Gallery ----
function renderGallery(box) {
  let h = `<h3>Brushes (${T.brushes.length})</h3><div class="gal">`;
  for (const b of T.brushes) h += `<div class="gcard${isSel('brush:' + b.index) ? ' sel' : ''}" data-go="brush:${b.index}" data-tip="${attr(brushTip(b.index))}"><img src="${brushArea(b.index)}" alt=""><b>${esc(b.name)}</b><span class="note">⬢${b.index} · ${nbrs[b.index].length} transition${nbrs[b.index].length === 1 ? '' : 's'}</span></div>`;
  h += `</div><h3>Transitions (${transitions.length})</h3>`;
  for (const b of T.brushes) {
    const list = transitions.filter(t => t.outer === b.index); if (!list.length) continue;
    h += `<div class="note" style="margin-top:4px">outer brush ${esc(b.name)}</div><div class="gal">`;
    for (const tr of list) h += `<div class="gcard${isSel('trans:' + tr.index) ? ' sel' : ''}" data-go="trans:${tr.index}" data-tip="${attr(transTip(tr))}"><img src="${transThumb(tr)}" alt=""><b>/ ${esc(typeName(tr.inner))}</b><span class="note">⬢${tr.index} · ${tr.cliff ? 'cliff transition' : 'flat transition'}</span></div>`;
    h += '</div>';
  }
  box.innerHTML = h;
}

// ---- the navigator pane ----
function navigatorPane() {
  const nav = el('div', { class: 'pane navpane' });
  const bar = el('div', { class: 'viewbar' });
  for (const [k, n, d] of VIEWS) bar.append(el('button', { 'aria-pressed': view === k, 'data-tip': d, onclick: () => { view = k; hoverKey = null; render(); } }, n));
  nav.append(el('div', { class: 'navhead', html: `<h3>Terrain</h3><span class="note">${T.brushes.length} brushes · ${transitions.length} transitions</span>` }), bar);
  nav.append(el('p', { class: 'note' }, VIEWS.find(v => v[0] === view)[2]));
  const body = el('div', { class: view === 'graph' || view === 'diamonds' ? 'graphwrap' : 'viewbody' });
  nav.append(body);
  ({ graph: renderGraph, diamonds: renderDiamonds, map: renderMap, matrix: renderMatrix, brushes: renderBrushes, outline: renderOutline, gallery: renderGallery })[view](body);
  if (view === 'graph' || view === 'diamonds') nav.append(el('div', { class: 'legend', html: `<span><svg width="34" height="10"><line x1="0" y1="5" x2="34" y2="5" stroke="var(--conn-cliff)" stroke-width="3"/></svg> cliff transition</span><span><svg width="34" height="10"><line x1="0" y1="5" x2="34" y2="5" stroke="var(--conn-flat)" stroke-width="2" stroke-dasharray="5 4"/></svg> flat transition</span>` }));
  return nav;
}

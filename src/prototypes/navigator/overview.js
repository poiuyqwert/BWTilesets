// ===== Overview map: one small ISOM map that contains every brush and every transition =====
// Each brush gets a box nested inside its parent brush's box (following the brush tree), so painting
// a child brush onto its parent brush produces exactly the parent transition that joins them.
const Overview = (() => {
  const LEAF_W = 8, LEAF_H = 6, PAD_X = 4, PAD_Y = 4, GAP_X = 4, GAP_Y = 4; // tile units
  function boxes(children, root, grow) {
    const box = {};
    const size = n => {
      const kids = children[n] || [];
      const g = grow[n] || 0;
      if (!kids.length) return (box[n] = { w: LEAF_W + 4 * g, h: LEAF_H + 2 * g, kids: [] });
      kids.forEach(size);
      const total = kids.reduce((a, k) => a + box[k].w * box[k].h, 0);
      const maxW = Math.max(...kids.map(k => box[k].w), Math.ceil(Math.sqrt(total * 8)));
      const rows = []; let cur = [], cw = 0;
      for (const k of kids) {
        const w = box[k].w;
        if (cur.length && cw + GAP_X + w > maxW) { rows.push(cur); cur = []; cw = 0; }
        cw += (cur.length ? GAP_X : 0) + w; cur.push(k);
      }
      if (cur.length) rows.push(cur);
      const rowW = r => r.reduce((a, k, i) => a + box[k].w + (i ? GAP_X : 0), 0);
      const rowH = r => Math.max(...r.map(k => box[k].h));
      const innerW = Math.max(...rows.map(rowW)), innerH = rows.reduce((a, r, i) => a + rowH(r) + (i ? GAP_Y : 0), 0);
      box[n] = { w: innerW + (PAD_X + 2 * g) * 2, h: innerH + (PAD_Y + g) * 2, rows, kids, pad: [PAD_X + 2 * g, PAD_Y + g] };
      return box[n];
    };
    size(root);
    const place = (n, x, y) => {
      const b = box[n]; b.x = x; b.y = y;
      if (!b.rows) return;
      let yy = y + b.pad[1];
      for (const r of b.rows) {
        const rw = r.reduce((a, k, i) => a + box[k].w + (i ? GAP_X : 0), 0), rh = Math.max(...r.map(k => box[k].h));
        let xx = x + Math.floor((b.w - rw) / 2);
        for (const k of r) { place(k, xx, yy + Math.floor((rh - box[k].h) / 2)); xx += box[k].w + GAP_X; }
        yy += rh + GAP_Y;
      }
    };
    place(root, 0, 0);
    return box;
  }
  function paint(I, T, children, root, seed, grow) {
    const box = boxes(children, root, grow);
    let W = box[root].w, H = box[root].h;
    W += W % 2; // tile width must be even
    const m = new I.IsomMap(T, W, H, root, seed);
    const order = []; const q = [root];
    while (q.length) { const n = q.shift(); order.push(n); for (const k of (children[n] || [])) q.push(k); }
    for (const n of order) {
      if (n === root) continue;
      const b = box[n];
      // every valid diamond whose centre lies inside the box (in pixels)
      const x0 = b.x * 32, y0 = b.y * 32, x1 = (b.x + b.w) * 32, y1 = (b.y + b.h) * 32;
      for (let dy = Math.ceil(y0 / 32); dy * 32 <= y1; dy++) for (let dx = Math.ceil(x0 / 64); dx * 64 <= x1; dx++) {
        if ((dx + dy) % 2 || !m.inBounds(dx, dy)) continue;
        m.place(dx, dy, n);
      }
    }
    return { map: m, box };
  }
  // grow any brush whose own terrain got swallowed by its transitions, until every brush and transition shows
  function build(I, T, children, root, seed = 4) {
    const grow = {};
    let res;
    for (let attempt = 0; attempt < 6; attempt++) {
      res = paint(I, T, children, root, seed, grow);
      const m = res.map, values = new Set();
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if ((x + y) % 2 === 0) values.add(m.central(x, y));
      const types = new Set([...values].map(v => T.rows[v].tt));
      let ok = true;
      for (const b of T.brushes) if (!values.has(b.isomValue)) { grow[b.index] = (grow[b.index] || 0) + 1; ok = false; }
      for (const tr of Object.values(T.transitions)) if (!types.has(tr.index)) { for (const n of [tr.outer, tr.inner]) grow[n] = (grow[n] || 0) + 1; ok = false; }
      if (ok) break;
    }
    return res;
  }
  return { build };
})();
if (typeof module !== 'undefined') module.exports = Overview;

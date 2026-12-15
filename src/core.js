// ===== ISOM core: a port of Chkdraft's mapping_core ISOM logic =====
const ISOM = (() => {
  const SOFT = 48;
  const LINK_NAMES = { 49: 'BL', 50: 'TR', 51: 'BR', 52: 'TL', 53: 'FR', 54: 'FL', 55: 'LH', 56: 'RH' };
  const L = { BL: 49, TR: 50, BR: 51, TL: 52, FR: 53, FL: 54, LH: 55, RH: 56 };
  const LINK_ID = { TRBL_NW: 255, TRBL_SE: 256, TLBR_NE: 257, TLBR_SW: 258 };
  const LINK_ID_NAMES = { 255: 'TRBL_NW', 256: 'TRBL_SE', 257: 'TLBR_NE', 258: 'TLBR_SW' };
  const QUADS = ['nw', 'ne', 'se', 'sw'];
  // Quadrant ids, as written in prose ("NW quadrant"); Chkdraft calls them TopLeft, TopRight, BottomRight, BottomLeft
  const QUAD_NAMES = { nw: 'NW', ne: 'NE', se: 'SE', sw: 'SW' };
  const OPP = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' };
  // Which two rect sides each quadrant writes, and the quadrant flags (Chkdraft's EdgeFlags) stored with each
  const PROJ = {
    nw: [['r', 0x0], ['b', 0x2]],
    ne: [['l', 0x4], ['b', 0x6]],
    se: [['l', 0x8], ['t', 0xA]],
    sw: [['t', 0xC], ['r', 0xE]],
  };
  // The two links each quadrant keeps in the isomLinks table
  const QLINKS = { nw: ['right', 'bottom'], ne: ['left', 'bottom'], se: ['left', 'top'], sw: ['top', 'right'] };
  // The 8 quadrant flags values: which quadrant wrote a rect side, as which of its two links
  const QUADRANT_FLAG_NAMES = { 0x0: 'NW right', 0x2: 'NW bottom', 0x4: 'NE left', 0x6: 'NE bottom',
    0x8: 'SE left', 0xA: 'SE top', 0xC: 'SW top', 0xE: 'SW right' };

  const linkName = v => v === 0 ? '0' : v <= SOFT ? String(v) : LINK_NAMES[v] || String(v);
  const linkIdName = v => LINK_ID_NAMES[v] || String(v);

  // ---- Twilight terrain-type table and adjacency map (Chkdraft sc.h Brush::Twilight) ----
  const twilightTypes = (() => {
    const t = [];
    for (let i = 0; i < 36; i++) t.push({ index: i, isomValue: 0, sort: -1, linkId: 0, name: '' });
    const set = (i, iv, sort, id, name) => Object.assign(t[i], { isomValue: iv, sort, linkId: id, name });
    set(0, 14, -1, 0, '');
    set(2, 1, 1, 1, 'Dirt'); set(3, 2, 8, 2, 'High Dirt'); set(4, 13, 2, 4, 'Mud'); set(5, 3, 0, 3, 'Water');
    set(8, 4, 3, 8, 'Crushed Rock'); set(9, 5, 6, 11, 'Sunken Ground'); set(10, 9, 9, 14, 'High Crushed Rock');
    set(11, 7, 5, 12, 'Flagstones'); set(12, 10, 10, 15, 'High Flagstones'); set(13, 11, 11, 16, 'High Sunken Ground');
    set(15, 6, 4, 10, 'Crevices'); set(16, 8, 7, 13, 'Basilica'); set(17, 12, 12, 17, 'High Basilica');
    for (const [i, iv] of [[22, 171], [23, 45], [24, 115], [25, 87], [26, 129], [28, 59], [29, 73], [30, 143], [32, 101], [33, 157], [34, 17], [35, 31]])
      set(i, iv, -1, 0, '');
    return t;
  })();
  const twilightAdjacency = [
    5, 35, 0, 35, 5, 2, 23, 28, 34, 22, 0, 2, 34, 35, 23, 28, 22, 0, 34, 2, 3, 24, 23, 28, 35, 22, 0,
    3, 34, 24, 0, 8, 23, 29, 25, 32, 0, 4, 22, 0, 22, 4, 2, 34, 35, 23, 28, 0, 23, 8, 2, 35, 34, 28, 25, 29, 22, 0,
    15, 28, 0, 28, 15, 2, 34, 35, 23, 22, 0, 9, 29, 0, 29, 9, 8, 25, 32, 23, 0, 11, 25, 0, 25, 11, 8, 23, 29, 32, 0,
    16, 32, 0, 32, 16, 8, 25, 29, 0, 10, 24, 26, 30, 33, 0, 24, 10, 3, 34, 26, 30, 0, 12, 26, 0, 26, 12, 10, 24, 30, 33, 0,
    13, 30, 0, 30, 13, 10, 26, 24, 33, 0, 17, 33, 0, 33, 17, 10, 26, 30, 0, 0];

  // ---- The 14 shape templates (sc.h ShapeDefinitions) ----
  const q = (o) => Object.assign({ left: 0, top: 0, right: 0, bottom: 0, linkId: 0, stackTop: false }, o);
  const SHAPES = [
    { name: 'EdgeNorthWest', ne: q({ right: L.BR, bottom: L.BR, linkId: LINK_ID.TRBL_NW, stackTop: true }), se: q({ left: L.BR, top: L.BR }), sw: q({ right: L.BR, bottom: L.FR, linkId: LINK_ID.TRBL_NW, stackTop: true }) },
    { name: 'EdgeNorthEast', nw: q({ left: L.BL, bottom: L.BL, linkId: LINK_ID.TLBR_NE, stackTop: true }), se: q({ left: L.BL, bottom: L.FL, linkId: LINK_ID.TLBR_NE, stackTop: true }), sw: q({ top: L.BL, right: L.BL }) },
    { name: 'EdgeSouthEast', nw: q({ right: L.TL, bottom: L.TL }), ne: q({ left: L.TL, top: L.FL, linkId: LINK_ID.TRBL_SE }), sw: q({ left: L.TL, top: L.TL, linkId: LINK_ID.TRBL_SE }) },
    { name: 'EdgeSouthWest', nw: q({ top: L.FR, right: L.TR, linkId: LINK_ID.TLBR_SW }), ne: q({ left: L.TR, bottom: L.TR }), se: q({ top: L.TR, right: L.TR, linkId: LINK_ID.TLBR_SW }) },
    { name: 'JutOutNorth', se: q({ left: L.BL, bottom: L.BL, linkId: LINK_ID.TLBR_NE, stackTop: true }), sw: q({ right: L.BR, bottom: L.BR, linkId: LINK_ID.TRBL_NW, stackTop: true }) },
    { name: 'JutOutEast', nw: q({ left: L.BL, bottom: L.FL, linkId: LINK_ID.TLBR_NE, stackTop: true }), sw: q({ left: L.TL, top: L.FL, linkId: LINK_ID.TRBL_SE }) },
    { name: 'JutOutSouth', nw: q({ top: L.TR, right: L.TR, linkId: LINK_ID.TLBR_SW }), ne: q({ left: L.TL, top: L.TL, linkId: LINK_ID.TRBL_SE }) },
    { name: 'JutOutWest', ne: q({ right: L.BR, bottom: L.FR, linkId: LINK_ID.TRBL_NW, stackTop: true }), se: q({ top: L.FR, right: L.TR, linkId: LINK_ID.TLBR_SW }) },
    { name: 'JutInEast', nw: q({ top: L.FR, right: L.TR, linkId: LINK_ID.TLBR_SW }), ne: q({ left: L.RH, bottom: L.RH }), se: q({ left: L.RH, top: L.RH }), sw: q({ right: L.BR, bottom: L.FR, linkId: LINK_ID.TRBL_NW }) },
    { name: 'JutInWest', nw: q({ right: L.LH, bottom: L.LH }), ne: q({ left: L.TL, top: L.FL, linkId: LINK_ID.TRBL_SE }), se: q({ left: L.BL, bottom: L.FL, linkId: LINK_ID.TLBR_NE }), sw: q({ top: L.LH, right: L.LH }) },
    { name: 'JutInNorth', nw: q({ left: L.BL, bottom: L.BL, linkId: LINK_ID.TLBR_NE, stackTop: true }), ne: q({ right: L.BR, bottom: L.BR, linkId: LINK_ID.TRBL_NW, stackTop: true }), se: q({ left: L.BR, top: L.BR }), sw: q({ top: L.BL, right: L.BL }) },
    { name: 'JutInSouth', nw: q({ right: L.TL, bottom: L.TL }), ne: q({ left: L.TR, bottom: L.TR }), se: q({ top: L.TR, right: L.TR, linkId: LINK_ID.TLBR_SW }), sw: q({ left: L.TL, top: L.TL, linkId: LINK_ID.TRBL_SE }) },
    { name: 'Horizontal', nw: q({ top: L.TR, right: L.TR, linkId: LINK_ID.TLBR_SW }), ne: q({ left: L.TL, top: L.TL, linkId: LINK_ID.TRBL_SE }), se: q({ left: L.BL, bottom: L.BL, linkId: LINK_ID.TLBR_NE }), sw: q({ right: L.BR, bottom: L.BR, linkId: LINK_ID.TRBL_NW }) },
    { name: 'Vertical', nw: q({ left: L.BL, bottom: L.FL, linkId: LINK_ID.TLBR_NE }), ne: q({ right: L.BR, bottom: L.FR, linkId: LINK_ID.TRBL_NW }), se: q({ top: L.FR, right: L.TR, linkId: LINK_ID.TLBR_SW }), sw: q({ left: L.TL, top: L.FL, linkId: LINK_ID.TRBL_SE }) },
  ];
  // a quadrant a shape leaves unset is an outside quadrant
  for (const s of SHAPES) for (const k of QUADS) if (!s[k]) { s[k] = q({}); s[k].outside = true; }

  const isSoft = v => v <= SOFT;
  const quadMatches = (sq, links, noStackAbove) =>
    (links.left === sq.left || (isSoft(links.left) && isSoft(sq.left))) &&
    (links.top === sq.top || (isSoft(links.top) && isSoft(sq.top))) &&
    (links.right === sq.right || (isSoft(links.right) && isSoft(sq.right))) &&
    (links.bottom === sq.bottom || (isSoft(links.bottom) && isSoft(sq.bottom))) &&
    (noStackAbove || !sq.stackTop);

  const emptyRow = (tt = 0) => ({ tt, nw: { right: 0, bottom: 0, linkId: 0 }, ne: { left: 0, bottom: 0, linkId: 0 }, se: { left: 0, top: 0, linkId: 0 }, sw: { top: 0, right: 0, linkId: 0 } });

  // ---- Build all derived tables from CV5 (sc.cpp loadIsom / generateIsomLinks) ----
  function buildTables(rawGroups, types, adjacency) {
    const groups = rawGroups.map((g, i) => g ? { index: i, type: g[0], links: { left: g[1], top: g[2], right: g[3], bottom: g[4] },
      stack: { left: g[5], top: g[6], right: g[7], bottom: g[8] }, mega: g[9] } : { index: i, type: 0, links: { left: 0, top: 0, right: 0, bottom: 0 }, stack: { left: 0, top: 0, right: 0, bottom: 0 }, mega: new Array(16).fill(-1) });
    const N = types.length;

    // populateTerrainTypeMap: expand the adjacency map into the first-step table
    const temp = new Array(N * N).fill(0), firstStep = new Array(N * N).fill(0);
    for (let i = 0; adjacency[i] !== 0; ++i) {
      for (let j = N * adjacency[i++]; adjacency[i] !== 0; ++i, ++j) temp[j] = adjacency[i];
    }
    for (let i = N - 1; i >= 0; --i) {
      const rowData = new Array(N).fill(0);
      const stack = [i];
      firstStep[N * i + i] = i;
      while (stack.length) {
        const destRow = stack.shift();
        const start = i * N;
        for (let j = destRow * N; temp[j] !== 0; ++j) {
          const p = temp[j];
          if (firstStep[start + p] === 0) {
            const next = rowData[destRow] === 0 ? p : rowData[destRow];
            stack.push(p); firstStep[start + p] = next; rowData[p] = next;
          }
        }
      }
    }

    // group-side link keys (Chkdraft's off-by-one: a link counts as hard from 48)
    const linkKeyGroups = new Map();
    const groupLinkKey = [];
    for (let i = 0; i < groups.length; i += 2) {
      const { left, top, right, bottom } = groups[i].links;
      let h = ((((left << 6 | top) << 6 | right) << 6 | bottom) << 6) >>> 0;
      if (left >= 48 || top >= 48 || right >= 48 || bottom >= 48) h = (h | groups[i].type) >>> 0;
      groupLinkKey[i] = h;
      if (!linkKeyGroups.has(h)) linkKeyGroups.set(h, []);
      linkKeyGroups.get(h).push(i);
    }

    // generateIsomLinks
    const byType = types.map(() => []);
    for (let i = 0; i < groups.length; i += 2) if (groups[i].type > 0 && groups[i].type < N) byType[groups[i].type].push(i);
    const solid = [], other = [];
    let i = 1;
    for (; i <= N / 2; ++i) if (types[i].isomValue) solid.push(types[i]);
    for (; i < N; ++i) if (types[i].isomValue) other.push(types[i]);
    solid.sort((a, b) => a.isomValue - b.isomValue); other.sort((a, b) => a.isomValue - b.isomValue);
    const rows = [];
    const rowInfo = []; // explanation metadata per isomLinks row
    for (const b of solid) {
      while (rows.length < b.isomValue) { rows.push(emptyRow()); rowInfo.push({ kind: 'pad' }); }
      const g = byType[b.index][0];
      const l = groups[g].links;
      rows.push({ tt: b.index, nw: { right: l.right, bottom: l.bottom, linkId: b.linkId }, ne: { left: l.left, bottom: l.bottom, linkId: b.linkId },
        se: { left: l.left, top: l.top, linkId: b.linkId }, sw: { top: l.top, right: l.right, linkId: b.linkId } });
      rowInfo.push({ kind: 'solid', group: g });
    }
    const totalSolid = rows.length;
    while (rows.length < other[0].isomValue) { rows.push(emptyRow()); rowInfo.push({ kind: 'pad' }); }
    const transitions = {};
    for (const t of other) {
      const start = rows.length;
      for (let s = 0; s < 14; ++s) { rows.push(emptyRow(t.index)); rowInfo.push({ kind: 'shape', shape: s, quadGroups: { nw: -1, ne: -1, se: -1, sw: -1 } }); }
      const sh = rows.slice(start, start + 14);
      const stg = rowInfo.slice(start, start + 14).map(r => r.quadGroups);
      for (const gi of byType[t.index]) {
        const g = groups[gi];
        const nl = g.links;
        const allHard = !isSoft(nl.left) && !isSoft(nl.top) && !isSoft(nl.right) && !isSoft(nl.bottom);
        const noHard = isSoft(nl.left) && isSoft(nl.top) && isSoft(nl.right) && isSoft(nl.bottom);
        if (allHard || noHard) continue;
        const noStackAbove = g.stack.top === 0;
        SHAPES.forEach((shape, s) => {
          for (const k of QUADS) {
            if (quadMatches(shape[k], nl, noStackAbove)) {
              const [a, b2] = QLINKS[k];
              sh[s][k][a] = nl[a]; sh[s][k][b2] = nl[b2];
              stg[s][k] = gi;
            }
          }
        });
      }
      const S = Object.fromEntries(SHAPES.map((s, n) => [s.name, sh[n]]));
      const G = Object.fromEntries(SHAPES.map((s, n) => [s.name, stg[n]]));
      const cv = gi => groups[gi] ? groups[gi].links : { left: 0, top: 0, right: 0, bottom: 0 };
      // populateJutInEastWest
      if (S.JutInEast.ne.left === 0) {
        S.JutInEast.ne.left = cv(G.EdgeNorthEast.sw).left; S.JutInEast.ne.bottom = cv(G.EdgeNorthEast.sw).bottom;
        S.JutInEast.se.left = cv(G.EdgeSouthEast.nw).left; S.JutInEast.se.top = cv(G.EdgeSouthEast.nw).top;
      }
      if (S.JutInWest.nw.right === 0) {
        S.JutInWest.nw.right = cv(G.EdgeNorthWest.se).right; S.JutInWest.nw.bottom = cv(G.EdgeNorthWest.se).bottom;
        S.JutInWest.sw.top = cv(G.EdgeSouthWest.ne).top; S.JutInWest.sw.right = cv(G.EdgeSouthWest.ne).right;
      }
      // populateEmptyQuadrantLinks
      S.EdgeNorthWest.nw.right = S.EdgeNorthWest.ne.left; S.EdgeNorthWest.nw.bottom = S.EdgeNorthWest.sw.top;
      S.EdgeNorthEast.ne.left = S.EdgeNorthEast.nw.right; S.EdgeNorthEast.ne.bottom = S.EdgeNorthEast.se.top;
      S.EdgeSouthEast.se.left = S.EdgeSouthEast.sw.right; S.EdgeSouthEast.se.top = S.EdgeSouthEast.ne.bottom;
      S.EdgeSouthWest.sw.top = S.EdgeSouthWest.nw.bottom; S.EdgeSouthWest.sw.right = S.EdgeSouthWest.se.left;
      S.JutOutNorth.nw.bottom = S.JutOutNorth.sw.top; S.JutOutNorth.nw.right = S.JutOutNorth.nw.bottom;
      S.JutOutNorth.ne.bottom = S.JutOutNorth.se.top; S.JutOutNorth.ne.left = S.JutOutNorth.ne.bottom;
      let f = S.JutOutEast.nw.right;
      S.JutOutEast.ne.left = f; S.JutOutEast.ne.bottom = f; S.JutOutEast.se.left = f; S.JutOutEast.se.top = f;
      S.JutOutSouth.se.top = S.JutOutSouth.ne.bottom; S.JutOutSouth.se.left = S.JutOutSouth.se.top;
      S.JutOutSouth.sw.top = S.JutOutSouth.nw.bottom; S.JutOutSouth.sw.right = S.JutOutSouth.sw.top;
      f = S.JutOutWest.ne.left;
      S.JutOutWest.nw.right = f; S.JutOutWest.nw.bottom = f; S.JutOutWest.sw.right = f; S.JutOutWest.sw.top = f;
      // populateHardcodedLinkIds
      SHAPES.forEach((shape, n) => { for (const k of QUADS) if (shape[k].linkId >= 255) sh[n][k].linkId = shape[k].linkId; });
      // populateLinkIdsToSolidBrushes
      let outer = null, inner = null;
      for (let r = 0; r < totalSolid; ++r) {
        const brushLink = rows[r].nw.right, brushLinkId = rows[r].nw.linkId;
        if (brushLink === cv(G.EdgeNorthWest.ne).left) {
          outer = rows[r].tt;
          for (const [s, k] of [['EdgeNorthWest', 'nw'], ['EdgeNorthEast', 'ne'], ['EdgeSouthEast', 'se'], ['EdgeSouthWest', 'sw'], ['JutOutNorth', 'nw'], ['JutOutNorth', 'ne'],
            ['JutOutEast', 'ne'], ['JutOutEast', 'se'], ['JutOutWest', 'nw'], ['JutOutWest', 'sw'], ['JutOutSouth', 'se'], ['JutOutSouth', 'sw']]) S[s][k].linkId = brushLinkId;
        }
        if (brushLink === cv(G.EdgeNorthWest.se).right) {
          inner = rows[r].tt;
          for (const [s, k] of [['EdgeNorthWest', 'se'], ['EdgeNorthEast', 'sw'], ['EdgeSouthEast', 'nw'], ['EdgeSouthWest', 'ne'], ['JutInEast', 'ne'], ['JutInEast', 'se'],
            ['JutInWest', 'nw'], ['JutInWest', 'sw'], ['JutInNorth', 'se'], ['JutInNorth', 'sw'], ['JutInSouth', 'nw'], ['JutInSouth', 'ne']]) S[s][k].linkId = brushLinkId;
        }
      }
      transitions[t.index] = { index: t.index, start, outer, inner, groups: byType[t.index] };
    }
    for (const t of types) {
      if (transitions[t.index]) {
        const trn = transitions[t.index];
        t.name = `${types[trn.outer] ? types[trn.outer].name : '?'} / ${types[trn.inner] ? types[trn.inner].name : '?'}`;
        t.outer = trn.outer; t.inner = trn.inner;
      }
    }
    const brushes = types.filter(t => t.sort >= 0).sort((a, b) => a.sort - b.sort);
    return { groups, types, N, firstStep, linkKeyGroups, groupLinkKey, rows, rowInfo, totalSolid, transitions, brushes, byType };
  }

  // The link a rect side refers to: its ISOM value's isomLinks row, at the quadrant and link its quadrant flags name
  function rectSideLink(row, v) {
    switch (v & 0xE) {
      case 0x0: return row.nw.right; case 0x2: return row.nw.bottom;
      case 0x4: return row.ne.left; case 0x6: return row.ne.bottom;
      case 0x8: return row.se.left; case 0xA: return row.se.top;
      case 0xC: return row.sw.top; default: return row.sw.right;
    }
  }

  // ---- Seeded RNG standing in for C rand() ----
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  // ---- A map: the ISOM rects and the map tiles ----
  class IsomMap {
    constructor(T, tileW, tileH, brushType, seed = 7) {
      this.T = T; this.tileW = tileW; this.tileH = tileH;
      this.w = tileW / 2 + 1; this.h = tileH + 1;
      this.rects = new Uint16Array(this.w * this.h * 4); // l, t, r, b
      this.tiles = new Uint16Array(tileW * tileH);
      this.rand = rng(seed);
      this.log = null;
      const v = (T.types[brushType].isomValue << 4) | 1;
      this.rects.fill(v);
      this.setAllChanged();
      this.updateTilesFromIsom();
    }
    clone() {
      const m = Object.create(IsomMap.prototype);
      Object.assign(m, this);
      m.rects = this.rects.slice(); m.tiles = this.tiles.slice(); m.log = null; m.snapshots = false;
      return m;
    }
    ri(x, y) { return (y * this.w + x) * 4; }
    rectSide(x, y, s) { return this.rects[this.ri(x, y) + 'ltrb'.indexOf(s)]; }
    inBounds(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
    central(x, y) { return this.rects[this.ri(x, y)] >> 4; }
    centralModified(x, y) { return (this.rects[this.ri(x, y)] & 1) === 1; }
    resetChanged() { this.changed = { left: this.w, right: 0, top: this.h, bottom: 0 }; }
    setAllChanged() { this.changed = { left: 0, right: this.w - 1, top: 0, bottom: this.h - 1 }; }
    expand(x, y) { const c = this.changed; c.left = Math.min(c.left, x); c.right = Math.max(c.right, x); c.top = Math.min(c.top, y); c.bottom = Math.max(c.bottom, y); }
    emit(e) {
      if (!this.log) return;
      if (this.snapshots) e.snap = { rects: this.rects.slice(), tiles: this.tiles.slice() };
      this.log.push(e);
    }

    static rectOf(x, y, k) {
      switch (k) { case 'nw': return [x - 1, y - 1]; case 'ne': return [x, y - 1]; case 'se': return [x, y]; default: return [x - 1, y]; }
    }
    static neighbor(x, y, k) {
      switch (k) { case 'nw': return [x - 1, y - 1]; case 'ne': return [x + 1, y - 1]; case 'se': return [x + 1, y + 1]; default: return [x - 1, y + 1]; }
    }
    setIsomValue(rx, ry, k, value) {
      if (!this.inBounds(rx, ry)) return;
      const base = this.ri(rx, ry);
      for (const [s, flag] of PROJ[k]) this.rects[base + 'ltrb'.indexOf(s)] = (value << 4) | flag | 1;
      this.expand(rx, ry);
    }
    setDiamond(x, y, value) {
      for (const k of QUADS) { const [rx, ry] = IsomMap.rectOf(x, y, k); this.setIsomValue(rx, ry, k, value); }
    }
    needsUpdate(x, y) { return this.inBounds(x, y) && !this.centralModified(x, y) && this.central(x, y) !== 0; }
    isVisited(x, y) { return (this.rects[this.ri(x, y) + 2] & 0x8000) !== 0; }
    setVisited(x, y) { this.rects[this.ri(x, y) + 2] |= 0x8000; }

    loadNeighbors(x, y) {
      const T = this.T;
      const n = { maxMod: 0, best: { value: 0, count: 0 } };
      for (const k of QUADS) {
        const [nx, ny] = IsomMap.neighbor(x, y, k);
        n[k] = { linkId: 0, value: 0, modified: false, inBounds: this.inBounds(nx, ny), x: nx, y: ny };
        if (this.inBounds(nx, ny)) {
          const v = this.central(nx, ny);
          n[k].modified = this.centralModified(nx, ny);
          n[k].value = v;
          if (v < T.rows.length) {
            n[k].linkId = T.rows[v][OPP[k]].linkId;
            if (n[k].modified && T.rows[v].tt > n.maxMod) n.maxMod = T.rows[v].tt;
          }
        }
      }
      return n;
    }
    countMatches(row, n) {
      const T = this.T;
      let total = 0;
      for (const k of QUADS) {
        const nRow = T.rows[n[k].value < T.rows.length ? n[k].value : 0];
        const qid = row[k].linkId;
        if (n[k].linkId === qid && (qid < 255 || row.tt === nRow.tt)) ++total;
        else if (n[k].modified) return 0;
      }
      return total;
    }
    search(startType, n, trace) {
      const T = this.T;
      const untilHigher = startType === T.N / 2 + 1;
      const untilEnd = startType === 0;
      let v = startType < T.N ? T.types[startType].isomValue : 0;
      const first = v, scored = [];
      for (; v < T.rows.length; ++v) {
        const tt = T.rows[v].tt;
        if (!untilEnd && tt !== startType && (!untilHigher || tt > startType)) break;
        const c = this.countMatches(T.rows[v], n);
        if (trace && c > 0) scored.push([v, c]);
        if (c > n.best.count) n.best = { value: v, count: c };
      }
      if (trace) trace.push({ startType, from: first, to: v - 1, scored, bestSoFar: { ...n.best } });
    }
    findBest(x, y) {
      const T = this.T;
      const n = this.loadNeighbors(x, y);
      const prev = this.central(x, y);
      const trace = this.log ? [] : null;
      let mapped = null;
      if (prev < T.rows.length) {
        const prevType = T.rows[prev].tt;
        mapped = T.firstStep[n.maxMod * T.N + prevType];
        this.search(mapped, n, trace);
      }
      this.search(n.maxMod, n, trace);
      this.search(T.N / 2 + 1, n, trace);
      const result = n.best.value === prev ? null : n.best.value;
      return { result, prev, n, trace, mapped };
    }
    radiallyUpdate(queue) {
      while (queue.length) {
        const [x, y] = queue.shift();
        if (this.needsUpdate(x, y) && !this.isVisited(x, y)) {
          this.setVisited(x, y);
          this.expand(x, y);
          const fb = this.findBest(x, y);
          const queued = [];
          if (fb.result !== null) {
            if (fb.result !== 0) this.setDiamond(x, y, fb.result);
            for (const k of QUADS) {
              const [nx, ny] = IsomMap.neighbor(x, y, k);
              if (this.needsUpdate(nx, ny)) { queue.push([nx, ny]); queued.push([nx, ny]); }
            }
          }
          this.emit({ type: 'visit', x, y, prev: fb.prev, result: fb.result, neighbors: fb.n, trace: fb.trace, mapped: fb.mapped, queued, queue: queue.map(p => p.slice()) });
        } else {
          this.emit({ type: 'skip', x, y, reason: !this.inBounds(x, y) ? 'out of bounds' : this.centralModified(x, y) ? 'already modified' : this.isVisited(x, y) ? 'already visited' : 'value 0' });
        }
      }
    }
    place(x, y, terrainType) {
      const T = this.T;
      const value = T.types[terrainType] ? T.types[terrainType].isomValue : 0;
      if (value === 0 || (x + y) % 2 !== 0 || value >= T.rows.length || T.rows[value].tt === 0) return false;
      this.resetChanged();
      this.setDiamond(x, y, value);
      const queue = [];
      for (const k of QUADS) {
        const [nx, ny] = IsomMap.neighbor(x, y, k);
        if (this.needsUpdate(nx, ny)) queue.push([nx, ny]);
      }
      this.emit({ type: 'paint', x, y, value, terrainType, queue: queue.map(p => p.slice()) });
      this.radiallyUpdate(queue);
      this.updateTilesFromIsom();
      return true;
    }
    rectLinkKey(x, y) {
      const T = this.T;
      let key = 0, lastTT = 0;
      const links = [];
      for (let s = 0; s < 4; s++) {
        const v = this.rects[this.ri(x, y) + s] & 0x7FFE;
        if ((v >> 4) < T.rows.length) {
          const row = T.rows[v >> 4];
          const e = rectSideLink(row, v);
          links.push(e);
          key = ((key | e) << 6) >>> 0;
          if (row.tt !== 0 && e > SOFT) lastTT = row.tt;
        } else links.push(null);
      }
      return { linkKey: (key | lastTT) >>> 0, links, lastTT };
    }
    randomSlot(g) {
      const mega = this.T.groups[g].mega;
      let common = 0, rare = 0;
      for (; common < 16 && mega[common] !== -1; ++common);
      for (; common + rare + 1 < 16 && mega[common + rare + 1] !== -1; ++rare);
      if (rare !== 0 && this.rand() <= 1 / 20) return common + 1 + Math.floor(this.rand() * rare);
      if (common !== 0) return Math.floor(this.rand() * common);
      return 0;
    }
    tileGroup(tx, ty) { return this.tiles[ty * this.tileW + tx] >> 4; }
    setTile(tx, ty, v) { this.tiles[ty * this.tileW + tx] = v; }
    updateTileFromIsom(x, y) {
      if (x + 1 >= this.w || y + 1 >= this.h) return;
      const T = this.T, G = T.groups;
      const lx = 2 * x, rx = lx + 1;
      const rk = this.rectLinkKey(x, y);
      const cands = T.linkKeyGroups.get(rk.linkKey);
      const ev = { type: 'tile', x, y, linkKey: rk.linkKey, links: rk.links, lastTT: rk.lastTT, candidates: cands ? cands.slice() : [], chosen: null, slot: null, stackFix: [] };
      if (cands) {
        let g = cands[0];
        if (y > 0) {
          const above = this.tileGroup(lx, y - 1);
          if (above < G.length) {
            const bottom = G[above].stack.bottom;
            ev.aboveGroup = above; ev.aboveBottom = bottom;
            for (const c of cands) if (G[c].stack.top === bottom) { g = c; break; }
          }
        }
        const slot = this.randomSlot(g) % 16;
        ev.chosen = g; ev.slot = slot;
        this.setTile(lx, y, 16 * g + slot); this.setTile(rx, y, 16 * (g + 1) + slot);
        let top = y, cur = this.tileGroup(lx, top);
        for (; top > 0 && cur < G.length && G[cur].stack.top !== 0; --top) {
          const above = this.tileGroup(lx, top - 1);
          if (above >= G.length || G[cur].stack.top !== G[above].stack.bottom) break;
          cur = above;
        }
        this.setTile(lx, top, 16 * this.tileGroup(lx, top) + slot);
        this.setTile(rx, top, 16 * this.tileGroup(rx, top) + slot);
        if (top !== y) ev.stackFix.push({ y: top, why: 'stack top' });
        for (let yy = top + 1; yy < this.tileH; ++yy) {
          const tg = this.tileGroup(lx, yy - 1), ng = this.tileGroup(lx, yy);
          if (tg >= G.length || ng >= G.length || G[tg].stack.bottom === 0 || G[ng].stack.top === 0) break;
          const bc = G[tg].stack.bottom;
          let lg = this.tileGroup(lx, yy), rg = this.tileGroup(rx, yy);
          if (bc !== G[ng].stack.top) {
            const k2 = this.rectLinkKey(x, yy).linkKey;
            const c2 = T.linkKeyGroups.get(k2);
            if (c2) for (const c of c2) if (G[c].stack.top === bc) { lg = c; rg = c + 1; break; }
          }
          this.setTile(lx, yy, 16 * lg + slot); this.setTile(rx, yy, 16 * rg + slot);
          if (yy !== y) ev.stackFix.push({ y: yy, why: 'stack below' });
        }
      } else {
        this.setTile(lx, y, 0); this.setTile(rx, y, 0);
      }
      this.emit(ev);
    }
    updateTilesFromIsom() {
      const c = this.changed;
      for (let y = c.top; y <= c.bottom; ++y) for (let x = c.left; x <= c.right; ++x) {
        const b = this.ri(x, y);
        if (((this.rects[b] | this.rects[b + 2]) & 1) === 1) this.updateTileFromIsom(x, y);
        for (let s = 0; s < 4; s++) this.rects[b + s] &= 0x7FFE;
      }
      this.resetChanged();
    }
    static fromMapCoordinates(px, py) {
      let cx = (px | 0) - (py | 0) * 2;
      let cy = Math.trunc((px | 0) / 2) + (py | 0);
      cx -= ((cx - 64) & 127);
      cy -= ((cy - 32) & 63);
      return [Math.trunc(Math.trunc((cy + 32 + (Math.trunc(cx / 2) + 32)) / 32) / 2), Math.trunc(Math.trunc((cy + 32 - (Math.trunc(cx / 2) + 32)) / 2) / 32)];
    }
  }

  return { SOFT, L, LINK_ID, QUADS, QUAD_NAMES, OPP, PROJ, QLINKS, SHAPES, QUADRANT_FLAG_NAMES, linkName, linkIdName, isSoft, quadMatches, twilightTypes, twilightAdjacency, buildTables, rectSideLink, IsomMap };
})();
if (typeof module !== 'undefined') module.exports = ISOM;

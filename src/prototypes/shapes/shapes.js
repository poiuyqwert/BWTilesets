// ===== ISOM shape templates: the 14 shapes of one transition, filled with the tile pairs whose CV5 groups match each shape quadrant =====
const { QUADS, QUAD_NAMES, SHAPES, QLINKS } = ISOM;
const $ = id => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TS_ORDER = ['badlands', 'platform', 'install', 'ashworld', 'jungle', 'Desert', 'Ice', 'Twilight'];
const SIDES = ['left', 'top', 'right', 'bottom'];
const SHORT = ['EdgeNW', 'EdgeNE', 'EdgeSE', 'EdgeSW', 'JutOutN', 'JutOutE', 'JutOutS', 'JutOutW', 'JutInE', 'JutInW', 'JutInN', 'JutInS', 'Horizontal', 'Vertical'];
const QPOS = { nw: [0, 0], ne: [1, 0], sw: [0, 1], se: [1, 1] }; // quadrant -> [rect column, rect row] around the diamond's centre
// populateJutInEastWest: these JutIn shape quadrants have no CV5 group of their own in some transitions (borrowed quadrants) and
// take their links from an Edge shape quadrant
const BORROW = { JutInEast: { ne: [1, 'sw'], se: [2, 'nw'] }, JutInWest: { nw: [0, 'se'], sw: [3, 'ne'] } };
const LINK_INFO = {
  49: ['BL', 'bottom-left'], 50: ['TR', 'top-right'], 51: ['BR', 'bottom-right'], 52: ['TL', 'top-left'],
  53: ['FR', 'far-right'], 54: ['FL', 'far-left'], 55: ['LH', 'left-hand'], 56: ['RH', 'right-hand'],
};
const atlasImgs = {};
let T, curKey, atlas, COLS;
let brush = null, trans = null, sel = null; // selected brush and transition (terrain types), {s, q} or the brush card's {brush: true, q}
const opts = { links: false, rects: false, diamonds: false, names: false, stacks: false, tags: false, jumps: false, slot: 0, zoom: 'fit', stacked: false, junctions: false, view: 'diamond' };
// Where each shape sits, as if the inner brush were a blob in the middle: every shape is placed where its inner brush
// shape quadrants point toward the centre, JutIn next to the centre and JutOut outermost. [grid column (half-card steps), grid row]
// When the selected brush is the outer brush, the diamond is turned 180° (place()) so that brush's quadrants point toward the centre.
// JutInEast has the inner brush on its east half, so it sits west of the centre (and JutInWest east): Chkdraft names the
// E/W JutIn shapes the other way round from the N/S ones.
const PLACE = [[3, 2], [7, 2], [7, 4], [3, 4], [5, 1], [9, 3], [5, 5], [1, 3], [3, 3], [7, 3], [5, 2], [5, 4], [4, 6], [6, 6]];
const CENTRE = [5, 3];
const flipped = () => brush === T.transitions[trans].outer;
const place = s => { const [c, r] = PLACE[s]; return flipped() && s < 12 ? [10 - c, 6 - r] : [c, r]; };
// PATTERNS (from build_shapes.py): brush samples painted in the Brush Sample Painter, replayed with this transition's brushes
// ('o' the outer brush, 'i' the inner brush). The Pattern tab paints each as one ISOM map, so neighbouring shapes share their tile
// pairs exactly as Chkdraft draws them. With the overhanging stacks below them they draw every tile pair of the transition.
const GAP = 16;

const typeName = t => (T.types[t] && T.types[t].name) || `terrain type ${t}`;
const isHard = v => v > ISOM.SOFT;
const linkLabel = v => isHard(v) ? `${v}` : String(v);
// A shape group, which can fill a shape quadrant: some links hard, some soft (generateIsomLinks skips the rest)
const isShapeGroup = G => { const h = SIDES.filter(s => isHard(G.links[s])).length; return h > 0 && h < 4; };

// ---- art ----
function drawMega(ctx, mg, x, y, s) {
  if (mg < 0 || mg === undefined) { ctx.fillStyle = '#000'; ctx.fillRect(x, y, s, s); return; }
  ctx.drawImage(atlas, (mg % COLS) * 32, Math.floor(mg / COLS) * 32, 32, 32, x, y, s, s);
}
// The slot to draw: the chosen one, or slot 0 when the tile pair has a null tile in that slot
const pairSlot = (g, slot) => (T.groups[g].mega[slot] >= 0 || T.groups[g + 1].mega[slot] >= 0) ? slot : 0;
function drawPair(ctx, g, slot, x, y, s) { const k = pairSlot(g, slot); drawMega(ctx, T.groups[g].mega[k], x, y, s); drawMega(ctx, T.groups[g + 1].mega[k], x + s, y, s); }
function pairCanvas(g, slot, s, cls) {
  const c = el('canvas', { class: cls }); c.width = 2 * s; c.height = s;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; drawPair(ctx, g, slot, 0, 0, s); return c;
}
function drawTile(ctx, t, x, y, s) { const g = T.groups[t >> 4]; drawMega(ctx, g ? g.mega[t & 15] : -1, x, y, s); }

// The shape painted onto the outer brush, as the navigator shows it, so its stacks appear whole
const ctxMaps = new Map();
function contextCanvas(v, outer) {
  const key = `${curKey}:${v}`;
  let m = ctxMaps.get(key);
  if (!m) {
    m = new ISOM.IsomMap(T, 12, 8, outer, 3);
    m.resetChanged(); m.setDiamond(3, 3, v);
    const q = []; for (const k of QUADS) { const [nx, ny] = ISOM.IsomMap.neighbor(3, 3, k); if (m.needsUpdate(nx, ny)) q.push([nx, ny]); }
    m.radiallyUpdate(q); m.updateTilesFromIsom();
    ctxMaps.set(key, m);
  }
  const c = el('canvas', { class: 'ctx' }); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) drawTile(ctx, m.tiles[(1 + y) * m.tileW + 2 + x], x * 32, y * 32, 32);
  ctx.strokeStyle = '#ffc56b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(128, 32); ctx.lineTo(192, 64); ctx.lineTo(128, 96); ctx.closePath(); ctx.stroke();
  return c;
}

// ---- model: what fills one shape quadrant ----
// A shape quadrant's own facts, before stacks are taken into account: its state (a filled, outside, borrowed or unfilled
// quadrant), the tile pairs that could fill it (cands), and the one to prefer when nothing else decides (pref: Chkdraft's pick,
// the brush's tile pair for an outside quadrant, the borrowed tile pair).
function baseInfo(s, q) {
  const tr = T.transitions[trans], v = tr.start + s, row = T.rows[v], tmpl = SHAPES[s][q];
  const own = T.rowInfo[v].quadGroups[q];
  const info = { s, q, v, row, tmpl, own, g: own, kind: 'filled', from: null, solid: null, matches: [], cands: [], pref: own };
  if (!tmpl.outside) info.matches = tr.groups.filter(gi => { const G = T.groups[gi]; return isShapeGroup(G) && ISOM.quadMatches(tmpl, G.links, G.stack.top === 0); });
  if (own >= 0) { info.cands = info.matches; return info; }
  const from = BORROW[SHAPES[s].name] && BORROW[SHAPES[s].name][q];
  if (tmpl.outside) {
    // An outside quadrant: the post-passes give it a brush's LinkId; show that brush's tile pair, or, when the tile pair above
    // or below continues a stack into it, this transition's tile pair with the same two isomLinks row links that carries it on
    info.kind = 'outside';
    const b = T.brushes.find(x => x.linkId === row[q].linkId);
    info.g = b && T.byType[b.index] && T.byType[b.index].length ? T.byType[b.index][0] : -1;
    if (info.g >= 0) info.solid = b.index;
    const kept = QLINKS[q];
    const cont = tr.groups.filter(gi => { const G = T.groups[gi]; return (G.stack.top || G.stack.bottom) && kept.every(side => G.links[side] === row[q][side]); });
    info.cands = [info.g, ...cont];
  } else if (from) {
    info.kind = 'borrowed'; info.from = from; info.g = baseInfo(from[0], from[1]).own; info.cands = [info.g];
  } else { info.kind = 'unfilled'; info.g = -1; info.cands = [-1]; }
  info.pref = info.g;
  return info;
}
const better = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; }; // lexicographic
const stackOf = g => g >= 0 ? T.groups[g].stack : { top: 0, bottom: 0 };
const COLUMNS = [['nw', 'sw'], ['ne', 'se']]; // in a shape, the NW and NE quadrants' tile pairs sit directly above the SW and SE ones'
// Pick the tile pairs of one column (upper over lower quadrant).
// The join between the two inside the shape (top.stack.bottom === bottom.stack.top) always has to hold where it can.
// Overhanging stacks, top.stack.top (a tile pair above the shape) and bottom.stack.bottom (a tile pair below it), are avoided
// unless `overhang` is on, in which case Chkdraft's own picks win.
function pickColumn(it, ib, overhang) {
  let best = null;
  for (const t of it.cands) for (const b of ib.cands) {
    const st = stackOf(t), sb = stackOf(b);
    const joined = st.bottom === sb.top ? 1 : 0, over = (st.top !== 0) + (sb.bottom !== 0), pref = (t === it.pref) + (b === ib.pref);
    const score = overhang ? [joined, pref, -over, t + b] : [joined, -over, pref, t + b]; // last: later in CV5 wins, like Chkdraft
    if (!best || better(score, best.score)) best = { t, b, score, joined };
  }
  return best;
}
// The four shape quadrants of shape s, with the tile pair to draw in each
function shapeInfos(s) {
  const I = {}; for (const q of QUADS) I[q] = baseInfo(s, q);
  for (const [qt, qb] of COLUMNS) {
    const on = pickColumn(I[qt], I[qb], true), off = pickColumn(I[qt], I[qb], false), use = opts.stacked ? on : off;
    I[qt].g = use.t; I[qb].g = use.b;
    I[qt].joinOk = I[qb].joinOk = !!use.joined;
    I[qt].overhangAlt = I[qb].overhangAlt = on.t !== off.t || on.b !== off.b; // the Overhanging stacks toggle changes this column
    I[qt].partner = qb; I[qb].partner = qt;
  }
  return I;
}
// How a quadrant's tile pair stacks: with its partner inside the shape, or with an overhanging stack above or below the shape
function stackNotes(info) {
  if (info.g < 0) return [];
  const st = stackOf(info.g), upper = info.q === 'nw' || info.q === 'ne', n = [];
  const p = QUAD_NAMES[info.partner];
  if (upper) {
    if (st.top) n.push(`overhanging: stack top ${st.top} needs a tile pair above this shape`);
    if (st.bottom) n.push(`in the shape: stack bottom ${st.bottom} continues into the ${p} quadrant's tile pair${info.joinOk ? '' : ' (no tile pair here has a matching stack top)'}`);
  } else {
    if (st.top) n.push(`in the shape: stack top ${st.top} continues from the ${p} quadrant's tile pair${info.joinOk ? '' : ' (no tile pair here has a matching stack bottom)'}`);
    if (st.bottom) n.push(`overhanging: stack bottom ${st.bottom} needs a tile pair below this shape`);
  }
  return n;
}
// The four links to show on a quadrant: its CV5 group's links, or for an outside quadrant just the two the isomLinks row keeps
function quadLinks(info) {
  const kept = QLINKS[info.q];
  if (info.kind === 'outside' || info.g < 0) return kept.map(side => ({ side, v: info.row[info.q][side], kept: true, filled: true, bad: false }));
  const L = T.groups[info.g].links;
  return SIDES.map(side => {
    const v = L[side], want = info.tmpl[side];
    // the shape template asks for this exact hard link, or (when it names none) for any soft link
    const bad = want ? v !== want : isHard(v);
    return { side, v, kept: kept.includes(side), filled: false, bad };
  });
}
const kindText = info => info.kind === 'filled' ? '' : info.kind === 'outside' ? (info.g !== info.pref ? 'outside quadrant · stack pair' : info.solid != null ? `outside quadrant · ${typeName(info.solid)}` : 'outside quadrant')
  : info.kind === 'borrowed' ? `borrowed quadrant ← ${SHORT[info.from[0]]} ${QUAD_NAMES[info.from[1]]}` : 'unfilled quadrant';

// ---- stacks that cross from one transition into another ----
// A tile pair whose stack top is n can sit under a tile pair whose stack bottom is n. Stack connector values are reused
// everywhere, so the tile pair above must also carry the same link on the link side the two share (above.links.bottom ===
// below.links.top), and that link must be a face link (a soft link no brush uses), such as a cliff's 30/31, which only the two
// stack rows of one stack carry. Hard links and brush links are shared by every transition and say nothing about which stack it
// is. The result, derived from the CV5 alone, is e.g. Badlands `Water / Dirt` 432-446 sitting under `Dirt / High Dirt` 54/60/66/72.
let crossOf = new Map(); // tile pair -> [{ dir: 'above' | 'below', g: the tile pair in the other transition, link }]
let brushLinks = new Set(); // the brush links
const isFaceLink = l => l > 0 && !isHard(l) && !brushLinks.has(l);
function buildCrossStacks() {
  crossOf = new Map();
  brushLinks = new Set(T.brushes.filter(b => T.byType[b.index] && T.byType[b.index].length).map(b => T.groups[T.byType[b.index][0]].links.left));
  const pairs = Object.values(T.transitions).flatMap(tr => tr.groups);
  const add = (g, e) => { if (!crossOf.has(g)) crossOf.set(g, []); crossOf.get(g).push(e); };
  for (const lo of pairs) {
    const L = T.groups[lo], link = L.links.top;
    if (!L.stack.top || !isFaceLink(link)) continue;
    for (const up of pairs) {
      const U = T.groups[up];
      if (U.type !== L.type && U.stack.bottom === L.stack.top && U.links.bottom === link) { add(lo, { dir: 'above', g: up, link }); add(up, { dir: 'below', g: lo, link }); }
    }
  }
}
// ---- whole vertical stacks ----
// From a tile pair, walk up while its stack top is set and down while its stack bottom is, one stack row at a time. The next tile
// pair must have the matching stack connector and the same link on the shared link side, and must belong to the same transition
// unless that link is a face link (then it may come from another transition, as above). Of the candidates, prefer one that
// closes the stack (no stack connector further on), then one from the same transition, then the lowest CV5 group, so each tile
// pair gives one shortest stack.
function stackStep(cur, dir) {
  const C = T.groups[cur], conn = dir === 'up' ? C.stack.top : C.stack.bottom;
  if (!conn) return null;
  const link = dir === 'up' ? C.links.top : C.links.bottom;
  let best = null, bestScore = null;
  for (const tr of Object.values(T.transitions)) for (const q of tr.groups) {
    const Q = T.groups[q];
    if ((dir === 'up' ? Q.stack.bottom : Q.stack.top) !== conn || (dir === 'up' ? Q.links.bottom : Q.links.top) !== link) continue;
    if (Q.type !== C.type && !isFaceLink(link)) continue;
    const score = [(dir === 'up' ? Q.stack.top : Q.stack.bottom) === 0 ? 1 : 0, Q.type === C.type ? 1 : 0, -q];
    if (!best || better(score, bestScore)) { best = q; bestScore = score; }
  }
  return best;
}
// The tile pairs stacked above g (dir 'up') or below it ('down'), top first either way
function stackWalk(g, dir) {
  const out = [];
  if (g < 0) return out;
  for (let c = g, i = 0; i < 12; i++) {
    const n = stackStep(c, dir);
    if (n == null || n === g || out.includes(n)) break;
    if (dir === 'up') out.unshift(n); else out.push(n);
    c = n;
  }
  return out;
}
const fullStack = g => [...stackWalk(g, 'up'), g, ...stackWalk(g, 'down')];
// The overhanging stacks of the current transition: the whole stack of every stacked tile pair, except stacks that a shape
// already shows whole as one of its columns (an upper quadrant's tile pair directly over the lower one's)
function overhangingStacks() {
  const tr = T.transitions[trans], inShape = new Set(), keep = opts.stacked;
  for (const mode of [false, true]) {
    opts.stacked = mode;
    for (let s = 0; s < 14; s++) { const I = shapeInfos(s); for (const [qt, qb] of COLUMNS) if (I[qt].g >= 0 && I[qb].g >= 0) inShape.add(`${I[qt].g}>${I[qb].g}`); }
  }
  opts.stacked = keep;
  const out = new Map();
  const add = st => { const key = st.join('>'); if (st.length >= 2 && !inShape.has(key) && !out.has(key)) out.set(key, st); };
  for (const g of tr.groups) {
    const G = T.groups[g]; if (!G.stack.top && !G.stack.bottom) continue;
    add(fullStack(g));
    // the walk prefers staying in one transition, so also walk from each tile pair in another transition that this one stacks
    // with, which gives the stacks through both (e.g. the `Dirt / High Dirt` cliff over the `Water / Dirt` shore)
    for (const e of crossOf.get(g) || []) { const st = fullStack(e.g); if (st.includes(g)) add(st); }
  }
  // stacks that reach into other transitions first, then the tallest
  return [...out.values()].sort((a, b) => (b.some(x => T.groups[x].type !== trans) - a.some(x => T.groups[x].type !== trans)) || b.length - a.length);
}
// Where each tile pair is drawn in this transition's shapes, with or without Overhanging stacks: tile pair -> ["EdgeSE NW", ...]
function pairUses() {
  const keep = opts.stacked, uses = new Map();
  for (const mode of [false, true]) {
    opts.stacked = mode;
    for (let s = 0; s < 14; s++) { const I = shapeInfos(s); for (const q of QUADS) if (I[q].g >= 0 && I[q].kind === 'filled') { if (!uses.has(I[q].g)) uses.set(I[q].g, new Set()); uses.get(I[q].g).add(`${SHORT[s]} ${QUAD_NAMES[q]}`); } }
  }
  opts.stacked = keep;
  return uses;
}
// A stack's tile pair: dimmed when it belongs to another transition, outlined in amber (with `outline`) when it is this one's
function drawStackPair(ctx, g, x, y, Z, outline = true) {
  drawPair(ctx, g, opts.slot, x, y, Z);
  if (T.groups[g].type !== trans) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x, y, 2 * Z, Z); }
  else if (outline) { ctx.strokeStyle = 'rgba(255,178,26,.45)'; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, 2 * Z - 1, Z - 1); }
}
// The hover/click box of a tile pair in a stack: this transition's tile pairs select a shape quadrant that draws them, other
// transitions' tile pairs open there
function stackPairBox(g, used, x, y, Z) {
  const G = T.groups[g], own = G.type === trans, uses = own ? [...(used.get(g) || [])] : [];
  const b = el('button', { class: 'qbox', style: `left:${x}px;top:${y}px;width:${2 * Z}px;height:${Z}px`, 'data-g': g, 'aria-label': `tile pair ${g}` });
  b.title = `tile pair ${g} · ${typeName(G.type)} · stack connectors ${G.stack.top}/${G.stack.bottom}${uses.length ? ` · drawn in the ${uses.join(', ')} shape quadrants` : ''}${own ? '' : ' · click to open'}`;
  b.addEventListener('mouseenter', () => highlightPair(g, b)); b.addEventListener('mouseleave', () => highlightPair(null));
  b.onclick = () => own ? selectPairHere(g) : jumpToPair([g]);
  if (opts.jumps && !own && Z >= 32) b.append(el('span', { class: 'xchip below static-in' }, crossBrushName(g)));
  return b;
}
// The overhanging stacks as cards of their own. With `shown` (the column chains the Diamond Stacks tab draws on its shape cards),
// only the stacks none of those chains holds whole, or null when there are none.
function overhangingStacksSection(Z, shown) {
  let list = overhangingStacks();
  const used = pairUses(), box = el('div', { class: 'stacks' });
  if (shown) {
    const keys = shown.map(c => `>${c.join('>')}>`);
    list = list.filter(st => { const k = `>${st.join('>')}>`; return !keys.some(c => c.includes(k)); });
    if (!list.length) return null;
  }
  if (!list.length) { box.append(el('p', { class: 'note' }, 'This transition has no overhanging stacks: every stacked tile pair is shown whole inside one of its shapes.')); return box; }
  for (const st of list) {
    const others = [...new Set(st.map(x => T.groups[x].type).filter(t => t !== trans))];
    const card = el('section', { class: 'card stackcard' });
    card.append(el('div', { class: 'ttl', html: `<b>${st.length} tile pairs</b> <span class="note">${others.length ? others.map(t => `with ${esc(typeName(t))}`).join(', ') : esc(typeName(trans))}</span>` }));
    const stage = el('div', { class: 'stage', style: `width:${2 * Z}px;height:${st.length * Z}px` });
    const c = el('canvas'); c.width = 2 * Z; c.height = st.length * Z;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    // this transition's tile pairs outlined; joins between tile pairs marked green
    st.forEach((g, i) => drawStackPair(ctx, g, 0, i * Z, Z));
    const k = Math.max(4, Z / 8); ctx.fillStyle = '#3fd07a';
    if (opts.stacks) for (let i = 1; i < st.length; i++) ctx.fillRect(Z - 1.5, i * Z - k, 3, 2 * k);
    stage.append(c);
    st.forEach((g, i) => stage.append(stackPairBox(g, used, 0, i * Z, Z)));
    card.append(stage);
    box.append(card);
  }
  return box;
}
// Select a shape quadrant of this transition that draws tile pair g (turning on Overhanging stacks if only that shows it)
function selectPairHere(g) {
  const find = () => { for (let s = 0; s < 14; s++) { const I = shapeInfos(s); for (const q of QUADS) if (I[q].g === g) return { s, q }; } return null; };
  let f = find();
  if (!f && !opts.stacked) { opts.stacked = true; $('optStacked').checked = true; f = find(); }
  sel = f; render();
}

// The brush a cross stack leads to, named from here: the other transition's brush that this transition doesn't have
function crossBrushName(g) {
  const tr = T.transitions[trans], ot = T.transitions[T.groups[g].type];
  return typeName([ot.inner, ot.outer].find(b => b !== tr.inner && b !== tr.outer) ?? ot.inner);
}
// Open the other transition, keeping the brush inner or outer (the inner brush stays the inner brush), and select a shape
// quadrant that draws one of the tile pairs (the first that any quadrant draws), turning on Overhanging stacks if that's the only
// way they appear
function jumpToPair(pairs) {
  const tr = T.transitions[trans], t = T.groups[pairs[0]].type, target = T.transitions[t];
  selectBrush(brush === tr.outer ? target.outer : target.inner, t);
  const find = () => { for (const g of pairs) for (let s = 0; s < 14; s++) { const I = shapeInfos(s); for (const q of QUADS) if (I[q].g === g) return { s, q }; } return null; };
  let f = find();
  if (!f && !opts.stacked) { opts.stacked = true; $('optStacked').checked = true; f = find(); }
  sel = f; render();
  const box = document.querySelector('.qbox.sel'); if (box) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
// A clickable tag on a tile pair that stacks into another transition: ▲ above it, ▼ below it
function crossChips(g, freeEnds) {
  if (!opts.jumps) return [];
  const out = [], seen = new Set(), entries = crossOf.get(g) || [];
  for (const e of entries) {
    if (seen.has(e.dir) || !freeEnds[e.dir]) continue; seen.add(e.dir);
    const targets = entries.filter(x => x.dir === e.dir).map(x => x.g);
    const chip = el('span', { class: `xchip ${e.dir}`, role: 'link', title: `Stacks ${e.dir === 'above' ? 'under' : 'on top of'} tile pair ${e.g} of ${typeName(T.groups[e.g].type)} (stack connector ${T.groups[g].stack[e.dir === 'above' ? 'top' : 'bottom']}, face link ${e.link}). Click to open it.` },
      `${e.dir === 'above' ? '▲' : '▼'} ${crossBrushName(e.g)}`);
    chip.addEventListener('click', ev => { ev.stopPropagation(); jumpToPair(targets); });
    out.push(chip);
  }
  return out;
}

// ---- tileset / brush / transition selection ----
function loadTileset(key, then) {
  const ts = TILESETS[key];
  const finish = () => {
    curKey = key; atlas = atlasImgs[key]; COLS = ts.cols; ctxMaps.clear(); patternMaps.clear();
    const tb = TABLES[ts.table];
    T = ISOM.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
    buildCrossStacks();
    $('ts').value = key;
    const bs = $('brush'); bs.innerHTML = '';
    for (const b of T.brushes) bs.append(el('option', { value: b.index }, `${b.name} (terrain type ${b.index})`));
    then();
  };
  if (atlasImgs[key]) return finish();
  const img = new Image(); img.onload = () => { atlasImgs[key] = img; finish(); }; img.src = ts.atlas;
}
const transitionsOf = b => Object.values(T.transitions).filter(tr => tr.outer === b || tr.inner === b)
  .sort((a, c) => T.types[a.outer === b ? a.inner : a.outer].sort - T.types[c.outer === b ? c.inner : c.outer].sort);
function selectBrush(b, wantTrans) {
  brush = b; $('brush').value = b;
  const list = transitionsOf(b), s = $('trans'); s.innerHTML = '';
  for (const tr of list) s.append(el('option', { value: tr.index }, `${typeName(tr.index)} (terrain type ${tr.index})`));
  s.disabled = !list.length;
  if (!list.length) s.append(el('option', {}, 'No transitions'));
  selectTrans(list.some(tr => tr.index === wantTrans) ? wantTrans : list.length ? list[0].index : null);
}
function selectTrans(t) {
  trans = t; sel = null; pinPair = null;
  if (t != null) $('trans').value = t;
  saveHash();
  render();
}
function saveHash() { try { history.replaceState(null, '', `#${curKey}/${brush}/${trans ?? ''}/${opts.view}`); } catch (e) { /* sandboxed frame */ } }
function setView(v) {
  opts.view = v; sel = null;
  for (const b of document.querySelectorAll('#views [data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === v));
  if (T) { saveHash(); render(); }
}

// ---- render ----
// Pixels per megatile: the chosen zoom, or the largest that fits the view across the pane. A card is 4Z + 14 wide.
// Diamond: five cards. Pattern: the widest brush sample.
function zoomPx() {
  if (opts.zoom !== 'fit') return opts.zoom;
  // a grid of n cards across has 2n half-card columns of 2Z - 1 px and 2n - 1 gaps: n(4Z - 2) + (2n - 1)GAP wide
  const W = $('cards').clientWidth - 4, fit = (n, grids, extra) => Math.floor(((W - extra) / grids - (2 * n - 1) * GAP + 2 * n) / (4 * n));
  const z = opts.view === 'sets' && trans != null ? Math.floor(W / Math.max(...PATTERNS.map(p => patternMap(p).w))) : fit(5, 1, 0);
  return Math.max(24, Math.min(80, z));
}
function render() {
  const Z = zoomPx(), st = $('cards').style;
  // a card is 4Z + 14 wide (stage, padding, border) and spans two columns, so a column is half a card step
  st.setProperty('--col', `${(4 * Z - 2) / 2}px`);
  st.setProperty('--gap', `${GAP}px`);
  renderHead();
  let hasStacked = false;
  if (trans != null) for (let s = 0; s < 14 && !hasStacked; s++) { const I = shapeInfos(s); hasStacked = QUADS.some(q => I[q].overhangAlt); }
  // on the Diamond Stacks tab the toggle also draws the columns' overhanging stacks, so it is needed wherever a column has one
  if (trans != null && opts.view === 'dstacks') for (let s = 0; s < 14 && !hasStacked; s++) {
    const I = shapeInfos(s); hasStacked = COLUMNS.some(([qt, qb]) => stackOf(I[qt].g).top || stackOf(I[qb].g).bottom);
  }
  $('stackWrap').hidden = !hasStacked;
  const isDiamond = opts.view === 'diamond' || opts.view === 'dstacks';
  $('junctionsWrap').hidden = !isDiamond;
  const cards = $('cards'); cards.innerHTML = '';
  if (trans != null) cards.append(buildView(Z));
  $('undrawnBtn').textContent = `Undrawn pairs (${Object.values(undrawnPairs()).flat().length})`;
  renderPairList();
  renderDetail();
}
// The current tab's body for the current transition: either view, then the overhanging stacks its shapes leave out, so every tab
// draws every tile pair of the transition
function buildView(Z) {
  const isDiamond = opts.view === 'diamond' || opts.view === 'dstacks';
  const SZ = opts.zoom === 'fit' ? 48 : Z;
  let view, stacks;
  if (opts.view === 'dstacks') {
    // the shape cards draw their columns' stacks in place; only the stacks no column shows whole get cards below
    const cols = [];
    view = dstacksView(Z, cols);
    const rest = overhangingStacksSection(SZ, cols);
    stacks = rest ? el('section', { class: 'viewbox' }, el('h3', {}, opts.stacked ? 'Other overhanging stacks' : 'Overhanging stacks'), rest) : el('div');
  } else {
    view = opts.view === 'sets' ? patternView(Z) : diamondView(Z);
    stacks = el('section', { class: 'viewbox' }, el('h3', {}, 'Overhanging stacks'), overhangingStacksSection(SZ));
  }
  // on the Diamond tabs, the junctions that neither the shapes nor the stacks draw (or all of them, with All junctions)
  // get cards of their own in the grid
  if (isDiamond) {
    const drawn = new Set([...view.querySelectorAll('.qbox[data-g]'), ...stacks.querySelectorAll('.qbox[data-g]')].map(b => +b.dataset.g));
    const junctions = T.transitions[trans].groups.filter(g => (opts.junctions || !drawn.has(g)) && SIDES.every(x => isHard(T.groups[g].links[x])));
    // three to a row under the shapes, each spanning three half-card columns, centred
    junctions.forEach((g, i) => { const k = Math.min(3, junctions.length - 3 * Math.floor(i / 3)); view.append(junctionCard(g, Z, [1 + Math.floor((10 - 3 * k) / 2) + 3 * (i % 3), 7 + Math.floor(i / 3)])); });
  }
  return el('div', { class: 'viewbody' }, view, stacks);
}
function renderHead() {
  const h = $('head');
  if (trans == null) { h.innerHTML = `<h2>${esc(typeName(brush))}</h2><p class="note">This brush has no transitions in this tileset.</p>`; return; }
  const tr = T.transitions[trans], isInner = brush === tr.inner, other = isInner ? tr.outer : tr.inner;
  const pairCount = tr.groups.length, shapeGroups = tr.groups.filter(g => isShapeGroup(T.groups[g])).length;
  h.innerHTML = `<h2>${esc(typeName(tr.index))}</h2>
    <div class="chips"><span class="chip">terrain type ${tr.index}</span><span class="chip">ISOM values ${tr.start}–${tr.start + 13} (0x${tr.start.toString(16).toUpperCase()}–0x${(tr.start + 13).toString(16).toUpperCase()})</span>
    <span class="note">${pairCount} tile pairs, ${shapeGroups} of them shape groups</span></div>
    ${crossSummary(tr)}
    <p class="note">${isInner
      ? `<b>${esc(typeName(brush))}</b> is the <b>inner brush</b> of this transition, and the shapes are named after it: a JutOut shape is a point of ${esc(typeName(brush))} reaching out into ${esc(typeName(other))}, a JutIn shape is a point where ${esc(typeName(other))} reaches in.`
      : `<b>${esc(typeName(brush))}</b> is the <b>outer brush</b>. The shapes are named after the inner brush ${esc(typeName(other))}, so for ${esc(typeName(brush))} they read the other way round: a JutOut shape is where ${esc(typeName(brush))} wraps an outward point of ${esc(typeName(other))}, and a JutIn shape is a point of ${esc(typeName(brush))} reaching into it.`}
    ${isInner
      ? `The shapes sit around ${esc(typeName(brush))} as if it were an area in the middle, each placed toward where its ${esc(typeName(brush))} shape quadrants point. That puts JutInEast west of the centre, because Chkdraft names the east/west JutIn shapes the other way round from the north/south ones.`
      : `The diamond is turned around so ${esc(typeName(brush))} sits in the middle with ${esc(typeName(other))} around it, each shape placed toward where its ${esc(typeName(brush))} shape quadrants point.`}
    Each shape quadrant is one tile pair (two map tiles). Badges are its CV5 group's links; dashed ones are on link sides the isomLinks row does not keep (“NT”), red rings are links that differ from the shape template. A green bar across the middle joins two tile pairs that stack inside the shape; an amber triangle marks a tile pair that needs an overhanging stack above or below the shape (toggle with Overhanging stacks).</p>`;
}
// Which other transitions this one's tile pairs stack with, grouped by direction, with a button to open each
function crossSummary(tr) {
  const groups = new Map();
  for (const g of tr.groups) for (const e of crossOf.get(g) || []) {
    const key = `${e.dir}:${T.groups[e.g].type}`;
    if (!groups.has(key)) groups.set(key, { dir: e.dir, t: T.groups[e.g].type, here: new Set(), there: new Set() });
    groups.get(key).here.add(g); groups.get(key).there.add(e.g);
  }
  if (!groups.size) return '';
  const list = (set) => [...set].sort((a, b) => a - b).join(', ');
  return `<div class="xsum">${[...groups.values()].map(x => { const first = [...x.there].sort((a, b) => a - b)[0];
    return `<div><span class="xchip ${x.dir} static">${x.dir === 'above' ? '▲' : '▼'} ${esc(crossBrushName(first))}</span>
      Tile pairs ${list(x.here)} stack ${x.dir === 'above' ? 'under' : 'on top of'} ${esc(typeName(x.t))} tile pairs ${list(x.there)}${x.dir === 'below' ? ' (shown there with Overhanging stacks)' : ''}.
      <button data-jump="${[...x.there].sort((a, b) => a - b).join(',')}">Open ${esc(typeName(x.t))}</button></div>`; }).join('')}</div>`;
}
function diamondView(Z) {
  const grid = el('div', { class: 'diamond' });
  for (let s = 0; s < 14; s++) grid.append(shapeCard(s, Z, place(s)));
  grid.append(brushCard(Z, CENTRE));
  return grid;
}
// The Diamond tab's layout with each shape's overhanging stacks drawn in place: with Overhanging stacks on, a card's columns run
// on up and down through the tile pairs they stack with (off, every card shows just its four quadrant tile pairs). Every card in
// a grid row gets the same room above and below, so the diamonds of a row stay level. Each column's whole chain is pushed onto
// `cols`, so the Other overhanging stacks section can leave out the stacks drawn here.
function dstacksView(Z, cols) {
  const grid = el('div', { class: 'diamond' }), used = pairUses(), cards = [], pads = new Map(), stacks = opts.stacked ? overhangingStacks() : null;
  for (let s = 0; s < 14; s++) {
    const infos = shapeInfos(s), chains = columnChains(infos, stacks, s), pos = place(s);
    const p = pads.get(pos[1]) || { up: 0, down: 0 };
    for (const ch of chains) {
      p.up = Math.max(p.up, ch.up.length); p.down = Math.max(p.down, ch.down.length);
      const gt = infos[ch.qt].g, gb = infos[ch.qb].g;
      if (gt >= 0 && gb >= 0) cols.push([...ch.up, gt, gb, ...ch.down]);
    }
    pads.set(pos[1], p);
    cards.push({ s, chains, pos });
  }
  for (const { s, chains, pos } of cards) grid.append(shapeCard(s, Z, pos, { pad: pads.get(pos[1]), chains, used }));
  grid.append(brushCard(Z, CENTRE, pads.get(CENTRE[1]) || { up: 0, down: 0 }));
  return grid;
}
function patternView(Z) {
  const box = el('div', { class: 'patterns' });
  const tr = T.transitions[trans];
  for (const p of PATTERNS) {
    box.append(el('section', { class: 'viewbox' }, el('h3', {}, p.title), patternMapCanvas(p, Z),
      el('p', { class: 'note' }, `A brush sample painted in the Brush Sample Painter (${typeName(tr.inner)} on ${typeName(tr.outer)}), cropped to the tile pairs inside its shapes. Only tile pairs holding a quadrant of a ${typeName(tr.inner)} diamond or a shape diamond are drawn.`)));
  }
  return box;
}
// Which quadrants of which diamonds share rect (x, y): the SE quadrant of diamond (x, y) and the NW quadrant of (x+1, y+1) when
// x + y is even, otherwise the SW quadrant of (x+1, y) and the NE quadrant of (x, y+1)
const rectQuads = (x, y) => (x + y) % 2 === 0 ? [[x, y, 'se'], [x + 1, y + 1, 'nw']] : [[x + 1, y, 'sw'], [x, y + 1, 'ne']];
// A Pattern tab brush sample's ISOM map, the diamonds it shows ({ x, y, s }: s is the shape, or null for a brush diamond of
// terrain type b) and the map tiles to show (c0, r0, w, h): the painter's placements, then every diamond holding the inner brush
// or a shape of this transition; the view is cropped to the tile pairs that hold one of their quadrants.
const patternMaps = new Map();
function patternMap(pat) {
  const key = `${curKey}:${trans}:${pat.title}`;
  if (patternMaps.has(key)) return patternMaps.get(key);
  const tr = T.transitions[trans];
  const m = new ISOM.IsomMap(T, pat.w, pat.h, tr.outer, 3);
  for (const [x, y, r] of pat.steps) if (m.inBounds(x, y) && (x + y) % 2 === 0) m.place(x, y, r === 'i' ? tr.inner : tr.outer);
  const dias = [], inner = T.types[tr.inner].isomValue;
  for (let y = 0; y < m.h; y++) for (let x = y % 2; x < m.w; x += 2) {
    const c = m.central(x, y);
    if (c === inner) dias.push({ x, y, s: null, b: tr.inner }); else if (c >= tr.start && c < tr.start + 14) dias.push({ x, y, s: c - tr.start });
  }
  // crop to the tile pairs holding an in-shape quadrant (a brush diamond's, or a filled quadrant), so the tile pairs around the
  // border that only hold outside quadrants are left out
  const at = new Map(dias.map(d => [`${d.x},${d.y}`, d])), infos = {};
  const inShape = ([dx, dy, q]) => { const d = at.get(`${dx},${dy}`); return !!d && (d.s == null || (infos[d.s] || (infos[d.s] = shapeInfos(d.s)))[q].kind === 'filled'); };
  let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
  for (let y = 0; y < pat.h; y++) for (let x = 0; x < pat.w / 2; x++) if (rectQuads(x, y).some(inShape)) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const v = x1 < 0 ? { m, dias, c0: 0, r0: 0, w: 2, h: 1 } : { m, dias, c0: 2 * x0, r0: y0, w: 2 * (x1 - x0 + 1), h: y1 - y0 + 1 };
  patternMaps.set(key, v);
  return v;
}
// The tile pairs a Pattern tab brush sample draws for the current transition and Overhanging stacks setting:
// { rects: [{ rx, ry, x, y, g, painted, alt, quads, shapeQ, outside }], free, upOf, downOf }
function patternRects(pat) {
  const { m, dias, c0, r0, w: VW, h: VH } = patternMap(pat);
  const shapeAt = new Map(dias.map(d => [`${d.x},${d.y}`, d.s]));
  // Only the tile pairs holding a quadrant of one of the brush sample's shapes, or lying wholly inside its inner brush diamonds, are
  // drawn; the rest is left blank, so a stacked tile
  // pair never clashes with a neighbour that Chkdraft painted for the plain transition. Each tile pair is the one Chkdraft paints
  // for the brush sample, unless Overhanging stacks is on and the cards' column choice swaps a stacked tile pair into one of its
  // shape quadrants.
  const infos = {}, infoOf = s => infos[s] || (infos[s] = shapeInfos(s));
  const rects = [];
  for (let ry = 0; ry < VH; ry++) for (let rx = 0; rx < VW / 2; rx++) {
    const x = c0 / 2 + rx, y = r0 + ry;
    const quads = rectQuads(x, y).filter(([dx, dy]) => shapeAt.has(`${dx},${dy}`)).map(([dx, dy, q]) => ({ s: shapeAt.get(`${dx},${dy}`), q, x: dx, y: dy }));
    const shapeQ = quads.filter(o => o.s != null);
    // a rect with both quadrants in brush diamonds holds the inner brush's own tile pair
    if (!shapeQ.length && !(quads.length === 2 && quads.every(o => o.s == null))) continue;
    const g = m.tileGroup(2 * x, y);
    let alt = null;
    if (opts.stacked) for (const o of shapeQ) { const i = infoOf(o.s)[o.q]; if (i.overhangAlt && i.g >= 0 && i.g !== g) { alt = i.g; break; } }
    if (g >= T.groups.length) continue;
    // A tile pair that only holds outside quadrants (e.g. JutOutW's NW and SW quadrants) is drawn dimmed and labelled, as on the cards
    const inShape = quads.some(o => o.s == null) || shapeQ.some(o => infoOf(o.s)[o.q].kind === 'filled');
    const outside = inShape ? null : infoOf(shapeQ[0].s)[shapeQ[0].q];
    rects.push({ rx, ry, x, y, g, painted: true, alt, quads, shapeQ, outside });
  }
  const at = new Map(rects.map(r => [`${r.rx},${r.ry}`, r]));
  // The end above or below a tile pair is free when nothing is drawn beyond it, or only a dimmed outside-quadrant tile pair.
  // Overhanging stacks, their markers and the links into other transitions only belong on free ends; elsewhere the tile pair
  // beyond already decides what sits there.
  const free = n => !n || !!n.outside;
  const upOf = r => at.get(`${r.rx},${r.ry - 1}`), downOf = r => at.get(`${r.rx},${r.ry + 1}`);
  // Swap in an overhanging stack's tile pair only where each stack connector it needs is on a free end or meets a tile pair that
  // continues it
  for (const r of rects) {
    if (r.alt == null) continue;
    const st = T.groups[r.alt].stack, up = upOf(r), down = downOf(r);
    const okUp = !st.top || free(up) || T.groups[up.alt ?? up.g].stack.bottom === st.top;
    const okDown = !st.bottom || free(down) || T.groups[down.alt ?? down.g].stack.top === st.bottom;
    if (okUp && okDown) { r.g = r.alt; r.painted = false; }
  }
  return { rects, free, upOf, downOf };
}
function patternMapCanvas(pat, Z) {
  const { dias, c0, r0, w: VW, h: VH } = patternMap(pat), { rects, free, upOf, downOf } = patternRects(pat);
  const wrap = el('div', { class: 'stage patternstage', style: `width:${VW * Z}px;height:${VH * Z}px` });
  const c = el('canvas', { class: 'patternmap' }); c.width = VW * Z; c.height = VH * Z;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const brushAt = new Map(dias.filter(d => d.s == null).map(d => [`${d.x},${d.y}`, d.b]));
  const blank = getComputedStyle(document.body).getPropertyValue('--panel2').trim() || '#1f2331';
  ctx.fillStyle = blank; ctx.fillRect(0, 0, c.width, c.height);
  // drawn with the chosen slot, like the cards (Chkdraft picks a random one per tile pair)
  for (const r of rects) {
    const x = 2 * r.rx * Z, y = r.ry * Z;
    drawPair(ctx, r.g, opts.slot, x, y, Z);
    if (!r.outside) continue;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x, y, 2 * Z, Z);
  }
  // the rect grid over the drawn tile pairs
  if (opts.rects) {
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1;
    for (const r of rects) ctx.strokeRect(2 * r.rx * Z + .5, r.ry * Z + .5, 2 * Z, Z);
  }
  // stack markers, as on the cards: green where a tile pair continues into the one above it, amber where it needs a tile pair
  // beyond a free end
  const k = Math.max(4, Z / 8);
  if (opts.stacks) for (const r of rects) {
    const st = T.groups[r.g].stack, x = (2 * r.rx + 1) * Z, y0 = r.ry * Z, y1 = (r.ry + 1) * Z, up = upOf(r), down = downOf(r);
    if (st.top) {
      if (up && T.groups[up.g].stack.bottom === st.top) { ctx.fillStyle = '#3fd07a'; ctx.fillRect(x - 1.5, y0 - k, 3, 2 * k); }
      else if (free(up)) { ctx.fillStyle = '#ff9f1a'; ctx.beginPath(); ctx.moveTo(x - k, y0 + k + 1); ctx.lineTo(x + k, y0 + k + 1); ctx.lineTo(x, y0 + 1); ctx.closePath(); ctx.fill(); }
    }
    if (st.bottom && !(down && T.groups[down.g].stack.top === st.bottom) && free(down)) {
      ctx.fillStyle = '#ff9f1a'; ctx.beginPath(); ctx.moveTo(x - k, y1 - k - 1); ctx.lineTo(x + k, y1 - k - 1); ctx.lineTo(x, y1 - 1); ctx.closePath(); ctx.fill();
    }
  }
  // the brush sample's diamonds: the brush diamonds and the shapes, in canvas pixels
  const pts = dias.map(d => ({ s: d.s, b: d.b, x: (2 * d.x - c0) * Z, y: (d.y - r0) * Z }));
  if (opts.diamonds) for (const d of pts) {
    const isSel = sel && d.s === sel.s;
    ctx.beginPath(); ctx.moveTo(d.x - 2 * Z, d.y); ctx.lineTo(d.x, d.y - Z); ctx.lineTo(d.x + 2 * Z, d.y); ctx.lineTo(d.x, d.y + Z); ctx.closePath();
    ctx.setLineDash(isSel ? [] : [4, 3]); ctx.lineWidth = isSel ? 2.5 : 1; ctx.strokeStyle = isSel ? '#ffb21a' : 'rgba(255,197,107,.8)'; ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.font = `600 ${Math.max(9, Math.round(Z / 4))}px "IBM Plex Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (opts.names) for (const d of pts) {
    const label = d.s == null ? typeName(d.b) : SHORT[d.s], w = ctx.measureText(label).width + 6, h = Math.max(12, Math.round(Z / 3));
    ctx.fillStyle = d.s == null ? 'rgba(184,106,0,.85)' : 'rgba(0,0,0,.6)'; ctx.fillRect(d.x - w / 2, d.y - h / 2, w, h);
    ctx.fillStyle = '#fff'; ctx.fillText(label, d.x, d.y + 1);
  }
  wrap.append(c);
  // one hover/click box per tile pair, like the cards' quadrants
  for (const r of rects) {
    const { rx, ry, g, painted, quads, shapeQ, outside } = r;
    const G = T.groups[g], plain = G.type !== trans;
    const box = el('button', { class: 'qbox' + (sel && shapeQ.some(o => o.s === sel.s && o.q === sel.q) ? ' sel' : ''),
      style: `left:${rx * 2 * Z}px;top:${ry * Z}px;width:${2 * Z}px;height:${Z}px`, 'data-g': g, 'aria-label': `tile pair ${g}` });
    box.title = `tile pair ${g}${painted ? '' : ' (overhanging stack)'} · ${quads.map(o => o.s == null ? typeName(brushAt.get(`${o.x},${o.y}`)) : `${SHORT[o.s]} ${QUAD_NAMES[o.q]}`).join(' + ')}${G.stack.top || G.stack.bottom ? ` · stack connectors ${G.stack.top}/${G.stack.bottom}` : ''}`;
    box.addEventListener('mouseenter', () => highlightPair(g, box)); box.addEventListener('focus', () => highlightPair(g, box));
    box.addEventListener('mouseleave', () => highlightPair(null)); box.addEventListener('blur', () => highlightPair(null));
    box.onclick = () => { sel = shapeQ[0] ?? null; render(); };
    box.append(...crossChips(g, { above: free(upOf(r)), below: free(downOf(r)) }));
    if (outside) {
      if (opts.links && Z >= 38) for (const l of quadLinks(outside)) box.append(el('span', { class: 'lk filled', 'data-s': l.side }, linkLabel(l.v)));
      if (opts.tags) box.append(el('span', { class: 'qtag' }, kindText(outside)));
    } else if (opts.links && Z >= 38 && !plain) for (const side of SIDES) {
      const v = G.links[side];
      box.append(el('span', { class: 'lk ' + (isHard(v) ? 'hard' : 'soft'), 'data-s': side, style: isHard(v) ? `background:var(--l${v})` : '' }, linkLabel(v)));
    }
    wrap.append(box);
  }
  return wrap;
}
// A card's diamond outline and the cross between its quadrants, for the diamond whose bounding box starts at (ox, oy)
function drawDiamondFrame(ctx, Z, ox = 0, oy = 0) {
  if (opts.rects) {
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(ox + 2 * Z, oy); ctx.lineTo(ox + 2 * Z, oy + 2 * Z); ctx.moveTo(ox, oy + Z); ctx.lineTo(ox + 4 * Z, oy + Z); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (opts.diamonds) {
    ctx.strokeStyle = '#ffc56b'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ox, oy + Z); ctx.lineTo(ox + 2 * Z, oy); ctx.lineTo(ox + 4 * Z, oy + Z); ctx.lineTo(ox + 2 * Z, oy + 2 * Z); ctx.closePath(); ctx.stroke();
  }
}
// The selected brush's tile pair in the middle of the diamond, a different slot in each quadrant where it has several
function brushCard(Z, [col, row], pad) {
  const b = brush, g = T.byType[b][0], v = T.types[b].isomValue;
  const card = el('section', { class: 'card centre', style: `grid-column:${col} / span 2;grid-row:${row}` });
  card.append(el('div', { class: 'ttl', html: `<b>${esc(typeName(b))}</b><span class="mono note">${Z >= 60 ? 'ISOM ' : ''}${v} · ${flipped() ? 'outer brush' : 'inner brush'}</span>` }));
  const slots = []; for (let k = 0; k < 16; k++) if (T.groups[g].mega[k] >= 0 || T.groups[g + 1].mega[k] >= 0) slots.push(k);
  const start = Math.max(0, slots.indexOf(pairSlot(g, opts.slot)));
  const { stage, ctx, core, oy } = cardStage(Z, pad);
  QUADS.forEach((q, i) => { const [cx, cy] = QPOS[q]; drawPair(ctx, g, slots.length ? slots[(start + i) % slots.length] : 0, cx * 2 * Z, oy + cy * Z, Z); });
  drawDiamondFrame(ctx, Z, 0, oy);
  // one box per quadrant, as on the shape cards: the brush's tile pair in a different slot in each
  QUADS.forEach((q, i) => {
    const slot = slots.length ? slots[(start + i) % slots.length] : 0;
    const box = el('button', { class: 'qbox' + (sel && sel.brush && sel.q === q ? ' sel' : ''), 'data-q': q, 'data-g': g, 'aria-label': `${typeName(b)} ${QUAD_NAMES[q]} quadrant`,
      title: `${QUAD_NAMES[q]} quadrant · ${typeName(b)} brush tile pair ${g} · slot ${slot} · LinkId ${T.types[b].linkId}`, onclick: () => { sel = { brush: true, q }; render(); } });
    box.addEventListener('mouseenter', () => highlightPair(g, box)); box.addEventListener('focus', () => highlightPair(g, box));
    box.addEventListener('mouseleave', () => highlightPair(null)); box.addEventListener('blur', () => highlightPair(null));
    if (opts.links && Z >= 38) for (const x of SIDES) {
      const v = T.groups[g].links[x];
      box.append(el('span', { class: 'lk ' + (isHard(v) ? 'hard' : 'soft'), 'data-s': x, style: isHard(v) ? `background:var(--l${v})` : '' }, linkLabel(v)));
    }
    box.append(...crossChips(g, { above: true, below: true }));
    core.append(box);
  });
  card.append(stage);
  return card;
}
// Junctions, with four hard links, are in no isomLinks row, so no shape quadrant holds them: Chkdraft paints one where two shapes
// meet across a rect, the lower quadrant (SE or SW) of the shape above and the upper quadrant (NW or NE) of the shape below,
// when each quadrant's isomLinks row keeps the junction's links on its link sides (CV5 group 114 is the JutInE SE + JutInW NW
// shape quadrants). Each gets a card with those two diamonds, the junction on the rect they share and their other quadrants dimmed.
const JUNCTION_MEETS = [['se', 'nw', 0, 1], ['sw', 'ne', 1, 0]]; // upper quadrant, lower quadrant, upper and lower diamond's rect column
function junctionMeet(g) {
  const G = T.groups[g], keeps = (s, q) => QLINKS[q].every(x => shapeInfos(s)[q].row[q][x] === G.links[x]);
  for (const [qa, qb, ca, cb] of JUNCTION_MEETS) {
    let sa = null, sb = null;
    for (let s = 0; s < 14; s++) { if (sa == null && keeps(s, qa)) sa = s; if (sb == null && keeps(s, qb)) sb = s; }
    if (sa != null && sb != null) return [{ s: sa, q: qa, col: ca, row: 0 }, { s: sb, q: qb, col: cb, row: 1 }];
  }
  return null;
}
function junctionCard(g, Z, [col, row]) {
  const G = T.groups[g], meet = junctionMeet(g);
  const card = el('section', { class: 'card', style: `grid-column:${col} / span 3;grid-row:${row}` });
  card.append(el('div', { class: 'ttl', title: 'A junction: four hard links, in no isomLinks row, on the rect two shapes share',
    html: `<b>Junction ${g}</b><span class="mono note">${meet ? meet.map(m => `${SHORT[m.s]} ${QUAD_NAMES[m.q]}`).join(' + ') : ''}</span>` }));
  const stage = el('div', { class: 'stage', style: `width:${6 * Z}px;height:${3 * Z}px` });
  const c = el('canvas'); c.width = 6 * Z; c.height = 3 * Z; stage.append(c);
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  // the rect the two diamonds share, in rect columns and rows
  const [sx, sy] = meet ? [meet[0].col + QPOS[meet[0].q][0], 1] : [1, 1];
  if (meet) for (const m of meet) {
    const I = shapeInfos(m.s);
    for (const q of QUADS) {
      const rx = m.col + QPOS[q][0], ry = m.row + QPOS[q][1];
      if (rx === sx && ry === sy) continue;
      const x = rx * 2 * Z, y = ry * Z;
      if (I[q].g >= 0) drawPair(ctx, I[q].g, opts.slot, x, y, Z); else { ctx.fillStyle = '#222'; ctx.fillRect(x, y, 2 * Z, Z); }
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x, y, 2 * Z, Z);
    }
  }
  drawPair(ctx, g, opts.slot, sx * 2 * Z, sy * Z, Z);
  if (meet) for (const m of meet) {
    const ox = m.col * 2 * Z, oy = m.row * Z;
    drawDiamondFrame(ctx, Z, ox, oy);
    if (opts.names) {
      ctx.font = `600 ${Math.max(9, Math.round(Z / 4))}px "IBM Plex Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const label = SHORT[m.s], w = ctx.measureText(label).width + 6, h = Math.max(12, Math.round(Z / 3)), cx = ox + 2 * Z, cy = oy + Z;
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(cx - w / 2, cy - h / 2, w, h); ctx.fillStyle = '#fff'; ctx.fillText(label, cx, cy + 1);
    }
  }
  // the two shapes' other quadrants, dimmed, with the same boxes as on their shape cards
  if (meet) for (const m of meet) {
    const I = shapeInfos(m.s);
    for (const q of QUADS) {
      const rx = m.col + QPOS[q][0], ry = m.row + QPOS[q][1];
      if (rx === sx && ry === sy) continue;
      const b = quadBox(m.s, q, I, Z);
      Object.assign(b.style, { left: `${rx * 2 * Z}px`, top: `${ry * Z}px`, width: `${2 * Z}px`, height: `${Z}px` });
      stage.append(b);
    }
  }
  const box = el('button', { class: 'qbox', style: `left:${sx * 2 * Z}px;top:${sy * Z}px;width:${2 * Z}px;height:${Z}px`, 'data-g': g, 'aria-label': `junction ${g}`,
    title: `junction ${g} · links ${SIDES.map(x => G.links[x]).join('/')}${meet ? ` · ${meet.map(m => `${SHORT[m.s]} ${QUAD_NAMES[m.q]}`).join(' + ')}` : ''}` });
  box.addEventListener('mouseenter', () => highlightPair(g, box)); box.addEventListener('focus', () => highlightPair(g, box));
  box.addEventListener('mouseleave', () => highlightPair(null)); box.addEventListener('blur', () => highlightPair(null));
  if (opts.links && Z >= 38) for (const x of SIDES) box.append(el('span', { class: 'lk hard', 'data-s': x, style: `background:var(--l${G.links[x]})` }, linkLabel(G.links[x])));
  stage.append(box);
  card.append(stage);
  return card;
}
// A shape quadrant's hover/click box: selects the quadrant, outlines its tile pair wherever else it is drawn, and carries its
// link badges, tags and cross-transition chips. Placed by its data-q on a shape card, or by the caller elsewhere.
// `chained` marks the ends a Diamond Stacks card already draws a stack beyond, which get no chips.
function quadBox(s, q, infos, Z, chained = {}) {
  const info = infos[q];
  const box = el('button', { class: 'qbox' + (sel && sel.s === s && sel.q === q ? ' sel' : ''), 'data-q': q, 'aria-label': `${SHAPES[s].name} ${QUAD_NAMES[q]} shape quadrant`, onclick: () => { sel = { s, q }; render(); } });
  if (info.g >= 0) {
    box.dataset.g = info.g;
    box.addEventListener('mouseenter', () => highlightPair(info.g, box));
    box.addEventListener('focus', () => highlightPair(info.g, box));
    box.addEventListener('mouseleave', () => highlightPair(null)); box.addEventListener('blur', () => highlightPair(null));
  }
  box.title = `${SHORT[s]} ${QUAD_NAMES[q]} shape quadrant${info.g >= 0 && info.kind !== 'outside' ? ` · tile pair ${info.g}` : ''}${info.kind === 'filled' && info.g !== info.own ? ` (Chkdraft's isomLinks row uses ${info.own})` : ''}${stackNotes(info).map(t => ` · ${t}`).join('')} · LinkId ${ISOM.linkIdName(info.row[q].linkId)}${info.kind !== 'filled' ? ` · ${kindText(info)}` : ''}${info.matches.length > 1 ? ` · ${info.matches.length} CV5 groups match` : ''}`;
  if (opts.links && Z >= 38) for (const l of quadLinks(info)) {
    const cls = ['lk', isHard(l.v) ? 'hard' : 'soft', l.kept ? '' : 'nt', l.bad ? 'bad' : '', l.filled ? 'filled' : ''].filter(Boolean).join(' ');
    box.append(el('span', { class: cls, 'data-s': l.side, style: isHard(l.v) && !l.filled ? `background:var(--l${l.v})` : '' }, linkLabel(l.v) + (l.kept ? '' : ' NT')));
  }
  if (opts.tags && info.kind !== 'filled') box.append(el('span', { class: 'qtag' }, kindText(info)));
  if (opts.tags && info.matches.length > 1) box.append(el('span', { class: 'qn' }, `×${info.matches.length}`));
  // a card's upper quadrants have nothing above them and its lower ones nothing below; inside, an end is free only toward a
  // dimmed quadrant
  const partner = infos[info.partner], upper = q === 'nw' || q === 'ne', partnerFree = partner.kind !== 'filled' || partner.g < 0;
  if (info.g >= 0) box.append(...crossChips(info.g, { above: (upper || partnerFree) && !chained.above, below: (!upper || partnerFree) && !chained.below }));
  return box;
}
// Diamond Stacks tab: per column of shape s, the tile pairs stacked above its upper quadrant's tile pair and below its lower
// one's (none without `stacks`, the transition's overhangingStacks(), as on the Diamond tab). A column can stack several ways: first the walk from its
// own tile pairs, then every other overhanging stack that runs through the column's two tile pairs. It has `n` of them and shows the `i`th, which the card's
// ‹ › buttons step through (colChoice, kept per tileset, transition, shape and column).
const colChoice = new Map();
function columnChains(infos, stacks, s) {
  return COLUMNS.map(([qt, qb]) => {
    if (!stacks) return { qt, qb, up: [], down: [], n: 1, i: 0 };
    const gt = infos[qt].g, gb = infos[qb].g, alts = [{ up: stackWalk(gt, 'up'), down: stackWalk(gb, 'down') }];
    if (gt >= 0 && gb >= 0) for (const st of stacks) {
      const at = st.findIndex((g, i) => g === gt && st[i + 1] === gb);
      const alt = { up: st.slice(0, Math.max(at, 0)), down: st.slice(at + 2) };
      if (at >= 0 && !alts.some(a => `${a.up}|${a.down}` === `${alt.up}|${alt.down}`)) alts.push(alt);
    }
    const key = `${curKey}:${trans}:${s}:${qt}`, i = (colChoice.get(key) || 0) % alts.length;
    return { qt, qb, key, n: alts.length, i, ...alts[i] };
  });
}
// A card's stage: the diamond alone, or on the Diamond Stacks tab `pad` map rows of room above and below it for the column chains, with the
// quadrant boxes in a diamond-sized layer (they place themselves by percentages) at the diamond's offset
function cardStage(Z, pad) {
  const rows = pad ? pad.up + 2 + pad.down : 2;
  const stage = el('div', { class: 'stage', style: `width:${4 * Z}px;aspect-ratio:4/${rows}` });
  const c = el('canvas'); c.width = 4 * Z; c.height = rows * Z; stage.append(c);
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const oy = pad ? pad.up * Z : 0;
  const core = pad ? el('div', { style: `position:absolute;left:0;top:${oy}px;width:${4 * Z}px;height:${2 * Z}px` }) : stage;
  if (pad) stage.append(core);
  return { stage, ctx, core, oy };
}
// A stack-line triangle pointing up from y (a tile pair is needed above) or down to y (below)
function stackTriangle(ctx, x, y, up, k) {
  ctx.fillStyle = '#ff9f1a'; ctx.beginPath();
  if (up) { ctx.moveTo(x - k, y + k + 1); ctx.lineTo(x + k, y + k + 1); ctx.lineTo(x, y + 1); }
  else { ctx.moveTo(x - k, y - k - 1); ctx.lineTo(x + k, y - k - 1); ctx.lineTo(x, y - 1); }
  ctx.closePath(); ctx.fill();
}
// ext (Diamond Stacks tab only): { pad, chains: columnChains(infos), used: pairUses() }
function shapeCard(s, Z, [col, row], ext) {
  const tr = T.transitions[trans], v = tr.start + s;
  const card = el('section', { class: 'card', style: `grid-column:${col} / span 2;grid-row:${row}` });
  const ttl = el('div', { class: 'ttl', tabindex: 0, html: `<b>${s}.) ${SHORT[s]}</b><span class="mono note">${Z >= 60 ? 'ISOM ' : ''}${v} · 0x${v.toString(16).toUpperCase()}</span>` });
  ttl.addEventListener('mouseenter', e => showPreview(s, e.currentTarget));
  ttl.addEventListener('focus', e => showPreview(s, e.currentTarget));
  ttl.addEventListener('mouseleave', hidePreview); ttl.addEventListener('blur', hidePreview);
  card.append(ttl);
  const { stage, ctx, core, oy } = cardStage(Z, ext && ext.pad);
  const infos = shapeInfos(s);
  for (const q of QUADS) {
    const info = infos[q], [cx, cy] = QPOS[q], x = cx * 2 * Z, y = oy + cy * Z;
    if (info.g >= 0) drawPair(ctx, info.g, opts.slot, x, y, Z);
    else { ctx.fillStyle = '#222'; ctx.fillRect(x, y, 2 * Z, Z); }
    if (info.kind !== 'filled') {
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x, y, 2 * Z, Z);
    }
  }
  // the column chains, directly above and below their column
  const chains = ext ? ext.chains : columnChains(infos, false);
  for (const { qt, up, down } of chains) {
    const x = QPOS[qt][0] * 2 * Z;
    up.forEach((g, i) => drawStackPair(ctx, g, x, oy - (up.length - i) * Z, Z, false));
    down.forEach((g, i) => drawStackPair(ctx, g, x, oy + (2 + i) * Z, Z, false));
  }
  // a faint frame around the shape's own four tile pairs, so they stand out from the stacked tile pairs around them
  if (chains.some(c => c.up.length || c.down.length)) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.strokeRect(.5, oy + .5, 4 * Z - 1, 2 * Z - 1); }
  drawDiamondFrame(ctx, Z, 0, oy);
  const k = Math.max(4, Z / 8);
  if (opts.stacks) for (const { qt, qb, up, down } of chains) {
    const x = QPOS[qt][0] * 2 * Z + Z / 2, st = stackOf(infos[qt].g), sb = stackOf(infos[qb].g);
    const join = y => { ctx.fillStyle = '#3fd07a'; ctx.fillRect(x - 1.5, y - k, 3, 2 * k); };
    // green at every join of a chain, amber where a stack connector is still left open at its end
    for (let i = 0; i < up.length; i++) join(oy - i * Z);
    for (let i = 0; i < down.length; i++) join(oy + (2 + i) * Z);
    const topG = up.length ? up[0] : infos[qt].g, botG = down.length ? down[down.length - 1] : infos[qb].g;
    if (stackOf(topG).top) stackTriangle(ctx, x, oy - up.length * Z, true, k);
    if (stackOf(botG).bottom) stackTriangle(ctx, x, oy + (2 + down.length) * Z, false, k);
    if (st.bottom || sb.top) { ctx.fillStyle = infos[qt].joinOk ? '#3fd07a' : '#ff4a3d'; ctx.fillRect(x - 1.5, oy + Z - k, 3, 2 * k); }
  }
  for (const q of QUADS) {
    const ch = chains.find(c => c.qt === q || c.qb === q);
    core.append(quadBox(s, q, infos, Z, { above: ch.qt === q && ch.up.length > 0, below: ch.qb === q && ch.down.length > 0 }));
  }
  if (ext) for (const { qt, up, down } of chains) {
    const x = QPOS[qt][0] * 2 * Z;
    up.forEach((g, i) => stage.append(stackPairBox(g, ext.used, x, oy - (up.length - i) * Z, Z)));
    down.forEach((g, i) => stage.append(stackPairBox(g, ext.used, x, oy + (2 + i) * Z, Z)));
  }
  card.append(stage);
  // under each column that can stack more than one way, buttons to step through its stacks
  if (ext && chains.some(c => c.n > 1)) card.append(el('div', { class: 'cyc', style: `width:${4 * Z}px` }, ...chains.map(c => {
    if (c.n < 2) return el('span');
    const step = (d, label) => el('button', { title: `${d < 0 ? 'Previous' : 'Next'} stack for the ${c.qt === 'nw' ? 'left' : 'right'} column`, 'aria-label': `${d < 0 ? 'Previous' : 'Next'} ${c.qt === 'nw' ? 'left' : 'right'} column stack`,
      onclick: () => { colChoice.set(c.key, (c.i + d + c.n) % c.n); render(); } }, label);
    return el('span', {}, step(-1, '‹'), `${c.i + 1}/${c.n}`, step(1, '›'));
  })));
  return card;
}

// Outline the tile pair wherever it is drawn, and its line in the Tile pairs list; with none, fall back to the one pinned from the list
let pinPair = null;
function highlightPair(g, except) {
  for (const b of document.querySelectorAll('.qbox.same')) b.classList.remove('same');
  for (const r of document.querySelectorAll('.pair-row.hov')) r.classList.remove('hov');
  g = g ?? pinPair;
  if (g == null) return;
  for (const b of document.querySelectorAll(`.qbox[data-g="${g}"]`)) if (b !== except) b.classList.add('same');
  const row = document.querySelector(`.pair-row[data-g="${g}"]`); if (row) row.classList.add('hov');
}

// ---- the tile pair list: every tile pair of the transition and the brush, as in the Brush Sample Painter, ticked when this tab draws it ----
function renderPairList() {
  const box = $('pair-list'); box.innerHTML = '';
  if (trans == null) { $('pair-count').textContent = ''; return; }
  const tr = T.transitions[trans], fills = {};
  for (let s = 0; s < 14; s++) for (const q of QUADS) { const g = T.rowInfo[tr.start + s].quadGroups[q]; if (g >= 0) (fills[g] = fills[g] || []).push({ s, q }); }
  const list = [];
  for (let g = 2; g < T.groups.length; g += 2) {
    const G = T.groups[g], st = G.stack, stack = st.top || st.bottom ? ` · stack connectors ${st.top}/${st.bottom}` : '';
    if (G.type === brush) list.push({ g, section: 'brush', label: `${typeName(brush)} brush`, order: -1 });
    else if (G.type === trans) {
      const r = fills[g];
      if (r) list.push({ g, section: 'shape', label: r.map(({ s, q }) => `${SHORT[s]} ${QUAD_NAMES[q]}`).join(', ') + stack, order: r[0].s * 4 + QUADS.indexOf(r[0].q) });
      else list.push({ g, section: 'stack', label: `${SIDES.filter(x => isHard(G.links[x])).length === 4 ? 'Junction' : 'Stack pair'}${stack}`, order: 100 + g });
    }
  }
  list.sort((a, b) => a.order - b.order || a.g - b.g);
  // where this tab draws each tile pair: the titles of its brush samples and stack sections, or just "drawn" elsewhere
  const where = new Map();
  for (const b of $('cards').querySelectorAll('.qbox[data-g]')) {
    const g = +b.dataset.g, h = b.closest('.viewbox') && b.closest('.viewbox').querySelector('h3');
    if (!where.has(g)) where.set(g, new Set());
    if (h) where.get(g).add(h.textContent);
  }
  const shown = list.filter(p => where.has(p.g)).length, onlyUndrawn = $('optUndrawn').checked;
  $('pair-count').textContent = `${shown} / ${list.length} drawn on this tab`;
  const heads = { brush: 'Brush tile pair', shape: 'Shape pairs (the shape quadrants whose isomLinks rows use them)', stack: 'Other tile pairs (stack pairs and junctions, in no isomLinks row)' };
  let section = null;
  for (const p of list) {
    const on = where.has(p.g);
    if (onlyUndrawn && on) continue;
    if (p.section !== section) { section = p.section; box.append(el('h4', {}, heads[section])); }
    const tags = on ? [...where.get(p.g)].join(' · ') : '';
    const row = el('div', { class: 'pair-row' + (on ? ' on' : ' off') + (pinPair === p.g ? ' pin' : ''), 'data-g': p.g,
      title: on ? 'Drawn on this tab. Hover to outline it; click to keep it outlined and scroll to it.' : 'Not drawn on this tab.' },
      el('span', { class: 'dot' }, on ? '✓' : '·'), pairCanvas(p.g, opts.slot, 20, ''), el('span', { class: 'gnum' }, `${p.g}`),
      el('span', { class: 'lbl' }, p.label, tags ? el('span', { class: 'where' }, tags) : null));
    row.addEventListener('mouseenter', () => highlightPair(p.g));
    row.addEventListener('mouseleave', () => highlightPair(null));
    row.addEventListener('click', () => {
      pinPair = pinPair === p.g ? null : p.g;
      for (const r of document.querySelectorAll('.pair-row.pin')) r.classList.remove('pin');
      if (pinPair != null) { row.classList.add('pin'); const b = $('cards').querySelector(`.qbox[data-g="${p.g}"]`); if (b) b.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); }
      highlightPair(null);
    });
    box.append(row);
  }
  if (!box.childElementCount) box.append(el('p', { class: 'note' }, 'This tab draws every tile pair.'));
  highlightPair(null);
}
// The shape painted onto the outer brush, shown as a tooltip by the card title so it doesn't take room in the diamond
function showPreview(s, anchor) {
  const tip = $('tip'), tr = T.transitions[trans];
  tip.innerHTML = ''; tip.append(el('div', { class: 'note' }, `${SHAPES[s].name} painted onto ${typeName(tr.outer)}`), contextCanvas(tr.start + s, tr.outer));
  tip.hidden = false;
  const r = anchor.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  const x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
  const y = r.top - h - 6 >= 8 ? r.top - h - 6 : r.bottom + 6;
  tip.style.left = `${x}px`; tip.style.top = `${y}px`;
}
function hidePreview() { $('tip').hidden = true; }

// The brush card's quadrants: every one is the brush's tile pair, in a different slot
function renderBrushDetail(d) {
  const g = T.byType[brush][0], G = T.groups[g], tr = T.transitions[trans];
  d.innerHTML = `<h3>${esc(typeName(brush))} · ${QUAD_NAMES[sel.q]} quadrant</h3><p class="note">The ${esc(typeName(brush))} brush diamond, ISOM value ${T.types[brush].isomValue}: the ${brush === tr.inner ? 'inner' : 'outer'} brush of this transition. Every quadrant is its tile pair, CV5 group <b class="mono">${g}</b>; the card shows a different slot in each.</p>`;
  d.append(el('h3', {}, 'Tile pair'), pairCanvas(g, opts.slot, 64, 'big'));
  d.append(el('div', { html: `<table><thead><tr><th>Link side</th><th>Link</th></tr></thead><tbody>${SIDES.map(side => `<tr><td>${side}</td><td>${isHard(G.links[side]) ? swatch(G.links[side]) : `<span class="mono">${G.links[side]}</span> soft`}</td></tr>`).join('')}</tbody></table>
    <p class="note">LinkId ${T.types[brush].linkId}. Stack connectors: top <span class="mono">${G.stack.top}</span>, bottom <span class="mono">${G.stack.bottom}</span>.</p>` }));
  const slots = el('div', { class: 'slots' });
  for (let k = 0; k < 16; k++) if (G.mega[k] >= 0 || T.groups[g + 1].mega[k] >= 0) slots.append(el('figure', {}, pairCanvas(g, k, 24, 'thumb'), el('figcaption', {}, `slot ${k}`)));
  d.append(el('h3', {}, 'Slots'), slots);
}
function renderDetail() {
  const d = $('detail');
  if (!sel || trans == null) {
    d.innerHTML = `<h3>Shape quadrant details</h3><p class="note">Click a shape quadrant to see its tile pair, its CV5 group's links against the shape template, its stack connectors and every CV5 group that matches it.</p>`;
    return;
  }
  if (sel.brush) return renderBrushDetail(d);
  const info = shapeInfos(sel.s)[sel.q], kept = QLINKS[sel.q];
  d.innerHTML = '';
  d.append(el('div', { html: `<h3>${SHORT[sel.s]} ${QUAD_NAMES[sel.q]} shape quadrant</h3><p class="note">${esc(SHAPES[sel.s].name)}, ISOM value ${info.v}. ${
    info.kind === 'filled' ? `A filled quadrant: the tile pair of CV5 group <b class="mono">${info.g}</b>.${info.g !== info.own ? ` Chkdraft's isomLinks row uses CV5 group <b class="mono">${info.own}</b>; the stored links are the same, only the stack connectors differ.` : ''}`
    : info.kind === 'outside' ? `An outside quadrant: no CV5 group is matched here. Chkdraft fills the isomLinks row's links from the neighbouring quadrants and gives it LinkId ${esc(ISOM.linkIdName(info.row[sel.q].linkId))}${info.solid != null ? `, which is ${esc(typeName(info.solid))}'s; its tile pair is shown` : ''}.`
    : info.kind === 'borrowed' ? `A borrowed quadrant: no CV5 group of this transition matches it, so Chkdraft borrows the links of the ${esc(SHAPES[info.from[0]].name)} ${QUAD_NAMES[info.from[1]]} shape quadrant (CV5 group <b class="mono">${info.g}</b>, shown).`
    : 'An unfilled quadrant: no CV5 group matches it.'}</p>` }));
  const tr = T.transitions[trans];
  d.append(el('div', { class: 'note' }, 'Painted onto ' + typeName(tr.outer) + ':'), contextCanvas(info.v, tr.outer));
  if (info.g >= 0) {
    d.append(el('h3', {}, 'Tile pair'), pairCanvas(info.g, opts.slot, 64, 'big'));
    const G = T.groups[info.g];
    let h = '<table><thead><tr><th>Link side</th><th>Shape template</th><th>Link</th><th>In isomLinks row</th></tr></thead><tbody>';
    for (const side of SIDES) {
      const want = info.tmpl[side], v = G.links[side];
      h += `<tr><td>${side}</td><td>${info.tmpl.outside ? '—' : want ? swatch(want) : 'soft'}</td><td>${isHard(v) ? swatch(v) : `<span class="mono">${v}</span> soft`}</td><td>${kept.includes(side) ? `<span class="mono">${info.row[sel.q][side]}</span>` : 'NT'}</td></tr>`;
    }
    h += `</tbody></table><p class="note">Stack connectors: top <span class="mono">${G.stack.top}</span>, bottom <span class="mono">${G.stack.bottom}</span>${info.tmpl.stackTop ? '. This shape quadrant only takes CV5 groups with nothing stacked above (stack top 0).' : '.'} LinkId <span class="mono">${esc(ISOM.linkIdName(info.row[sel.q].linkId))}</span>.</p>`;
    const notes = stackNotes(info);
    if (notes.length) h += `<p class="note"><b>Stacking.</b> ${notes.map(esc).join('; ')}.</p>`;
    d.append(el('div', { html: h }));
    for (const e of crossOf.get(info.g) || []) {
      const row = el('div', { class: 'xrow' }, pairCanvas(e.g, opts.slot, 24, 'thumb'),
        el('span', { class: 'note' }, `${e.dir === 'above' ? 'Under' : 'On top of'} tile pair ${e.g} of ${typeName(T.groups[e.g].type)} (face link ${e.link})`),
        el('button', { onclick: () => jumpToPair([e.g, ...(crossOf.get(info.g) || []).filter(x => x.dir === e.dir).map(x => x.g)]) }, `Open ${crossBrushName(e.g)}`));
      d.append(row);
    }
    const slots = el('div', { class: 'slots' });
    for (let k = 0; k < 16; k++) if (G.mega[k] >= 0 || T.groups[info.g + 1].mega[k] >= 0) slots.append(el('figure', {}, pairCanvas(info.g, k, 24, 'thumb'), el('figcaption', {}, `slot ${k}`)));
    d.append(el('h3', {}, 'Slots'), slots);
  }
  if (!info.tmpl.outside) {
    d.append(el('h3', {}, `Matching CV5 groups (${info.matches.length})`));
    if (!info.matches.length) d.append(el('p', { class: 'note' }, 'None.'));
    else {
      const row = el('div', { class: 'slots' });
      for (const g of info.matches) row.append(el('figure', {}, pairCanvas(g, opts.slot, 24, 'thumb' + (g === info.g ? ' win' : '')), el('figcaption', {}, `${g}${g === info.own ? ' row' : ''}${g === info.g ? ' shown' : ''}`)));
      d.append(row);
      if (info.matches.length > 1) d.append(el('p', { class: 'note' }, `Chkdraft keeps the last match in CV5 order for the isomLinks row (“row”); the outlined one is drawn here, chosen so it stacks with the other quadrant's tile pair in its column${opts.stacked ? '' : ' and, where possible, needs nothing above or below the shape'}. The others still paint through the link key when their four links come up.`));
    }
  }
}
const swatch = v => `<span class="sw" style="background:var(--l${v})">${v} ${LINK_INFO[v] ? LINK_INFO[v][0] : ''}</span>`;

// ---- legend: where each hard link sits on a diamond ----
function renderLegend() {
  const box = $('legend');
  const dia = 'M4 36 L64 6 L124 36 L64 66 Z';
  const shade = {
    52: `<line x1="4" y1="36" x2="64" y2="6" stroke-width="16" stroke="var(--l52)" clip-path="url(#dc)"/>`,
    50: `<line x1="64" y1="6" x2="124" y2="36" stroke-width="16" stroke="var(--l50)" clip-path="url(#dc)"/>`,
    51: `<line x1="124" y1="36" x2="64" y2="66" stroke-width="16" stroke="var(--l51)" clip-path="url(#dc)"/>`,
    49: `<line x1="64" y1="66" x2="4" y2="36" stroke-width="16" stroke="var(--l49)" clip-path="url(#dc)"/>`,
    54: `<rect x="20" y="30" width="30" height="12" fill="var(--l54)"/>`,
    53: `<rect x="78" y="30" width="30" height="12" fill="var(--l53)"/>`,
    55: `<path d="M52 16 H64 V56 H52 V42 H24 V30 H52 Z" fill="var(--l55)"/>`,
    56: `<path d="M64 16 H76 V30 H104 V42 H76 V56 H64 Z" fill="var(--l56)"/>`,
  };
  box.innerHTML = `<svg width="0" height="0" style="position:absolute"><clipPath id="dc"><path d="${dia}"/></clipPath></svg>` + [52, 50, 49, 51, 54, 53, 55, 56].map(v =>
    `<figure><svg viewBox="0 0 128 72" role="img" aria-label="${v} ${LINK_INFO[v][0]}">${shade[v]}<path class="dg" d="${dia}"/><path class="dg" d="M4 36 H124 M64 6 V66" stroke-dasharray="3 3"/></svg>
    <figcaption>${swatch(v)} ${LINK_INFO[v][1]}</figcaption></figure>`).join('');
}

// ---- undrawn pairs: the tile pairs ISOM can place that the current tab draws in no transition, with a small painting for each ----
// Every tile pair the current tab draws for some transition of the tileset, from either of its brushes, with Overhanging stacks
// off and on: each view is built off the page, as render() builds it, and its tile pair boxes collected like the Tile pairs list
// does. Cached per tileset, tab and Diamond Stacks column choices (the ‹ › buttons).
const tabDrawnCache = new Map();
function tabDrawn() {
  const key = `${curKey}:${opts.view}:${[...colChoice].join()}`;
  if (tabDrawnCache.has(key)) return tabDrawnCache.get(key);
  const keep = { trans, brush, sel, stacked: opts.stacked }, drawn = new Set();
  sel = null;
  for (const tr of Object.values(T.transitions)) for (const b of [tr.inner, tr.outer]) for (const mode of [false, true]) {
    trans = tr.index; brush = b; opts.stacked = mode;
    for (const box of buildView(24).querySelectorAll('.qbox[data-g]')) drawn.add(+box.dataset.g);
  }
  ({ trans, brush, sel } = keep); opts.stacked = keep.stacked;
  tabDrawnCache.set(key, drawn);
  return drawn;
}
const TAB_NAMES = { diamond: 'Diamond tab', dstacks: 'Diamond Stacks tab', sets: 'Pattern tab' };
const UNDRAWN_GROUPS = [
  ['stack', 'Stack pairs under another transition', 'The lower stack rows of a stack whose upper stack rows are another transition\'s face rows, such as a shore under a cliff. They need a third brush above them.'],
  ['meet', 'Stack ends where two shapes meet', 'The bottom stack row of a stack inside one transition (stack connectors 1/0). Chkdraft only places it where two of the transition\'s shapes meet in a particular way.'],
  ['solid', 'Brush tile pairs', 'A brush\'s own tile pair only appears where both quadrants in its rect are that brush, away from any shape.'],
  ['other', 'Other undrawn tile pairs', 'Undrawn tile pairs that fit none of the groups above.'],
];
// The tile pairs of the tileset the current tab draws in no transition, by group: { stack: [g, ...], meet, solid, other }
function undrawnPairs() {
  const drawn = tabDrawn(), out = Object.fromEntries(UNDRAWN_GROUPS.map(([k]) => [k, []]));
  for (let g = 2; g < T.groups.length; g += 2) {
    const G = T.groups[g], isTrans = !!T.transitions[G.type];
    if (drawn.has(g) || !(isTrans || T.brushes.some(b => b.index === G.type))) continue;
    if (!isTrans) out.solid.push(g);
    else if ((crossOf.get(g) || []).some(e => e.dir === 'above')) out.stack.push(g);
    else if (G.stack.top && !G.stack.bottom) out.meet.push(g);
    else out.other.push(g);
  }
  return out;
}
// A small painting that makes Chkdraft place tile pair g: a random search of one to six brush diamonds around one diamond on a
// 24×16 map, trimmed to the placements the tile pair needs. { g, base, steps: [[x, y, brush], ...] }, or { g, base, fail }.
const UW = 24, UH = 16, UCX = 6, UCY = 8, UTRIES = 20000;
const paintings = new Map(); // `${tileset}:${g}` -> the search result
function findPainting(g) {
  const key = `${curKey}:${g}`;
  if (paintings.has(key)) return paintings.get(key);
  const trs = Object.values(T.transitions), tr = T.transitions[T.groups[g].type];
  // the base brush to paint on and the brushes to paint with: a brush tile pair paints its brush onto a neighbour; a transition
  // tile pair paints the transition's brushes and those of the transitions it stacks with
  let base, brushes;
  if (!tr) { const t = trs.find(x => x.inner === T.groups[g].type || x.outer === T.groups[g].type); base = t.inner === T.groups[g].type ? t.outer : t.inner; brushes = [T.groups[g].type]; }
  else {
    const set = new Set([tr.outer, tr.inner]), partners = new Set((crossOf.get(g) || []).map(e => e.g));
    for (const q of trs.flatMap(x => x.groups)) if (partners.has(q)) { const o = T.transitions[T.groups[q].type]; set.add(o.outer); set.add(o.inner); }
    base = tr.outer; brushes = [...set];
  }
  const paint = steps => { const m = new ISOM.IsomMap(T, UW, UH, base, 3); for (const [x, y, b] of steps) m.place(x, y, b); return m; };
  const has = m => { for (let y = 0; y < UH; y++) for (let x = 0; x < UW; x += 2) if ((m.tiles[y * UW + x] >> 4) === g) return true; return false; };
  let s = (g * 7919 + 1) >>> 0;
  const rng = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  let res = { g, base, fail: true };
  for (let t = 0; t < UTRIES; t++) {
    const n = 1 + Math.floor(rng() * 6), steps = [];
    for (let i = 0; i < n; i++) { let x = UCX - 3 + Math.floor(rng() * 7); const y = UCY - 3 + Math.floor(rng() * 7); if ((x + y) % 2) x++; steps.push([x, y, brushes[Math.floor(rng() * brushes.length)]]); }
    if (!has(paint(steps))) continue;
    let cur = steps; // drop the placements that aren't needed
    for (let i = cur.length - 1; i >= 0; i--) { const s2 = cur.filter((_, j) => j !== i); if (s2.length && has(paint(s2))) cur = s2; }
    res = { g, base, steps: cur };
    break;
  }
  paintings.set(key, res);
  return res;
}
// The painting cropped around the tile pair (amber box), with the diamond grid and the painted brush diamonds outlined
function paintingCanvas(ex) {
  const CW = 12, CH = 7, S = 24; // crop size in map tiles, pixels per map tile
  const m = new ISOM.IsomMap(T, UW, UH, ex.base, 3);
  for (const [x, y, b] of ex.steps) m.place(x, y, b);
  let at = null;
  for (let y = 0; y < UH && !at; y++) for (let x = 0; x < UW; x += 2) if ((m.tiles[y * UW + x] >> 4) === ex.g) { at = [x / 2, y]; break; }
  const c = el('canvas'); c.width = CW * S; c.height = CH * S;
  if (!at) return c;
  let c0 = Math.max(0, Math.min(UW - CW, 2 * at[0] + 1 - CW / 2)); c0 -= c0 % 2;
  const r0 = Math.max(0, Math.min(UH - CH, at[1] - 3));
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) drawTile(ctx, m.tiles[(r0 + y) * UW + c0 + x], x * S, y * S, S);
  // diamond (dx, dy), dx + dy even, is centred on the top-left point of map tile column 2dx and map row dy
  const path = (px, py) => { ctx.beginPath(); ctx.moveTo(px - 2 * S, py); ctx.lineTo(px, py - S); ctx.lineTo(px + 2 * S, py); ctx.lineTo(px, py + S); ctx.closePath(); };
  ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1;
  for (let dy = r0 - 1; dy <= r0 + CH + 1; dy++) for (let dx = c0 / 2 - 1; dx <= (c0 + CW) / 2 + 1; dx++) if ((dx + dy) % 2 === 0) { path((2 * dx - c0) * S, (dy - r0) * S); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
  for (const [dx, dy] of ex.steps) { path((2 * dx - c0) * S, (dy - r0) * S); ctx.stroke(); }
  const hx = (2 * at[0] - c0) * S, hy = (at[1] - r0) * S;
  ctx.fillStyle = 'rgba(255,178,26,.2)'; ctx.fillRect(hx, hy, 2 * S, S);
  ctx.strokeStyle = '#ffb21a'; ctx.lineWidth = 3; ctx.strokeRect(hx + 1.5, hy + 1.5, 2 * S - 3, S - 3);
  return c;
}
// Fill the dialog with the current tileset's undrawn pairs; the paintings are searched one at a time and fill in as they're found
let undrawnRun = 0;
async function openUndrawn() {
  const dlg = $('undrawnDlg'), box = $('undrawnGroups'), run = ++undrawnRun, groups = undrawnPairs();
  box.innerHTML = '';
  const total = Object.values(groups).flat().length;
  $('undrawnCount').textContent = `${total} tile pairs of ${TILESETS[curKey].label} that the ${TAB_NAMES[opts.view]} draws in no transition`;
  const todo = [];
  for (const [key, title, about] of UNDRAWN_GROUPS) {
    const list = groups[key];
    if (key === 'other' && !list.length) continue;
    const grid = el('div', { class: 'ugrid' });
    for (const g of list) {
      const G = T.groups[g], tr = T.transitions[G.type];
      const name = tr ? el('button', { class: 'ulink', title: `Open this transition's ${key === 'solid' ? 'Diamond' : 'Diamond Stacks'} tab` }, typeName(G.type)) : el('span', {}, typeName(G.type));
      if (tr) name.onclick = () => { dlg.close(); setView(key === 'solid' ? 'diamond' : 'dstacks'); selectBrush(tr.inner, tr.index); };
      const slot = el('div', { class: 'uslot note' }, 'Searching for a painting…'), painted = el('div', { class: 'meta' });
      grid.append(el('div', { class: 'ex' }, slot,
        el('div', { class: 'name' }, `Tile pair ${g} · `, name),
        el('div', { class: 'meta mono' }, `links ${SIDES.map(s => G.links[s]).join(', ')} · stack connectors ${G.stack.top}/${G.stack.bottom}`), painted));
      todo.push({ g, slot, painted });
    }
    box.append(el('section', { class: 'ugroup' }, el('header', {}, el('h3', {}, `${title} (${list.length})`), el('p', { class: 'note' }, about)),
      list.length ? grid : el('p', { class: 'note' }, 'None in this tileset.')));
  }
  if (!dlg.open) dlg.showModal();
  for (const { g, slot, painted } of todo) {
    await new Promise(r => setTimeout(r));
    if (run !== undrawnRun || !dlg.open) return;
    const ex = findPainting(g);
    if (ex.fail) { slot.textContent = 'No painting found.'; continue; }
    slot.replaceWith(paintingCanvas(ex));
    painted.textContent = `painted: ${typeName(ex.base)} + ${ex.steps.map(s => typeName(s[2])).join(', ')}`;
  }
}

// ---- wiring ----
for (const k of TS_ORDER) if (TILESETS[k]) $('ts').append(el('option', { value: k }, TILESETS[k].label));
for (let k = 0; k < 16; k++) $('optSlot').append(el('option', { value: k }, `slot ${k}`));
$('ts').onchange = e => loadTileset(e.target.value, () => selectBrush(T.brushes.some(x => x.index === TILESETS[curKey].default) ? TILESETS[curKey].default : T.brushes[0].index));
$('brush').onchange = e => selectBrush(+e.target.value);
$('trans').onchange = e => selectTrans(+e.target.value);
$('optLinks').onchange = e => { opts.links = e.target.checked; render(); };
$('optRects').onchange = e => { opts.rects = e.target.checked; render(); };
$('optDiamonds').onchange = e => { opts.diamonds = e.target.checked; render(); };
$('optNames').onchange = e => { opts.names = e.target.checked; render(); };
$('optStacks').onchange = e => { opts.stacks = e.target.checked; render(); };
$('optTags').onchange = e => { opts.tags = e.target.checked; render(); };
$('optJumps').onchange = e => { opts.jumps = e.target.checked; render(); };
for (const b of document.querySelectorAll('#views [data-view]')) b.onclick = () => setView(b.dataset.view);
$('head').addEventListener('click', e => { const b = e.target.closest('[data-jump]'); if (b) jumpToPair(b.dataset.jump.split(',').map(Number)); });
$('optUndrawn').onchange = renderPairList;
$('undrawnBtn').onclick = openUndrawn;
$('undrawnClose').onclick = () => $('undrawnDlg').close();
$('undrawnDlg').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); }); // backdrop
$('optStacked').onchange = e => { opts.stacked = e.target.checked; render(); };
$('optJunctions').onchange = e => { opts.junctions = e.target.checked; render(); };
$('optSlot').onchange = e => { opts.slot = +e.target.value; render(); };
$('optZoom').onchange = e => { opts.zoom = e.target.value === 'fit' ? 'fit' : +e.target.value; render(); };
let resizeTimer = null, lastW = 0;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { const w = $('cards').clientWidth; if (opts.zoom === 'fit' && T && w !== lastW) { lastW = w; render(); } }, 120); });
renderLegend();

// Start from the hash (#tileset/brush/transition/tab), else Badlands Dirt and its cliff transition.
// Tab tokens: diamond (Diamond tab), dstacks (Diamond Stacks tab), sets (Pattern tab; the old token stacks also opens it).
(() => {
  const [k, b, t, view] = decodeURIComponent(location.hash.slice(1)).split('/');
  if (view === 'sets' || view === 'stacks') setView('sets');
  else if (view === 'dstacks') setView('dstacks');
  const key = TILESETS[k] ? k : 'badlands';
  loadTileset(key, () => {
    const want = T.brushes.some(x => x.index === +b) ? +b : T.brushes.some(x => x.index === TILESETS[key].default) ? TILESETS[key].default : T.brushes[0].index;
    selectBrush(want, t ? +t : (key === 'badlands' && !k ? 34 : null));
  });
})();

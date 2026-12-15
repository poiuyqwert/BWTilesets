// Tests whether CV5 stack connectors explain which transition pairs Chkdraft's hardcoded adjacency map (`terrainTypeMap`)
// leaves out.
//
// For every transition pair (two transitions that share a brush X), it builds an adjacency map from CV5 links alone
// (which lets every transition pair touch), paints the two transitions' other brushes as blobs near each other on a map
// filled with X in a series of small test maps, and keeps the test maps where the two transitions end up touching. In
// each, it counts stack breaks: map tiles whose stack bottom has no matching stack top below (or the reverse), holes (no
// matching CV5 group), and map tiles that show a null tile from a CV5 group with real megatiles. It also records stacks
// that cross between the two transitions: a map tile of one transition whose stack bottom continues into a map tile of
// the other transition with the matching stack top. Where a cliff transition meets a transition with under-cliff tile
// pairs, the stack crosses one way (the cliff's foot rows continue into them); when it crosses both ways, each
// transition's face rows continue into the other's.
// The rule predicts the transition pair is excluded when touching breaks the stacks in any test map, or when stacks
// cross between the two transitions in both directions. The result is compared with the hardcoded adjacency map.
//
// Usage: node stack_rule.js   (prints the per-tileset scores)
const { I, ctx } = require('./ctx.js');

const W = 32, H = 24;
// Blob centres (diamond coordinates) for the two brushes: vertical, horizontal and a wider vertical gap, each both ways.
const PLACEMENTS = [[[8, 10], [8, 14]], [[8, 14], [8, 10]], [[6, 12], [10, 12]], [[10, 12], [6, 12]], [[8, 9], [8, 15]], [[8, 15], [8, 9]]];
const BRUSH_SIZES = [1, 2, 3];
// Random seeds for the slot choice, so null tiles that only some slots reach are found.
const SEEDS = [1, 2, 3];

const pairKey = (a, b) => a < b ? a + '-' + b : b + '-' + a;

function parseAdjacency(compressed) {
  const pairs = new Set();
  for (let i = 0; compressed[i] !== 0; i++) { const t = compressed[i++]; for (; compressed[i] !== 0; i++) pairs.add(pairKey(t, compressed[i])); }
  return pairs;
}

// An adjacency map from CV5 links only: a brush neighbours every transition that uses it; a transition neighbours its two
// brushes and every transition that shares a brush with it.
function cv5Adjacency(T) {
  const tr = Object.values(T.transitions), br = T.types.filter((t, i) => i >= 1 && i <= T.N / 2 && t.isomValue).map(t => t.index);
  const out = [];
  for (const b of br) { const l = tr.filter(t => t.outer === b || t.inner === b).map(t => t.index); if (l.length) out.push(b, ...l, 0); }
  for (const t of tr) { const s = [t.outer, t.inner]; out.push(t.index, ...s, ...tr.filter(o => o !== t && (s.includes(o.outer) || s.includes(o.inner))).map(o => o.index), 0); }
  out.push(0);
  return out;
}

function paint(m, x, y, size, type) {
  for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) {
    const xx = x + dx - dy, yy = y + dx + dy;
    if (m.inBounds(xx, yy) && (xx + yy) % 2 === 0) m.place(xx, yy, type);
  }
}

// A map tile that shows the null tile (megatile 0) from a CV5 group that has real megatiles. It happens when a stack
// reuses one slot number from top to bottom and a CV5 group in the stack has fewer filled slots than that.
// Groups whose slots are all null tiles (Space Platform's Space brush) draw it on purpose.
function isNullTile(group, slot) {
  return group.mega[slot] === -1 && group.mega.some(a => a !== -1);
}

function stackBreaks(m, groups) {
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const tile = m.tiles[y * W + x];
    if ((tile >> 4) === 0 || isNullTile(groups[tile >> 4], tile & 15)) { n++; continue; }
    if (y === 0) continue;
    const above = groups[m.tiles[(y - 1) * W + x] >> 4].stack, below = groups[tile >> 4].stack;
    if ((above.bottom && below.top !== above.bottom) || (below.top && above.bottom !== below.top)) n++;
  }
  return n;
}

// Counts intact stacks that cross from transition `from` into transition `to`.
function crossStacks(m, groups, from, to) {
  let n = 0;
  for (let y = 0; y + 1 < H; y++) for (let x = 0; x < W; x++) {
    const above = groups[m.tiles[y * W + x] >> 4], below = groups[m.tiles[(y + 1) * W + x] >> 4];
    if (above.type === from && below.type === to && above.stack.bottom && above.stack.bottom === below.stack.top) n++;
  }
  return n;
}

function touching(m, T, t1, t2) {
  const typeAt = (x, y) => T.rows[m.central(x, y)] ? T.rows[m.central(x, y)].tt : 0;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if ((x + y) % 2 || typeAt(x, y) !== t1) continue;
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (m.inBounds(x + dx, y + dy) && typeAt(x + dx, y + dy) === t2) return true;
  }
  return false;
}

for (const ts of Object.values(ctx.TILESETS)) {
  const tb = ctx.TABLES[ts.table];
  const hardcoded = tb.adjacency || ctx.TABLES[tb.adjFrom].adjacency;
  const TH = I.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), hardcoded);
  const T = I.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), cv5Adjacency(TH));
  const allowed = parseAdjacency(hardcoded);
  const transitions = Object.values(T.transitions).sort((a, b) => a.index - b.index);
  const pairs = [];
  for (const a of transitions) for (const b of transitions) {
    const shared = [a.outer, a.inner].filter(v => v === b.outer || v === b.inner);
    if (a.index >= b.index || !shared.length) continue;
    const X = shared[0], A = a.outer === X ? a.inner : a.outer, B = b.outer === X ? b.inner : b.outer;
    let brokenMaps = 0, crossAB = 0, crossBA = 0;
    for (const seed of SEEDS) for (const [pa, pb] of PLACEMENTS) for (const e of BRUSH_SIZES) for (const order of [0, 1]) {
      const strokes = order ? [[...pb, e, B], [...pa, e, A]] : [[...pa, e, A], [...pb, e, B]];
      const m = new I.IsomMap(T, W, H, X, seed);
      for (const s of strokes) paint(m, ...s);
      if (!touching(m, T, a.index, b.index)) continue;
      if (stackBreaks(m, T.groups)) brokenMaps++;
      crossAB += crossStacks(m, T.groups, a.index, b.index);
      crossBA += crossStacks(m, T.groups, b.index, a.index);
    }
    pairs.push({ a: a.index, b: b.index, allowed: allowed.has(pairKey(a.index, b.index)), ruleExcludes: brokenMaps > 0 || (crossAB > 0 && crossBA > 0) });
  }
  const wrong = pairs.filter(p => p.ruleExcludes === p.allowed);
  console.log(`${ts.label.padEnd(14)} ${String(pairs.length).padStart(2)} transition pairs, ${pairs.filter(p => !p.allowed).length} excluded, rule matches ${pairs.length - wrong.length}/${pairs.length}` +
    (wrong.length ? '  mismatches: ' + wrong.map(p => `${p.a}-${p.b} (${p.allowed ? 'allowed' : 'excluded'})`).join(', ') : ''));
}

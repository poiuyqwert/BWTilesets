# Studies where each kind of CV5 group sits in the vanilla tilesets, and draws layout images for the viewer.
# Each CV5 group gets a group role (brush, diagonal, face, ...), each run of one transition's terrain type is a transition
# block, and each transition block's sequence of link signatures (soft links renamed o/i/f1.., see sig()) names its
# transition block template, so transition blocks can be compared within and across tilesets. Prints the findings and
# writes, per colour scheme (SCHEMES):
#   ../research/images/group_layout/<scheme>/<tileset>.png      16 px tall, one pixel per slot, one column per CV5 group, so the two halves
#                                               of each tile pair sit side by side the way its two map tiles are placed
#   ../research/images/group_layout/<scheme>/<tileset>@4x.png   the same strip at 4x
#   ../research/images/group_layout/<scheme>/legend.png
# and ../data/generated/group_layout_data.js (the analysis, scheme colours and a megatile atlas per tileset), which
# `build_site.py group_layout` turns into ../site/prototypes/CV5GroupLayout.html.
# Usage: python3 cv5_group_layout.py <tileset dir>   (or set TILESET_DIR; the folder of tileset files extracted from the game MPQs)
import base64, colorsys, io, json, os, re, struct, sys
from collections import Counter, defaultdict, deque
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
TDIR = next((a for a in sys.argv[1:] if not a.startswith('-')), os.environ.get('TILESET_DIR'))
if not TDIR:
	sys.exit('Usage: python3 cv5_group_layout.py <tileset dir> (or set TILESET_DIR)')
T = json.load(open(os.path.join(ROOT, 'data/tables.json')))
# keyed by the tables.json table names (Chkdraft's: Space, Arctic); TILESET_NAMES gives the names shown
FILES = {'Badlands': 'badlands', 'Space': 'platform', 'Installation': 'install', 'Ashworld': 'ashworld', 'Jungle': 'jungle', 'Desert': 'Desert', 'Arctic': 'Ice', 'Twilight': 'Twilight'}
TILESET_NAMES = {'Space': 'Space Platform', 'Arctic': 'Ice'}
OUT = os.path.join(ROOT, 'research/images/group_layout')
VIEWER_DATA = os.path.join(ROOT, 'data/generated/group_layout_data.js')
HARD = {49: 'BL', 50: 'TR', 51: 'BR', 52: 'TL', 53: 'FR', 54: 'FL', 55: 'LH', 56: 'RH'}
LINK = {name: value for value, name in HARD.items()}
SIDES = ('left', 'top', 'right', 'bottom')

class Group:
	def __init__(self, index, words):
		self.index = index
		self.words = words[:10]
		self.type, self.flags = words[0], words[1]
		self.links = words[2:6]
		self.stack_top, self.stack_bottom = words[7], words[9]
		self.megatiles = words[10:]
	def hard_count(self):
		return sum(link in HARD for link in self.links)
	def slot_counts(self):
		# common slots run up to the first 0, rare slots are the non-zero ones after it
		common = next((n for n, m in enumerate(self.megatiles) if m == 0), 16)
		return common, sum(1 for m in self.megatiles[common:] if m)

def load_cv5(name):
	path = next(os.path.join(TDIR, f) for f in os.listdir(TDIR) if f.lower() == name.lower() + '.cv5')
	data = open(path, 'rb').read()
	return [Group(i, struct.unpack_from('<10H16H', data, i * 52)) for i in range(len(data) // 52)]

# ---- The 14 ISOM shape templates (src/core.js SHAPES, Chkdraft sc.h): per shape quadrant, the hard
# links required on each link side (unset link sides must be soft) and whether only groups with stack top 0 may fill it.
def quadrant(stack_top_only=False, **links):
	return dict({side: LINK[links[side]] if side in links else 0 for side in SIDES}, stack_top_only=stack_top_only)
SHAPES = [
	('EdgeNorthWest', dict(ne=quadrant(True, right='BR', bottom='BR'), se=quadrant(left='BR', top='BR'), sw=quadrant(True, right='BR', bottom='FR'))),
	('EdgeNorthEast', dict(nw=quadrant(True, left='BL', bottom='BL'), se=quadrant(True, left='BL', bottom='FL'), sw=quadrant(top='BL', right='BL'))),
	('EdgeSouthEast', dict(nw=quadrant(right='TL', bottom='TL'), ne=quadrant(left='TL', top='FL'), sw=quadrant(left='TL', top='TL'))),
	('EdgeSouthWest', dict(nw=quadrant(top='FR', right='TR'), ne=quadrant(left='TR', bottom='TR'), se=quadrant(top='TR', right='TR'))),
	('JutOutNorth', dict(se=quadrant(True, left='BL', bottom='BL'), sw=quadrant(True, right='BR', bottom='BR'))),
	('JutOutEast', dict(nw=quadrant(True, left='BL', bottom='FL'), sw=quadrant(left='TL', top='FL'))),
	('JutOutSouth', dict(nw=quadrant(top='TR', right='TR'), ne=quadrant(left='TL', top='TL'))),
	('JutOutWest', dict(ne=quadrant(True, right='BR', bottom='FR'), se=quadrant(top='FR', right='TR'))),
	('JutInEast', dict(nw=quadrant(top='FR', right='TR'), ne=quadrant(left='RH', bottom='RH'), se=quadrant(left='RH', top='RH'), sw=quadrant(right='BR', bottom='FR'))),
	('JutInWest', dict(nw=quadrant(right='LH', bottom='LH'), ne=quadrant(left='TL', top='FL'), se=quadrant(left='BL', bottom='FL'), sw=quadrant(top='LH', right='LH'))),
	('JutInNorth', dict(nw=quadrant(True, left='BL', bottom='BL'), ne=quadrant(True, right='BR', bottom='BR'), se=quadrant(left='BR', top='BR'), sw=quadrant(top='BL', right='BL'))),
	('JutInSouth', dict(nw=quadrant(right='TL', bottom='TL'), ne=quadrant(left='TR', bottom='TR'), se=quadrant(top='TR', right='TR'), sw=quadrant(left='TL', top='TL'))),
	('Horizontal', dict(nw=quadrant(top='TR', right='TR'), ne=quadrant(left='TL', top='TL'), se=quadrant(left='BL', bottom='BL'), sw=quadrant(right='BR', bottom='BR'))),
	('Vertical', dict(nw=quadrant(left='BL', bottom='FL'), ne=quadrant(right='BR', bottom='FR'), se=quadrant(top='FR', right='TR'), sw=quadrant(left='TL', top='FL'))),
]

def shape_matches(g):
	# ShapeQuadrant::matches (ISOM.md §4); groups with all-soft or all-hard links are not shape groups (None)
	if g.hard_count() in (0, 4):
		return None
	soft = lambda link: link <= 48
	links = dict(zip(SIDES, g.links))
	return ['%s.%s' % (name, k) for name, quads in SHAPES for k, q in quads.items()
		if all(links[s] == q[s] or (soft(links[s]) and soft(q[s])) for s in SIDES) and (g.stack_top == 0 or not q['stack_top_only'])]

# ---- Analysis
# Group roles. A transition's groups are told apart by their links: o/i = the transition's outer/inner brush link,
# any other soft link is a face link.
def transition_role(g, soft_brush_links, own_faces, outer, inner):
	if g.hard_count() == 4:
		return 'junction'
	faces = [link for link in g.links if link not in HARD and link not in soft_brush_links]
	if any(link not in own_faces for link in faces):
		return 'under-cliff'
	if faces:
		return 'under-face' if g.hard_count() and (outer in g.links or inner in g.links) else 'face'
	if any(HARD.get(link) in ('FR', 'FL') for link in g.links):
		return 'corner'
	if any(HARD.get(link) in ('LH', 'RH') for link in g.links):
		return 'flank'
	return 'diagonal'

def outer_inner(block):
	# ISOM.md §5: the outer brush link is the left link of the group filling the EdgeNW NE shape quadrant, the inner brush
	# link the right link of the one filling the EdgeNW SE shape quadrant
	outer = next((g.links[0] for g in block if HARD.get(g.links[2]) == 'BR' and HARD.get(g.links[3]) == 'BR' and g.stack_top == 0 and g.links[0] not in HARD and g.links[1] not in HARD), None)
	inner = next((g.links[2] for g in block if HARD.get(g.links[0]) == 'BR' and HARD.get(g.links[1]) == 'BR' and g.links[2] not in HARD and g.links[3] not in HARD), None)
	return outer, inner

def sig(g, outer, inner, faces):
	parts = []
	for link in g.links:
		if link in HARD: parts.append(HARD[link])
		elif link == outer: parts.append('o')
		elif link == inner: parts.append('i')
		else:
			if link not in faces: faces[link] = 'f%d' % (len(faces) + 1)
			parts.append(faces[link])
	return '%s %d/%d' % (','.join(parts), g.stack_top, g.stack_bottom)

def analyse(label, name):
	groups = load_cv5(name)
	type_names = {t['index']: t['name'] for t in T[label]['types']}
	brush_types = {t for t in range(2, len(T[label]['types']) // 2 + 1) if type_names.get(t)}
	links_of_brush = {t: next(g.links[0] for g in groups if g.type == t) for t in brush_types}
	brush_group = {t: next(g.index for g in groups if g.type == t) for t in brush_types}
	soft_brush_links = set(links_of_brush.values())
	brush_of_link = {v: k for k, v in links_of_brush.items()}
	# transition blocks: runs of one transition's terrain type, by left half (right halves copy their left half)
	runs_ = []
	for g in groups[0:min(1024, len(groups)):2]:
		if g.type >= 2 and g.type not in brush_types:
			if runs_ and runs_[-1][0] == g.type and runs_[-1][2] == g.index: runs_[-1][2] = g.index + 2; runs_[-1][3].append(g)
			else: runs_.append([g.type, g.index, g.index + 2, [g]])
	blocks = []
	role = {}
	for t, start, end, members in runs_:
		outer, inner = outer_inner(members)
		faces = {}
		sigs = [sig(g, outer, inner, faces) for g in members]
		# a transition block owns the face links it uses next to its own brush links or owned face links;
		# other face links belong to the cliff transition standing on it
		own = set()
		while True:
			more = {link for g in members if outer in g.links or inner in g.links or own & set(g.links) for link in g.links if link in faces}
			if more <= own: break
			own |= more
		blocks.append(dict(type=t, start=start, end=end, members=members, outer=brush_of_link.get(outer), inner=brush_of_link.get(inner), addon=outer is None, sigs=sigs, faces=sorted(faces), own_faces=own))
		for g in members:
			role[g.index] = transition_role(g, soft_brush_links, own, outer, inner)
	for g in groups[0:len(groups):2]:
		if g.index in role: continue
		if g.type == 1: role[g.index] = 'doodad'
		elif g.index == 0: role[g.index] = 'null'
		elif g.type == 0: role[g.index] = 'direct' if any(g.megatiles) else 'padding'
		elif g.type in brush_types: role[g.index] = 'brush'
	for g in groups[1::2]:
		role[g.index] = role[g.index - 1]
	role[1] = 'creep'
	block_of = {}
	for n, b in enumerate(blocks):
		for g in b['members']:
			block_of[g.index] = block_of[g.index + 1] = n
	# brush tree (Brush-Sample-Layouts.md §1): root brush = the brush with the most transitions, breadth-first in transition
	# block order; each transition's child brush is the brush further from the root brush
	main = [b for b in blocks if not b['addon']]
	root_brush = Counter(x for b in main for x in (b['outer'], b['inner'])).most_common(1)[0][0]
	depth = {root_brush: 0}
	queue = deque([root_brush])
	while queue:
		x = queue.popleft()
		for b in main:
			for y in (b['outer'], b['inner']):
				if x in (b['outer'], b['inner']) and y not in depth:
					depth[y] = depth[x] + 1; queue.append(y)
	for b in main:
		b['child'] = max((b['outer'], b['inner']), key=lambda x: depth[x])
	for b in blocks:
		if b['addon']:
			host = next(c for c in main if c['type'] == b['type'])
			b['outer'], b['inner'], b['child'] = host['outer'], host['inner'], host['child']
		# the cliff transition standing on a transition block's under-cliff groups: the transition block owning their face links
		foreign = set(b['faces']) - b['own_faces']
		b['cliff_above'] = next((c['start'] for c in main if foreign and foreign <= c['own_faces']), None)
	return dict(label=label, display=TILESET_NAMES.get(label, label), name=name, groups=groups, role=role, blocks=blocks, block_of=block_of, type_names=type_names,
		brush_types=brush_types, links_of_brush=links_of_brush, brush_group=brush_group, root_brush=root_brush)

def template_name(sigs):
	# each vanilla transition block template is named after what sets it apart (research/CV5-Group-Layout.md §4)
	if not any(re.search(r'\bf\d', s) for s in sigs):
		if not any('LH' in s for s in sigs): return 'FlatNoFlanks'
		return 'Flat' if any(s.startswith('o,o,BR,FR ') and not s.endswith(' 0/0') for s in sigs) else 'FlatLoose'
	if any('f5' in s for s in sigs): return 'CliffInlineUnderCliff'
	if sigs[0].startswith('BR,BR,i,i '): return 'CliffReordered'
	if sigs[0].endswith(' 0/0'):
		return 'CliffLooseStackedFlanks' if 'i,i,LH,LH 0/2' in sigs else 'CliffLoose'
	return 'Cliff'

def assign_templates(results):
	# identical transition block link signatures across all tilesets share a transition block template: shortest first, then most used
	templates = defaultdict(list)
	for a in results:
		for b in a['blocks']:
			if not b['addon']: templates[tuple(b['sigs'])].append((a['label'], b))
	ordered = sorted(templates.items(), key=lambda kv: (len(kv[0]), -len(kv[1])))
	name = {tpl: template_name(tpl) for tpl, _ in ordered}
	if len(set(name.values())) != len(name):
		raise ValueError('two different transition block templates got the same name: %s' % sorted(name.values()))
	for a in results:
		for b in a['blocks']:
			b['template'] = name.get(tuple(b['sigs']), ADDON)
	return ordered, name

# ---- Colour schemes. Each returns (legend [(label, rgb)], per group: a legend index, or a list of 16, one per slot).
# -1 draws black. Slots holding megatile 0 are black in every scheme but 'links'.
def hls(h, l, s):
	return tuple(int(c * 255) for c in colorsys.hls_to_rgb(h % 1, l, s))
def mix(rgb, k):
	return tuple(max(0, min(255, int(c * k))) for c in rgb)

# the transition block template name given to add-on transition blocks
ADDON = 'add-on transition block'
ROLE_COLOURS = {
	'creep': (150, 95, 45), 'direct': (150, 150, 150), 'brush': (240, 200, 40), 'diagonal': (60, 120, 235), 'corner': (40, 200, 220),
	'flank': (170, 110, 240), 'face': (60, 190, 80), 'under-face': (170, 220, 60), 'junction': (225, 60, 60), 'under-cliff': (255, 140, 30),
}
ROLE_DESC = {
	'creep': 'creep group (CV5 group 1)', 'direct': 'direct tile (terrain type 0 with megatiles)', 'brush': 'brush tile pair', 'diagonal': 'diagonal (BL/TR/BR/TL + brush links)',
	'corner': 'corner (FR/FL)', 'flank': 'flank (LH/RH)', 'face': 'face (face row or foot row)', 'under-face': 'under-face (diagonal-shaped, under a face row)',
	'junction': 'junction (all four links hard, where two shapes meet)', 'under-cliff': "under-cliff (another cliff transition's face links)",
}
TRANSITION_ROLES = ['diagonal', 'corner', 'flank', 'face', 'under-face', 'junction', 'under-cliff']
OTHER = (70, 70, 70)

def alternation(a, g):
	# per transition block for transitions, per tile pair for everything else
	if g.index in a['block_of']: return a['block_of'][g.index] % 2
	return (g.index // 2) % 2

def scheme_role(a):
	legend, index = [], {}
	for r, rgb in ROLE_COLOURS.items():
		for alt in (0, 1):
			index[r, alt] = len(legend)
			legend.append(('%s%s' % (ROLE_DESC[r], ' (alternate)' if alt else ''), mix(rgb, 0.72) if alt else rgb))
	return legend, [index.get((a['role'][g.index], alternation(a, g)), -1) for g in a['groups']]

ROLE_LIGHTNESS = {'diagonal': 0.72, 'corner': 0.63, 'flank': 0.55, 'face': 0.46, 'under-face': 0.38, 'junction': 0.28, 'under-cliff': 0.84}
def scheme_brush(a):
	tn = a['type_names']
	order = [g.type for g in a['groups'][2:1024:2] if g.type in a['brush_types']]
	legend, index = [], {}
	for n, t in enumerate(order):
		hue = n / len(order)
		index[t, 'brush'] = len(legend)
		legend.append(('%s: brush tile pair' % tn[t], hls(hue, 0.5, 0.9)))
		for r in TRANSITION_ROLES:
			if any(b['child'] == t and a['role'][g.index] == r for b in a['blocks'] for g in b['members']):
				index[t, r] = len(legend)
				legend.append(('%s: transition %s' % (tn[t], r), hls(hue, ROLE_LIGHTNESS[r], 0.75)))
	index['other'] = len(legend)
	legend.append(('not part of a brush (direct tile, creep group)', OTHER))
	def lg(g):
		r = a['role'][g.index]
		if r == 'brush': return index[g.type, 'brush']
		if g.index in a['block_of']: return index[a['blocks'][a['block_of'][g.index]]['child'], r]
		return index['other'] if r in ROLE_COLOURS else -1
	return legend, [lg(g) for g in a['groups']]

def scheme_template(a, names):
	legend, index = [], {}
	for n, x in enumerate(names + [ADDON]):
		for r in TRANSITION_ROLES:
			if any(b['template'] == x and a['role'][g.index] == r for b in a['blocks'] for g in b['members']):
				rgb = hls(n / (len(names) + 1), ROLE_LIGHTNESS[r], 0.8)
				for alt in (0, 1):
					index[x, r, alt] = len(legend)
					legend.append(('%s: %s%s' % (x, r, ' (alternate transition block)' if alt else ''), mix(rgb, 0.8) if alt else rgb))
	index['other'] = len(legend)
	legend.append(('not a transition', OTHER))
	def lg(g):
		if g.index in a['block_of']: return index[a['blocks'][a['block_of'][g.index]]['template'], a['role'][g.index], alternation(a, g)]
		return index['other'] if a['role'][g.index] in ROLE_COLOURS else -1
	return legend, [lg(g) for g in a['groups']]

STACK_HUES = {frozenset([1]): 0.6, frozenset([2]): 0.33, frozenset([3]): 0.08, frozenset([1, 2]): 0.48, frozenset([1, 3]): 0.9, frozenset([2, 3]): 0.75}
def scheme_stack(a):
	combos = sorted({(g.stack_top, g.stack_bottom) for g in a['groups'] if g.index in a['block_of']}, key=lambda c: (c != (0, 0), max(c), c[1] == 0, c))
	legend, index = [], {}
	for top, bottom in combos:
		index[top, bottom] = len(legend)
		if (top, bottom) == (0, 0):
			legend.append(('transition, not stacked (0/0)', (120, 120, 120)))
		else:
			kind = 'stack bottom only: continues below' if not top else 'stack top only: continues above' if not bottom else 'both'
			legend.append(('stack top %d / stack bottom %d (%s)' % (top, bottom, kind), hls(STACK_HUES[frozenset({top, bottom} - {0})], 0.35 if not top else 0.75 if not bottom else 0.55, 0.85)))
	index['other'] = len(legend)
	legend.append(('not a transition', (45, 45, 45)))
	return legend, [index[g.stack_top, g.stack_bottom] if g.index in a['block_of'] else index['other'] if a['role'][g.index] in ROLE_COLOURS else -1 for g in a['groups']]

HARD_COLOURS = {'BL': (230, 60, 60), 'TR': (240, 220, 50), 'BR': (230, 80, 200), 'TL': (60, 220, 230), 'FR': (60, 110, 240), 'FL': (150, 80, 240), 'LH': (130, 230, 60), 'RH': (250, 150, 40)}
def scheme_links(a):
	# slot x shows the link on link side x // 4 (slots 0-3 left, 4-7 top, 8-11 right, 12-15 bottom), ignoring megatiles
	legend = [('outer brush link (o)', (95, 95, 125)), ('inner brush link (i)', (235, 235, 235)), ('own face link', (40, 160, 70)),
		("another cliff transition's face link (under-cliff)", (120, 220, 140)), ("brush link (a brush's tile pair)", (200, 170, 60)), ('link 0 / not terrain', (35, 35, 35))]
	legend += [('hard link %s' % name, rgb) for name, rgb in HARD_COLOURS.items()]
	index = {label: n for n, (label, _) in enumerate(legend)}
	def link_class(g, link):
		if link in HARD: return index['hard link %s' % HARD[link]]
		if g.index in a['block_of']:
			b = a['blocks'][a['block_of'][g.index]]
			if link == a['links_of_brush'][b['outer']]: return 0
			if link == a['links_of_brush'][b['inner']]: return 1
			return 2 if link in b['own_faces'] else 3
		if a['role'][g.index] == 'brush': return 4
		return 5 if a['role'][g.index] in ROLE_COLOURS else -1
	return legend, [[link_class(g, g.links[x // 4]) for x in range(16)] for g in a['groups']]

# quadrants in a fixed order (SW, SE, NW, NE) for the legend
QUAD_ORDER = {'sw': 0, 'se': 1, 'nw': 2, 'ne': 3}
SHAPE_QUAD_HUES = {('nw',): 0.6, ('ne',): 0.33, ('se',): 0.08, ('sw',): 0.8, ('se', 'nw'): 0.5, ('sw', 'ne'): 0.95}
def scheme_shape(a):
	matches = {g.index: shape_matches(g) for g in a['groups'] if g.index in a['block_of']}
	quads = lambda m: tuple(sorted({x.split('.')[1] for x in m}, key=QUAD_ORDER.get))
	legend, index = [], {}
	for qs, count in sorted({(quads(m), min(len(m), 4)) for m in matches.values() if m}, key=lambda k: ([QUAD_ORDER[q] for q in k[0]], k[1])):
		index[qs, count] = len(legend)
		legend.append(('fills %s shape quadrant%s of %s shape%s' % ('/'.join(q.upper() for q in qs), 's' if len(qs) > 1 else '', '4 or more' if count == 4 else count, 's' if count > 1 else ''),
			hls(SHAPE_QUAD_HUES[qs], {1: 0.36, 2: 0.52, 3: 0.62, 4: 0.72}[count], 0.8)))
	index['soft'] = len(legend); legend.append(('transition, all links soft: not a shape group', (120, 120, 120)))
	index['hard'] = len(legend); legend.append(('junction (all links hard): reached only through the link key', (110, 40, 40)))
	index['other'] = len(legend); legend.append(('not a transition', (45, 45, 45)))
	def lg(g):
		if g.index not in a['block_of']: return index['other'] if a['role'][g.index] in ROLE_COLOURS else -1
		m = matches[g.index]
		if m is None: return index['hard' if g.hard_count() == 4 else 'soft']
		return index[quads(m), min(len(m), 4)]
	return legend, [lg(g) for g in a['groups']]

LEVEL_HUES = {'low': 0.08, 'mid': 0.38, 'high': 0.6}
WALK_LIGHTNESS = {'walkable': 0.6, 'walkable group flag unset': 0.42, 'unwalkable': 0.25}
def scheme_height(a):
	def key(g):
		level = 'high' if g.flags & 0x400 else 'mid' if g.flags & 0x200 else 'low'
		walk = 'walkable' if g.flags & 0x1 else 'unwalkable' if g.flags & 0x4 else 'walkable group flag unset'
		return level, walk, not g.flags & 0x80
	keys = sorted({key(g) for g in a['groups'] if any(g.megatiles)}, key=lambda k: (list(LEVEL_HUES).index(k[0]), list(WALK_LIGHTNESS).index(k[1]), not k[2]))
	legend = [('%s ground, %s, %s' % (level, walk, 'buildable' if build else 'unbuildable'),
		hls(LEVEL_HUES[level], WALK_LIGHTNESS[walk] + (0.12 if build else 0), 0.8 if build else 0.35)) for level, walk, build in keys]
	return legend, [keys.index(key(g)) if any(g.megatiles) else -1 for g in a['groups']]

def scheme_slots(a):
	counts = sorted({g.slot_counts()[0] for g in a['groups'] if any(g.megatiles)})
	legend = [('common slot, the CV5 group has %d common slot%s' % (c, 's' if c > 1 else ''), hls(0.66 - 0.66 * n / max(1, len(counts) - 1), 0.5, 0.75)) for n, c in enumerate(counts)]
	legend.append(('rare slot (after the null tile gap, picked 1 time in 20)', (255, 255, 255)))
	def lg(g):
		common, _ = g.slot_counts()
		return [-1 if not m else counts.index(common) if x < common else len(counts) for x, m in enumerate(g.megatiles)]
	return legend, [lg(g) if any(g.megatiles) else -1 for g in a['groups']]

def scheme_megatile(a):
	top = max(m for g in a['groups'] for m in g.megatiles)
	bins = 12
	step = (top + bins) // bins
	legend = [('megatile %d-%d' % (n * step, min(top, n * step + step - 1)), hls(0.8 * n / (bins - 1), 0.5, 0.85)) for n in range(bins)]
	return legend, [[m // step if m else -1 for m in g.megatiles] for g in a['groups']]

REUSE_SCOPES = ['used once', 'used again in the same CV5 group', "used again in the tile pair's other half",
	'used again elsewhere in its transition block', 'used in another transition block or brush']
def scheme_reuse(a):
	# per slot, the widest place the same megatile is used again
	uses = defaultdict(list)
	for g in a['groups']:
		for x, m in enumerate(g.megatiles):
			if m: uses[m].append((g.index, x))
	section = lambda i: ('block', a['block_of'][i]) if i in a['block_of'] else ('pair', i // 2)
	def scope(g, x):
		others = [i for i, y in uses[g.megatiles[x]] if (i, y) != (g.index, x)]
		if not others: return 0
		if any(section(i) != section(g.index) for i in others): return 4
		if any(i // 2 != g.index // 2 for i in others): return 3
		if any(i != g.index for i in others): return 2
		return 1
	legend = [('megatile %s' % label, rgb) for label, rgb in zip(REUSE_SCOPES, [(40, 70, 160), (60, 180, 200), (80, 200, 90), (240, 200, 50), (230, 60, 80)])]
	return legend, [[scope(g, x) if m else -1 for x, m in enumerate(g.megatiles)] for g in a['groups']]

PARTNER_CLASSES = [('every stack partner is in the neighbouring tile pair', (70, 200, 90)), ('a stack partner is elsewhere in its transition block', (240, 200, 50)),
	('a stack partner exists only in another transition block', (240, 130, 40)), ('no stack partner', (220, 50, 60))]
def stack_partners(terrain, g):
	# CV5 groups (in other tile pairs) that can sit directly below and above g: matching stack connector and the same link
	# on the shared link side
	below = [h for h in terrain if g.stack_bottom and h.index // 2 != g.index // 2 and h.stack_top == g.stack_bottom and h.links[1] == g.links[3]]
	above = [h for h in terrain if g.stack_top and h.index // 2 != g.index // 2 and h.stack_bottom == g.stack_top and h.links[3] == g.links[1]]
	return below, above

def scheme_partners(a):
	# for each stacked end (stack top, stack bottom), how close its nearest partner is; a group shows its worst end
	groups, block_of = a['groups'], a['block_of']
	terrain = [g for g in groups if g.index in block_of]
	def end_class(g, partners):
		if any(abs(h.index // 2 - g.index // 2) == 1 and h.type == g.type for h in partners): return 0
		if any(block_of[h.index] == block_of[g.index] for h in partners): return 1
		return 2 if partners else 3
	legend = [('transition, not stacked', (120, 120, 120))] + PARTNER_CLASSES + [('not a transition', (45, 45, 45))]
	def lg(g):
		if g.index not in block_of: return len(legend) - 1 if a['role'][g.index] in ROLE_COLOURS else -1
		below, above = stack_partners(terrain, g)
		ends = ([end_class(g, below)] if g.stack_bottom else []) + ([end_class(g, above)] if g.stack_top else [])
		return 1 + max(ends) if ends else 0
	return legend, [lg(g) for g in groups]

SCHEMES = {
	'role': ('Group role', 'The group role of each column. Neighbouring transition blocks and tile pairs alternate light/dark.'),
	'brush': ('Brush', 'One hue per brush. A transition takes the hue of the brush it adds to the brush tree (its child brush); shade = group role.'),
	'template': ('Block template', 'One hue per transition block template (the Flat and Cliff families, and add-on transition blocks); shade = group role. Neighbouring transition blocks alternate.'),
	'stack': ('Stack', 'Stack connectors. Hue = stack connector (1 blue, 2 green, 3 orange, mixed between); dark = stack bottom only, light = stack top only.'),
	'partners': ('Stack partners', 'Where each stacked CV5 group finds the CV5 groups that can sit directly above or below it (matching stack connector, same link on the shared link side): in the neighbouring tile pair, elsewhere in its transition block, or only in another transition block.'),
	'links': ('Links', 'Shows links, not megatiles: slots 0-3 show the left link, 4-7 the top link, 8-11 the right link, 12-15 the bottom link.'),
	'shape': ('ISOM shape', 'Which shape quadrants a CV5 group can fill (hue) and in how many shapes (lightness).'),
	'height': ('Height / group flags', 'Ground level from the group flags (hue), walkability (lightness) and buildability (saturation).'),
	'slots': ('Slots', 'Common slots coloured by how many common slots the CV5 group has; rare slots white.'),
	'megatile': ('Megatile id', 'Megatile id as a gradient: shows whether the art is stored in CV5 group order.'),
	'reuse': ('Megatile reuse', 'Per slot, the widest place the same megatile is used again: nowhere, the same CV5 group, the tile pair, the transition block, or another transition block or brush.'),
}

def build_schemes(a, names):
	return {
		'role': scheme_role(a), 'brush': scheme_brush(a), 'template': scheme_template(a, names), 'stack': scheme_stack(a), 'partners': scheme_partners(a),
		'links': scheme_links(a), 'shape': scheme_shape(a), 'height': scheme_height(a), 'slots': scheme_slots(a),
		'megatile': scheme_megatile(a), 'reuse': scheme_reuse(a),
	}

def draw(a, scheme, legend, lg):
	groups = a['groups']
	img = Image.new('RGB', (len(groups), 16), (0, 0, 0))
	px = img.load()
	for g, idx in zip(groups, lg):
		per_slot = idx if isinstance(idx, list) else [idx] * 16
		for x, n in enumerate(per_slot):
			if n >= 0 and (g.megatiles[x] or scheme == 'links'):
				px[g.index, x] = legend[n][1]
	folder = os.path.join(OUT, scheme)
	os.makedirs(folder, exist_ok=True)
	img.save(os.path.join(folder, a['name'].lower() + '.png'))
	img.resize((len(groups) * 4, 64), Image.NEAREST).save(os.path.join(folder, a['name'].lower() + '@4x.png'))

def draw_legend(scheme, legends):
	# union of the scheme's legend entries over all tilesets, in first-seen order
	rows = list(dict.fromkeys((label, rgb) for legend in legends for label, rgb in legend))
	img = Image.new('RGB', (560, 20 * len(rows) + 8), (255, 255, 255))
	d = ImageDraw.Draw(img)
	for n, (label, rgb) in enumerate(rows):
		y = 4 + 20 * n
		d.rectangle([6, y, 36, y + 14], fill=rgb, outline=(0, 0, 0))
		d.text((46, y + 2), label, fill=(0, 0, 0))
	img.save(os.path.join(OUT, scheme, 'legend.png'))

def megatile_atlas(name, groups):
	# every megatile the CV5 uses, 32x32 each, 64 per atlas row, as a lossless WebP data URI
	def read(ext):
		return open(next(os.path.join(TDIR, f) for f in os.listdir(TDIR) if f.lower() == name.lower() + '.' + ext), 'rb').read()
	vx4, vr4, wpe = read('vx4'), read('vr4'), read('wpe')
	used = sorted({m for g in groups for m in g.megatiles if m})
	palette = [c for i in range(256) for c in wpe[i * 4:i * 4 + 3]]
	img = Image.new('P', (64 * 32, (len(used) + 63) // 64 * 32))
	img.putpalette(palette)
	for n, m in enumerate(used):
		for mini in range(16):
			v = struct.unpack_from('<H', vx4, (m * 16 + mini) * 2)[0]
			tile = Image.frombytes('P', (8, 8), vr4[(v >> 1) * 64:(v >> 1) * 64 + 64])
			if v & 1: tile = tile.transpose(Image.FLIP_LEFT_RIGHT)
			img.paste(tile, ((n % 64) * 32 + (mini % 4) * 8, (n // 64) * 32 + (mini // 4) * 8))
	buf = io.BytesIO()
	img.convert('RGB').save(buf, 'WEBP', lossless=True, method=4)
	return used, 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()

def viewer_data(a, schemes):
	groups = a['groups']
	atlas_ids, atlas = megatile_atlas(a['name'], groups)
	offset = {}
	for b in a['blocks']:
		for k, g in enumerate(b['members']):
			offset[g.index] = offset[g.index + 1] = (2 * k, b['sigs'][k])
	return dict(
		label=a['display'], file=a['name'].lower(), count=len(groups),
		typeNames={t: n for t, n in a['type_names'].items() if n}, brushLinks=a['links_of_brush'], brushGroup=a['brush_group'], rootBrush=a['root_brush'],
		blocks=[dict(type=b['type'], start=b['start'], end=b['end'], outer=b['outer'], inner=b['inner'], child=b['child'], template=b['template'],
			addon=b['addon'], faces=b['faces'], ownFaces=sorted(b['own_faces']), cliffAbove=b['cliff_above']) for b in a['blocks']],
		words=[list(g.words) for g in groups], megatiles=[list(g.megatiles) for g in groups],
		role=[a['role'][g.index] for g in groups], block=[a['block_of'].get(g.index, -1) for g in groups],
		offset=[offset.get(g.index, (None, None))[0] for g in groups], signature=[offset.get(g.index, (None, None))[1] for g in groups],
		shapes=[shape_matches(g) if g.index in a['block_of'] else None for g in groups],
		schemes={s: dict(legend=[[label, '#%02x%02x%02x' % rgb] for label, rgb in legend], lg=lg) for s, (legend, lg) in schemes.items()},
		atlasIds=atlas_ids, atlas=atlas,
	)

# ---- Printed findings (the numbers behind research/CV5-Group-Layout.md)
def runs(groups, key):
	out = []
	for g in groups[::2]:
		k = key(g)
		if out and out[-1][2] == k: out[-1][1] = g.index + 1
		else: out.append([g.index, g.index + 1, k])
	return out

def report(results, ordered, name):
	for a in results:
		tn = a['type_names']
		print('\n== %s (%s.cv5): %d CV5 groups' % (a['display'], a['name'], len(a['groups'])))
		def section(g):
			r = a['role'][g.index]
			return 't%d' % g.type if r not in ('null', 'creep', 'direct', 'padding', 'doodad', 'brush') else r
		print('  layout:', ' '.join('%d-%d:%s' % (s, e, k) for s, e, k in runs(a['groups'], section) if k != 'doodad') + ' | doodads %d-%d' % (next(g.index for g in a['groups'] if g.type == 1), len(a['groups']) - 1))
		brush_order = [g.type for g in a['groups'][2:1024:2] if g.type in a['brush_types']]
		print('  brush order:', ', '.join('%s (terrain type %d, brush link %d)' % (tn[t], t, a['links_of_brush'][t]) for t in brush_order))
		sort_order = sorted(a['brush_types'], key=lambda t: next(x['sort'] for x in T[a['label']]['types'] if x['index'] == t))
		print('  brush order == Chkdraft sort order:', brush_order == sort_order, '| == terrain type order:', brush_order == sorted(brush_order))
		seen = {a['root_brush']}
		intro = []
		for b in a['blocks']:
			if b['addon']:
				print('  transition block %d-%d, terrain type %d: add-on transition block (%d CV5 groups), face links %s' % (b['start'], b['end'] - 1, b['type'], b['end'] - b['start'], b['faces']))
				continue
			new = [x for x in (b['outer'], b['inner']) if x not in seen]
			seen.update((b['outer'], b['inner']))
			intro += new
			print('  transition block %d-%d, terrain type %d: %d CV5 groups, transition block template %s, outer brush %s, inner brush %s, child brush %s, introduces %s, face links %s' % (b['start'], b['end'] - 1, b['type'], b['end'] - b['start'], b['template'], tn[b['outer']], tn[b['inner']], tn[b['child']], [tn[x] for x in new], b['faces']))
		print('  root brush %s; brushes in the order transition blocks introduce them: %s; same as brush group order: %s' % (tn[a['root_brush']], ', '.join(tn[t] for t in intro), intro == [t for t in brush_order if t != a['root_brush']]))
		# stack partners (see scheme_partners), counted over the transition groups by group role
		legend, lg = scheme_partners(a)
		partners = defaultdict(Counter)
		for b in a['blocks']:
			for g in b['members']:
				partners[a['role'][g.index]][legend[lg[g.index]][0]] += 1
		print('  stack partners by group role:', '; '.join('%s %s' % (r, dict(c)) for r, c in partners.items()))
		print('  slots (common,rare) per transition block:', ', '.join('t%d@%d %s' % (b['type'], b['start'], dict(Counter(g.slot_counts() for g in b['members']))) for b in a['blocks']))
		print('  slots (common,rare) per brush:', ', '.join('%s %s' % (tn[g.type], g.slot_counts()) for g in a['groups'][2:1024:2] if g.type in a['brush_types']))
		halves_ok = all(x.type == y.type and x.links == y.links and x.stack_top == y.stack_top and x.stack_bottom == y.stack_bottom for x, y in zip(a['groups'][0:1024:2], a['groups'][1:1024:2]))
		print('  tile pair halves identical (terrain type, links, stack connectors):', halves_ok)
	print('\n== Transition block templates (link signature: o = outer brush link, i = inner brush link, fN = face link; stack top/bottom)')
	for tpl, uses in ordered:
		print('  %s: %d CV5 groups, used by %d transition blocks: %s' % (name[tpl], len(tpl) * 2, len(uses), ', '.join('%s t%d' % (TILESET_NAMES.get(l, l), b['type']) for l, b in uses)))
		for k, s in enumerate(tpl):
			print('    +%-3d %s' % (k * 2, s))
	# relations: same link signatures in another order (face links renumbered), or same links with different stack connectors
	no_face = lambda s: re.sub(r'f\d+', 'f', s)
	no_stack = lambda s: no_face(s).split(' ')[0]
	for n, (x, _) in enumerate(ordered):
		for y, _ in ordered[n + 1:]:
			if Counter(map(no_face, x)) == Counter(map(no_face, y)):
				print('  %s and %s: same link signatures, different order' % (name[x], name[y]))
			elif list(map(no_stack, x)) == list(map(no_stack, y)):
				print('  %s and %s: same links in the same order, different stack connectors at %s' % (name[x], name[y], ' '.join('+%d' % (2 * k) for k, (p, q) in enumerate(zip(x, y)) if no_face(p) != no_face(q))))
			elif Counter(map(no_stack, x)) == Counter(map(no_stack, y)):
				print('  %s and %s: same links in a different order, different stack connectors' % (name[x], name[y]))
			else:
				extra = Counter(map(no_stack, y)) - Counter(map(no_stack, x))
				if not Counter(map(no_stack, x)) - Counter(map(no_stack, y)):
					print('  %s is %s plus %d CV5 groups: %s' % (name[y], name[x], 2 * sum(extra.values()), ' '.join(sorted(extra))))
	print('\n== Under-cliff groups (they use another cliff transition\'s face links)')
	for a in results:
		tn = a['type_names']
		for b in a['blocks']:
			feet = [g.index for g in b['members'] if a['role'][g.index] == 'under-cliff']
			if not feet: continue
			cliff = next(c for c in a['blocks'] if c['start'] == b['cliff_above'])
			prev = a['groups'][feet[0] - 2]
			before = 't%d' % prev.type if prev.index in a['block_of'] else a['role'][prev.index]
			print('  %s %d-%d (%s): terrain type %d %s / %s under the terrain type %d %s / %s cliff transition; its outer brush == the host transition\'s inner brush: %s; follows %s' % (a['display'], feet[0], feet[-1] + 1, 'add-on transition block' if b['addon'] else 'inside its transition block', b['type'], tn[b['outer']], tn[b['inner']], cliff['type'], tn[cliff['outer']], tn[cliff['inner']], cliff['outer'] == b['inner'], before))
	for label, name in FILES.items():
		if any(f.lower() == name.lower() + '-nc.cv5' for f in os.listdir(TDIR)):
			x_groups, y_groups = load_cv5(name), load_cv5(name + '-nc')
			same = len(x_groups) == len(y_groups) and all((x.type, x.links, x.stack_top, x.stack_bottom, [m == 0 for m in x.megatiles]) == (y.type, y.links, y.stack_top, y.stack_bottom, [m == 0 for m in y.megatiles]) for x, y in zip(x_groups, y_groups))
			print('  %s-nc twin: same layout and null tiles: %s' % (name, same))

def main():
	results = [analyse(label, name) for label, name in FILES.items()]
	ordered, name = assign_templates(results)
	report(results, ordered, name)
	names = [name[tpl] for tpl, _ in ordered]
	legends = defaultdict(list)
	data = []
	for a in results:
		# the exports stop where the doodads start: everything about the layout is in the terrain groups
		a = dict(a, groups=a['groups'][:next(g.index for g in a['groups'] if g.type == 1)])
		schemes = build_schemes(a, names)
		for scheme, (legend, lg) in schemes.items():
			draw(a, scheme, legend, lg)
			legends[scheme].append(legend)
		data.append(viewer_data(a, schemes))
	for scheme, legend_list in legends.items():
		draw_legend(scheme, legend_list)
	with open(VIEWER_DATA, 'w') as f:
		f.write('// Generated by tools/cv5_group_layout.py\nconst LAYOUT = ')
		json.dump(dict(schemes={s: dict(name=n, description=d) for s, (n, d) in SCHEMES.items()}, shapes=[name for name, _ in SHAPES], tilesets=data), f, separators=(',', ':'))
		f.write(';\n')

if __name__ == '__main__':
	main()

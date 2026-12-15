"""Builds the terrain and tileset glossary's derived parts from docs/glossary.md, the one place terms are edited.

- Rewrites the "Renamed from" index at the end of glossary.md from every table's Replaces column.
- Writes site/docs/glossary.html: the same terms as a searchable page.
- Writes site/assets/glossary-terms.js: the term highlight and definition tooltip that every HTML page uses. The docs and
  explainer pages load it with a script tag; build_site.py inlines it into the prototypes, so they stay single files.

Usage: python3 build_glossary.py   (build_site.py runs it first)
"""
import html
import json
import os
import re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MD = os.path.join(ROOT, 'docs', 'glossary.md')
OUT = os.path.join(ROOT, 'site', 'docs', 'glossary.html')
TERMS_JS = os.path.join(ROOT, 'site', 'assets', 'glossary-terms.js')
INDEX_HEADING = '## Renamed from'


def slug(text):
	return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')


def plain(text):
	return re.sub(r'[*`]', '', text)


def cells(line):
	return [c.strip() for c in line.strip().strip('|').split('|')]


def entries(lines):
	"""An area's table rows, as entries with the table's four columns, and its prose paragraphs."""
	rows = [cells(l) for l in lines if l.startswith('| **')]
	text = [l.strip() for l in lines if l.strip() and not l.startswith('|') and l.strip() != '---']
	return [dict(term=plain(r[0]), definition=r[1], confuse=r[2], replaces=r[3]) for r in rows], text


def parse(md):
	"""Returns (intro_lines, rules_lines, areas). An area is a dict: title, entries, text (paragraphs) and lists, its
	'### ' sub-areas with the same keys."""
	sections, title, lines = [], None, []
	for line in md.split('\n'):
		if line.startswith('## '):
			sections.append((title, lines))
			title, lines = line[3:].strip(), []
		else:
			lines.append(line)
	sections.append((title, lines))
	intro = sections[0][1]
	rules, areas = [], []
	for title, lines in sections[1:]:
		if title == 'Rules':
			rules = lines
		elif title != INDEX_HEADING[3:]:
			parts = '\n'.join(lines).split('\n### ')
			own, text = entries(parts[0].split('\n'))
			lists = []
			for part in parts[1:]:
				sub_title, _, rest = part.partition('\n')
				sub_entries, sub_text = entries(rest.split('\n'))
				lists.append(dict(title=sub_title.strip(), entries=sub_entries, text=sub_text, lists=[]))
			areas.append(dict(title=title, entries=own, text=text, lists=lists))
	return intro, rules, areas


def all_entries(areas):
	return [e for a in areas for e in a['entries'] + [e for sub in a['lists'] for e in sub['entries']]]


def renamed(areas):
	"""Old name -> new terms, from every Replaces column."""
	index = {}
	for e in all_entries(areas):
		for old in e['replaces'].split(';'):
			old = old.strip()
			if old and old != '—':
				index.setdefault(old, []).append(e['term'])
	return sorted(index.items(), key=lambda kv: plain(kv[0]).lower().lstrip('-#▤'))


def write_index(md, index):
	rows = '\n'.join('| %s | %s |' % (old, ', '.join('**%s**' % t for t in terms)) for old, terms in index)
	section = (INDEX_HEADING + '\n\nEvery older name, and the term to use instead. Where a name had several meanings, each is listed.\n\n'
		'| Older name | Use instead |\n|---|---|\n' + rows + '\n')
	head = md.split('\n' + INDEX_HEADING)[0].rstrip('\n')
	return head + '\n\n---\n\n' + section if not head.endswith('---') else head + '\n\n' + section


class Terms:
	"""Every glossary term, for finding where the page's text uses one and marking it up with a link and its definition."""
	def __init__(self, entries):
		self.by_key = {e['term'].lower(): e for e in entries}
		# Longest names first, so "face link" wins over "face". A lowercase term also matches capitalised at the start of a
		# sentence; a capitalised one (Cliff, ISOM) only matches as written, so "a cliff" is not the Cliff template.
		names = sorted((e['term'] for e in entries), key=len, reverse=True)
		alternatives = ['[%s%s]%s' % (n[0], n[0].upper(), re.escape(n[1:])) if n[0].islower() else re.escape(n) for n in names]
		self.pattern = re.compile(r'(?<![\w-])(?:%s)(?:e?s)?(?![\w-])' % '|'.join(alternatives))

	def entry(self, text):
		key = text.lower()
		for candidate in (key, key[:-1], key[:-2]):
			if candidate in self.by_key:
				return self.by_key[candidate]
		return None

	@staticmethod
	def tip(entry):
		return re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', plain(entry['definition']))

	def tag(self, entry, label):
		tip = self.tip(entry)
		return '<a class="gt" href="#%s" data-gterm="%s" data-gdef="%s">%s</a>' % (
			slug(entry['term']), html.escape(entry['term']), html.escape(tip), label)

	def mark(self, text, own=None):
		"""Escapes plain text, marking up each term it uses except `own` (the card the text belongs to)."""
		out, last = [], 0
		for m in self.pattern.finditer(text):
			e = self.entry(m.group(0))
			if e is None or e is own:
				continue
			out += [html.escape(text[last:m.start()], quote=False), self.tag(e, html.escape(m.group(0)))]
			last = m.end()
		return ''.join(out) + html.escape(text[last:], quote=False)


def inline(text, terms, own=None):
	"""Markdown inline (code, bold, links) to HTML, with terms marked up when `terms` is given."""
	out = []
	for part in re.split(r'(`[^`]*`|\*\*.+?\*\*|\[[^\]]+\]\([^)]+\))', text):
		if part.startswith('`') and part.endswith('`') and len(part) > 1:
			out.append('<code>%s</code>' % html.escape(part[1:-1]))
		elif part.startswith('**') and part.endswith('**') and len(part) > 4:
			inner = part[2:-2]
			e = terms.entry(inner) if terms else None
			out.append('<strong>%s</strong>' % (terms.tag(e, html.escape(inner)) if e and e is not own else inline(inner, terms, own)))
		elif re.fullmatch(r'\[[^\]]+\]\([^)]+\)', part):
			label, href = re.fullmatch(r'\[([^\]]+)\]\(([^)]+)\)', part).groups()
			out.append('<a href="%s">%s</a>' % (link_target(href), html.escape(label)))
		else:
			out.append(terms.mark(part, own) if terms else html.escape(part, quote=False))
	return ''.join(out)


def link_target(href):
	if href.startswith('#'):
		return href
	path, _, anchor = href.partition('#')
	# Every docs/, research/ and plans/ *.md is built to the same place under site/, so a link from docs/glossary.md
	# keeps its relative path with .md swapped for .html.
	if path.endswith('.md'):
		path = path[:-3] + '.html'
	elif path.startswith('../site/docs/'):
		path = path[len('../site/docs/'):]
	return path + ('#' + anchor if anchor else '')


def confuse_html(text, terms, own):
	"""Marks up each comma-separated item that names a term; a trailing '(...)' note stays plain."""
	if text == '—':
		return ''
	items = []
	for item in re.split(r'[;,] ', text):
		m = re.match(r'(.*?)(\s*\(.*\))?$', item)
		e = terms.entry(m.group(1).strip())
		items.append(terms.tag(e, html.escape(m.group(1).strip())) + html.escape(m.group(2) or '') if e else inline(item, terms, own))
	return ', '.join(items)


def chips(text):
	if text == '—':
		return ''
	return ''.join('<span class="old">%s</span>' % inline(r.strip(), None) for r in text.split(';'))


def rules_html(lines, terms):
	"""The Rules section: its paragraphs, one table and one list."""
	out, table, bullets = [], [], []
	def flush():
		if table:
			head, body = cells(table[0]), [cells(r) for r in table[2:]]
			out.append('<div class="table-wrap"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (
				''.join('<th>%s</th>' % inline(h, terms) for h in head),
				''.join('<tr>%s</tr>' % ''.join('<td>%s</td>' % (inline(c, terms) if i else '<code>%s</code>' % html.escape(c)) for i, c in enumerate(r)) for r in body)))
			table.clear()
		if bullets:
			out.append('<ul>%s</ul>' % ''.join('<li>%s</li>' % inline(b, terms) for b in bullets))
			bullets.clear()
	for line in lines:
		if line.startswith('|'):
			table.append(line)
		elif line.startswith('- '):
			bullets.append(line[2:])
		else:
			flush()
			if line.strip() and line.strip() != '---':
				out.append('<p>%s</p>' % inline(line.strip(), terms))
	flush()
	return '\n'.join(out)


def cards_html(entries, terms):
	cards = []
	for e in entries:
		search = ' '.join([e['term'], plain(e['definition']), plain(e['confuse']), plain(e['replaces'])]).lower()
		confuse = confuse_html(e['confuse'], terms, e)
		old = chips(e['replaces'])
		cards.append('''<article class="term" id="%s" data-search="%s">
  <h4><a href="#%s">%s</a></h4>
  <p>%s</p>%s%s
</article>''' % (slug(e['term']), html.escape(search), slug(e['term']), html.escape(e['term']), inline(e['definition'], terms, e),
			'\n  <p class="confuse"><span class="lbl">Not</span> %s</p>' % confuse if confuse else '',
			'\n  <p class="replaces"><span class="lbl">Replaces</span> %s</p>' % old if old else ''))
	return '<div class="terms">\n%s\n</div>' % '\n'.join(cards) if cards else ''


def area_html(area, terms, level):
	"""One area: heading, paragraphs, its term cards, then its lists as nested areas with their own chips."""
	count = len(area['entries']) + sum(len(sub['entries']) for sub in area['lists'])
	parts = ['<h%d>%s <span class="count">%d</span></h%d>' % (level, html.escape(area['title']), count, level)]
	parts += ['<p>%s</p>' % inline(t, terms) for t in area['text']]
	if area['lists']:
		parts.append('<nav class="chips sub" aria-label="%s">%s</nav>' % (html.escape(area['title']), ''.join(
			'<a class="chip" href="#list-%s">%s <span>%d</span></a>' % (slug(sub['title']), html.escape(sub['title']), len(sub['entries'])) for sub in area['lists'])))
	parts.append(cards_html(area['entries'], terms))
	parts += [area_html(sub, terms, level + 1) for sub in area['lists']]
	# Lists get a prefix: several share their name with their parent term (Group flags, group flags).
	return '<section id="%s%s" class="area%s">\n%s\n</section>' % ('list-' if level > 2 else '', slug(area['title']), ' sub' if level > 2 else '', '\n'.join(p for p in parts if p))


def page(intro, rules, areas, index):
	terms = Terms(all_entries(areas))
	lede = next(l for l in intro if l.strip() and not l.startswith('#'))
	toc = ''.join('<a class="chip" href="#%s">%s <span>%d</span></a>' % (
		slug(a['title']), html.escape(a['title']), len(a['entries']) + sum(len(sub['entries']) for sub in a['lists'])) for a in areas)
	toc = '<a class="chip" href="#rules">Rules</a>' + toc + '<a class="chip" href="#renamed-from">Renamed from <span>%d</span></a>' % len(index)
	rows = ''.join('<tr data-search="%s"><td>%s</td><td>%s</td></tr>' % (
		html.escape((plain(old) + ' ' + ' '.join(ts)).lower()), '<span class="old">%s</span>' % inline(old, None),
		', '.join(terms.tag(terms.entry(t), html.escape(t)) for t in ts)) for old, ts in index)
	return TEMPLATE.format(lede=inline(lede, terms), toc=toc, rules=rules_html(rules, terms),
		areas='\n\n'.join(area_html(a, terms, 2) for a in areas), rows=rows, total=len(terms.by_key))


TERMS_TEMPLATE = r'''// Glossary term highlight and definition tooltip for the ISOM HTML pages.
// Generated by tools/build_glossary.py from docs/glossary.md. Edit the markdown and rebuild, never this file.
//
// GlossaryTerms.init({ href, mark, roots, skip }) adds the style and the tooltip to the page, then (unless mark is false)
// marks every glossary term in the text of `roots` elements, now and as the page adds content. `href` is the glossary
// page the terms link to: '' on the glossary itself, 'glossary.html' from site/docs/, '../docs/glossary.html' from
// site/research/, site/plans/, site/prototypes/ and site/explainers/.
(() => {
  // [term, anchor, definition], longest term first so "face link" wins over "face"
  const TERMS = __TERMS__;
  const ROOTS = 'p, li, dd, td, figcaption, blockquote, .note, .legend, .lede, [data-terms]';
  const SKIP = 'a, button, code, pre, kbd, samp, input, select, option, textarea, label, svg, canvas, h1, h2, h3, h4, h5, h6, ' +
    '.chip, .gt, [role="tooltip"], [data-tip], [data-no-terms], script, style';
  const byKey = new Map(TERMS.map(t => [t[0].toLowerCase(), t]));
  // A lowercase term also matches capitalised at the start of a sentence; a capitalised one (Cliff, ISOM) only as written.
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const alternatives = TERMS.map(([n]) => n[0] === n[0].toLowerCase() && n[0] !== n[0].toUpperCase() ? '[' + n[0] + n[0].toUpperCase() + ']' + esc(n.slice(1)) : esc(n));
  const pattern = new RegExp('(?<![\\w-])(?:' + alternatives.join('|') + ')(?:e?s)?(?![\\w-])', 'g');
  const lookup = text => { const k = text.toLowerCase(); return byKey.get(k) || byKey.get(k.slice(0, -1)) || byKey.get(k.slice(0, -2)); };

  const CSS = `
.gt { color: inherit; text-decoration: none; background: rgba(10, 127, 140, 0.08); border-bottom: 1px dotted rgba(10, 127, 140, 0.55);
  border-radius: 3px; padding: 0 2px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.gt:hover, .gt:focus-visible { border-bottom-style: solid; border-bottom-color: #0a7f8c; outline: none; }
#gloss-tip { position: fixed; z-index: 1000; max-width: min(340px, calc(100vw - 24px)); background: #ffffff; color: #1a1d2b;
  border: 1px solid #cdd1df; border-radius: 8px; box-shadow: 0 6px 24px rgba(20, 24, 40, 0.16); padding: 8px 12px;
  font: 0.85rem/1.5 "IBM Plex Sans", "Segoe UI", system-ui, sans-serif; text-align: left; pointer-events: none; }
#gloss-tip[hidden] { display: none; }
#gloss-tip b { display: block; font-family: "Chakra Petch", "Segoe UI", system-ui, sans-serif; font-weight: 600; margin-bottom: 2px; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .gt { background: rgba(69, 196, 209, 0.10); border-bottom-color: rgba(69, 196, 209, 0.55); }
  :root:not([data-theme="light"]) .gt:hover, :root:not([data-theme="light"]) .gt:focus-visible { border-bottom-color: #45c4d1; }
  :root:not([data-theme="light"]) #gloss-tip { background: #191c28; color: #e3e6f0; border-color: #2f3447; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5); }
}
:root[data-theme="dark"] .gt { background: rgba(69, 196, 209, 0.10); border-bottom-color: rgba(69, 196, 209, 0.55); }
:root[data-theme="dark"] .gt:hover, :root[data-theme="dark"] .gt:focus-visible { border-bottom-color: #45c4d1; }
:root[data-theme="dark"] #gloss-tip { background: #191c28; color: #e3e6f0; border-color: #2f3447; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5); }
`;

  let href = '', roots = ROOTS, skip = SKIP, tip;

  function markText(node) {
    const text = node.nodeValue;
    pattern.lastIndex = 0;
    let m, last = 0, frag = null;
    while ((m = pattern.exec(text))) {
      const t = lookup(m[0]);
      if (!t) continue;
      frag = frag || document.createDocumentFragment();
      frag.append(text.slice(last, m.index));
      const a = document.createElement('a');
      a.className = 'gt'; a.href = href + '#' + t[1]; a.dataset.gterm = t[0]; a.dataset.gdef = t[2]; a.textContent = m[0];
      frag.append(a);
      last = m.index + m[0].length;
    }
    if (!frag) return;
    frag.append(text.slice(last));
    node.replaceWith(frag);
  }

  // Marks the terms in every text node under `root` that sits in a roots element and outside every skip element.
  function mark(root) {
    const el = root.nodeType === 3 ? root.parentElement : root;
    if (!el || el.closest(skip)) return;
    const nodes = [];
    if (root.nodeType === 3) { if (el.closest(roots)) nodes.push(root); }
    else {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n =>
        n.nodeValue.trim() && n.parentElement && n.parentElement.closest(roots) && !n.parentElement.closest(skip) ? 1 : 2 });
      for (let n; (n = walker.nextNode());) nodes.push(n);
    }
    nodes.forEach(markText);
  }

  function showTip(a) {
    tip.firstChild.textContent = a.dataset.gterm; tip.lastChild.textContent = a.dataset.gdef; tip.hidden = false;
    const r = a.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px';
    tip.style.top = (r.bottom + 6 + h > innerHeight - 8 ? r.top - h - 6 : r.bottom + 6) + 'px';
  }

  function init(options = {}) {
    href = options.href ?? 'glossary.html';
    if (options.roots) roots = options.roots;
    if (options.skip) skip = SKIP + ', ' + options.skip;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    tip = document.createElement('div');
    tip.id = 'gloss-tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
    tip.append(document.createElement('b'), document.createElement('span'));
    document.body.append(tip);
    const hide = () => { tip.hidden = true; };
    document.addEventListener('mouseover', e => { const a = e.target.closest && e.target.closest('a.gt'); if (a) showTip(a); });
    document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('a.gt')) hide(); });
    document.addEventListener('focusin', e => { const a = e.target.closest && e.target.closest('a.gt'); if (a) showTip(a); else hide(); });
    document.addEventListener('focusout', hide);
    document.addEventListener('click', hide);
    addEventListener('scroll', hide, { passive: true, capture: true });
    addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
    if (options.mark === false) return;
    mark(document.body);
    // Content the page renders later (panels, notes, legends) is marked as it arrives. takeRecords() drops the
    // mutations marking itself makes.
    const observer = new MutationObserver(records => {
      for (const r of records) for (const n of r.addedNodes) if (n.isConnected && n !== tip && !tip.contains(n)) mark(n);
      observer.takeRecords();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.GlossaryTerms = { init, mark };
})();
'''


TEMPLATE = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Terrain &amp; Tileset Glossary</title>
<!-- Built by tools/build_glossary.py from docs/glossary.md. Edit the markdown, then rebuild. -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>
:root {{
  --bg: #eef0f6; --panel: #ffffff; --panel2: #e4e7f0; --fg: #1a1d2b; --muted: #5a6078; --line: #cdd1df;
  --accent: #b86a00; --link: #0a7f8c; --bad: #c0392b; --chip: #e9ecf4; --hl: #fff1c9;
  --font-display: "Chakra Petch", "Segoe UI", system-ui, sans-serif;
  --font-body: "IBM Plex Sans", "Segoe UI", system-ui, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, "SF Mono", Menlo, monospace;
}}
@media (prefers-color-scheme: dark) {{
  :root:not([data-theme="light"]) {{
    --bg: #11131c; --panel: #191c28; --panel2: #222636; --fg: #e3e6f0; --muted: #9aa0b8; --line: #2f3447;
    --accent: #f2a93b; --link: #45c4d1; --bad: #ff7b6b; --chip: #262a3b; --hl: #3a3220;
    color-scheme: dark;
  }}
}}
:root[data-theme="dark"] {{
  --bg: #11131c; --panel: #191c28; --panel2: #222636; --fg: #e3e6f0; --muted: #9aa0b8; --line: #2f3447;
  --accent: #f2a93b; --link: #45c4d1; --bad: #ff7b6b; --chip: #262a3b; --hl: #3a3220;
  color-scheme: dark;
}}
* {{ box-sizing: border-box; }}
html {{ scroll-behavior: smooth; }}
body {{
  margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.6 var(--font-body);
  padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px));
}}
main {{ max-width: 1040px; margin: 0 auto; padding-block: 40px 80px; display: grid; gap: 48px; }}
h1, h2, h3 {{ font-family: var(--font-display); line-height: 1.15; margin: 0; text-wrap: balance; }}
h1 {{ font-size: clamp(1.9rem, 5vw, 2.9rem); font-weight: 700; letter-spacing: 0.01em; }}
h2 {{ font-size: 1.55rem; font-weight: 600; }}
h2 .count {{ font-family: var(--font-mono); font-size: 0.8rem; color: var(--muted); font-weight: 400; vertical-align: middle; }}
p {{ margin: 0; }}
ul {{ margin: 0; padding-left: 1.3em; display: grid; gap: 6px; }}
a {{ color: var(--link); text-underline-offset: 2px; }}
code {{ font-family: var(--font-mono); font-size: 0.86em; background: var(--chip); padding: 1px 5px; border-radius: 4px; overflow-wrap: anywhere; }}
strong {{ font-weight: 600; }}
.eyebrow {{ font-family: var(--font-mono); font-size: 0.75rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }}
.hero {{ display: grid; gap: 14px; }}
.hero .lede {{ font-size: 1.05rem; color: var(--muted); max-width: 72ch; }}
.bar {{
  position: sticky; top: 0; z-index: 5; background: var(--bg); padding: 12px 0; margin-bottom: -36px;
  display: grid; gap: 10px; border-bottom: 1px solid var(--line);
}}
.search {{ display: flex; gap: 10px; align-items: center; }}
.search input {{
  flex: 1; min-width: 0; font: 1rem var(--font-body); color: var(--fg); background: var(--panel);
  border: 1px solid var(--line); border-radius: 8px; padding: 9px 12px;
}}
.search input:focus {{ outline: 2px solid var(--accent); outline-offset: 1px; }}
.search .status {{ font-family: var(--font-mono); font-size: 0.8rem; color: var(--muted); white-space: nowrap; }}
.chips {{ display: flex; gap: 6px; overflow-x: auto; scrollbar-width: thin; padding-bottom: 2px; }}
.chip {{
  font-family: var(--font-mono); font-size: 0.78rem; white-space: nowrap; text-decoration: none; color: var(--fg);
  background: var(--panel); border: 1px solid var(--line); border-radius: 999px; padding: 3px 10px;
}}
.chip span {{ color: var(--muted); }}
.chip:hover {{ border-color: var(--accent); }}
section {{ display: grid; gap: 16px; min-width: 0; scroll-margin-top: 120px; }}
.terms {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px; }}
.term {{
  background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px;
  display: grid; gap: 8px; align-content: start; scroll-margin-top: 120px; min-width: 0;
}}
.term:target {{ border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }}
.term h4 {{ font-family: var(--font-display); font-size: 1.08rem; font-weight: 600; margin: 0; line-height: 1.2; }}
.term h4 a {{ color: var(--fg); text-decoration: none; }}
.term h4 a:hover {{ color: var(--accent); }}
h3 {{ font-size: 1.2rem; font-weight: 600; }}
h3 .count {{ font-family: var(--font-mono); font-size: 0.75rem; color: var(--muted); font-weight: 400; vertical-align: middle; }}
section.sub {{ gap: 12px; }}
.chips.sub {{ flex-wrap: wrap; overflow: visible; }}
.term p {{ font-size: 0.93rem; overflow-wrap: anywhere; }}
.term .confuse, .term .replaces {{ font-size: 0.85rem; color: var(--muted); }}
.lbl {{
  font-family: var(--font-mono); font-size: 0.68rem; letter-spacing: 0.08em; text-transform: uppercase;
  color: var(--accent); margin-right: 4px;
}}
.old {{
  display: inline-block; font-size: 0.82rem; color: var(--muted); background: var(--chip); border-radius: 4px;
  padding: 0 6px; margin: 2px 4px 2px 0; text-decoration: line-through; text-decoration-color: var(--bad);
}}
.old code {{ background: none; padding: 0; }}
[hidden] {{ display: none !important; }}
footer {{ color: var(--muted); font-size: 0.85rem; border-top: 1px solid var(--line); padding-top: 16px; }}
</style>
</head>
<body>
<main>
<header class="hero">
  <p class="eyebrow">StarCraft terrain &amp; tilesets · PyMS</p>
  <h1>Terrain &amp; Tileset Glossary</h1>
  <p class="lede">{lede}</p>
</header>

<div class="bar">
  <div class="search">
    <input id="q" type="search" placeholder="Search terms, definitions and older names…" aria-label="Search the glossary" autocomplete="off">
    <span class="status" id="status">{total} terms</span>
  </div>
  <nav class="chips" aria-label="Sections">{toc}</nav>
</div>

<section id="rules">
<h2>Rules</h2>
{rules}
</section>

{areas}

<section id="renamed-from">
<h2>Renamed from</h2>
<p>Every older name, and the term to use instead. Where a name had several meanings, each is listed.</p>
<div class="table-wrap"><table>
<thead><tr><th>Older name</th><th>Use instead</th></tr></thead>
<tbody>{rows}</tbody>
</table></div>
</section>

<p class="empty" id="empty" hidden>No term matches.</p>

<script src="../assets/glossary-terms.js"></script>
<script>GlossaryTerms.init({{ href: '', mark: false }});</script>
<footer>Built from <code>docs/glossary.md</code> by <code>tools/build_glossary.py</code>. The markdown is the source; edit it and rebuild.</footer>
</main>
<script>
(() => {{
  const q = document.getElementById('q'), status = document.getElementById('status'), empty = document.getElementById('empty');
  const terms = [...document.querySelectorAll('.term')], rows = [...document.querySelectorAll('#renamed-from tbody tr')];
  const areas = [...document.querySelectorAll('section.area')], rules = document.getElementById('rules'), renamed = document.getElementById('renamed-from');
  function apply() {{
    const words = q.value.toLowerCase().split(/\\s+/).filter(Boolean);
    const hit = el => words.every(w => el.dataset.search.includes(w));
    let n = 0;
    for (const t of terms) {{ const on = hit(t); t.hidden = !on; if (on) n++; }}
    let r = 0;
    for (const row of rows) {{ const on = hit(row); row.hidden = !on; if (on) r++; }}
    for (const a of areas) a.hidden = !a.querySelector('.term:not([hidden])');
    rules.hidden = words.length > 0;
    renamed.hidden = r === 0;
    empty.hidden = n + r > 0;
    status.textContent = words.length ? `${{n}} terms · ${{r}} older names` : `${{terms.length}} terms`;
  }}
  q.addEventListener('input', apply);
  document.addEventListener('click', e => {{
    const a = e.target.closest('a[href^="#"]');
    if (a && q.value) {{ q.value = ''; apply(); }}
  }});
}})();
</script>
</body>
</html>
'''


def main():
	with open(MD, encoding='utf-8') as f:
		md = f.read()
	intro, rules, areas = parse(md)
	index = renamed(areas)
	md = write_index(md, index)
	with open(MD, 'w', encoding='utf-8') as f:
		f.write(md)
	os.makedirs(os.path.dirname(OUT), exist_ok=True)
	with open(OUT, 'w', encoding='utf-8') as f:
		f.write(page(intro, rules, areas, index))
	terms = sorted(all_entries(areas), key=lambda e: len(e['term']), reverse=True)
	with open(TERMS_JS, 'w', encoding='utf-8') as f:
		f.write(TERMS_TEMPLATE.replace('__TERMS__', json.dumps([[e['term'], slug(e['term']), Terms.tip(e)] for e in terms], ensure_ascii=False)))
	print('%d terms, %d older names -> %s' % (len(all_entries(areas)), len(index), os.path.relpath(OUT)))


if __name__ == '__main__':
	main()

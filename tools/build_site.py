"""Builds site/, the folder GitHub Pages serves. Everything in site/ is generated: edit the sources, then rebuild.

- glossary:     docs/glossary.md -> site/docs/glossary.html + site/assets/glossary-terms.js (build_glossary.py)
- docs:         README.md -> site/index.html and every other <dir>/*.md -> site/<dir>/<name>.html (src/docs_template.html),
                for <dir> in docs/ (reference), research/ (studies) and plans/ (proposals), plus research/images/ ->
                site/research/images/
- explainers:   src/explainers/*.html (hand-written) -> site/explainers/
- navigator, painter, shapes, group_layout: the prototype pages in site/prototypes/, each a single file with its
                sources (src/prototypes/<page>/, src/core.js) and data (data/generated/) inlined

Usage: python3 build_site.py [part ...]   (all parts by default, in the order above)
"""
import html
import json
import os
import posixpath
import re
import shutil
import sys

from markdown_it import MarkdownIt
from mdit_py_plugins.anchors import anchors_plugin

import build_glossary

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SITE = os.path.join(ROOT, 'site')
MARKDOWN_FOLDERS = ('docs', 'research', 'plans')


def read(path):
	with open(os.path.join(ROOT, path), encoding='utf-8') as f:
		return f.read()


def write(path, text):
	out = os.path.join(SITE, path)
	os.makedirs(os.path.dirname(out), exist_ok=True)
	with open(out, 'w', encoding='utf-8') as f:
		f.write(text)
	print('%9d  site/%s' % (len(text), path))


# ---- markdown pages ----

def markdown_pages():
	"""Repo path of each markdown source -> its path in site/."""
	pages = {'README.md': 'index.html'}
	for folder in MARKDOWN_FOLDERS:
		for name in sorted(os.listdir(os.path.join(ROOT, folder))):
			if name.endswith('.md'):
				pages[folder + '/' + name] = folder + '/' + name[:-3] + '.html'
	return pages


def served_path(target, pages):
	"""Where the repo file `target` is served from in site/, or None if it isn't."""
	if target in pages:
		return pages[target]
	for prefix, served in (('site/', ''), ('src/explainers/', 'explainers/'), ('research/images/', 'research/images/')):
		if target.startswith(prefix):
			return served + target[len(prefix):]
	return None


def site_href(href, source, pages):
	"""Rewrites a link in the markdown file `source` (written for browsing the repo) to work from its built page."""
	if re.match(r'[a-z][a-z0-9+.-]*:|#|/', href):
		return href
	path, hash_, anchor = href.partition('#')
	target = posixpath.normpath(posixpath.join(posixpath.dirname(source), path))
	served = served_path(target, pages)
	if served is None:
		print('  warning: %s links to %s, which is not part of the site' % (source, href))
		return href
	return posixpath.relpath(served, posixpath.dirname(pages[source]) or '.') + hash_ + anchor


def render(source, pages, md):
	tokens = md.parse(read(source))
	title, toc = None, []
	for i, token in enumerate(tokens):
		if token.type == 'heading_open':
			text = tokens[i + 1].content
			if token.tag == 'h1' and title is None:
				title = text
			elif token.tag == 'h2':
				toc.append((token.attrs['id'], text))
		for child in token.children or ():
			for attr in ('href', 'src'):
				if child.attrs.get(attr):
					child.attrs[attr] = site_href(child.attrs[attr], source, pages)
	body = md.renderer.render(tokens, md.options, {})
	body = body.replace('<table>', '<div class="table-wrap"><table>').replace('</table>', '</table></div>')
	if len(toc) > 2:
		items = ''.join('<li><a href="#%s">%s</a></li>' % (anchor, md.renderInline(text)) for anchor, text in toc)
		nav = '<nav class="toc" aria-label="Contents"><ul>%s</ul></nav>' % items
		# after the title and the first paragraph that follows it
		body = re.sub(r'(</h1>\s*(?:<p>.*?</p>\s*)?)', lambda m: m.group(1) + nav + '\n', body, count=1, flags=re.S)
	page = pages[source]
	root = posixpath.relpath('.', posixpath.dirname(page) or '.') + '/'
	root = '' if root == './' else root
	crumbs = 'BWTilesets' if page == 'index.html' else '<a href="%sindex.html">BWTilesets</a> / %s' % (root, html.escape(title or source))
	return (read('src/docs_template.html')
		.replace('__TITLE__', html.escape(title or source))
		.replace('__SOURCE__', source)
		.replace('__CRUMBS__', crumbs)
		.replace('__ROOT__', root)
		.replace('__BODY__', body))


def build_docs():
	md = MarkdownIt('commonmark', {'html': True}).enable(['table', 'strikethrough']).use(anchors_plugin, max_level=4)
	pages = markdown_pages()
	for source, page in pages.items():
		if source != 'docs/glossary.md':  # built by build_glossary.py
			write(page, render(source, pages, md))
	shutil.copytree(os.path.join(ROOT, 'research', 'images'), os.path.join(SITE, 'research', 'images'), dirs_exist_ok=True)


def build_explainers():
	for name in sorted(os.listdir(os.path.join(ROOT, 'src', 'explainers'))):
		write('explainers/' + name, read('src/explainers/' + name))


# ---- prototype pages ----

def core():
	# core.js is also a node module; the pages inline it, so its export guard is commented out
	return read('src/core.js').replace('if (typeof module', '/* node */ if (typeof module')


def glossary_terms():
	return read('site/assets/glossary-terms.js')


def build_navigator():
	d = 'src/prototypes/navigator/'
	ui = read(d + 'overview.js').replace('if (typeof module', '/* node */ if (typeof module') + '\n' + read(d + 'views.js') + '\n' + read(d + 'nav.js')
	page = read(d + 'template.html').replace('__CORE__', core()).replace('__UI__', ui) \
		.replace('__DATA__', read('data/generated/data_all.js') + '\nconst SAMPLES = ' + read('data/generated/samples.json') + ';')
	write('prototypes/TerrainNavigator.html', page.replace('__GLOSSARY__', glossary_terms()))


def build_painter():
	d = 'src/prototypes/painter/'
	page = read(d + 'painter_template.html').replace('__CORE__', core()) \
		.replace('__DATA__', read('data/generated/data_all.js') + '\nconst SAMPLES = ' + read('data/generated/samples.json') + ';') \
		.replace('__APP__', read(d + 'painter.js'))
	write('prototypes/IsomSamplePainter.html', page.replace('__GLOSSARY__', glossary_terms()))


# Brush samples exported from the Brush Sample Painter (data/maps/), shown on the Shape Templates Pattern tab. Their
# brushes are replaced by placeholders so they replay on any transition: the painter's base brush (its `field` key)
# becomes the transition's outer brush ('o'), the painted brush its inner brush ('i').
PATTERNS = [
	('Badlands High Dirt brush sample', 'isom-badlands-High_Dirt-28x19.json'),
]


def build_shapes():
	def pattern(title, name):
		p = json.loads(read('data/maps/' + name))
		placeholder = {p['field']: 'o', p['brush']: 'i'}
		return {'title': title, 'w': p['w'], 'h': p['h'], 'steps': [[x, y, placeholder[b]] for stroke in p['strokes'] for x, y, b in stroke]}
	patterns = 'const PATTERNS = %s;' % json.dumps([pattern(*p) for p in PATTERNS], separators=(',', ':'))
	d = 'src/prototypes/shapes/'
	page = read(d + 'shapes_template.html').replace('__CORE__', core()) \
		.replace('__DATA__', read('data/generated/data_all.js') + '\n' + patterns).replace('__APP__', read(d + 'shapes.js'))
	write('prototypes/ShapeTemplates.html', page.replace('__GLOSSARY__', glossary_terms()))


def build_group_layout():
	# group_layout_data.js is written by cv5_group_layout.py
	page = read('src/prototypes/group_layout/group_layout_template.html').replace('/*__DATA__*/', read('data/generated/group_layout_data.js'))
	write('prototypes/CV5GroupLayout.html', page.replace('__GLOSSARY__', glossary_terms()))


PARTS = {
	'glossary': build_glossary.main,
	'docs': build_docs,
	'explainers': build_explainers,
	'navigator': build_navigator,
	'painter': build_painter,
	'shapes': build_shapes,
	'group_layout': build_group_layout,
}

if __name__ == '__main__':
	parts = sys.argv[1:] or list(PARTS)
	unknown = [p for p in parts if p not in PARTS]
	if unknown:
		sys.exit('Unknown part(s): %s. Parts: %s' % (', '.join(unknown), ', '.join(PARTS)))
	for part in parts:
		PARTS[part]()

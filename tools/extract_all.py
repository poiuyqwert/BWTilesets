import struct, json, os, sys, io, base64
from PIL import Image
# Reads the tileset files (CV5, VX4, VR4, WPE) and ../data/tables.json, writes ../data/generated/data_all.js.
# Usage: python3 extract_all.py [<tileset dir> [png]]   (tileset dir defaults to TILESET_DIR; art is WebP unless 'png')
D = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('TILESET_DIR')
if not D: sys.exit('Usage: python3 extract_all.py <tileset dir> (or set TILESET_DIR)')
TS = [('badlands','Badlands','Badlands',2),('platform','Space','Space Platform',3),('install','Installation','Installation',3),('ashworld','Ashworld','Ashworld',2),
      ('jungle','Jungle','Jungle',8),('Desert','Desert','Desert',8),('Ice','Arctic','Ice',2),('Twilight','Twilight','Twilight',2)]
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
tables = json.load(open(os.path.join(DATA, 'tables.json')))
def find(base, ext):
    for n in os.listdir(D):
        if n.lower() == (base+'.'+ext).lower(): return os.path.join(D, n)
out = {}
fmt = sys.argv[2] if len(sys.argv) > 2 else 'webp'
total = 0
for base, tbl, label, default in TS:
    cv5 = open(find(base,'cv5'),'rb').read(); vx4 = open(find(base,'vx4'),'rb').read(); vr4 = open(find(base,'vr4'),'rb').read(); wpe = open(find(base,'wpe'),'rb').read()
    n = min(1024, len(cv5)//52)
    groups = [struct.unpack_from('<26H', cv5, i*52) for i in range(n)]
    used, idx = [], {}
    for g in groups:
        if g[0] > 1:
            for m in g[10:]:
                if m and m not in idx: idx[m] = len(used); used.append(m)
    pal = []
    for i in range(256): pal += list(wpe[i*4:i*4+3])
    COLS = 64; rows = (len(used)+COLS-1)//COLS
    img = Image.new('P', (COLS*32, rows*32)); img.putpalette(pal); px = img.load()
    for a, m in enumerate(used):
        ox, oy = (a % COLS)*32, (a//COLS)*32
        for mi in range(16):
            v = struct.unpack_from('<H', vx4, (m*16+mi)*2)[0]; flip, rid = v & 1, v >> 1
            mx, my = (mi % 4)*8, (mi//4)*8; base_ = rid*64
            for y in range(8):
                row = vr4[base_+y*8: base_+y*8+8]
                for x in range(8): px[ox+mx+x, oy+my+y] = row[7-x if flip else x]
    buf = io.BytesIO()
    if fmt == 'webp': img.convert('RGB').save(buf, 'WEBP', lossless=True, method=6); mime = 'image/webp'
    else: img.save(buf, 'PNG', optimize=True); mime = 'image/png'
    b = buf.getvalue(); total += len(b)
    out[base] = {'label': label, 'table': tbl, 'default': default, 'cols': COLS, 'atlasIds': used,
                 'groups': [[g[0], g[2], g[3], g[4], g[5], g[6], g[7], g[8], g[9], [idx[m] if m else -1 for m in g[10:]]] if g[0] > 1 else None for g in groups],
                 'flags': [g[1] for g in groups],
                 'atlas': f'data:{mime};base64,' + base64.b64encode(b).decode()}
    print(base, len(used), 'megatiles', len(b), 'bytes')
js = 'const TILESETS = ' + json.dumps(out, separators=(',',':')) + ';\nconst TABLES = ' + json.dumps(tables, separators=(',',':')) + ';\n'
open(os.path.join(DATA, 'generated', 'data_all.js'),'w').write(js)
print('total image bytes', total, 'js bytes', len(js))

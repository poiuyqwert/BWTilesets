# Rebuilds each tileset's adjacency map (Chkdraft's `terrainTypeMap`) from CV5 links alone and compares it with the
# hardcoded one. Rule: a brush neighbours every transition that uses it; a transition neighbours its two brushes and every
# transition that shares a brush with it. Prints per-tileset differences (as sets and as expanded first-step tables).
# Usage: python3 derive_adjacency.py <tileset dir>   (or set TILESET_DIR; the folder of tileset files extracted from the game MPQs)
import json,struct,os,sys
from collections import deque
tdir=next((a for a in sys.argv[1:] if not a.startswith('-')),os.environ.get('TILESET_DIR'))
if not tdir: sys.exit('Usage: python3 derive_adjacency.py <tileset dir> (or set TILESET_DIR)')
T=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data','tables.json')))
# keyed by the tables.json table names (Chkdraft's: Space, Arctic); NAMES gives the names printed
files={'Badlands':'badlands','Space':'platform','Installation':'install','Ashworld':'ashworld','Jungle':'jungle','Desert':'Desert','Arctic':'Ice','Twilight':'Twilight'}
NAMES={'Space':'Space Platform','Arctic':'Ice'}
def cv5(name):
    for f in os.listdir(tdir):
        if f.lower()==name.lower()+'.cv5': d=open(os.path.join(tdir,f),'rb').read(); return [struct.unpack_from('<10H',d,i*52) for i in range(min(1024,len(d)//52))]
def parse(c):
    adj={};i=0
    while c[i]!=0:
        t=c[i];i+=1;l=[]
        while c[i]!=0: l.append(c[i]);i+=1
        adj[t]=l;i+=1
    return adj
def expand(adj,N):
    # the first-step table: N x N, entry (from, to) is the first terrain type on the shortest path
    tmp={k:v for k,v in adj.items()}; m=[0]*N*N
    for i in range(N-1,-1,-1):
        row=[0]*N;q=deque([i]);m[N*i+i]=i
        while q:
            d=q.popleft()
            for t in tmp.get(d,[]):
                if m[i*N+t]==0:
                    nv=t if row[d]==0 else row[d]; q.append(t); m[i*N+t]=nv; row[t]=nv
    return m
for ts,fn in files.items():
    types=T[ts]['types']; N=len(types); adj=parse(T[ts]['adjacency'])
    g=cv5(fn)
    brushes=[t['index'] for t in types[1:N//2+1] if t['isomValue']]
    trans=[t['index'] for t in types[N//2+1:] if t['isomValue']]
    link2brush={}
    for b in brushes:
        grp=next(x for x in g[::2] if x[0]==b); link2brush[grp[2]]=b
    tr_brushes={};oi={}
    for tr in trans:
        soft={l for x in g[::2] if x[0]==tr for l in x[2:6] if 0<l<=48}
        tr_brushes[tr]=sorted(link2brush[l] for l in soft if l in link2brush)
        G=[x for x in g[::2] if x[0]==tr]
        o=[x[2] for x in G if x[4]==51 and x[5]==51 and 0<x[2]<=48 and x[7]==0]
        n=[x[4] for x in G if x[2]==51 and x[3]==51 and 0<x[4]<=48]
        oi[tr]=(link2brush.get(o[0]) if o else None, link2brush.get(n[0]) if n else None)
    # rule
    derived={}
    for b in brushes: derived[b]={tr for tr in trans if b in tr_brushes[tr]}
    for tr in trans: derived[tr]=set(tr_brushes[tr])|{o for o in trans if o!=tr and set(tr_brushes[o])&set(tr_brushes[tr])}
    hard={k:set(v) for k,v in adj.items()}
    diffs=[(k,sorted(derived.get(k,set())-hard.get(k,set())),sorted(hard.get(k,set())-derived.get(k,set()))) for k in sorted(set(derived)|set(hard)) if derived.get(k,set())!=hard.get(k,set())]
    print(f'== {NAMES.get(ts,ts)} N={N} brushes={len(brushes)} transitions={len(trans)} brushes per transition:', {tr:tr_brushes[tr] for tr in trans})
    print('   set diffs (key, extra-in-derived, missing-from-derived):', diffs)
    asym=[(a,b) for a,l in adj.items() for b in l if a not in adj.get(b,[])]
    print('   outer/inner brush:',{tr:oi[tr] for tr in trans}, '\n   names:',{t['index']:t['name'] for t in types if t['name']})
    print('   asymmetric hardcoded entries:', asym)
    # expanded comparisons
    mh=expand(adj,N)
    srt={k:sorted(v) for k,v in adj.items()}
    ms=expand(srt,N)
    md=expand({k:sorted(v) for k,v in derived.items()},N)
    cnt=lambda a,b:[(i//N,i%N,a[i],b[i]) for i in range(N*N) if a[i]!=b[i]]
    print('   order-sensitivity (hardcoded vs same sets sorted):', len(cnt(mh,ms)), cnt(mh,ms)[:6])
    print('   derived vs hardcoded first-step table cells differing:', len(cnt(mh,md)), cnt(mh,md)[:8])

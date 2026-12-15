const {I,ctx}=require('./ctx.js'), O=require('../src/prototypes/navigator/overview.js');
function rng(s){return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
const only = process.argv[2];
for (const [k, ts] of Object.entries(ctx.TILESETS)) {
  if (only && k !== only) continue;
  const tb=ctx.TABLES[ts.table]; const T=I.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
  const trs=Object.values(T.transitions); const nb={}; for(const b of T.brushes) nb[b.index]=[];
  for(const tr of trs){nb[tr.outer].push(tr.inner); nb[tr.inner].push(tr.outer);}
  const root=T.brushes.reduce((a,b)=>nb[b.index].length>nb[a.index].length?b:a).index;
  const ch={}; const seen=new Set([root]); const q=[root]; ch[root]=[];
  while(q.length){const n=q.shift(); for(const o of nb[n].sort((a,b)=>T.types[a].sort-T.types[b].sort)) if(!seen.has(o)){seen.add(o);ch[n].push(o);ch[o]=[];q.push(o);}}
  const {map:om}=O.build(I,T,ch,root);
  // groups (even index) appearing in the overview map
  const inMap=new Set(); for(const t of om.tiles) inMap.add((t>>4)&~1);
  // groups reachable by painting: random strokes over many maps
  const reach=new Set(), firstSeen=[]; let strokes=0;
  const brushes=T.brushes.map(b=>b.index);
  for(let run=0; run<60; run++){
    const r=rng(1000+run*7919);
    const m=new I.IsomMap(T,40,30,brushes[Math.floor(r()*brushes.length)],run+1);
    for(const t of m.tiles) reach.add((t>>4)&~1);
    for(let s=0;s<250;s++){
      const b=brushes[Math.floor(r()*brushes.length)];
      let x=Math.floor(r()*m.w), y=Math.floor(r()*m.h); if((x+y)%2) x=(x+1)%m.w; if((x+y)%2) continue;
      const size=1+Math.floor(r()*3);
      for(let dx=-size;dx<=size;dx++)for(let dy=-size;dy<=size;dy++){const xx=x+dx-dy, yy=y+dx+dy; if(m.inBounds(xx,yy)&&(xx+yy)%2===0) m.place(xx,yy,b);}
      strokes++;
      const before=reach.size; for(const t of m.tiles) reach.add((t>>4)&~1); if(reach.size>before) firstSeen.push(strokes);
    }
  }
  reach.delete(0); inMap.delete(0);
  const terrain=[]; for(let g=2; g<T.groups.length; g+=2) if(T.groups[g].type>1) terrain.push(g);
  const notInMap=[...reach].filter(g=>!inMap.has(g)).sort((a,b)=>a-b);
  const never=terrain.filter(g=>!reach.has(g));
  console.log(`${k}: tile pairs ${terrain.length}; reached by painting ${reach.size} (last new one at stroke ${firstSeen[firstSeen.length-1]} of ${strokes}); in overview map ${inMap.size}; not in overview map ${notInMap.length}; never reached ${never.length} ${JSON.stringify(never.slice(0,12))}`);
  const mt={}; for(const g of notInMap){const t=T.groups[g].type; mt[t]=(mt[t]||0)+1;} console.log('   not in overview map, by terrain type', JSON.stringify(mt));
}

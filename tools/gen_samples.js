// Offline: for every brush, a small generated brush sample that shows every tile pair of its brush and parent transition.
// Output samples.json: { tileset: { brush: { parent, tt, w, h, strokes: [[x, y, brush], ...], pieces } } } (pieces: the
// parent transition's tile pairs it shows; the file keeps that key)
const fs=require('fs'), path=require('path'); const {I,ctx}=require('./ctx.js');
function rng(s){s=s>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
const FW=24, FH=18; // candidate map (map tiles)
const groupsOf=(m)=>{const s=new Set(); for(const t of m.tiles) s.add((t>>4)&~1); return s;};
function stroke(m, x, y, size, b){ for(let dx=-size;dx<=size;dx++)for(let dy=-size;dy<=size;dy++){const xx=x+dx-dy, yy=y+dx+dy; if(m.inBounds(xx,yy)&&(xx+yy)%2===0) m.place(xx,yy,b);} }
function placements(size){const out=[]; for(let dx=-size;dx<=size;dx++)for(let dy=-size;dy<=size;dy++) out.push([dx-dy,dx+dy]); return out;}
function model(T){
  const trs=Object.values(T.transitions); const nb={}; for(const b of T.brushes) nb[b.index]=[];
  for(const tr of trs){nb[tr.outer].push({tr,other:tr.inner}); nb[tr.inner].push({tr,other:tr.outer});}
  const root=T.brushes.reduce((a,b)=>nb[b.index].length>nb[a.index].length?b:a).index;
  const parent={}, parentTransition={}; const seen=new Set([root]); const q=[root];
  while(q.length){const n=q.shift(); for(const {tr,other} of nb[n].slice().sort((a,b)=>T.types[a.other].sort-T.types[b.other].sort)) if(!seen.has(other)){seen.add(other);parent[other]=n;parentTransition[other]=tr;q.push(other);}}
  return {nb, root, parent, parentTransition};
}
// one candidate painting: list of diamond placements relative to the map centre; evaluated on a fresh map of the base brush P
function evalCandidate(T, P, steps, seed){
  const m=new I.IsomMap(T,FW,FH,P,seed); const cx=6, cy=8;
  for(const [x,y,b] of steps) if(m.inBounds(cx+x,cy+y)) m.place(cx+x,cy+y,b);
  return m;
}
function gen(T, mdl, B, seedBase){
  const P=mdl.parent[B], tr=mdl.parentTransition[B], tt=tr.index;
  const extras=[...new Set([...mdl.nb[B].map(o=>o.other), ...mdl.nb[P].map(o=>o.other)])].filter(x=>x!==B&&x!==P);
  const r=rng(seedBase);
  const want=g=>T.groups[g].type===tt||T.groups[g].type===B;
  const base=groupsOf(new I.IsomMap(T,FW,FH,P,1));
  const cands=[];
  const add=(steps)=>{steps=steps.filter(([x,y])=>x+6>=0&&y+8>=0&&x+6<FW/2+1&&y+8<FH+1); const m=evalCandidate(T,P,steps,3); const got=new Set([...groupsOf(m)].filter(g=>g&&want(g))); 
    // footprint: map tiles whose CV5 group differs from the base brush's
    let x0=1e9,y0=1e9,x1=-1,y1=-1; for(let y=0;y<FH;y++)for(let x=0;x<FW;x++){const g=(m.tiles[y*FW+x]>>4)&~1; if(!base.has(g)){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}}
    if(x1<0||x0<=1||y0<=1||x1>=FW-2||y1>=FH-2) return; // touches the border: skip
    // keep only strokes inside the footprint, so a packed candidate never reaches its neighbours; reject if that changes the result
    const kept=steps.filter(([x,y])=>{const tx=2*(x+6), ty=y+8; return tx>=x0-1&&tx<=x1+1&&ty>=y0-1&&ty<=y1+1;});
    if(kept.length<steps.length){const m2=evalCandidate(T,P,kept,3); const got2=new Set([...groupsOf(m2)].filter(g=>g&&want(g))); if(got2.size!==got.size||[...got].some(g=>!got2.has(g))) return;
      let a=1e9,b=1e9,c=-1,d=-1; for(let y=0;y<FH;y++)for(let x=0;x<FW;x++){const g=(m2.tiles[y*FW+x]>>4)&~1; if(!base.has(g)){a=Math.min(a,x);c=Math.max(c,x);b=Math.min(b,y);d=Math.max(d,y);}}
      if(a!==x0||b!==y0||c!==x1||d!==y1) return;}
    cands.push({steps:kept, got, box:[x0,y0,x1,y1], area:(x1-x0+1)*(y1-y0+1)});};
  for(let i=0;i<+(process.env.N||2000);i++){
    const steps=[]; const n=1+Math.floor(r()*6);
    for(let s=0;s<n;s++){
      const pick=r(); const b= s===0 ? B : pick<0.55 ? B : pick<0.8 ? P : (extras.length? extras[Math.floor(r()*extras.length)] : B);
      let ox=Math.floor(r()*7)-3, oy=Math.floor(r()*7)-3; if((ox+oy)%2) oy+= oy<3?1:-1;
      const size=Math.floor(r()*3);
      for(const [dx,dy] of placements(size)) steps.push([ox+dx,oy+dy,b]);
    }
    add(steps);
  }
  for(const X of extras) for(let i=0;i<+(process.env.NX||250);i++){
    const steps=[]; const n=2+Math.floor(r()*5);
    for(let s=0;s<n;s++){
      const pick=r(); const b= s===0 ? (r()<0.5 ? B : X) : pick<0.45 ? B : pick<0.6 ? P : X;
      let ox=Math.floor(r()*7)-3, oy=Math.floor(r()*7)-3; if((ox+oy)%2) oy+= oy<3?1:-1;
      const size=Math.floor(r()*3);
      for(const [dx,dy] of placements(size)) steps.push([ox+dx,oy+dy,b]);
    }
    add(steps);
  }
  // every tile pair the CV5 defines for this transition (and the brush itself); hunt down any the candidates above did not show
  const required=T.groups.map((_,i)=>i).filter(i=>i>0&&i%2===0&&want(i));
  const found=()=>{const f=new Set(); for(const c of cands) for(const g of c.got) f.add(g); return f;};
  let f=found(); const pool=[B,P,...extras];
  for(let tries=0; tries<+(process.env.NH||30000) && required.some(g=>!f.has(g)); tries++){
    const steps=[]; const n=1+Math.floor(r()*6);
    const m=new I.IsomMap(T,FW,FH,P,3);
    for(let s=0;s<n;s++){const b=pool[Math.floor(r()*pool.length)]; let ox=Math.floor(r()*7)-3, oy=Math.floor(r()*7)-3; if((ox+oy)%2) oy+= oy<3?1:-1; const size=Math.floor(r()*r()*3);
      for(const [dx,dy] of placements(size)) steps.push([ox+dx,oy+dy,b]);}
    for(const [x,y,b] of steps) if(m.inBounds(6+x,8+y)) m.place(6+x,8+y,b);
    if(![...groupsOf(m)].some(g=>want(g)&&!f.has(g))) continue;
    const before=cands.length; add(steps); if(cands.length>before) f=found();
  }
  const target=found();
  // greedy cover, preferring small candidates
  const chosen=[]; const have=new Set();
  while(true){let best=null,bs=0; for(const c of cands){let n=0; for(const g of c.got) if(!have.has(g)) n++; if(!n) continue; const s=n/Math.sqrt(c.area); if(s>bs){bs=s;best=c;}}
    if(!best) break; chosen.push(best); for(const g of best.got) have.add(g);}
  // drop redundant ones
  for(let i=chosen.length-1;i>=0;i--){const rest=new Set(); chosen.forEach((c,j)=>{if(j!==i) for(const g of c.got) rest.add(g);}); if([...chosen[i].got].every(g=>rest.has(g))) chosen.splice(i,1);}
  return {P, tt, target, chosen};
}
// pack the chosen candidates into one map, verify the union survives, widen the gaps if not
function pack(T, P, chosen, target, want){
  for(let gap=2; gap<=8; gap+=2){
    const items=chosen.map(c=>({c,w:c.box[2]-c.box[0]+1,h:c.box[3]-c.box[1]+1})).sort((a,b)=>b.h-a.h);
    const total=items.reduce((a,i)=>a+(i.w+gap)*(i.h+gap),0);
    const maxW=Math.max(...items.map(i=>i.w+gap), Math.ceil(Math.sqrt(total*2)));
    let x=gap, y=gap, rowH=0, W=0;
    for(const it of items){ if(x+it.w+gap>maxW+gap && x>gap){x=gap;y+=rowH+gap;rowH=0;}
      it.tx=x; it.ty=y; x+=it.w+gap; rowH=Math.max(rowH,it.h); W=Math.max(W,x);}
    let H=y+rowH+gap; W+=W%2; 
    const strokes=[];
    for(const it of items){ // shift so the candidate's footprint lands at (tx,ty): map tile dx must be even (diamond shift), parity of diamond shift must be even
      let sx=(it.tx-it.c.box[0]); if(sx%2) { sx+=1; } const dsx=sx/2; let sy=it.ty-it.c.box[1]; if((dsx+sy)%2) sy+=1;
      for(const [x,y,b] of it.c.steps) strokes.push([6+x+dsx, 8+y+sy, b]);
    }
    H+=2; W+=2;
    const m=new I.IsomMap(T,W,H,P,3); for(const [x,y,b] of strokes) if(m.inBounds(x,y)) m.place(x,y,b);
    const got=new Set([...groupsOf(m)].filter(g=>g&&want(g)));
    if([...target].every(g=>got.has(g))) return {w:W,h:H,strokes,gap};
  }
  return null;
}
const out={}; const report=[];
for (const [k, ts] of Object.entries(ctx.TILESETS)) {
  if (process.argv[2] && k!==process.argv[2]) continue;
  const tb=ctx.TABLES[ts.table]; const T=I.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
  const mdl=model(T); out[k]={};
  for(const b of T.brushes){ if(b.index===mdl.root||!(b.index in mdl.parent)||(process.env.ONLY&&b.name!==process.env.ONLY)) continue;
    const g=gen(T,mdl,b.index,1234+b.index+(+process.env.SEED||0));
    const want=x=>T.groups[x].type===g.tt||T.groups[x].type===b.index;
    const p=pack(T,g.P,g.chosen,g.target,want);
    const all=T.groups.map((_,i)=>i).filter(i=>i%2===0&&T.groups[i].type===g.tt);
    const tg=[...g.target].filter(x=>T.groups[x].type===g.tt);
    const allB=T.groups.map((_,i)=>i).filter(i=>i>0&&i%2===0&&T.groups[i].type===b.index); report.push(`${k} ${b.name}: ⬢${g.tt} tile pairs ${tg.length}/${all.length} brush ${[...g.target].length-tg.length}/${allB.length} candidates ${g.chosen.length} unshown ${JSON.stringify(all.filter(x=>!g.target.has(x)))} ${p?`map ${p.w}x${p.h} gap ${p.gap}`:'PACK FAILED'}`);
    if(p) out[k][b.index]={parent:g.P, tt:g.tt, w:p.w, h:p.h, strokes:p.strokes, pieces:tg.sort((a,b)=>a-b)};
  }
}
fs.writeFileSync(process.argv[3]||path.join(__dirname,'../data/generated/samples.json'), JSON.stringify(out));
console.log(report.join('\n'));

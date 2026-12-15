// Steps 2-4 for every brush template: size search (resumable optimizer jobs), verify against every brush of the brush
// template, resume with failing brushes added as targets, then write ../data/optimizer/layouts/<template>.json.
// usage: node run_batches.js [template ...]     (re-run to resume; finished jobs return immediately)
// Brush templates go by their file names in batches.json (Field, Speckle, Patch, Cliff, Pit, Raised Floor, Shore); the
// layout files keep the keys and texts they were written with (batch, roles, source).
const fs=require('fs'), path=require('path'), {spawn}=require('child_process'); const R=require('./roles.js');
const ROOT=path.join(__dirname,'..'); const TEMPLATES=JSON.parse(fs.readFileSync(path.join(ROOT,'data/generated/batches.json')));
const OUT=path.join(ROOT,'data/optimizer/layouts'); fs.mkdirSync(OUT,{recursive:true});
const POOL=+process.env.POOL||6, SEEDS=[1,2];
const PLAN={ // starting sizes [W,H] and iterations per job
  'Speckle':{sizes:[[8,6],[6,6],[6,4],[4,4]],iters:8000},
  'Patch':{sizes:[[10,8],[8,8],[8,6],[6,6]],iters:15000},
  'Cliff':{sizes:[[14,10],[12,10],[12,8],[10,8]],iters:30000},
  'Pit':{sizes:[[14,10],[12,10],[12,8],[10,8]],iters:30000},
  'Raised Floor':{sizes:[[18,12],[16,12],[16,10],[14,10]],iters:40000},
  'Shore':{sizes:[[18,12]],iters:40000,seeds:[2],fixed:true},
};
const progFile=(b,W,H,s)=>path.join(ROOT,'data/optimizer/progress',b,`${W}x${H}_s${s}.json`);
const read=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):null;
const log=(...a)=>{const line=`[${new Date().toISOString().slice(11,19)}] `+a.join(' '); console.log(line); fs.appendFileSync(path.join(ROOT,'data/optimizer/progress','run.log'),line+'\n');};
function job(b,W,H,seed,iters,extra=[]){return new Promise(res=>{const p=spawn(process.execPath,[path.join(__dirname,'batch_opt.js'),b,W,H,seed,iters,...extra],{stdio:['ignore','pipe','inherit']}); let o=''; p.stdout.on('data',d=>o+=d); p.on('close',()=>res(read(progFile(b,W,H,seed))));});}
async function pool(tasks){const out=[]; let i=0; await Promise.all(Array.from({length:POOL},async()=>{while(i<tasks.length){const k=i++; out[k]=await tasks[k]();}})); return out;}
const members=b=>TEMPLATES[b].members.map(m=>[m.tileset,m.brush]);
function verify(b,W,H,clicks){return members(b).map(([ts,br])=>{const t=R.target(ts,br); const r=R.bestMapping(t,W,H,clicks); return {t,ok:r.got.size===t.need.length,got:r.got.size,map:r.map};});}
function writeLayout(b,W,H,clicks,ver,src){
  const Bt=TEMPLATES[b]; const roles={B:'the brush',P:'its parent brush (the field the map starts as)'};
  for(const c of clicks) if(!roles[c[2]]){const [rel,side,n]=c[2].split(':'); roles[c[2]]=`a brush next to ${rel==='nP'?'the parent':'the brush'} on the ${side==='in'?'inner':'outer'} side of their transition, ideally with ${n} pieces`;}
  const entry=v=>({tileset:v.t.tileset,label:v.t.label,brush:v.t.brush,parent:v.t.C.name(v.t.P),pieces:`${v.got}/${v.t.need.length}`,
    mapping:Object.fromEntries(Object.entries(v.map).map(([k,x])=>[k,v.t.C.name(x)])), strokes:clicks.filter(c=>v.map[c[2]]!==undefined).map(([x,y,k])=>[[x,y,v.map[k]]])});
  const data={format:'isom-optimized-layout',version:1,batch:b,key:Bt.key,pieces:Bt.members[0].pieces,w:W,h:H,tiles:W*H,clicks,roles,source:src,
    worksFor:ver.filter(v=>v.ok).map(entry),failsFor:ver.filter(v=>!v.ok).map(entry)};
  const f=path.join(OUT,`${b.replace(/ /g,'_')}.json`); fs.writeFileSync(f,JSON.stringify(data,null,1).replace(/\[[^\[\]{}]*\]/g,m=>m.replace(/\s+/g,'')).replace(/\[\s+(\[[^{}]*?\])\s+\]/g,(m,a)=>'['+a.replace(/\s+/g,'')+']')); log(b,'wrote',path.relative(ROOT,f),`${W}x${H}`,`${data.worksFor.length}/${ver.length} brushes`);
}
async function sizeSearch(b){
  const P=PLAN[b]; const tried=new Map(); let queue=P.sizes.slice();
  while(queue.length){
    const res=await pool(queue.flatMap(([W,H])=>(P.seeds||SEEDS).map(s=>()=>job(b,W,H,s,P.iters))));
    for(const r of res){const k=`${r.W}x${r.H}`; const prev=tried.get(k); if(r.complete&&(!prev||!prev.complete||r.placements<prev.placements)) tried.set(k,r); else if(!prev) tried.set(k,r);}
    for(const [k,r] of tried) log(b,k,r.complete?'complete':'incomplete',`${r.got}/${r.need}`,`${r.placements} clicks`);
    const done=[...tried.values()].filter(r=>r.complete).sort((a,c)=>a.W*a.H-c.W*c.H||a.placements-c.placements);
    if(!done.length){ const [W,H]=queue.reduce((a,c)=>c[0]*c[1]>a[0]*a[1]?c:a); queue=[[W+2,H+2]]; log(b,'nothing complete, growing to',`${W+2}x${H+2}`); continue; }
    const s=done[0]; queue=[[s.W-2,s.H],[s.W,s.H-1],[s.W,s.H-2],[s.W-2,s.H-1]].filter(([W,H])=>W>=2&&H>=1&&W*H<s.W*s.H&&!tried.has(`${W}x${H}`));
  }
  return [...tried.values()].filter(r=>r.complete).sort((a,c)=>a.W*a.H-c.W*c.H||a.placements-c.placements);
}
async function runTemplate(b){
  if(fs.existsSync(path.join(OUT,`${b.replace(/ /g,'_')}.json`))){log(b,'already has a layout, skipping'); return;}
  if(b==='Field'){ for(const [W,H] of [[2,1],[2,2],[4,2]]){const v=verify(b,W,H,[]); if(v.every(x=>x.ok)) return writeLayout(b,W,H,[],v,'no clicks: the map starts filled with the field');} }
  const P=PLAN[b]; let cands=P.fixed?[read(progFile(b,...P.sizes[0],P.seeds[0]))]:await sizeSearch(b);
  for(const c of cands){ // smallest first; resume with failing brushes as extra targets
    let cur=c;
    for(let round=0;round<4;round++){
      const ver=verify(b,cur.W,cur.H,cur.best); const bad=ver.filter(v=>!v.ok);
      log(b,`${cur.W}x${cur.H} s${cur.seed} round ${round}: works for ${ver.length-bad.length}/${ver.length}`,bad.map(v=>`${v.t.label} ${v.t.brush} ${v.got}/${v.t.need.length}`).join(', '));
      if(!bad.length) return writeLayout(b,cur.W,cur.H,cur.best,ver,`data/optimizer/progress/${b}/${cur.W}x${cur.H}_s${cur.seed}.json`);
      const r=await job(b,cur.W,cur.H,cur.seed,cur.iters+P.iters,bad.map(v=>`${v.t.tileset}/${v.t.brush}`));
      if(!r.complete) log(b,`${cur.W}x${cur.H} s${cur.seed}: not all targets complete yet`,(r.per||[]).join('; '));
      cur=r;
    }
  }
  // no size worked for every brush: keep the best partial and report the rest
  const c=cands[0]; const f=read(progFile(b,c.W,c.H,c.seed)); writeLayout(b,f.W,f.H,f.best,verify(b,f.W,f.H,f.best),`data/optimizer/progress/${b}/${f.W}x${f.H}_s${f.seed}.json (partial)`);
}
(async()=>{ for(const b of (process.argv.length>2?process.argv.slice(2):Object.keys(TEMPLATES))) await runTemplate(b); log('all done'); })();

// Step 2: simulated annealing for one brush template at one map size, resumable.
// usage: node batch_opt.js <template> <W> <H> <seed> <iters> [tileset/brush ...extra targets]
//   <template> is the brush template's file name in batches.json (Field, Speckle, Patch, Cliff, Pit, Raised Floor, Shore)
// Progress: ../data/optimizer/progress/<template>/<W>x<H>_s<seed>.json, saved every 250 iterations and on SIGINT/SIGTERM.
// The progress file and the printed result keep the key `batch` for the brush template's file name.
// Re-running the same command resumes from the saved iteration (rng state, current and best layouts included).
// Passing a larger <iters> extends a finished run; extra targets are added to the ones already in the file.
const fs=require('fs'), path=require('path'); const R=require('./roles.js');
const [template,Ws,Hs,Ss,Is,...extra]=process.argv.slice(2); const W=+Ws,H=+Hs,SEED=+Ss,ITERS=+Is;
const B=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/generated/batches.json')))[template];
const dir=path.join(__dirname,'../data/optimizer/progress',template); fs.mkdirSync(dir,{recursive:true});
const file=path.join(dir,`${W}x${H}_s${SEED}.json`);
let S=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{batch:template,W,H,seed:SEED,iter:0,iters:ITERS,rng:SEED>>>0||1,
  targets:[[B.representative.tileset,B.representative.brush]],cur:[],best:[],history:[]};
S.iters=Math.max(S.iters,ITERS);
for(const e of extra){const [ts,br]=e.split('/'); if(!S.targets.some(t=>t[0]===ts&&t[1]===br)) S.targets.push([ts,br]);}
const rep=R.target(...S.targets[0]); const pal=R.palette(rep); const wpal=['B','B','B',...pal.slice(1)];
const tg=S.targets.map(t=>{const x=R.target(...t); return {t:x, map:R.firstMap(x,pal)};});
const NEED=tg.reduce((a,x)=>a+x.t.need.length,0);
const evalState=st=>{let got=0; const per=[]; for(const x of tg){const g=R.cover(x.t,W,H,st,x.map); got+=g.size; per.push(g.size);} return {got,per};};
const score=(e,st)=>e.got*100-st.length;
let s=S.rng; const r=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};
const mw=W/2+1, mh=H+1;
const randCell=()=>{let x=Math.floor(r()*mw), y=Math.floor(r()*mh); if((x+y)%2){ if(y+1<mh) y++; else y--; } return [x,y];};
let cur=S.cur, curE=evalState(cur), curS=score(curE,cur), best=S.best, bestE=evalState(best), bestS=score(bestE,best);
const t0=Date.now(), secs0=S.secs||0;
const save=()=>{ Object.assign(S,{rng:s,cur,best,got:bestE.got,need:NEED,per:bestE.per.map((g,i)=>`${S.targets[i].join('/')} ${g}/${tg[i].t.need.length}`),
  placements:best.length,complete:bestE.got===NEED,secs:secs0+(Date.now()-t0)/1000,updated:new Date().toISOString()});
  fs.writeFileSync(file+'.tmp',JSON.stringify(S)); fs.renameSync(file+'.tmp',file); };
for(const sig of ['SIGINT','SIGTERM']) process.on(sig,()=>{save(); process.exit(130);});
for(;S.iter<S.iters;S.iter++){
  if(S.iter%250===0) save();
  const temp=60*Math.pow(0.002,S.iter/S.iters);
  const st=cur.map(c=>c.slice()); const mv=r();
  if(mv<0.3||!st.length){const [x,y]=randCell(); st.splice(Math.floor(r()*(st.length+1)),0,[x,y,wpal[Math.floor(r()*wpal.length)]]);}
  else if(mv<0.5){st.splice(Math.floor(r()*st.length),1);}
  else if(mv<0.75){const c=st[Math.floor(r()*st.length)]; const d=[[1,1],[1,-1],[-1,1],[-1,-1],[2,0],[-2,0],[0,2],[0,-2]][Math.floor(r()*8)]; const nx=c[0]+d[0], ny=c[1]+d[1]; if(nx<0||ny<0||nx>=mw||ny>=mh) continue; c[0]=nx;c[1]=ny;}
  else if(mv<0.9){const c=st[Math.floor(r()*st.length)]; c[2]=wpal[Math.floor(r()*wpal.length)];}
  else {const a=Math.floor(r()*st.length), b=Math.floor(r()*st.length); [st[a],st[b]]=[st[b],st[a]];}
  const e=evalState(st), sc=score(e,st);
  if(sc>=curS||r()<Math.exp((sc-curS)/temp)){cur=st;curS=sc;curE=e; if(sc>bestS){best=st;bestS=sc;bestE=e;}}
}
save(); console.log(JSON.stringify({batch:template,W,H,seed:SEED,got:bestE.got,need:NEED,placements:best.length,complete:bestE.got===NEED}));

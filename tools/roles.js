// Role tokens: each click of a brush template layout names a brush by a role token, resolved per tileset+brush.
//   'B' the brush, 'P' its parent brush (the base brush), 'nP:in:37' a brush next to P (not B) that is the inner brush
//   of their transition and has 37 tile pairs, 'nB:out:25' likewise for brushes next to B (not P).
const {load}=require('./ctx.js');
const cache={};
function target(tileset, brushName){
  const k=tileset+'/'+brushName; if(cache[k]) return cache[k];
  const C=load(tileset), T=C.T; const B=T.brushes.find(b=>b.name===brushName).index; const P=B===C.root?B:C.parent[B];
  const cls=x=>C.need(x).length;
  const nbs=[]; // {token, rel, inOut, cls, x}
  for(const [rel,base,skip] of [['nP',P,B],['nB',B,P]]) if(base!==undefined) for(const {tr,other} of C.nb[base]) if(other!==skip&&other!==B&&other!==P)
    nbs.push({rel, inOut:tr.inner===other?'in':'out', cls:cls(other), x:other, token:`${rel}:${tr.inner===other?'in':'out'}:${cls(other)}`, sort:T.types[other].sort});
  nbs.sort((a,b)=>a.sort-b.sort);
  const need=C.need(B);
  return cache[k]={C,T,B,P,need,needSet:new Set(need),nbs,tileset,brush:brushName,label:C.label};
}
// candidates for a role token in a target, best first: exact role token, then same rel and in/out by closest tile pair count
function candidates(t, token){
  if(token==='B') return [t.B]; if(token==='P') return [t.P];
  const [rel,inOut,c]=token.split(':'); const n=+c;
  const exact=t.nbs.filter(o=>o.token===token).map(o=>o.x);
  const near=t.nbs.filter(o=>o.rel===rel&&o.inOut===inOut&&o.token!==token).sort((a,b)=>Math.abs(a.cls-n)-Math.abs(b.cls-n)).map(o=>o.x);
  return [...exact,...near];
}
// palette of role tokens available for a target (each distinct role token once)
const palette=t=>['B','P',...new Set(t.nbs.map(o=>o.token))];
// paint a brush template layout on a target with a role token->brush mapping; returns the set of needed tile pairs shown
function cover(t, W, H, clicks, map){
  const m=new t.C.I.IsomMap(t.T,W,H,t.P,3);
  for(const [x,y,tok] of clicks){ const b=map[tok]; if(b===undefined) continue; m.place(x,y,b); }
  const got=new Set(); for(const v of m.tiles){const g=(v>>4)&~1; if(t.needSet.has(g)) got.add(g);} return got;
}
const firstMap=(t,tokens)=>Object.fromEntries(tokens.map(k=>[k,candidates(t,k)[0]]));
// try role token->brush combinations (up to `limit`) and return the best {map,got}
function bestMapping(t, W, H, clicks, limit=64){
  const toks=[...new Set(clicks.map(c=>c[2]))]; const opts=toks.map(k=>candidates(t,k));
  let best=null, n=0;
  const rec=(i,map)=>{ if(n>=limit) return; if(i===toks.length){ n++; const got=cover(t,W,H,clicks,map); if(!best||got.size>best.got.size) best={map:{...map},got}; return; }
    if(!opts[i].length){ rec(i+1,map); return; } for(const x of opts[i]){ map[toks[i]]=x; rec(i+1,map); if(best&&best.got.size===t.need.length) return; } };
  rec(0,{}); return best;
}
module.exports={target,candidates,palette,cover,firstMap,bestMapping};

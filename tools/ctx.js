// shared loader of data/generated/data_all.js: tileset tables + brush tree (same as the pages)
const fs=require('fs'), vm=require('vm'); const I=require('../src/core.js');
const ctx={}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(__dirname+'/../data/generated/data_all.js','utf8')+';this.TILESETS=TILESETS;this.TABLES=TABLES;', ctx);
function load(TSK){
  const ts=ctx.TILESETS[TSK], tb=ctx.TABLES[ts.table]; const T=I.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
  const nb={}; for(const b of T.brushes) nb[b.index]=[]; for(const tr of Object.values(T.transitions)){nb[tr.outer].push({tr,other:tr.inner}); nb[tr.inner].push({tr,other:tr.outer});}
  const root=T.brushes.reduce((a,b)=>nb[b.index].length>nb[a.index].length?b:a).index; const parent={},parentTransition={};
  {const seen=new Set([root]);const q=[root]; while(q.length){const n=q.shift(); for(const {tr,other} of nb[n].slice().sort((a,b)=>T.types[a.other].sort-T.types[b.other].sort)) if(!seen.has(other)){seen.add(other);parent[other]=n;parentTransition[other]=tr;q.push(other);}}}
  const trBetween=(a,b)=>{const o=nb[a].find(o=>o.other===b); return o?o.tr:null;};
  // the tile pairs brush B's brush sample must show (left halves): B's own and its parent transition's
  const need=B=>{const tt=B===root?null:parentTransition[B].index; const out=[]; for(let g=2;g<T.groups.length;g+=2) if(T.groups[g].type===B||(tt!==null&&T.groups[g].type===tt)) out.push(g); return out;};
  return {I,T,ts,nb,root,parent,parentTransition,trBetween,need,name:i=>T.types[i].name, label:ts.label};
}
module.exports={load, TILESETS:Object.keys(ctx.TILESETS), I, ctx};

// rebuild every brush sample exactly as the page does and check it shows every tile pair of its brush and parent transition
const fs=require('fs'); const {I,ctx}=require('./ctx.js');
const S=JSON.parse(fs.readFileSync(__dirname+'/../data/generated/samples.json','utf8'));
let bad=0;
for (const [k, ts] of Object.entries(ctx.TILESETS)) {
  const tb=ctx.TABLES[ts.table]; const T=I.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
  const lines=[]; let nb=0;
  for(const [b,s] of Object.entries(S[k]||{})){
    const m=new I.IsomMap(T,s.w,s.h,s.parent,3); for(const [x,y,br] of s.strokes) if(m.inBounds(x,y)) m.place(x,y,br);
    const got=new Set(); for(const t of m.tiles) got.add((t>>4)&~1);
    const need=T.groups.map((_,i)=>i).filter(i=>i>0&&i%2===0&&(T.groups[i].type===s.tt||T.groups[i].type===+b));
    const unshown=need.filter(g=>!got.has(g)); nb++;
    if(unshown.length){bad++; lines.push(`  ${T.types[b].name}: unshown ${JSON.stringify(unshown)}`);}
    lines.push(`  ${T.types[b].name.padEnd(20)} ⬢${s.tt} ${s.pieces.length} tile pairs  ${s.w}x${s.h} map tiles`);
  }
  console.log(`${k}: ${nb} brush samples`); lines.forEach(l=>console.log(l));
}
console.log(bad? `${bad} brush samples incomplete` : 'all brush samples complete');

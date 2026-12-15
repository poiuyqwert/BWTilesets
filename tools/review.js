const fs=require('fs'); const {I,ctx}=require('./ctx.js');
const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const ts=ctx.TILESETS[d.tileset], tb=ctx.TABLES[ts.table]; const T=I.buildTables(ts.groups, JSON.parse(JSON.stringify(tb.types)), tb.adjacency);
const need=[]; for(let g=2;g<T.groups.length;g+=2) if(T.groups[g].type===d.transition||T.groups[g].type===d.brush) need.push(g);
const flat=d.strokes.flat(); const run=(list,w=d.w,h=d.h)=>{const m=new I.IsomMap(T,w,h,d.field,3); for(const [x,y,b] of list) if(m.inBounds(x,y)&&(x+y)%2===0) m.place(x,y,b); return m;};
const cover=m=>{const s=new Set(); for(const t of m.tiles){const g=(t>>4)&~1; if(need.includes(g)) s.add(g);} return s;};
const m=run(flat); const got=cover(m);
console.log('tile pairs',got.size,'/',need.length,'map',d.w,'x',d.h,'=',d.w*d.h,'map tiles; strokes',d.strokes.length,'placements',flat.length);
const oob=flat.filter(([x,y])=>!m.inBounds(x,y)).length; console.log('placements outside the map',oob);
// final diamond state -> minimal paint list: paint each brush diamond that is not the base brush (d.field) once, in raster order, see if same result
const fin=[]; for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++) if((x+y)%2===0){const v=m.central(x,y); const tt=T.rows[v].tt; if(T.rowInfo[v].kind==='solid'&&tt!==d.field) fin.push([x,y,tt]);}
const m2=run(fin); console.log('brush diamonds other than the base brush',fin.length,'repainting only those gives',cover(m2).size);
// bounding box of the map tiles that are not base brush
const baseG=new Set([...run([]).tiles].map(t=>(t>>4)&~1)); let x0=1e9,y0=1e9,x1=-1,y1=-1;
for(let y=0;y<d.h;y++)for(let x=0;x<d.w;x++) if(!baseG.has((m.tiles[y*d.w+x]>>4)&~1)){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
console.log('painted footprint map tiles x',x0,'-',x1,'y',y0,'-',y1, '=>', x1-x0+1,'x',y1-y0+1);
// per tile pair: how many places it appears
const cnt={}; for(let y=0;y<d.h;y++)for(let x=0;x<d.w;x+=2){const g=(m.tiles[y*d.w+x]>>4)&~1; if(need.includes(g)) cnt[g]=(cnt[g]||0)+1;}
console.log('appearances per tile pair', JSON.stringify(cnt));
// diamond char map
const nm={[d.field]:'.',[d.brush]:'W'}; for(const b of T.brushes) if(!(b.index in nm)) nm[b.index]=b.name[0];
for(let y=0;y<m.h;y++){let s='';for(let x=0;x<m.w;x++){if((x+y)%2){s+=' ';continue;} const v=m.central(x,y); s+= T.rowInfo[v].kind==='solid'? (nm[T.rows[v].tt]||'?') : (T.rows[v].tt===d.transition?'s':'c');} console.log(String(y).padStart(2),s);}

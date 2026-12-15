// Step 1: group every brush of every tileset into brush templates, which share one brush sample layout.
// A brush template is keyed by the brush's parent transition: its tile pair counts (shape pairs / stack pairs)
// and whether the brush is that transition's outer brush (e.g. water) or its inner brush.
// Usage: node batches.js   -> writes ../data/generated/batches.json and ../research/batches.md and prints a table
// batches.json, data/optimizer/layouts/ and data/optimizer/progress/ name each brush template by its older batch name (NAMES);
// TEMPLATE_NAMES gives the brush template name shown to people.
const fs=require('fs'); const {load,TILESETS}=require('./ctx.js');
const NAMES={
  'root':'Field',
  'outer:20:24':'Shore', 'inner:20:24':'Raised Floor',
  'inner:20:16':'Cliff', 'outer:20:16':'Pit',
  'inner:16:8':'Patch', 'inner:12:2':'Speckle',
};
const TEMPLATE_NAMES={ 'Field':'Root', 'Shore':'Basin', 'Raised Floor':'Raised Floor', 'Cliff':'Plateau', 'Pit':'Pit', 'Patch':'Patch', 'Speckle':'Speckle' };
const shown=name=>TEMPLATE_NAMES[name]||name;
const templates={};
for(const tsk of TILESETS){ const C=load(tsk), T=C.T;
  for(const b of T.brushes){ const B=b.index; let key, info={tileset:tsk, label:C.label, brush:b.name, index:B};
    if(B===C.root) key='root';
    else { const tr=C.parentTransition[B]; const inShape=new Set(); for(let r=tr.start;r<tr.start+14;r++) for(const g of Object.values(T.rowInfo[r].quadGroups)) if(g>=0) inShape.add(g);
      key=`${tr.outer===B?'outer':'inner'}:${inShape.size}:${tr.groups.length-inShape.size}`; Object.assign(info,{parent:C.name(C.parent[B]), transition:tr.index}); }
    info.pieces=C.need(B).length;
    const name=NAMES[key]||key; (templates[name]=templates[name]||{name,key,members:[]}).members.push(info);
  }}
// representative: Twilight member if any (Twilight Water already solved), else first
for(const b of Object.values(templates)) b.representative=(b.members.find(m=>m.tileset==='Twilight'&&(!m.parent||m.parent==='Dirt'))||b.members.find(m=>m.tileset==='Twilight')||b.members[0]);
fs.writeFileSync(__dirname+'/../data/generated/batches.json',JSON.stringify(templates,null,1));
let md='# Brush templates\n\nThe brushes of all tilesets, grouped into brush templates by their parent transition: whether the brush is its outer or inner brush, and how many shape pairs and stack pairs it has (the key: `outer` or `inner`, shape pairs, stack pairs). The brushes of one brush template share one minimal brush sample layout. Each brush template\'s files in `data/generated/batches.json`, `data/optimizer/layouts/` and `data/optimizer/progress/` keep the older name given in the File name column.\n\n| Brush template | File name | Key | Tile pairs | Representative | Brushes |\n|---|---|---|---|---|---|\n';
for(const b of Object.values(templates)){ const by={}; for(const m of b.members) (by[m.label]=by[m.label]||[]).push(m.brush); md+=`| ${shown(b.name)} | ${b.name} | ${b.key} | ${b.members[0].pieces} | ${b.representative.label} ${b.representative.brush} | ${Object.entries(by).map(([l,v])=>`**${l}:** ${v.join(', ')}`).join('<br>')} |\n`; }
fs.writeFileSync(__dirname+'/../research/batches.md',md);
for(const b of Object.values(templates)) console.log(`${shown(b.name)} brush template (${b.name}) [${b.key}] ${b.members.length} brushes, ${b.members[0].pieces} tile pair${b.members[0].pieces===1?'':'s'}, representative ${b.representative.label} ${b.representative.brush}\n   `+b.members.map(m=>`${m.label}: ${m.brush}`+(m.parent?` (<${m.parent})`:'')).join('; '));

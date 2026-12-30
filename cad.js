// Geometry and file formats. No DOM and no three.js, so it also runs under Node (see test/).
// A part: {name, op:'add'|'subtract', shape, size, points, position, rotation, color, cuts}
// Units are mm, Z is up, rotation is degrees applied X, then Y, then Z, as in OpenSCAD.
const COUNT={box:3,cylinder:3,sphere:1,prism:1};
const nums=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
const area=q=>q.reduce((s,[x,y],i)=>{const [u,v]=q[(i+1)%q.length];return s+x*v-u*y;},0)/2;

// why a part cannot be made, or null when it is fine
export function problem(p){
  if(!p||typeof p!=='object')return 'not a part';
  if(!COUNT[p.shape])return `unknown shape "${p.shape}"`;
  if(!nums(p.size,COUNT[p.shape]))return `${p.shape} needs ${COUNT[p.shape]} size value(s)`;
  if(!nums(p.position,3)||!nums(p.rotation,3))return 'position and rotation need 3 numbers each';
  if(p.position.some(n=>Math.abs(n)>5000))return 'position is over 5000 mm away';
  if(p.size.some(n=>n<0||n>2000))return 'sizes must be from 0 to 2000 mm';
  if(p.shape==='cylinder'?p.size[2]===0||p.size[0]+p.size[1]===0:p.size.some(n=>n===0))return 'has a size of zero';
  if(p.shape==='prism'){
    if(!Array.isArray(p.points)||p.points.length<3||!p.points.every(q=>nums(q,2)))return 'prism needs at least 3 [x, z] points';
    if(Math.abs(area(p.points))<1e-3)return 'prism outline has no area';
  }
  return null;
}
// fills in defaults, makes names unique, and lists what had to be left out
export function clean(list,max=80){
  const parts=[],dropped=[],seen=new Set();
  for(const raw of list||[]){
    const name=String(raw?.name||'Part').replace(/\s+/g,' ').trim().slice(0,60)||'Part';
    const why=parts.length>=max?`over the limit of ${max} parts`:problem(raw);
    if(why){dropped.push(`${name}: ${why}`);continue;}
    let unique=name;for(let i=2;seen.has(unique);i++)unique=`${name} ${i}`;
    seen.add(unique);
    parts.push({name:unique,op:raw.op==='subtract'?'subtract':'add',shape:raw.shape,size:[...raw.size],points:raw.shape==='prism'?raw.points.map(q=>[...q]):[],
      position:[...raw.position],rotation:[...raw.rotation],color:/^#[0-9a-f]{6}$/i.test(raw.color)?raw.color:'#d9622b',cuts:Array.isArray(raw.cuts)?raw.cuts.map(String):[]});
  }
  return {parts,dropped};
}
export const cutsPart=(cut,part)=>!cut.cuts.length||cut.cuts.includes(part.name);

// row-major 3x3 rotation, Rz * Ry * Rx
export function rotation([x,y,z]){
  const r=Math.PI/180,[a,b,c]=[Math.cos(x*r),Math.cos(y*r),Math.cos(z*r)],[d,e,f]=[Math.sin(x*r),Math.sin(y*r),Math.sin(z*r)];
  return [c*b,c*e*d-f*a,c*e*a+f*d, f*b,f*e*d+c*a,f*e*a-c*d, -e,b*d,b*a];
}

function solid(M,p,junk){
  const keep=m=>(junk.push(m),m),[a,b,c]=p.size;let m;
  if(p.shape==='box')m=keep(M.cube([a,b,c],true));
  else if(p.shape==='sphere')m=keep(M.sphere(a,48));
  else if(p.shape==='cylinder'){m=keep(M.cylinder(c,a||b,a?b:0,48,true));if(!a)m=keep(m.rotate([180,0,0]));}
  else{const q=area(p.points)<0?[...p.points].reverse():p.points;m=keep(keep(M.extrude([q],a,0,0,[1,1],true)).rotate([90,0,0]));}
  const r=rotation(p.rotation),t=p.position;
  return keep(m.transform([r[0],r[3],r[6],0,r[1],r[4],r[7],0,r[2],r[5],r[8],0,t[0],t[1],t[2],1]));
}
function mesh(m){
  const g=m.getMesh(),n=g.numProp,v=new Float32Array(g.vertProperties.length/n*3);
  for(let i=0;i<v.length/3;i++)for(let k=0;k<3;k++)v[i*3+k]=g.vertProperties[i*n+k];
  return {positions:v,indices:new Uint32Array(g.triVerts)};
}
// Runs the model: every solid minus its cutters, and the union of them all.
export function solve(M,parts){
  const junk=[],keep=m=>(junk.push(m),m);
  try{
    const adds=parts.filter(p=>p.op==='add'),notes=[];
    const cutters=parts.filter(p=>p.op==='subtract').map(p=>({p,m:solid(M,p,junk),removed:0}));
    const pieces=adds.map(p=>{
      const whole=solid(M,p,junk),mine=cutters.filter(c=>cutsPart(c.p,p));let m=whole,cut=false;
      for(const c of mine){const before=m.volume();m=keep(m.subtract(c.m));const gone=before-m.volume();c.removed+=gone;if(gone>1e-6)cut=true;}
      if(m.isEmpty()||m.volume()<1e-6){notes.push(`"${p.name}" was cut away completely`);return null;}
      const hull=keep(m.hull());
      return {part:p,m,cut,convex:hull.volume()<m.volume()*1.001,...mesh(m)};
    }).filter(Boolean);
    for(const c of cutters){
      if(c.removed<1e-6)notes.push(`"${c.p.name}" cuts nothing`);
      for(const n of c.p.cuts)if(!adds.some(a=>a.name===n))notes.push(`"${c.p.name}" names a part that does not exist: "${n}"`);
    }
    if(!pieces.length)return {pieces:[],cutters:[],notes,volume:0,bodies:0,box:null,whole:null};
    const whole=keep(M.union(pieces.map(x=>x.m))),bodies=whole.decompose();
    const result={notes,volume:whole.volume(),bodies:bodies.length,box:whole.boundingBox(),whole:mesh(whole),
      cutters:cutters.map(c=>({part:c.p,...mesh(c.m)})),pieces:pieces.map(({m,...rest})=>rest)};
    const flat=keep(whole.project());result.outline=flat.toPolygons();
    bodies.forEach(keep);
    if(result.bodies>1)notes.push(`the model is ${result.bodies} separate pieces that do not touch`);
    if(result.box.min[2]<-.01)notes.push(`it goes ${(-result.box.min[2]).toFixed(1)} mm below z=0`);
    return result;
  }finally{for(const m of junk)m.delete();}
}
// what a printer would trip over, measured from the finished mesh
export function printCheck({whole,box},bed=[220,220,250]){
  const {positions:v,indices:t}=whole;let overhang=0,contact=0;
  for(let i=0;i<t.length;i+=3){
    const p=k=>[v[t[i+k]*3],v[t[i+k]*3+1],v[t[i+k]*3+2]],[a,b,c]=[p(0),p(1),p(2)];
    const u=b.map((n,k)=>n-a[k]),w=c.map((n,k)=>n-a[k]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],len=Math.hypot(...n);
    if(!len)continue;
    const z=(a[2]+b[2]+c[2])/3-box.min[2];
    if(z<.05&&n[2]/len<-.99)contact+=len/2;else if(n[2]/len<-.72)overhang+=len/2;
  }
  const size=box.max.map((n,i)=>n-box.min[i]),fits=size[2]<=bed[2]&&(size[0]<=bed[0]&&size[1]<=bed[1]||size[1]<=bed[0]&&size[0]<=bed[1]);
  return {overhang,contact,size,fits};
}

// ---- files ----
export function scad(parts){
  const at=p=>`translate([${p.position}]) rotate([${p.rotation}]) `+(p.shape==='box'?`cube([${p.size}], center=true);`:p.shape==='sphere'?`sphere(r=${p.size[0]});`
    :p.shape==='cylinder'?`cylinder(r1=${p.size[0]}, r2=${p.size[1]}, h=${p.size[2]}, center=true);`:`rotate([90,0,0]) linear_extrude(height=${p.size[0]}, center=true) polygon(${JSON.stringify(p.points)});`);
  const cutters=parts.filter(p=>p.op==='subtract');
  return '// units: mm\n$fn = 48;\n'+parts.filter(p=>p.op==='add').map(p=>{
    const mine=cutters.filter(c=>cutsPart(c,p));
    return `\n// ${p.name}\n`+(mine.length?`difference() {\n  ${at(p)}\n${mine.map(c=>`  ${at(c)} // ${c.name}`).join('\n')}\n}`:at(p));
  }).join('\n')+'\n';
}
export function stl({positions:v,indices:t}){
  const n=t.length/3,d=new DataView(new ArrayBuffer(84+n*50));d.setUint32(80,n,true);
  for(let i=0,o=84;i<n;i++,o+=50){
    const p=[0,1,2].map(k=>[0,1,2].map(c=>v[t[i*3+k]*3+c])),u=p[1].map((x,c)=>x-p[0][c]),w=p[2].map((x,c)=>x-p[0][c]);
    const m=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...m)||1;
    [...m.map(x=>x/l),...p.flat()].forEach((x,k)=>d.setFloat32(o+k*4,x,true));
  }
  return new Uint8Array(d.buffer);
}
export function dxf(polygons){
  let out='0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n';
  for(const q of polygons)out+=`0\nPOLYLINE\n8\nCUT\n66\n1\n70\n1\n${q.map(([x,y])=>`0\nVERTEX\n8\nCUT\n10\n${x.toFixed(4)}\n20\n${y.toFixed(4)}\n`).join('')}0\nSEQEND\n8\nCUT\n`;
  return out+'0\nENDSEC\n0\nEOF\n';
}
function crc32(b){let c=~0;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c>>>1^(c&1?0xEDB88320:0);}return ~c>>>0;}
function zip(files){ // stored, not compressed: enough for 3MF
  const enc=new TextEncoder(),local=[],central=[];let at=0;
  for(const [name,text] of files){
    const n=enc.encode(name),data=enc.encode(text),crc=crc32(data);
    const head=(sig,extra)=>{const h=new DataView(new ArrayBuffer(extra?46:30));let o=0;const u16=x=>{h.setUint16(o,x,true);o+=2;},u32=x=>{h.setUint32(o,x,true);o+=4;};
      u32(sig);if(extra)u16(20);u16(20);u16(0);u16(0);u16(0);u16(33);u32(crc);u32(data.length);u32(data.length);u16(n.length);u16(0);
      if(extra){u16(0);u16(0);u16(0);u32(0);u32(at);}return new Uint8Array(h.buffer);};
    central.push(head(0x02014b50,true),n);local.push(head(0x04034b50),n,data);at+=30+n.length+data.length;
  }
  const size=central.reduce((s,b)=>s+b.length,0),end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,at,true);
  const all=[...local,...central,new Uint8Array(end.buffer)],out=new Uint8Array(at+size+22);let o=0;
  for(const b of all){out.set(b,o);o+=b.length;}
  return out;
}
export function threemf({positions:v,indices:t}){
  const vs=[],ts=[];
  for(let i=0;i<v.length;i+=3)vs.push(`<vertex x="${v[i]}" y="${v[i+1]}" z="${v[i+2]}"/>`);
  for(let i=0;i<t.length;i+=3)ts.push(`<triangle v1="${t[i]}" v2="${t[i+1]}" v3="${t[i+2]}"/>`);
  const x='<?xml version="1.0" encoding="UTF-8"?>\n';
  return zip([
    ['[Content_Types].xml',x+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'],
    ['_rels/.rels',x+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],
    ['3D/3dmodel.model',x+`<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${vs.join('')}</vertices><triangles>${ts.join('')}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`]]);
}

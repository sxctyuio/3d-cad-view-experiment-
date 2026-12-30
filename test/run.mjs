// npm i --no-save manifold-3d@4.0.0 @dimforge/rapier3d-compat@0.21.0 && node test/run.mjs
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import RAPIER from '@dimforge/rapier3d-compat';
import {clean,solve,printCheck,stl,threemf,dxf,scad} from '../cad.js';
import {analyse} from '../fea.js';
import {start,PHONE,dropTest} from '../sim.js';
import {standParts} from '../stand.js';
const lib=await Module();lib.setup();const M=lib.Manifold;await RAPIER.init();
const near=(a,b,tol,what)=>{console.log(`${what}: got ${a.toFixed(4)}, expected ${b.toFixed(4)}`);assert.ok(Math.abs(a/b-1)<tol,what);};
const P=(o)=>({name:'p',op:'add',shape:'box',size:[10,10,10],points:[],position:[0,0,5],rotation:[0,0,0],color:'#ffffff',cuts:[],...o});
const model=l=>{const {parts,dropped}=clean(l);assert.deepEqual(dropped,[]);return {parts,s:solve(M,parts)};};

// geometry
let m=model([P({size:[40,40,10]}),P({name:'hole',op:'subtract',shape:'cylinder',size:[5,5,20]})]);
near(m.s.volume,16000-Math.PI*25*10,.002,'plate with a hole, mm3');assert.equal(m.s.outline.length,2);assert.ok(dxf(m.s.outline).endsWith('EOF\n'));
assert.match(scad(m.parts),/difference\(\)/);assert.equal(stl(m.s.whole).length,84+m.s.whole.indices.length/3*50);assert.equal(threemf(m.s.whole)[0],0x50);
m=model([P({name:'a'}),P({name:'b',position:[30,0,5]}),P({name:'c',op:'subtract',size:[4,4,30],cuts:['a']})]);
near(m.s.volume,2000-160,.001,'cut aimed at one part only, mm3');assert.equal(m.s.bodies,2);
near(model([P({shape:'cylinder',size:[0,10,30]})]).s.volume,Math.PI*100*10,.01,'cone standing on its tip, mm3');
near(model([P({shape:'prism',size:[10],points:[[0,0],[0,10],[10,0]]})]).s.volume,500,.001,'clockwise prism, mm3');
assert.equal(clean([P({size:[1,2]}),P({shape:'blob'}),P({shape:'prism',size:[5]})]).dropped.length,3);
const stand=model(standParts());assert.equal(stand.s.bodies,1);assert.deepEqual(stand.s.notes,[]);console.log('stand print check',printCheck(stand.s));

// stress against beam theory: 100 x 10 x 5 mm cantilever, 5 N at the tip
const E=2800,I=10*5**3/12,flat=[P({size:[100,10,5],position:[50,0,2.5]})];
const beam=(parts,o={})=>{const {parts:p,s}=model(parts);return analyse({parts:p,box:s.box,volume:s.volume,held:'left',target:'p',force:[0,0,-5],E,...o});};
let r=beam(flat);near(r.deflection,5*97**3/(3*E*I),.08,'cantilever tip, mm');near(r.peak,5*97*2.5/I,.2,'cantilever root stress, MPa');
r=beam(flat,{cells:700});console.log('coarse: cells through thickness',(5/r.h[2]).toFixed(1));near(r.deflection,5*97**3/(3*E*I),.15,'same, coarse grid, mm');
const s=stand.s;console.time('stand');r=analyse({parts:stand.parts,box:s.box,volume:s.volume,target:'Back rest',force:[10,0,0],E});console.timeEnd('stand');
console.log('stand, 10 N on the back rest:',r.peak.toFixed(2),'MPa',r.deflection.toFixed(3),'mm',r.cells,'cells, volume error',(r.volumeError*100).toFixed(1)+'%',r.iterations,'iterations');
assert.throws(()=>beam([P({name:'q'}),P({position:[50,0,5]})]),/not attached/);

// physics
const run=(solved,g,sc,opt,tilt=0)=>{const w=start(RAPIER,solved,g,sc,opt);w.tilt(tilt);for(let i=0;i<240;i++)w.step(1/60);const out=w.report();near(w.items[0].body.mass(),g/1000,.01,'design mass, kg');w.free();return out;};
r=run(s,85,PHONE);console.log('phone on stand',r);assert.ok(r.held);
r=run(s,85,PHONE,{},-40);console.log('table tilted 40 degrees',r);assert.ok(!r.held);
r=run(s,85,dropTest(s));console.log('ball drop',r);
m=model([P({size:[60,60,40],position:[0,0,20]}),P({name:'pocket',op:'subtract',size:[50,50,40],position:[0,0,25]})]);
r=run(m.s,40,{fixed:false,watch:'Ball',max_shift_mm:60,max_tilt_deg:999,props:[{name:'Ball',shape:'sphere',size:[10],position:[0,0,60],rotation:[0,0,0],mass_g:20}]});
console.log('ball falls into a pocket (floor 5 mm)',r);near(r.shift,45,.05,'ball lands in the pocket, mm');
console.log('all passed');

// node test/hands.mjs. Landmarks in hand-poses.json came from MediaPipe on real photos.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Hands,Euro,straight,choose} from '../hands.js';
const poses=JSON.parse(fs.readFileSync(new URL('./hand-poses.json',import.meta.url)));
const want={point_back:'8',point_front:'8',point_side:'8',fist:'',resting_fist:'',open:'4,8,12,16,20'};
let seed=1;const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647-.5;};
const spin=(p,a,b)=>{const x=p.x*Math.cos(a)+p.z*Math.sin(a),z=-p.x*Math.sin(a)+p.z*Math.cos(a);return {x,y:p.y*Math.cos(b)-z*Math.sin(b),z:p.y*Math.sin(b)+z*Math.cos(b)};};
const hand=(w,o={})=>({world:w,points:w.map(p=>({x:.5+(o.x||0)+p.x*1.5,y:.5+(o.y||0)+p.y*1.5}))});
const fingers=r=>r.map(h=>h.tips.map(t=>t.key.split(':')[1]).join('+')).join('+').split('+').filter(Boolean).map(Number).sort((a,b)=>a-b).join(',');
// the rule this replaced, on the flat picture
const old=w=>[8,12,16,20].filter(t=>Math.hypot(w[t].x-w[0].x,w[t].y-w[0].y)>Math.hypot(w[t-2].x-w[0].x,w[t-2].y-w[0].y)*1.15).join(',');
let good=0,was=0,n=0;
for(const [name,w] of Object.entries(poses)){
  assert.equal(fingers(new Hands().update([hand(w)],0)),want[name],name);
  // turn each hand up to 70 degrees both ways, with 3 mm of joint noise
  for(let a=-70;a<=70;a+=10)for(let b=-70;b<=70;b+=10){const v=w.map(p=>{const q=spin(p,a*Math.PI/180,b*Math.PI/180);return {x:q.x+rand()*.006,y:q.y+rand()*.006,z:q.z+rand()*.006};});
    const four=want[name].split(',').filter(x=>x&&x!=='4').join(',');n++;
    good+=fingers(new Hands().update([hand(v)],0)).split(',').filter(x=>x&&x!=='4').join(',')===four;was+=old(v)===four;}
}
console.log(`four fingers read correctly from ${n} turned views: ${(good/n*100).toFixed(1)}% (old rule ${(was/n*100).toFixed(1)}%)`);assert.ok(good/n>.95);

// shake while still, and lag while moving, against the old fixed smoothing, on a 1200 px screen at 30 pictures a second
const run=(next,move)=>{const out=[];for(let i=0;i<240;i++)out.push(next(move(i/30)));return out;};
const mk=()=>{const e=new Euro();return x=>e.next(x,1/30);},lerp=()=>{let y=null;return x=>y=y===null?x:y+(x-y)*.45;};
const noise=Array.from({length:240},()=>rand()*.008),rms=(a,f)=>Math.sqrt(a.slice(60).reduce((s,x,i)=>s+f(x,i+60)**2,0)/180)*1200;
const still=x=>rms(run(x,t=>.5+noise[Math.round(t*30)]),v=>v-.5),sweep=t=>.5+.35*Math.sin(t*4),chase=x=>rms(run(x,sweep),(v,i)=>v-sweep(i/30));
console.log(`shake when still: ${still(mk()).toFixed(2)} px (old ${still(lerp()).toFixed(2)}), trailing in a fast sweep: ${chase(mk()).toFixed(0)} px (old ${chase(lerp()).toFixed(0)})`);
assert.ok(still(mk())<still(lerp()));assert.ok(chase(mk())<chase(lerp()));

// behaviour over time
let h=new Hands(),t=0;const feed=(...f)=>h.update(f,t+=33);
for(let i=0;i<5;i++)feed(hand(poses.point_front));assert.equal(fingers(feed(hand(poses.fist))),'8','one bad picture does not drop the finger');
feed(hand(poses.point_front));for(let i=0;i<4;i++)feed(hand(poses.fist));assert.equal(feed(hand(poses.fist))[0].fist,true,'a held fist counts');
h=new Hands();const id=feed(hand(poses.point_front))[0].id;assert.equal(feed()[0].id,id,'a hand missing for one picture is kept');for(let i=0;i<6;i++)feed();assert.equal(feed().length,0,'then dropped');
h=new Hands();assert.equal(feed(hand(poses.open),hand(poses.open,{x:.01})).length,1,'one hand reported twice');
h=new Hands();const two=feed(hand(poses.point_front,{x:-.2}),hand(poses.point_back,{x:.2})).map(x=>x.id),swapped=feed(hand(poses.point_back,{x:.2}),hand(poses.point_front,{x:-.2}));assert.deepEqual(swapped.map(x=>x.id).sort(),two.sort());
const T=(key,x)=>({key,x,y:0});assert.deepEqual(choose([T('a',0),T('b',.5),T('c',.6)],[T('a',0),T('b',.5)]).map(x=>x.key),['a','b'],'a pair does not hop');
console.log('all passed');

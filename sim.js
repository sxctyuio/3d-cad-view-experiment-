// "Try it": rigid-body physics with Rapier. 1 physics unit = 100 mm, which suits hand-sized things. Z is up.
export const U=100;
const D=Math.PI/180;
export function quat([x,y,z]){ // same order as OpenSCAD: X, then Y, then Z
  const [a,b,c]=[x,y,z].map(n=>Math.cos(n*D/2)),[d,e,f]=[x,y,z].map(n=>Math.sin(n*D/2));
  return {x:d*b*c-a*e*f,y:a*e*c+d*b*f,z:a*b*f-d*e*c,w:a*b*c+d*e*f};
}
// solved: from cad.js. grams: weight of the design. scenario: {fixed, props, watch, max_shift_mm, max_tilt_deg}
export function start(R,solved,grams,scenario,{friction=.5,load=1}={}){
  const world=new R.World({x:0,y:0,z:-98.1});world.timestep=1/240;
  const floor=solved.box.min[2]/U;
  world.createCollider(R.ColliderDesc.cuboid(100,100,1).setTranslation(0,0,floor-1).setFriction(friction));
  const body=world.createRigidBody(scenario.fixed?R.RigidBodyDesc.fixed():R.RigidBodyDesc.dynamic().setCcdEnabled(true));
  const colliders=solved.pieces.map(p=>{
    const v=p.positions.map(n=>n/U);
    const d=(p.convex&&R.ColliderDesc.convexHull(v))||R.ColliderDesc.trimesh(v,p.indices,R.TriMeshFlags.FIX_INTERNAL_EDGES);
    return world.createCollider(d.setFriction(friction).setDensity(1),body);
  });
  const total=colliders.reduce((s,c)=>s+c.mass(),0);
  if(total>0)for(const c of colliders)c.setDensity(grams/1000/total); // the right total, even where parts overlap
  const items=[{name:'design',body,design:true}];
  for(const p of scenario.props){
    const [a,b,c]=p.size.map(n=>n/U),shape=p.shape==='box'?R.ColliderDesc.cuboid(a/2,b/2,c/2):p.shape==='sphere'?R.ColliderDesc.ball(a):R.ColliderDesc.cylinder(c/2,a).setRotation({x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2});
    const at=p.position.map(n=>n/U),b2=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...at).setRotation(quat(p.rotation)).setCcdEnabled(true));
    world.createCollider(shape.setFriction(friction).setMass(p.mass_g*load/1000),b2);
    items.push({name:p.name,body:b2,prop:p});
  }
  for(const i of items){const t=i.body.translation(),r=i.body.rotation();i.from={t:{x:t.x,y:t.y,z:t.z},r:{x:r.x,y:r.y,z:r.z,w:r.w}};}
  const watched=items.find(i=>i.name===scenario.watch)||items[0];
  const moved=i=>{const t=i.body.translation(),r=i.body.rotation(),q=i.from.r;
    return {shift:Math.hypot(t.x-i.from.t.x,t.y-i.from.t.y,t.z-i.from.t.z)*U,tilt:2*Math.acos(Math.min(1,Math.abs(r.x*q.x+r.y*q.y+r.z*q.z+r.w*q.w)))/D};};
  return {world,items,watched,time:0,
    step(s){for(const n=Math.round(Math.min(s,.1)*240),i={v:0};i.v<n;i.v++){world.step();this.time+=1/240;}},
    tilt(deg){world.gravity={x:98.1*Math.sin(deg*D),y:0,z:-98.1*Math.cos(deg*D)};for(const i of items)i.body.wakeUp?.();},
    poke(item,point,dir,speed=4){const m=Math.min(item.body.mass(),.5);if(item.body.isDynamic())item.body.applyImpulseAtPoint({x:dir[0]*m*speed,y:dir[1]*m*speed,z:dir[2]*m*speed},{x:point[0]/U,y:point[1]/U,z:point[2]/U},true);},
    report(){const w=moved(watched),design=moved(items[0]);return {name:watched.name,...w,design,held:w.shift<=scenario.max_shift_mm&&w.tilt<=scenario.max_tilt_deg};},
    free(){world.free();}};
}
// the phone stand's own scenario, and one that suits anything
export const PHONE={title:'Hold a phone',about:'A 200 g phone leans on the stand. Tilt the table or poke it.',fixed:false,watch:'Phone',max_shift_mm:15,max_tilt_deg:8,
  props:[{name:'Phone',shape:'box',size:[8,75,150],position:[45.8,0,75.2],rotation:[0,25,0],color:'#30343b',mass_g:200}]};
export function dropTest({box}){
  const r=Math.max(8,Math.min(25,Math.hypot(...box.max.map((n,i)=>n-box.min[i]))*.08)),mid=i=>(box.min[i]+box.max[i])/2;
  return {title:'Drop a ball on it',about:'A 50 g ball lands on it from 50 mm up. Does the design stay put?',fixed:false,watch:'design',max_shift_mm:10,max_tilt_deg:10,
    props:[{name:'Ball',shape:'sphere',size:[r],position:[mid(0),mid(1),box.max[2]+r+50],rotation:[0,0,0],color:'#3377cc',mass_g:50}]};
}

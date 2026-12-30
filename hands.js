// Turns MediaPipe hands into steady fingertips. No DOM, so test/hands.mjs can run it.
// Positions are 0 to 1 across the screen, mirrored like a selfie view. Times are ms.
const FINGERS=[8,12,16,20],TIPS=[4,...FINGERS];
const ON=.85,OFF=.7,HOLD=50,LOST=150; // finger-up score with a dead band, ms a change must last, ms a missing hand is kept
const d3=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),d2=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// One Euro filter (Casiez et al., 2012): smooth when still, quick when moving
export class Euro{
  constructor(min=1.2,beta=5){this.min=min;this.beta=beta;this.x=null;this.dx=0;}
  next(x,dt){
    if(this.x===null){this.x=x;return x;}
    const a=c=>{const r=2*Math.PI*c*dt;return r/(r+1);};
    this.dx+=a(1)*((x-this.x)/dt-this.dx);
    return this.x+=a(this.min+this.beta*Math.abs(this.dx))*(x-this.x);
  }
}
// How straight a finger is, from 3D joints, so it works whichever way the hand faces. About 1.2 straight, 0.3 curled.
export function straight(w,tip){
  const u=['x','y','z'].map(k=>w[tip-2][k]-w[tip-3][k]),v=['x','y','z'].map(k=>w[tip][k]-w[tip-1][k]);
  const bend=Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(Math.hypot(...u)*Math.hypot(...v)||1))))*180/Math.PI;
  return d3(w[tip],w[0])/(d3(w[tip-2],w[0])||1)-bend/250;
}
// the same idea for the thumb: how far it sticks out from the palm, scaled so ON and OFF fit
const thumb=w=>d3(w[4],w[17])/(d3(w[0],w[9])||1)*.85;
// the middle 70% of the picture covers the whole screen, so the edges are easy to reach
const map=v=>Math.min(1,Math.max(0,(v-.15)/.7));

export class Hands{
  constructor(){this.hands=[];this.id=0;}
  // found: [{points, world}]. Returns [{id, fist, tips:[{key, x, y, score}]}]
  update(found,t){
    const fresh=[];
    for(const f of found){ // the model sometimes reports one hand twice
      const p=f.points,palm={x:(p[0].x+p[5].x+p[17].x)/3,y:(p[0].y+p[5].y+p[17].y)/3},size=d2(p[0],p[9]);
      if(!fresh.some(o=>d2(o.palm,palm)<size*.5))fresh.push({...f,palm});
    }
    const pairs=[];
    for(const f of fresh)for(const h of this.hands)pairs.push([d2(f.palm,h.palm),f,h]);
    pairs.sort((a,b)=>a[0]-b[0]);const used=new Set();
    for(const [d,f,h] of pairs)if(d<.3&&!f.hand&&!used.has(h)){f.hand=h;used.add(h);}
    this.hands=this.hands.filter(h=>used.has(h)||t-h.t<LOST);
    for(const f of fresh){
      let h=f.hand;
      if(!h){h={id:++this.id,t:t-33,up:{},since:{},joined:{},soft:TIPS.map(()=>[new Euro(),new Euro()]),fistAt:0,fist:false};this.hands.push(h);}
      const dt=Math.max(.004,Math.min(.2,(t-h.t)/1000)),w=f.world,first=!h.at;h.t=t;h.palm=f.palm;h.points=f.points;
      h.score={4:thumb(w)};for(const i of FINGERS)h.score[i]=straight(w,i);
      for(const i of TIPS){
        const want=h.score[i]>(h.up[i]?OFF:ON);
        if(want===!!h.up[i])h.since[i]=0;else if(first||t-(h.since[i]||=t)>=HOLD){h.up[i]=want;h.since[i]=0;}
      }
      h.at=TIPS.map((i,k)=>({x:h.soft[k][0].next(map(1-f.points[i].x),dt),y:h.soft[k][1].next(map(f.points[i].y),dt)}));
      // fingertips held together act as one
      const palm=d3(w[0],w[9])||1;
      for(let k=1;k<TIPS.length;k++)h.joined[k]=d3(w[TIPS[k-1]],w[TIPS[k]])<palm*(h.joined[k]?.36:.26);
      const closed=FINGERS.every(i=>!h.up[i]&&h.score[i]<OFF);
      if(!closed)h.fistAt=0;else h.fistAt||=t;
      h.fist=closed&&t-h.fistAt>=HOLD;
    }
    return this.hands.map(h=>{
      const groups=[];
      TIPS.forEach((i,k)=>{if(!h.up[i])return;const g=groups.at(-1);if(g&&g.at(-1)===k-1&&h.joined[k])g.push(k);else groups.push([k]);});
      return {id:h.id,fist:h.fist,points:h.points,tips:groups.map(g=>({key:h.id+':'+g.map(k=>TIPS[k]).join('+'),hand:h.id,x:g.reduce((s,k)=>s+h.at[k].x,0)/g.length,y:g.reduce((s,k)=>s+h.at[k].y,0)/g.length,score:Math.min(...g.map(k=>h.score[TIPS[k]]))}))};
    });
  }
}
// One or two tips to steer with. A pair is kept while both stay up, so it cannot hop between fingers.
export function choose(tips,before=[]){
  const kept=before.map(b=>tips.find(t=>t.key===b.key));
  if(before.length===2&&kept.every(Boolean))return kept;
  let best=tips.slice(0,1),far=-1;
  tips.forEach((a,i)=>tips.slice(i+1).forEach(b=>{const d=d2(a,b);if(d>far){far=d;best=[a,b];}}));
  return best;
}

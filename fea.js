// Linear stress estimate on a voxel grid: 8-node bricks with incompatible modes (so thin parts bend correctly),
// solved with conjugate gradients. Runs as a module worker in the page and under Node in test/.
// Units: mm, N, MPa.
import {rotation,cutsPart} from './cad.js';

function inside(p){ // point test in world mm, with no mesh involved
  const r=rotation(p.rotation),[px,py,pz]=p.position,[a,b,c]=p.size,q=p.points;
  return (X,Y,Z)=>{
    const x0=X-px,y0=Y-py,z0=Z-pz,x=r[0]*x0+r[3]*y0+r[6]*z0,y=r[1]*x0+r[4]*y0+r[7]*z0,z=r[2]*x0+r[5]*y0+r[8]*z0;
    if(p.shape==='box')return Math.abs(x)<=a/2&&Math.abs(y)<=b/2&&Math.abs(z)<=c/2;
    if(p.shape==='sphere')return x*x+y*y+z*z<=a*a;
    if(p.shape==='cylinder')return Math.abs(z)<=c/2&&Math.hypot(x,y)<=a+(b-a)*(z/c+.5);
    if(Math.abs(y)>a/2)return false;
    let hit=false;
    for(let i=0,j=q.length-1;i<q.length;j=i++)if(q[i][1]>z!==q[j][1]>z&&x<(q[j][0]-q[i][0])*(z-q[i][1])/(q[j][1]-q[i][1])+q[i][0])hit=!hit;
    return hit;
  };
}
const zeros=(n,m)=>Array.from({length:n},()=>new Float64Array(m));
// stiffness and corner-stress matrices of one brick of size H (mm), with E = 1
function element(nu,H){
  const vol=H[0]*H[1]*H[2];
  const l=nu/((1+nu)*(1-2*nu)),g=1/(2*(1+nu)),D=zeros(6,6);
  for(let i=0;i<3;i++){for(let j=0;j<3;j++)D[i][j]=l;D[i][i]+=2*g;D[i+3][i+3]=g;}
  const strain=(cols,grad)=>{const B=zeros(6,cols*3);for(let n=0;n<cols;n++){const [x,y,z]=grad(n),c=n*3;
    B[0][c]=x;B[1][c+1]=y;B[2][c+2]=z;B[3][c]=y;B[3][c+1]=x;B[4][c+1]=z;B[4][c+2]=y;B[5][c]=z;B[5][c+2]=x;}return B;};
  const sign=n=>[n&1?1:-1,n&2?1:-1,n&4?1:-1];
  const at=(x,y,z)=>[strain(8,n=>{const [a,b,c]=sign(n);return [a*(1+b*y)*(1+c*z)/4/H[0],b*(1+a*x)*(1+c*z)/4/H[1],c*(1+a*x)*(1+b*y)/4/H[2]];}),
    strain(3,n=>[0,1,2].map(k=>k===n?-4*[x,y,z][n]/H[n]:0))];
  const mul=(A,B,C,w)=>{for(let i=0;i<A[0].length;i++)for(let k=0;k<6;k++){let s=0;for(let m=0;m<6;m++)s+=A[m][i]*D[m][k];if(s)for(let j=0;j<B[0].length;j++)C[i][j]+=w*s*B[k][j];}};
  const Kuu=zeros(24,24),Kau=zeros(9,24),Kaa=zeros(9,9),s=1/Math.sqrt(3);
  for(let n=0;n<8;n++){const [B,G]=at(...sign(n).map(x=>x*s));mul(B,B,Kuu,vol/8);mul(G,B,Kau,vol/8);mul(G,G,Kaa,vol/8);}
  const C=Kau.map(r=>r.slice()); // C = Kaa^-1 Kau, by elimination
  for(let i=0;i<9;i++){const d=Kaa[i][i];for(let j=0;j<9;j++)Kaa[i][j]/=d;for(let j=0;j<24;j++)C[i][j]/=d;
    for(let r=0;r<9;r++)if(r!==i){const f=Kaa[r][i];if(f){for(let j=0;j<9;j++)Kaa[r][j]-=f*Kaa[i][j];for(let j=0;j<24;j++)C[r][j]-=f*C[i][j];}}}
  const K=new Float64Array(576);
  for(let i=0;i<24;i++)for(let j=0;j<24;j++){let v=Kuu[i][j];for(let k=0;k<9;k++)v-=Kau[k][i]*C[k][j];K[i*24+j]=v;}
  const S=[];
  for(let n=0;n<8;n++){const [B,G]=at(...sign(n)),R=zeros(6,24);
    for(let i=0;i<6;i++)for(let j=0;j<24;j++)for(let m=0;m<6;m++){let e=B[m][j];for(let k=0;k<9;k++)e-=G[m][k]*C[k][j];R[i][j]+=D[i][m]*e;}
    S.push(R);}
  return {K,S};
}
// held: 'bottom','top','left','right','front','back'. where: 'end' or 'spread'. force: [x,y,z] in N.
export function analyse({parts,box,volume,held='bottom',target,where='end',force,E,nu=.35,cells=10000},progress=()=>{}){
  const adds=parts.filter(p=>p.op==='add').map(p=>({p,in:inside(p),cut:parts.filter(c=>c.op==='subtract'&&cutsPart(c,p)).map(inside)}));
  const lo=box.min,size=box.max.map((n,i)=>n-lo[i]),h=Math.max(Math.cbrt(volume/cells),Math.cbrt(size[0]*size[1]*size[2]/6e6));
  const N=size.map(s=>Math.max(1,Math.round(s/h))),[nx,ny,nz]=N,H=size.map((s,i)=>s/N[i]),id=(i,j,k)=>i+nx*(j+ny*k),grid=new Uint8Array(nx*ny*nz); // 1 = solid, 2 = in the loaded part
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=lo[0]+(i+.5)*H[0],y=lo[1]+(j+.5)*H[1],z=lo[2]+(k+.5)*H[2];let v=0;
    for(const a of adds)if(v<2&&a.in(x,y,z)&&!a.cut.some(c=>c(x,y,z)))v=a.p.name===target?2:Math.max(v,1);
    grid[id(i,j,k)]=v;
  }
  // keep only what is attached to the held side
  const [axis,end]={left:[0,0],right:[0,1],front:[1,0],back:[1,1],bottom:[2,0],top:[2,1]}[held],layer=end?N[axis]-1:0;
  const live=new Uint8Array(grid.length),queue=[];
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if([i,j,k][axis]===layer&&grid[id(i,j,k)]){live[id(i,j,k)]=1;queue.push([i,j,k]);}
  if(!queue.length)throw new Error(`Nothing solid on the ${held} side to hold.`);
  while(queue.length){const c=queue.pop();for(let a=0;a<3;a++)for(const d of [-1,1]){const n=[...c];n[a]+=d;if(n[a]<0||n[a]>=N[a])continue;const q=id(...n);if(grid[q]&&!live[q]){live[q]=1;queue.push(n);}}}
  const node=new Map(),pos=[],conn=[],cell=[],loaded=[];
  const nodeAt=(i,j,k)=>{const key=i+(nx+1)*(j+(ny+1)*k);let n=node.get(key);if(n===undefined){n=pos.length;node.set(key,n);pos.push([i,j,k]);}return n;};
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const q=id(i,j,k);if(!live[q])continue;
    if(grid[q]===2)loaded.push(cell.length);
    cell.push([i,j,k]);for(let n=0;n<8;n++)conn.push(nodeAt(i+(n&1),j+(n>>1&1),k+(n>>2)));}
  if(!loaded.length)throw new Error(`"${target}" is not attached to the held side, or is too thin to measure.`);
  const ne=cell.length,nn=pos.length,fixed=new Uint8Array(nn),face=end?N[axis]:0;let anchor=[0,0,0],count=0;
  pos.forEach((p,n)=>{if(p[axis]===face){fixed[n]=1;count++;p.forEach((x,k)=>anchor[k]+=x);}});anchor=anchor.map(x=>x/count);
  const far=c=>Math.hypot(...c.map((x,k)=>(x+.5-anchor[k])*H[k]));let on=loaded;
  if(where==='end'){const d=loaded.map(e=>far(cell[e])),max=d.reduce((a,b)=>Math.max(a,b)),min=d.reduce((a,b)=>Math.min(a,b));on=loaded.filter((e,i)=>d[i]>=max-(max-min)*.08-1e-9);}
  const f=new Float64Array(nn*3),free=[];
  for(const e of on)for(let n=0;n<8;n++)if(!fixed[conn[e*8+n]])free.push(conn[e*8+n]);
  if(!free.length)throw new Error('The load lands only on the held side.');
  for(const n of free)for(let k=0;k<3;k++)f[n*3+k]+=force[k]/free.length;

  const {K,S}=element(nu,H),scale=E,diag=new Float64Array(nn*3),ue=new Float64Array(24);
  for(let e=0;e<ne;e++)for(let n=0;n<8;n++)for(let k=0;k<3;k++)diag[conn[e*8+n]*3+k]+=K[(n*3+k)*25]*scale;
  const apply=(u,out)=>{out.fill(0);for(let e=0;e<ne;e++){
    for(let n=0;n<8;n++){const g=conn[e*8+n]*3;ue[n*3]=u[g];ue[n*3+1]=u[g+1];ue[n*3+2]=u[g+2];}
    for(let i=0;i<24;i++){let s=0;const r=i*24;for(let j=0;j<24;j++)s+=K[r+j]*ue[j];out[conn[e*8+(i/3|0)]*3+i%3]+=s*scale;}}
    for(let n=0;n<nn;n++)if(fixed[n])out[n*3]=out[n*3+1]=out[n*3+2]=0;};
  const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};
  const u=new Float64Array(nn*3),r=f.slice(),z=r.map((x,i)=>x/diag[i]),p=z.slice(),Ap=new Float64Array(nn*3),goal=1e-6*Math.sqrt(dot(f,f));let rz=dot(r,z),it=0,ok=false;
  for(;it<6000;it++){
    apply(p,Ap);const a=rz/dot(p,Ap);for(let i=0;i<u.length;i++){u[i]+=a*p[i];r[i]-=a*Ap[i];}
    const res=Math.sqrt(dot(r,r));if(res<goal){ok=true;break;}
    if(it%50===0)progress(Math.min(.99,Math.log(Math.sqrt(dot(f,f))/res+1)/Math.log(1e6)));
    for(let i=0;i<z.length;i++)z[i]=r[i]/diag[i];const next=dot(r,z),b=next/rz;rz=next;for(let i=0;i<p.length;i++)p[i]=z[i]+b*p[i];
  }
  if(!ok)throw new Error('The estimate did not settle, so there is no result. Try a simpler shape.');
  // stress averaged at the corners, then the worst corner of each cube
  const sum=new Float64Array(nn*6),hits=new Uint8Array(nn);
  for(let e=0;e<ne;e++){for(let n=0;n<8;n++)for(let k=0;k<3;k++)ue[n*3+k]=u[conn[e*8+n]*3+k];
    for(let n=0;n<8;n++){const g=conn[e*8+n];hits[g]++;for(let i=0;i<6;i++){let s=0;for(let j=0;j<24;j++)s+=S[n][i][j]*ue[j];sum[g*6+i]+=s*E;}}}
  const mises=new Float64Array(nn);let deflection=0,peak=0;
  for(let n=0;n<nn;n++){const [a,b,c,d,e,g]=[0,1,2,3,4,5].map(i=>sum[n*6+i]/hits[n]);mises[n]=Math.sqrt(((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(d*d+e*e+g*g));
    peak=Math.max(peak,mises[n]);deflection=Math.max(deflection,Math.hypot(u[n*3],u[n*3+1],u[n*3+2]));}
  const centres=[],stress=[];
  for(let e=0;e<ne;e++){const [i,j,k]=cell[e],hidden=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].every(([a,b,c])=>i+a>=0&&i+a<nx&&j+b>=0&&j+b<ny&&k+c>=0&&k+c<nz&&live[id(i+a,j+b,k+c)]);
    if(hidden)continue;let s=0;for(let n=0;n<8;n++)s=Math.max(s,mises[conn[e*8+n]]);
    centres.push(lo[0]+(i+.5)*H[0],lo[1]+(j+.5)*H[1],lo[2]+(k+.5)*H[2]);stress.push(s);}
  return {peak,deflection,h:H,cells:ne,volumeError:ne*H[0]*H[1]*H[2]/volume-1,iterations:it,centres:new Float32Array(centres),stress:new Float32Array(stress)};
}
if(typeof WorkerGlobalScope!=='undefined')onmessage=e=>{
  try{const r=analyse(e.data,v=>postMessage({progress:v}));postMessage({result:r},[r.centres.buffer,r.stress.buffer]);}
  catch(err){postMessage({error:err.message});}
};

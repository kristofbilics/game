// Roof surfaces: wavefront (hip) roofs, gables, flat caps.
import {ShapeUtils,Vector2} from '../vendor/three.core.js';
const V=(x,y)=>new Vector2(x,y);
export function tri(ring,holes=[]){return ShapeUtils.triangulateShape(ring.map(p=>V(p[0],p[1])),holes.map(h=>h.map(p=>V(p[0],p[1]))));}
export const area=r=>{let a=0;for(let i=0,n=r.length;i<n;i++){const p=r[i],q=r[(i+1)%n];a+=p[0]*q[1]-q[0]*p[1];}return a/2;};
// interior is on the left of each edge for area>0 (inner normal = (-dy,dx))
export function mitres(r){const n=r.length,o=[];
  for(let i=0;i<n;i++){const a=r[(i+n-1)%n],b=r[i],c=r[(i+1)%n]; let ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-b[0],vy=c[1]-b[1],l=Math.hypot(ux,uy)||1,m=Math.hypot(vx,vy)||1;
    const n1=[-uy/l,ux/l],n2=[-vy/m,vx/m],d=1+n1[0]*n2[0]+n1[1]*n2[1],k=1/Math.max(d,.18); o.push([(n1[0]+n2[0])*k,(n1[1]+n2[1])*k,n2,m,[vx/m,vy/m],(ux*vy-uy*vx)<0]);}
  return o;}
export function offset(r,d){const m=mitres(r);return r.map((p,i)=>[p[0]+m[i][0]*d,p[1]+m[i][1]*d]);}
function eventTime(r,m,all){const n=r.length;let t=1e9;
  for(let i=0;i<n;i++){const j=(i+1)%n,e=m[i][4],s=(m[j][0]-m[i][0])*e[0]+(m[j][1]-m[i][1])*e[1]; if(s<-1e-6)t=Math.min(t,m[i][3]/-s);}
  let sp=1e9;
  for(let i=0;i<n;i++)if(m[i][5]){const p=r[i]; for(const[q,mq]of all){const k=q.length; for(let j=0;j<k;j++){if(q===r&&(j===i||(j+1)%k===i))continue; const nn=mq[j][2],d=(p[0]-q[j][0])*nn[0]+(p[1]-q[j][1])*nn[1],v=1-(m[i][0]*nn[0]+m[i][1]*nn[1]); if(d<.01||v<1e-3)continue; const h=d/v; if(h>=sp)continue;
      const x=p[0]+m[i][0]*h,y=p[1]+m[i][1]*h,a=q[j],b=q[(j+1)%k],ma=mq[j],mb=mq[(j+1)%k],e=mq[j][4],s=(x-a[0]-ma[0]*h)*e[0]+(y-a[1]-ma[1]*h)*e[1],L=(b[0]+mb[0]*h-a[0]-ma[0]*h)*e[0]+(b[1]+mb[1]*h-a[1]-ma[1]*h)*e[1]; if(s>-.05&&s<L+.05)sp=h;}}}
  return[t,sp];}
// quad(p0,p1,p2,p3,z0,z1): strip along an eave edge; cap(rings,z)
export function hip(rings,slope,maxD,z,quad,cap){
  let cur=rings.map(r=>r.slice()),d=0;
  for(let it=0;it<60;it++){
    const ms=cur.map(mitres),all=cur.map((r,i)=>[r,ms[i]]); let t=1e9,sp=1e9;
    cur.forEach((r,i)=>{const[a,b]=eventTime(r,ms[i],all);t=Math.min(t,a);sp=Math.min(sp,b);});
    let stop=false,T=t; if(sp<T){T=sp*.97;stop=true;} if(d+T>=maxD){T=maxD-d;stop=true;} if(!(T<1e8))break;
    const nx=cur.map((r,i)=>r.map((p,k)=>[p[0]+ms[i][k][0]*T,p[1]+ms[i][k][1]*T]));
    cur.forEach((r,i)=>{const n=r.length;for(let k=0;k<n;k++){const j=(k+1)%n;quad(r[k],r[j],nx[i][j],nx[i][k],z+d*slope,z+(d+T)*slope);}});
    d+=T;
    cur=nx.map(r=>{let o=r.filter((p,k)=>{const q=r[(k+1)%r.length];return Math.hypot(p[0]-q[0],p[1]-q[1])>.04;}); // merge collinear
      return o.filter((p,k)=>{const a=o[(k+o.length-1)%o.length],b=o[(k+1)%o.length],c=(p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]);return Math.abs(c)>1e-3;});});
    if(cur[0].length<3||Math.abs(area(cur[0]))<.3)return z+d*slope;
    if(cur.slice(1).some(r=>r.length<3))cur=cur.filter(r=>r.length>=3);
    if(stop)break;
  }
  if(cur[0].length>=3)cap(cur,z+d*slope); return z+d*slope;
}
export function clipHalf(r,c,n,s){const o=[],f=p=>((p[0]-c[0])*n[0]+(p[1]-c[1])*n[1])*s;
  for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],fa=f(a),fb=f(b); if(fa>=0)o.push(a); if(fa*fb<0){const t=fa/(fa-fb);o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}
  return o;}
export function obb(r){let best=null; const n=r.length;
  for(let i=0;i<n;i++){const a=r[i],b=r[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1]); if(l<.6)continue; const u=[(b[0]-a[0])/l,(b[1]-a[1])/l]; let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
    for(const p of r){const x=p[0]*u[0]+p[1]*u[1],y=-p[0]*u[1]+p[1]*u[0]; if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
    const A=(x1-x0)*(y1-y0); if(!best||A<best.A-1e-6)best={A,u,x0,x1,y0,y1};}
  if(!best)return null; let{u,x0,x1,y0,y1}=best,cx=(x0+x1)/2,cy=(y0+y1)/2,L=x1-x0,W=y1-y0,c=[cx*u[0]-cy*u[1],cx*u[1]+cy*u[0]]; if(W>L){u=[-u[1],u[0]];[L,W]=[W,L];}
  return{c,u,n:[-u[1],u[0]],L,W};}

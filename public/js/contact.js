// Contact between cars (oriented boxes) and between cars and walls, trees and posts. Runs after everyone has moved.
import {clamp} from './util.js';
const P=[],F=o=>[Math.sin(o.yaw),Math.cos(o.yaw)];
// separating-axis test: returns [nx,nz,depth] pushing a away from b, or null
export function boxes(a,b){const dx=a.x-b.x,dz=a.z-b.z,ra=Math.hypot(a.hl,a.hw),rb=Math.hypot(b.hl,b.hw);if(dx*dx+dz*dz>(ra+rb)**2||Math.abs(a.y-b.y)>2.5)return null;
  const A=F(a),B=F(b),c=Math.abs(A[0]*B[0]+A[1]*B[1]),s=Math.abs(A[0]*B[1]-A[1]*B[0]);let best=1e9,n=null;
  for(const[ax,az,r]of[[A[0],A[1],a.hl+b.hl*c+b.hw*s],[A[1],-A[0],a.hw+b.hl*s+b.hw*c],[B[0],B[1],b.hl+a.hl*c+a.hw*s],[B[1],-B[0],b.hw+a.hl*s+a.hw*c]]){const d=dx*ax+dz*az,o=r-Math.abs(d);if(o<=0)return null;if(o<best){best=o;const k=d<0?-1:1;n=[ax*k,az*k,o];}}return n;}
// contact point: the part of each box that reaches furthest into the other, averaged
function point(a,b,nx,nz){const sup=(o,x,z)=>{const[s,c]=F(o),f=s*x+c*z,l=c*x-s*z,pf=Math.abs(f)<.12?0:Math.sign(f)*o.hl,pl=Math.abs(l)<.12?0:Math.sign(l)*o.hw;return[o.x+s*pf+c*pl,o.z+c*pf-s*pl];},p=sup(a,-nx,-nz),q=sup(b,nx,nz);return[(p[0]+q[0])/2,(p[1]+q[1])/2];}
export function hitCars(a,b,first){const n=boxes(a,b);if(!n)return false;const[nx,nz,d]=n,t=a.kg+b.kg,ka=b.kg/t,kb=a.kg/t;a.push(nx*d*ka,nz*d*ka);b.push(-nx*d*kb,-nz*d*kb);if(!first)return true;
  const rv=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;if(rv<0){const j=-rv*1.15,[px,pz]=point(a,b,nx,nz),tw=(o,k)=>clamp(((pz-o.z)*nx-(px-o.x)*nz)*k*j*.16,-1.4,1.4);const wa=tw(a,ka),wb=-tw(b,kb);a.hitBy(nx*j*ka,nz*j*ka,wa);b.hitBy(-nx*j*kb,-nz*j*kb,wb);}return true;}
// walls, trees, posts for an AI car: circles along the body, swept from the previous position so fast hits cannot skip a wall
export function hitWalls(o,w,px,pz){const r=o.hw,n=Math.max(3,Math.ceil(o.hl*2/(r*1.6))),L=Math.hypot(o.x-px,o.z-pz),m=Math.min(8,Math.ceil(L/.5)||1),ex=o.x,ez=o.z;let hit=false;
  for(let q=1;q<=m&&!hit;q++){o.x=px+(ex-px)*q/m;o.z=pz+(ez-pz)*q/m;w.colliders(o.x,o.z,P);if(!P.length)continue;for(let it=0;it<3;it++){let any=false;const[s,c]=F(o);for(let i=0;i<n;i++){const f=-o.hl+r+(o.hl-r)*2*i/(n-1);for(const k of P){const x=o.x+s*f,z=o.z+c*f;let dx,dz,R;if(k.r!==undefined){if(k.dead||k.soft)continue;dx=x-k.x;dz=z-k.z;R=r+k.r;}else{if(k.y!==undefined?Math.abs(o.y-k.y)>2:o.y>w.h(o.x,o.z)+3)continue;const ax=k.x1-k.x0,az=k.z1-k.z0,t=clamp(((x-k.x0)*ax+(z-k.z0)*az)/(ax*ax+az*az||1e-6),0,1);dx=x-k.x0-ax*t;dz=z-k.z0-az*t;R=r;}
      const d=Math.hypot(dx,dz);if(d>=R)continue;any=hit=true;const nx=d>.01?dx/d:-s,nz=d>.01?dz/d:-c;o.x+=nx*(R-d);o.z+=nz*(R-d);const v=o.vx*nx+o.vz*nz;if(v<0)o.hitBy(-nx*v*1.15,-nz*v*1.15,clamp((nx*c-nz*s)*f*-v*.05,-1.2,1.2));}}if(!any)break;}}
  if(!hit){o.x=ex;o.z=ez;}return hit;}
// Last word on walls: neither the path of a car's centre nor its long axis may cross one. If it would, the car returns to its last free pose.
const cr=(ax,az,bx,bz,cx,cz)=>(bx-ax)*(cz-az)-(bz-az)*(cx-ax),X=(ax,az,bx,bz,g)=>cr(ax,az,bx,bz,g.x0,g.z0)*cr(ax,az,bx,bz,g.x1,g.z1)<0&&cr(g.x0,g.z0,g.x1,g.z1,ax,az)*cr(g.x0,g.z0,g.x1,g.z1,bx,bz)<0;
export function guard(o,w){const G=[];w.colliders(o.x,o.z,G);const e=o.hl-.35,s=Math.sin(o.yaw)*e,c=Math.cos(o.yaw)*e,f=o.free,jump=!f||Math.hypot(o.x-f[0],o.z-f[1])>6;let bad=null;
  for(const g of G){if(g.r!==undefined||(g.y!==undefined?Math.abs(o.y-g.y)>2:o.y>w.h(o.x,o.z)+3))continue;if(!jump&&X(f[0],f[1],o.x,o.z,g)||X(o.x-s,o.z-c,o.x+s,o.z+c,g)){bad=g;break;}}
  if(!bad){if(f){f[0]=o.x;f[1]=o.z;f[2]=o.yaw;}else o.free=[o.x,o.z,o.yaw];return false;}if(jump){o.free=null;return false;}
  {const a=Math.sin(f[2])*e,b=Math.cos(f[2])*e;if(X(f[0]-a,f[1]-b,f[0]+a,f[1]+b,bad)){o.free=null;return false;}} // that pose is no good either (a building loaded around the car): let it drive out
  o.x=f[0];o.z=f[1];o.yaw=f[2];const l=Math.hypot(bad.x1-bad.x0,bad.z1-bad.z0)||1;let nx=-(bad.z1-bad.z0)/l,nz=(bad.x1-bad.x0)/l;if((o.x-bad.x0)*nx+(o.z-bad.z0)*nz<0){nx=-nx;nz=-nz;}const v=o.vx*nx+o.vz*nz;if(v<0)o.hitBy(-nx*v*1.15,-nz*v*1.15,0);if(o.w_!==undefined)o.w_=0;else o.kw=0;return true;}
// player first, then race cars and traffic: a few passes so cars squeezed against a wall settle outside it
export function contacts(player,racers,npcs,w,ghost){const all=ghost?[...racers]:[player,...racers]; // ghost: the player has finished, the others race on through them
  for(let it=0;it<3;it++){let any=false;for(let i=0;i<all.length;i++){for(let j=i+1;j<all.length;j++)any=hitCars(all[i],all[j],it===0)||any;if(all[i]!==player)for(const n of npcs)any=hitCars(all[i],n,it===0)||any;}
    for(const r of racers)hitWalls(r,w,it?r.x:r.px??r.x,it?r.z:r.pz??r.z);player.walls();if(!any)break;}guard(player,w);for(const r of racers){guard(r,w);r.px=r.x;r.pz=r.z;}}
// a knocked traffic car next to a wall: [normal x, normal z, overlap] or null
export function wallAt(o,w){w.colliders(o.x,o.z,P);let b=null;const[s,c]=F(o);for(const f of[-1,0,1])for(const k of P){if(k.r!==undefined||(k.y!==undefined?Math.abs(o.y-k.y)>2:o.y>w.h(o.x,o.z)+3))continue;const x=o.x+s*f*(o.hl-o.hw),z=o.z+c*f*(o.hl-o.hw),ax=k.x1-k.x0,az=k.z1-k.z0,t=clamp(((x-k.x0)*ax+(z-k.z0)*az)/(ax*ax+az*az||1e-6),0,1),dx=x-k.x0-ax*t,dz=z-k.z0-az*t,d=Math.hypot(dx,dz);if(d>.01&&d<o.hw&&(!b||o.hw-d>b[2]))b=[dx/d,dz/d,o.hw-d];}return b;}

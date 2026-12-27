// A* over the full road graph; turn-by-turn; race paths.
import {clamp,angDiff} from './util.js';
const SP=[30,24,21,18,14,11,5,5.5,3.2,2.2];
export class Nav{
  constructor(world){this.w=world;const N=world.G.N;this.g=new Float32Array(N);this.from=new Int32Array(N);this.st=new Uint32Array(N);this.cl=new Uint32Array(N);this.run=0;}
  snap(x,z,maxD=400){const G=this.w.G;return this.w.nearestRoad(x,z,60,e=>G.cls[e]<=7&&!(G.flags[e]&16))||this.w.nearestRoad(x,z,maxD,e=>G.cls[e]<=6)||this.w.nearestRoad(x,z,maxD*3);}
  // a,b: snapped points; dir: preferred travel direction [dx,dz]; race: ignore one-way
  route(a,b,dir,race){const G=this.w.G,run=++this.run,g=this.g,from=this.from,H=[],F=[];const us=race&&race.has?race:null,pk=race?90:40;const cost=e=>(us&&us.has(e)?3.5:1)*(race&&G.cls[e]>=7?5:1)/SP[G.cls[e]]*(G.flags[e]&16?4:1)*(G.cls[e]===7?1.6:1);
    const hv=n=>Math.hypot(G.nx[n]-b.x,G.nz[n]-b.z)/30;
    const push=(n,f)=>{let i=H.length;H.push(n);F.push(f);while(i>0){const p=(i-1)>>1;if(F[p]<=f)break;H[i]=H[p];F[i]=F[p];i=p;}H[i]=n;F[i]=f;};
    const pop=()=>{const r=H[0],n=H.pop(),f=F.pop(),L=H.length;if(L){let i=0;for(;;){let c=2*i+1;if(c>=L)break;if(c+1<L&&F[c+1]<F[c])c++;if(F[c]>=f)break;H[i]=H[c];F[i]=F[c];i=c;}H[i]=n;F[i]=f;}return r;};
    const relax=(n,v,e)=>{if(this.st[n]!==run||v<g[n]){this.st[n]=run;g[n]=v;from[n]=e;push(n,v+hv(n));}};
    const ow=e=>!race&&(G.flags[e]&1);const ca=cost(a.e),fw=dir?dir[0]*a.dx+dir[1]*a.dz:0;
    if(a.e===b.e&&((b.s>=a.s&&fw>=-.3)||(b.s<a.s&&fw<=.3&&!ow(a.e))))return this.build([],a,b);
    relax(G.b[a.e],(G.len[a.e]-a.s)*ca+(fw<-.3?pk:0),-1);if(!ow(a.e))relax(G.a[a.e],a.s*ca+(fw>.3?pk:0),-2);
    const cb=cost(b.e),ea=G.a[b.e],eb=G.b[b.e];let best=1e9,end=-1;
    while(H.length){const f=F[0],n=pop();if(this.cl[n]===run)continue;this.cl[n]=run;if(f>=best)break;
      if(n===ea){const v=g[n]+b.s*cb;if(v<best){best=v;end=n;}}if(n===eb&&!ow(b.e)){const v=g[n]+(G.len[b.e]-b.s)*cb;if(v<best){best=v;end=n;}}
      for(let k=G.adjOff[n];k<G.adjOff[n+1];k++){const e=G.adj[k];if(G.cls[e]>9)continue;if(G.a[e]===n)relax(G.b[e],g[n]+G.len[e]*cost(e)+.4,e);else if(!ow(e))relax(G.a[e],g[n]+G.len[e]*cost(e)+.4,e);}}
    if(end<0)return null;const L=[];let n=end,guard=0;while(from[n]>=0&&guard++<20000){const e=from[n],f=G.b[e]===n;L.push([e,f?1:-1]);n=f?G.a[e]:G.b[e];}L.reverse();return this.build(L,a,b,from[n]===-1?1:-1,end===ea?1:-1);}
  build(L,a,b,sd,ed){const G=this.w.G,P=[],E=[];const add=(x,z,y,e)=>{const l=P.length;if(l>=3&&Math.hypot(P[l-3]-x,P[l-2]-z)<.25)return;P.push(x,z,y);E.push(e);};
    const seg=(e,s0,s1)=>{const o=G.off[e],q=G.off[e+1]-1,at=s=>{let i=o;while(i<q-1&&G.S[i+1]<s)i++;const t=clamp((s-G.S[i])/(G.S[i+1]-G.S[i]||1),0,1);add(G.X[i]+(G.X[i+1]-G.X[i])*t,G.Z[i]+(G.Z[i+1]-G.Z[i])*t,G.Y[i]+(G.Y[i+1]-G.Y[i])*t,e);};at(s0);if(s1>s0){for(let i=o;i<=q;i++)if(G.S[i]>s0&&G.S[i]<s1)add(G.X[i],G.Z[i],G.Y[i],e);}else for(let i=q;i>=o;i--)if(G.S[i]<s0&&G.S[i]>s1)add(G.X[i],G.Z[i],G.Y[i],e);at(s1);};
    if(!L.length&&sd===undefined)seg(a.e,a.s,b.s);else{seg(a.e,a.s,sd>0?G.len[a.e]:0);for(const[e,d]of L)d>0?seg(e,0,G.len[e]):seg(e,G.len[e],0);seg(b.e,ed>0?0:G.len[b.e],b.s);}
    const n=P.length/3,S=new Float32Array(n);for(let i=1;i<n;i++)S[i]=S[i-1]+Math.hypot(P[i*3]-P[i*3-3],P[i*3+1]-P[i*3-2]);return{P:new Float32Array(P),S,E,n,len:S[n-1]||0};}
  turns(r){const G=this.w.G,T=[],nm=e=>G.names[G.name[e]]||G.names[G.ref[e]]||'';const at=(s)=>{let i=1;while(i<r.n-1&&r.S[i]<s)i++;const t=clamp((s-r.S[i-1])/(r.S[i]-r.S[i-1]||1),0,1);return[r.P[i*3-3]+(r.P[i*3]-r.P[i*3-3])*t,r.P[i*3-2]+(r.P[i*3+1]-r.P[i*3-2])*t];};
    for(let i=1;i<r.n-1;i++)if(r.E[i]!==r.E[i-1]||r.E[i+1]!==r.E[i]){const s=r.S[i];if(T.length&&s-T[T.length-1].s<16)continue;const j=i;if(!r.deg)r.deg=1;const p0=at(s-14),p=at(s),p1=at(s+14),a0=Math.atan2(p[0]-p0[0],p[1]-p0[1]),a1=Math.atan2(p1[0]-p[0],p1[1]-p[1]),d=angDiff(a1,a0);const e2=r.E[Math.min(r.n-1,j+2)];if(Math.abs(d)>.62)T.push({s,d:Math.abs(d)>2.6?'u':d>0?'l':'r',name:nm(e2)});}return T;}
  project(r,x,z,from=0,win=1e9){let b=null,bd=1e9;for(let i=Math.max(1,from);i<r.n;i++){if(r.S[i-1]-(r.S[Math.max(0,from)]||0)>win)break;const ax=r.P[i*3-3],az=r.P[i*3-2],dx=r.P[i*3]-ax,dz=r.P[i*3+1]-az,l=dx*dx+dz*dz||1e-6,t=clamp(((x-ax)*dx+(z-az)*dz)/l,0,1),d=Math.hypot(x-ax-dx*t,z-az-dz*t);if(d<bd){bd=d;b={i:i-1,d,s:r.S[i-1]+Math.sqrt(l)*t,x:ax+dx*t,z:az+dz*t};}}return b;}
  // race path: join waypoints, resample every 4 m, round the corners, compute corner speeds
  racePath(wps,loop,spur=160){const G=this.w.G,sn=wps.map(p=>this.w.nearestRoad(p[0],p[1],4,e=>G.cls[e]<=7)||this.w.nearestRoad(p[0],p[1],160,e=>G.cls[e]<=6)||this.snap(p[0],p[1]));if(sn.some(s=>!s)||sn.length<2)return null;const seq=loop?[...sn,sn[0]]:sn;let P=[],dir=null;const used=new Set();const wi=[];for(let i=0;i<seq.length-1;i++){const r=this.route(seq[i],seq[i+1],dir,used);if(!r)return null;for(const e of r.E)used.add(e);wi.push(Math.max(0,P.length-1));for(let k=P.length?1:0;k<r.n;k++)P.push([r.P[k*3],r.P[k*3+1],r.P[k*3+2]]);if(r.n>1)dir=[r.P[r.n*3-3]-r.P[r.n*3-6],r.P[r.n*3-2]-r.P[r.n*3-5]];const l=dir?Math.hypot(...dir)||1:1;if(dir)dir=[dir[0]/l,dir[1]/l];}
    if(P.length<2)return null;
    { // drop short out-and-back spurs so a pin on a side street does not force a U-turn
      const eq=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.6,last=wi.length-1;if(loop){const n=P.length;let k=1,L=0;while(k<n/3&&eq(P[k],P[n-1-k])){L+=Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]);k++;}if(k>1&&L<spur){P=P.slice(k-1,n-k+1);for(let i=0;i<=last;i++)wi[i]=Math.max(0,wi[i]-k+1);}}
      for(let q=1;q<=last;q++){const i=wi[q];let k=1,L=0;while(i-k>0&&i+k<P.length-1&&eq(P[i-k],P[i+k])){L+=Math.hypot(P[i-k][0]-P[i-k+1][0],P[i-k][1]-P[i-k+1][1]);k++;}if(k>1&&L<spur){const d=2*(k-1);P.splice(i-k+1,d);wi[q]=i-k+1;for(let j=q+1;j<=last;j++)wi[j]-=d;}}}
    const S=[0];for(let i=1;i<P.length;i++)S.push(S[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));const L=S[S.length-1],n=Math.max(8,Math.round(L/4)),st=L/n;let Q=[],k=1;const m=loop?n:n+1;for(let i=0;i<m;i++){const s=i*st;while(k<S.length-1&&S[k]<s)k++;const t=clamp((s-S[k-1])/(S[k]-S[k-1]||1),0,1);Q.push([0,1,2].map(q=>P[k-1][q]+(P[k][q]-P[k-1][q])*t));}
    const gi=i=>loop?(i+m)%m:clamp(i,0,m-1);for(let it=0;it<4;it++)Q=Q.map((p,i)=>i===0&&!loop||i===m-1&&!loop?p:[0,1,2].map(q=>(Q[gi(i-1)][q]+2*p[q]+Q[gi(i+1)][q])/4));
    const v=new Float32Array(m).fill(95),dirs=Q.map((p,i)=>{const a=Q[gi(i-1)],b=Q[gi(i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[(b[0]-a[0])/l,(b[1]-a[1])/l];});const curv=Q.map((p,i)=>{const k=n=>{const a=dirs[gi(i-n)],b=dirs[gi(i+n)];return Math.atan2(a[0]*b[1]-a[1]*b[0],a[0]*b[0]+a[1]*b[1])/(2*n*st);},k1=k(1)*.9,k2=k(2);return Math.abs(k1)>Math.abs(k2)?k1:k2;});
    const cps=wps.map((_,i)=>i===seq.length-1?L:S[wi[i]]??L);const all=[];const src=loop?[...cps.slice(1),L]:cps.slice(1);let pv=0;for(const c of src){const g=c-pv,q=Math.max(1,Math.round(g/420));for(let i=1;i<=q;i++)all.push(pv+g*i/q);pv=c;}
    // free asphalt left and right of the line, for a car centre
    const lim=[new Float32Array(m),new Float32Array(m)],on=(x,z)=>{for(const f of[e=>G.cls[e]<=9,e=>G.cls[e]<=7&&G.wid[e]>58,e=>G.cls[e]<=7&&G.wid[e]>66]){const r=this.w.nearestRoad(x,z,8,f);if(r&&r.d<G.wid[r.e]/20-.75)return true;}return false;};
    for(let i=0;i<m;i++)for(const s of[0,1]){let u=0;while(u<3.8&&on(Q[i][0]-dirs[i][1]*(u+.4)*(s?1:-1),Q[i][1]+dirs[i][0]*(u+.4)*(s?1:-1)))u+=.4;lim[s][i]=u;}
    const min=a=>a.map((v,i)=>Math.min(a[gi(i-1)],v,a[gi(i+1)]));
    return{Q,dirs,curv,kx:curv.map((v,i)=>Math.max(Math.abs(curv[gi(i-1)]),Math.abs(v),Math.abs(curv[gi(i+1)]))),lo:min(lim[0]),hi:min(lim[1]),step:st,len:L,loop,m,edges:used,cps:all.filter((c,i,A)=>!i||c-A[i-1]>20||i===A.length-1),wps:cps};}
}
export function pathAt(p,s){let u=s/p.step;const m=p.m;if(p.loop){u=((u%m)+m)%m;}else u=clamp(u,0,m-1.001);const i=Math.floor(u),t=u-i,a=p.Q[i],b=p.Q[p.loop?(i+1)%m:Math.min(m-1,i+1)],d=p.dirs[i];return{x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,l:a[2]+(b[2]-a[2])*t,dx:d[0],dz:d[1],k:p.curv[i],i};}
// yaw: which way the car faces, to tell the two directions apart where a course uses the same road twice
export function pathProject(p,x,z,s,win=60,yaw){const hx=yaw===undefined?0:Math.sin(yaw),hz=yaw===undefined?0:Math.cos(yaw);let bs=s,bd=1e9;for(let q=-win;q<=win;q+=p.step){const a=pathAt(p,s+q),d=(a.x-x)**2+(a.z-z)**2+(a.dx*hx+a.dz*hz<-.3?150:0);if(d<bd){bd=d;bs=s+q;}}const a=pathAt(p,bs);bs+=(x-a.x)*a.dx+(z-a.z)*a.dz;return{s:bs,d:Math.hypot(a.x-x,a.z-z),a};}

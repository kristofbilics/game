// Builds one 500 m tile at a time: buildings, roads, ground areas, trees, furniture, collision.
import {loadBin,decodeHeight,heightFn,decodeRoads,decodeWater,clsAt,hash,rngFrom,HALF,CN,CS,TILE,PACK,fetchBytes,parseBin} from './util.js';
import {tri,hip,clipHalf,obb,offset,area} from './roofs.js';
let H,h,C,R,segIdx,segOff,packs=new Map(),deg,dirs,towns=[];
const NT=128;
const cls=(x,z)=>clsAt(C,Math.min(CN-1,Math.max(0,(z+HALF)/CS|0))*CN+Math.min(CN-1,Math.max(0,(x+HALF)/CS|0)));
const tileOf=(x,z)=>Math.min(NT-1,Math.max(0,(z+HALF)/TILE|0))*NT+Math.min(NT-1,Math.max(0,(x+HALF)/TILE|0));

const ptAt=(e,s)=>{let i=R.off[e];const q=R.off[e+1]-1;while(i<q-1&&R.S[i+1]<s)i++;const l=Math.hypot(R.X[i+1]-R.X[i],R.Z[i+1]-R.Z[i])||1,f=Math.max(0,Math.min(1,(s-R.S[i])/l));return[R.X[i]+(R.X[i+1]-R.X[i])*f,R.Z[i]+(R.Z[i+1]-R.Z[i])*f,(R.X[i+1]-R.X[i])/l,(R.Z[i+1]-R.Z[i])/l,R.Y[i]];};
let WA,WT;
async function init({base,lite}){
  init.packs=lite?6:14;
  let done=0; const pr=n=>{done+=n;postMessage({t:'progress',n:done});};
  const [sj,hb,cb,rb,pj,wb]=await Promise.all([fetch(base+'data/signs.json').then(r=>r.json()),loadBin(base+'data/height.bin',pr),loadBin(base+'data/class4.bin',pr),loadBin(base+'data/roads.bin',pr),fetch(base+'data/places.json').then(r=>r.json()),loadBin(base+'data/water.bin',pr)]);
  WA=decodeWater(wb); WT=WA.index(TILE);
  H=decodeHeight(hb); h=heightFn(H); C=cb.c; R=decodeRoads(rb); towns=pj.towns.filter(t=>t[1]<=3); init.tiles=new Set(pj.tiles.map(t=>t.join('_'))); init.base=base;
  const cnt=new Uint32Array(NT*NT+1),each=f=>{for(let e=0;e<R.ne;e++)for(let i=R.off[e];i<R.off[e+1]-1;i++)f(e,i,tileOf((R.X[i]+R.X[i+1])/2,(R.Z[i]+R.Z[i+1])/2));};
  each((e,i,t)=>cnt[t+1]++); for(let i=0;i<NT*NT;i++)cnt[i+1]+=cnt[i]; segOff=cnt.slice(); segIdx=new Uint32Array(cnt[NT*NT]*2); const f=cnt.slice(); each((e,i,t)=>{const k=f[t]++;segIdx[k*2]=e;segIdx[k*2+1]=i;});
  init.fill=sj.fill||[];init.marks=new Map(); for(const m of sj.marks){const p=ptAt(m[1],m[2]),t=tileOf(p[0],p[1]);let l=init.marks.get(t);if(!l)init.marks.set(t,l=[]);l.push([m[0],m[1],m[2],m[3],p]);}
  // junction info: number of real roads, and how far markings stop short of the node
  deg=new Uint8Array(R.N); dirs=new Float32Array(R.N*2); const cut=init.cut=new Float32Array(R.N),big=init.big=new Uint8Array(R.N),wd=init.wd=new Float32Array(R.N);
  for(let n=0;n<R.N;n++){let c=0,w=0,m=0,mk=0; for(let k=R.adjOff[n];k<R.adjOff[n+1];k++){const e=R.adj[k],cl=R.cls[e]; if(cl<=9){m++;wd[n]=Math.max(wd[n],R.wid[e]/20);} if(cl<=6){c++;w=Math.max(w,R.wid[e]/20);if(cl<=3)mk++;}}
    deg[n]=m; cut[n]=c>=3?w+1.2:-1e4; big[n]=c>=3&&mk>=3?1:0;
    if(m===2){const E=[];for(let k=R.adjOff[n];k<R.adjOff[n+1];k++)if(R.cls[R.adj[k]]<=9)E.push(R.adj[k]); if(E[0]!==E[1]){const d=E.map(e=>{const s=R.a[e]===n,p=s?R.off[e]:R.off[e+1]-1,q=s?p+1:p-1,l=Math.hypot(R.X[q]-R.X[p],R.Z[q]-R.Z[p])||1;return[(R.X[q]-R.X[p])/l,(R.Z[q]-R.Z[p])/l];}); let x=d[0][0]-d[1][0],z=d[0][1]-d[1][1],l=Math.hypot(x,z); if(l>1.2){dirs[n*2]=x/l;dirs[n*2+1]=z/l;}}}}
  // where a road gets narrower without a junction, its edge runs over to the new width instead of stepping
  init.ta=new Float32Array(R.ne*2);for(let e=0;e<R.ne;e++){if(R.cls[e]>7)continue;for(const s of[0,1]){const n=s?R.b[e]:R.a[e];if(deg[n]!==2)continue;for(let k=R.adjOff[n];k<R.adjOff[n+1];k++){const q=R.adj[k];if(q!==e&&R.cls[q]<=7&&R.wid[q]<R.wid[e])init.ta[e*2+s]=(R.wid[e]-R.wid[q])/20;}}}
  // where a raised road goes on narrower, its edge starts at the wider one and closes in over FL metres
  init.fl=new Float32Array(R.ne*2);for(let e=0;e<R.ne;e++){if(R.cls[e]>7)continue;for(const s of[0,1]){const n=s?R.b[e]:R.a[e];if(R.ny[n]<.12)continue;const d=(q,at)=>{const a=at?R.off[q]:R.off[q+1]-1,b=at?a+1:a-1,l=Math.hypot(R.X[b]-R.X[a],R.Z[b]-R.Z[a])||1;return[(R.X[b]-R.X[a])/l,(R.Z[b]-R.Z[a])/l];},v=d(e,!s);for(let k=R.adjOff[n];k<R.adjOff[n+1];k++){const q=R.adj[k];if(q===e||R.cls[q]>7||R.wid[q]<=R.wid[e])continue;const w=d(q,R.a[q]===n);if(v[0]*w[0]+v[1]*w[1]<-.8)init.fl[e*2+s]=Math.max(init.fl[e*2+s],(R.wid[q]-R.wid[e])/20);}}}
  raised();
  postMessage({t:'ready'},[]);
}
const regions=new Map(); // 16 km files, each holding up to 16 packs
async function region(k,x,z){const g=x+'_'+z;if(!regions.has(g))regions.set(g,fetchBytes(init.base+'data/g/'+g+'.bin').catch(e=>{regions.delete(g);throw e;}));const b=await regions.get(g),n=new DataView(b.buffer,b.byteOffset).getUint32(0,true),[o,l]=JSON.parse(new TextDecoder().decode(b.subarray(4,4+n)))[k];return parseBin(b.subarray(4+n+o,4+n+o+l));}
async function pack(px,pz){const k=px+'_'+pz; if(!init.tiles.has(k))return null; if(!packs.has(k)){packs.set(k,(async()=>{const p=await region(k,px>>2,pz>>2); p.ox=p.meta.o[0];p.oz=p.meta.o[1];
    const un=(n,r,X,Z)=>{const out=[];let ri=0,vi=0;for(let i=0;i<n.length;i++){const rs=[];for(let j=0;j<n[i];j++){let x=0,z=0;const g=[];for(let c=0;c<r[ri];c++,vi++){x+=X[vi];z+=Z[vi];g.push([x/10,z/10]);}ri++;rs.push(g);}out.push(rs);}return out;};
    p.B=un(p.bn,p.br,p.bx,p.bz); p.A=un(p.an,p.ar,p.ax,p.az); let q=0; p.F=Array.from(p.fr,n=>{const g=[];for(let i=0;i<n;i++,q++)g.push([p.fx[q]/10,p.fz[q]/10]);return g;});
    const by=(c,m)=>{const o=Array.from({length:64},()=>[]);c.forEach((v,i)=>o[v].push(i));return o;}; p.cB=by(p.bc);p.cA=by(p.ac);p.cP=by(p.pc);p.cF=by(p.fc);p.sg=Array.from({length:64},()=>[]);for(const s of p.meta.s)p.sg[s[0]].push(s); p.lab=new Map(p.meta.l.map(l=>[l[1],l])); return p;})().catch(e=>{packs.delete(k);throw e;})); if(packs.size>init.packs)packs.delete(packs.keys().next().value);} return packs.get(k);}

class Geo{constructor(){this.p=[];this.n=[];this.uv=[];this.c=[];this.i=[];this.d=[];this.ix=[];this.k=0;}
  v(x,y,z,nx,ny,nz,u,v,c,info,d0,d1){this.p.push(x,y,z);this.n.push(nx*127|0,ny*127|0,nz*127|0,0);this.uv.push(u,v);this.c.push(c[0],c[1],c[2],255);this.i.push(info[0],info[1],info[2],info[3]);this.d.push(d0,d1);return this.k++;}
  t(a,b,c){this.ix.push(a,b,c);}
  // triangle with automatic upward/outward flat normal
  poly(pts,c,info,up=1,uvf,d0=0,d1=0){const a=pts[0],b=pts[1],d=pts[2];let nx=(b[1]-a[1])*(d[2]-a[2])-(b[2]-a[2])*(d[1]-a[1]),ny=(b[2]-a[2])*(d[0]-a[0])-(b[0]-a[0])*(d[2]-a[2]),nz=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]),l=Math.hypot(nx,ny,nz);
    if(l<1e-5&&pts.length>3){const e=pts[3];nx=(d[1]-a[1])*(e[2]-a[2])-(d[2]-a[2])*(e[1]-a[1]);ny=(d[2]-a[2])*(e[0]-a[0])-(d[0]-a[0])*(e[2]-a[2]);nz=(d[0]-a[0])*(e[1]-a[1])-(d[1]-a[1])*(e[0]-a[0]);l=Math.hypot(nx,ny,nz);}
    if(l<1e-7)return; nx/=l;ny/=l;nz/=l; const f=up&&ny<0; if(f){nx=-nx;ny=-ny;nz=-nz;}
    const k=pts.map((p,j)=>{const u=uvf?uvf(p,j):[0,0];return this.v(p[0],p[1],p[2],nx,ny,nz,u[0],u[1],c,info,d0,d1);}); for(let i=1;i<k.length-1;i++)f?this.t(k[0],k[i+1],k[i]):this.t(k[0],k[i],k[i+1]);}
  out(tr){const o={p:new Float32Array(this.p),n:new Int8Array(this.n),uv:new Float32Array(this.uv),c:new Uint8Array(this.c),i:new Uint8Array(this.i),d:new Float32Array(this.d),ix:new Uint32Array(this.ix)}; for(const k in o)tr.push(o[k].buffer); return this.k?o:null;}}

const HOUSE=0,PANEL=1,OLD=2,INDUST=3,RETAIL=4,CHURCH=5,SHED=6,PUBLIC=7,FARM=8,GLASS=9,ROOF=20,FLATR=21,PLAIN=22,HEDGE=23,CLOCK=24;
const SL=[.72,.35,.68,.18,.18,1.05,.5,.5,.5,.35];
function box(g,c,u,hw,hd,y0,y1,col,info,top=true){const n=[-u[1],u[0]],P=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(q=>[c[0]+u[0]*q[0]+n[0]*q[1],c[1]+u[1]*q[0]+n[1]*q[1]]); for(let i=0;i<4;i++){const a=P[i],b=P[(i+1)%4],w=Math.hypot(b[0]-a[0],b[1]-a[1]); g.poly([[b[0],y0,b[1]],[a[0],y0,a[1]],[a[0],y1,a[1]],[b[0],y1,b[1]]],col,info,0,(p,j)=>[j===0||j===3?w:0,j<2?0:y1-y0],w,y1-y0);} if(top)g.poly(P.map(q=>[q[0],y1,q[1]]),col,[PLAIN,0,0,0]); return P;}
// surface of revolution with n sides, prof=[[r,y],...]
function lathe(g,x,z,n,prof,col,info,rot=0){for(let k=0;k<prof.length-1;k++){const[r0,y0]=prof[k],[r1,y1]=prof[k+1]; for(let i=0;i<n;i++){const a=rot+i/n*6.28318,b=rot+(i+1)/n*6.28318,q=(r,t,y)=>[x+Math.cos(t)*r,y,z+Math.sin(t)*r],w=2*Math.max(r0,r1)*Math.sin(Math.PI/n);
    const pts=r1<.02?[q(r0,b,y0),q(r0,a,y0),q(0,a,y1)]:r0<.02?[q(0,a,y0),q(r1,a,y1),q(r1,b,y1)]:[q(r0,b,y0),q(r0,a,y0),q(r1,a,y1),q(r1,b,y1)]; g.poly(pts,col,info,0,(p,j)=>[(j===0||j===3)?w:0,p[1]-prof[0][1]],w,prof[prof.length-1][1]-prof[0][1]);}}}
function tower(g,c,u,w,y,ht,cap,wall,roof,seed){
  const body=cap===1?ht*.55:cap===2?ht*.74:ht*.68; box(g,c,u,w/2,w/2,y-1,y+body,wall,[CHURCH,1,seed,1],false);
  const r=w*.5*1.4142,rot=Math.atan2(u[1],u[0])+Math.PI/4,cop=[98,122,108];
  if(cap===2){lathe(g,c[0],c[1],4,[[r*1.06,y+body],[0,y+ht]],roof,[ROOF,0,seed,0],rot);}
  else if(cap===1){lathe(g,c[0],c[1],8,[[w*.5*1.03,y+body],[w*.36,y+body+ht*.08],[0,y+ht]],[92,96,100],[PLAIN,0,0,0],rot+Math.PI/8-Math.PI/4);for(let i=0;i<4;i++){const a=rot+i*Math.PI/2;lathe(g,c[0]+Math.cos(a)*r*.82,c[1]+Math.sin(a)*r*.82,4,[[w*.12,y+body],[0,y+body+ht*.14]],[92,96,100],[PLAIN,0,0,0],a);}}
  else{const s=ht-body,Y=y+body; lathe(g,c[0],c[1],8,[[w*.58,Y],[w*.6,Y+s*.05],[w*.52,Y+s*.18],[w*.38,Y+s*.3],[w*.27,Y+s*.4],[w*.25,Y+s*.52],[w*.33,Y+s*.58],[w*.29,Y+s*.68],[w*.1,Y+s*.78],[.12,Y+s*.84],[.06,Y+s]],roof[0]>roof[1]*1.25&&hash(seed,3)<.5?roof:cop,[PLAIN,0,0,0],rot);}
}
// Szombathely town hall: concrete base with long window strips, and the tower of ribbed concrete bands on a recessed neck
function hall(g,W,r,base,lift){
  const C=[186,180,167],C2=[158,152,140],DK=[34,40,48],FR=[128,130,130],P0=[PLAIN,0,0,0],grow=(q,d)=>d?offset(q,-d):q;
  const edges=(q,f)=>{for(let k=0;k<q.length;k++){const a=q[k],b=q[(k+1)%q.length],w=Math.hypot(b[0]-a[0],b[1]-a[1]);if(w>.1)f(a,[(b[0]-a[0])/w,(b[1]-a[1])/w],w,k);}};
  const face=(a,u,s0,s1,y0,y1,o,c)=>{const q=(s,y)=>[a[0]+u[0]*s+u[1]*o,base+y,a[1]+u[1]*s-u[0]*o];g.poly([q(s1,y0),q(s0,y0),q(s0,y1),q(s1,y1)],c,P0,0);};
  const side=(a,u,s,y0,y1,o0,o1,c,d)=>{const q=(o,y)=>[a[0]+u[0]*s+u[1]*o,base+y,a[1]+u[1]*s-u[0]*o],v=[q(o1,y0),q(o0,y0),q(o0,y1),q(o1,y1)];g.poly(d>0?v:v.reverse(),c,P0,0);};
  const ring=(q0,q1,y0,y1,c,up)=>{for(let k=0;k<q0.length;k++){const j=(k+1)%q0.length,v=(q,y)=>[q[0],base+y,q[1]];g.poly([v(q0[j],y0),v(q0[k],y0),v(q1[k],y1),v(q1[j],y1)],c,P0,up);}};
  const slab=(o,y0,y1,c)=>{const q=grow(r,o);edges(q,(a,u,w)=>face(a,u,0,w,y0,y1,0,c));ring(r,q,y0,y0,C2,0);ring(r,q,y1,y1,c,1);return q;};
  const lid=(q,y,c)=>{for(const t of tri(q))g.poly(t.map(k=>[q[k][0],base+y,q[k][1]]),c,[FLATR,PUBLIC,7,0],1,v=>[v[0],v[2]]);};
  const strip=(a,u,s0,s1,y0,y1)=>{face(a,u,s0,s1,y0,y1,.04,DK);const n=Math.max(1,Math.round((s1-s0)/1.45));for(let k=0;k<=n;k++){const s=s0+(s1-s0)*k/n;face(a,u,Math.max(s0,s-.07),Math.min(s1,s+.07),y0,y1,.07,FR);}face(a,u,s0,s1,y0-.08,y0+.04,.08,FR);};
  if(lift){const bands=[[11.5,14.15],[15.75,17.25],[18.85,20.35],[21.95,23.45],[25.05,27.7]];
    edges(r,(a,u,w)=>{for(let k=0;k<4;k++)strip(a,u,.02,w-.02,bands[k][1],bands[k+1][0]);});
    for(const[y0,y1]of bands){const q=slab(.6,y0,y1,C2);edges(q,(a,u,w)=>{const n=Math.round(w/.9);for(let k=0;k<n;k++){const s=w*(k+.5)/n;face(a,u,s-.27,s+.27,y0,y1,.2,C);side(a,u,s-.27,y0,y1,0,.2,C2,-1);side(a,u,s+.27,y0,y1,0,.2,C2,1);}});}
    const q=grow(r,.6),n=grow(r,-2.4);ring(n,q,9.9,11.5,[138,132,121],0);edges(n,(a,u,w)=>face(a,u,0,w,7.2,9.9,0,[122,117,107]));lid(grow(r,.58),27.45,[150,146,138]);
    const o=obb(r);if(o)box(g,o.c,o.u,3.2,2.4,base+27.4,base+30,C2,P0);return;}
  edges(r,(a,u,w)=>{const mx=a[0]+u[0]*w/2+W.ox,mz=a[1]+u[1]*w/2+W.oz,door=Math.hypot(mx+28.7,mz-101.5)<4;face(a,u,0,w,-1.2,6.4,0,C);face(a,u,0,w,3.35,3.6,.06,C2);if(w<4)return;
    strip(a,u,.9,w-.9,4.55,6.1);const n=Math.max(1,Math.round(w/9.5)),l=w/n;for(let k=0;k<n;k++)if(door&&k===(n>>1)){strip(a,u,l*k+.5,l*k+l-.5,.05,2.9);const c=[a[0]+u[0]*l*(k+.5)+u[1]*1.4,a[1]+u[1]*l*(k+.5)-u[0]*1.4];box(g,c,u,l/2,1.5,base+3,base+3.35,C,P0);}else strip(a,u,l*k+.6,l*k+l-.6,1.05,2.6);
    if(Math.hypot(mx+64.4,mz-113.8)<4){const s=w-2.2,v=(x,y)=>[a[0]+u[0]*(s-x)+u[1]*.62,base+y,a[1]+u[1]*(s-x)-u[0]*.62];g.poly([v(-.45,6.75),v(0,6.4),v(.45,6.75),v(.45,7.7),v(-.45,7.7)],[150,34,38],P0,0);}});
  slab(.5,6.3,8.1,C);lid(r,7.7,[150,146,138]);
}
function building(g,p,i,W){
  const rings=p.B[i],st=p.bs[i]&15,shop=p.bs[i]>>4&1,core=p.bs[i]>>5&1,n=p.bs.length; let ht=p.bh[i]/10; const fl=p.bf[i]; let rt=p.bt[i];
  const col=a=>[p[a][i],p[a][i+n],p[a][i+2*n]],wc=col('bwc'),rc=col('brc'),acc=col('bacc'),dx=p.ox-W.ox,dz=p.oz-W.oz,ls=rings.map(r=>r.map(q=>[q[0]+dx,q[1]+dz])),r0=ls[0];
  let lo=1e9,hi=-1e9; for(const q of r0){const y=h(q[0]+W.ox,q[1]+W.oz);lo=Math.min(lo,y);hi=Math.max(hi,y);} const base=lo*.4+hi*.6,bot=lo-.6+p.bm[i]/5,top=base+ht,seed=(hash(p.bx[i%p.bx.length],i,7)*255)|0,lab=p.lab.get(i),lift=p.bm[i]>0;
  const o=obb(r0); if(!o)return; const A=Math.abs(area(r0)),slope=SL[st]*(st===HOUSE?.85+hash(seed,1)*.35:1),info=[st,Math.max(1,fl),seed,(shop?1:0)|(core?2:0)|(acc[0]+acc[1]+acc[2]>0?4:0)];
  if(st===10){hall(g,W,r0,base,lift);if(!lift)for(let k=0;k<r0.length;k++){const a=r0[k],b=r0[(k+1)%r0.length];W.col.push(a[0]+W.ox,a[1]+W.oz,b[0]+W.ox,b[1]+W.oz);}return;}
  let wallTop=()=>top,ridge=null;
  if(rt===1&&(ls.length>1||(r0.length>12&&A/(o.L*o.W)<.6)))rt=2;
  if(rt===1||rt===4){const nn=o.n,d=q=>(q[0]-o.c[0])*nn[0]+(q[1]-o.c[1])*nn[1]; const hs=o.W/2; let sl=slope; if(hs*sl>(st===CHURCH?11:4.6))sl=(st===CHURCH?11:4.6)/hs;
    const f=rt===1?q=>top+Math.max(0,hs-Math.abs(d(q)))*sl:q=>top+(d(q)+hs)*.16; wallTop=f; ridge=rt===1?nn:null;
    const ov=st===SHED?.15:.45,big=offset(r0,-ov),bad=big.some((q,k)=>Math.hypot(q[0]-r0[k][0],q[1]-r0[k][1])>ov*3.2),ro=bad?r0:big,yy=rt===1?q=>top+(hs-Math.abs(d(q)))*sl+.06:q=>f(q)+.06;
    for(const s of rt===1?[1,-1]:[0]){const half=s?clipHalf(ro,o.c,nn,s):ro; if(half.length<3)continue; const T=tri(half); for(const t of T)g.poly(t.map(k=>[half[k][0],yy(half[k]),half[k][1]]),rc,[ROOF,st,seed,0],1,q=>[(q[0]-o.c[0])*o.u[0]+(q[2]-o.c[1])*o.u[1],Math.abs(d([q[0],q[2]]))*1.2]);}
    if(!bad&&rt===1)for(let k=0;k<ro.length;k++){const a=ro[k],b=ro[(k+1)%ro.length]; if(d(a)*d(b)<0)continue; g.poly([[b[0],yy(b)-.22,b[1]],[a[0],yy(a)-.22,a[1]],[a[0],yy(a),a[1]],[b[0],yy(b),b[1]]],[92,76,62],[PLAIN,0,0,0],0);}
  }else if(rt===2||rt===3){const ov=st===SHED?.1:.4,grown=offset(r0,-ov),bad=grown.some((q,k)=>Math.hypot(q[0]-r0[k][0],q[1]-r0[k][1])>ov*3.2),rr=[bad?r0:grown,...ls.slice(1)],mx=(st===OLD?5.2:st===HOUSE?4.2:4.5)/slope,z0=top-(bad?0:ov*slope*.5);
    hip(rr,slope,mx,z0,(a,b,c,d,y0,y1)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l,uv=q=>[(q[0]-a[0])*ux+(q[2]-a[1])*uz,((q[0]-a[0])*-uz+(q[2]-a[1])*ux)*1.2]; const P=[[a[0],y0,a[1]],[b[0],y0,b[1]],[c[0],y1,c[1]],[d[0],y1,d[1]]]; if(Math.hypot(c[0]-d[0],c[1]-d[1])<.05)P.pop(); g.poly(P,rc,[ROOF,st,seed,0],1,uv);},
      (rs,z)=>{const all=rs.flat();for(const t of tri(rs[0],rs.slice(1)))g.poly(t.map(k=>[all[k][0],z,all[k][1]]),rc,[Math.abs(area(rs[0]))>30?FLATR:ROOF,st,seed,0],1,q=>[q[0],q[2]]);});
    if(!bad)for(let k=0;k<grown.length;k++){const a=grown[k],b=grown[(k+1)%grown.length],a0=r0[k],b0=r0[(k+1)%r0.length]; g.poly([[b[0],z0-.2,b[1]],[a[0],z0-.2,a[1]],[a[0],z0,a[1]],[b[0],z0,b[1]]],st===OLD?[226,218,200]:[96,80,66],[PLAIN,0,0,0],0); g.poly([[a0[0],z0-.2,a0[1]],[b0[0],z0-.2,b0[1]],[b[0],z0-.2,b[1]],[a[0],z0-.2,a[1]]],[200,192,176],[PLAIN,0,0,0],0);}
  }else{const all=ls.flat(),y=st===SHED?top:top-.35; for(const t of tri(ls[0],ls.slice(1)))g.poly(t.map(k=>[all[k][0],y,all[k][1]]),rc,[FLATR,st,seed,0],1,q=>[q[0],q[2]]);
    if(st===PANEL&&A>150){const k=Math.max(1,Math.round(o.L/22)); for(let q=0;q<k;q++){const t=((q+.5)/k-.5)*o.L; box(g,[o.c[0]+o.u[0]*t,o.c[1]+o.u[1]*t],o.u,1.8,1.5,y,top+2.1,[178,172,162],[PLAIN,0,0,0]);}}
    else if((st===RETAIL||st===INDUST||st===PUBLIC)&&A>500&&A/(o.L*o.W)>.8){const k=Math.min(9,A/600|0); for(let q=0;q<k;q++){const a=(hash(seed,q,1)-.5)*o.L*.75,b=(hash(seed,q,2)-.5)*o.W*.7; box(g,[o.c[0]+o.u[0]*a+o.n[0]*b,o.c[1]+o.u[1]*a+o.n[1]*b],o.u,1.4,1,y,top+.9,[168,172,174],[PLAIN,0,0,0]);}}}
  if(lift&&st===SHED&&A>60)for(const a of[-1,1])for(const b of[-1,1]){const c=[o.c[0]+o.u[0]*a*o.L*.38+o.n[0]*b*o.W*.34,o.c[1]+o.u[1]*a*o.L*.38+o.n[1]*b*o.W*.34];if(inPoly(ls,c[0],c[1])&&!nearest(c[0]+W.ox,c[1]+W.oz,-1))box(g,c,o.u,.16,.16,base-.6,bot+.1,[196,198,198],[PLAIN,0,0,0]);}
  // walls
  const eave=ht+(base-bot);
  for(const r of ls)for(let k=0;k<r.length;k++){const a=r[k],b=r[(k+1)%r.length],w=Math.hypot(b[0]-a[0],b[1]-a[1]); if(w<.05)continue; const P=[[b[0],bot,b[1]],[a[0],bot,a[1]],[a[0],wallTop(a),a[1]]];
    if(ridge){const da=(a[0]-o.c[0])*ridge[0]+(a[1]-o.c[1])*ridge[1],db=(b[0]-o.c[0])*ridge[0]+(b[1]-o.c[1])*ridge[1]; if(da*db<0){const t=da/(da-db),m=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];P.push([m[0],wallTop(m),m[1]]);}}
    P.push([b[0],wallTop(b),b[1]]); const cc=info[3]&4?wc:wc;
    g.poly(P,cc,info,0,q=>[w-Math.hypot(q[0]-b[0],q[2]-b[1]),q[1]-base],w,ht);
    if(info[3]&4&&w>3){const nx=(b[1]-a[1])/w*.09,nz=-(b[0]-a[0])/w*.09; g.poly([[b[0]+nx,top-1.5,b[1]+nz],[a[0]+nx,top-1.5,a[1]+nz],[a[0]+nx,top+.1,a[1]+nz],[b[0]+nx,top+.1,b[1]+nz]],acc,[PLAIN,1,0,0],0);}
    if(!lift&&(st!==SHED||A>25))W.col.push(a[0]+W.ox,a[1]+W.oz,b[0]+W.ox,b[1]+W.oz);}
  if((st===HOUSE||st===OLD)&&A>55&&rt!==0&&hash(seed,9)<.8){const s=(hash(seed,4)-.5)*o.L*.5,q=o.W*.12*(hash(seed,5)<.5?-1:1),c=[o.c[0]+o.u[0]*s+o.n[0]*q,o.c[1]+o.u[1]*s+o.n[1]*q],yr=top+Math.min(o.W/2*slope,4.6); box(g,c,o.u,.32,.3,top,yr+.7,hash(seed,6)<.5?[150,86,64]:[205,196,180],[PLAIN,0,0,0]);}
  if(st===CHURCH||lab){const nm=lab?lab[0]:'',tn=lab&&lab[2]||(A>90?1:0),chapel=A<130;
    if(st===CHURCH&&tn){const tw=Math.max(2.4,Math.min(tn===2?o.W*.3:o.W*.5,7.5)),th=lab&&lab[3]||(chapel?ht+5+hash(seed,2)*3:Math.min(40,16+Math.sqrt(A)*.75)),cap=lab&&lab[2]?lab[4]:hash(seed,8)<.6?0:hash(seed,8)<.85?2:1; const e=((o.c[0]+o.u[0])<o.c[0])===(hash(seed,11)<.9)?1:-1;
      for(let k=0;k<tn;k++){const side=tn===2?(k?1:-1)*(o.W/2-tw/2):0,s=e*(o.L/2-tw/2-.2); tower(g,[o.c[0]+o.u[0]*s+o.n[0]*side,o.c[1]+o.u[1]*s+o.n[1]*side],o.u,tw,base,th,cap,wc,rc,seed);}}
    if(nm==='Víztorony')lathe(g,o.c[0],o.c[1],16,[[6.2,base+2],[4.6,base+7],[4.3,base+27],[7.2,base+31],[7.4,base+40],[7.7,base+40.3],[0,base+46]],[214,190,150],[PLAIN,1,0,0]);
    if(/Batthyány-kastély|Nádasdy-vár|Felső vár|Burg/.test(nm)&&A>1000&&st!==CHURCH){const k=nm==='Batthyány-kastély'?4:nm==='Felső vár'?2:1,tw=nm==='Batthyány-kastély'?7:8.5; for(let q=0;q<k;q++){const a=q&1?1:-1,b=q&2?1:-1; tower(g,[o.c[0]+o.u[0]*a*(o.L/2-tw/2)+o.n[0]*b*(o.W/2-tw/2),o.c[1]+o.u[1]*a*(o.L/2-tw/2)+o.n[1]*b*(o.W/2-tw/2)],o.u,tw,base,k===1?ht*2.1:ht*1.65,2,wc,rc,seed);}}
  }
}

// ---- roads
const RK=(e,U)=>{const c=R.cls[e],f=R.flags[e]; if(c===12)return 15; if(c===10)return f&4?17:11; if(f&8)return 14; if(f&4)return 12; return c===8?13:11;};
const LAY=[6,6,5,5,5,5,4,3,2,3,1,0,2];
// does the ground rise above a strip drawn with n straight pieces?
function pokes(x0,z0,dx,dz,L,n,u0,u1){const H=(s,u)=>h(x0+dx*s-dz*u,z0+dz*s+dx*u),um=(u0+u1)/2;let a=H(0,u0),b=H(0,u1);for(let k=0;k<n;k++){const s0=L*k/n,s1=L*(k+1)/n,c=H(s1,u0),d=H(s1,u1);for(const f of[.2,.5,.8]){const sm=s0+(s1-s0)*f;if(H(sm,u0)-a-(c-a)*f>.008||H(sm,u1)-b-(d-b)*f>.008||H(sm,um)-(a+b)/2-(c+d-a-b)/2*f>.008)return true;}a=c;b=d;}return false;}
function ribbon(g,W,e,i,u0,u1,kind,layer,mk,sub,lc=0){ // strip between lateral offsets u0..u1 (right positive)
  const x0=R.X[i],z0=R.Z[i],x1=R.X[i+1],z1=R.Z[i+1],L=Math.hypot(x1-x0,z1-z0); if(L<.02)return; const dx=(x1-x0)/L,dz=(z1-z0)/L,a0=R.off[e],b0=R.off[e+1]-1;
  const mit=(j)=>{let tx,tz; if(j===a0||j===b0){const n=j===a0?R.a[e]:R.b[e]; tx=dirs[n*2];tz=dirs[n*2+1]; if(!tx&&!tz)return[-dz,dx,1]; if(tx*dx+tz*dz<0){tx=-tx;tz=-tz;}} else{const k=j===i?i-1:i+1,p=R.X[k+1]-R.X[k],q=R.Z[k+1]-R.Z[k],l=Math.hypot(p,q)||1; tx=dx+p/l;tz=dz+q/l;const m=Math.hypot(tx,tz)||1;tx/=m;tz/=m;} const c=Math.max(.5,tx*dx+tz*dz); return[-tz/c,tx/c];};
  const m0=mit(i),m1=mit(i+1),hw=R.wid[e]/20,ta=init.ta[e*2],tb=init.ta[e*2+1],TL=Math.min(18,R.len[e]*.5),n1=Math.max(1,Math.ceil(L/(ta&&R.S[i]<TL||tb&&R.S[i+1]>R.len[e]-TL?4:sub))),bumpy=R.Y[i]<.1&&R.Y[i+1]<.1&&pokes(x0,z0,dx,dz,L,n1,u0,u1),n=bumpy?Math.max(n1,Math.ceil(L/2.5)):n1,s0=R.S[i],ca=init.cut[R.a[e]],cb=init.cut[R.b[e]],info=[kind,Math.min(255,hw*20|0),mk,layer+lc],wide=bumpy?Math.max(2,Math.ceil((u1-u0)/2)):u1-u0>9?2:1; let prev=null;
  for(let k=0;k<=n;k++){const t=k/n,cx=x0+(x1-x0)*t,cz=z0+(z1-z0)*t,mx=m0[0]+(m1[0]-m0[0])*t,mz=m0[1]+(m1[1]-m0[1])*t,s=s0+L*t,sh=(ta&&s<TL?ta*(1-s/TL):0)+(tb&&R.len[e]-s<TL?tb*(1-(R.len[e]-s)/TL):0),lf=R.Y[i]+(R.Y[i+1]-R.Y[i])*t,row=[]; const yc=lf>.1?h(cx,cz)+lf:0;
    for(let q=0;q<=wide;q++){const u=u0+(u1-u0)*q/wide,ug=sh?u-Math.sign(u)*sh*Math.min(1,Math.abs(u)/hw):u,x=cx+mx*ug,z=cz+mz*ug,y=(lf>.1?yc:h(x,z))+.02+layer*.008; row.push(g.v(x-W.ox,y,z-W.oz,0,1,0,u,s,[0,0,0],info,s-ca,R.len[e]-s-cb));}
    if(prev)for(let q=0;q<wide;q++){g.t(prev[q],prev[q+1],row[q]);g.t(prev[q+1],row[q+1],row[q]);}
    prev=row;}
}
// rounded kerbs: fills the corner between neighbouring roads so turning cars stay on asphalt
function fillets(f,W,n){const A=[];let bl=0,bk=12;const x=R.nx[n],z=R.nz[n];if(R.ny[n]>.1)return;
  for(let k=R.adjOff[n];k<R.adjOff[n+1];k++){const e=R.adj[k],c=R.cls[e];if(c>7||!(R.flags[e]&12))continue;const s=R.a[e]===n,L=R.len[e],p=ptAt(e,s?Math.min(7,L):Math.max(0,L-7)),l=Math.hypot(p[0]-x,p[1]-z);if(l<1.5)continue;const i=s?R.off[e]:R.off[e+1]-1;A.push({v:[(p[0]-x)/l,(p[1]-z)/l],w:R.wid[e]/20,L,c,t:Math.atan2(p[1]-z,p[0]-x),sw:R.U[i]&&c>=1&&c<=6&&!(R.flags[e]&40)});if(2+LAY[c]>bl){bl=2+LAY[c];bk=RK(e);}}
  if(A.length<2)return;A.sort((a,b)=>a.t-b.t);
  for(let i=0;i<A.length;i++){const a=A[i],b=A[(i+1)%A.length];if(a===b)continue;let g=b.t-a.t;if(g<0)g+=6.28319;if(g<.45||g>2.75)continue;const sn=Math.sin(g),cr=[a.v[0]*b.w/sn+b.v[0]*a.w/sn,a.v[1]*b.w/sn+b.v[1]*a.w/sn],th=Math.tan(g/2),da=(b.w+a.w*Math.cos(g))/sn,db=(a.w+b.w*Math.cos(g))/sn;
    let r=Math.max(a.c,b.c)>=7?3.6:Math.max(a.c,b.c)<=3?7:5.2;r=Math.min(r,(a.L*.5-da)*th,(b.L*.5-db)*th);if(r<.6)continue;
    let bx=a.v[0]+b.v[0],bz=a.v[1]+b.v[1];const l=Math.hypot(bx,bz)||1;bx/=l;bz/=l;const X=x+cr[0],Z=z+cr[1],m=r/Math.sin(g/2),cx=X+bx*m,cz=Z+bz*m,t0=[-a.v[1],a.v[0]],inf=[bk,255,0,bl],N=7,sweep=Math.PI-g,a0=Math.atan2(-t0[1],-t0[0]);
    const V=(px,pz,I,u,s,ly)=>f.v(px-W.ox,h(px,pz)+.022+ly*.008,pz-W.oz,0,1,0,u,s,[0,0,0],I,-9,-9),ap=V(X-bx*.5,Z-bz*.5,inf,0,0,bl);let pr=-1,p1=-1,p2=-1;const sw=a.sw&&b.sw&&r>2.6;
    for(let k=0;k<=N;k++){const q=a0-sweep*k/N,ex=Math.cos(q),ez=Math.sin(q),v=V(cx+ex*r,cz+ez*r,inf,0,0,bl);if(pr>=0)f.t(ap,v,pr);pr=v;
      if(sw){const I=[10,255,0,1],s=r*sweep*k/N,v1=V(cx+ex*r,cz+ez*r,I,12.75,s,1),v2=V(cx+ex*(r-2),cz+ez*(r-2),I,14.75,s,1);if(p1>=0){f.t(p1,v1,p2);f.t(v1,v2,p2);}p1=v1;p2=v2;}}}
}
// Roads near raised roads, in 24 m squares. over(): what lies at (x,z), seen from height y? 2 = a carriageway at about that height, 1 = one further below, 0 = nothing
const FL=14,RG=24,rk=(a,b)=>a*8192+b;
function raised(){const G=init.rg=new Map(),each=(i,f)=>{const L=Math.hypot(R.X[i+1]-R.X[i],R.Z[i+1]-R.Z[i]),n=Math.ceil(L/12)||1;let p=-1;for(let q=0;q<=n;q++){const k=rk((R.X[i]+(R.X[i+1]-R.X[i])*q/n+HALF)/RG|0,(R.Z[i]+(R.Z[i+1]-R.Z[i])*q/n+HALF)/RG|0);if(k!==p)f(p=k);}};
  for(let i=0;i<R.X.length-1;i++)if(Math.max(R.Y[i],R.Y[i+1])>.12)each(i,k=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(!G.has(k+a*8192+b))G.set(k+a*8192+b,[]);});
  for(let e=0;e<R.ne;e++)if(R.cls[e]<=7)for(let i=R.off[e];i<R.off[e+1]-1;i++)each(i,k=>{const l=G.get(k);if(l)l.push(e,i);});}
function over(x,z,y){const A=(x+HALF)/RG|0,B=(z+HALF)/RG|0;let o=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=init.rg.get(rk(A+a,B+b));if(l)for(let q=0;q<l.length;q+=2){const e=l[q],i=l[q+1],dx=R.X[i+1]-R.X[i],dz=R.Z[i+1]-R.Z[i],T=((x-R.X[i])*dx+(z-R.Z[i])*dz)/(dx*dx+dz*dz||1e-6),t=Math.max(0,Math.min(1,T));if(T<0&&i===R.off[e]||T>1&&i===R.off[e+1]-2)continue;const px=R.X[i]+dx*t,pz=R.Z[i]+dz*t;if(Math.hypot(x-px,z-pz)>R.wid[e]/20+.05)continue;const d=h(px,pz)+R.Y[i]+(R.Y[i+1]-R.Y[i])*t-y;if(Math.abs(d)<2.2)return 2;if(d<0)o=1;}}return o;}
function sides(g,W,e,i,hw){ // embankment / bridge sides + parapet, open wherever another road joins
  const X0=R.X[i],Z0=R.Z[i],X1=R.X[i+1],Z1=R.Z[i+1],len=Math.hypot(X1-X0,Z1-Z0),Y0=R.Y[i],Y1=R.Y[i+1]; if(len<.05||Math.max(Y0,Y1)<.12)return; const nx=-(Z1-Z0)/len,nz=(X1-X0)/len,span=Math.min(Y0,Y1)>5.9,H0=h(X0,Z0)+Y0,H1=h(X1,Z1)+Y1,c=[158,154,146],n=Math.ceil(len/1.5)||1;
  const fa=init.fl[e*2],fb=init.fl[e*2+1],tl=Math.min(FL,R.len[e]),ex=(x,z)=>{const q=R.S[i]+Math.hypot(x-X0,z-Z0);return Math.max(fa*(1-q/tl),fb*(1-(R.len[e]-q)/tl),0);};let wide=0;
  for(const s of[-1,1]){const P=(x,z,y,o)=>{const w=hw+o+(o>-.01?ex(x,z):0);return[x+nx*s*w-W.ox,y,z+nz*s*w-W.oz];},kind=[];
    for(let q=0;q<n;q++){let k=0;for(const f of[.02,.5,.98]){const t=(q+f)/n,x=X0+(X1-X0)*t,z=Z0+(Z1-Z0)*t,y=H0+(H1-H0)*t,Y=Y0+(Y1-Y0)*t,w=hw+ex(x,z),v=o=>over(x+nx*s*(w+o),z+nz*s*(w+o),y);if(v(.12)===2){k=2;break;}if(!span&&(v(.3)||v(Y*.5)||v(Y*.9)||v(Y*1.3+.2)))k=1;}kind.push(ex(X0+(X1-X0)*(q+.5)/n,Z0+(Z1-Z0)*(q+.5)/n)>0?k+10*(q+1):k);}
    for(let q=0;q<n;){const K=kind[q];let r=q;while(r<n&&kind[r]===K)r++;const t0=q/n,t1=r/n,k=K%10;q=r;if(k===2)continue;
      const x0=X0+(X1-X0)*t0,z0=Z0+(Z1-Z0)*t0,x1=X0+(X1-X0)*t1,z1=Z0+(Z1-Z0)*t1,y0=Y0+(Y1-Y0)*t0,y1=Y0+(Y1-Y0)*t1,ha=H0+(H1-H0)*t0,hb=H0+(H1-H0)*t1;
      const quad=(a,b,cc,d,col,k)=>{const q=s>0?[a,b,cc,d]:[b,a,d,cc]; g.poly(q,col,[k,0,0,0],0,p=>[p[0],p[2]]);};
      if(K>9){wide=Math.max(wide,ex(x0,z0),ex(x1,z1));const v=(x,z,y,o)=>[x+nx*s*o-W.ox,y,z+nz*s*o-W.oz],E0=hw+ex(x0,z0)+.1,E1=hw+ex(x1,z1)+.1;g.poly([v(x0,z0,ha+.03,hw-.3),v(x1,z1,hb+.03,hw-.3),v(x1,z1,hb+.03,E1),v(x0,z0,ha+.03,E0)],[92,92,94],[PLAIN,0,0,0],1);} // the shoulder under it
      if(span){quad(P(x0,z0,ha-1,0),P(x1,z1,hb-1,0),P(x1,z1,hb+.05,0),P(x0,z0,ha+.05,0),c,PLAIN);g.poly([P(x0,z0,ha-1,0),P(x1,z1,hb-1,0),P(x1,z1,hb-1,-hw),P(x0,z0,ha-1,-hw)],[120,118,112],[PLAIN,0,0,0],0);g.poly([P(x0,z0,ha-1,-hw),P(x1,z1,hb-1,-hw),P(x1,z1,hb-1,0),P(x0,z0,ha-1,0)],[120,118,112],[PLAIN,0,0,0],0);}
      else{const a=k?.14:y0*1.3+.2,b=k?.14:y1*1.3+.2;quad(P(x0,z0,h(x0+nx*s*(hw+ex(x0,z0)+a),z0+nz*s*(hw+ex(x0,z0)+a))-.1,a),P(x1,z1,h(x1+nx*s*(hw+ex(x1,z1)+b),z1+nz*s*(hw+ex(x1,z1)+b))-.1,b),P(x1,z1,hb+.03,0),P(x0,z0,ha+.03,0),k?c:[96,112,66],k?PLAIN:HEDGE);} // a retaining wall where a slope would run onto the road below
      if(Math.min(Y0,Y1)>1.6&&R.cls[e]<8){const t=.12,o0=hw+t+ex(x0,z0),o1=hw+t+ex(x1,z1);quad(P(x0,z0,ha,t),P(x1,z1,hb,t),P(x1,z1,hb+.85,t),P(x0,z0,ha+.85,t),[176,180,182],PLAIN);const s2=(a,b,cc,d)=>g.poly(s>0?[b,a,d,cc]:[a,b,cc,d],[176,180,182],[PLAIN,0,0,0],0);s2(P(x0,z0,ha,t),P(x1,z1,hb,t),P(x1,z1,hb+.85,t),P(x0,z0,ha+.85,t)); W.col.push(x0+nx*s*o0,z0+nz*s*o0,x1+nx*s*o1,z1+nz*s*o1); W.colY.push(W.col.length/4-1,ha);}
    }}
  W.elev.push(X0,Z0,H0,X1,Z1,H1,hw+.4+wide);
}
const inPoly=(rs,x,z)=>{let c=false;for(const r of rs)for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;};

// null when (x,z) is clear of every carriageway, otherwise the point just off the right-hand kerb of the closest one
function kerb(tx,tz,x,z,m){let b=null,bd=1e9;for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){const X=tx+u,Z=tz+v;if(X<0||Z<0||X>=NT||Z>=NT)continue;const t=Z*NT+X;for(let k=segOff[t];k<segOff[t+1];k++){const e=segIdx[k*2],i=segIdx[k*2+1];if(R.cls[e]>7&&R.cls[e]!==12)continue;const ax=R.X[i],az=R.Z[i],dx=R.X[i+1]-ax,dz=R.Z[i+1]-az,l=dx*dx+dz*dz||1e-6,q=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l)),d=Math.hypot(x-ax-dx*q,z-az-dz*q),hw=R.wid[e]/20;if(d<hw+m&&d-hw<bd){bd=d-hw;const L=Math.sqrt(l);b=[ax+dx*q-dz/L*(hw+1.4),az+dz*q+dx/L*(hw+1.4)];}}}return b;}
// is the point on the carriageway of a road other than e?
function nearest(x,z,e){const a=tileOf(x,z);for(let k=segOff[a];k<segOff[a+1];k++){const q=segIdx[k*2],i=segIdx[k*2+1];if(q===e||R.cls[q]>7)continue;const dx=R.X[i+1]-R.X[i],dz=R.Z[i+1]-R.Z[i],t=Math.max(0,Math.min(1,((x-R.X[i])*dx+(z-R.Z[i])*dz)/(dx*dx+dz*dz||1)));if(Math.hypot(x-R.X[i]-dx*t,z-R.Z[i]-dz*t)<R.wid[q]/20+.2)return true;}return false;}
async function build(tx,tz){
  const ox=tx*TILE-HALF+TILE/2,oz=tz*TILE-HALF+TILE/2,W={ox,oz,col:[],colY:[],elev:[]},px=tx>>3,pz=tz>>3,cell=(tz&7)*8+(tx&7),p=await pack(px,pz);
  const g=new Geo(),f=new Geo(),w=new Geo(),trees=[],furn=[],cars=[],N=260,occ=new Uint8Array(N*N),oi=(x,z)=>{const a=(x-ox+260)/2|0,b=(z-oz+260)/2|0;return a<0||b<0||a>=N||b>=N?-1:b*N+a;};
  // occupancy from roads around
  for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const X=tx+a,Z=tz+b;if(X<0||Z<0||X>=NT||Z>=NT)continue;const t=Z*NT+X; for(let k=segOff[t];k<segOff[t+1];k++){const e=segIdx[k*2],i=segIdx[k*2+1],hw=R.wid[e]/20+(R.cls[e]<8?2.6:1.2)+R.Y[i]*1.3,L=Math.hypot(R.X[i+1]-R.X[i],R.Z[i+1]-R.Z[i]),n=Math.ceil(L/1.5)||1,cw=(R.wid[e]/20+.5)**2; for(let q=0;q<=n;q++){const x=R.X[i]+(R.X[i+1]-R.X[i])*q/n,z=R.Z[i]+(R.Z[i+1]-R.Z[i])*q/n;for(let v=-hw;v<=hw;v+=1.9)for(let u=-hw;u<=hw;u+=1.9)if(u*u+v*v<=hw*hw){const j=oi(x+u,z+v);if(j>=0)occ[j]|=(R.cls[e]<=7&&u*u+v*v<=cw?9:1)|(R.cls[e]<=10&&u*u+v*v<=cw&&R.Y[i]<.6?16:0);}}}}
  for(const F of init.fill)if(Math.hypot(F[0][0]-ox,F[0][1]-oz)<450){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const q of F){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);z0=Math.min(z0,q[1]);z1=Math.max(z1,q[1]);}for(let x=x0;x<=x1;x+=1)for(let z=z0;z<=z1;z+=1)if(inPoly([F],x,z)){const j=oi(x,z);if(j>=0)occ[j]|=25;}}
  if(p){const dx=p.ox-ox,dz=p.oz-oz;
    for(const i of p.cB[cell]){building(g,p,i,W); const r=p.B[i][0];
      if((p.bs[i]&15)===OLD&&p.bm[i]===0){let q=area(r)>0?r:r.slice().reverse();q=offset(q,-4.2);const T=tri(q);const ids=q.map(v=>{const X=v[0]+p.ox,Z=v[1]+p.oz;return f.v(v[0]+dx,h(X,Z)+.008,v[1]+dz,0,1,0,X-ox,Z-oz,[0,0,0],[14,0,0,0],0,0);});for(const t of T){const[a,b,c]=t.map(k=>q[k]),s=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);s>0?f.t(ids[t[0]],ids[t[2]],ids[t[1]]):f.t(ids[t[0]],ids[t[1]],ids[t[2]]);}let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;for(const v of q){a0=Math.min(a0,v[0]);a1=Math.max(a1,v[0]);b0=Math.min(b0,v[1]);b1=Math.max(b1,v[1]);}for(let x=a0;x<=a1;x+=1.9)for(let z=b0;z<=b1;z+=1.9){const j=oi(x+p.ox,z+p.oz);if(j>=0&&!occ[j]&&inPoly([q],x,z))occ[j]|=4;}}let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const q of r){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);z0=Math.min(z0,q[1]);z1=Math.max(z1,q[1]);} for(let x=x0-2;x<=x1+2;x+=1.9)for(let z=z0-2;z<=z1+2;z+=1.9){const j=oi(x+p.ox,z+p.oz);if(j>=0&&!(occ[j]&2)&&(inPoly([r],x,z)||inPoly([r],x+1.8,z)||inPoly([r],x-1.8,z)||inPoly([r],x,z+1.8)||inPoly([r],x,z-1.8)))occ[j]|=2;}}
    for(const i of p.cA[cell]){const rs=p.A[i],k=p.ak[i],G=k===5||k===6?w:f,all=rs.flat(),A=Math.abs(area(rs[0])); let mn=1e9; const T=tri(rs[0],rs.slice(1)),ly=k===5?0:.012; 
      const ids=all.map(q=>{const X=q[0]+p.ox,Z=q[1]+p.oz;return G.v(q[0]+dx,h(X,Z)+ly+(k===5?.05:0),q[1]+dz,0,1,0,X-ox,Z-oz,[0,0,0],[k,0,0,0],0,0);}); for(const t of T)G.t(ids[t[0]],ids[t[2]],ids[t[1]]);
      let bx=0,bl=0,an=0;const r=rs[0];for(let j=0;j<r.length;j++){const a=r[j],b=r[(j+1)%r.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);const ax=Math.abs(b[0]-a[0])<.15||Math.abs(b[1]-a[1])<.15; if(l*(ax?.2:1)>bl){bl=l*(ax?.2:1);an=Math.atan2(b[1]-a[1],b[0]-a[0]);}}
      if(k===1&&A>70){const c=Math.cos(an),s=Math.sin(an); let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const q of r){const u=q[0]*c+q[1]*s,v=-q[0]*s+q[1]*c;x0=Math.min(x0,u);x1=Math.max(x1,u);z0=Math.min(z0,v);z1=Math.max(z1,v);} for(let v=z0+2.9,row=0;v<z1-2;v+=row&1?5.6:10.5,row++)for(let u=x0+1.6;u<x1-1.3;u+=2.7){const X=u*c-v*s,Z=u*s+v*c;if(hash(X*10,Z*10,3)>.5||!inPoly(rs,X,Z)||!inPoly(rs,X-s*2.4,Z+c*2.4)||!inPoly(rs,X+s*2.4,Z-c*2.4))continue;const j=oi(X+p.ox,Z+p.oz);if(j<0||occ[j])continue; cars.push(X+p.ox,Z+p.oz,an+(row&1?0:Math.PI)+Math.PI/2,hash(X*10,Z*10,5));}}
      if(k!==2||1)for(const q of T){const a=all[q[0]],b=all[q[1]],c=all[q[2]];const m=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3],j=oi(m[0]+p.ox,m[1]+p.oz);if(j>=0)occ[j]|=4;}
      if(k!==0){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const q of r){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);z0=Math.min(z0,q[1]);z1=Math.max(z1,q[1]);}for(let x=x0;x<=x1;x+=1.9)for(let z=z0;z<=z1;z+=1.9){const j=oi(x+p.ox,z+p.oz);if(j>=0&&inPoly(rs,x,z))occ[j]|=4;}}}
    for(const i of p.cP[cell]){let x=p.px[i]/10+p.ox,z=p.pz[i]/10+p.oz;const k=p.pk[i];{const q=kerb(tx,tz,x,z,k===0?.5:.9);if(q){if(k===0)continue;const c=kerb(tx,tz,q[0],q[1],.5);if(c)continue;x=q[0];z=q[1];}} if(k===0){const j=oi(x,z);if(j>=0&&occ[j]&2)continue;const q=hash(x*10,z*10);trees.push(x,h(x,z),z,.8+q*.5,hash(x*10,z*10,2)<.06?1:0,hash(x*10,z*10,4));}else furn.push(k,x,h(x,z),z,0);}
    for(const i of p.cF[cell]){const c=p.F[i],k=p.fk[i],ht=[1.15,1.3,1.7,4.5][k],col=[[134,122,104],[62,92,44],[206,196,174],[170,158,138]][k]; for(let j=0;j<c.length-1;j++){const a=[c[j][0]+dx,c[j][1]+dz],b=[c[j+1][0]+dx,c[j+1][1]+dz],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.3)continue;const u=[(b[0]-a[0])/L,(b[1]-a[1])/L],n=Math.ceil(L/14);for(let q=0;q<n;q++){const m=(q+.5)/n,cx=a[0]+(b[0]-a[0])*m,cz=a[1]+(b[1]-a[1])*m,y=h(cx+ox,cz+oz),J=oi(cx+ox,cz+oz);if(J>=0&&occ[J]&1)continue;box(g,[cx,cz],u,L/n/2,k===1?.4:k===3?.6:.08,y-.5,y+ht,col,[k===1?HEDGE:PLAIN,k?0:3,0,0]);if(k!==1)W.col.push(cx-u[0]*L/n/2+ox,cz-u[1]*L/n/2+oz,cx+u[0]*L/n/2+ox,cz+u[1]*L/n/2+oz);}}}
  }
  // road surfaces, ordered so better roads draw last
  const t=tz*NT+tx,S=[]; for(let k=segOff[t];k<segOff[t+1];k++)S.push([segIdx[k*2],segIdx[k*2+1]]); S.sort((a,b)=>LAY[R.cls[a[0]]]-LAY[R.cls[b[0]]]);
  const nodesDone=new Set(),disc=[];
  for(const[e,i]of S){const c=R.cls[e],hw=R.wid[e]/20,U=R.U[i]&&R.U[i+1],fl=R.flags[e]; if(U&&c>=1&&c<=6&&!(fl&32)&&!(fl&8)&&R.Y[i]<.2&&R.Y[i+1]<.2){ribbon(f,W,e,i,hw,hw+2,10,1,0,16);ribbon(f,W,e,i,-hw-2,-hw,10,1,1,16);}}
  for(const[e,i]of S){const c=R.cls[e],kind=RK(e),fl=R.flags[e],U=R.U[i]&&R.U[i+1],hw=c===10?(fl&4?1.1:.7):c===12?2:R.wid[e]/20,ly=2+LAY[c];
    // mark bits: 1 centre dashed, 2 centre solid, 4 edge lines, 8 one-way, 16/32 zebra at start/end
    let mk=0; if(kind===12&&c<=3){if(!(fl&1))mk|=1;if(!U||c===0)mk|=4;if(fl&1)mk|=8;} else if(kind===12&&c===4&&!U&&hw>2.7)mk|=1; if(U)mk|=64; if(fl&32)mk&=~1; const la=R.lan[e],nl=(la&15)+(la>>4);if(fl&1&&la)mk&=~8;if(fl&64)mk&=64;const lc=kind===12&&!(fl&64)&&(nl>2||fl&1&&nl>1)?16*((la&3)+4*(la>>4&3)):0;
    ribbon(f,W,e,i,-hw,hw,kind,ly,mk,U?16:20,lc); sides(g,W,e,i,hw);
    if(c<=9)for(const n of[i===R.off[e]?R.a[e]:-1,i===R.off[e+1]-2?R.b[e]:-1])if(n>=0&&deg[n]>=2&&!nodesDone.has(n)&&!(deg[n]===2&&(dirs[n*2]||dirs[n*2+1]))){nodesDone.add(n);disc.push([n,kind,ly,fl]);}
  }
  for(const[n,kind,ly]of disc){let bk=kind,bl=ly;for(let k=R.adjOff[n];k<R.adjOff[n+1];k++){const e=R.adj[k];if(R.cls[e]<=9&&2+LAY[R.cls[e]]>bl){bl=2+LAY[R.cls[e]];bk=RK(e);}} const r=init.wd[n]*1.02,x=R.nx[n],z=R.nz[n],l=R.ny[n],inf=[bk,255,0,bl],y=(X,Z)=>(l>.1?h(x,z)+l:h(X,Z))+.022+bl*.008,c=f.v(x-ox,y(x,z),z-oz,0,1,0,0,0,[0,0,0],inf,-9,-9);let pr=-1,fs=-1;for(let k=0;k<=12;k++){const a=k/12*6.28319,X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r,v=f.v(X-ox,y(X,Z),Z-oz,0,1,0,X-x,Z-z,[0,0,0],inf,-9,-9);if(pr>=0)f.t(c,v,pr);pr=v;}}
  for(const k of nodesDone)fillets(f,W,k);
  // asphalt between two curves that join a main road, where there is no island
  for(const F of init.fill){if(tileOf(F[0][0],F[0][1])!==t)continue;const V=(x,z)=>f.v(x-ox,h(x,z)+.02+6*.008,z-oz,0,1,0,0,0,[0,0,0],[12,255,0,6],-9,-9),go=(a,b,c,n)=>{if(!n){f.t(V(...a),V(...b),V(...c));return;}const m=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2],d=m(a,b),e=m(b,c),g=m(c,a);go(a,d,g,n-1);go(d,b,e,n-1);go(g,e,c,n-1);go(d,e,g,n-1);};
    for(const q of tri(F)){const[a,b,c]=q.map(k=>F[k]),s=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);s>0?go(a,c,b,3):go(a,b,c,3);}}
  for(const[k,e,,d,[x,z,dx,dz,l]]of init.marks.get(t)||[]){const hw=R.wid[e]/20,y=(X,Z)=>(l>.1?h(x,z)+l:h(X,Z))+.02+9*.008,q=(u0,u1,s0,s1)=>{const v=[[u0,s0],[u1,s0],[u1,s1],[u0,s1]].map(([u,s])=>{const X=x+dx*s-dz*u,Z=z+dz*s+dx*u;return f.v(X-ox,y(X,Z),Z-oz,0,1,0,u,s,[0,0,0],[18,0,64,9],0,0);});f.t(v[0],v[1],v[3]);f.t(v[1],v[2],v[3]);};
    if(k===1){const n=Math.floor((hw*2-.4)/1),o=-(n-.5)/2;for(let i=0;i<n;i++)q(o+i,o+i+.5,-1.5,1.5);}
    else{const la=R.lan[e],cu=la>>4&&la&15?-hw+2*hw*(la>>4)/((la>>4)+(la&15)):0,a=R.flags[e]&1?-hw+.2:d>0?cu+.12:-hw+.2,b=R.flags[e]&1?hw-.2:d>0?hw-.2:cu-.12;if(k===2)q(a,b,-.2,.2);else for(let u=a;u<b-.3;u+=.85)q(u,Math.min(b,u+.5),-.16,.16);}}
  // street lamps + town signs
  for(const[e,i]of S){const c=R.cls[e]; if(c>5||c<1||R.Y[i]>1)continue; const L=R.S[i+1]-R.S[i],s0=R.S[i],hw=R.wid[e]/20; if(L<.1)continue; const dx=(R.X[i+1]-R.X[i])/L,dz=(R.Z[i+1]-R.Z[i])/L;
    if(R.U[i]&&R.U[i+1])for(let s=Math.ceil(s0/36)*36;s<s0+L;s+=36){if(s<8||s>R.len[e]-8)continue;const x=R.X[i]+dx*(s-s0),z=R.Z[i]+dz*(s-s0),X=x-dz*(hw+1.75),Z=z+dx*(hw+1.75),j=oi(X,Z);if(j>=0&&occ[j]&2||nearest(X,Z,e))continue;furn.push(4,X,h(X,Z),Z,Math.atan2(-dx,-dz)+Math.PI);}
    if(c<=4&&R.U[i]!==R.U[i+1]){const inw=R.U[i+1]?1:-1,x=R.X[i]+dx*L/2,z=R.Z[i]+dz*L/2;let run=0;for(let q=i+(inw>0?1:0);q>=R.off[e]&&q<R.off[e+1]&&R.U[q];q+=inw)run=Math.abs(R.S[q]-s0);let b=null,bd=2500;for(const t of towns){const d=Math.hypot(t[2]-x,t[3]-z);if(d<bd){bd=d;b=t;}}if(b&&run>60){const X=x-dz*inw*(hw+1.8),Z=z+dx*inw*(hw+1.8);(W.town||=[]).push([X-ox,h(X,Z),Z-oz,-dx*inw,-dz*inw,b[0]]);}}
  }
  // rivers and streams: water ribbon between low banks; it dives under roads that have no bridge, and passes below those that do
  for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++)for(const i of WT.get((tx+a)+'_'+(tz+b))||[]){const hw=WA.W[i],r=hw+1.6,own=!a&&!b,L=Math.hypot(WA.X[i+1]-WA.X[i],WA.Z[i+1]-WA.Z[i]),n=Math.ceil(L/2)||1,at=(t,u)=>[WA.X[i]+(WA.X[i+1]-WA.X[i])*t+(WA.NX[i]+(WA.NX[i+1]-WA.NX[i])*t)*u,WA.Z[i]+(WA.Z[i+1]-WA.Z[i])*t+(WA.NZ[i]+(WA.NZ[i+1]-WA.NZ[i])*t)*u];
    const ok=[],bk=[];for(let q=0;q<n;q++){let o=0;for(let u=-hw;u<=hw+.01;u+=Math.max(.9,hw/3)){const c=at((q+.5)/n,u),j=oi(c[0],c[1]);if(j>=0)o|=occ[j];}ok.push(!(o&18));bk.push(!(o&19));}
    if(own){const wide=Math.max(1,Math.ceil(hw/5)),run=(F,f)=>{for(let q=0;q<n;){if(!F[q]){q++;continue;}let e=q;while(e<n&&F[e])e++;f(q/n,e/n);q=e;}};
      run(ok,(t0,t1)=>{for(let k=0;k<wide;k++){const u0=-hw+2*hw*k/wide,u1=-hw+2*hw*(k+1)/wide,v=[[t0,u0],[t0,u1],[t1,u1],[t1,u0]].map(([t,u])=>{const c=at(t,u);return w.v(c[0]-ox,h(c[0],c[1])+.05,c[1]-oz,0,1,0,c[0]-ox,c[1]-oz,[0,0,0],[5,0,0,0],0,0);}),A=at(t0,u0),B=at(t0,u1),C2=at(t1,u1),up=(B[1]-A[1])*(C2[0]-A[0])-(B[0]-A[0])*(C2[1]-A[1])>0;if(up){w.t(v[0],v[1],v[2]);w.t(v[0],v[2],v[3]);}else{w.t(v[0],v[2],v[1]);w.t(v[0],v[3],v[2]);}}});
      const top=hw>2.5?.34:.17,sp=hw>2.5?1:.55,sh=hash(WA.L[i],7)*8;run(bk,(t0,t1)=>{for(const s of[-1,1]){const p=(t,u,y)=>{const c=at(t,s*u);return[c[0]-ox,h(c[0],c[1])+y,c[1]-oz];};g.poly([p(t0,hw-.1,.03),p(t0,hw+sp*.6,top),p(t1,hw+sp*.6,top),p(t1,hw-.1,.03)],[104+sh,92+sh,66],[PLAIN,0,0,0]);g.poly([p(t0,hw+sp*.6,top),p(t0,hw+sp*2.4,-.04),p(t1,hw+sp*2.4,-.04),p(t1,hw+sp*.6,top)],[88+sh,104+sh,56],[PLAIN,0,0,0]);}});}
    for(let q=0;q<=n;q++)for(let u=-r;u<=r;u+=1.5){const c=at(q/n,u),j=oi(c[0],c[1]);if(j>=0)occ[j]|=4;}}
  // railings where a road crosses a stream at ground level
  for(const i of WT.get(tx+'_'+tz)||[]){const hw=WA.W[i];if(hw<1||WA.L[i]!==WA.L[i+1])continue;const ax=WA.X[i],az=WA.Z[i],bx=WA.X[i+1]-ax,bz=WA.Z[i+1]-az,bl=Math.hypot(bx,bz)||1;
    for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const X=tx+a,Z=tz+b;if(X<0||Z<0||X>=NT||Z>=NT)continue;const t=Z*NT+X;for(let k=segOff[t];k<segOff[t+1];k++){const e=segIdx[k*2],s=segIdx[k*2+1];if(R.cls[e]>6||R.Y[s]>.3||R.Y[s+1]>.3)continue;const px=R.X[s],pz=R.Z[s],dx=R.X[s+1]-px,dz=R.Z[s+1]-pz,D=dx*bz-dz*bx,l=Math.hypot(dx,dz);if(Math.abs(D)<.35*l*bl)continue;const q=((ax-px)*bz-(az-pz)*bx)/D,r=((ax-px)*dz-(az-pz)*dx)/D;if(q<0||q>=1||r<0||r>=1)continue;
      const u=[dx/l,dz/l],sn=Math.abs(D)/l/bl,cs=(dx*bx+dz*bz)/l/bl/(D>0?sn:-sn),o=R.wid[e]/20+.45,H=Math.min(12,hw/sn+1.2),cx=px+dx*q,cz=pz+dz*q;for(const sd of[-1,1]){const mx=cx-u[1]*o*sd+u[0]*o*sd*cs*-1,mz=cz+u[0]*o*sd+u[1]*o*sd*cs*-1;let bad=false;for(let v=-H;v<=H;v+=1){const j=oi(mx+u[0]*v,mz+u[1]*v);if(j<0||occ[j]&10&&Math.abs(v)<H){const n=nearest(mx+u[0]*v,mz+u[1]*v,e);if(j<0||occ[j]&2||n)bad=true;}}if(bad)continue;
        const y0=h(mx-u[0]*H,mz-u[1]*H),y1=h(mx+u[0]*H,mz+u[1]*H),n=Math.max(2,Math.round(H*2/2)),yy=Math.max((y0+y1)/2,h(mx,mz)),C=[mx-ox,mz-oz];box(g,C,u,H,.16,Math.min(y0,y1)-.6,yy+.22,[168,166,158],[PLAIN,0,0,0]);box(g,C,u,H,.04,yy+.92,yy+1.02,[92,104,112],[PLAIN,0,0,0]);box(g,C,u,H,.025,yy+.56,yy+.62,[92,104,112],[PLAIN,0,0,0]);for(let v=0;v<=n;v++){const w2=-H+.06+(H*2-.12)*v/n;box(g,[C[0]+u[0]*w2,C[1]+u[1]*w2],u,.05,.05,yy+.2,yy+1.02,[92,104,112],[PLAIN,0,0,0]);}
        W.col.push(mx-u[0]*H,mz-u[1]*H,mx+u[0]*H,mz+u[1]*H);}}}}
  // vegetation
  const st=8.6,G=Math.ceil(TILE/st); for(let a=0;a<G;a++)for(let b=0;b<G;b++){const ga=tx*G+a,gb=tz*G+b,x=tx*TILE-HALF+(a+hash(ga,gb,1))*st,z=tz*TILE-HALF+(b+hash(ga,gb,2))*st,c=cls(x,z),r=hash(ga,gb,3); let pr=c===2?.86:c===3?.17:c===9?.16:c===10?.5:c===0?.022:c===11?.12:c===5?.03:c===1?.0015:0; if(r>pr)continue; const j=oi(x,z); if(j<0||occ[j])continue;
    const y=h(x,z),hi=y>430?.5:.12,q=hash(ga,gb,4); let k=c===10?2:c===3?(q<.45?2:q<.55?1:0):c===2?(q<hi?1:0):q<.1?1:q<.2?2:0; trees.push(x,y,z,k===2?.7+hash(ga,gb,5)*.8:(c===2?.95:.62)+hash(ga,gb,5)*.45,k,hash(ga,gb,6));}
  { // walls never block a carriageway: drop the stretches that poke into it
    const rail=new Map();for(let i=0;i<W.colY.length;i+=2)rail.set(W.colY[i],W.colY[i+1]);const C=[],Y=[];for(let i=0;i<W.col.length/4;i++){const[x0,z0,x1,z1]=W.col.slice(i*4,i*4+4);if(rail.has(i)){Y.push(C.length/4,rail.get(i));C.push(x0,z0,x1,z1);continue;}const n=Math.ceil(Math.hypot(x1-x0,z1-z0)/1.2)||1;let st=-1;for(let q=0;q<=n;q++){const t=q/n,j=oi(x0+(x1-x0)*t,z0+(z1-z0)*t),bad=j>=0&&(occ[j]&8);if(!bad&&st<0)st=t;if(st>=0&&(bad||q===n)){const e=bad?(q-1)/n:1;if(e>st||n===1)C.push(x0+(x1-x0)*st,z0+(z1-z0)*st,x0+(x1-x0)*e,z0+(z1-z0)*e);st=-1;}}}W.col=C;W.colY=Y;}
  const signs=p?p.sg[cell].map(s=>[s[1]+p.ox-ox,h(s[1]+p.ox,s[2]+p.oz)+s[7],s[2]+p.oz-oz,s[3],s[4],s[5],s[6],s[8],s[9]]):[];
  const tr=[]; const out={t:'tile',tx,tz,ox,oz,b:g.out(tr),f:f.out(tr),w:w.out(tr),col:new Float32Array(W.col),elev:new Float32Array(W.elev),trees:new Float32Array(trees),furn:new Float32Array(furn),cars:new Float32Array(cars),signs,town:W.town||[],colY:W.colY};
  for(const k of['col','elev','trees','furn','cars'])tr.push(out[k].buffer); postMessage(out,tr);
}
let q=Promise.resolve();
onmessage=e=>{const m=e.data; if(m.t==='init')q=q.then(()=>init(m)).catch(er=>postMessage({t:'error',m:String(er&&er.stack||er)})); else if(m.t==='tile')q=q.then(()=>build(m.tx,m.tz)).catch(er=>{postMessage({t:'error',m:String(er&&er.stack||er)});postMessage({t:'tile',tx:m.tx,tz:m.tz,fail:1});});};

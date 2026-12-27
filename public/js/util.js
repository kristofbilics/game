// Shared by the page and the tile worker.
export const HALF=32000, CELL=31.25, GN=2049, CN=8192, CS=7.8125, TILE=500, PACK=4000, RADIUS=30000;
export async function fetchBytes(url,onProgress){
  const r=await fetch(url); if(!r.ok) throw new Error(url+' '+r.status);
  if(!onProgress||!r.body) return new Uint8Array(await r.arrayBuffer());
  const rd=r.body.getReader(),ch=[]; let n=0;
  for(;;){const{done,value}=await rd.read(); if(done)break; ch.push(value); n+=value.length; onProgress(value.length);}
  const o=new Uint8Array(n); let p=0; for(const c of ch){o.set(c,p);p+=c.length} return o;
}
export async function loadBin(url,onProgress){return parseBin(await fetchBytes(url,onProgress));}
export async function parseBin(b){
  if(b[0]===0x1f&&b[1]===0x8b) b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n=new DataView(b.buffer,b.byteOffset).getUint32(0,true), h=JSON.parse(new TextDecoder().decode(b.subarray(4,4+n))), T={Int8Array,Uint8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array}, o={meta:h.m};
  for(const k in h.a){const[t,off,len]=h.a[k]; o[k]=new T[t](b.buffer,b.byteOffset+4+n+off,len);}
  return o;
}
export function decodeHeight(bin){ // row deltas -> metres*50+100
  const d=new Uint16Array(bin.d.buffer,bin.d.byteOffset,bin.d.length),h=new Float32Array(GN*GN);
  let first=0; for(let j=0;j<GN;j++){first=(first+d[j*GN])&65535; let v=first; h[j*GN]=v/50+100; for(let i=1;i<GN;i++){v=(v+d[j*GN+i])&65535; h[j*GN+i]=v/50+100;}}
  return h;
}
export function heightFn(H){ return (x,z)=>{ // identical to the terrain triangles
  let u=(x+HALF)/CELL,v=(z+HALF)/CELL; u=u<0?0:u>2047.999?2047.999:u; v=v<0?0:v>2047.999?2047.999:v;
  const i=u|0,j=v|0,a=u-i,b=v-j,k=j*GN+i,h10=H[k+1],h01=H[k+GN];
  if(a+b<1){const h=H[k]; return h+a*(h10-h)+b*(h01-h);} const h=H[k+GN+1]; return h+(1-a)*(h01-h)+(1-b)*(h10-h);
};}
export const clsAt=(C,i)=>C[i>>1]>>((i&1)<<2)&15; // land cover, two cells per byte
export const hash=(a,b=0,c=0)=>{let h=Math.imul(a|0,374761393)+Math.imul(b|0,668265263)+Math.imul(c|0,2147483647)|0; h=Math.imul(h^h>>>13,1274126177); h^=h>>>16; return (h>>>0)/4294967296;};
export const rngFrom=s=>{let a=s*4294967296|0; return()=>{a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return((t^t>>>14)>>>0)/4294967296;};};
export const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
export const angDiff=(a,b)=>{let d=(a-b)%(2*Math.PI); if(d>Math.PI)d-=2*Math.PI; if(d<-Math.PI)d+=2*Math.PI; return d;};
// Expand roads.bin into absolute float coordinates + node adjacency.
// river and stream centre lines, resampled to at most 10 m with mitred side vectors; seg(cell size) indexes the pieces by square
const round1=P=>{const o=[P[0]];for(let i=0;i<P.length-1;i++){const a=P[i],b=P[i+1],m=Math.min(.25,6/(Math.hypot(b[0]-a[0],b[1]-a[1])||1));if(i)o.push([a[0]+(b[0]-a[0])*m,a[1]+(b[1]-a[1])*m]);if(i<P.length-2)o.push([b[0]-(b[0]-a[0])*m,b[1]-(b[1]-a[1])*m]);}o.push(P[P.length-1]);return o;};
export function decodeWater(B){const X=[],Z=[],NX=[],NZ=[],W=[],L=[],off=[0];let k=0;for(let l=0;l<B.n.length;l++){let x=B.x0[l*2],z=B.x0[l*2+1];let K=[[x/10,z/10]];for(let i=1;i<B.n[l];i++){x+=B.dx[k];z+=B.dz[k++];K.push([x/10,z/10]);}K=round1(K);if(B.w[l]>25)K=round1(K);const P=[K[0]];for(let i=1;i<K.length;i++){const a=P[P.length-1],[X1,Z1]=K[i],d=Math.hypot(X1-a[0],Z1-a[1]),n=Math.ceil(d/10)||1;for(let q=1;q<=n;q++)P.push([a[0]+(X1-a[0])*q/n,a[1]+(Z1-a[1])*q/n]);}
  for(let i=0;i<P.length;i++){const a=P[Math.max(0,i-1)],b=P[i],c=P[Math.min(P.length-1,i+1)],u=Math.hypot(b[0]-a[0],b[1]-a[1])||1e9,v=Math.hypot(c[0]-b[0],c[1]-b[1])||1e9;let tx=(b[0]-a[0])/u+(c[0]-b[0])/v,tz=(b[1]-a[1])/u+(c[1]-b[1])/v;const m=Math.hypot(tx,tz)||1;X.push(b[0]);Z.push(b[1]);NX.push(-tz/m);NZ.push(tx/m);W.push(B.w[l]/10);L.push(l);}off.push(X.length);}
  const D={X,Z,NX,NZ,W,L,off,name:l=>B.meta.names[B.nm[l]]};D.index=cs=>{const M=new Map();for(let i=0;i<X.length-1;i++){if(L[i]!==L[i+1])continue;const q=Math.floor(((X[i]+X[i+1])/2+HALF)/cs)+'_'+Math.floor(((Z[i]+Z[i+1])/2+HALF)/cs),l=M.get(q);l?l.push(i):M.set(q,[i]);}return M;};return D;}
export function decodeRoads(R){
  const ne=R.a.length,np=R.dx.length,X=new Float32Array(np),Z=new Float32Array(np),S=new Float32Array(np),Y=new Float32Array(np),U=new Uint8Array(np),len=new Float32Array(ne);
  for(let e=0;e<ne;e++){let x=R.sx[e],z=R.sz[e],s=0; for(let i=R.off[e];i<R.off[e+1];i++){x+=R.dx[i];z+=R.dz[i];X[i]=x/10;Z[i]=z/10; if(i>R.off[e])s+=Math.hypot(X[i]-X[i-1],Z[i]-Z[i-1]); S[i]=s; Y[i]=(R.lift[i]&127)/10; U[i]=R.lift[i]>>7;} len[e]=s;}
  const N=R.meta.nodes,deg=new Uint32Array(N+1); for(let e=0;e<ne;e++){deg[R.a[e]+1]++;deg[R.b[e]+1]++;} for(let i=0;i<N;i++)deg[i+1]+=deg[i];
  const adj=new Uint32Array(ne*2),f=deg.slice(); for(let e=0;e<ne;e++){adj[f[R.a[e]]++]=e;adj[f[R.b[e]]++]=e;}
  const nx=new Float32Array(N),nz=new Float32Array(N),ny=new Float32Array(N); for(let e=0;e<ne;e++){const p=R.off[e],q=R.off[e+1]-1; nx[R.a[e]]=X[p];nz[R.a[e]]=Z[p];ny[R.a[e]]=Y[p]; nx[R.b[e]]=X[q];nz[R.b[e]]=Z[q];ny[R.b[e]]=Y[q];}
  return{ne,N,lan:R.lan||new Uint8Array(ne),a:R.a,b:R.b,off:R.off,cls:R.cls,flags:R.flags,wid:R.wid,spd:R.spd,name:R.name,ref:R.ref,names:R.meta.names,X,Z,S,Y,U,len,adjOff:deg,adj,nx,nz,ny};
}

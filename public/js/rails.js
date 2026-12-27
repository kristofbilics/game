// Railings along a race course: steel guard rail at the road's edge, red and white barriers across the side streets.
// They exist only while a race is on. Course geometry comes from Nav.racePath, so everyone in a room gets the same ones.
import {clamp} from './util.js';
const C=16,key=(x,z)=>Math.floor(x/C)*70001+Math.floor(z/C);
export class Rails{
  constructor(w,p){this.w=w;this.p=p;const G=w.G,m=p.m,gi=i=>p.loop?(i+m)%m:clamp(i,0,m-1),E=this.edges=new Set(),half=new Float32Array(m).fill(3);
    for(let i=0;i<m;i++){const r=w.nearestRoad(p.Q[i][0],p.Q[i][1],6,e=>p.edges.has(e));if(r){E.add(r.e);half[i]=G.wid[r.e]/20;}}
    // how far from the course line each side's railing stands: past the asphalt and past anything the racing line uses; tight on bridges
    const slope=(o,f,k)=>{for(let q=0;q<2;q++){for(let i=0;i<m;i++)o[i]=f(o[i],o[gi(i-1)]+k);for(let i=m-1;i>=0;i--)o[i]=f(o[i],o[gi(i+1)]+k);}return o;},wide=slope(half,Math.min,1.2);
    this.off=[p.lo,p.hi].map(L=>{const need=slope(L.map(v=>v+.75),Math.max,-.8);return need.map((v,i)=>p.Q[i][2]>.3?Math.max(wide[i],v)+.35:Math.max(3.2,Math.max(wide[i],v)+1));});
    this.at=new Map();for(let i=0;i<m;i++){const k=key(p.Q[i][0],p.Q[i][1]);this.at.has(k)?this.at.get(k).push(i):this.at.set(k,[i]);}
    // where the course turns round on the spot there is no railing: cars need the room
    const turn=new Uint8Array(m),N=Math.ceil(30/p.step);for(let i=0;i<m;i++){const a=p.dirs[i],b=p.dirs[gi(i+3)];if(a[0]*b[0]+a[1]*b[1]<-.7)for(let q=-N;q<=N+3;q++)turn[gi(i+q)]=1;}
    const S=this.seg=[],mids=new Map();for(const sd of[0,1]){let last=null,first=null;const g=sd?1:-1,join=(a,b)=>{const L=Math.hypot(b.x-a.x,b.z-a.z);if(L<.4||L>24||Math.abs(a.l-b.l)>1.5)return;const n=Math.ceil(L);for(let q=1;q<n;q++)if(this.inside(a.x+(b.x-a.x)*q/n,a.z+(b.z-a.z)*q/n,-.35,a.l))return;
        const x=(a.x+b.x)/2,z=(a.z+b.z)/2,k=key(x,z);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const o of mids.get(key(x+i*C,z+j*C))||[])if(Math.hypot(o.x-x,o.z-z)<1.6&&(o.sd!==sd||Math.abs(o.i-a.i)>4&&Math.abs(o.i-a.i)<m-4))return; // the course uses this road twice
        const M={x,z,sd,i:a.i};mids.has(k)?mids.get(k).push(M):mids.set(k,[M]);
        const l=(a.l+b.l)/2,y0=w.h(a.x,a.z)+a.l,y1=w.h(b.x,b.z)+b.l;let sum=0;for(let q=-5;q<=5;q++)sum+=p.curv[gi(a.i+q)]*p.step;const r=l<.3&&w.nearestRoad(x,z,12,e=>!E.has(e)&&G.cls[e]<=7&&!(G.flags[e]&16)),gate=!!r&&r.d<G.wid[r.e]/20+1;
        S.push({x0:a.x,z0:a.z,x1:b.x,z1:b.z,y:(y0+y1)/2,y0,y1,rail:1,gate,i:a.i,sd,hot:(sd?-1:1)*sum>.5});};
      for(let i=0;i<m;i++){const q=p.Q[i],d=p.dirs[i],o=this.off[sd][i]*g,P={x:q[0]-d[1]*o,z:q[1]+d[0]*o,l:q[2],i};if(turn[i]){last=null;continue;}if(q[2]>1.55||this.inside(P.x,P.z,-.15,P.l))continue;first||=P;if(last)join(last,P);last=P;}
      if(p.loop&&first&&last&&last!==first)join(last,first);}
    const B=this.B=new Map();for(const s of S){const n=Math.ceil(Math.hypot(s.x1-s.x0,s.z1-s.z0)/8);for(let q=0;q<=n;q++){const k=key(s.x0+(s.x1-s.x0)*q/n,s.z0+(s.z1-s.z0)*q/n),l=B.get(k);if(!l)B.set(k,[s]);else if(l[l.length-1]!==s)l.push(s);}}}
  // is this point on the course, or within pad metres of its edge?
  inside(x,z,pad=0,lift){const p=this.p,m=p.m,[A,B]=this.off,tri=(a,b,c,d,e,f)=>{const u=(c-a)*(z-b)-(d-b)*(x-a),v=(e-c)*(z-d)-(f-d)*(x-c),w=(a-e)*(z-f)-(b-f)*(x-e);return(u>=0&&v>=0&&w>=0||u<=0&&v<=0&&w<=0)&&u+v+w!==0;};
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const i of this.at.get(key(x+a*C,z+b*C))||[]){const j=i+1<m?i+1:p.loop?0:-1;if(j<0)continue;const q=p.Q[i],r=p.Q[j];if(lift!==undefined&&Math.abs(q[2]-lift)>3)continue;const d=p.dirs[i],e=p.dirs[j],l0=-A[i]-pad,h0=B[i]+pad,l1=-A[j]-pad,h1=B[j]+pad,ax=q[0]-d[1]*l0,az=q[1]+d[0]*l0,bx=q[0]-d[1]*h0,bz=q[1]+d[0]*h0,cx=r[0]-e[1]*h1,cz=r[1]+e[0]*h1,dx=r[0]-e[1]*l1,dz=r[1]+e[0]*l1;if(tri(ax,az,bx,bz,cx,cz)||tri(ax,az,cx,cz,dx,dz))return true;}return false;}
  colliders(x,z,out){for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=this.B.get(key(x+a*C,z+b*C));if(l)for(const s of l)if(!out.includes(s))out.push(s);}return out;}
  // meshes in stretches of the course, made when the camera comes near and thrown away behind it
  build(THREE,scene){this.T=THREE;this.scene=scene;this.o=new Map();this.mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});const g=this.groups=new Map();for(const s of this.seg){const k=(s.i/40|0)*2+s.sd;g.has(k)?g.get(k).push(s):g.set(k,[s]);}return this;}
  see(x,z,all){let n=0;for(const[k,L]of this.groups){const s=L[L.length>>1],d=Math.hypot(s.x0-x,s.z0-z),o=this.o.get(k);if(o){if(d>1000){this.scene.remove(o);o.geometry.dispose();this.o.delete(k);}}else if(d<800&&(all||n<2)){n++;this.o.set(k,this.mesh(L));}}}
  mesh(L){const THREE=this.T,mat=this.mat;
    const col=h=>new THREE.Color(h).toArray(),ST=col('#a3aaaf'),SD=col('#7d858b'),RD=col('#c8202b'),WH=col('#ecece8'),PO=col('#6c7378'),WAVE=[[0,.36],[.07,.42],[.07,.5],[0,.56],[.07,.62],[.07,.7],[0,.76]],WALL=[[-.22,0],[-.12,.3],[-.07,.86],[.07,.86],[.12,.3],[.22,0]];
    {const X=Math.round(L[0].x0),Z=Math.round(L[0].z0),P=[],N=[],K=[],I=[];const quad=(a,b,c,d,n,k)=>{const v=P.length/3;for(const q of[a,b,c,d]){P.push(q[0]-X,q[1],q[2]-Z);N.push(...n);K.push(...k);}I.push(v,v+1,v+2,v,v+2,v+3);};
      for(const s of L){const l=Math.hypot(s.x1-s.x0,s.z1-s.z0),ux=(s.x1-s.x0)/l,uz=(s.z1-s.z0)/l,g=s.sd?1:-1,nx=uz*g,nz=-ux*g; // n: towards the track
        const at=(t,o,y)=>[s.x0+(s.x1-s.x0)*t+nx*o,s.y0+(s.y1-s.y0)*t+y,s.z0+(s.z1-s.z0)*t+nz*o],strip=(prof,t0,t1,pick)=>{for(let i=0;i<prof.length-1;i++){const[a,b]=prof[i],[c,d]=prof[i+1],e=Math.hypot(c-a,d-b),no=(d-b)/e*(prof===WAVE?1:-1),ny=(a-c)/e*(prof===WAVE?1:-1);quad(at(t0,a,b),at(t1,a,b),at(t1,c,d),at(t0,c,d),[nx*no,ny,nz*no],pick(i));}};
        if(s.gate){const n=Math.max(1,Math.round(l/2));for(let q=0;q<n;q++){const k=(s.i*2+q)&1?RD:WH;strip(WALL,q/n,(q+1)/n-.05/l,()=>k);quad(at(q/n,-.22,0),at(q/n,.22,0),at(q/n,.07,.86),at(q/n,-.07,.86),[-ux,0,-uz],k);}}
        else{const n=s.hot?Math.max(1,Math.round(l/2)):1;for(let q=0;q<n;q++){const k=(s.i*2+q)&1?RD:WH;strip(WAVE,q/n,(q+1)/n,i=>s.hot?k:i===2||i===3?SD:ST);}
          const w=.05/l;quad(at(-w,-.02,-.35),at(w,-.02,-.35),at(w,-.02,.78),at(-w,-.02,.78),[nx,0,nz],PO);quad(at(-w,-.12,-.35),at(w,-.12,-.35),at(w,-.12,.78),at(-w,-.12,.78),[-nx,0,-nz],PO);for(const q of[-w,w])quad(at(q,-.02,-.35),at(q,-.12,-.35),at(q,-.12,.78),at(q,-.02,.78),[ux*Math.sign(q),0,uz*Math.sign(q)],PO);}}
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(K,3));geo.setIndex(I);geo.computeBoundingSphere();const o=new THREE.Mesh(geo,mat);o.position.set(X,0,Z);o.receiveShadow=true;o.matrixAutoUpdate=false;o.updateMatrix();this.scene.add(o);return o;}}
  dispose(){for(const o of this.o.values()){this.scene.remove(o);o.geometry.dispose();}this.o.clear();this.mat.dispose();}
}

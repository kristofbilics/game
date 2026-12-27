import * as THREE from '../vendor/three.module.js';
import {loadBin,decodeHeight,heightFn,decodeRoads,decodeWater,fetchBytes,clsAt,HALF,CELL,GN,CN,CS,TILE,hash,clamp} from './util.js';
import * as M from './materials.js';import {LITE,ship,gpu} from './device.js';
const KEY=(x,z)=>((x+HALF)/25|0)*4096+((z+HALF)/25|0);
export class World{
  constructor(scene,renderer,q){this.scene=scene;this.r=renderer;this.q=q;this.tiles=new Map();this.pending=0;this.inbox=[];this.lastV=new THREE.Vector3(1e9,0,0);this.parkedDirty=true;}
  async load(base,prog){
    let tot=0;const pr=n=>{tot+=n;prog(tot);}; const w=this.worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'}); let wd=0;
    const ready=new Promise((ok,no)=>{w.onmessage=e=>{const m=e.data;if(m.t==='progress'){prog(tot+m.n);wd=m.n;}else if(m.t==='ready')ok();else if(m.t==='error'){console.error('worker',m.m);no(new Error(m.m));}else if(m.t==='tile')this.inbox.push(m);};w.onerror=e=>no(new Error('worker: '+e.message));});
    w.postMessage({t:'init',base,lite:LITE});
    const[hb,cb,rb,wb,pl,img]=await Promise.all([loadBin(base+'data/height.bin'),loadBin(base+'data/class4.bin'),loadBin(base+'data/roads.bin'),loadBin(base+'data/water.bin'),fetch(base+'data/places.json').then(r=>r.json()),fetchBytes(base+(LITE?'data/sat_2k.jpg':'data/sat.jpg'),pr).then(b=>createImageBitmap(new Blob([b],{type:'image/jpeg'})))]);
    this.H=decodeHeight(hb);this.h=heightFn(this.H);this.C=cb.c;this.G=decodeRoads(rb);this.places=pl; this.water=decodeWater(wb); this.wIx=this.water.index(50); this.tileSet=new Set(pl.tiles.map(t=>t.join('_')));
    await ready; this.buildGrid(); this.initTerrain(img); this.initVeg(); this.matB=M.buildingMaterial();this.matF=M.flatMaterial();this.matW=M.waterMaterial();
  }
  cls(x,z){return clsAt(this.C,clamp((z+HALF)/CS|0,0,CN-1)*CN+clamp((x+HALF)/CS|0,0,CN-1));}
  // true inside a river or stream channel (lakes and other water areas are land-cover class 6)
  inWater(x,z){const W=this.water;if(!W)return false;const a=Math.floor((x+HALF)/50),b=Math.floor((z+HALF)/50);for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)for(const k of this.wIx.get((a+i)+'_'+(b+j))||[]){const dx=W.X[k+1]-W.X[k],dz=W.Z[k+1]-W.Z[k],t=clamp(((x-W.X[k])*dx+(z-W.Z[k])*dz)/(dx*dx+dz*dz||1e-6),0,1);if(Math.hypot(x-W.X[k]-dx*t,z-W.Z[k]-dz*t)<W.W[k])return true;}return false;}
  // nearest-road lookup grid over drivable segments
  buildGrid(){const G=this.G,n=1024,cs=62.5,cnt=new Uint32Array(n*n+1),it=f=>{for(let e=0;e<G.ne;e++)if(G.cls[e]<=9)for(let i=G.off[e];i<G.off[e+1]-1;i++){const L=Math.hypot(G.X[i+1]-G.X[i],G.Z[i+1]-G.Z[i]),k=Math.max(1,Math.ceil(L/45));let p=-1;for(let q=0;q<=k;q++){const c=((G.Z[i]+(G.Z[i+1]-G.Z[i])*q/k+HALF)/cs|0)*n+((G.X[i]+(G.X[i+1]-G.X[i])*q/k+HALF)/cs|0);if(c!==p)f(c,e,i);p=c;}}};
    it(c=>cnt[c+1]++);for(let i=0;i<n*n;i++)cnt[i+1]+=cnt[i];this.gOff=cnt.slice();this.gE=new Uint32Array(cnt[n*n]);this.gI=new Uint32Array(cnt[n*n]);const f=cnt.slice();it((c,e,i)=>{this.gE[f[c]]=e;this.gI[f[c]++]=i;});}
  nearestRoad(x,z,maxD=60,filter){const G=this.G,n=1024,cs=62.5,r=Math.ceil(maxD/cs),ci=(x+HALF)/cs|0,cj=(z+HALF)/cs|0;let b=null,bd=maxD;for(let j=Math.max(0,cj-r);j<=Math.min(n-1,cj+r);j++)for(let i=Math.max(0,ci-r);i<=Math.min(n-1,ci+r);i++){const c=j*n+i;for(let k=this.gOff[c];k<this.gOff[c+1];k++){const e=this.gE[k];if(filter&&!filter(e))continue;const s=this.gI[k],ax=G.X[s],az=G.Z[s],dx=G.X[s+1]-ax,dz=G.Z[s+1]-az,l=dx*dx+dz*dz||1e-6,t=clamp(((x-ax)*dx+(z-az)*dz)/l,0,1),px=ax+dx*t,pz=az+dz*t,d=Math.hypot(x-px,z-pz);if(d<bd){bd=d;b={e,i:s,t,d,x:px,z:pz,s:G.S[s]+Math.sqrt(l)*t,dx:dx/Math.sqrt(l),dz:dz/Math.sqrt(l),lift:G.Y[s]+(G.Y[s+1]-G.Y[s])*t};}}}return b;}
  roadY(x,z,lift){return this.h(x,z)+lift;}
  initTerrain(img){
    const ht=new THREE.DataTexture(this.H,GN,GN,THREE.RedFormat,THREE.FloatType);ht.needsUpdate=true;M.U.uHgt.value=ht;
    const ct=new THREE.DataTexture(this.C,CN/2,CN,THREE.RedFormat);ct.unpackAlignment=1;ct.needsUpdate=true;M.U.uCls.value=ct;
    const st=new THREE.Texture(img);st.flipY=false;st.colorSpace=THREE.SRGBColorSpace;st.generateMipmaps=true;st.minFilter=THREE.LinearMipmapLinearFilter;st.anisotropy=8;ship(st);st.needsUpdate=!LITE;M.U.uSat.value=st;M.U.uNoise.value=M.noiseTexture();
    const g=new THREE.InstancedBufferGeometry(),p=[],ix=[],n=32,N=33;for(let j=0;j<N;j++)for(let i=0;i<N;i++)p.push(i,0,j);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*N+i;ix.push(a,a+N,a+1,a+1,a+N,a+N+1);}
    const edge=(f,flip)=>{const b=p.length/3;for(let i=0;i<N;i++){const[x,z]=f(i);p.push(x,1,z);}for(let i=0;i<n;i++){const[x,z]=f(i),[x2,z2]=f(i+1),a=z*N+x,c=z2*N+x2;flip?ix.push(a,b+i,c,c,b+i,b+i+1):ix.push(a,c,b+i,c,b+i+1,b+i);}};edge(i=>[i,0],0);edge(i=>[i,n],1);edge(i=>[0,i],1);edge(i=>[n,i],0);
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);this.tInst=new THREE.InstancedBufferAttribute(new Float32Array(600*3),3);this.tInst.setUsage(THREE.DynamicDrawUsage);g.setAttribute('ipos',this.tInst);
    this.matT=M.terrainMaterial();this.terrain=new THREE.Mesh(g,this.matT);this.terrain.frustumCulled=false;this.terrain.receiveShadow=true;this.scene.add(this.terrain);
  }
  updateTerrain(cam){ // quadtree, frustum culled on the CPU
    const fr=this.fr||=new THREE.Frustum(),pm=this.pm||=new THREE.Matrix4(),b=this.bx||=new THREE.Box3(),a=this.tInst.array;fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    const ox=Math.round(cam.position.x/1000)*1000,oz=Math.round(cam.position.z/1000)*1000;this.matT.userData.org.org.value.set(ox,oz);this.terrain.position.set(ox,0,oz);let n=0;const cx=cam.position.x,cz=cam.position.z,cy=cam.position.y;
    const rec=(i,j,s)=>{const x0=i*CELL-HALF,z0=j*CELL-HALF,w=s*CELL;b.min.set(x0,60,z0);b.max.set(x0+w,900,z0+w);if(!fr.intersectsBox(b))return;const dx=Math.max(x0-cx,0,cx-x0-w),dz=Math.max(z0-cz,0,cz-z0-w),d=Math.hypot(dx,dz);if(s>32&&d<w*1.35){const h=s/2;rec(i,j,h);rec(i+h,j,h);rec(i,j+h,h);rec(i+h,j+h,h);return;}if(n<600){a[n*3]=i;a[n*3+1]=j;a[n*3+2]=s/32;n++;}};
    rec(0,0,2048);this.terrain.geometry.instanceCount=n;this.tInst.needsUpdate=true;
  }
  initVeg(){this.veg=[0,1,2].map(k=>{const g=M.treeGeometry(k),m=M.treeMaterials(k),mk=(geo,mat,cap)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4),b=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);geo.setAttribute('ip',a);geo.setAttribute('it',b);geo.instanceCount=0;const o=new THREE.Mesh(geo,mat);o.frustumCulled=false;o.receiveShadow=true;this.scene.add(o);return{o,a,b,cap};};const n=mk(g.near,m.near,2600),f=mk(g.far,m.far,k===2?12000:30000);n.o.castShadow=true;n.o.customDepthMaterial=m.near.userData.depth;return{n,f};});
    this.initProps();}
  initProps(){ // street furniture as small instanced meshes, one per kind
    const box=(w,h,d,x,y,z,c)=>{const g=new THREE.BoxGeometry(w,h,d).toNonIndexed();g.translate(x,y,z);const n=g.attributes.position.count,a=new Float32Array(n*3),q=new THREE.Color(c);for(let i=0;i<n;i++)q.toArray(a,i*3);g.setAttribute('color',new THREE.BufferAttribute(a,3));g.deleteAttribute('uv');return g;};
    const merge=L=>{const g=new THREE.BufferGeometry();for(const k of['position','normal','color']){const n=L.reduce((s,q)=>s+q.attributes[k].array.length,0),a=new Float32Array(n);let o=0;for(const q of L){a.set(q.attributes[k].array,o);o+=q.attributes[k].array.length;}g.setAttribute(k,new THREE.BufferAttribute(a,3));}return g;};
    const st='#8d9296',dk='#3b3f42',wd='#7a624a';
    const lat=(H,w0)=>{const L=[];for(let i=0;i<9;i++){const y=i/9*H,w=w0*(1-i/9*.8)+.25;for(const[a,b]of[[1,1],[1,-1],[-1,1],[-1,-1]])L.push(box(.13,H/9+.1,.13,a*w/2,y+H/18,b*w/2,st));L.push(box(w,.09,.09,0,y,w/2,st),box(w,.09,.09,0,y,-w/2,st),box(.09,.09,w,w/2,y,0,st),box(.09,.09,w,-w/2,y,0,st));}return L;};
    this.kinds={1:merge([box(.07,2.7,.07,0,1.35,0,dk),box(.5,.5,.05,0,2.6,0,'#1c5fb8'),box(3.2,.08,1.5,2.4,2.4,0,'#5d666b'),box(3.2,2,.05,2.4,1.25,.7,'#a9bcc4'),box(.05,2,1.4,.85,1.25,0,'#a9bcc4'),box(2.2,.07,.4,2.4,.5,.4,wd)]),
      2:merge([...lat(26,4.2),box(11,.3,.3,0,20,0,st),box(8,.3,.3,0,23.5,0,st)]),
      4:merge([box(.13,7,.13,0,3.5,0,st),box(.08,.08,1.7,0,7,.8,st),box(.26,.1,.6,0,6.95,1.6,'#d9d6c8')]),5:merge([box(1.7,.07,.45,0,.45,0,wd),box(1.7,.4,.06,0,.75,-.2,wd),box(.08,.45,.4,-.7,.22,0,dk),box(.08,.45,.4,.7,.22,0,dk)]),
      6:merge([box(.24,8.6,.24,0,4.3,0,'#8b8274'),box(1.7,.12,.12,0,8.2,0,'#6d675d')]),7:merge([...lat(38,3),box(.6,2,.6,0,37,0,'#d8dadb')]),8:merge([box(1.6,24,1.6,0,12,0,'#c9ced1'),box(6,5,6,0,26,0,'#c9ced1'),box(4.4,2,4.4,0,29,0,'#b5bbbf'),box(4,2,4,0,22.7,0,'#b5bbbf')])};
    this.propM=new THREE.MeshLambertMaterial({vertexColors:true}); this.lampGlow=new THREE.MeshBasicMaterial({color:0xffc070,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
    this.props={};for(const k in this.kinds){const o=new THREE.InstancedMesh(this.kinds[k],this.propM,+k===6?900:700);o.count=0;o.frustumCulled=false;o.castShadow=+k<=5;this.scene.add(o);this.props[k]=o;}
  }
  // ---- tiles
  geo(d,ground){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(d.p,3));g.setAttribute('normal',new THREE.BufferAttribute(d.n,4,true));g.setAttribute('uvb',new THREE.BufferAttribute(d.uv,2));g.setAttribute('info',new THREE.BufferAttribute(d.i,4));g.setAttribute('dim',new THREE.BufferAttribute(d.d,2));if(!ground)g.setAttribute('bcol',new THREE.BufferAttribute(d.c,4));g.setIndex(new THREE.BufferAttribute(d.ix,1));g.computeBoundingSphere();g.computeBoundingBox();if(LITE){const f=function(){this.array=null;};for(const k in g.attributes)g.attributes[k].onUpload(f);g.index.onUpload(f);}return g;}
  attach(m){const k=m.tx+'_'+m.tz,t=this.tiles.get(k);if(!t||t.ready)return;t.ready=true;if(m.fail)return;t.m=m;t.o=[];const add=(d,mat,cast,ground,ro)=>{if(!d)return;const o=new THREE.Mesh(this.geo(d,ground),mat);o.position.set(m.ox,0,m.oz);o.castShadow=cast;o.receiveShadow=true;o.renderOrder=ro;o.matrixAutoUpdate=false;o.updateMatrix();this.scene.add(o);t.o.push(o);if(cast)t.b=o;return o;};
    add(m.b,this.matB,true,false,0);add(m.f,this.matF,false,true,1);add(m.w,this.matW,false,true,1);
    if(LITE)m.b=m.f=m.w=null;if(m.signs.length||m.town.length)this.signs(t,m);
    const B=t.bk=new Map(),put=(x,z,v)=>{const q=KEY(x,z);let l=B.get(q);if(!l)B.set(q,l=[]);if(l[l.length-1]!==v)l.push(v);};const cy=new Map();for(let i=0;i<m.colY.length;i+=2)cy.set(m.colY[i],m.colY[i+1]);
    const c=m.col;for(let i=0;i<c.length;i+=4){const s={x0:c[i],z0:c[i+1],x1:c[i+2],z1:c[i+3],y:cy.get(i/4)};const L=Math.hypot(s.x1-s.x0,s.z1-s.z0),n=Math.ceil(L/12)||1;for(let q=0;q<=n;q++)put(s.x0+(s.x1-s.x0)*q/n,s.z0+(s.z1-s.z0)*q/n,s);}
    const T=m.trees;for(let i=0;i<T.length;i+=6)if(T[i+4]!==2)put(T[i],T[i+2],{x:T[i],z:T[i+2],r:.32});const F=m.furn;for(let i=0;i<F.length;i+=5)if(F[i]!==5&&F[i]!==3&&F[i]<9)put(F[i+1],F[i+3],{x:F[i+1],z:F[i+3],r:F[i]===2||F[i]===7?2:F[i]===8?1.2:.16,soft:F[i]===9||F[i]===10||F[i]===4});
    const P=m.cars;for(let i=0;i<P.length;i+=4)for(const s of[-1.25,1.25])put(P[i]+Math.sin(P[i+2])*s,P[i+1]+Math.cos(P[i+2])*s,{x:P[i]+Math.sin(P[i+2])*s,z:P[i+1]+Math.cos(P[i+2])*s,r:1});
    const E=m.elev;t.ev=new Map();for(let i=0;i<E.length;i+=7){const s=E.subarray(i,i+7),L=Math.hypot(s[3]-s[0],s[4]-s[1]),n=Math.ceil(L/12)||1;for(let q=0;q<=n;q++)for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const kk=KEY(s[0]+(s[3]-s[0])*q/n+a*8,s[1]+(s[4]-s[1])*q/n+b*8);let l=t.ev.get(kk);if(!l)t.ev.set(kk,l=[]);if(!l.includes(s))l.push(s);}}
    this.lastV.x=1e9;this.parkedDirty=true;}
  signs(t,m){const L=[...m.signs.map(s=>({p:s,town:0})),...m.town.map(s=>({p:s,town:1}))],n=L.length,cw=512,chh=64,cols=n>24?2:1,rows=Math.ceil(n/cols),c=document.createElement('canvas');c.width=cw*cols;c.height=Math.min(4096,rows*chh);const g=c.getContext('2d'),p=[],nn=[],u=[],ix=[];g.textAlign='center';g.textBaseline='middle';
    L.forEach((q,i)=>{const X=(i%cols)*cw,Y=(i/cols|0)*chh;let s=q.p,w,h,x,y,z,nx,nz;if(q.town){[x,y,z,nx,nz]=s;w=2.4;h=.62;y+=2.1;g.fillStyle='#f4f4f0';g.fillRect(X,Y,cw,chh);g.strokeStyle='#111';g.lineWidth=5;g.strokeRect(X+4,Y+4,cw-8,chh-8);g.fillStyle='#111';g.font='600 40px Arial,sans-serif';g.fillText(s[5],X+cw/2,Y+chh/2+3,cw-40);}
      else{[x,y,z,nx,nz,w,h]=s;const bg='#'+s[8],v=parseInt(s[8],16),lum=(v>>16)*.3+(v>>8&255)*.59+(v&255)*.11;g.fillStyle=bg;g.fillRect(X,Y,cw,chh);g.fillStyle=lum>140?'#1b1b1b':'#fbfaf4';g.save();g.translate(X+cw/2,Y+chh/2+3);const sx=cw/(w/h*chh);g.scale(sx,1);g.font='700 42px "Segoe UI",Arial,sans-serif';g.fillText(s[7],0,0,(cw-24)/sx);g.restore();}
      const tx=-nz,tz=nx,b=p.length/3,U0=X/c.width,U1=(X+cw)/c.width,V0=1-Y/c.height,V1=1-(Y+chh)/c.height;for(const[a,d]of[[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(x-tx*a*w/2+nx*.03,y+d*h/2,z-tz*a*w/2+nz*.03);nn.push(nx,0,nz);u.push(a<0?U0:U1,d<0?V1:V0);}ix.push(b,b+1,b+2,b,b+2,b+3);});
    const e=new THREE.BufferGeometry();e.setAttribute('position',new THREE.Float32BufferAttribute(p,3));e.setAttribute('normal',new THREE.Float32BufferAttribute(nn,3));e.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));e.setIndex(ix);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;ship(tex,.5);const o=new THREE.Mesh(e,new THREE.MeshLambertMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:this.night?.7:0,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));o.position.set(m.ox,0,m.oz);o.userData.sign=1;this.scene.add(o);t.o.push(o);}
  drop(k){const t=this.tiles.get(k);for(const o of t.o||[]){this.scene.remove(o);o.geometry.dispose();if(o.userData.sign){o.material.map.dispose();o.material.dispose();}}this.tiles.delete(k);this.parkedDirty=true;}
  setNight(n){this.night=n>.5;for(const t of this.tiles.values())for(const o of t.o||[])if(o.userData.sign)o.material.emissiveIntensity=this.night?.7:0;}
  update(cam,vel){const R=this.q.view,cx=cam.position.x+(vel?vel.x*4:0),cz=cam.position.z+(vel?vel.z*4:0);
    if(this.inbox.length){this.attach(this.inbox.shift());this.pending--;}
    if(this.pending<2){let best=null,bd=1e9;const r=Math.ceil(R/TILE),ti=(cx+HALF)/TILE|0,tj=(cz+HALF)/TILE|0;for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){const X=ti+i,Z=tj+j;if(X<0||Z<0||X>127||Z>127)continue;const d=Math.hypot((X+.5)*TILE-HALF-cx,(Z+.5)*TILE-HALF-cz);if(d<R&&d<bd&&!this.tiles.has(X+'_'+Z)){bd=d;best=[X,Z];}}if(best){this.tiles.set(best[0]+'_'+best[1],{});this.pending++;this.worker.postMessage({t:'tile',tx:best[0],tz:best[1]});}}
    for(const[k,t]of this.tiles)if(t.ready){const[a,b]=k.split('_'),d=Math.hypot((+a+.5)*TILE-HALF-cx,(+b+.5)*TILE-HALF-cz);if(d>R+900){this.drop(k);break;}if(t.b)t.b.castShadow=d<700;}
    this.updateTerrain(cam); if(this.lastV.distanceTo(cam.position)>24){this.lastV.copy(cam.position);this.scatter(cam);}}
  nearReady(x,z,r=300){for(const[a,b]of[[0,0],[r,0],[-r,0],[0,r],[0,-r]]){const t=this.tiles.get(((x+a+HALF)/TILE|0)+'_'+((z+b+HALF)/TILE|0));if(!t||!t.ready)return false;}return true;}
  scatter(cam){const cx=cam.position.x,cz=cam.position.z,ox=Math.round(cx/500)*500,oz=Math.round(cz/500)*500,NR=this.q.treeNear,FR=this.q.treeFar,cnt=[0,0,0],cf=[0,0,0],pc={};this.vegO=[ox,oz];const mt=this.mt||=new THREE.Matrix4(),qt=this.qt||=new THREE.Quaternion(),up=this.up||=new THREE.Vector3(0,1,0),ps=new THREE.Vector3(),one=new THREE.Vector3(1,1,1);
    for(const k in this.props)pc[k]=0;
    for(const t of this.tiles.values()){const m=t.m;if(!m)continue;const td=Math.max(Math.abs(m.ox-cx),Math.abs(m.oz-cz));if(td>FR+260)continue;const T=m.trees;
      for(let i=0;i<T.length;i+=6){const d=Math.hypot(T[i]-cx,T[i+2]-cz),k=T[i+4];if(d<NR+26){const v=this.veg[k].n;if(cnt[k]<v.cap){const n=cnt[k]++*4;v.a.array.set([T[i]-ox,T[i+1],T[i+2]-oz,T[i+3]],n);v.b.array.set([T[i+5],hash(T[i]*10,T[i+2]*10,1),-1,NR+4],n);}}if(d>NR-28&&d<FR+24){const v=this.veg[k].f;if(cf[k]<v.cap){const n=cf[k]++*4;v.a.array.set([T[i]-ox,T[i+1],T[i+2]-oz,T[i+3]],n);v.b.array.set([T[i+5],hash(T[i]*10,T[i+2]*10,1),NR,FR],n);}}}
      const F=m.furn;for(let i=0;i<F.length;i+=5){const k=F[i],d=Math.hypot(F[i+1]-cx,F[i+3]-cz);if(d>(k===2||k===7||k===8?1500:k===6?500:320))continue;const o=this.props[k];if(!o||pc[k]>=o.instanceMatrix.count)continue;let a=F[i+4];if(!a&&k!==4){const r=this.furnRot(F[i+1],F[i+3],k);a=r;}qt.setFromAxisAngle(up,a);o.setMatrixAt(pc[k]++,mt.compose(ps.set(F[i+1]-ox,F[i+2],F[i+3]-oz),qt,one));}}
    for(let k=0;k<3;k++)for(const[q,c]of[['n',cnt],['f',cf]]){const v=this.veg[k][q];v.o.geometry.instanceCount=c[k];v.o.visible=c[k]>0;v.o.position.set(ox,0,oz);v.a.clearUpdateRanges();v.b.clearUpdateRanges();v.a.addUpdateRange(0,c[k]*4);v.b.addUpdateRange(0,c[k]*4);v.a.needsUpdate=v.b.needsUpdate=true;}
    for(const k in this.props){const o=this.props[k];o.count=pc[k];o.visible=pc[k]>0;o.position.set(ox,0,oz);o.instanceMatrix.needsUpdate=true;}
    this.treeCount=[cnt,cf];}
  furnRot(x,z,k){const c=this.frc||=new Map(),q=x.toFixed(0)+z.toFixed(0);let v=c.get(q);if(v===undefined){const r=this.nearestRoad(x,z,40);v=r?(k===9||k===10||k===3?Math.atan2(-r.dx,-r.dz):k===1||k===5?Math.atan2(r.x-x,r.z-z):Math.atan2(r.dz,-r.dx)):.01;c.set(q,v);if(c.size>20000)c.clear();}return v;}
  // ---- queries
  near(x,z,f){const X=(x+HALF)/TILE|0,Z=(z+HALF)/TILE|0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const t=this.tiles.get((X+i)+'_'+(Z+j));if(t&&t.bk)f(t);}}
  colliders(x,z,out){out.length=0;const R=this.rails;if(R)R.colliders(x,z,out);this.near(x,z,t=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=t.bk.get(KEY(x+a*12,z+b*12));if(l)for(const s of l)if(!out.includes(s)&&!(R&&s.r===1&&R.inside(s.x,s.z,2.8)))out.push(s);}});return out;}
  ground(x,z,y){const b=this.h(x,z);let g=b,on=false,cap=b;this.near(x,z,t=>{const l=t.ev.get(KEY(x,z));if(l)for(const s of l){const dx=s[3]-s[0],dz=s[4]-s[1],L=dx*dx+dz*dz;if(L<1e-4)continue;const q=((x-s[0])*dx+(z-s[1])*dz)/L,c=clamp(q,0,1);if(Math.hypot(x-s[0]-dx*c,z-s[1]-dz*c)>s[6])continue;const e=s[2]+(s[5]-s[2])*c;if(e>=y+1.2)continue;
      if(q>=-.02&&q<=1.02){on=true;if(e>g)g=e;}
      // past the end of a piece: only to close the wedge on the outside of a raised bend
      else if(!on&&e>cap&&e-this.h(s[c*3],s[c*3+1])>.4)cap=e;}});return on?g:cap;}
}

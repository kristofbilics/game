import * as THREE from '../vendor/three.module.js';
import {HALF,CELL,GN,CN,CS,hash} from './util.js';
export const U={uNight:{value:0},uTime:{value:0},uWet:{value:0},uNoise:{value:null},uSat:{value:null},uCls:{value:null},uHgt:{value:null}};
const NOISE=`
uniform sampler2D uNoise; uniform float uNight; uniform float uTime;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 lin(vec3 c){return c*c*(c*.305+.683)+c*.0125;}`;
export function noiseTexture(){ // tileable 4-channel value noise at different scales
  const N=256,d=new Uint8Array(N*N*4),oct=(s,f,x,y)=>{const n=f,u=x/N*n,v=y/N*n,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,sm=t=>t*t*(3-2*t),H=(p,q)=>hash((p%n+n)%n,(q%n+n)%n,s);const A=sm(a),B=sm(b);return(H(i,j)*(1-A)+H(i+1,j)*A)*(1-B)+(H(i,j+1)*(1-A)+H(i+1,j+1)*A)*B;};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const k=(y*N+x)*4,f=(s,b)=>(oct(s,b,x,y)*.5+oct(s+1,b*2,x,y)*.27+oct(s+2,b*4,x,y)*.15+oct(s+3,b*8,x,y)*.08); d[k]=f(1,8)*255;d[k+1]=f(11,16)*255;d[k+2]=f(21,32)*255;d[k+3]=hash(x,y,31)*255;}
  const t=new THREE.DataTexture(d,N,N); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true; return t;}
const patch=(m,vs,fs,vh,fh,extra={})=>{m.onBeforeCompile=s=>{Object.assign(s.uniforms,U,extra); let v=s.vertexShader,f=s.fragmentShader; v=v.replace('#include <common>','#include <common>\n'+vh); for(const k in vs){if(!v.includes(k))throw new Error('vs '+k);v=v.replace(k,vs[k]);} f=f.replace('#include <common>','#include <common>\n'+NOISE+fh); for(const k in fs){if(!f.includes(k))throw new Error('fs '+k);f=f.replace(k,fs[k]);} s.vertexShader=v;s.fragmentShader=f;}; m.customProgramCacheKey=()=>m.name; return m;};

export function buildingMaterial(){const m=new THREE.MeshStandardMaterial({roughness:.9,metalness:0,envMapIntensity:.9}); m.name='bld';
 return patch(m,{'#include <uv_vertex>':'#include <uv_vertex>\nvB=uvb; vI=info; vD=dim; vC=bcol.rgb/255.;'},{
 '#include <map_fragment>':`
 int st=int(vI.x+.5); float fl=vI.y,sd=vI.z/255.; int fg=int(vI.w+.5); vec2 q=vB; float W=vD.x,Hh=vD.y; vec3 col=lin(vC); float gR=.92,gM=0.,gl=0.; vec3 gE=vec3(0.);
 vec2 px=max(fwidth(q),vec2(.002)); float far=smoothstep(.12,.5,max(px.x,px.y));
 vec4 nz=texture2D(uNoise,q*.11+sd*3.),nf=texture2D(uNoise,q*.9);
 if(st<=9){
  col*=.9+.2*nz.r; col*=mix(1.,.93+.14*nf.b,1.-far); col*=1.-.22*smoothstep(1.,0.,q.y+nz.g*.8-.2);
  float cw=st==0?3.3:st==1?3.05:st==2?2.7:st==3?5.5:st==4?3.2:st==5?4.6:st==7?2.7:st==9?1.5:4.; float n=max(1.,floor(W/cw+.25)),c=W/n,ci=floor(q.x/c),lx=(fract(q.x/c)-.5)*c;
  float pad=st==1?.7:.5,fh=max(2.4,(Hh-pad)/max(fl,1.)),fi=floor(max(q.y,0.)/fh),ly=q.y-fi*fh; float r=h21(vec2(ci+sd*91.,fi+floor(W*3.)*7.)),rw=h11(floor(W*7.)+sd*53.);
  float ww=.7,wh=.7,sy=1.6; bool win=fi<fl&&q.y>0.&&W>1.7; vec3 frame=vec3(.8,.8,.77); float trim=0.;
  if(st==0){ww=min(.72,c*.3);wh=.68;sy=1.62; if(W<7.&&rw<.3)win=false; if(W>5.&&rw>.35&&fi<1.&&abs(ci-floor(n*.5))<.5&&n>1.5){win=false; float dr=step(abs(lx),.5)*step(ly,2.15); vec3 dc=rw<.6?vec3(.13,.07,.035):vec3(.3,.29,.27); col=mix(col,dc*(.8+.4*step(.5,fract(lx*4.))),dr); gR=mix(gR,.5,dr);} if(q.y<.5)col=mix(col,vec3(.16,.15,.14),.65); frame=r<.35?vec3(.16,.09,.05):frame;}
  else if(st==1){ww=min(1.,c*.36);wh=.72;sy=1.5; float g=mod(ci+floor(rw*4.),4.); float bal=step(g,.5)*step(5.,W)*step(1.,fl-1.);
    vec3 c2=mix(col,lin(vec3(.93,.91,.86)),.6); vec3 c3=col*vec3(.8,.72,.66); col=mod(ci+floor(rw*3.),3.)<1.?col:mod(ci,5.)<1.?c3:c2; if(q.y<fh&&rw>.4)col*=.8;
    float jt=(1.-smoothstep(.0,.03+px.y,abs(ly)))*.35+(1.-smoothstep(0.,.03+px.x,abs(abs(lx)-c*.5)))*.25; col*=1.-jt*(1.-far);
    if(bal>.5&&fi>.5){ww=c*.45;wh=1.05;sy=1.4; float par=step(ly,1.02)*step(abs(lx),c*.47); vec3 pc=mix(lin(vC)*.8,vec3(.55,.53,.5),step(.5,sd)); if(par>.5){col=pc*(.85+.15*step(.12,ly)*step(ly,.94));win=false;gR=.8;}else if(win&&abs(lx)<c*.47){col*=.4;}} if(fi<.5&&abs(ci-floor(n*.5))<.5&&W>10.){win=false;float dr=step(abs(lx),1.)*step(ly,2.3);col=mix(col,vec3(.05,.06,.07),dr);gl=dr*.7;}}
  else if(st==2){ww=min(.56,c*.24);wh=fi<1.?.95:1.0;sy=fi<1.?1.75:1.85; bool shop=(fg&1)==1||((fg&2)==2&&rw>.4); vec3 tc=mix(col*1.25,vec3(.82,.78,.7),.55);
    float cor=step(abs(q.y-fh),.14)*step(1.5,fl)+step(Hh-.38,q.y)*step(q.y,Hh+.02); col=mix(col,tc,clamp(cor,0.,1.)); col*=1.-.35*smoothstep(.0,.25,.25-abs(q.y-(Hh-.5)))*step(q.y,Hh-.38);
    if(fi<1.){float rs=1.-smoothstep(0.,.025+px.y,abs(fract(q.y/.42)-.5)*.42-.185); col*=1.-.18*(1.-rs)*(1.-far)*step(.4,sd);}
    if(shop&&fi<1.&&W>3.5){ww=c*.38;wh=1.22;sy=1.45;frame=sd<.5?vec3(.07,.05,.04):vec3(.2,.2,.2);trim=0.;} else trim=.17;
    float t=step(abs(lx),ww+trim)*step(abs(ly-sy),wh+trim*1.3); if(win)col=mix(col,tc,t*step(.01,trim)); if(trim>.01&&fi>=1.){float ped=step(abs(lx),ww+.28)*step(abs(ly-(sy+wh+.32)),.09); col=mix(col,tc*1.08,ped);} frame=r<.25&&trim>.01?vec3(.2,.11,.06):frame;}
  else if(st==3){win=false; float rib=abs(fract(q.x*2.5)-.5); col*=mix(.88+.24*rib,1.,far); gR=.55;gM=.15; if(W>12.){float sw=step(abs(q.y-(Hh-1.5)),.45)*step(.06,abs(fract(q.x/2.)-.5)*0.+abs(abs(fract(q.x/2.)-.5)-.5)*2.); if(rw>.3){col=mix(col,vec3(.06,.08,.1),sw);gl=sw;} if(mod(ci+floor(sd*9.),4.)<1.&&abs(lx)<1.9&&q.y<4.&&q.y>0.){col=vec3(.36,.38,.4)*(.8+.2*step(.12,fract(q.y*2.)));gl=0.;}}}
  else if(st==4){win=false; float rib=abs(fract(q.x*1.6)-.5); col*=mix(.94+.12*rib,1.,far); gR=.6; if(W>14.&&rw>.35&&q.y>.25&&q.y<min(3.4,Hh-1.6)&&abs(q.x-W*.5)<W*.36){float mu=step(.045,abs(fract(q.x/1.6)-.5)*1.6-.0)*step(.04,abs(q.y-2.5)); mu=1.-step(.75,abs(fract(q.x/1.6)-.5)*1.6)*1.; col=mix(vec3(.22),vec3(.05,.07,.085),mu); gl=mu; r=.2;} }
  else if(st==5){win=false; if((fg&1)==1){ float y=Hh-2.6; float a=step(abs(q.x-W*.5),W*.17)*step(abs(q.y-y+max(0.,abs(q.x-W*.5)*.8)),1.5); col=mix(col,vec3(.045,.04,.035)*(.6+.8*step(.5,fract(q.y*3.))),a); float ck=length(vec2(q.x-W*.5,q.y-(y-3.)))-W*.17; float cd=smoothstep(px.x,-px.x,ck); if(Hh>14.){vec2 cp=vec2(q.x-W*.5,q.y-(y-3.)); float hd=step(abs(cp.x),.06)*step(0.,cp.y)*step(cp.y,W*.13)+step(abs(cp.y),.06)*step(0.,cp.x)*step(cp.x,W*.1); col=mix(col,mix(vec3(.75,.73,.66),vec3(.05),clamp(hd,0.,1.)),cd); gE+=cd*uNight*.3;} float pil=step(W*.5-.45,abs(q.x-W*.5)); col=mix(col,col*1.18,pil); col*=1.-.25*step(abs(fract(q.y/7.)-.5),.012); }
    else if(W>5.){float hh=Hh*.27,y=Hh*.52; float a=step(abs(lx),.62)*step(q.y,y+hh+sqrt(max(0.,.62*.62-lx*lx)))*step(y-hh,q.y); float b=step(abs(lx),.85)*step(q.y,y+hh+sqrt(max(0.,.85*.85-lx*lx)))*step(y-hh-.2,q.y); col=mix(col,vec3(.8,.76,.66),b); col=mix(col,vec3(.05,.055,.07),a); gl=a*.6;} }
  else if(st==6){win=false; if(W>2.4&&W<40.&&rw>.35){float k=max(1.,floor(W/2.9)),gx=(fract(q.x/W*k)-.5)*W/k; float d=step(abs(gx),min(1.2,W/k*.42))*step(q.y,2.1); vec3 dc=mix(vec3(.16,.09,.05),mix(vec3(.45),vec3(.09,.15,.11),step(.5,h11(floor(q.x/W*k)+sd*9.))),step(.3,rw)); col=mix(col,dc*(.8+.3*step(.5,fract(gx*5.))),d);gR=mix(gR,.6,d);} }
  else if(st==7){ww=c*.36;wh=.82;sy=1.75; col*=1.-.12*step(abs(ly),.12); if(fi<.5&&abs(ci-floor(n*.5))<.5&&W>9.){win=false;float dr=step(abs(lx),1.1)*step(ly,2.5);col=mix(col,vec3(.05,.06,.07),dr);gl=dr*.8;} }
  else if(st==8){ww=.45;wh=.35;sy=2.; col*=.85+.3*nz.g; if(mod(ci+floor(sd*7.),3.)<1.&&W>7.){win=false;float d=step(abs(lx),1.5)*step(q.y,3.);col=mix(col,vec3(.15,.09,.05)*(.8+.4*step(.5,fract(lx*3.))),d);} }
  else if(st==9){ww=.7;wh=fh*.45;sy=fh*.5;frame=lin(vC)*.35; }
  if(win){ float ax=min(px.x,.4),ay=min(px.y,.4); float o=smoothstep(ww+ax*.6,ww-ax*.6,abs(lx))*smoothstep(wh+ay*.6,wh-ay*.6,abs(ly-sy)); float fr=.075; float i=smoothstep(ww-fr+ax*.6,ww-fr-ax*.6,abs(lx))*smoothstep(wh-fr+ay*.6,wh-fr-ay*.6,abs(ly-sy)); float mull=smoothstep(.03+ax,.03,abs(lx))*step(.5,ww)+(st==2?smoothstep(.03+ay,.03,abs(ly-sy-.42)):0.); i*=1.-clamp(mull,0.,1.);
    float shade=1.-.5*smoothstep(.0,.35,ly-sy-wh+.35); vec3 inside=vec3(.035,.042,.05)+vec3(.22,.2,.17)*step(.45,r)*(st==4?0.:.6)*step(abs(abs(lx)-ww*.72),ww*.2); float blind=(st<=1&&r>.62)?step(sy+wh-(r-.55)*3.4*wh,ly):0.; inside=mix(inside,vec3(.62,.6,.55)*(.85+.15*step(.5,fract(ly*16.))),blind);
    col=mix(col,frame,o); col=mix(col,inside*shade,i); gl=max(gl,i*(1.-blind)); float sill=step(abs(lx),ww+.1)*step(abs(ly-(sy-wh-.05)),.05); col=mix(col,vec3(.6,.58,.54),sill*(1.-far)*(1.-o)); 
    float lit=step(.62,h21(vec2(ci*3.+sd*31.,fi*5.+W)))*uNight; gE+=i*lit*mix(vec3(1.,.62,.28),vec3(.95,.85,.65),r)*(.25+.6*(1.-blind*.6)); }
  if(st==4||(st==2&&(fg&1)==1&&fi<1.))gE+=gl*uNight*vec3(.9,.8,.6)*.8;
 } else if(st==20){ float s=vI.y; float rows=fract(q.y*2.6),cs=fract(q.x*3.4+floor(q.y*2.6)*.5); float sh=(.72+.42*rows)*(.88+.2*sin(cs*3.14)); col*=mix(sh,.98,far); col*=.78+.44*nz.r; float v=h21(floor(vec2(q.x*3.4+floor(q.y*2.6)*.5,q.y*2.6))); col*=mix(.86+.28*v,1.,far); col=mix(col,vec3(.1,.11,.06),smoothstep(.62,.85,nz.g)*.35); gR=.85; }
 else if(st==21){ col*=.8+.35*nz.r; col*=.95+.1*step(.02,abs(fract(q.x*.2)-.5)); gR=.95; }
 else if(st==23){ vec4 k=texture2D(uNoise,vB*.4); col*=.55+.9*k.b; gR=1.; }
 else { col*=.92+.16*nz.g; if(fg==0&&fl>.5)gR=.6; }
 diffuseColor.rgb=col;`,
 '#include <roughnessmap_fragment>':'float roughnessFactor=mix(gR,.08,gl);','#include <metalnessmap_fragment>':'float metalnessFactor=mix(gM,.0,gl);',
 '#include <emissivemap_fragment>':'totalEmissiveRadiance+=gE;','#include <aomap_fragment>':'reflectedLight.indirectSpecular*=1.+gl*3.5;'},
 'attribute vec2 uvb; attribute vec4 info; attribute vec2 dim; attribute vec4 bcol; varying vec2 vB; varying vec2 vD; varying vec3 vC; flat varying vec4 vI;','varying vec2 vB; varying vec2 vD; varying vec3 vC; flat varying vec4 vI;');}

// painted lines averaged over the pixel footprint, across and along the road separately, so they thin out with distance
const PAINT=`
float stripe(float d,float h,float w){return clamp((d+h)/w+.5,0.,1.)-clamp((d-h)/w+.5,0.,1.);}
float dashI(float x,float p,float n){return floor(x/p)*n+min(mod(x,p),n);}
float dash(float s,float p,float n,float w){return (dashI(s+w*.5,p,n)-dashI(s-w*.5,p,n))/w;}`;
export function flatMaterial(){const m=new THREE.MeshStandardMaterial({roughness:.95,metalness:0,envMapIntensity:.6}); m.name='flat';
 return patch(m,{'#include <uv_vertex>':'#include <uv_vertex>\nvB=uvb; vI=info; vD=dim;','#include <project_vertex>':'#include <project_vertex>\n gl_Position=projectionMatrix*vec4(mvPosition.xyz*(1.-(.0011+.0004*mod(info.w,16.))),1.); vW=(modelMatrix*vec4(position,1.)).xz;'},{
 '#include <map_fragment>':`
 int kd=int(vI.x+.5),mk=int(vI.z+.5); float hw=vI.y/20.,u=vB.x,s=vB.y; vec2 w=vW; float px=max(length(fwidth(w)),.002); float nr=1.-smoothstep(.02,.2,px);
 vec4 a=texture2D(uNoise,w*.013),b=texture2D(uNoise,w*.11),c=texture2D(uNoise,w*1.3); vec3 col=vec3(.1); float gR=.93;
 if(kd==12||kd==17||kd==1||kd==10){ float v=.088+.05*a.r+.022*(b.g-.5); if(kd==17)v*=1.25; if(kd==1)v*=1.12;
   if(kd==12&&hw<12.){float lane=abs(abs(u)-hw*.5); v*=1.+.1*smoothstep(.2,.9,abs(lane-.75)); v*=1.-.12*smoothstep(.75,1.,abs(u)/hw); float pt=step(.86,h21(floor(vec2(u*.4+7.,s*.13+a.g*2.)))); v*=1.-.2*pt; float cr=abs(texture2D(uNoise,vec2(u*.19,s*.13)).g-.5); v*=1.-.2*nr*smoothstep(.02,.0,cr)*smoothstep(.5,.62,a.b);}
   v*=1.+(c.a-.5)*.45*nr+(c.b-.5)*.35*nr; col=vec3(v,v*.985,v*.96); 
   if(kd==10){col=vec3(.23,.222,.205)*(.75+.5*b.r)*(1.+(c.b-.5)*.3*nr); float cu=abs(u)-hw; col=mix(col,vec3(.36,.35,.33),step(cu,.16)); col*=1.-.55*(1.-smoothstep(.0,.03+max(fwidth(u),.002),cu)); col*=1.-.25*nr*(1.-smoothstep(0.,.02+px,abs(fract(s*.5)-.5)*2.-.0)); }
   if(kd==1){} 
   if(kd==12&&hw<12.){ float wear=.72+.28*step(.28,b.b); vec3 wc=vec3(.62,.62,.6)*wear; float m=0.; float du=max(fwidth(u),.002),ds=max(fwidth(s),.002); bool open=vD.x>0.&&vD.y>0.;
     int ln=int(vI.w+.5)/16,nf=ln-(ln/4)*4,nb=ln/4; if(open&&ln>0){ float e=hw-.2,lw=2.*e/float(nf+nb); for(int i=1;i<6;i++){ if(i>=nf+nb)break; float x=-e+lw*float(i); if(i==nb)m=max(m,max(stripe(u-x-.13,.06,du),stripe(u-x+.13,.06,du))); else m=max(m,stripe(u-x,.06,du)*dash(s,(mk&64)==64?6.:12.,(mk&64)==64?2.:4.,ds)); } if((mk&4)==4)m=max(m,stripe(abs(u)-(hw-.2),.07,du)); }
     else if(open){ if((mk&1)==1){float per=(mk&64)==64?6.:12.,on=(mk&64)==64?3.:4.; m=max(m,stripe(u,.07,du)*dash(s,per,on,ds)); } if((mk&4)==4){m=max(m,stripe(abs(u)-(hw-.32),.07,du));} if((mk&8)==8&&hw>3.){m=max(m,stripe(u,.07,du)*dash(s,9.,3.,ds));} 
     }
     col=mix(col,wc,m*wear); gR=mix(gR,.6,m*.5); }
 } else if(kd==0||kd==14){ vec2 g=w*vec2(1.67,3.33); g.x+=.5*mod(floor(g.y),2.); vec2 f=abs(fract(g)-.5); float jn=step(.46,max(f.x,f.y)); float r=h21(floor(g)); vec3 t=mix(vec3(.3,.27,.235),vec3(.25,.235,.22),r); if(kd==0)t=mix(t,vec3(.3,.2,.155),step(.93,fract(w.x*.125))+step(.93,fract(w.y*.125))); col=t*(.85+.3*b.r)*mix(1.,1.-.4*jn,nr); gR=.8;
 } else if(kd==18){ col=vec3(.62,.62,.6)*(.74+.26*step(.3,b.b))*(1.+(c.a-.5)*.35*nr); gR=.6;
 } else if(kd==2){ col=vec3(.065,.15,.03)*(.8+.4*b.r)*(.9+.2*step(.5,fract(w.x*.1)))*(1.+(c.b-.5)*.6*nr);
 } else if(kd==3){ col=vec3(.32,.09,.05)*(.85+.3*b.r);
 } else if(kd==4){ col=vec3(.42,.34,.22)*(.8+.4*b.r);
 } else if(kd==11||kd==13){ vec3 gv=mix(vec3(.27,.235,.18),vec3(.2,.155,.1),a.r)*(.7+.6*b.r)*(1.+(c.b-.5)*.8*nr); float gs=kd==13?smoothstep(.45,.2,abs(u)+b.g*.25-.12)+smoothstep(hw-.55,hw,abs(u)+b.g*.4):smoothstep(hw-.2,hw,abs(u)+b.g*.3-.1); col=mix(gv,vec3(.085,.115,.035)*(.7+.6*c.b),clamp(gs,0.,1.));
 } else if(kd==15){ col=vec3(.19,.17,.15)*(.6+.8*c.b); float sl=step(abs(fract(s/.62)-.5),.2)*step(abs(u),1.25); col=mix(col,vec3(.23,.21,.19),sl*max(nr,.3)); float rl=stripe(abs(u)-.75,.05,max(fwidth(u),.002)); col=mix(col,vec3(.3,.27,.25),rl); gR=mix(gR,.35,rl); }
 vec3 lamp=vec3(0.); if(uNight>.01&&(kd==12||kd==10||kd==17||kd==14)&&((mk&64)==64||(kd==10&&vI.y>0.))){float ls=mod(s+18.,36.)-18.,lu=u-(hw+1.); lamp=col*vec3(1.,.72,.42)*uNight*(1.9*exp(-(ls*ls+lu*lu)/70.)+.16);} 
 diffuseColor.rgb=col;`,
 '#include <roughnessmap_fragment>':'float roughnessFactor=gR;','#include <emissivemap_fragment>':'totalEmissiveRadiance+=lamp;'},
 'attribute vec2 uvb; attribute vec4 info; attribute vec2 dim; varying vec2 vB; varying vec2 vD; varying vec2 vW; flat varying vec4 vI;','varying vec2 vB; varying vec2 vD; varying vec2 vW; flat varying vec4 vI;'+PAINT);}

export function waterMaterial(){const m=new THREE.MeshStandardMaterial({color:0x1c2f2c,roughness:.08,metalness:.1,envMapIntensity:1.3}); m.name='water';
 return patch(m,{'#include <project_vertex>':'#include <project_vertex>\n gl_Position=projectionMatrix*vec4(mvPosition.xyz*(1.-.0012),1.); vW=(modelMatrix*vec4(position,1.)).xz; vK=info.x;'},{
 '#include <map_fragment>':'if(vK>5.5)diffuseColor.rgb=vec3(.05,.3,.38);','#include <normal_fragment_maps>':`vec4 n1=texture2D(uNoise,vW*.045+uTime*vec2(.012,.008)),n2=texture2D(uNoise,vW*.13-uTime*vec2(.015,.02)); vec2 dn=(n1.rg-.5)*.16+(n2.gb-.5)*.12; float dd=1.-smoothstep(60.,700.,vViewPosition.z); normal=normalize(normal+(viewMatrix*vec4(dn.x,0.,dn.y,0.)).xyz*(.25+.75*dd));`},
 'attribute vec4 info; varying vec2 vW; varying float vK;','varying vec2 vW; varying float vK;');}

export function terrainMaterial(){const m=new THREE.MeshLambertMaterial(); m.name='terrain';
 return patch(m,{'#include <beginnormal_vertex>':`ivec2 g=clamp(ivec2(ipos.xy+position.xz*ipos.z),ivec2(0),ivec2(${GN-1})); float H0=hg(g); int sp=int(max(1.,ipos.z*.5)); vec3 objectNormal=normalize(vec3(hg(g-ivec2(sp,0))-hg(g+ivec2(sp,0)),2.*float(sp)*${CELL},hg(g-ivec2(0,sp))-hg(g+ivec2(0,sp))));`,
  '#include <begin_vertex>':`vec2 wp=vec2(g)*${CELL}-${HALF}.; vMap=wp; vec3 transformed=vec3(wp.x-org.x,H0-position.y*(4.+ipos.z*9.),wp.y-org.y);`},{
 '#include <map_fragment>':`
 vec2 mu=(vMap+${HALF}.)/${HALF*2}.; float dz=length(vViewPosition); float px=max(length(fwidth(vMap)),.002),nr=1.-smoothstep(.04,.35,px),mr=1.-smoothstep(.4,3.,px);
 vec4 a=texture2D(uNoise,vMap*.0021),b=texture2D(uNoise,vMap*.021),c=texture2D(uNoise,vMap*.19),d=texture2D(uNoise,vMap*1.9);
 vec3 sat=texture2D(uSat,mu).rgb; {float L=dot(sat,vec3(.3,.6,.1)),g=L*1.15/(1.+3.4*L*L*L+1.6*L);sat=mix(vec3(L),sat,1.12)*g/max(L,.004);sat*=vec3(1.,.985,.88);} ivec2 kp=clamp(ivec2((vMap+(b.rg-.5)*9.+(c.rg-.5)*3.+${HALF}.)/${CS}),ivec2(0),ivec2(${CN-1})); int k=int(texelFetch(uCls,ivec2(kp.x>>1,kp.y),0).r*255.+.5)>>((kp.x&1)<<2)&15;
 vec3 gr=mix(vec3(.075,.125,.026),vec3(.13,.155,.045),b.r*.7+a.r*.5-.1); vec3 col=sat; float keep=.55; float nearK=1.-smoothstep(250.,1800.,dz);
 if(k==0){col=gr*1.05;keep=.6;} else if(k==1){float ang=floor(a.b*6.)*.52; vec2 rd=vec2(cos(ang),sin(ang)); float rows=.5+.5*sin(dot(vMap,rd)*4.2); col=sat*mix(1.,.82+.36*rows,nr); keep=1.; col*=.9+.2*c.g;} 
 else if(k==2){col=mix(vec3(.05,.065,.02),vec3(.095,.07,.035),c.r);keep=.25;} else if(k==3){col=gr*mix(1.,.9,b.g);keep=.12;} else if(k==5){col=mix(vec3(.17,.16,.135),gr,smoothstep(.42,.6,b.r));keep=.3;}
 else if(k==6){col=vec3(.03,.05,.045);keep=.2;} else if(k==7){float rows=smoothstep(.25,.5,abs(fract(vMap.x*.45+vMap.y*.12)-.5)); col=mix(vec3(.16,.125,.08),vec3(.06,.12,.025),mix(.5,rows,nr));keep=.45;} else if(k==8){col=vec3(.27,.22,.15);keep=.6;} else if(k==9){col=vec3(.075,.145,.03);keep=.2;} else if(k==10){col=gr*.8;keep=.6;} else if(k==11){col=mix(gr,vec3(.25,.24,.22),.3);keep=.3;}
 float lum=dot(sat,vec3(.3,.6,.1)); float fk=k==3||k==9||k==11?.3:k==2?.8:.95; col=mix(mix(col,sat,fk),mix(col,sat,keep),nearK); col*=1.+((c.g-.5)*.35+(c.b-.5)*.3)*mr+((d.b-.5)*.9+(d.a-.5)*.35)*nr; diffuseColor.rgb=max(col,0.);`},
 `attribute vec3 ipos; uniform highp sampler2D uHgt; uniform vec2 org; varying vec2 vMap; float hg(ivec2 p){return texelFetch(uHgt,clamp(p,ivec2(0),ivec2(${GN-1})),0).r;}`,'varying vec2 vMap; uniform sampler2D uSat; uniform sampler2D uCls;',m.userData.org={org:{value:new THREE.Vector2()}});}

// ---- vegetation: painted once on canvases
function leafCanvas(kind){const N=256,c=new OffscreenCanvas(N,N),g=c.getContext('2d'); g.clearRect(0,0,N,N); const r=(s=>()=>hash(s++,kind,77))(1);
  for(let i=0;i<(kind===1?420:360);i++){const a=r()*6.283,d=Math.sqrt(r())*N*.46,x=N/2+Math.cos(a)*d,y=N/2+Math.sin(a)*d*(kind===1?.55:.95),l=.55+.6*r()*(1-y/N*.5); g.save();g.translate(x,y);g.rotate(r()*6.28); g.fillStyle=kind===1?`rgb(${30*l+8},${58*l+10},${30*l+6})`:`rgb(${74*l+8},${104*l+12},${36*l+6})`; g.beginPath(); kind===1?g.ellipse(0,0,13,2.6,0,0,7):g.ellipse(0,0,9+r()*5,5+r()*3,0,0,7); g.fill(); g.restore();}
  return c;}
function treeCanvas(kind){const N=256,c=new OffscreenCanvas(N,N),g=c.getContext('2d'),r=(s=>()=>hash(s++,kind,99))(1); 
  if(kind!==2){g.fillStyle='#4a3a2a';g.fillRect(N/2-5,N*.6,10,N*.4);}
  const n=kind===1?900:1100; for(let i=0;i<n;i++){let x,y; if(kind===1){const t=Math.pow(r(),.7);y=N*.03+t*N*.88;const w=(t*.33+.02)*N*(.75+.25*Math.sin(t*34));x=N/2+(r()*2-1)*w;}else if(kind===2){const a=r()*6.283,d=Math.sqrt(r());x=N/2+Math.cos(a)*d*N*.44;y=N*.6+Math.sin(a)*d*N*.38;}else{const q=r()*5|0,cx=[.5,.32,.68,.42,.6][q],cy=[.25,.42,.42,.55,.52][q],a=r()*6.283,d=Math.sqrt(r())*.23;x=(cx+Math.cos(a)*d)*N;y=(cy+Math.sin(a)*d)*N;}
    const l=(.5+.55*r())*(1.15-y/N*.65+(x/N-.5)*-.25); g.save();g.translate(x,y);g.rotate(r()*6.28);g.fillStyle=kind===1?`rgb(${32*l+6},${60*l+8},${32*l+5})`:`rgb(${74*l+6},${104*l+9},${36*l+5})`;g.beginPath();g.ellipse(0,0,kind===1?9:8,kind===1?3:5,0,0,7);g.fill();g.restore();}
  return c;}
const ctex=c=>{const g=c.getContext('2d'),N=c.width,im=g.getImageData(0,0,N,c.height),d=im.data; let R=0,G=0,B=0,n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>200){R+=d[i];G+=d[i+1];B+=d[i+2];n++;} for(let i=0;i<d.length;i+=4)if(d[i+3]<20){d[i]=R/n;d[i+1]=G/n;d[i+2]=B/n;}
  const t=new THREE.DataTexture(new Uint8Array(d.buffer),N,c.height); t.flipY=false; t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=4;t.needsUpdate=true;return t;};
const TV={'#include <begin_vertex>':`float ca=cos(it.y*6.283),sa=sin(it.y*6.283); vec3 transformed=position*ip.w*vec3(1.,.85+.3*it.y,1.); transformed.xz=mat2(ca,sa,-sa,ca)*transformed.xz; float sway=sin(uTime*1.3+ip.x*.3+ip.z*.2)*.012*position.y; transformed.x+=sway; vec3 cw=(modelMatrix*vec4(ip.xyz,1.)).xyz-cameraPosition; float cd=length(cw.xz); float vis=step(it.z,cd)*(1.-smoothstep(it.w*.88,it.w,cd)); transformed*=vis; transformed+=ip.xyz; vT=it.x;`};
export function treeMaterials(kind){
  const mk=(tex,name)=>{const m=new THREE.MeshLambertMaterial({map:ctex(tex),alphaTest:.42,side:THREE.DoubleSide}); m.name=name; patch(m,TV,{'#include <map_fragment>':'#include <map_fragment>\n diffuseColor.rgb*=mix(vec3(1.05,1.12,1.1),vec3(1.75,1.5,1.45),vT); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),.14)+.004;','#include <normal_fragment_begin>':'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'},'attribute vec4 ip; attribute vec4 it; varying float vT; uniform float uTime;','varying float vT;');
    const dm=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:m.map,alphaTest:.42,side:THREE.DoubleSide}); dm.name=name+'d'; dm.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 ip; attribute vec4 it; varying float vT; uniform float uTime;').replace('#include <begin_vertex>',TV['#include <begin_vertex>'].replace(/vec3 cw=.*?transformed\*=vis;/s,''));};dm.customProgramCacheKey=()=>dm.name;
    m.userData.depth=dm; return m;};
  return{near:mk(leafCanvas(kind),'tn'+kind),far:mk(treeCanvas(kind),'tf'+kind)};}
export function treeGeometry(kind){ // trunk + leaf cards; normals point away from the crown centre
  const p=[],n=[],u=[],ix=[]; let k=0; const Ht=kind===2?2:kind===1?15:12, cy=kind===2?.9:kind===1?7:7.6;
  const quad=(c,ax,ay,uv)=>{for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const q=[0,1,2].map(i=>c[i]+ax[i]*a+ay[i]*b);p.push(...q);const d=[q[0],(q[1]-cy)*.8+1.2,q[2]],l=Math.hypot(...d)||1;n.push(d[0]/l,d[1]/l,d[2]/l);u.push(uv?.5+a*.01:(a+1)/2,uv?.5+b*.01:1-(b+1)/2);}ix.push(k,k+1,k+2,k,k+2,k+3);k+=4;};
  if(kind!==2)for(let i=0;i<3;i++){const a=i*2.094;quad([0,Ht*.24,0],[Math.cos(a)*.17,0,Math.sin(a)*.17],[0,Ht*.26,0],1);}
  const r=(s=>()=>hash(s++,kind,5))(1),N=kind===1?22:kind===2?7:20; for(let i=0;i<N;i++){let c,s; if(kind===1){const t=(i+.5)/N,a=i*2.4,R=(1-t)*2.3;c=[Math.cos(a)*R*.55,2+t*12.3,Math.sin(a)*R*.55];s=.9+(1-t)*2.1;}else{const y=1-2*(i+.5)/N,a=i*2.399,q=Math.sqrt(1-y*y),R=kind===2?.55:2.7;c=[Math.cos(a)*q*R,cy+y*R*(kind===2?.8:1.15),Math.sin(a)*q*R];s=kind===2?.75:1.9+r()*.5;}
    const a=r()*6.283,t=(kind===1?.5:1)*(r()-.5)*1.6; quad(c,[Math.cos(a)*s,0,Math.sin(a)*s],[-Math.sin(a)*Math.sin(t)*s,Math.cos(t)*s*(kind===1?.7:1),Math.cos(a)*Math.sin(t)*s]);}
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));g.setIndex(ix);
  const f=new THREE.InstancedBufferGeometry();{const p=[],n=[],u=[],ix=[];const w=kind===2?1.25:kind===1?3.6:4.9,H=kind===2?2.1:kind===1?15:12.2;for(let i=0;i<2;i++){const a=i*Math.PI/2,x=Math.cos(a)*w,z=Math.sin(a)*w;p.push(-x,-.2,-z,x,-.2,z,x,H,z,-x,H,-z);for(const[s,y]of[[-1,.35],[1,.35],[1,.9],[-1,.9]]){const l=Math.hypot(s*.6,y);n.push(Math.cos(a)*s*.6/l,y/l,Math.sin(a)*s*.6/l);}u.push(0,1,1,1,1,0,0,0);const k=i*4;ix.push(k,k+1,k+2,k,k+2,k+3);}f.setAttribute('position',new THREE.Float32BufferAttribute(p,3));f.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));f.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));f.setIndex(ix);}
  return{near:g,far:f};}

export function skyMaterial(){return new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{...U,sun:{value:new THREE.Vector3(0,1,0)},top:{value:new THREE.Color()},hor:{value:new THREE.Color()},sunC:{value:new THREE.Color()},cloud:{value:.5}},
 vertexShader:'varying vec3 d; void main(){d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww;}',
 fragmentShader:`varying vec3 d; uniform vec3 sun,top,hor,sunC; uniform float cloud; ${NOISE}
 void main(){vec3 n=normalize(d); float y=max(n.y,0.); vec3 c=mix(hor,top,pow(y,.48)); float s=max(dot(n,sun),0.); c+=sunC*(pow(s,900.)*18.+pow(s,60.)*.35+pow(s,6.)*.12);
 if(n.y>.015){vec2 p=n.xz/(n.y+.12)*.09; float f=texture2D(uNoise,p+uTime*.00035).r*.62+texture2D(uNoise,p*2.7+uTime*.0006).g*.3+texture2D(uNoise,p*7.).b*.12; float k=smoothstep(.56,.8,f)*smoothstep(.015,.2,n.y)*cloud; float lt=smoothstep(.5,.85,texture2D(uNoise,p+sun.xz*.03).r); vec3 cc=mix(hor*1.15+sunC*.35,hor*.75,lt*.6); c=mix(c,cc,k);}
 if(uNight>.5&&n.y>0.){vec2 g=floor(vec2(atan(n.z,n.x)*160.,n.y*170.)); float t=step(.9965,h21(g)); c+=t*vec3(.5)*h21(g+3.);}
 gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>

 #include <colorspace_fragment>
 }`});}

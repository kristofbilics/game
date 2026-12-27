import {clamp,lerp,angDiff} from './util.js';
import {halfLen,wheelPos} from './cars.js';import {hitCars,guard} from './contact.js';
const g=9.81;
export class Vehicle{
  constructor(world,spec){this.w=world;this.c=[];this.set(spec);this.reset(0,0,0);}
  set(sp){this.sp=sp;this.hl=halfLen(sp);this.hw=sp.W/2;this.kg=sp.kg;const wp=wheelPos(sp);const wf=this.wf=sp.wf||(sp.id==='p911'?.42:sp.formula?.46:sp.bus?.4:sp.drive==='f'?.59:sp.drive==='a'?(sp.cls==='Super'?.45:.56):.51);this.a=sp.wb*(1-wf);this.b=sp.wb*wf;this.esc=sp.formula?.7:sp.cls==='Classic'?.55:sp.cls==='Road'||sp.cls==='Utility'?1:.8;this.B=sp.formula?20:sp.cls==='Super'?18:sp.cls==='Sport'?17:sp.cls==='Classic'?12.5:sp.cls==='Utility'?12.5:15;this.wp=wp;this.drag=sp.kw*1000*.82/Math.pow(sp.top/3.6,3);this.gears=sp.elec?1:sp.formula?8:sp.kw<60?4:sp.kw>250?7:5;}
  reset(x,z,yaw){this.free=null;this.x=x;this.z=z;this.yaw=yaw;this.vx=this.vz=this.w_=this.vy=0;this.steer=0;this.rpm=.2;this.gear=1;this.y=this.w.h(x,z)+.5;this.y=this.w.ground(x,z,this.w.h(x,z)+9);this.pitch=this.roll=0;this.dp=this.dr=this.vdp=this.vdr=0;this.slip=0;this.spin=0;this.hit=0;this.air=0;this.gp=this.y;this.surf=1;this.ax=0;this.thr=0;this.brake=false;this.sl=0;}
  get speed(){return Math.hypot(this.vx,this.vz);} get fwd(){return this.vx*Math.sin(this.yaw)+this.vz*Math.cos(this.yaw);}
  surface(){const G=this.w.G,r=this.w.nearestRoad(this.x,this.z,14);this.road=r;const on=r&&r.d<G.wid[r.e]/20+.6;const c=on?G.cls[r.e]:0;if(on)return G.flags[r.e]&12||c<=7?1:.72;if(this.w.fill)for(const F of this.w.fill){if(Math.abs(F[0][0]-this.x)>60||Math.abs(F[0][1]-this.z)>60)continue;let i=false;for(let a=0,b=F.length-1;a<F.length;b=a++)if((F[a][1]>this.z)!==(F[b][1]>this.z)&&this.x<(F[b][0]-F[a][0])*(this.z-F[a][1])/(F[b][1]-F[a][1])+F[a][0])i=!i;if(i)return 1;}const k=this.w.inWater&&this.w.inWater(this.x,this.z)?6:this.w.cls(this.x,this.z);return k===5||k===8?.8:k===6?.35:this.w.C&&k===3?.74:.56;}
  step(dt,ctl,others){const sp=this.sp,s=Math.sin(this.yaw),c=Math.cos(this.yaw);let vf=this.vx*s+this.vz*c,vl=this.vx*c-this.vz*s;const av=Math.abs(vf);
    this.st=(this.st||0)-dt;if(this.st<=0){this.surf=this.surface();this.st=.07;}
    const off=this.surf<.8?lerp(this.surf,1,sp.rough?.35:0):this.surf,N=sp.kg*g+(sp.df||0)*sp.kg*vf*vf,mu=1.05*sp.grip*off;
    // full lock never asks for more than the front tyres can use: turning circle plus the best slip angle
    const pkA=1.35/this.B*(off<.9?1.6:1),maxS=Math.min(sp.formula?.36:.56,Math.atan(sp.wb*mu*g/Math.max(1,av*av))+pkA),tg=ctl.steer*maxS,rs=maxS*(ctl.analog?14:Math.sign(tg)!==Math.sign(this.steer)?11:6.5);this.steer=clamp(this.steer,-maxS,maxS);this.steer+=clamp(tg-this.steer,-dt*rs,dt*rs);
    // drivetrain
    const vtop=sp.top/3.6,gt=i=>vtop*Math.pow(i/this.gears,.82);let up=gt(this.gear);if(vf>up*.985&&this.gear<this.gears)this.gear++;else if(this.gear>1&&vf<gt(this.gear-1)*.72)this.gear--;up=gt(this.gear);const r=clamp(av/up,0,1.02);this.rpm+=((ctl.throttle>0&&av<4?.55:Math.max(.13,.12+r*.88))-this.rpm)*Math.min(1,dt*9);
    let thr=ctl.throttle,brk=ctl.brake,fx=0;const rev=vf<1.2&&brk>0&&thr<=0;
    if(rev){fx=-Math.min(sp.kw*1000*.35/Math.max(2,av),sp.kg*3)*(vf>-9?1:0)*brk;brk=0;}else fx=thr*Math.min(sp.kw*1000*.88*lerp(sp.pull||1,1,clamp(av/vtop,0,1)**2)*(.62+.38*Math.min(1,this.rpm*1.25))/Math.max(3,av),sp.nm*13/sp.r*.9);
    if(vf<-.5&&thr>0){fx+=sp.kg*5*thr;}
    // tyres: cornering is served first, driving and braking get what is left on each axle (ABS / traction control)
    const F=2.2,wt=clamp(this.ax/g*.18,-.2,.2),lt=wt*.4,Nf=N*(this.wf-lt),Nr=N*(1-this.wf+lt),Lf=N*(this.wf-wt),Lr=N-Lf,tire=(a,B)=>Math.sin(1.42*Math.atan(B*a));
    const af=Math.atan2(vl+this.a*this.w_,Math.max(F,av))-this.steer*Math.sign(vf>=-.5?1:-1),ar=Math.atan2(vl-this.b*this.w_,Math.max(F,av)),hand=ctl.hand&&av>3;
    const cf=tire(af,this.B),cr=tire(ar,this.B*1.12),dF=sp.drive==='r'?0:sp.drive==='a'?.5:1,dR=1-dF,room=q=>Math.sqrt(Math.max(.12,1-q*q*.9));
    const lim=mu*((dF?Lf*room(cf):0)+(dR?Lr*room(cr):0)*(dF?.95:sp.cls==='Sport'?.88:.76));let spin=0;if(Math.abs(fx)>lim){spin=clamp((Math.abs(fx)-lim)/lim,0,1);fx=Math.sign(fx)*lim*(1-.08*spin);}
    const load=q=>clamp(Math.abs(fx)*q/(mu*N*.55),0,1),bf=brk*mu*.97*(Lf*room(cf)+Lr*room(cr)),hb=ctl.hand?mu*Nr*.62:0;const dec=(bf+hb)*(av>.3?Math.sign(vf):vf*3);const roll=sp.kg*g*(this.surf===.35?.2:off<.9?.055:.012)*(av>.2?Math.sign(vf):vf*4)+this.drag*vf*av+(thr<.05?sp.kg*.35*clamp(vf/4,-1,1):0);
    let Fyf=-mu*Nf*cf*(1-.1*brk-.12*load(dF)),Fyr=-mu*1.07*Nr*cr*(1-.05*brk-.1*load(dR))*(hand?.4:1);
    const I=sp.kg*(sp.wb*sp.wb*.235+.35);let ax=(fx-dec-roll-Fyf*Math.sin(this.steer)*clamp((av-1.5)/5,0,1))/sp.kg,ay=(Fyf*Math.cos(this.steer)+Fyr)/sp.kg,wd=(this.a*Fyf*Math.cos(this.steer)-this.b*Fyr)/I;
    // stability aid: holds the tail near its best slip angle and the yaw rate near what the road allows
    if(!hand&&vf>4){const e=this.esc,pk=1.15/this.B*(2-e),x=ar-clamp(ar,-pk,pk),wm=mu*g/av*1.04,y=this.w_-clamp(this.w_,-wm,wm);wd+=clamp(x*av/this.b*9,-3.6,3.6)*e-clamp(y*7,-5,5)*e;}
    if(this.air>.05){ax=ay=wd=0;}
    const gx=(this.w.h(this.x+2,this.z)-this.w.h(this.x-2,this.z))/4,gz=(this.w.h(this.x,this.z+2)-this.w.h(this.x,this.z-2))/4;const lifted=this.y>this.w.h(this.x,this.z)+.4;const sl=lifted?this.sl||0:gx*s+gz*c;if(av>.4||thr>0)ax-=g*sl*.95;
    this.ax+=(ax-this.ax)*Math.min(1,dt*8);const vf0=vf;vf+=(ax+vl*this.w_)*dt;vl+=(ay-vf0*this.w_)*dt;this.w_+=wd*dt;this.w_*=1-dt*(hand?.6:.35);
    if(brk>0&&Math.abs(vf)<.25&&!rev)vf=0;const lo=clamp(1-(av-1)/3.5,0,1);if(lo>0&&this.air<.05){const wk=vf*Math.tan(this.steer)/sp.wb;this.w_=lerp(this.w_,wk,lo*Math.min(1,dt*14));vl*=1-lo*Math.min(1,dt*12);}
    this.yaw+=this.w_*dt;const s2=Math.sin(this.yaw),c2=Math.cos(this.yaw);this.vx=vf*s2+vl*c2;this.vz=vf*c2-vl*s2;this.x+=this.vx*dt;this.z+=this.vz*dt;
    this.slip=this.air>.05?0:clamp(Math.max(Math.abs(ar)*2.4-.25,(Math.abs(af)-1.25/this.B)*3,spin*.8*(av<18?1:.3),brk>.9&&av>6?.25:0,ctl.hand&&av>4?.7:0),0,1)*clamp(av/2,0,1);this.spin+=vf/sp.r*dt;this.brake=brk>.05||ctl.hand;this.thr=thr;
    this.collide(others);this.vert(dt,ay);
    const R=Math.hypot(this.x,this.z);if(R>30200){const k=30200/R;this.x*=k;this.z*=k;const n=(this.vx*this.x+this.vz*this.z)/(30200*30200);if(n>0){this.vx-=n*this.x*1.2;this.vz-=n*this.z*1.2;}this.edge=1;}else this.edge=0;}
  vert(dt,ay){const s=Math.sin(this.yaw),c=Math.cos(this.yaw),w=this.wp,wet=this.surf===.35?.3:0,G=(f,l)=>this.w.ground(this.x+s*f+c*l,this.z+c*f-s*l,this.y)-wet;const h=[G(w.zf,w.x),G(w.zf,-w.x),G(w.zr,w.x),G(w.zr,-w.x)],av=(h[0]+h[1]+h[2]+h[3])/4;this.sl=((h[0]+h[1])-(h[2]+h[3]))/2/this.sp.wb;
    if(this.y>av+.04){this.vy-=g*dt;this.y+=this.vy*dt;this.air+=dt;if(this.y<av){if(this.vy<-3){this.vdp+=this.vy*.02;this.land=-this.vy;}this.y=av;this.vy=0;this.air=0;}else if(this.y-av<.12&&this.vy<=0){this.y=lerp(this.y,av,Math.min(1,dt*10));this.air=0;}}else{const v=(av-this.y)/dt;this.y=lerp(this.y,av,Math.min(1,dt*22));this.vy=lerp(this.vy,clamp(v*Math.min(1,dt*22),-9,9),Math.min(1,dt*20));this.air=0;}
    if(this.air<.05){const p=Math.atan2((h[2]+h[3])-(h[0]+h[1]),2*this.sp.wb),r=Math.atan2((h[0]+h[2])-(h[1]+h[3]),4*w.x);this.pitch+=(p-this.pitch)*Math.min(1,dt*12);this.roll+=(r-this.roll)*Math.min(1,dt*12);}
    const st=this.sp.formula?.2:this.sp.bus||this.sp.van?.95:this.sp.cls==='Classic'?1.05:this.sp.cls==='Road'?.62:.42,tp=clamp(-this.ax*.0052,-.05,.05)*st,tr=clamp(ay*.0062,-.09,.09)*st;this.vdp+=((tp-this.dp)*120-this.vdp*17)*dt;this.dp+=this.vdp*dt;this.vdr+=((tr-this.dr)*120-this.vdr*17)*dt;this.dr+=this.vdr*dt;}
  circles(){const n=Math.max(3,Math.ceil(this.hl*2/(this.sp.W*.8))),r=this.sp.W*.5,o=[];for(let i=0;i<n;i++)o.push(lerp(-this.hl+r,this.hl-r,i/(n-1)));return[o,r];}
  bump(nx,nz,d,lev,k=1.25,mass=1){this.x+=nx*d;this.z+=nz*d;const v=this.vx*nx+this.vz*nz;if(v<0){const j=-v*k*mass;this.vx+=nx*j;this.vz+=nz*j;const s=Math.sin(this.yaw),c=Math.cos(this.yaw);const cr=(s*nz-c*nx)*-1;this.w_+=clamp(cr*lev*j*.18,-2.2,2.2);this.vx*=.985;this.vz*=.985;if(-v>1.2)this.hit=Math.max(this.hit,-v);}}
  walls(){const s=Math.sin(this.yaw),c=Math.cos(this.yaw),[L,r]=this.circles();this.w.colliders(this.x,this.z,this.c);
    for(const f of L){const px=this.x+s*f,pz=this.z+c*f;for(const o of this.c){if(o.r!==undefined){if(o.dead)continue;const dx=px-o.x,dz=pz-o.z,d=Math.hypot(dx,dz)||.01;if(d<r+o.r){if(o.soft&&this.speed>6){this.vx*=.94;this.vz*=.94;o.dead=1;this.hit=3;continue;}this.bump(dx/d,dz/d,r+o.r-d,f);}}
      else{if(o.y!==undefined){if(Math.abs(this.y-o.y)>2)continue;}else if(this.y>this.w.h(this.x,this.z)+3)continue;const ex=o.x1-o.x0,ez=o.z1-o.z0,l=ex*ex+ez*ez||1e-6,t=clamp(((px-o.x0)*ex+(pz-o.z0)*ez)/l,0,1),dx=px-o.x0-ex*t,dz=pz-o.z0-ez*t,d=Math.hypot(dx,dz)||.01;if(d<r)this.bump(dx/d,dz/d,Math.min(.4,r-d),f);}}
    }}
  collide(others){this.walls();if(others)for(const n of others)hitCars(this,n,true);guard(this,this.w);}
  push(x,z){this.x+=x;this.z+=z;}
  hitBy(x,z,w){this.vx+=x;this.vz+=z;this.w_+=w;const h=Math.hypot(x,z);if(h>.6)this.hit=Math.max(this.hit,h*1.4);}
}

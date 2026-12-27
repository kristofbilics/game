import {clamp,lerp,angDiff} from './util.js';
import {halfLen,wheelPos,cornerG} from './cars.js';import {hitCars,guard} from './contact.js';
const g=9.81;
// steering by class: key-to-lock speed (1/s), yaw response (1/s), tyre stiffness
const ST={Formula:[12,30,32],Super:[11,26,30],Sport:[9.5,21,28],Road:[8.5,17,26],Classic:[6,11,19],Utility:[5.5,9.5,18]};
// How a car lies on the road at (x,z): [height, slope ahead, roll], roll > 0 when the left side is higher. ref: about where the car is, to tell a bridge from the road below.
// A wheel over the edge of a bridge, or on a second deck beside this one, follows the plane of the road the car is on.
const D4=[0,0,0,0],O4=[0,0,0,0],RS=[0,0,0];
export function rest(w,x,z,yaw,p,ref){const s=Math.sin(yaw),c=Math.cos(yaw),deck=w.tiles,h0=w.h(x,z),g=deck?w.ground(x,z,ref):h0,up=g>h0+.1;let bad=0;
  for(let i=0;i<4;i++){const l=i&1?-p.x:p.x,f=i<2?p.zf:p.zr,X=x+s*f+c*l,Z=z+c*f-s*l,h=w.h(X,Z),y=deck?w.ground(X,Z,ref):h;D4[i]=y-g;O4[i]=(up||y>h+.1)&&Math.abs(y-g)>.3*Math.hypot(l,f)?1:0;bad+=O4[i];}
  if(bad)for(let i=0;i<4;i++)if(O4[i])D4[i]=O4[3-i]?0:-D4[3-i];
  const[a,b,d,e]=D4;RS[1]=(a+b-d-e)/2/(p.zf-p.zr);RS[0]=g+(a+b+d+e)/4-RS[1]*(p.zf+p.zr)/2;RS[2]=Math.atan2(a+d-b-e,4*p.x);return RS;}
// railings in races: friction, seconds of scraping counted per touch (and per m/s of the knock), drag while scraping (m/s2),
// share of the drive lost afterwards, and for how much longer per m/s of the knock. Tuned with tools/railbend.mjs so that braking for a bend always beats leaning on the railing.
const RAIL={mu:.4,t:.2,h:.12,d:12,p:.85,q:.2};
export class Vehicle{
  constructor(world,spec){this.w=world;this.c=[];this.set(spec);this.reset(0,0,0);}
  set(sp){this.sp=sp;this.hl=halfLen(sp);this.hw=sp.W/2;this.kg=sp.kg;const wp=wheelPos(sp);const wf=this.wf=sp.wf||(sp.id==='p911'?.42:sp.formula?.46:sp.bus?.4:sp.drive==='f'?.59:sp.drive==='a'?(sp.cls==='Super'?.45:.56):.51);this.a=sp.wb*(1-wf);this.b=sp.wb*wf;this.esc=sp.formula?.7:sp.cls==='Classic'?.55:sp.cls==='Road'||sp.cls==='Utility'?1:.8;[this.rs,this.ky,this.B]=ST[sp.cls]||ST.Road;this.wp=wp;this.drag=sp.kw*1000*.82/Math.pow(sp.top/3.6,3);this.gears=sp.elec?1:sp.formula?8:sp.kw<60?4:sp.kw>250?7:5;}
  reset(x,z,yaw){this.free=null;this.av=undefined;this.x=x;this.z=z;this.yaw=yaw;this.vx=this.vz=this.w_=this.vy=0;this.steer=this.u=this.un=0;this.rpm=.2;this.gear=1;this.y=this.w.h(x,z)+.5;this.y=this.w.ground(x,z,this.w.h(x,z)+9);this.pitch=this.roll=0;this.dp=this.dr=this.vdp=this.vdr=0;this.slip=0;this.spin=0;this.hit=0;this.scr=0;this.limp=0;this.nu=0;this.air=0;this.gp=this.y;this.surf=1;this.ax=0;this.thr=0;this.brake=false;this.sl=0;}
  get speed(){return Math.hypot(this.vx,this.vz);} get fwd(){return this.vx*Math.sin(this.yaw)+this.vz*Math.cos(this.yaw);}
  surface(){const G=this.w.G,r=this.w.nearestRoad(this.x,this.z,14);this.road=r;const on=r&&r.d<G.wid[r.e]/20+.6;const c=on?G.cls[r.e]:0;if(on)return G.flags[r.e]&12||c<=7?1:.72;if(this.w.fill)for(const F of this.w.fill){if(Math.abs(F[0][0]-this.x)>60||Math.abs(F[0][1]-this.z)>60)continue;let i=false;for(let a=0,b=F.length-1;a<F.length;b=a++)if((F[a][1]>this.z)!==(F[b][1]>this.z)&&this.x<(F[b][0]-F[a][0])*(this.z-F[a][1])/(F[b][1]-F[a][1])+F[a][0])i=!i;if(i)return 1;}const k=this.w.inWater&&this.w.inWater(this.x,this.z)?6:this.w.cls(this.x,this.z);return k===5||k===8?.8:k===6?.35:this.w.C&&k===3?.74:.56;}
  step(dt,ctl,others){const sp=this.sp,s=Math.sin(this.yaw),c=Math.cos(this.yaw);let vf=this.vx*s+this.vz*c,vl=this.vx*c-this.vz*s;const av=Math.abs(vf);
    this.st=(this.st||0)-dt;if(this.st<=0){this.surf=this.surface();this.st=.07;}
    const off=this.surf<.8?lerp(this.surf,1,sp.rough?.35:0):this.surf,N=sp.kg*g+(sp.df||0)*sp.kg*vf*vf,mu=1.05*sp.grip*off,
      // cornering grip: the arcade share mostly goes when the wheels leave the asphalt
      aB=mu*N/sp.kg,aC=aB+(cornerG(sp,av)*off-aB)*(off<.9?.4:1),mc=aC*sp.kg/N;
    // tyres get stiffer with speed, so the car follows its nose as promptly at 250 as at 90 instead of crabbing wide first
    const B=this.B*Math.max(1,av/25);
    // a key starts gently (a tap is a small correction) and then goes to lock at once; letting go is quickest
    // full lock never asks for more than the front tyres can use: turning circle plus the best slip angle
    const pkA=1.35/B*(off<.9?1.6:1),maxS=Math.min(sp.formula?.36:.56,Math.atan(sp.wb*aC/Math.max(1,av*av))+pkA),tg=ctl.analog?Math.sign(ctl.steer)*Math.abs(ctl.steer)**.75:ctl.steer,rs=(ctl.analog?14:this.rs*(Math.abs(tg)<.01||tg*this.u<0?1.7:.6+.85*Math.abs(this.u)))*(1-.25*clamp((av-25)/50,0,1));this.u+=clamp(tg-this.u,-dt*rs,dt*rs);this.steer=this.u*maxS;
    // drivetrain
    const vtop=sp.top/3.6,gt=i=>vtop*Math.pow(i/this.gears,.82);let up=gt(this.gear);if(vf>up*.985&&this.gear<this.gears)this.gear++;else if(this.gear>1&&vf<gt(this.gear-1)*.72)this.gear--;up=gt(this.gear);const r=clamp(av/up,0,1.02);this.rpm+=((ctl.throttle>0&&av<4?.55:Math.max(.13,.12+r*.88))-this.rpm)*Math.min(1,dt*9);
    let thr=ctl.throttle,brk=ctl.brake,fx=0;const rev=vf<1.2&&brk>0&&thr<=0;
    if(rev){fx=-Math.min(sp.kw*1000*.35/Math.max(2,av),sp.kg*3)*(vf>-9?1:0)*brk;brk=0;}else fx=thr*Math.min(sp.kw*1000*.88*lerp(sp.pull||1,1,clamp(av/vtop,0,1)**2)*(.62+.38*Math.min(1,this.rpm*1.25))/Math.max(3,av),sp.nm*13/sp.r*.9);
    if(this.scr>0){this.scr-=dt;this.limp=Math.max(1,this.limp);const k=RAIL.d*clamp((this.speed-6)/8,0,1)*dt/Math.max(1,this.speed);vf-=vf*k;vl-=vl*k;}else if(this.limp>0)this.limp=Math.max(0,this.limp-dt);
    if(fx>0&&this.limp>0)fx*=1-RAIL.p*Math.min(1,this.limp)*clamp((av-6)/8,0,1);
    if(vf<-.5&&thr>0){fx+=sp.kg*5*thr;}
    // tyres: cornering is served first, driving and braking get what is left on each axle (ABS / traction control)
    const F=2.2,wt=clamp(this.ax/g*.18,-.2,.2),lt=wt*.4,Nf=N*(this.wf-lt),Nr=N*(1-this.wf+lt),Lf=N*(this.wf-wt),Lr=N-Lf,tire=(a,B)=>Math.sin(1.42*Math.atan(B*a)),slope=(a,B)=>Math.max(0,Math.cos(1.42*Math.atan(B*a)))*1.42*B/(1+B*B*a*a);
    const af=Math.atan2(vl+this.a*this.w_,Math.max(F,av))-this.steer*Math.sign(vf>=-.5?1:-1),ar=Math.atan2(vl-this.b*this.w_,Math.max(F,av)),hand=ctl.hand&&av>3;
    const cf=tire(af,B),cr=tire(ar,B*1.12),dF=sp.drive==='r'?0:sp.drive==='a'?.5:1,dR=1-dF,room=q=>Math.sqrt(Math.max(.12,1-q*q*.9));
    const lim=mu*((dF?Lf*room(cf):0)+(dR?Lr*room(cr):0)*(dF?.95:sp.cls==='Sport'?.88:.76));let spin=0;if(Math.abs(fx)>lim){spin=clamp((Math.abs(fx)-lim)/lim,0,1);fx=Math.sign(fx)*lim*(1-.08*spin);}
    const bf=brk*mu*.97*(Lf*room(cf)+Lr*room(cr)),hb=ctl.hand?mu*Nr*.62:0;const dec=(bf+hb)*(av>.3?Math.sign(vf):vf*3);const roll=sp.kg*g*(this.surf===.35?.2:off<.9?.055:.012)*(av>.2?Math.sign(vf):vf*4)+this.drag*vf*av+(thr<.05?sp.kg*.35*clamp(vf/4,-1,1):0);
    let Fyf=-mc*Nf*cf,Fyr=-mc*1.07*Nr*cr*(hand?.45:1);
    const I=sp.kg*(sp.wb*sp.wb*.235+.35);let ax=(fx-dec-roll-Fyf*Math.sin(this.steer)*clamp((av-1.5)/5,0,1))/sp.kg,ay=(Fyf*Math.cos(this.steer)+Fyr)/sp.kg,wd=(this.a*Fyf*Math.cos(this.steer)-this.b*Fyr)/I;
    // tyre stiffness, so the slip settles at any frame rate instead of ringing
    const Cf=mc*Nf*slope(af,B)/Math.max(F,av),Cr=mc*1.07*Nr*slope(ar,B*1.12)*(hand?.45:1)/Math.max(F,av);let kv=(Cf+Cr)/sp.kg,kw=(this.a*this.a*Cf+this.b*this.b*Cr)/I;
    if(this.air>.05){ax=ay=wd=kv=kw=0;}
    const gx=(this.w.h(this.x+2,this.z)-this.w.h(this.x-2,this.z))/4,gz=(this.w.h(this.x,this.z+2)-this.w.h(this.x,this.z-2))/4;const lifted=this.y>this.w.h(this.x,this.z)+.4;const sl=lifted?this.sl||0:gx*s+gz*c;if(av>.4||thr>0)ax-=g*sl*.95;
    this.ax+=(ax-this.ax)*Math.min(1,dt*8);const vf0=vf;vf+=(ax+vl*this.w_)*dt;
    // the car turns at the rate the wheel asks for, up to what the tyres carry: no swing past it, no swing on when the wheel is let go.
    // A tail that is out is led back in line; the handbrake or a hard knock lets go of all this for a moment.
    this.un=Math.max(0,this.un-dt);if(!hand&&vf>1.5&&this.air<=.05){const pk=1.5/B,x=ar-clamp(ar,-pk,pk),wt=this.u*Math.min(.985*aC/av,av*.6/sp.wb)+clamp(x*4.5,-1.5,1.5)*this.esc,k=this.ky*(off<.9?.6:1)*(1-.75*clamp(Math.abs(x)*4,0,1))*(this.un>0?.25:1);this.w_+=(wt-this.w_)*(1-Math.exp(-k*dt));}else{this.w_+=wd*dt/(1+kw*dt);this.w_*=1-dt*.6;}
    vl+=(ay-vf0*this.w_)*dt/(1+kv*dt);
    if(brk>0&&Math.abs(vf)<.25&&!rev)vf=0;const lo=clamp(1-(av-1)/3.5,0,1);if(lo>0&&this.air<.05){const wk=vf*Math.tan(this.steer)/sp.wb;this.w_=lerp(this.w_,wk,lo*Math.min(1,dt*14));vl*=1-lo*Math.min(1,dt*12);}
    if(this.nu){this.yaw+=this.nu*dt*1.2;this.nu=0;} // nose against a railing: it turns along it, so nobody stays pinned
    this.yaw+=this.w_*dt;const s2=Math.sin(this.yaw),c2=Math.cos(this.yaw);this.vx=vf*s2+vl*c2;this.vz=vf*c2-vl*s2;this.x+=this.vx*dt;this.z+=this.vz*dt;
    this.slip=this.air>.05?0:clamp(Math.max(Math.abs(ar)*2.4-.25,(Math.abs(af)-1.25/B)*3,spin*.8*(av<18?1:.3),brk>.9&&av>6?.25:0,ctl.hand&&av>4?.7:0),0,1)*clamp(av/2,0,1);this.spin+=vf/sp.r*dt;this.brake=brk>.05||ctl.hand;this.thr=thr;
    this.collide(others);this.vert(dt,ay);
    const R=Math.hypot(this.x,this.z);if(R>30200){const k=30200/R;this.x*=k;this.z*=k;const n=(this.vx*this.x+this.vz*this.z)/(30200*30200);if(n>0){this.vx-=n*this.x*1.2;this.vz-=n*this.z*1.2;}this.edge=1;}else this.edge=0;}
  // a car in the air cannot steer, so the wheels follow the road over ordinary crests; only a real drop or ramp
  // (6.5 m/s off the slope of the ground) lets go, and then it falls at about twice g
  vert(dt,ay){const wet=this.surf===.35?.3:0,q=rest(this.w,this.x,this.z,this.yaw,this.wp,this.y),av=q[0]-wet,sl=this.sl=q[1],r=q[2];
    const gv=clamp((av-(this.av??av))/dt,-9,9);this.av=av;if(this.air>0||this.y>av+.04&&this.vy-gv>6.5||this.y>av+.9){this.vy-=21*dt;this.y+=this.vy*dt;this.air+=dt;if(this.y<av){if(this.vy-gv<-3){this.vdp+=(this.vy-gv)*.02;this.land=gv-this.vy;}this.y=av;this.vy=gv;this.air=0;}else if(this.y-av<.12&&Math.abs(this.vy-gv+1)<1)this.air=0;}else{this.y=lerp(this.y+clamp(gv,-4,4)*dt,av,Math.min(1,dt*22));this.vy=lerp(this.vy,gv,Math.min(1,dt*20));this.air=0;}
    if(this.air<.05){const p=-Math.atan(sl),k=1-Math.exp(-dt*(14+this.speed*.4));this.pitch+=(p-this.pitch)*k;this.roll+=(r-this.roll)*k;}
    const st=this.sp.formula?.2:this.sp.bus||this.sp.van?.95:this.sp.cls==='Classic'?1.05:this.sp.cls==='Road'?.62:.42,tp=clamp(-this.ax*.0052,-.05,.05)*st,tr=clamp(ay*.0036,-.07,.07)*st;this.vdp+=((tp-this.dp)*120-this.vdp*19)*dt;this.dp+=this.vdp*dt;this.vdr+=((tr-this.dr)*220-this.vdr*28)*dt;this.dr+=this.vdr*dt;}
  // heading of the chase camera: close behind the nose (it answers the wheel when the car does), swinging out only for a real slide
  chase(cy,dt){const d=this.fwd<-1||this.speed<4?0:angDiff(Math.atan2(this.vx,this.vz),this.yaw),t=this.yaw+Math.sign(d)*clamp(Math.abs(d)-.1,0,.5)*.45+clamp(this.w_*.03,-.05,.05);return cy+angDiff(t,cy)*(1-Math.exp(-dt*(15+this.speed*.08)));}
  circles(){const n=Math.max(3,Math.ceil(this.hl*2/(this.sp.W*.8))),r=this.sp.W*.5,o=[];for(let i=0;i<n;i++)o.push(lerp(-this.hl+r,this.hl-r,i/(n-1)));return[o,r];}
  bump(nx,nz,d,lev,k=1.25,mass=1,mu=.3){this.x+=nx*d;this.z+=nz*d;const v=this.vx*nx+this.vz*nz;if(v<0){const j=-v*k*mass;this.vx+=nx*j;this.vz+=nz*j;const s=Math.sin(this.yaw),c=Math.cos(this.yaw);const cr=(s*nz-c*nx)*-1;this.w_+=clamp(cr*lev*j*.18,-2.2,2.2);{const tx=-nz,tz=nx,t=this.vx*tx+this.vz*tz,q=clamp(t,v*mu,-v*mu);this.vx-=tx*q;this.vz-=tz*q;}if(-v>1.2)this.hit=Math.max(this.hit,-v);}}
  walls(){const s=Math.sin(this.yaw),c=Math.cos(this.yaw),[L,r]=this.circles();this.w.colliders(this.x,this.z,this.c);
    for(const f of L){const px=this.x+s*f,pz=this.z+c*f;for(const o of this.c){if(o.r!==undefined){if(o.dead)continue;const dx=px-o.x,dz=pz-o.z,d=Math.hypot(dx,dz)||.01;if(d<r+o.r){if(o.soft&&this.speed>6){this.vx*=.94;this.vz*=.94;o.dead=1;this.hit=3;continue;}this.bump(dx/d,dz/d,r+o.r-d,f);}}
      else{if(o.y!==undefined){if(Math.abs(this.y-o.y)>2)continue;}else if(this.y>this.w.h(this.x,this.z)+3)continue;const ex=o.x1-o.x0,ez=o.z1-o.z0,l=ex*ex+ez*ez||1e-6,t=clamp(((px-o.x0)*ex+(pz-o.z0)*ez)/l,0,1),dx=px-o.x0-ex*t,dz=pz-o.z0-ez*t,d=Math.hypot(dx,dz)||.01;if(d<r){if(this.w.rails){const n=Math.max(0,-(this.vx*dx+this.vz*dz)/d);this.bump(dx/d,dz/d,Math.min(.4,r-d),f,1.25,1,RAIL.mu);if(f>0&&this.speed<4&&this.thr>0){const hn=(s*dx+c*dz)/d;if(hn<-.05&&hn>-.95)this.nu=Math.sign(c*dx-s*dz);}this.scr=Math.max(this.scr,Math.min(1.2,RAIL.t+n*RAIL.h));this.limp=Math.max(this.limp,Math.min(4,1+n*RAIL.q));}else this.bump(dx/d,dz/d,Math.min(.4,r-d),f);}}}
    }}
  collide(others){this.walls();if(others)for(const n of others)hitCars(this,n,true);guard(this,this.w);}
  push(x,z){this.x+=x;this.z+=z;}
  hitBy(x,z,w){this.vx+=x;this.vz+=z;this.w_+=w;if(Math.abs(w)>.3)this.un=.35;const h=Math.hypot(x,z);if(h>.6)this.hit=Math.max(this.hit,h*1.4);}
}

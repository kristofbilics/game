// Playing with friends: one connection to a room, a clock everyone shares, and smooth copies of what other browsers drive.
// Every browser runs its own car and the traffic it created nearby. One browser in a race also runs the computer opponents.
import * as THREE from '../vendor/three.module.js';
import {clamp,angDiff,lerp} from './util.js';import {boxes} from './contact.js';import {CARS,carById,CarModel} from './cars.js';import {Agent,Npc,TYPES} from './traffic.js';import {ROOM_SERVER} from './config.js';
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';export const LATE=170;const PC=['#1f7fd8','#e0851a','#8e3bd1','#12a08a','#d63384','#7a5a2a','#3c4fc4','#5b8c1a'];
export const newCode=()=>[...crypto.getRandomValues(new Uint8Array(6))].map(n=>ABC[n%ABC.length]).join('');
export const peerColor=id=>PC[(id-1)%PC.length];
const num=a=>Array.isArray(a)&&a.every(v=>typeof v==='number'&&Number.isFinite(v)),r2=v=>Math.round(v*100)/100,r1=v=>Math.round(v*10)/10;
// Recent samples [time, x, z, yaw, vx, vz, ...rest]; read back a moment in the past so there is nearly always one on each side.
export class Track{constructor(){this.b=[];}
  push(t,a){const b=this.b,l=b[b.length-1];if(l&&t<=l[0])return;if(l&&Math.hypot(a[0]-l[1],a[1]-l[2])>60){b.length=0;this.jump=true;}b.push([t,...a]);if(b.length>24)b.shift();}
  at(t,o){const b=this.b,n=b.length;if(!n)return false;let i=n-1;while(i>0&&b[i][0]>t)i--;const p=b[i],q=b[i+1];if(q&&p[0]<=t){const f=(t-p[0])/(q[0]-p[0]),h=(q[0]-p[0])/1000,g=f*f*(3-2*f),d=f*(1-f);
      for(const k of[0,1]){const A=p[1+k],B=q[1+k],m0=p[4+k]*h,m1=q[4+k]*h;o[k]=h<.6?A+(B-A)*g+d*((1-f)*m0-f*m1):A+(B-A)*f;o[3+k]=p[4+k]+(q[4+k]-p[4+k])*f;}o[2]=p[3]+angDiff(q[3],p[3])*f;for(let k=6;k<p.length;k++)o[k-1]=p[k]+(q[k]-p[k])*f;}
    else{const e=clamp((t-p[0])/1000,0,.3),hold=t-p[0]>900;o[0]=p[1]+p[4]*e;o[1]=p[2]+p[5]*e;o[2]=p[3];o[3]=hold?0:p[4];o[4]=hold?0:p[5];for(let k=6;k<p.length;k++)o[k-1]=p[k];}return true;}
  // best guess for this very moment, from the last two reports: [x, z, yaw, vx, vz]
  now(t,o){const b=this.b,n=b.length;if(n<2)return false;const q=b[n-1],p=b[n-2],h=Math.max(.03,(q[0]-p[0])/1000),d=clamp((t-q[0])/1000,0,.35),w=clamp(angDiff(q[3],p[3])/h,-2.5,2.5);if(t-q[0]>900||h>1)return false;let ax=(q[4]-p[4])/h,az=(q[5]-p[5])/h;const l=Math.hypot(ax,az),k=l>14?0:1,m=w*d/2;ax*=k;az*=k;const c=Math.cos(m),s=Math.sin(m),vx=q[4]*c+q[5]*s,vz=q[5]*c-q[4]*s;
    o[0]=q[1]+vx*d+ax*d*d*.25;o[1]=q[2]+vz*d+az*d*d*.25;o[2]=q[3]+w*d;o[3]=vx+ax*d*.5;o[4]=vz+az*d*.5;return true;}
}
// a traffic car that another player's browser drives
class FarNpc extends Agent{constructor(sp,net,owner,id){super(sp);this.net=net;this.owner=owner;this.nid=id;this.id=1e6+owner*1e4+id;this.tr=new Track();this.o=[];this.stuck=0;this.hitT=0;}
  push(){} knock(x,z,w){this.net.hit(this,this.owner,{k:'n',n:this.nid},x,z,w);} hitBy(x,z,w){this.knock(x,z,w);}
  pose(t,dt,w){if(!this.tr.at(t,this.o))return;const o=this.o;this.x=o[0];this.z=o[1];this.yaw=o[2];this.vx=o[3];this.vz=o[4];this.v=Math.hypot(this.vx,this.vz);this.spin+=this.v/this.sp.r*dt;const y=o[5],h=w.h(this.x,this.z);this.ground(dt,Math.max(0,y-h),w);}
}
class Peer extends Agent{constructor(id,net){super(carById('cruze'));this.id=2e6+id;this.pid=id;this.net=net;this.tr=new Track();this.o=[];this.name='';this.car=null;this.race=0;this.away=false;this.s=0;this.fin=0;this.live=false;this.q=[];this.ex=this.ez=this.er=0;this.bx=this.bz=0;this.solid=false;this.clear=0;this.hitAt=-1e9;this.sent=-1e9;}
  look(name,car){const g=this.net.g;if(name!==this.name){this.name=name;this.tag&&(g.scene.remove(this.tag),this.tag.material.map.dispose(),this.tag.material.dispose());this.tag=tag(name,peerColor(this.pid));this.tag.visible=false;g.scene.add(this.tag);}
    const k=JSON.stringify(car);if(k===this.ck)return;this.ck=k;this.car=car;const id=CARS.some(c=>c.id===car.id)?car.id:'cruze';if(this.model&&this.model.sp.id===id)this.model.set(car);else{if(this.model){g.scene.remove(this.model.g);this.model.dispose();}const n=new Agent(carById(id));this.sp=n.sp;this.hl=n.hl;this.hw=n.hw;this.kg=n.kg;this.model=new CarModel(id,car,false);this.model.g.visible=false;g.scene.add(this.model.g);}}
  // Contact: their browser moves their car for real, so what happens here is a preview that fades as their reports catch up.
  push(x,z){this.ex+=x;this.ez+=z;this.x+=x;this.z+=z;}
  hitBy(x,z,w){this.bx+=x;this.bz+=z;this.vx+=x;this.vz+=z;const n=performance.now();this.hitAt=n;if(n-this.sent>150&&Math.hypot(x,z)>.15){this.sent=n;this.net.to(this.pid,{k:'p',x:r2(x),z:r2(z),w:r2(w)});}}
  // close by we show and hit them where they are now; further away the smooth, slightly late picture is better
  near(o,t,dt){const v=this.net.g.v,q=this.q,b=this.tr.b,last=b[b.length-1];if(!this.tr.now(t,q)){this.w=0;return;}const d=Math.hypot(q[0]-v.x,q[1]-v.z),w=clamp((75-d)/40,0,1);if(w&&this.w&&last!==this.last&&!this.tr.jump){this.ex=clamp(this.px+this.vx*dt-q[0],-6,6);this.ez=clamp(this.pz+this.vz*dt-q[1],-6,6);this.er=clamp(angDiff(this.pr,q[2]),-.6,.6);}else if(!this.w||this.tr.jump)this.ex=this.ez=this.er=0;this.last=last;this.w=w;if(!w)return;
    const f=Math.exp(-dt/.14),g=Math.exp(-dt/.2);this.ex=this.ex*f+this.bx*dt;this.ez=this.ez*f+this.bz*dt;this.er*=f;this.bx*=g;this.bz*=g;this.px=q[0]+this.ex;this.pz=q[1]+this.ez;this.pr=q[2]+this.er;o[0]=lerp(o[0],this.px,w);o[1]=lerp(o[1],this.pz,w);o[2]+=angDiff(this.pr,o[2])*w;o[3]=lerp(o[3],q[3]+this.bx,w);o[4]=lerp(o[4],q[4]+this.bz,w);}
  // solid only once the two cars have been clear of each other: nobody appears inside someone else after a teleport, a reset or a bad connection
  touch(v,jumped,dt){const n=this.live&&!this.away&&this.w>0?boxes(v,this):null;if(!this.live||this.away||!this.w||jumped||this.tr.jump||n&&n[2]>1.1){this.solid=false;this.clear=0;this.tr.jump=false;}else if(!this.solid){this.clear=n?0:this.clear+dt;if(this.clear>.3)this.solid=true;}return this.solid;}
  pose(t,dt){const m=this.model,o=this.o;if(!m||!this.tr.at(t,o))return;this.near(o,t+LATE,dt);this.live=true;this.x=o[0];this.z=o[1];this.yaw=o[2];this.vx=o[3];this.vz=o[4];this.y=o[5];this.v=this.vx*Math.sin(this.yaw)+this.vz*Math.cos(this.yaw);this.spin+=this.v/this.sp.r*dt;this.s=o[10];const c=this.net.g.cam.position,d=Math.hypot(this.x-c.x,this.z-c.z);m.g.visible=d<1600;m.fade(this.net.ghost(this));m.g.position.set(this.x,this.y+.015,this.z);m.g.rotation.set(o[6],this.yaw,o[7],'YXZ');m.wheels.forEach((w,i)=>{if(i<2)w.rotation.y=o[8];w.children[0].rotation.x=this.spin;});const f=Math.round(o[9]);m.u.uBrake.value=f&1;m.u.uHead.value=f&2?1:0;
    this.tag.visible=d<700&&d>4;this.tag.position.set(this.x,this.y+(this.sp.bus?3.9:2.3)+d*.012,this.z);}
  dispose(){const s=this.net.g.scene;if(this.model){s.remove(this.model.g);this.model.dispose();}if(this.tag){s.remove(this.tag);this.tag.material.map.dispose();this.tag.material.dispose();}}
}
function tag(name,col){const c=document.createElement('canvas');c.width=512;c.height=96;const g=c.getContext('2d');g.font='700 52px Overpass,Arial';const w=Math.min(488,g.measureText(name).width+44);g.fillStyle=col;g.beginPath();g.roundRect(256-w/2,8,w,78,16);g.fill();g.lineWidth=5;g.strokeStyle='#fff';g.stroke();g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.fillText(name,256,50,470);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,sizeAttenuation:false,depthWrite:false,fog:false,toneMapped:false}));s.scale.set(.21,.0394,1);s.renderOrder=9;return s;}

export class Net{
  constructor(g){this.g=g;this.on=false;this.busy=false;this.code='';this.id=0;this.peers=new Map();this.npcs=new Map();this.list=[];this.host=this.runner=0;this.off=0;this.rtt=1e9;this.acc=0;this.seq=0;this.err='';this.tries=0;this.race=null;this.owed=null;this.key=Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);this.set=null; // key: how the room knows this browser again. owed: my finish, until the room has it
    // set: time of day and traffic of the room, the same for everyone in it
    document.addEventListener('visibilitychange',()=>{if(this.on)this.send({t:'away',v:document.hidden});});
    setInterval(()=>{if(!this.on)return;this.ping();if(performance.now()-this.used>15*60e3){this.leave('You left the room after 15 minutes without driving.');}},15000);this.used=performance.now();}
  get isHost(){return this.on&&this.host===this.id;}
  clock(){return performance.now()+this.off;}
  me(){const g=this.g,c=g.cfg(g.carId);return{id:g.carId,color:c.color,accent:c.accent,rim:c.rim,finish:c.finish,plate:c.plate,plateStyle:c.plateStyle};}
  ping(){this.send({t:'ping',c:performance.now()});}
  send(m){if(this.ws&&this.ws.readyState===1)this.ws.send(JSON.stringify(m));}
  to(id,d){this.send({t:'to',id,d});}
  // make: this code is new, or we were in it a moment ago
  join(code,name,make){this.drop();this.busy=true;this.err='';this.code=code;this.name=name;let base=/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)?location.origin:ROOM_SERVER||location.origin;base=base.replace(/^http/,'ws').replace(/\/$/,'');let ws;try{ws=new WebSocket(`${base}/room/${code}?make=${make?1:0}&me=${encodeURIComponent(JSON.stringify({name,car:this.me(),set:this.set||{time:this.g.S.time,traffic:this.g.S.traffic},race:this.g.race?.net||this.owed?.id||0,key:this.key}))}`);}catch{return this.fail('');}this.ws=ws;const slow=setTimeout(()=>ws.close(),9000);
    ws.onmessage=e=>{if(this.ws!==ws)return;try{this.read(e.data);}catch(x){console.warn('room message ignored:',x.message);}};ws.onopen=()=>clearTimeout(slow);ws.onclose=e=>{clearTimeout(slow);if(this.ws===ws)this.fail(e.code===4000?e.reason:'');};}
  fail(why){const was=this.on||this.again;this.drop();if(why==='full')this.err='That room is full (8 players).';else if(why==='none')this.err='No room has that code. Check it, or create a new room.';
    else if(was&&this.tries<6){this.again=true;this.busy=true;this.tries++;this.g.msg('Connection lost, joining again');this.timer=setTimeout(()=>this.join(this.code,this.name,true),800*this.tries);return;}else this.err=was?'The connection to the room was lost.':!ROOM_SERVER&&!/^(localhost|[\d.]+)$/.test(location.hostname)?'Playing with friends is not switched on for this site yet.':'The room server did not answer. Try again in a minute.';this.again=false;this.tries=0;this.own();}
  leave(why=''){this.owed=null;this.again=false;this.tries=0;this.drop();this.err=why;if(why)this.g.msg(why,5000);this.own();}
  own(){this.set=null;this.g.applyWorld();this.g.ui.roomChanged(true);} // out of the room: back to my own settings
  drop(){clearTimeout(this.timer);const w=this.ws;this.ws=null;if(w)w.close();this.on=this.busy=false;for(const p of this.peers.values())p.dispose();this.peers.clear();this.npcs.clear();this.race=null;this.list=[];this.host=this.runner=0;this.rtt=1e9;}
  read(s){if(typeof s!=='string')return;const i=s.indexOf('[');if(i>0&&/^\d+$/.test(s.slice(0,i)))return this.state(+s.slice(0,i),JSON.parse(s.slice(i)));const m=JSON.parse(s),g=this.g;
    switch(m.t){
      case'hi':this.id=m.id;this.on=true;this.busy=this.again=false;this.tries=0;this.off=m.now-performance.now();this.used=performance.now();for(let k=0;k<4;k++)setTimeout(()=>this.ping(),k*250);g.traffic.clear();if(g.race&&!g.race.net){g.endRace();g.msg('Your own race ended: you are in a room now',4000);}
        g.paused=false;if(document.hidden)this.send({t:'away',v:true});if(g.race)g.race.told=0;if(this.owed){this.send({t:'fin',...this.owed});if(g.race?.net!==this.owed.id)this.send({t:'out',id:this.owed.id});}break;
      case'pong':{const n=performance.now(),d=n-m.c;if(d<this.rtt){this.rtt=d;this.off=m.now+d/2-n;}else this.rtt+=2;break;}
      case'room':{this.list=m.players;const seen=new Set();for(const p of m.players){if(p.id===this.id)continue;seen.add(p.id);let q=this.peers.get(p.id);if(!q){this.peers.set(p.id,q=new Peer(p.id,this));if(this.known)g.msg(p.name+' joined');}q.look(p.name,p.car);if(q.race!==p.race)q.fin=0;q.race=p.race;q.away=p.away;}for(const[id,q]of this.peers)if(!seen.has(id)){g.msg(q.name+' left');q.dispose();this.peers.delete(id);}this.known=true;const rc=m.race;this.race=rc&&Array.isArray(rc.res)?{id:rc.id,open:!!rc.open,res:rc.res.filter(r=>num([r.id,r.time])&&typeof r.name==='string')}:null;if(this.race)for(const r of this.race.res){const q=this.peers.get(r.id);if(q&&q.race===this.race.id&&r.time)q.fin=r.time;}if(this.owed&&(this.race?.id!==this.owed.id||this.race.res.some(r=>r.id===this.id&&r.time)))this.owed=null;const h=this.host,o=this.set,w=m.set;this.host=m.host;this.runner=m.runner;let ch=h!==m.host;if(h&&ch&&m.host===this.id)g.msg('You are the host now',4000);
        if(w&&typeof w.time==='string'&&num([w.traffic])&&(!o||o.time!==w.time||o.traffic!==w.traffic)){ch=true;this.set={time:w.time,traffic:w.traffic};g.applyWorld();if(o&&!g.race)g.msg(o.time!==w.time?'Time of day in the room: '+w.time:'The host changed the traffic');}g.ui.roomChanged(ch);if(g.race&&g.race.net&&m.players.find(p=>p.id===this.id)?.race!==g.race.net){g.endRace();if(g.ui.cur==='result')g.ui.show(null);g.msg('This race is over for you: the connection was lost',5000);}g.raceNews();break;}
      case'to':this.told(m.from,m.d);break;
      case'race':g.netRace(m);break;
      case'go':if(g.race&&g.race.net===m.id)g.race.at=m.at;break;
      case'fin':{const q=this.peers.get(m.id);if(q&&q.race===m.race){q.fin=m.time;g.netFinish(q);}break;}
    }}
  told(from,d){const g=this.g;if(!d)return;if(d.k==='give'){if(!num([d.x,d.z,d.e,d.d,d.v,d.c,d.p])||!TYPES[d.y]||d.e>=g.w.G.ne)return;const G=g.w.G,n=g.w.nearestRoad(d.x,d.z,15,e=>e===d.e);this.npcs.delete(from+'_'+d.n);if(!n||g.traffic.list.length>55)return;const c=new Npc(carById(TYPES[d.y][0]),d.e,d.d>0?1:-1,clamp(d.d>0?n.s:G.len[d.e]-n.s,0,G.len[d.e]),g.w);c.v=clamp(d.v,0,40);c.col=new THREE.Color(d.c&0xffffff);c.pn=d.p&31;g.traffic.list.push(c);return;}
    if(!num([d.x,d.z,d.w]))return;const l=Math.max(1,Math.hypot(d.x,d.z)/15),x=d.x/l,z=d.z/l;
    // they felt a bump with me; if my browser saw it too, it has been dealt with
    if(d.k==='p'){const p=this.peers.get(from),v=g.v,n=performance.now();if(!p||!p.solid||n-p.hitAt<400||Math.hypot(p.x-v.x,p.z-v.z)>14)return;p.hitAt=n;v.hitBy(x,z,clamp(d.w,-1.4,1.4));const k=v.kg/p.kg;p.bx-=x*k;p.bz-=z*k;return;}
    if(d.k==='n')g.traffic.list.find(c=>c.id===d.n)?.hitBy(x,z,d.w);else if(d.k==='r'&&g.race&&g.race.own)g.race.r[d.n]?.hitBy(x,z,d.w);}
  // the cars of friends that mine can touch right now
  solid(dt){if(!this.on)return[];const v=this.g.v,j=this.mx===undefined||Math.hypot(v.x-this.mx-v.vx*dt,v.z-this.mz-v.vz*dt)>4;this.mx=v.x;this.mz=v.z;return[...this.peers.values()].filter(p=>{if(this.ghost(p)){p.solid=false;p.clear=0;p.tr.jump=false;return false;}return p.touch(v,j,dt);});}
  hit(car,to,d,x,z,w){const n=performance.now();if(n-(car.hitT||0)<200||!to)return;car.hitT=n;this.to(to,{...d,x:r2(x),z:r2(z),w:r2(w)});}
  // who can take over a traffic car that is getting too far from me
  taker(c){let b=null,bd=400;for(const p of this.peers.values()){if(p.away||!p.live||(p.race||0)!==(this.g.race?.net||0))continue;const d=Math.hypot(p.x-c.x,p.z-c.z);if(d<bd){bd=d;b=p;}}if(!b)return false;this.to(b.pid,{k:'give',n:c.id,y:TYPES.findIndex(t=>t[0]===c.sp.id),x:r1(c.x),z:r1(c.z),e:c.e,d:c.d,v:r1(c.v),c:c.col.getHex(),p:c.pn});return true;}
  state(from,m){const p=this.peers.get(from);if(!p||!Array.isArray(m))return;const[t,a,N,R]=m;if(!num([t])||!num(a)||a.length!==11)return;if(Math.abs(a[0])>4e4||Math.abs(a[1])>4e4)return;p.tr.push(t,a);const now=performance.now();
    if(Array.isArray(N))for(const c of N.slice(0,60)){if(!num(c)||c.length!==10||!TYPES[c[1]])continue;const k=from+'_'+c[0];let q=this.npcs.get(k);if(!q){q=new FarNpc(carById(TYPES[c[1]][0]),this,from,c[0]);q.col=new THREE.Color(c[8]&0xffffff);q.pn=c[9]&31;this.npcs.set(k,q);}q.seen=now;q.braking=!!c[7];q.tr.push(t,[c[2],c[4],c[5],Math.sin(c[5])*c[6],Math.cos(c[5])*c[6],c[3]]);}
    const G=this.g.race;if(Array.isArray(R)&&G&&G.net&&!G.own&&from===this.runner)R.forEach((c,i)=>{const r=G.r[i];if(r&&num(c)&&c.length===8){(r.tr||=new Track()).push(t,[c[0],c[1],c[2],Math.sin(c[2])*c[3],Math.cos(c[2])*c[3],c[4],c[5]]);r.braking=!!c[6];if(c[7])r.done=c[7];}});}
  // once per frame: move the others, then tell them about us
  tick(dt){if(!this.on)return;const g=this.g,t=this.clock()-LATE,now=performance.now();for(const p of this.peers.values())p.pose(t,dt);for(const[k,c]of this.npcs){if(now-c.seen>600||!this.peers.has(c.owner))this.npcs.delete(k);else c.pose(t,dt,g.w);}
    this.acc+=dt;const R=g.race,v=g.v,near=[...this.peers.values()].filter(p=>!p.away&&p.live),own=near.length?g.traffic.list.filter(c=>near.some(p=>Math.hypot(p.x-c.x,p.z-c.z)<480)):[],run=R&&R.net&&R.own&&R.r.length&&this.peers.size;if(!this.peers.size||this.acc<(v.speed<.2&&!own.length&&!run&&!R?.5:1/12))return;this.acc=Math.min(this.acc%(1/12),.03);this.seq++;
    const a=[r2(v.x),r2(v.z),r2(v.yaw%6.283185),r2(v.vx),r2(v.vz),r2(v.y),r2(v.pitch+v.dp),r2(v.roll),r2(v.steer),(v.brake?1:0)+(g.lights||g.night>.2?2:0),R?r1(R.s):0],N=own.length&&this.seq%2?own.map(c=>[c.id,TYPES.findIndex(q=>q[0]===c.sp.id),r1(c.x),r1(c.y),r1(c.z),r2(c.yaw%6.283185),r1(c.v),c.braking?1:0,c.col.getHex(),c.pn]):0,C=run?R.r.map(c=>[r2(c.x),r2(c.z),r2(c.yaw%6.283185),r1(c.v),r2(c.steer),r1(c.s),c.braking?1:0,c.done?r2(c.done):0]):0;
    if(this.ws.readyState===1&&this.ws.bufferedAmount<20000)this.ws.send(JSON.stringify([Math.round(this.clock()),a,N,C]));}
  racers(){const R=this.g.race;return R&&R.net?[...this.peers.values()].filter(p=>p.race===R.net):[];}
  // While a room race is on, those still driving it and everyone else (finished, gave up, never in it) pass through each other
  driving(p){const r=this.race,G=this.g.race;return!!r&&(p?p.race===r.id&&!p.fin:!!G&&G.net===r.id&&!G.time);}
  racing(){return[...this.peers.values()].some(p=>this.driving(p));}
  ghost(p){return!!this.race&&this.race.open&&this.driving(p)!==this.driving();}
  // who finished or gave up and has left the race since
  gone(){const R=this.g.race,r=this.race;return R&&R.net&&r&&r.id===R.net?r.res.filter(q=>q.id!==this.id&&this.peers.get(q.id)?.race!==r.id):[];}
  visible(){return[...this.peers.values()].filter(p=>p.live);}
}

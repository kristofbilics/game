// Handling bench on a flat pad: node tools/handling.mjs [car ids]. Keyboard-style (full on / full off) inputs.
import {Vehicle} from '../public/js/physics.js';import {CARS} from '../public/js/cars.js';
const W={G:{wid:[100],flags:[4],cls:[3]},h:()=>0,ground:()=>0,colliders:(x,z,o)=>{o.length=0;},cls:()=>0,nearestRoad:()=>({d:0,e:0})},dt=1/120,pick=process.argv.slice(2);
const K=(t=0,b=0,s=0,h=false)=>({throttle:t,brake:b,steer:s,hand:h,analog:false}),beta=v=>{const s=Math.sin(v.yaw),c=Math.cos(v.yaw);return Math.abs(Math.atan2(v.vx*c-v.vz*s,Math.max(1,v.vx*s+v.vz*c)))*57.3;};
const go=(sp,kmh)=>{const v=new Vehicle(W,sp);v.vz=kmh/3.6;v.gear=v.gears;for(let i=0;i<30;i++)v.step(dt,K(.3),[]);v.vz=kmh/3.6;return v;};
for(const sp of CARS){if(pick.length&&!pick.includes(sp.id))continue;const V0=Math.min(90,sp.top*.8);
  let v=new Vehicle(W,sp),t=0;while(v.speed<27.78&&t<60){v.step(dt,K(1),[]);t+=dt;}const acc=t<60?t.toFixed(1)+'s':'-';
  v=go(sp,Math.min(100,sp.top*.9));let z=v.z;while(v.speed>.5)v.step(dt,K(0,1),[]);const stop=(v.z-z).toFixed(0);
  // steady cornering: hold speed, full steer
  v=go(sp,V0);let lat=0,n=0,yr=[],mb=0;for(let i=0;i<360;i++){v.step(dt,K(v.speed<V0/3.6?.8:0,0,1),[]);yr.push(v.w_);if(i>200){lat+=Math.abs(v.w_*v.speed);n++;}mb=Math.max(mb,beta(v));}
  const pk=Math.max(...yr.slice(0,120)),rise=yr.findIndex(y=>y>.9*pk)*dt,over=Math.max(...yr.slice(0,150))/(yr.slice(150,200).reduce((a,b)=>a+b)/50);
  // straighten: time until yaw stops
  let set=0;for(;set<3&&Math.abs(v.w_)>.03;set+=dt)v.step(dt,K(.3),[]);
  const br=(b,th,sec=1.6)=>{const v=go(sp,V0);let m=0;for(let i=0;i<60;i++)v.step(dt,K(.3,0,1),[]);const y0=v.yaw;for(let i=0;i<sec*120&&v.speed>4;i++){v.step(dt,K(th,b,1),[]);m=Math.max(m,beta(v));}return`${m.toFixed(0)}°/${((v.yaw-y0)*57.3).toFixed(0)}°`;};
  const hb=()=>{const v=go(sp,Math.min(70,V0));let m=0,t=0;for(let i=0;i<110;i++){v.step(dt,K(0,0,1,true),[]);m=Math.max(m,beta(v));}while(beta(v)>5&&t<4){v.step(dt,K(.4),[]);t+=dt;}return`${m.toFixed(0)}° caught ${t.toFixed(1)}s`;};
  console.log(sp.id.padEnd(8),`0-100 ${acc.padStart(5)} stop ${stop.padStart(3)}m | corner ${(lat/n/9.81).toFixed(2)}g (grip ${sp.grip}) slide ${mb.toFixed(0)}° yaw rise ${rise.toFixed(2)}s overshoot ${over.toFixed(2)} settle ${set.toFixed(2)}s | slide/turned: brake+turn ${br(1,0)} half ${br(.5,0)} lift ${br(0,0)} power ${br(0,1)} | handbrake ${hb()}`);}

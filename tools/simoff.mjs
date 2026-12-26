// Headless check: how far race opponents' wheels leave the asphalt. node tools/simoff.mjs [event ids]
import {world} from './build_races.mjs';import {Nav,pathAt} from '../public/js/nav.js';import {Racer} from '../public/js/traffic.js';import {CARS} from '../public/js/cars.js';import {readFileSync} from 'fs';
const w=world(),G=w.G,n=new Nav(w),ids=process.argv.slice(2),by={Road:'cruze',Sport:'m3',Super:'huracan',Classic:'lada',Formula:'f1'};
const out=(x,z)=>{let b=9;for(const f of[e=>G.cls[e]<=9,e=>G.cls[e]<=7&&G.wid[e]>58,e=>G.cls[e]<=7&&G.wid[e]>66]){const r=w.nearestRoad(x,z,14,f);if(r)b=Math.min(b,r.d-G.wid[r.e]/20);}return b;};
for(const ev of JSON.parse(readFileSync(new URL('../public/data/races.json',import.meta.url)))){if(ids.length&&!ids.includes(ev.id))continue;const p=n.racePath(ev.pts,true),o=[];let pm=0,pn=0;for(let s=0;s<p.len;s+=3){const a=pathAt(p,s);const d=out(a.x,a.z);if(d>-.9)pn++;pm=Math.max(pm,d);}
  for(const d of['easy','hard']){const R=[];for(let i=0;i<6;i++){const r=new Racer(CARS.find(c=>c.id===by[ev.cls]),p,w,d,i,null);r.place(-3-Math.floor(i/2)*9-(i%2)*4,i%2?1.5:-1.5);R.push(r);}let N=0,O=0,m=0,at='',resets=0;const pl=Racer.prototype.place;for(const r of R)r.place=function(...a){resets++;pl.apply(this,a);};const mine={x:-1e6,z:-1e6,vx:0,vz:0,hl:2,hw:1};
    for(let t=0,f=0;t<Math.min(150,p.len/12);t+=1/30,f++)for(const r of R){r.update(1/30,[...R,mine],true,0);if(f%4)continue;const v=out(r.x,r.z);N++;if(v>-.4){O++;if(v>m){m=v;at=`${r.x|0},${r.z|0} v${r.v.toFixed(0)}`;}}}
    o.push(`${d}: off ${(O/N*100).toFixed(1)}% max ${m.toFixed(1)}m @${at} resets ${resets}`);}
  console.log(ev.id.padEnd(9),`line ${(pn/(p.len/3)*100).toFixed(1)}% max ${pm.toFixed(1)}`,'|',o.join(' | '));}

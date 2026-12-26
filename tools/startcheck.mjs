// Where each race starts: road, bends, free width and doubling back around the grid. node tools/startcheck.mjs [ids]
import {world} from './build_races.mjs';import {Nav,pathAt} from '../public/js/nav.js';import {readFileSync} from 'fs';
const w=world(),G=w.G,n=new Nav(w),ids=process.argv.slice(2);
for(const ev of JSON.parse(readFileSync(new URL('../public/data/races.json',import.meta.url)))){if(ids.length&&!ids.includes(ev.id))continue;const p=n.racePath(ev.pts,true);let turn=0,k=0,free=9,pav=1,cls=0,nm=new Set(),dbl=0;
  for(let s=-60;s<=60;s+=4){const a=pathAt(p,s);k=Math.max(k,Math.abs(a.k));turn+=Math.abs(a.k)*4;free=Math.min(free,p.lo[a.i]+p.hi[a.i]);const r=w.nearestRoad(a.x,a.z,8,e=>G.cls[e]<=7);if(r){cls=Math.max(cls,G.cls[r.e]);if(G.flags[r.e]&16)pav=0;nm.add(G.names[G.name[r.e]]||G.names[G.ref[r.e]]||'-');}
    for(let q=120;q<Math.min(900,p.len/2);q+=8)for(const d of[1,-1]){const b=pathAt(p,s+d*q);if(Math.hypot(a.x-b.x,a.z-b.z)<6&&a.dx*b.dx+a.dz*b.dz<-.7)dbl++;}}
  let back=0;const H=new Map();for(let s=0;s<p.len;s+=4){const a=pathAt(p,s),K=Math.round(a.x/6)+'_'+Math.round(a.z/6),o=H.get(K);if(o&&o.dx*a.dx+o.dz*a.dz<-.7)back+=4;else H.set(K,a);}
  const a=pathAt(p,0);console.log(ev.id.padEnd(9),(p.len/1000).toFixed(1)+'km','start',a.x|0,a.z|0,'yaw',Math.atan2(a.dx,a.dz).toFixed(2),'| turn',(turn*57|0)+'°','tightest R',(1/k|0),'| free width',free.toFixed(1),'| class',cls,[...nm].join(', '),'| doubled back at start',dbl,'whole',back+'m');}

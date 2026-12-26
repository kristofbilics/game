// Resolves event waypoints (lat,lon or town names) to map coordinates, checks each one routes, writes races.json
import {readFileSync,writeFileSync} from 'fs'; import {gunzipSync} from 'zlib';
import {World} from '../public/js/world.js'; import {Nav} from '../public/js/nav.js'; import {decodeRoads,decodeHeight,heightFn} from '../public/js/util.js';
const D=new URL('../public/data/',import.meta.url).pathname;
export const bin=f=>{const b=new Uint8Array(gunzipSync(readFileSync(D+f)));const n=new DataView(b.buffer,b.byteOffset).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(b.subarray(4,4+n))),T={Int8Array,Uint8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array},o={meta:h.m};const buf=b.slice().buffer;for(const k in h.a){const[t,off,l]=h.a[k];o[k]=new T[t](buf,4+n+off,l);}return o;};
export function world(){const w=Object.create(World.prototype);w.G=decodeRoads(bin('roads.bin'));w.H=decodeHeight(bin('height.bin'));w.h=heightFn(w.H);w.buildGrid();w.places=JSON.parse(readFileSync(D+'places.json'));return w;}
const ll=(la,lo)=>{ // same transverse Mercator as tools/common.py
  const a=6378137,f=1/298.257223563,e2=f*(2-f),r=Math.PI/180,p0=47.2307*r,l0=16.6218*r,M=p=>a*((1-e2/4-3*e2*e2/64)*p-(3*e2/8+3*e2*e2/32)*Math.sin(2*p)+(15*e2*e2/256)*Math.sin(4*p)),p=la*r,n=a/Math.sqrt(1-e2*Math.sin(p)**2),t=Math.tan(p)**2,c=e2/(1-e2)*Math.cos(p)**2,A=(lo*r-l0)*Math.cos(p);
  return[n*(A+(1-t+c)*A**3/6),-(M(p)-M(p0)+n*Math.tan(p)*(A*A/2+(5-t+9*c)*A**4/24))];};
const R=[
 ['belvaros','Belváros Sprint','Szombathely','Road',3,5,[[47.2338,16.6165],[47.2362,16.6225],[47.2345,16.629],[47.2300,16.6272],[47.2292,16.6185]],'Tight streets around the cathedral and Fő tér.'],
 ['gp','Savaria Grand Prix','Szombathely','Formula',5,7,[[47.2222,16.6190],[47.2270,16.6075],[47.2425,16.5935],[47.2440,16.6100],[47.2350,16.6160]],'A Formula street circuit on the western ring road.'],
 ['ring','Szombathely Ring','Szombathely','Sport',2,7,[{x:1258,z:-405},{x:202,z:1469},{x:-2149,z:-545},{x:-680,z:-2310}],'One big lap round the city: estates, stadium, station.'],
 ['to','Csónakázó-tó Classic','Szombathely','Classic',2,5,['Kenderes','Oladi Plató','Középhegy'],'Old cars, lake and park. No hurry (much).'],
 ['m86','M86 Night Run','Vassurány – Vát – Vép','Super',1,7,[{x:6164,z:-8228},{x:11078,z:-5297},{x:8058,z:273},{x:5175,z:187}],'Flat-out along the expressway and back by the villages.'],
 ['jak','Abbey Run','Ják','Sport',1,5,['Ják','Szombathely','Balogfa'],'South to the Romanesque abbey and home again.'],
 ['varkor','Várkör','Kőszeg','Road',4,5,[{x:-6198,z:-17409},{x:-6221,z:-17816},{x:-5673,z:-17599},{x:-5658,z:-17299}],'Laps round the old walls of Kőszeg.'],
 ['hegyalja','Kőszeg Foothills','Kőszeg – Velem – Lukácsháza','Road',1,7,['Kőszeg','Lukácsháza','Velem','Pogányok'],'Vineyards, chestnut woods and mountain villages.'],
 ['irottko','Geschriebenstein Hill Climb','Rechnitz – Lockenhaus','Super',1,5,['Rechnitz',{x:-15875,z:-13055},'Lockenhaus','Kőszeg','Bozsok'],'Over the 800 m pass and back round the mountain.'],
 ['bukc','Spa Loop','Bük – Csepreg','Road',1,7,['Bük','Csepreg','Tömörd','Acsád'],'Quick country roads between the spa towns.'],
 ['sarvar','Nádasdy Circuit','Sárvár','Sport',3,7,[{x:23984,z:-2046},{x:23307,z:-2222},{x:23914,z:-2679},{x:24393,z:-2604}],'Round the castle, spa and arboretum of Sárvár.'],
 ['raba','Rába Valley Rally','Sárvár – Rum – Ikervár','Road',1,7,['Sárvár','Ikervár','Rum','Zsennye','Vát'],'River bends and long straights through the Rába plain.'],
 ['kormend','Batthyány Castle Lap','Körmend','Road',4,5,[{x:-1894,z:24084},{x:-1258,z:24323},{x:-1278,z:24831},{x:-1899,z:24709}],'Short, sharp laps next to the castle park.'],
 ['vasvar','Vasvár Hills','Vasvár – Kám','Sport',1,7,['Vasvár','Gyanó','Kám'],'Fast sweepers between the Rába and the Hegyhát ridge.'],
 ['pinka','Pinka Valley Border Run','Bucsu – Eberau','Sport',1,7,['Torony','Felsőcsatár','Schachendorf/Čajta'],'Crosses the Austrian border twice among the vines.'],
 ['gussing','Güssing Fortress GP','Güssing','Formula',4,7,[[47.0590,16.3200],[47.0630,16.3260],[47.0570,16.3310],[47.0540,16.3230]],'Single-seaters below the volcano castle.'],
 ['tour','Tour of Vas','Every town','Super',1,11,['Szombathely','Kőszeg','Csepreg','Bük','Sárvár','Vasvár','Körmend','Ják'],'The big one: every town in the county in one lap.']];
if(process.argv[1]===new URL(import.meta.url).pathname){const w=world(),n=new Nav(w),out=[];for(const[id,name,where,cls,laps,opp,pts,desc]of R){const P=pts.map(p=>{if(p.x!==undefined)return[p.x,p.z];if(typeof p!=='string')return ll(...p);const t=w.places.towns.find(t=>t[0]===p)||w.places.towns.find(t=>t[0].startsWith(p));if(!t){console.log('  ? town',p,w.places.towns.filter(t=>t[0].slice(0,4)===p.slice(0,4)).map(t=>t[0]).join('|'));return null;}return[t[2],t[3]];}).filter(Boolean);const T=performance.now(),r=n.racePath(P,true);if(!r){console.log('FAIL',id);continue;}
  const nm={};for(let s=0;s<r.len;s+=25){const q=r.Q[Math.min(r.m-1,s/r.step|0)],e=w.nearestRoad(q[0],q[1],20);if(e){const k=w.G.names[w.G.name[e.e]]||w.G.names[w.G.ref[e.e]]||'c'+w.G.cls[e.e];nm[k]=(nm[k]||0)+25;}}let u=0;for(let i=0;i<r.m;i++)if(Math.abs(r.curv[i])>.28)u++;const sharp=u;
  console.log(id,(r.len/1000).toFixed(2)+'km',r.cps.length+'cp','hairpin pts '+sharp,(performance.now()-T|0)+'ms',Object.entries(nm).sort((a,b)=>b[1]-a[1]).slice(0,9).map(k=>k.join(':')).join(' '));out.push({id,name,where,cls,laps,opp,desc,km:+(r.len/1000).toFixed(1),loop:true,pts:P.map(p=>p.map(Math.round))});}
  writeFileSync(D+'races.json',JSON.stringify(out));}

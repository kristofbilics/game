// Live race standings. A gap is measured, not guessed: how long ago the car in front passed the spot where the car behind is now.
import {peerColor,LATE} from './net.js';import {clamp} from './util.js';
const STEP=3,late=LATE/1000;
export class Timing{
  constructor(){this.H=new Map();}
  // car `id` is at `s` metres into the race at time `t`, driving at `v`
  mark(id,s,t,v){let h=this.H.get(id);if(!h)this.H.set(id,h={s,t,v,T:[]});if(t<h.t)return;const T=h.T,n=Math.floor(s/STEP)+1;
    if(s<h.s)T.length=clamp(n,0,T.length); // put back on the course: that stretch is driven again
    else if(s>h.s)for(let k=Math.max(0,Math.floor(h.s/STEP)+1);k<n;k++)T[k]=h.t+(t-h.t)*(k*STEP-h.s)/(s-h.s);
    h.s=s;h.t=t;h.v=v;}
  // when the car passed `s`, undefined if it was not seen doing so
  at(h,s){const q=s/STEP,k=Math.floor(q),a=h.T[k];if(a===undefined)return;const b=h.T[k+1];return b!==undefined?a+(b-a)*(q-k):h.s>k*STEP?a+(h.t-a)*Math.min(1,(s-k*STEP)/(h.s-k*STEP)):a;}
  gap(a,b){const A=this.H.get(a),B=this.H.get(b);if(!A||!B)return 0;const t=this.at(A,B.s);return Math.max(0,t!==undefined?B.t-t:(A.s-B.s)/Math.max(10,A.v,B.v));}
}
// everyone in the race, first to last: {id,n,c,s,fin,me}
export function order(g){const R=g.race,L=[{id:'me',n:'You',c:g.cfg(g.carId).color,s:R.s,v:g.v.speed,t:R.t,fin:R.time,me:1}],far=R.own?0:late;
  R.r.forEach((r,i)=>L.push({id:'r'+i,n:r.name,c:r.col,s:r.s,v:r.v,t:R.t-far,fin:r.done}));for(const p of g.net.racers())L.push({id:'p'+p.pid,n:p.name,c:peerColor(p.pid),s:p.s,v:p.v,t:R.t-late,fin:p.fin,pal:1});for(const q of g.net.gone())L.push({id:'p'+q.id,n:q.name,c:peerColor(q.id),s:0,v:0,t:R.t,fin:q.time||undefined,out:!q.time,gone:1,pal:1});
  // cars from other computers are seen a moment late: compare where they are now
  for(const l of L)l.now=l.s+(R.t-l.t)*Math.max(0,l.v||0);return L.sort((a,b)=>a.out||b.out?(a.out?1:0)-(b.out?1:0):a.fin&&b.fin?a.fin-b.fin:a.fin?-1:b.fin?1:b.now-a.now);}
export const GAPS=['Gap to you','Gap to leader'];
const f=x=>x<99.95?x.toFixed(1):`${Math.floor(Math.round(x)/60)}:${String(Math.round(x)%60).padStart(2,'0')}`;
export class Board{
  constructor(g,el){this.g=g;this.el=el;this.rows=new Map();this.head=document.createElement('small');this.list=document.createElement('div');el.append(this.head,this.list);
    el.addEventListener('pointerdown',e=>{e.preventDefault();g.S.board=g.S.board?0:1;g.saveSettings();this.draw();});}
  // gaps of the whole field in the order given, in seconds; negative: in front of the reference
  gaps(L){const M=this.g.race.timing,lead=this.g.S.board===1,ref=lead?0:L.findIndex(l=>l.me),d=(i,j)=>{const a=L[i],b=L[j];return a.fin&&b.fin?b.fin-a.fin:M.gap(a.id,b.id);};const o=L.map(()=>0);
    // two cars that swapped places further on: never show the one in front with the smaller lead
    for(let i=ref-1,x=0;i>=0;i--)o[i]=-(x=Math.max(x,d(i,ref)));for(let i=ref+1,x=0;i<L.length;i++)o[i]=x=Math.max(x,d(ref,i));return o;}
  field(){const L=order(this.g),G=this.gaps(L);L.forEach((l,i)=>l.gap=G[i]);return L;}
  tick(){const R=this.g.race;if(!R||R.state==='load')return;const M=R.timing||=new Timing();for(const l of order(this.g))if(!l.gone&&!M.H.get(l.id)?.end){M.mark(l.id,l.s,l.t,l.v||0);if(l.fin)M.H.get(l.id).end=1;}}
  room(){const h=innerHeight,small=h<=500||innerWidth<=600;return small?5:clamp(Math.floor((h-330)/this.list.dataset.h),4,14);}
  draw(){const g=this.g,R=g.race,m=g.S.board|0;this.el.hidden=!R||m===2||g.ui.cur==='result';if(this.el.hidden||!R.timing)return;const L=this.field(),run=R.state!=='count',me=L.findIndex(l=>l.me);
    const small=innerHeight<=500||innerWidth<=600,rh=small?23:28;this.list.dataset.h=rh;const n=Math.min(L.length,this.room());
    // too many for the screen: the leader, then those around you
    const a=L.length<=n?1:clamp(me-Math.floor((n-1)/2),1,L.length-n+1),show=[0];for(let i=a;i<a+n-1;i++)show.push(i);
    this.set(this.head,GAPS[m]);this.list.style.height=n*rh+'px';const seen=new Set();
    show.forEach((i,k)=>{const l=L[i];seen.add(l.id);let r=this.rows.get(l.id);if(!r){r=document.createElement('div');r.append(...['b','i','span','em'].map(t=>document.createElement(t)));this.list.append(r);this.rows.set(l.id,r);}
      const[p,c,nm,d]=r.children,y=`translateY(${k*rh}px)`;if(r.style.transform!==y)r.style.transform=y;const cl=(l.me?'me':l.pal?'pal':'')+(k===1&&i>1?' cut':'');if(r.className!==cl)r.className=cl;this.set(p,i+1);if(c.dataset.c!==l.c){c.dataset.c=l.c;c.style.background=l.c;}this.set(nm,l.n);
      const x=l.gap;this.set(d,l.out?'left':!run?'':m===1&&i===0?'Leader':m===0&&l.me?'':(x<0||x===0&&i<me&&m===0?'−':'+')+f(Math.abs(x)));});
    for(const[id,r]of this.rows)if(!seen.has(id)){r.remove();this.rows.delete(id);}}
  set(e,t){t=String(t);if(e.textContent!==t)e.textContent=t;}
}

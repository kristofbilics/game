// One multiplayer room: who is in it, who runs the race, and passing messages on. Knows nothing about the transport,
// so the same code runs on Cloudflare (worker.js) and on your own computer (../server.mjs).
// Car states start with '[' and are passed on unread, with the sender's number in front. Everything else is a small JSON message.
export const MAX=8;const clean=(s,n)=>String(s??'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,n);
const car=c=>{const o={id:clean(c?.id,12)};for(const k of['color','accent','rim'])if(/^#[0-9a-f]{6}$/i.test(c?.[k]))o[k]=c[k];o.finish=c?.finish==='matte'?'matte':'gloss';o.plate=clean(c?.plate,9);o.plateStyle=['eu','green','old'].includes(c?.plateStyle)?c.plateStyle:'eu';return o;};
// what the world is like for everybody in the room; anything odd keeps the old value
const TIMES=['morning','day','evening','night'],TRAFFIC=[0,.5,1,1.7],world=(q,o)=>({time:TIMES.includes(q?.time)?q.time:o.time,traffic:TRAFFIC.includes(q?.traffic)?q.traffic:o.traffic});
export class Room{
  constructor(now=()=>Date.now()){this.now=now;this.P=new Map();this.n=0;this.race=null;this.set=null;} // P: connection -> player
  all(m,not){const s=typeof m==='string'?m:JSON.stringify(m);for(const c of this.P.keys())if(c!==not)c.send(s);}
  list(){return[...this.P.values()].map(p=>({id:p.id,name:p.name,car:p.car,race:p.race,away:p.away}));}
  // host starts races, the runner's browser drives the computer opponents; both move on when that player leaves or hides the game
  roles(){const L=[...this.P.values()],f=a=>(a.find(p=>!p.away)||a[0])?.id??0;return{host:L.some(p=>p.id===this.host)?this.host:this.host=L[0]?.id??0,runner:f(L.filter(p=>p.race))};}
  // the current race: open while somebody still drives it; res: who finished (time) or gave up (time 0). It stays when they go back to free drive or leave the room
  open(){const R=this.race;return!!R&&([...this.P.values()].some(p=>p.race===R.id&&!R.res.get(p.id)?.time)||[...R.lost.values()].some(t=>t>this.now()));}
  quit(p){const R=this.race;if(R&&p.race===R.id&&!R.res.has(p.id))R.res.set(p.id,{id:p.id,name:p.name,car:p.car.id,time:0});p.race=0;}
  news(){const R=this.race;this.was=this.open();this.all({t:'room',players:this.list(),...this.roles(),set:this.set,race:R?{id:R.id,open:this.was,res:[...R.res.values()]}:null});}
  // returns an error text when the player cannot come in
  join(c,q){if(this.P.size>=MAX)return'full';if(!q.make&&!this.P.size)return'none';if(!this.P.size||!this.set)this.set=world(q.set,{time:'day',traffic:1});const p={id:++this.n,name:clean(q.name,16)||'Driver '+this.n,car:car(q.car),race:this.race&&q.race===this.race.id?q.race:0,away:false,key:clean(q.key,40),q:0,qt:this.now(),seen:this.now()};this.P.set(c,p);
    // the same browser as before (key): its old connection goes, and its result in this race moves along with the new number
    if(p.key)for(const w of this.P.values())if(w!==p&&w.key===p.key){if(!p.race)this.quit(w);w.race=0;w.seen=-1e9;}
    if(p.race&&p.key){const S=this.race.res,k=this.race.who.get(p.key),o=S.get(k);S.delete(k);if(o?.time)S.set(p.id,{...o,id:p.id});this.race.who.set(p.key,p.id);this.race.lost.delete(p.key);}
    c.send(JSON.stringify({t:'hi',id:p.id,now:this.now()}));this.news();if(p.race&&this.race.go)c.send(JSON.stringify({t:'go',id:p.race,at:this.race.go}));return null;} // q.race: back after a lost connection, still in that race
  leave(c){const p=this.P.get(c);if(!p)return;const R=this.race;if(R&&p.key&&p.race===R.id&&!R.res.has(p.id))R.lost.set(p.key,this.now()+6000);this.quit(p);this.P.delete(c);this.news();this.check();}
  // false: this connection misbehaves and should be closed
  message(c,s){const p=this.P.get(c),now=this.now();if(!p||typeof s!=='string'||s.length>24000)return false;p.seen=now;if(now-p.qt>2000){p.q=0;p.qt=now;}if(++p.q>120)return false;
    if(s[0]==='['){if(s.length<9000)this.all(p.id+s,c);return true;}
    let m;try{m=JSON.parse(s);}catch{return false;}if(!m||typeof m!=='object')return false;
    switch(m.t){
      case'ping':c.send(JSON.stringify({t:'pong',c:+m.c||0,now}));break;
      case'car':p.car=car(m.car);this.news();break;
      case'set':if(p.id===this.roles().host){const w=world(m,this.set);if(w.time!==this.set.time||w.traffic!==this.set.traffic){this.set=w;this.news();}}break; // only the host changes the world
      case'away':p.away=!!m.v;this.news();break;
      case'to':for(const[d,q]of this.P)if(q.id===m.id){d.send(JSON.stringify({t:'to',from:p.id,d:m.d}));break;}break;
      case'race':{if(p.id!==this.roles().host||!m.ev||!Array.isArray(m.ev.pts)||m.ev.pts.length>200)break;const id=(this.race?.id||now)+1,L=[...this.P.values()].filter(q=>!q.away);this.race={id,ready:new Set(),wait:new Set(L.map(q=>q.id)),t:now,go:0,res:new Map(),who:new Map(L.filter(q=>q.key).map(q=>[q.key,q.id])),lost:new Map()};for(const q of this.P.values())q.race=L.includes(q)?id:0;this.all({t:'race',id,ev:m.ev,o:{laps:m.o?.laps,diff:m.o?.diff,traffic:!!m.o?.traffic,time:world(m.o,this.set).time,density:this.set.traffic},ai:m.ai,grid:L.map(q=>q.id).sort(()=>Math.random()-.5)});this.news();break;}
      case'ready':if(this.race&&m.id===this.race.id){this.race.ready.add(p.id);this.check();}break;
      case'fin':if(this.race&&p.race===this.race.id&&p.race===m.id&&Number.isFinite(m.time)&&m.time>0&&!this.race.res.get(p.id)?.time){this.race.res.set(p.id,{id:p.id,name:p.name,car:p.car.id,time:m.time});this.all({t:'fin',id:p.id,race:p.race,time:m.time},c);this.news();}break;
      case'out':if(p.race&&p.race===m.id){this.quit(p);this.news();this.check();}break;
    }return true;}
  // everyone on the grid has loaded (or 20 s have passed): one start time for all
  check(){const R=this.race;if(!R||R.go||!this.P.size)return;const L=[...this.P.values()].filter(p=>p.race===R.id);if(!L.length){R.go=1;return;}if(L.every(p=>R.ready.has(p.id))||this.now()-R.t>20000){R.go=this.now()+4200;this.all({t:'go',id:R.id,at:R.go});}}
  // called every few seconds: late loaders, and connections that went silent
  tick(){this.check();if(this.was!==undefined&&this.was!==this.open())this.news();const now=this.now(),dead=[];for(const[c,p]of this.P)if(now-p.seen>75000)dead.push(c);return dead;}
}

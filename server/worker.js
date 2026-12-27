// Savaria Drive rooms on Cloudflare's free plan. Each room is one Durable Object; nothing is stored.
import {DurableObject} from 'cloudflare:workers';import {Room} from './room.js';
export class DriveRoom extends DurableObject{
  constructor(ctx,env){super(ctx,env);this.room=new Room();}
  fetch(req){const q=new URL(req.url).searchParams,[client,ws]=Object.values(new WebSocketPair());ws.accept();let info;try{info=JSON.parse(q.get('me')||'{}');}catch{}info||={};
    const c={send:s=>{try{ws.send(s);}catch{}}},R=this.room,err=R.join(c,{name:info.name,car:info.car,make:q.get('make')==='1',set:info.set,race:info.race,key:info.key});if(err){ws.close(4000,err);return new Response(null,{status:101,webSocket:client});}
    const bye=()=>{R.leave(c);if(!R.P.size){clearInterval(this.timer);this.timer=0;}};c.close=()=>{try{ws.close(4001,'closed');}catch{}bye();};
    ws.addEventListener('message',e=>{if(!R.message(c,e.data))c.close();});ws.addEventListener('close',bye);ws.addEventListener('error',bye);this.timer||=setInterval(()=>{for(const d of R.tick())d.close();},4000);
    return new Response(null,{status:101,webSocket:client});}
}
const local=o=>/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
export default{fetch(req,env){const u=new URL(req.url),m=u.pathname.match(/^\/room\/([A-Z0-9]{4,8})$/),o=req.headers.get('origin')||'';if(!m)return new Response('Savaria Drive room server is running.');if(req.headers.get('upgrade')!=='websocket')return new Response('WebSocket only',{status:426});if(o!==u.origin&&!local(o)&&!(env.ORIGINS||'').split(',').includes(o))return new Response('Not allowed from this site',{status:403});return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);}};

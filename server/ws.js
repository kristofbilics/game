// The small part of the WebSocket protocol the room needs, for running on your own computer without installing anything.
import {createHash} from 'crypto';
export function accept(req,sock,onText,onClose){
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');sock.setNoDelay(true);
  let buf=Buffer.alloc(0),parts=[],gone=false;const end=()=>{if(!gone){gone=true;onClose();}sock.destroy();};
  const send=(op,d)=>{if(gone||sock.destroyed)return;const n=d.length,h=n<126?Buffer.from([128|op,n]):n<65536?Buffer.from([128|op,126,n>>8,n&255]):null;if(h)sock.write(Buffer.concat([h,d]));};
  sock.on('data',b=>{buf=Buffer.concat([buf,b]);while(buf.length>=2){const op=buf[0]&15,fin=buf[0]&128;let n=buf[1]&127,o=2;if(!(buf[1]&128)||n===127)return end();if(n===126){if(buf.length<4)return;n=buf.readUInt16BE(2);o=4;}if(buf.length<o+4+n)return;const k=buf.subarray(o,o+4),d=Buffer.from(buf.subarray(o+4,o+4+n));for(let i=0;i<n;i++)d[i]^=k[i&3];buf=buf.subarray(o+4+n);
    if(op===8){send(8,d.subarray(0,2));return end();}if(op===9)send(10,d);else if(op===1||op===0){parts.push(d);if(parts.length>8)return end();if(fin){const t=Buffer.concat(parts).toString();parts=[];onText(t);if(gone)return;}}}});
  sock.on('close',end);sock.on('error',end);
  return{send:s=>send(1,Buffer.from(s)),close:(code=4001,why='')=>{const d=Buffer.alloc(2+Buffer.byteLength(why));d.writeUInt16BE(code);d.write(why,2);send(8,d);gone||(gone=true,onClose());sock.end();}};
}

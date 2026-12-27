// Phones and tablets: iOS ends a page that holds much more than a gigabyte, so there the big pictures are smaller and are kept only once, on the graphics chip.
// ?lite=1 or ?lite=0 in the address overrides the guess.
const q=typeof location==='undefined'?null:new URLSearchParams(location.search).get('lite');
export const LITE=q!==null?q==='1':typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches&&navigator.maxTouchPoints>0;
export const gpu={r:null}; // the renderer, once there is one
export const wipe=c=>{if(c.close)c.close();else c.width=c.height=0;}; // iOS keeps a canvas' memory until long after it is gone unless it is emptied
// a finished canvas texture: on phones shrunk by k, uploaded at once, and the canvas emptied
export function ship(t,k=1){if(!LITE||!gpu.r)return t;let c=t.image;if(k!==1){const o=document.createElement('canvas');o.width=Math.max(1,Math.round(c.width*k));o.height=Math.max(1,Math.round(c.height*k));const g=o.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,0,0,o.width,o.height);wipe(c);t.image=c=o;}t.needsUpdate=true;gpu.r.initTexture(t);wipe(c);return t;}

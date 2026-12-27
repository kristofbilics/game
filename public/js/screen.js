// Full screen (with a Home Screen hint where the browser has none) and the guards that stop a phone browser from selecting text, zooming or bouncing.
const D=document,E=D.documentElement,mm=q=>matchMedia(q).matches,ios=/iP(hone|ad|od)/.test(navigator.userAgent)||/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1;
let framed=true;try{framed=self!==top;}catch{}
const req=E.requestFullscreen||E.webkitRequestFullscreen,can=!!req&&!!(D.fullscreenEnabled??D.webkitFullscreenEnabled),app=navigator.standalone===true||(mm('(display-mode:standalone)')||mm('(display-mode:fullscreen)'))&&(!can||mm('(pointer:coarse)'));
const mode=app?'':can?'api':ios&&!framed?'hint':'';let last=-1e9;
const IN='M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',OUT='M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5';
const share='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
export const full={mode,get on(){return!!(D.fullscreenElement||D.webkitFullscreenElement);},get label(){return this.on?'Exit full screen':'Full screen';},
  // true while the browser is switching: a blur or Esc that comes with it is not the player leaving
  busy(){return performance.now()-last<1200;},
  // attributes for a button that switches full screen; hidden where it can do nothing
  get attr(){return`data-full${mode?'':' hidden'}`;},
  exit(){last=performance.now();try{const p=(D.exitFullscreen||D.webkitExitFullscreen).call(D);p&&p.catch(()=>{});}catch{}},
  toggle(){if(mode==='hint')return hint();if(mode!=='api')return;if(this.on)return this.exit();last=performance.now();try{Promise.resolve(req.call(E,{navigationUI:'hide'})).then(()=>{if(E.classList.contains('touch'))return screen.orientation?.lock?.('landscape');}).catch(()=>{});}catch{}}};
const paint=()=>{for(const b of D.querySelectorAll('[data-full]')){b.hidden=!mode||mode==='hint'&&'icon'in b.dataset;const t=b.querySelector('[data-t]')||b;if('icon'in b.dataset){b.setAttribute('aria-label',full.label);b.querySelector('path').setAttribute('d',full.on?OUT:IN);}else t.textContent=full.label;}};
for(const n of['fullscreenchange','webkitfullscreenchange'])D.addEventListener(n,()=>{last=performance.now();paint();});
D.addEventListener('click',e=>{if(e.target.closest?.('[data-full]'))full.toggle();});paint();
function hint(){D.getElementById('fshelp')?.remove();const s=D.createElement('section');s.id='fshelp';s.innerHTML=`<div class="sign" role="dialog" aria-modal="true" aria-label="Full screen"><h2>Full screen</h2><p>This browser has no full screen button for games. The Home Screen does it:</p><ol><li>Tap the Share button ${share}. In newer Safari it is behind the ••• button.</li><li>Choose Add to Home Screen.</li><li>Open Savaria Drive from your Home Screen.</li></ol><button class="btn go">Got it</button></div>`;s.onclick=e=>{if(e.target===s||e.target.closest('button'))s.remove();};D.body.append(s);s.querySelector('button').focus({preventScroll:true});}
// ---- touch
const touch=()=>E.classList.add('touch'),text=t=>t.closest?.('input,textarea');if(mm('(pointer:coarse)'))touch();
addEventListener('pointerdown',e=>{if(e.pointerType==='touch')touch();},true);
for(const n of['contextmenu','selectstart','dragstart'])D.addEventListener(n,e=>{if(!text(e.target.nodeType===1?e.target:e.target.parentElement||E))e.preventDefault();});
for(const n of['gesturestart','gesturechange','gestureend','dblclick'])D.addEventListener(n,e=>{if(!text(e.target))e.preventDefault();},{passive:false});
// the road view and the driving buttons take the whole touch; pointer events still arrive
for(const i of['gl','touch'])D.getElementById(i).addEventListener('touchstart',e=>{if(e.cancelable&&!e.target.closest('[data-full]'))e.preventDefault();},{passive:false});
// one finger may scroll a list, nothing else may move the page. Taps on buttons are left alone: iOS drops the click when their touchmove is cancelled.
const rolls=t=>{for(;t&&t!==D.body&&t!==E;t=t.parentElement)if(t.scrollHeight>t.clientHeight+1&&/auto|scroll/.test(getComputedStyle(t).overflowY))return true;return false;};
D.addEventListener('touchmove',e=>{if(!e.cancelable)return;const t=e.target;if(e.touches.length>1||!t.closest('button,a,label,summary,input')&&!rolls(t))e.preventDefault();},{passive:false});
// iOS can leave the page pushed up after the keyboard closes or the phone is turned
const home=()=>setTimeout(()=>{if(scrollX||scrollY)scrollTo(0,0);},80);D.addEventListener('focusout',home);addEventListener('orientationchange',home);
// prompts that name keys make no sense on a phone: the event prompt becomes a button
{const h=D.getElementById('hint'),b=D.getElementById('tenter');new MutationObserver(()=>{const m=/^(.*): press E to enter$/.exec(h.textContent);b.hidden=!m;if(m)b.textContent='Race: '+m[1];h.classList.toggle('keys-only',!!m||/^W A S D/.test(h.textContent));}).observe(h,{childList:true,characterData:true,subtree:true});}

/* The Broadcast Lab, for the whole site: one shelf of book spines, one for each page. The page that is open sits between its own
   spine and the next one; opening another slides the spines and lets that page out. Seven colours and no others, printed flat.
   On phones and narrow screens the same spines lie along the bottom. The pictures below are cut from paper. */
(function(){
'use strict';
const C={olive:'#4a4e48',putty:'#ece9e1',ink:'#1c1c1b',red:'#d94e28',amber:'#e8a838',blue:'#2b5b84',cream:'#f7f5ee',nickel:'#c9c6bd',glass:'#12130f'};
const SANS='Futura,Jost,"Century Gothic",sans-serif',FIG='"DIN Alternate",Barlow,"Arial Narrow",sans-serif';
const inkOn=c=>c===C.amber||c===C.nickel||c===C.cream||c===C.putty?C.ink:C.cream;
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const PAGES=[
  ['line','Timeline','/?view=timeline',C.red,'M1 9h3v5H1zM5 5h3v9H5zM9 2h3v12H9zM13 7h3v7h-3z'],
  ['live','Live','/live/',C.blue,'M8 1a5 5 0 0 1 5 5c0 3.600-5 9-5 9S3 9.600 3 6a5 5 0 0 1 5-5zM8 4.200a1.800 1.800 0 1 0 .01 0z'],
  ['play','Play','/play/',C.olive,'M1 3h9v4H1zM11 3h4v4h-4zM1 9h4v4H1zM6 9h9v4H6z'],
  ['about','About','/about/',C.nickel,'M8 1a3 3 0 1 0 .01 0zM2 15c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500z'],
  ['booking','Booking','/booking/',C.ink,'M1 3h14v1L8 9 1 4zM1 6l7 5 7-5v7H1z']];
const html=document.documentElement,LOOK=window.LOOK={C,SANS,FIG,inkOn,x:0,at:null,onpick:null,yearInk:y=>[C.red,C.amber,C.blue,C.olive,C.nickel,C.ink][((y-1997)%6+6)%6]};
const nav=document.createElement('nav');nav.id='shelf';nav.setAttribute('aria-label','Pages');
const S=PAGES.map(([id,name,href,c,d])=>{const a=document.createElement('a');a.className='spine';a.href=href;a.dataset.id=id;a.style.setProperty('--sp',c);a.style.setProperty('--on',inkOn(c));a.style.viewTransitionName='sp-'+id;
  a.innerHTML=`<svg class="sp-a" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 0l6 4-6 4z"/></svg><span>${name}</span><svg class="sp-m" viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`;nav.append(a);return a});
html.append(nav);
const wide=matchMedia('(min-width:901px) and (min-height:501px)');
const all=()=>S.filter(a=>!a.hidden),SW=()=>innerWidth<1200?27:29;
function lay(){
  const list=all(),k=list.findIndex(a=>a.dataset.id===LOOK.at),n=list.length,w=SW();
  list.forEach((a,i)=>{const left=k>=0&&i<=k;a.classList.toggle('l',left);if(i===k)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    a.style.left=wide.matches?(left?i*w:innerWidth-(n-i)*w)+'px':'';a.style.width=wide.matches?w+'px':''});
  const side=wide.matches&&!html.classList.contains('full');   /* Live in fullscreen has no spines beside it */
  LOOK.x=side?(k+1)*w:0;html.style.setProperty('--sl',LOOK.x+'px');html.style.setProperty('--sr',(side?(n-k-1)*w:0)+'px');html.classList.toggle('shelved',wide.matches);
}
LOOK.lay=lay;
/* Opening a page: the spines slide to where they now belong, and take the page along. */
LOOK.open=(id,quiet)=>{
  if(id===LOOK.at)return;const list=all(),was=list.map(a=>a.getBoundingClientRect().left),x0=LOOK.x;LOOK.at=id;lay();
  if(quiet||still||!wide.matches)return;const o={duration:dur(),easing:EASE};
  list.forEach((a,i)=>{const d=was[i]-a.getBoundingClientRect().left;if(Math.abs(d)>1)a.animate([{transform:`translateX(${d}px)`},{transform:'none'}],o)});
  if(document.body&&html.classList.contains('stage')&&x0!==LOOK.x)document.body.animate([{transform:`translateX(${x0-LOOK.x}px)`},{transform:'translateX(0)'}],o);
};
/* ---------------------------------------------------------------- from page to page
   A page is a sheet fixed to its spine. Opening one further along the shelf, its spine comes across and pulls the sheet out over the
   page before; going back, the sheet and its spine slide away again and the page beneath is there. On a phone the sheets move the same
   way, in the order of the tabs. The browser takes a picture of both pages (a view transition); this only says how the pictures move. */
const dur=()=>wide.matches?560:420,EASE='cubic-bezier(.45,.05,.22,1)',at2=id=>all().findIndex(a=>a.dataset.id===id);
LOOK.arrived=!!document.referrer&&document.referrer.startsWith(location.origin+'/')&&!(performance.getEntriesByType('navigation')[0]||{}).type?.startsWith('re');
function plan(from,to){
  const n=all().length,w=SW(),a=at2(from),b=at2(to),dir=b>a?'on':b<a?'back':'same',W=innerWidth;
  const clip=k=>wide.matches?`inset(0 ${(n-k-1)*w}px 0 ${(k+1)*w}px)`:'none';
  return{dir,a,b,d:wide.matches?W-n*w:W,clip:clip(Math.max(a,b))};
}
const byPath=p=>p==='/'?'line':(p.match(/^\/(live|play|about|booking)\//)||[])[1]||null;
addEventListener('pageswap',ev=>{const vt=ev.viewTransition;if(vt){vt.ready.catch(()=>{});vt.finished.catch(()=>{});vt.updateCallbackDone&&vt.updateCallbackDone.catch(()=>{})}try{sessionStorage.setItem('look.from',JSON.stringify({at:LOOK.at,t:Date.now(),leaf:!!leaf||!!LOOK.leafed}))}catch(e){}});
addEventListener('pagereveal',ev=>{
  const vt=ev.viewTransition;if(!vt)return;
  let from=null;try{const s=JSON.parse(sessionStorage.getItem('look.from'));if(s&&Date.now()-s.t<20000)from=s;}catch(e){}
  if(!from){let p='/';try{p=new URL(navigation.activation.from.url).pathname}catch(e){}from={at:byPath(p)}}
  const p=plan(from.at,LOOK.at);html.dataset.vt=from.leaf?'leaf':p.dir;html.style.setProperty('--vd',p.d+'px');html.style.setProperty('--vc',p.clip);
  const end=()=>{delete html.dataset.vt};vt.finished.then(end,end);if(!from.leaf)vt.ready.then(()=>hold(),()=>{});for(const k of['ready','updateCallbackDone'])if(vt[k])vt[k].catch(()=>{});
});
/* the slide waits for the new page to draw at an even pace (the timeline has all its covers to put up), so that none of it is skipped */
function hold(){
  const A=document.getAnimations().filter(a=>a.effect&&(a.effect.pseudoElement||'').startsWith('::view-transition'));if(!A.length)return;A.forEach(a=>a.pause());
  steady(()=>A.forEach(a=>a.play()));
}
function steady(then){
  let last=0,even=0,gone=false;const go=()=>{if(!gone){gone=true;then()}};
  const f=t=>{if(gone)return;even=last&&t-last<26?even+1:0;last=t;if(even>=4)go();else requestAnimationFrame(f)};requestAnimationFrame(f);setTimeout(go,150);
}
html.classList.toggle('arrived',LOOK.arrived);
/* hold the first picture until the page is whole, so that a sheet never comes out half printed */
if(LOOK.arrived){const l=document.createElement('link');l.rel='expect';l.href='#end';l.setAttribute('blocking','render');document.head.append(l)}
/* the pages next door are fetched quietly once this one has settled, and at once when a spine is touched, so that a click finds
   them waiting. (Not when the visitor saves data.) The files the admin changes are asked for anew every ten minutes. */
const stamp=LOOK.stamp=()=>Math.floor(Date.now()/6e5);
const NEAR={line:['/?view=timeline','/catalogue.js?t=','/archive.js?t=','/extra.js'],live:['/live/','/live/shows.js?t=','/look-map.js','/live/map.js'],play:['/play/','/play/api/songs.json'],about:['/about/','/r/release.css'],booking:['/booking/','/booking/config.js?t=','/booking/examples.js?t=']},had=new Map();
const get=(u,priority)=>{const w=u.endsWith('=')?u+stamp():u;if(!had.has(w))had.set(w,fetch(w,{priority}).then(r=>r.arrayBuffer()).catch(()=>had.delete(w)));return had.get(w)};
const warm=(id,p='high')=>id===LOOK.at||(navigator.connection||{}).saveData||!NEAR[id]?null:Promise.all(NEAR[id].map(u=>get(u,p)));
if(window.top===window){document.addEventListener('DOMContentLoaded',()=>setTimeout(async()=>{if((navigator.connection||{}).saveData)return;for(let i=0;i<4;i++)await Promise.all(Object.keys(NEAR).filter(k=>k!==LOOK.at&&NEAR[k][i]).map(k=>get(NEAR[k][i],'low')))},600));
  for(const t of['pointerover','pointerdown','focusin'])document.addEventListener(t,ev=>{const a=ev.target.closest&&ev.target.closest('#shelf [data-id]');if(a)warm(a.dataset.id)},{passive:true})}
/* Opening another page answers the click itself: its spine and an empty sheet in its colours come across straight away, and the
   page is opened behind them. When it is ready it takes the place of the sheet. Nothing waits for the network before it moves. */
const LEAF={line:C.cream,live:C.blue,play:C.putty,about:C.putty,booking:C.putty},QUICK='cubic-bezier(.3,.35,.15,1)';let leaf=null,home=null,goal=null,moves=[];
/* what a section looked like when it was last opened, map or timeline or picture, so that its sheet is not empty */
const small=()=>innerWidth+'x'+innerHeight;
const seen=id=>{try{const q=JSON.parse(sessionStorage.getItem('leaf.'+id));if(q&&q.v===small())return`<img alt="" src="${q.i}" style="left:${q.x}px;top:${q.y}px;width:${q.w}px;height:${q.h}px">`+(q.f?`<i style="height:${q.f}px"></i>`:'')}catch(e){}return''};
if(window.top===window){let still0=true;const no=()=>{still0=false};for(const t of['pointerdown','wheel','keydown'])addEventListener(t,no,{passive:true,once:true,capture:true});
  addEventListener('load',()=>setTimeout(()=>{const id=LOOK.at,cv=document.querySelector('canvas#map,canvas#world,canvas[data-pic]:not(#welcome *)');if(!still0||!id||leaf||!cv||scrollY||document.hidden)return;
    const q=cv.getBoundingClientRect();if(!q.width||q.top>innerHeight)return;const k=Math.min(1,1100/q.width),c=document.createElement('canvas');c.width=q.width*k;c.height=q.height*k;c.getContext('2d').drawImage(cv,0,0,c.width,c.height);const foot=document.getElementById('foot');
    c.toBlob(b=>{if(!b)return;const f=new FileReader();f.onload=()=>{try{sessionStorage.setItem('leaf.'+id,JSON.stringify({v:small(),i:f.result,x:q.left,y:q.top,w:q.width,h:q.height,f:id==='live'&&foot?innerHeight-foot.getBoundingClientRect().top:0}))}catch(e){}};f.readAsDataURL(b)},'image/webp',.72)},2200))}
LOOK.go=(id,href)=>{
  const leave=()=>LOOK.nav?LOOK.nav(goal[1]):location.assign(goal[1]),dress=()=>{const n=all().length,w=SW(),b=at2(goal[0]);leaf.style.background=LEAF[goal[0]];leaf.style.clipPath=wide.matches?`inset(0 ${(n-b-1)*w}px 0 ${(b+1)*w}px)`:'none';leaf.firstChild.style.paddingLeft=(wide.matches?(b+1)*w+16:12)+'px'};
  /* another one was chosen while the sheet was on its way, or while its page was awaited: the last choice counts */
  if(leaf){if(goal[0]===id)return;goal=[id,href];warm(id);if(leaf.done)leaf.done();return}
  goal=[id,href];
  dispatchEvent(new Event('look:leave'));warm(id);
  if(still||id===LOOK.at){leave();return}
  const n=all().length,w=SW(),a=at2(LOOK.at),b=at2(id),on=b>a,W=innerWidth,W0=wide.matches,d=W0?W-n*w:W,bar=document.getElementById('bar'),o={duration:W0?340:270,easing:QUICK,fill:'both'};
  home=LOOK.at;leaf=document.createElement('div');leaf.id='leaf';leaf.innerHTML='<div><b>gunnar tynes</b></div>'+seen(id);if(bar)leaf.firstChild.style.height=bar.offsetHeight+'px';
  dress();html.append(leaf);html.classList.add('sheet');
  const s=on?1:-1,move=[leaf.animate([{transform:`translateX(${d*s}px)`},{transform:'none'}],o)];
  if(W0)all().forEach((x,i)=>{if(on?i>a&&i<=b:i>b&&i<=a)move.push(x.animate([{transform:'none'},{transform:`translateX(${-d*s}px)`}],o))});
  else all().forEach((x,i)=>i===b?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current'));
  moves=move;let gone=false;const land=()=>{LOOK.at=goal[0];lay();dress();leave()},end=()=>{if(gone)return;gone=true;leaf.done=()=>{move.forEach(m=>m.finish());move.slice(1).forEach(m=>m.cancel());land()};LOOK.at=goal[0];leave()};
  /* the page is opened a little before the sheet has settled, so that it is there when it has */
  Promise.resolve(warm(id)).then(()=>{early=true;if(past)end()});let early=false,past=false;setTimeout(()=>{past=true;if(early)end()},o.duration*.8);
  move[0].finished.then(end,end);setTimeout(end,600);
};
/* the sheet is in its place when the page takes over from it */
addEventListener('pageswap',()=>{if(leaf)moves.forEach(m=>{try{m.finish()}catch(e){}})});
/* coming back with the browser's own Back, the page is as it was: without the sheet */
addEventListener('pageshow',ev=>{if(ev.persisted&&leaf){moves.forEach(m=>m.cancel());leaf.remove();leaf=null;html.classList.remove('sheet');LOOK.at=home||(/[?&]view=/.test(location.search)?'line':null);lay()}});
/* the same movement for a page laid on top of this one (Live, while music plays) */
LOOK.sheet=(el,id,out)=>{
  const p=plan(LOOK.at,id),done=()=>{html.classList.remove('sheet');el.style.clipPath='';el.style.transform=''};if(still||p.dir==='same')return Promise.resolve(done());
  const o={duration:dur(),easing:EASE,fill:'both'},s=p.dir==='on'?1:-1;html.classList.add('sheet');
  el.style.clipPath=wide.matches?p.clip:`inset(0 0 ${nav.offsetHeight}px 0)`;
  const k=[{transform:`translateX(${p.d*s}px)`},{transform:'none'}],move=[el.animate(out?k.slice().reverse():k,o)];
  if(wide.matches)all().forEach((a,i)=>{if(s>0?i>p.a&&i<=p.b:i>p.b&&i<=p.a){const q=[{transform:'none'},{transform:`translateX(${-p.d*s}px)`}];move.push(a.animate(out?q.reverse():q,o))}});
  move.forEach(m=>m.pause());steady(()=>move.forEach(m=>m.play()));
  return Promise.all(move.map(m=>m.finished)).then(()=>{if(out)el.style.visibility='hidden';move.forEach(m=>m.cancel());done()},done);
};
nav.addEventListener('click',ev=>{const a=ev.target.closest('.spine');if(!a||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey||ev.button)return;
  if(a.dataset.id===LOOK.at&&!LOOK.onpick){ev.preventDefault();return}
  if(LOOK.onpick&&LOOK.onpick(a.dataset.id,a.href)){ev.preventDefault();return}
  ev.preventDefault();LOOK.go(a.dataset.id,a.href)});
addEventListener('resize',lay);if(wide.addEventListener)wide.addEventListener('change',lay);
LOOK.at=html.dataset.page||null;lay();
/* requests may be closed in the admin: then there is no Booking spine */
const noBook=()=>{if(window.BOOKING&&!BOOKING.endpoint&&LOOK.at!=='booking'){S[S.length-1].hidden=true;lay();dispatchEvent(new Event('resize'))}};
if(window.BOOKING)noBook();else{const s=document.createElement('script');s.src='/booking/config.js';s.onload=noBook;document.head.append(s)}

/* ---------------------------------------------------------------- pictures cut from paper */
const poly=(g,c,...p)=>{g.fillStyle=c;g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fill()};
const dot=(g,c,x,y,r)=>{g.fillStyle=c;g.beginPath();for(let i=0;i<44;i++){const t=i/44*6.2832,q=r*(1+.012*Math.sin(i*2.7)+.009*Math.cos(i*5.1));g.lineTo(x+Math.cos(t)*q,y+Math.sin(t)*q)}g.closePath();g.fill()};
function dancer(g,c,x,y,s,m,skirt){g.save();g.translate(x,y);g.scale(s*m,s);
  dot(g,c,6,-92,9.5);poly(g,c,0,-84,9,-83,16,-76,11,-44,-8,-46,-7,-76);
  if(skirt)poly(g,c,-9,-50,12,-48,30,-14,6,-20,-32,-8);else poly(g,c,-9,-50,12,-48,14,-30,-10,-30);
  poly(g,c,-8,-34,3,-32,-8,0,-28,2,-28,-3,-17,-5);poly(g,c,3,-34,13,-34,27,-14,20,4,32,4,32,0,28,-1,36,-15);
  poly(g,c,12,-78,17,-72,40,-88,56,-84,57,-89,40,-95);poly(g,c,-7,-76,-5,-66,-26,-58,-34,-74,-39,-72,-29,-50,-4,-58);g.restore()}
const PIC={
  /* the number of releases in each year, with a sun that walks over them */
  line(g,w,h,t,o){g.fillStyle=C.red;g.fillRect(0,0,w,h);const n=o.counts||[],N=n.length||1,mx=Math.max(4,...n),b=h*.86,q=Math.min((w*.92)/N,(b-h*.12)/mx),x0=(w-q*N)/2,u=still?.62:(t/16)%1,sx=x0+u*q*N,yr=Math.min(N-1,Math.floor(u*N));
    dot(g,C.amber,sx,h*.4,h*.27);
    n.forEach((k,i)=>{for(let j=0;j<k;j++){g.fillStyle=i===yr?C.ink:C.cream;g.fillRect(x0+i*q+.6,b-(j+1)*q+.6,q-1.2,q-1.2)}});poly(g,C.ink,0,b+1,w,b+1,w,h,0,h)},
  /* the towns of the concerts, and the long way between them */
  live(g,w,h,t,o){g.fillStyle=C.blue;g.fillRect(0,0,w,h);const M=window.LOOKMAP;if(!M)return;const[a,b,lt,lb]=o.box||[-128,152,74,-2],k=o.home?Math.min(w/46,h/((lt-lb)*1.22)):Math.max(w/(b-a),h/((lt-lb)*1.22)),cx=(a+b)/2,cy=(lt+lb)/2,X=v=>w/2+(v-cx)*k,Y=v=>h/2-(v-cy)*k*1.22;
    g.fillStyle=C.putty;g.beginPath();for(const r of M.land){for(let i=0;i<r.length;i+=2)i?g.lineTo(X(r[i]),Y(r[i+1])):g.moveTo(X(r[0]),Y(r[1]));g.closePath()}g.fill();
    g.fillStyle=C.red;for(const[x,y,n]of M.towns){const r=(o.dot||1)*(1.3+Math.sqrt(n)*.42);g.beginPath();g.arc(X(x),Y(y),r,0,7);g.fill()}
    if(o.home){const p=[X(-21.9),Y(64.1)],q=[X(13.4),Y(52.5)];g.strokeStyle=C.amber;g.lineWidth=5;g.beginPath();g.moveTo(...p);g.quadraticCurveTo((p[0]+q[0])/2,Math.min(p[1],q[1])-h*.16,...q);g.stroke();dot(g,C.ink,...p,11);dot(g,C.amber,...p,5);dot(g,C.ink,...q,11);dot(g,C.amber,...q,5);return}
    const R=M.route,s=still?6.5:t/2.6%(R.length-1),i=Math.floor(s),f=Math.min(1,(s-i)*1.5),e=f<.5?2*f*f:1-2*(1-f)*(1-f);g.lineWidth=2.5;g.strokeStyle=C.amber;g.lineJoin='round';
    const leg=(j,e)=>{const A=R[j],B=R[j+1];if(Math.abs(A[0]-B[0])>180)return[X(B[0]),Y(B[1])];const x1=X(A[0]),y1=Y(A[1]),x2=X(B[0]),y2=Y(B[1]),mx=(x1+x2)/2,my=(y1+y2)/2-Math.hypot(x2-x1,y2-y1)*.2;let x=x1,y=y1;g.beginPath();g.moveTo(x1,y1);for(let q=1;q<=16;q++){const v=q/16*e,m=1-v;x=m*m*x1+2*m*v*mx+v*v*x2;y=m*m*y1+2*m*v*my+v*v*y2;g.lineTo(x,y)}g.stroke();return[x,y]};
    for(let j=Math.max(0,i-3);j<i;j++)leg(j,1);const p=leg(i,e);dot(g,C.ink,...p,7);dot(g,C.amber,...p,4)},
  /* two dance along the keys */
  play(g,w,h,t,o){g.fillStyle=C.olive;g.fillRect(0,0,w,h);const s=Math.min(w/190,h/178),cx=w/2,fl=h*.78,step=still?0:Math.floor(t/1.1)%2,lift=j=>(j===step?-5*s:0);
    dot(g,C.amber,cx+10*s,fl-66*s,68*s);poly(g,C.ink,0,fl+2,w,fl-3*s,w,h,0,h);
    for(let i=0;i*17*s<w+20;i++){poly(g,C.cream,i*17*s+2,fl+9*s,i*17*s+15*s,fl+8*s,i*17*s+14*s,h,i*17*s+1,h);if(i%7!==2&&i%7!==6)poly(g,C.ink,i*17*s+11*s,fl+6*s,i*17*s+21*s,fl+6*s,i*17*s+20*s,fl+(h-fl)*.62,i*17*s+12*s,fl+(h-fl)*.62)}
    dancer(g,C.red,cx-34*s,fl+lift(0),s*1.05,1,true);dancer(g,C.cream,cx+54*s,fl+lift(1),s*1.08,-1,false)},
  record(g,w,h,t,o){g.fillStyle=C.amber;g.fillRect(0,0,w,h);const r=Math.min(w,h)*.42,x=w/2,y=h/2;dot(g,C.ink,x,y,r);g.strokeStyle='#3a3a37';g.lineWidth=1.5;for(let i=0;i<5;i++){g.beginPath();g.arc(x,y,r*(.5+i*.1),0,7);g.stroke()}dot(g,C.red,x,y,r*.36);const a=still?.6:t*.9;poly(g,C.cream,x,y,x+Math.cos(a)*r*.36,y+Math.sin(a)*r*.36,x+Math.cos(a+.7)*r*.36,y+Math.sin(a+.7)*r*.36);dot(g,C.amber,x,y,r*.05)},
  /* a letter on its way */
  booking(g,w,h,t,o){g.fillStyle=C.amber;g.fillRect(0,0,w,h);const s=Math.min(w/300,h/190),cx=w/2,cy=h*.53;dot(g,C.red,cx+74*s,cy-34*s,58*s);poly(g,C.ink,0,h*.86,w,h*.82,w,h,0,h);
    g.save();g.translate(cx,cy);g.rotate(-.07);poly(g,C.cream,-92*s,-52*s,92*s,-54*s,94*s,54*s,-90*s,56*s);poly(g,C.putty,-90*s,56*s,-6*s,-6*s,6*s,-6*s,94*s,54*s);poly(g,C.blue,-92*s,-52*s,92*s,-54*s,2*s,18*s);g.restore()}
};
/** Draws a page's picture in a canvas and keeps it moving, slowly, for as long as it can be seen. */
LOOK.picture=(cv,name,o={})=>{
  const g=cv.getContext('2d');let last=0,seen=true;
  const paint=t=>{const d=Math.min(2,devicePixelRatio||1),w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;const pw=Math.round(w*d),ph=Math.round(h*d);if(cv.width!==pw||cv.height!==ph){cv.width=pw;cv.height=ph}g.setTransform(d,0,0,d,0,0);PIC[name](g,w,h,t,o)};
  if(window.IntersectionObserver)new IntersectionObserver(e=>{seen=e[e.length-1].isIntersecting}).observe(cv);
  const tick=now=>{if(seen&&now-last>40&&cv.clientWidth&&!(cv.closest('.out'))){last=now;paint(now/1000)}requestAnimationFrame(tick)};
  paint(4);if(!still&&!o.still)requestAnimationFrame(tick);else addEventListener('resize',()=>paint(4));return()=>paint(4)};
const go=()=>document.querySelectorAll('canvas[data-pic]').forEach(cv=>LOOK.picture(cv,cv.dataset.pic,{still:cv.dataset.still!=null,...(cv.dataset.box?{box:cv.dataset.box.split(',').map(Number)}:{}),home:cv.dataset.home!=null}));
if(document.readyState==='loading')addEventListener('DOMContentLoaded',go);else go();
})();

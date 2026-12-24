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
const html=document.documentElement,LOOK=window.LOOK={C,SANS,FIG,inkOn,x:0,at:null,onpick:null,yearInk:y=>[C.red,C.olive,C.amber,C.ink,C.blue][((y-1997)%5+5)%5]};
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
LOOK.open=(id,quiet,how)=>{
  if(id===LOOK.at)return;const list=all(),was=list.map(a=>a.getBoundingClientRect().left),x0=LOOK.x;LOOK.at=id;lay();
  if(quiet||still||!wide.matches)return;const o=how?how.o:{duration:dur(),easing:EASE},keep=a=>{if(how)how.run.push(a)};   /* how: whoever asked keeps the movements in step with something else */
  list.forEach((a,i)=>{const d=was[i]-a.getBoundingClientRect().left;if(Math.abs(d)>1)keep(a.animate([{transform:`translateX(${d}px)`},{transform:'none'}],o))});
  if(document.body&&html.classList.contains('stage')&&x0!==LOOK.x)keep(document.body.animate([{transform:`translateX(${x0-LOOK.x}px)`},{transform:'translateX(0)'}],o));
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
/* One of two who waltz round each other. The figure is worked out in the round (f: towards the partner, l: along the circle, y: up) and
   seen from the front, so it turns as a body does. a: where on the circle it is; three strides to a turn, and a foot that is down stays down. */
function waltz(a,who){
  const R=27,ca=Math.cos(a),sa=Math.sin(a),beat=a*3+(who?Math.PI*3:0),bob=1.6*Math.cos(beat*2),
    P=(f,l,y)=>{const r=R-f;return[r*ca+l*sa,-y+(r*sa-l*ca)*.1,r*sa-l*ca]},
    foot=k=>{const c=((-beat/(2*Math.PI)+k*.5)%1+1)%1,S=R*Math.PI/6*1;let l,y=0;if(c<.5)l=S*(1-4*c);else{const v=(c-.5)*2,e=v*v*(3-2*v);l=-S+2*S*e;y=11*Math.sin(Math.PI*v)}return{f:k?5:-3,l,y}},
    F=[foot(0),foot(1)],hip=46+bob,neck=80+bob,sway=2.5*Math.sin(beat),lean=-6;
  const limb=(g,c,p,q,u,v)=>{const x=q[0]-p[0],y=q[1]-p[1],m=Math.hypot(x,y)||1,X=-y/m,Y=x/m;g.fillStyle=c;g.beginPath();g.arc(p[0],p[1],u,0,7);g.fill();g.beginPath();g.arc(q[0],q[1],v,0,7);g.fill();poly(g,c,p[0]+X*u,p[1]+Y*u,q[0]+X*v,q[1]+Y*v,q[0]-X*v,q[1]-Y*v,p[0]-X*u,p[1]-Y*u)};
  const H=P(lean*.4,sway*.3,hip),N=P(lean,sway,neck),D=P(lean-1,sway*1.3,neck+14);
  const arm=(g,c,b,h)=>{const A=P(lean+1,sway+b*7,neck-5),B=P(...h[0]),C2=P(...h[1]);limb(g,c,A,B,3.6,3);limb(g,c,B,C2,3,2.3);dot(g,c,C2[0],C2[1],3)};
  return{who,z:R*sa,
    /* the arm to the partner is drawn apart from the body, see play */
    hold(g,c){arm(g,c,1,[[R*.42,7,neck+1],[R,who?-1:1,neck+9+2*Math.sin(beat)]])},
    feet:F.map(q=>{const p=P(q.f,q.l,q.y);return[p[0],p[1],p[2],q.y]}),draw(g,c){
    F.forEach((q,k)=>{const A=P(0,(k?2:-2)+sway*.3,hip),kf=(q.f+0)/2+5+q.y*.45,K=P(kf,q.l*.5+(k?1:-1),(hip+q.y)/2+1),E=P(q.f,q.l,q.y+3);limb(g,c,A,K,5.6,4);limb(g,c,K,E,4,2.4);limb(g,c,E,P(q.f+8,q.l,q.y+1.6-q.y*.25),2.4,1.7)});
    /* the free arm trails out behind; the other holds the partner's hand, high in the middle */
    arm(g,c,-1,[[-15,-9-sway,neck-17],[-29,-4-sway*2,neck-3+4*Math.sin(beat)]]);
    const ux=N[0]-H[0],uy=N[1]-H[1];poly(g,c,N[0]-9,N[1]+1,N[0]-4,N[1]-3,N[0]+4,N[1]-3,N[0]+9,N[1]+1,H[0]+7,H[1]-6,H[0]+8.5,H[1]+4,H[0]-8.5,H[1]+4,H[0]-7,H[1]-6);
    if(!who){/* the skirt swings out against the turn */const w1=25,dr=P(-3,-9-sway*1.4,hip-27),y=dr[1],q=k=>2.2*Math.sin(beat*2+k*2.1);g.fillStyle=c;g.beginPath();g.moveTo(H[0]-7,H[1]-6);g.lineTo(H[0]+7,H[1]-6);g.quadraticCurveTo(H[0]+10,H[1]+8,dr[0]+w1,y+q(0));for(let k=1;k<=4;k++)g.quadraticCurveTo(dr[0]+w1-(k-.5)*w1/2,y+5+q(k),dr[0]+w1-k*w1/2,y+(k<4?1.5:0)+q(k)*.6);g.quadraticCurveTo(H[0]-10,H[1]+8,H[0]-7,H[1]-6);g.closePath();g.fill()}
    limb(g,c,N,D,3.4,3.4);dot(g,c,D[0],D[1],9.3)}}}
const PIC={
  /* the number of releases in each year; sun and moon go round and round behind them, always opposite each other */
  line(g,w,h,t,o){const n=o.counts||[],N=n.length||1,mx=Math.max(4,...n),b=h*.86,q=Math.min((w*.92)/N,(b-h*.12)/mx),x0=(w-q*N)/2,R=h*.25,a=still?-.55:t/20*Math.PI*2-1.2,
      day=.5+.5*Math.max(-1,Math.min(1,Math.cos(a)*2.2)),e=day*day*(3-2*day),mix=(p,r)=>`rgb(${p.map((v,i)=>Math.round(r[i]+(v-r[i])*e))})`,at=k=>[w/2+Math.sin(k)*w*.42,b+R*.3-Math.cos(k)*(b+R*.3-h*.4)];
    g.fillStyle=mix([217,78,40],[27,40,56]);g.fillRect(0,0,w,h);
    const S=at(a),M=at(a+Math.PI);dot(g,C.amber,...S,R);dot(g,C.cream,...M,R*.8);for(const[u,v,r]of[[-.3,-.3,.27],[.24,-.44,.13],[.36,.06,.21],[-.18,.34,.17],[-.56,.14,.1]])dot(g,C.nickel,M[0]+u*R*.8,M[1]+v*R*.8,r*R*.8);
    /* the light falls on the years it passes over */
    const lx=(Math.cos(a)>0?S:M)[0],ink=[28,28,27],hi=[232,168,56],up=Math.min(1,Math.abs(Math.cos(a))*3);
    n.forEach((k,i)=>{const c=x0+(i+.5)*q,f=Math.max(0,1-Math.abs(c-lx)/(q*1.6))*up,to=e>.5?ink:hi,z=[247,245,238].map((v,j)=>Math.round((v+(to[j]-v)*f)*(1-(1-e)*.16*(1-f))));g.fillStyle=`rgb(${z})`;for(let j=0;j<k;j++)g.fillRect(x0+i*q+.6,b-(j+1)*q+.6,q-1.2,q-1.2)});poly(g,C.ink,0,b+1,w,b+1,w,h,0,h)},
  /* the towns of the concerts, and the long way between them: Europe close up, from Ireland to Poland and down to Rome */
  live(g,w,h,t,o){g.fillStyle=C.blue;g.fillRect(0,0,w,h);const M=window.LOOKMAP;if(!M)return;const near=!o.box&&!o.home,st=near?1.5:1.22,[a,b,lt,lb]=o.box||(near?[-12,28.5,59.2,41]:[-128,152,74,-2]),k=o.home?Math.min(w/46,h/((lt-lb)*st)):Math.max(w/(b-a),h/((lt-lb)*st)),cx=(a+b)/2,cy=(lt+lb)/2,X=v=>w/2+(v-cx)*k,Y=v=>h/2-(v-cy)*k*st;
    /* the map itself is drawn once */
    const key=[w,h,g.canvas.width].join(),out=g;let m=o.map;if(!m||m.key!==key){m=o.map=document.createElement('canvas');m.key=key;m.width=out.canvas.width;m.height=out.canvas.height;g=m.getContext('2d');g.setTransform(m.width/w,0,0,m.height/h,0,0);g.fillStyle=C.blue;g.fillRect(0,0,w,h);
    g.fillStyle=C.putty;g.beginPath();for(const r of near&&M.europe||M.land){for(let i=0;i<r.length;i+=2)i?g.lineTo(X(r[i]),Y(r[i+1])):g.moveTo(X(r[0]),Y(r[1]));g.closePath()}g.fill();
    g.fillStyle=C.red;for(const[x,y,n]of M.towns){const r=(o.dot||1)*(near?Math.min(1,.35+w/400):1)*(1.3+Math.sqrt(n)*.42);g.beginPath();g.arc(X(x),Y(y),r,0,7);g.fill()}
    g=out}g.drawImage(m,0,0,w,h);
    if(o.home){const p=[X(-21.9),Y(64.1)],q=[X(13.4),Y(52.5)];g.strokeStyle=C.amber;g.lineWidth=5;g.beginPath();g.moveTo(...p);g.quadraticCurveTo((p[0]+q[0])/2,Math.min(p[1],q[1])-h*.16,...q);g.stroke();dot(g,C.ink,...p,11);dot(g,C.amber,...p,5);dot(g,C.ink,...q,11);dot(g,C.amber,...q,5);return}
    /* a tour that never ends: the towns in the picture, one after the other, and from the last on to the first. The line behind it is let in as it goes. */
    const e=w<200?4:8,R=o.way&&o.way.key===key?o.way:o.way=M.route.filter(p=>X(p[0])>e&&X(p[0])<w-e&&Y(p[1])>e&&Y(p[1])<h-e).filter((p,i,l)=>{const q=l[(i+1)%l.length];return p[0]!==q[0]||p[1]!==q[1]});R.key=key;const L=R.length;if(L<2)return;
    const s=still?6.5:t/2.4%L,i=Math.floor(s),f=Math.min(1,(s-i)*1.3),P=i+f*f*f*(f*(f*6-15)+10),T=P-2.6;g.lineWidth=w<200?1.8:2.5;g.strokeStyle=C.amber;g.lineCap='round';
    const at=v=>{const j=Math.floor(v),u=v-j,A=R[(j%L+L)%L],B=R[((j+1)%L+L)%L],x1=X(A[0]),y1=Y(A[1]),x2=X(B[0]),y2=Y(B[1]),mx=(x1+x2)/2,my=(y1+y2)/2-Math.hypot(x2-x1,y2-y1)*.2,m=1-u;return[m*m*x1+2*m*u*mx+u*u*x2,m*m*y1+2*m*u*my+u*u*y2]};
    const K=52;let z=at(T);for(let q=1;q<=K;q++){const y=at(T+(P-T)*q/K);g.globalAlpha=Math.min(1,q/K*2.2);g.beginPath();g.moveTo(...z);g.lineTo(...y);g.stroke();z=y}g.globalAlpha=1;const v=w<200?.75:1;dot(g,C.ink,...z,7*v);dot(g,C.amber,...z,4*v)},
  /* two dance along the keys */
  play(g,w,h,t,o){g.fillStyle=C.olive;g.fillRect(0,0,w,h);const s=Math.min(w/190,h/178),cx=w/2,fl=h*.78,a=still?-.35:-t/9*Math.PI*2;
    dot(g,C.amber,cx+4*s,fl-66*s,68*s);
    const two=[waltz(a,0),waltz(a+Math.PI,1)],B=1.13,feet=two.flatMap(d=>d.feet.map(q=>[q[0]*B,0,0,q[3]]));
    /* every step (one each second and a half, from both dancers) sends a wave out through the piano, to both sides. up(x): how high it stands there */
    const src=[],ss=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};for(let n=Math.floor(t/1.5),m=0;m<9;m++,n--){const T=t-n*1.5,b=-n*1.5/9*Math.PI*2,k=((n%2)+2)%2,A=3*ss(T/.8)*Math.exp(-T/7)*ss((13-T)/3);for(const q of[0,Math.PI])src.push([((27-(k?5:-3))*Math.cos(b+q)+14.14*Math.sin(b+q))*B,T*36,A])}
    const up=X=>{const x=(X-cx)/s;let y=0;for(const[x0,r,A]of src){const u=Math.abs(x-x0)-r;if(u<90&&u>-90)y+=A*Math.cos(u*.116)*Math.exp(-u*u/1100)}return y*(.2+.8*ss((Math.abs(x)-30)/45))},top=X=>fl+2-X/w*(2+3*s)-up(X)*s;
    g.fillStyle=C.ink;g.beginPath();g.moveTo(0,h);for(let X=0;X<w+6;X+=6)g.lineTo(X,top(X));g.lineTo(w,h);g.closePath();g.fill();
    /* the keys ride on it, warm where it is high, and give way under the feet */
    for(let i=0;i*17*s<w+20;i++){const X0=i*17*s,mid=(X0+8*s-cx)/s,p=Math.max(0,...feet.map(q=>Math.max(0,1-Math.abs(q[0]-mid)/12)*Math.max(0,1-q[3]/5)))*3*s,edge=3.4*s,l=top(X0+2)+edge+p,r=top(X0+15*s)+edge+p,z=.85*ss((up(X0+8*s)-.65)/3.27),ink=`rgb(${[247,245,238].map((v,j)=>Math.round(v+([232,168,56][j]-v)*z))})`;
      poly(g,ink,X0+2,l,X0+15*s,r,X0+14*s,h,X0+1,h);if(i%7!==2&&i%7!==6){const L=top(X0+11*s),Q=top(X0+21*s),n=(h-fl)*.6;poly(g,C.ink,X0+11*s,L+1,X0+21*s,Q+1,X0+20*s,fl+n+(Q-fl)*.6,X0+12*s,fl+n+(L-fl)*.6)}}
    g.save();g.translate(cx,fl);g.scale(s*B,s*B);/* the one behind, the joined arms, the one in front. The arms keep one order, so nothing flips when the two change places */
    const ink=d=>d.who?C.cream:C.red,[back,front]=two[0].z<two[1].z?two:[two[1],two[0]];back.draw(g,ink(back));two.forEach(d=>d.hold(g,ink(d)));front.draw(g,ink(front));g.restore()},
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
  const tick=now=>{if(seen&&now-last>12&&cv.clientWidth&&!(cv.closest('.out'))){last=now;paint(now/1000)}requestAnimationFrame(tick)};
  paint(4);if(!still&&!o.still)requestAnimationFrame(tick);else addEventListener('resize',()=>paint(4));return()=>paint(4)};
const go=()=>document.querySelectorAll('canvas[data-pic]').forEach(cv=>LOOK.picture(cv,cv.dataset.pic,{still:cv.dataset.still!=null,...(cv.dataset.box?{box:cv.dataset.box.split(',').map(Number)}:{}),home:cv.dataset.home!=null}));
if(document.readyState==='loading')addEventListener('DOMContentLoaded',go);else go();
})();

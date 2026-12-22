/* Shared by every admin page: the top bar, "unsaved changes", the question box, search without accents, and saving to GitHub for new pages. */
'use strict';
const Shell=(()=>{
  const REPO='gunnitynes/gunnartynes-site',BRANCH='main';
  const q=new URLSearchParams(location.search).get('api');
  /* A test server can stand in for GitHub, but only on this computer. */
  const testApi=q&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?q:'',API=testApi||'https://api.github.com';
  const keep=u=>testApi&&!/^\.\.\//.test(u)?u.replace(/(#|$)/,(m)=>(u.includes('?')?'&':'?')+'api='+encodeURIComponent(testApi)+m):u;
  const PAGES=[['releases','./','Releases'],['concerts','concerts.html','Concerts'],['booking','booking.html','Booking'],['archive','archive.html','Archive'],['plugins','../DSP/admin/','Plugins']];
  function nav(cur,view){
    const h=document.createElement('header');h.id='top';
    h.innerHTML=`<a class="home" href="${keep('./')}">Admin</a><nav aria-label="Admin pages">${PAGES.map(([k,u,t])=>`<a href="${keep(u)}"${k===cur?' aria-current="page"':''}>${t}</a>`).join('')}</nav><a class="out" href="${view}" target="_blank" rel="noopener">See it on the site ↗</a>`;
    document.body.prepend(h);
  }

  /* ---- unsaved changes ---- */
  let dirty=false;
  function mark(v){dirty=v;const b=document.querySelector('#saveBar');let n=document.querySelector('#dirtyNote');if(!v){if(n)n.remove();return}if(b&&!n){n=document.createElement('span');n.id='dirtyNote';n.textContent='Not saved yet';const s=b.querySelector('#saveBtn');s?s.after(n):b.prepend(n)}}
  const touch=()=>mark(true),clean=()=>mark(false);
  document.addEventListener('input',e=>{if(e.target.closest('#form')&&!e.target.closest('[data-free]'))touch()});
  document.addEventListener('change',e=>{if(e.target.closest('#form')&&!e.target.closest('[data-free]')&&e.target.type!=='file')touch()});
  addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
  addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){const f=document.querySelector('#form');if(f&&!f.hidden){e.preventDefault();f.requestSubmit()}}
    else if(e.key==='/'&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)){const s=document.querySelector('#q');if(s){e.preventDefault();s.focus()}}
  });
  function ask(text,yes,no='Cancel',danger=true){
    return new Promise(done=>{
      let d=document.querySelector('#ask');if(d)d.remove();
      d=document.createElement('dialog');d.id='ask';const p=document.createElement('p');p.textContent=text;
      const r=document.createElement('div'),a=document.createElement('button'),b=document.createElement('button');
      a.type=b.type='button';a.id='keep';a.textContent=no;b.id='sure';b.textContent=yes;b.className=danger?'danger':'solid';r.append(a,b);d.append(p,r);document.body.append(d);
      const end=v=>{d.close();d.remove();done(v)};a.onclick=()=>end(false);b.onclick=()=>end(true);d.addEventListener('cancel',e=>{e.preventDefault();end(false)});
      d.showModal();a.focus();
    });
  }
  /* Anything that would throw edits away goes through here first. */
  async function leave(fn){if(dirty&&!await ask('You have changes here that are not saved. Leave without saving them?','Leave without saving','Keep editing'))return;clean();fn()}

  /* "hjaltalin" finds Hjaltalín, "thorey" finds Þórey */
  const fold=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ð/g,'d').replace(/þ/g,'th').replace(/æ/g,'ae').replace(/ø/g,'o');

  /* ---- GitHub, for pages that keep small text files ---- */
  const key=()=>{try{return localStorage.getItem('gt.key')||''}catch(e){return ''}};   /* read each time: signing in happens after this file has loaded */
  const repo=p=>`/repos/${REPO}${p}`;
  async function gh(path,opt={}){
    const r=await fetch(API+path,{method:opt.method||'GET',cache:'no-store',headers:{Authorization:'Bearer '+key(),Accept:opt.raw?'application/vnd.github.raw+json':'application/vnd.github+json',...(opt.body?{'Content-Type':'application/json'}:{})},body:opt.body?JSON.stringify(opt.body):undefined});
    if(!r.ok){const e=new Error('GitHub answered '+r.status);e.status=r.status;throw e}
    return opt.raw?r.text():r.json();
  }
  const read=(file,ref=BRANCH)=>gh(repo(`/contents/${file}?ref=${ref}`),{raw:true});
  /* One save is one commit. The files are read again first, and change(texts) builds the new ones on top of what is there now. */
  async function commit(files,change,message,attempt=0){
    const base=(await gh(repo(`/git/ref/heads/${BRANCH}`))).object.sha,at=await gh(repo(`/git/commits/${base}`));
    const now=Object.fromEntries(await Promise.all(files.map(async f=>[f,await read(f,base)]))),next=change(now),tree=[];
    for(const f of files)if(next[f]!==now[f])tree.push({path:f,mode:'100644',type:'blob',sha:(await gh(repo('/git/blobs'),{method:'POST',body:{content:next[f],encoding:'utf-8'}})).sha});
    if(!tree.length)return next;
    const t=await gh(repo('/git/trees'),{method:'POST',body:{base_tree:at.tree.sha,tree}});
    const c=await gh(repo('/git/commits'),{method:'POST',body:{message,tree:t.sha,parents:[base]}});
    try{await gh(repo(`/git/refs/heads/${BRANCH}`),{method:'PATCH',body:{sha:c.sha}})}
    catch(e){if(attempt<2&&(e.status===422||e.status===409))return commit(files,change,message,attempt+1);throw e}
    return next;
  }
  function friendly(e){
    if(e.status===401)return 'GitHub rejected the access key. It may have expired, so create a new one on the Releases page.';
    if(e.status===403||e.status===404)return 'This key can\'t write to the repository. Check that it has Contents set to Read and write.';
    if(e instanceof TypeError&&/fetch|load|network/i.test(e.message))return 'Couldn\'t reach GitHub. Check your connection and try again. Nothing was saved.';
    return e.message;
  }
  let timer=0,watching=0;
  function status(msg,kind,sticky){const s=document.querySelector('#status');s.textContent=msg;s.className='show '+(kind||'');clearTimeout(timer);if(!sticky)timer=setTimeout(()=>{s.className=''},7000)}
  async function watch(texts){
    const mine=++watching,t0=Date.now();status('Saved. Going live, usually within two minutes…','',true);
    while(Date.now()-t0<300000){await new Promise(r=>setTimeout(r,6000));if(mine!==watching)return;
      try{const live=await Promise.all(Object.keys(texts).map(async f=>await(await fetch('../'+f+'?t='+Date.now(),{cache:'no-store'})).text()===texts[f]));if(live.every(Boolean)){status('Live on the site.','ok');return}}catch(e){}}
    if(mine===watching)status('Saved, but still not live after five minutes. It should appear soon.');
  }
  return{nav,keep,touch,clean,leave,ask,fold,gh,repo,read,commit,friendly,status,watch,BRANCH,get token(){return key()},get dirty(){return dirty}};
})();

/* one preview at a time: the Listen button plays the first one, a track with a preview plays when tapped */
(function(){const a=new Audio();a.preload='none';let on=null;const btn=document.getElementById('play');
  function sync(){if(btn){const p=!a.paused&&a.src===btn.dataset.src;btn.querySelector('.i').textContent=!a.paused?'❚❚':'▶'}document.querySelectorAll('.tracks li').forEach(li=>li.classList.toggle('on',!a.paused&&li.dataset.src===a.src))}
  /* the lock screen shows the track, the artist and the cover */
  function info(src){if(!navigator.mediaSession||!window.MediaMetadata)return;const q=s=>{const n=document.querySelector(s);return n?n.textContent.trim():''},li=[...document.querySelectorAll('.tracks li')].find(l=>l.dataset.src===src),c=document.querySelector('.cov img');
    try{navigator.mediaSession.metadata=new MediaMetadata({title:li?li.querySelector('.t').textContent:q('h2'),artist:q('.artist'),album:q('h2'),artwork:c?[{src:c.src}]:[]})}catch(e){}}
  function play(src){if(a.src===src&&!a.paused){a.pause();return}if(a.src!==src)a.src=src;info(src);a.play().catch(()=>{})}
  if(btn)btn.onclick=()=>{if(!a.paused){a.pause();return}play(a.src&&a.src!==location.href?a.src:btn.dataset.src)};
  document.querySelectorAll('.tracks li[data-src]').forEach(li=>li.onclick=()=>play(li.dataset.src));
  ['play','pause','ended'].forEach(k=>a.addEventListener(k,sync));
})();

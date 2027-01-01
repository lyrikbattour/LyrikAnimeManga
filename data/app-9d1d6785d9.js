
(function(){
  var $=function(id){return document.getElementById(id);};
  var esc=function(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');};
  var SITE='https://animedexfr.fr';
  var PIXABAY_KEY='58412808-bbad0d945606888a676944cc3'; /* <-- colle ici ta clé API Pixabay (gratuite) */
  var C=window.mxCust||{};
  function toast(t,x,f){ if(C.showToast) C.showToast(t,x,f); }

  /* =============== APERÇU DU FOND =============== */
  var pb=document.createElement('div'); pb.id='mx-peek-bar'; pb.innerHTML='<span>Voile</span><input type="range" id="mx-peek-wv" min="0" max="90"><button type="button" id="mx-peek-x">Quitter l\'aperçu</button>'; document.body.appendChild(pb);
  function peek(on){ document.documentElement.classList.toggle('mx-peek',on); if(on&&C.S){ $('mx-peek-wv').value=C.S.wv; } }
  $('mx-peek-x').onclick=function(){ peek(false); var o=$('mx-cust-overlay'); if(o) o.classList.add('show'); };
  $('mx-peek-wv').oninput=function(){ if(!C.S) return; C.S.wv=+this.value; C.save(); C.apply(); };
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&document.documentElement.classList.contains('mx-peek')) $('mx-peek-x').click(); });
  var box=$('mx-cust-box');
  if(box){
    var rows=box.querySelectorAll('.mxc-row'), last=rows[rows.length-1];
    var pr=document.createElement('div'); pr.className='mxc-row'; pr.innerHTML='<button class="back-btn" id="mxc-peek" type="button">Aperçu du fond (cache tout le reste)</button>';
    last.parentNode.insertBefore(pr,last);
    $('mxc-peek').onclick=function(){ $('mx-cust-overlay').classList.remove('show'); peek(true); };
    /* Pixabay */
    var ai=$('mxc-ainote'), px=document.createElement('div');
    px.innerHTML='<h4>Chercher dans Pixabay</h4><div class="mxc-row" style="margin-top:0"><input type="text" id="mxc-pxq" placeholder="Ex : anime sakura, cyberpunk city, fantasy…"><button class="back-btn" id="mxc-pxb" type="button">Chercher</button></div><p class="mxc-note" id="mxc-pxn">Illustrations libres de droits (Pixabay). Touche une image pour l\'utiliser.</p><div class="mxc-px" id="mxc-pxg"></div>';
    ai.parentNode.insertBefore(px,ai.nextSibling);
    function pxSearch(){
      var q=$('mxc-pxq').value.trim()||'anime', n=$('mxc-pxn'), g=$('mxc-pxg');
      if(!PIXABAY_KEY){ n.textContent='La recherche Pixabay sera active dès que la clé API aura été ajoutée au site.'; return; }
      var land=window.innerWidth>window.innerHeight;
      n.textContent='Recherche…'; g.innerHTML=''; g.classList.toggle('land',land);
      fetch('https://pixabay.com/api/?key='+encodeURIComponent(PIXABAY_KEY)+'&q='+encodeURIComponent(q)+'&image_type=illustration&orientation='+(land?'horizontal':'vertical')+'&safesearch=true&per_page=18').then(function(r){ return r.json(); }).then(function(d){
        var h=d.hits||[]; if(!h.length){ n.textContent='Aucun résultat. Essaie un autre mot.'; return; }
        n.innerHTML='Images fournies par <a href="https://pixabay.com" target="_blank" rel="noopener">Pixabay</a>, licence libre. Touche une image pour l\'utiliser.';
        g.innerHTML=h.map(function(x,i){ return '<button type="button" data-i="'+i+'" style="background-image:url(\''+esc(x.webformatURL)+'\')" aria-label="Image de '+esc(x.user)+'"></button>'; }).join('');
        g.onclick=function(e){ var b=e.target.closest('button'); if(!b) return; use(h[+b.dataset.i]); };
      }).catch(function(){ n.textContent='Pixabay ne répond pas. Réessaie plus tard.'; });
    }
    function use(hit){
      var url=hit.largeImageURL||hit.webformatURL, n=$('mxc-pxn'); n.textContent='Chargement de l\'image…';
      fetch(url).then(function(r){ return r.blob(); }).then(function(bl){ return new Promise(function(res,rej){ var im=new Image(); im.onload=function(){ res(im); }; im.onerror=rej; im.src=URL.createObjectURL(bl); }); }).then(function(im){
        var sc=Math.min(1,1600/Math.max(im.width,im.height)), c=document.createElement('canvas'); c.width=Math.round(im.width*sc); c.height=Math.round(im.height*sc); c.getContext('2d').drawImage(im,0,0,c.width,c.height);
        localStorage.setItem('mx-cust-img',c.toDataURL('image/jpeg',0.8)); C.S.wall='img'; C.save(); C.apply(); C.paint(); n.textContent='Fond appliqué.';
      }).catch(function(){ C.S.cover=url; C.S.wall='cover'; C.save(); C.apply(); C.paint(); n.textContent='Fond appliqué (lien direct).'; });
    }
    $('mxc-pxb').onclick=pxSearch; $('mxc-pxq').addEventListener('keydown',function(e){ if(e.key==='Enter') pxSearch(); });
  }

  /* =============== AMIS =============== */
  function me(){ return (typeof currentUser!=='undefined')?currentUser:null; }
  function uidOf(u){ return (u && u.uid) ? u.uid : (window.fbUid || ''); }
  function nameOfUid(uid,fb){ try{ var t=(window.mxPublicTops||{})[uid]; if(t&&t.name) return t.name; }catch(e){} return fb||'Ami'; }
  function whenFB(fn){ if(window.fbReady) fn(); else window.addEventListener('firebase-ready',fn,{once:true}); }
  var paneMode='list', pendingOpen=null, lastOut={}, friends=[], inbox=[], myUid=null, unF=null, unI=null, sent=[], friendsLoaded=false, inboxRaw=[], dmIn=[], unDm=null, unTh=null, thFriend=null, readTs={}, lastSend=0;
  try{ readTs=JSON.parse(localStorage.getItem('mx-dm-read')||'{}')||{}; }catch(e){}
  function saveRead(){ try{ localStorage.setItem('mx-dm-read',JSON.stringify(readTs)); }catch(e){} }
  function isFriend(uid){ return friends.some(function(f){return f.uid===uid;}); }
  function unreadFrom(uid){ return dmIn.filter(function(m){ return m.from===uid && (m.ts||0)>(readTs[uid]||0); }).length; }
  function unreadAll(){ return dmIn.filter(function(m){ return isFriend(m.from) && (m.ts||0)>(readTs[m.from]||0); }).length; }
  function pairOf(a,b){ return [a,b].sort().join('_'); }
  try{ sent=JSON.parse(localStorage.getItem('mx-sent-reqs')||'[]'); }catch(e){}
  function saveSent(){ try{ localStorage.setItem('mx-sent-reqs',JSON.stringify(sent.slice(-50))); }catch(e){} if(friendsLoaded&&myUid) saveFriends(); }
  var pane=null;
  function inviteLink(){ var u=me(); return SITE+'/?add='+uidOf(u)+'&n='+encodeURIComponent(u.name||''); }
  function saveFriends(){ if(!friendsLoaded||!myUid) return; window.fbSetRoom(myUid,{list:friends,sent:sent.slice(-50)},'social_friends'); }
  function addFriend(uid,name){ if(uid===myUid) return; if(friends.some(function(f){return f.uid===uid;})) return; friends.push({uid:uid,name:String(name||'Ami').slice(0,30)}); saveFriends(); }
  function sendTo(uid,type,payload){ var u=me(); if(type==='friend_req'&&window.mxPoke) window.mxPoke(uid,'friend',String(u.name||'')); return window.fbSocialSend({to:uid,from:myUid,fromName:String(u.name||'').slice(0,30),type:type,p:payload||null,ts:Date.now()}); }
  var okDone={};
  function handleOk(){
    if(!friendsLoaded) return;
    inboxRaw.forEach(function(m){
      if(m.type!=='friend_ok'||okDone[m.id]) return;
      if(sent.indexOf(m.from)>-1){ okDone[m.id]=1; addFriend(m.from,m.fromName); toast('Nouvel ami',(m.fromName||'Un ami')+' a accepté ton invitation.'); window.fbSocialDelete(m.id); }
      else if(Date.now()-(m.ts||0)>7*864e5){ okDone[m.id]=1; window.fbSocialDelete(m.id); }
    });
  }
  function startSocial(){
    var u=me(); var nu=u?uidOf(u):null;
    if(nu===myUid) return;
    if(unF){unF();unF=null;} if(unI){unI();unI=null;} if(unDm){unDm();unDm=null;} if(unTh){unTh();unTh=null;} thFriend=null; friends=[]; inbox=[]; dmIn=[]; friendsLoaded=false; inboxRaw=[]; myUid=nu; badge(); if(pane&&pane.isConnected) renderPane();
    if(!nu) return;
    whenFB(function(){
      if(myUid!==nu) return;
      unF=window.fbListenRoom(nu,function(d){ friends=(d&&d.list)||[]; if(d&&d.sent){ var ch=false; d.sent.forEach(function(x){ if(sent.indexOf(x)<0){ sent.push(x); ch=true; } }); if(ch){ try{ localStorage.setItem('mx-sent-reqs',JSON.stringify(sent.slice(-50))); }catch(e){} } } var was=friendsLoaded; friendsLoaded=true; if(!was){ handleOk(); if(sent.length&&!(d&&d.sent&&d.sent.length)) saveFriends(); } tryPending(); renderPane(); },'social_friends');
      var dfirst=true, dknown={};
      unDm=window.fbDmListenTo(nu,function(list){
        dmIn=list;
        if(!dfirst) list.forEach(function(m){ if(!dknown[m.id] && isFriend(m.from) && !(thFriend&&thFriend.uid===m.from) && (m.ts||0)>(readTs[m.from]||0)) toast('Message de '+(m.fromName||'un ami'),m.text?String(m.text).slice(0,60):'Il t\'a envoyé quelque chose.',function(){ openFriends(m.from); }); });
        list.forEach(function(m){ dknown[m.id]=1; }); dfirst=false;
        if(thFriend){ readTs[thFriend.uid]=Date.now(); saveRead(); }
        badge(); renderPane();
      });
      var first=true, known={};
      unI=window.fbSocialListen(nu,function(list){
        list.sort(function(a,b){return (b.ts||0)-(a.ts||0);});
        inboxRaw=list; handleOk();
        list=list.filter(function(m){return m.type!=='friend_ok';});
        if(!first) list.forEach(function(m){ if(!known[m.id]) toast(m.type==='friend_req'?'Demande d\'ami':'Nouveau message d\'ami',(m.fromName||'Quelqu\'un')+(m.type==='friend_req'?' veut t\'ajouter.':' t\'a envoyé quelque chose.'),function(){ openFriends(); }); });
        list.forEach(function(m){ known[m.id]=1; }); first=false;
        inbox=list; badge(); renderPane();
      });
    });
  }
  function badge(){
    var n=inbox.length+unreadAll(), b=document.querySelector('.nav-btn[data-view="community"]');
    if(b){ var d=b.querySelector('.mx-dot'); if(n&&!d) b.insertAdjacentHTML('beforeend','<i class="mx-dot"></i>'); }
    var t=document.querySelector('#cm-tabs [data-t="friends"]'); if(t) t.textContent='Amis'+(n?' ('+n+')':'');
  }
  setInterval(startSocial,1200);

  /* --- ajout depuis un lien / code --- */
  function parseTarget(t){ t=String(t||'').trim(); var m=t.match(/[?&]add=([A-Za-z0-9_-]+)/); var nm=t.match(/[?&]n=([^&]*)/); if(m) return {uid:m[1],name:nm?decodeURIComponent(nm[1]):''}; if(/^u[A-Za-z0-9_-]{3,}$/.test(t)) return {uid:t,name:''}; return null; }
  function requestFriend(tg){
    var u=me(); if(!u){ toast('Connecte-toi','Il faut un compte pour ajouter un ami.'); openAuthModal(); return; }
    if(tg.uid===myUid){ toast('C\'est ton propre code','Envoie-le à un ami.'); return; }
    if(friends.some(function(f){return f.uid===tg.uid;})){ toast('Déjà amis','Cette personne est déjà dans ta liste.'); return; }
    whenFB(function(){ if(sent.indexOf(tg.uid)<0){ sent.push(tg.uid); saveSent(); } sendTo(tg.uid,'friend_req').then(function(){ toast('Demande envoyée','Elle apparaîtra dans l\'onglet Amis de ton ami.'); }).catch(function(){ toast('Échec','Demande non envoyée (règles Firebase).'); }); });
  }
  var pending=null; (function(){ try{ var q=new URLSearchParams(location.search); if(q.get('add')){ pending={uid:q.get('add').replace(/[^A-Za-z0-9_-]/g,''),name:q.get('n')||''}; history.replaceState(null,'',location.pathname+location.hash); } }catch(e){} })();
  if(pending){ var pt=setInterval(function(){ if(me()){ clearInterval(pt); var p=pending; pending=null; var nm=nameOfUid(p.uid,p.name)||'cette personne'; if(window.confirm('Ajouter '+nm+' en ami ?')) requestFriend(p); } },1000); setTimeout(function(){ if(pending&&!me()){ toast('Invitation reçue','Connecte-toi ou crée un compte pour ajouter ton ami.'); openAuthModal(); } },2500); }

  /* --- modale générique --- */
  var fm=document.createElement('div'); fm.id='fr-modal'; fm.innerHTML='<div id="fr-box"></div>'; document.body.appendChild(fm);
  fm.addEventListener('click',function(e){ if(e.target===fm) closeM(); });
  function openM(html){ $('fr-box').innerHTML=html; fm.classList.add('show'); }
  function closeM(){ fm.classList.remove('show'); stopScan(); }
  function pickFriend(title,cb){
    if(!me()){ openAuthModal(); return; }
    if(!friends.length){ toast('Pas encore d\'ami','Ajoute un ami dans Communauté > Amis.',function(){ openFriends(); }); return; }
    openM('<h3>'+esc(title)+'</h3>'+friends.map(function(f,i){ return '<div class="fr-row"><div class="fr-av">'+esc((f.name||'?')[0].toUpperCase())+'</div><div class="fr-name">'+esc(f.name)+'</div><button class="pri" data-i="'+i+'">Envoyer</button></div>'; }).join('')+'<div class="fr-row"><button id="fr-cancel">Annuler</button></div>');
    $('fr-box').onclick=function(e){ if(e.target.id==='fr-cancel'){ closeM(); return; } var b=e.target.closest('button[data-i]'); if(!b) return; closeM(); cb(friends[+b.dataset.i]); };
  }
  function doSend(f,type,p,label){ whenFB(function(){ (type==='share'?dmSend(f,'',p):sendTo(f.uid,type,p)).then(function(){ toast('Envoyé à '+f.name,label); }).catch(function(){ toast('Échec','Envoi impossible (règles Firebase).'); }); }); }
  window.mxSendTop=function(kind,keys,title){ pickFriend('Envoyer mon top à…',function(f){ doSend(f,'share',{k:'top',tk:kind,keys:keys.slice(0,10)},title||'Ton top 10 est parti.'); }); };
  function sendSong(s){ pickFriend('Envoyer « '+s.title+' » à…',function(f){ doSend(f,'share',{k:'song',title:s.title,anime:s.anime,aid:s.aid},'La musique est partie.'); }); }

  /* boutons « Envoyer » sur les musiques + codes de jeu */
  var NONC=/^(?:)$/;
  function decorate(root){
    root.querySelectorAll('.mx-play[data-aid][data-title]').forEach(function(b){
      if(b.dataset.snd) return; b.dataset.snd='1';
      var s=document.createElement('button'); s.type='button'; s.className='mx-send'; s.textContent='Envoyer'; s.title='Envoyer à un ami';
      s.addEventListener('click',function(e){ e.stopPropagation(); sendSong({title:b.dataset.title,anime:b.dataset.anime||'',aid:b.dataset.aid}); });
      b.parentNode.insertBefore(s,b.nextSibling);
    });
  }
  ['view-detail','view-music'].forEach(function(id){ var v=$(id); if(v){ new MutationObserver(function(){ clearTimeout(v._t); v._t=setTimeout(function(){ decorate(v); },150); }).observe(v,{childList:true,subtree:true}); } });
  [['imp-on-room-code','imposter'],['auc-on-room-code','auction']].forEach(function(g){
    var el=$(g[0]); if(!el) return; var b=document.createElement('button'); b.type='button'; b.className='back-btn'; b.style.margin='10px auto 0'; b.style.display='block'; b.textContent='Inviter un ami';
    b.addEventListener('click',function(){ var code=(el.textContent||'').trim(); if(!code) return; pickFriend('Inviter à la partie…',function(f){ doSend(f,'share',{k:'game',g:g[1],code:code},'Invitation envoyée.'); }); });
    el.parentNode.insertBefore(b,el.nextSibling);
  });
  function joinGame(g,code){
    switchView(g);
    var pre=g==='imposter'?['imp-mode-online','imp-on-tab-join','imp-on-join-code','imp-on-join-name']:['auc-mode-online-btn','auc-on-tab-join','auc-on-join-code','auc-on-join-name'];
    setTimeout(function(){ $(pre[0]).click(); $(pre[1]).click(); $(pre[2]).value=code; var u=me(); if(u&&$(pre[3])) $(pre[3]).value=u.name||''; toast('Code rempli','Appuie sur « Rejoindre » pour entrer dans la partie.'); },200);
  }


  /* --- messagerie privée --- */
  (function(){ var st=document.createElement('style'); st.textContent='#fr-th{max-height:44vh;overflow:auto;border:2px solid var(--ink);padding:8px;margin-bottom:8px;display:flex;flex-direction:column;gap:6px}.th-m{max-width:82%;padding:7px 10px;border:2px solid var(--ink);font-size:14px;word-break:break-word}.th-m.me{align-self:flex-end;background:var(--ink);color:var(--bg)}.th-m small{display:block;opacity:.6;font-size:10px;margin-top:2px}.th-card{display:flex;flex-direction:column;gap:6px}.th-card button{align-self:flex-start}.th-note{font-size:11px;color:var(--ink-faint);margin-top:6px}'; document.head.appendChild(st); })();
  try{ lastOut=JSON.parse(localStorage.getItem('mx-dm-out')||'{}')||{}; }catch(e){}
  function cardLabel(p){ if(!p) return ''; return p.k==='item'?'Fiche : '+(p.title||''):p.k==='song'?'Musique : '+(p.title||''):p.k==='top'?'Top 10':'Invitation de jeu'; }
  function noteOut(uid,text,card){ lastOut[uid]={ts:Date.now(),t:text||cardLabel(card)}; try{ localStorage.setItem('mx-dm-out',JSON.stringify(lastOut)); }catch(e){} }
  function lastInfo(uid){ var best=null; dmIn.forEach(function(m){ if(m.from===uid&&(!best||(m.ts||0)>best.ts)) best={ts:m.ts||0,t:m.text||cardLabel(m.p)}; }); var o=lastOut[uid]; if(o&&(!best||o.ts>best.ts)) best={ts:o.ts,t:'Toi : '+o.t}; return best; }
  function timeShort(ts){ var d=new Date(ts), n=new Date(); return d.toDateString()===n.toDateString()?('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2):('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2); }
  function dmSend(f,text,card){
    var u=me(); if(!u) return Promise.reject();
    var d={pair:pairOf(myUid,f.uid),from:myUid,to:f.uid,fromName:String(u.name||'').slice(0,30),text:String(text||'').slice(0,500),ts:Date.now()};
    if(card) d.p=card;
    if(window.mxPoke) window.mxPoke(f.uid, card&&card.k==='game'?'game':'msg', d.fromName, card&&card.k==='game'?({imposter:'Imposteur',auction:'Enchères'})[card.g]:'');
    return window.fbDmSend(d).then(function(r){ noteOut(f.uid,text,card); return r; });
  }
  function cardHtml(m,mine){
    var p=m.p; if(!p) return '';
    if(p.k==='item') return '<div class="th-card"><b>'+(p.t==='manga'?'Manga':'Animé')+' : '+esc(p.title||'')+'</b><button class="pri" data-ca="item" data-id="'+esc(p.id)+'" data-t="'+esc(p.t)+'">Ouvrir la fiche</button></div>';
    if(p.k==='song') return '<div class="th-card"><b>Musique : '+esc(p.title||'')+'</b>'+(p.anime?'<span>'+esc(p.anime)+'</span>':'')+'<button class="pri" data-ca="song" data-id="'+esc(p.aid)+'">Ouvrir</button></div>';
    if(p.k==='top') return '<div class="th-card"><b>Top 10 ('+esc(p.tk)+')</b><button class="pri" data-ca="top" data-mid="'+esc(m.id)+'">Voir</button></div>';
    if(p.k==='game') return '<div class="th-card"><b>Invitation : '+(p.g==='imposter'?'Imposter':'Enchères')+' (code '+esc(p.code)+')</b>'+(mine?'':'<button class="pri" data-ca="game" data-g="'+esc(p.g)+'" data-code="'+esc(p.code)+'">Rejoindre</button>')+'</div>';
    return '';
  }
  function leaveThread(){ if(unTh){ unTh(); unTh=null; } thFriend=null; }
  function openThread(f){
    var u=me(); if(!u){ openAuthModal(); return; }
    leaveThread(); thFriend=f; paneMode='thread'; drawThread();
  }
  function drawThread(){
    var f=thFriend; if(!f||!pane||!pane.isConnected) return; var msgs=[];
    pane.innerHTML='<div class="fm-thread" id="fr-thread"><div class="fm-th-head"><button type="button" class="fm-ic" data-a="back" aria-label="Retour">←</button>'+window.mxAvatar(f.name)+'<b class="fm-th-name">'+esc(f.name)+'</b><span class="fm-grow"></span><button type="button" class="fm-ic" data-a="rmth" title="Retirer cet ami" aria-label="Retirer cet ami">⋯</button></div><div id="fr-th" class="fm-msgs"></div><div class="fm-comp"><button type="button" class="fm-ic" data-a="sendth" title="Envoyer une fiche, une musique, un top…" aria-label="Envoyer une fiche, une musique ou un top">＋</button><input type="text" id="fr-tx" maxlength="500" placeholder="Écris un message…" autocomplete="off" aria-label="Message"><button type="button" class="fm-send" id="fr-tsend" aria-label="Envoyer">➤</button></div><div class="th-note">Messages non chiffrés : ne partage rien de sensible.</div></div>';
    function paint(){
      var box=$('fr-th'); if(!box) return; var atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<70;
      box.innerHTML=msgs.length?window.mxBubbles(msgs.map(function(m){ var mine=m.from===myUid; return {id:m.id,uid:m.from,name:m.fromName,ts:m.ts,own:mine,body:(m.text?esc(m.text):'')+cardHtml(m,mine)}; }),{showName:false}):'<div class="cm-empty">Pas encore de message. Dis bonjour !</div>';
      if(atEnd||msgs.length<=1) box.scrollTop=box.scrollHeight;
    }
    whenFB(function(){
      if(thFriend!==f) return;
      unTh=window.fbDmListenPair(pairOf(myUid,f.uid),function(list){
        msgs=list.filter(function(m){ return m.from===myUid||m.from===f.uid; });
        var last=0; msgs.forEach(function(m){ if(m.from===f.uid&&(m.ts||0)>last) last=m.ts; });
        if(last>(readTs[f.uid]||0)){ readTs[f.uid]=last; saveRead(); badge(); }
        paint();
      });
    });
    function go(){ var inp=$('fr-tx'), v=inp.value.trim(); if(!v) return; if(Date.now()-lastSend<800) return; lastSend=Date.now(); inp.value='';
      whenFB(function(){ dmSend(f,v).catch(function(){ toast('Échec','Message non envoyé.'); }); }); }
    $('fr-tsend').onclick=go; $('fr-tx').addEventListener('keydown',function(e){ if(e.key==='Enter') go(); });
    $('fr-th').onclick=function(e){
      var b=e.target.closest('button[data-ca]'); if(!b) return; var a=b.dataset.ca;
      if(a==='item'){ try{ openDetail(b.dataset.id,b.dataset.t==='manga'?'manga':'anime'); }catch(x){ toast('Introuvable','Cette fiche n\'existe pas.'); } }
      else if(a==='song'){ try{ openDetail(b.dataset.id,'anime'); }catch(x){ toast('Introuvable','Cette fiche n\'existe pas.'); } }
      else if(a==='game'){ joinGame(b.dataset.g==='imposter'?'imposter':'auction',String(b.dataset.code||'').toUpperCase().slice(0,5)); }
      else if(a==='top'){ var m=msgs.filter(function(x){return x.id===b.dataset.mid;})[0]; if(!m) return;
        var items=(m.p.keys||[]).map(function(k){return resolveTopKey(k);}).filter(Boolean);
        openM('<h3>Top 10 ('+esc(m.p.tk)+')</h3>'+items.map(function(r,j){ return '<div class="fr-row" data-j="'+j+'" style="cursor:pointer"><div class="fr-av">'+(j+1)+'</div><div class="fr-name">'+esc(r.title)+'<div style="font-weight:400;font-size:12px;color:var(--ink-faint)">'+esc(r.sub||'')+'</div></div></div>'; }).join('')+'<div class="fr-row"><button id="fr-cancel">Fermer</button></div>');
        $('fr-box').onclick=function(ev){ if(ev.target.id==='fr-cancel'){ closeM(); return; } var r=ev.target.closest('[data-j]'); if(r){ closeM(); items[+r.dataset.j].onClick(); } }; }
    };
    setTimeout(function(){ var i=$('fr-tx'); if(i&&window.innerWidth>700) i.focus(); },50);
  }
  window.mxFriendsClose=function(){ leaveThread(); paneMode='list'; };
  window.mxSendItem=function(id,type,title){ pickFriend('Envoyer « '+title+' » à…',function(f){ doSend(f,'share',{k:'item',id:id,t:type,title:title},'La fiche est partie.'); }); };

  /* --- panneau Amis --- */
  function qrCanvas(text){
    var m=window.mxQR(text), n=m.length, q=4, s=Math.floor(352/(n+2*q)), sz=(n+2*q)*s, c=document.createElement('canvas'); c.width=c.height=sz; var x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,sz,sz); x.fillStyle='#000';
    for(var r=0;r<n;r++) for(var k=0;k<n;k++) if(m[r][k]) x.fillRect((k+q)*s,(r+q)*s,s,s); return c;
  }
  function inboxHtml(){
    return inbox.map(function(m,i){ var d='', from=esc(m.fromName||'Quelqu\'un'), btn='';
      if(m.type==='friend_req'){ d=from+' veut devenir ton ami.'; btn='<button class="pri" data-a="acc" data-i="'+i+'">Accepter</button><button data-a="no" data-i="'+i+'">Refuser</button>'; }
      else if(m.p&&m.p.k==='top'){ d=from+' t\'envoie son top 10 ('+esc(m.p.tk)+').'; btn='<button class="pri" data-a="top" data-i="'+i+'">Voir</button><button data-a="no" data-i="'+i+'">Ignorer</button>'; }
      else if(m.p&&m.p.k==='song'){ d=from+' t\'envoie « '+esc(m.p.title)+' »'+(m.p.anime?' ('+esc(m.p.anime)+')':'')+'.'; btn='<button class="pri" data-a="song" data-i="'+i+'">Ouvrir</button><button data-a="no" data-i="'+i+'">Ignorer</button>'; }
      else if(m.p&&m.p.k==='game'){ d=from+' t\'invite à jouer ('+(m.p.g==='imposter'?'Imposter':'Enchères')+', code '+esc(m.p.code)+').'; btn='<button class="pri" data-a="game" data-i="'+i+'">Rejoindre</button><button data-a="no" data-i="'+i+'">Ignorer</button>'; }
      else { d=from+' t\'a écrit.'; btn='<button data-a="no" data-i="'+i+'">Ignorer</button>'; }
      return '<div class="fr-in"><span>'+d+'</span>'+btn+'</div>'; }).join('');
  }
  function tryPending(){ if(!pendingOpen) return; var ff=friends.filter(function(x){ return x.uid===pendingOpen; })[0]; if(ff){ pendingOpen=null; openThread(ff); } }
  function renderPane(){
    if(!pane||!pane.isConnected) return;
    var u=me();
    if(!u){ pane.innerHTML='<div class="fr-card"><div class="fr-empty">Connecte-toi pour ajouter des amis, discuter et leur envoyer des fiches, des musiques, des tops ou un code de jeu.</div><button class="back-btn" id="fr-login" type="button" style="margin-top:8px">Se connecter</button></div>'; $('fr-login').onclick=function(){ openAuthModal(); }; return; }
    if(paneMode==='thread'&&thFriend){ if(!pane.querySelector('#fr-thread')) drawThread(); return; }
    if(paneMode==='add'){ drawAdd(); return; }
    var rows=friends.map(function(f,i){ return {f:f,i:i,li:lastInfo(f.uid),un:unreadFrom(f.uid)}; }).sort(function(a,b){ return ((b.li&&b.li.ts)||0)-((a.li&&a.li.ts)||0); });
    var listH=rows.length?rows.map(function(r){ return '<button type="button" class="fm-row'+(r.un?' unread':'')+'" data-a="open" data-i="'+r.i+'">'+window.mxAvatar(r.f.name)+'<span class="fm-mid"><b>'+esc(r.f.name)+'</b><small>'+(r.li?esc(String(r.li.t).slice(0,70)):'Dis bonjour 👋')+'</small></span><span class="fm-side">'+(r.li?'<time>'+timeShort(r.li.ts)+'</time>':'')+(r.un?'<i class="fm-badge">'+r.un+'</i>':'')+'</span></button>'; }).join(''):'<div class="fm-empty"><b>Aucun ami pour l\'instant</b><span>Invite quelqu\'un avec un lien ou un QR code, puis discutez ici.</span><button class="back-btn" type="button" data-a="addmode">+ Ajouter un ami</button></div>';
    pane.innerHTML='<div class="fm-head"><h3>Messages</h3><button type="button" class="back-btn" data-a="addmode">+ Ajouter un ami</button></div>'+(inbox.length?'<div class="fr-card"><h4>À traiter</h4>'+inboxHtml()+'</div>':'')+'<div class="fm-list">'+listH+'</div>';
  }
  function drawAdd(){
    var link=inviteLink();
    pane.innerHTML='<div class="fm-head"><button type="button" class="back-btn" data-a="backlist">← Messages</button><h3>Ajouter un ami</h3></div>'+
      '<div class="fr-card"><h4>Inviter un ami</h4><div class="fr-qr"><div id="fr-qrbox"></div><div class="fr-actions"><button class="back-btn" data-a="share" type="button">Partager l\'invitation</button><button class="back-btn" data-a="copy" type="button">Copier le lien</button><button class="back-btn" data-a="wa" type="button">WhatsApp</button><button class="back-btn" data-a="sms" type="button">SMS</button><button class="back-btn" data-a="dlqr" type="button">Télécharger le QR</button></div></div><div class="fr-link">'+esc(link)+'</div></div>'+
      '<div class="fr-card"><h4>Ajouter avec un lien ou un code</h4><div class="fr-add"><input id="fr-code" placeholder="Colle le lien ou le code de ton ami"><button class="back-btn" data-a="addc" type="button">Ajouter</button></div><div class="fr-actions" style="margin-top:10px"><button class="back-btn" data-a="scan" type="button">Scanner un QR code</button></div></div>';
    var qb=pane.querySelector('#fr-qrbox'); try{ qb.appendChild(qrCanvas(link)); }catch(e){}
  }
  var stream=null, scanT=null;
  function stopScan(){ if(scanT){ clearInterval(scanT); scanT=null; } if(stream){ stream.getTracks().forEach(function(t){t.stop();}); stream=null; } }
  function scan(){
    if(!('BarcodeDetector' in window)||!navigator.mediaDevices){ toast('Scan indisponible','Ouvre l\'appareil photo du téléphone et vise le QR code : il ouvre directement le site.'); return; }
    openM('<h3>Scanner un QR code</h3><div class="fr-scan"><video id="fr-vid" playsinline muted></video></div><div class="fr-row"><button id="fr-cancel">Fermer</button></div>');
    $('fr-box').onclick=function(e){ if(e.target.id==='fr-cancel') closeM(); };
    navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}}).then(function(s){ stream=s; var v=$('fr-vid'); v.srcObject=s; v.play(); var det=new BarcodeDetector({formats:['qr_code']});
      scanT=setInterval(function(){ det.detect(v).then(function(r){ if(r&&r[0]){ var tg=parseTarget(r[0].rawValue); if(tg){ closeM(); requestFriend(tg); } } }).catch(function(){}); },500); }).catch(function(){ closeM(); toast('Caméra refusée','Autorise la caméra ou colle le lien de ton ami.'); });
  }
  function consume(m){ window.fbSocialDelete(m.id); }
  function onPane(e){
    var b=e.target.closest('button[data-a]'); if(!b) return; var a=b.dataset.a, i=+b.dataset.i, u=me(); if(!u) return;
    var m=inbox[i], f=friends[i], link=inviteLink(), txt='Rejoins-moi sur ANIMEDEX, le site des fans d\'animés et de mangas ! Ajoute-moi en ami : '+link;
    if(a==='acc'){ addFriend(m.from,m.fromName); sendTo(m.from,'friend_ok'); consume(m); toast('Ami ajouté',(m.fromName||'')+' est dans ta liste.'); }
    else if(a==='no'){ consume(m); }
    else if(a==='top'){ var items=(m.p.keys||[]).map(function(k){return resolveTopKey(k);}).filter(Boolean); openM('<h3>Top 10 de '+esc(m.fromName)+'</h3>'+(items.map(function(r,j){ return '<div class="fr-row" data-j="'+j+'" style="cursor:pointer"><div class="fr-av">'+(j+1)+'</div><div class="fr-name">'+esc(r.title)+'<div style="font-weight:400;font-size:12px;color:var(--ink-faint)">'+esc(r.sub||'')+'</div></div></div>'; }).join('')||'<div class="fr-empty">Top vide.</div>')+'<div class="fr-row"><button id="fr-cancel">Fermer</button></div>');
      $('fr-box').onclick=function(ev){ if(ev.target.id==='fr-cancel'){ closeM(); return; } var r=ev.target.closest('[data-j]'); if(r){ closeM(); items[+r.dataset.j].onClick(); } }; consume(m); }
    else if(a==='song'){ consume(m); try{ openDetail(m.p.aid,'anime'); }catch(e2){ toast('Introuvable','Cette fiche n\'existe pas.'); } }
    else if(a==='game'){ consume(m); joinGame(m.p.g==='imposter'?'imposter':'auction',String(m.p.code||'').toUpperCase().slice(0,5)); }
    else if(a==='send'){ openSend(f); }
    else if(a==='open'){ if(f) openThread(f); }
    else if(a==='back'||a==='backlist'){ leaveThread(); paneMode='list'; renderPane(); }
    else if(a==='addmode'){ leaveThread(); paneMode='add'; renderPane(); }
    else if(a==='sendth'){ if(thFriend) openSend(thFriend); }
    else if(a==='rmth'){ var tf=thFriend; if(tf&&window.confirm('Retirer '+tf.name+' de tes amis ?')){ friends=friends.filter(function(x){ return x.uid!==tf.uid; }); saveFriends(); leaveThread(); paneMode='list'; renderPane(); } }
    else if(a==='rm'){ if(window.confirm('Retirer '+f.name+' de tes amis ?')){ friends.splice(i,1); saveFriends(); renderPane(); } }
    else if(a==='share'){ if(navigator.share){ navigator.share({title:'ANIMEDEX',text:txt,url:link}).catch(function(){}); } else { copy(txt); } }
    else if(a==='copy'){ copy(link); }
    else if(a==='wa'){ window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank','noopener'); }
    else if(a==='sms'){ location.href='sms:?&body='+encodeURIComponent(txt); }
    else if(a==='dlqr'){ var c=pane.querySelector('#fr-qrbox canvas'); if(c){ var l=document.createElement('a'); l.href=c.toDataURL('image/png'); l.download='mon-qr-animedex.png'; document.body.appendChild(l); l.click(); l.remove(); } }
    else if(a==='addc'){ var tg=parseTarget($('fr-code').value); if(!tg){ toast('Lien non reconnu','Colle le lien ou le code reçu de ton ami.'); return; } $('fr-code').value=''; requestFriend(tg); }
    else if(a==='scan'){ scan(); }
  }
  function copy(t){ if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function(){ toast('Copié','Colle-le dans n\'importe quelle appli.'); },function(){ toast('Copie impossible','Sélectionne le lien et copie-le.'); }); else toast('Copie impossible','Sélectionne le lien et copie-le.'); }
  function openSend(f){
    var u=me(), games=[['imposter','imp-on-room-code'],['auction','auc-on-room-code']].map(function(g){ var el=$(g[1]); return el&&el.textContent.trim()?{g:g[0],code:el.textContent.trim()}:null; }).filter(Boolean);
    var kinds=[['anime','Animés','topAnime'],['manga','Mangas','topManga'],['character','Persos','topCharacters'],['op','Openings','topOp'],['ed','Endings','topEd'],['ost','OST','topOst']];
    openM('<h3>Envoyer à '+esc(f.name)+'</h3><div class="fr-row"><select id="fr-tk" style="margin:0;flex:1">'+kinds.map(function(k){ return '<option value="'+k[0]+'">Mon top 10 '+k[1]+'</option>'; }).join('')+'</select><button class="pri" id="fr-st">Envoyer</button></div>'+
      '<div style="margin-top:12px"><input type="text" id="fr-sq" placeholder="Chercher une fiche animé/manga ou une musique…"><div id="fr-sr"></div></div>'+
      (games.length?'<div class="fr-row"><span class="fr-name">Mon code de jeu</span>'+games.map(function(g){ return '<button class="pri" data-g="'+g.g+'" data-c="'+esc(g.code)+'">'+(g.g==='imposter'?'Imposter':'Enchères')+' '+esc(g.code)+'</button>'; }).join('')+'</div>':'')+
      '<div class="fr-row"><button id="fr-cancel">Fermer</button></div>');
    var results=[];
    $('fr-st').onclick=function(){ var k=$('fr-tk').value, fld=kinds.filter(function(x){return x[0]===k;})[0][2], keys=(u[fld]||[]); if(!keys.length){ toast('Top vide','Remplis d\'abord ce top dans ton profil.'); return; } closeM(); doSend(f,'share',{k:'top',tk:k,keys:keys.slice(0,10)},'Ton top est parti.'); };
    $('fr-sq').addEventListener('input',function(){ var q=this.value.trim().toLowerCase(); if(q.length<2){ $('fr-sr').innerHTML=''; return; } results=[]; [['anime',ANIME,'Animé'],['manga',MANGA,'Manga']].forEach(function(c){ c[1].forEach(function(it){ if(results.length<8&&String(it.title).toLowerCase().indexOf(q)>-1) results.push({item:1,id:it.id,t:c[0],title:it.title,sub:c[2]}); }); }); ['op','ed','ost'].forEach(function(k){ window.mxSongPool(k).forEach(function(s){ if(results.length<8&&(s.title.toLowerCase().indexOf(q)>-1||(s.sub||'').toLowerCase().indexOf(q)>-1)) results.push(s); }); });
      $('fr-sr').innerHTML=results.map(function(s,i){ return '<div class="fr-row"><div class="fr-name">'+esc(s.title)+'<div style="font-weight:400;font-size:12px;color:var(--ink-faint)">'+esc(s.sub)+'</div></div><button class="pri" data-s="'+i+'">Envoyer</button></div>'; }).join(''); });
    $('fr-box').onclick=function(e){ if(e.target.id==='fr-cancel'){ closeM(); return; } var s=e.target.closest('button[data-s]'); if(s){ var r=results[+s.dataset.s]; closeM(); if(r.item){ doSend(f,'share',{k:'item',id:r.id,t:r.t,title:r.title},'La fiche est partie.'); return; } doSend(f,'share',{k:'song',title:r.title,anime:r.sub,aid:r.aid},'La musique est partie.'); return; } var g=e.target.closest('button[data-g]'); if(g){ closeM(); doSend(f,'share',{k:'game',g:g.dataset.g,code:g.dataset.c},'Invitation envoyée.'); } };
  }
  window.mxOpenFriends=function(u){ openFriends(u); };
  function openFriends(uid){ pendingOpen=uid||null; if(!uid) paneMode='list'; switchView('community'); setTimeout(function(){ var t=document.querySelector('#cm-tabs [data-t="friends"]'); if(t) t.click(); },250); }
  window.mxFriendsOpen=function(){ pane=$('cm-friends'); if(pane&&!pane._b){ pane._b=1; pane.addEventListener('click',onPane); } startSocial(); tryPending(); renderPane(); };
  /* bouton « Envoyer à un ami » dans la fenêtre de partage d'un top */
  var sb=$('mx-share-box')||null;
  (function(){ var iv=setInterval(function(){ var row=document.querySelector('#mx-share-box .row'); if(!row) return; clearInterval(iv); var b=document.createElement('button'); b.id='mx-share-fr'; b.textContent='Envoyer à un ami'; row.appendChild(b); b.onclick=function(){ var k=window.__mxShareKind, u=me(); if(!u||!k) return; var fld=({anime:'topAnime',manga:'topManga',character:'topCharacters',op:'topOp',ed:'topEd',ost:'topOst'})[k]; window.mxSendTop(k,u[fld]||[],'Ton top est parti.'); }; },800); })();
  /* onglet Amis dans Communauté (créé par le script v11) */
  window.mxFriendsInit=function(){};
})();

/* ===== v16 : Ma liste (À voir / En cours / Vu / Abandonné) + Aléatoire ===== */
(function(){
  var ST=[['plan','À voir'],['now','En cours'],['done','Vu / Lu'],['drop','Abandonné']];
  function wt(){ return currentUser ? (currentUser.watch = currentUser.watch || {}) : null; }
  function paintStatus(){
    var box=document.getElementById('detail-mylist'); if(!box) return;
    var w=currentUser&&currentUser.watch||{}, cur=w[currentDetailKey]||'';
    box.querySelectorAll('button').forEach(function(b){ b.classList.toggle('active', b.dataset.s===cur); });
  }
  var rating=document.getElementById('detail-rating');
  if(rating){
    var box=document.createElement('div'); box.id='detail-mylist'; box.className='watch-row';
    box.innerHTML='<span class="watch-lab">Ma liste</span>'+ST.map(function(x){return '<button type="button" data-s="'+x[0]+'">'+x[1]+'</button>';}).join('');
    rating.parentNode.insertBefore(box,rating.nextSibling);
    box.addEventListener('click',function(e){
      var b=e.target.closest('button'); if(!b) return;
      if(!currentUser){ openAuthModal(); return; }
      var w=wt(); if(w[currentDetailKey]===b.dataset.s) delete w[currentDetailKey]; else w[currentDetailKey]=b.dataset.s;
      try{ savePersistentData(); }catch(err){} paintStatus();
    });
    var _rf=renderFavButton; renderFavButton=function(){ _rf.apply(this,arguments); paintStatus(); };
  }
  /* section dans le profil */
  var recos=document.getElementById('profile-recos');
  if(recos){
    var sec=document.createElement('div'); sec.className='detail-section'; sec.id='profile-watch';
    sec.innerHTML='<div class="section-label">Ma liste</div><div class="chips-row" id="pw-chips"></div><div class="grid" id="pw-grid"></div>';
    recos.parentNode.parentNode.insertBefore(sec,recos.parentNode);
    var cur='plan';
    function paintList(){
      var w=(currentUser&&currentUser.watch)||{}; var chips=document.getElementById('pw-chips');
      var cnt={}; Object.keys(w).forEach(function(k){ cnt[w[k]]=(cnt[w[k]]||0)+1; });
      chips.innerHTML=ST.map(function(x){ return '<button class="chip'+(x[0]===cur?' active':'')+'" data-s="'+x[0]+'">'+x[1]+' ('+(cnt[x[0]]||0)+')</button>'; }).join('');
      chips.querySelectorAll('.chip').forEach(function(c){ c.onclick=function(){ cur=c.dataset.s; paintList(); }; });
      var g=document.getElementById('pw-grid'); g.innerHTML='';
      var keys=Object.keys(w).filter(function(k){return w[k]===cur;});
      if(!keys.length){ g.innerHTML='<p class="profile-empty">Rien ici pour le moment. Choisis un statut sur une fiche.</p>'; return; }
      keys.forEach(function(k,i){ var r=resolveItemByKey(k); if(r&&r.item) g.appendChild(miniCard(r.item,r.type,i,function(){ openDetail(r.id,r.type); })); });
    }
    var _op2=openProfile; openProfile=function(){ _op2.apply(this,arguments); if(currentUser) paintList(); };
  }
  /* bouton Aléatoire */
  [['anime','#view-anime .hero'],['manga','#view-manga .hero']].forEach(function(p){
    var hero=document.querySelector(p[1]); if(!hero) return;
    var b=document.createElement('button'); b.type='button'; b.className='mx-daily-btn mx-rand-btn'; b.textContent='🎲 SURPRENDS-MOI';
    b.addEventListener('click',function(){ var arr=p[0]==='anime'?ANIME:MANGA; var it=arr[Math.floor(Math.random()*arr.length)]; openDetail(it.id,p[0]); });
    hero.appendChild(b);
  });
})();

/* ===== v16 : liens d'affiliation Amazon ===== */
(function(){
  var TAG='animedexfr-21';
  function link(q){ return 'https://www.amazon.fr/s?k='+encodeURIComponent(q)+'&tag='+TAG; }
  function paintAff(){
    var box=document.getElementById('detail-aff'), sec=document.getElementById('section-aff'); if(!box||!sec||!currentDetailKey) return;
    var r=resolveItemByKey(currentDetailKey); if(!r||!r.item){ sec.style.display='none'; return; }
    var t=r.item.title, isM=currentDetailKey.split(':')[0]==='manga', L=[];
    if(isM){ L.push(['Le manga (tome 1)', t+' manga tome 1']); L.push(['Tous les tomes', t+' manga']); L.push(['Produits dérivés', t+' figurine']); }
    else { L.push(['Blu-ray / DVD', t+' blu-ray dvd']); L.push(['Le manga', t+' manga']); L.push(['Figurines', t+' figurine']); }
    box.innerHTML=L.map(function(x){ return '<a href="'+link(x[1])+'" target="_blank" rel="sponsored nofollow noopener">'+x[0]+'</a>'; }).join('');
    sec.style.display='';
  }
  var _rf2=renderFavButton; renderFavButton=function(){ _rf2.apply(this,arguments); paintAff(); };
})();

/* ===== v17 : Conseiller IA (Gemini via /api/ia) ===== */
(function(){
  var css=document.createElement('style');
  css.textContent='.mx-ia-ov{position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.55);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 14px}.mx-ia-ov.show{display:flex}.mx-ia{background:var(--bg);color:var(--ink);border:2px solid var(--ink);width:100%;max-width:760px;padding:22px}.mx-ia h3{font-size:22px;margin-bottom:6px}.mx-ia p.s{font-size:13px;opacity:.7;margin-bottom:14px}.mx-ia textarea{width:100%;min-height:70px;border:2px solid var(--ink);background:transparent;color:inherit;padding:10px;font:inherit;resize:vertical}.mx-ia .row{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap}.mx-ia .ex{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.mx-ia .ex button{font-size:12px;padding:5px 9px;border:1px solid var(--ink);background:transparent;color:inherit;cursor:pointer}.mx-ia-res{margin-top:16px;display:grid;gap:12px}.mx-ia-it{display:flex;gap:12px;align-items:center;border:1px solid var(--ink);padding:8px;cursor:pointer}.mx-ia-it img{width:54px;height:76px;object-fit:cover;flex-shrink:0}.mx-ia-it b{display:block}.mx-ia-it span{font-size:13px;opacity:.8}.mx-ia-msg{margin-top:14px;font-size:13px}.mx-ia-note{margin-top:14px;font-size:11px;opacity:.55}';
  document.head.appendChild(css);
  var ov=document.createElement('div'); ov.className='mx-ia-ov'; ov.id='mx-ia-ov';
  ov.innerHTML='<div class="mx-ia" role="dialog" aria-label="Conseiller IA"><h3>✨ Conseiller IA</h3><p class="s">Décris ce que tu cherches, l\'IA choisit dans le catalogue ANIMEDEX.</p><textarea id="mx-ia-q" maxlength="240" placeholder="Ex : un animé triste avec des voyages dans le temps, pas trop long"></textarea><div class="ex" id="mx-ia-ex"></div><div class="row"><button type="button" class="mx-daily-btn" id="mx-ia-go">TROUVER</button><button type="button" class="back-btn" id="mx-ia-close">Fermer</button></div><div class="mx-ia-msg" id="mx-ia-msg"></div><div class="mx-ia-res" id="mx-ia-res"></div><div class="mx-ia-note">Suggestions générées par IA, uniquement parmi les fiches du site. Ta description est envoyée à Google Gemini pour répondre.</div></div>';
  document.body.appendChild(ov);
  var q=ov.querySelector('#mx-ia-q'), msg=ov.querySelector('#mx-ia-msg'), res=ov.querySelector('#mx-ia-res'), go=ov.querySelector('#mx-ia-go');
  ['un animé qui fait pleurer','un manga de combat avec une bonne histoire','quelque chose de court et drôle','un thriller psychologique'].forEach(function(t){
    var b=document.createElement('button'); b.type='button'; b.textContent=t; b.onclick=function(){ q.value=t; q.focus(); }; ov.querySelector('#mx-ia-ex').appendChild(b);
  });
  function close(){ ov.classList.remove('show'); }
  ov.querySelector('#mx-ia-close').onclick=close; ov.addEventListener('click',function(e){ if(e.target===ov) close(); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape') close(); });
  var busy=false;
  go.onclick=function(){
    var text=q.value.trim(); if(busy) return;
    if(text.length<3){ msg.textContent='Écris au moins quelques mots.'; return; }
    busy=true; go.textContent='…'; msg.textContent='L\'IA cherche…'; res.innerHTML='';
    var map={}, cat=[];
    ANIME.forEach(function(it){ var k='a:'+it.id; map[k]=['anime',it]; cat.push([k,it.title,(it.genres||[]).join(',')]); });
    MANGA.forEach(function(it){ var k='m:'+it.id; map[k]=['manga',it]; cat.push([k,it.title,(it.genres||[]).join(',')]); });
    fetch('/api/ia',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({q:text,cat:cat})})
      .then(function(r){ return r.json().then(function(j){ return {ok:r.ok,j:j}; }); })
      .then(function(o){
        if(!o.ok){ msg.textContent=o.j.error||'IA indisponible.'; return; }
        var picks=(o.j.picks||[]).filter(function(p){ return map[p.key]; });
        if(!picks.length){ msg.textContent='Rien de convaincant, reformule ta demande.'; return; }
        msg.textContent='';
        picks.forEach(function(p){
          var t=map[p.key][0], it=map[p.key][1], d=document.createElement('div'); d.className='mx-ia-it';
          var im=document.createElement('img'); im.src=it.image; im.alt=''; im.loading='lazy'; im.onerror=function(){ im.style.display='none'; };
          var w=document.createElement('div'), b=document.createElement('b'), s=document.createElement('span');
          b.textContent=it.title; s.textContent=p.why; w.appendChild(b); w.appendChild(s); d.appendChild(im); d.appendChild(w);
          d.onclick=function(){ close(); openDetail(it.id,t); };
          res.appendChild(d);
        });
      })
      .catch(function(){ msg.textContent='Connexion impossible, réessaie.'; })
      .then(function(){ busy=false; go.textContent='TROUVER'; });
  };
  [['#view-anime .hero'],['#view-manga .hero']].forEach(function(p){
    var hero=document.querySelector(p[0]); if(!hero) return;
    var b=document.createElement('button'); b.type='button'; b.className='mx-daily-btn mx-rand-btn'; b.textContent='✨ CONSEILLER IA';
    b.onclick=function(){ ov.classList.add('show'); q.focus(); };
    hero.appendChild(b);
  });
})();

/* ===== v17 : emplacements publicitaires (pages de jeux sans visuels protégés) =====
   Inactif tant que MX_ADS.client est vide. Une fois AdSense validé :
   renseigner client ('ca-pub-XXXXXXXXXXXXXXXX') et slot (id du bloc d'annonces). */
(function(){
  var MX_ADS={ client:'ca-pub-4801221579985379', slot:'', views:['view-imposter','view-blindtest'] };
  if(!MX_ADS.client||!MX_ADS.slot) return;
  var s=document.createElement('script'); s.async=true; s.crossOrigin='anonymous';
  s.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+MX_ADS.client; document.head.appendChild(s);
  MX_ADS.views.forEach(function(id){
    var v=document.getElementById(id); if(!v) return;
    var box=document.createElement('div'); box.className='mx-ad'; box.style.cssText='margin:28px 0;text-align:center;min-height:90px';
    box.innerHTML='<div style="font-size:10px;opacity:.5;margin-bottom:4px">PUBLICITÉ</div><ins class="adsbygoogle" style="display:block" data-ad-client="'+MX_ADS.client+'" data-ad-slot="'+MX_ADS.slot+'" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    v.appendChild(box);
    var done=false, io=new IntersectionObserver(function(en){ if(!done&&en[0].isIntersecting){ done=true; try{ (window.adsbygoogle=window.adsbygoogle||[]).push({}); }catch(e){} io.disconnect(); } });
    io.observe(box);
  });
})();

/* ===== v20 : envoyer une fiche à un ami ===== */
(function(){
  var box=document.getElementById('detail-mylist'); if(!box) return;
  var b=document.createElement('button'); b.type='button'; b.id='detail-send-friend'; b.textContent='Envoyer à un ami'; b.className='back-btn'; b.style.marginTop='8px';
  box.parentNode.insertBefore(b,box.nextSibling);
  b.addEventListener('click',function(){
    var r=resolveItemByKey(currentDetailKey||''); if(!r||!r.item||!window.mxSendItem) return;
    window.mxSendItem(r.id,r.type,r.item.title);
  });
})();

/* ===== v22 : index A–Z, animation d'onglet, bulles de discussion ===== */
(function(){
  function escH(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  var css=document.createElement('style'); css.id='mx-v22-css'; css.textContent=[
  /* animation d'onglet */
  '#mx-sweep{position:fixed;left:0;right:0;top:0;height:4px;z-index:301;background:linear-gradient(90deg,#ff2e63,#22d3ee);transform-origin:0 50%;transform:scaleX(0);opacity:0;pointer-events:none}',
  '#mx-sweep.go{animation:mxSweep .6s cubic-bezier(.7,0,.2,1)}',
  '@keyframes mxSweep{0%{transform:scaleX(0);opacity:1}55%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}',
  '.view.active{animation:mxViewIn .5s cubic-bezier(.16,1,.3,1) both}',
  '@keyframes mxViewIn{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}',
  '.view.mx-enter .grid .card{animation:mxCardIn .5s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(min(var(--ci,0),16)*30ms)}',
  '@keyframes mxCardIn{from{opacity:0;transform:translateY(26px) scale(.97)}to{opacity:1;transform:none}}',
  '@media (prefers-reduced-motion:reduce){.view.active{animation:none}#mx-sweep{display:none}.view.mx-enter .grid .card{animation:none}}',
  /* index A–Z */
  '.mx-az{position:sticky;top:var(--hh,64px);z-index:20;display:flex;gap:2px;overflow-x:auto;padding:8px 0;margin:0 0 14px;background:var(--bg);border-bottom:1px solid var(--line);scrollbar-width:none}',
  '.mx-az::-webkit-scrollbar{display:none}',
  '.mx-az button{flex:1 0 auto;min-width:30px;height:34px;border:0;background:none;border-radius:8px;font:600 12.5px var(--mono);color:var(--ink);cursor:pointer;transition:background .15s,color .15s}',
  '.mx-az button:hover:not(:disabled){background:var(--bg-alt)}',
  '.mx-az button.on{background:var(--ink);color:var(--bg)}',
  '.mx-az button:disabled{opacity:.22;cursor:default}',
  '.card.mx-flash{outline:3px solid var(--ink);outline-offset:3px}',
  /* avatars + bulles */
  '.fm-av{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:50%;color:#fff;font:700 17px var(--body);flex:none}',
  '.mb-day{text-align:center;margin:14px 0 6px}.mb-day span{font:10.5px var(--mono);letter-spacing:1px;text-transform:uppercase;color:var(--ink-faint);background:var(--bg-alt);padding:3px 11px;border-radius:99px}',
  '.mb-row{display:flex;gap:8px;padding:2px 12px;align-items:flex-end;animation:mxRise .22s ease both}',
  '.mb-row:not(.grp){margin-top:10px}.mb-row.own{flex-direction:row-reverse}',
  '.mb-av{width:30px;flex:none}.mb-av .fm-av{width:30px;height:30px;font-size:13px}',
  '.mb-col{max-width:min(80%,540px);display:flex;flex-direction:column;align-items:flex-start;min-width:0}.mb-row.own .mb-col{align-items:flex-end}',
  '.mb-name{font:600 11.5px var(--body);color:var(--ink-faint);margin:0 6px 3px}',
  '.mb-bub{padding:9px 14px;border-radius:20px;border-bottom-left-radius:6px;background:var(--bg-alt);color:var(--ink);font-size:14.5px;line-height:1.42;overflow-wrap:anywhere;white-space:pre-wrap;cursor:default}',
  '.mb-row.own .mb-bub{background:var(--ink);color:var(--bg);border-bottom-left-radius:20px;border-bottom-right-radius:6px}',
  '.mb-meta{display:none;align-items:center;gap:10px;font:10px var(--mono);color:var(--ink-faint);margin:3px 8px 0}',
  '.mb-row.show .mb-meta,.mb-row:hover .mb-meta{display:flex}',
  '.mb-meta .cm-act{margin-left:0}',
  '.mb-bub .th-card{display:flex;flex-direction:column;gap:7px;white-space:normal}.mb-bub .th-card button{align-self:flex-start;border:0;border-radius:99px;padding:7px 14px;font:700 12.5px var(--body);cursor:pointer;background:var(--ink);color:var(--bg)}',
  '.mb-row.own .mb-bub .th-card button{background:var(--bg);color:var(--ink)}',
  /* compositeur */
  '#view-community .cm-box{border-radius:16px;overflow:hidden}',
  '#view-community .cm-form{gap:8px;padding:10px;border-top:1px solid var(--line);align-items:center;position:relative}',
  '#view-community .cm-form input{flex:1;border:2px solid var(--ink);border-radius:99px;padding:11px 16px;background:var(--bg)}',
  '#view-community .cm-form button[type=submit],.fm-send{width:42px;height:42px;flex:none;border:0;border-radius:50%;background:var(--ink);color:var(--bg);font-size:16px;cursor:pointer;display:grid;place-items:center;padding:0;letter-spacing:0}',
  '.cm-emo,.fm-ic{width:40px;height:40px;flex:none;border:0;border-radius:50%;background:var(--bg-alt);color:var(--ink);font-size:18px;cursor:pointer;display:grid;place-items:center;padding:0}',
  '.cm-emo:hover,.fm-ic:hover{background:var(--line)}',
  '.cm-emopop{display:flex;flex-wrap:wrap;gap:2px;padding:8px 10px;border-top:1px solid var(--line);background:var(--bg)}.cm-emopop[hidden]{display:none}.cm-emopop button{border:0;background:none;font-size:22px;padding:4px 6px;cursor:pointer;border-radius:8px}.cm-emopop button:hover{background:var(--bg-alt)}',
  /* messagerie amis */
  '.fm-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px}.fm-head h3{font:400 22px var(--display)}',
  '.fm-list{border:2px solid var(--ink);border-radius:16px;overflow:hidden;background:var(--bg)}',
  '.fm-row{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;border:0;border-bottom:1px solid var(--line);background:var(--bg);color:var(--ink);text-align:left;cursor:pointer}.fm-row:last-child{border-bottom:0}.fm-row:hover{background:var(--bg-alt)}',
  '.fm-mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.fm-mid b{font:600 15px var(--body)}.fm-mid small{font-size:13px;color:var(--ink-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.fm-row.unread .fm-mid b,.fm-row.unread .fm-mid small{color:var(--ink);font-weight:700}',
  '.fm-side{display:flex;flex-direction:column;align-items:flex-end;gap:5px;font:10.5px var(--mono);color:var(--ink-faint)}.fm-badge{font-style:normal;background:var(--ink);color:var(--bg);border-radius:99px;min-width:20px;height:20px;padding:0 6px;display:grid;place-items:center;font:700 11px var(--body)}',
  '.fm-empty{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;padding:34px 20px;color:var(--ink-faint);font-size:14px}.fm-empty b{color:var(--ink);font-size:16px}',
  '.fm-thread{border:2px solid var(--ink);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;height:min(72vh,640px);background:var(--bg)}',
  '.fm-th-head{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line)}.fm-th-head .fm-av{width:36px;height:36px;font-size:15px}.fm-th-name{font:600 16px var(--body)}.fm-grow{flex:1}',
  '.fm-msgs{flex:1;overflow-y:auto;padding:6px 0 10px;-webkit-overflow-scrolling:touch}',
  '.fm-comp{display:flex;gap:8px;align-items:center;padding:10px;border-top:1px solid var(--line)}.fm-comp input{flex:1;min-width:0;border:2px solid var(--ink);border-radius:99px;padding:11px 16px;font:15px var(--body);background:var(--bg);color:var(--ink);outline:none}',
  '.fm-thread .th-note{padding:0 12px 8px;margin:0}',
  '#view-community .cm-form .cm-emo{width:40px;height:40px;border:0;border-radius:50%;background:var(--bg-alt);color:var(--ink);font-size:18px;padding:0}',
  '.fm-thread #fr-th{max-height:none;border:0;padding:6px 0 10px;margin:0;display:block;gap:0;flex:1;overflow-y:auto}',
  '@media (max-width:640px){.fm-thread{height:calc(100svh - 330px);min-height:340px}.mb-col{max-width:84%}}'
  ].join('\n');
  document.head.appendChild(css);

  /* avatar + bulles (utilisés par le chat et les amis) */
  window.mxAvatar=function(name){ var n=String(name||'?'), h=0; for(var i=0;i<n.length;i++) h=(h*31+n.charCodeAt(i))%360; return '<span class="fm-av" style="background:hsl('+h+' 52% 44%)">'+escH(n.charAt(0).toUpperCase())+'</span>'; };
  function dayLabel(d){ var n=new Date(), y=new Date(Date.now()-864e5); if(d.toDateString()===n.toDateString()) return 'Aujourd\'hui'; if(d.toDateString()===y.toDateString()) return 'Hier'; return d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}); }
  window.mxBubbles=function(items,opts){
    opts=opts||{}; var out='', lastDay='', prev=null;
    items.forEach(function(m){
      var d=new Date(m.ts||0), day=d.toDateString();
      if(day!==lastDay){ out+='<div class="mb-day"><span>'+escH(dayLabel(d))+'</span></div>'; lastDay=day; prev=null; }
      var grp=prev&&prev.uid===m.uid&&((m.ts||0)-(prev.ts||0))<5*60000;
      var hh=('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
      out+='<div class="mb-row'+(m.own?' own':'')+(grp?' grp':'')+'" data-id="'+escH(m.id)+'">'+
        (m.own?'':'<span class="mb-av">'+(grp?'':window.mxAvatar(m.name))+'</span>')+
        '<div class="mb-col">'+((!grp&&!m.own&&opts.showName)?'<div class="mb-name">'+escH(m.name||'Anonyme')+(m.admin?' <span class="cm-badge">Admin</span>':'')+'</div>':'')+
        '<div class="mb-bub">'+m.body+'</div><div class="mb-meta"><span>'+hh+'</span>'+(m.acts?'<span class="cm-act">'+m.acts+'</span>':'')+'</div></div></div>';
      prev=m;
    });
    return out;
  };

  /* animation au changement d'onglet */
  var sw=document.createElement('div'); sw.id='mx-sweep'; document.body.appendChild(sw);
  var _sv=window.switchView||switchView;
  switchView=function(v){
    try{ sw.classList.remove('go'); void sw.offsetWidth; sw.classList.add('go'); }catch(e){}
    var r=_sv.apply(this,arguments);
    setTimeout(function(){ var a=document.getElementById('view-'+v); if(a){ a.classList.add('mx-enter'); setTimeout(function(){ a.classList.remove('mx-enter'); },1100); } },120);
    return r;
  };

  /* index A–Z */
  function letterOf(t){ var c=String(t||'').trim().normalize('NFD').replace(/[̀-ͯ]/g,'').charAt(0).toUpperCase(); return /[A-Z]/.test(c)?c:'#'; }
  var LET='#ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), bars={};
  function hh(){ var h=document.querySelector('header'); document.documentElement.style.setProperty('--hh',(h?h.offsetHeight:64)+'px'); }
  hh(); window.addEventListener('resize',hh);
  ['anime','manga'].forEach(function(type){
    var grid=document.getElementById('grid-'+type); if(!grid) return;
    var bar=document.createElement('div'); bar.className='mx-az'; bar.setAttribute('role','navigation'); bar.setAttribute('aria-label','Aller à la lettre');
    bar.innerHTML=LET.map(function(l){ return '<button type="button" data-l="'+l+'" disabled>'+l+'</button>'; }).join('');
    grid.parentNode.insertBefore(bar,grid); bars[type]=bar;
    bar.addEventListener('click',function(e){
      var b=e.target.closest('button[data-l]'); if(!b||b.disabled) return;
      var sel=document.getElementById('sort-'+type);
      if(sel&&sel.value!=='title'){ sel.value='title'; sel.dispatchEvent(new Event('change')); }
      setTimeout(function(){
        var ix=(grid._list||[]).findIndex(function(x){ return letterOf(x.title)===b.dataset.l; });
        if(ix>=0) grid._upTo(ix+48);
        var t=grid.querySelector('.card[data-l="'+b.dataset.l+'"]'); if(!t) return;
        var off=(document.querySelector('header')?document.querySelector('header').offsetHeight:64)+bar.offsetHeight+10;
        window.scrollTo({top:t.getBoundingClientRect().top+window.scrollY-off,behavior:'smooth'});
        t.classList.add('mx-flash'); setTimeout(function(){ t.classList.remove('mx-flash'); },1400);
      },70);
    });
  });
  var _rg=renderGrid;
  renderGrid=function(list,gridId,countId,type){
    _rg.apply(this,arguments);
    if((gridId!=='grid-anime'&&gridId!=='grid-manga')||!bars[type]) return;
    var have={}; list.forEach(function(x){ have[letterOf(x.title)]=1; });
    bars[type].querySelectorAll('button').forEach(function(b){ b.disabled=!have[b.dataset.l]; });
  };
  /* lettre active pendant le défilement (tri par titre) */
  var tick=false;
  window.addEventListener('scroll',function(){
    if(tick) return; tick=true; requestAnimationFrame(function(){ tick=false;
      ['anime','manga'].forEach(function(type){
        var v=document.getElementById('view-'+type); if(!v||!v.classList.contains('active')) return;
        var sel=document.getElementById('sort-'+type), bar=bars[type]; if(!bar) return;
        var on=null;
        if(sel&&sel.value==='title'){ var lim=bar.getBoundingClientRect().bottom+4, cs=document.getElementById('grid-'+type).querySelectorAll('.card'); for(var i=0;i<cs.length;i++){ if(cs[i].getBoundingClientRect().bottom>lim){ on=cs[i].dataset.l; break; } } }
        bar.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on',b.dataset.l===on); });
      });
    });
  },{passive:true});
  try{ if(window.refreshAnime) refreshAnime(); if(window.refreshManga) refreshManga(); }catch(e){}
})();

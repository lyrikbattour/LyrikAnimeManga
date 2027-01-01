
(function(){
  var $=function(id){return document.getElementById(id);};
  var esc=function(t){return String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');};
  var root=document.documentElement, KEY='mx-cust', IMG='mx-cust-img';
  var WALLS=[
    ['none','Aucun',''],
    ['sakura','Sakura','linear-gradient(135deg,#ffd9e8 0%,#ff9ec0 55%,#c86bb0 100%)'],
    ['sunset','Sunset','linear-gradient(160deg,#ff9a3c 0%,#ff4d6d 50%,#4a1c78 100%)'],
    ['ocean','Océan','linear-gradient(160deg,#2de2e6 0%,#1a6dd6 55%,#0b1f55 100%)'],
    ['night','Nuit étoilée','radial-gradient(1.5px 1.5px at 20% 30%,#fff,transparent),radial-gradient(1.5px 1.5px at 70% 20%,#fff,transparent),radial-gradient(1px 1px at 40% 70%,#fff,transparent),radial-gradient(1.5px 1.5px at 85% 60%,#fff,transparent),radial-gradient(1px 1px at 10% 85%,#fff,transparent),linear-gradient(170deg,#0b1030,#1b1f5e 60%,#3a1c6e)'],
    ['rays','Rayons','repeating-conic-gradient(from 0deg at 50% 110%,#111 0 5deg,#2a2a2a 5deg 10deg)'],
    ['grid','Grille','linear-gradient(#0000 0 calc(100% - 1px),#0003 0) 0 0/32px 32px,linear-gradient(90deg,#0000 0 calc(100% - 1px),#0003 0) 0 0/32px 32px,#e9e9e9'],
    ['dots','Points','radial-gradient(#0006 1.4px,transparent 1.6px) 0 0/18px 18px,#f1e7d0'],
    ['matcha','Matcha','linear-gradient(150deg,#d9f0c2,#8fcf7a 55%,#2f7d57)'],
    ['neon','Néon','linear-gradient(135deg,#12002b,#7a00ff 50%,#00e5ff)']
  ];
  var ACC=['#ff4d2e','#e6007a','#7a3cff','#1a6dd6','#00a884','#e0a800','#111111','#ff7a00'];
  var S={wall:'none',wv:35,acc:'#ff4d2e',cover:'',nChat:false,nAnn:true};
  try{ var j=JSON.parse(localStorage.getItem(KEY)||'null'); if(j) for(var k in j) S[k]=j[k]; }catch(e){}
  function save(){ try{ localStorage.setItem(KEY,JSON.stringify(S)); }catch(e){} }
  function imgData(){ try{ return localStorage.getItem(IMG)||''; }catch(e){ return ''; } }

  var wall=document.createElement('div'); wall.id='mx-wall'; document.body.insertBefore(wall,document.body.firstChild);
  function apply(){
    root.style.setProperty('--accent',S.acc);
    var bg='';
    if(S.wall==='img'&&imgData()) bg='url('+imgData()+')';
    else if(S.wall==='ai'&&S.ai) bg='url("'+S.ai.replace(/"/g,'')+'")';
    else if(S.wall==='cover'&&S.cover) bg='url("'+S.cover.replace(/"/g,'')+'")';
    else { var w=WALLS.filter(function(x){return x[0]===S.wall;})[0]; if(w&&w[2]) bg=w[2]; }
    wall.style.background=bg;
    if(S.wall!=='grid'&&S.wall!=='dots'){ wall.style.backgroundSize='cover'; wall.style.backgroundPosition='center'; }
    wall.style.setProperty('--wv',String(S.wv/100));
    root.classList.toggle('mx-has-wall',!!bg);
  }
  apply();

  /* ---------- toast + annonce ---------- */
  var toast=document.createElement('div'); toast.id='mx-toast'; document.body.appendChild(toast); var tt=null;
  function showToast(title,text,onclick){
    toast.innerHTML='<b>'+esc(title)+'</b>'+esc(text); toast.classList.add('show'); toast.onclick=function(){ toast.classList.remove('show'); if(onclick) onclick(); };
    clearTimeout(tt); tt=setTimeout(function(){ toast.classList.remove('show'); },5500);
  }
  function osNotify(title,body){
    if(!('Notification' in window)||Notification.permission!=='granted') return;
    try{
      if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration){
        navigator.serviceWorker.getRegistration().then(function(r){ if(r&&r.showNotification) r.showNotification(title,{body:body,tag:'animedex'}); else new Notification(title,{body:body,tag:'animedex'}); }).catch(function(){ try{ new Notification(title,{body:body}); }catch(e){} });
      } else new Notification(title,{body:body,tag:'animedex'});
    }catch(e){}
  }
  var ann=document.createElement('div'); ann.id='mx-ann'; var hd=document.querySelector('header'); if(hd) hd.parentNode.insertBefore(ann,hd.nextSibling);
  function showAnn(a){ ann.innerHTML='<b>Annonce</b>'+esc(a.text)+'<button aria-label="Fermer">×</button>'; ann.classList.add('show'); ann.querySelector('button').onclick=function(){ ann.classList.remove('show'); }; }

  /* ---------- panneau Personnaliser ---------- */
  var ov=document.createElement('div'); ov.id='mx-cust-overlay';
  ov.innerHTML='<div id="mx-cust-box" role="dialog" aria-label="Personnaliser"><button id="mx-cust-x" aria-label="Fermer">✕</button><h3>Personnaliser</h3><div style="color:var(--ink-soft);font-size:13px">Les réglages sont enregistrés sur cet appareil.</div>'+
   '<h4>Fond d\'écran</h4><div class="mxc-walls" id="mxc-walls"></div>'+
   '<div class="mxc-row"><button class="back-btn" id="mxc-up" type="button">Ma propre image</button><input type="file" id="mxc-file" accept="image/*" style="display:none"></div>'+
   '<div class="mxc-row"><input type="text" id="mxc-cov" list="mxc-covl" placeholder="Ou la couverture d\'un animé…"><datalist id="mxc-covl"></datalist><button class="back-btn" id="mxc-covb" type="button">Appliquer</button></div>'+
   '<h4>Créer avec l\'IA</h4><div class="mxc-row" style="margin-top:0"><input type="text" id="mxc-ai" maxlength="200" placeholder="Ex : guerrier samouraï sous la pluie, néons violets"><button class="back-btn" id="mxc-aib" type="button">Générer</button></div><p class="mxc-note" id="mxc-ainote">Décris ton fond d\'écran en quelques mots. Image générée par un service gratuit externe, 10 à 40 secondes.</p>'+
   '<div class="mxc-sl"><span>Voile</span><input type="range" id="mxc-wv" min="0" max="90"><span id="mxc-wvv"></span></div>'+
   '<h4>Couleur d\'accent</h4><div class="mxc-acc" id="mxc-acc"></div>'+
   '<h4>Notifications</h4>'+
   '<div class="mxc-tg"><div>Annonces du site<small>Les nouveautés que j\'envoie à tout le monde.</small></div><button id="mxc-nann" type="button"></button></div>'+
   '<div class="mxc-tg"><div>Nouveaux messages du chat<small>Salon Général, quand tu n\'es pas dessus.</small></div><button id="mxc-nchat" type="button"></button></div>'+
   '<div class="mxc-row"><button class="back-btn" id="mxc-perm" type="button">Autoriser les notifications du navigateur</button></div>'+
   '<p class="mxc-note" id="mxc-permnote"></p>'+
   '<div class="mxc-row" style="margin-top:18px"><button class="back-btn" id="mxc-reset" type="button">Tout réinitialiser</button></div></div>';
  document.body.appendChild(ov);
  var wg=$('mxc-walls'); wg.innerHTML=WALLS.map(function(w){ return '<button class="mxc-wall" type="button" data-w="'+w[0]+'" style="'+(w[2]?'background:'+w[2]+';'+((w[0]==='grid'||w[0]==='dots')?'':'background-size:cover;')+'':'background:var(--bg-alt);')+'"><span>'+w[1]+'</span></button>'; }).join('');
  $('mxc-acc').innerHTML=ACC.map(function(c){ return '<button class="mxc-sw" type="button" data-c="'+c+'" style="background:'+c+'" aria-label="Couleur '+c+'"></button>'; }).join('');
  function paint(){
    wg.querySelectorAll('.mxc-wall').forEach(function(b){ b.classList.toggle('on',b.dataset.w===S.wall); });
    $('mxc-acc').querySelectorAll('.mxc-sw').forEach(function(b){ b.classList.toggle('on',b.dataset.c===S.acc); });
    $('mxc-wv').value=S.wv; $('mxc-wvv').textContent=S.wv+'%';
    var a=$('mxc-nann'),c=$('mxc-nchat'); a.textContent=S.nAnn?'Activé':'Désactivé'; a.classList.toggle('on',S.nAnn); c.textContent=S.nChat?'Activé':'Désactivé'; c.classList.toggle('on',S.nChat);
    var n=$('mxc-permnote'), pb=$('mxc-perm');
    if(!('Notification' in window)){ n.textContent='Ton navigateur ne gère pas les notifications. Tu verras quand même les alertes dans le site.'; pb.style.display='none'; }
    else if(Notification.permission==='granted'){ n.textContent='Notifications du navigateur autorisées. Elles s\'affichent quand le site est ouvert (même en arrière-plan).'; pb.style.display='none'; }
    else if(Notification.permission==='denied'){ n.textContent='Les notifications sont bloquées dans ton navigateur : autorise-les dans les réglages du site (cadenas à côté de l\'adresse).'; pb.style.display='none'; }
    else { n.textContent='Sans autorisation, tu verras seulement les alertes à l\'intérieur du site.'; pb.style.display=''; }
  }
  wg.addEventListener('click',function(e){ var b=e.target.closest('.mxc-wall'); if(!b) return; S.wall=b.dataset.w; save(); apply(); paint(); });
  $('mxc-acc').addEventListener('click',function(e){ var b=e.target.closest('.mxc-sw'); if(!b) return; S.acc=b.dataset.c; save(); apply(); paint(); });
  $('mxc-wv').addEventListener('input',function(){ S.wv=+this.value; save(); apply(); $('mxc-wvv').textContent=S.wv+'%'; });
  $('mxc-up').onclick=function(){ $('mxc-file').click(); };
  $('mxc-file').addEventListener('change',function(){
    var f=this.files&&this.files[0]; if(!f) return;
    var fr=new FileReader(); fr.onload=function(){ var im=new Image(); im.onload=function(){
      var m=1600, sc=Math.min(1,m/Math.max(im.width,im.height)), c=document.createElement('canvas'); c.width=Math.round(im.width*sc); c.height=Math.round(im.height*sc); c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      var d=c.toDataURL('image/jpeg',0.8);
      try{ localStorage.setItem(IMG,d); S.wall='img'; save(); apply(); paint(); }catch(e){ showToast('Image trop lourde','Choisis une image plus petite.'); }
    }; im.onerror=function(){ showToast('Image illisible','Essaie un autre fichier.'); }; im.src=fr.result; }; fr.readAsDataURL(f); this.value='';
  });
  (function(){ var dl=$('mxc-covl'); try{ dl.innerHTML=ANIME.map(function(a){ return '<option value="'+esc(a.title).replace(/"/g,'&quot;')+'">'; }).join(''); }catch(e){} })();
  $('mxc-covb').onclick=function(){ var v=$('mxc-cov').value.trim().toLowerCase(); if(!v) return; var a=ANIME.filter(function(x){return x.title.toLowerCase()===v;})[0]||ANIME.filter(function(x){return x.title.toLowerCase().indexOf(v)>-1;})[0]; if(!a||!a.image){ showToast('Introuvable','Choisis un titre dans la liste.'); return; } S.cover=a.image; S.wall='cover'; if(S.wv<45){ S.wv=55; } save(); apply(); paint(); };
  $('mxc-aib').onclick=function(){
    var q=$('mxc-ai').value.trim(), note=$('mxc-ainote'), btn=$('mxc-aib'); if(!q) return;
    var land=window.innerWidth>window.innerHeight, w=land?1280:720, h=land?720:1280, seed=Math.floor(Math.random()*1e6);
    var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(q+', anime style, wallpaper, highly detailed, no text')+'?width='+w+'&height='+h+'&nologo=true&seed='+seed;
    btn.disabled=true; note.textContent='Génération en cours… (10 à 40 secondes)';
    var im=new Image(), done=false, to=setTimeout(function(){ if(done) return; done=true; btn.disabled=false; note.textContent='Trop long ou service indisponible. Réessaie dans un moment.'; },70000);
    im.onload=function(){ if(done) return; done=true; clearTimeout(to); btn.disabled=false; S.ai=url; S.wall='ai'; if(S.wv>50) S.wv=35; save(); apply(); paint(); note.textContent='Fond appliqué. Clique sur Générer pour une autre version.'; };
    im.onerror=function(){ if(done) return; done=true; clearTimeout(to); btn.disabled=false; note.textContent='Le service d\'images ne répond pas. Réessaie plus tard.'; };
    im.src=url;
  };
  $('mxc-nann').onclick=function(){ S.nAnn=!S.nAnn; save(); paint(); };
  $('mxc-nchat').onclick=function(){ S.nChat=!S.nChat; save(); paint(); watchChat(); if(S.nChat) askPerm(); };
  function askPerm(){ if(!('Notification' in window)||Notification.permission!=='default') return; try{ var r=Notification.requestPermission(function(){ paint(); }); if(r&&r.then) r.then(paint); }catch(e){} }
  $('mxc-perm').onclick=askPerm;
  $('mxc-reset').onclick=function(){ S={wall:'none',wv:35,acc:'#ff4d2e',cover:'',ai:'',nChat:false,nAnn:true}; try{ localStorage.removeItem(IMG); }catch(e){} save(); apply(); paint(); watchChat(); };
  function open(){ paint(); ov.classList.add('show'); }
  function close(){ ov.classList.remove('show'); }
  $('mx-cust-x').onclick=close; ov.addEventListener('click',function(e){ if(e.target===ov) close(); });
  var hr=document.querySelector('.header-right');
  if(hr){ var b=document.createElement('button'); b.id='mx-cust'; b.type='button'; b.title='Personnaliser'; b.setAttribute('aria-label','Personnaliser l\'application');
    b.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.5-1.9-.3-1 .3-2.1 1.4-2.1H17a4 4 0 0 0 4-4c0-5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/></svg>';
    b.onclick=open; var th=$('mx-theme'); hr.insertBefore(b, th||$('auth-area')||hr.firstChild); }

  window.mxCust={get S(){return S;},save:save,apply:apply,paint:paint,showToast:showToast,osNotify:osNotify};
  /* ---------- notifications : annonces + chat ---------- */
  function whenFB(fn){ if(window.fbReady) fn(); else window.addEventListener('firebase-ready',fn,{once:true}); }
  function me(){ return (typeof currentUser!=='undefined')?currentUser:null; }
  var ADMIN='lyrikbattour@gmail.com';
  function isAdmin(){ var u=me(); return !!u&&String(u.email).toLowerCase()===ADMIN; }
  whenFB(function(){
    window.fbListenRoom('announce',function(d){
      if(!d||!d.text||!S.nAnn) return;
      var seen=0; try{ seen=+localStorage.getItem('mx-ann-seen')||0; }catch(e){}
      var fresh=d.ts>seen && (seen>0 || Date.now()-d.ts<3*864e5);
      if(!fresh) return;
      showAnn(d); try{ localStorage.setItem('mx-ann-seen',String(d.ts)); }catch(e){}
      if(document.hidden) osNotify('ANIMEDEX',d.text);
    },'chat_meta');
  });
  var unW=null, base=false, blockedW={};
  function watchChat(){
    if(unW){ unW(); unW=null; } base=false;
    if(!S.nChat) return;
    whenFB(function(){
      if(!S.nChat) return;
      var known={};
      unW=window.fbChatListen('general',function(list){
        var u=me(), mine=u?uidOf(u):null;
        if(!base){ list.forEach(function(m){ known[m.id]=1; }); base=true; return; }
        list.forEach(function(m){
          if(known[m.id]) return; known[m.id]=1;
          if(m.uid===mine) return;
          var onChat=document.getElementById('view-community')&&document.getElementById('view-community').classList.contains('active')&&!document.hidden;
          if(onChat) return;
          var txt=String(m.text||'').slice(0,120);
          showToast((m.name||'Chat')+' · Général',txt,function(){ switchView('community'); });
          if(document.hidden) osNotify((m.name||'Chat')+' · ANIMEDEX',txt);
          var nb=document.querySelector('.nav-btn[data-view="community"]'); if(nb&&!nb.querySelector('.mx-dot')) nb.insertAdjacentHTML('beforeend','<i class="mx-dot"></i>');
        });
      },function(){});
    });
  }
  new MutationObserver(function(){ var v=$('view-community'); if(v&&v.classList.contains('active')) document.querySelectorAll('.mx-dot').forEach(function(d){ d.remove(); }); }).observe(document.querySelector('main'),{subtree:true,attributes:true,attributeFilter:['class']});
  watchChat();

  /* ---------- envoi d'annonces (admin) ---------- */
  var adm=$('cm-admin');
  if(adm){
    var f=document.createElement('form'); f.id='cm-ann-form'; f.innerHTML='<input id="cm-ann-in" maxlength="200" placeholder="Annonce pour tout le monde…" aria-label="Annonce"><button class="back-btn" style="margin:0" type="submit">Envoyer</button>';
    adm.insertBefore(f,adm.firstChild.nextSibling);
    f.addEventListener('submit',function(e){ e.preventDefault(); if(!isAdmin()) return; var i=$('cm-ann-in'), t=i.value.trim(); if(!t) return; whenFB(function(){ window.fbSetRoom('announce',{text:t.slice(0,200),ts:Date.now(),by:me().name||''},'chat_meta').then(function(){ i.value=''; showToast('Annonce envoyée','Elle s\'affichera chez tous les visiteurs.'); }).catch(function(){ showToast('Échec','Annonce non envoyée (règles Firebase).'); }); });
    });
  }
})();

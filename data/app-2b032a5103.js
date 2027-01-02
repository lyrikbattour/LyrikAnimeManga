/* v23 — combats de l'accueil, menu « Jeux », liens vers les nouvelles pages */
(function(){
'use strict';
var P=window.MX_LANG==='en'?'/en':'',$=function(s){return document.querySelector(s)};
/* aperçu léger (6 s, sans son) du dernier combat, seulement quand il est à l'écran */
(function(){
  var f=$('.cb-f');if(!f||!('IntersectionObserver' in window))return;
  var c=navigator.connection||{};
  if(c.saveData||/(^|-)2g$/.test(c.effectiveType||'')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  var v;function go(){new IntersectionObserver(function(es){es.forEach(function(x){
    if(x.isIntersecting){if(!v){v=document.createElement('video');v.muted=v.loop=v.playsInline=true;v.setAttribute('aria-hidden','true');v.onplaying=function(){v.classList.add('on')};v.src='/videos/apercu-'+f.dataset.pv+'.mp4';f.insertBefore(v,f.querySelector('.cb-ia'))}var p=v.play();if(p)p.catch(function(){})}
    else if(v)v.pause()})},{threshold:.4}).observe(f)}
  if(document.readyState==='complete')setTimeout(go,900);else addEventListener('load',function(){setTimeout(go,900)});
})();
if(P)document.querySelectorAll('.cb a,a[data-l23],.cb-k a,#mx-tabbar a').forEach(function(a){a.setAttribute('href',P+a.getAttribute('href'))});
function link(cls,href,t){var a=document.createElement('a');a.className=cls;a.href=P+href;a.textContent=t;return a}
/* menu ordinateur : jeux regroupés, lien Combats */
var nav=$('#main-nav');
if(nav){
  nav.insertBefore(link('nav-btn lk','/combats','Combats'),nav.querySelector('[data-view=quiz]'));
  var g=document.createElement('button');g.type='button';g.className='nav-btn';g.id='mx23-games';g.textContent='Jeux ▾';g.setAttribute('aria-haspopup','true');g.setAttribute('aria-expanded','false');
  nav.insertBefore(g,nav.querySelector('[data-view=quiz]'));
  var p=document.createElement('div');p.className='mx23-p';p.id='mx23-p';document.body.appendChild(p);
  ['quiz','blindtest','imposter','auction'].forEach(function(k){var b=nav.querySelector('[data-view='+k+']');if(b){b.classList.remove('nav-btn');b.classList.add('mx23-i');p.appendChild(b)}});
  p.appendChild(link('mx23-i','/tournoi','Tournoi de personnages'));p.appendChild(link('mx23-i','/tier-list','Tier list'));p.appendChild(link('mx23-i','/quel-anime','Quel anime regarder ?'));p.appendChild(link('mx23-i','/jeux','Tous les jeux'));
  nav.insertBefore(link('nav-btn lk','/calendrier','Calendrier'),nav.querySelector('.lk'));var sz=nav.querySelector('[data-view=saison]');if(sz)sz.style.display='none';
  var set=function(o){if(o){var r=g.getBoundingClientRect();p.style.top=(r.bottom+6)+'px';p.style.left=Math.min(r.left,innerWidth-210)+'px'}p.classList.toggle('on',o);g.setAttribute('aria-expanded',String(o))};
  g.addEventListener('click',function(e){e.stopPropagation();set(!p.classList.contains('on'));if(p.classList.contains('on'))p.firstElementChild.focus()});
  document.addEventListener('click',function(){set(false)});addEventListener('scroll',function(){set(false)},{passive:true});addEventListener('resize',function(){set(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&p.classList.contains('on')){set(false);g.focus()}});
  var GV={quiz:1,blindtest:1,imposter:1,auction:1},ind=$('#nav-indicator');
  var mark=function(v){p.querySelectorAll('[data-view]').forEach(function(b){b.classList.toggle('active',b.dataset.view===v)});g.classList.toggle('active',!!GV[v]);if(GV[v]&&ind){ind.style.left=g.offsetLeft+'px';ind.style.width=g.offsetWidth+'px'}};
  var _s=switchView;switchView=function(v){var r=_s.apply(this,arguments);mark(v);return r};
}
/* ouvre une vue demandée par une autre page du site : ?vue=manga, ?vue=games, ?vue=search… */
(function(){var m=/[?&]vue=([a-z]+)/.exec(location.search);if(!m)return;addEventListener('load',function(){setTimeout(function(){
  var v=m[1],c=function(q){var b=$(q);if(b)b.click()};try{history.replaceState(null,'',location.pathname)}catch(e){}
  if(v==='search')c('#mx-search-btn');
  else if(v==='games'){if(innerWidth<=640)c('#mx-tabbar [data-t=games]');else switchView('quiz')}
  else if(v==='profile')fbWait(function(){c('#mx-tabbar [data-t=profile]')});
  else if(/^(manga|quiz|blindtest|imposter|auction)$/.test(v))switchView(v);
  else if(v==='community')c('#main-nav [data-view=community]');
},350)})})();
/* laisse à Firebase le temps de retrouver la session avant de décider s'il faut demander la connexion */
function fbWait(f){if(window.fbReady)return setTimeout(f,60);var d=0,g=function(){if(!d){d=1;setTimeout(f,60)}};addEventListener('firebase-ready',g);setTimeout(g,4000)}
/* ?connexion=1 : ouvre la fenêtre de compte ; &retour=/combat-… : ramène ensuite sur le combat, où le vote part tout seul */
if(/[?&]connexion=1/.test(location.search))addEventListener('load',function(){
  var q=new URLSearchParams(location.search).get('retour')||'',back=/^\/(en\/)?combat-[a-z-]+$/.test(q)?q:'',ov=$('#modal-overlay'),gone=false;
  try{history.replaceState(null,'',location.pathname)}catch(e){}
  function ret(ok){if(gone||!back)return;gone=true;location.replace(back+(ok?'?vote=1':''))}
  function member(){return window.fbMember&&typeof currentUser!=='undefined'&&currentUser}
  fbWait(function(){
    if(member())return ret(true);
    openAuthModal();
    if(!back)return;
    var t=$('#modal-overlay [data-tab=signup]');if(t)t.click();
    var n=document.createElement('p');n.id='mx23-vn';n.textContent='Plus qu’une étape pour voter. Tu reviens au combat juste après.';var tabs=$('#modal-overlay .modal-tabs');tabs.parentNode.insertBefore(n,tabs);
    var closed=0,okd=0,i=setInterval(function(){
      if(member()&&(!ov.classList.contains('show')||++okd>26)){clearInterval(i);setTimeout(function(){ret(true)},900);return} /* l'inscription finit d'enregistrer le profil avant de fermer la fenêtre */
      if(ov.classList.contains('show')){closed=0;return}
      if(window.fbMember)return;                       /* connexion en cours : on attend le profil */
      if(++closed>5){clearInterval(i);ret(false)}      /* fenêtre fermée sans se connecter */
    },300);
  });
});
/* barre d'onglets mobile : « Liste » passe dans l'en-tête, « Combats » prend sa place */
(function(){
  var tb=$('#mx-tabbar [data-t=list]'),hr=$('.header-right'),nl=$('.mx-list-nav');
  if(tb)tb.remove();
  if(hr&&nl){var b=document.createElement('button');b.type='button';b.id='mx23-list';b.title='Ma liste';b.setAttribute('aria-label','Ma liste');b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';b.onclick=function(){nl.click()};hr.insertBefore(b,hr.firstChild)}
  /* la barre A–Z ne doit pas rester collée une fois la grille passée */
  if('IntersectionObserver' in window){var ab=$('#mx-about');if(ab)new IntersectionObserver(function(e){var x=e[e.length-1];document.documentElement.classList.toggle('mx23-noaz',x.isIntersecting||x.boundingClientRect.top<0)}).observe(ab)}
})();
/* menu mobile */
var mp=$('#mobile-nav-panel');
if(mp){mp.insertBefore(link('mobile-nav-btn','/combats','Combats'),mp.querySelector('[data-view=quiz]'));mp.appendChild(link('mobile-nav-btn','/tournoi','Tournoi de personnages'))}
var sg=$('#mx-sheet .mx-sh-g');
if(sg){sg.appendChild(link('','/tier-list','Tier list'));sg.appendChild(link('','/tournoi','Tournoi'));sg.appendChild(link('','/quel-anime','Quel anime ?'));var pg=document.createElement('button');pg.type='button';pg.textContent='Ma progression';pg.onclick=function(){$('#mx-sheet').classList.remove('open');var c=$('#mx-xpchip');if(c)c.click()};sg.appendChild(pg)}
})();

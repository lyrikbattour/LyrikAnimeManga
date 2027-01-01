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
if(P)document.querySelectorAll('.cb a,a[data-l23]').forEach(function(a){a.setAttribute('href',P+a.getAttribute('href'))});
function link(cls,href,t){var a=document.createElement('a');a.className=cls;a.href=P+href;a.textContent=t;return a}
/* menu ordinateur : jeux regroupés, lien Combats */
var nav=$('#main-nav');
if(nav){
  nav.insertBefore(link('nav-btn lk','/combats','Combats'),nav.querySelector('[data-view=quiz]'));
  var g=document.createElement('button');g.type='button';g.className='nav-btn';g.id='mx23-games';g.textContent='Jeux ▾';g.setAttribute('aria-haspopup','true');g.setAttribute('aria-expanded','false');
  nav.insertBefore(g,nav.querySelector('[data-view=quiz]'));
  var p=document.createElement('div');p.className='mx23-p';p.id='mx23-p';document.body.appendChild(p);
  ['quiz','blindtest','imposter','auction'].forEach(function(k){var b=nav.querySelector('[data-view='+k+']');if(b){b.classList.remove('nav-btn');b.classList.add('mx23-i');p.appendChild(b)}});
  p.appendChild(link('mx23-i','/tournoi','Tournoi de personnages'));
  var set=function(o){if(o){var r=g.getBoundingClientRect();p.style.top=(r.bottom+6)+'px';p.style.left=Math.min(r.left,innerWidth-210)+'px'}p.classList.toggle('on',o);g.setAttribute('aria-expanded',String(o))};
  g.addEventListener('click',function(e){e.stopPropagation();set(!p.classList.contains('on'));if(p.classList.contains('on'))p.firstElementChild.focus()});
  document.addEventListener('click',function(){set(false)});addEventListener('scroll',function(){set(false)},{passive:true});addEventListener('resize',function(){set(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&p.classList.contains('on')){set(false);g.focus()}});
  var GV={quiz:1,blindtest:1,imposter:1,auction:1},ind=$('#nav-indicator');
  var mark=function(v){p.querySelectorAll('[data-view]').forEach(function(b){b.classList.toggle('active',b.dataset.view===v)});g.classList.toggle('active',!!GV[v]);if(GV[v]&&ind){ind.style.left=g.offsetLeft+'px';ind.style.width=g.offsetWidth+'px'}};
  var _s=switchView;switchView=function(v){var r=_s.apply(this,arguments);mark(v);return r};
}
/* lien direct vers la connexion (pages Combats) */
if(/[?&]connexion=1/.test(location.search))addEventListener('load',function(){setTimeout(function(){try{history.replaceState(null,'',location.pathname);if(typeof currentUser==='undefined'||!currentUser)openAuthModal()}catch(e){}},1200)});
/* menu mobile */
var mp=$('#mobile-nav-panel');
if(mp){mp.insertBefore(link('mobile-nav-btn','/combats','Combats'),mp.querySelector('[data-view=quiz]'));mp.appendChild(link('mobile-nav-btn','/tournoi','Tournoi de personnages'))}
var sg=$('#mx-sheet .mx-sh-g');
if(sg){sg.appendChild(link('','/tournoi','Tournoi'));sg.appendChild(link('','/combats','Combats'))}
})();

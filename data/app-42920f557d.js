/* v22 — interface épurée : raccourcis compacts, panneaux « Aujourd'hui » en onglets, recherche dans l'en-tête */
(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)};
function L(k,d){try{var v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}}
function S(k,v){try{localStorage.setItem(k,v)}catch(e){}}
var css=document.createElement('style');css.id='mx22-css';css.textContent=[
/* raccourcis de l'accueil : une ligne de petites pastilles */
'.mx22-quick{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}',
'.mx22-quick .mx-rand-btn{margin:0!important;padding:8px 12px!important;font-size:11px!important;letter-spacing:.6px!important;background:var(--bg)!important;color:var(--ink)!important;border:1.5px solid var(--ink)!important;box-shadow:none!important;width:auto!important}',
'.mx22-quick .mx-rand-btn:hover{background:var(--ink)!important;color:var(--bg)!important}',
'@media (max-width:640px){.mx22-quick{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-left:-14px;margin-right:-14px;padding:0 14px 2px}.mx22-quick::-webkit-scrollbar{display:none}.mx22-quick .mx-rand-btn{flex:0 0 auto;white-space:nowrap}}',
/* panneaux du jour en onglets (mobile) */
'.mx22-tabs{display:none}',
'@media (max-width:760px){#mx18-today.mx22-on{display:block}#mx18-today.mx22-on .p{display:none;animation:none}#mx18-today.mx22-on .p.mx22-sel{display:block}',
'.mx22-tabs{display:flex;gap:0;overflow-x:auto;scrollbar-width:none;margin:22px 0 -2px;border:2px solid var(--ink);border-bottom:0}.mx22-tabs::-webkit-scrollbar{display:none}',
'.mx22-tabs button{flex:1 0 auto;border:0;border-right:1px solid var(--line);background:var(--bg);color:var(--ink-soft);font:700 10.5px/1 var(--mono,monospace);letter-spacing:1px;text-transform:uppercase;padding:11px 12px;cursor:pointer;white-space:nowrap}',
'.mx22-tabs button:last-child{border-right:0}.mx22-tabs button.on{background:var(--ink);color:var(--bg)}',
'#mx18-today.mx22-on{margin-top:0}#mx18-today.mx22-on .p h4 b{display:none}}',
/* progression compacte du profil */
'.mx22-mini{display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 0 2px;font-size:13px;color:var(--ink-soft)}.mx22-mini b{color:var(--ink)}',
'.mx22-more{margin-top:10px;border:0;background:none;padding:4px 0;font:700 11px/1 var(--mono,monospace);letter-spacing:1px;text-transform:uppercase;color:var(--ink);cursor:pointer;text-decoration:underline;text-underline-offset:3px}',
'#mx14-prof{padding:14px 16px!important}',
/* recherche dans l'en-tête */
'#mx22-search{width:38px;height:38px;border:2px solid var(--ink);background:var(--bg);color:var(--ink);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;flex:0 0 auto}',
'#mx22-search svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:2.4;stroke-linecap:round}',
'@media (max-width:640px){#mx-tabbar [data-t="search"]{display:none!important}#mx-cust{display:none!important}}',
'@media (max-width:379px){#mx-xpchip{display:none!important}}',
'.mx22-cust-row{margin-top:10px}'
].join('\n');document.head.appendChild(css);

/* 1) raccourcis de l'accueil regroupés sous le bouton du défi */
function groupHero(){
  var hero=$('#view-anime .hero');if(!hero)return;
  var row=$('.mx22-quick',hero);
  var btns=[].slice.call(hero.querySelectorAll(':scope > .mx-rand-btn'));
  if(!btns.length)return;
  if(!row){row=document.createElement('div');row.className='mx22-quick';row.setAttribute('role','group');row.setAttribute('aria-label','Raccourcis');var d=$('#mx-daily-btn',hero);(d||hero.lastChild).insertAdjacentElement('afterend',row)}
  btns.forEach(function(b){row.appendChild(b)});
}
/* 2) panneaux « Aujourd'hui » : un onglet par panneau sur mobile */
var tabSel=L('mx22_tab','');
function tabsToday(){
  var box=$('#mx18-today');if(!box)return;
  var ps=[].slice.call(box.querySelectorAll(':scope > .p'));if(ps.length<2)return;
  var labels=ps.map(function(p){var b=p.querySelector('h4 b');return b?b.textContent.trim():'…'});
  var bar=$('.mx22-tabs');
  if(!bar){bar=document.createElement('div');bar.className='mx22-tabs';bar.setAttribute('role','tablist');box.parentNode.insertBefore(bar,box);
    bar.addEventListener('click',function(e){var t=e.target.closest('button');if(!t)return;tabSel=t.dataset.l;S('mx22_tab',tabSel);paint()})}
  var sig=labels.join('|');
  if(bar.dataset.sig!==sig){bar.dataset.sig=sig;bar.innerHTML=labels.map(function(l){return '<button type="button" role="tab" data-l="'+l.replace(/"/g,'&quot;')+'">'+l+'</button>'}).join('')}
  box.classList.add('mx22-on');paint();
  function paint(){
    var i=labels.indexOf(tabSel);if(i<0)i=0;
    ps.forEach(function(p,k){p.classList.toggle('mx22-sel',k===i)});
    [].forEach.call(bar.children,function(b,k){b.classList.toggle('on',k===i);b.setAttribute('aria-selected',k===i)});
  }
}
/* 3) recherche dans l'en-tête + palette déplacée dans le profil sur mobile */
function headerSearch(){
  if($('#mx22-search'))return;
  var hr=$('.header-right');if(!hr)return;
  var b=document.createElement('button');b.type='button';b.id='mx22-search';b.title='Rechercher (Ctrl+K)';b.setAttribute('aria-label','Rechercher');
  b.innerHTML='<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/></svg>';
  b.onclick=function(){var s=$('#mx-search-btn');if(s)s.click()};
  var th=$('#mx-theme')||$('#mx-cust');if(th)th.parentNode.insertBefore(b,th);else hr.insertBefore(b,hr.firstChild);
}
function custInProfile(){
  var v=$('#view-profile');if(!v||$('#mx22-cust',v))return;var c=$('#mx-cust');if(!c)return;
  var d=document.createElement('div');d.className='detail-section mx22-cust-row';d.id='mx22-cust';
  d.innerHTML='<button type="button" class="back-btn">🎨 Personnaliser l’apparence</button>';
  d.firstChild.onclick=function(){c.click()};
  var lo=$('#mx-logout');if(lo)lo.parentNode.insertBefore(d,lo);else v.appendChild(d);
}
function watch(){var t=$('#mx18-today');if(t&&!t._mx22){t._mx22=1;new MutationObserver(function(){clearTimeout(t._t);t._t=setTimeout(tabsToday,40)}).observe(t,{childList:true})}
  var hero=$('#view-anime .hero');if(hero&&!hero._mx22){hero._mx22=1;new MutationObserver(function(){clearTimeout(hero._t);hero._t=setTimeout(groupHero,40)}).observe(hero,{childList:true})}}
function run(){try{groupHero()}catch(e){}try{tabsToday()}catch(e){}try{headerSearch()}catch(e){}try{watch()}catch(e){}}
var mo=new MutationObserver(function(){clearTimeout(mo.t);mo.t=setTimeout(run,60)});
function start(){run();var h=$('#view-anime');if(h)mo.observe(h,{childList:true,subtree:false})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
window.addEventListener('load',function(){setTimeout(run,300);setTimeout(run,1500)});
try{var _op=openProfile;openProfile=function(){var r=_op.apply(this,arguments);setTimeout(custInProfile,30);return r}}catch(e){}
})();

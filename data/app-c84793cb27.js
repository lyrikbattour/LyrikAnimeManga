
(function(){
'use strict';
var $=function(i){return document.getElementById(i)},EN=window.MX_LANG==='en',T=function(s){return window.mxT?window.mxT(s):s};
var RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}}
function dk(d){d=d||new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()}
function fb(){return new Promise(function(r){if(window.fbReady)return r(true);var n=0,t=setInterval(function(){if(window.fbReady||++n>40){clearInterval(t);r(!!window.fbReady)}},250)})}
function open_(id,type){try{openDetail(id,type||'anime');window.scrollTo(0,0)}catch(e){}}
var SN=(function(){var d=new Date(),m=d.getMonth(),i=m<3?0:m<6?1:m<9?2:3;return{k:['WINTER','SPRING','SUMMER','FALL'][i]+'-'+d.getFullYear(),n:(EN?['Winter','Spring','Summer','Fall']:['Hiver','Printemps','Été','Automne'])[i]+' '+d.getFullYear()}})(),SEASON_KEY=SN.k;
function seasonItems(){try{return ANIME.filter(function(a){return a.x})}catch(e){return[]}}
/* séries de la saison en cours (repli : toutes celles en diffusion, tant que la saison n'est pas chargée) */
function curItems(){var l=seasonItems().filter(function(a){return a.x.season===SN.n});return l.length>4?l:seasonItems()}
// ---------- 1. mise à jour automatique de la saison ----------
function mergeSeason(d){if(!d)return;var added=0,ids={};ANIME.forEach(function(a){ids[a.id]=1});
 var byAl={};ANIME.forEach(function(a){if(a.al)byAl[a.al]=a});
 Object.keys(d.next||{}).forEach(function(al){var a=byAl[al];if(a&&a.x)a.x.next=d.next[al]});
 (d.items||[]).forEach(function(it){if(byAl[it.al])return;var id=it.id;while(ids[id])id+='-s';it.id=id;ids[id]=1;
  if(EN){it.summary=it.summary_en||it.summary;it.seasons=it.seasons_en||it.seasons;if(it.x)it.x.season=it.x.season_en||it.x.season;(it.characters||[]).forEach(function(c){c.desc=c.desc_en||'';c.role=c.role==='Personnage principal'?'Main character':'Supporting character'})}
  ANIME.push(it);byAl[it.al]=it;added++});
 (function(){var l=curItems();if(l.length&&l[0].x.season===SN.n){var w={};l.forEach(function(a){w[a.id]=1});window.MX_NEWIDS=w}})();
 if(added){try{refreshAnime()}catch(e){}var tg=$('anime-count-tag');if(tg)tg.textContent=T('Base de données · '+ANIME.length+' animés');}
 build()}
fetch('/api/season').then(function(r){return r.ok?r.json():null}).then(mergeSeason).catch(function(){});
// ---------- 2. accueil vivant ----------
function nextOf(x){if(!x||!x.next)return null;var at=x.next.airingAt,ep=x.next.episode,now=Date.now()/1000;while(at<now-6*3600){at+=7*86400;ep++}if(x.ep&&ep>x.ep)return null;return{ep:ep,at:at}}
function hm(t){var d=new Date(t*1000);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
function untilTxt(sec){var d=Math.floor(sec/86400),h=Math.floor(sec%86400/3600),m=Math.floor(sec%3600/60);return d>0?d+' j '+h+' h':h>0?h+' h '+m+' min':m+' min'}
function aotd(){var L=ANIME.filter(function(a){return a.image&&a.summary});var h=0,s=String(dk());for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return L[h%L.length]}
function row(a,right,cls,n){return '<li data-id="'+esc(a.id)+'">'+(n?'<span class="n">'+n+'</span>':'')+'<img loading="lazy" alt="" src="'+esc(a.image)+'"><span class="t">'+esc(a.title)+'</span>'+(right?'<small class="'+(cls||'')+'">'+right+'</small>':'')+'</li>'}
var TREND=[],VOTES={};
function build(){var hero=document.querySelector('#view-anime .hero');if(!hero)return;var box=$('mx18-today');if(!box){box=document.createElement('section');box.id='mx18-today';box.setAttribute('aria-label',T("Aujourd'hui sur ANIMEDEX"));hero.insertAdjacentElement('afterend',box)}
 var a=aotd(),now=Date.now()/1000,sod=new Date();sod.setHours(0,0,0,0);var s0=sod/1000,s1=s0+86400;
 var air=seasonItems().map(function(it){var n=nextOf(it.x);return n?{it:it,n:n}:null}).filter(Boolean);
 var today=seasonItems().map(function(it){var x=it.x;if(!x||!x.next)return null;var at=x.next.airingAt,ep=x.next.episode;while(at<s0){at+=604800;ep++}while(at-604800>=s0){at-=604800;ep--}if(at>=s1||ep<1||(x.ep&&ep>x.ep))return null;return{it:it,n:{at:at,ep:ep}}}).filter(Boolean).sort(function(p,q){return p.n.at-q.n.at});
 var soon=air.filter(function(o){return o.n.at>=now}).sort(function(p,q){return p.n.at-q.n.at}).slice(0,5);
 var rel=today.length?today.slice(0,6):soon;
 var relH=rel.length?'<ul class="mx18-list">'+rel.map(function(o){var d=o.n.at-now;return row(o.it,(d<=0?T('Sorti')+' · ':'')+T('Ép.')+' '+o.n.ep+' · '+(d<86400?hm(o.n.at):untilTxt(d)),d<3*3600&&d>0?'hot':'')}).join('')+'</ul>':'<p class="mx18-empty">'+T('Aucune sortie prévue.')+'</p>';
 var trH=TREND.length?'<ul class="mx18-list">'+TREND.slice(0,5).map(function(t,i){return row(t.a,t.c+' 👁',i===0?'hot':'',i+1)}).join('')+'</ul>':'<ul class="mx18-list">'+curItems().slice(0,5).map(function(a,i){return row(a,'',null,i+1)}).join('')+'</ul>';
 var my=ls('mx_vote_'+SEASON_KEY),tot=0;Object.keys(VOTES).forEach(function(k){tot+=VOTES[k]});
 var top=curItems().map(function(a){return{a:a,v:VOTES['v_'+a.al]||0}}).sort(function(p,q){return q.v-p.v}).slice(0,3);
 var voH='<div class="mx18-vote">'+(tot?top.map(function(o,i){var pc=Math.round(o.v*100/tot);return '<div style="margin-bottom:8px"><ul class="mx18-list">'+row(o.a,pc+' %','',i+1)+'</ul><div class="bar"><span style="width:'+pc+'%"></span></div></div>'}).join(''):'<p class="mx18-empty">'+T('Sois le premier à voter !')+'</p>')+'<button type="button" class="mx18-btn" data-vote>'+(my?T('Changer mon vote'):T('🗳️ Voter'))+'</button>'+(tot?' <small style="font:600 10px var(--mono,monospace);color:var(--ink-faint)">'+tot+' '+T('votes')+'</small>':'')+'</div>';
 box.innerHTML='<div class="p"><h4><b>'+T('Anime du jour')+'</b><i>'+new Date().toLocaleDateString(EN?'en-US':'fr-FR',{day:'numeric',month:'short'})+'</i></h4>'+(a?'<div class="mx18-aotd" data-id="'+esc(a.id)+'"><img alt="" src="'+esc(a.image)+'"><div><div class="g">'+esc((a.genres||[]).slice(0,3).join(' · '))+'</div><div class="t">'+esc(a.title)+'</div><div class="s">'+esc(a.summary)+'</div></div></div>':'')+'</div>'+
  '<div class="p"><h4><b>'+(today.length?T('Sorties du jour'):T('Prochains épisodes'))+'</b><i>● '+T('en direct')+'</i></h4>'+relH+'</div>'+
  '<div class="p"><h4><b>'+T('Tendances')+'</b><i>'+T("aujourd'hui")+'</i></h4>'+trH+'</div>'+
  '<div class="p"><h4><b>'+T('Anime de la saison')+'</b><i>'+T('vote')+'</i></h4>'+voH+'</div>'}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('#mx18-today [data-id]');if(t){open_(t.getAttribute('data-id'));return}var v=e.target.closest&&e.target.closest('[data-vote]');if(v)voteModal()});
async function loadTrend(){if(!(await fb())||!window.fbGetDoc)return;try{var d=(await window.fbGetDoc('chat_meta','vw_'+dk()))||{};var y=new Date();y.setDate(y.getDate()-1);if(Object.keys(d).length<3){var d2=(await window.fbGetDoc('chat_meta','vw_'+dk(y)))||{};Object.keys(d2).forEach(function(k){d[k]=(d[k]||0)+Math.ceil(d2[k]/3)})}
 var map={};ANIME.forEach(function(a){map['anime_'+a.id]=a});try{MANGA.forEach(function(a){map['manga_'+a.id]=a})}catch(e){}
 TREND=Object.keys(d).filter(function(k){return map[k]&&typeof d[k]==='number'}).map(function(k){return{a:map[k],c:d[k],k:k}}).sort(function(p,q){return q.c-p.c});build()}catch(e){}}
async function loadVotes(){if(!(await fb())||!window.fbGetDoc)return;try{VOTES=(await window.fbGetDoc('chat_meta','vote_'+SEASON_KEY))||{};build()}catch(e){}}
function voteModal(){var my=ls('mx_vote_'+SEASON_KEY);var m=document.createElement('div');m.id='mx18-vm';m.setAttribute('role','dialog');
 m.innerHTML='<div class="box"><h3>'+T('Ton anime de la saison ?')+'</h3><p class="mx18-empty">'+T('Un vote par personne. Tu peux le changer quand tu veux.')+'</p><div class="grid">'+curItems().slice(0,30).map(function(a){return '<button type="button" data-al="'+a.al+'" class="'+(String(a.al)===my?'me':'')+'"><img loading="lazy" alt="" src="'+esc(a.image)+'"><span>'+esc(a.title)+'</span></button>'}).join('')+'</div><button type="button" class="mx18-btn" data-close style="background:var(--bg);color:var(--ink)">'+T('Fermer')+'</button></div>';
 document.body.appendChild(m);
 m.addEventListener('click',async function(e){if(e.target===m||e.target.closest('[data-close]')){m.remove();return}var b=e.target.closest('[data-al]');if(!b)return;var al=b.getAttribute('data-al');if(al===my){m.remove();return}
  burst(e.clientX,e.clientY);ono(e.clientX,e.clientY,'VOTE!');
  if(await fb()&&window.fbIncr){try{if(my)await window.fbIncr('chat_meta','vote_'+SEASON_KEY,'v_'+my,-1);await window.fbIncr('chat_meta','vote_'+SEASON_KEY,'v_'+al,1)}catch(err){}}
  if(my)VOTES['v_'+my]=Math.max(0,(VOTES['v_'+my]||1)-1);VOTES['v_'+al]=(VOTES['v_'+al]||0)+1;ls('mx_vote_'+SEASON_KEY,al);window.mxEvt&&window.mxEvt('vote',{});setTimeout(function(){m.remove();build()},350)})}
// ---------- 3. vues, réactions ----------
var RX=[['f','🔥'],['l','😭'],['h','😂'],['m','🤯'],['c','❤️']],seen={};
function rxBox(type,id){var key=type+'_'+id,old=$('mx18-rx');if(old)old.remove();var anchor=$('mx17-info')||$('mx15-sim')||$('detail-meta');if(!anchor)return;
 var d=document.createElement('div');d.id='mx18-rx';d.innerHTML='<span class="lb">'+T('Ta réaction')+'</span>'+RX.map(function(r){return '<button type="button" data-rx="'+r[0]+'" aria-label="'+r[1]+'">'+r[1]+' <span>0</span></button>'}).join('');anchor.insertAdjacentElement('afterend',d);
 var mine=ls('mx_rx_'+key);if(mine){var b=d.querySelector('[data-rx="'+mine+'"]');if(b)b.classList.add('on')}
 fb().then(function(ok){if(!ok||!window.fbGetDoc)return;window.fbGetDoc('chat_meta','rx_'+key).then(function(r){r=r||{};RX.forEach(function(x){var b=d.querySelector('[data-rx="'+x[0]+'"] span');if(b)b.textContent=r[x[0]]||0})}).catch(function(){})});
 d.addEventListener('click',async function(e){var b=e.target.closest('[data-rx]');if(!b)return;var k=b.getAttribute('data-rx'),prev=ls('mx_rx_'+key);if(prev===k)return;
  var em=b.textContent.trim().split(' ')[0];ono(e.clientX,e.clientY,em,true);burst(e.clientX,e.clientY);
  d.querySelectorAll('[data-rx]').forEach(function(x){x.classList.remove('on')});b.classList.add('on');var sp=b.querySelector('span');sp.textContent=+sp.textContent+1;
  if(prev){var pb=d.querySelector('[data-rx="'+prev+'"] span');if(pb)pb.textContent=Math.max(0,+pb.textContent-1)}
  ls('mx_rx_'+key,k);if(await fb()&&window.fbIncr){try{if(prev)await window.fbIncr('chat_meta','rx_'+key,prev,-1);await window.fbIncr('chat_meta','rx_'+key,k,1)}catch(err){}}})}
try{var _od=openDetail;openDetail=function(id,type){var r=_od.apply(this,arguments);try{type=type||'anime';rxBox(type,id);var k=type+'_'+id;if(!seen[k]){seen[k]=1;fb().then(function(ok){if(ok&&window.fbIncr)window.fbIncr('chat_meta','vw_'+dk(),k,1).catch(function(){})})}}catch(e){}return r}}catch(e){}
// ---------- 4. animations ----------
function burst(x,y){if(RM)return;var b=document.createElement('div');b.className='mx-burst';b.style.left=x+'px';b.style.top=y+'px';document.body.appendChild(b);setTimeout(function(){b.remove()},500)}
var ONO=['DON!','ZUKYUN!','DOKI!','BAM!','KYAA!','SUGOI!'];
function ono(x,y,txt,big){if(RM)return;var o=document.createElement('div');o.className='mx-ono';o.textContent=txt||ONO[Math.floor(Math.random()*ONO.length)];o.style.left=x+'px';o.style.top=y+'px';if(big)o.style.fontSize='34px';document.body.appendChild(o);setTimeout(function(){o.remove()},900)}
window.mxBurst=burst;window.mxOno=ono;
document.addEventListener('click',function(e){if(!e.clientX&&!e.clientY)return;var c=e.target.closest&&e.target.closest('.card, #view-anime .hero button, #view-manga .hero button, .mx18-aotd');if(c&&!e.target.closest('.cover-fav-btn'))burst(e.clientX,e.clientY);var f=e.target.closest&&e.target.closest('.cover-fav-btn, #detail-fav-btn');if(f)setTimeout(function(){if(/★/.test(f.textContent))ono(e.clientX,e.clientY)},30)},true);
if(!RM){try{var _sv=switchView;switchView=function(v){var r=_sv.apply(this,arguments);try{var el=document.querySelector('.view.active');if(el){el.classList.remove('mx-enter');void el.offsetWidth;el.classList.add('mx-enter');setTimeout(function(){el.classList.remove('mx-enter')},450)}}catch(e){}return r}}catch(e){}
 if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){var i=0;es.forEach(function(en){if(en.isIntersecting){en.target.style.setProperty('--d',(i++%8)*45+'ms');en.target.classList.add('mx-in');io.unobserve(en.target)}})},{rootMargin:'0px 0px -6% 0px'});
  var tag=function(){document.querySelectorAll('#grid-anime .card:not(.mx-rv), #grid-manga .card:not(.mx-rv)').forEach(function(c){c.classList.add('mx-rv');io.observe(c)})};
  ['grid-anime','grid-manga'].forEach(function(g){var el=$(g);if(el)new MutationObserver(tag).observe(el,{childList:true})});tag()}}
build();loadTrend();loadVotes();setInterval(function(){if(document.visibilityState==='visible')loadTrend()},90000);setInterval(function(){if($('mx18-today')&&document.visibilityState==='visible')build()},60000);
})();


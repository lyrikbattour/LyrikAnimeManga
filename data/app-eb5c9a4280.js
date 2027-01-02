
(function(){
'use strict';
function $(i){return document.getElementById(i)}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
var ST={RELEASING:'En cours de diffusion',FINISHED:'Terminé',NOT_YET_RELEASED:'Pas encore diffusé',HIATUS:'En pause'};
var MO=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
function dfr(iso){var p=iso.split('-');return (+p[2])+' '+MO[+p[1]-1]+' '+p[0]}
function untilTxt(sec){var d=Math.floor(sec/86400),h=Math.floor(sec%86400/3600),m=Math.floor(sec%3600/60);return d>0?d+' j '+h+' h':h>0?h+' h '+m+' min':m+' min'}
function nextEp(x){if(!x.next)return null;var at=x.next.airingAt,ep=x.next.episode,now=Date.now()/1000;while(at<now){at+=7*86400;ep++}if(x.ep&&ep>x.ep)return null;return{ep:ep,at:at}}
function box(it){var x=it.x,rows=[];
 if(x.romaji&&x.romaji!==it.title)rows.push(['Titre japonais',esc(x.romaji)+(x.native?' · '+esc(x.native):'')]);
 if(x.studio)rows.push(['Studio',esc(x.studio)]);
 if(x.dir)rows.push(['Réalisation',esc(x.dir)]);
 rows.push(['Format',esc(x.format)+(x.dur?' · '+x.dur+' min':'')]);
 rows.push(['Épisodes',x.ep?String(x.ep):'Non annoncé']);
 if(x.src)rows.push(['Adapté de',esc(x.src)]);
 if(x.start)rows.push(['Début',dfr(x.start)]);
 rows.push(['Statut',ST[x.st]||esc(x.st)]);
 var n=nextEp(x);if(n)rows.push(['Prochain épisode','<span class="cd" data-at="'+n.at+'" data-ep="'+n.ep+'">Ép. '+n.ep+' dans '+untilTxt(n.at-Date.now()/1000)+'</span>']);
 if(x.score)rows.push(['Note AniList',x.score+' / 100']);
 var acts=[];if(x.tr)acts.push('<a class="pri" href="https://www.youtube.com/watch?v='+encodeURIComponent(x.tr)+'" target="_blank" rel="noopener">▶ Bande-annonce</a>');
 (x.links||[]).forEach(function(l){acts.push('<a href="'+esc(l.u)+'" target="_blank" rel="noopener">Regarder sur '+esc(l.s)+'</a>')});
 if(x.off)acts.push('<a href="'+esc(x.off)+'" target="_blank" rel="noopener">Site officiel</a>');
 acts.push('<a href="https://anilist.co/anime/'+it.al+'" target="_blank" rel="noopener">AniList</a>');
 return '<div class="h"><b>🌸 '+esc(x.season||'Automne 2026')+'</b> Infos de la saison</div><dl>'+rows.map(function(r){return '<dt>'+r[0]+'</dt><dd>'+r[1]+'</dd>'}).join('')+'</dl><div class="acts">'+acts.join('')+'</div>'}
try{var _od=openDetail;openDetail=function(id,type){var r=_od.apply(this,arguments);try{var old=$('mx17-info');if(old)old.remove();['section-ost','section-oped'].forEach(function(k){var e=$(k);if(e)e.style.display=''});if(type!=='manga'){var it=ANIME.find(function(a){return a.id===id});if(it&&it.x){['section-ost','section-oped'].forEach(function(k){var e=$(k);if(e)e.style.display=((it.ost||[]).length||(it.openings||[]).length)?'':'none'});var meta=$('detail-meta');if(meta){var d=document.createElement('div');d.id='mx17-info';d.innerHTML=box(it);var anchor=$('mx15-sim')||meta;anchor.insertAdjacentElement('afterend',d)}}}}catch(e){}return r}}catch(e){}
setInterval(function(){document.querySelectorAll('#mx17-info .cd').forEach(function(c){var s=+c.dataset.at-Date.now()/1000;if(s>0)c.textContent='Ép. '+c.dataset.ep+' dans '+untilTxt(s)})},30000);
// badge « NOUVEAU » sur les cartes des séries de la saison
var NEWID={};try{ANIME.forEach(function(a){if(a.x)NEWID[a.id]=1})}catch(e){}
function isNew(id){var w=window.MX_NEWIDS;return w?!!w[id]:!!NEWID[id]}
function badge(){document.querySelectorAll('.card .cover-fav-btn[data-key^="anime:"]').forEach(function(b){var cv=b.parentElement;if(!cv||cv.__mx17)return;cv.__mx17=1;var id=b.getAttribute('data-key').slice(6);if(!isNew(id))return;if(getComputedStyle(cv).position==='static')cv.style.position='relative';var t=document.createElement('span');t.className='mx17-new';t.textContent='SAISON';cv.appendChild(t)})}
new MutationObserver(function(){clearTimeout(badge.t);badge.t=setTimeout(badge,120)}).observe(document.body,{childList:true,subtree:true});badge();
})();


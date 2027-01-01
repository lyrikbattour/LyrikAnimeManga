(function(){
'use strict';
function $(i){return document.getElementById(i)}
function esc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function ls(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}}
function dkeyOf(d){return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()}
function daysAgo(n){var d=new Date();d.setDate(d.getDate()-n);return dkeyOf(d)}
var TODAY=dkeyOf(new Date());
function me(){try{return (typeof currentUser!=='undefined'&&currentUser)?currentUser:null}catch(e){return null}}
function hash(s){try{return simpleHash(s)}catch(e){var h=5381;for(var i=0;i<s.length;i++){h=((h<<5)+h)+s.charCodeAt(i);h=h&h}return 'h'+Math.abs(h).toString(16)}}
function uid(){if(window.fbUid)return window.fbUid;var g=ls('mx_guest');if(!g){g='g'+Math.random().toString(36).slice(2,11);ls('mx_guest',g)}return g}
function pseudo(){var u=me();if(u&&u.name)return String(u.name).slice(0,20);return ls('mx_pseudo')||''}
function fbReady(){return new Promise(function(r){if(window.fbReady)return r(true);var t=setTimeout(function(){r(!!window.fbReady)},5000);window.addEventListener('firebase-ready',function(){clearTimeout(t);r(true)},{once:true})})}

// ---------- toasts ----------
var tw=document.createElement('div');tw.id='mx14-toasts';tw.setAttribute('aria-live','polite');document.body.appendChild(tw);
function toast(t,s){var d=document.createElement('div');d.className='mx14-toast';d.innerHTML=esc(t)+(s?'<small>'+esc(s)+'</small>':'');tw.appendChild(d);setTimeout(function(){d.remove()},3600)}

// ---------- série (jours d'affilée au défi du jour) ----------
function playedDays(){return ls('mx_days')||[]}
function streakNow(){var set={};playedDays().forEach(function(d){set[d]=1});var n=0,i=set[TODAY]?0:1;while(set[daysAgo(i)]){n++;i++}return n}

// ---------- XP, niveaux, badges ----------
var ST=ls('mx_xp')||{xp:0,c:{},b:{},seen:{},best:0,done:{}};ST.c=ST.c||{};ST.b=ST.b||{};ST.seen=ST.seen||{};ST.done=ST.done||{};
function save(){ls('mx_xp',ST);syncSoon()}
function lvlOf(x){return Math.max(1,Math.floor((1+Math.sqrt(1+0.08*x))/2))}
function lvlStart(l){return 50*l*(l-1)}
var TITLES=[[20,'Légende'],[16,'Maître'],[12,'Sensei'],[8,'Senpai'],[5,'Otaku'],[3,'Fan'],[1,'Nouveau venu']];
function titleOf(l){for(var i=0;i<TITLES.length;i++)if(l>=TITLES[i][0])return TITLES[i][1];return 'Nouveau venu'}
var BADGES=[
 ['first_daily','🎯','Premier défi','Finir un défi du jour',function(c){return (c.daily||0)>=1}],
 ['perfect','✨','Sans faute','5/5 au défi du jour',function(c){return (c.perfect||0)>=1}],
 ['streak3','🔥','En feu','3 jours d\'affilée',function(c,s){return s.best>=3}],
 ['streak7','🔥','Semaine parfaite','7 jours d\'affilée',function(c,s){return s.best>=7}],
 ['streak30','🌋','Inarrêtable','30 jours d\'affilée',function(c,s){return s.best>=30}],
 ['quiz50','🧠','Cerveau d\'otaku','50 bonnes réponses au quiz',function(c){return (c.quizOk||0)>=50}],
 ['bt25','🎵','Oreille absolue','25 musiques reconnues',function(c){return (c.btOk||0)>=25}],
 ['fiches50','📚','Encyclopédiste','50 fiches consultées',function(c){return (c.fiches||0)>=50}],
 ['imp1','🕵️','Premier interrogatoire','Finir une partie d\'Imposteur',function(c){return (c.imp||0)>=1}],
 ['auc1','💰','Premier coup de marteau','Finir une partie d\'Enchères',function(c){return (c.auc||0)>=1}],
 ['games10','🎮','Pilier des soirées','10 parties de jeux',function(c){return (c.imp||0)+(c.auc||0)>=10}],
 ['defi5','⚔️','Duelliste','5 défis entre amis',function(c){return (c.defi||0)>=5}],
 ['share1','📣','Ambassadeur','Partager un score',function(c){return (c.share||0)>=1}],
 ['lvl10','👑','Niveau 10','Atteindre le niveau 10',function(c,s){return lvlOf(s.xp)>=10}]];
function addXP(n,why){var before=lvlOf(ST.xp);ST.xp+=n;if(n>0)toast('+'+n+' XP',why);var after=lvlOf(ST.xp);if(after>before)setTimeout(function(){toast('Niveau '+after+' !','Tu es maintenant « '+titleOf(after)+' »')},400);checkBadges();save();renderChip()}
function checkBadges(){ST.best=Math.max(ST.best||0,streakNow());BADGES.forEach(function(b,i){if(!ST.b[b[0]]&&b[4](ST.c,ST)){ST.b[b[0]]=Date.now();setTimeout(function(){toast(b[1]+' Badge débloqué : '+b[2],b[3])},700+i*50)}})}
function inc(k,n){ST.c[k]=(ST.c[k]||0)+(n||1)}

// synchro du compte (si connecté) : on garde le maximum de chaque compteur
var syncT=null;
function syncSoon(){clearTimeout(syncT);syncT=setTimeout(syncNow,2500)}
function syncNow(){var u=me();if(!u||!window.fbMergeDoc)return;window.fbMergeDoc('chat_meta','xp_'+uid(),{n:pseudo(),xp:ST.xp,c:ST.c,b:ST.b,best:ST.best||0,ts:Date.now()}).catch(function(){})}
async function pullRemote(){var u=me();if(!u)return;await fbReady();if(!window.fbGetDoc)return;try{var r=await window.fbGetDoc('chat_meta','xp_'+uid());if(!r)return syncNow();var ch=false;if((r.xp||0)>ST.xp){ST.xp=r.xp;ch=true}
 Object.keys(r.c||{}).forEach(function(k){if((r.c[k]||0)>(ST.c[k]||0)){ST.c[k]=r.c[k];ch=true}});Object.keys(r.b||{}).forEach(function(k){if(!ST.b[k]){ST.b[k]=r.b[k];ch=true}});if((r.best||0)>(ST.best||0)){ST.best=r.best;ch=true}
 if(ch){ls('mx_xp',ST);renderChip()}syncSoon()}catch(e){}}

// ---------- événements des jeux ----------
var pendingDaily=null;
window.mxEvt=function(type,d){d=d||{};try{
 if(type==='daily'){var ok=(d.marks||[]).filter(Boolean).length;var days=playedDays();if(days.indexOf(TODAY)<0){days.push(TODAY);ls('mx_days',days.slice(-400))}
  if(ST.done['d'+TODAY])return;ST.done['d'+TODAY]=1;inc('daily');if(ok===5)inc('perfect');var stv=streakNow();ST.best=Math.max(ST.best||0,stv);
  pendingDaily={s:ok,t:Math.max(1000,Math.min(d.ms||600000,3600000))};addXP(10*ok+20+5*Math.min(stv,10),'Défi du jour · '+ok+'/5'+(stv>1?' · série '+stv:''))}
 else if(type==='defi'){inc('defi');addXP(5*(d.marks||[]).filter(Boolean).length+10,'Défi entre amis')}
 else if(type==='quiz'){if(d.ok){inc('quizOk');addXP(5,'Bonne réponse au quiz')}}
 else if(type==='bt'){if(d.ok){inc('btOk');addXP(6,'Musique reconnue')}}
 else if(type==='imp'||type==='auc'){var key=type+'_'+(d.room||('local'+Date.now()));if(d.room&&ST.done[key])return;ST.done[key]=1;inc(type);addXP(25,type==='imp'?'Partie d\'Imposteur':'Partie d\'Enchères')}
 else if(type==='fiche'){if(!d.key||ST.seen[d.key])return;ST.seen[d.key]=1;inc('fiches');addXP(2,null)}
 else if(type==='share'){inc('share');checkBadges();save()}
}catch(e){}};
// fiches consultées
try{var _od=openDetail;openDetail=function(id,type){var r=_od.apply(this,arguments);window.mxEvt('fiche',{key:type+':'+id});return r}}catch(e){}
// partages de score
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#mx-dshare,#mx-fshare,#mx-dduel');if(b)window.mxEvt('share')},true);

// ---------- pastille d'XP dans l'en-tête ----------
var chip=document.createElement('button');chip.type='button';chip.id='mx-xpchip';chip.setAttribute('aria-label','Ma progression');
var hr=document.querySelector('.header-right');if(hr)hr.insertBefore(chip,hr.querySelector('#main-nav')?hr.querySelector('#main-nav').nextSibling:hr.firstChild);
function renderChip(){var l=lvlOf(ST.xp),a=lvlStart(l),b=lvlStart(l+1),p=Math.round(100*(ST.xp-a)/(b-a));chip.innerHTML='⭐ <span class="lv">NIV. </span>'+l+'<span class="bar"><i style="width:'+p+'%"></i></span>';chip.title=ST.xp+' XP · '+titleOf(l)}
renderChip();chip.addEventListener('click',function(){openProg()});

// ---------- fenêtres ----------
function modal(id,title){var o=$(id);if(o)return o;o=document.createElement('div');o.className='mx14-ov';o.id=id;o.setAttribute('role','dialog');o.setAttribute('aria-label',title);
 o.innerHTML='<div class="mx14-box"><div class="mx14-h"><h2>'+esc(title)+'</h2><button type="button" class="mx14-x" aria-label="Fermer">×</button></div><div class="mx14-b"></div></div>';document.body.appendChild(o);
 o.addEventListener('click',function(e){if(e.target===o||e.target.closest('.mx14-x'))o.classList.remove('open')});document.addEventListener('keydown',function(e){if(e.key==='Escape')o.classList.remove('open')});return o}
function progHTML(compact){var l=lvlOf(ST.xp),a=lvlStart(l),b=lvlStart(l+1),p=Math.round(100*(ST.xp-a)/(b-a)),s=streakNow(),c=ST.c,nb=Object.keys(ST.b).length;
 if(compact)return '<div class="mx22-prog"><div class="mx14-lv"><div class="n">'+l+'</div><div style="flex:1;min-width:0"><div class="t">'+esc(titleOf(l))+'</div><div class="s">'+ST.xp+' XP · encore '+(b-ST.xp)+' XP pour le niveau '+(l+1)+'</div></div></div>'+
 '<div class="mx14-pb" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p+'"><i style="width:'+p+'%"></i></div>'+
 '<div class="mx22-mini"><span>🔥 <b>'+s+'</b> j. de série</span><span>🎯 <b>'+(c.daily||0)+'</b> défis</span><span>🏅 <b>'+nb+'</b>/'+BADGES.length+' badges</span></div>'+
 '<button type="button" class="mx22-more" aria-expanded="false">Voir plus ▾</button><div class="mx22-det" hidden>'+progHTML(false).replace(/^[\s\S]*?<div class="mx14-sec">Statistiques/,'<div class="mx14-sec">Statistiques')+'</div></div>';
 return '<div class="mx14-lv"><div class="n">'+l+'</div><div><div class="t">'+esc(titleOf(l))+'</div><div class="s">'+ST.xp+' XP · encore '+(b-ST.xp)+' XP pour le niveau '+(l+1)+'</div></div></div>'+
 '<div class="mx14-pb" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p+'"><i style="width:'+p+'%"></i></div>'+
 '<div class="mx14-sec">Statistiques</div><div class="mx14-stats"><div><b>🔥 '+s+'</b>Série actuelle</div><div><b>'+(ST.best||0)+'</b>Meilleure série</div><div><b>'+(c.daily||0)+'</b>Défis du jour</div><div><b>'+(c.quizOk||0)+'</b>Bonnes réponses quiz</div><div><b>'+(c.btOk||0)+'</b>Musiques trouvées</div><div><b>'+((c.imp||0)+(c.auc||0))+'</b>Parties en ligne</div></div>'+
 '<div class="mx14-sec">Badges · '+nb+'/'+BADGES.length+'</div><div class="mx14-badges">'+BADGES.map(function(x){var on=!!ST.b[x[0]];return '<div class="mx14-badge '+(on?'on':'off')+'"><i>'+x[1]+'</i><b>'+esc(x[2])+'</b><span>'+esc(x[3])+'</span></div>'}).join('')+'</div>'+
 '<div class="mx14-row"><button type="button" class="mx14-btn pri" data-lb>🏆 Classement du défi</button>'+pushBtn()+'</div>'+
 (me()?'':'<p class="mx14-note">Connecte-toi pour retrouver ta progression sur tous tes appareils.</p>')}
function openProg(){var o=modal('mx14-prog','Ma progression');var b=o.querySelector('.mx14-b');b.innerHTML=progHTML();wire(b);o.classList.add('open')}
function wire(root){root.querySelectorAll('[data-lb]').forEach(function(x){x.onclick=function(){openBoard()}});root.querySelectorAll('[data-push]').forEach(function(x){x.onclick=function(){togglePush(x)}})}

// ---------- classement ----------
function sortE(a,b){return b.s-a.s||a.t-b.t}
async function dayBoard(dk){await fbReady();if(!window.fbGetDoc)throw new Error('off');var d=await window.fbGetDoc('chat_meta','lb_'+dk);var s=(d&&d.s)||{};return Object.keys(s).map(function(k){var e=s[k];return {u:k,n:e.n,s:+e.s||0,t:+e.t||0,st:+e.st||0}}).sort(sortE)}
async function weekBoard(){var ks=[];for(var i=0;i<7;i++)ks.push(daysAgo(i));var all=await Promise.all(ks.map(function(k){return dayBoard(k).catch(function(){return []})}));var m={};
 all.forEach(function(list){list.forEach(function(e){var x=m[e.u]||(m[e.u]={u:e.u,n:e.n,s:0,t:0,d:0});x.s+=e.s;x.t+=e.t;x.d++})});return Object.keys(m).map(function(k){return m[k]}).sort(sortE)}
function fmtT(ms){var s=Math.round(ms/1000);return s<60?s+' s':Math.floor(s/60)+' min '+String(s%60).padStart(2,'0')}
function listHTML(list,week){var mine=uid();if(!list.length)return '<p class="mx14-note">Personne n\'a encore joué. Sois le premier !</p>';var top=list.slice(0,10),idx=list.findIndex(function(e){return e.u===mine});
 var row=function(e,i){return '<li class="'+(e.u===mine?'me':'')+'"><span class="r">'+(i+1)+'</span><span class="nm">'+esc(e.n||'Anonyme')+(e.st>1&&!week?' 🔥'+e.st:'')+'</span><span class="sc">'+e.s+(week?' pts · '+e.d+' j':'/5 · '+fmtT(e.t))+'</span></li>'};
 var h='<ol class="mx14-lb">'+top.map(row).join('')+'</ol>';if(idx>=10)h+='<ol class="mx14-lb" start="'+(idx+1)+'">'+row(list[idx],idx)+'</ol>';return h}
function boardBox(el){el.innerHTML='<div class="mx14-tabs" role="group" aria-label="Période"><button type="button" aria-pressed="true" data-p="day">Aujourd\'hui</button><button type="button" aria-pressed="false" data-p="week">7 derniers jours</button></div><div class="mx14-lbw"><p class="mx14-note">Chargement…</p></div>';
 var w=el.querySelector('.mx14-lbw');function load(p){el.querySelectorAll('.mx14-tabs button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.p===p)});w.innerHTML='<p class="mx14-note">Chargement…</p>';
  (p==='day'?dayBoard(TODAY):weekBoard()).then(function(l){w.innerHTML=listHTML(l,p==='week')}).catch(function(){w.innerHTML='<p class="mx14-note">Classement indisponible pour le moment. Réessaie plus tard.</p>'})}
 el.querySelectorAll('.mx14-tabs button').forEach(function(b){b.onclick=function(){load(b.dataset.p)}});load('day')}
function openBoard(){var o=modal('mx14-board','Classement du défi du jour');var b=o.querySelector('.mx14-b');b.innerHTML='<div class="mx14-streak"><big>🔥 '+streakNow()+'</big><span>jour'+(streakNow()>1?'s':'')+' d\'affilée<br><span class="mx14-note" style="margin:0">Joue chaque jour pour garder ta série.</span></span></div><div class="mx14-bx"></div><p class="mx14-note">Classement : meilleur score, puis temps le plus court.</p>';boardBox(b.querySelector('.mx14-bx'));o.classList.add('open')}
async function submitDaily(){if(!pendingDaily||ls('mx_lbsent_'+TODAY))return true;var n=pseudo();if(!n)return false;await fbReady();if(!window.fbMergeDoc)return true;var e={n:n.slice(0,20),s:pendingDaily.s,t:pendingDaily.t,st:streakNow(),ts:Date.now()},o={};o[uid()]=e;
 try{await window.fbMergeDoc('chat_meta','lb_'+TODAY,{s:o});ls('mx_lbsent_'+TODAY,1)}catch(err){}return true}
// encart sous le résultat du défi du jour
window.mxDailyEnd=function(body,marks){try{var box=document.createElement('div');var s=streakNow();
 box.innerHTML='<div class="mx14-streak"><big>🔥 '+s+'</big><span>jour'+(s>1?'s':'')+' d\'affilée'+(s>=2?' — continue demain !':' — reviens demain pour lancer ta série')+'</span></div><div class="mx14-ps"></div><div class="mx14-sec">Classement du jour</div><div class="mx14-bx"></div><div class="mx14-row">'+pushBtn()+'</div>';
 body.querySelector('.mx-dq')?body.querySelector('.mx-dq').appendChild(box):body.appendChild(box);wire(box);
 var ps=box.querySelector('.mx14-ps'),bx=box.querySelector('.mx14-bx');
 function showBoard(){boardBox(bx)}
 if(!pendingDaily&&!ls('mx_lbsent_'+TODAY)){var sv=(marks||[]).filter(Boolean).length;pendingDaily={s:sv,t:600000}}
 submitDaily().then(function(ok){if(ok)return showBoard();
  ps.innerHTML='<p class="mx14-note" style="margin-top:0">Choisis un pseudo pour apparaître dans le classement :</p><form class="mx14-pseudo"><input id="mx14-pseudo-in" maxlength="20" placeholder="Ton pseudo" aria-label="Pseudo" required><button class="mx14-btn pri" type="submit">Valider</button></form>';
  ps.querySelector('form').onsubmit=function(ev){ev.preventDefault();var v=ps.querySelector('input').value.trim().replace(/\s+/g,' ').slice(0,20);if(!v)return;ls('mx_pseudo',v);ps.innerHTML='';submitDaily().then(showBoard)};showBoard()})}catch(e){}};

// ---------- rappel quotidien (notifications) ----------
function pushOk(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
function pushOn(){return ls('mx_push')==='on'&&pushOk()&&Notification.permission==='granted'}
function pushBtn(){if(!pushOk())return '<span class="mx14-note" style="margin:0">🔔 Rappels : installe l\'appli ANIMEDEX sur ton écran d\'accueil pour les activer.</span>';return '<button type="button" class="mx14-btn" data-push>'+((window.mxDailyOn?window.mxDailyOn():pushOn())?'🔕 Arrêter le rappel quotidien':'🔔 Me rappeler le défi chaque jour')+'</button>'}
function b64ToU8(s){var p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/')),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
async function togglePush(btn){if(window.mxPushDaily)return window.mxPushDaily(btn);btn.disabled=true;try{var reg=await navigator.serviceWorker.ready;var cur=await reg.pushManager.getSubscription();
 if(pushOn()){if(cur){await fetch('/api/push?a=unsub',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cur.toJSON())}).catch(function(){});await cur.unsubscribe()}ls('mx_push','off');toast('Rappel désactivé');}
 else{var perm=await Notification.requestPermission();if(perm!=='granted'){toast('Notifications refusées','Tu peux les autoriser dans les réglages du navigateur.');btn.disabled=false;return}
  var sub=cur;if(!sub){var kr=await fetch('/api/push?a=key');var kj=await kr.json();if(!kj.key)throw new Error('key');sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToU8(kj.key)})}var r=await fetch('/api/push?a=sub',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sub.toJSON())});
  if(!r.ok)throw new Error('srv');ls('mx_push','on');toast('Rappel activé 🔔','Tu recevras une notification chaque matin.')}}
 catch(e){toast('Impossible d\'activer le rappel','Réessaie dans un moment.')}
 btn.disabled=false;btn.textContent=pushOn()?'🔕 Arrêter le rappel quotidien':'🔔 Me rappeler le défi chaque jour'}

// ---------- boutons d'accès ----------
var hero=document.querySelector('#view-anime .hero');
if(hero){var b=document.createElement('button');b.type='button';b.className='mx-daily-btn mx-rand-btn';b.id='mx-lb-btn';b.textContent='🏆 CLASSEMENT';b.onclick=openBoard;var dbt=$('mx-defi-btn');if(dbt&&dbt.parentNode===hero)dbt.insertAdjacentElement('afterend',b);else hero.appendChild(b)}
// profil : encart progression
function profBox(){var v=$('view-profile');if(!v)return;var x=$('mx14-prof');if(!x){x=document.createElement('div');x.id='mx14-prof';x.style.cssText='border:2px solid var(--ink,#0a0a0a);padding:16px;margin:0 0 22px';var h=v.querySelector('.hero');(h||v.firstElementChild||v).insertAdjacentElement(h?'afterend':'afterbegin',x)}x.innerHTML='<div class="mx14-sec" style="margin-top:0">Ma progression</div>'+progHTML(true);wire(x);var mb=x.querySelector('.mx22-more'),dt=x.querySelector('.mx22-det');if(mb)mb.onclick=function(){var o=dt.hidden;dt.hidden=!o;mb.setAttribute('aria-expanded',o);mb.textContent=o?'Voir moins ▴':'Voir plus ▾'}}
try{var _op=openProfile;openProfile=function(){var r=_op.apply(this,arguments);setTimeout(profBox,0);return r}}catch(e){}
// lien des notifications : ?daily=1 ouvre le défi
if(/[?&]daily=1/.test(location.search)){window.addEventListener('load',function(){setTimeout(function(){var b=$('mx-daily-btn');if(b)b.click()},900)})}

// ---------- page « Anime de la saison » ----------
var GFR={Action:'Action',Adventure:'Aventure',Comedy:'Comédie',Drama:'Drame',Ecchi:'Ecchi',Fantasy:'Fantasy',Horror:'Horreur','Mahou Shoujo':'Magical girl',Mecha:'Mecha',Music:'Musique',Mystery:'Mystère',Psychological:'Psychologique',Romance:'Romance','Sci-Fi':'Science-fiction','Slice of Life':'Tranche de vie',Sports:'Sport',Supernatural:'Surnaturel',Thriller:'Thriller'};
var SNAME={WINTER:'Hiver',SPRING:'Printemps',SUMMER:'Été',FALL:'Automne'};
function seasonNow(){var d=new Date(),m=d.getMonth(),y=d.getFullYear();var s=m<=1?'WINTER':m<=4?'SPRING':m<=7?'SUMMER':m<=10?'FALL':'WINTER';if(m===11)y++;return {s:s,y:y}}
var nzt=function(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim()};
var AMAP=null;function amap(){if(AMAP)return AMAP;AMAP={};try{ANIME.forEach(function(a){var r=/cover\/[a-zA-Z]+\/[a-z]*(\d+)-/.exec(a.image||'');if(r)AMAP[r[1]]=a})}catch(e){}return AMAP}
function findLocal(m){var mp=amap();if(mp[m.id])return mp[m.id];var rel=(m.relations&&m.relations.edges)||[];for(var k=0;k<rel.length;k++){var e=rel[k];if(/PREQUEL|SEQUEL|PARENT|SIDE_STORY|ALTERNATIVE/.test(e.relationType)&&mp[e.node.id])return mp[e.node.id]}try{var c=[m.title.english,m.title.romaji].concat(m.synonyms||[]).filter(Boolean).map(nzt);for(var i=0;i<ANIME.length;i++){var t=nzt(ANIME[i].title);if(c.some(function(x){return x===t||(t.length>5&&x.indexOf(t)===0)}))return ANIME[i]}}catch(e){}return null}
function untilTxt(sec){var d=Math.floor(sec/86400),h=Math.floor(sec%86400/3600),m=Math.floor(sec%3600/60);return d>0?d+' j '+h+' h':h>0?h+' h '+m+' min':m+' min'}
var SS={data:null,sort:'pop'};
async function loadSeason(){var sn=seasonNow(),ck='mx_season_'+sn.s+sn.y,c=null;try{c=JSON.parse(sessionStorage.getItem(ck)||'null')}catch(e){}if(c&&Date.now()-c.ts<3*3600e3)return c.list;
 var q='query($s:MediaSeason,$y:Int,$p:Int){Page(page:$p,perPage:50){pageInfo{hasNextPage}media(season:$s,seasonYear:$y,type:ANIME,isAdult:false,sort:POPULARITY_DESC,format_in:[TV,TV_SHORT,ONA]){id title{romaji english} synonyms coverImage{large} genres episodes status averageScore nextAiringEpisode{episode airingAt} studios(isMain:true){nodes{name}} relations{edges{relationType node{id}}} siteUrl}}}';
 var list=[];for(var p=1;p<=2;p++){var r=await fetch('https://graphql.anilist.co',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({query:q,variables:{s:sn.s,y:sn.y,p:p}})});if(!r.ok)throw new Error('http');var j=await r.json();list=list.concat(j.data.Page.media);if(!j.data.Page.pageInfo.hasNextPage)break}
 try{sessionStorage.setItem(ck,JSON.stringify({ts:Date.now(),list:list}))}catch(e){}return list}
function cardHTML(m){var loc=findLocal(m),nx=m.nextAiringEpisode,now=Date.now()/1000,ep=nx?'Ép. '+nx.episode+' dans '+untilTxt(nx.airingAt-now):(m.status==='FINISHED'?'Terminé'+(m.episodes?' · '+m.episodes+' ép.':''):(m.episodes?m.episodes+' épisodes':'À venir'));
 var st=(m.studios&&m.studios.nodes[0]&&m.studios.nodes[0].name)||'';var g=(m.genres||[]).slice(0,3).map(function(x){return GFR[x]||x}).join(' · ');var t=m.title.english||m.title.romaji;
 return '<article class="ss-card"><div class="ss-cover" style="background-image:url(\''+esc(m.coverImage.large)+'\')" role="img" aria-label="'+esc(t)+'">'+(m.averageScore?'<span class="sc">★ '+(m.averageScore/10).toFixed(1)+'</span>':'')+'<span class="ep">'+esc(ep)+'</span></div><div class="ss-body"><h3>'+esc(t)+'</h3><div class="meta">'+esc(st)+'</div><div class="gen">'+esc(g)+'</div>'+
 (loc?'<button type="button" class="go in" data-id="'+esc(loc.id)+'">Voir la fiche ANIMEDEX</button>':'<a class="go" href="'+esc(m.siteUrl)+'" target="_blank" rel="noopener">Plus d\'infos ↗</a>')+'</div></article>'}
function renderSeason(){var g=$('ss-grid');if(!g||!SS.data)return;var l=SS.data.slice();if(SS.sort==='next')l.sort(function(a,b){var x=a.nextAiringEpisode?a.nextAiringEpisode.airingAt:9e12,y=b.nextAiringEpisode?b.nextAiringEpisode.airingAt:9e12;return x-y});
 g.innerHTML=l.map(cardHTML).join('');g.querySelectorAll('button.go[data-id]').forEach(function(b){b.onclick=function(){openDetail(b.dataset.id,'anime')}})}
function buildSeasonView(){if($('view-saison'))return;var sn=seasonNow();var sec=document.createElement('section');sec.className='view';sec.id='view-saison';
 sec.innerHTML='<div class="hero"><div class="eyebrow">Mis à jour en direct</div><h1>Anime de la saison</h1><p>'+SNAME[sn.s]+' '+sn.y+' : les séries en cours de diffusion et le compte à rebours avant le prochain épisode.</p></div><div class="ss-head"><div class="mx14-sec" style="margin:0">'+SNAME[sn.s]+' '+sn.y+'</div><div class="ss-sort" role="group" aria-label="Trier"><button type="button" aria-pressed="true" data-s="pop">Populaires</button><button type="button" aria-pressed="false" data-s="next">Prochains épisodes</button></div></div><div class="ss-grid" id="ss-grid"><div class="ss-msg">Chargement de la saison…</div></div><p class="mx14-note">Données : AniList. Les séries déjà présentes sur ANIMEDEX ouvrent directement leur fiche.</p>';
 var main=document.querySelector('.view')?document.querySelector('.view').parentNode:document.body;main.appendChild(sec);
 sec.querySelectorAll('.ss-sort button').forEach(function(b){b.onclick=function(){SS.sort=b.dataset.s;sec.querySelectorAll('.ss-sort button').forEach(function(x){x.setAttribute('aria-pressed',x===b)});renderSeason()}})}
function openSeason(){buildSeasonView();switchView('saison');if(SS.data)return renderSeason();loadSeason().then(function(l){SS.data=l;renderSeason()}).catch(function(){var g=$('ss-grid');if(g)g.innerHTML='<div class="ss-msg">Impossible de charger la saison pour le moment.<br><button type="button" class="mx14-btn" id="ss-retry" style="margin-top:10px">Réessayer</button></div>';var r=$('ss-retry');if(r)r.onclick=openSeason})}
window.mxOpenSeason=openSeason;
(function navs(){var nav=$('main-nav');if(nav&&!nav.querySelector('[data-view=saison]')){var b=document.createElement('button');b.className='nav-btn';b.dataset.view='saison';b.textContent='Saison';var ref=nav.querySelector('[data-view=quiz]');nav.insertBefore(b,ref||null);b.addEventListener('click',openSeason)}
 var mp=$('mobile-nav-panel');if(mp&&!mp.querySelector('[data-view=saison]')){var m=document.createElement('button');m.className='mobile-nav-btn';m.dataset.view='saison';m.textContent='Saison';var r2=mp.querySelector('[data-view=quiz]');mp.insertBefore(m,r2||null);m.addEventListener('click',function(){mp.classList.remove('show');openSeason()})}
 if(hero){var s=document.createElement('button');s.type='button';s.className='mx-daily-btn mx-rand-btn';s.textContent='🌸 ANIME DE LA SAISON';s.onclick=openSeason;hero.appendChild(s)}})();

// démarrage
checkBadges();renderChip();fbReady().then(pullRemote);
})();

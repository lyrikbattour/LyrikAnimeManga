/* v20 — Ma liste (statuts + épisodes), alertes de sortie, centre de notifications, synchro du compte */
(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)};
function L(k,d){try{var v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v}catch(e){return d}}
function S(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function LA(){try{return ANIME}catch(e){return window.ANIME||[]}}
function LM(){try{return MANGA}catch(e){return window.MANGA||[]}}
function user(){try{return (typeof currentUser!=='undefined'&&currentUser)||null}catch(e){return null}}
function myUid(){return (window.fbMember&&user())?window.fbUid:''}
function toast(a,b){try{if(typeof showToast==='function')showToast(a,b||'')}catch(e){}}
function item(key){var i=String(key).indexOf(':');if(i<0)return null;var t=key.slice(0,i),id=key.slice(i+1),arr=t==='manga'?LM():LA();for(var k=0;k<arr.length;k++)if(arr[k].id===id)return {t:t,id:id,it:arr[k]};return null}
function alOf(it){if(!it)return 0;if(it.al)return +it.al;var m=String(it.image||'').match(/\/b?x?(\d+)-/);return m?+m[1]:0}
function NX(it){return it&&(it.next||(it.x&&it.x.next))||null}
function totalEp(it){if(it&&it.x&&it.x.ep)return +it.x.ep;var m=String(it&&it.seasons||'').match(/(\d+)\s*épisodes?/i);return m?+m[1]:0}
var LAB={doing:'En cours',want:'À voir',done:'Terminé',drop:'Abandonné'};
var EP=L('mx_ep_v1',{}), FO=L('mx_follow_v1',{});
function ST(){return (window.mxStatusAll&&window.mxStatusAll())||L('mx_status_v1',{})}
function save(){S('mx_ep_v1',EP);S('mx_follow_v1',FO);S('mx_list_ts',Date.now());syncSoon();pushSoon()}
function followed(key){return FO[key]===1}
function nextTxt(it){
  var n=NX(it);if(!n||!n.airingAt)return '';
  var d=new Date(n.airingAt*1000);if(d.getTime()<Date.now()-36e5)return '';
  var now=new Date(),dd=Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate())-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/864e5);
  var day=dd===0?'aujourd’hui':dd===1?'demain':d.toLocaleDateString('fr-FR',{weekday:'long'});
  return 'Ép. '+n.episode+' '+day+' à '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
}

/* ---------- notifications push ---------- */
function pushOk(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
function P(){return Object.assign({d:true,e:true,g:true},L('mx_push_p',{}))}
function enabled(){return pushOk()&&L('mx_push','')==='on'&&Notification.permission==='granted'}
window.mxDailyOn=function(){return enabled()&&P().d};
function b64(s){var p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/')),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
function follows(){var out=[];Object.keys(FO).forEach(function(k){if(FO[k]!==1)return;var x=item(k);if(!x||x.t!=='anime')return;var al=alOf(x.it);if(al)out.push({al:al,i:x.id,t:String(x.it.title).slice(0,80)})});return out}
async function subscription(create){
  var reg=await navigator.serviceWorker.ready;var sub=await reg.pushManager.getSubscription();
  if(!sub&&create){var kj=await (await fetch('/api/push?a=key')).json();if(!kj.key)throw new Error('key');sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(kj.key)})}
  return sub;
}
async function pushSync(force){
  if(!enabled())return false;
  var sub=await subscription(false);if(!sub)return false;
  var tk=null;try{if(myUid()&&window.fbAuth)tk=await window.fbAuth.token()}catch(e){}
  var body={sub:sub.toJSON(),token:tk||undefined,f:follows(),p:P()};
  var sig=JSON.stringify([body.sub.endpoint,myUid(),body.f.map(function(x){return x.al}),body.p]);
  if(!force&&L('mx_push_sig','')===sig&&Date.now()-L('mx_push_sigts',0)<3*864e5)return true;
  if(!L('mx_push_v2',0))body.legacy=1;
  var r=await fetch('/api/push?a=sub',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw new Error('srv');
  S('mx_push_v2',1);S('mx_push_sig',sig);S('mx_push_sigts',Date.now());return true;
}
var pT=null;function pushSoon(){clearTimeout(pT);pT=setTimeout(function(){pushSync().catch(function(){})},1500)}
async function enable(){
  if(!pushOk()){toast('Notifications indisponibles','Sur iPhone, ajoute d’abord ANIMEDEX à ton écran d’accueil (Partager → Sur l’écran d’accueil).');return false}
  var perm=await Notification.requestPermission();
  if(perm!=='granted'){toast('Notifications refusées','Tu peux les autoriser dans les réglages du navigateur.');return false}
  try{await subscription(true);S('mx_push','on');await pushSync(true);toast('Notifications activées 🔔','Tu seras prévenu des nouveaux épisodes et des invitations.');return true}
  catch(e){toast('Impossible d’activer les notifications','Réessaie dans un moment.');return false}
}
async function disable(){
  try{var sub=await subscription(false);if(sub){await fetch('/api/push?a=unsub',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sub.toJSON())}).catch(function(){});await sub.unsubscribe()}}catch(e){}
  S('mx_push','off');S('mx_push_sig','');toast('Notifications désactivées');
}
// bouton historique « rappel du défi » (classement) : bascule seulement la préférence « défi du jour »
window.mxPushDaily=async function(btn){
  btn.disabled=true;
  try{
    var p=P();
    if(enabled()&&p.d){p.d=false;S('mx_push_p',p);await pushSync(true);toast('Rappel du défi désactivé','Les autres notifications restent actives.')}
    else{p.d=true;S('mx_push_p',p);if(enabled())await pushSync(true);else await enable();if(enabled())toast('Rappel activé 🔔','Tu recevras une notification chaque matin.')}
  }catch(e){toast('Oups','Réessaie dans un moment.')}
  btn.disabled=false;btn.textContent=window.mxDailyOn()?'🔕 Arrêter le rappel quotidien':'🔔 Me rappeler le défi chaque jour';
};
// invitation de jeu / demande d'ami / message : réveille le téléphone du destinataire
window.mxPoke=async function(to,k,n,g){try{if(!to||!myUid()||!window.fbAuth)return;var tk=await window.fbAuth.token();fetch('/api/push?a=poke',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:tk,to:to,k:k,n:String(n||'').slice(0,30),g:g||''}),keepalive:true}).catch(function(){})}catch(e){}};

/* ---------- synchro du compte (Firestore chat_meta/ml_<uid>) ---------- */
var sT=null;
function syncSoon(){clearTimeout(sT);sT=setTimeout(syncNow,2000)}
function syncNow(){var u=myUid();if(!u||!window.fbMergeDoc)return;window.fbMergeDoc('chat_meta','ml_'+u,{st:JSON.stringify(ST()),ep:JSON.stringify(EP),fo:JSON.stringify(FO),ts:L('mx_list_ts',0)||Date.now()}).catch(function(){})}
var pulledFor='';
async function pull(){
  var u=myUid();if(!u||pulledFor===u)return;
  if(!window.fbGetDoc){return}
  pulledFor=u;
  try{
    var r=await window.fbGetDoc('chat_meta','ml_'+u);var lt=L('mx_list_ts',0);
    if(r&&r.ts&&r.ts>lt){
      var st={},ep={},fo={};try{st=JSON.parse(r.st||'{}');ep=JSON.parse(r.ep||'{}');fo=JSON.parse(r.fo||'{}')}catch(e){}
      if(!lt){st=Object.assign({},st,ST());ep=Object.assign({},ep,EP);fo=Object.assign({},fo,FO)} // 1re fois sur cet appareil : on fusionne
      if(window.mxStatusReplace)window.mxStatusReplace(st);EP=ep;FO=fo;S('mx_ep_v1',EP);S('mx_follow_v1',FO);S('mx_list_ts',Math.max(r.ts,lt));
      try{if(typeof refreshAnime==='function')refreshAnime();if(typeof refreshManga==='function')refreshManga()}catch(e){}
      if(isOpen())render();pushSoon();
      if(!lt)syncSoon();
    }else if(Object.keys(ST()).length||Object.keys(FO).length){syncNow()}
  }catch(e){pulledFor=''}
}
setInterval(function(){if(myUid()!==pulledFor&&myUid())pull()},4000);
window.addEventListener('firebase-ready',function(){setTimeout(pull,500)});

/* ---------- changements de statut ---------- */
window.mxListChanged=function(key,v){
  var x=item(key);
  if(x&&x.t==='anime'){
    if((v==='doing'||v==='want')&&FO[key]===undefined&&NX(x.it)&&alOf(x.it)){FO[key]=1;toast('🔔 Alerte de sortie activée',enabled()?'Tu seras prévenu à chaque nouvel épisode de '+x.it.title+'.':'Active les notifications dans « Ma liste » pour être prévenu à chaque épisode.')}
    if((v==='done'||v==='drop')&&FO[key]===1)FO[key]=0;
  }
  if(v==='doing'&&EP[key]===undefined)EP[key]=0;
  save();bell();if(isOpen())render();
};
function setFollow(key,on){FO[key]=on?1:0;save();bell();if(isOpen())render();
  if(on&&!enabled())toast('🔔 Alerte enregistrée','Active les notifications dans « Ma liste » pour la recevoir.');
  else if(on){var x=item(key);toast('🔔 Alerte activée','Tu seras prévenu à chaque nouvel épisode'+(x?' de '+x.it.title:'')+'.')}}

/* ---------- cloche sur la fiche ---------- */
var curKey='';
function bell(){
  var w=$('#mx-actions');if(!w)return;var b=$('#mx-bell');var x=item(curKey);
  var show=x&&x.t==='anime'&&alOf(x.it);
  if(!show){if(b)b.remove();return}
  if(!b){b=document.createElement('button');b.type='button';b.id='mx-bell';b.className='mx-sharebtn';w.insertBefore(b,$('#mx-share')||null);b.addEventListener('click',function(){setFollow(curKey,!followed(curKey))})}
  var on=followed(curKey);b.textContent=on?'🔔 Alerte activée':'🔕 Me prévenir des épisodes';b.setAttribute('aria-pressed',on?'true':'false');b.classList.toggle('on',on);
  b.title=NX(x.it)?'Notification à chaque nouvel épisode':'Notification quand un nouvel épisode ou une nouvelle saison sort';
}
window.mxDetailHook=function(key){curKey=key;bell()};

/* ---------- fenêtre « Ma liste » ---------- */
var css=document.createElement('style');css.textContent=[
'#mx-list{position:fixed;inset:0;z-index:510;background:rgba(10,10,10,.55);display:none;align-items:flex-start;justify-content:center;padding:3vh 12px 12px;overflow:auto}',
'#mx-list.open{display:flex}',
'#mx-list .mx-box{width:min(760px,100%);max-height:none}',
'.ml-h{display:flex;align-items:center;border-bottom:2px solid var(--ink)}',
'.ml-h h2{flex:1;margin:0;padding:14px 16px;font-family:var(--display);font-size:20px;letter-spacing:.5px}',
'.ml-tabs{display:flex;gap:0;overflow-x:auto;border-bottom:2px solid var(--ink);scrollbar-width:none}',
'.ml-tabs button{flex:0 0 auto;border:0;border-right:1px solid var(--line);background:var(--bg);color:var(--ink-soft);font-family:var(--mono);font-size:11px;letter-spacing:1px;text-transform:uppercase;padding:12px 14px;cursor:pointer}',
'.ml-tabs button.on{background:var(--ink);color:var(--bg)}',
'.ml-notif{margin:14px 16px 4px;border:2px solid var(--ink);padding:12px 14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}',
'.ml-notif p{margin:0;flex:1 1 240px;font-size:14px;line-height:1.45}',
'.ml-notif b{font-family:var(--display);font-weight:400}',
'.ml-set{width:100%;display:grid;gap:8px;margin-top:4px}',
'.ml-set label{display:flex;gap:10px;align-items:flex-start;font-size:14px;cursor:pointer}',
'.ml-set input{margin-top:3px;accent-color:var(--accent)}',
'.ml-btn{font-family:var(--mono);font-size:11px;letter-spacing:1px;text-transform:uppercase;border:2px solid var(--ink);background:var(--ink);color:var(--bg);padding:10px 14px;cursor:pointer}',
'.ml-btn.ghost{background:var(--bg);color:var(--ink)}',
'.ml-rows{padding:6px 16px 16px}',
'.ml-row{display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}',
'.ml-row img{width:44px;height:62px;object-fit:cover;border:1.5px solid var(--ink);flex:0 0 auto;background:var(--bg-alt)}',
'.ml-mid{flex:1;min-width:0}',
'.ml-t{background:none;border:0;padding:0;color:var(--ink);font:700 15px/1.25 Inter,system-ui,sans-serif;text-align:left;cursor:pointer;display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
'.ml-s{font-family:var(--mono);font-size:11px;color:var(--ink-soft);margin-top:3px;letter-spacing:.3px}',
'.ml-s .nx{color:var(--accent);font-weight:700}',
'.ml-ep{display:inline-flex;align-items:center;margin-top:7px;border:1.5px solid var(--ink)}',
'.ml-ep button{border:0;background:var(--bg);color:var(--ink);width:30px;height:28px;font-size:16px;cursor:pointer}',
'.ml-ep span{min-width:74px;text-align:center;font-family:var(--mono);font-size:12px;border-left:1.5px solid var(--ink);border-right:1.5px solid var(--ink);line-height:28px;padding:0 6px}',
'.ml-r{display:flex;flex-direction:column;gap:6px;align-items:flex-end;flex:0 0 auto}',
'.ml-r select{font-family:var(--mono);font-size:11px;border:1.5px solid var(--ink);background:var(--bg);color:var(--ink);padding:5px}',
'.ml-bell{border:1.5px solid var(--ink);background:var(--bg);color:var(--ink);font-size:15px;width:34px;height:30px;cursor:pointer}',
'.ml-bell.on{background:var(--ink);color:var(--bg)}',
'#mx-bell.on{background:var(--ink);color:var(--bg)}',
'.ml-empty{padding:28px 6px;color:var(--ink-soft);font-size:14px;line-height:1.5}',
'.ml-foot{display:flex;flex-wrap:wrap;gap:10px;padding:0 16px 16px;align-items:center}',
'.ml-foot small{color:var(--ink-soft);font-size:12px;flex:1 1 200px}',
'.mx-list-nav{font-weight:700}',
'@media (max-width:640px){#mx-list{padding:0}#mx-list .mx-box{box-shadow:none;border:0;min-height:100%}.ml-row img{width:38px;height:54px}.ml-r select{max-width:96px}}'
].join('\n');document.head.appendChild(css);

var ov=document.createElement('div');ov.id='mx-list';ov.setAttribute('role','dialog');ov.setAttribute('aria-label','Ma liste');
ov.innerHTML='<div class="mx-box"><div class="ml-h"><h2>MA LISTE</h2><button type="button" class="mx-box-x" id="ml-x" aria-label="Fermer">×</button></div><div class="ml-tabs" id="ml-tabs"></div><div id="ml-notif"></div><div class="ml-rows" id="ml-rows"></div><div class="ml-foot" id="ml-foot"></div></div>';
document.body.appendChild(ov);
var tab=L('mx_list_tab','doing'),showSet=false;
function isOpen(){return ov.classList.contains('open')}
function open(t){if(t)tab=t;ov.classList.add('open');render();pull()}
function close(){ov.classList.remove('open');if(/^#liste$/.test(location.hash))history.replaceState(null,'',location.pathname+location.search)}
window.mxOpenList=open;
ov.addEventListener('click',function(e){if(e.target===ov)close()});
$('#ml-x').addEventListener('click',close);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&isOpen())close()});

function keysFor(t){
  var st=ST();
  if(t==='alerts')return Object.keys(FO).filter(function(k){return FO[k]===1&&item(k)});
  return Object.keys(st).filter(function(k){return st[k]===t&&item(k)});
}
function sortKeys(ks){return ks.map(function(k){return [k,item(k)]}).sort(function(a,b){var na=(NX(a[1].it)||{}).airingAt||9e12,nb=(NX(b[1].it)||{}).airingAt||9e12;return na-nb||String(a[1].it.title).localeCompare(String(b[1].it.title))}).map(function(x){return x[0]})}
function render(){
  var tabs=[['doing','En cours'],['want','À voir'],['done','Terminé'],['drop','Abandonné'],['alerts','🔔 Alertes']];
  $('#ml-tabs').innerHTML=tabs.map(function(t){return '<button type="button" data-t="'+t[0]+'" class="'+(tab===t[0]?'on':'')+'">'+t[1]+' ('+keysFor(t[0]).length+')</button>'}).join('');
  // encart notifications
  var n=$('#ml-notif'),p=P();
  if(!pushOk()){n.innerHTML='<div class="ml-notif"><p><b>🔔 Alertes de sortie</b><br>Pour recevoir une notification à chaque nouvel épisode, installe ANIMEDEX sur ton écran d’accueil (sur iPhone : Partager → Sur l’écran d’accueil), puis reviens ici.</p></div>'}
  else if(!enabled()){n.innerHTML='<div class="ml-notif"><p><b>🔔 Ne rate plus aucun épisode</b><br>Reçois une notification dès qu’un épisode d’une série suivie sort, et quand un ami t’invite à jouer.</p><button type="button" class="ml-btn" data-a="on">Activer les notifications</button></div>'}
  else{n.innerHTML='<div class="ml-notif"><p><b>🔔 Notifications activées</b> sur cet appareil.</p><button type="button" class="ml-btn ghost" data-a="set">'+(showSet?'Fermer':'Réglages')+'</button>'+(showSet?'<div class="ml-set"><label><input type="checkbox" data-p="e"'+(p.e?' checked':'')+'> <span><b>Nouveaux épisodes</b> des séries avec la cloche 🔔</span></label><label><input type="checkbox" data-p="g"'+(p.g?' checked':'')+'> <span><b>Amis et jeux</b> : invitations à jouer, demandes d’ami, messages</span></label><label><input type="checkbox" data-p="d"'+(p.d?' checked':'')+'> <span><b>Défi du jour</b> : rappel chaque matin</span></label><div><button type="button" class="ml-btn ghost" data-a="off">Tout désactiver</button></div></div>':'')+'</div>'}
  // lignes
  var ks=sortKeys(keysFor(tab)),st=ST();
  var empty={doing:'Aucune série en cours. Sur la fiche d’un animé ou d’un manga, choisis « En cours » dans le menu Statut.',want:'Ta liste « À voir » est vide. Ajoute des séries depuis leur fiche (menu Statut).',done:'Aucune série terminée pour l’instant.',drop:'Aucune série abandonnée.',alerts:'Aucune alerte. Sur la fiche d’un animé, appuie sur « 🔕 Me prévenir des épisodes ».'}[tab];
  $('#ml-rows').innerHTML=ks.length?ks.map(function(k){
    var x=item(k),it=x.it,isA=x.t==='anime',tot=totalEp(it),nx=isA?nextTxt(it):'',s=st[k]||'';
    var sub=(isA?'Animé':'Manga')+(it.year?' · '+esc(it.year):'')+(nx?' · <span class="nx">'+esc(nx)+'</span>':'');
    var ep=s==='doing'?'<div class="ml-ep"><button type="button" data-a="m" aria-label="Épisode précédent">−</button><span>'+(isA?'Ép. ':'Ch. ')+(EP[k]||0)+(tot&&isA?' / '+tot:'')+'</span><button type="button" data-a="p" aria-label="Épisode suivant">+</button></div>':'';
    var bl=isA&&alOf(it)?'<button type="button" class="ml-bell'+(followed(k)?' on':'')+'" data-a="b" aria-label="Alerte de sortie" title="Alerte de sortie">'+(followed(k)?'🔔':'🔕')+'</button>':'';
    var sel='<select data-a="s" aria-label="Statut"><option value="">'+(s?'Retirer':'Statut…')+'</option>'+Object.keys(LAB).map(function(v){return '<option value="'+v+'"'+(s===v?' selected':'')+'>'+LAB[v]+'</option>'}).join('')+'</select>';
    return '<div class="ml-row" data-k="'+esc(k)+'"><img loading="lazy" alt="" src="'+esc(it.image||'')+'"><div class="ml-mid"><button type="button" class="ml-t" data-a="o">'+esc(it.title)+'</button><div class="ml-s">'+sub+'</div>'+ep+'</div><div class="ml-r">'+sel+bl+'</div></div>';
  }).join(''):'<div class="ml-empty">'+empty+'</div>';
  $('#ml-foot').innerHTML=(user()?'<small>Ta liste est synchronisée avec ton compte.</small>':'<small>Connecte-toi pour retrouver ta liste sur tous tes appareils.</small><button type="button" class="ml-btn ghost" data-a="login">Se connecter</button>')+(user()&&typeof window.mxOpenShare==='function'?'<button type="button" class="ml-btn ghost" data-a="share">🖼️ Partager mon top 10</button>':'');
}
ov.addEventListener('change',function(e){
  var c=e.target;
  if(c.dataset.p){var p=P();p[c.dataset.p]=c.checked;S('mx_push_p',p);pushSync(true).catch(function(){});return}
  if(c.dataset.a==='s'){var k=c.closest('.ml-row').dataset.k;if(window.mxSetStatus)window.mxSetStatus(k,c.value);try{refreshAnime();refreshManga()}catch(x){}render()}
});
ov.addEventListener('click',async function(e){
  var t=e.target.closest('[data-t]');if(t&&t.parentNode.id==='ml-tabs'){tab=t.dataset.t;S('mx_list_tab',tab);render();return}
  var b=e.target.closest('[data-a]');if(!b||b.tagName==='SELECT')return;var a=b.dataset.a,row=b.closest('.ml-row'),k=row&&row.dataset.k;
  if(a==='on'){b.disabled=true;await enable();render()}
  else if(a==='off'){await disable();showSet=false;render()}
  else if(a==='set'){showSet=!showSet;render()}
  else if(a==='login'){close();var o=document.getElementById('open-auth');if(o)o.click()}
  else if(a==='share'){close();window.mxOpenShare('anime')}
  else if(a==='o'){var x=item(k);close();if(x&&typeof openDetail==='function')openDetail(x.id,x.t)}
  else if(a==='p'||a==='m'){var x2=item(k),tot=totalEp(x2&&x2.it);var v=Math.max(0,(EP[k]||0)+(a==='p'?1:-1));if(tot&&x2.t==='anime')v=Math.min(v,tot);EP[k]=v;save();render();
    if(a==='p'&&tot&&v===tot&&x2.t==='anime'){toast('Série terminée ? 🎉','Passe-la en « Terminé » avec le menu Statut.')}}
  else if(a==='b'){setFollow(k,!followed(k))}
});

/* ---------- points d'entrée ---------- */
var nav=document.getElementById('main-nav');
if(nav){var nb=document.createElement('button');nb.type='button';nb.className='nav-btn mx-list-nav';nb.textContent='Ma liste';nb.addEventListener('click',function(e){e.stopImmediatePropagation();open()},true);nav.appendChild(nb)}
var bar=document.getElementById('mx-tabbar');
if(bar){var tb=document.createElement('button');tb.type='button';tb.dataset.t='list';tb.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>Liste';
  var g=bar.querySelector('[data-t="games"]');bar.insertBefore(tb,g||null);
  tb.addEventListener('click',function(e){e.stopPropagation();open()})}
var mob=document.querySelector('.mobile-nav-btn[data-view="manga"]');
if(mob){var mb=document.createElement('button');mb.type='button';mb.className='mobile-nav-btn';mb.textContent='Ma liste';mb.addEventListener('click',function(e){e.stopImmediatePropagation();open();var mn=document.getElementById('mobile-nav-panel');if(mn)mn.classList.remove('show')},true);mob.insertAdjacentElement('afterend',mb)}
// liens : #liste ouvre la liste, ?amis=1 ouvre les amis (notifications)
window.addEventListener('load',function(){
  setTimeout(function(){
    if(location.hash==='#liste')open();
    if(/[?&]amis=1/.test(location.search)&&window.mxOpenFriends){window.mxOpenFriends();history.replaceState(null,'',location.pathname+location.hash)}
  },900);
  setTimeout(function(){pushSync().catch(function(){})},4000);
});
/* ---------- suppression du compte (exigence Google Play) ---------- */
function delBox(){
  var v=document.getElementById('view-profile');if(!v||document.getElementById('mx-del'))return;
  var d=document.createElement('div');d.className='detail-section';d.id='mx-del';
  d.innerHTML='<div class="section-label">Supprimer mon compte</div><p style="font-size:14px;color:var(--ink-soft);max-width:60ch;margin:0 0 12px">Supprime définitivement ton compte, tes favoris, notes, Top 10, ta progression, ta liste et tes alertes. <a href="/suppression-compte.html" style="color:inherit">En savoir plus</a></p><div id="mx-del-z"><button type="button" class="back-btn" id="mx-del-go">Supprimer mon compte</button></div>';
  v.appendChild(d);
  var lo=document.createElement('div');lo.className='detail-section';lo.id='mx-logout';lo.innerHTML='<button type="button" class="back-btn" id="mx-logout-btn">Se déconnecter</button>';d.parentNode.insertBefore(lo,d);
  lo.addEventListener('click',function(){var b=document.getElementById('logout-btn');if(b)b.click();if(typeof switchView==='function')switchView('anime')});
  d.addEventListener('click',function(e){
    var z=document.getElementById('mx-del-z');
    if(e.target.id==='mx-del-go'){z.innerHTML='<p style="font-weight:700;margin:0 0 10px">Tu es sûr ? Cette action est définitive.</p><button type="button" class="back-btn" id="mx-del-ok" style="background:var(--accent);color:#fff;border-color:var(--accent)">Oui, supprimer définitivement</button> <button type="button" class="back-btn" id="mx-del-no">Annuler</button>'}
    else if(e.target.id==='mx-del-no'){z.innerHTML='<button type="button" class="back-btn" id="mx-del-go">Supprimer mon compte</button>'}
    else if(e.target.id==='mx-del-ok'){e.target.disabled=true;e.target.textContent='Suppression…';deleteAccount()}
  });
}
async function deleteAccount(){
  var u=user();if(!u||!window.fbMember)return;var uid=window.fbUid,btn=document.getElementById('mx-del-ok');
  var wait=function(p){return Promise.race([p,new Promise(function(r){setTimeout(r,6000)})]).catch(function(){})};
  // 1) les données dans la base (les règles n'autorisent que le propriétaire)
  await wait(Promise.all([
    window.fbUserDel(uid),window.fbTopsDel(uid),
    window.fbDocDel('chat_meta','xp_'+uid),window.fbDocDel('chat_meta','ml_'+uid),window.fbDocDel('social_friends',uid)
  ].map(function(p){return p.catch(function(){})})));
  await wait(Promise.all(Object.keys(ratings).filter(function(k){return ratings[k]&&ratings[k][uid]!==undefined}).map(function(k){delete ratings[k][uid];return window.fbRatingSet(k,uid,null).catch(function(){})})));
  var mine=[];Object.keys(comments).forEach(function(k){(comments[k]||[]).forEach(function(c){if(c&&c.uid===uid&&c.id&&c.id!=='tmp')mine.push(c.id)})});
  await wait(Promise.all(mine.map(function(id){return window.fbCommentDel(id).catch(function(){})})));
  try{if(enabled())await disable()}catch(e){}
  // 2) le compte de connexion lui-même
  try{await window.fbAuth.remove()}
  catch(e){
    if(e&&e.code==='auth/requires-recent-login'){
      toast('Reconnexion nécessaire','Par sécurité, déconnecte-toi puis reconnecte-toi, et relance la suppression : tes données sont déjà effacées.');
      if(btn){btn.disabled=false;btn.textContent='Oui, supprimer définitivement'}return;
    }
  }
  try{Object.keys(localStorage).forEach(function(k){if(/^mx|^animedex/i.test(k))localStorage.removeItem(k)})}catch(e){}
  try{currentUser=null;accounts={};userFavorites={};if(typeof renderAuthArea==='function')renderAuthArea();if(typeof switchView==='function')switchView('anime')}catch(e){}
  toast('Compte supprimé','Ton compte et tes données ont été effacés.');
  setTimeout(function(){location.reload()},1800);
}
try{var _opf=openProfile;openProfile=function(){var r=_opf.apply(this,arguments);setTimeout(delBox,0);return r}}catch(e){}
})();

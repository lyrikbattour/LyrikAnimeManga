
(function(){
'use strict';
function $(i){return document.getElementById(i)}
function ls(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function toast(t,s){var w=$('mx14-toasts');if(!w)return;var d=document.createElement('div');d.className='mx14-toast';d.textContent=t;if(s){var m=document.createElement('small');m.textContent=s;d.appendChild(m)}w.appendChild(d);setTimeout(function(){d.remove()},3600)}
function img(src){return new Promise(function(r){var i=new Image();i.onload=function(){r(i)};i.onerror=function(){r(null)};i.src=src})}
async function fonts(){try{await Promise.race([Promise.all(['900px Bangers','80px "Archivo Black"','600 40px Inter','700 40px Inter'].map(function(f){return document.fonts.load(f)})),new Promise(function(r){setTimeout(r,1500)})])}catch(e){}}
var MOIS=['janv.','févr.','mars','avril','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
function dateFR(){var d=new Date();return d.getDate()+' '+MOIS[d.getMonth()]+' '+d.getFullYear()}
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function fit(g,t,max,size,font){var s=size;g.font=font.replace('#',s);while(g.measureText(t).width>max&&s>10){s-=4;g.font=font.replace('#',s)}return s}

// o = {label, big, sub, marks?, chips?[], line, accent}
async function render(o){await fonts();var _t=window.mxT||function(x){return x};o=Object.assign({},o,{label:_t(o.label),big:_t(o.big),sub:_t(o.sub),line:_t(o.line||'')});var W=1080,H=1920,c=document.createElement('canvas');c.width=W;c.height=H;var g=c.getContext('2d');var A=o.accent||'#ff3b8a';
 var bg=await img('/img/intro-rue-p.webp');g.fillStyle='#0b0614';g.fillRect(0,0,W,H);
 if(bg){var s=Math.max(W/bg.width,H/bg.height),bw=bg.width*s,bh=bg.height*s;g.drawImage(bg,(W-bw)/2,(H-bh)/2,bw,bh)}
 var gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'rgba(8,3,18,.82)');gr.addColorStop(.45,'rgba(8,3,18,.45)');gr.addColorStop(1,'rgba(8,3,18,.9)');g.fillStyle=gr;g.fillRect(0,0,W,H);
 // pluie
 g.strokeStyle='rgba(190,215,255,.22)';g.lineWidth=2;for(var i=0;i<140;i++){var x=Math.random()*W,y=Math.random()*H;g.beginPath();g.moveTo(x,y);g.lineTo(x-6,y-46);g.stroke()}
 // logo
 g.textAlign='center';g.textBaseline='alphabetic';g.font='112px "Archivo Black", Inter, sans-serif';g.lineJoin='round';
 var lw=g.measureText('ANIMEDEX').width,lx=W/2-lw/2;g.save();g.translate(W/2,250);g.rotate(-0.035);g.translate(-W/2,-250);
 g.lineWidth=14;g.strokeStyle='#000';g.textAlign='left';g.strokeText('ANIMEDEX',lx,250);g.fillStyle='#fff';g.fillText('ANIME',lx,250);g.fillStyle='#ff3b8a';g.fillText('DEX',lx+g.measureText('ANIME').width,250);g.restore();
 // case manga
 var px=90,py=380,pw=W-180,ph=1000;g.save();g.translate(14,14);g.fillStyle=A;g.fillRect(px,py,pw,ph);g.restore();
 g.fillStyle='#fff';g.fillRect(px,py,pw,ph);g.save();g.beginPath();g.rect(px,py,pw,ph);g.clip();
 g.translate(W/2,py+430);for(var k=0;k<120;k++){var a=k/120*Math.PI*2+Math.random()*.03;g.strokeStyle='rgba(0,0,0,'+(0.25+Math.random()*.5)+')';g.lineWidth=1+Math.random()*5;g.beginPath();g.moveTo(Math.cos(a)*300,Math.sin(a)*240);g.lineTo(Math.cos(a)*900,Math.sin(a)*900);g.stroke()}
 g.fillStyle='#fff';g.beginPath();g.ellipse(0,0,330,250,0,0,7);g.fill();g.restore();
 g.lineWidth=12;g.strokeStyle='#000';g.strokeRect(px,py,pw,ph);
 // étiquette
 g.font='600 40px Inter, sans-serif';var lt=o.label.toUpperCase(),tw=g.measureText(lt).width+60;g.fillStyle='#000';g.fillRect(W/2-tw/2,py-34,tw,70);g.fillStyle='#fff';g.textAlign='center';g.fillText(lt,W/2,py+14);
 // égaliseur (blind test)
 if(o.eq){var nb=15,bw2=26,bg2=14,bx=W/2-(nb*bw2+(nb-1)*bg2)/2;for(var q=0;q<nb;q++){var hh=40+Math.abs(Math.sin(q*1.7+.6))*120;g.fillStyle=q%2?'#000':A;g.fillRect(bx+q*(bw2+bg2),py+300-hh,bw2,hh)}}
 // score
 var bs=fit(g,o.big,pw-120,300,'#px Bangers, Impact, sans-serif');g.font=bs+'px Bangers, Impact, sans-serif';g.lineWidth=22;g.strokeStyle='#000';g.strokeText(o.big,W/2,py+520);g.fillStyle=A;g.fillText(o.big,W/2,py+520);
 // cases réponses ou badges
 var cy=py+640;
 if(o.marks){var n=o.marks.length,per=n<=10?n:(n<=20?10:15),rows=Math.ceil(n/per),gap=n>10?10:(n>6?16:28),sz=Math.min(120,Math.floor((pw-80-(per-1)*gap)/per),Math.floor((150-(rows-1)*gap)/rows));o.marks.forEach(function(m,i){var r=Math.floor(i/per),cnt=Math.min(per,n-r*per),x0=W/2-(cnt*sz+(cnt-1)*gap)/2,x=x0+(i%per)*(sz+gap),y=cy+r*(sz+gap);g.fillStyle=m?'#22c55e':'#ef4444';rr(g,x,y,sz,sz,Math.max(8,sz*.15));g.fill();g.lineWidth=Math.max(4,sz/15);g.strokeStyle='#000';g.stroke();g.fillStyle='#fff';g.font=Math.round(sz*.66)+'px "Archivo Black", sans-serif';g.fillText(m?'✓':'✗',x+sz/2,y+sz/2+sz*.23)});cy+=190}
 else if(o.chips&&o.chips.length){g.font='92px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';var cs=o.chips.slice(0,6),gp=150,x1=W/2-(cs.length-1)*gp/2;cs.forEach(function(e,i){g.fillText(e,x1+i*gp,cy+100)});cy+=190}
 g.fillStyle='rgba(255,255,255,.94)';rr(g,px+40,cy-30,pw-80,170,24);g.fill();g.fillStyle='#000';var ss=fit(g,o.sub,pw-100,64,'800 #px Inter, sans-serif');g.font='800 '+ss+'px Inter, sans-serif';g.fillText(o.sub,W/2,cy+40);
 g.font='600 42px Inter, sans-serif';g.fillStyle='#333';g.fillText(o.line||'',W/2,cy+110);
 // Dex de dos qui part vers la rue
 var dx=await img('/img/dex-walk.webp?v=2');if(dx){var fw=121,fh=380,sc=1.15;g.drawImage(dx,0,0,fw,fh,W/2-fw*sc/2,H-fh*sc-150,fw*sc,fh*sc)}
 // bas : lien
 g.font='800 54px Inter, sans-serif';var u='animedexfr.fr',uw=g.measureText(u).width+90;g.fillStyle='#ffe14d';rr(g,W/2-uw/2,H-140,uw,96,48);g.fill();g.lineWidth=6;g.strokeStyle='#000';g.stroke();g.fillStyle='#000';g.fillText(u,W/2,H-74);
 return c}
async function share(o,btn){if(btn)btn.disabled=true;try{var c=await render(o);var blob=await new Promise(function(r){c.toBlob(r,'image/png')});var file=new File([blob],'animedex-'+(o.file||'score')+'.png',{type:'image/png'});
  var _t2=window.mxT||function(x){return x};var txt=_t2(o.text||'Viens me battre sur ANIMEDEX !')+(window.MX_LANG==='en'?' https://animedexfr.fr/en':' https://animedexfr.fr');
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],text:txt});window.mxEvt&&window.mxEvt('share')}catch(e){}}
  else{var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},4000);toast('Image enregistrée 📸','Poste-la en story TikTok ou Instagram !');window.mxEvt&&window.mxEvt('share')}}
 catch(e){toast('Impossible de créer l\'image','Réessaie dans un instant.')}if(btn)btn.disabled=false}
window.mxShareCard=share;
function streak(){var set={};(ls('mx_days')||[]).forEach(function(d){set[d]=1});var key=function(n){var d=new Date();d.setDate(d.getDate()-n);return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate()};var n=0,i=set[key(0)]?0:1;while(set[key(i)]){n++;i++}return n}
function marksFrom(box){return [...box.querySelectorAll('.mx-dgrid span, .mx-grid span, .mx-sq')].map(function(s){return /ok|good|vert|green|✓|🟩/.test(s.className+s.textContent)})}
function mkBtn(label,fn){var b=document.createElement('button');b.type='button';b.className='mx-sharebtn mx15-img';b.textContent=label;b.onclick=function(){fn(b)};return b}
// boutons ajoutés à côté des partages existants
function inject(){var ds=$('mx-dshare');if(ds&&!ds.parentNode.querySelector('.mx15-img')){ds.parentNode.insertBefore(mkBtn('📸 Image à partager',function(b){var m=window.__mxLastDaily||[];var ok=m.filter(Boolean).length,st=streak();
  share({label:'Défi du jour · '+dateFR(),big:ok+'/5',marks:m.length?m:null,sub:ok===5?'Sans faute ! Fais mieux 😏':'Tu fais mieux que moi ?',line:st>1?'🔥 '+st+' jours d\'affilée':'5 questions d\'anime chaque jour',accent:ok>=4?'#22c55e':'#ff3b8a',file:'defi-du-jour',text:'J\'ai fait '+ok+'/5 au défi du jour ANIMEDEX'+(st>1?' (série de '+st+' jours 🔥)':'')+'.'},b)}),ds.nextSibling)}
 var fs=$('mx-fshare');if(fs&&!fs.parentNode.querySelector('.mx15-img')){fs.parentNode.insertBefore(mkBtn('📸 Image à partager',function(b){var m=window.__mxLastDefi||[];var ok=m.filter(Boolean).length;
  share({label:'Défi entre amis',big:ok+'/'+(m.length||5),marks:m.length?m:null,sub:'Je te défie de faire mieux !',line:'Mêmes questions pour toi : lien en bio',accent:'#4ade80',file:'defi-ami',text:'J\'ai fait '+ok+'/'+(m.length||5)+' à mon défi ANIMEDEX. À toi de jouer !'},b)}),fs.nextSibling)}}
new MutationObserver(function(){inject()}).observe(document.body,{childList:true,subtree:true});
// mémorise les dernières grilles (envoyées par les jeux)
var _evt=window.mxEvt;window.mxEvt=function(t,d){if(t==='daily'&&d&&d.marks)window.__mxLastDaily=d.marks.slice();if(t==='defi'&&d&&d.marks)window.__mxLastDefi=d.marks.slice();return _evt&&_evt.apply(this,arguments)};
var _de=window.mxDailyEnd;window.mxDailyEnd=function(body,m){if(m)window.__mxLastDaily=m.slice();return _de&&_de.apply(this,arguments)};
// partager son niveau depuis la fenêtre de progression
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-shlvl]');if(!b)return;var st=ls('mx_xp')||{xp:0,b:{}},x=st.xp||0,l=Math.max(1,Math.floor((1+Math.sqrt(1+0.08*x))/2));
 var T=[[20,'Légende'],[16,'Maître'],[12,'Sensei'],[8,'Senpai'],[5,'Otaku'],[3,'Fan'],[1,'Nouveau venu']],ti='Nouveau venu';for(var i=0;i<T.length;i++)if(l>=T[i][0]){ti=T[i][1];break}
 var IC={first_daily:'🎯',perfect:'✨',streak3:'🔥',streak7:'🔥',streak30:'🌋',quiz50:'🧠',bt25:'🎵',fiches50:'📚',imp1:'🕵️',auc1:'💰',games10:'🎮',defi5:'⚔️',share1:'📣',lvl10:'👑'};var ch=Object.keys(st.b||{}).map(function(k){return IC[k]}).filter(Boolean);
 share({label:'Ma progression',big:'NIV. '+l,chips:ch,sub:'« '+ti+' » · '+x+' XP',line:ch.length+' badge'+(ch.length>1?'s':'')+' débloqué'+(ch.length>1?'s':''),accent:'#ffb347',file:'niveau',text:'Je suis niveau '+l+' (« '+ti+' ») sur ANIMEDEX !'},b)});
var mo=new MutationObserver(function(){document.querySelectorAll('.mx14-row').forEach(function(r){if(r.querySelector('[data-lb]')&&!r.querySelector('[data-shlvl]')){var b=document.createElement('button');b.type='button';b.className='mx14-btn';b.dataset.shlvl='1';b.textContent='📸 Partager mon niveau';r.appendChild(b)}})});mo.observe(document.body,{childList:true,subtree:true});
// lien « Si tu as aimé » dans la fiche de l'appli
try{var _od=openDetail;openDetail=function(id,type){var r=_od.apply(this,arguments);try{var meta=$('detail-meta'),it=(type==='manga'?MANGA:ANIME).find(function(x){return x.id===id});if(meta&&it){var a=$('mx15-sim');if(!a){a=document.createElement('a');a.id='mx15-sim';a.style.cssText='display:inline-block;margin-top:12px;border:2px solid currentColor;padding:8px 12px;font:700 13px/1.2 Inter,sans-serif;text-decoration:none;color:inherit';meta.insertAdjacentElement('afterend',a)}a.href=(window.MX_LANG==='en'?'/en/':'/')+type+'/'+encodeURIComponent(id)+(window.MX_LANG==='en'?'/similar':'/similaires');a.textContent='🎯 Si tu as aimé '+it.title+' : 10 conseils →'}}catch(e){}return r}}catch(e){}
})();


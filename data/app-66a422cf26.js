
(function(){
  var $=function(id){return document.getElementById(id);};
  var esc=function(t){return String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');};
  var ADMINS=['lyrikbattour@gmail.com'];
  var ROOMS=[['general','Général'],['anime','Animés'],['manga','Mangas'],['music','OST / OP / ED'],['games','Jeux']];
  var KINDS=[['anime','Animés'],['manga','Mangas'],['character','Persos'],['op','Openings'],['ed','Endings'],['ost','OST']];
  var KLAB={anime:'ANIMÉS',manga:'MANGAS',character:'PERSONNAGES',op:'OPENINGS',ed:'ENDINGS',ost:'OST'};
  var SITE='https://animedexfr.fr';
  function whenFB(fn){ if(window.fbReady) fn(); else window.addEventListener('firebase-ready',fn,{once:true}); }
  function me(){ return (typeof currentUser!=='undefined')?currentUser:null; }
  function uidOf(u){ return (u && u.uid) ? u.uid : (window.fbUid || ''); }
  function isAdmin(){ var u=me(); return !!u && ADMINS.indexOf(String(u.email).toLowerCase())>-1; }
  function adminUid(){ return ADMINS.map(function(e){return 'u'+simpleHash(e);}); }

  /* ================= TOPS MUSIQUE : pool de chansons ================= */
  var nk=function(x){return String(x||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');};
  var poolCache={};
  window.mxSongPool=function(kind){
    var c=poolCache[kind]; if(c && Date.now()-c.t<3000) return c.v;
    var out=[], seen={}, yt=window.mxOstRef||{};
    ANIME.forEach(function(a){
      var names=[];
      if(kind==='op') names=(a.openings||[]).concat(window.mxExtraSongs?window.mxExtraSongs(a.title,'Opening'):[]);
      else if(kind==='ed') names=(a.endings||[]).concat(window.mxExtraSongs?window.mxExtraSongs(a.title,'Ending'):[]);
      else names=(a.ost||[]).map(function(o){return o.name;}).concat((yt[nk(a.title)]||[]).map(function(o){return o.name||o[0];}));
      names.forEach(function(n){
        if(!n) return; var key='song:'+kind+':'+a.id+':'+slugify(String(n));
        if(seen[key]) return; seen[key]=1;
        out.push({key:key,title:String(n),sub:a.title,genres:null,image:a.image,aid:a.id});
      });
    });
    poolCache[kind]={t:Date.now(),v:out}; return out;
  };
  window.mxResolveSong=function(key){
    var kind=key.split(':')[1]; var p=window.mxSongPool(kind).filter(function(x){return x.key===key;})[0];
    if(!p) return null;
    return {title:p.title,sub:p.sub,image:p.image,onClick:function(){ openDetail(p.aid,'anime'); }};
  };

  /* sections "Mes tops" OP / ED / OST dans le profil */
  (function(){
    var anchor=$('top-character-list'); if(!anchor) return; var after=anchor.parentNode;
    [['op','Mon Top 10 Openings'],['ed','Mon Top 10 Endings'],['ost','Mon Top 10 OST']].forEach(function(k){
      var s=document.createElement('div'); s.className='detail-section';
      s.innerHTML='<div class="section-label">'+k[1]+'</div><button class="back-btn" id="edit-top-'+k[0]+'-btn">Modifier mon Top 10</button><div id="top-'+k[0]+'-list" class="top-list"></div>';
      after.parentNode.insertBefore(s,after.nextSibling); after=s;
      $('edit-top-'+k[0]+'-btn').addEventListener('click',function(){ openTopEditor(k[0]); });
    });
    /* boutons Partager */
    KINDS.forEach(function(k){
      var b=$('edit-top-'+k[0]+'-btn'); if(!b) return;
      var s=document.createElement('button'); s.type='button'; s.className='back-btn mx-share-btn'; s.textContent='Partager mon top';
      s.addEventListener('click',function(){ openShare(k[0]); });
      b.parentNode.insertBefore(s,b.nextSibling);
    });
  })();
  var _op=openProfile;
  openProfile=function(){ _op.apply(this,arguments); if(me()){ ['op','ed','ost'].forEach(function(k){ renderTopList(k); }); } };

  /* ================= IMAGE À PARTAGER ================= */
  function loadImg(url){
    return new Promise(function(res){
      if(!url) return res(null);
      var im=new Image(); var done=false;
      var t=setTimeout(function(){ if(!done){done=true;res(null);} },4500);
      im.crossOrigin='anonymous';
      im.onload=function(){ if(!done){done=true;clearTimeout(t);res(im);} };
      im.onerror=function(){ if(!done){done=true;clearTimeout(t);res(null);} };
      im.src=url;
    });
  }
  function fit(ctx,text,maxW){ if(ctx.measureText(text).width<=maxW) return text; while(text.length>1 && ctx.measureText(text+'…').width>maxW) text=text.slice(0,-1); return text.trim()+'…'; }
  function topItems(kind){
    var u=me(); var keys=(u&&u[topFieldFor(kind)])||[];
    return keys.map(resolveTopKey).filter(Boolean).slice(0,10);
  }
  /* ---- carte personnalisable : thèmes, format, disposition, titre ---- */
  var CARD_THEMES={
    noir:{n:'Noir',bg:['#0a0a0a','#151515'],ink:'#ffffff',soft:'#9a9a9a',acc:'#ff4d2e',line:'rgba(255,255,255,0.14)',deco:'rays',decoC:'rgba(255,255,255,0.045)'},
    papier:{n:'Papier',bg:['#f6f2e9','#efe8da'],ink:'#111111',soft:'#6b6459',acc:'#e63b1f',line:'rgba(0,0,0,0.13)',deco:'dots',decoC:'rgba(0,0,0,0.07)'},
    sakura:{n:'Sakura',bg:['#ffe3ec','#ffb3cb'],ink:'#3b0c20',soft:'#86415d',acc:'#d81b60',line:'rgba(59,12,32,0.16)',deco:'petals',decoC:'rgba(255,255,255,0.55)'},
    neon:{n:'Néon',bg:['#0d0221','#2a0a5e'],ink:'#ffffff',soft:'#b7a6ec',acc:'#22f0ff',line:'rgba(34,240,255,0.25)',deco:'grid',decoC:'rgba(255,60,200,0.18)'},
    ocean:{n:'Océan',bg:['#041c32','#0a5577'],ink:'#ffffff',soft:'#a3d3e4',acc:'#ffd166',line:'rgba(255,255,255,0.16)',deco:'waves',decoC:'rgba(255,255,255,0.06)'},
    crepuscule:{n:'Crépuscule',bg:['#ff8a3d','#6a1fb0'],ink:'#ffffff',soft:'#ffe0cf',acc:'#fff04d',line:'rgba(255,255,255,0.22)',deco:'sun',decoC:'rgba(255,255,255,0.12)'},
    manga:{n:'Manga',bg:['#ffffff','#ffffff'],ink:'#0a0a0a',soft:'#555555',acc:'#0a0a0a',line:'rgba(0,0,0,0.85)',deco:'speed',decoC:'rgba(0,0,0,0.08)'}
  };
  var CARD_FMT={post:[1080,1350,'Post 4:5'],story:[1080,1920,'Story 9:16'],carre:[1080,1080,'Carré']};
  var CARD_LAY={liste:'Liste',grille:'Grille',podium:'Podium'};
  function cardOpts(){ var d={theme:'noir',fmt:'post',lay:'liste',title:'MON TOP 10',covers:true,pseudo:true}; try{ var s=JSON.parse(localStorage.getItem('mx_topcard')||'null'); if(s) Object.keys(d).forEach(function(k){ if(s[k]!==undefined) d[k]=s[k]; }); }catch(e){} if(!CARD_THEMES[d.theme]) d.theme='noir'; if(!CARD_FMT[d.fmt]) d.fmt='post'; if(!CARD_LAY[d.lay]) d.lay='liste'; return d; }
  function saveCardOpts(o){ try{ localStorage.setItem('mx_topcard',JSON.stringify(o)); }catch(e){} }
  function rr(x,X,Y,W,H,R){ x.beginPath(); x.moveTo(X+R,Y); x.arcTo(X+W,Y,X+W,Y+H,R); x.arcTo(X+W,Y+H,X,Y+H,R); x.arcTo(X,Y+H,X,Y,R); x.arcTo(X,Y,X+W,Y,R); x.closePath(); }
  function deco(x,T,W,H){
    x.save(); x.fillStyle=T.decoC; x.strokeStyle=T.decoC; var i;
    if(T.deco==='rays'){ for(i=0;i<40;i++){ var a=Math.PI+(i/39)*Math.PI, w=0.018; x.beginPath(); x.moveTo(W/2,H*1.18); x.lineTo(W/2+Math.cos(a-w)*3000,H*1.18+Math.sin(a-w)*3000); x.lineTo(W/2+Math.cos(a+w)*3000,H*1.18+Math.sin(a+w)*3000); x.closePath(); if(i%2===0) x.fill(); } }
    else if(T.deco==='dots'){ for(var yy=0;yy<H;yy+=26) for(var xx=(yy/26)%2?13:0;xx<W;xx+=26){ var r=Math.max(0.5,3.2*(1-yy/H)); x.beginPath(); x.arc(xx,yy,r,0,7); x.fill(); } }
    else if(T.deco==='petals'){ var seed=7; var R=function(){ seed=(seed*9301+49297)%233280; return seed/233280; }; for(i=0;i<26;i++){ x.save(); x.translate(R()*W,R()*H); x.rotate(R()*6.3); x.beginPath(); x.ellipse(0,0,10+R()*14,5+R()*7,0,0,7); x.fill(); x.restore(); } }
    else if(T.deco==='grid'){ x.lineWidth=2; var hz=H*0.72; for(i=0;i<=24;i++){ x.beginPath(); x.moveTo(W/2,hz); x.lineTo(-W+i*(3*W/24),H); x.stroke(); } for(i=0;i<12;i++){ var yv=hz+Math.pow(i/11,2)*(H-hz); x.beginPath(); x.moveTo(0,yv); x.lineTo(W,yv); x.stroke(); } }
    else if(T.deco==='waves'){ x.lineWidth=3; for(i=0;i<9;i++){ x.beginPath(); for(var px=0;px<=W;px+=20){ var py=H*0.55+i*48+Math.sin(px/90+i)*16; if(px===0) x.moveTo(px,py); else x.lineTo(px,py); } x.stroke(); } }
    else if(T.deco==='sun'){ x.beginPath(); x.arc(W*0.82,H*0.14,190,0,7); x.fill(); for(i=0;i<6;i++){ x.fillRect(W*0.82-200,H*0.14+40+i*26,400,10); } }
    else if(T.deco==='speed'){ x.lineWidth=2; for(i=0;i<90;i++){ var an=i/90*Math.PI*2, r1=Math.min(W,H)*0.42; x.beginPath(); x.moveTo(W/2+Math.cos(an)*r1,H/2+Math.sin(an)*r1); x.lineTo(W/2+Math.cos(an)*W*1.2,H/2+Math.sin(an)*W*1.2); x.stroke(); } }
    x.restore();
  }
  function cover(x,im,X,Y,W,H,T,R,label){
    x.save(); rr(x,X,Y,W,H,R||0); x.clip();
    if(im){ var sc=Math.max(W/im.width,H/im.height), dw=im.width*sc, dh=im.height*sc; x.drawImage(im,X+(W-dw)/2,Y+(H-dh)*0.15,dw,dh); }
    else { var g=x.createLinearGradient(X,Y,X+W,Y+H); g.addColorStop(0,T.acc); g.addColorStop(1,T.bg[1]); x.fillStyle=g; x.fillRect(X,Y,W,H); x.fillStyle=T.ink; x.font="700 "+Math.round(W*0.36)+"px 'Archivo Black', Poppins, sans-serif"; x.textAlign='center'; x.textBaseline='middle'; x.fillText(String(label||'?').charAt(0).toUpperCase(),X+W/2,Y+H/2); x.textAlign='left'; x.textBaseline='alphabetic'; }
    x.restore(); x.strokeStyle=T.ink; x.lineWidth=2; rr(x,X,Y,W,H,R||0); x.stroke();
  }
  async function makeImage(kind,opt){
    opt=opt||cardOpts(); var T=CARD_THEMES[opt.theme]||CARD_THEMES.noir, F=CARD_FMT[opt.fmt]||CARD_FMT.post;
    var items=topItems(kind), u=me();
    try{ await Promise.all([document.fonts.load("80px 'Archivo Black'"),document.fonts.load("700 30px Inter"),document.fonts.load("22px 'IBM Plex Mono'")]); }catch(e){}
    var W=F[0],H=F[1],c=document.createElement('canvas'); c.width=W; c.height=H; var x=c.getContext('2d');
    var g=x.createLinearGradient(0,0,W*0.4,H); g.addColorStop(0,T.bg[0]); g.addColorStop(1,T.bg[1]); x.fillStyle=g; x.fillRect(0,0,W,H);
    deco(x,T,W,H);
    var ls=function(v){ if('letterSpacing' in x) x.letterSpacing=v; };
    var top=opt.fmt==='story'?150:64;
    // en-tête
    x.fillStyle=T.ink; x.fillRect(72,top,40,40);
    x.font="44px 'Archivo Black', Poppins, sans-serif"; x.textBaseline='alphabetic'; x.fillText('ANIMEDEX',130,top+38);
    x.font="26px 'IBM Plex Mono', monospace"; ls('5px');
    var tag='TOP 10 · '+KLAB[kind]; var tw=x.measureText(tag).width;
    x.strokeStyle=T.ink; x.lineWidth=3; x.strokeRect(72,top+76,tw+40,52); x.fillText(tag,92,top+112); ls('0px');
    var title=String(opt.title||'MON TOP 10').toUpperCase().slice(0,24), fs=104;
    x.font=fs+"px 'Archivo Black', Poppins, sans-serif"; while(x.measureText(title).width>W-144 && fs>54){ fs-=4; x.font=fs+"px 'Archivo Black', Poppins, sans-serif"; }
    x.fillStyle=T.ink; x.fillText(title,72,top+176+fs*0.86);
    var y0=top+176+fs*0.86+26;
    if(opt.pseudo && u){ x.font="500 28px 'IBM Plex Mono', monospace"; x.fillStyle=T.soft; ls('4px'); x.fillText(('PAR '+u.name).toUpperCase().slice(0,34),72,y0+30); ls('0px'); y0+=58; }
    x.fillStyle=T.acc; x.fillRect(72,y0,120,6); y0+=34;
    var foot=opt.fmt==='story'?170:96, avail=H-foot-y0;
    var imgs=opt.covers||opt.lay!=='liste' ? await Promise.all(items.map(function(it){return loadImg(it.image);})) : items.map(function(){return null;});
    var n=items.length;
    if(!n){ x.fillStyle=T.soft; x.font="30px Inter, sans-serif"; x.fillText('Aucun élément dans ce top pour le moment.',72,y0+60); }
    else if(opt.lay==='grille'){
      var cols=5, rows=Math.ceil(n/cols), gap=18, cw=(W-144-gap*(cols-1))/cols, ch=Math.min(cw*1.42,(avail-rows*70-(rows-1)*gap)/rows); cw=Math.min(cw,ch/1.42);
      var gx=(W-(cw*cols+gap*(cols-1)))/2;
      items.forEach(function(it,i){ var cx=gx+(i%cols)*(cw+gap), cy=y0+Math.floor(i/cols)*(ch+70+gap);
        cover(x,imgs[i],cx,cy,cw,ch,T,10,it.title);
        x.fillStyle=T.acc; x.fillRect(cx-6,cy-6,52,52); x.fillStyle=T.bg[0]==='#ffffff'||T.acc==='#0a0a0a'?'#ffffff':'#0a0a0a'; x.font="30px 'Archivo Black', sans-serif"; x.textAlign='center'; x.fillText(String(i+1),cx+20,cy+32); x.textAlign='left';
        x.fillStyle=T.ink; x.font="700 22px Inter, Poppins, sans-serif"; x.fillText(fit(x,it.title,cw),cx,cy+ch+30);
        x.fillStyle=T.soft; x.font="16px 'IBM Plex Mono', monospace"; x.fillText(fit(x,String(it.sub||'').toUpperCase(),cw),cx,cy+ch+54);
      });
    }
    else if(opt.lay==='podium'){
      var pw=(W-144-2*24)/3, ph=Math.min(pw*1.42, avail*0.5), order=[1,0,2], px0=72;
      order.forEach(function(idx,col){ if(idx>=n) return; var it=items[idx], cx=px0+col*(pw+24), lift=idx===0?0:Math.round(ph*0.12), cy=y0+lift, hh=ph-lift;
        cover(x,imgs[idx],cx,cy,pw,hh,T,14,it.title);
        x.fillStyle=T.acc; x.beginPath(); x.arc(cx+pw/2,cy+hh,36,0,7); x.fill();
        x.fillStyle=T.bg[0]==='#ffffff'||T.acc==='#0a0a0a'?'#ffffff':'#0a0a0a'; x.font="38px 'Archivo Black', sans-serif"; x.textAlign='center'; x.fillText(String(idx+1),cx+pw/2,cy+hh+14);
        x.fillStyle=T.ink; x.font="700 26px Inter, Poppins, sans-serif"; x.fillText(fit(x,it.title,pw),cx+pw/2,cy+hh+78); x.textAlign='left'; });
      var ly=y0+ph+110, rest=items.slice(3), rh2=Math.min(64,(H-foot-ly)/Math.max(1,rest.length));
      rest.forEach(function(it,j){ var yy=ly+j*rh2; x.fillStyle=T.line; x.fillRect(72,yy+rh2-2,W-144,2);
        x.fillStyle=T.ink; x.font=Math.round(rh2*0.55)+"px 'Archivo Black', sans-serif"; x.textAlign='right'; x.fillText(String(j+4),130,yy+rh2*0.68); x.textAlign='left';
        x.font="700 "+Math.round(rh2*0.45)+"px Inter, Poppins, sans-serif"; x.fillText(fit(x,it.title,W-72-160-260),160,yy+rh2*0.66);
        x.fillStyle=T.soft; x.font=Math.round(rh2*0.3)+"px 'IBM Plex Mono', monospace"; x.textAlign='right'; x.fillText(fit(x,String(it.sub||'').toUpperCase(),240),W-72,yy+rh2*0.64); x.textAlign='left'; });
    }
    else {
      var rh=Math.min(opt.fmt==='story'?120:96, avail/Math.max(n,1)), th=rh-16, tw2=Math.round(th*0.76);
      items.forEach(function(it,i){
        var y=y0+i*rh;
        x.fillStyle=T.line; x.fillRect(72,y+rh-2,W-144,2);
        x.fillStyle=i<3?T.acc:T.ink; x.font=Math.round(rh*0.52)+"px 'Archivo Black', Poppins, sans-serif"; x.textAlign='right'; x.fillText(String(i+1),136,y+rh*0.66); x.textAlign='left';
        var tx=160;
        if(opt.covers){ cover(x,imgs[i],tx,y+8,tw2,th,T,4,it.title); tx+=tw2+22; }
        var mw=W-72-tx;
        x.fillStyle=T.ink; x.font="700 "+Math.round(rh*0.36)+"px Inter, Poppins, sans-serif"; x.fillText(fit(x,it.title,mw),tx,y+rh*0.47);
        x.fillStyle=T.soft; x.font=Math.round(rh*0.22)+"px 'IBM Plex Mono', monospace"; x.fillText(fit(x,String(it.sub||'').toUpperCase(),mw),tx,y+rh*0.78);
      });
    }
    x.fillStyle=T.ink; x.font="24px 'IBM Plex Mono', monospace"; ls('3px');
    x.fillText('FAIS LE TIEN → ANIMEDEXFR.FR',72,H-(opt.fmt==='story'?110:44)); ls('0px');
    var blob=await new Promise(function(r){ c.toBlob(r,'image/jpeg',0.92); });
    return {blob:blob,items:items};
  }
  function captionFor(kind,items){
    return 'Mon Top 10 '+KLAB[kind].toLowerCase()+' sur ANIMEDEX\n'+items.map(function(it,i){return (i+1)+'. '+it.title+(it.sub&&(kind==='op'||kind==='ed'||kind==='ost'||kind==='character')?' ('+it.sub+')':'');}).join('\n')+'\n\nFais le tien : '+SITE+'\n#anime #manga #top10';
  }
  var shareUrl=null;
  function ensureShareDom(){
    if($('mx-share-overlay')) return;
    var st=document.createElement('style'); st.textContent='#mx-share-box{max-width:560px}.tcd-opts{display:grid;gap:10px;margin:2px 0 12px}.tcd-l{font-family:var(--mono);font-size:10.5px;letter-spacing:1.2px;text-transform:uppercase;color:var(--ink-soft);margin-bottom:5px}.tcd-sw{display:flex;gap:8px;flex-wrap:wrap}.tcd-sw button{width:34px;height:34px;border-radius:50%;border:2px solid var(--line);cursor:pointer;padding:0}.tcd-sw button.on{border-color:var(--ink);box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--ink)}.tcd-seg{display:flex;border:1.5px solid var(--ink)}.tcd-seg button{flex:1;border:0;border-right:1.5px solid var(--ink);background:var(--bg);color:var(--ink);font-family:var(--mono);font-size:11px;letter-spacing:.5px;padding:9px 4px;cursor:pointer}.tcd-seg button:last-child{border-right:0}.tcd-seg button.on{background:var(--ink);color:var(--bg)}.tcd-t{width:100%;box-sizing:border-box;border:1.5px solid var(--ink);background:var(--bg);color:var(--ink);padding:9px 10px;font:600 14px Inter,sans-serif}.tcd-ck{display:flex;gap:16px;flex-wrap:wrap;font-size:13px}.tcd-ck label{display:flex;gap:6px;align-items:center;cursor:pointer}.tcd-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:460px){.tcd-2{grid-template-columns:1fr}}#mx-share-img{max-height:56vh;object-fit:contain}#mx-share-box .tcd-busy{opacity:.45;transition:opacity .2s}';
    document.head.appendChild(st);
    var o=document.createElement('div'); o.id='mx-share-overlay';
    o.innerHTML='<div id="mx-share-box"><button class="x" id="mx-share-x" aria-label="Fermer">✕</button><img id="mx-share-img" alt="Aperçu de ton top 10"><div class="tcd-opts" id="tcd-opts"></div><div class="row"><button class="pri" id="mx-share-go">Partager</button><button id="mx-share-dl">Télécharger</button><button id="mx-share-cp">Copier le texte</button></div><p>TikTok et Instagram : télécharge l\'image, puis ajoute-la dans une publication « photos » (format Story pour les stories). Le bouton Partager ouvre directement le menu de ton téléphone.</p></div>';
    document.body.appendChild(o);
    o.addEventListener('click',function(e){ if(e.target===o) closeShare(); });
    $('mx-share-x').addEventListener('click',closeShare);
  }
  function closeShare(){ var o=$('mx-share-overlay'); if(o) o.classList.remove('show'); if(shareUrl){ URL.revokeObjectURL(shareUrl); shareUrl=null; } }
  window.mxOpenShare=function(k){ return openShare(k); };
  function optsHTML(o){
    return '<div><div class="tcd-l">Thème</div><div class="tcd-sw">'+Object.keys(CARD_THEMES).map(function(k){ var T=CARD_THEMES[k]; return '<button type="button" data-th="'+k+'" title="'+T.n+'" aria-label="Thème '+T.n+'" class="'+(o.theme===k?'on':'')+'" style="background:linear-gradient(135deg,'+T.bg[0]+' 0 50%,'+T.acc+' 50% 100%)"></button>'; }).join('')+'</div></div>'+
      '<div class="tcd-2"><div><div class="tcd-l">Format</div><div class="tcd-seg">'+Object.keys(CARD_FMT).map(function(k){ return '<button type="button" data-fmt="'+k+'" class="'+(o.fmt===k?'on':'')+'">'+CARD_FMT[k][2]+'</button>'; }).join('')+'</div></div>'+
      '<div><div class="tcd-l">Disposition</div><div class="tcd-seg">'+Object.keys(CARD_LAY).map(function(k){ return '<button type="button" data-lay="'+k+'" class="'+(o.lay===k?'on':'')+'">'+CARD_LAY[k]+'</button>'; }).join('')+'</div></div></div>'+
      '<div><div class="tcd-l">Titre</div><input class="tcd-t" id="tcd-title" maxlength="24" value="'+esc(o.title)+'" aria-label="Titre de la carte"></div>'+
      '<div class="tcd-ck"><label><input type="checkbox" id="tcd-cov"'+(o.covers?' checked':'')+'> Jaquettes</label><label><input type="checkbox" id="tcd-ps"'+(o.pseudo?' checked':'')+'> Mon pseudo</label><button type="button" class="tcd-rs" id="tcd-reset" style="margin-left:auto;border:0;background:none;color:var(--ink-soft);text-decoration:underline;cursor:pointer;font-size:12px">Réinitialiser</button></div>';
  }
  async function openShare(kind){
    if(!me()){ openAuthModal(); return; }
    ensureShareDom(); window.__mxShareKind=kind;
    var items=topItems(kind);
    if(!items.length){ try{ showToast('Ton top est vide','Clique sur « Modifier mon Top 10 » pour le remplir.'); }catch(e){} return; }
    var o=$('mx-share-overlay'); o.classList.add('show'); $('mx-share-img').removeAttribute('src');
    var opt=cardOpts(), box=$('tcd-opts'), seq=0, cur=null, fname='mon-top-'+kind+'-animedex.jpg';
    box.innerHTML=optsHTML(opt);
    async function render(){
      var my=++seq; $('mx-share-img').classList.add('tcd-busy');
      var r=await makeImage(kind,opt); if(my!==seq) return;
      if(shareUrl) URL.revokeObjectURL(shareUrl); shareUrl=URL.createObjectURL(r.blob); $('mx-share-img').src=shareUrl; $('mx-share-img').classList.remove('tcd-busy'); cur=r;
    }
    var tmr; function later(){ clearTimeout(tmr); tmr=setTimeout(render,250); }
    box.onclick=function(e){ var b=e.target.closest('button'); if(!b) return;
      if(b.dataset.th) opt.theme=b.dataset.th; else if(b.dataset.fmt) opt.fmt=b.dataset.fmt; else if(b.dataset.lay) opt.lay=b.dataset.lay; else if(b.id==='tcd-reset'){ opt={theme:'noir',fmt:'post',lay:'liste',title:'MON TOP 10',covers:true,pseudo:true}; box.innerHTML=optsHTML(opt); } else return;
      [].forEach.call(box.querySelectorAll('[data-th],[data-fmt],[data-lay]'),function(x){ x.classList.toggle('on', x.dataset.th===opt.theme||x.dataset.fmt===opt.fmt||x.dataset.lay===opt.lay); });
      saveCardOpts(opt); render(); };
    box.oninput=function(e){ if(e.target.id==='tcd-title'){ opt.title=e.target.value; saveCardOpts(opt); later(); } };
    box.onchange=function(e){ if(e.target.id==='tcd-cov'){ opt.covers=e.target.checked; } else if(e.target.id==='tcd-ps'){ opt.pseudo=e.target.checked; } else return; saveCardOpts(opt); render(); };
    await render();
    $('mx-share-go').onclick=async function(){
      if(!cur) return; var cap=captionFor(kind,cur.items), file=null; try{ file=new File([cur.blob],fname,{type:'image/jpeg'}); }catch(e){}
      try{
        if(file && navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file],text:cap,title:'Mon top ANIMEDEX'}); return; }
        if(navigator.share){ await navigator.share({text:cap,url:SITE,title:'Mon top ANIMEDEX'}); return; }
      }catch(e){ if(e&&e.name==='AbortError') return; }
      $('mx-share-dl').click();
    };
    $('mx-share-dl').onclick=function(){ if(!shareUrl) return; var a=document.createElement('a'); a.href=shareUrl; a.download=fname; document.body.appendChild(a); a.click(); a.remove(); };
    $('mx-share-cp').onclick=function(){ if(!cur) return; var cap=captionFor(kind,cur.items); var b=$('mx-share-cp'); var done=function(){ b.textContent='Copié ✓'; setTimeout(function(){ b.textContent='Copier le texte'; },1800); };
      if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(cap).then(done,done); else done(); };
  }

  /* ================= COMMUNAUTÉ : vue, onglets ================= */
  var main=document.querySelector('main'); if(!main) return;
  var sec=document.createElement('section'); sec.className='view'; sec.id='view-community';
  sec.innerHTML='<button class="back-btn" id="cm-back">← Retour</button>'+
   '<div class="hero"><span class="tag">Communauté</span><h2>Discute avec les fans</h2><p>Un chat commun pour parler anime, manga et musique, et le classement des tops de tous les membres.</p></div>'+
   '<div class="cm-tabs chips-row" id="cm-tabs"><button class="chip active" data-t="chat">Chat</button><button class="chip" data-t="rank">Classements</button><button class="chip" data-t="friends">Amis</button></div>'+
   '<div id="cm-chat"><div class="cm-rooms chips-row" id="cm-rooms"></div><div class="cm-box"><div class="cm-msgs" id="cm-msgs"></div><div id="cm-foot"></div></div>'+
   '<p class="cm-note">Reste respectueux : les insultes sont masquées et tu peux signaler un message. Il faut un compte pour écrire.</p><div id="cm-admin" class="cm-admin" style="display:none"><h4>Modération — signalements</h4><div id="cm-reports"></div></div></div>'+
   '<div id="cm-friends" style="display:none"></div><div id="cm-rank" style="display:none"><div class="chips-row" id="cm-kinds" style="margin-bottom:12px"></div><div id="cm-rank-list"></div><p class="cm-note">10 points pour la 1re place d\'un top, 1 point pour la 10e, additionnés sur tous les membres.</p></div>';
  main.appendChild(sec);
  $('cm-back').addEventListener('click',function(){ switchView('anime'); });

  /* navigation : desktop + mobile (panneau) + barre d'onglets */
  (function(){
    var nav=$('main-nav'); if(nav){ var b=document.createElement('button'); b.className='nav-btn'; b.dataset.view='community'; b.textContent='Communauté'; b.addEventListener('click',function(){ switchView('community'); }); nav.appendChild(b); }
    var mp=$('mobile-nav-panel'); if(mp){ var m=document.createElement('button'); m.className='mobile-nav-btn'; m.dataset.view='community'; m.textContent='Communauté'; m.addEventListener('click',function(){ switchView('community'); mp.classList.remove('show'); }); mp.appendChild(m); }
    var tb=$('mx-tabbar'); if(tb){ var t=document.createElement('button'); t.type='button'; t.dataset.t='community'; t.innerHTML='<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z"/></svg>Social'; var pr=tb.querySelector('[data-t="profile"]'); tb.insertBefore(t,pr); }
  })();

  var tab='chat', room='general', kind='anime', unsubChat=null, unsubRep=null, unsubBl=null, msgs=[], blocked={}, lastSend=0, active=false;

  function renderTabs(){
    $('cm-tabs').querySelectorAll('.chip').forEach(function(c){ c.classList.toggle('active',c.dataset.t===tab); });
    $('cm-chat').style.display=tab==='chat'?'':'none'; $('cm-rank').style.display=tab==='rank'?'':'none'; $('cm-friends').style.display=tab==='friends'?'':'none';
  }
  $('cm-tabs').addEventListener('click',function(e){ var c=e.target.closest('.chip'); if(!c) return; tab=c.dataset.t; if(tab!=='friends'&&window.mxFriendsClose) window.mxFriendsClose(); renderTabs(); if(tab==='rank'){ stopChat(); renderRank(); } else if(tab==='friends'){ stopChat(); if(window.mxFriendsOpen) window.mxFriendsOpen(); } else startChat(); });

  /* ---- filtre de gros mots ---- */
  var BAD={connard:1,connasse:1,salope:1,pute:1,encule:1,enculer:1,enculee:1,fdp:1,ntm:1,batard:1,negro:1,nigger:1,nigga:1,pedale:1,tarlouze:1,fils2pute:1};
  function clean(txt){
    return String(txt).split(/(\s+)/).map(function(w){
      var n=w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/0/g,'o').replace(/1/g,'i').replace(/3/g,'e').replace(/4/g,'a').replace(/@/g,'a').replace(/\$/g,'s').replace(/[^a-z]/g,'');
      return (n && BAD[n]) ? w.charAt(0)+new Array(Math.max(1,w.length)).join('*') : w;
    }).join('');
  }

  /* ---- chat ---- */
  function renderRooms(){
    $('cm-rooms').innerHTML=ROOMS.map(function(r){ return '<button class="chip'+(r[0]===room?' active':'')+'" data-r="'+r[0]+'">'+r[1]+'</button>'; }).join('');
  }
  $('cm-rooms').addEventListener('click',function(e){ var c=e.target.closest('.chip'); if(!c||c.dataset.r===room) return; room=c.dataset.r; renderRooms(); startChat(); });
  function renderFoot(){
    var f=$('cm-foot'), u=me();
    if(!u){ f.innerHTML='<div class="cm-login">Connecte-toi pour écrire dans le chat. <button class="back-btn" id="cm-login" type="button" style="margin-left:8px">Se connecter</button></div>'; $('cm-login').onclick=function(){ openAuthModal(); }; return; }
    if(blocked[uidOf(u)]){ f.innerHTML='<div class="cm-login">Tu ne peux plus écrire dans le chat.</div>'; return; }
    if(f.querySelector('form')) return;
    f.innerHTML='<form class="cm-form" id="cm-form" autocomplete="off"><button type="button" class="cm-emo" id="cm-emo" aria-label="Emojis">🙂</button><input id="cm-input" maxlength="500" placeholder="Écris un message…" aria-label="Message"><button type="submit" aria-label="Envoyer">➤</button></form><div class="cm-emopop" id="cm-emopop" hidden></div>';
    $('cm-form').addEventListener('submit',function(e){ e.preventDefault(); send(); });
    (function(){ var pop=$('cm-emopop'), EM=['😀','😂','🥹','😍','😎','🤔','😭','😡','🔥','❤️','👍','👏','🙏','🎉','💀','✨','⚔️','🍥','🎌','🎵','👀','😴','🤯','🥳'];
      pop.innerHTML=EM.map(function(x){ return '<button type="button">'+x+'</button>'; }).join('');
      $('cm-emo').onclick=function(){ pop.hidden=!pop.hidden; };
      pop.onclick=function(e){ var b=e.target.closest('button'); if(!b) return; var i=$('cm-input'), p=i.selectionStart==null?i.value.length:i.selectionStart; i.value=i.value.slice(0,p)+b.textContent+i.value.slice(p); i.focus(); i.setSelectionRange(p+b.textContent.length,p+b.textContent.length); }; })();
  }
  function timeStr(ts){ try{ var d=new Date(ts), n=new Date(); var h=d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}); return d.toDateString()===n.toDateString()?h:d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit'})+' '+h; }catch(e){ return ''; } }
  function renderMsgs(){
    var box=$('cm-msgs'), u=me(), mine=u?uidOf(u):null, adm=isAdmin(), admins=adminUid();
    var near=box.scrollHeight-box.scrollTop-box.clientHeight<80 || !box.children.length;
    var list=msgs.filter(function(m){ return !blocked[m.uid]; });
    if(!list.length){ box.innerHTML='<div class="cm-empty">Aucun message ici pour le moment. Lance la discussion !</div>'; return; }
    box.innerHTML=window.mxBubbles(list.map(function(m){
      var own=m.uid===mine, ad=m.a===1||admins.indexOf(m.uid)>-1;
      var acts=''; if(u){ if(own||adm) acts+='<button data-a="del" data-id="'+esc(m.id)+'">Supprimer</button>'; if(!own) acts+='<button data-a="rep" data-id="'+esc(m.id)+'">Signaler</button>'; if(adm&&!own) acts+='<button data-a="blk" data-id="'+esc(m.id)+'">Bloquer</button>'; }
      return {id:m.id,uid:m.uid,name:m.name||'Anonyme',ts:m.ts,own:own,admin:ad,acts:acts,body:esc(clean(m.text||''))};
    }),{showName:true});
    if(near) box.scrollTop=box.scrollHeight;
  }
  $('cm-msgs').addEventListener('click',function(e){
    if(!e.target.closest('button')){ var rw=e.target.closest('.mb-row'); if(rw){ var was=rw.classList.contains('show'); $('cm-msgs').querySelectorAll('.mb-row.show').forEach(function(x){ x.classList.remove('show'); }); if(!was) rw.classList.add('show'); } return; }
    var b=e.target.closest('button[data-a]'); if(!b) return; var id=b.dataset.id, a=b.dataset.a, m=msgs.filter(function(x){return x.id===id;})[0]; if(!m) return;
    if(a==='del'){ if(b.dataset.sure!=='1'){ b.dataset.sure='1'; b.textContent='Confirmer ?'; setTimeout(function(){ if(b.isConnected){ b.dataset.sure='0'; b.textContent='Supprimer'; } },3000); return; } window.fbChatDelete(room,id); }
    if(a==='rep'){ b.disabled=true; b.textContent='Signalé ✓'; window.fbChatReport({room:room,msgId:id,text:String(m.text||'').slice(0,500),author:m.name||'',authorUid:m.uid||'',by:me()?me().name:'',ts:Date.now()}); }
    if(a==='blk'){ if(b.dataset.sure!=='1'){ b.dataset.sure='1'; b.textContent='Confirmer ?'; setTimeout(function(){ if(b.isConnected){ b.dataset.sure='0'; b.textContent='Bloquer'; } },3000); return; } blockUid(m.uid); }
  });
  function blockUid(uid){ var l=Object.keys(blocked); if(l.indexOf(uid)<0) l.push(uid); window.fbSetRoom('blocked',{uids:l},'chat_meta'); }
  function send(){
    var u=me(); if(!u){ openAuthModal(); return; }
    var inp=$('cm-input'), t=inp.value.replace(/\s+/g,' ').trim(); if(!t) return;
    if(blocked[uidOf(u)]) return;
    if(Date.now()-lastSend<2000) return; lastSend=Date.now();
    inp.value='';
    window.fbChatSend(room,Object.assign({uid:uidOf(u),name:String(u.name||'Anonyme').slice(0,30),text:clean(t).slice(0,500),ts:Date.now()},isAdmin()?{a:1}:{})).catch(function(){ inp.value=t; showErr('Message non envoyé (connexion ou règles Firebase).'); });
  }
  function showErr(t){ $('cm-msgs').insertAdjacentHTML('beforeend','<div class="cm-empty">'+esc(t)+'</div>'); }
  function stopChat(){ if(unsubChat){ unsubChat(); unsubChat=null; } if(unsubRep){ unsubRep(); unsubRep=null; } if(unsubBl){ unsubBl(); unsubBl=null; } }
  function startChat(){
    stopChat(); renderRooms(); renderFoot(); msgs=[]; $('cm-msgs').innerHTML='<div class="cm-empty">Chargement…</div>';
    whenFB(function(){
      if(!active||tab!=='chat') return;
      unsubBl=window.fbListenRoom('blocked',function(d){ blocked={}; ((d&&d.uids)||[]).forEach(function(x){ blocked[x]=1; }); renderFoot(); renderMsgs(); },'chat_meta');
      unsubChat=window.fbChatListen(room,function(list){ msgs=list; renderMsgs(); },function(){ $('cm-msgs').innerHTML='<div class="cm-empty">Chat indisponible pour le moment (règles Firebase à activer, voir le guide).</div>'; });
      var adm=isAdmin(); $('cm-admin').style.display=adm?'':'none';
      if(adm) unsubRep=window.fbChatListenReports(renderReports);
    });
  }
  function renderReports(list){
    var box=$('cm-reports'); if(!list.length){ box.innerHTML='<div class="cm-empty" style="padding:10px">Aucun signalement.</div>'; return; }
    box.innerHTML=list.map(function(r){ return '<div class="cm-rep" data-id="'+esc(r.id)+'"><small>Salon '+esc(r.room)+' · auteur '+esc(r.author)+' · signalé par '+esc(r.by)+'</small>'+esc(r.text)+'<br><button data-a="rdel">Supprimer le message</button><button data-a="rblk">Bloquer l\'auteur</button><button data-a="rign">Ignorer</button></div>'; }).join('');
    box.querySelectorAll('.cm-rep').forEach(function(el){ var r=list.filter(function(x){return x.id===el.dataset.id;})[0];
      el.querySelector('[data-a="rdel"]').onclick=function(){ window.fbChatDelete(r.room,r.msgId); window.fbChatDeleteReport(r.id); };
      el.querySelector('[data-a="rblk"]').onclick=function(){ blockUid(r.authorUid); window.fbChatDeleteReport(r.id); };
      el.querySelector('[data-a="rign"]').onclick=function(){ window.fbChatDeleteReport(r.id); };
    });
  }

  /* ---- classements ---- */
  var FIELD={anime:'topAnime',manga:'topManga',character:'topCharacters',op:'topOp',ed:'topEd',ost:'topOst'};
  function renderRank(){
    $('cm-kinds').innerHTML=KINDS.map(function(k){ return '<button class="chip'+(k[0]===kind?' active':'')+'" data-k="'+k[0]+'">'+k[1]+'</button>'; }).join('');
    var pts={},cnt={}, PT=window.mxPublicTops||{}; Object.keys(PT).forEach(function(em){ var a=PT[em]; ((a&&a[FIELD[kind]])||[]).slice(0,10).forEach(function(k,i){ pts[k]=(pts[k]||0)+10-i; cnt[k]=(cnt[k]||0)+1; }); });
    var rows=Object.keys(pts).sort(function(a,b){ return pts[b]-pts[a]||cnt[b]-cnt[a]; }).map(function(k){ var r=resolveTopKey(k); return r?{r:r,p:pts[k],c:cnt[k]}:null; }).filter(Boolean).slice(0,20);
    $('cm-rank-list').innerHTML=rows.length?rows.map(function(x,i){ return '<div class="cm-rank-row" data-i="'+i+'"><div class="cm-rank-n">'+(i+1)+'</div><div class="cm-rank-img" style="'+(x.r.image?'background-image:url(\''+esc(x.r.image)+'\')':'')+'"></div><div><div class="cm-rank-t">'+esc(x.r.title)+'</div><div class="cm-rank-s">'+esc(x.r.sub||'')+'</div></div><div class="cm-rank-p"><b>'+x.p+' pts</b>'+x.c+' vote'+(x.c>1?'s':'')+'</div></div>'; }).join(''):'<div class="cm-empty">Personne n\'a encore fait son top ici. Va dans ton profil, « Modifier mon Top 10 », et sois le premier !</div>';
    $('cm-rank-list').querySelectorAll('.cm-rank-row').forEach(function(el){ el.onclick=function(){ rows[+el.dataset.i].r.onClick(); }; });
  }
  $('cm-kinds').addEventListener('click',function(e){ var c=e.target.closest('.chip'); if(!c) return; kind=c.dataset.k; renderRank(); });

  /* activation de la vue */
  new MutationObserver(function(){
    var on=sec.classList.contains('active');
    if(on&&!active){ active=true; renderTabs(); if(tab==='rank') renderRank(); else if(tab==='friends'){ if(window.mxFriendsOpen) window.mxFriendsOpen(); } else startChat(); }
    if(!on&&active){ active=false; stopChat(); if(window.mxFriendsClose) window.mxFriendsClose(); }
  }).observe(sec,{attributes:true,attributeFilter:['class']});
  /* connexion / déconnexion pendant que la vue est ouverte */
  var lastU=null; setInterval(function(){ var u=me()&&me().email||null; if(u!==lastU){ lastU=u; if(active&&tab==='chat'){ var f=$('cm-foot'); if(f) f.innerHTML=''; renderFoot(); renderMsgs(); if(isAdmin()&&!unsubRep) startChat(); } } },1200);
})();

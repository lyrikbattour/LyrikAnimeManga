
(function(){
  'use strict';
  const $ = s => document.querySelector(s);
  const nz = s => String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const esc = t => String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const ALL = () => [...ANIME.map(x=>[x,'anime']), ...MANGA.map(x=>[x,'manga'])];

  // ---------- navigation par lien direct (#anime/id, #manga/id, #music/id) ----------
  const EN = window.MX_LANG==='en', PX = EN ? '/en' : '', HOME = PX || '/';
  const _od = openDetail, _sv = switchView;
  // Historique : chaque écran a son entrée, donc « retour » revient à l'écran précédent (et à la même hauteur) au lieu de quitter le site.
  // état : v = écran, i = profondeur, y = hauteur de page, o = une fenêtre (recherche, défi) est ouverte par-dessus
  let touched = false, moving = false;
  ['pointerdown','keydown'].forEach(n=> document.addEventListener(n, ()=>{ touched = true; }, {capture:true, once:true}));
  const hs = () => history.state || {};
  const urlOf = v => v==='quiz' ? PX+'/quiz' : /^(manga|blindtest|imposter|auction|community)$/.test(v) ? HOME+'?vue='+v : HOME;
  const viewNow = () => { const v = document.querySelector('main .view.active'); return v ? v.id.slice(5) : 'anime'; };
  function enter(st, url){ try{
    const h = hs();
    if(!touched || h.o) history.replaceState({...st, i:h.i||0}, '', url);
    else { history.replaceState({v:viewNow(), ...h, y:Math.round(scrollY)}, ''); history.pushState({...st, i:(h.i||0)+1}, '', url); }
  }catch(e){} }
  function setHash(h){ if(location.hash !== '#'+h) enter({v:'#'}, '#'+h); }
  openDetail = function(id,type){ setHash(type+'/'+id); _od.apply(this,arguments); syncDetailUI(); };
  switchView = function(v){ if(!moving && (v!==viewNow() || location.hash)) enter({v}, urlOf(v)); _sv.apply(this,arguments); };
  function overlay(){ try{ if(!hs().o){ if(!touched) return; history.replaceState({v:viewNow(), ...hs(), y:Math.round(scrollY)}, ''); history.pushState({v:viewNow(), i:(hs().i||0)+1, o:1}, ''); } }catch(e){} }
  function overlayOff(){ if(hs().o) history.back(); }
  const _om = window.openMusic;
  function openMusicFor(id){
    _od(id,'anime');
    setTimeout(()=>{ const b = document.getElementById('open-music-page'); if(b) b.click(); setHash('music/'+id); }, 60);
  }
  function route(){
    const m = location.hash.replace(/^#\/?/,'').split('/');
    if(m.length<2 || !m[1]){ if(!location.hash) return; return; }
    const kind = m[0], id = decodeURIComponent(m[1]);
    if(kind==='anime' && ANIME.some(x=>x.id===id)) { _od(id,'anime'); syncDetailUI(); }
    else if(kind==='manga' && MANGA.some(x=>x.id===id)) { _od(id,'manga'); syncDetailUI(); }
    else if(kind==='music' && ANIME.some(x=>x.id===id)) openMusicFor(id);
  }
  function atHeight(y){ if(y==null) return; let n = 0; const go = ()=>{ window.scrollTo({top:y, behavior:'instant'}); if(Math.abs(scrollY-y)>4 && n++<6) setTimeout(go,90); }; setTimeout(go,130); }
  window.addEventListener('popstate', ()=>{
    const s = hs();
    if(!s.o){ hideSearch(); hideDaily(); }
    if(/^#(anime|manga|music)\//.test(location.hash)){ route(); atHeight(s.y); return; }
    if(location.hash) return;
    const v = s.v && s.v!=='#' ? s.v : (typeof lastMainView!=='undefined' && lastMainView ? lastMainView : 'anime');
    if(v===viewNow() || !document.getElementById('view-'+v)) return;
    moving = true; try{ switchView(v); }finally{ moving = false; }
    atHeight(s.y);
  });
  // « ← Retour » d'une fiche : même effet que le retour du navigateur, on retrouve sa place dans la liste
  document.addEventListener('click', e=>{ if(e.target.closest && e.target.closest('#back-to-list') && hs().i>0 && location.hash){ e.stopImmediatePropagation(); e.preventDefault(); history.back(); } }, true);
  window.addEventListener('load', ()=> setTimeout(route, 700));

  // ---------- listes : à voir / en cours / terminé / abandonné ----------
  const SK = 'mx_status_v1'; let ST = {};
  try{ ST = JSON.parse(localStorage.getItem(SK)||'{}') || {}; }catch(e){}
  const LAB = {want:'À voir', doing:'En cours', done:'Terminé', drop:'Abandonné'};
  const flt = {anime:'', manga:''};
  window.mxStatusOf = k => ST[k] || '';
  window.mxStatusLabel = v => LAB[v] || '';
  window.mxStatusOk = (type,id) => !flt[type] || ST[type+':'+id] === flt[type];
  function setSt(key,v,quiet){ if(v) ST[key]=v; else delete ST[key]; try{ localStorage.setItem(SK, JSON.stringify(ST)); }catch(e){} if(!quiet && window.mxListChanged) window.mxListChanged(key,v); }
  window.mxSetStatus = (k,v,q) => { setSt(k,v,q); const s=$('#mx-status'); if(s && currentDetailKey===k) s.value=v||''; };
  window.mxStatusAll = () => ST;
  window.mxStatusReplace = o => { ST = Object.assign({}, o||{}); try{ localStorage.setItem(SK, JSON.stringify(ST)); }catch(e){} };
  const opts = '<option value="">Statut : aucun</option>' + Object.entries(LAB).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
  function buildDetailUI(){
    if($('#mx-actions')) return;
    const fav = $('#detail-fav-btn'); if(!fav) return;
    const wrap = document.createElement('div'); wrap.className = 'mx-actions'; wrap.id = 'mx-actions';
    wrap.innerHTML = `<select class="mx-status" id="mx-status" aria-label="Statut">${opts}</select><button type="button" class="mx-sharebtn" id="mx-share">🔗 Copier le lien</button>`;
    const meta = $('#detail-meta'); (meta||fav).insertAdjacentElement('afterend', wrap);
    $('#mx-status').addEventListener('change', e=>{ setSt(currentDetailKey, e.target.value); if(typeof refreshAnime==='function') refreshAnime(); if(typeof refreshManga==='function') refreshManga(); });
    $('#mx-share').addEventListener('click', async ()=>{
      const [t,id] = String(currentDetailKey).split(':');
      const url = location.origin + '/' + t + '/' + encodeURIComponent(id);
      try{ if(navigator.share){ await navigator.share({title:$('#detail-title').textContent, url}); return; } }catch(e){ if(e&&e.name==='AbortError') return; }
      try{ await navigator.clipboard.writeText(url); $('#mx-share').textContent='✓ Lien copié'; }catch(e){ window.prompt('Copie ce lien :', url); }
      setTimeout(()=>{ const b=$('#mx-share'); if(b) b.textContent='🔗 Copier le lien'; }, 1800);
    });
  }
  function syncDetailUI(){ buildDetailUI(); const s = $('#mx-status'); if(s) s.value = ST[currentDetailKey] || ''; if(window.mxDetailHook) window.mxDetailHook(currentDetailKey); }
  ['anime','manga'].forEach(t=>{
    const row = document.querySelector('#view-'+t+' .search-row'); if(!row) return;
    const sel = document.createElement('select'); sel.className='sort-select'; sel.id='status-filter-'+t; sel.setAttribute('aria-label','Mes listes');
    sel.innerHTML = '<option value="">Toutes les séries</option>' + Object.entries(LAB).map(([k,v])=>`<option value="${k}">Ma liste : ${v}</option>`).join('');
    sel.addEventListener('change', ()=>{ flt[t]=sel.value; (t==='anime'?refreshAnime:refreshManga)(); });
    row.appendChild(sel);
  });

  // ---------- recherche globale (Ctrl+K ou /) ----------
  const hdr = document.querySelector('.header-right');
  if(hdr){
    const b = document.createElement('button'); b.className='btn-auth'; b.id='mx-search-btn'; b.type='button'; b.title='Rechercher (Ctrl+K)'; b.setAttribute('aria-label','Rechercher'); b.textContent='⌕ Chercher';
    hdr.insertBefore(b, hdr.firstChild);
    b.addEventListener('click', openSearch);
  }
  const so = document.createElement('div'); so.id='mx-search'; so.setAttribute('role','dialog'); so.setAttribute('aria-label','Recherche');
  so.innerHTML = '<div class="mx-box"><div class="mx-box-h"><input id="mx-q" type="search" placeholder="Anime, manga, perso, musique… (fautes et diminutifs acceptés)" autocomplete="off"><button type="button" id="mx-qx" aria-label="Fermer">✕</button></div><div id="mx-r"></div></div>';
  document.body.appendChild(so);
  function openSearch(){ overlay(); so.classList.add('open'); const q=$('#mx-q'); q.value=''; renderRes(''); setTimeout(()=>q.focus(),30); }
  function hideSearch(){ so.classList.remove('open'); }
  function closeSearch(){ if(!so.classList.contains('open')) return; hideSearch(); overlayOff(); }
  so.addEventListener('click', e=>{ if(e.target===so) closeSearch(); });
  $('#mx-qx').addEventListener('click', closeSearch);
  document.addEventListener('keydown', e=>{
    const tag = (e.target.tagName||'').toLowerCase();
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k'){ e.preventDefault(); openSearch(); }
    else if(e.key==='/' && tag!=='input' && tag!=='textarea' && tag!=='select'){ e.preventDefault(); openSearch(); }
    else if(e.key==='Escape'){ closeSearch(); closeDaily(); }
  });
  // combats (liste écrite par app26.py à partir de gen.py) et pages du site
  const FIGHTS = [["/combat-toji-sukuna",["Toji vs Sukuna","Toji vs Sukuna"],"1:48","jujutsu kaisen jjk mahoraga fushiguro ryomen"],["/combat-toji-sabreurs",["Toji vs Zoro, Kirito et Trunks","Toji vs Zoro, Kirito and Trunks"],"2:34","jujutsu kaisen jjk one piece roronoa sword art online sao dragon ball fushiguro sabreurs swordsmen"],["/combat-garou-toji",["Garou vs Toji","Garou vs Toji"],"1:17","one punch man opm jujutsu kaisen jjk fushiguro"],["/combat-igris-toji",["Igris vs Toji","Igris vs Toji"],"1:08","solo leveling jujutsu kaisen jjk fushiguro"],["/combat-jinwoo-saitama",["Jinwoo vs Saitama","Jinwoo vs Saitama"],"1:31","solo leveling sung one punch man opm"],["/combat-madara-saitama",["Madara vs Saitama","Madara vs Saitama"],"1:19","naruto uchiha one punch man opm"],["/combat-garou-saitama",["Garou vs Saitama","Garou vs Saitama"],"0:55","one punch man opm"]],
    PAGES = [["/quel-anime",["Quel anime regarder ?","What anime should I watch?"],"quoi conseil recommandation what watch recommend"],["/tier-list",["Tier list","Tier list"],"classement rank"],["/tournoi",["Tournoi de personnages","Character tournament"],"duel bracket"],["/calendrier",["Calendrier des sorties","Release calendar"],"episode planning schedule"],["/quiz",["Quiz personnages","Character quiz"],"jeu game"],["/?vue=blindtest",["Blind test","Blind test"],"opening musique music jeu game"],["/?vue=imposter",["Imposter","Imposter"],"undercover imposteur jeu game"],["/?vue=auction",["Enchères","Auction"],"jeu game"],["/combats",["Tous les combats","All fights"],"video crossover vs combat fight"]];
  const hitsAll = (txt,q) => { const w = ' '+nz(txt); return q.split(' ').every(x=> w.includes(' '+x)); };
  const href = u => u.startsWith('/?') ? HOME+u.slice(1) : PX+u;
  let tmr; $('#mx-q').addEventListener('input', e=>{ clearTimeout(tmr); tmr=setTimeout(()=>renderRes(e.target.value),70); });
  function renderRes(raw){
    const q = nz(raw), box = $('#mx-r');
    if(q.length<2){ box.innerHTML = '<div class="mx-empty">'+(matchMedia('(hover:hover)').matches?'Tape au moins 2 lettres. Astuce : « / » ou Ctrl+K ouvre la recherche partout.':'Tape au moins 2 lettres.')+'</div>'; return; }
    const out = []; const items = ALL(), L = EN?1:0;
    const fg = FIGHTS.filter(f=> hitsAll(f[1].join(' ')+' '+f[3], q)).map(f=>({h:'▶ '+esc(f[1][L]), s:(EN?'AI fan animation · ':'Fan-animation IA · ')+f[2], u:href(f[0])}));
    if(fg.length) out.push([EN?'Our fights':'Nos combats', fg]);
    const pg = PAGES.filter(f=> hitsAll(f[1].join(' ')+' '+f[2], q)).map(f=>({h:esc(f[1][L]), s:'Page', u:href(f[0])}));
    const tit = window.mxFind ? window.mxFind(raw,{minScore:40}).slice(0,8).map(r=>[r.it,r.type]) : items.filter(([it])=> nz(it.title).includes(q) || (it.genres||[]).some(g=>nz(g).includes(q))).slice(0,8);
    if(tit.length) out.push(['Séries', tit.map(([it,t])=>({h:esc(it.title), s:t==='anime'?'Animé · '+it.year:'Manga · '+it.year, a:'d:'+t+':'+it.id}))]);
    const chars = [];
    for(const [it,t] of items){ (it.characters||[]).forEach((c,i)=>{ if(chars.length<10 && (nz(c.name).includes(q) || (window.mxFuzzyName && window.mxFuzzyName(c.name, raw)))) chars.push({h:esc(c.name), s:esc(it.title), a:'c:'+t+':'+it.id+':'+i}); }); }
    if(chars.length) out.push(['Personnages', chars]);
    const songs = [], seen = new Set();
    const ostRef = window.mxOstRef || {}; const nkT = x=>String(x||'').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
    for(const it of ANIME){
      const lst = [];
      (it.ost||[]).forEach(o=>lst.push(o.name));
      (it.openings||[]).forEach(o=>lst.push(o)); (it.endings||[]).forEach(o=>lst.push(o));
      (ostRef[nkT(it.title)]||[]).forEach(o=>lst.push(o[0]));
      for(const n of lst){ if(songs.length>=10) break; const k=it.id+'|'+nz(n); if(seen.has(k)) continue; if(nz(n).includes(q) || (window.mxFuzzyName && q.length>=5 && window.mxFuzzyName(n, raw))){ seen.add(k); songs.push({h:esc(n), s:'♪ '+esc(it.title), a:'m:'+it.id}); } }
    }
    if(songs.length) out.push(['Musiques', songs]);
    if(pg.length) out.splice(fg.length?1:0, 0, [EN?'Games and pages':'Jeux et pages', pg]);
    if(!out.length){
      const sug = window.mxFind ? window.mxFind(raw,{minScore:30}).slice(0,3) : [];
      box.innerHTML = '<div class="mx-empty">Aucun résultat pour « '+esc(raw)+' ».'+(sug.length?' Tu voulais dire :':'')+'</div>' + sug.map(r=>`<button type="button" class="mx-res" data-a="d:${r.type}:${esc(r.it.id)}">${esc(r.it.title)}<small>${r.type==='anime'?'Animé':'Manga'} · ${esc(r.it.year||'')}</small></button>`).join('');
      return;
    }
    box.innerHTML = out.map(([g,rows])=>`<div class="mx-res-g">${g}</div>`+rows.map(r=>`<button type="button" class="mx-res" ${r.u?`data-u="${esc(r.u)}"`:`data-a="${esc(r.a)}"`}>${r.h}<small>${r.s}</small></button>`).join('')).join('');
  }
  $('#mx-r').addEventListener('click', e=>{
    const b = e.target.closest('.mx-res'); if(!b) return; if(b.dataset.u){ location.href = b.dataset.u; return; } const a = b.dataset.a.split(':'); hideSearch();
    if(a[0]==='d') openDetail(a[2], a[1]);
    else if(a[0]==='c') { openDetail(a[2], a[1]); setTimeout(()=>{ try{ openCharacterDetail(a[1], a[2], +a[3]); }catch(x){} }, 80); }
    else if(a[0]==='m') openMusicFor(a[1]);
  });

  // ---------- défi du jour ----------
  const dd = document.createElement('div'); dd.id='mx-daily'; dd.setAttribute('role','dialog'); dd.setAttribute('aria-label','Défi du jour');
  dd.innerHTML = '<div class="mx-box"><div class="mx-box-h"><div id="mx-dtitle" style="flex:1;padding:14px;font-family:var(--display);font-size:16px">Défi du jour</div><button type="button" class="mx-box-x" id="mx-dx" aria-label="Fermer">×</button></div><div id="mx-dbody"></div></div>';
  document.body.appendChild(dd);
  function hideDaily(){ dd.classList.remove('open'); }
  function closeDaily(){ if(!dd.classList.contains('open')) return; hideDaily(); overlayOff(); }
  dd.addEventListener('click', e=>{ if(e.target===dd) closeDaily(); }); $('#mx-dx').addEventListener('click', closeDaily);
  const hero = document.querySelector('#view-anime .hero');
  if(hero){ const b=document.createElement('button'); b.className='mx-daily-btn'; b.id='mx-daily-btn'; b.type='button'; b.textContent='🎯 DÉFI DU JOUR — 5 questions →'; hero.appendChild(b); b.addEventListener('click', openDaily); }
  const today = new Date(); const dkey = today.getFullYear()*10000+(today.getMonth()+1)*100+today.getDate();
  function rng(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
  // Depuis le 3 janvier 2027 : questions tirées des séries les plus connues, de plus en plus large (40, 60, 80, 100 puis 150), et un personnage à reconnaître à la place de la piste d'OST.
  // Les anciens liens de défi (sans « 2. ») gardent leurs questions d'origine.
  const NEWDAY = dkey >= 20270103;
  function buildQuestions(seed, v2){
    if(v2) return buildV2(seed);
    const R = rng(seed==null ? dkey : seed), pick = a => a[Math.floor(R()*a.length)];
    const shuf = a => { a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
    const titlesOther = (it,n) => shuf(ANIME.filter(x=>x!==it).map(x=>x.title)).slice(0,n);
    const mk = (q,right,wrong) => { const o = shuf([right,...wrong]); return {q, o, a:o.indexOf(right)}; };
    const Q = [];
    let it = pick(ANIME.filter(x=>(x.characters||[]).length>=3)); let c = pick(it.characters);
    Q.push(mk(`Dans quel animé trouve-t-on « ${c.name} » ?`, it.title, titlesOther(it,3)));
    it = pick(ANIME.filter(x=>parseInt(x.year))); const y = parseInt(it.year); const ys = new Set([y]); while(ys.size<4){ ys.add(y + Math.floor(R()*17)-8); }
    Q.push(mk(`En quelle année « ${it.title} » a-t-il commencé ?`, String(y), [...ys].filter(v=>v!==y).map(String)));
    it = pick(ANIME.filter(x=>(x.openings||[]).length)); const op = pick(it.openings);
    Q.push(mk(`« ${op} » est un opening de quel animé ?`, it.title, titlesOther(it,3)));
    it = pick(ANIME.filter(x=>(x.summary||'').length>80));
    let sm = it.summary; String(it.title).split(/[\s:–-]+/).filter(w=>w.length>=4).forEach(w=>{ sm = sm.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),'▮▮▮'); });
    Q.push(mk(`« ${sm.slice(0,200)}${sm.length>200?'…':''} » — Quel animé ?`, it.title, titlesOther(it,3)));
    it = pick(ANIME.filter(x=>(x.ost||[]).length)); const ot = pick(it.ost).name;
    const others = shuf(ANIME.filter(x=>x!==it && (x.ost||[]).length)).slice(0,3).map(x=>x.ost[0].name);
    Q.push(mk(`Laquelle de ces pistes fait partie de l'OST de « ${it.title} » ?`, ot, others));
    return Q;
  }
  function buildV2(seed){
    const R = rng(seed==null ? dkey : seed), pick = a => a[Math.floor(R()*a.length)], POP = ANIME.slice(0,150), used = new Set();
    const shuf = a => { a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(R()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
    const take = (ok,n) => { const l = POP.slice(0,n).filter(x=>!used.has(x.id) && ok(x)), it = pick(l); used.add(it.id); return it; };
    const others = (it,n) => { const near = shuf(POP.filter(x=>x!==it && x.genres.some(g=>it.genres.includes(g)))), far = shuf(POP.filter(x=>x!==it)); return [...new Set(near.slice(0,n).concat(far).map(x=>x.title))].filter(t=>t!==it.title).slice(0,n); };
    const mk = (q,right,wrong) => { const o = shuf([right,...wrong]); return {q, o, a:o.indexOf(right)}; };
    const mask = (t,names) => { names.join(' ').split(/[\s:.–-]+/).filter(w=>w.length>=4).forEach(w=>{ t = t.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),'▮▮▮'); }); return t; };
    const Q = [];
    let it = take(x=>(x.characters||[]).length>=3, 40); const c = it.characters[Math.floor(R()*3)];
    Q.push(mk(`Dans quel animé trouve-t-on « ${c.name} » ?`, it.title, others(it,3)));
    it = take(x=>(x.characters||[]).length>=4, 60); const k = Math.floor(R()*3), who = it.characters[k];
    Q.push(mk(EN ? `${it.title}: who is this? “${mask(who.desc||who.role,[who.name])}”` : `${it.title} : qui est-ce ? « ${mask(who.desc||who.role,[who.name])} »`, who.name, shuf(it.characters.filter(x=>x!==who)).slice(0,3).map(x=>x.name)));
    it = take(x=>(x.openings||[]).length, 80); const op = pick(it.openings);
    Q.push(mk(`« ${op} » est un opening de quel animé ?`, it.title, others(it,3)));
    it = take(x=>parseInt(x.year), 100); const y = parseInt(it.year), ys = new Set([y]); while(ys.size<4) ys.add(Math.min(y + Math.floor(R()*17)-8, today.getFullYear()));
    Q.push(mk(`En quelle année « ${it.title} » a-t-il commencé ?`, String(y), [...ys].filter(v=>v!==y).map(String)));
    it = take(x=>x.summary, 150); const sm = mask(it.summary,[it.title]);
    Q.push(mk(`« ${sm.slice(0,200)}${sm.length>200?'…':''} » — Quel animé ?`, it.title, others(it,3)));
    return Q;
  }
  const DK = 'mx_daily_'+dkey;
  function openDaily(){
    $('#mx-dtitle').textContent = 'Défi du jour'; overlay();
    dd.classList.add('open'); let saved=null; try{ saved = JSON.parse(localStorage.getItem(DK)||'null'); }catch(e){}
    const Q = buildQuestions(null, NEWDAY), body = $('#mx-dbody'); let i=0; const marks=[]; const t0=Date.now();
    if(saved && saved.marks && saved.marks.length===5) return showEnd(saved.marks);
    function showQ(){
      const q=Q[i];
      body.innerHTML = `<div class="mx-dq"><div class="n">QUESTION ${i+1} / 5</div><h3>${esc(q.q)}</h3>${q.o.map((o,k)=>`<button type="button" class="mx-opt" data-k="${k}">${esc(o)}</button>`).join('')}</div>`;
      body.querySelectorAll('.mx-opt').forEach(b=>b.addEventListener('click', ()=>{
        const k=+b.dataset.k; const okk = k===q.a; marks.push(okk);
        body.querySelectorAll('.mx-opt').forEach(x=>{ x.disabled=true; if(+x.dataset.k===q.a) x.classList.add('ok'); else if(x===b) x.classList.add('ko'); });
        setTimeout(()=>{ i++; if(i<5) showQ(); else { try{ localStorage.setItem(DK, JSON.stringify({marks})); }catch(e){} window.mxEvt && window.mxEvt('daily', {marks, ms: Date.now()-t0}); showEnd(marks); } }, 900);
      }));
    }
    function showEnd(m){
      const score = m.filter(Boolean).length, grid = m.map(x=>x?'🟩':'🟥').join('');
      const d = String(today.getDate()).padStart(2,'0')+'/'+String(today.getMonth()+1).padStart(2,'0');
      const txt = `ANIMEDEX — Défi du jour ${d}\n${score}/5 ${grid}\n${location.origin}${HOME}?daily=1`;
      body.innerHTML = `<div class="mx-dq"><div class="n">RÉSULTAT</div><h3>${score}/5</h3><div class="mx-grid">${grid}</div><p style="font-size:13px;color:var(--ink-soft)">Reviens demain pour 5 nouvelles questions.</p><div class="mx-actions"><button type="button" class="mx-sharebtn" id="mx-dshare">Partager mon score</button><button type="button" class="mx-sharebtn" id="mx-dduel">⚔️ Défier un ami</button></div></div>`;
      $('#mx-dduel').addEventListener('click', ()=> shareDefi(dkey, m, $('#mx-dduel'), NEWDAY));
      window.mxDailyEnd && window.mxDailyEnd(body, m);
      $('#mx-dshare').addEventListener('click', async ()=>{
        try{ if(navigator.share){ await navigator.share({text:txt}); return; } }catch(e){ if(e&&e.name==='AbortError') return; }
        try{ await navigator.clipboard.writeText(txt); $('#mx-dshare').textContent='✓ Copié'; }catch(e){ window.prompt('Copie ton score :', txt); }
      });
    }
    showQ();
  }

  // ---------- défi entre amis : mêmes 5 questions pour tout le monde via un lien (?defi=<graine>-<score>) ----------
  function defiLink(seed, score, v2){ return location.origin + HOME + '?defi=' + (v2?'2.':'') + seed.toString(36) + (score==null ? '' : '-' + score); }
  async function shareDefi(seed, m, btn, v2){
    const score = m.filter(Boolean).length, grid = m.map(x=>x?'🟩':'🟥').join('');
    const txt = `ANIMEDEX — Défi entre amis\nJ'ai fait ${score}/5 ${grid}\nTu fais mieux ? ${defiLink(seed, score, v2)}`;
    try{ if(navigator.share){ await navigator.share({text:txt}); return; } }catch(e){ if(e&&e.name==='AbortError') return; }
    try{ await navigator.clipboard.writeText(txt); if(btn) btn.textContent='✓ Lien copié'; }catch(e){ window.prompt('Copie ce défi :', txt); }
  }
  function openDefi(seed, rival, v2){
    $('#mx-dtitle').textContent = 'Défi entre amis'; overlay();
    dd.classList.add('open');
    const Q = buildQuestions(seed, v2), body = $('#mx-dbody'); let i=0; const marks=[];
    function showQ(){
      const q=Q[i];
      body.innerHTML = `<div class="mx-dq"><div class="n">QUESTION ${i+1} / 5${rival==null?'':' · SCORE À BATTRE : '+rival+'/5'}</div><h3>${esc(q.q)}</h3>${q.o.map((o,k)=>`<button type="button" class="mx-opt" data-k="${k}">${esc(o)}</button>`).join('')}</div>`;
      body.querySelectorAll('.mx-opt').forEach(b=>b.addEventListener('click', ()=>{
        const k=+b.dataset.k; marks.push(k===q.a);
        body.querySelectorAll('.mx-opt').forEach(x=>{ x.disabled=true; if(+x.dataset.k===q.a) x.classList.add('ok'); else if(x===b) x.classList.add('ko'); });
        setTimeout(()=>{ i++; if(i<5) showQ(); else showEnd(); }, 900);
      }));
    }
    function showEnd(){
      const score = marks.filter(Boolean).length, grid = marks.map(x=>x?'🟩':'🟥').join('');
      let verdict = 'Envoie ce défi à un ami : il aura exactement les mêmes questions.';
      if(rival!=null) verdict = score>rival ? `Gagné ! Tu bats son ${rival}/5.` : (score===rival ? `Égalité : ${rival}/5 chacun.` : `Perdu : il fallait battre ${rival}/5.`);
      body.innerHTML = `<div class="mx-dq"><div class="n">RÉSULTAT</div><h3>${score}/5</h3><div class="mx-grid">${grid}</div><p style="font-size:13px;color:var(--ink-soft)">${esc(verdict)}</p><div class="mx-actions"><button type="button" class="mx-sharebtn" id="mx-fshare">⚔️ ${rival==null?'Défier un ami':'Renvoyer le défi'}</button><button type="button" class="mx-sharebtn" id="mx-fnew">Nouveau défi</button></div></div>`;
      window.mxEvt && window.mxEvt('defi', {marks});
      $('#mx-fshare').addEventListener('click', ()=> shareDefi(seed, marks, $('#mx-fshare'), v2));
      $('#mx-fnew').addEventListener('click', ()=> openDefi(newSeed(), null, true));
    }
    showQ();
  }
  function newSeed(){ return 1 + Math.floor(Math.random()*2000000000); }
  if(hero){ const b=document.createElement('button'); b.className='mx-daily-btn mx-rand-btn'; b.id='mx-defi-btn'; b.type='button'; b.textContent='⚔️ DÉFIER UN AMI'; hero.appendChild(b); b.addEventListener('click', ()=> openDefi(newSeed(), null, true)); }
  (function(){
    let m=null; try{ m = /^(?:2\.)?([0-9a-z]{1,8})(?:-([0-5]))?$/.exec(new URLSearchParams(location.search).get('defi')||''); }catch(e){}
    if(!m) return;
    const seed = parseInt(m[1],36), v2 = m[0].startsWith('2.'); if(!(seed>0)) return;
    try{ history.replaceState(null,'',location.pathname+location.hash); }catch(e){}
    window.addEventListener('load', ()=> setTimeout(()=> openDefi(seed, m[2]==null ? null : +m[2], v2), 900));
  })();

  // ---------- lien d'invitation pour les salles en ligne (?salle=i-CODE pour Imposteur, a-CODE pour Enchères) ----------
  (function(){
    const G = { i:{ name:"d'Imposteur", view:'imposter', mode:'imp-mode-online', tab:'imp-on-tab-join', code:'imp-on-join-code', pseudo:'imp-on-join-name', room:'imp-on-room-code', btn:'imp-on-invite' },
                a:{ name:"d'Enchères", view:'auction', mode:'auc-mode-online-btn', tab:'auc-on-tab-join', code:'auc-on-join-code', pseudo:'auc-on-join-name', room:'auc-on-room-code', btn:'auc-on-invite' } };
    const el = id => document.getElementById(id);
    Object.keys(G).forEach(k=>{
      const g = G[k], b = el(g.btn); if(!b) return;
      b.addEventListener('click', async ()=>{
        const code = (el(g.room).textContent||'').trim(); if(!code) return;
        const txt = `Rejoins ma partie ${g.name} sur ANIMEDEX (code ${code}) : ${location.origin}/?salle=${k}-${code}`;
        try{ if(navigator.share){ await navigator.share({text:txt}); return; } }catch(e){ if(e&&e.name==='AbortError') return; }
        try{ await navigator.clipboard.writeText(txt); const o=b.textContent; b.textContent='✓ Lien copié'; setTimeout(()=>{ b.textContent=o; }, 2000); }catch(e){ window.prompt('Copie ce lien :', txt); }
      });
    });
    let m=null; try{ m = /^([ia])-([A-Z0-9]{5})$/.exec((new URLSearchParams(location.search).get('salle')||'').toUpperCase().replace(/^([IA])-/, (x,c)=>c.toLowerCase()+'-')); }catch(e){}
    if(!m) return;
    try{ history.replaceState(null,'',location.pathname+location.hash); }catch(e){}
    const g = G[m[1]];
    window.addEventListener('load', ()=> setTimeout(()=>{
      try{
        switchView(g.view); el(g.mode).click(); el(g.tab).click();
        el(g.code).value = m[2]; el(g.pseudo).focus(); el(g.pseudo).scrollIntoView({block:'center'});
      }catch(e){}
    }, 900));
  })();

  syncDetailUI();
})();


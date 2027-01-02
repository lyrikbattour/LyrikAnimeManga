
// ============== HELPERS ==============
function listenLinks(trackName, context){
  const q = encodeURIComponent(trackName + ' ' + context);
  return { spotify:`https://open.spotify.com/search/${q}`, youtube:`https://www.youtube.com/results?search_query=${q}` };
}
// Couvertures des grilles : l'image n'est téléchargée que lorsque la carte approche de l'écran.
function coverAttr(item, index){
  const a = GRAYS[index % GRAYS.length], b = GRAYS[(index + 3) % GRAYS.length];
  const ph = `background-image:linear-gradient(135deg, ${a}, ${b})`;
  if(!item.image) return `style="${ph}"`;
  if(!window.mxLazyBgOK) return `style="background-image:url('${item.image}')"`;
  return `style="${ph}" data-bg="${String(item.image).replace(/"/g,'&quot;')}"`;
}
(function(){
  if(!('IntersectionObserver' in window) || !('MutationObserver' in window)) return;
  window.mxLazyBgOK = true;
  const show = el => { const u = el.getAttribute('data-bg'); if(!u) return; el.removeAttribute('data-bg'); el.style.backgroundImage = "url('" + u.replace(/'/g,"%27") + "')"; };
  const io = new IntersectionObserver(es => { es.forEach(e => { if(e.isIntersecting){ io.unobserve(e.target); show(e.target); } }); }, { rootMargin:'700px 0px' });
  const scan = n => { if(n.nodeType !== 1) return; if(n.hasAttribute('data-bg')) io.observe(n); if(n.querySelectorAll) n.querySelectorAll('[data-bg]').forEach(x => io.observe(x)); };
  const start = () => { new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(scan))).observe(document.body, { childList:true, subtree:true }); scan(document.body); };
  if(document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
function coverStyle(item, index){
  const a = GRAYS[index % GRAYS.length];
  const b = GRAYS[(index + 3) % GRAYS.length];
  return item.image ? `background-image:url('${item.image}')` : `background-image:linear-gradient(135deg, ${a}, ${b})`;
}
function initials(title){
  return title.split(' ').filter(w=>w.length>1).slice(0,2).map(w=>w[0]).join('').toUpperCase() || title[0];
}

// ============== STATE ==============
let quizScore = 0, quizRound = 1, quizMode = 'mix', currentQuiz = null, quizBlurLevel = 0;
let accounts = {};
let currentUser = null;
const SESSION_KEY = 'animedex_session_email'; // ancien système (plus utilisé, nettoyé au chargement)
try{ localStorage.removeItem(SESSION_KEY); }catch(e){}
function rememberSession(){ /* la session est gérée par Firebase Authentication */ }
function forgetSession(){ try{ if(window.fbAuth) window.fbAuth.logout(); }catch(e){} }
function restoreSession(){ /* voir applyAuth() */ }
let activeGenreAnime = 'Tous', activeGenreManga = 'Tous';
let sortAnime = 'known', sortManga = 'known';
let favOnlyAnime = false, favOnlyManga = false;
let currentDetailKey = null; // `${type}:${id}`
let comments = {}; // key -> [{id, uid, author, text, ts}]
let userFavorites = {}; // email -> array of `${type}:${id}` (seulement le membre connecté)
let ratings = {}; // `${type}:${id}` -> { uid: value } (+ ratingsLegacy : total anonyme des anciennes notes)
let ratingsLegacy = {};
let cameFrom = 'anime';
let lastMainView = 'anime';
let currentCharKey = null;
let currentCharBack = null;

// ============== PERSISTENCE (Firebase : comptes sécurisés, données privées par membre) ==============
function waitForFirebase(){
  return new Promise((resolve)=>{
    if(window.fbReady){ resolve(); return; }
    window.addEventListener('firebase-ready', ()=> resolve(), { once:true });
    setTimeout(resolve, 6000); // filet de sécurité si l'event n'arrive jamais
  });
}
const HAS_STORAGE = true;

function simpleHash(str){
  let h = 5381;
  for(let i=0;i<str.length;i++){ h = ((h<<5)+h) + str.charCodeAt(i); h = h & h; }
  return 'h' + Math.abs(h).toString(16);
}
function escHtml(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function fmtWhen(ts){
  if(typeof ts !== 'number') return escHtml(ts||'');
  const d = new Date(ts), n = Date.now(), m = Math.round((n-ts)/60000);
  if(m < 1) return 'à l\'instant'; if(m < 60) return 'il y a '+m+' min';
  if(m < 1440) return 'il y a '+Math.round(m/60)+' h';
  return d.toLocaleDateString('fr-FR',{day:'numeric',month:'short',year: d.getFullYear()===new Date().getFullYear()?undefined:'numeric'});
}
const TOP_FIELDS = ['topAnime','topManga','topCharacters','topOp','topEd','topOst'];
const PROFILE_FIELDS = ['name','bestScore','bestBlind','avatar','watch'].concat(TOP_FIELDS);
window.mxPublicTops = {};

// identité Firebase -> currentUser (profil privé stocké dans users/{uid})
let authSeq = 0;
async function applyAuth(d){
  const seq = ++authSeq;
  if(!d || !d.member){
    if(currentUser){ currentUser = null; accounts = {}; userFavorites = {}; afterAuthChange(); }
    return;
  }
  let prof = null;
  try{ prof = await window.fbUserGet(d.uid); }catch(e){}
  if(seq !== authSeq) return;
  const email = d.email || ('membre-' + d.uid.slice(0,6) + '@animedex.local');
  if(!prof){
    prof = { name: (d.name || email.split('@')[0]).slice(0,30), favorites: [] };
    try{ await window.fbUserSet(d.uid, { name: prof.name, favorites: [], created: Date.now() }); }catch(e){}
  }
  currentUser = { email, uid: d.uid, verified: d.verified };
  PROFILE_FIELDS.forEach(k=>{ if(prof[k] !== undefined) currentUser[k] = prof[k]; });
  if(!currentUser.name) currentUser.name = (d.name || email.split('@')[0]).slice(0,30);
  accounts = { [email]: currentUser };
  userFavorites = { [email]: Array.isArray(prof.favorites) ? prof.favorites : [] };
  afterAuthChange();
  if(!prof.legacyChecked) claimLegacy(null);
}
function afterAuthChange(){
  try{ renderAuthArea(); refreshAnime(); refreshManga(); }catch(e){}
  try{ if(currentDetailKey){ renderComments(); renderFavButton(); renderRating(); } }catch(e){}
  try{ if(document.getElementById('view-profile').classList.contains('active')){ if(currentUser) openProfile(); else switchView('anime'); } }catch(e){}
}
window.addEventListener('fb-auth', (e)=>{ applyAuth(e.detail); });

// récupération des données d'un ancien compte (favoris, Top 10, progression)
async function claimLegacy(proof){
  if(!currentUser || !window.fbAuth) return false;
  try{
    const token = await window.fbAuth.token();
    const r = await fetch('/api/account?a=claim', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ token, proof: proof||undefined }) });
    const j = await r.json();
    if(j.needProof && !proof) return false;
    const upd = { legacyChecked: true };
    if(j.profile){
      PROFILE_FIELDS.forEach(k=>{ if(j.profile[k] !== undefined && (currentUser[k] === undefined || (Array.isArray(currentUser[k]) && !currentUser[k].length) || (typeof j.profile[k]==='number' && j.profile[k] > (currentUser[k]||0)))){ currentUser[k] = j.profile[k]; upd[k] = j.profile[k]; } });
      const fav = new Set((userFavorites[currentUser.email]||[]).concat(j.favorites||[]));
      userFavorites[currentUser.email] = [...fav]; upd.favorites = [...fav];
      try{ if(j.xp) await window.fbMergeDoc('chat_meta','xp_'+currentUser.uid, Object.assign({}, j.xp, { ts: Date.now() })); }catch(e){}
      try{ if(j.ml) await window.fbMergeDoc('chat_meta','ml_'+currentUser.uid, j.ml); }catch(e){}
    }
    if(j.found !== undefined) { await window.fbUserSet(currentUser.uid, upd); saveTops(); }
    if(j.profile){ afterAuthChange(); try{ showToast('Compte récupéré','Tes favoris, Top 10 et ta progression ont été transférés.'); }catch(e){} }
    return !!j.profile;
  }catch(e){ return false; }
}

async function loadPersistentData(){
  await waitForFirebase();
  try{
    const all = await window.fbRatingsAll();
    ratings = {}; ratingsLegacy = {};
    Object.keys(all).forEach(k=>{ const d = all[k] || {}; if(d.legacy) ratingsLegacy[k] = d.legacy; const o = {}; Object.keys(d).forEach(u=>{ if(u !== 'legacy' && typeof d[u] === 'number') o[u] = d[u]; }); ratings[k] = o; });
  }catch(e){ console.warn('Notes indisponibles', e); }
  try{
    window.fbCommentsListen((list)=>{
      comments = {};
      list.forEach(c=>{ if(!c.k) return; (comments[c.k] = comments[c.k] || []).push(c); });
      try{ if(currentDetailKey) renderComments(); if(currentCharKey && document.getElementById('view-character') && document.getElementById('view-character').classList.contains('active')) renderCharComments(); }catch(e){}
    });
  }catch(e){}
  try{ window.mxPublicTops = await window.fbTopsAll(); }catch(e){}
}
function saveTops(){
  if(!currentUser || !window.fbMember) return Promise.resolve();
  const t = { name: String(currentUser.name||'').slice(0,30), ts: Date.now() };
  TOP_FIELDS.forEach(k=>{ t[k] = Array.isArray(currentUser[k]) ? currentUser[k].slice(0,10) : []; });
  window.mxPublicTops[currentUser.uid] = t;
  return window.fbTopsSet(currentUser.uid, t).catch(()=>{});
}
async function savePersistentData(){
  if(!currentUser || !window.fbMember) return;
  try{
    await waitForFirebase();
    const data = { favorites: (userFavorites[currentUser.email] || []).slice(0, 2000) };
    PROFILE_FIELDS.forEach(k=>{ if(currentUser[k] !== undefined) data[k] = currentUser[k]; });
    data.name = String(data.name||'').slice(0,30);
    await window.fbUserSet(currentUser.uid, data);
    await saveTops();
  } catch(e){
    console.error('Sauvegarde Firebase impossible', e);
  }
}

// ============== FAVORITES & RATINGS HELPERS ==============
function isFavorite(key){
  if(!currentUser) return false;
  const list = userFavorites[currentUser.email] || [];
  return list.includes(key);
}
function toggleFavorite(key){
  if(!currentUser){ openAuthModal(); return; }
  if(!userFavorites[currentUser.email]) userFavorites[currentUser.email] = [];
  const list = userFavorites[currentUser.email];
  const idx = list.indexOf(key);
  if(idx === -1) list.push(key); else list.splice(idx,1);
  savePersistentData();
}
function avgRating(key){
  const r = ratings[key] || {}, lg = ratingsLegacy[key] || {s:0,n:0};
  const values = Object.values(r);
  const n = values.length + (lg.n||0);
  if(!n) return {avg:0, count:0};
  const sum = values.reduce((a,b)=>a+b,0) + (lg.s||0);
  return {avg: sum/n, count: n};
}
function setRating(key, value){
  if(!currentUser){ openAuthModal(); return; }
  if(!ratings[key]) ratings[key] = {};
  ratings[key][currentUser.uid] = value;
  window.fbRatingSet(key, currentUser.uid, value).catch(()=>{});
}
function showToast(a,b,c){ try{ if(window.mxCust && window.mxCust.showToast) window.mxCust.showToast(a,b||'',c); }catch(e){} }
function isAdminUser(){ return !!(currentUser && currentUser.verified && String(currentUser.email).toLowerCase()==='lyrikbattour@gmail.com'); }
document.addEventListener('click', (e)=>{
  const b = e.target.closest && e.target.closest('.comment-del'); if(!b) return;
  b.disabled = true; window.fbCommentDel(b.dataset.cid).catch(()=>{ b.disabled = false; });
});
function myRating(key){ return currentUser ? (ratings[key] || {})[currentUser.uid] || 0 : 0; }
function addComment(key, text){
  if(!currentUser) return;
  const c = { k: key, uid: currentUser.uid, author: String(currentUser.name||'Membre').slice(0,30), text: String(text).slice(0,500), ts: Date.now() };
  (comments[key] = comments[key] || []).push(Object.assign({ id: 'tmp' }, c));
  window.fbCommentAdd(c).catch(()=>{ try{ showToast('Commentaire non envoyé','Réessaie dans un moment.'); }catch(e){} });
}

// ============== LOADING BAR ==============
const loadingBarEl = document.getElementById('loading-bar');
let loadingBarTimer = null;
function showLoadingBar(){
  clearTimeout(loadingBarTimer);
  loadingBarEl.style.transition = 'none';
  loadingBarEl.style.width = '0%';
  loadingBarEl.classList.add('active');
  requestAnimationFrame(()=>{
    loadingBarEl.style.transition = 'width .35s cubic-bezier(.4,0,.2,1), opacity .25s ease';
    loadingBarEl.style.width = '75%';
  });
}
function hideLoadingBar(){
  loadingBarEl.style.width = '100%';
  loadingBarTimer = setTimeout(()=>{
    loadingBarEl.classList.remove('active');
    loadingBarEl.style.width = '0%';
  }, 220);
}

// ============== NAV ==============
function moveNavIndicator(view){
  const btn = document.querySelector(`.nav-btn[data-view="${view}"]`);
  const indicator = document.getElementById('nav-indicator');
  if(!btn || !indicator) return;
  indicator.style.left = btn.offsetLeft + 'px';
  indicator.style.width = btn.offsetWidth + 'px';
}
document.querySelectorAll('.nav-btn').forEach(btn=>{
  btn.addEventListener('click', ()=> switchView(btn.dataset.view));
});
document.querySelectorAll('.mobile-nav-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    switchView(btn.dataset.view);
    document.getElementById('mobile-nav-panel').classList.remove('show');
  });
});
document.getElementById('hamburger-btn').addEventListener('click', ()=>{
  const panel = document.getElementById('mobile-nav-panel');
  const opening = !panel.classList.contains('show');
  panel.classList.toggle('show');
  if(opening) window.scrollTo({top:0, behavior:'smooth'}); // le menu est sous l'en-tête : on remonte pour le voir
});
// Clic sur le logo / titre ANIMEDEX : retour à l'accueil (liste des animés)
(function(){
  const brand = document.querySelector('header .brand');
  if(!brand) return;
  brand.style.cursor = 'pointer';
  brand.setAttribute('role','link'); brand.setAttribute('tabindex','0'); brand.setAttribute('aria-label','Retour à l\'accueil');
  function goHome(){
    document.getElementById('mobile-nav-panel').classList.remove('show');
    switchView('anime');
    window.scrollTo({top:0, behavior:'smooth'});
  }
  brand.addEventListener('click', goHome);
  brand.addEventListener('keydown', e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); goHome(); } });
})();
document.addEventListener('click', (e)=>{
  const panel = document.getElementById('mobile-nav-panel');
  const hamburger = document.getElementById('hamburger-btn');
  if(panel.classList.contains('show') && !panel.contains(e.target) && !hamburger.contains(e.target)){
    panel.classList.remove('show');
  }
});
function switchView(view){
  lastMainView = view;
  window.scrollTo({top:0});
  showLoadingBar();
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active', b.dataset.view===view));
  document.querySelectorAll('.mobile-nav-btn').forEach(b=>b.classList.toggle('active', b.dataset.view===view));
  moveNavIndicator(view);
  setTimeout(()=>{
    document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
    document.getElementById('view-'+view).classList.add('active');
    if(view==='quiz') qzEnter();
    hideLoadingBar();
  }, 110);
}
document.getElementById('back-to-list').addEventListener('click', ()=> switchView(cameFrom));
window.addEventListener('resize', ()=>{
  const activeBtn = document.querySelector('.nav-btn.active');
  if(activeBtn) moveNavIndicator(activeBtn.dataset.view);
});
setTimeout(()=> moveNavIndicator('anime'), 50);
window.addEventListener('load', ()=>{ const b=document.querySelector('.nav-btn.active'); if(b) moveNavIndicator(b.dataset.view); });
if(document.fonts&&document.fonts.ready) document.fonts.ready.then(()=>{ const b=document.querySelector('.nav-btn.active'); if(b) moveNavIndicator(b.dataset.view); });
if(window.ResizeObserver) new ResizeObserver(()=>{ const b=document.querySelector('.nav-btn.active'); if(b) moveNavIndicator(b.dataset.view); }).observe(document.getElementById('main-nav'));

// ============== GENRE CHIPS ==============
function uniqueGenres(list){
  const s = new Set();
  list.forEach(i=> i.genres.forEach(g=> s.add(g)));
  return ['Tous', ...Array.from(s).sort()];
}
function setupChips(containerId, list, getActive, setActiveAndRefresh){
  const el = document.getElementById(containerId);
  function draw(){
    el.innerHTML = '';
    uniqueGenres(list).forEach(g=>{
      const chip = document.createElement('button');
      chip.className = 'chip' + (g===getActive() ? ' active' : '');
      chip.textContent = g;
      chip.addEventListener('click', ()=>{ setActiveAndRefresh(g); draw(); });
      el.appendChild(chip);
    });
  }
  draw();
}

// ============== SORT ==============
function sortList(list, sortKey){
  const sorted = list.slice();
  if(sortKey === 'title'){
    sorted.sort((a,b)=> a.title.localeCompare(b.title));
  } else if(sortKey === 'year-desc'){
    sorted.sort((a,b)=> parseInt(b.year) - parseInt(a.year));
  } else if(sortKey === 'year-asc'){
    sorted.sort((a,b)=> parseInt(a.year) - parseInt(b.year));
  } else if(sortKey === 'rating'){
    sorted.sort((a,b)=> avgRating(`${a._type}:${a.id}`).avg - avgRating(`${b._type}:${b.id}`).avg).reverse();
  }
  return sorted;
}

// ============== GRID RENDER ==============
function renderGrid(list, gridId, countId, type){
  const grid = document.getElementById(gridId);
  grid.innerHTML = '';
  document.getElementById(countId).textContent = list.length + (list.length>1 ? ' résultats' : ' résultat');
  // Affichage par lots : la page reste légère, la suite arrive au défilement puis avec le bouton.
  const STEP = 48; let shown = 0;
  if(grid._io){ grid._io.disconnect(); grid._io = null; }
  let more = document.getElementById(gridId + '-more');
  if(!more){ more = document.createElement('button'); more.type = 'button'; more.className = 'mx-nextb'; more.id = gridId + '-more'; more.textContent = 'Afficher la suite'; grid.insertAdjacentElement('afterend', more); }
  const addCard = (item, i)=>{
    const key = `${type}:${item.id}`;
    const card = document.createElement('div');
    card.className = 'card';
    const metaLine = type==='anime' ? `${item.year} · ${item.seasons}` : `${item.author} · ${item.status}`;
    const fav = isFavorite(key);
    card.innerHTML = `
      <div class="cover${item.image ? '' : ' placeholder'}" role="img" aria-label="Couverture de ${item.title}" ${coverAttr(item, i)}>
        ${item.image ? '' : `<span class="mono">${initials(item.title)}</span>`}
        <button class="cover-fav-btn${fav ? ' active' : ''}" data-key="${key}" title="Favori">${fav ? '★' : '☆'}</button>
      </div>
      <div class="card-body">
        <span class="card-genre">${item.genres.join(' · ')}</span>
        <div class="card-title">${item.title}</div>
        <div class="card-meta">${metaLine}</div>${(window.mxStatusOf && window.mxStatusOf(key)) ? '<span class="mx-badge">'+window.mxStatusLabel(window.mxStatusOf(key))+'</span>' : ''}
      </div>`;
    card.addEventListener('click', ()=> openDetail(item.id, type));
    card.querySelector('.cover-fav-btn').addEventListener('click', (e)=>{
      e.stopPropagation();
      toggleFavorite(key);
      const on = isFavorite(key);
      e.currentTarget.classList.toggle('active', on); e.currentTarget.textContent = on ? '★' : '☆';
    });
    card.dataset.l = gridLetter(item.title); card.style.setProperty('--ci', i % STEP);
    grid.appendChild(card);
  };
  grid._list = list;
  grid._upTo = (n)=>{
    while(shown < Math.min(n, list.length)){ addCard(list[shown], shown); shown++; }
    more.hidden = shown >= list.length;
    if(grid._io && shown >= Math.min(STEP*3, list.length)){ grid._io.disconnect(); grid._io = null; }
  };
  more.onclick = ()=> grid._upTo(shown + STEP*2);
  grid._upTo(STEP);
  if(shown < list.length && 'IntersectionObserver' in window){
    grid._io = new IntersectionObserver(es=>{ if(es.some(x=>x.isIntersecting)) grid._upTo(shown + STEP); }, { rootMargin:'900px 0px' });
    grid._io.observe(more);
  }
}
function gridLetter(t){ const c = String(t||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; }
function filterList(list, query, activeGenre, favOnly, type){
  const q = query.toLowerCase();
  return list.filter(item=>{
    const matchesText = window.mxMatch ? window.mxMatch(item, type, query) : (item.title.toLowerCase().includes(q) || item.genres.some(g=>g.toLowerCase().includes(q)));
    const matchesGenre = activeGenre==='Tous' || item.genres.includes(activeGenre);
    const matchesFav = !favOnly || isFavorite(`${type}:${item.id}`);
    return matchesText && matchesGenre && matchesFav && (window.mxStatusOk ? window.mxStatusOk(type, item.id) : true);
  });
}
function refreshAnime(){
  const q = document.getElementById('search-anime').value;
  const filtered = filterList(ANIME, q, activeGenreAnime, favOnlyAnime, 'anime').map(a=>({...a, _type:'anime'}));
  const rk = q.trim() && window.mxRank ? window.mxRank('anime', q) : null;
  renderGrid(rk ? filtered.slice().sort((x,y)=>(rk[y.id]||0)-(rk[x.id]||0) || String(x.title).localeCompare(String(y.title))) : sortList(filtered, sortAnime), 'grid-anime', 'count-anime', 'anime');
}
function refreshManga(){
  const q = document.getElementById('search-manga').value;
  const filtered = filterList(MANGA, q, activeGenreManga, favOnlyManga, 'manga').map(m=>({...m, _type:'manga'}));
  const rk = q.trim() && window.mxRank ? window.mxRank('manga', q) : null;
  renderGrid(rk ? filtered.slice().sort((x,y)=>(rk[y.id]||0)-(rk[x.id]||0) || String(x.title).localeCompare(String(y.title))) : sortList(filtered, sortManga), 'grid-manga', 'count-manga', 'manga');
}
document.getElementById('search-anime').addEventListener('input', refreshAnime);
document.getElementById('search-manga').addEventListener('input', refreshManga);
document.getElementById('sort-anime').addEventListener('change', (e)=>{ sortAnime = e.target.value; refreshAnime(); });
document.getElementById('sort-manga').addEventListener('change', (e)=>{ sortManga = e.target.value; refreshManga(); });
document.getElementById('fav-filter-anime').addEventListener('click', (e)=>{
  if(!currentUser){ openAuthModal(); return; }
  favOnlyAnime = !favOnlyAnime;
  e.target.classList.toggle('active', favOnlyAnime);
  refreshAnime();
});
document.getElementById('fav-filter-manga').addEventListener('click', (e)=>{
  if(!currentUser){ openAuthModal(); return; }
  favOnlyManga = !favOnlyManga;
  e.target.classList.toggle('active', favOnlyManga);
  refreshManga();
});
document.getElementById('anime-count-tag').textContent = `Base de données · ${ANIME.length} animés`;
document.getElementById('manga-count-tag').textContent = `Base de données · ${MANGA.length} mangas`;

setupChips('chips-anime', ANIME, ()=>activeGenreAnime, (g)=>{ activeGenreAnime=g; refreshAnime(); });
setupChips('chips-manga', MANGA, ()=>activeGenreManga, (g)=>{ activeGenreManga=g; refreshManga(); });

refreshAnime();
refreshManga();

// ============== DETAIL VIEW ==============
function openDetail(id, type){
  const source = type==='anime' ? ANIME : MANGA;
  const idx = source.findIndex(x=>x.id===id);
  const item = source[idx];
  if(!item) return;
  cameFrom = type==='anime' ? 'anime' : 'manga';
  currentDetailKey = `${type}:${id}`;

  const detailCoverEl = document.getElementById('detail-cover');
  detailCoverEl.style.cssText = 'background-size:cover; background-position:center;' + coverStyle(item, idx);
  detailCoverEl.classList.toggle('placeholder', !item.image);
  detailCoverEl.setAttribute('role', 'img');
  detailCoverEl.setAttribute('aria-label', `Couverture de ${item.title}`);
  document.getElementById('detail-cover-letter').textContent = item.image ? '' : initials(item.title);
  document.getElementById('detail-genre').textContent = item.genres.join(' · ');
  document.getElementById('detail-title').textContent = item.title;
  renderFavButton();
  renderRating();

  if(type==='anime'){
    document.getElementById('detail-meta').innerHTML = `<span>${item.year}</span><span>${item.seasons}</span><span>${item.characters.length} perso. clés</span>`;
    document.getElementById('section-ost').style.display = '';
    document.getElementById('section-oped').style.display = '';
  } else {
    document.getElementById('detail-meta').innerHTML = `<span>${item.author}</span><span>${item.year}</span><span>${item.status}</span>`;
    document.getElementById('section-ost').style.display = 'none';
    document.getElementById('section-oped').style.display = 'none';
  }

  document.getElementById('detail-summary').textContent = item.summary;
  (function(){var sa=document.getElementById('section-avis'),av=item.avis;if(!sa)return;if(av&&window.MX_LANG!=='en'){var e=function(t){return String(t).replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c]})};document.getElementById('detail-avis').innerHTML='<p>'+e(av.a)+'</p><p><b>Pour qui ?</b> '+e(av.p)+'</p><p><b>Par où commencer ?</b> '+e(av.d)+'</p>';sa.style.display=''}else sa.style.display='none'})();

  if(type==='anime'){
    if(item.ost){
      document.getElementById('detail-ost').innerHTML = item.ost.map((o,i)=>{
        const links = listenLinks(o.name, item.title);
        return `<div class="track-item">
          <div class="track-rank">${i+1}</div>
          <button class="mx-play" data-kind="ost" data-sub="ost" data-aid="${item.id}" data-anime="${escA(item.title)}" data-title="${escA(o.name)}" data-artist="${escA(item.title)}" aria-label="Écouter">▶</button>
          <div class="track-name">${o.name}</div>
          <div class="track-tag">${o.tag}</div>
          <div class="listen-links">
            <a class="listen-link" href="${links.spotify}" target="_blank" rel="noopener">Spotify</a>
            <a class="listen-link" href="${links.youtube}" target="_blank" rel="noopener">YouTube</a>
          </div>
        </div>`;
      }).join('');
    } else {
      const links = listenLinks('bande originale OST', item.title);
      document.getElementById('detail-ost').innerHTML = `<div class="ost-fallback">Liste détaillée à venir — écoute la bande originale complète :
        <div class="listen-links" style="margin-top:8px; margin-left:0;">
          <a class="listen-link" href="${links.spotify}" target="_blank" rel="noopener">Spotify</a>
          <a class="listen-link" href="${links.youtube}" target="_blank" rel="noopener">YouTube</a>
        </div></div>`;
    }

    const mkLi = (tag, i, str)=>{
      const links = listenLinks(str, item.title);
      const m = str.match(/^(.*?)\s*\((.*)\)\s*$/);
      const t = m ? m[1] : str, ar = m ? m[2] : item.title;
      return `<li><b>${tag}${i+1}</b> <button class="mx-play" data-kind="song" data-sub="${tag.toLowerCase()}" data-aid="${item.id}" data-anime="${escA(item.title)}" data-title="${escA(t)}" data-artist="${escA(ar)}" aria-label="Écouter">▶</button> ${str} <div class="listen-links" style="margin-left:0;"><a class="listen-link" href="${links.spotify}" target="_blank" rel="noopener">Spotify</a><a class="listen-link" href="${links.youtube}" target="_blank" rel="noopener">YouTube</a></div></li>`;
    };
    const baseT = x => x.toLowerCase().replace(/\s*\(.*\)\s*$/,'');
    const uniqSongs = (base, extra)=>{ const seen = new Set(base.map(baseT)); return base.concat(extra.filter(x=>!seen.has(baseT(x)))); };
    const ops = uniqSongs(item.openings, window.mxExtraSongs ? window.mxExtraSongs(item.title,'Opening') : []);
    const eds = uniqSongs(item.endings, window.mxExtraSongs ? window.mxExtraSongs(item.title,'Ending') : []);
    const opCol = ops.length ? ops.map((o,i)=> mkLi('OP', i, o)).join('') : '<li>Non renseigné</li>';
    const edCol = eds.length ? eds.map((o,i)=> mkLi('ED', i, o)).join('') : '<li>Non renseigné</li>';
    if(window.mxFillOst) window.mxFillOst(item);
    document.getElementById('detail-oped').innerHTML = `
      <div class="oped-col"><h4>Openings</h4><ul>${opCol}</ul></div>
      <div class="oped-col"><h4>Endings</h4><ul>${edCol}</ul></div>`;
  }

  document.getElementById('detail-chars').innerHTML = item.characters.map((c,i)=>`
    <div class="char-card" data-char-idx="${i}">
      <div class="char-avatar" role="img" aria-label="Portrait de ${c.name}" style="${c.image ? `background-image:url('${c.image}')` : `background:${GRAYS[i % GRAYS.length]}`}">${c.image ? '' : c.name[0]}</div>
      <div>
        <div class="char-name">${c.name}</div>
        <div class="char-role">${c.role}</div>
        <div class="char-desc">${c.desc}</div>
      </div>
    </div>`).join('');
  document.querySelectorAll('#detail-chars .char-card').forEach(el=>{
    el.addEventListener('click', ()=> openCharacterDetail(type, id, parseInt(el.dataset.charIdx)));
  });

  renderComments();
  if(window.mxResolveChars){
    const _it = item;
    const _ap = window.mxResolveChars(_it);
    Promise.resolve(_ap).then(()=>{ if(currentDetailKey===`${type}:${id}`) window.mxRefreshAvatars(_it); });
    window.mxRefreshAvatars(_it);
  }

  showLoadingBar();
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-detail').classList.add('active');
  window.scrollTo({top:0,left:0,behavior:'instant'});
  setTimeout(hideLoadingBar, 180);
  const _isA = type==='anime';
  document.getElementById('section-musicbtn').style.display = _isA ? '' : 'none';
  document.getElementById('section-eps').style.display = _isA ? '' : 'none';
  if(_isA && window.mxEpisodes) window.mxEpisodes(item);
}

const escA = t => String(t).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
function renderFavButton(){
  const btn = document.getElementById('detail-fav-btn');
  const fav = isFavorite(currentDetailKey);
  btn.textContent = fav ? '★' : '☆';
  btn.classList.toggle('active', fav);
  if(typeof renderTopBtn==='function') renderTopBtn();
}
document.getElementById('detail-fav-btn').addEventListener('click', ()=>{
  toggleFavorite(currentDetailKey);
  renderFavButton();
});

function renderRating(){
  const { avg, count } = avgRating(currentDetailKey);
  const userValue = myRating(currentDetailKey);
  const stars = [1,2,3,4,5].map(n=>
    `<button data-n="${n}" class="${n <= Math.round(avg) ? 'filled' : ''}">${n <= userValue ? '★' : (n <= Math.round(avg) ? '★' : '☆')}</button>`
  ).join('');
  const summary = count ? `${avg.toFixed(1)} / 5 · ${count} avis` : 'Pas encore de note';
  document.getElementById('detail-rating').innerHTML = `
    <div class="rating-stars">${stars}</div>
    <span class="rating-summary">${summary}</span>`;
  document.querySelectorAll('.rating-stars button').forEach(b=>{
    b.addEventListener('click', ()=>{
      setRating(currentDetailKey, parseInt(b.dataset.n));
      renderRating();
    });
  });
}

// ============== COMMENTS ==============
function renderComments(){
  const box = document.getElementById('comments-box');
  const list = comments[currentDetailKey] || [];
  let formHtml;
  if(currentUser){
    formHtml = `
      <form class="comment-form" id="comment-form">
        <textarea id="comment-text" placeholder="Partage ton avis sur cette série..." required></textarea>
        <input type="text" id="comment-hp" name="website" autocomplete="off" tabindex="-1" style="position:absolute; left:-9999px; opacity:0;" aria-hidden="true">
        <button type="submit" class="comment-submit">Publier</button>
      </form>`;
  } else {
    formHtml = `<div class="comment-locked">Connecte-toi pour laisser un commentaire.<button id="comment-login-trigger">Se connecter</button></div>`;
  }
  const listHtml = list.length
    ? list.map(c=>`
      <div class="comment-item">
        <div class="comment-head">
          <div class="comment-avatar">${escHtml(String(c.author||'?')[0].toUpperCase())}</div>
          <span class="comment-author">${escHtml(c.author)}</span>
          <span class="comment-time">${fmtWhen(c.ts)}</span>${(currentUser && (c.uid===currentUser.uid || (typeof isAdminUser==='function'&&isAdminUser()))) && c.id && c.id!=='tmp' ? `<button type="button" class="comment-del" data-cid="${escHtml(c.id)}" title="Supprimer" aria-label="Supprimer le commentaire">✕</button>` : ''}
        </div>
        <div class="comment-text">${escHtml(c.text)}</div>
      </div>`).join('')
    : '<p class="comment-empty">Aucun commentaire pour l\'instant — sois le premier à en écrire un.</p>';

  box.innerHTML = formHtml + '<div id="comments-list">' + listHtml + '</div>';

  const form = document.getElementById('comment-form');
  if(form){
    form.addEventListener('submit', (e)=>{
      e.preventDefault();
      if(isHoneypotFilled('comment-hp')) return;
      const text = document.getElementById('comment-text').value.trim();
      if(!text) return;
      addComment(currentDetailKey, text);
      renderComments();
    });
  }
  const trigger = document.getElementById('comment-login-trigger');
  if(trigger) trigger.addEventListener('click', ()=> openAuthModal());
}

// ============== QUIZ ==============
// Parties de 10/20 questions ou survie, chrono, combo, jokers, récap et record.
const QZ = { set: { mode:'mix', pool:'pop', len:'10', timer:'20' }, g: null, tmr: null };
try{ const s = JSON.parse(localStorage.getItem('mx_qz_set')||'null'); if(s) Object.assign(QZ.set, s); }catch(e){}
function qzSave(){ try{ localStorage.setItem('mx_qz_set', JSON.stringify(QZ.set)); }catch(e){} }
function qzBest(){ let b = 0; try{ b = +localStorage.getItem('mx_qz_best') || 0; }catch(e){} if(currentUser && (currentUser.bestScore||0) > b) b = currentUser.bestScore; return b; }
function qzShow(id){ ['qz-setup','qz-game','qz-end'].forEach(x=>{ const e = document.getElementById(x); if(e) e.style.display = x===id ? 'block' : 'none'; }); mxInGame('quiz', id==='qz-game'); }
function mxInGame(v, on){ const e = document.getElementById('view-'+v), was = e.classList.contains('ig'); e.classList.toggle('ig', on); if(was!==on && e.classList.contains('active')) window.scrollTo({top:0, behavior:'instant'}); }
function qzPaintSetup(){
  document.querySelectorAll('#qz-setup .qz-seg').forEach(seg=>{
    const k = seg.dataset.k; seg.querySelectorAll('button').forEach(b=> b.classList.toggle('on', b.dataset.v === String(QZ.set[k])));
  });
  const r = qzBest(); document.getElementById('qz-rec').textContent = r ? '🏆 Ton record : ' + r + ' points' : '';
}
document.querySelectorAll('#qz-setup .qz-seg').forEach(seg=> seg.addEventListener('click', e=>{
  const b = e.target.closest('button'); if(!b) return; QZ.set[seg.dataset.k] = b.dataset.v; qzSave(); qzPaintSetup();
}));
function qzEnter(){ if(!QZ.g){ qzPaintSetup(); qzShow('qz-setup'); } currentQuiz = currentQuiz || {}; }
function nextQuizQuestion(){ if(QZ.g) qzNext(); else qzEnter(); }

function allCharacters(){
  const list = [];
  ANIME.forEach((a,i)=> (a.characters||[]).forEach((c,ci)=> list.push({...c, anime:a.title, animeId:a.id, animeImage:a.image, genres:a.genres||[], pop:i<150, ci})));
  return list;
}
const qzShuf = arr => arr.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(v=>v[1]);
function qzStart(){
  const all = allCharacters().filter(c=> QZ.set.pool==='all' || c.pop);
  QZ.g = { pool: all, used: new Set(), n: 0, total: QZ.set.len==='survie' ? Infinity : +QZ.set.len, lives: QZ.set.len==='survie' ? 3 : 0,
    score: 0, ok: 0, combo: 0, bestCombo: 0, recap: [], fifty: 1, cur: null, answered: false };
  quizScore = 0; quizRound = 1;
  document.getElementById('quiz-score').textContent = '0';
  qzShow('qz-game'); qzNext();
}
function qzPickMode(){ const m = QZ.set.mode; if(m !== 'mix') return m; const r = Math.random(); return r < 0.4 ? 'visual' : r < 0.75 ? 'clue' : 'series'; }
function qzNext(){
  const g = QZ.g; if(!g) return;
  if(g.n >= g.total || (g.lives === 0 && QZ.set.len === 'survie' && g.n > 0)) return qzEnd();
  clearInterval(QZ.tmr);
  let mode = g.preMode || qzPickMode(); g.preMode = null;
  const usableFor = md => c => !g.used.has(c.anime+'|'+c.name) && (md==='clue' ? (c.desc||'').length > 25 : md==='series' ? !!c.image : true);
  const usable = usableFor(mode);
  let cands = g.pool.filter(usable);
  if(cands.length < 4){ mode = 'visual'; cands = g.pool.filter(c=> !g.used.has(c.anime+'|'+c.name)); }
  if(cands.length < 1){ return qzEnd(); }
  const answer = (g.preAns && cands.includes(g.preAns)) ? g.preAns : cands[Math.floor(Math.random()*cands.length)];
  g.preAns = null;
  g.used.add(answer.anime+'|'+answer.name);
  let options;
  if(mode === 'series'){
    // 4 séries : on choisit des séries du même genre pour que ce soit moins évident
    const same = qzShuf([...new Set(g.pool.filter(c=> c.anime!==answer.anime && c.genres.some(x=> answer.genres.includes(x))).map(c=>c.anime))]);
    const other = qzShuf([...new Set(g.pool.filter(c=> c.anime!==answer.anime).map(c=>c.anime))]);
    const wrong = [...new Set(same.slice(0,3).concat(other))].slice(0,3);
    options = qzShuf([answer.anime, ...wrong]).map(t=>({ name:t }));
  } else {
    const seen = new Set([answer.name]);
    const uniq = arr => arr.filter(c=> !seen.has(c.name) && seen.add(c.name));
    const sameSeries = qzShuf(g.pool.filter(c=> c.anime===answer.anime && c.name!==answer.name));
    const others = qzShuf(g.pool.filter(c=> c.anime!==answer.anime && c.genres.some(x=> answer.genres.includes(x))));
    let wrongs = mode==='visual' && !answer.image ? uniq(others).slice(0,3) : uniq(sameSeries).slice(0, mode==='visual' ? 2 : 3);
    wrongs = wrongs.concat(uniq(others).slice(0, 3 - wrongs.length));
    if(wrongs.length < 3) wrongs = wrongs.concat(uniq(qzShuf(g.pool)).slice(0, 3 - wrongs.length));
    options = qzShuf([answer, ...wrongs]);
  }
  g.cur = { answer, options, mode, t0: Date.now(), blur: 0, fiftyUsed: false, cost: 0 };
  g.answered = false; g.n++;
  currentQuiz = g.cur; quizRound = g.n;

  document.getElementById('quiz-stamp').classList.remove('show');
  document.getElementById('quiz-next').classList.remove('show');
  document.getElementById('qz-pts').textContent = '';
  document.getElementById('qz-prog').innerHTML = QZ.set.len==='survie' ? 'Question ' + g.n + ' · ' + '❤️'.repeat(g.lives) + '<span style="opacity:.25">' + '❤️'.repeat(3-g.lives) + '</span>' : 'Question ' + g.n + ' / ' + g.total;
  qzCombo();
  const visualWrap = document.getElementById('quiz-visual-wrap'), clueWrap = document.getElementById('quiz-clue-wrap'), src = document.getElementById('quiz-source');
  const ub = document.getElementById('quiz-unblur-btn');
  visualWrap.innerHTML = ''; clueWrap.innerHTML = '';
  if(mode === 'visual'){
    const img = answer.image || answer.animeImage;
    visualWrap.innerHTML = img ? `<div class="quiz-visual"><div class="quiz-blur-inner" id="quiz-blur-el" style="background-image:url('${escHtml(img)}'); background-position:center 20%;"></div></div>` : `<div class="quiz-visual"><div class="silhouette-shape"></div></div>`;
    ub.style.display = img ? '' : 'none'; ub.disabled = false;
    src.textContent = 'Personnage de : ' + answer.anime;
    qzQuestion('Qui est ce personnage ?');
  } else if(mode === 'clue'){
    ub.style.display = 'none';
    clueWrap.innerHTML = `<div class="quiz-clue">${escHtml(answer.desc)}</div>`;
    src.textContent = 'Personnage de : ' + answer.anime;
    qzQuestion('Qui est-ce ?');
  } else {
    ub.style.display = 'none';
    visualWrap.innerHTML = `<div class="quiz-visual qz-clear" style="background-image:url('${escHtml(answer.image)}')"></div>`;
    src.textContent = answer.name + (answer.role ? ' · ' + answer.role : '');
    qzQuestion('De quelle série vient ce personnage ?');
  }
  const fb = document.getElementById('qz-fifty'); fb.style.display = g.fifty > 0 ? '' : 'none'; fb.disabled = false;
  const optWrap = document.getElementById('quiz-options'); optWrap.innerHTML = '';
  options.forEach((opt,i)=>{
    const b = document.createElement('button'); b.className = 'quiz-opt'; b.type = 'button';
    b.innerHTML = '<kbd>' + (i+1) + '</kbd>' + escHtml(opt.name); b.dataset.name = opt.name;
    b.addEventListener('click', ()=> selectAnswer(opt, b));
    optWrap.appendChild(b);
  });
  // chrono
  const tl = +QZ.set.timer, bar = document.getElementById('qz-timer'), fill = document.getElementById('qz-timer-fill');
  bar.style.visibility = tl ? 'visible' : 'hidden'; fill.style.width = '100%'; fill.classList.remove('low');
  // le chrono ne démarre qu'une fois l'image affichée (sinon on perd des secondes sur un réseau lent)
  const cur = g.cur, img0 = mode === 'clue' ? '' : (mode === 'series' ? answer.image : (answer.image || answer.animeImage));
  let go = false;
  const startT = ()=>{ if(go || g.cur !== cur || g.answered) return; go = true; cur.t0 = Date.now();
    if(tl) QZ.tmr = setInterval(()=>{
      const left = tl - (Date.now() - cur.t0)/1000;
      fill.style.width = Math.max(0, left/tl*100) + '%'; fill.classList.toggle('low', left < tl*0.3);
      if(left <= 0){ clearInterval(QZ.tmr); selectAnswer(null, null); }
    }, 200);
  };
  if(img0){ const im = new Image(); im.onload = im.onerror = startT; im.src = img0; if(im.complete) startT(); setTimeout(startT, 2500); } else startT();
  // pré-choisit la question suivante et précharge son image
  if(g.n < g.total){
    const pm = qzPickMode(), pc = g.pool.filter(usableFor(pm));
    if(pc.length >= 4){ g.preMode = pm; g.preAns = pc[Math.floor(Math.random()*pc.length)];
      const pi = pm === 'clue' ? '' : (pm === 'series' ? g.preAns.image : (g.preAns.image || g.preAns.animeImage)); if(pi){ const x = new Image(); x.decoding = 'async'; x.src = pi; } }
  }
}
function qzQuestion(t){ let q = document.getElementById('qz-q'); if(!q){ q = document.createElement('div'); q.id = 'qz-q'; q.className = 'qz-q'; const st = document.querySelector('#qz-game .quiz-stage'); st.insertBefore(q, document.getElementById('quiz-visual-wrap')); } q.textContent = t; }
function qzMult(c){ return c >= 5 ? 2 : c >= 3 ? 1.5 : 1; }
function qzCombo(){ const g = QZ.g, el = document.getElementById('qz-combo'); if(!g) return; const m = qzMult(g.combo); el.textContent = g.combo >= 2 ? '🔥 ' + g.combo + (m > 1 ? ' · x' + m : '') : ''; el.classList.toggle('hot', m > 1); }
document.getElementById('quiz-unblur-btn').addEventListener('click', ()=>{
  const g = QZ.g; const el = document.getElementById('quiz-blur-el');
  if(!g || g.answered || !el || g.cur.blur >= 3) return;
  g.cur.blur++; g.cur.cost += 20;
  el.classList.remove('blur-lvl-1','blur-lvl-2','blur-lvl-3'); el.classList.add('blur-lvl-' + g.cur.blur);
  if(g.cur.blur >= 3) document.getElementById('quiz-unblur-btn').disabled = true;
});
document.getElementById('qz-fifty').addEventListener('click', ()=>{
  const g = QZ.g; if(!g || g.answered || g.fifty < 1 || g.cur.fiftyUsed) return;
  g.fifty--; g.cur.fiftyUsed = true; g.cur.cost += 30;
  const ans = g.cur.mode === 'series' ? g.cur.answer.anime : g.cur.answer.name;
  qzShuf([...document.querySelectorAll('#quiz-options .quiz-opt')].filter(b=> b.dataset.name !== ans)).slice(0,2).forEach(b=>{ b.disabled = true; b.classList.add('qz-off'); });
  document.getElementById('qz-fifty').disabled = true;
});
function selectAnswer(opt, btnEl){
  const g = QZ.g; if(!g || g.answered) return;
  g.answered = true; clearInterval(QZ.tmr);
  const cur = g.cur, ans = cur.mode === 'series' ? cur.answer.anime : cur.answer.name;
  const correct = !!opt && opt.name === ans;
  window.mxEvt && window.mxEvt('quiz', {ok: correct});
  document.querySelectorAll('#quiz-options .quiz-opt').forEach(b=>{ b.disabled = true; if(b.dataset.name === ans) b.classList.add('correct'); });
  if(!correct && btnEl) btnEl.classList.add('wrong');
  let pts = 0;
  if(correct){
    g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo); g.ok++;
    const tl = +QZ.set.timer, left = tl ? Math.max(0, tl - (Date.now()-cur.t0)/1000) : 0;
    pts = Math.max(30, Math.round((100 + (tl ? 50*left/tl : 0) - cur.cost) * qzMult(g.combo)));
  } else {
    g.combo = 0; if(g.lives > 0) g.lives--;
    try{ navigator.vibrate && navigator.vibrate(120); }catch(e){}
  }
  g.score += pts; quizScore = g.score;
  g.recap.push({ ok: correct, name: cur.answer.name, anime: cur.answer.anime, animeId: cur.answer.animeId, mode: cur.mode, timeout: !opt });
  const stamp = document.getElementById('quiz-stamp'); stamp.textContent = correct ? 'CORRECT' : (opt ? 'RATÉ' : 'TEMPS ÉCOULÉ'); stamp.classList.add('show');
  document.getElementById('qz-pts').textContent = correct ? '+' + pts + ' pts' + (qzMult(g.combo) > 1 ? ' (combo x' + qzMult(g.combo) + ')' : '') : (cur.mode==='series' ? (window.MX_LANG==='en'?'It was ':'C’était ') + ans : (window.MX_LANG==='en'?'It was ':'C’était ') + ans + ' (' + cur.answer.anime + ')');
  const blurEl = document.getElementById('quiz-blur-el'); if(blurEl) blurEl.classList.add('revealed');
  document.getElementById('quiz-unblur-btn').style.display = 'none'; document.getElementById('qz-fifty').style.display = 'none';
  document.getElementById('quiz-score').textContent = g.score;
  qzCombo();
  const last = g.n >= g.total || (QZ.set.len === 'survie' && g.lives === 0);
  const nx = document.getElementById('quiz-next'); nx.textContent = last ? 'Voir le résultat →' : 'Question suivante →'; nx.classList.add('show');
  if(QZ.set.len === 'survie') document.getElementById('qz-prog').innerHTML = 'Question ' + g.n + ' · ' + '❤️'.repeat(g.lives) + '<span style="opacity:.25">' + '❤️'.repeat(3-g.lives) + '</span>';
}
document.getElementById('quiz-next').addEventListener('click', ()=> qzNext());
function qzEnd(){
  const g = QZ.g; if(!g) return; clearInterval(QZ.tmr);
  const best = qzBest(), rec = g.score > best && g.score > 0;
  if(rec){ try{ localStorage.setItem('mx_qz_best', g.score); }catch(e){} if(currentUser){ currentUser.bestScore = g.score; savePersistentData(); } }
  const n = g.recap.length;
  document.getElementById('qz-end-score').textContent = g.score + ' points';
  document.getElementById('qz-end-rec').textContent = rec ? '🏆 Nouveau record !' : (best ? 'Record : ' + best + ' points' : '');
  document.getElementById('qz-end-rec').classList.toggle('on', rec);
  const pct = n ? g.ok/n : 0;
  const verdict = pct >= .9 ? 'Encyclopédie vivante 👑' : pct >= .7 ? 'Très solide !' : pct >= .4 ? 'Pas mal du tout.' : 'Il va falloir regarder plus d’animés 😄';
  document.getElementById('qz-end-stats').innerHTML = '<div><b>' + g.ok + '/' + n + '</b>bonnes réponses</div><div><b>' + g.bestCombo + '</b>meilleur combo</div><div><b>' + Math.round(pct*100) + '%</b>' + verdict + '</div>';
  document.getElementById('qz-recap').innerHTML = g.recap.map((r,i)=> '<li class="' + (r.ok?'ok':'ko') + '"><button type="button" data-id="' + escHtml(r.animeId) + '"><span>' + (r.ok?'✓':'✗') + '</span><b>' + escHtml(r.name) + '</b><small>' + escHtml(r.anime) + '</small></button></li>').join('');
  QZ.last = g; QZ.g = null; currentQuiz = null;
  qzShow('qz-end');
}
document.getElementById('qz-recap').addEventListener('click', e=>{ const b = e.target.closest('button[data-id]'); if(b) openDetail(b.dataset.id, 'anime'); });
document.getElementById('qz-start').addEventListener('click', qzStart);
document.getElementById('qz-again').addEventListener('click', qzStart);
document.getElementById('qz-settings').addEventListener('click', ()=>{ qzPaintSetup(); qzShow('qz-setup'); });
document.getElementById('qz-quit').addEventListener('click', ()=>{ clearInterval(QZ.tmr); if(QZ.g && QZ.g.recap.length) qzEnd(); else { QZ.g = null; qzPaintSetup(); qzShow('qz-setup'); } });
document.getElementById('qz-share').addEventListener('click', async ()=>{
  const g = QZ.last; if(!g) return;
  const txt = 'ANIMEDEX — Devine qui est-ce\n' + g.score + ' points · ' + g.ok + '/' + g.recap.length + ' · combo ' + g.bestCombo + '\n' + g.recap.map(r=> r.ok ? '🟩' : '🟥').join('') + '\n' + location.origin + (window.MX_LANG==='en'?'/en':'') + '/quiz';
  try{ if(navigator.share){ await navigator.share({ text: txt }); return; } }catch(e){ if(e && e.name === 'AbortError') return; }
  try{ await navigator.clipboard.writeText(txt); const b = document.getElementById('qz-share'); b.textContent = 'Copié ✓'; setTimeout(()=> b.textContent = 'Partager mon score', 1800); }catch(e){}
});
document.addEventListener('keydown', e=>{
  const v = document.getElementById('view-quiz'); if(!v || !v.classList.contains('active') || !QZ.g) return;
  const tag = (e.target.tagName||'').toLowerCase(); if(tag === 'input' || tag === 'textarea') return;
  if(/^[1-4]$/.test(e.key) && !QZ.g.answered){ const b = document.querySelectorAll('#quiz-options .quiz-opt')[+e.key-1]; if(b && !b.disabled) b.click(); }
  else if(e.key === 'Enter' && QZ.g.answered){ e.preventDefault(); qzNext(); }
});

// ============== AUTH ==============
const modalOverlay = document.getElementById('modal-overlay');
const modalClose = document.getElementById('modal-close');
const formError = document.getElementById('form-error');

modalClose.addEventListener('click', ()=> modalOverlay.classList.remove('show'));
modalOverlay.addEventListener('click', (e)=>{ if(e.target === modalOverlay) modalOverlay.classList.remove('show'); });

document.querySelectorAll('.modal-tab').forEach(tab=>{
  tab.addEventListener('click', ()=>{
    document.querySelectorAll('.modal-tab').forEach(t=>t.classList.remove('active'));
    tab.classList.add('active');
    formError.classList.remove('show');
    const isLogin = tab.dataset.tab === 'login';
    document.getElementById('login-form').style.display = isLogin ? 'block' : 'none';
    document.getElementById('signup-form').style.display = isLogin ? 'none' : 'block';
  });
});
function showError(msg){ formError.textContent = msg; formError.classList.add('show'); }

// ---- Google Sign-In (RÉEL — via Google Identity Services) ----
const GOOGLE_CLIENT_ID = '923257785065-uf1tf5c9oqgf5m2h7gbsiksm70f13oei.apps.googleusercontent.com';

function decodeJwt(token){
  const payload = token.split('.')[1];
  const json = decodeURIComponent(
    atob(payload.replace(/-/g,'+').replace(/_/g,'/'))
      .split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
  );
  return JSON.parse(json);
}
async function handleGoogleCredential(response){
  formError.classList.remove('show');
  try{
    await waitForFirebase();
    await window.fbAuth.google(response.credential);
    closeAndRefreshAuth();
  }catch(e){ showError('Connexion Google impossible pour le moment. Réessaie.'); }
}
function initGoogleSignIn(attempt){
  attempt = attempt || 0;
  if(!document.getElementById('gsi-js')){ const g = document.createElement('script'); g.id = 'gsi-js'; g.src = 'https://accounts.google.com/gsi/client'; g.async = true; document.head.appendChild(g); }
  if(!(window.google && window.google.accounts && window.google.accounts.id)){
    if(attempt < 50) setTimeout(()=> initGoogleSignIn(attempt+1), 200);
    return;
  }
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: handleGoogleCredential });
  const container = document.getElementById('google-signin-btn');
  if(container){
    google.accounts.id.renderButton(container, { theme:'outline', size:'large', width:300, text:'continue_with', shape:'rectangular' });
    googleButtonRendered = true;
  }
}
let googleButtonRendered = false;
function openAuthModal(){
  formError.classList.remove('show');
  modalOverlay.classList.add('show');
  if(!googleButtonRendered) initGoogleSignIn();
}

function authErr(e){
  const c = (e && e.code) || '';
  if(c==='auth/email-already-in-use') return 'Un compte existe déjà avec cet e-mail. Utilise l\'onglet Connexion.';
  if(c==='auth/invalid-email') return 'Adresse e-mail invalide.';
  if(c==='auth/weak-password') return 'Mot de passe trop court (6 caractères minimum).';
  if(c==='auth/too-many-requests') return 'Trop d\'essais. Réessaie dans quelques minutes.';
  if(c==='auth/network-request-failed') return 'Pas de connexion internet.';
  return 'Identifiants incorrects, ou compte inexistant.';
}
function setBusy(form, on){ const b = form.querySelector('.form-submit'); if(b){ b.disabled = on; b.style.opacity = on ? .6 : 1; } }
document.getElementById('signup-form').addEventListener('submit', async (e)=>{
  e.preventDefault();
  if(isHoneypotFilled('signup-hp')) return;
  const form = e.target;
  const name = document.getElementById('signup-name').value.trim().replace(/\s+/g,' ').slice(0,30);
  const email = document.getElementById('signup-email').value.trim().toLowerCase();
  const pass = document.getElementById('signup-pass').value;
  if(!name || !email || pass.length < 6){ showError('Merci de remplir tous les champs (mot de passe : 6 caractères min).'); return; }
  setBusy(form, true);
  try{
    await waitForFirebase();
    const user = await window.fbAuth.signup(email, pass, name);
    try{ await window.fbUserSet(user.uid, { name, favorites: [], created: Date.now() }); }catch(err){}
    // ancien compte avec le même e-mail et le même mot de passe ? on récupère ses données
    try{ const r = await (await fetch('/api/account?a=legacy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:email,pass})})).json(); if(r.ok&&r.proof){ await applyAuthNow(); await claimLegacy(r.proof); } }catch(err){}
    closeAndRefreshAuth();
    try{ showToast('Bienvenue '+name+' !','Un e-mail de confirmation t\'a été envoyé.'); }catch(err){}
  }catch(err){ showError(authErr(err)); }
  setBusy(form, false);
});
async function applyAuthNow(){ for(let i=0;i<30 && !(currentUser && currentUser.uid===window.fbUid);i++) await new Promise(r=>setTimeout(r,100)); }
let legacyPending = null;
document.getElementById('login-form').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const form = e.target;
  const idVal = document.getElementById('login-id').value.trim().toLowerCase();
  const pass = document.getElementById('login-pass').value;
  const npRow = document.getElementById('login-newpass-row');
  setBusy(form, true);
  try{
    await waitForFirebase();
    // 2e étape : ancien compte avec mot de passe trop court -> nouveau mot de passe
    if(legacyPending && npRow.style.display !== 'none'){
      const np = document.getElementById('login-newpass').value;
      if(np.length < 6){ showError('Choisis un nouveau mot de passe d\'au moins 6 caractères.'); setBusy(form,false); return; }
      await migrateLegacy(legacyPending, np);
      return;
    }
    if(idVal.includes('@')){
      try{ await window.fbAuth.login(idVal, pass); closeAndRefreshAuth(); setBusy(form,false); return; }
      catch(err){ if(err && err.code==='auth/too-many-requests'){ showError(authErr(err)); setBusy(form,false); return; } }
    }
    // ancien compte (avant la mise à jour de sécurité) ?
    const r = await (await fetch('/api/account?a=legacy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:idVal,pass})})).json();
    if(!r.ok){ showError(r.error || 'Identifiants incorrects, ou compte inexistant.'); setBusy(form,false); return; }
    if(r.claimed){
      try{ await window.fbAuth.login(r.email, pass); closeAndRefreshAuth(); }
      catch(err){ showError('Ton compte a été modernisé : connecte-toi avec ton e-mail ('+r.email.replace(/^(.).*(@.*)$/,'$1…$2')+'). Mot de passe oublié ? Utilise le lien ci-dessous.'); }
      setBusy(form,false); return;
    }
    legacyPending = { email: r.email, name: r.name, proof: r.proof, pass };
    if(r.short){
      npRow.style.display = '';
      showError('Sécurité renforcée : choisis un nouveau mot de passe (6 caractères minimum) pour finaliser ton compte.');
      document.getElementById('login-submit').textContent = 'Valider mon nouveau mot de passe';
      document.getElementById('login-newpass').focus();
      setBusy(form,false); return;
    }
    await migrateLegacy(legacyPending, pass);
  }catch(err){ showError(authErr(err)); }
  setBusy(form,false);
});
async function migrateLegacy(lp, newPass){
  const form = document.getElementById('login-form');
  try{
    let u;
    try{ u = await window.fbAuth.signup(lp.email, newPass, lp.name); }
    catch(err){ if(err && err.code==='auth/email-already-in-use'){ u = (await window.fbAuth.login(lp.email, newPass)).user; } else throw err; }
    try{ await window.fbUserSet(u.uid, { name: lp.name, favorites: [] }); }catch(err){}
    await applyAuthNow();
    await claimLegacy(lp.proof);
    legacyPending = null;
    document.getElementById('login-newpass-row').style.display = 'none';
    document.getElementById('login-submit').textContent = 'Se connecter';
    closeAndRefreshAuth();
    try{ showToast('Compte sécurisé ✅','Ton compte est passé sur le nouveau système de connexion. Connecte-toi désormais avec ton e-mail.'); }catch(e){}
  }catch(err){ showError(authErr(err)); }
  setBusy(form,false);
}
document.getElementById('login-forgot').addEventListener('click', async ()=>{
  const email = document.getElementById('login-id').value.trim().toLowerCase();
  if(!email.includes('@')){ showError('Écris ton adresse e-mail dans le champ « E-mail », puis clique à nouveau sur « Mot de passe oublié ? ».'); return; }
  try{ await waitForFirebase(); await window.fbAuth.reset(email); }catch(e){}
  showError('Si un compte existe avec cette adresse, un e-mail pour choisir un nouveau mot de passe vient d\'être envoyé.');
});
function closeAndRefreshAuth(){
  modalOverlay.classList.remove('show');
  document.getElementById('login-form').reset();
  document.getElementById('signup-form').reset();
  renderAuthArea();
  if(currentDetailKey){ renderComments(); renderFavButton(); renderRating(); }
  refreshAnime(); refreshManga();
}
function bindOpenAuth(){
  const btn = document.getElementById('open-auth');
  if(btn) btn.addEventListener('click', ()=>{ formError.classList.remove('show'); openAuthModal(); });
}
function renderAuthArea(){
  const area = document.getElementById('auth-area');
  if(currentUser){
    area.innerHTML = `
      <div class="user-chip">
        <div class="avatar" id="profile-avatar-btn" style="cursor:pointer;">${currentUser.name[0].toUpperCase()}</div>
        <span class="uname" id="profile-name-btn" style="cursor:pointer;">${currentUser.name}</span>
        <button class="btn-logout" id="logout-btn">Déconnexion</button>
      </div>`;
    document.getElementById('profile-avatar-btn').addEventListener('click', openProfile);
    document.getElementById('profile-name-btn').addEventListener('click', openProfile);
    document.getElementById('logout-btn').addEventListener('click', ()=>{
      currentUser = null; accounts = {}; userFavorites = {};
      forgetSession();
      favOnlyAnime = false; favOnlyManga = false;
      renderAuthArea();
      if(currentDetailKey){ renderComments(); renderFavButton(); renderRating(); }
      refreshAnime(); refreshManga();
    });
  } else {
    area.innerHTML = `<button class="btn-auth" id="open-auth">Se connecter</button>`;
    bindOpenAuth();
  }
}
bindOpenAuth();

// ============== IMPOSTER / UNDERCOVER ==============
function gameNames(){ try{ return JSON.parse(localStorage.getItem('mx_game_names')||'[]') || []; }catch(e){ return []; } }
function saveGameNames(list){ try{ localStorage.setItem('mx_game_names', JSON.stringify(list.slice(0,12))); }catch(e){} }
function readNames(sel){ const inputs = Array.from(document.querySelectorAll(sel)); const typed = inputs.map(i=> i.value.trim().slice(0,20)); const keep = gameNames(); typed.forEach((v,i)=>{ if(v) keep[i] = v; }); saveGameNames(keep); return typed.map((v,i)=> v || `Joueur ${i+1}`); }
const gEsc = t => String(t==null?'':t).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const IMPOSTER_PAIRS = {
  personnages: [
    ['Naruto Uzumaki','Sasuke Uchiha'], ['Monkey D. Luffy','Portgas D. Ace'], ['Son Goku','Vegeta'],
    ['Light Yagami','L'], ['Eren Jaeger','Levi Ackerman'], ['Izuku Midoriya','Katsuki Bakugo'],
    ['Tanjiro Kamado','Zenitsu Agatsuma'], ['Yuji Itadori','Megumi Fushiguro'], ['Denji','Power'],
    ['Gon Freecss','Killua Zoldyck'], ['Edward Elric','Alphonse Elric'], ['Ichigo Kurosaki','Renji Abarai'],
    ['Saitama','Genos'], ['Ken Kaneki','Touka Kirishima'], ['Guts','Griffith'],
    ['Lelouch Lamperouge','Suzaku Kururugi'], ['Thorfinn','Askeladd'], ['Loid Forger','Yor Forger'],
    ['Satoru Gojo','Suguru Geto'], ['Natsu Dragneel','Gray Fullbuster']
  ],
  series: [
    ['Naruto','Boruto'], ['One Piece','One Punch Man'], ['Death Note','Monster'],
    ["L'Attaque des Titans",'Demon Slayer'], ['My Hero Academia','Jujutsu Kaisen'],
    ['Dragon Ball Z','Bleach'], ['Hunter x Hunter','Fairy Tail'],
    ['Fullmetal Alchemist: Brotherhood','Code Geass'], ['Tokyo Revengers','Tokyo Ghoul'],
    ['Chainsaw Man','Jujutsu Kaisen'], ['Vinland Saga','Berserk'], ['Spy x Family','One Punch Man'],
    ['Sword Art Online','Re:Zero'], ['Haikyu!!','Blue Lock'], ['Black Clover','Fairy Tail'],
    ['Steins;Gate','Death Note'], ['Mob Psycho 100','One Punch Man']
  ]
};

let imp = {
  playersCount: 5, underCount: 1, whiteEnabled: false, category: 'personnages',
  players: [], revealIndex: 0, phase: 'setup'
};

function impRenderNameInputs(){
  const wrap = document.getElementById('imp-name-inputs');
  const existing = wrap.querySelectorAll('input').length;
  if(existing === imp.playersCount) return;
  wrap.innerHTML = '';
  for(let i=0;i<imp.playersCount;i++){
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = `Joueur ${i+1}`; input.value = (gameNames()[i] || ''); input.maxLength = 20;
    input.dataset.idx = i;
    wrap.appendChild(input);
  }
}
function impMaxUndercover(){ return Math.max(1, Math.floor(imp.playersCount/3)); }
function impUpdateSetupUI(){
  document.getElementById('imp-players-count').textContent = imp.playersCount;
  document.getElementById('imp-under-count').textContent = imp.underCount;
  impRenderNameInputs();
}
document.getElementById('imp-players-plus').addEventListener('click', ()=>{
  if(imp.playersCount < 12){ imp.playersCount++; if(imp.underCount > impMaxUndercover()) imp.underCount = impMaxUndercover(); impUpdateSetupUI(); }
});
document.getElementById('imp-players-minus').addEventListener('click', ()=>{
  if(imp.playersCount > 3){ imp.playersCount--; if(imp.underCount > impMaxUndercover()) imp.underCount = impMaxUndercover(); impUpdateSetupUI(); }
});
document.getElementById('imp-under-plus').addEventListener('click', ()=>{
  if(imp.underCount < impMaxUndercover()){ imp.underCount++; impUpdateSetupUI(); }
});
document.getElementById('imp-under-minus').addEventListener('click', ()=>{
  if(imp.underCount > 1){ imp.underCount--; impUpdateSetupUI(); }
});
document.getElementById('imp-white-toggle').addEventListener('click', (e)=>{
  imp.whiteEnabled = !imp.whiteEnabled;
  e.target.textContent = imp.whiteEnabled ? 'Activé' : 'Désactivé';
  e.target.classList.toggle('active', imp.whiteEnabled);
});
document.querySelectorAll('#imp-category-chips .chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#imp-category-chips .chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    imp.category = chip.dataset.cat;
  });
});
impUpdateSetupUI();

function shuffle(arr){ return arr.map(v=>[Math.random(),v]).sort((a,b)=>a[0]-b[0]).map(v=>v[1]); }
// Paires de mots : les paires choisies à la main + des paires générées à partir du catalogue
// (deux personnages principaux d'une même série, ou deux séries très proches), sans répétition.
const impUsed = new Set();
function impPickPair(cat){
  let cands = IMPOSTER_PAIRS[cat].slice();
  try{
    const top = ANIME.slice(0,150);
    if(cat === 'personnages'){
      top.forEach(a=>{ const m = (a.characters||[]).filter(c=> /principal/i.test(c.role||'') && c.name.length < 28); if(m.length >= 2) cands.push([m[0].name, m[1].name]); });
    } else {
      for(let k=0;k<40;k++){ const a = top[Math.floor(Math.random()*top.length)], b = top[Math.floor(Math.random()*top.length)];
        if(a && b && a.id !== b.id && (a.genres||[]).filter(g=> (b.genres||[]).includes(g)).length >= 2) cands.push([a.title, b.title]); }
    }
  }catch(e){}
  let fresh = cands.filter(p=> !impUsed.has(p[0]+'|'+p[1]));
  if(!fresh.length){ impUsed.clear(); fresh = cands; }
  const pair = fresh[Math.floor(Math.random()*fresh.length)];
  impUsed.add(pair[0]+'|'+pair[1]);
  return Math.random() < .5 ? pair : [pair[1], pair[0]];
}
imp.scores = {};

document.getElementById('imp-start').addEventListener('click', ()=>{
  const names = readNames('#imp-name-inputs input');
  const pair = impPickPair(imp.category);
  const civilWord = pair[0], underWord = pair[1];

  let roles = [];
  for(let i=0;i<imp.underCount;i++) roles.push('undercover');
  if(imp.whiteEnabled) roles.push('white');
  while(roles.length < imp.playersCount) roles.push('civil');
  roles = shuffle(roles);

  imp.players = names.map((name,i)=>({
    name, role: roles[i],
    word: roles[i]==='civil' ? civilWord : roles[i]==='undercover' ? underWord : null,
    alive: true
  }));
  imp.civilWord = civilWord;
  imp.revealIndex = 0;

  document.getElementById('imp-setup').style.display = 'none';
  document.getElementById('imp-reveal').style.display = 'block';
  impShowRevealCard();
});

function impShowRevealCard(){
  const p = imp.players[imp.revealIndex];
  document.getElementById('imp-reveal-progress').innerHTML = `Joueur <b>${imp.revealIndex+1}</b> / ${imp.players.length}`;
  document.getElementById('imp-pass-name').textContent = `Passe le téléphone à ${p.name}`;
  impTalk(false);
  document.getElementById('imp-reveal-btn').style.display = 'inline-block';
  document.getElementById('imp-word-box').style.display = 'none';
  document.getElementById('imp-hide-next').style.display = 'none';
}
document.getElementById('imp-reveal-btn').addEventListener('click', ()=>{
  const p = imp.players[imp.revealIndex];
  const box = document.getElementById('imp-word-box');
  if(p.role === 'white'){
    box.innerHTML = `<span class="imp-word-hint">Tu es Mr. White</span>Tu n'as pas de mot. Improvise et essaie de te fondre dans la discussion !`;
  } else {
    const hint = p.role === 'undercover' ? 'Ton mot' : 'Ton mot';
    box.innerHTML = `<span class="imp-word-hint">${hint}</span>${gEsc(p.word)}`;
  }
  box.style.display = 'block';
  document.getElementById('imp-reveal-btn').style.display = 'none';
  document.getElementById('imp-hide-next').style.display = 'inline-block';
});
document.getElementById('imp-hide-next').addEventListener('click', ()=>{
  imp.revealIndex++;
  if(imp.revealIndex < imp.players.length){
    impShowRevealCard();
  } else {
    document.getElementById('imp-reveal').style.display = 'none';
    impTalk(true);
  }
});
// Phase de discussion : ordre de parole + minuteur optionnel, puis vote
let impTalkTimer = null;
function impTalk(on){
  let box = document.getElementById('imp-talk');
  if(!box){
    box = document.createElement('div'); box.id = 'imp-talk'; box.className = 'quiz-wrap'; box.style.cssText = 'max-width:560px; display:none;';
    box.innerHTML = '<div class="g-card"><div class="qz-l">Tour de parole</div><p class="g-sub">Chacun décrit son mot en une phrase, sans le dire, dans cet ordre :</p><ol class="g-order" id="imp-talk-order"></ol>' +
      '<div class="qz-l" style="margin-top:18px">Minuteur de discussion</div><div class="qz-seg" id="imp-talk-tm"><button type="button" data-s="60">1 min</button><button type="button" data-s="120">2 min</button><button type="button" data-s="180">3 min</button></div>' +
      '<div class="g-clock" id="imp-talk-clock"></div><button type="button" class="qz-go" id="imp-talk-vote" style="margin-top:16px">Passer au vote</button></div>';
    const v = document.getElementById('imp-vote'); v.parentNode.insertBefore(box, v);
    box.querySelector('#imp-talk-tm').addEventListener('click', e=>{ const b = e.target.closest('button'); if(!b) return;
      box.querySelectorAll('#imp-talk-tm button').forEach(x=> x.classList.toggle('on', x===b));
      clearInterval(impTalkTimer); const end = Date.now() + (+b.dataset.s)*1000, clk = document.getElementById('imp-talk-clock');
      const tick = ()=>{ const left = Math.max(0, Math.round((end-Date.now())/1000)); clk.textContent = Math.floor(left/60)+':'+String(left%60).padStart(2,'0'); clk.classList.toggle('low', left <= 10);
        if(left <= 0){ clearInterval(impTalkTimer); clk.textContent = '⏰ Temps écoulé : votez !'; try{ navigator.vibrate && navigator.vibrate([200,100,200]); }catch(e){} } };
      tick(); impTalkTimer = setInterval(tick, 250); });
    box.querySelector('#imp-talk-vote').addEventListener('click', ()=>{ clearInterval(impTalkTimer); impTalk(false);
      document.getElementById('imp-vote').style.display = 'block'; document.getElementById('imp-elim-reveal').style.display = 'none'; impRenderVoteList(); });
  }
  clearInterval(impTalkTimer);
  box.style.display = on ? 'block' : 'none';
  if(!on) return;
  // on évite que Mr. White commence (il n'a pas de mot)
  let alive = imp.players.filter(p=>p.alive), start;
  do{ start = Math.floor(Math.random()*alive.length); }while(alive.length > 1 && alive[start].role === 'white' && Math.random() < .95);
  const order = alive.slice(start).concat(alive.slice(0,start));
  document.getElementById('imp-talk-order').innerHTML = order.map(p=> '<li>'+gEsc(p.name)+'</li>').join('');
  document.getElementById('imp-talk-clock').textContent = '';
  box.querySelectorAll('#imp-talk-tm button').forEach(x=> x.classList.remove('on'));
}

function impRenderVoteList(){
  const list = document.getElementById('imp-players-list');
  list.innerHTML = '';
  imp.players.filter(p=>p.alive).forEach(p=>{
    const row = document.createElement('div');
    row.className = 'imp-player-row';
    row.innerHTML = `<span>${gEsc(p.name)}</span><button>Éliminer</button>`;
    row.querySelector('button').addEventListener('click', ()=> impEliminate(p));
    list.appendChild(row);
  });
  const whiteAlive = imp.whiteEnabled && imp.players.find(p=>p.role==='white' && p.alive);
  document.getElementById('imp-white-guess-wrap').style.display = whiteAlive ? 'block' : 'none';
}

function impEliminate(player){
  player.alive = false;
  const roleLabel = player.role === 'civil' ? 'Civil' : player.role === 'undercover' ? 'Undercover' : 'Mr. White';
  const reveal = document.getElementById('imp-elim-reveal');
  reveal.style.display = 'block';
  reveal.innerHTML = `<b>${gEsc(player.name)} était : ${roleLabel}</b>${player.word ? 'Mot : ' + gEsc(player.word) : "N'avait pas de mot"}`;

  const win = impCheckWin();
  if(win){
    impShowResult(win);
  } else {
    // nouveau tour de parole avant le vote suivant
    document.getElementById('imp-vote').style.display = 'none';
    impTalk(true);
    const t = document.querySelector('#imp-talk .g-sub'); if(t) t.innerHTML = '<b>' + gEsc(player.name) + ' était ' + roleLabel + '.</b> Nouveau tour de parole :';
  }
}
document.getElementById('imp-white-guess-btn').addEventListener('click', ()=>{
  impShowResult('white');
});

function impCheckWin(){
  const alive = imp.players.filter(p=>p.alive);
  const aliveUndercover = alive.filter(p=>p.role==='undercover').length;
  const aliveWhite = alive.filter(p=>p.role==='white').length;
  const aliveCivil = alive.filter(p=>p.role==='civil').length;
  if(aliveUndercover === 0 && aliveWhite === 0) return 'civil';
  if(aliveUndercover + aliveWhite >= aliveCivil) return 'infiltres';
  return null;
}

function impShowResult(winner){
  window.mxEvt && window.mxEvt('imp', {winner: winner});
  document.getElementById('imp-vote').style.display = 'none';
  document.getElementById('imp-result').style.display = 'block';
  const banner = document.getElementById('imp-result-banner');
  if(winner === 'civil') banner.textContent = 'Les Civils gagnent !';
  else if(winner === 'white') banner.textContent = 'Mr. White gagne !';
  else banner.textContent = 'Les infiltrés gagnent !';

  const recap = document.getElementById('imp-recap');
  recap.innerHTML = imp.players.map(p=>{
    const roleLabel = p.role === 'civil' ? 'Civil' : p.role === 'undercover' ? 'Undercover' : 'Mr. White';
    return `<div class="imp-recap-row"><span>${gEsc(p.name)}${p.word ? ' — ' + gEsc(p.word) : ''}</span><span class="role-tag">${roleLabel}</span></div>`;
  }).join('');
  // points cumulés sur la soirée (mêmes prénoms)
  imp.players.forEach(p=>{
    const won = (winner === 'civil' && p.role === 'civil') || (winner === 'infiltres' && p.role === 'undercover') || (winner === 'white' && p.role === 'white');
    const pts = !won ? 0 : p.role === 'civil' ? 2 : p.role === 'undercover' ? 5 : 6;
    imp.scores[p.name] = (imp.scores[p.name] || 0) + pts; p.gain = pts;
  });
  const board = Object.keys(imp.scores).filter(n=> imp.players.some(p=>p.name===n)).sort((a,b)=> imp.scores[b]-imp.scores[a]);
  recap.innerHTML += '<div class="qz-l" style="margin-top:20px">Classement de la soirée</div>' + board.map((n,i)=>{ const p = imp.players.find(x=>x.name===n); return `<div class="imp-recap-row"><span>${i+1}. ${gEsc(n)}</span><span class="role-tag">${imp.scores[n]} pts${p && p.gain ? ' (+'+p.gain+')' : ''}</span></div>`; }).join('');
  let again = document.getElementById('imp-again');
  if(!again){ again = document.createElement('button'); again.id = 'imp-again'; again.className = 'form-submit'; again.style.cssText = 'max-width:260px; margin:22px auto 0; display:block;'; again.textContent = 'Nouvelle manche (mêmes joueurs)';
    const rs = document.getElementById('imp-restart'); rs.parentNode.insertBefore(again, rs); rs.textContent = 'Changer les réglages'; rs.classList.add('back-btn'); rs.classList.remove('form-submit');
    again.addEventListener('click', ()=>{ document.getElementById('imp-result').style.display = 'none'; document.getElementById('imp-setup').style.display = 'block'; document.getElementById('imp-start').click(); }); }
}

function quitImposterLocal(){
  ['imp-reveal','imp-vote','imp-result'].forEach(id=> document.getElementById(id).style.display = 'none');
  impTalk(false);
  document.getElementById('imp-setup').style.display = 'block';
}
document.getElementById('imp-restart').addEventListener('click', quitImposterLocal);
document.getElementById('imp-quit-reveal-btn').addEventListener('click', quitImposterLocal);
document.getElementById('imp-quit-vote-btn').addEventListener('click', quitImposterLocal);

// ============== IMPOSTER ONLINE (multijoueur, via Firebase) ==============
document.getElementById('imp-mode-local').addEventListener('click', ()=>{
  document.getElementById('imp-mode-local').classList.add('active');
  document.getElementById('imp-mode-online').classList.remove('active');
  document.getElementById('imp-local-mode').style.display = 'block';
  document.getElementById('imp-online-mode').style.display = 'none';
});
document.getElementById('imp-mode-online').addEventListener('click', ()=>{
  document.getElementById('imp-mode-online').classList.add('active');
  document.getElementById('imp-mode-local').classList.remove('active');
  document.getElementById('imp-local-mode').style.display = 'none';
  document.getElementById('imp-online-mode').style.display = 'block';
});

document.getElementById('imp-on-tab-create').addEventListener('click', ()=>{
  document.getElementById('imp-on-tab-create').classList.add('active');
  document.getElementById('imp-on-tab-join').classList.remove('active');
  document.getElementById('imp-on-create-form').style.display = 'block';
  document.getElementById('imp-on-join-form').style.display = 'none';
});
document.getElementById('imp-on-tab-join').addEventListener('click', ()=>{
  document.getElementById('imp-on-tab-join').classList.add('active');
  document.getElementById('imp-on-tab-create').classList.remove('active');
  document.getElementById('imp-on-join-form').style.display = 'block';
  document.getElementById('imp-on-create-form').style.display = 'none';
});

let onImpUnderCount = 1;
let onImpWhiteEnabled = false;
let onImpCategory = 'personnages';
document.getElementById('imp-on-under-plus').addEventListener('click', ()=>{
  if(onImpUnderCount < 3){ onImpUnderCount++; document.getElementById('imp-on-under-count').textContent = onImpUnderCount; }
});
document.getElementById('imp-on-under-minus').addEventListener('click', ()=>{
  if(onImpUnderCount > 1){ onImpUnderCount--; document.getElementById('imp-on-under-count').textContent = onImpUnderCount; }
});
document.getElementById('imp-on-white-toggle').addEventListener('click', (e)=>{
  onImpWhiteEnabled = !onImpWhiteEnabled;
  e.target.textContent = onImpWhiteEnabled ? 'Activé' : 'Désactivé';
  e.target.classList.toggle('active', onImpWhiteEnabled);
});
document.querySelectorAll('#imp-on-category-chips .chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#imp-on-category-chips .chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    onImpCategory = chip.dataset.cat;
  });
});

let onlineRoomCode = null;
let onlinePlayerId = null;
let onlineIsHost = false;
let onlineUnsub = null;
let onlineRoomData = null;
let onlineHasRevealed = false;
let onlineHasVotedThisRound = false;
let onlineLastVotingSnapshotRound = -1;

function genRoomCode(){
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for(let i=0;i<5;i++) s += chars[Math.floor(Math.random()*chars.length)];
  return s;
}
function genPlayerId(){ return Math.random().toString(36).slice(2,10); }

function showOnlineError(msg){
  const el = document.getElementById('imp-on-error');
  el.textContent = msg;
  el.classList.add('show');
}

document.getElementById('imp-on-create-btn').addEventListener('click', async ()=>{
  const name = document.getElementById('imp-on-host-name').value.trim();
  if(!name){ showOnlineError('Entre ton nom.'); return; }
  document.getElementById('imp-on-error').classList.remove('show');
  onlinePlayerId = genPlayerId();
  onlineIsHost = true;
  const code = genRoomCode();
  const roomDoc = {
    hostId: onlinePlayerId,
    category: onImpCategory,
    underCount: onImpUnderCount,
    whiteEnabled: onImpWhiteEnabled,
    status: 'lobby',
    players: [{ id: onlinePlayerId, name, role: null, word: null, alive: true }],
    civilWord: null,
    votes: {},
    votingRound: 0,
    lastEliminated: null,
    winner: null,
    createdAt: Date.now()
  };
  await waitForFirebase();
  await window.fbCreateRoom(code, roomDoc);
  onlineRoomCode = code;
  subscribeToRoom(code);
});

document.getElementById('imp-on-join-btn').addEventListener('click', async ()=>{
  const name = document.getElementById('imp-on-join-name').value.trim();
  const code = document.getElementById('imp-on-join-code').value.trim().toUpperCase();
  if(!name || !code){ showOnlineError('Entre ton nom et le code de la salle.'); return; }
  document.getElementById('imp-on-error').classList.remove('show');
  await waitForFirebase();
  const room = await window.fbGetRoom(code);
  if(!room){ showOnlineError('Salle introuvable — vérifie le code.'); return; }
  if(room.status !== 'lobby'){ showOnlineError('Cette partie a déjà commencé.'); return; }
  onlinePlayerId = genPlayerId();
  onlineIsHost = false;
  const newPlayers = [...room.players, { id: onlinePlayerId, name, role: null, word: null, alive: true }];
  await window.fbUpdateRoom(code, { players: newPlayers });
  onlineRoomCode = code;
  subscribeToRoom(code);
});

function subscribeToRoom(code){
  document.getElementById('imp-on-entry').style.display = 'none';
  if(onlineUnsub) onlineUnsub();
  onlineUnsub = window.fbListenRoom(code, (data)=>{
    if(!data){ return; }
    onlineRoomData = data;
    renderOnlineRoomState();
  });
}

function onlineMe(){
  if(!onlineRoomData) return null;
  return onlineRoomData.players.find(p=>p.id===onlinePlayerId);
}

function renderOnlineRoomState(){
  const stages = ['imp-on-lobby','imp-on-reveal','imp-on-vote','imp-on-result'];
  stages.forEach(id=> document.getElementById(id).style.display = 'none');

  if(onlineRoomData.status === 'lobby'){
    document.getElementById('imp-on-lobby').style.display = 'block';
    document.getElementById('imp-on-room-code').textContent = onlineRoomCode;
    document.getElementById('imp-on-lobby-players').innerHTML = onlineRoomData.players.map(p=>
      `<div class="imp-player-row"><span>${p.name}${p.id===onlineRoomData.hostId ? ' (hôte)' : ''}</span></div>`
    ).join('');
    const startBtn = document.getElementById('imp-on-start-btn');
    const waitMsg = document.getElementById('imp-on-wait-msg');
    if(onlineIsHost){
      startBtn.style.display = 'inline-block';
      waitMsg.style.display = 'none';
      startBtn.disabled = onlineRoomData.players.length < 3;
      startBtn.textContent = onlineRoomData.players.length < 3
        ? `Minimum 3 joueurs (${onlineRoomData.players.length}/3)`
        : 'Démarrer la partie';
    } else {
      startBtn.style.display = 'none';
      waitMsg.style.display = 'block';
    }
  }
  else if(onlineRoomData.status === 'playing'){
    document.getElementById('imp-on-reveal').style.display = 'block';
    if(!onlineHasRevealed){
      document.getElementById('imp-on-reveal-btn').style.display = 'inline-block';
      document.getElementById('imp-on-word-box').style.display = 'none';
      document.getElementById('imp-on-to-vote-btn').style.display = 'none';
    }
  }
  else if(onlineRoomData.status === 'voting'){
    document.getElementById('imp-on-vote').style.display = 'block';
    if(onlineRoomData.votingRound !== onlineLastVotingSnapshotRound){
      onlineHasVotedThisRound = false;
      onlineLastVotingSnapshotRound = onlineRoomData.votingRound;
    }
    renderOnlineVoteList();
    const reveal = document.getElementById('imp-on-elim-reveal');
    if(onlineRoomData.lastEliminated){
      const le = onlineRoomData.lastEliminated;
      reveal.style.display = 'block';
      reveal.innerHTML = `<b>${le.name} était : ${le.role}</b>${le.word ? 'Mot : ' + le.word : "N'avait pas de mot"}`;
    } else {
      reveal.style.display = 'none';
    }
    const me = onlineMe();
    const whiteAlive = onlineRoomData.whiteEnabled && onlineRoomData.players.find(p=>p.role==='white' && p.alive);
    document.getElementById('imp-on-white-guess-wrap').style.display = whiteAlive ? 'block' : 'none';
    maybeTallyVotes();
  }
  else if(onlineRoomData.status === 'finished'){
    document.getElementById('imp-on-result').style.display = 'block';
    const banner = document.getElementById('imp-on-result-banner');
    const w = onlineRoomData.winner;
    window.mxEvt && window.mxEvt('imp', {room: onlineRoomCode, winner: w});
    banner.textContent = w === 'civil' ? 'Les Civils gagnent !' : w === 'white' ? 'Mr. White gagne !' : 'Les infiltrés gagnent !';
    document.getElementById('imp-on-recap').innerHTML = onlineRoomData.players.map(p=>{
      const roleLabel = p.role === 'civil' ? 'Civil' : p.role === 'undercover' ? 'Undercover' : 'Mr. White';
      return `<div class="imp-recap-row"><span>${p.name}${p.word ? ' — ' + p.word : ''}</span><span class="role-tag">${roleLabel}</span></div>`;
    }).join('');
  }
}

document.getElementById('imp-on-start-btn').addEventListener('click', async ()=>{
  if(!onlineIsHost || !onlineRoomData) return;
  const pairs = IMPOSTER_PAIRS[onlineRoomData.category];
  const pair = pairs[Math.floor(Math.random()*pairs.length)];
  const civilWord = pair[0], underWord = pair[1];
  let roles = [];
  for(let i=0;i<onlineRoomData.underCount;i++) roles.push('undercover');
  if(onlineRoomData.whiteEnabled) roles.push('white');
  while(roles.length < onlineRoomData.players.length) roles.push('civil');
  roles = shuffle(roles);
  const newPlayers = onlineRoomData.players.map((p,i)=>({
    ...p,
    role: roles[i],
    word: roles[i]==='civil' ? civilWord : roles[i]==='undercover' ? underWord : null
  }));
  await window.fbUpdateRoom(onlineRoomCode, { players: newPlayers, civilWord, status: 'playing' });
});

document.getElementById('imp-on-reveal-btn').addEventListener('click', ()=>{
  const me = onlineMe();
  if(!me) return;
  const box = document.getElementById('imp-on-word-box');
  if(me.role === 'white'){
    box.innerHTML = `<span class="imp-word-hint">Tu es Mr. White</span>Tu n'as pas de mot. Improvise et essaie de te fondre dans la discussion !`;
  } else {
    box.innerHTML = `<span class="imp-word-hint">Ton mot</span>${me.word}`;
  }
  box.style.display = 'block';
  document.getElementById('imp-on-reveal-btn').style.display = 'none';
  document.getElementById('imp-on-to-vote-btn').style.display = 'inline-block';
  onlineHasRevealed = true;
});
document.getElementById('imp-on-to-vote-btn').addEventListener('click', async ()=>{
  await window.fbUpdateRoom(onlineRoomCode, { status: 'voting', votes: {}, votingRound: (onlineRoomData.votingRound||0)+1, lastEliminated: null });
});

function renderOnlineVoteList(){
  const list = document.getElementById('imp-on-players-list');
  list.innerHTML = '';
  const votes = onlineRoomData.votes || {};
  onlineRoomData.players.filter(p=>p.alive).forEach(p=>{
    const voteCount = Object.values(votes).filter(v=>v===p.id).length;
    const row = document.createElement('div');
    row.className = 'imp-player-row';
    const isMe = p.id === onlinePlayerId;
    row.innerHTML = `<span>${p.name}${isMe ? ' (toi)' : ''} ${voteCount ? `· ${voteCount} vote${voteCount>1?'s':''}` : ''}</span>
      <button ${votes[onlinePlayerId] ? 'disabled' : ''}>${votes[onlinePlayerId]===p.id ? 'Voté' : 'Voter'}</button>`;
    row.querySelector('button').addEventListener('click', ()=> castOnlineVote(p.id));
    list.appendChild(row);
  });
}
async function castOnlineVote(targetId){
  if((onlineRoomData.votes||{})[onlinePlayerId]) return;
  const newVotes = { ...(onlineRoomData.votes||{}), [onlinePlayerId]: targetId };
  await window.fbUpdateRoom(onlineRoomCode, { votes: newVotes });
}
async function maybeTallyVotes(){
  if(!onlineIsHost) return;
  const alive = onlineRoomData.players.filter(p=>p.alive);
  const votes = onlineRoomData.votes || {};
  const votedCount = alive.filter(p=> votes[p.id]).length;
  if(votedCount < alive.length) return;
  if(onlineTallyInProgress) return;
  onlineTallyInProgress = true;
  const tally = {};
  Object.values(votes).forEach(targetId=> tally[targetId] = (tally[targetId]||0)+1);
  let maxVotes = -1, eliminatedId = null;
  Object.entries(tally).forEach(([id,count])=>{ if(count>maxVotes){ maxVotes=count; eliminatedId=id; } });
  const newPlayers = onlineRoomData.players.map(p=> p.id===eliminatedId ? {...p, alive:false} : p);
  const eliminated = newPlayers.find(p=>p.id===eliminatedId);
  const aliveAfter = newPlayers.filter(p=>p.alive);
  const aliveUndercover = aliveAfter.filter(p=>p.role==='undercover').length;
  const aliveWhite = aliveAfter.filter(p=>p.role==='white').length;
  const aliveCivil = aliveAfter.filter(p=>p.role==='civil').length;
  let winner = null;
  if(aliveUndercover===0 && aliveWhite===0) winner = 'civil';
  else if(aliveUndercover+aliveWhite >= aliveCivil) winner = 'infiltres';

  const roleLabel = eliminated.role==='civil'?'Civil':eliminated.role==='undercover'?'Undercover':'Mr. White';
  const update = {
    players: newPlayers,
    lastEliminated: { name: eliminated.name, role: roleLabel, word: eliminated.word }
  };
  if(winner){ update.status = 'finished'; update.winner = winner; }
  await window.fbUpdateRoom(onlineRoomCode, update);
  onlineTallyInProgress = false;
}
let onlineTallyInProgress = false;

document.getElementById('imp-on-white-guess-btn').addEventListener('click', async ()=>{
  await window.fbUpdateRoom(onlineRoomCode, { status: 'finished', winner: 'white' });
});

function quitImposterOnline(){
  if(onlineUnsub) onlineUnsub();
  onlineUnsub = null;
  onlineRoomCode = null;
  onlinePlayerId = null;
  onlineIsHost = false;
  onlineRoomData = null;
  onlineHasRevealed = false;
  document.getElementById('imp-on-host-name').value = '';
  document.getElementById('imp-on-join-name').value = '';
  document.getElementById('imp-on-join-code').value = '';
  document.getElementById('imp-on-entry').style.display = 'block';
  ['imp-on-lobby','imp-on-reveal','imp-on-vote','imp-on-result'].forEach(id=> document.getElementById(id).style.display='none');
}
document.getElementById('imp-on-restart').addEventListener('click', quitImposterOnline);
document.getElementById('imp-on-quit-lobby-btn').addEventListener('click', quitImposterOnline);
document.getElementById('imp-on-quit-reveal-btn').addEventListener('click', quitImposterOnline);
document.getElementById('imp-on-quit-vote-btn').addEventListener('click', quitImposterOnline);

// ============== AUCTION GAME ==============
// Estimation "qualité" (puissance et/ou écriture du personnage), note de 1 à 5.
// Personnages non listés ici reçoivent une note par défaut de 2 (correcte, sans être exceptionnelle).
// Deux échelles distinctes, notées de 1 à 5 : puissance de combat, et qualité d'écriture/profondeur.
// Personnages non listés reçoivent une note par défaut de 2 sur l'échelle choisie.
const CHARACTER_POWER = {
  'Saitama':5, 'Son Goku':5, 'Vegeta':5, 'Satoru Gojo':5, 'Ainz Ooal Gown':5, 'Eren Jaeger':5,
  'Naruto Uzumaki':5, 'Sasuke Uchiha':5, 'Rimuru Tempest':5, 'Ichigo Kurosaki':5, 'Dio Brando':5,
  'Guts':5, 'Jotaro Kujo':5, 'Monkey D. Luffy':5, 'Killua Zoldyck':4, 'Gon Freecss':4,
  'Denji':4, 'Thorfinn':4, 'Askeladd':4, 'Roronoa Zoro':4, 'Mikasa Ackerman':4, 'Piccolo':4,
  'Katsuki Bakugo':4, 'Shoto Todoroki':4, 'Tanjiro Kamado':4, 'Yuji Itadori':4, 'Megumi Fushiguro':4,
  'Kurapika':4, 'Rukia Kuchiki':4, 'Suzaku Kururugi':4, 'Erza Scarlet':4, 'Meliodas':4,
  'Albedo':4, 'Raphtalia':4, 'Genos':4, 'Ken Kaneki':4, 'Asuka Langley':4, 'Reg':4,
  'Gabimaru':4, 'Akira Fudo':4, 'Mugen':4, 'Jin':4, 'Ryuk':4, 'C.C.':4, 'Manjiro Sano':4,
  'Nezuko Kamado':3, 'Izuku Midoriya':3, 'Alphonse Elric':3, 'Roy Mustang':3, 'Renji Abarai':3,
  'Natsu Dragneel':3, 'Asuna':3, 'Asta':3, 'Yuno':3, 'Naofumi Iwatani':3, 'Touka Kirishima':3,
  'Zenitsu Agatsuma':3, 'Ken Ryuguji':3, 'Yor Forger':3, 'Kirito':3, 'Rei Ayanami':2,
  'Edward Elric':3, 'Power':3, 'Aki Hayakawa':3, 'Sagiri Asaemon':3, 'Rudeus Greyrat':3,
  'Momo Ayase':3, 'Bojji':3, 'Shinji Ikari':2, 'Loid Forger':3, 'Takemichi Hanagaki':2,
  'Light Yagami':2, 'L':1, 'Lelouch Lamperouge':3, 'Kaguya Shinomiya':1, 'Ai Hoshino':1,
  'Reigen Arataka':1, 'Koro-sensei':4, 'Shigeo "Mob" Kageyama':4, 'Nagisa Shiota':2,
  'Miyuki Shirogane':1, 'Anya Forger':2, 'Maomao':1, 'Jinshi':2, 'Rintaro Okabe':1,
  'Kurisu Makise':1, 'Spike Spiegel':3, 'Decim':2, 'Makoto Edamura':1, 'Saichi Sugimoto':3,
  'Asirpa':2, 'Sakura Haruno':3, 'Armin Arlert':2, 'Joseph Joestar':3, 'Ryo Asuka':3
};
const CHARACTER_WRITING = {
  'L':5, 'Light Yagami':5, 'Guts':5, 'Lelouch Lamperouge':5, 'Ai Hoshino':5, 'Eren Jaeger':5,
  'Vegeta':5, 'Kaguya Shinomiya':5, 'Miyuki Shirogane':4, 'Denji':5, 'Gojo':4, 'Satoru Gojo':4,
  'Dio Brando':4, 'Jotaro Kujo':3, 'Rintaro Okabe':5, 'Kurisu Makise':4, 'Decim':4,
  'Shigeo "Mob" Kageyama':5, 'Reigen Arataka':4, 'Koro-sensei':4, 'Maomao':4, 'Jinshi':4,
  'Thorfinn':5, 'Askeladd':5, 'Ken Kaneki':4, 'Momo Ayase':3, 'Ken Takakura':3,
  'Edward Elric':4, 'Alphonse Elric':4, 'Roy Mustang':4, 'Tohru Honda':4, 'Kyo Sohma':4,
  'Yuki Sohma':4, 'Violet Evergarden':5, 'Gilbert Bougainvillea':3, 'Kousei Arima':4,
  'Kaori Miyazono':4, 'Ryuji Takasu':3, 'Taiga Aisaka':4, 'Shinji Ikari':5, 'Rei Ayanami':4,
  'Asuka Langley':4, 'Satoru Fujinuma':4, 'Sagiri Asaemon':3, 'Gabimaru':3, 'Makoto Edamura':4,
  'Spike Spiegel':4, 'Riko':3, 'Reg':3, 'Akira Fudo':4, 'Ryo Asuka':4, 'Naofumi Iwatani':3,
  'Anya Forger':4, 'Loid Forger':3, 'Yor Forger':3, 'Katsuki Bakugo':4, 'Izuku Midoriya':4,
  'Shoto Todoroki':3, 'Mikasa Ackerman':3, 'Armin Arlert':4, 'Sasuke Uchiha':4, 'Naruto Uzumaki':4,
  'Sakura Haruno':2, 'Killua Zoldyck':4, 'Gon Freecss':3, 'Kurapika':4, 'C.C.':4,
  'Suzaku Kururugi':4, 'Ainz Ooal Gown':3, 'Albedo':2, 'Rimuru Tempest':3, 'Saitama':3,
  'Genos':2, 'Bojji':4, 'Kage':3, 'Rudeus Greyrat':3, 'Meliodas':3, 'Elizabeth':2,
  'Ichigo Kurosaki':3, 'Rukia Kuchiki':3, 'Renji Abarai':2, 'Nagisa Shiota':3
};
const EXTRA_POWER = {"Itachi Uchiha":5,"Kakashi Hatake":5,"Jiraiya":5,"Gaara":4,"Rock Lee":3,"Sanji":4,"Usopp":3,"Tony Tony Chopper":3,"Nico Robin":4,"Portgas D. Ace":4,"Trafalgar Law":4,"Levi Ackerman":5,"Erwin Smith":3,"Hange Zoe":3,"Reiner Braun":4,"Jean Kirstein":3,"Historia Reiss":2,"Misa Amane":2,"Near":2,"Mello":2,"Soichiro Yagami":1,"Rem":4,"All Might":5,"Ochaco Uraraka":3,"Tenya Iida":3,"Endeavor":5,"Tomura Shigaraki":5,"Eijiro Kirishima":3,"Inosuke Hashibira":3,"Giyu Tomioka":4,"Kyojuro Rengoku":4,"Shinobu Kocho":4,"Muzan Kibutsuji":5,"Tengen Uzui":4,"Nobara Kugisaki":3,"Ryomen Sukuna":5,"Maki Zenin":4,"Toge Inumaki":4,"Kento Nanami":4,"Suguru Geto":5,"Makima":5,"Kobeni Higashiyama":2,"Kishibe":4,"Himeno":3,"Hisoka Morow":5,"Leorio Paradinight":2,"Chrollo Lucilfer":5,"Netero":5,"Meruem":5,"Illumi Zoldyck":4,"Riza Hawkeye":4,"Scar":5,"Van Hohenheim":4,"Winry Rockbell":1,"King Bradley":5,"Maes Hughes":2,"Son Gohan":5,"Krillin":3,"Trunks":4,"Freezer":5,"Cell":5,"Majin Buu":5,"Bulma":1,"Uryu Ishida":4,"Orihime Inoue":3,"Yasutora Sado":3,"Kenpachi Zaraki":5,"Byakuya Kuchiki":5,"Sosuke Aizen":5,"Toshiro Hitsugaya":4,"Kisuke Urahara":5,"Hinata Tachibana":1,"Ryohei Hayashi":2,"Tetta Kisaki":3,"Shinichiro Sano":3,"Bond Forger":2,"Yuri Briar":3,"Damian Desmond":1,"Fiona Frost":3,"Thorkell":5,"Canute":2,"Thors":5,"Leif Ericson":2,"Kallen Stadtfeld":4,"Nunnally Lamperouge":1,"Euphemia li Britannia":1,"Schneizel el Britannia":2,"Gray Fullbuster":4,"Happy":2,"Gajeel Redfox":4,"Makarov Dreyar":5,"Klein":3,"Sinon":3,"Heathcliff":5,"Yui":2,"Kei Tsukishima":3,"Koshi Sugawara":3,"Tetsuro Kuroo":3,"Kenma Kozume":3,"Noelle Silva":4,"Yami Sukehiro":5,"Julius Novachrono":5,"Mimosa Vermillion":3,"Zenon Zogratis":5,"Tsukasa Shishio":5,"Yuzuriha Ogawa":1,"Chrome":2,"Kohaku":4,"Gen Asagiri":2,"Ryusui Nanami":3,"Ray":3,"Isabella":3,"Don":1,"Gilda":1,"Sister Krone":2,"Phil":1,"Ram":3,"Beatrice":4,"Roswaal L. Mathers":5,"Reinhard van Astrea":5,"Otto Suwen":1,"Mayuri Shiina":1,"Itaru Hashida":2,"Suzuha Amane":2,"Ruka Urushibara":1,"Faris NyanNyan":1,"Moeka Kiryu":1,"Faye Valentine":3,"Edward":2,"Ein":1,"Vicious":5,"Julia":1,"Gren":3,"Ritsu Kageyama":3,"Dimple":3,"Teruki Hanazawa":4,"Toichiro Suzuki":5,"Katsuya Serizawa":3,"Tsubomi Takane":1,"Karma Akabane":3,"Tadaomi Karasuma":3,"Irina Jelavić":3,"Kaede Kayano":2,"Itona Horibe":3,"Manami Okuda":2,"Ban":5,"Diane":4,"King":5,"Gowther":5,"Merlin":5,"Escanor":5,"Chika Fujiwara":1,"Yu Ishigami":1,"Miko Iino":1,"Ai Hayasaka":3,"Kei Shirogane":1,"Maki Shijo":1,"Shalltear Bloodfallen":5,"Demiurge":5,"Cocytus":5,"Sebas Tian":5,"Aura Bella Fiora":4,"Mare Bello Fiore":4,"Veldora Tempest":5,"Milim Nava":5,"Shion":4,"Shuna":2,"Souei":4,"Diablo":5,"Darkness":3,"Wiz":4,"Yunyun":3,"Vanir":4,"Eris":5,"Filo":4,"Melty Melromarc":1,"Malty Melromarc":1,"Motoyasu Kitamura":4,"Ren Amaki":4,"Itsuki Kawasumi":4,"Garou":5,"Tatsumaki":5,"Fubuki":4,"Mumen Rider":1,"Bang":5,"Hideyoshi Nagachika":2,"Rize Kamishiro":4,"Kishou Arima":5,"Juuzou Suzuya":4,"Shuu Tsukiyama":4,"Ayato Kirishima":4,"Meguru Bachira":4,"Seishiro Nagi":5,"Reo Mikage":4,"Rin Itoshi":5,"Jinpachi Ego":3,"Michael Kaiser":5,"Shoei Barou":5,"Claudia Hodgins":2,"Cattleya Baudelaire":1,"Benedict Blue":1,"Iris Cannary":1,"Erica Brown":1,"Dietfried Bougainvillea":2,"Tsubaki Sawabe":1,"Ryota Watari":1,"Emi Igawa":2,"Takeshi Aiza":2,"Nagi Aiza":1,"Minori Kushieda":1,"Ami Kawashima":1,"Yusaku Kitamura":1,"Yasuko Takasu":1,"Sumire Kano":1,"Shigure Sohma":3,"Akito Sohma":4,"Hatsuharu Sohma":3,"Kagura Sohma":3,"Arisa Uotani":2,"Saki Hanajima":2,"Misato Katsuragi":2,"Gendo Ikari":3,"Kaworu Nagisa":5,"Ritsuko Akagi":2,"Toji Suzuhara":1,"Jean Pierre Polnareff":4,"Muhammad Avdol":4,"Noriaki Kakyoin":3,"Giorno Giovanna":5,"Josuke Higashikata":4,"Yoshikage Kira":4,"Nanachi":3,"Ozen":5,"Bondrewd":5,"Lyza":5,"Airi Katagiri":1,"Sachiko Fujinuma":2,"Kenya Kobayashi":1,"Gaku Yashiro":2,"Yuzuriha":4,"Mei":5,"Tao Fu":5,"Nurugai":4,"Eris Boreas Greyrat":3,"Sylphiette":3,"Paul Greyrat":3,"Orsted":5,"Ghislaine Dedoldia":4,"Zenith Greyrat":2,"Gaoshun":2,"Lakan":2,"Gyokuyou":2,"Lihua":1,"Pairin":1,"Ryo Yamada":1,"Ikuyo Kita":1,"Seika Ijichi":1,"Kikuri Hiroi":1,"Ruby Hoshino":2,"Kana Arima":2,"Akane Kurokawa":2,"MEMcho":1,"Taishi Gotanda":1,"Turbo Granny":4,"Aira Shiratori":3,"Seiko Ayase":4,"Jin Enjoji":2,"Daida":4,"Hiling":2,"Domas":4,"Miranjo":3,"Bosse":5,"Miki Makimura":1,"Miko Kuroda":1,"Kaim":4,"Sirene":4,"Jinmen":4,"Kariya Kagetoki":4,"Manzo the Saw":3,"Chiyuki":1,"Nona":5,"Ginti":3,"Clavis":3,"Castra":3,"Laurent Thierry":3,"Abigail Jones":2,"Cynthia Moore":2,"Eddie Cassano":4,"Dorothy Moore":1,"Yoshitake Shiraishi":2,"Toshizo Hijikata":5,"Hyakunosuke Ogata":5,"Kiroranke":4,"Tokushiro Tsurumi":5,"Himmel":5,"Heiter":3,"Eisen":4,"Stark":4,"Sein":2,"Übel":4,"Nora Arendt":1,"Col":1,"Eve Bolan":1,"Amati":1,"Satoshi Fukube":1,"Mayaka Ibara":1,"Fuyumi Irisu":1,"Rio Futaba":1,"Tomoe Koga":1,"Kaede Azusagawa":1,"Nodoka Toyohama":1,"Shoko Makinohara":1,"Naruko Anjou":1,"Atsumu Matsuyuki":1,"Tetsudou Hisakawa":1,"Chiriko Tsurumi":1,"Yuri Nakamura":3,"Hideki Hinata":3,"Ayato Naoi":2,"Masami Iwasawa":3,"Noda":3,"Kanna Kamui":3,"Elma":4,"Fafnir":4,"Lucoa":5,"Shouta Magatsuchi":1,"Ruth":3,"Alice Brandon":1,"Simon Cullum":4,"Cartaphilus":5,"Titania":5,"Sayaka Saeki":1,"Akari Seki":1,"Miyako Hakozaki":1,"Asako Natsume":1,"Yamaken":1,"Sasayan":1,"Obi":4,"Kiki Seiran":4,"Mitsuhide Ruenheit":4,"Izana Wistalia":3,"Raj Shenazard":3,"Mikoto Mikoshiba":1,"Yuu Kashima":3,"Masayuki Hori":2,"Hirotaka Wakamatsu":1,"Yuzuki Seo":1,"Joujirou Takajou":2,"Yusa Nishimori":3,"Ayumi Otosaka":1,"Shunsuke Otosaka":2,"Nanami Yasuri":3,"Houou Maniwa":4,"Meisai Tsuruga":4,"Ginkaku Uneri":4,"Mitsuki Nase":3,"Hiromi Nase":3,"Izumi Nase":3,"Shuko Murao":1,"Yuri Makita":1,"Toma Kikuchi":1,"Kazuomi Narumi":1,"Togusa":2,"Daisuke Aramaki":2,"Ishikawa":2,"Saito":3,"Tachikoma":3,"Hideo Kuze":4,"Meryl Stryfe":1,"Milly Thompson":2,"Knives":5,"Legato Bluesummers":5,"Rem Saverem":1,"Zazie the Beast":4,"Sanosuke Sagara":3,"Yahiko Myojin":2,"Megumi Takani":1,"Hajime Saito":4,"Makoto Shishio":5,"Aoshi Shinomori":4,"Sesshomaru":5,"Miroku":4,"Sango":4,"Shippo":1,"Naraku":5,"Kikyo":4,"Kazuma Kuwabara":3,"Hiei":5,"Genkai":4,"Younger Toguro":5,"Koenma":3,"Botan":2,"Nana":4,"Mayu":1,"Yuka":1,"Kakuzawa":3,"Bandou":4,"Kurama":4,"Mion Sonozaki":3,"Shion Sonozaki":3,"Rika Furude":3,"Satoko Houjou":2,"Miyo Takano":3,"Hanyuu":4,"Kirei Kotomine":4,"Gilgamesh":5,"Iskandar":5,"Waver Velvet":2,"Kariya Matou":3,"Irisviel von Einzbern":3,"Shogo Makishima":5,"Nobuchika Ginoza":3,"Tomomi Masaoka":3,"Yayoi Kunizuka":3,"Shusei Kagari":3,"Izaya Orihara":3,"Shizuo Heiwajima":5,"Masaomi Kida":2,"Anri Sonohara":4,"Shinra Kishitani":2,"Stephanie Dola":1,"Jibril":5,"Izuna Hatsuse":3,"Tet":5,"Schwi Dola":4,"Isaac Dian":1,"Miria Harvent":1,"Jacuzzi Splot":2,"Claire Stanfield":5,"Chane Laforet":4,"Kyou Fujibayashi":1,"Kotomi Ichinose":1,"Tomoyo Sakagami":2,"Fuko Ibuki":1,"Youhei Sunohara":1,"Mio Akiyama":1,"Tsumugi Kotobuki":1,"Azusa Nakano":1,"Ui Hirasawa":1,"Sawako Yamanaka":1,"Nodoka Manabe":1,"Shinpachi Shimura":2,"Toshiro Hijikata":4,"Sogo Okita":4,"Kotaro Katsura":3,"Shinsuke Takasugi":5,"Isao Kondo":4,"Ami Mizuno":3,"Rei Hino":3,"Makoto Kino":3,"Minako Aino":3,"Haruka Tenoh":4,"Luna":1,"Genji Kamogawa":2,"Ichiro Miyata":4,"Takeshi Sendo":4,"Eiji Date":5,"Tatsuya Kimura":3,"Masaru Aoki":3,"Reiko Tamura":4,"Satomi Murano":1,"Kana Kimishima":1,"Goto":5,"Uragami":3,"Puck":2,"Skull Knight":5,"Zodd":5,"Schierke":4,"Farnese":3,"Judeau":3,"Matahachi Hon'iden":1,"Takuan Soho":2,"Otsu":1,"Seijuro Yoshioka":4,"Baiken Shishido":3,"Askeladd":5,"Einar":2,"Ketil":1,"Snake":3,"Power":4,"Aki Hayakawa":3,"Pochita":5,"Reze":4,"Megumi Fushiguro":4,"Mahito":4,"Hide Nagachika":1,"Koutarou Amon":4,"Heinrich Lunge":2,"Nina Fortner":1,"Eva Heinemann":1,"Wolfgang Grimmer":2,"Roberto":3,"Roy Mustang":5,"Alex Louis Armstrong":4,"Izumi Curtis":4,"Envy":4,"Takenori Akagi":4,"Hisashi Mitsui":4,"Ryota Miyagi":3,"Akira Sendoh":5,"Haruko Akagi":1,"Kiminobu Kogure":2,"Nobunaga Kiyota":3,"Azami Kurotani":2,"Chie Maruyama":1,"Sekino":2,"Mitsuo Goshima":1,"Hajime Tsukishima":3,"Retar":3,"Kanna Endo":4,"Otcho":3,"Yoshitsune":2,"Maruo":2,"Yukiji":3,"Fukube":3,"Kiriko Endo":1,"Kei":2,"Ryu":3,"Colonel Shikishima":4,"Lady Miyako":4,"Takashi":5,"Kiyoko":5,"Yamagata":2,"Atom":5,"Uran":3,"Docteur Tenma":2,"Epsilon":4,"North No. 2":3,"Brau 1589":5,"Mont Blanc":4,"Jonathan Joestar":4,"Joseph Joestar":4,"Mitty":2,"Faputa":5,"Wang Qi":5,"Li Mu":5,"Piao":2,"Lü Buwei":3,"Wang Ben":4,"Chang Wenjun":3,"Shin":4,"Noi":4,"En":5,"Ebisu":3,"Fujita":3,"Chota":2,"Fern":4,"Serie":5,"Aura":5,"Louis":3,"Juno":3,"Gouhin":4,"Riz":4,"Melon":4,"Yahya":2,"Azusa Fuyutsuki":1,"Urumi Kanzaki":2,"Noboru Yoshikawa":1,"Ryuji Danma":4,"Kunio Murai":2,"Tomoko Nomura":1,"Yousuke Koiwai":1,"Fuuka Ayase":1,"Asagi Ayase":1,"Ena Miura":1,"Jumbo":1,"Miura Hayasaka":1,"MEM-cho":1,"Goro Amemiya":1,"Ichigo Saito":1,"Jiji":1,"Vamola":4,"Serpo":4,"Rokuro Enjoji":4,"Sagiri Yamada Asaemon":4,"Senta":1,"Kyomoto":1,"Qifrey":4,"Agott":2,"Tetia":2,"Richeh":2,"Olruggio":5,"Beldo":4,"Cibo":2,"Sanakan":5,"Dhomochevsky":4,"Safeguard":5,"Jinshi":3,"Luomen":1,"Roxy Migurdia":3,"Sakura Haruno":4,"Madara Uchiha":5,"Hinata Hyuga":3,"Nami":2,"Shanks":5,"Ryuk":4,"Teru Mikami":2,"Renji Abarai":4,"Shoto Todoroki":5,"Shota Aizawa":4,"Zenitsu Agatsuma":3,"Sanemi Shinazugawa":4,"Armin Arlert":2,"Annie Leonhart":4,"Erza Scarlet":5,"Wendy Marvell":3,"Kurapika":4,"Isaac Netero":5,"Kite":4,"Shishio Makoto":5,"Keiko Yukimura":1,"Nicholas D. Wolfwood":4,"Kagura":4,"Sougo Okita":4,"Mamoru Chiba":3,"Chibiusa":2,"Mamoru Takamura":5,"Kouta":1,"Yuki Sohma":3,"Momiji Sohma":2,"Nagisa Shiota":3,"Irina Jelavic":3,"Ritsu":3,"Elizabeth Liones":3,"Arataka Reigen":1,"Yuno":5,"Luck Voltia":4,"Vanessa Enoteca":3,"Daichi Sawamura":3,"Yu Nishinoya":3,"Tooru Oikawa":4,"Black Star":4,"Death the Kid":5,"Tsubaki Nakatsukasa":3,"Crona":4,"Medusa":4,"Teresa":5,"Raki":1,"Miria":4,"Galatea":4,"Priscilla":5,"Manjiro Sano":5,"Ken Ryuguji":4,"Naoto Tachibana":1,"Keisuke Baji":4,"Chifuyu Matsuno":3,"Yor Forger":5,"Franky Franklin":1,"Nijika Ijichi":1,"Kage":3,"Hilling":2,"Ryo Asuka":3,"Taiju Oki":3,"Ukyo Saionji":4};
const EXTRA_WRITING = {"Itachi Uchiha":5,"Kakashi Hatake":5,"Jiraiya":4,"Gaara":5,"Rock Lee":4,"Sanji":4,"Usopp":4,"Tony Tony Chopper":4,"Nico Robin":5,"Portgas D. Ace":5,"Trafalgar Law":4,"Levi Ackerman":5,"Erwin Smith":5,"Hange Zoe":4,"Reiner Braun":5,"Jean Kirstein":4,"Historia Reiss":4,"Misa Amane":3,"Near":4,"Mello":4,"Soichiro Yagami":4,"Rem":5,"All Might":5,"Ochaco Uraraka":4,"Tenya Iida":3,"Endeavor":5,"Tomura Shigaraki":4,"Eijiro Kirishima":3,"Inosuke Hashibira":4,"Giyu Tomioka":4,"Kyojuro Rengoku":5,"Shinobu Kocho":4,"Muzan Kibutsuji":4,"Tengen Uzui":3,"Nobara Kugisaki":4,"Ryomen Sukuna":5,"Maki Zenin":5,"Toge Inumaki":3,"Kento Nanami":5,"Suguru Geto":5,"Makima":5,"Kobeni Higashiyama":4,"Kishibe":4,"Himeno":5,"Hisoka Morow":5,"Leorio Paradinight":4,"Chrollo Lucilfer":5,"Netero":4,"Meruem":5,"Illumi Zoldyck":4,"Riza Hawkeye":5,"Scar":5,"Van Hohenheim":4,"Winry Rockbell":4,"King Bradley":4,"Maes Hughes":5,"Son Gohan":4,"Krillin":4,"Trunks":4,"Freezer":5,"Cell":4,"Majin Buu":3,"Bulma":4,"Uryu Ishida":4,"Orihime Inoue":3,"Yasutora Sado":3,"Kenpachi Zaraki":4,"Byakuya Kuchiki":4,"Sosuke Aizen":5,"Toshiro Hitsugaya":4,"Kisuke Urahara":5,"Hinata Tachibana":4,"Ryohei Hayashi":3,"Tetta Kisaki":5,"Shinichiro Sano":5,"Bond Forger":3,"Yuri Briar":3,"Damian Desmond":4,"Fiona Frost":3,"Thorkell":4,"Canute":5,"Thors":5,"Leif Ericson":3,"Kallen Stadtfeld":4,"Nunnally Lamperouge":4,"Euphemia li Britannia":5,"Schneizel el Britannia":5,"Gray Fullbuster":4,"Happy":3,"Gajeel Redfox":4,"Makarov Dreyar":4,"Klein":3,"Sinon":4,"Heathcliff":4,"Yui":4,"Kei Tsukishima":5,"Koshi Sugawara":5,"Tetsuro Kuroo":4,"Kenma Kozume":5,"Noelle Silva":4,"Yami Sukehiro":4,"Julius Novachrono":5,"Mimosa Vermillion":3,"Zenon Zogratis":3,"Tsukasa Shishio":5,"Yuzuriha Ogawa":3,"Chrome":4,"Kohaku":4,"Gen Asagiri":5,"Ryusui Nanami":4,"Ray":5,"Isabella":5,"Don":3,"Gilda":4,"Sister Krone":4,"Phil":3,"Ram":4,"Beatrice":5,"Roswaal L. Mathers":5,"Reinhard van Astrea":4,"Otto Suwen":4,"Mayuri Shiina":5,"Itaru Hashida":4,"Suzuha Amane":4,"Ruka Urushibara":3,"Faris NyanNyan":3,"Moeka Kiryu":3,"Faye Valentine":5,"Edward":4,"Ein":3,"Vicious":5,"Julia":5,"Gren":4,"Ritsu Kageyama":4,"Dimple":4,"Teruki Hanazawa":4,"Toichiro Suzuki":3,"Katsuya Serizawa":4,"Tsubomi Takane":3,"Karma Akabane":4,"Tadaomi Karasuma":4,"Irina Jelavić":4,"Kaede Kayano":4,"Itona Horibe":4,"Manami Okuda":3,"Ban":4,"Diane":3,"King":4,"Gowther":4,"Merlin":4,"Escanor":4,"Chika Fujiwara":4,"Yu Ishigami":5,"Miko Iino":3,"Ai Hayasaka":4,"Kei Shirogane":3,"Maki Shijo":3,"Shalltear Bloodfallen":4,"Demiurge":5,"Cocytus":4,"Sebas Tian":4,"Aura Bella Fiora":3,"Mare Bello Fiore":3,"Veldora Tempest":4,"Milim Nava":4,"Shion":3,"Shuna":3,"Souei":3,"Diablo":4,"Darkness":4,"Wiz":4,"Yunyun":3,"Vanir":4,"Eris":3,"Filo":3,"Melty Melromarc":4,"Malty Melromarc":3,"Motoyasu Kitamura":3,"Ren Amaki":3,"Itsuki Kawasumi":3,"Garou":5,"Tatsumaki":4,"Fubuki":3,"Mumen Rider":5,"Bang":4,"Hideyoshi Nagachika":5,"Rize Kamishiro":4,"Kishou Arima":5,"Juuzou Suzuya":5,"Shuu Tsukiyama":4,"Ayato Kirishima":4,"Meguru Bachira":5,"Seishiro Nagi":4,"Reo Mikage":4,"Rin Itoshi":5,"Jinpachi Ego":5,"Michael Kaiser":4,"Shoei Barou":5,"Claudia Hodgins":4,"Cattleya Baudelaire":3,"Benedict Blue":3,"Iris Cannary":3,"Erica Brown":3,"Dietfried Bougainvillea":4,"Tsubaki Sawabe":4,"Ryota Watari":3,"Emi Igawa":3,"Takeshi Aiza":3,"Nagi Aiza":3,"Minori Kushieda":4,"Ami Kawashima":4,"Yusaku Kitamura":3,"Yasuko Takasu":3,"Sumire Kano":3,"Shigure Sohma":5,"Akito Sohma":5,"Hatsuharu Sohma":4,"Kagura Sohma":3,"Arisa Uotani":4,"Saki Hanajima":4,"Misato Katsuragi":5,"Gendo Ikari":5,"Kaworu Nagisa":5,"Ritsuko Akagi":4,"Toji Suzuhara":4,"Jean Pierre Polnareff":5,"Muhammad Avdol":4,"Noriaki Kakyoin":4,"Giorno Giovanna":5,"Josuke Higashikata":5,"Yoshikage Kira":5,"Nanachi":5,"Ozen":4,"Bondrewd":5,"Lyza":4,"Airi Katagiri":4,"Sachiko Fujinuma":5,"Kenya Kobayashi":4,"Gaku Yashiro":5,"Yuzuriha":4,"Mei":4,"Tao Fu":4,"Nurugai":3,"Eris Boreas Greyrat":4,"Sylphiette":4,"Paul Greyrat":5,"Orsted":4,"Ghislaine Dedoldia":3,"Zenith Greyrat":4,"Gaoshun":3,"Lakan":4,"Gyokuyou":3,"Lihua":3,"Pairin":4,"Ryo Yamada":4,"Ikuyo Kita":4,"Seika Ijichi":3,"Kikuri Hiroi":4,"Ruby Hoshino":5,"Kana Arima":5,"Akane Kurokawa":5,"MEMcho":4,"Taishi Gotanda":4,"Turbo Granny":4,"Aira Shiratori":4,"Seiko Ayase":4,"Jin Enjoji":3,"Daida":4,"Hiling":4,"Domas":4,"Miranjo":4,"Bosse":3,"Miki Makimura":4,"Miko Kuroda":3,"Kaim":3,"Sirene":4,"Jinmen":3,"Kariya Kagetoki":3,"Manzo the Saw":3,"Chiyuki":5,"Nona":4,"Ginti":4,"Clavis":3,"Castra":3,"Laurent Thierry":5,"Abigail Jones":4,"Cynthia Moore":4,"Eddie Cassano":4,"Dorothy Moore":3,"Yoshitake Shiraishi":4,"Toshizo Hijikata":5,"Hyakunosuke Ogata":5,"Kiroranke":4,"Tokushiro Tsurumi":5,"Himmel":5,"Heiter":5,"Eisen":5,"Stark":5,"Sein":3,"Übel":4,"Nora Arendt":3,"Col":3,"Eve Bolan":3,"Amati":3,"Satoshi Fukube":5,"Mayaka Ibara":4,"Fuyumi Irisu":4,"Rio Futaba":5,"Tomoe Koga":4,"Kaede Azusagawa":5,"Nodoka Toyohama":4,"Shoko Makinohara":5,"Naruko Anjou":4,"Atsumu Matsuyuki":4,"Tetsudou Hisakawa":3,"Chiriko Tsurumi":3,"Yuri Nakamura":5,"Hideki Hinata":4,"Ayato Naoi":4,"Masami Iwasawa":4,"Noda":3,"Kanna Kamui":4,"Elma":3,"Fafnir":3,"Lucoa":3,"Shouta Magatsuchi":3,"Ruth":4,"Alice Brandon":3,"Simon Cullum":4,"Cartaphilus":4,"Titania":4,"Sayaka Saeki":5,"Akari Seki":3,"Miyako Hakozaki":3,"Asako Natsume":3,"Yamaken":3,"Sasayan":3,"Obi":5,"Kiki Seiran":4,"Mitsuhide Ruenheit":4,"Izana Wistalia":5,"Raj Shenazard":4,"Mikoto Mikoshiba":4,"Yuu Kashima":4,"Masayuki Hori":4,"Hirotaka Wakamatsu":3,"Yuzuki Seo":3,"Joujirou Takajou":4,"Yusa Nishimori":4,"Ayumi Otosaka":4,"Shunsuke Otosaka":4,"Nanami Yasuri":4,"Houou Maniwa":4,"Meisai Tsuruga":3,"Ginkaku Uneri":3,"Mitsuki Nase":3,"Hiromi Nase":3,"Izumi Nase":3,"Shuko Murao":4,"Yuri Makita":4,"Toma Kikuchi":3,"Kazuomi Narumi":3,"Togusa":4,"Daisuke Aramaki":5,"Ishikawa":4,"Saito":4,"Tachikoma":5,"Hideo Kuze":5,"Meryl Stryfe":4,"Milly Thompson":3,"Knives":5,"Legato Bluesummers":5,"Rem Saverem":5,"Zazie the Beast":3,"Sanosuke Sagara":4,"Yahiko Myojin":4,"Megumi Takani":4,"Hajime Saito":5,"Makoto Shishio":5,"Aoshi Shinomori":4,"Sesshomaru":5,"Miroku":4,"Sango":4,"Shippo":3,"Naraku":5,"Kikyo":5,"Kazuma Kuwabara":4,"Hiei":5,"Genkai":4,"Younger Toguro":5,"Koenma":3,"Botan":3,"Nana":4,"Mayu":4,"Yuka":3,"Kakuzawa":4,"Bandou":4,"Kurama":5,"Mion Sonozaki":5,"Shion Sonozaki":5,"Rika Furude":5,"Satoko Houjou":5,"Miyo Takano":5,"Hanyuu":4,"Kirei Kotomine":5,"Gilgamesh":5,"Iskandar":5,"Waver Velvet":5,"Kariya Matou":5,"Irisviel von Einzbern":4,"Shogo Makishima":5,"Nobuchika Ginoza":5,"Tomomi Masaoka":4,"Yayoi Kunizuka":3,"Shusei Kagari":3,"Izaya Orihara":5,"Shizuo Heiwajima":4,"Masaomi Kida":4,"Anri Sonohara":4,"Shinra Kishitani":4,"Stephanie Dola":3,"Jibril":3,"Izuna Hatsuse":3,"Tet":4,"Schwi Dola":4,"Isaac Dian":4,"Miria Harvent":3,"Jacuzzi Splot":4,"Claire Stanfield":4,"Chane Laforet":3,"Kyou Fujibayashi":4,"Kotomi Ichinose":4,"Tomoyo Sakagami":4,"Fuko Ibuki":4,"Youhei Sunohara":3,"Mio Akiyama":4,"Tsumugi Kotobuki":3,"Azusa Nakano":3,"Ui Hirasawa":2,"Sawako Yamanaka":3,"Nodoka Manabe":3,"Shinpachi Shimura":3,"Toshiro Hijikata":4,"Sogo Okita":4,"Kotaro Katsura":4,"Shinsuke Takasugi":5,"Isao Kondo":4,"Ami Mizuno":3,"Rei Hino":3,"Makoto Kino":3,"Minako Aino":3,"Haruka Tenoh":4,"Luna":3,"Genji Kamogawa":5,"Ichiro Miyata":5,"Takeshi Sendo":5,"Eiji Date":4,"Tatsuya Kimura":4,"Masaru Aoki":3,"Reiko Tamura":5,"Satomi Murano":4,"Kana Kimishima":3,"Goto":5,"Uragami":5,"Puck":4,"Skull Knight":4,"Zodd":4,"Schierke":4,"Farnese":5,"Judeau":4,"Matahachi Hon'iden":5,"Takuan Soho":5,"Otsu":4,"Seijuro Yoshioka":4,"Baiken Shishido":4,"Askeladd":5,"Einar":5,"Ketil":4,"Snake":3,"Power":5,"Aki Hayakawa":5,"Pochita":5,"Reze":4,"Megumi Fushiguro":4,"Mahito":5,"Hide Nagachika":5,"Koutarou Amon":4,"Heinrich Lunge":5,"Nina Fortner":4,"Eva Heinemann":4,"Wolfgang Grimmer":4,"Roberto":4,"Roy Mustang":5,"Alex Louis Armstrong":4,"Izumi Curtis":5,"Envy":5,"Takenori Akagi":5,"Hisashi Mitsui":5,"Ryota Miyagi":4,"Akira Sendoh":5,"Haruko Akagi":3,"Kiminobu Kogure":4,"Nobunaga Kiyota":3,"Azami Kurotani":3,"Chie Maruyama":3,"Sekino":3,"Mitsuo Goshima":2,"Hajime Tsukishima":3,"Retar":3,"Kanna Endo":5,"Otcho":4,"Yoshitsune":3,"Maruo":4,"Yukiji":4,"Fukube":3,"Kiriko Endo":4,"Kei":4,"Ryu":3,"Colonel Shikishima":5,"Lady Miyako":4,"Takashi":4,"Kiyoko":4,"Yamagata":3,"Atom":5,"Uran":4,"Docteur Tenma":5,"Epsilon":5,"North No. 2":5,"Brau 1589":4,"Mont Blanc":4,"Jonathan Joestar":5,"Joseph Joestar":5,"Mitty":4,"Faputa":4,"Wang Qi":5,"Li Mu":5,"Piao":4,"Lü Buwei":5,"Wang Ben":4,"Chang Wenjun":4,"Shin":4,"Noi":4,"En":5,"Ebisu":5,"Fujita":3,"Chota":3,"Fern":5,"Serie":4,"Aura":4,"Louis":5,"Juno":4,"Gouhin":5,"Riz":3,"Melon":4,"Yahya":4,"Azusa Fuyutsuki":4,"Urumi Kanzaki":5,"Noboru Yoshikawa":4,"Ryuji Danma":3,"Kunio Murai":3,"Tomoko Nomura":3,"Yousuke Koiwai":4,"Fuuka Ayase":4,"Asagi Ayase":4,"Ena Miura":3,"Jumbo":4,"Miura Hayasaka":3,"MEM-cho":4,"Goro Amemiya":5,"Ichigo Saito":4,"Jiji":3,"Vamola":3,"Serpo":3,"Rokuro Enjoji":4,"Sagiri Yamada Asaemon":5,"Senta":3,"Kyomoto":5,"Qifrey":5,"Agott":4,"Tetia":4,"Richeh":4,"Olruggio":4,"Beldo":4,"Cibo":4,"Sanakan":4,"Dhomochevsky":4,"Safeguard":3,"Jinshi":4,"Luomen":3,"Roxy Migurdia":5,"Sakura Haruno":3,"Madara Uchiha":4,"Hinata Hyuga":4,"Nami":4,"Shanks":4,"Ryuk":4,"Teru Mikami":3,"Renji Abarai":4,"Shoto Todoroki":5,"Shota Aizawa":4,"Zenitsu Agatsuma":4,"Sanemi Shinazugawa":4,"Armin Arlert":5,"Annie Leonhart":4,"Erza Scarlet":4,"Wendy Marvell":3,"Kurapika":5,"Isaac Netero":5,"Kite":4,"Shishio Makoto":5,"Keiko Yukimura":3,"Nicholas D. Wolfwood":5,"Kagura":4,"Sougo Okita":4,"Mamoru Chiba":4,"Chibiusa":4,"Mamoru Takamura":4,"Kouta":4,"Yuki Sohma":4,"Momiji Sohma":4,"Nagisa Shiota":5,"Irina Jelavic":4,"Ritsu":4,"Elizabeth Liones":3,"Arataka Reigen":5,"Yuno":4,"Luck Voltia":3,"Vanessa Enoteca":3,"Daichi Sawamura":4,"Yu Nishinoya":4,"Tooru Oikawa":5,"Black Star":4,"Death the Kid":4,"Tsubaki Nakatsukasa":4,"Crona":5,"Medusa":4,"Teresa":5,"Raki":4,"Miria":4,"Galatea":3,"Priscilla":4,"Manjiro Sano":5,"Ken Ryuguji":4,"Naoto Tachibana":4,"Keisuke Baji":4,"Chifuyu Matsuno":4,"Yor Forger":4,"Franky Franklin":3,"Nijika Ijichi":4,"Kage":5,"Hilling":4,"Ryo Asuka":5,"Taiju Oki":3,"Ukyo Saionji":3};
Object.keys(EXTRA_POWER).forEach(n=>{ if(!(n in CHARACTER_POWER)) CHARACTER_POWER[n]=EXTRA_POWER[n]; });
Object.keys(EXTRA_WRITING).forEach(n=>{ if(!(n in CHARACTER_WRITING)) CHARACTER_WRITING[n]=EXTRA_WRITING[n]; });
Object.keys(window.__NEW_PW||{}).forEach(n=>{ const v=window.__NEW_PW[n]; if(!(n in CHARACTER_POWER)) CHARACTER_POWER[n]=v[0]; if(!(n in CHARACTER_WRITING)) CHARACTER_WRITING[n]=v[1]; });
function tierOf(name, mode){
  const table = mode === 'power' ? CHARACTER_POWER : CHARACTER_WRITING;
  return table[name] || 2;
}
function tierStars(n){ return '★'.repeat(n) + '☆'.repeat(5-n); }
function tierModeLabel(mode){ return mode === 'power' ? 'Puissance' : "Qualité d'écriture"; }

let auc = {
  playersCount: 4, budget: 500,
  players: [], sourceType: null, sourceId: null,
  revealMode: 'known', scoreMode: 'power',
  pool: [], currentRoundIdx: 0, currentChar: null
};

function aucRenderNameInputs(){
  const wrap = document.getElementById('auc-name-inputs');
  if(wrap.querySelectorAll('input').length === auc.playersCount) return;
  wrap.innerHTML = '';
  for(let i=0;i<auc.playersCount;i++){
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = `Joueur ${i+1}`; input.value = (gameNames()[i] || ''); input.maxLength = 20;
    input.dataset.idx = i;
    wrap.appendChild(input);
  }
}
document.getElementById('auc-players-plus').addEventListener('click', ()=>{
  if(auc.playersCount < 8){ auc.playersCount++; document.getElementById('auc-players-count').textContent = auc.playersCount; aucRenderNameInputs(); }
});
document.getElementById('auc-players-minus').addEventListener('click', ()=>{
  if(auc.playersCount > 2){ auc.playersCount--; document.getElementById('auc-players-count').textContent = auc.playersCount; aucRenderNameInputs(); }
});
document.getElementById('auc-budget-plus').addEventListener('click', ()=>{
  if(auc.budget < 2000){ auc.budget += 100; document.getElementById('auc-budget-count').textContent = auc.budget; }
});
document.getElementById('auc-budget-minus').addEventListener('click', ()=>{
  if(auc.budget > 100){ auc.budget -= 100; document.getElementById('auc-budget-count').textContent = auc.budget; }
});
aucRenderNameInputs();

document.querySelectorAll('#auc-reveal-chips .chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#auc-reveal-chips .chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    auc.revealMode = chip.dataset.reveal;
  });
});
document.querySelectorAll('#auc-mode-chips .chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#auc-mode-chips .chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    auc.scoreMode = chip.dataset.mode;
  });
});

function getSourceCharacters(type, id){
  const source = type==='anime' ? ANIME : MANGA;
  const item = source.find(x=>x.id===id);
  if(!item) return [];
  return item.characters.map(c=> ({...c, anime:item.title, animeImage:item.image}));
}
function populateAucSourceSelect(){
  const sel = document.getElementById('auc-source-select');
  sel.innerHTML = '';
  const animeGroup = document.createElement('optgroup'); animeGroup.label = 'Animés';
  ANIME.forEach(a=>{ if(a.characters.length>=2){ const opt=document.createElement('option'); opt.value=`anime:${a.id}`; opt.textContent=a.title; animeGroup.appendChild(opt); } });
  const mangaGroup = document.createElement('optgroup'); mangaGroup.label = 'Mangas';
  MANGA.forEach(m=>{ if(m.characters.length>=2){ const opt=document.createElement('option'); opt.value=`manga:${m.id}`; opt.textContent=m.title; mangaGroup.appendChild(opt); } });
  sel.appendChild(animeGroup);
  sel.appendChild(mangaGroup);
  updateAucSourceCount();
}
function updateAucSourceCount(){
  const val = document.getElementById('auc-source-select').value;
  const countEl = document.getElementById('auc-source-count');
  if(!val){ countEl.textContent = ''; return; }
  const [type,id] = val.split(':');
  const chars = getSourceCharacters(type,id);
  countEl.textContent = `${chars.length} personnages disponibles → ${chars.length} manches.`;
}
document.getElementById('auc-source-select').addEventListener('change', updateAucSourceCount);
populateAucSourceSelect();

function aucLotCardHtml(char, mode){
  if(mode === 'mystery'){
    return `
      <div class="auc-lot-avatar" style="background:${GRAYS[Math.floor(Math.random()*GRAYS.length)]}">?</div>
      <div class="auc-lot-name">Personnage mystère</div>
      <div class="auc-lot-sub">Indice : ${char.desc}</div>`;
  }
  const bg = char.image ? `background-image:url('${char.image}')` : `background:${GRAYS[Math.floor(Math.random()*GRAYS.length)]}`;
  return `
    <div class="auc-lot-avatar" style="${bg}">${char.image ? '' : char.name[0]}</div>
    <div class="auc-lot-name">${char.name}</div>
    <div class="auc-lot-sub">${char.role} — ${char.anime}</div>`;
}

document.getElementById('auc-start').addEventListener('click', ()=>{
  const errEl = document.getElementById('auc-setup-error');
  errEl.classList.remove('show');
  const val = document.getElementById('auc-source-select').value;
  if(!val){ errEl.textContent = 'Choisis un anime ou un manga.'; errEl.classList.add('show'); return; }
  const [type, id] = val.split(':');
  const chars = getSourceCharacters(type, id);
  if(chars.length < 2){ errEl.textContent = 'Il faut au moins 2 personnages dans la série choisie.'; errEl.classList.add('show'); return; }

  const names = readNames('#auc-name-inputs input');
  auc.players = names.map(name=> ({ name, budget: auc.budget, roster: [] }));
  auc.sourceType = type; auc.sourceId = id;
  auc.pool = shuffle(chars);
  auc.currentRoundIdx = 0;

  document.getElementById('auc-setup').style.display = 'none';
  startAucRound();
});

function startAucRound(){
  auc.currentChar = auc.pool[auc.currentRoundIdx];
  document.getElementById('auc-reveal').style.display = 'none';
  document.getElementById('auc-round').style.display = 'block';
  document.getElementById('auc-round-progress').innerHTML = `Manche <b>${auc.currentRoundIdx+1}</b> / ${auc.pool.length}`;
  document.getElementById('auc-lot-card').innerHTML = aucLotCardHtml(auc.currentChar, auc.revealMode);

  const winnerSel = document.getElementById('auc-winner-select');
  winnerSel.innerHTML = '<option value="none">Personne (invendu)</option>' +
    auc.players.map((p,i)=> `<option value="${i}">${p.name} (${p.budget} pts restants)</option>`).join('');
  document.getElementById('auc-price-input').value = '';
  document.getElementById('auc-round-error').classList.remove('show');
}

document.getElementById('auc-validate-round-btn').addEventListener('click', ()=>{
  const errEl = document.getElementById('auc-round-error');
  errEl.classList.remove('show');
  const winnerVal = document.getElementById('auc-winner-select').value;
  let price = parseInt(document.getElementById('auc-price-input').value);
  if(isNaN(price) || price < 0) price = 0;

  let winnerIdx = null;
  if(winnerVal !== 'none'){
    winnerIdx = parseInt(winnerVal);
    if(price > auc.players[winnerIdx].budget){
      errEl.textContent = `${auc.players[winnerIdx].name} n'a que ${auc.players[winnerIdx].budget} pts restants.`;
      errEl.classList.add('show');
      return;
    }
  }

  document.getElementById('auc-round').style.display = 'none';
  document.getElementById('auc-reveal').style.display = 'block';
  document.getElementById('auc-reveal-lot-card').innerHTML = aucLotCardHtml(auc.currentChar, 'known');

  const banner = document.getElementById('auc-winner-banner');
  if(winnerIdx !== null){
    auc.players[winnerIdx].budget -= price;
    auc.players[winnerIdx].roster.push(auc.currentChar);
    banner.innerHTML = `<b>${auc.players[winnerIdx].name} remporte ${auc.currentChar.name} pour ${price} pts !</b>${tierModeLabel(auc.scoreMode)} de ce personnage : ${tierStars(tierOf(auc.currentChar.name, auc.scoreMode))}`;
  } else {
    banner.innerHTML = `<b>${auc.currentChar.name} reste invendu.</b>`;
  }

  const nextBtn = document.getElementById('auc-next-round-btn');
  nextBtn.textContent = (auc.currentRoundIdx+1 < auc.pool.length) ? 'Manche suivante →' : 'Voir les résultats →';
});

document.getElementById('auc-next-round-btn').addEventListener('click', ()=>{
  auc.currentRoundIdx++;
  if(auc.currentRoundIdx < auc.pool.length){
    startAucRound();
  } else {
    showAucResult();
  }
});

function showAucResult(){
  window.mxEvt && window.mxEvt('auc', {});
  document.getElementById('auc-reveal').style.display = 'none';
  document.getElementById('auc-result').style.display = 'block';

  const scored = auc.players.map(p=> ({
    ...p,
    quality: p.roster.reduce((s,c)=> s + tierOf(c.name, auc.scoreMode), 0)
  }));
  const ranked = scored.slice().sort((a,b)=> b.quality - a.quality || b.budget - a.budget);
  let again = document.getElementById('auc-again');
  if(!again){ again = document.createElement('button'); again.id = 'auc-again'; again.className = 'form-submit'; again.style.cssText = 'max-width:260px; margin:22px auto 0; display:block;'; again.textContent = 'Revanche (mêmes réglages)';
    const rs = document.getElementById('auc-restart'); rs.parentNode.insertBefore(again, rs); rs.textContent = 'Changer les réglages'; rs.classList.add('back-btn'); rs.classList.remove('form-submit');
    again.addEventListener('click', ()=>{ document.getElementById('auc-result').style.display = 'none'; document.getElementById('auc-setup').style.display = 'block'; document.getElementById('auc-start').click(); }); }
  document.getElementById('auc-result-banner').textContent = `🏆 ${ranked[0].name} remporte la collection avec le plus de ${tierModeLabel(auc.scoreMode).toLowerCase()} ! (${ranked[0].quality} pts)`;

  document.getElementById('auc-result-boards').innerHTML = ranked.map((p,i)=>`
    <div class="auc-roster-card">
      <div class="auc-roster-head">
        <b>${i+1}. ${gEsc(p.name)}</b>
        <span class="imp-word-hint" style="margin:0;">${tierModeLabel(auc.scoreMode)} totale : ${p.quality} · ${p.budget} pts restants</span>
      </div>
      <div class="auc-roster-items">
        ${p.roster.length ? p.roster.map(c=>`<span class="auc-roster-chip">${c.name} ${tierStars(tierOf(c.name, auc.scoreMode))}</span>`).join('') : ''}
      </div>
      ${p.roster.length ? '' : '<div class="auc-roster-empty">Aucun personnage remporté.</div>'}
    </div>`).join('');
}
function quitAuction(){
  ['auc-round','auc-reveal','auc-result'].forEach(id=> document.getElementById(id).style.display = 'none');
  document.getElementById('auc-setup').style.display = 'block';
}
document.getElementById('auc-restart').addEventListener('click', quitAuction);
document.getElementById('auc-quit-round-btn').addEventListener('click', quitAuction);
document.getElementById('auc-quit-reveal-btn').addEventListener('click', quitAuction);


// Encadré « Comment jouer ? » sur les jeux
(function(){
  const R = {"imposter": "<ol><li>Chaque joueur découvre son mot en secret (on se passe le téléphone).</li><li>La plupart ont le même mot (Civils). Les Undercover ont un mot proche. Mr. White n'a pas de mot.</li><li>Chacun décrit son mot en une phrase, sans le dire, dans l'ordre affiché.</li><li>Votez pour éliminer un joueur. Les Civils gagnent s'ils éliminent tous les infiltrés ; les infiltrés gagnent s'ils sont aussi nombreux que les Civils.</li><li>Si Mr. White est éliminé, il peut tenter de deviner le mot des Civils : s'il trouve, il gagne seul.</li></ol><p>Points de la soirée : Civil gagnant +2, Undercover gagnant +5, Mr. White gagnant +6.</p>", "auction": "<ol><li>Chaque joueur démarre avec le même budget.</li><li>Un personnage de la série choisie est mis aux enchères à chaque manche : enchérissez à voix haute.</li><li>Le meneur indique qui l'a remporté et à quel prix ; le prix est retiré du budget.</li><li>À la fin, la collection la plus forte (puissance ou qualité d'écriture, selon le réglage) gagne. En cas d'égalité, le plus gros budget restant l'emporte.</li></ol><p>Astuce : « Indice mystère » cache le nom du personnage jusqu'à la vente, pour plus de bluff.</p>", "blindtest": "<ol><li>Écoute l'extrait : opening, ending ou bande originale (OST).</li><li>Choisis le bon animé parmi 4 propositions (touches 1 à 4 au clavier).</li><li>Plus tu réponds vite, plus tu marques. Enchaîne 3 bonnes réponses pour un bonus de série.</li></ol>"};
  Object.keys(R).forEach(v=>{
    const hero = document.querySelector('#view-'+v+' .hero'); if(!hero || document.getElementById('rules-'+v)) return;
    const d = document.createElement('details'); d.className = 'g-rules'; d.id = 'rules-'+v;
    d.innerHTML = '<summary>Comment jouer ?</summary><div>' + R[v] + '</div>';
    hero.insertAdjacentElement('afterend', d);
  });
})();
// ============== AUCTION ONLINE (multijoueur, via Firebase) ==============
document.getElementById('auc-mode-local-btn').addEventListener('click', ()=>{
  document.getElementById('auc-mode-local-btn').classList.add('active');
  document.getElementById('auc-mode-online-btn').classList.remove('active');
  document.getElementById('auc-local-mode').style.display = 'block';
  document.getElementById('auc-online-mode').style.display = 'none';
});
document.getElementById('auc-mode-online-btn').addEventListener('click', ()=>{
  document.getElementById('auc-mode-online-btn').classList.add('active');
  document.getElementById('auc-mode-local-btn').classList.remove('active');
  document.getElementById('auc-local-mode').style.display = 'none';
  document.getElementById('auc-online-mode').style.display = 'block';
});
document.getElementById('auc-on-tab-create').addEventListener('click', ()=>{
  document.getElementById('auc-on-tab-create').classList.add('active');
  document.getElementById('auc-on-tab-join').classList.remove('active');
  document.getElementById('auc-on-create-form').style.display = 'block';
  document.getElementById('auc-on-join-form').style.display = 'none';
});
document.getElementById('auc-on-tab-join').addEventListener('click', ()=>{
  document.getElementById('auc-on-tab-join').classList.add('active');
  document.getElementById('auc-on-tab-create').classList.remove('active');
  document.getElementById('auc-on-join-form').style.display = 'block';
  document.getElementById('auc-on-create-form').style.display = 'none';
});

function populateAucOnlineSourceSelect(){
  const sel = document.getElementById('auc-on-source-select');
  sel.innerHTML = '';
  const animeGroup = document.createElement('optgroup'); animeGroup.label = 'Animés';
  ANIME.forEach(a=>{ if(a.characters.length>=2){ const opt=document.createElement('option'); opt.value=`anime:${a.id}`; opt.textContent=a.title; animeGroup.appendChild(opt); } });
  const mangaGroup = document.createElement('optgroup'); mangaGroup.label = 'Mangas';
  MANGA.forEach(m=>{ if(m.characters.length>=2){ const opt=document.createElement('option'); opt.value=`manga:${m.id}`; opt.textContent=m.title; mangaGroup.appendChild(opt); } });
  sel.appendChild(animeGroup);
  sel.appendChild(mangaGroup);
  updateAucOnlineSourceCount();
}
function updateAucOnlineSourceCount(){
  const val = document.getElementById('auc-on-source-select').value;
  const countEl = document.getElementById('auc-on-source-count');
  if(!val){ countEl.textContent = ''; return; }
  const [type,id] = val.split(':');
  const chars = getSourceCharacters(type,id);
  countEl.textContent = `${chars.length} personnages disponibles → ${chars.length} manches.`;
}
document.getElementById('auc-on-source-select').addEventListener('change', updateAucOnlineSourceCount);
populateAucOnlineSourceSelect();

let aucOnBudget = 500;
document.getElementById('auc-on-budget-plus').addEventListener('click', ()=>{
  if(aucOnBudget < 2000){ aucOnBudget += 100; document.getElementById('auc-on-budget-count').textContent = aucOnBudget; }
});
document.getElementById('auc-on-budget-minus').addEventListener('click', ()=>{
  if(aucOnBudget > 100){ aucOnBudget -= 100; document.getElementById('auc-on-budget-count').textContent = aucOnBudget; }
});
let aucOnRevealMode = 'known';
document.querySelectorAll('#auc-on-reveal-chips .chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#auc-on-reveal-chips .chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    aucOnRevealMode = chip.dataset.reveal;
  });
});
let aucOnScoreMode = 'power';
document.querySelectorAll('#auc-on-mode-chips .chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#auc-on-mode-chips .chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    aucOnScoreMode = chip.dataset.mode;
  });
});

let aucOnline = { roomCode:null, playerId:null, isHost:false, unsub:null, roomData:null };
const AUC_ROOMS = 'auction_rooms';

function showAucOnlineError(msg){
  const el = document.getElementById('auc-on-error');
  el.textContent = msg;
  el.classList.add('show');
}

document.getElementById('auc-on-create-btn').addEventListener('click', async ()=>{
  const name = document.getElementById('auc-on-host-name').value.trim();
  const srcVal = document.getElementById('auc-on-source-select').value;
  document.getElementById('auc-on-error').classList.remove('show');
  if(!name){ showAucOnlineError('Entre ton nom.'); return; }
  if(!srcVal){ showAucOnlineError('Choisis un anime ou un manga.'); return; }
  const [sourceType, sourceId] = srcVal.split(':');
  const chars = getSourceCharacters(sourceType, sourceId);
  if(chars.length < 2){ showAucOnlineError('Il faut au moins 2 personnages dans la série choisie.'); return; }

  aucOnline.playerId = genPlayerId();
  aucOnline.isHost = true;
  const code = genRoomCode();
  const roomDoc = {
    hostId: aucOnline.playerId,
    sourceType, sourceId,
    budget: aucOnBudget,
    revealMode: aucOnRevealMode,
    scoreMode: aucOnScoreMode,
    status: 'lobby',
    players: [{ id: aucOnline.playerId, name, budget: aucOnBudget, roster: [] }],
    pool: shuffle(chars),
    currentRoundIdx: 0,
    lastResult: null,
    createdAt: Date.now()
  };
  await waitForFirebase();
  await window.fbCreateRoom(code, roomDoc, AUC_ROOMS);
  aucOnline.roomCode = code;
  subscribeToAucRoom(code);
});

document.getElementById('auc-on-join-btn').addEventListener('click', async ()=>{
  const name = document.getElementById('auc-on-join-name').value.trim();
  const code = document.getElementById('auc-on-join-code').value.trim().toUpperCase();
  document.getElementById('auc-on-error').classList.remove('show');
  if(!name || !code){ showAucOnlineError('Entre ton nom et le code de la salle.'); return; }
  await waitForFirebase();
  const room = await window.fbGetRoom(code, AUC_ROOMS);
  if(!room){ showAucOnlineError('Salle introuvable — vérifie le code.'); return; }
  if(room.status !== 'lobby'){ showAucOnlineError('Cette partie a déjà commencé.'); return; }
  aucOnline.playerId = genPlayerId();
  aucOnline.isHost = false;
  const newPlayers = [...room.players, { id: aucOnline.playerId, name, budget: room.budget, roster: [] }];
  await window.fbUpdateRoom(code, { players: newPlayers }, AUC_ROOMS);
  aucOnline.roomCode = code;
  subscribeToAucRoom(code);
});

function subscribeToAucRoom(code){
  document.getElementById('auc-on-entry').style.display = 'none';
  if(aucOnline.unsub) aucOnline.unsub();
  aucOnline.unsub = window.fbListenRoom(code, (data)=>{
    if(!data) return;
    aucOnline.roomData = data;
    renderAucOnlineState();
  }, AUC_ROOMS);
}

function aucOnlineMe(){
  if(!aucOnline.roomData) return null;
  return aucOnline.roomData.players.find(p=>p.id===aucOnline.playerId);
}

function renderAucOnlineState(){
  const stages = ['auc-on-lobby','auc-on-play','auc-on-result-view'];
  stages.forEach(id=> document.getElementById(id).style.display = 'none');
  const room = aucOnline.roomData;

  if(room.status === 'lobby'){
    document.getElementById('auc-on-lobby').style.display = 'block';
    document.getElementById('auc-on-room-code').textContent = aucOnline.roomCode;
    const sourceTitle = room.sourceType==='anime' ? (ANIME.find(a=>a.id===room.sourceId)||{}).title : (MANGA.find(m=>m.id===room.sourceId)||{}).title;
    document.getElementById('auc-on-lobby-info').textContent = `${sourceTitle} · ${room.pool.length} manches · Budget ${room.budget} pts · ${tierModeLabel(room.scoreMode)}`;
    document.getElementById('auc-on-lobby-players').innerHTML = room.players.map(p=>
      `<div class="imp-player-row"><span>${p.name}${p.id===room.hostId ? ' (hôte)' : ''}</span></div>`
    ).join('');
    const startBtn = document.getElementById('auc-on-start-btn');
    const waitMsg = document.getElementById('auc-on-wait-msg');
    if(aucOnline.isHost){
      startBtn.style.display = 'inline-block';
      waitMsg.style.display = 'none';
      startBtn.disabled = room.players.length < 2;
      startBtn.textContent = room.players.length < 2 ? `Minimum 2 joueurs (${room.players.length}/2)` : 'Démarrer les enchères';
    } else {
      startBtn.style.display = 'none';
      waitMsg.style.display = 'block';
    }
  }
  else if(room.status === 'active'){
    document.getElementById('auc-on-play').style.display = 'block';
    document.getElementById('auc-on-round-progress').innerHTML = `Manche <b>${room.currentRoundIdx+1}</b> / ${room.pool.length}`;
    const currentChar = room.pool[room.currentRoundIdx];
    document.getElementById('auc-on-lot-card').innerHTML = aucLotCardHtml(currentChar, room.lastResult ? 'known' : room.revealMode);

    const resultWrap = document.getElementById('auc-on-result-banner-wrap');
    const bidPanel = document.getElementById('auc-on-bid-panel');

    if(room.lastResult){
      bidPanel.style.display = 'none';
      resultWrap.style.display = 'block';
      const r = room.lastResult;
      document.getElementById('auc-on-round-banner').innerHTML = r.winnerName
        ? `<b>${r.winnerName} remporte ${currentChar.name} pour ${r.price} pts !</b>${tierModeLabel(room.scoreMode)} : ${tierStars(tierOf(currentChar.name, room.scoreMode))}`
        : `<b>${currentChar.name} reste invendu.</b>`;
      const nextBtn = document.getElementById('auc-on-next-round-btn');
      const waitNextMsg = document.getElementById('auc-on-wait-next-msg');
      if(aucOnline.isHost){
        nextBtn.style.display = 'inline-block';
        waitNextMsg.style.display = 'none';
        nextBtn.textContent = (room.currentRoundIdx+1 < room.pool.length) ? 'Manche suivante →' : 'Voir les résultats →';
      } else {
        nextBtn.style.display = 'none';
        waitNextMsg.style.display = 'block';
      }
    } else {
      resultWrap.style.display = 'none';
      renderAucBidPanel(room);
    }
  }
  else if(room.status === 'finished'){
    window.mxEvt && window.mxEvt('auc', {room: aucOnline.roomCode});
    document.getElementById('auc-on-result-view').style.display = 'block';
    const scored = room.players.map(p=> ({ ...p, quality: p.roster.reduce((s,c)=> s + tierOf(c.name, room.scoreMode), 0) }));
    const ranked = scored.slice().sort((a,b)=> b.quality - a.quality || b.budget - a.budget);
    document.getElementById('auc-on-result-banner').textContent = `🏆 ${ranked[0].name} remporte la collection avec le plus de ${tierModeLabel(room.scoreMode).toLowerCase()} ! (${ranked[0].quality} pts)`;
    document.getElementById('auc-on-result-boards').innerHTML = ranked.map((p,i)=>`
      <div class="auc-roster-card">
        <div class="auc-roster-head">
          <b>${i+1}. ${gEsc(p.name)}</b>
          <span class="imp-word-hint" style="margin:0;">${tierModeLabel(room.scoreMode)} totale : ${p.quality} · ${p.budget} pts restants</span>
        </div>
        <div class="auc-roster-items">
          ${p.roster.length ? p.roster.map(c=>`<span class="auc-roster-chip">${c.name} ${tierStars(tierOf(c.name, room.scoreMode))}</span>`).join('') : ''}
        </div>
        ${p.roster.length ? '' : '<div class="auc-roster-empty">Aucun personnage remporté.</div>'}
      </div>`).join('');
  }
}

// --- Enchères tour par tour : chaque joueur mise depuis son téléphone ---
function aucRoundInit(players, roundIdx){
  const n = players.length;
  let turn = -1;
  for(let k=0;k<n;k++){
    const i = (roundIdx + k) % n;
    if(players[i].budget > 0){ turn = i; break; }
  }
  const out = { bid: null, passed: [], turn };
  if(turn === -1) out.lastResult = { winnerName: null, price: 0 };
  return out;
}
// prochain joueur pouvant encore miser (pas passé, pas le meneur, assez de budget)
function aucNextTurn(room, fromIdx, bid, passed){
  const n = room.players.length;
  const cur = bid ? bid.price : 0;
  for(let k=1;k<=n;k++){
    const i = (fromIdx + k) % n;
    const p = room.players[i];
    if(passed.includes(p.id)) continue;
    if(bid && p.id === bid.pid) continue;
    if(p.budget <= cur) continue;
    return i;
  }
  return -1;
}
async function aucFinishLot(room, bid){
  const currentChar = room.pool[room.currentRoundIdx];
  if(!bid){
    await window.fbUpdateRoom(aucOnline.roomCode, { bid:null, passed:[], turn:-1, lastResult:{ winnerName:null, price:0 } }, AUC_ROOMS);
    return;
  }
  const newPlayers = room.players.map(p=> p.id===bid.pid ? { ...p, budget: p.budget - bid.price, roster: [...p.roster, currentChar] } : p);
  const winner = room.players.find(p=>p.id===bid.pid);
  await window.fbUpdateRoom(aucOnline.roomCode, { players:newPlayers, bid:null, passed:[], turn:-1, lastResult:{ winnerName:winner.name, price:bid.price } }, AUC_ROOMS);
}
function renderAucBidPanel(room){
  const panel = document.getElementById('auc-on-bid-panel');
  panel.style.display = 'block';
  const bid = room.bid || null;
  const passed = room.passed || [];
  const turnIdx = (typeof room.turn === 'number') ? room.turn : -1;
  const turnPlayer = room.players[turnIdx];
  const myTurn = !!turnPlayer && turnPlayer.id === aucOnline.playerId;
  const leader = bid ? room.players.find(p=>p.id===bid.pid) : null;
  document.getElementById('auc-on-bid-status').innerHTML = bid
    ? `${bid.price} pts <small>mise de ${leader ? leader.name : '?'}</small>`
    : `Aucune mise <small>le premier joueur ouvre les enchères</small>`;
  document.getElementById('auc-on-bid-players').innerHTML = room.players.map((p,i)=>{
    const cls = ['auc-bid-pill'];
    if(i===turnIdx) cls.push('turn');
    if(passed.includes(p.id)) cls.push('out');
    if(bid && p.id===bid.pid) cls.push('lead');
    return `<span class="${cls.join(' ')}">${p.name}${p.id===aucOnline.playerId?' (toi)':''} · ${p.budget} pts${passed.includes(p.id)?' · passe':''}</span>`;
  }).join('');
  const myBox = document.getElementById('auc-on-my-turn');
  const waitMsg = document.getElementById('auc-on-wait-turn-msg');
  if(myTurn){
    myBox.style.display = 'block';
    waitMsg.style.display = 'none';
    const me = aucOnlineMe();
    const min = (bid ? bid.price : 0) + 1;
    const input = document.getElementById('auc-on-bid-input');
    input.min = min; input.max = me.budget;
    const key = room.currentRoundIdx + ':' + (bid ? bid.price : 0) + ':' + turnIdx;
    if(input.dataset.key !== key){ input.dataset.key = key; input.value = min; }
    document.getElementById('auc-on-bid-label').textContent = bid ? `Surenchérir (min ${min}, max ${me.budget})` : `Ouvrir les enchères (max ${me.budget})`;
    document.getElementById('auc-on-bid-btn').textContent = bid ? 'Surenchérir' : 'Miser';
    document.getElementById('auc-on-pass-btn').textContent = bid ? 'Passer (laisser)' : 'Passer';
    document.getElementById('auc-on-round-error').classList.remove('show');
  } else {
    myBox.style.display = 'none';
    waitMsg.style.display = 'block';
    waitMsg.textContent = turnPlayer ? `Au tour de ${turnPlayer.name}…` : 'Fin de la manche…';
  }
}
document.querySelectorAll('#auc-on-bid-quick .chip').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    const room = aucOnline.roomData; if(!room) return;
    const input = document.getElementById('auc-on-bid-input');
    const base = room.bid ? room.bid.price : 0;
    input.value = base + parseInt(btn.dataset.add);
  });
});

document.getElementById('auc-on-start-btn').addEventListener('click', async ()=>{
  if(!aucOnline.isHost || !aucOnline.roomData) return;
  const room = aucOnline.roomData;
  await window.fbUpdateRoom(aucOnline.roomCode, { status: 'active', ...aucRoundInit(room.players, 0) }, AUC_ROOMS);
});

document.getElementById('auc-on-bid-btn').addEventListener('click', async ()=>{
  const room = aucOnline.roomData;
  if(!room || room.lastResult) return;
  const turnPlayer = room.players[room.turn];
  if(!turnPlayer || turnPlayer.id !== aucOnline.playerId) return;
  const errEl = document.getElementById('auc-on-round-error');
  errEl.classList.remove('show');
  const price = parseInt(document.getElementById('auc-on-bid-input').value);
  const cur = room.bid ? room.bid.price : 0;
  if(isNaN(price) || price <= cur){ errEl.textContent = `Ta mise doit dépasser ${cur} pts.`; errEl.classList.add('show'); return; }
  if(price > turnPlayer.budget){ errEl.textContent = `Tu n'as que ${turnPlayer.budget} pts.`; errEl.classList.add('show'); return; }
  const bid = { pid: turnPlayer.id, price };
  const passed = room.passed || [];
  const next = aucNextTurn(room, room.turn, bid, passed);
  if(next === -1){ await aucFinishLot(room, bid); return; }
  await window.fbUpdateRoom(aucOnline.roomCode, { bid, turn: next }, AUC_ROOMS);
});

document.getElementById('auc-on-pass-btn').addEventListener('click', async ()=>{
  const room = aucOnline.roomData;
  if(!room || room.lastResult) return;
  const turnPlayer = room.players[room.turn];
  if(!turnPlayer || turnPlayer.id !== aucOnline.playerId) return;
  const bid = room.bid || null;
  const passed = [...(room.passed || []), turnPlayer.id];
  const next = aucNextTurn(room, room.turn, bid, passed);
  if(next === -1){ await aucFinishLot(room, bid); return; }
  await window.fbUpdateRoom(aucOnline.roomCode, { passed, turn: next }, AUC_ROOMS);
});

document.getElementById('auc-on-next-round-btn').addEventListener('click', async ()=>{
  const room = aucOnline.roomData;
  const nextIdx = room.currentRoundIdx + 1;
  if(nextIdx < room.pool.length){
    await window.fbUpdateRoom(aucOnline.roomCode, { currentRoundIdx: nextIdx, lastResult: null, ...aucRoundInit(room.players, nextIdx) }, AUC_ROOMS);
  } else {
    await window.fbUpdateRoom(aucOnline.roomCode, { status: 'finished' }, AUC_ROOMS);
  }
});

function quitAuctionOnline(){
  if(aucOnline.unsub) aucOnline.unsub();
  aucOnline = { roomCode:null, playerId:null, isHost:false, unsub:null, roomData:null };
  document.getElementById('auc-on-host-name').value = '';
  document.getElementById('auc-on-join-name').value = '';
  document.getElementById('auc-on-join-code').value = '';
  document.getElementById('auc-on-entry').style.display = 'block';
  ['auc-on-lobby','auc-on-play','auc-on-result-view'].forEach(id=> document.getElementById(id).style.display='none');
}
document.getElementById('auc-on-restart').addEventListener('click', quitAuctionOnline);
document.getElementById('auc-on-quit-lobby-btn').addEventListener('click', quitAuctionOnline);
document.getElementById('auc-on-quit-play-btn').addEventListener('click', quitAuctionOnline);

// ============== BLIND TEST ==============
(function(){
  const BT_EXTRA = [["Naruto","Opening","Go!!!","FLOW"],["Naruto","Opening","Closer","Joe Inoue"],["Naruto","Opening","Hero's Come Back!!","nobodyknows+"],["Naruto","Opening","Distance","Long Shot Party"],["Naruto","Opening","Sign","FLOW"],["Naruto","Opening","Silhouette","KANA-BOON"],["Naruto","Opening","Blood Circulator","Asian Kung-Fu Generation"],["Naruto","Opening","Diver","NICO Touches the Walls"],["Naruto","Ending","Yellow Moon","Akeboshi"],["Naruto","Ending","Harmonia","Rythem"],["Naruto","Ending","Ding! Dong! Dang!","Natsuko Aso"],["Naruto","Ending","Long Kiss Goodbye","Halcali"],["One Piece","Opening","Brand New World","D-51"],["One Piece","Opening","Bon Voyage!","Bon-Bon Blanco"],["One Piece","Opening","Share the World","TVXQ"],["One Piece","Opening","One Day","The ROOTLESS"],["One Piece","Opening","We Go!","Hiroshi Kitadani"],["One Piece","Opening","Fight Together","Namie Amuro"],["One Piece","Opening","Wake up!","AAA"],["One Piece","Opening","Super Powers","V6"],["One Piece","Opening","Over the Top","Hiroshi Kitadani"],["L'Attaque des Titans","Opening","Jiyuu no Tsubasa","Linked Horizon"],["L'Attaque des Titans","Opening","Shinzou wo Sasageyo!","Linked Horizon"],["L'Attaque des Titans","Opening","Shoukei to Shikabane no Michi","Linked Horizon"],["L'Attaque des Titans","Opening","Red Swan","Yoshiki feat. Hyde"],["L'Attaque des Titans","Opening","My War","Shinsei Kamattechan"],["L'Attaque des Titans","Ending","Great Escape","cinema staff"],["L'Attaque des Titans","Ending","Yuugure no Tori","Shinsei Kamattechan"],["L'Attaque des Titans","Ending","Akuma no Ko","Ai Higuchi"],["My Hero Academia","Opening","Polaris","BLUE ENCOUNT"],["My Hero Academia","Opening","Make my Story","Lenny code fiction"],["My Hero Academia","Ending","Long Hope Philia","Masaki Suda"],["Demon Slayer","Opening","Zankyou Sanka","Aimer"],["Demon Slayer","Opening","Kizuna no Kiseki","MAN WITH A MISSION x milet"],["Demon Slayer","Opening","Shirogane","Keina Suda"],["Demon Slayer","Ending","Asa ga Kuru","Aimer"],["Demon Slayer","Ending","Kamado Tanjirou no Uta","Go Shiina feat. Nami Nakagawa"],["Jujutsu Kaisen","Opening","Ao no Sumika","Tatsuya Kitani"],["Jujutsu Kaisen","Opening","SPECIALZ","King Gnu"],["Jujutsu Kaisen","Ending","Akari","Soushi Sakiyama"],["Jujutsu Kaisen","Ending","Where Our Blue Is","Tatsuya Kitani"],["Chainsaw Man","Ending","Chainsaw Blood","Vaundy"],["Chainsaw Man","Opening","IRIS OUT","Kenshi Yonezu"],["Chainsaw Man","Ending","JANE DOE","Kenshi Yonezu x Hikaru Utada"],["Hunter x Hunter","Ending","Hyori Ittai","Yuzu"],["Fullmetal Alchemist: Brotherhood","Opening","Hologram","NICO Touches the Walls"],["Fullmetal Alchemist: Brotherhood","Opening","Golden Time Lover","Sukima Switch"],["Fullmetal Alchemist: Brotherhood","Opening","Period","Chemistry"],["Fullmetal Alchemist: Brotherhood","Ending","Uso","SID"],["Dragon Ball Z","Opening","Dragon Soul","Takayoshi Tanimoto"],["Bleach","Opening","Ichirin no Hana","HIGH and MIGHTY COLOR"],["Bleach","Opening","Rolling Star","YUI"],["Bleach","Opening","D-tecnoLife","UVERworld"],["Bleach","Opening","Velonica","Aqua Timez"],["Bleach","Ending","Houkiboshi","Younha"],["Bleach","Ending","Alones","Aqua Timez"],["Spy x Family","Ending","Souvenir","BUMP OF CHICKEN"],["Vinland Saga","Opening","Dark Crow","MAN WITH A MISSION"],["Code Geass","Ending","Mosaic Kakera","SunSet Swish"],["Fairy Tail","Opening","Masayume Chasing","BoA"],["Fairy Tail","Opening","Evidence","Daisy x Daisy"],["Fairy Tail","Opening","R.P.G. ~Rockin' Playing Game~","SuG"],["Sword Art Online","Opening","Innocence","Eir Aoi"],["Sword Art Online","Opening","Ignite","Eir Aoi"],["Sword Art Online","Opening","Adamas","LiSA"],["Sword Art Online","Ending","Iris","Eir Aoi"],["Sword Art Online","Ending","Startear","Haruka Tomatsu"],["Haikyu!!","Opening","Fly High!!","BURNOUT SYNDROMES"],["Haikyu!!","Opening","Hikari Are","BURNOUT SYNDROMES"],["Haikyu!!","Opening","Phoenix","BURNOUT SYNDROMES"],["Black Clover","Opening","Black Catcher","Vickeblanka"],["Black Clover","Opening","Black Rover","Vickeblanka"],["Black Clover","Opening","Guess Who Is Back","Kumi Kouda"],["Black Clover","Opening","Gamushara","Miyuna"],["The Promised Neverland","Opening","Identity","MYTH & ROID"],["Re:Zero","Opening","Paradisus-Paradoxum","MYTH & ROID"],["Re:Zero","Opening","Realize","Konomi Suzuki"],["Re:Zero","Ending","Stay Alive","Rie Takahashi"],["Steins;Gate","Ending","Sky Clad no Kansokusha","Kanako Ito"],["Steins;Gate","Opening","Fatima","Kanako Ito"],["Mob Psycho 100","Opening","99","MOB CHOIR"],["Overlord","Opening","Go Cry Go","OxT"],["Overlord","Opening","Hydra","MYTH & ROID"],["Overlord","Opening","Hollow Hunger","OxT"],["Overlord","Ending","Voracity","MYTH & ROID"],["Overlord","Ending","Silent Solitude","MYTH & ROID"],["That Time I Got Reincarnated as a Slime","Opening","Nameless Story","Takuma Terashima"],["That Time I Got Reincarnated as a Slime","Opening","Storyteller","Takuma Terashima"],["Konosuba","Opening","Tomorrow","Machico"],["Konosuba","Ending","Chiisana Boukensha","Sora Amamiya, Rie Takahashi, Ai Kayano"],["The Rising of the Shield Hero","Opening","Faith","MADKID"],["One Punch Man","Opening","Seijaku no Apostle","JAM Project"],["Tokyo Ghoul","Ending","Glassy Sky","Queen Bee"],["Tokyo Ghoul","Opening","Munou","Osterreich"],["Tokyo Ghoul","Opening","Asphyxia","Cö shu Nie"],["Tokyo Ghoul","Opening","Katharsis","TK from Ling tosite sigure"],["Violet Evergarden","Opening","Sincerely","TRUE"],["Violet Evergarden","Ending","Michishirube","Minori Chihara"],["Your Lie in April","Opening","Nanairo Symphony","Coalamode."],["Your Lie in April","Ending","Orange","7!!"],["Toradora","Opening","Silky Heart","Yui Horie"],["Toradora","Ending","Vanilla Salt","Yui Horie"],["Toradora","Ending","Orange","Yui Horie"],["Neon Genesis Evangelion","Ending","Komm, Susser Tod","Arianne"],["Neon Genesis Evangelion","Ending","One Last Kiss","Hikaru Utada"],["Neon Genesis Evangelion","Ending","Sakura Nagashi","Hikaru Utada"],["JoJo's Bizarre Adventure","Opening","Bloody Stream","Coda"],["JoJo's Bizarre Adventure","Opening","Stand Proud","Jin Hashimoto"],["JoJo's Bizarre Adventure","Opening","Great Days","Coda"],["JoJo's Bizarre Adventure","Opening","Fighting Gold","Coda"],["JoJo's Bizarre Adventure","Opening","Uragirimono no Requiem","Daisuke Hasegawa"],["JoJo's Bizarre Adventure","Opening","Crazy Noisy Bizarre Town","JO☆STARS"],["JoJo's Bizarre Adventure","Ending","Roundabout","Yes"],["Erased","Ending","Sore ga Chiisana Hikari no Youna","Sayuri"],["Bocchi the Rock!","Opening","Seishun Complex","Kessoku Band"],["Bocchi the Rock!","Ending","Karakara","Kessoku Band"],["Oshi no Ko","Opening","Mephisto","Ziyoou-vachi"],["Ranking of Kings","Opening","Hadaka no Yuusha","Vaundy"],["Samurai Champloo","Opening","Battlecry","Nujabes feat. Shing02"],["Samurai Champloo","Ending","Shiki no Uta","MINMI"],["Death Parade","Opening","Flyers","BRADIO"],["Spice and Wolf","Opening","Tabi no Tochuu","Natsumi Kiyoura"],["Spice and Wolf","Ending","Rotation","Natsumi Kiyoura"],["Hyouka","Opening","Yasashisa no Riyuu","ChouCho"],["Rascal Does Not Dream of Bunny Girl Senpai","Opening","Kimi no Sei","the peggies"],["Anohana","Opening","Aoi Shiori","Galileo Galilei"],["Angel Beats!","Opening","My Soul, Your Beats!","Lia"],["Angel Beats!","Ending","Brave Song","Aoi Tada"],["Miss Kobayashi's Dragon Maid","Opening","Aozora no Rhapsody","fhana"],["Charlotte","Opening","Bravely You","Lia"],["Beyond The Boundary","Opening","Kyoukai no Kanata","Minori Chihara"],["Ghost in the Shell: Stand Alone Complex","Opening","Rise","Origa"],["Trigun","Opening","H.T.","Tsuneo Imahori"],["Rurouni Kenshin","Opening","Sobakasu","JUDY AND MARY"],["Rurouni Kenshin","Opening","Heart of Sword ~Yoake Mae~","T.M.Revolution"],["Inuyasha","Opening","Change the World","V6"],["Inuyasha","Opening","Grip!","Every Little Thing"],["Inuyasha","Ending","Fukai Mori","Do As Infinity"],["Inuyasha","Ending","Every Heart","BoA"],["Inuyasha","Ending","My Will","Dream"],["Inuyasha","Ending","Dearest","Ayumi Hamasaki"],["Inuyasha","Ending","I Am","Ayumi Hamasaki"],["Inuyasha","Ending","Shinjitsu no Uta","Do As Infinity"],["Yu Yu Hakusho","Opening","Hohoemi no Bakudan","Matsuko Mawatari"],["Elfen Lied","Opening","Lilium","Kumiko Noma"],["Higurashi no Naku Koro ni","Opening","Higurashi no Naku Koro ni","Eiko Shimamiya"],["Higurashi no Naku Koro ni","Ending","Why, or Why not","Rekka Katakiri"],["Fate/Zero","Opening","to the beginning","Kalafina"],["Fate/Zero","Opening","Oath sign","LiSA"],["Psycho-Pass","Opening","Abnormalize","Ling tosite sigure"],["Psycho-Pass","Opening","Out of Control","Nothing's Carved In Stone"],["Psycho-Pass","Ending","Namae no Nai Kaibutsu","EGOIST"],["Psycho-Pass","Ending","All Alone With You","EGOIST"],["Durarara!!","Opening","Uragiri no Yuuyake","Theatre Brook"],["Durarara!!","Opening","Complication","ROOKiEZ is PUNK'D"],["Durarara!!","Ending","Trust Me","Yuya Matsushita"],["No Game No Life","Opening","This Game","Konomi Suzuki"],["Clannad","Opening","Megumeru","Lia"],["Clannad","Opening","Toki wo Kizamu Uta","Lia"],["Clannad","Ending","Dango Daikazoku","Chata"],["K-On!","Opening","Cagayake! GIRLS","Ho-kago Tea Time"],["K-On!","Opening","Go! Go! Maniac","Ho-kago Tea Time"],["K-On!","Opening","Utauyo!! MIRACLE","Ho-kago Tea Time"],["K-On!","Ending","Don't say \"lazy\"","Ho-kago Tea Time"],["K-On!","Ending","Fuwa Fuwa Time","Ho-kago Tea Time"],["Gintama","Opening","Samurai Heart (Some Like It Hot!!)","SPYAIR"],["Sailor Moon","Opening","Moonlight Densetsu","DALI"],["Sailor Moon","Opening","Moon Pride","Momoiro Clover Z"],["Parasyte -the maxim-","Opening","Let Me Hear","Fear, and Loathing in Las Vegas"],["Parasyte -the maxim-","Ending","It's the Right Time","Daichi Miura"],["Naruto","Opening","Newsong","tacica"],["One Piece","Opening","Kokoro no Chizu","BOYSTYLE"],["Fullmetal Alchemist: Brotherhood","Ending","Ray of Light","Shouko Nakagawa"],["Dragon Ball Z","Opening","We Gotta Power","Hironobu Kageyama"],["Vinland Saga","Opening","River","Anonymouz"],["Dragon Ball","Opening","Makafushigi Adventure!","Hiroki Takahashi"],["Dragon Ball","Ending","Romantic Ageru yo","Hiroki Takahashi"],["Dragon Ball Super","Opening","Chozetsu Dynamic!","Kazuya Yoshii"],["Dragon Ball Super","Opening","Genkai Toppa x Survivor","Kiyoshi Hikawa"],["Dragon Ball GT","Opening","Dan Dan Kokoro Hikarete ku","ZARD"],["Pokemon","Opening","Mezase Pokemon Master","Rica Matsumoto"],["Yuri!!! on Ice","Opening","History Maker","Dean Fujioka"],["Yuri!!! on Ice","Ending","You Only Live Once","Wataru Hatano"],["Kill la Kill","Opening","Ambiguous","GARNiDELiA"],["Kill la Kill","Ending","Don't Lose Your Way","Miku Sawai"],["Akame ga Kill!","Opening","Skyreach","Sora Amamiya"],["Akame ga Kill!","Opening","Liar Mask","Rika Mayama"],["Akame ga Kill!","Ending","Konna Sekai, Shiritakunakatta","Miku Sawai"],["Seraph of the End","Opening","X.U.","SawanoHiroyuki[nZk]:Gemie"],["Fire Force","Opening","Inferno","Mrs. GREEN APPLE"],["Tengen Toppa Gurren Lagann","Opening","Sorairo Days","Shoko Nakagawa"],["Digimon Adventure","Opening","Butter-Fly","Kouji Wada"],["Cardcaptor Sakura","Opening","Catch You Catch Me","Gumi"],["Slam Dunk","Opening","Kimi ga Suki da to Sakebitai","BAAD"],["Slam Dunk","Opening","Sekai ga Owaru made wa...","WANDS"],["Initial D","Opening","Deja Vu","Dave Rodgers"],["Initial D","Opening","Running in the 90s","Max Coveri"],["City Hunter","Ending","Get Wild","TM Network"],["Saint Seiya","Opening","Pegasus Fantasy","Make-Up"],["Great Teacher Onizuka","Opening","Driver's High","L'Arc~en~Ciel"],["The Melancholy of Haruhi Suzumiya","Opening","Bouken Desho Desho?","Aya Hirano"],["The Melancholy of Haruhi Suzumiya","Ending","Hare Hare Yukai","Aya Hirano, Minori Chihara, Yuko Goto"],["A Certain Scientific Railgun","Opening","Only My Railgun","fripSide"],["A Certain Scientific Railgun","Opening","Level 5 -judgelight-","fripSide"],["Eureka Seven","Opening","Days","FLOW"],["Darker than Black","Opening","Howling","Abingdon Boys School"],["Soul Eater","Opening","Resonance","T.M.Revolution"],["Soul Eater","Ending","Papermoon","Tommy february6"],["Bungo Stray Dogs","Opening","Trash Candy","GRANRODEO"],["Noragami","Opening","Goya no Machiawase","Hello Sleepwalkers"],["Noragami","Opening","Kyouran Hey Kids!!","THE ORAL CIGARETTES"],["Future Diary","Opening","Kuusou Mesorogiwi","Yousei Teikoku"],["Fate/stay night: Unlimited Blade Works","Opening","Brave Shine","Aimer"],["Kuroko's Basketball","Opening","Can Do","GRANRODEO"],["Free!","Opening","Rage on","OLDCODEX"],["Black Butler","Opening","Shiver","Lm.c"],["D.Gray-man","Opening","Innocent Sorrow","Abingdon Boys School"],["Blue Exorcist","Opening","Core Pride","UVERworld"],["Blue Exorcist","Opening","In My World","ROOKiEZ is PUNK'D"],["Aldnoah.Zero","Opening","aLIEz","SawanoHiroyuki[nZk]:mizuki"],["Kabaneri of the Iron Fortress","Opening","Ninelie","Aimer"],["Guilty Crown","Opening","My Dearest","supercell"],["Guilty Crown","Opening","The Everlasting Guilty Crown","EGOIST"],["My Teen Romantic Comedy SNAFU","Opening","Yukitoki","Nagi Yanagi"],["Another","Opening","Kyomu Densen","Ali Project"],["Date A Live","Opening","Date A Live","Sweet ARMS"],["Eden of the East","Opening","Falling Down","Oasis"],["Black Lagoon","Opening","Red Fraction","Mell"],["Hellsing","Opening","Shine","Mr. Big"],["Berserk","Opening","Tell Me Why","Silver Fins"],["Fullmetal Alchemist","Opening","Melissa","Porno Graffitti"],["Fullmetal Alchemist","Opening","Ready Steady Go","L'Arc~en~Ciel"],["Fullmetal Alchemist","Opening","Undo","Cool Joke"],["Lupin the Third","Opening","Theme from Lupin III","Yuji Ohno"],["Kekkai Sensen","Opening","Hello, world!","BUMP OF CHICKEN"],["Wolf's Rain","Opening","Stray","Maaya Sakamoto"],["Ergo Proxy","Opening","Paranoid Android","Radiohead"],["Welcome to the NHK","Opening","Puzzle","Round Table feat. Nino"],["Dororo","Opening","Kaen","Ziyoou-vachi"],["Re:Creators","Opening","gravityWall","SawanoHiroyuki[nZk]:Tielle"],["Cyberpunk: Edgerunners","Opening","This Fffire","Franz Ferdinand"],["Cyberpunk: Edgerunners","Ending","I Really Want to Stay at Your House","Rosa Walton"],["Mashle","Opening","Bling-Bang-Bang-Born","Creepy Nuts"],["Solo Leveling","Opening","LEveL","SawanoHiroyuki[nZk] feat. TOMORROW X TOGETHER"],["Kaiju No. 8","Opening","Abyss","YUNGBLUD"]]; // [anime, type, title, artist]
  const audio = new Audio(); audio.preload = 'auto';
  let settings = { kind:'all', clip:15, rounds:10, pop:true };
  let st = null;
  const $ = id => document.getElementById(id);

  function mk(anime, type, n, str){
    const m = str.match(/^(.*?)\s*\((.*)\)\s*$/);
    return { anime, type, n, title: m ? m[1] : str, artist: m ? m[2] : '' };
  }
  let _songs = null, _songsN = -1;
  function allSongs(){
    const yo = (window.MX_DATA && window.MX_DATA.YT_OST) || null;
    if(_songs && _songsN === ANIME.length + (yo ? .5 : 0)) return _songs;
    const out = [], seen = new Set();
    function add(s){ const k = (s.title+'|'+s.anime).toLowerCase(); if(seen.has(k)) return; seen.add(k); out.push(s); }
    ANIME.forEach(a=>{
      (a.openings||[]).forEach((s,i)=> add(mk(a.title,'Opening',i+1,s)));
      (a.endings||[]).forEach((s,i)=> add(mk(a.title,'Ending',i+1,s)));
      (a.ost||[]).forEach(o=>{ if(o && o.name) add({ anime:a.title, type:'OST', n:0, title:o.name, artist:a.title, ost:true }); });
      // OST supplémentaires (les plus connues de chaque série) issues de la base musique
      if(yo){ const k = String(a.title||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,''); (yo[k]||[]).slice(0,5).forEach(o=>{ const nm = o && (o.name || o[0]); if(nm && nm.length > 2) add({ anime:a.title, type:'OST', n:0, title:nm, artist:a.title, ost:true }); }); }
    });
    BT_EXTRA.forEach(x=> add({ anime:x[0], type:x[1], n:0, title:x[2], artist:x[3] }));
    _songs = out; _songsN = ANIME.length + (yo ? .5 : 0);
    return out;
  }
  let popSet = null;
  function popular(){ if(!popSet){ popSet = new Set(ANIME.slice(0,150).map(a=>a.title)); } return popSet; }
  function pool(){ return allSongs().filter(s=> (settings.kind==='all' || s.type===settings.kind) && (!settings.pop || popular().has(s.anime))); }
  let _gm = null, _gmN = -1;
  function genresOf(t){ if(!_gm || _gmN !== ANIME.length){ _gm = new Map(); ANIME.forEach(a=>{ if(!_gm.has(a.title)) _gm.set(a.title, a.genres||[]); }); _gmN = ANIME.length; } return _gm.get(t) || []; }
  // cache persistant des extraits trouvés (évite de refaire les recherches iTunes à chaque partie)
  const RC_KEY = 'mx_bt_res3'; let RC = {};
  try{ RC = JSON.parse(localStorage.getItem(RC_KEY)||'{}') || {}; }catch(e){ RC = {}; }
  let rcT = null;
  function rcSave(){ clearTimeout(rcT); rcT = setTimeout(()=>{ try{ const k = Object.keys(RC); if(k.length > 900) k.slice(0, k.length-900).forEach(x=> delete RC[x]); localStorage.setItem(RC_KEY, JSON.stringify(RC)); }catch(e){} }, 800); }
  const preA = new Audio(); preA.preload = 'auto'; preA.muted = true;
  function warm(song){ resolve(song).then(r=>{ if(r && r.url && preA.src !== r.url){ try{ preA.src = r.url; preA.load(); }catch(e){} } }); }
  function shuf(a){ return a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(v=>v[1]); }

  function refreshInfo(){
    const p = pool();
    const animes = new Set(p.map(s=>s.anime)).size;
    $('bt-pool-info').textContent = `${p.length} musiques · ${animes} animés dans la base.`;
    const max = Math.min(30, p.length);
    if(settings.rounds > max) settings.rounds = max;
    $('bt-rounds-count').textContent = settings.rounds;
  }

  const normS = s => (s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  async function resolve(song){
    if(song._res !== undefined) return song._res;
    if(song._p) return song._p;
    const ck = (song.ost ? 'o|' : '') + song.title + '|' + song.artist;
    const c = RC[ck];
    if(c && c.u){ song._res = { url: c.u }; return song._res; }
    if(c && c.f && Date.now() - c.f < 3*864e5){ song._res = null; return null; }
    song._p = resolveNet(song).then(r=>{ RC[ck] = r ? { u: r.url } : { f: Date.now() }; rcSave(); song._p = null; return r; });
    return song._p;
  }
  async function resolveNet(song){
    const term = song.title + ' ' + song.artist;
    for(const country of ['JP','US']){
      try{
        const ctl = new AbortController();
        const to = setTimeout(()=>ctl.abort(), 6000);
        const r = await fetch('https://itunes.apple.com/search?media=music&entity=song&limit=8&country='+country+'&term='+encodeURIComponent(term), { signal: ctl.signal });
        clearTimeout(to);
        if(!r.ok) continue;
        const j = await r.json();
        const withPrev = (j.results||[]).filter(x=>x.previewUrl);
        let best;
        if(song.ost){
          // OST : on exige que le titre de la piste ou l'album corresponde, pour éviter un mauvais morceau
          best = withPrev.find(x=> normS(x.trackName).includes(normS(song.title).slice(0,6)) && (normS(x.collectionName).includes(normS(song.artist).slice(0,5)) || normS(x.trackName).includes(normS(song.title))))
              || withPrev.find(x=> normS(x.trackName).includes(normS(song.title)));
        } else {
          best = withPrev.find(x=> normS(x.artistName).includes(normS(song.artist).slice(0,6)) || normS(x.trackName).includes(normS(song.title).slice(0,5))) || withPrev[0];
        }
        if(best){ song._res = { url: best.previewUrl }; return song._res; }
      }catch(e){}
    }
    song._res = null;
    return null;
  }
  window.mxResolveSong = resolve;
  setTimeout(()=>{ try{ renderBest(); }catch(e){} }, 0);
  (function(){
    if(/^\/(?:en\/)?quiz\/?$/.test(location.pathname)){ window.addEventListener('load', ()=> setTimeout(()=>{ try{ switchView('quiz'); }catch(e){} }, 400)); return; }
    const m = location.pathname.match(/^\/(?:en\/)?video(?:\/(\d))?\/?$/);
    if(!m) return;
    window.addEventListener('load', ()=> setTimeout(()=>{
      try{ switchView('blindtest'); }catch(e){}
      const box = $('bt-vid'); if(!box) return;
      box.scrollIntoView({ block:'center' }); box.classList.add('hl');
      const n = +m[1]; if(n){ const b = document.querySelector('#bt-vid-parts [data-vp="'+n+'"]'); if(b){ b.classList.add('active'); b.textContent = '▶ ' + b.textContent; } }
    }, 400));
  })();
  window.mxExtraSongs = function(animeTitle, type){
    return BT_EXTRA.filter(x=>x[0]===animeTitle && x[1]===type).map(x=> x[3] ? `${x[2]} (${x[3]})` : x[2]);
  };

  function show(which){
    ['bt-setup','bt-game','bt-end'].forEach(id=> $(id).style.display = (id===which ? 'block' : 'none')); mxInGame('blindtest', which==='bt-game');
  }
  function stopAudio(){
    try{ audio.pause(); }catch(e){}
    $('bt-eq').classList.remove('on');
  }

  // ---- Parties des vidéos (réseaux sociaux) : mêmes musiques et mêmes choix que dans la vidéo ----
  const VID = [
    { n:1, lv:'Facile', r:[
      ['Opening','Silhouette','KANA-BOON',['Boruto','Naruto Shippuden','Bleach','Black Clover'],1],
      ['Opening',"A Cruel Angel's Thesis",'Yoko Takahashi',['Code Geass','Gundam','Neon Genesis Evangelion','Akira'],2],
      ['Opening','CHA-LA HEAD-CHA-LA','Hironobu Kageyama',['Dragon Ball Z','One Piece','Saint Seiya','Yu Yu Hakusho'],0],
      ['Opening','Departure!','Masatoshi Ono',['Fairy Tail','Hunter x Hunter','Magi','Yu-Gi-Oh!'],1]]},
    { n:2, lv:'Moyen', r:[
      ['Opening','Again','YUI',['Fullmetal Alchemist: Brotherhood','Soul Eater','D.Gray-man','Blue Exorcist'],0],
      ['Opening','Kaikai Kitan','Eve',['Chainsaw Man','Jujutsu Kaisen','Demon Slayer',"Hell's Paradise"],1],
      ['Opening','Idol','YOASOBI',['Spy x Family','Oshi no Ko','Bocchi the Rock!','Kaguya-sama'],1],
      ['OST','Kamado Tanjiro no Uta','Go Shiina',['Demon Slayer','Dororo','Mononoke','Inuyasha'],0]]},
    { n:3, lv:'Difficile', r:[
      ['Opening','Peace Sign','Kenshi Yonezu',['My Hero Academia','Mob Psycho 100','One Punch Man','Fire Force'],0],
      ['Opening','Bling-Bang-Bang-Born','Creepy Nuts',['Black Clover','Mashle','Sakamoto Days','Blue Lock'],1],
      ['OST',"L's Theme",'Hideki Taniuchi',['Code Geass','Death Note','Monster','Psycho-Pass'],1],
      ['Opening','Black Catcher','Vickeblanka',['Black Clover','Fairy Tail','Seven Deadly Sins','Magi'],0]]},
    { n:4, lv:'Expert', r:[
      ['Opening','Hacking to the Gate','Kanako Ito',['Robotics;Notes','Steins;Gate','Erased','The Future Diary'],1],
      ['Opening','Sorairo Days','Shoko Nakagawa',['Kill la Kill','Promare','Gurren Lagann','FLCL'],2],
      ['Opening','Brave Shine','Aimer',['Fate/Zero','Fate/stay night: UBW','Sword Art Online','Kara no Kyoukai'],1],
      ['Opening','Kyouran Hey Kids!!','THE ORAL CIGARETTES',['Bungo Stray Dogs','Noragami','Blue Exorcist','Durarara!!'],1]]},
    { n:5, lv:'Bonus', bonus:true, r:[
      ['Opening','Paradisus-Paradoxum','MYTH & ROID',['Re:Zero','Overlord','Konosuba','No Game No Life'],0],
      ['Opening','Uragiri no Yuuyake','Theatre Brook',['Bungo Stray Dogs','Durarara!!','Baccano!','Mob Psycho 100'],1],
      ['Opening','Kyomu Densen','Ali Project',['Higurashi no Naku Koro ni','Another','Shiki','Elfen Lied'],1],
      ['Opening','Kuusou Mesorogiwi','Yousei Teikoku',['Future Diary','Another','Deadman Wonderland','Btooom!'],0]]}
  ];
  function unlockAudio(){
    try{
      audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
      const pr = audio.play(); if(pr && pr.catch) pr.catch(()=>{});
    }catch(e){}
  }
  function startVideo(n){
    const v = VID.find(x=>x.n===n); if(!v) return;
    $('bt-error').classList.remove('show');
    unlockAudio();
    const q = v.r.map(x=>({ anime:x[3][x[4]], type:x[0], n:0, title:x[1], artist:x[2], _opts:x[3] }));
    st = { queue:q, idx:0, round:0, total:q.length, score:0, streak:0, best:0, correct:0, answered:false, t0:0, cur:null, recap:[], video:n };
    $('bt-score').textContent = '0'; $('bt-streak').textContent = '0'; $('bt-total').textContent = st.total;
    show('bt-game');
    q.forEach(x=> resolve(x));
    window.mxEvt && window.mxEvt('bt_video', { part:n });
    try{ window.fbLogEvent && window.fbLogEvent('bt_video_start',{ part:n }); }catch(e){}
    loadRound();
  }
  window.mxBtVideo = startVideo;
  (function(){
    const box = $('bt-vid-parts'); if(!box) return;
    box.innerHTML = VID.map(v=>`<button type="button" class="chip${v.bonus?' bonus':''}" data-vp="${v.n}">${v.bonus ? '⭐ Partie 5 · Bonus' : 'Partie '+v.n+' · '+v.lv}</button>`).join('');
    box.addEventListener('click', e=>{ const b = e.target.closest('[data-vp]'); if(b) startVideo(+b.dataset.vp); });
  })();

  function start(){
    $('bt-error').classList.remove('show');
    const p = pool();
    if(p.length < 4){ $('bt-error').textContent = 'Pas assez de musiques pour ce réglage.'; $('bt-error').classList.add('show'); return; }
    // débloque la lecture audio sur mobile (geste utilisateur)
    try{
      audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
      const pr = audio.play(); if(pr && pr.catch) pr.catch(()=>{});
    }catch(e){}
    st = { queue: shuf(p), idx: 0, round: 0, total: settings.rounds, score: 0, streak: 0, best: 0, correct: 0, answered: false, t0: 0, cur: null, recap: [] };
    $('bt-score').textContent = '0'; $('bt-streak').textContent = '0'; $('bt-total').textContent = st.total;
    show('bt-game');
    st.queue.slice(0,3).forEach(x=> resolve(x));
    loadRound();
  }

  async function loadRound(){
    if(st.round >= st.total) return end();
    st.answered = false;
    $('bt-stamp').classList.remove('show');
    $('bt-next').classList.remove('show');
    $('bt-reveal-wrap').innerHTML = '';
    $('bt-options').innerHTML = '';
    $('bt-stage').style.display = 'none';
    $('bt-loading').style.display = 'block';
    $('bt-loading').textContent = "Chargement de l'extrait…";
    stopAudio();
    let song = null, res = null;
    while(st.idx < st.queue.length){
      st.queue.slice(st.idx+1, st.idx+4).forEach(x=> resolve(x));   // recherches en parallèle (les OST ne sont pas toutes trouvables)
      song = st.queue[st.idx++];
      res = await resolve(song);
      if(res) break;
    }
    if(!res){
      if(st.round === 0){
        $('bt-loading').textContent = "Impossible de charger les extraits (connexion ou blocage du réseau).";
        return;
      }
      return end();
    }
    st.round++;
    st.cur = song;
    // précharge les deux suivantes (recherche) et met en cache l'audio de la prochaine
    if(st.queue[st.idx]) warm(st.queue[st.idx]);
    if(st.queue[st.idx+1]) resolve(st.queue[st.idx+1]);
    // 4 propositions d'animés
    // 3 mauvaises réponses, de préférence des séries du même genre (plus dur que du hasard pur)
    if(!st.titles) st.titles = [...new Set(allSongs().map(s=>s.anime))];
    const titles = st.titles.filter(t=>t!==song.anime);
    const g0 = genresOf(song.anime);
    const close = shuf(titles.filter(t=> genresOf(t).filter(x=>g0.includes(x)).length >= 2));
    const wrong = [...new Set(close.slice(0,2).concat(shuf(titles)))].slice(0,3);
    const opts = song._opts ? song._opts.slice() : shuf([song.anime, ...wrong]);
    $('bt-round').textContent = st.round;
    $('bt-options').innerHTML = '';
    opts.forEach((t,i)=>{
      const b = document.createElement('button');
      b.className = 'quiz-opt'; b.textContent = t; b.dataset.k = i+1;
      b.addEventListener('click', ()=> answer(t, b));
      $('bt-options').appendChild(b);
    });
    $('bt-loading').style.display = 'none';
    $('bt-stage').style.display = 'block';
    $('bt-bar-fill').style.width = '0%';
    $('bt-play').textContent = '▶ Écouter';
    audio.onended = null; audio.ontimeupdate = null; audio.onplaying = null;
    audio.src = res.url;
    audio.onplaying = ()=>{ if(!st.t0 || st.answered===false && !st._started){ st.t0 = Date.now(); st._started = true; } $('bt-eq').classList.add('on'); };
    audio.onpause = ()=> $('bt-eq').classList.remove('on');
    audio.onended = ()=> $('bt-eq').classList.remove('on');
    audio.ontimeupdate = ()=>{
      const lim = st.answered ? 30 : settings.clip;
      $('bt-bar-fill').style.width = Math.min(100, audio.currentTime / lim * 100) + '%';
      if(audio.currentTime >= lim){ audio.pause(); $('bt-play').textContent = '↻ Réécouter'; }
    };
    st._started = false; st.t0 = 0;
    const pr = audio.play();
    if(pr && pr.catch) pr.catch(()=>{ $('bt-play').textContent = '▶ Écouter'; });
  }

  function replay(){
    if(!st) return;
    audio.currentTime = 0;
    if(!st._started){ st.t0 = 0; }
    const pr = audio.play(); if(pr && pr.catch) pr.catch(()=>{});
    $('bt-play').textContent = '↻ Réécouter';
  }

  function answer(title, btn){
    if(!st || st.answered) return;
    st.answered = true;
    const song = st.cur;
    const ok = title === song.anime;
    const elapsed = st.t0 ? (Date.now() - st.t0) / 1000 : settings.clip;
    document.querySelectorAll('#bt-options .quiz-opt').forEach(b=>{
      b.disabled = true;
      if(b.textContent === song.anime) b.classList.add('correct');
    });
    if(!ok) btn.classList.add('wrong');
    let pts = 0;
    if(ok){
      pts = Math.max(40, 100 - Math.round(elapsed * 4));
      st.streak++; st.correct++; st.best = Math.max(st.best, st.streak);
      if(st.streak >= 3) pts += 10 * (st.streak - 2);
    } else { st.streak = 0; }
    st.score += pts;
    st.recap.push({ ok, title: song.title, artist: song.ost ? '' : song.artist, anime: song.anime, type: song.n ? song.type+' '+song.n : song.type });
    if(!ok){ try{ navigator.vibrate && navigator.vibrate(120); }catch(e){} }
    window.mxEvt && window.mxEvt('bt', {ok: ok});
    $('bt-score').textContent = st.score;
    $('bt-streak').textContent = st.streak;
    const stamp = $('bt-stamp'); stamp.textContent = ok ? 'CORRECT' : 'RATÉ'; stamp.classList.add('show');
    const cat = ANIME.find(a=>a.title===song.anime) || MANGA.find(m=>m.title===song.anime);
    const label = song.n ? `${song.type} ${song.n}` : song.type;
    $('bt-reveal-wrap').innerHTML =
      `<div class="bt-reveal">${cat && cat.image ? `<img src="${cat.image}" alt="">` : ''}<div><b>${song.title}</b><span>${song.ost ? 'Bande originale' : song.artist}</span><span>${label} · ${song.anime}</span></div></div>` +
      `<div class="bt-pts">${ok ? '+'+pts+' pts' : 'Aucun point'}</div>`;
    $('bt-next').textContent = st.round >= st.total ? 'Voir le résultat →' : 'Manche suivante →';
    $('bt-next').classList.add('show');
    // laisse l'extrait continuer jusqu'à la fin (30 s)
    $('bt-play').textContent = audio.paused ? '↻ Réécouter' : '⏸ Pause';
  }

  function end(){
    stopAudio();
    show('bt-end');
    const pct = st.total ? st.correct / st.total : 0;
    const verdict = pct >= .9 ? "Oreille d'otaku légendaire." : pct >= .6 ? 'Solide, tu connais tes classiques.' : pct >= .3 ? 'Pas mal, continue à écouter.' : "Il va falloir regarder plus d'animés !";
    $('bt-end-banner').textContent = `🎧 ${st.score} points`;
    $('bt-end-detail').textContent = `${st.correct} bonnes réponses sur ${st.round}. ${verdict}`;
    let best = 0; try{ best = +localStorage.getItem('mx_bt_best') || 0; }catch(e){}
    if(typeof currentUser !== 'undefined' && currentUser && (currentUser.bestBlind||0) > best) best = currentUser.bestBlind;
    const rec = !st.video && st.score > best && st.score > 0;
    if(rec){ try{ localStorage.setItem('mx_bt_best', st.score); localStorage.setItem('mx_bt_bestd', JSON.stringify({ s:st.score, c:st.correct, r:st.round, k:settings.kind, d:Date.now() })); }catch(e){} }
    st.rec = rec; st.prevBest = best;
    $('bt-end-rec').textContent = st.video ? (st.video < 5 ? '🎬 Partie '+st.video+' terminée · la partie '+(st.video+1)+' t\'attend !' : '⭐ Partie bonus terminée !') : (rec ? '🏆 Nouveau record !' : (best ? 'Record : '+best+' points' : ''));
    $('bt-replay').textContent = st.video && st.video < 5 ? 'Partie '+(st.video+1)+' →' : 'Rejouer';
    if(st.video && st.video < 5) st.next = st.video + 1;
    $('bt-end-rec').classList.toggle('on', rec);
    $('bt-end-detail').textContent += st.best >= 3 ? ` Meilleure série : ${st.best}.` : '';
    $('bt-recap').innerHTML = st.recap.map(r=>{ const a = ANIME.find(x=>x.title===r.anime); return `<li class="${r.ok?'ok':'ko'}"><button type="button" ${a?`data-id="${escHtml(a.id)}"`:''}><span>${r.ok?'✓':'✗'}</span><b>${escHtml(r.title)}</b><small>${escHtml(r.type)} · ${escHtml(r.anime)}</small></button></li>`; }).join('');
    btLast = st;
    if(!st.video && typeof currentUser !== 'undefined' && currentUser && st.score > (currentUser.bestBlind || 0)){
      currentUser.bestBlind = st.score;
      try{ savePersistentData(); }catch(e){}
    }
  }
  let btLast = null;
  const KIND_L = { all:'Tout', Opening:'Openings', Ending:'Endings', OST:'OST' };
  function bestInfo(){
    let b = 0, d = null;
    try{ b = +localStorage.getItem('mx_bt_best') || 0; d = JSON.parse(localStorage.getItem('mx_bt_bestd')||'null'); }catch(e){}
    if(typeof currentUser !== 'undefined' && currentUser && (currentUser.bestBlind||0) > b){ b = currentUser.bestBlind; d = null; }
    if(d && d.s !== b) d = null;
    return { b, d };
  }
  function renderBest(){
    const el = $('bt-best'); if(!el) return;
    const { b, d } = bestInfo();
    if(!b){ el.classList.remove('on'); el.innerHTML = ''; return; }
    const det = d ? `${d.c}/${d.r} bonnes réponses · ${KIND_L[d.k]||'Tout'} · ${new Date(d.d).toLocaleDateString(window.MX_LANG==='en'?'en-US':'fr-FR')}` : 'Meilleur score enregistré sur ton compte';
    el.innerHTML = `<span class="ic">🏆</span><div><b>Ton record : ${b} points</b><small>${det}</small></div>`;
    el.classList.add('on');
  }
  window.mxBtRenderBest = renderBest;
  function quit(){ stopAudio(); st = null; show('bt-setup'); refreshInfo(); renderBest(); $('bt-replay').textContent = 'Rejouer'; }

  document.querySelectorAll('#bt-kind-chips .chip').forEach(c=> c.addEventListener('click', ()=>{
    document.querySelectorAll('#bt-kind-chips .chip').forEach(x=>x.classList.remove('active')); c.classList.add('active');
    settings.kind = c.dataset.kind; refreshInfo();
  }));
  document.querySelectorAll('#bt-clip-chips .chip').forEach(c=> c.addEventListener('click', ()=>{
    document.querySelectorAll('#bt-clip-chips .chip').forEach(x=>x.classList.remove('active')); c.classList.add('active');
    settings.clip = parseInt(c.dataset.clip);
  }));
  $('bt-rounds-minus').addEventListener('click', ()=>{ if(settings.rounds > 5){ settings.rounds -= 5; $('bt-rounds-count').textContent = settings.rounds; } });
  $('bt-rounds-plus').addEventListener('click', ()=>{ const max = Math.min(30, pool().length); if(settings.rounds + 5 <= max){ settings.rounds += 5; $('bt-rounds-count').textContent = settings.rounds; } });
  $('bt-start').addEventListener('click', start);
  $('bt-play').addEventListener('click', ()=>{ if(!audio.paused && st && st.answered){ audio.pause(); $('bt-play').textContent = '▶ Reprendre'; } else replay(); });
  $('bt-next').addEventListener('click', loadRound);
  $('bt-quit').addEventListener('click', quit);
  $('bt-replay').addEventListener('click', ()=>{ if(btLast && btLast.video){ startVideo(btLast.next || btLast.video); return; } show('bt-game'); start(); });
  $('bt-menu').addEventListener('click', quit);
  document.querySelectorAll('#bt-pop-chips .chip').forEach(c=> c.addEventListener('click', ()=>{
    document.querySelectorAll('#bt-pop-chips .chip').forEach(x=>x.classList.remove('active')); c.classList.add('active');
    settings.pop = c.dataset.pop === '1'; refreshInfo();
  }));
  $('bt-recap').addEventListener('click', e=>{ const b = e.target.closest('button[data-id]'); if(b){ stopAudio(); openDetail(b.dataset.id,'anime'); } });
  $('bt-card').addEventListener('click', ()=>{
    if(!btLast || !window.mxShareCard) return;
    const s = btLast, { b } = bestInfo();
    const marks = s.recap.map(r=>r.ok);
    const kind = KIND_L[settings.kind] || 'Tout';
    window.mxShareCard({
      label: s.video ? 'Blind test vidéo · Partie ' + s.video : 'Blind test · ' + kind,
      big: s.score + ' PTS',
      marks: marks.length ? marks : null,
      eq: true,
      sub: s.correct + '/' + s.round + ' bonnes réponses',
      line: s.video ? '🎬 Rejoue la vidéo sur le site' : s.rec ? '🏆 Nouveau record !' : ('🏆 Record : ' + Math.max(b, s.score) + ' pts' + (s.best >= 3 ? ' · série de ' + s.best : '')),
      accent: '#22d3ee', file: 'blind-test',
      text: s.video ? "J'ai fait " + s.correct + '/' + s.round + ' à la partie ' + s.video + ' du blind test ANIMEDEX ! Tu fais mieux ?' : "J'ai fait " + s.score + ' points au blind test ANIMEDEX (' + s.correct + '/' + s.round + ') ! Tu fais mieux ?'
    }, $('bt-card'));
  });
  $('bt-share').addEventListener('click', async ()=>{
    if(!btLast) return;
    const txt = `ANIMEDEX — Blind test anime\n🎧 ${btLast.score} points · ${btLast.correct}/${btLast.round}\n${btLast.recap.map(r=>r.ok?'🟩':'🟥').join('')}\n${location.origin}${window.MX_LANG==='en'?'/en':'/'}?vue=blindtest`;
    try{ if(navigator.share){ await navigator.share({ text: txt }); return; } }catch(e){ if(e && e.name==='AbortError') return; }
    try{ await navigator.clipboard.writeText(txt); $('bt-share').textContent = 'Copié ✓'; setTimeout(()=> $('bt-share').textContent = 'Partager mon score', 1800); }catch(e){}
  });
  document.addEventListener('keydown', e=>{
    const v = $('view-blindtest'); if(!v || !v.classList.contains('active') || !st) return;
    const tag = (e.target.tagName||'').toLowerCase(); if(tag==='input' || tag==='textarea') return;
    if(/^[1-4]$/.test(e.key) && !st.answered){ const b = document.querySelector('#bt-options .quiz-opt[data-k="'+e.key+'"]'); if(b && !b.disabled) b.click(); }
    else if(e.key === 'Enter' && st.answered && $('bt-next').classList.contains('show')){ e.preventDefault(); loadRound(); }
    else if(e.key === ' '){ e.preventDefault(); $('bt-play').click(); }
  });
  // quitter la vue = couper le son
  document.querySelectorAll('.nav-btn,.mobile-nav-btn').forEach(b=> b.addEventListener('click', ()=>{ if(b.dataset.view !== 'blindtest' && st){ stopAudio(); } }));

  // --- Lecteur de pistes (pages détail : OST / openings / endings) ---
  const pAudio = new Audio(); pAudio.preload = 'none';
  let pBtn = null;
  const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
  function pReset(){
    if(pBtn){ pBtn.classList.remove('playing','loading'); pBtn.textContent = '▶'; pBtn.setAttribute('aria-label','Écouter'); }
    pBtn = null;
  }
  window.mxStopPlayer = function(){ try{ pAudio.pause(); }catch(e){} pReset(); ytStop(); };
  pAudio.onended = pReset;
  pAudio.onpause = ()=>{ if(pBtn && !pAudio.ended && pBtn.classList.contains('playing')){ pBtn.classList.remove('playing'); pBtn.textContent='▶'; pBtn.setAttribute('aria-label','Reprendre'); } };
  pAudio.onplay = ()=>{ if(pBtn && !pBtn.classList.contains('loading') && pAudio.src && pAudio.src.slice(0,5)!=='data:'){ pBtn.classList.add('playing'); pBtn.textContent='❚❚'; pBtn.setAttribute('aria-label','Pause'); } };
  document.addEventListener('click', async (e)=>{
    const btn = e.target.closest && e.target.closest('.mx-play');
    if(!btn) return;
    e.preventDefault(); e.stopPropagation();
    if(btn.classList.contains('na')) return;
    if(ytBtn === btn){ ytToggle(); return; }              // pause / reprise sur place
    const ytc = ytLookup(btn);
    if(ytc){ window.mxStopPlayer(); try{ audio.pause(); }catch(e){} ytPlay(btn, ytc); return; }
    if(pBtn === btn){ if(pAudio.paused){ try{ pAudio.play(); }catch(e){} } else { pAudio.pause(); } return; }   // re-clic = pause / reprise (sans relancer)
    window.mxStopPlayer();
    try{ audio.pause(); }catch(e){}                      // coupe le blind test éventuel
    pBtn = btn; btn.classList.add('loading'); btn.textContent = '…';
    // débloque la lecture sur mobile (geste utilisateur) avant l'appel réseau
    try{ pAudio.src = SILENT; const pr = pAudio.play(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){}
    const song = { title: btn.dataset.title, artist: btn.dataset.artist, ost: btn.dataset.kind === 'ost' };
    const res = btn.dataset.url ? { url: btn.dataset.url } : await resolve(song);
    if(pBtn !== btn) return;                             // l'utilisateur a cliqué ailleurs entre-temps
    if(!res){
      pReset(); btn.classList.add('na'); btn.textContent = '×'; btn.title = 'Extrait indisponible'; btn.setAttribute('aria-label','Extrait indisponible');
      return;
    }
    pAudio.src = res.url;
    try{
      await pAudio.play();
      btn.classList.remove('loading'); btn.classList.add('playing'); btn.textContent = '❚❚'; btn.setAttribute('aria-label','Pause');
    }catch(err){ pReset(); }
  }, true);
  /* lecteur persistant : on ne coupe plus la musique en naviguant */


  // --- Lecture complète via YouTube (IFrame API) : pause/reprise natives, durée affichée ---
  let YT_MAP = {};      // "anime|titre" -> [id1,dur1,id2,dur2]  (chargé depuis ost-data.js)
  let YT_OST = {}; window.mxOstRef = YT_OST;      // anime -> [[nom,id,dur],...]  (chargé depuis ost-data.js)
  const nk = x => { const r=String(x||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,''); return r || String(x||'').trim().toLowerCase(); };
  const fmtD = s => Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  // --- chargement différé des données musique (ost-data.js) ---
  window.__mxCur = null;
  (function(){
    const sc = document.createElement('script'); sc.src = '/ost-data.js?v=5'; sc.async = true;
    sc.onload = function(){
      try{
        const d = window.MX_DATA || {};
        Object.assign(YT_MAP, d.YT_MAP || {}); Object.assign(YT_OST, d.YT_OST || {});
        try{ if(!st) refreshInfo(); }catch(e){}
        const it = window.__mxCur; if(!it) return;
        if(document.getElementById('view-music').classList.contains('active')) ytAddOst(it, 'music-ost');
        else if(document.getElementById('view-detail').classList.contains('active')) ytAddOst(it, 'detail-ost', 8);
        ytDecorate();
      }catch(e){}
    };
    document.head.appendChild(sc);
  })();

  let ytP=null, ytBox=null, ytBtn=null, ytLib=null, ytC=[], ytI=0, ytQ=[], ytQi=0;
  function ytLookup(btn){
    const e = YT_MAP[nk(btn.dataset.anime)+'|'+nk(btn.dataset.title)];
    if(!e) return null;
    const c=[]; for(let i=0;i<e.length;i+=2) c.push(e[i]); return c;
  }
  function ytLoadLib(){
    if(window.YT && YT.Player) return Promise.resolve(true);
    if(ytLib) return ytLib;
    ytLib = new Promise(res=>{
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = ()=>{ try{prev&&prev();}catch(e){} res(true); };
      const sc = document.createElement('script'); sc.src='https://www.youtube.com/iframe_api'; sc.onerror=()=>res(false);
      document.head.appendChild(sc);
      setTimeout(()=>res(!!(window.YT&&YT.Player)), 12000);
    }).then(ok=>{ if(!ok){ ytLib=null; try{ document.querySelectorAll('script[src*="iframe_api"]').forEach(x=>x.remove()); }catch(e){} } return ok; });
    return ytLib;
  }
  function ytSetBtn(state){
    if(!ytBtn) return;
    ytBtn.classList.remove('loading','playing');
    if(state==='play'){ ytBtn.classList.add('playing'); ytBtn.textContent='❚❚'; ytBtn.setAttribute('aria-label','Pause'); }
    else if(state==='load'){ ytBtn.classList.add('loading'); ytBtn.textContent='…'; }
    else { ytBtn.textContent='▶'; ytBtn.setAttribute('aria-label','Lecture'); }
  }
  function ytStop(){
    try{ ytP && ytP.destroy(); }catch(e){}
    ytP=null; if(ytBox) ytBox.remove(); ytBox=null;
    if(ytBtn){ ytSetBtn('idle'); }
    ytBtn=null; ytC=[]; ytI=0;
  }
  function ytToggle(){
    if(!ytP||!ytP.getPlayerState) return;
    const s = ytP.getPlayerState();
    if(s===1||s===3) ytP.pauseVideo(); else ytP.playVideo();     // reprend là où c'était
  }
  function ytAutoNext(){
    for(let k=ytQi+1;k<ytQ.length;k++){
      const it=ytQ[k]; const e=YT_MAP[nk(it.a)+'|'+nk(it.t)]; if(!e) continue;
      const cands=[]; for(let i=0;i<e.length;i+=2) cands.push(e[i]);
      const real=[...document.querySelectorAll('.mx-play[data-anime]')].find(b=>b.dataset.anime===it.a && b.dataset.title===it.t && !b.dataset.url);
      const b=real||document.createElement('button'); if(!real){ b.dataset.anime=it.a; b.dataset.title=it.t; }
      const q=ytQ; ytStop(); ytQ=q; ytQi=k; ytPlay(b,cands,true); return;
    }
  }
  async function ytPlay(btn, cands, keepQ){
    ytBtn=btn; ytC=cands; ytI=0; ytSetBtn('load');
    if(!keepQ){
      const cont = btn.closest('.track-list, ol, ul') || btn.parentElement;
      ytQ = cont ? [...cont.querySelectorAll('.mx-play[data-anime]')].filter(b=>!b.dataset.url).map(b=>({a:b.dataset.anime,t:b.dataset.title})) : [];
      ytQi = ytQ.findIndex(x=>x.a===btn.dataset.anime && x.t===btn.dataset.title);
    }
    const ok = await ytLoadLib();
    if(ytBtn!==btn) return;
    if(!ok){ ytStop(); btn.classList.add('na'); btn.textContent='×'; btn.title='Lecture indisponible (YouTube bloqué ?)'; return; }
    const row = btn.closest('li,.track-item') || btn.parentElement;
    ytBox = document.createElement(row&&row.tagName==='LI'?'li':'div'); ytBox.className='mx-yt';
    ytBox.innerHTML='<div class="mx-now"></div><div class="mx-yt-el"></div><div class="mx-yt-vol"><span>🔊</span><input type="range" min="0" max="100" value="100" aria-label="Volume"></div><div class="mx-yt-bar"><a class="mx-yt-open" target="_blank" rel="noopener">Ouvrir sur YouTube ↗</a><button type="button" class="mx-yt-x" aria-label="Fermer le lecteur">× fermer</button></div><div class="mx-yt-msg" hidden></div>';
    const lnk = ()=>{ const a=ytBox&&ytBox.querySelector('.mx-yt-open'); if(a) a.href='https://www.youtube.com/watch?v='+(ytC[Math.min(ytI,ytC.length-1)]||''); };
    lnk();
    if(row && row.parentNode) row.insertAdjacentElement('afterend', ytBox); else { ytBox.classList.add('mx-dock'); document.body.appendChild(ytBox); } ytBox.querySelector('.mx-now').textContent = '♪ ' + (btn.dataset.anime||'') + ' — ' + (btn.dataset.title||'');
    ytBox.querySelector('.mx-yt-vol input').oninput = e=>{ try{ ytP.setVolume(+e.target.value); if(+e.target.value>0) ytP.unMute(); }catch(x){} };
    ytBox.querySelector('.mx-yt-x').onclick = ()=> window.mxStopPlayer();
    ytP = new YT.Player(ytBox.querySelector('.mx-yt-el'), {
      width:'100%', height:'170', videoId: ytC[0],
      playerVars:{ autoplay:1, playsinline:1, rel:0, modestbranding:1 },
      events:{
        onReady: e=>{ try{ e.target.playVideo(); }catch(x){} },
        onStateChange: e=>{
          if(ytBtn!==btn) return;
          if(e.data===1) ytSetBtn('play');
          else if(e.data===2) ytSetBtn('idle');
          else if(e.data===3) { if(!btn.classList.contains('playing')) ytSetBtn('load'); }
          else if(e.data===-1||e.data===5){            // lecture auto bloquée (mobile) : on rend la main au lecteur
            ytSetBtn('idle');
            setTimeout(()=>{ if(ytBtn===btn && ytBox){ const m=ytBox.querySelector('.mx-yt-msg'); if(m && !btn.classList.contains('playing')){ m.hidden=false; m.textContent='Appuie sur ▶ dans le lecteur pour lancer le morceau.'; } } }, 2500);
          }
          else if(e.data===0){ ytSetBtn('idle'); ytAutoNext(); }
        },
        onError: ()=>{
          if(ytBtn!==btn) return;
          if(++ytI < ytC.length){ try{ ytP.loadVideoById(ytC[ytI]); lnk(); }catch(x){} }
          else {
            ytSetBtn('idle'); lnk();
            const m=ytBox&&ytBox.querySelector('.mx-yt-msg'); if(m){ m.hidden=false; m.textContent='Cette vidéo ne peut pas être lue ici. Utilise « Ouvrir sur YouTube ».'; }
          }
        }
      }
    });
  }
  // durées + OST YouTube dans la page détail
  function favKey(b){ return (b.dataset.sub && b.dataset.aid) ? b.dataset.sub+':'+b.dataset.aid+':'+b.dataset.title : null; }
  function favBtn(key){
    const f = document.createElement('button'); f.type='button'; f.className='mx-fav'; f.dataset.fkey=key;
    const on = (typeof isFavorite==='function') && isFavorite(key);
    f.classList.toggle('active', on); f.textContent = on ? '★' : '☆'; f.title='Ajouter aux favoris'; f.setAttribute('aria-label','Favori');
    return f;
  }
  function ytDecorate(){
    document.querySelectorAll('#view-detail .mx-play[data-anime], #view-music .mx-play[data-anime]').forEach(b=>{
      let last = b;
      if(!b.dataset.dur){
        const e = YT_MAP[nk(b.dataset.anime)+'|'+nk(b.dataset.title)];
        b.dataset.dur='1';
        const sp=document.createElement('span'); sp.className='mx-dur'; sp.textContent=e ? fmtD(e[1]) : 'extrait 30 s';
        b.insertAdjacentElement('afterend', sp); last = sp;
      } else if(b.nextElementSibling && b.nextElementSibling.classList.contains('mx-dur')) last = b.nextElementSibling;
      const k = favKey(b);
      if(k && !b.dataset.fav){ b.dataset.fav='1'; last.insertAdjacentElement('afterend', favBtn(k)); }
    });
  }
  document.addEventListener('click', e=>{
    const f = e.target.closest && e.target.closest('.mx-fav'); if(!f) return;
    e.preventDefault(); e.stopPropagation();
    if(typeof toggleFavorite!=='function') return;
    const key = f.dataset.fkey;
    if(typeof currentUser!=='undefined' && !currentUser){ toggleFavorite(key); return; }   // ouvre la connexion
    toggleFavorite(key);
    const on = isFavorite(key);
    document.querySelectorAll('.mx-fav').forEach(x=>{ if(x.dataset.fkey===key){ x.classList.toggle('active', on); x.textContent = on ? '★' : '☆'; } });
    if(f.closest('#view-profile') && window.mxRenderFavTracks) window.mxRenderFavTracks();
  });
  document.addEventListener('click', e=>{
    const g = e.target.closest && e.target.closest('.mx-goto'); if(!g) return;
    e.preventDefault(); if(typeof openDetail==='function') openDetail(g.dataset.aid,'anime');
  });
  // page perso : 3 listes séparées (OST / openings / endings)
  window.mxRenderFavTracks = function(){
    if(typeof currentUser==='undefined' || !currentUser) return;
    const keys = (userFavorites[currentUser.email]||[]).filter(k=>/^(ost|op|ed):/.test(k));
    const groups = {ost:[], op:[], ed:[]};
    keys.forEach(k=>{
      const m = k.match(/^(ost|op|ed):([^:]*):([\s\S]*)$/); if(!m) return;
      const a = ANIME.find(x=>x.id===m[2]); if(a) groups[m[1]].push({key:k, a, title:m[3]});
    });
    const esc = t => String(t).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
    const empty = {ost:'Aucun OST en favori — clique sur ☆ à côté d’un morceau sur la fiche d’un anime.', op:'Aucun opening en favori.', ed:'Aucun ending en favori.'};
    const artistOf = (a, sub, title)=>{
      const base = (sub==='op'?a.openings:a.endings)||[];
      const extra = window.mxExtraSongs ? window.mxExtraSongs(a.title, sub==='op'?'Opening':'Ending') : [];
      for(const str of base.concat(extra)){
        const m = str.match(/^(.*?)\s*\((.*)\)\s*$/); const t = m ? m[1] : str;
        if(nk(t)===nk(title)) return m ? m[2] : a.title;
      }
      return a.title;
    };
    ['ost','op','ed'].forEach(g=>{
      const el = document.getElementById('profile-fav-'+g); if(!el) return;
      if(!groups[g].length){ el.innerHTML = '<p class="profile-empty">'+empty[g]+'</p>'; return; }
      el.innerHTML = groups[g].map((t,i)=>{
        const e = YT_MAP[nk(t.a.title)+'|'+nk(t.title)];
        const artist = g==='ost' ? t.a.title : artistOf(t.a, g, t.title);
        return `<div class="track-item"><div class="track-rank">${i+1}</div><button class="mx-play" data-dur="1" data-fav="1" data-kind="${g==='ost'?'ost':'song'}" data-sub="${g}" data-aid="${esc(t.a.id)}" data-anime="${esc(t.a.title)}" data-title="${esc(t.title)}" data-artist="${esc(artist)}" aria-label="Écouter">▶</button><span class="mx-dur">${e?fmtD(e[1]):'extrait 30 s'}</span><div class="track-name">${esc(t.title)}</div><a href="#" class="track-tag mx-goto" data-aid="${esc(t.a.id)}">${esc(t.a.title)}</a><button type="button" class="mx-fav active" data-fkey="${esc(t.key)}" title="Retirer des favoris" aria-label="Favori">★</button></div>`;
      }).join('');
    });
  };
  function ytAddOst(item, wrapId, limit){
    const wrap = document.getElementById(wrapId||'detail-ost'); if(!wrap) return 0;
    const list = YT_OST[nk(item.title)] || [];
    const have = new Set((item.ost||[]).map(o=>nk(o.name)));
    const esc = t => String(t).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
    if(!(item.ost&&item.ost.length) && list.length) wrap.innerHTML='';
    let n=(item.ost||[]).length, added=0;
    list.forEach(([name,id,dur])=>{
      const kk = nk(item.title)+'|'+nk(name);
      if(!YT_MAP[kk]) YT_MAP[kk] = [id,dur];
      if(have.has(nk(name))) return; have.add(nk(name));
      if(limit && n>=limit) return;
      n++; added++;
      wrap.insertAdjacentHTML('beforeend', `<div class="track-item"><div class="track-rank">${n}</div><button class="mx-play" data-kind="ost" data-sub="ost" data-aid="${esc(item.id)}" data-anime="${esc(item.title)}" data-title="${esc(name)}" data-artist="" aria-label="Lecture">▶</button><div class="track-name">${esc(name)}</div><div class="track-tag">OST</div></div>`);
    });
    return n;
  }

  // --- OST complémentaires trouvées sur Apple Music (quand la liste est courte) ---
  const ostCache = {};
  let fillSeq = 0;
  function titleOk(col, item){
    const base = String(item.title).split(':')[0];
    const b = normS(base); if(b.length < 3) return false;
    const c = normS(col);
    if(!c.includes(b)) return false;
    // le mot juste avant/après ne doit pas faire d'une autre franchise (ex. « KPop Demon Hunters » ≠ « Demon Slayer »)
    const full = normS(item.title);
    if(b.length < full.length && !c.includes(b)) return false;
    return true;
  }
  window.mxFillOst = async function(item){
    window.__mxCur = item;
    const my = ++fillSeq;
    setTimeout(()=>{ if(my!==fillSeq) return; const n = ytAddOst(item,'detail-ost',8); ytDecorate(); }, 0);
    const wrap = document.getElementById('detail-ost');
    const have = (item.ost||[]);
    if(!wrap) return;
    let found = ostCache[item.id];
    if(found === undefined){
      found = [];
      for(const country of ['US','JP']){
        try{
          const ctl = new AbortController(); const to = setTimeout(()=>ctl.abort(), 7000);
          const r = await fetch('https://itunes.apple.com/search?media=music&entity=song&limit=50&country='+country+'&term='+encodeURIComponent(item.title+' original soundtrack'), { signal: ctl.signal });
          clearTimeout(to);
          if(!r.ok) continue;
          const j = await r.json();
          const seen = new Set();
          (j.results||[]).forEach(x=>{
            if(!x.previewUrl) return;
            const col = x.collectionName || '';
            if(!/soundtrack|\bost\b|original|score|bgm/i.test(col)) return;
            if(!titleOk(col,item)) return;
            const k = normS(x.trackName); if(!k || seen.has(k)) return; seen.add(k);
            found.push({ name: x.trackName, url: x.previewUrl, sec: Math.round((x.trackTimeMillis||0)/1000) });
          });
        }catch(e){}
        if(found.length >= 3) break;
      }
      ostCache[item.id] = found;
    }
    if(my !== fillSeq) return;
    const haveN = new Set(have.map(o=>normS(o.name)));
    const curN = wrap.querySelectorAll('.track-item').length;
    const ytNames = new Set((YT_OST[nk(item.title)]||[]).map(o=>nk(o.name||o[0])));
    if(curN >= 4) return;   // assez de morceaux complets YouTube : pas d'extraits Apple
    const extra = found.filter(f=> !haveN.has(normS(f.name)) && !ytNames.has(nk(f.name))).slice(0, 4 - curN);
    if(!extra.length) return;
    const esc = t => String(t).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
    const html = extra.map((f,i)=>`<div class="track-item"><div class="track-rank">${curN+i+1}</div><button class="mx-play" data-dur="1" data-kind="ost" data-sub="ost" data-aid="${esc(item.id)}" data-anime="${esc(item.title)}" data-url="${esc(f.url)}" data-title="${esc(f.name)}" data-artist="" aria-label="Écouter">▶</button><span class="mx-dur">${f.sec?fmtD(f.sec)+' · ':''}extrait 30 s</span><div class="track-name">${esc(f.name)}</div><div class="track-tag">Apple Music</div></div>`).join('');
    wrap.insertAdjacentHTML('beforeend', html);
    ytDecorate();
  };

  // ===== AniList (méta + trailer + liens légaux) & Jikan (épisodes, thèmes) =====
  const metaCache = {};
  async function alMeta(item){
    const key = item.al ? 'id'+item.al : 't'+item.title;
    if(metaCache[key]) return metaCache[key];
    try{ const raw = localStorage.getItem('alm_v1_'+key); if(raw){ const o = JSON.parse(raw); if(o && o.t && Date.now()-o.t < 6*864e5){ metaCache[key]=o.m; return o.m; } } }catch(e){}
    const fields = 'id idMal title{romaji english} episodes status trailer{id site} streamingEpisodes{title url site thumbnail} externalLinks{site url type isDisabled} nextAiringEpisode{episode airingAt}';
    const q = item.al ? `query($id:Int){Media(id:$id,type:ANIME){${fields}}}` : `query($s:String){Media(search:$s,type:ANIME){${fields}}}`;
    const v = item.al ? {id:item.al} : {s:item.title};
    const ctl = new AbortController(); const to = setTimeout(()=>ctl.abort(), 9000);
    try{
      const r = await fetch('https://graphql.anilist.co', {method:'POST', headers:{'Content-Type':'application/json','Accept':'application/json'}, body:JSON.stringify({query:q, variables:v}), signal:ctl.signal});
      clearTimeout(to);
      if(!r.ok) return null;
      const j = await r.json(); const m = j && j.data && j.data.Media;
      if(m){ metaCache[key]=m; try{ localStorage.setItem('alm_v1_'+key, JSON.stringify({t:Date.now(), m})); }catch(e){} }
      return m || null;
    }catch(e){ clearTimeout(to); return null; }
  }
  const sleep = ms => new Promise(r=>setTimeout(r,ms));
  async function jikan(path){
    for(let k=0;k<3;k++){
      try{
        const ctl = new AbortController(); const to = setTimeout(()=>ctl.abort(), 9000);
        const r = await fetch('https://api.jikan.moe/v4'+path, {signal:ctl.signal}); clearTimeout(to);
        if(r.status===429){ await sleep(1200); continue; }
        if(!r.ok) return null;
        return await r.json();
      }catch(e){ await sleep(500); }
    }
    return null;
  }
  const epCache = {};
  async function jikanEpisodes(mal){
    if(epCache[mal]) return epCache[mal];
    let all = [];
    for(let p=1;p<=12;p++){
      const j = await jikan('/anime/'+mal+'/episodes?page='+p);
      if(!j || !j.data) break;
      all = all.concat(j.data);
      if(!(j.pagination && j.pagination.has_next_page)) break;
      await sleep(380);
    }
    if(all.length) epCache[mal] = all;
    return all;
  }
  const themeCache = {};
  async function jikanThemes(mal){
    if(themeCache[mal]) return themeCache[mal];
    const j = await jikan('/anime/'+mal+'/themes');
    const d = (j && j.data) || null;
    if(d) themeCache[mal] = d;
    return d;
  }
  function parseTheme(str){
    // 1: "Silhouette (シルエット)" by KANA-BOON (eps 1-24)
    let t = String(str).replace(/^\s*(#?\d+\s*[:.)]\s*)/,'');
    const m = t.match(/^"(.+?)"\s*(?:by\s+(.+?))?\s*(\((?:eps?|ep)\s[^)]*\))?\s*$/i);
    if(!m) return null;
    let title = m[1].replace(/\s*\([^)]*[぀-ヿ一-鿿][^)]*\)\s*/g,' ').trim();
    const artist = (m[2]||'').replace(/\s*\([^)]*[぀-ヿ一-鿿][^)]*\)\s*/g,' ').trim();
    if(!title) return null;
    return artist ? `${title} (${artist})` : title;
  }
  const fr = d => { try{ return new Date(d).toLocaleDateString('fr-FR',{day:'2-digit',month:'short',year:'numeric'}); }catch(e){ return ''; } };
  const escH = t => String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  // ===== Section « Regarder & épisodes » =====
  let epSeq = 0;
  window.mxEpisodes = async function(item){
    const my = ++epSeq;
    const tr = document.getElementById('detail-trailer'), wb = document.getElementById('detail-watch'), eps = document.getElementById('detail-eps');
    if(!tr||!wb||!eps) return;
    const enc = encodeURIComponent(item.title);
    const base = [
      ['Crunchyroll','https://www.crunchyroll.com/search?q='+enc],
      ['Netflix','https://www.netflix.com/search?q='+enc],
      ['ADN','https://www.google.com/search?q='+encodeURIComponent('site:animationdigitalnetwork.com '+item.title)],
      ['JustWatch','https://www.justwatch.com/fr/recherche?q='+enc]
    ];
    const btn = (n,u,main)=>`<a class="watch-btn${main?' main':''}" href="${escH(u)}" target="_blank" rel="noopener noreferrer">${escH(n)}</a>`;
    wb.innerHTML = base.map(b=>btn(b[0],b[1])).join('');
    tr.innerHTML = ''; eps.innerHTML = '<div class="mp-note">Chargement des épisodes…</div>';
    const m = await alMeta(item);
    if(my!==epSeq) return;
    let links = [];
    if(m){
      // trailer YouTube
      if(m.trailer && m.trailer.site==='youtube' && m.trailer.id && /^[\w-]{6,15}$/.test(m.trailer.id)){
        const id = m.trailer.id;
        tr.innerHTML = `<div class="trailer-box" data-yt="${escH(id)}" style="background-image:url('https://i.ytimg.com/vi/${escH(id)}/hqdefault.jpg')" role="button" aria-label="Lire la bande-annonce"><div class="tb-play">▶</div></div>`;
        const tb = tr.firstChild;
        tb.addEventListener('click', ()=>{
          if(window.mxStopPlayer) window.mxStopPlayer();
          tb.style.backgroundImage=''; tb.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${escH(id)}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="Bande-annonce"></iframe>`;
        }, {once:true});
      }
      // plateformes légales
      const seen = new Set();
      (m.externalLinks||[]).filter(l=>l && l.type==='STREAMING' && !l.isDisabled && l.url && /^https?:\/\//.test(l.url)).forEach(l=>{
        const k = String(l.site).toLowerCase(); if(seen.has(k)) return; seen.add(k); links.push([l.site, l.url]);
      });
      if(links.length){
        const has = new Set(links.map(l=>l[0].toLowerCase()));
        wb.innerHTML = links.map((l,i)=>btn('▶ '+l[0], l[1], i===0)).join('') + base.filter(b=>!has.has(b[0].toLowerCase())).map(b=>btn(b[0]+' (recherche)', b[1])).join('');
      }
    }
    // épisodes
    let list = [];
    if(m && m.idMal){ list = await jikanEpisodes(m.idMal); if(my!==epSeq) return; }
    const total = m && m.episodes;
    if(list.length){
      const shown = {n: 30};
      const render = ()=>{
        const slice = list.slice(0, shown.n);
        eps.innerHTML = `<div class="ep-head">${list.length} épisode${list.length>1?'s':''}${total && total!==list.length ? ' (sur '+total+' prévus)':''} · titres &amp; dates de diffusion</div><div class="ep-list">` +
          slice.map(e=>`<div class="ep-row"><span class="ep-n">${escH(e.mal_id)}</span><span class="ep-t">${escH(e.title||('Épisode '+e.mal_id))}</span>${e.filler?'<span class="ep-f">filler</span>':''}${e.recap?'<span class="ep-f">recap</span>':''}<span class="ep-d">${e.aired?fr(e.aired):''}</span></div>`).join('') + '</div>' +
          (list.length>shown.n ? `<button class="ep-more" type="button">Afficher les ${list.length-shown.n} suivants</button>` : '');
        const mb = eps.querySelector('.ep-more');
        if(mb) mb.addEventListener('click', ()=>{ shown.n = Math.min(list.length, shown.n+60); render(); });
      };
      render();
    } else if(m && (m.streamingEpisodes||[]).length){
      const se = m.streamingEpisodes.filter(e=>e && e.title && e.url && /^https?:\/\//.test(e.url));
      eps.innerHTML = `<div class="ep-head">${se.length} épisode${se.length>1?'s':''} · liens vers la plateforme officielle</div><div class="ep-list">` +
        se.map(e=>`<a class="ep-row" style="text-decoration:none;color:inherit" href="${escH(e.url)}" target="_blank" rel="noopener noreferrer"><span class="ep-t">${escH(e.title)}</span><span class="ep-d">${escH(e.site||'')}</span></a>`).join('') + '</div>';
    } else {
      eps.innerHTML = `<div class="mp-note">${total ? total+' épisodes · liste détaillée indisponible pour le moment.' : 'Liste des épisodes indisponible pour le moment.'}${m && m.nextAiringEpisode ? ' Prochain épisode : n°'+m.nextAiringEpisode.episode+' le '+fr(m.nextAiringEpisode.airingAt*1000)+'.' : ''}</div>`;
    }
  };

  // ===== Page musique par anime =====
  let musSeq = 0, musItem = null;
  async function jf(url){
    try{
      const ctl = new AbortController(); const to = setTimeout(()=>ctl.abort(), 8000);
      const r = await fetch(url, { signal: ctl.signal }); clearTimeout(to);
      return r.ok ? await r.json() : null;
    }catch(e){ return null; }
  }
  async function appleAll(item){
    let found = ostCache['all:'+item.id];
    if(found !== undefined) return found;
    found = []; const seen = new Set();
    const push = x=>{
      if(!x.previewUrl) return;
      const k = normS(x.trackName); if(!k || seen.has(k)) return; seen.add(k);
      found.push({ name: x.trackName, url: x.previewUrl, sec: Math.round((x.trackTimeMillis||0)/1000) });
    };
    for(const country of ['US','JP']){
      const j = await jf('https://itunes.apple.com/search?media=music&entity=song&limit=50&country='+country+'&term='+encodeURIComponent(item.title+' original soundtrack'));
      ((j&&j.results)||[]).forEach(x=>{ if(/soundtrack|\bost\b|original|score|bgm/i.test(x.collectionName||'') && titleOk(x.collectionName||'', item)) push(x); });
      const a = await jf('https://itunes.apple.com/search?media=music&entity=album&limit=25&country='+country+'&term='+encodeURIComponent(item.title+' soundtrack'));
      const albums = ((a&&a.results)||[]).filter(x=> /soundtrack|\bost\b|original|score|bgm/i.test(x.collectionName||'') && titleOk(x.collectionName||'', item)).slice(0,4);
      for(const al of albums){
        const k = await jf('https://itunes.apple.com/lookup?id='+al.collectionId+'&entity=song&country='+country);
        ((k&&k.results)||[]).forEach(x=>{ if(x.wrapperType==='track' || x.kind==='song') push(x); });
      }
      if(found.length >= 60) break;
    }
    ostCache['all:'+item.id] = found;
    return found;
  }
  window.openMusic = function(id){
    const item = ANIME.find(x=>x.id===id); if(!item) return;
    const my = ++musSeq; musItem = item;
    document.getElementById('music-title').textContent = item.title;
    const ostW = document.getElementById('music-ost'), opedW = document.getElementById('music-oped');
    // --- OST : liste de la fiche + OST YouTube complètes
    ostW.innerHTML = (item.ost||[]).map((o,i)=>{
      const links = listenLinks(o.name, item.title);
      return `<div class="track-item"><div class="track-rank">${i+1}</div><button class="mx-play" data-kind="ost" data-sub="ost" data-aid="${escH(item.id)}" data-anime="${escH(item.title)}" data-title="${escH(o.name)}" data-artist="${escH(item.title)}" aria-label="Écouter">▶</button><div class="track-name">${escH(o.name)}</div><div class="track-tag">${escH(o.tag||'OST')}</div><div class="listen-links"><a class="listen-link" href="${links.spotify}" target="_blank" rel="noopener">Spotify</a><a class="listen-link" href="${links.youtube}" target="_blank" rel="noopener">YouTube</a></div></div>`;
    }).join('');
    ytAddOst(item, 'music-ost');
    // --- OP / ED
    const mkLi = (tag, i, str, extra)=>{
      const links = listenLinks(str, item.title);
      const m = str.match(/^(.*?)\s*\((.*)\)\s*$/);
      const t = m ? m[1] : str, ar = m ? m[2] : item.title;
      return `<li><b>${tag}${i+1}</b> <button class="mx-play" data-kind="song" data-sub="${tag.toLowerCase()}" data-aid="${escH(item.id)}" data-anime="${escH(item.title)}" data-title="${escH(t)}" data-artist="${escH(ar)}" aria-label="Écouter">▶</button> ${escH(str)} <div class="listen-links" style="margin-left:0;"><a class="listen-link" href="${links.spotify}" target="_blank" rel="noopener">Spotify</a><a class="listen-link" href="${links.youtube}" target="_blank" rel="noopener">YouTube</a></div></li>`;
    };
    const baseT = x => normS(String(x).replace(/\s*\(.*\)\s*$/,''));
    const merge = (base, extra)=>{ const seen = new Set(base.map(baseT)); const out = base.slice(); extra.forEach(x=>{ const k = baseT(x); if(k && !seen.has(k)){ seen.add(k); out.push(x); } }); return out; };
    let ops = merge(item.openings||[], window.mxExtraSongs ? window.mxExtraSongs(item.title,'Opening') : []);
    let eds = merge(item.endings||[], window.mxExtraSongs ? window.mxExtraSongs(item.title,'Ending') : []);
    const drawOped = ()=>{
      opedW.innerHTML = `<div class="oped-col"><h4>Openings (${ops.length})</h4><ul>${ops.length ? ops.map((o,i)=>mkLi('OP',i,o)).join('') : '<li>Non renseigné</li>'}</ul></div><div class="oped-col"><h4>Endings (${eds.length})</h4><ul>${eds.length ? eds.map((o,i)=>mkLi('ED',i,o)).join('') : '<li>Non renseigné</li>'}</ul></div>`;
      document.getElementById('music-oped-label').textContent = `Tous les openings & endings (${ops.length+eds.length})`;
      ytDecorate();
    };
    const drawCount = ()=>{ document.getElementById('music-ost-label').textContent = `Toutes les OST (${ostW.querySelectorAll('.track-item').length})`; };
    drawOped(); drawCount(); ytDecorate();
    document.getElementById('music-sub').textContent = 'Les morceaux complets passent par YouTube ; sinon un extrait de 30 s (Apple Music). ★ pour ajouter à tes favoris.';
    // --- affichage
    document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
    document.getElementById('view-music').classList.add('active');
    window.scrollTo({top:0,left:0,behavior:'instant'});
    // --- compléments en ligne : thèmes MAL (OP/ED) + extraits Apple (OST)
    (async ()=>{
      const note = document.createElement('div'); note.className='mp-note'; note.textContent='Recherche de morceaux supplémentaires…'; opedW.insertAdjacentElement('afterend', note);
      try{
        const m = await alMeta(item);
        if(my!==musSeq) return;
        if(m && m.idMal){
          const th = await jikanThemes(m.idMal);
          if(my!==musSeq) return;
          if(th){
            const po = (th.openings||[]).map(parseTheme).filter(Boolean);
            const pe = (th.endings||[]).map(parseTheme).filter(Boolean);
            const n0 = ops.length + eds.length;
            ops = merge(ops, po); eds = merge(eds, pe);
            if(ops.length + eds.length !== n0) drawOped();
          }
        }
      }catch(e){}
      try{
        const found = await appleAll(item);
        if(my!==musSeq) return;
        const have = new Set(Array.from(ostW.querySelectorAll('.mx-play')).map(b=>nk(b.dataset.title)));
        let n = ostW.querySelectorAll('.track-item').length;
        const add = found.filter(f=>!have.has(nk(f.name)));
        if(add.length){
          ostW.insertAdjacentHTML('beforeend', add.map(f=>{ n++; return `<div class="track-item"><div class="track-rank">${n}</div><button class="mx-play" data-dur="1" data-kind="ost" data-sub="ost" data-aid="${escH(item.id)}" data-anime="${escH(item.title)}" data-url="${escH(f.url)}" data-title="${escH(f.name)}" data-artist="" aria-label="Écouter">▶</button><span class="mx-dur">${f.sec?fmtD(f.sec)+' · ':''}extrait 30 s</span><div class="track-name">${escH(f.name)}</div><div class="track-tag">Apple Music</div><div class="listen-links"><a class="listen-link" href="${listenLinks(f.name,item.title).spotify}" target="_blank" rel="noopener">Spotify</a><a class="listen-link" href="${listenLinks(f.name,item.title).youtube}" target="_blank" rel="noopener">YouTube</a></div></div>`; }).join(''));
          ytDecorate(); drawCount();
        }
      }catch(e){}
      note.remove();
    })();
  };
  document.addEventListener('click', e=>{
    const b = e.target.closest && e.target.closest('#open-music-page'); if(!b) return;
    const key = (typeof currentDetailKey==='string') ? currentDetailKey : ''; const id = key.split(':').slice(1).join(':');
    window.openMusic(id);
  });
  document.addEventListener('click', e=>{
    const b = e.target.closest && e.target.closest('#back-to-detail-from-music'); if(!b) return;
    if(musItem) openDetail(musItem.id,'anime');
  });
  refreshInfo();
})();

// ============== CHARACTER DETAIL ==============
function slugify(str){
  return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');

}
function openCharacterDetail(animeType, animeId, charIdx){
  const source = animeType==='anime' ? ANIME : MANGA;
  const animeItem = source.find(x=>x.id===animeId);
  if(!animeItem) return;
  const c = animeItem.characters[charIdx];
  window.scrollTo({top:0,left:0,behavior:'instant'});
  const slug = slugify(c.name);
  currentCharKey = `char:${animeType}:${animeId}:${slug}`;
  currentCharBack = {type:animeType, id:animeId};

  const coverEl = document.getElementById('char-cover');
  coverEl.style.cssText = c.image ? `background-size:cover; background-position:50% 10%; background-image:url('${c.image}')` : `background:${GRAYS[charIdx % GRAYS.length]}`;
  coverEl.classList.toggle('placeholder', !c.image);
  document.getElementById('char-cover-letter').textContent = c.image ? '' : c.name[0];
  if(!c.image && window.mxResolveChars){
    const _key = currentCharKey;
    Promise.resolve(window.mxResolveChars(animeItem)).then(()=>{
      if(c.image && currentCharKey===_key){
        coverEl.style.cssText = `background-size:cover; background-position:50% 10%; background-image:url('${c.image}')`;
        coverEl.classList.remove('placeholder'); document.getElementById('char-cover-letter').textContent = '';
      }
    });
  }
  document.getElementById('char-role-tag').textContent = c.role;
  document.getElementById('char-name-title').textContent = c.name;
  document.getElementById('char-meta').innerHTML = `<span>${animeItem.title}</span>`;
  document.getElementById('char-desc-full').textContent = c.desc;

  renderCharRating();
  renderCharComments();

  showLoadingBar();
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-character').classList.add('active');
  setTimeout(hideLoadingBar, 180);
}
document.getElementById('back-to-anime-from-char').addEventListener('click', ()=>{
  if(currentCharBack) openDetail(currentCharBack.id, currentCharBack.type);
});

function renderCharRating(){
  const { avg, count } = avgRating(currentCharKey);
  const userValue = myRating(currentCharKey);
  const stars = [1,2,3,4,5].map(n=>
    `<button data-n="${n}" class="${n <= Math.round(avg) ? 'filled' : ''}">${n <= userValue ? '★' : (n <= Math.round(avg) ? '★' : '☆')}</button>`
  ).join('');
  const summary = count ? `${avg.toFixed(1)} / 5 · ${count} avis` : 'Pas encore de note';
  document.getElementById('char-rating').innerHTML = `<div class="rating-stars">${stars}</div><span class="rating-summary">${summary}</span>`;
  document.querySelectorAll('#char-rating .rating-stars button').forEach(b=>{
    b.addEventListener('click', ()=>{ setRating(currentCharKey, parseInt(b.dataset.n)); renderCharRating(); });
  });
}

function renderCharComments(){
  const box = document.getElementById('char-comments-box');
  const list = comments[currentCharKey] || [];
  let formHtml;
  if(currentUser){
    formHtml = `
      <form class="comment-form" id="char-comment-form">
        <textarea id="char-comment-text" placeholder="Ton avis sur ce personnage..." required></textarea>
        <input type="text" id="char-comment-hp" name="website" autocomplete="off" tabindex="-1" style="position:absolute; left:-9999px; opacity:0;" aria-hidden="true">
        <button type="submit" class="comment-submit">Publier</button>
      </form>`;
  } else {
    formHtml = `<div class="comment-locked">Connecte-toi pour laisser un commentaire.<button id="char-comment-login-trigger">Se connecter</button></div>`;
  }
  const listHtml = list.length
    ? list.map(c=>`
      <div class="comment-item">
        <div class="comment-head">
          <div class="comment-avatar">${escHtml(String(c.author||'?')[0].toUpperCase())}</div>
          <span class="comment-author">${escHtml(c.author)}</span>
          <span class="comment-time">${fmtWhen(c.ts)}</span>${(currentUser && (c.uid===currentUser.uid || (typeof isAdminUser==='function'&&isAdminUser()))) && c.id && c.id!=='tmp' ? `<button type="button" class="comment-del" data-cid="${escHtml(c.id)}" title="Supprimer" aria-label="Supprimer le commentaire">✕</button>` : ''}
        </div>
        <div class="comment-text">${escHtml(c.text)}</div>
      </div>`).join('')
    : '<p class="comment-empty">Aucun commentaire pour l\'instant.</p>';
  box.innerHTML = formHtml + '<div>' + listHtml + '</div>';

  const form = document.getElementById('char-comment-form');
  if(form){
    form.addEventListener('submit', (e)=>{
      e.preventDefault();
      if(isHoneypotFilled('char-comment-hp')) return;
      const text = document.getElementById('char-comment-text').value.trim();
      if(!text) return;
      addComment(currentCharKey, text);
      renderCharComments();
    });
  }
  const trig = document.getElementById('char-comment-login-trigger');
  if(trig) trig.addEventListener('click', openAuthModal);
}

// ============== PROFILE & RECOMMENDATIONS ==============
function resolveItemByKey(key){
  const idx = key.indexOf(':');
  const type = key.slice(0, idx);
  const id = key.slice(idx+1);
  if(type==='anime') return {type, id, item: ANIME.find(a=>a.id===id)};
  if(type==='manga') return {type, id, item: MANGA.find(m=>m.id===id)};
  return null;
}
function resolveCharByKey(key){
  const parts = key.split(':');
  if(parts[0] !== 'char') return null;
  const animeType = parts[1], animeId = parts[2], slug = parts.slice(3).join(':');
  const source = animeType==='anime' ? ANIME : MANGA;
  const animeItem = source.find(a=>a.id===animeId);
  if(!animeItem) return null;
  const idx = animeItem.characters.findIndex(c=>slugify(c.name)===slug);
  if(idx===-1) return null;
  return {animeType, animeId, animeItem, char: animeItem.characters[idx], idx};
}
function miniCard(it, type, i, onClick){
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <div class="cover${it.image ? '' : ' placeholder'}" role="img" aria-label="Couverture de ${it.title}" ${coverAttr(it, i)}>${it.image ? '' : `<span class="mono">${initials(it.title)}</span>`}</div>
    <div class="card-body"><span class="card-genre">${it.genres.join(' · ')}</span><div class="card-title">${it.title}</div></div>`;
  card.addEventListener('click', onClick);
  return card;
}

function openProfile(){
  if(!currentUser){ openAuthModal(); return; }
  document.getElementById('profile-heading').textContent = currentUser.name;
  document.getElementById('profile-sub').textContent = currentUser.email.endsWith('@animedex.local')
    ? 'Compte connecté via Google/Apple'
    : currentUser.email;

  const best = currentUser.bestScore || 0;
  document.getElementById('profile-quiz-stats').innerHTML = `
    <div class="profile-stat"><div class="num">${best}</div><div class="lbl">Meilleur score</div></div>
    <div class="profile-stat"><div class="num">${quizScore}</div><div class="lbl">Score de la session</div></div>`;

  const favKeys = userFavorites[currentUser.email] || [];
  const favItems = favKeys.map(resolveItemByKey).filter(x=>x && x.item);
  const favGrid = document.getElementById('profile-favorites');
  favGrid.innerHTML = '';
  if(favItems.length){
    favItems.forEach(({type,id,item},i)=> favGrid.appendChild(miniCard(item, type, i, ()=>openDetail(id,type))));
  } else {
    favGrid.innerHTML = '<p class="profile-empty">Pas encore de favoris — clique sur ★ sur une fiche pour en ajouter.</p>';
  }

  if(window.mxRenderFavTracks) window.mxRenderFavTracks();
  const ratingRows = [];
  Object.keys(ratings).forEach(key=>{
    const val = (ratings[key]||{})[currentUser.uid];
    if(!val) return;
    if(key.startsWith('char:')){
      const r = resolveCharByKey(key);
      if(r) ratingRows.push({title:r.char.name, sub:r.animeItem.title, value:val, onClick:()=>openCharacterDetail(r.animeType,r.animeId,r.idx)});
    } else {
      const r = resolveItemByKey(key);
      if(r && r.item) ratingRows.push({title:r.item.title, sub: r.type==='anime' ? 'Animé' : 'Manga', value:val, onClick:()=>openDetail(r.id,r.type)});
    }
  });
  const ratingsBox = document.getElementById('profile-ratings');
  ratingsBox.innerHTML = ratingRows.length ? ratingRows.map((r,i)=>`
    <div class="profile-list-row" data-idx="${i}">
      <div><div class="plr-title">${r.title}</div><div class="plr-text">${r.sub}</div></div>
      <div class="plr-meta">${'★'.repeat(r.value)}${'☆'.repeat(5-r.value)}</div>
    </div>`).join('') : '<p class="profile-empty">Tu n\'as encore noté aucune fiche.</p>';
  ratingsBox.querySelectorAll('.profile-list-row').forEach(el=>{
    el.addEventListener('click', ()=> ratingRows[parseInt(el.dataset.idx)].onClick());
  });

  const commentRows = [];
  Object.keys(comments).forEach(key=>{
    (comments[key]||[]).forEach(c=>{
      if(c.author !== currentUser.name) return;
      if(key.startsWith('char:')){
        const r = resolveCharByKey(key);
        if(r) commentRows.push({title:r.char.name, text:c.text, onClick:()=>openCharacterDetail(r.animeType,r.animeId,r.idx)});
      } else {
        const r = resolveItemByKey(key);
        if(r && r.item) commentRows.push({title:r.item.title, text:c.text, onClick:()=>openDetail(r.id,r.type)});
      }
    });
  });
  const commentsBox = document.getElementById('profile-comments');
  commentsBox.innerHTML = commentRows.length ? commentRows.map((r,i)=>`
    <div class="profile-list-row" data-idx="${i}">
      <div><div class="plr-title">${r.title}</div><div class="plr-text">${r.text}</div></div>
    </div>`).join('') : '<p class="profile-empty">Tu n\'as encore rien commenté.</p>';
  commentsBox.querySelectorAll('.profile-list-row').forEach(el=>{
    el.addEventListener('click', ()=> commentRows[parseInt(el.dataset.idx)].onClick());
  });

  renderRecommendations();
  renderTopList('anime');
  renderTopList('manga');
  renderTopList('character');

  showLoadingBar();
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-profile').classList.add('active');
  setTimeout(hideLoadingBar, 180);
}
document.getElementById('back-to-anime-from-profile').addEventListener('click', ()=> switchView(lastMainView));

// ============== TOP 10 LISTS ==============
function topFieldFor(kind){ return ({anime:'topAnime',manga:'topManga',character:'topCharacters',op:'topOp',ed:'topEd',ost:'topOst'})[kind] || 'topCharacters'; }

function resolveTopKey(key){
  if(key.startsWith('song:') && window.mxResolveSong) return window.mxResolveSong(key);
  if(key.startsWith('char:')){
    const r = resolveCharByKey(key);
    if(!r) return null;
    return { title:r.char.name, sub:r.animeItem.title, image:r.char.image || r.animeItem.image, onClick:()=>openCharacterDetail(r.animeType,r.animeId,r.idx) };
  }
  const r = resolveItemByKey(key);
  if(!r || !r.item) return null;
  return { title:r.item.title, sub:r.item.genres.join(' · '), image:r.item.image, onClick:()=>openDetail(r.id,r.type) };
}

function renderTopList(kind){
  const box = document.getElementById(`top-${kind}-list`);
  const keys = (currentUser[topFieldFor(kind)] || []);
  const resolved = keys.map(resolveTopKey).filter(Boolean);
  if(!resolved.length){
    box.innerHTML = '<p class="profile-empty">Pas encore de Top 10 — clique sur « Modifier mon Top 10 » pour le créer.</p>';
    return;
  }
  box.innerHTML = resolved.map((r,i)=>`
    <div class="top-list-row" data-idx="${i}">
      <div class="top-list-rank">${i+1}</div>
      <div class="top-list-avatar" style="${r.image ? `background-image:url('${r.image}')` : `background:${GRAYS[i % GRAYS.length]}`}">${r.image ? '' : r.title[0]}</div>
      <div><div class="top-list-title">${r.title}</div><div class="top-list-sub">${r.sub}</div></div>
    </div>`).join('');
  box.querySelectorAll('.top-list-row').forEach((el,i)=> el.addEventListener('click', ()=> resolved[i].onClick()));
}

let topEditor = { kind:'anime', selection:[] };

function getCatalogPool(kind){
  if(kind==='anime') return ANIME.map(a=>({key:`anime:${a.id}`, title:a.title, sub:a.genres.join(' · '), genres:a.genres, image:a.image}));
  if(kind==='manga') return MANGA.map(m=>({key:`manga:${m.id}`, title:m.title, sub:m.genres.join(' · '), genres:m.genres, image:m.image}));
  if(kind==='op'||kind==='ed'||kind==='ost') return window.mxSongPool ? window.mxSongPool(kind) : [];
  const list = [];
  ANIME.forEach(a=> a.characters.forEach(c=> list.push({key:`char:anime:${a.id}:${slugify(c.name)}`, title:c.name, sub:a.title, genres:null, image:c.image || a.image})));
  MANGA.forEach(m=> m.characters.forEach(c=> list.push({key:`char:manga:${m.id}:${slugify(c.name)}`, title:c.name, sub:m.title, genres:null, image:c.image || m.image})));
  return list;
}

let topEditorGenre = 'Tous';

function openTopEditor(kind){
  if(!currentUser){ openAuthModal(); return; }
  topEditor = { kind, selection:[...(currentUser[topFieldFor(kind)] || [])] };
  topEditorGenre = 'Tous';
  const labels = { anime:'Mon Top 10 Animés', manga:'Mon Top 10 Mangas', character:'Mon Top 10 Personnages', op:'Mon Top 10 Openings', ed:'Mon Top 10 Endings', ost:'Mon Top 10 OST' };
  document.getElementById('top-editor-title').textContent = labels[kind];
  document.getElementById('top-editor-search').value = '';
  teSel=-1; renderTopEditorGenreChips();
  renderTopEditorResults('');
  renderTopEditorSelection(); renderTeQuick();
  document.getElementById('top-editor-overlay').classList.add('show');
}
document.getElementById('edit-top-anime-btn').addEventListener('click', ()=> openTopEditor('anime'));
document.getElementById('edit-top-manga-btn').addEventListener('click', ()=> openTopEditor('manga'));
document.getElementById('edit-top-character-btn').addEventListener('click', ()=> openTopEditor('character'));
document.getElementById('top-editor-close').addEventListener('click', ()=> document.getElementById('top-editor-overlay').classList.remove('show'));
document.getElementById('top-editor-overlay').addEventListener('click', (e)=>{
  if(e.target === document.getElementById('top-editor-overlay')) document.getElementById('top-editor-overlay').classList.remove('show');
});

function renderTopEditorGenreChips(){
  const wrap = document.getElementById('top-editor-genre-chips');
  if(topEditor.kind === 'character' || topEditor.kind === 'op' || topEditor.kind === 'ed' || topEditor.kind === 'ost'){ wrap.innerHTML = ''; return; }
  const pool = getCatalogPool(topEditor.kind);
  const genreSet = new Set();
  pool.forEach(p=> p.genres.forEach(g=> genreSet.add(g)));
  const genres = ['Tous', ...Array.from(genreSet).sort()];
  wrap.innerHTML = genres.map(g=> `<button class="chip${g===topEditorGenre?' active':''}" data-g="${g}">${g}</button>`).join('');
  wrap.querySelectorAll('.chip').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      topEditorGenre = chip.dataset.g;
      wrap.querySelectorAll('.chip').forEach(c=>c.classList.toggle('active', c===chip));
      renderTopEditorResults(document.getElementById('top-editor-search').value);
    });
  });
}

let teLimit=60, teSel=-1, teTimer=null;
function teCommit(){
  currentUser[topFieldFor(topEditor.kind)] = topEditor.selection.slice();
  clearTimeout(teTimer);
  teTimer=setTimeout(()=>{ try{ savePersistentData(); }catch(e){} },500);
  renderTopList(topEditor.kind);
}
function teToast(t,x){ try{ if(window.mxCust&&mxCust.showToast) mxCust.showToast(t,x||''); }catch(e){} }
function teToggle(key){
  const sel=topEditor.selection, idx=sel.indexOf(key);
  if(idx!==-1){ sel.splice(idx,1); teSel=-1; }
  else {
    if(sel.length>=10){ teToast('Ton top est plein','Retire un élément (touche une case) pour en ajouter un autre.'); return; }
    sel.push(key); teSel=-1;
  }
  teCommit(); renderTopEditorSelection(); updateTeCards();
}
function updateTeCards(){
  document.querySelectorAll('#top-editor-results .top-editor-card').forEach(card=>{
    const r=topEditor.selection.indexOf(card.dataset.key);
    card.classList.toggle('selected', r!==-1);
    card.querySelector('.tec-badge').textContent = r!==-1 ? r+1 : '';
  });
}
function renderTopEditorResults(query, keepLimit){
  if(!keepLimit) teLimit=60;
  let pool = getCatalogPool(topEditor.kind);
  const q = (query||'').trim().toLowerCase();
  if(q) pool = pool.filter(p=>p.title.toLowerCase().includes(q) || (p.sub||'').toLowerCase().includes(q));
  if((topEditor.kind === 'anime' || topEditor.kind === 'manga') && topEditorGenre !== 'Tous') pool = pool.filter(p=> p.genres.includes(topEditorGenre));
  const filtered = pool.slice(0, teLimit);
  const box = document.getElementById('top-editor-results');
  box.innerHTML = filtered.map(p=>{
    const rank = topEditor.selection.indexOf(p.key) + 1;
    return `<div class="top-editor-card${rank ? ' selected' : ''}" data-key="${p.key}">
      <div class="tec-badge">${rank||''}</div>
      <div class="tec-check">✓</div>
      <div class="tec-cov" style="${p.image ? `background-image:url('${p.image}')` : ''}">${p.image ? '' : p.title[0]}</div>
      <div class="tec-title">${p.title}</div>
    </div>`;
  }).join('') || '<p class="profile-empty" style="padding:12px; grid-column:1/-1;">Aucun résultat.</p>';
  box.querySelectorAll('.top-editor-card').forEach(card=> card.addEventListener('click', ()=> teToggle(card.dataset.key)));
  const more=document.getElementById('te-more');
  more.style.display = pool.length>teLimit ? '' : 'none';
  more.textContent = 'Voir plus ('+(pool.length-teLimit)+')';
}
document.getElementById('te-more').addEventListener('click', ()=>{ teLimit+=60; renderTopEditorResults(document.getElementById('top-editor-search').value, true); });
document.getElementById('top-editor-search').addEventListener('input', (e)=> renderTopEditorResults(e.target.value));

function renderTopEditorSelection(){
  const pool = getCatalogPool(topEditor.kind);
  const poolMap = {}; pool.forEach(p=> poolMap[p.key] = p);
  const sel=topEditor.selection;
  document.getElementById('top-editor-count').textContent = sel.length;
  const strip=document.getElementById('te-strip'); let h='';
  for(let i=0;i<10;i++){
    const key=sel[i], p=key?poolMap[key]:null;
    if(key){
      const img=p&&p.image?`background-image:url('${p.image}')`:'background:#222';
      h+=`<div class="te-slot full${teSel===i?' sel':''}" draggable="true" data-i="${i}" style="${img}"><span class="n">${i+1}</span><span class="t">${p?p.title:key}</span></div>`;
    } else h+=`<div class="te-slot${i===sel.length?' next':''}" data-i="${i}">${i+1}</div>`;
  }
  strip.innerHTML=h;
  const act=document.getElementById('te-slotact');
  if(teSel>=0 && sel[teSel]){
    const p=poolMap[sel[teSel]];
    act.classList.add('show');
    act.innerHTML=`<span>#${teSel+1} · ${p?p.title:''}</span><button data-a="l" ${teSel===0?'disabled':''}>◀</button><button data-a="r" ${teSel===sel.length-1?'disabled':''}>▶</button><button data-a="x">✕ Retirer</button>`;
    act.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
      const a=b.dataset.a;
      if(a==='l'&&teSel>0){ [sel[teSel-1],sel[teSel]]=[sel[teSel],sel[teSel-1]]; teSel--; }
      else if(a==='r'&&teSel<sel.length-1){ [sel[teSel+1],sel[teSel]]=[sel[teSel],sel[teSel+1]]; teSel++; }
      else if(a==='x'){ sel.splice(teSel,1); teSel=-1; }
      teCommit(); renderTopEditorSelection(); updateTeCards();
    }));
  } else { act.classList.remove('show'); act.innerHTML=''; }
  strip.querySelectorAll('.te-slot').forEach(el=>{
    const i=+el.dataset.i;
    el.addEventListener('click',()=>{ if(i<sel.length){ teSel = teSel===i?-1:i; renderTopEditorSelection(); } else { const s=document.getElementById('top-editor-search'); s.focus(); } });
    el.addEventListener('dragstart',e=>{ e.dataTransfer.setData('text/plain',String(i)); });
    el.addEventListener('dragover',e=>e.preventDefault());
    el.addEventListener('drop',e=>{ e.preventDefault(); const from=+e.dataTransfer.getData('text/plain'); if(isNaN(from)||from===i||i>=sel.length) return; const [m]=sel.splice(from,1); sel.splice(i,0,m); teSel=i; teCommit(); renderTopEditorSelection(); updateTeCards(); });
  });
  const dis=document.getElementById('te-share'); dis.style.opacity = sel.length?1:.4;
}
function renderTeQuick(){
  const q=document.getElementById('te-quick'); const k=topEditor.kind; let h='';
  if(k==='anime'||k==='manga') h+='<button data-q="fav">★ Compléter avec mes favoris</button><button data-q="rated">Mes mieux notés</button>';
  h+='<button data-q="clear">Tout vider</button>';
  q.innerHTML=h;
  q.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
    const a=b.dataset.q, sel=topEditor.selection, email=currentUser.email;
    if(a==='clear'){ topEditor.selection=[]; teSel=-1; }
    else {
      let keys;
      if(a==='fav') keys=(userFavorites[email]||[]).filter(x=>x.startsWith(k+':'));
      else { const me=currentUser.uid; keys=Object.keys(ratings).filter(x=>x.startsWith(k+':')&&((ratings[x]||{})[me]||0)>=4).sort((x,y)=>ratings[y][me]-ratings[x][me]); }
      keys=keys.filter(x=>!sel.includes(x));
      if(!keys.length){ teToast('Rien à ajouter', a==='fav'?'Ajoute des ★ favoris sur les fiches.':'Note des fiches 4-5★ d\'abord.'); return; }
      keys.slice(0,10-sel.length).forEach(x=>sel.push(x));
    }
    teCommit(); renderTopEditorSelection(); updateTeCards();
  }));
}
document.getElementById('top-editor-save').addEventListener('click', ()=>{
  teCommit(); clearTimeout(teTimer); try{ savePersistentData(); }catch(e){}
  document.getElementById('top-editor-overlay').classList.remove('show');
});
document.getElementById('te-share').addEventListener('click', ()=>{
  if(!topEditor.selection.length){ teToast('Top vide','Ajoute au moins un titre.'); return; }
  teCommit(); clearTimeout(teTimer); try{ savePersistentData(); }catch(e){}
  document.getElementById('top-editor-overlay').classList.remove('show');
  if(window.mxOpenShare) window.mxOpenShare(topEditor.kind);
});

/* bouton « + Top 10 » sur chaque fiche */
(function(){
  const fav=document.getElementById('detail-fav-btn'); if(!fav) return;
  const b=document.createElement('button'); b.id='detail-top-btn'; b.type='button'; b.title='Ajouter à mon Top 10'; b.textContent='+ Top 10';
  fav.parentNode.insertBefore(b,fav.nextSibling);
  b.addEventListener('click',()=>{
    if(!currentUser){ openAuthModal(); return; }
    const kind=(currentDetailKey||'').split(':')[0]; if(kind!=='anime'&&kind!=='manga') return;
    const f=topFieldFor(kind); const arr=(currentUser[f]=currentUser[f]||[]); const i=arr.indexOf(currentDetailKey);
    if(i!==-1){ arr.splice(i,1); teToast('Retiré de ton top 10','');}
    else if(arr.length>=10){ teToast('Ton top 10 est plein','Ouvre-le dans ton profil pour remplacer un titre.'); openTopEditor(kind); return; }
    else { arr.push(currentDetailKey); teToast('Ajouté en #'+arr.length,'Top 10 '+(kind==='anime'?'animés':'mangas')+' · modifiable dans ton profil.'); }
    try{ savePersistentData(); }catch(e){} renderTopBtn();
  });
})();
function renderTopBtn(){
  const b=document.getElementById('detail-top-btn'); if(!b) return;
  const kind=(currentDetailKey||'').split(':')[0];
  const arr=(currentUser&&currentUser[topFieldFor(kind)])||[]; const i=arr.indexOf(currentDetailKey);
  b.textContent = i!==-1 ? '✓ Top 10 · #'+(i+1) : '+ Top 10';
  b.classList.toggle('active', i!==-1);
}

document.getElementById('top-editor-save').dataset.v='2';

function renderRecommendations(){
  const favKeys = userFavorites[currentUser.email] || [];
  const genreScore = {};
  favKeys.forEach(key=>{
    const r = resolveItemByKey(key);
    if(r && r.item) r.item.genres.forEach(g=> genreScore[g] = (genreScore[g]||0) + 2);
  });
  Object.keys(ratings).forEach(key=>{
    if(key.startsWith('char:')) return;
    const val = (ratings[key]||{})[currentUser.uid];
    if(val >= 4){
      const r = resolveItemByKey(key);
      if(r && r.item) r.item.genres.forEach(g=> genreScore[g] = (genreScore[g]||0) + val - 3);
    }
  });
  const favSet = new Set(favKeys);
  const allItems = [...ANIME.map(a=>({...a, _type:'anime'})), ...MANGA.map(m=>({...m, _type:'manga'}))];
  const scored = allItems
    .filter(it => !favSet.has(`${it._type}:${it.id}`))
    .map(it => ({ it, score: it.genres.reduce((s,g)=> s + (genreScore[g]||0), 0) }))
    .filter(x => x.score > 0)
    .sort((a,b)=> b.score - a.score)
    .slice(0,6);
  const grid = document.getElementById('profile-recos');
  grid.innerHTML = '';
  if(!scored.length){
    grid.innerHTML = '<p class="profile-empty">Ajoute des favoris ou note quelques fiches 4-5★ pour obtenir des recommandations.</p>';
    return;
  }
  scored.forEach(({it}, i)=> grid.appendChild(miniCard(it, it._type, i, ()=>openDetail(it.id, it._type))));
}

// ============== PWA / SERVICE WORKER ==============
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('/service-worker.js').catch(()=>{
      // silencieux : si le fichier n'existe pas encore (ou pas servi depuis la racine), on continue sans mode hors-ligne
    });
  });
}

// ============== INSTALLER L'APP ==============
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
let deferredInstallPrompt = null;

const installBtn = document.getElementById('install-app-btn');
if(!isStandalone) installBtn.style.display = 'inline-flex';

window.addEventListener('beforeinstallprompt', (e)=>{
  e.preventDefault();
  deferredInstallPrompt = e;
  if(!isStandalone) installBtn.style.display = 'inline-flex';
});

const installModal = document.getElementById('install-modal-overlay');
function openInstallModal(){
  document.querySelectorAll('#install-modal-overlay .modal-tab').forEach(t=>t.classList.remove('active'));
  const defaultTab = isIOS ? 'ios' : 'android';
  document.querySelector(`#install-modal-overlay .modal-tab[data-itab="${defaultTab}"]`).classList.add('active');
  document.getElementById('install-steps-ios').style.display = defaultTab === 'ios' ? 'flex' : 'none';
  document.getElementById('install-steps-android').style.display = defaultTab === 'android' ? 'flex' : 'none';
  installModal.classList.add('show');
}
document.getElementById('install-app-btn').addEventListener('click', async ()=>{
  if(deferredInstallPrompt){
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if(choice.outcome === 'accepted') installBtn.style.display = 'none';
    deferredInstallPrompt = null;
  } else {
    openInstallModal();
  }
});
document.getElementById('install-modal-close').addEventListener('click', ()=> installModal.classList.remove('show'));
installModal.addEventListener('click', (e)=>{ if(e.target === installModal) installModal.classList.remove('show'); });
document.querySelectorAll('#install-modal-overlay .modal-tab').forEach(tab=>{
  tab.addEventListener('click', ()=>{
    document.querySelectorAll('#install-modal-overlay .modal-tab').forEach(t=>t.classList.remove('active'));
    tab.classList.add('active');
    const which = tab.dataset.itab;
    document.getElementById('install-steps-ios').style.display = which === 'ios' ? 'flex' : 'none';
    document.getElementById('install-steps-android').style.display = which === 'android' ? 'flex' : 'none';
  });
});
window.addEventListener('appinstalled', ()=>{ installBtn.style.display = 'none'; });

// ============== COOKIE BANNER (RGPD) ==============
const COOKIE_CONSENT_KEY = 'animedex_cookie_consent';
function initCookieBanner(){
  try{
    const choice = localStorage.getItem(COOKIE_CONSENT_KEY);
    if(choice){
      if(choice === '1' && window.fbInitAnalytics) window.fbInitAnalytics();
    } else {
      document.getElementById('cookie-banner').classList.add('show');
    }
  } catch(e){}
}
document.getElementById('cookie-refuse-btn').addEventListener('click', ()=>{
  try{ localStorage.setItem(COOKIE_CONSENT_KEY, '0'); } catch(e){}
  document.getElementById('cookie-banner').classList.remove('show');
});
document.getElementById('cookie-accept-btn').addEventListener('click', ()=>{
  try{ localStorage.setItem(COOKIE_CONSENT_KEY, '1'); } catch(e){}
  document.getElementById('cookie-banner').classList.remove('show');
  if(window.fbInitAnalytics) window.fbInitAnalytics();
});
document.getElementById('cookie-banner-privacy-link').addEventListener('click', ()=>{
  document.getElementById('cookie-banner').classList.remove('show');
  openLegalView('privacy');
});

// ============== LEGAL PAGES (RGPD / CGU) ==============
function openLegalView(which){
  showLoadingBar();
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.mobile-nav-btn').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById(which === 'privacy' ? 'view-privacy' : 'view-terms').classList.add('active');
  setTimeout(hideLoadingBar, 150);
}
document.getElementById('footer-privacy-link').addEventListener('click', ()=> openLegalView('privacy'));
document.getElementById('footer-terms-link').addEventListener('click', ()=> openLegalView('terms'));
document.getElementById('back-from-privacy').addEventListener('click', ()=> switchView(lastMainView));
document.getElementById('back-from-terms').addEventListener('click', ()=> switchView(lastMainView));

// ============== ANTI-SPAM (honeypot) ==============
// Champ invisible aux humains : si un bot le remplit automatiquement, on ignore silencieusement la soumission.
function isHoneypotFilled(inputId){
  const el = document.getElementById(inputId);
  return el && el.value.trim() !== '';
}

// ============== INIT ==============
(async function init(){
  const noteEl = document.getElementById('form-note');
  if(noteEl) noteEl.textContent = "Connexion sécurisée par Google Firebase : ton mot de passe est chiffré et n'est jamais visible, même par ANIMEDEX.";
  initCookieBanner();
  showLoadingBar();
  await loadPersistentData();
  restoreSession();
  renderAuthArea();
  refreshAnime();
  refreshManga();
  if(currentDetailKey){ renderComments(); renderFavButton(); renderRating(); }
  hideLoadingBar();
})();


(function(){
  var mq = window.matchMedia('(max-width:640px)');
  var bar=document.getElementById('mx-tabbar'), sheet=document.getElementById('mx-sheet'), jump=document.getElementById('mx-jump'), top_=document.getElementById('mx-top');
  var GAMES={quiz:1,blindtest:1,imposter:1,auction:1};
  function activeView(){ var v=document.querySelector('main .view.active'); return v?v.id.replace('view-',''):'anime'; }
  function closeSheet(){ sheet.classList.remove('open'); sheet.setAttribute('aria-hidden','true'); }
  function sync(){
    var v=activeView(), t=v;
    if(v==='detail'||v==='music'||v==='character'){ t=(typeof cameFrom!=='undefined'&&cameFrom==='manga')||/^manga/.test(typeof currentDetailKey!=='undefined'&&currentDetailKey||'')?'manga':'anime'; }
    else if(GAMES[v]) t='games'; else if(v==='profile') t='profile'; else if(v==='community') t='community'; else if(v!=='anime'&&v!=='manga') t='';
    bar.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.dataset.t===t); });
    sheet.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.dataset.v===v); });
    buildJump(v);
  }
  function buildJump(v){
    jump.innerHTML=''; jump.classList.remove('has');
    if(v!=='detail') return;
    var bk=document.createElement('button'); bk.type='button'; bk.textContent='←'; bk.setAttribute('aria-label','Retour'); bk.style.cssText='font-weight:700;color:var(--ink);'; bk.onclick=function(){ var x=document.getElementById('back-to-list'); if(x) x.click(); }; jump.appendChild(bk);
    var items=[['Résumé',0],['Épisodes','section-eps'],['OST','section-ost'],['OP / ED','section-oped'],['Personnages',1],['Commentaires',2]];
    var secs=document.querySelectorAll('#view-detail .detail-section');
    var map={Résumé:secs[0],Personnages:secs[secs.length-2],Commentaires:secs[secs.length-1]};
    items.forEach(function(it){
      var el=typeof it[1]==='string'?document.getElementById(it[1]):map[it[0]];
      if(!el||el.style.display==='none') return;
      if(it[0]==='OP / ED'&&!(el.querySelector('#detail-oped')||el).textContent.trim()) return;
      if(it[0]==='OST'&&!el.querySelector('.track-item')) return;
      var b=document.createElement('button'); b.type='button'; b.textContent=it[0];
      b.onclick=function(){ var y=el.getBoundingClientRect().top+window.pageYOffset-64; window.scrollTo({top:y,behavior:'smooth'}); };
      jump.appendChild(b);
    });
    if(jump.children.length>2){ jump.classList.add('has'); var d=document.querySelector('#view-detail .detail-hero'); if(d&&d.nextSibling!==jump) d.parentNode.insertBefore(jump,d.nextSibling); }
  }
  bar.addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return; var t=b.dataset.t;
    if(t==='search'){ closeSheet(); var s=document.getElementById('mx-search-btn'); if(s) s.click(); return; }
    if(t==='games'){ var o=!sheet.classList.contains('open'); sheet.classList.toggle('open',o); sheet.setAttribute('aria-hidden',o?'false':'true'); return; }
    closeSheet();
    if(t==='profile'){
      if(typeof currentUser!=='undefined'&&currentUser){ if(typeof openProfile==='function') openProfile(); }
      else { var a=document.getElementById('open-auth'); if(a) a.click(); }
      return;
    }
    if(activeView()===t){ window.scrollTo({top:0,behavior:'smooth'}); return; }   // 2e appui : retour en haut de la liste
    switchView(t);
  });
  sheet.addEventListener('click',function(e){
    if(e.target===sheet){ closeSheet(); return; }
    var b=e.target.closest('button[data-v]'); if(!b) return; closeSheet(); switchView(b.dataset.v);
  });
  top_.addEventListener('click',function(){ window.scrollTo({top:0,behavior:'smooth'}); });
  var tk=false; window.addEventListener('scroll',function(){ if(tk) return; tk=true; requestAnimationFrame(function(){ tk=false; top_.classList.toggle('show', window.pageYOffset>700); }); },{passive:true});
  var mo=new MutationObserver(function(){ clearTimeout(mo.t); mo.t=setTimeout(sync,60); });
  mo.observe(document.querySelector('main'),{subtree:true,attributes:true,attributeFilter:['class']});
  var det=document.getElementById('view-detail'); new MutationObserver(function(){ clearTimeout(mo.t2); mo.t2=setTimeout(function(){ if(activeView()==='detail') buildJump('detail'); },400); }).observe(det,{childList:true,subtree:true});
  window.addEventListener('hashchange',function(){ setTimeout(sync,200); });
  sync();
})();

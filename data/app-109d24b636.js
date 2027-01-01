
(function(){
  /* ----- thème ----- */
  var root=document.documentElement;
  function setTheme(t,save){
    root.setAttribute('data-theme',t);
    var m=document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute('content', t==='dark'?'#0f0f10':'#0a0a0a');
    if(save){ try{ localStorage.setItem('mx-theme',t); }catch(e){} }
  }
  var saved=null; try{ saved=localStorage.getItem('mx-theme'); }catch(e){}
  var mq=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)');
  setTheme(saved|| (mq&&mq.matches?'dark':'light'), false);
  if(mq&&mq.addEventListener) mq.addEventListener('change',function(e){ var s=null; try{s=localStorage.getItem('mx-theme');}catch(x){} if(!s) setTheme(e.matches?'dark':'light',false); });
  var hr=document.querySelector('.header-right');
  if(hr){
    var b=document.createElement('button'); b.id='mx-theme'; b.type='button'; b.title='Mode clair / sombre'; b.setAttribute('aria-label','Basculer le mode sombre');
    b.innerHTML='<svg class="moon" viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    b.addEventListener('click',function(){ setTheme(root.getAttribute('data-theme')==='dark'?'light':'dark', true); });
    hr.insertBefore(b, document.getElementById('auth-area')||hr.firstChild);
  }

  /* ----- phrases cultes (paraphrases FR) ----- */
  var Q=[
   ['naruto uzumaki',"Je ne reviendrai jamais sur ma parole. C'est ça, mon voie du ninja !"],
   ['monkey d. luffy',"Je serai le Roi des Pirates !"],
   ['eren',"Je les exterminerai tous, jusqu'au dernier."],
   ['gojo',"Ne t'en fais pas. Je suis le plus fort."],
   ['light yagami',"Je serai le dieu du nouveau monde."],
   ['goku',"Je suis un Saiyan élevé sur Terre !"],
   ['vegeta',"Je suis le prince des Saiyans !"],
   ['all might',"N'ayez crainte : je suis là !"],
   ['saitama',"Je suis juste un héros qui s'amuse."],
   ['edward elric',"Qui est-ce qui est trop petit pour qu'on le voie ?!"],
   ['levi',"Choisis la voie où tu ne regretteras rien."],
   ['roronoa zoro',"Je ne perdrai plus jamais."],
   ['tanjiro',"Je n'abandonnerai pas !"],
   ['anya',"Waku waku !"],
   ['kakashi',"Celui qui abandonne ses camarades est pire qu'une ordure."],
   ['itachi',"Pardonne-moi, Sasuke. Ce sera la dernière fois."],
   ['mikasa',"Ce monde est cruel... mais il est aussi magnifique."],
   ['gon ',"Je vais retrouver mon père !"],
   ['sukuna',"Je suis le roi des malédictions."],
   ['natsu',"Je suis tout feu tout flamme !"],
   ['ichigo',"Je protégerai tous mes amis."],
   ['spike',"Bang."],
   ['l lawliet',"Je suis L."]
  ];
  function quoteFor(name){
    var n=(' '+name+' ').toLowerCase().replace(/[^a-zà-ÿ0-9.\' ]/g,' ');
    if(n.trim()==='l') return "Je suis L.";
    for(var i=0;i<Q.length;i++){ if(n.indexOf(Q[i][0])>-1) return Q[i][1]; }
    return null;
  }

  /* ----- carte 3D ----- */
  var cv=document.getElementById('char-cover'); if(!cv) return;
  var wrap=document.createElement('div'); wrap.className='mx3-wrap'; cv.parentNode.insertBefore(wrap,cv); wrap.appendChild(cv);
  cv.classList.add('mx3');
  var back=document.createElement('div'); back.className='mx3-back'; back.innerHTML='<i>ANIMEDEX</i><b id="mx3-bn"></b><i id="mx3-br"></i>'; cv.appendChild(back);
  var glare=document.createElement('div'); glare.className='mx3-glare'; cv.appendChild(glare);
  var bar=document.createElement('div'); bar.className='mx3-bar'; bar.innerHTML='<span>Tourne-moi · clique pour une phrase</span>';
  var bub=document.createElement('div'); bub.id='mx3-bubble';
  wrap.parentNode.insertBefore(bar,wrap.nextSibling); bar.parentNode.insertBefore(bub,bar.nextSibling);

  /* rotation libre 3D (matrice cumulée : on peut tourner dans tous les sens) */
  var M=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  function mul(a,b){var r=new Array(16),i,j,k;for(i=0;i<4;i++)for(j=0;j<4;j++){var v=0;for(k=0;k<4;k++)v+=a[k*4+j]*b[i*4+k];r[i*4+j]=v;}return r;}
  function rotX(t){var c=Math.cos(t),s=Math.sin(t);return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1];}
  function rotY(t){var c=Math.cos(t),s=Math.sin(t);return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1];}
  var vx=0, vy=0, drag=false, lx=0, ly=0, moved=0, raf=0, tilt=0;
  function apply(){
    cv.style.transform='matrix3d('+M.map(function(n){return n.toFixed(5);}).join(',')+')';
    var nz=M[10]; /* face avant tournée vers nous ? */
    cv.style.setProperty('--gx',(50+M[2]*80)+'%');
  }
  function spin(dx,dy){ M=mul(mul(rotY(dx*Math.PI/180),rotX(-dy*Math.PI/180)),M); }
  function loop(){
    if(!drag){
      if(Math.abs(vx)>0.04||Math.abs(vy)>0.04){ spin(vx,vy); vx*=0.95; vy*=0.95; apply(); raf=requestAnimationFrame(loop); }
      else { vx=vy=0; raf=0; }
    } else raf=requestAnimationFrame(loop);
  }
  function kick(){ if(!raf) raf=requestAnimationFrame(loop); }
  cv.addEventListener('pointerdown',function(e){ drag=true; moved=0; lx=e.clientX; ly=e.clientY; vx=vy=0; cv.classList.add('drag'); try{cv.setPointerCapture(e.pointerId);}catch(x){} });
  cv.addEventListener('pointermove',function(e){
    if(!drag) return; var dx=e.clientX-lx, dy=e.clientY-ly; lx=e.clientX; ly=e.clientY; moved+=Math.abs(dx)+Math.abs(dy);
    spin(dx*0.6,dy*0.6); vx=dx*0.6; vy=dy*0.6; apply();
  });
  function up(){ if(!drag) return; drag=false; cv.classList.remove('drag'); kick(); }
  cv.addEventListener('pointerup',function(){ var wasTap=moved<6; up(); if(wasTap) speak(); });
  cv.addEventListener('pointercancel',up);
  cv.addEventListener('dblclick',function(){ M=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; vx=vy=0; apply(); });
  /* reflet holographique qui suit le doigt / la souris */
  cv.addEventListener('pointermove',function(e){ var r=cv.getBoundingClientRect(); cv.style.setProperty('--gx',(((e.clientX-r.left)/Math.max(1,r.width))*100)+'%'); });

  function speak(){
    var name=(document.getElementById('char-name-title')||{}).textContent||'';
    var q=quoteFor(name); var generic=!q;
    if(generic) q="Je m'appelle "+name+".";
    bub.innerHTML=q.replace(/</g,'&lt;')+'<small>'+name.replace(/</g,'&lt;')+(generic?'':' · phrase adaptée')+'</small>';
    bub.classList.remove('show'); void bub.offsetWidth; bub.classList.add('show');
    vx=generic?0:18; vy=0; kick();
  }
  /* sync face arrière + reset à chaque perso */
  function paintBack(){ var bi=cv.style.backgroundImage; back.style.backgroundImage=bi&&bi!=='none'?'linear-gradient(rgba(10,10,10,.55),rgba(10,10,10,.8)),'+bi:''; back.style.backgroundSize='cover'; back.style.backgroundPosition='50% 10%'; }
  new MutationObserver(function(){ paintBack(); if(!cv.style.transform) apply(); }).observe(cv,{attributes:true,attributeFilter:['style']});
  function sync(){
    document.getElementById('mx3-bn').textContent=(document.getElementById('char-name-title')||{}).textContent||'';
    document.getElementById('mx3-br').textContent=(document.getElementById('char-role-tag')||{}).textContent||'';
    M=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; vx=vy=0; apply(); paintBack(); bub.classList.remove('show');
  }
  var nt=document.getElementById('char-name-title');
  if(nt) new MutationObserver(sync).observe(nt,{childList:true,characterData:true,subtree:true});
  sync();
})();

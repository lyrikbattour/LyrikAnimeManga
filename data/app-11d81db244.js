/* v19 — recherche intelligente : fautes de frappe, diminutifs (snk, jjk…), titres alternatifs */
(function(){
'use strict';
function LA(){ try{ return ANIME; }catch(e){ return window.ANIME||[]; } }
function LM(){ try{ return MANGA; }catch(e){ return window.MANGA||[]; } }
var STOP={no:1,the:1,of:1,a:1,an:1,de:1,des:1,du:1,la:1,le:1,les:1,l:1,d:1,to:1,wa:1,ga:1,ni:1,wo:1,e:1,et:1,and:1};
function norm(s){
  return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')
    .replace(/[×✕]/g,' x ').replace(/&/g,' and ').replace(/œ/g,'oe').replace(/æ/g,'ae')
    .replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
}
function acr(words){ return words.map(function(w){return w[0]}).join(''); }
// distance de Damerau-Levenshtein (bornée)
function dl(a,b,max){
  var la=a.length, lb=b.length; if(Math.abs(la-lb)>max) return max+1;
  var prev2=null, prev=new Array(lb+1), cur;
  for(var j=0;j<=lb;j++) prev[j]=j;
  for(var i=1;i<=la;i++){
    cur=new Array(lb+1); cur[0]=i; var rowMin=cur[0];
    for(j=1;j<=lb;j++){
      var c=a[i-1]===b[j-1]?0:1;
      var v=Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+c);
      if(prev2 && i>1 && j>1 && a[i-1]===b[j-2] && a[i-2]===b[j-1]) v=Math.min(v, prev2[j-2]+1);
      cur[j]=v; if(v<rowMin) rowMin=v;
    }
    if(rowMin>max) return max+1;
    prev2=prev; prev=cur;
  }
  return prev[lb];
}
function tol(n){ return n<=4?0:(n<=7?1:2); }
function bigr(s){ var r={},n=0; s=' '+s+' '; for(var i=0;i<s.length-1;i++){ var g=s.substr(i,2); r[g]=(r[g]||0)+1; n++; } r._n=n; return r; }
function dice(a,b){ var A=bigr(a),B=bigr(b),m=0; for(var g in A){ if(g!=='_n'&&B[g]) m+=Math.min(A[g],B[g]); } return 2*m/(A._n+B._n); }

var IDX=null, IDX_N=-1;
function namesOf(it,type){
  var out=[it.title];
  var A=window.MX_ALIAS||{}, M=window.MX_ALIAS_ID||{};
  if(it.al && A[it.al]) out=out.concat(A[it.al]);
  var base=String(it.id).replace(/-manga$|-anime$/,'');
  if(M[it.id]) out=out.concat(M[it.id]); else if(M[base]) out=out.concat(M[base]);
  return out;
}
function build(){
  var all=[]; LA().forEach(function(x){all.push([x,'anime'])}); LM().forEach(function(x){all.push([x,'manga'])});
  var sig=all.length+'|'+(window.MX_ALIAS?1:0);
  if(IDX && IDX_N===sig) return IDX;
  IDX=all.map(function(p){
    var it=p[0], seen={}, names=[], toks={}, acrs={};
    namesOf(it,p[1]).forEach(function(n){
      var z=norm(n); if(!z||seen[z]) return; seen[z]=1;
      var w=z.split(' '); names.push({z:z,c:z.replace(/ /g,''),w:w});
      w.forEach(function(t){ if(t.length>1) toks[t]=1; });
      if(w.length>=2){ acrs[acr(w)]=1; var w2=w.filter(function(t){return !STOP[t]}); if(w2.length>=2) acrs[acr(w2)]=1; }
    });
    var pre={}; names.forEach(function(n){ if(n.w.length===1 && n.c.length<=5) pre[n.c]=1; }); // diminutifs déjà courts (SnK, JJK…)
    return {it:it,type:p[1],names:names,toks:Object.keys(toks),acrs:acrs,short:pre,gen:(it.genres||[]).map(norm)};
  });
  IDX_N=sig; return IDX;
}
function scoreEntry(e,q,qc,qw){
  var best=0, i, n;
  for(i=0;i<e.names.length;i++){
    n=e.names[i];
    if(n.z===q||n.c===qc){ best=Math.max(best, i===0?100:96); continue; }
    if(n.z.indexOf(q)===0) best=Math.max(best, i===0?92:88);
    else if((' '+n.z).indexOf(' '+q)>=0) best=Math.max(best, 82);
    else if(qc.length>=4 && n.c.indexOf(qc)>=0) best=Math.max(best, 74);
  }
  if(best>=88) return best;
  if(qw.length===1 && qc.length>=2 && qc.length<=6){
    if(e.short[qc]) best=Math.max(best,95);
    else if(e.acrs[qc]) best=Math.max(best,86);
  }
  if(best>=80) return best;
  // fautes de frappe : chaque mot tapé doit correspondre (ou commencer) un mot du titre
  if(qc.length>=4){
    var ok=0, tot=0;
    for(var k=0;k<qw.length;k++){
      var w=qw[k]; if(w.length<2) continue; tot++;
      var t=tol(w.length), hit=false;
      for(var m=0;m<e.toks.length && !hit;m++){
        var tk=e.toks[m];
        var last=(k===qw.length-1);
        if(tk===w || (last && w.length>=3 && tk.indexOf(w)===0)) hit=true;
        else if(t && dl(w,tk,t)<=t) hit=true;
        else if(t && w.length>=4 && tk.length>w.length && dl(w,tk.slice(0,w.length),1)<=1) hit=true;
      }
      if(hit) ok++;
    }
    if(tot && ok===tot){ var prim=e.names[0]&&e.names[0].w.length<=qw.length+1?2:0; best=Math.max(best, 64 + prim - (qw.length>1?0:2)); }
    // titre entier tapé avec fautes (espaces oubliés, lettres doublées…)
    for(i=0;i<e.names.length && best<60;i++){
      n=e.names[i]; var L=Math.max(qc.length,n.c.length);
      if(Math.abs(qc.length-n.c.length)<=3 && L>=5){
        var d=dl(qc,n.c,Math.ceil(L/5)); if(d<=Math.ceil(L/5)) best=Math.max(best, 62-d);
      }
      if(best<55 && n.c.length>=5 && dice(qc,n.c)>=0.62) best=Math.max(best,55);
    }
  }
  if(best<40) for(i=0;i<e.gen.length;i++) if(e.gen[i].indexOf(q)===0 && q.length>=3){ best=40; break; }
  return best;
}
/* API publique */
window.mxNorm=norm;
window.mxFind=function(raw,opt){
  opt=opt||{}; var q=norm(raw); if(q.length<(opt.min||2)) return [];
  var qc=q.replace(/ /g,''), qw=q.split(' ');
  var res=[]; build().forEach(function(e){ if(opt.type && e.type!==opt.type) return; var s=scoreEntry(e,q,qc,qw); if(s>=(opt.minScore||50)) res.push({it:e.it,type:e.type,s:s}); });
  res.sort(function(a,b){ return b.s-a.s || String(a.it.title).localeCompare(String(b.it.title)); });
  return res;
};
var cache={q:null,type:null,set:null};
window.mxMatch=function(item,type,raw){
  var q=norm(raw); if(!q) return true;
  if(cache.q!==q || cache.type!==type || cache.n!==LA().length+LM().length){
    var s={}; window.mxFind(raw,{type:type,min:1,minScore:q.length<=2?80:40}).forEach(function(r){ s[r.it.id]=r.s; });
    cache={q:q,type:type,set:s,n:LA().length+LM().length};
  }
  return !!cache.set[item.id];
};
window.mxRank=function(type,raw){ var q=norm(raw); if(!q) return null; window.mxMatch({id:''},type,raw); return cache.set; };
// tolérance aux fautes pour un nom quelconque (personnages, musiques)
window.mxFuzzyName=function(name,raw){
  var q=norm(raw), z=norm(name); if(!q) return false; if(z.indexOf(q)>=0) return true;
  var qw=q.split(' '), toks=z.split(' ');
  if(q.replace(/ /g,'').length<4) return false;
  return qw.every(function(w){ if(w.length<2) return true; var t=tol(w.length); return toks.some(function(tk){ return tk===w || (w.length>=3&&tk.indexOf(w)===0) || (t&&dl(w,tk,t)<=t) || (t&&w.length>=4&&tk.length>w.length&&dl(w,tk.slice(0,w.length),1)<=1); }); });
};
})();

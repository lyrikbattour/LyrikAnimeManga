/* ANIMEDEX — bouton clair/sombre des pages hors application. Source : shell.js */
(function(){var r=document.documentElement,b=document.getElementById('sh-th');function meta(){var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=r.getAttribute('data-theme')==='dark'?'#0f0f10':'#ffffff'}
meta();if(b)b.onclick=function(){var d=r.getAttribute('data-theme')==='dark'?'light':'dark';r.setAttribute('data-theme',d);try{localStorage.setItem('mx-theme',d)}catch(e){}meta()};})();

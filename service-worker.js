// Service worker ANIMEDEX — mise en cache de l'app shell pour un accès hors-ligne.
// Comme tout le contenu (images, données) est intégré directement dans index.html,
// mettre index.html en cache suffit à rendre tout le catalogue consultable hors-ligne.

const CACHE_NAME = 'animedex-cache-v4';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192-v2.png',
  '/icon-512-v2.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n)))
    )
  );
  self.clients.claim();
});

// Stratégie :
//  - /data/ et /img/ : fichiers à nom unique, donc cache d'abord (ouverture bien plus rapide aux visites suivantes) ;
//  - /videos/ : jamais mises en cache ici (trop lourdes, le navigateur s'en charge) ;
//  - le reste : réseau d'abord, cache en secours hors-ligne.
self.addEventListener('fetch', (event) => {
  const req = event.request, url = new URL(req.url);
  if (url.origin !== self.location.origin || req.method !== 'GET') return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/videos/')) return;
  const save = (r) => { if (r.ok && r.status === 200) { const c = r.clone(); event.waitUntil(caches.open(CACHE_NAME).then((k) => k.put(req, c)).catch(() => {})); } return r; };
  if (/^\/(data|img)\//.test(url.pathname)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(save)));
    return;
  }
  event.respondWith(fetch(req).then(save).catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('/') : Response.error()))));
});

// Notifications : le serveur envoie un « réveil » sans contenu, le service worker va chercher les messages en attente
// (nouvel épisode d'une série suivie, invitation de jeu, défi du jour…) via /api/push?a=inbox.
const ICON = '/icon-192-v2.png';
const DAILY = { t: '🎯 Le défi du jour est dispo !', b: '5 nouvelles questions t\u2019attendent sur ANIMEDEX. Garde ta série 🔥', u: '/?daily=1', g: 'daily' };
function show(it) {
  return self.registration.showNotification(it.t, { body: it.b, icon: ICON, badge: ICON, tag: 'mx-' + (it.g || it.ts || 'n'), data: { url: it.u || '/' } });
}
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let j = null;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) {
        const r = await fetch('/api/push?a=inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        if (r.ok) j = await r.json();
      }
    } catch (_) {}
    if (j && j.items && j.items.length) { for (const it of j.items.slice(-3)) await show(it); return; }
    if (j && j.last) return show(j.last);
    if (!j || j.legacy) return show(DAILY);
    return show({ t: 'ANIMEDEX', b: 'Du nouveau t\u2019attend sur ANIMEDEX.', u: '/', g: 'misc' });
  })());
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if (c.url.startsWith(self.location.origin) && 'focus' in c) { c.navigate(target); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});

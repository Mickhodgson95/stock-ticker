const CACHE='stock-ticker-v56';const FILES=['./','./index.html','./online.html','./offline-invitation.html','./multiplayer.js?v=56','./games-popup.js','./firebase.js','./account.js','./saved-games.js','./trade-layout.css','./trade-input.js','./desktop-game.css','./room-chat.js','./manifest.webmanifest','./icon.svg','./turn-icon.svg?v=56'];self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  const invitation = request.mode === 'navigate'
    && url.pathname === new URL('online.html', self.registration.scope).pathname
    && url.searchParams.get('multi') === 'join';

  event.respondWith(fetch(request, invitation ? {cache: 'no-store'} : undefined).then(response => {
    if (response.status === 404 && request.mode === 'navigate' && url.pathname.startsWith('/Stock-ticker/')) {
      url.pathname = url.pathname.replace(/^\/Stock-ticker\//, '/stock-ticker/');
      return Response.redirect(url.href);
    }
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(async () => {
    if (invitation) return (await caches.match('./offline-invitation.html')) || Response.error();
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
    return Response.error();
  }));
});

/* Hält nur die App-Hülle bereit, damit Unyo offline startet. Daten und /api gehen nie durch diesen Speicher. */
const NAME = '__NAME__', FILES = __DATEIEN__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('ordo-') && k !== NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), scope = new URL(self.registration.scope); if (e.request.method !== 'GET' || u.origin !== scope.origin || !u.pathname.startsWith(scope.pathname)) return;
  const rel = u.pathname.slice(scope.pathname.length); if (rel.startsWith('api/')) return;
  /* Seite: frisch vom Netz, sonst die gespeicherte. Dateien mit Prüfsumme im Namen ändern sich nie. */
  if (rel === '' || rel === 'index.html') e.respondWith(fetch(e.request).catch(() => caches.match('./').then((r) => r ?? Response.error())));
  else if (FILES.includes('./' + rel)) e.respondWith(caches.match('./' + rel).then((r) => r ?? fetch(e.request)));
});

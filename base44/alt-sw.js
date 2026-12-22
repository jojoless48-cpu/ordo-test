/* Früher lag die Web-App auf der Startseite. Ihr alter Helfer räumt sich hier selbst weg, damit jeder die neue Website sieht. Der Tresor bleibt unberührt. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('ordo-')) await caches.delete(k); await self.registration.unregister(); for (const c of await self.clients.matchAll({ type: 'window' })) if (new URL(c.url).pathname === '/') c.navigate(c.url).catch(() => {}); })()));

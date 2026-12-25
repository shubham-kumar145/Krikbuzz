// Service worker: keeps the website files for offline use, and shows wicket alerts.
// Scores are saved by the page itself, so an old score is never shown as a live one.
const CACHE = 'krikbuzz-v1';
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const page = await fetch('/', { cache: 'no-store' });
    await c.put('/', page.clone());
    const files = [...(await page.text()).matchAll(/(?:src|href)="(\/assets\/[^"]+|\/icon[^"]*|\/manifest[^"]*)"/g)].map((m) => m[1]);
    await Promise.allSettled(files.map((f) => c.add(f)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api') || u.pathname === '/ws') return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put('/', copy))); } return r; }).catch(() => caches.match('/')));
  } else if (u.pathname.startsWith('/assets/')) {               // these file names change with every new version, so a saved copy is always right
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); } return r; })));
  } else e.respondWith(fetch(e.request).catch(() => caches.match(e.request).then((r) => r || Response.error())));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* show the default text */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Krikbuzz Live', { body: d.body || 'Something happened in the match.', tag: d.tag, renotify: !!d.tag, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: d.url || '/' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', location.origin).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => { const open = l.find((c) => c.url === url); return open ? open.focus() : clients.openWindow(url); }));
});

// Prima la rete (così gli aggiornamenti arrivano), la copia salvata quando sei offline.
const CACHE = 'budget-v1';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'store.js', 'logic.js', 'firebase-config.js', 'manifest.webmanifest', 'euro-192.png', 'euro-512.png', 'euro-mask-192.png', 'euro-mask-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const own = url.origin === location.origin;
  if (e.request.method !== 'GET' || !(own || url.href.startsWith('https://www.gstatic.com/firebasejs/'))) return;
  // no-cache: chiede sempre al server se il file è cambiato, così gli aggiornamenti arrivano subito.
  e.respondWith(fetch(e.request, own ? { cache: 'no-cache' } : undefined).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});

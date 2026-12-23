const CACHE = 'money-journal-v28';
const ASSETS = ['./', './index.html', './styles.css?v=28', './app.js?v=28', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS).then(() => self.skipWaiting()))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => e.respondWith(e.request.mode === 'navigate' ? fetch(e.request).catch(() => caches.match('./')) : caches.match(e.request).then(r => r || fetch(e.request))));

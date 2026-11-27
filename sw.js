const CACHE = 'apctt-changsha-v6';
const SCOPE = new URL(self.registration.scope);
const HOME = new URL('./index.html', SCOPE).href;
const ASSETS = [
  './index.html',
  './style.css?v=6',
  './app.js?v=4',
  './manifest.webmanifest',
  './apctt-logo.png',
  './acca21-logo.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
].map(path => new URL(path, SCOPE).href);

async function saveGuide() {
  const cache = await caches.open(CACHE);
  const saved = await Promise.all(ASSETS.map(url => cache.match(url)));
  if (saved.some(response => !response)) {
    await cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })));
  }
}

self.addEventListener('install', event => {
  event.waitUntil(saveGuide().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const versions = (await caches.keys()).filter(key => /^apctt-changsha-v\d+$/.test(key) && key !== CACHE);
    await Promise.all(versions.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const reply = event.ports[0];
  if (event.data !== 'save-guide' || !reply) return;
  event.waitUntil(saveGuide().then(
    () => reply.postMessage(true),
    () => reply.postMessage(false),
  ));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const guidePage = request.mode === 'navigate' && url.origin === SCOPE.origin
    && (url.pathname === SCOPE.pathname || url.pathname === new URL(HOME).pathname);
  const cacheKey = guidePage ? HOME : url.href;
  if (!ASSETS.includes(cacheKey)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(cacheKey)) || fetch(request);
  })());
});

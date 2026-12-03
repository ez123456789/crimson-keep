// Bump RELEASE whenever a published asset changes.
const RELEASE = 'storybook-atlas-v1';
const base = new URL('./', self.registration.scope);
const prefix = 'crimson-keep:' + base.pathname + ':';
const cacheName = prefix + RELEASE;
const files = [
  'index.html','keep.css','game.js','map-art.js','battlefields.js','scenery.js','miniatures.js','roster.js',
  'vendor/three.min.js','art/troops.png','manifest.webmanifest',
  'icon-180.png','icon-192.png','icon-512.png'
];
const assets = new Set(files.map(file => new URL(file,base).href));
const entry = new URL('index.html',base).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url,{cache:'reload'})))
  ));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search=''; url.hash='';
  const isStart = event.request.mode==='navigate' && (url.href===base.href || url.href===entry);
  const target = isStart ? entry : url.href;
  if (!assets.has(target)) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(target)) || fetch(event.request)));
});

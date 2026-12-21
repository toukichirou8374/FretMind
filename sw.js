// 離線快取：先回應快取，再背景更新
const CACHE = 'fretmind-v1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'js/app.js', 'js/audio.js', 'js/backing.js', 'js/instrument.js', 'js/notation.js', 'js/phrases.js', 'js/scoring.js', 'js/store.js', 'js/theory.js', 'js/ui.js',
  'js/modes/common.js', 'js/modes/phrase.js', 'js/modes/chord.js', 'js/modes/interval.js', 'js/modes/degree.js', 'js/modes/fretnotes.js',
  'js/modes/reading.js', 'js/modes/chordlive.js', 'js/modes/chordtrans.js', 'js/modes/improv.js', 'js/modes/callresp.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});

// 離線快取：先回應快取，再背景更新
const CACHE = 'fretmind-v25';
const SAMPLES = 'fretmind-samples-v1'; // 音效檔、AI 模型另外存，更新程式時不用重新下載
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'js/app.js', 'js/audio.js', 'js/backing.js', 'js/instrument.js', 'js/notation.js', 'js/phrases.js', 'js/scoring.js', 'js/store.js', 'js/theory.js', 'js/ui.js',
  'js/modes/common.js', 'js/modes/phrase.js', 'js/modes/chord.js', 'js/modes/interval.js', 'js/modes/degree.js', 'js/modes/fretnotes.js',
  'js/modes/reading.js', 'js/modes/chordlive.js', 'js/modes/chordtrans.js', 'js/modes/improv.js', 'js/modes/callresp.js', 'js/micinput.js', 'js/amp.js', 'js/improve.js', 'js/modes/aijam.js', 'js/modes/songs.js', 'js/songs.js', 'js/licks.js', 'js/modes/licks.js', 'js/modes/voicelead.js', 'js/modes/transcribe.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SAMPLES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.match(/\/(samples|vendor|models)\//)) {
    e.respondWith(caches.open(SAMPLES).then(async (cache) => {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: 'no-cache' }).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});

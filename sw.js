// Keeps a copy of the app on the phone so it opens without internet.
// Change VERSION whenever any app file changes.
const VERSION = 'gym-13';
const PICS = 'cable-row calf-raise chest-press curl-cable curl-db curl-preacher db-bench dead-bug face-pull fly-db fly-machine hack-squat hip-abduction incline-db incline-machine knee-raise lat-pulldown lateral-raise leg-curl leg-press overhead-cable overhead-db plank pushdown reverse-crunch rowing side-leg-raise smith-squat supported-row'.split(' ');
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'plan.js', 'progress.js', 'progress-view.js', 'daily.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'fonts/inter.woff2', 'fonts/poppins.woff2', ...PICS.flatMap(p => [`pics/${p}.webp`, `pics/${p}-s.webp`])];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gym-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, {ignoreSearch: true})).then(r => r || fetch(e.request)));
});

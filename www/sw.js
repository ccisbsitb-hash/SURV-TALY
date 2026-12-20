// Lets the website be installed on a phone and open even with no signal.
// Your data is never cached here: only the app's own files and its libraries.
const V = 'survey-tally-v20';
const CORE = ['./', 'index.html', 'style.css', 'scanlib.js', 'app.js', 'i18n.js', 'scan.js', 'share.js', 'extras.js', 'tools.js', 'queue.js', 'settings.js', 'features.js', 'ux.js', 'more.js', 'plus.js', 'pro.js', 'config.js', 'logo.png', 'manifest.webmanifest'];
const CDN = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js', 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js', 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];
const LIBS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all([...CORE, ...CDN].map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {                              // our own files: newest when online, saved copy when not
    e.respondWith(fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)) } return res })
      .catch(() => caches.match(r, {ignoreSearch:true}).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
  } else if (LIBS.includes(u.hostname)) {                          // libraries: saved copy first
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)) } return res })));
  }                                                                // everything else (your database) goes straight to the network
});

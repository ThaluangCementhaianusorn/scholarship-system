// TL Scholarship — Service Worker (ติดตั้งเป็นแอป + เปิดหน้าได้แม้สัญญาณอ่อน)
// ใช้ network-first เสมอ (ได้เวอร์ชันล่าสุดทุกครั้งที่ออนไลน์) และไม่ยุ่งกับคำขอข้ามโดเมน (GitHub API / Apps Script)
const CACHE = 'tls-v1';
const SHELL = ['./', 'index.html', 'assets/css/app.css', 'assets/js/app.js', 'assets/img/logo-128.png', 'assets/img/icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});

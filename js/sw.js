/* Service worker Laundry Khan
   - Berkas statis: cache-first
   - Font Google: stale-while-revalidate
   - API GAS (data transaksi, cek status, dsb): SELALU jaringan, tidak pernah di-cache
   - Katalog/harga: disimpan di localStorage oleh app.js (stale-while-revalidate di sisi aplikasi)
   Naikkan SW_VERSION setiap mengubah berkas statis, atau gunakan "Rilis Versi Baru" di dashboard. */
var SW_VERSION = 'v1';
var STATIC = 'lk-static-' + SW_VERSION;
var FONTS = 'lk-fonts-v1';
var SHELL = ['./', 'index.html', 'staff.html', 'offline.html', 'manifest.webmanifest',
  'css/style.css', 'css/staff.css', 'js/config.js', 'js/icons.js', 'js/app.js', 'js/staff.js',
  'assets/logo.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png', 'assets/favicon-32.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(STATIC).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () { }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== STATIC && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  // API Google Apps Script & Google Identity: jangan disentuh
  if (url.hostname.indexOf('script.google.com') > -1 || url.hostname.indexOf('googleusercontent.com') > -1 || url.hostname === 'accounts.google.com') return;

  // Font: stale-while-revalidate
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(req).then(function (hit) {
        var net = fetch(req).then(function (r) { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(function () { return hit; });
        return hit || net;
      });
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  // Navigasi halaman: jaringan dulu supaya konten segar, cadangan cache lalu offline.html
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (r) {
      var copy = r.clone(); caches.open(STATIC).then(function (c) { c.put(req, copy); }); return r;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('index.html') || caches.match('offline.html'); })
        .then(function (hit) { return hit || caches.match('offline.html'); });
    }));
    return;
  }
  // Berkas statis: cache-first
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (r) {
      if (r && r.ok) { var copy = r.clone(); caches.open(STATIC).then(function (c) { c.put(req, copy); }); }
      return r;
    });
  }));
});

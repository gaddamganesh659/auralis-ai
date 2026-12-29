/* Auralis AI service worker - cache auralis-ai-v14
   Network-first with an offline app-shell fallback.
   Live API calls (Gemini, Sarvam, Wikipedia) always go straight to the network. */
var CACHE = 'auralis-ai-v14';
var SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];
var BYPASS = ['googleapis.com', 'sarvam.ai', 'wikipedia.org'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () { });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  for (var i = 0; i < BYPASS.length; i++) {
    if (url.hostname === BYPASS[i] || url.hostname.slice(-(BYPASS[i].length + 1)) === '.' + BYPASS[i]) {
      return; /* live data: let the network handle it */
    }
  }

  e.respondWith(
    fetch(req).then(function (res) {
      if (res && (res.ok || res.type === 'opaque')) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () { });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') {
          return caches.match('./index.html').then(function (shell) {
            return shell || new Response('<!doctype html><meta charset="utf-8"><title>Offline</title><body style="font-family:sans-serif;background:#050814;color:#f2f5ff;padding:2rem"><h1>Auralis AI</h1><p>You are offline and the app shell is not cached yet. Open the app once with internet, then it works offline.</p></body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
          });
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    })
  );
});

/* Offline cache for the 网络排障小抄 web/PWA version.
   No bulk precache in install: pages and the 24 MB model are cached on first
   successful use. This keeps activation fast on a slow connection. */
const CACHE = "nethelper-pwa-v4";
const SHELL = [
  "./index.html", "./search.html", "./cases.html", "./glossary.html", "./systems.html",
  "./howto.html", "./triage_start.html", "./style.css", "./android_extra.css",
  "./search_core.js", "./search.js", "./glossary_filter.js",
  "./appdata-cases.js", "./appdata-vocab-1.js", "./appdata-vocab-2.js", "./appdata-idf.js",
  "./appdata-tfidf-docs-1.js", "./appdata-tfidf-docs-2.js", "./appdata-tfidf-docs-3.js", "./appdata-semantic.js",
  "./manifest.webmanifest", "./pwa.js", "./favicon.svg",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.headers.has("range")) return;
  if (new URL(req.url).origin !== self.location.origin) return;

  event.respondWith((async function () {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const response = await fetch(req);
      if (response && response.status === 200) await cache.put(req, response.clone());
      return response;
    } catch (err) {
      const fallback = await cache.match("./index.html");
      if (fallback) return fallback;
      throw err;
    }
  })());
});

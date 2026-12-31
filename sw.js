/* Offline cache for the 网络排障小抄 web/PWA version.
   No bulk precache in install: pages and the 24 MB model are cached on first
   successful use. This keeps activation fast on a slow connection. */
const CACHE = "nethelper-pwa-v6";
const SHELL = [
  "./index.html", "./search.html", "./cases.html", "./glossary.html", "./systems.html",
  "./howto.html", "./triage_start.html", "./style.css", "./android_extra.css",
  "./search_core.js", "./search.js", "./glossary_filter.js", "./local_state.js",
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
    let response;
    try {
      response = await fetch(req);
    } catch (err) {
      // Only a navigation can use an HTML fallback. Returning index.html for a
      // model or wasm request makes ONNX fail with a misleading parse error.
      if (req.mode === "navigate") {
        const fallback = await cache.match("./index.html");
        if (fallback) return fallback;
      }
      console.warn("network fetch failed", req.url, err && err.name, err && err.message);
      throw err;
    }
    if (response && response.status === 200) {
      // Do not delay the response while a large model is being written to
      // Cache Storage. On a slow GitHub Pages line that waits over 30 s and
      // Chrome aborts the fetch. The original response streams immediately;
      // the clone is cached in the background.
      const copy = response.clone();
      event.waitUntil(cache.put(req, copy).catch(function (err) {
        console.warn("cache put failed", req.url, err && err.name, err && err.message);
      }));
    }
    return response;
  })());
});

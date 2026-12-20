// Offline shell. Pages: network first, the last copy if offline. Built assets (/_next/static, hashed): cache first.
// API calls and photo uploads are never cached: the IndexedDB queue handles offline photos.
const PAGES = "pages-v1";
const ASSETS = "assets-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== ASSETS).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.open(ASSETS).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).then((res) => {
      if (res.ok && !res.redirected) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(req, copy)); }
      return res;
    }).catch(async () => (await caches.match(req)) || (await caches.match("/")) ||
      new Response("<h1>Hors ligne</h1><p>Ouvre l'inventaire une fois avec du réseau pour l'avoir hors ligne.</p>", { headers: { "Content-Type": "text/html; charset=utf-8" } })));
  }
});

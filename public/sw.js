// NavIn service worker: lets the app open and route with no signal inside the building.
// - /data/*.json : network first (so map updates arrive), cached copy as fallback
// - everything else same-origin GET: cache first, fill the cache as pages/chunks are used
const CACHE = "navin-v2";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/capture", "/manifest.webmanifest", "/data/world.json", "/data/rooms.json", "/data/graph.json"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  const store = (res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; };
  if (url.pathname.startsWith("/data/")) { e.respondWith(fetch(req).then(store).catch(() => caches.match(req))); return; }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(store).catch(() => caches.match("/"))));
});

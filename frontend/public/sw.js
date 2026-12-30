const cache = "vromon-offline-v2";
self.addEventListener("activate", e=>e.waitUntil(caches.delete("vromon-offline-v1")));
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cache).then((c) => c.add("/offline.html"))),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.mode === "navigate" &&
    new URL(e.request.url).origin === location.origin
  )
    e.respondWith(fetch(e.request).catch(async () => (await caches.open(cache)).match("/offline.html")));
});

// Keep exam data, signed URLs and authentication responses out of Cache Storage.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === "GET" && url.origin === self.location.origin &&
      ["/icon-192.png", "/icon-512.png"].includes(url.pathname)) {
    event.respondWith(caches.open("folio-icons-v1").then(async cache => {
      const saved = await cache.match(event.request);
      if (saved) return saved;
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    }));
  }
});

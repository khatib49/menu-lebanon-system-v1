/*
 * Tawla offline support. Guest menu pages, the app's scripts and styles, photos and the menu data are
 * kept in the cache, so the menu still opens during a power cut or with a weak signal. Fresh data is
 * always tried first; the cache is the fallback. Owner pages and anything that changes data are never cached.
 */
const CACHE = "tawla-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function cacheable(url) {
  if (url.origin !== self.location.origin) {
    return false;
  }
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/photos/") || url.pathname.startsWith("/api/media/")) {
    return "static";
  }
  // The business, its menu and events (public data), and the guest pages themselves.
  if (/^\/api\/restaurants\/[\w-]+(\/events)?$/.test(url.pathname) || url.pathname.startsWith("/r/")) {
    return "fresh";
  }
  return false;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") {
    return;
  }
  const url = new URL(request.url);
  const kind = cacheable(url);
  if (!kind) {
    return;
  }
  if (kind === "static") {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: url.pathname.startsWith("/r/") }).then((hit) => hit ?? Response.error())),
  );
});

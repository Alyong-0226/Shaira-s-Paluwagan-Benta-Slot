/*
 * Shaira's Paluwagan and Benta Slot service worker.
 * - Caches only static build assets, icons and the offline page.
 * - NEVER caches HTML of Admin pages, API / auth responses or financial data.
 * - Page navigations go to the network; when offline, the offline page is shown.
 */
const VERSION = "mbh-v3";
const STATIC_CACHE = `${VERSION}-static`;
const PRECACHE = ["/offline", "/pwa/icon-192.png", "/pwa/icon-512.png", "/brand-mark.png", "/brand-logo.png", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // never touch writes
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API / auth: always network, never cached
  if (url.pathname.startsWith("/api/")) return;

  // Page navigations: network only, offline fallback
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline")));
    return;
  }

  // Immutable build assets and icons: cache first
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/pwa/") || url.pathname.startsWith("/brand-") || url.pathname.startsWith("/_next/static/media/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});

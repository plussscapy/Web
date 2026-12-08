// Minimal service worker enabling PWA installability ("Add to Home Screen")
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Pass-through network behavior to avoid stale news/market data
});

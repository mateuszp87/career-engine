// GradRise service worker: makes the site installable and keeps the last pages you opened readable offline.
// Pages and data always come fresh from the network first; the cache is only a fallback.
const CACHE = "gradrise-v3";
const SHELL = ["/feed", "/tracker", "/calendar", "/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Only our own pages and static files; never API calls, sign-in, or other sites
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.search.includes("code=")) return;
  const isPage = req.mode === "navigate";
  // Only files whose name changes when their content does are safe to serve from the cache first
  const isHashed = url.pathname.startsWith("/_next/static/");
  const isAsset = /\.(png|svg|woff2?)$/.test(url.pathname);
  if (!isPage && !isHashed && !isAsset) return;
  // Keep a copy only of good responses. A saved 404 or error page would stay broken until the cache is cleared.
  const keep = (res) => { if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; };
  if (isHashed) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(keep)));
    return;
  }
  // Pages, icons and logos: the network first, the saved copy only when offline
  e.respondWith(fetch(req).then(keep).catch(() => caches.match(req).then((hit) => hit || (isPage ? caches.match("/tracker") : Response.error()))));
});

// Reminders from the app (closing soon, interview tomorrow) show as notifications
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "GradRise", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "GradRise", { body: d.body || "", icon: "/icon-192.png", badge: "/icon-192.png", data: { url: d.url || "/tracker" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data && e.notification.data.url ? e.notification.data.url : "/tracker"));
});

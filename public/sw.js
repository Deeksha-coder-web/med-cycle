/* MedCycle service worker: makes the app installable and usable offline.
 *
 * - Pages: network first, so you always get the latest when online; the last copy when offline.
 * - Built files (/_next/static, hashed names): cache first, they never change.
 * - Icons, fonts, data files: served from cache, refreshed in the background.
 * - /api/*: never cached (AI readings, messages and staff data must be live and stay private).
 *
 * Your medicines, doses and records live on the device (localStorage / IndexedDB), so they work offline anyway.
 */
const VERSION = "v1";
const PAGES = `medcycle-pages-${VERSION}`;
const STATIC = `medcycle-static-${VERSION}`;
const ASSETS = `medcycle-assets-${VERSION}`;
const KEEP = [PAGES, STATIC, ASSETS];

// Main screens, ready offline even before they're first opened.
const SHELL = [
  "/",
  "/medicines",
  "/prescriptions",
  "/hospitals",
  "/disposal",
  "/lab",
  "/records",
  "/profile",
  "/settings",
  "/more",
  "/offline",
];
const FILES = ["/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon.svg", "/apple-touch-icon.png"];

async function precache() {
  const pages = await caches.open(PAGES);
  const statics = await caches.open(STATIC);
  const chunks = new Set();
  await Promise.all(
    SHELL.map(async (url) => {
      try {
        const res = await fetch(url, { cache: "no-store", credentials: "same-origin" });
        if (!res.ok) return;
        const html = await res.clone().text();
        for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) chunks.add(m[0]);
        await pages.put(url, res);
      } catch {
        /* offline during install: cached on first visit instead */
      }
    }),
  );
  await Promise.all(
    [...chunks].map((u) =>
      statics.match(u).then(
        (hit) =>
          hit ||
          fetch(u)
            .then((r) => r.ok && statics.put(u, r))
            .catch(() => {}),
      ),
    ),
  );
  const assets = await caches.open(ASSETS);
  await Promise.all(
    FILES.map((u) =>
      fetch(u)
        .then((r) => r.ok && assets.put(u, r))
        .catch(() => {}),
    ),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("medcycle-") && !KEEP.includes(key)) await caches.delete(key);
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

// The app asks a waiting update to take over when the user taps "Update".
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // maps, fonts CDN etc.: browser default
  if (url.pathname.startsWith("/api/")) return;
  // In-app navigation data (React Server Components): live only; if it fails, Next.js falls back to a full page load.
  if (req.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (req.mode === "navigate") {
    event.respondWith(page(event));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(req, STATIC));
    return;
  }
  if (url.pathname.startsWith("/_next/")) return; // dev/HMR and image optimiser
  event.respondWith(staleWhileRevalidate(event, ASSETS));
});

async function page(event) {
  const cache = await caches.open(PAGES);
  try {
    const res = (await event.preloadResponse) || (await fetch(event.request));
    if (res.ok && res.type === "basic") {
      const url = new URL(event.request.url);
      cache.put(url.pathname, res.clone()); // one copy per screen, whatever the query
    }
    return res;
  } catch {
    const url = new URL(event.request.url);
    return (
      (await cache.match(url.pathname)) ||
      (await cache.match(event.request, { ignoreSearch: true })) ||
      (await cache.match("/offline")) ||
      new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain" } })
    );
  }
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(event, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(event.request);
  const update = fetch(event.request)
    .then((res) => {
      if (res.ok && res.type === "basic") cache.put(event.request, res.clone());
      return res;
    })
    .catch(() => undefined);
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  return (await update) || new Response("", { status: 504 });
}

// Tapping a dose reminder opens MedCycle (or brings it to the front).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        if ("navigate" in open) await open.navigate(target);
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});

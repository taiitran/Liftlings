/* Liftlings Offline Service Worker
 * Static assets only. Workout saves remain strictly private in localStorage.
 * Updates NEVER call skipWaiting() automatically — they wait for an explicit
 * { type: 'SKIP_WAITING' } message sent only when the user clicks "Update ready"
 * outside of an active workout or battle.
 */

const CACHE_PREFIX = 'liftlings-static-';
const CACHE_VERSION = '__LIFTLINGS_CACHE_VERSION__';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const PRECACHE_URLS = __LIFTLINGS_PRECACHE_URLS__;
const INDEX_URL = new URL('./index.html', self.registration.scope).href;
const PRECACHED_ASSETS = new Set(PRECACHE_URLS.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      const unique = Array.from(new Set(PRECACHE_URLS));
      await Promise.all(
        unique.map(async relUrl => {
          const req = new Request(new URL(relUrl, self.registration.scope).href, { cache: 'reload' });
          const res = await fetch(req);
          if (!res.ok) {
            throw new Error('Failed to precache ' + relUrl + ' (' + res.status + ')');
          }
          await cache.put(new URL(relUrl, self.registration.scope).href, res);
        })
      );
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never cache cross-origin requests or Supabase REST / Auth / Realtime / Functions endpoints
  if (url.origin !== self.location.origin) return;
  if (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.in')) return;
  if (/^\/(api|rest|auth|realtime|functions|storage)\//i.test(url.pathname)) return;
  if (url.searchParams.has('save')) return;

  // Never serve or cache sw.js itself through runtime cache
  if (url.pathname.endsWith('/sw.js')) return;

  // Navigation requests: serve cached index.html for instant offline HTML launches,
  // but never hijack direct navigations to static files (.png, .webmanifest, .js, etc.).
  const isAssetNavigation = /\.[a-z0-9]{2,12}$/i.test(url.pathname) && !/\.html?$/i.test(url.pathname);
  if (req.mode === 'navigate' && !isAssetNavigation) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async cache => {
        const cached = await cache.match(INDEX_URL, { ignoreSearch: true });
        if (cached) return cached;
        try {
          const net = await fetch(req);
          if (net && net.ok && net.type === 'basic') {
            cache.put(INDEX_URL, net.clone());
          }
          return net;
        } catch {
          return (await caches.match(INDEX_URL, { ignoreSearch: true })) || Response.error();
        }
      })
    );
    return;
  }

  // Same-origin static assets: cache-first from active version cache
  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      // Precached build files are the same for every request. A module or font request
      // can send different Origin headers from the request used to precache the file.
      const hit = await cache.match(req, { ignoreVary: PRECACHED_ASSETS.has(url.href) }) || await caches.match(req);
      if (hit) return hit;
      try {
        const net = await fetch(req);
        if (net && net.ok && net.type === 'basic') {
          cache.put(req, net.clone());
        }
        return net;
      } catch {
        return Response.error();
      }
    })
  );
});

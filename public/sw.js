/* Credi Service Worker - Offline-first app shell and local product image caching */
const SHELL_CACHE = 'credi-shell-v1';
const ASSETS_CACHE = 'credi-assets-v1';
const PRODUCTS_CACHE = 'credi-products-v1';
const KNOWN_CACHES = new Set([SHELL_CACHE, ASSETS_CACHE, PRODUCTS_CACHE]);

const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/assets/icons/credi-icon-192.png',
  '/assets/icons/credi-icon-512.png',
  '/assets/products/default-product.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !KNOWN_CACHES.has(key)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never cache API calls or authentication endpoints.
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Product photos & app icons: cache-first with default product image fallback offline.
  if (url.pathname.startsWith('/assets/products/') || url.pathname.startsWith('/assets/icons/')) {
    event.respondWith(handleCacheFirstAsset(request, url.pathname));
    return;
  }

  // SPA navigation requests: network-first, falling back to cached /index.html offline.
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  // Static JS/CSS/manifest bundles: stale-while-revalidate.
  event.respondWith(handleStaleWhileRevalidate(request));
});

async function handleCacheFirstAsset(request, pathname) {
  const targetCache = pathname.startsWith('/assets/products/') ? PRODUCTS_CACHE : ASSETS_CACHE;
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(targetCache);
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    if (pathname.startsWith('/assets/products/')) {
      const fallback = await caches.match('/assets/products/default-product.jpg');
      if (fallback) {
        return fallback;
      }
    }
    return new Response('', { status: 503, statusText: 'Offline asset unavailable' });
  }
}

async function handleNavigationRequest(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(SHELL_CACHE);
      await cache.put('/index.html', response.clone());
    }
    return response;
  } catch {
    const cachedShell =
      (await caches.match(request)) ||
      (await caches.match('/index.html')) ||
      (await caches.match('/'));
    return (
      cachedShell ||
      new Response('Sin conexion. Recarga cuando recuperes red.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    );
  }
}

async function handleStaleWhileRevalidate(request) {
  const cache = await caches.open(ASSETS_CACHE);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }

  const networkResponse = await networkPromise;
  return (
    networkResponse ||
    new Response('', { status: 503, statusText: 'Offline bundle unavailable' })
  );
}

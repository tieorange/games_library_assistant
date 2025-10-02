/* Image caching Service Worker - cache-first with stale-while-revalidate */
const CACHE_NAME = 'img-cache-v1';
const CACHE_NAMESPACE_PREFIX = 'img-cache-';
const MAX_ENTRIES = 800;

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Delete old image caches
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((n) => n.startsWith(CACHE_NAMESPACE_PREFIX) && n !== CACHE_NAME)
        .map((n) => caches.delete(n))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only handle GET image requests
  if (req.method !== 'GET') return;
  if (!isImageRequest(req)) return;

  event.respondWith(handleImageRequest(req, event));
});

function isImageRequest(request) {
  // Fast path via Request.destination
  if (request.destination === 'image') return true;

  // Check Accept header for images
  const accept = request.headers.get('accept') || '';
  if (accept.includes('image/')) return true;

  // Check URL extension
  try {
    const url = new URL(request.url);
    const pathname = url.pathname.toLowerCase();
    return /\.(png|jpe?g|gif|webp|bmp|ico|svg|avif)(\?.*)?$/.test(pathname);
  } catch {
    return false;
  }
}

async function handleImageRequest(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  if (cached) {
    // Update in background (stale-while-revalidate)
    event.waitUntil(updateCache(cache, request).catch(() => {}));
    return cached;
  }

  // Cache-first miss: fetch from network
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (isCacheableResponse(response)) {
      // Clone before storing/returning
      const clone = response.clone();
      await safePut(cache, request, clone);
      event.waitUntil(enforceMaxEntries(cache).catch(() => {}));
    }
    return response;
  } catch (e) {
    // Network failed and no cache - let it error as-is
    throw e;
  }
}

function isCacheableResponse(response) {
  // Cache OK (2xx) and opaque (status 0) for cross-origin images
  return response && (response.ok || response.type === 'opaque');
}

async function updateCache(cache, request) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (isCacheableResponse(response)) {
      await safePut(cache, request, response.clone());
      await enforceMaxEntries(cache);
    }
  } catch {
    // Ignored - background update best-effort
  }
}

async function safePut(cache, request, response) {
  try {
    await cache.put(request, response);
  } catch {
    // Some opaque responses may fail in rare scenarios; ignore
  }
}

async function enforceMaxEntries(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_ENTRIES) return;
    const toDelete = keys.length - MAX_ENTRIES;
    // Delete oldest entries first (Cache keys are in insertion order)
    for (let i = 0; i < toDelete; i++) {
      await cache.delete(keys[i]);
    }
  } catch {
    // Best-effort
  }
}

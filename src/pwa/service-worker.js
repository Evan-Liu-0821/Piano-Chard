/* The build inserts the version and hashes of the complete app shell. */
const BUILD_ID = __BUILD_ID__;
const FILES = __PRECACHE_FILES__;
const SCOPE = self.registration.scope;
const PREFIX = 'piano-chord-trainer:' + SCOPE + ':';
const CACHE_NAME = PREFIX + BUILD_ID;
const SHELL = new URL('index.html', SCOPE).href;
const RESOURCES = new Map(Object.entries(FILES).map(([path, hash]) => [new URL(path, SCOPE).href, hash]));
let preparation;

async function cacheComplete() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const entries = await Promise.all([...RESOURCES.keys()].map(url => cache.match(url)));
    return entries.every(Boolean);
  } catch {
    return false;
  }
}

async function verifiedResponse(url, expectedHash) {
  const response = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
  if (!response.ok || response.type === 'opaque' || response.url !== url) {
    throw new Error('Unable to cache ' + url);
  }
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== expectedHash) throw new Error('Build changed while downloading ' + url);
  return [url, response];
}

function prepareCache() {
  if (!preparation) {
    preparation = (async () => {
      if (await cacheComplete()) return;
      // Fetch and verify the entire build before writing any new cache entries.
      const entries = await Promise.all([...RESOURCES].map(([url, hash]) => verifiedResponse(url, hash)));
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(entries.map(([url, response]) => cache.put(url, response)));
      if (!(await cacheComplete())) throw new Error('Incomplete cache');
    })().finally(() => { preparation = undefined; });
  }
  return preparation;
}

self.addEventListener('install', event => {
  // A new version waits until the old version is no longer in use.
  event.waitUntil(prepareCache().catch(async error => {
    // Never leave a failed installation's partial cache occupying storage.
    try { await caches.delete(CACHE_NAME); } catch { /* Cache Storage unavailable. */ }
    throw error;
  }));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Only delete caches belonging to this app's exact deployment scope.
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function cachedOrNetwork(request, cacheUrl, navigation) {
  try {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(cacheUrl);
    if (cached) return cached;
  } catch {
    // Cache Storage can be unavailable in a restricted browser.
  }
  try {
    return await fetch(request);
  } catch (error) {
    if (!navigation) throw error;
    return new Response(
      '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>暫時無法離線使用</title><main><h1>暫時無法離線使用</h1><p>請連上網路並重新開啟網頁，以準備完整離線資源。</p></main></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // The app is a single page; serve the version-matched HTML and its hashed assets.
  const navigation = request.mode === 'navigate';
  if (navigation && (url.pathname === new URL(SCOPE).pathname || url.pathname === new URL(SHELL).pathname)) {
    event.respondWith(cachedOrNetwork(request, SHELL, true));
  } else if (RESOURCES.has(url.href)) {
    event.respondWith(cachedOrNetwork(request, url.href, false));
  }
});

self.addEventListener('message', event => {
  if (event.data?.type === 'CHECK_CACHE') {
    event.waitUntil((async () => {
      let ready = await cacheComplete();
      if (!ready && event.data.repair) {
        try { await prepareCache(); ready = true; } catch { /* Online functions remain usable. */ }
      }
      event.ports[0]?.postMessage({ type: 'CACHE_STATUS', ready });
    })());
  } else if (event.data?.type === 'ACTIVATE_UPDATE') {
    event.waitUntil((async () => {
      // Do not take over another open practice tab.
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const otherWindows = windows.some(client => client.id !== event.source?.id && client.url.startsWith(SCOPE));
      if (otherWindows) {
        event.source?.postMessage({ type: 'UPDATE_BLOCKED' });
        return;
      }
      await self.skipWaiting();
    })());
  }
});

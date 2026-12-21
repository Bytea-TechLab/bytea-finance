const CACHE_NAME = 'f0-teste-v1';
const PRECACHE_URLS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Nunca cachear chamadas a api.php ou secret/
  if (url.pathname.endsWith('/api.php') || url.pathname.includes('/secret/')) {
    return;
  }

  if (event.request.method !== 'GET') {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(event.request);
    })
  );
});

self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'F0_SW_FETCH_TEST') {
    return;
  }

  const port = event.ports && event.ports[0];
  if (!port) {
    return;
  }

  const token = 'f0-token-sw-teste';
  const payload = { source: 'service-worker', ts: Date.now() };

  fetch('./api.php?action=echo', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Auth-Token': token,
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  })
    .then(async (res) => {
      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      let parsed = null;
      let parseError = null;
      try {
        parsed = JSON.parse(rawText);
      } catch (err) {
        parseError = String(err && err.message ? err.message : err);
      }

      port.postMessage({
        ok: true,
        status: res.status,
        contentType,
        parsed,
        parseError,
        looksLikeHtml: /<html|<script|<!doctype/i.test(rawText),
        preview: rawText.slice(0, 120),
        expectedToken: token,
      });
    })
    .catch((err) => {
      port.postMessage({
        ok: false,
        error: String(err && err.message ? err.message : err),
      });
    });
});

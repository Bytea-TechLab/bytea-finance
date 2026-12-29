// Service Worker do App de Financas Pessoais (offline-first).
// Versao do cache acompanha APP_VERSION em js/config.js.

const CACHE_NAME = 'financas-static-2.0.3';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/base.css',
  './css/components.css',
  './css/screens.css',
  './vendor/chart.umd.min.js',
  './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './js/app.js',
  './js/config.js',
  './js/store.js',
  './js/router.js',
  './js/db.js',
  './js/repo.js',
  './js/auth.js',
  './js/sync.js',
  './js/stats.js',
  './js/planning.js',
  './js/csv.js',
  './js/demo.js',
  './js/util/money.js',
  './js/util/date.js',
  './js/util/uuid.js',
  './js/util/dom.js',
  './js/ui/toast.js',
  './js/ui/modal.js',
  './js/ui/charts.js',
  './js/ui/screens/login.js',
  './js/ui/screens/dashboard.js',
  './js/ui/screens/transactions.js',
  './js/ui/screens/add.js',
  './js/ui/screens/summaries.js',
  './js/ui/screens/budgets.js',
  './js/ui/screens/settings.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
  // Nao chamar skipWaiting() automaticamente para nao recarregar no meio de um lancamento.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('financas-static-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // /api/* NUNCA e cacheado — sempre rede (o app trata offline pelo IndexedDB).
  if (url.pathname.includes('/api/')) {
    return;
  }

  if (event.request.method !== 'GET') {
    return;
  }

  // Navegacao: tenta rede e, se offline, devolve index.html do cache.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Estáticos: cache-first.
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(event.request);
    })
  );
});

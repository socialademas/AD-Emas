/* =====================================================================
 * Service Worker — Plataforma de Cursos AD Emas - PB (PWA)
 *
 * Regras de segurança de cache:
 * - Nunca intercepta requisições cross-origin (Supabase, YouTube, Vimeo, Drive, EmailJS).
 * - Nunca intercepta métodos diferentes de GET nem vídeos (.mp4 / Range).
 * - Navegação HTML: Network-first (sempre busca versão mais nova; fallback offline).
 * - Assets estáticos da interface (.js, .css, imagens, ícones, fontes): Stale-while-revalidate.
 * ===================================================================== */

const CACHE_NAME = 'ad-emas-pwa-v2';
const STATIC_ASSET_RE = /\.(?:js|css|png|jpg|jpeg|svg|webp|ico|woff2?|webmanifest)$/i;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(['./', './manifest.webmanifest', './icons/icon-192.png']).catch(() => {
        // Ignora falha pontual de pré-cache sem impedir instalação do SW
      }),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Apenas GET e sem header Range (nunca interferir em streaming de vídeo/áudio)
  if (request.method !== 'GET' || request.headers.has('range')) return;

  const url = new URL(request.url);

  // Nunca interceptar domínios externos (Supabase, YouTube, Vimeo, Google Drive, etc.)
  if (url.origin !== self.location.origin) return;

  // Nunca cachear arquivos de vídeo locais
  if (/\.(?:mp4|webm|m3u8|ts)$/i.test(url.pathname)) return;

  // 1. Navegação SPA (HTML): Network-first para garantir atualizações rápidas
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./', copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match('./')),
    );
    return;
  }

  // 2. Assets estáticos da interface: Stale-while-revalidate
  if (STATIC_ASSET_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (response && response.ok && response.type === 'basic') {
                cache.put(request, response.clone()).catch(() => {});
              }
              return response;
            })
            .catch(() => cached);

          return cached || networkPromise;
        }),
      ),
    );
  }
});

/* =====================================================================
 * Web Push & Notificações (Chat de Dúvidas AD Emas - PB)
 * ===================================================================== */
self.addEventListener('push', (event) => {
  let payload = {
    title: 'AD Emas Cursos',
    body: 'Você recebeu uma nova mensagem no chat de dúvidas.',
    url: './app',
    tag: 'ad-emas-chat',
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: payload.tag || 'ad-emas-chat',
      renotify: true,
      data: { url: payload.url || './app' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './app';
  const absoluteTarget = new URL(targetUrl, self.registration.scope).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && client.url !== absoluteTarget) {
            client.navigate(absoluteTarget).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(absoluteTarget);
      }
    }),
  );
});

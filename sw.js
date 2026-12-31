const CACHE_VERSION = 'sawaliya-bhel-v1';
const APP_SHELL_CACHE = `${CACHE_VERSION}-shell`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;

const PRECACHE_ASSETS = [
  '/',
  '/offline.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/icon.svg',
];

const BYPASS_HOST_PATTERNS = [
  /firebaseio\.com$/i,
  /firebasedatabase\.app$/i,
  /firebaseapp\.com$/i,
  /firebaseinstallations\.googleapis\.com$/i,
  /firebasestorage\.googleapis\.com$/i,
  /firestore\.googleapis\.com$/i,
  /identitytoolkit\.googleapis\.com$/i,
  /securetoken\.googleapis\.com$/i,
  /firebaseauth\.googleapis\.com$/i,
  /fcm\.googleapis\.com$/i,
  /cloudfunctions\.net$/i,
  /accounts\.google\.com$/i,
  /apis\.google\.com$/i,
  /google-analytics\.com$/i,
  /googletagmanager\.com$/i,
  /razorpay\.com$/i,
  /phonepe\.com$/i,
  /paytm\.in$/i,
  /paytm\.com$/i,
  /cashfree\.com$/i,
  /stripe\.com$/i,
  /pay\.google\.com$/i,
];

const BYPASS_PATH_PATTERNS = [
  /^\/__\/auth\//i,
  /^\/__\/firebase\//i,
  /^\/api\//i,
  /\/orders/i,
  /\/live-orders/i,
  /\/checkout/i,
  /\/payment/i,
  /\/upi/i,
];

const STATIC_EXT_PATTERN = /\.(?:js|mjs|css|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|json)$/i;

function shouldBypassRequest(request) {
  if (request.method !== 'GET') return true;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return true;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (BYPASS_HOST_PATTERNS.some((p) => p.test(url.hostname))) return true;
  if (url.origin !== self.location.origin) return true;
  if (BYPASS_PATH_PATTERNS.some((p) => p.test(url.pathname))) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_ASSETS.map((asset) => cache.add(new Request(asset, { cache: 'reload' })))
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== APP_SHELL_CACHE && k !== STATIC_CACHE)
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
  const { request } = event;
  if (shouldBypassRequest(request)) return;

  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(APP_SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          return (
            (await caches.match(request)) ||
            (await caches.match('/')) ||
            (await caches.match('/offline.html'))
          );
        })
    );
    return;
  }

  if (STATIC_EXT_PATTERN.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => undefined);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        return (await networkPromise) || new Response('', { status: 504, statusText: 'Offline' });
      })
    );
  }
});

const SHELL_CACHE = 'secu-apn-shell-v1.4.2';
const DATA_CACHE = 'secu-apn-public-data-v1.4.2';
const PDF_CACHE = 'secu-apn-pdfs-v1.4.2';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/secu-apn.svg', '/icons/favicon.ico?v=1.4.2', '/icons/secu-apn-32.png?v=1.4.2', '/icons/secu-apn-192.png?v=1.4.2', '/icons/secu-apn-512.png?v=1.4.2', '/icons/secu-apn-apple-touch.png?v=1.4.2', '/logos/secu-apn-logo.png?v=1.4.2'];
const MAX_OFFLINE_PDFS = 30;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('secu-apn-') && ![SHELL_CACHE, DATA_CACHE, PDF_CACHE].includes(key)).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'CACHE_PDF') {
    event.waitUntil((async () => {
      const client = event.source;
      try {
        const url = new URL(data.url, self.location.origin);
        if (url.origin !== self.location.origin || !/^\/api\/documents\/[^/]+\/download$/.test(url.pathname)) throw new Error('Adresse de PDF non autorisée.');
        const response = await fetch(url.href, { credentials: 'same-origin' });
        if (!response.ok) throw new Error(`Le serveur a répondu ${response.status}.`);
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/pdf')) throw new Error('Le fichier reçu n’est pas un PDF.');
        const cache = await caches.open(PDF_CACHE);
        await cache.put(url.href, response.clone());
        const keys = await cache.keys();
        if (keys.length > MAX_OFFLINE_PDFS) {
          for (const key of keys.slice(0, keys.length - MAX_OFFLINE_PDFS)) await cache.delete(key);
        }
        client?.postMessage({ type: 'PDF_CACHED', ok: true, documentId: String(data.documentId || '') });
      } catch (error) {
        client?.postMessage({ type: 'PDF_CACHED', ok: false, documentId: String(data.documentId || ''), error: error.message || 'Échec de mise en cache.' });
      }
    })());
  }
  if (data.type === 'CLEAR_OFFLINE_PDFS') event.waitUntil(caches.delete(PDF_CACHE));
  if (data.type === 'REMOVE_DOCUMENT_PDFS') {
    event.waitUntil((async () => {
      const cache = await caches.open(PDF_CACHE);
      const keys = await cache.keys();
      await Promise.all(keys.filter((request) => new URL(request.url).pathname.includes(`/api/documents/${String(data.documentId || '')}/download`)).map((request) => cache.delete(request)));
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Réponses de la bibliothèque publique : réseau en priorité, cache si hors connexion.
  if (url.pathname === '/api/documents') {
    event.respondWith((async () => {
      const cache = await caches.open(DATA_CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return (await cache.match(request)) || new Response(JSON.stringify({ documents: [] }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
    })());
    return;
  }

  // Les PDF ne sont conservés que lorsqu'un utilisateur demande explicitement le mode hors connexion.
  if (/^\/api\/documents\/[^/]+\/download$/.test(url.pathname)) {
    event.respondWith((async () => {
      try { return await fetch(request); }
      catch {
        const cache = await caches.open(PDF_CACHE);
        return (await cache.match(request)) || new Response('PDF non enregistré sur cet appareil.', { status: 504 });
      }
    })());
    return;
  }

  if (url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(SHELL_CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return (await caches.match(request)) || (await caches.match('/'));
    }
  })());
});

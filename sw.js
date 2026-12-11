// Service worker di Casa Nostra: permette di aprire l'app anche senza rete.
// - Pagina: prima la rete (così vedi sempre l'ultima versione), se manca usa la copia salvata.
// - Librerie Firebase (versione fissa): dalla copia salvata, scaricate una sola volta.
// - Dati Firestore/Auth: mai in cache, li gestisce Firebase.
const CACHE = 'casa-nostra-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function primaLaRete(req) {
  const cache = await caches.open(CACHE);
  try {
    const risposta = await Promise.race([
      fetch(req),
      new Promise((_, rifiuta) => setTimeout(() => rifiuta(new Error('timeout')), 4000))
    ]);
    if (risposta.ok) cache.put(req, risposta.clone());
    return risposta;
  } catch (e) {
    const salvata = await cache.match(req, { ignoreSearch: true });
    if (salvata) return salvata;
    throw e;
  }
}

async function primaLaCache(req) {
  const cache = await caches.open(CACHE);
  const salvata = await cache.match(req);
  if (salvata) return salvata;
  const risposta = await fetch(req);
  if (risposta.ok) cache.put(req, risposta.clone());
  return risposta;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    e.respondWith(primaLaRete(req));
  } else if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(primaLaCache(req));
  } else if (url.origin === self.location.origin) {
    e.respondWith(primaLaRete(req)); // manifest, icone
  }
  // tutto il resto (Firestore, login, librerie Excel/zip) passa direttamente
});

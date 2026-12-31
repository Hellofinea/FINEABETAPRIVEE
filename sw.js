/* FINEA — service worker (PWA : lancement hors-ligne + mise à jour contrôlée).
   ⚠️ Bump CACHE_VERSION à CHAQUE déploiement de FINEA.html, sinon les utilisateurs
   restent sur l'ancienne version en cache. Le changement de ce fichier déclenche la MAJ. */
const CACHE_VERSION = 'finea-VF1.0-diagV2-dev-2026-12-31d';
const CACHE = CACHE_VERSION;
const CORE = [
  '/',
  '/FINEA.html',
  '/manifest.webmanifest',
  '/icons/finea-icon-192.png',
  '/icons/finea-icon-512.png',
  '/icons/finea-maskable-512.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  // Activation IMMÉDIATE du nouveau SW (skipWaiting auto). Avant, le nouveau SW
  // restait « en attente » derrière l'ancien, qui continuait de servir l'ANCIENNE
  // version jusqu'à fermeture de tous les onglets / clic « recharger » → le testeur
  // « rechargeait » et ne voyait toujours pas ses changements. Couplé à clients.claim
  // (activate) + document réseau-d'abord, un simple rechargement suffit désormais.
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// La page peut demander l'activation immédiate du nouveau SW (clic « recharger »).
self.addEventListener('message', (e) => {
  const d = e.data;
  if (d === 'SKIP_WAITING' || (d && d.type === 'SKIP_WAITING')) self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;                 // POST (auth, data Supabase) → jamais touché
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;  // Supabase / Stripe / Cloudflare / CDN → réseau direct
  if (url.pathname.startsWith('/__dev/')) return;    // pont local du poste développeur : jamais en cache (23/12)

  // Le DOCUMENT (FINEA.html / navigation) : RÉSEAU D'ABORD, cache en secours.
  // ⚠️ Avant, la coquille était servie depuis le cache (stale-while-revalidate) : le
  // testeur voyait une ANCIENNE FINEA.html (« intérieurs d'outils en vieille version »,
  // « fenêtres qui s'ouvrent n'importe comment ») et ne récupérait le neuf qu'au 2e
  // rechargement. En réseau-d'abord, en ligne = toujours la dernière version ; le cache
  // ne sert que hors-ligne ou si le réseau échoue.
  const isDoc = req.mode === 'navigate'
    || req.destination === 'document'
    || url.pathname === '/' || url.pathname === '/FINEA.html';
  if (isDoc) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      } catch (_) {                                   // hors-ligne → coquille en cache
        return (await cache.match(req, { ignoreSearch: true }))
            || (await cache.match('/FINEA.html'))
            || (await cache.match('/'))
            || Response.error();
      }
    })());
    return;
  }

  // Autres ressources même origine (icônes, manifeste, assets) : stale-while-revalidate
  // (sert le cache instantanément, met à jour en fond).
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    // ⚠️ garde le SW en vie jusqu'à la fin de la revalidation, sinon le navigateur
    // peut le tuer avant la ré-écriture du cache → MAJ perdue (bug observé le 07/11).
    e.waitUntil(network);
    if (cached) return cached;                        // cache d'abord, rafraîchit en arrière-plan (garanti)
    const res = await network;
    if (res) return res;
    return Response.error();
  })());
});

/* Réseau d'abord, pour avoir toujours la dernière version ; copie gardée si le réseau manque. Ne touche qu'aux fichiers du site. */
const COPIE = 'portefeuille-site', F = ['./', 'index.html', 'manifest.webmanifest', 'css/police.css', 'css/style.css', 'donnees/depart.js', 'js/suivi.js', 'js/performance.js', 'js/synchro.js', 'js/cours.js', 'js/analyses.js', 'js/fiches.js', 'js/screener.js', 'donnees/screener.js', 'js/app.js', 'js/hors-ligne.js', 'icones/icone-180.png'];
addEventListener('install', e => { e.waitUntil(caches.open(COPIE).then(c => c.addAll(F.map(f => new Request(f, { cache: 'no-cache' })))).then(() => skipWaiting())); });
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || !q.url.startsWith(registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(COPIE), garde = () => c.match(q, { ignoreSearch: true });
    try { const r = await fetch(q.url, { cache: 'no-cache', signal: AbortSignal.timeout(5000) }); if (r.ok) c.put(q.url, r.clone()); return r.ok ? r : await garde() || r; }
    catch (x) { return await garde() || Response.error(); }
  })());
});

// su richiesta: lo carica sw.js con importScripts, non la pagina
/* nucleo - service worker comune. sw.js di ogni app carica versione.js e questo file, poi chiama N.servizio(ASSETS).
   La memoria porta nome, versione e build: quando cambiano, il browser prepara la versione nuova accanto a quella in uso.
   La nuova entra solo quando l'app lo chiede ("Aggiorna") o quando è stata chiusa del tutto: pagina e memoria restano
   sempre della stessa versione. */
(function (N) {
  'use strict';
  N.servizio = (file) => {
    const APP = N.APP || {}, id = APP.id || 'app', PREF = 'np:' + id + ':', MEMORIA = PREF + APP.versione + ':' + (APP.build || '');
    const vecchia = (k) => k.indexOf(id + '-') === 0; /* i nomi usati fino alla 0.5 */
    const radice = new URL('./', self.location).pathname;
    /* i file si leggono dalla rete saltando la copia del browser, così non entra una pagina vecchia */
    self.addEventListener('install', (e) => e.waitUntil((async () => {
      await (await caches.open(MEMORIA)).addAll(file.map((f) => new Request('./' + f, { cache: 'reload' })));
      /* passaggio dalla 0.5: quella pagina ricarica senza chiedere nulla, quindi la versione nuova deve entrare subito */
      if ((await caches.keys()).some(vecchia)) self.skipWaiting();
    })()));
    self.addEventListener('activate', (e) => e.waitUntil((async () => {
      for (const k of await caches.keys()) if ((k.indexOf(PREF) === 0 || vecchia(k)) && k !== MEMORIA) await caches.delete(k);
      await self.clients.claim();
    })()));
    /* l'app ha toccato "Aggiorna": la versione nuova prende il posto della vecchia */
    self.addEventListener('message', (e) => { if (e.data === 'aggiorna') self.skipWaiting(); });
    /* prima la memoria, poi la rete; l'apertura dell'app riceve sempre la pagina in memoria */
    self.addEventListener('fetch', (e) => {
      const r = e.request; if (r.method !== 'GET') return;
      const u = new URL(r.url); if (u.origin !== self.location.origin) return;
      const pagina = r.mode === 'navigate' && (u.pathname === radice || u.pathname === radice + 'index.html');
      e.respondWith(caches.match(pagina ? './index.html' : r, { cacheName: MEMORIA }).then((m) => m || fetch(r).then((resp) => {
        if (resp.ok && !pagina) { const c = resp.clone(); caches.open(MEMORIA).then((x) => x.put(r, c)); }
        return resp;
      })));
    });
  };
})(self.N = self.N || {});

/* nucleo 0.5: configurazione comune; il mittente delle email di accesso è deciso (punto 372 delle istruzioni 0.4) */
(function (N) {
  'use strict';
  /* indirizzo del server comune (cartella server/). Sui domini pubblici le app usano il server; in locale restano in
     modalità prova, a meno che `localStorage['np:api']` non indichi un server (per esempio http://localhost:8787).
     Con una stringa vuota l'app resta in modalità prova e i dati non lasciano il dispositivo. */
  const SERVER = 'https://nucleo.nautargo.workers.dev';
  let api = '';
  try {
    const locale = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
    api = locale ? (localStorage.getItem('np:api') || '') : SERVER;
  } catch (e) { api = ''; }
  N.CONFIG = {
    api,
    mittente: 'noreply@nautargo.com', nomeMittente: 'nautargo',
    codice: { cifre: 6, durataMin: 10, attesaSec: 60, tentativi: 5 }
  };
})(typeof window !== 'undefined' ? (window.N = window.N || {}) : (globalThis.N = globalThis.N || {}));

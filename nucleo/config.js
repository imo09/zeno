/* nucleo 0.5: configurazione comune; il mittente delle email di accesso è deciso (punto 372 delle istruzioni 0.4) */
(function (N) {
  'use strict';
  /* indirizzo del server comune (cartella server/). Sui domini pubblici le app usano il server; in locale restano in
     modalità prova, a meno che `localStorage['np:api']` non indichi un server (per esempio http://localhost:8787).
     Con una stringa vuota l'app resta in modalità prova e i dati non lasciano il dispositivo. */
  const SERVER = 'https://nucleo.nautargo.workers.dev';
  /* indirizzi pubblici delle app: servono al selettore nella barra e al lasciapassare. In locale si possono sostituire per le
     prove con `localStorage['np:app:iris']` e `localStorage['np:app:zeno']` (per esempio http://localhost:8124) */
  const APP = { iris: 'https://iris.nautargo.com', zeno: 'https://zeno.nautargo.com' };
  let api = '', locale = false;
  const ls = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  try { locale = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:'; } catch (e) { locale = false; }
  api = locale ? ls('np:api') : SERVER;
  const app = {}; Object.keys(APP).forEach((k) => { const u = locale ? ls('np:app:' + k) : ''; app[k] = (/^https?:\/\/[^\s]+$/.test(u) ? u : APP[k]).replace(/\/+$/, ''); });
  N.CONFIG = {
    api, app,
    mittente: 'noreply@nautargo.com', nomeMittente: 'nautargo',
    codice: { cifre: 6, durataMin: 10, attesaSec: 60, tentativi: 5 },
    /* password: la regola si controlla nel browser, che al server manda solo la chiave derivata (mai la password) */
    password: { min: 8, max: 200, giri: 600000, sale: 'nucleo-nautargo:', errori: 5, bloccoMin: 15, senzaAttualeMin: 10 },
    /* "Resta collegato" acceso: giorni rinnovati a ogni uso; spento: fino alla chiusura del browser e al massimo tante ore */
    sessione: { giorni: 60, breveOre: 12 }, lasciapassareSec: 30,
    /* posizioni del selettore nella barra, nell'ordine in cui compaiono: un'app (`app`) oppure una vista del guscio (`vista`).
       Quelle con `spenta` non si mostrano: la terza unirà le due app e si accende quando la sua vista esiste */
    selettore: [
      { id: 'iris', nome: 'iris', app: 'iris' },
      { id: 'zeno', nome: 'zeno', app: 'zeno' },
      { id: 'insieme', nome: 'iris + zeno', vista: 'insieme', spenta: true }
    ]
  };
})(typeof window !== 'undefined' ? (window.N = window.N || {}) : (globalThis.N = globalThis.N || {}));

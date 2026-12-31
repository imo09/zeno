/* nucleo - prima del primo disegno: tema, schermata di avvio e guardia sulla partenza.
   Va caricato nella testa della pagina, dopo versione.js e dopo lo stile. Legge solo una copia leggera delle preferenze
   (localStorage), non dipende dal resto del nucleo e non può bloccare l'app: se qualcosa qui inciampa, la schermata resta nascosta. */
(function (N) {
  'use strict';
  const radice = document.documentElement, APP = N.APP || {};
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* senza archivio vale finché la pagina è aperta */ } return null; };
  const mq = (q) => { try { return matchMedia(q); } catch (e) { return { matches: false }; } };
  const A = { MODI: ['tempo', 'tocco', 'no'], DURATA: 2100, scelto: ls('np:tema'), avv: ls('np:avvio') };

  /* tema: "chiaro" o "scuro" se scelto, altrimenti quello del sistema; A.tema('scuro') ricorda la scelta anche se l'archivio non scrive */
  A.tema = (t) => {
    if (t) { A.scelto = t; ls('np:tema', t); }
    radice.dataset.tema = A.scelto === 'scuro' || (A.scelto !== 'chiaro' && mq('(prefers-color-scheme: dark)').matches) ? 'scuro' : 'chiaro';
    A.barra(); return radice.dataset.tema;
  };
  /* la barra di sistema prende il colore di ciò che ha sotto: la barra dell'app, oppure il fondo */
  A.barra = () => {
    try { const m = document.querySelector('meta[name="theme-color"]'), c = getComputedStyle(radice).getPropertyValue(document.getElementById('top') ? '--sup' : '--bg').trim(); if (m && c) m.content = c; } catch (e) { /* */ }
  };
  try { A.tema(); mq('(prefers-color-scheme: dark)').addEventListener('change', () => A.tema()); } catch (e) { /* */ }

  /* dentro la cornice di un'altra pagina l'app non parte: chi la incornicia potrebbe far cliccare i suoi comandi senza che si veda
     che cosa sono. La regola vera sarebbe un'intestazione del server (frame-ancestors), che da una pagina statica non si può dare;
     fa eccezione l'anteprima incorporata. Il guscio guarda A.cornice e non si avvia */
  try { A.cornice = window.top !== window.self && !window.__INLINE__; } catch (e) { A.cornice = true; }

  /* schermata di avvio: "tempo" (predefinita), "tocco" oppure "no" */
  A.modo = () => (A.MODI.includes(A.avv) ? A.avv : 'tempo');
  A.imposta = (m) => { if (A.MODI.includes(m)) { A.avv = m; ls('np:avvio', m); } };
  const corpo = (f) => { if (document.body) return f(); new MutationObserver((m, o) => { if (document.body) { o.disconnect(); f(); } }).observe(radice, { childList: true }); };
  const testo = (tag, cls, t) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = t; return e; };
  /* Freni: mai alla ricarica nella stessa sessione; quella a tempo mai con "riduci movimento". Esce con il suo orologio o con un
     tocco (oppure Invio, Spazio, Esc), senza aspettare l'app. Un solo evento, il clic, che non arriva a ciò che sta sotto. */
  try {
    const modo = A.modo(); let vista = false;
    try { vista = sessionStorage.getItem('np:visto') === '1'; sessionStorage.setItem('np:visto', '1'); } catch (e) { /* */ }
    if (!A.cornice && !vista && modo !== 'no' && !(modo === 'tempo' && mq('(prefers-reduced-motion: reduce)').matches)) {
      let orologio = 0, el = null;
      const esci = (e) => {
        if (e && e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') return;
        if (e) { e.preventDefault(); e.stopPropagation(); }
        clearTimeout(orologio); removeEventListener('click', esci, true); removeEventListener('keydown', esci, true);
        radice.dataset.avvio = 'via';
        setTimeout(() => { delete radice.dataset.avvio; if (el) el.remove(); }, 200);
      };
      addEventListener('click', esci, true); addEventListener('keydown', esci, true);
      if (modo === 'tempo') orologio = setTimeout(esci, A.DURATA);
      radice.dataset.avvio = modo;
      corpo(() => {
        el = document.createElement('div'); el.id = 'avvio';
        /* il marchio si compone con la scena dell'app (js/scena.js); se manca, resta il disegno fermo */
        const m = testo('div', 'av-m', ''); m.setAttribute('aria-hidden', 'true'); m.innerHTML = N.SCENA || '<img src="img/marchio.svg" alt="">';
        const p = document.createElement('p'); p.className = 'av-p'; p.append(testo('span', 'mono', APP.versione ? 'versione ' + APP.versione : ''), testo('b', '', 'nautargo'));
        el.append(m, testo('b', 'wm', APP.nome || document.title.split(' - ')[0]), testo('p', 'av-t', 'Tocca per continuare'), p);
        /* il tempo si conta da quando la scena si muove davvero: con un avvio lento non la taglia a metà */
        if (modo === 'tempo') el.addEventListener('animationstart', () => { if (radice.dataset.avvio === modo) { clearTimeout(orologio); orologio = setTimeout(esci, A.DURATA); } }, { once: true });
        document.body.appendChild(el);
      });
    }
  } catch (e) { delete radice.dataset.avvio; }

  /* guardia: se a pagina caricata l'app non ha disegnato nulla entro 8 secondi lo dice, invece di restare muta */
  addEventListener('load', () => {
    if (!A.cornice) return; const b = document.querySelector('#app > .boot'); if (!b) return;
    const a = testo('a', 'btn pri', 'Apri ' + (APP.nome || 'l\'app')); a.href = location.href.split('#')[0]; a.target = '_blank'; a.rel = 'noopener';
    b.textContent = ''; b.append(testo('p', '', (APP.nome || 'L\'app') + ' non si apre dentro un\'altra pagina.'), a);
  });
  addEventListener('load', () => setTimeout(() => {
    const b = document.querySelector('#app > .boot'); if (!b || A.cornice) return;
    b.textContent = ''; const r = testo('button', 'btn pri', 'Ricarica'); r.onclick = () => location.reload();
    b.append(testo('p', '', (APP.nome || 'L\'app') + ' non riesce a partire.'), testo('p', 'small', 'I dati salvati non sono stati toccati.'), r);
  }, 8000));

  N.Avvio = A;
})(window.N = window.N || {});

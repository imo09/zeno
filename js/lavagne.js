/* zeno - collegamenti con iris: la lavagna di un elemento o della board, la lavagna gemella, la provenienza degli elementi arrivati
   da iris ("Origine") e l'evidenza di quelli nuovi. I legami li tiene il server: qui si leggono e si mostrano. Chi legge con un link
   non li vede, e in modalità prova servono le due app allo stesso indirizzo (N.Shell.collegate) */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, D = N.D, esc = U.esc, ico = UI.ico;
  const Z = N.Z = N.Z || {};
  const GIORNO = 86400000, CHIAVE = 'zeno:visto:';

  /* la colonna "Origine" la crea l'invio da iris; dove la cella è vuota l'elemento è nato qui */
  const eOrigine = (c) => !!c && c.tipo === 'link' && (c.id === 'origine' || c.nome === 'Origine');
  const colOrigine = (B) => B.colonne().find(eOrigine);
  const nata = (e, c) => (eOrigine(c) && !e.padre ? '<span class="muted small">creato in zeno</span>' : '');

  /* elementi arrivati da iris dopo l'ultima visita (la prima volta: nelle ultime 24 ore) o a board aperta. Restano evidenziati finché
     la board è aperta */
  function novita(B, osp) {
    const nuovi = new Set(), noti = new Set(), k = CHIAVE + B.id; let visto = '';
    if (!osp) { try { visto = localStorage.getItem(k) || ''; } catch (e) { /* */ } }
    const da = visto || new Date(Date.now() - GIORNO).toISOString(); let prima = true;
    const segna = () => { if (osp) return; try { localStorage.setItem(k, U.ora()); } catch (e) { /* */ } };
    return {
      nuovi, segna,
      aggiorna() {
        const c = colOrigine(B); if (osp) return;
        Object.values(B.dati.elementi).forEach((e) => {
          if (e.eliminato || noti.has(e.id)) return; const v = c && B.cella(e.id, c.id), arrivato = !!(v && v.url);
          /* a board aperta la riga può arrivare un attimo prima della sua origine: la si riguarda finché ha pochi secondi */
          if (arrivato && (!prima || String(e.creato) > da)) nuovi.add(e.id);
          if (prima || arrivato || Date.now() - Date.parse(e.creato) > 20000) noti.add(e.id);
        });
        prima = false; segna();
      }
    };
  }

  /* i legami della board aperta. dopo: chiamata quando cambiano */
  function motore(doc, P, dopo) {
    let l = [], chiuso = false, n = 0; const attiva = !P.ospite && !!D.legami && N.Shell.collegate();
    const M = {
      attiva,
      async leggi() { if (!attiva || chiuso) return; const io = ++n; let x; try { x = await D.legami.documento(doc.id); } catch (e) { return; } if (chiuso || io !== n) return; const prima = JSON.stringify(l); l = x.filter((g) => !g.sospeso && !g.lavagna.eliminato); if (JSON.stringify(l) !== prima) dopo(); },
      /* la lavagna di un elemento, o della board con id vuoto */
      di: (id) => l.find((g) => g.tipo === 'lavagna' && g.elemento === (id || '')),
      gemella: () => l.find((g) => g.tipo === 'coppia'),
      async togli(g) {
        if (!(await UI.conferma('Togliere il collegamento?', 'La lavagna resta in iris, ma non sarà più collegata.', 'Togli'))) return;
        try { await D.legami.togli([g.id]); await M.leggi(); UI.toast('Collegamento tolto'); } catch (e) { UI.errore(e); }
      },
      /* la lavagna nasce in iris con il nome dell'elemento; il template lo applica iris alla prima apertura */
      async crea(id, nome, b) {
        const avvio = await scegliPartenza(nome); if (avvio === null) return; if (b) b.disabled = true;
        try {
          const d = await D.documenti.crea('iris', avvio.titolo, avvio.da); await D.legami.crea('lavagna', d.id, doc.id, [{ oggetto: '', elemento: id || '' }]);
          await M.leggi(); await N.Shell.versoApp('iris', 'd/' + d.id, b);
        } catch (e) { UI.errore(e); } finally { if (b && b.isConnected) b.disabled = false; }
      },
      apri: (g, b) => (g.lavagna.ruolo ? N.Shell.versoApp('iris', 'd/' + g.lavagna.id, b) : N.Insieme.senzaAccesso(g.lavagna.id, 'iris')),
      /* sezione "Lavagna" del dettaglio di un elemento */
      riquadro(id, ed) {
        if (!attiva) return ''; const g = M.di(id); if (!g && !ed) return '';
        const testa = '<p class="ey dlav-t">Lavagna ' + N.Aiuto.i('lavagna') + '</p>';
        if (!g) return testa + '<div class="dlav vuota"><span class="dlav-x"><small class="muted">Una lavagna di iris per ragionare su questo elemento.</small><button class="btn sm" data-lav="crea">' + N.Insieme.marchio('iris') + 'Crea lavagna</button></span></div>';
        if (!g.lavagna.ruolo) return testa + '<div class="dlav"><span class="dlav-x"><b>Non hai accesso</b><small>C\'è una lavagna collegata, ma non è condivisa con te.</small><button class="btn sm" data-lav="chiedi">Chiedi accesso</button></span></div>';
        return testa + '<div class="dlav"><span class="dlav-m" data-mini="' + esc(g.lavagna.id) + '" aria-hidden="true"><i></i><i></i><i></i></span><span class="dlav-x"><b>' + esc(g.lavagna.titolo) + '</b><small>modificata ' + esc(U.fa(g.lavagna.modificato)) + '</small><button class="btn sm pri" data-lav="apri">Apri lavagna</button></span>' +
          (ed ? '<button class="ib0" data-lav="togli" aria-label="Togli il collegamento" title="Togli il collegamento">' + ico('x') + '</button>' : '') + '</div>';
      },
      /* un clic nel riquadro: true se era per la lavagna */
      clic(t, id, nome) {
        const b = t.closest('[data-lav]'); if (!b) return false; const g = M.di(id), k = b.dataset.lav;
        if (k === 'crea') M.crea(id, nome, b); else if (g && k === 'apri') M.apri(g, b); else if (g && k === 'togli') M.togli(g); else if (g && k === 'chiedi') N.Insieme.chiedi(g.lavagna.id, b);
        return true;
      },
      /* la miniatura vera c'è se la lavagna è stata aperta su questo dispositivo; altrimenti restano i tre foglietti. Come immagine: una
         stringa manomessa non esegue nulla */
      async miniatura(el) {
        for (const s of U.$$('[data-mini]', el)) { let p = null; try { p = await N.KV.get('ianteprima:' + s.dataset.mini); } catch (e) { /* */ } if (typeof p !== 'string' || p.indexOf('<svg') !== 0 || !s.isConnected) continue; const im = new Image(); im.alt = ''; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(p); s.textContent = ''; s.appendChild(im); }
      },
      /* riga sotto l'intestazione della board: la lavagna gemella e quella collegata alla board */
      striscia(ed) {
        const uno = (g, testo) => '<span class="zl-v">' + N.Insieme.marchio('iris') + (g.lavagna.ruolo ? '<span>' + testo + ': <a href="' + esc(N.Shell.linkDoc('iris', g.lavagna.id)) + '" data-lk>' + esc(g.lavagna.titolo) + '</a></span>' : '<span>' + testo + ' a cui non hai accesso</span><button class="btn sm" data-lega="chiedi" data-id="' + esc(g.id) + '">Chiedi accesso</button>') +
          (ed ? '<button class="ib0" data-lega="togli" data-id="' + esc(g.id) + '" aria-label="Togli il collegamento" title="Togli il collegamento">' + ico('x') + '</button>' : '') + '</span>';
        const c = M.gemella(), b = M.di(''); return (c ? uno(c, 'Lavagna gemella') : '') + (b ? uno(b, 'Lavagna collegata') : '');
      },
      clicStriscia(b) { const g = l.find((x) => x.id === b.dataset.id); if (!g) return; if (b.dataset.lega === 'togli') M.togli(g); else N.Insieme.chiedi(g.lavagna.id, b); },
      chiudi() { chiuso = true; stacca(); }
    };
    const stacca = D.on((m) => { if (!m) return; if (m.cosa === 'legami' && (!m.doc || m.doc === doc.id)) M.leggi(); else if (m.cosa === 'documenti' && l.some((g) => g.lavagna.id === m.doc)) M.leggi(); });
    return M;
  }

  /* "Crea lavagna": il nome e da dove parte. null se si rinuncia */
  function scegliPartenza(nome) {
    return new Promise((ok) => {
      const w = UI.modale('<h2>Crea lavagna</h2><p class="muted small">Nasce in iris, collegata da qui. È tua: per lavorarci con altri la condividi.</p><label class="campo"><span>Nome</span><input name="nome" maxlength="200" autocomplete="off" value="' + esc(nome) + '"></label><p class="ey" id="lp-da">Parti da</p><div class="lpart" role="radiogroup" aria-labelledby="lp-da">' +
        N.Insieme.PARTENZE.map((p, i) => '<label><input type="radio" name="da" value="' + p[0] + '"' + (i ? '' : ' checked') + '><span>' + esc(p[1]) + '</span></label>').join('') + '</div><div class="azioni"><button class="btn" data-x>Annulla</button><button class="btn pri" data-si>Crea e apri</button></div>', { classe: 'media', chiusa: () => ok(null) });
      const si = () => { ok({ titolo: w.el.querySelector('[name=nome]').value.trim() || nome || 'Senza titolo', da: w.el.querySelector('[name=da]:checked').value }); w.chiudi(true); };
      w.el.querySelector('[data-si]').onclick = si; w.el.querySelector('[name=nome]').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); si(); } };
    });
  }

  /* la lavagna gemella di una board nuova: template della coppia, titolo ricavato da quello della board */
  async function creaGemella(d, c) {
    const lav = await D.documenti.crea('iris', N.Insieme.titoloGemello(d.titolo, c.nomeModello, c.nomeTemplate), c.famiglia + '/' + c.variante); await D.legami.crea('coppia', lav.id, d.id, [{ oggetto: '', elemento: '' }]);
    UI.toast('Creata anche la lavagna gemella "' + lav.titolo + '" in iris', '', { testo: 'Apri in iris', fai: () => N.Shell.versoApp('iris', 'd/' + lav.id) }, { durata: 8 }); return lav;
  }

  Z.lavagne = { motore, novita, nata, eOrigine, creaGemella };
})(window.N = window.N || {});

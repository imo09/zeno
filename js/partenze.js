/* zeno - punti di partenza: striscia "Parti da un modello" nella pagina iniziale, finestra "Nuova board" (vuota, da un
   modello del catalogo o da una tua board, con o senza righe di esempio) e riquadro di benvenuto a pagina iniziale vuota.
   Qui si sceglie soltanto: il contenuto lo scrive `creaContenuto` in js/app.js, dalla scelta { titolo, modello, esempi, copia } */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, D = N.D, esc = U.esc, ico = UI.ico;
  const Z = N.Z = N.Z || {};
  const I = (id) => (N.Aiuto ? N.Aiuto.i(id) : '');
  const PRIME = 10; /* "Le tue board": le prime tante, poi "Mostra tutte" */
  const GRANDI = ['progetto', 'settimana', 'riunioni']; /* le partenze del benvenuto, accanto alla board vuota */

  /* "Con righe di esempio" si ricorda su questo dispositivo; in partenza è acceso */
  const CHIAVE = 'zeno:esempi';
  const conEsempi = () => { try { return localStorage.getItem(CHIAVE) !== '0'; } catch (e) { return true; } };
  const ricordaEsempi = (si) => { try { localStorage.setItem(CHIAVE, si ? '1' : '0'); } catch (e) { /* */ } };

  let vuota = null;
  const miniVuota = () => vuota || (vuota = Z.modelli.anteprima(Z.scheletro(), 'tabella'));
  const scheda = (attr, mini, nome, sotto, classe) => '<button type="button" class="mo-sch' + (classe ? ' ' + classe : '') + '" ' + attr + '><span class="mo-pv">' + mini + '</span><b>' + esc(nome) + '</b>' + (sotto ? '<small class="muted">' + esc(sotto) + '</small>' : '') + '</button>';

  /* una creazione alla volta: un secondo tocco mentre la board nasce non ne crea due */
  let occupato = false;
  async function crea(scelta, bottone) {
    if (occupato) return; occupato = true; if (bottone) bottone.disabled = true;
    try { await N.Shell.nuovo(scelta); } finally { occupato = false; if (bottone) bottone.disabled = false; }
  }
  const partenza = (id) => ({ titolo: Z.modelli.trova(id).nome, modello: id, esempi: conEsempi() });
  /* l'esempio completo nasce solo su richiesta: dal benvenuto o dalla voce in fondo alla finestra "Nuova board". Mentre nasce
     il pulsante lo dice; restituisce se la board è stata creata e aperta */
  async function apriEsempio(b) {
    if (occupato) return false;
    const testo = b.innerHTML, prima = location.hash; b.textContent = 'Creo l\'esempio...';
    try { await crea({ titolo: Z.modelli.ESEMPIO.nome, modello: Z.modelli.ESEMPIO.id, esempi: true }, b); } finally { b.innerHTML = testo; }
    return location.hash !== prima;
  }

  /* ---------- finestra "Nuova board": titolo, da cosa partire, righe di esempio ---------- */
  async function sceltaNuovo() {
    const docs = (await D.documenti.elenca('zeno')).filter((d) => !d.eliminato), cat = Z.modelli.elenco;
    return new Promise((ok) => {
      let sel = { p: 'vuota' }, gemella = true;
      /* alcuni modelli hanno un template gemello in iris: la casella parte accesa e vale per questa finestra */
      const coppiaDi = () => (!sel.b && N.Shell.collegate() && N.Insieme.COPPIE.find((c) => c.modello === sel.p)) || null;
      const tua = (d, i) => '<button type="button" class="mo-sch mo-tua" data-b="' + esc(d.id) + '" aria-pressed="false"' + (i >= PRIME ? ' hidden' : '') + '><span class="dico">' + ico('table') + '</span><span class="mo-tt"><b>' + esc(d.titolo) + '</b><small class="muted">' + esc(U.fa(d.modificato)) + '</small></span></button>';
      /* con il dito il fuoco va sulla scheda scelta e non sul titolo: la tastiera non copre subito i modelli */
      const dito = matchMedia('(pointer: coarse)').matches;
      const w = UI.modale('<h2>Nuova board ' + I('modello') + '</h2><label class="campo"><span>Titolo</span><input name="titolo"' + (dito ? '' : ' autofocus') + ' maxlength="200" autocomplete="off"></label>' +
        '<p class="ey" id="mo-da">Parti da</p><div class="mo-gr" role="group" aria-labelledby="mo-da">' + scheda('data-p="vuota" aria-pressed="true"' + (dito ? ' autofocus' : ''), miniVuota(), 'Vuota') + cat.map((m) => scheda('data-p="' + m.id + '" aria-pressed="false"', Z.modelli.miniatura(m.id), m.nome)).join('') + '</div>' +
        (docs.length ? '<h3 class="h3" id="mo-tue">Le tue board ' + I('copia') + '</h3><div class="mo-gr mo-tue" role="group" aria-labelledby="mo-tue">' + docs.map(tua).join('') + '</div>' + (docs.length > PRIME ? '<button type="button" class="btn sm link" data-tutte>Mostra tutte (' + docs.length + ')</button>' : '') : '') +
        '<div class="mo-det" role="status"></div><div class="mo-gem"></div>' +
        '<p class="mo-es muted"><span>Preferisci prima guardare?</span><button type="button" class="btn link" data-esempio title="Crea &quot;' + esc(Z.modelli.ESEMPIO.nome) + '&quot;, una board già compilata e tutta tua">Apri un esempio completo</button></p>' +
        '<div class="azioni mo-az"><label class="sw"><input type="checkbox" name="esempi"' + (conEsempi() ? ' checked' : '') + '><span>Con righe di esempio</span></label><span class="sp"></span><button type="button" class="btn" data-x>Annulla</button><button type="button" class="btn pri" data-si>Crea board</button></div>',
        { chiusa: () => ok(null), classe: 'larga mo-fin' });
      const el = w.el, tit = el.querySelector('[name=titolo]'), es = el.querySelector('[name=esempi]'), det = el.querySelector('.mo-det');
      const elenca = (nome, l) => (l.length ? '<small class="muted"><b>' + nome + '</b> ' + esc(l.join(', ')) + '</small>' : '');
      /* nome proposto come titolo e descrizione di ciò che è scelto */
      const scelto = () => {
        if (sel.b) { const d = docs.find((x) => x.id === sel.b); return { nome: d.titolo, testo: '<b>Come "' + esc(d.titolo) + '"</b> Gli stessi gruppi, colonne, elementi e sotto-elementi. Stato, owner, date e caselle ripartono da zero; commenti, allegati e storico non si copiano.' }; }
        if (sel.p === 'vuota') return { nome: '', testo: '<b>Board vuota</b> Due gruppi, le colonne Stato, Owner e Scadenza e un primo elemento: il resto lo aggiungi tu.' };
        const m = Z.modelli.trova(sel.p), r = Z.modelli.riassunto(sel.p);
        return { nome: m.nome, testo: '<b>' + esc(m.nome) + '</b> ' + esc(m.breve) + elenca('Gruppi:', r.gruppi) + elenca('Colonne:', r.colonne) + elenca('Viste salvate:', r.viste) };
      };
      const disegna = () => {
        U.$$('.mo-sch', el).forEach((b) => b.setAttribute('aria-pressed', String(sel.b ? b.dataset.b === sel.b : b.dataset.p === sel.p)));
        const s = scelto(); tit.placeholder = s.nome || 'Senza titolo'; det.innerHTML = s.testo;
        es.closest('.sw').hidden = !!sel.b || sel.p === 'vuota';
        const c = coppiaDi(); el.querySelector('.mo-gem').innerHTML = c ? '<label class="sw gemella"><input type="checkbox" name="gemella"' + (gemella ? ' checked' : '') + '><span><b>Crea anche la lavagna gemella in iris</b><small>Template "' + esc(c.nomeTemplate) + '": le due si aprono l\'una dall\'altra</small></span></label>' : ''; bottone();
      };
      const bottone = () => { el.querySelector('[data-si]').textContent = gemella && coppiaDi() ? 'Crea board e lavagna' : 'Crea board'; };
      el.addEventListener('change', (e) => { if (e.target.name === 'gemella') { gemella = e.target.checked; bottone(); } });
      const conferma = () => {
        const titolo = tit.value.trim() || scelto().nome; ricordaEsempi(es.checked);
        ok(sel.b ? { titolo, copia: sel.b } : sel.p === 'vuota' ? { titolo } : { titolo, modello: sel.p, esempi: es.checked, gemella: gemella ? coppiaDi() : null }); w.chiudi(true);
      };
      const tocca = (e) => { const b = e.target.closest('.mo-sch'); if (b) { sel = b.dataset.b ? { b: b.dataset.b } : { p: b.dataset.p }; disegna(); } return b; };
      el.addEventListener('click', (e) => {
        /* mentre l'esempio nasce la finestra resta aperta e ferma: si chiude da sola quando la board è a schermo */
        const es0 = e.target.closest('[data-esempio]');
        if (occupato) return;
        if (es0) return apriEsempio(es0).then((fatto) => { if (fatto) { ok(null); w.chiudi(true); } });
        if (tocca(e)) return;
        if (e.target.closest('[data-tutte]')) { U.$$('.mo-tua[hidden]', el).forEach((b) => { b.hidden = false; }); e.target.closest('[data-tutte]').remove(); }
        else if (e.target.closest('[data-si]')) conferma();
      });
      el.addEventListener('dblclick', (e) => { if (!occupato && tocca(e)) conferma(); });
      /* senza preventDefault lo stesso Invio, a finestra chiusa, premerebbe il pulsante che riprende il fuoco e la riaprirebbe */
      tit.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!occupato) conferma(); } };
      disegna();
    });
  }

  /* ---------- pagina iniziale: la striscia dei modelli e, se non c'è ancora nessuna board, il benvenuto ---------- */
  function clic(e) {
    const m = e.target.closest('[data-mod]'), b = e.target.closest('button');
    if (m) return crea(partenza(m.dataset.mod), m);
    if (e.target.closest('[data-tutti]')) return N.Shell.nuovo();
    if (e.target.closest('[data-vuota]')) return crea({ titolo: 'Senza titolo' }, b);
    if (e.target.closest('[data-esempio]')) return apriEsempio(b);
  }
  function introHome(el) {
    if (!el) return;
    el.innerHTML = '<section class="mo-home"><div class="mo-home-t"><h2 class="sez">Parti da un modello</h2><button type="button" class="btn sm" data-tutti>' + ico('grid') + 'Tutti i modelli</button></div><div class="mo-home-l">' +
      Z.modelli.elenco.map((m) => scheda('data-mod="' + m.id + '" title="' + esc(m.breve) + '"', Z.modelli.miniatura(m.id), m.nome, '', 'mo-picc')).join('') + '</div></section>';
    el.onclick = clic;
  }
  function decoraHome(el, docs) {
    const box = U.$('#intro-home', el); if (!box || (docs || []).some((d) => !d.eliminato)) return;
    box.innerHTML = '<section class="benv" aria-labelledby="benv-t"><div class="benv-testa"><h2 id="benv-t">Da dove vuoi partire?</h2>' +
      '<p class="muted">Una board raccoglie un lavoro: gruppi di elementi, con colonne per stato, owner, date e altro. Parti vuota o da un modello: dopo puoi cambiare tutto.</p></div>' +
      '<div class="benv-gr">' + scheda('data-vuota', miniVuota(), 'Board vuota', 'Due gruppi e tre colonne: il resto lo aggiungi tu.') + GRANDI.map((id) => { const m = Z.modelli.trova(id); return scheda('data-mod="' + m.id + '"', Z.modelli.miniatura(m.id), m.nome, m.breve); }).join('') + '</div>' +
      '<div class="benv-piede"><button type="button" class="btn" data-tutti>' + ico('grid') + 'Tutti i modelli</button><div class="benv-es"><p><b>Preferisci prima guardare?</b> <span class="muted">"' + esc(Z.modelli.ESEMPIO.nome) + '" è una board già compilata, con ogni funzione da provare. Diventa tua: la modifichi o la elimini quando vuoi.</span> ' + I('esempio') + '</p>' +
      '<button type="button" class="btn" data-esempio>' + ico('eye') + 'Apri un esempio completo</button></div></div></section>';
    box.onclick = clic;
  }

  Z.partenze = { sceltaNuovo, introHome, decoraHome };
})(window.N = window.N || {});

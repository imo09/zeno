/* zeno - avvio dell'app: configurazione del guscio, contenuto di una board nuova (vuota, da un modello del catalogo o da una
   tua board), "Le mie attività", backup, dati di prova. La scelta di partenza si fa in js/partenze.js */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, D = N.D, esc = U.esc, ico = UI.ico;
  const Z = N.Z;

  const LOGO = '<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#0E1D2A"/><rect x="7" y="9" width="12" height="3" rx="1.5" fill="#E9EDEC"/><rect x="7" y="14.5" width="18" height="3" rx="1.5" fill="#E9EDEC"/><rect x="7" y="20" width="9" height="3" rx="1.5" fill="#E9EDEC"/><circle cx="23.5" cy="10.5" r="2.3" fill="#E8A867"/></svg>';

  /* struttura di una board nuova: due gruppi e le tre colonne più usate */
  function scheletro(extra) {
    const g1 = U.uid(), g2 = U.uid(), cs = U.uid(), cp = U.uid(), cd = U.uid(), e1 = U.uid();
    return [
      { t: 'crea', tab: 'gruppi', dati: { id: g1, nome: 'Questa settimana', colore: Z.COLORI[2], ordine: 1 } },
      { t: 'crea', tab: 'gruppi', dati: { id: g2, nome: 'Prossimamente', colore: Z.COLORI[4], ordine: 2 } },
      { t: 'crea', tab: 'colonne', dati: { id: cs, nome: 'Stato', tipo: 'stato', ordine: 1, opzioni: Z.statoPredefinito().map((o) => Object.assign({}, o, { id: U.uid() })) } },
      { t: 'crea', tab: 'colonne', dati: { id: cp, nome: 'Owner', tipo: 'persona', ordine: 2 } },
      { t: 'crea', tab: 'colonne', dati: { id: cd, nome: 'Scadenza', tipo: 'data', ordine: 3 } },
      { t: 'crea', tab: 'elementi', dati: { id: e1, gruppo: g1, nome: 'Primo elemento', descrizione: '', ordine: 1 } }
    ].concat(extra ? extra(e1, cp) : []);
  }
  Z.scheletro = scheletro;

  /* board nuova da una tua board: stessi gruppi, colonne ed elementi. Ripartono da zero i campi che raccontano il lavoro
     svolto (stato, owner, date, caselle), i commenti, gli allegati e lo storico */
  const DA_COPIA = ['testo', 'numero', 'valutazione', 'dropdown', 'link'];
  async function daCopia(d, idBoard) {
    const b = Z.sana(await D.zeno.carica(idBoard)), calc = D.zeno.calcola(b), ora = U.ora(), io = N.Shell.utente.id, id = {};
    const nuovo = (x) => (id[x] = id[x] || U.uid());
    const n = { gruppi: {}, colonne: {}, elementi: {}, celle: {}, commenti: {}, allegati: {} };
    Object.values(b.gruppi).filter((g) => !g.eliminato).forEach((g) => { n.gruppi[nuovo(g.id)] = { id: id[g.id], nome: g.nome, colore: g.colore, ordine: g.ordine, creato: ora, da: io }; });
    const colonne = Object.values(b.colonne).filter((c) => !c.eliminato);
    colonne.forEach((c) => { n.colonne[nuovo(c.id)] = Object.assign({}, c, { id: id[c.id], creato: ora, da: io }); });
    Object.values(b.elementi).filter((e) => calc.elementi[e.id] !== undefined).forEach((e) => {
      n.elementi[nuovo(e.id)] = Object.assign({ id: id[e.id], gruppo: id[e.gruppo], nome: e.nome, descrizione: e.descrizione || '', ordine: e.ordine, creato: ora, da: io }, e.padre ? { padre: nuovo(e.padre) } : {});
      colonne.forEach((c) => { const v = (b.celle[e.id + '|' + c.id] || {}).v; if (DA_COPIA.includes(c.tipo) && v != null && v !== '') n.celle[id[e.id] + '|' + id[c.id]] = { v, ver: 1, da: io, il: ora }; });
    });
    await D.zeno.importa(d.id, n);
  }
  /* board nuova da un modello del catalogo (js/modelli.js): le operazioni del modello diventano la board, scritta in un colpo
     solo e con il log vuoto, come per la copia. Poi arrivano descrizione, viste salvate e, per la board di esempio, commenti
     e modifiche che lasciano traccia nel log. Tutto è scritto a nome di chi crea */
  async function daCatalogo(d, scelta) {
    const io = N.Shell.utente.id, x = Z.modelli.componi(scelta.modello, { esempi: scelta.esempi !== false, utente: io });
    await D.zeno.importa(d.id, Z.modelli.board(x.ops, io));
    /* da qui la board esiste: ciò che non riesce si dice, senza ripiegare sulla board vuota */
    try {
      if (x.dopo.length) { const e = await D.zeno.applica(d.id, x.dopo); if ((e.rifiutate || []).length || (e.conflitti || []).length) throw new Error('alcune modifiche di esempio non sono state accettate'); }
      if (x.descrizione) await D.documenti.descrivi(d.id, x.descrizione);
      for (const v of x.viste) await D.zeno.salvaVista(Object.assign({ board: d.id }, v));
    } catch (e) { console.warn(e); UI.toast('Board creata, ma non del tutto: ' + ((e && e.message) || 'descrizione o viste salvate non sono arrivate'), 'bad'); return; }
    const esempio = scelta.modello === Z.modelli.ESEMPIO.id;
    UI.toast(esempio ? 'Esempio "' + x.modello.nome + '" creato: è una board tua, da modificare o eliminare quando vuoi' : 'Board creata dal modello "' + x.modello.nome + '"' + (scelta.esempi !== false ? ', con righe di esempio' : ''));
  }

  /* "Le mie attività" (punto 177): gli elementi di cui sono owner su tutte le board, divisi per scadenza.
     Si leggono dalle board (non da D.zeno.mie, che dà solo l'inizio del periodo) per avere la scadenza vera:
     la prima Data dell'elemento o, se manca, la fine del Periodo */
  async function mieElenco() {
    const io = N.Shell.utente.id, lista = []; let saltate = 0;
    const docs = (await D.documenti.elenca('zeno')).filter((d) => !d.eliminato);
    await Promise.all(docs.map(async (d) => {
      let b; try { b = Z.sana(await D.zeno.carica(d.id)); } catch (e) { saltate++; return; }
      const calc = D.zeno.calcola(b), cols = U.ordina(Object.values(b.colonne).filter((c) => !c.eliminato));
      const pers = cols.filter((c) => c.tipo === 'persona'), st = calc.colonnaStato ? b.colonne[calc.colonnaStato] : null;
      Object.values(b.elementi).forEach((e) => {
        const cella = (c) => (b.celle[e.id + '|' + c.id] || {}).v;
        if (calc.elementi[e.id] === undefined || !pers.some((c) => (cella(c) || []).includes(io))) return;
        const s = Z.ics.scadenza(cella, cols);
        lista.push({ board: d.id, boardTitolo: d.titolo, elemento: e.id, nome: e.nome || 'Senza nome', padre: e.padre ? (b.elementi[e.padre] || {}).nome : null, gruppo: (b.gruppi[e.gruppo] || {}).nome || '',
          da: s ? s.da : null, scadenza: s ? s.a : null, fatto: calc.elementi[e.id] === 100, stato: st ? (st.opzioni || []).find((o) => o.id === cella(st)) : null });
      });
    }));
    return { lista, saltate };
  }
  async function mie(el) {
    el.innerHTML = '<div class="home"><div class="hhead"><div><p class="ey"><a href="#/">Board</a></p><h1>Le mie attività ' + N.Aiuto.i('mie') + '</h1></div><div class="acts"><label class="sw"><input type="checkbox" id="mfatti"><span>Mostra anche le completate</span></label><span id="mics" hidden><button class="btn" data-c="ics">' + ico('cal') + 'Nel calendario (.ics)</button>' + N.Aiuto.i('ics') + '</span></div></div><p class="mrisp" id="mrisp" role="status"></p><div id="mlist"><p class="muted">Carico...</p></div></div>';
    let dati; try { dati = await mieElenco(); } catch (e) { dati = null; if (U.$('#mlist', el)) U.$('#mlist', el).innerHTML = '<p class="vuoto muted">Non riesco a leggere le attività: ' + esc(e.message || 'riprova') + '</p>'; }
    if (!dati || !U.$('#mlist', el)) return;
    const lista = dati.lista, oggi = U.oggi(), sett = U.piuGiorni(oggi, 7), aperte = lista.filter((x) => !x.fatto);
    const ord = (l) => l.slice().sort((a, b) => String(a.scadenza || '9999').localeCompare(String(b.scadenza || '9999')) || String(a.nome).localeCompare(String(b.nome), 'it'));
    const parti = [['In ritardo', aperte.filter((x) => x.scadenza && x.scadenza < oggi)], ['Oggi', aperte.filter((x) => x.scadenza === oggi)], ['Prossimi 7 giorni', aperte.filter((x) => x.scadenza > oggi && x.scadenza <= sett)], ['Più avanti', aperte.filter((x) => x.scadenza > sett)], ['Senza data', aperte.filter((x) => !x.scadenza)]];
    const riga = (x) => '<a class="mrow" href="#/d/' + esc(encodeURIComponent(x.board)) + '" data-apri="' + esc(x.elemento) + '"><span class="ptx"><b>' + esc(x.nome) + '</b><small class="muted">' + esc(x.boardTitolo + ' - ' + (x.padre ? 'in ' + x.padre : x.gruppo)) + '</small></span>' + (x.stato ? '<span class="et" style="background:' + Z.colore(x.stato.colore) + '">' + esc(x.stato.nome) + '</span>' : '') + (x.scadenza ? Z.T.data.mostra(x.scadenza, null, null, x.fatto) : '') + '</a>';
    const sezione = (titolo, l, aperta) => l.length ? '<details class="mie"' + (aperta ? ' open' : '') + '><summary><h2 class="sez">' + titolo + ' <span class="cnt">' + l.length + '</span></h2></summary><div class="mlist">' + ord(l).map(riga).join('') + '</div></details>' : '';
    const disegna = () => {
      const fatti = U.$('#mfatti', el).checked, n = parti.map((p) => p[1].length), frasi = [];
      if (n[0]) frasi.push(n[0] + ' in ritardo'); if (n[1]) frasi.push(n[1] + ' per oggi'); if (n[2]) frasi.push(n[2] + ' nei prossimi 7 giorni');
      U.$('#mrisp', el).textContent = !lista.length ? '' : !aperte.length ? 'Tutte le tue attività sono completate.' : frasi.length ? frasi.join(', ') + '.' : 'Niente in ritardo e niente in scadenza nei prossimi 7 giorni.';
      U.$('#mlist', el).innerHTML = (parti.map((p) => sezione(p[0], p[1], true)).join('') + (fatti ? sezione('Completate', lista.filter((x) => x.fatto), true) : '') ||
        '<p class="vuoto muted">' + (lista.length ? 'Nessuna attività da completare.' : 'Nessuna attività assegnata a te. Compaiono qui gli elementi in cui sei tra gli owner, da tutte le board.') + '</p>') +
        (dati.saltate ? '<p class="muted small">' + (dati.saltate === 1 ? '1 board non è stata letta' : dati.saltate + ' board non sono state lette') + ' (offline o non raggiungibili): le sue attività qui mancano.</p>' : '');
    };
    disegna();
    U.$('#mics', el).hidden = !aperte.some((x) => x.scadenza);
    U.$('#mfatti', el).onchange = disegna;
    el.onclick = (e) => {
      const a = e.target.closest('[data-apri]'); if (a) { try { sessionStorage.setItem('zeno:apriEl', a.dataset.apri); } catch (er) { /* */ } }
      if (e.target.closest('[data-c="ics"]')) {
        const base = location.href.split('#')[0] + '#/d/';
        Z.ics.esporta(aperte.filter((x) => x.scadenza).map((x) => ({ id: x.board + '.' + x.elemento, titolo: x.nome, da: x.da, a: x.scadenza, url: base + x.board, note: 'Board: ' + x.boardTitolo + '\n' + (x.padre ? 'Elemento: ' + x.padre : 'Gruppo: ' + x.gruppo) + (x.stato ? '\nStato: ' + x.stato.nome : '') })), 'zeno');
      }
    };
  }

  /* backup: contenuto della board con gli allegati, ripristinabile come copia */
  async function esporta(d) {
    const b = await D.zeno.carica(d.id), file = {};
    for (const a of Object.values(b.allegati)) { if (!a.eliminato) { const u = await D.file.url(a.file).catch(() => null); if (u) file[a.file] = u; } }
    return { board: b, file };
  }
  async function importa(d, c) {
    const b = U.clone(c.board);
    for (const a of Object.values(b.allegati)) {
      if (c.file && c.file[a.file]) { const f = await D.file.carica(d.id, c.file[a.file], a.nome, a.tipo); a.file = f.id; } else a.eliminato = a.eliminato || U.ora();
    }
    await D.zeno.importa(d.id, b);
  }

  /* dati di prova (versione 4): board di Simo (titolare, quindi Admin) condivisa con Giulia (Editor) e Marco (Lettore), board di Giulia condivisa con Simo */
  async function semina({ D, entraCome, membro }) {
    for (const id of ['z-trasloco', 'z-blog']) { await N.KV.del('z:' + id); await D._mutaTab('documenti', (t) => { delete t[id]; }); await D._mutaTab('membri', (m) => { Object.keys(m).forEach((k) => { if (k.indexOf(id + '|') === 0) delete m[k]; }); }); }
    let og = 0;
    const g = (id, col, nome) => ({ t: 'crea', tab: 'gruppi', dati: { id, nome, colore: Z.COLORI[col], ordine: ++og } });
    const c = (id, nome, tipo, ordine, extra) => ({ t: 'crea', tab: 'colonne', dati: Object.assign({ id, nome, tipo, ordine }, extra || {}) });
    const e = (id, gr, nome, ordine, desc, padre) => ({ t: 'crea', tab: 'elementi', dati: Object.assign({ id, gruppo: gr, nome, ordine, descrizione: desc || '' }, padre ? { padre } : {}) });
    const v = (el, col, val) => ({ t: 'cella', el, col, v: val });
    const st = [{ id: 'da', nome: 'Da fare', colore: Z.COLORI[0] }, { id: 'in', nome: 'In corso', colore: Z.COLORI[1] }, { id: 'ok', nome: 'Fatto', colore: Z.COLORI[2], fatto: true }, { id: 'bl', nome: 'Bloccato', colore: Z.COLORI[3] }];
    const oggi = U.oggi(), gg = (n) => U.piuGiorni(oggi, n), per = (a, b) => ({ da: gg(a), a: gg(b) });

    entraCome('p-simo');
    const t = await D.documenti.crea('zeno', 'Trasloco', '', 'z-trasloco');
    await D.documenti.descrivi(t.id, 'Tutto quello che serve per il trasloco di dicembre, diviso per fasi.');
    await D.zeno.applica(t.id, [
      g('g-prima', 2, 'Prima del trasloco'), g('g-sett', 1, 'Settimana del trasloco'), g('g-dopo', 4, 'Dopo'),
      c('c-st', 'Stato', 'stato', 1, { opzioni: st, descrizione: 'Fatto conta come completato' }), c('c-chi', 'Owner', 'persona', 2), c('c-per', 'Periodo', 'timeline', 3), c('c-sc', 'Scadenza', 'data', 4),
      c('c-pri', 'Priorità', 'valutazione', 5), c('c-av', 'Avanzamento', 'avanzamento', 6, { descrizione: 'Calcolato dallo stato dei sotto-elementi' }), c('c-costo', 'Costo', 'numero', 7, { unita: '€' }),
      c('c-cat', 'Categoria', 'dropdown', 8, { opzioni: [{ id: 'casa', nome: 'Casa', colore: Z.COLORI[6] }, { id: 'doc', nome: 'Documenti', colore: Z.COLORI[4] }, { id: 'serv', nome: 'Servizi', colore: Z.COLORI[5] }] }),
      c('c-ric', 'Ricevuta', 'checkbox', 9), c('c-link', 'Link', 'link', 10),
      e('e1', 'g-prima', 'Preventivi ditte di trasloco', 1, 'Chiedere almeno tre preventivi, con e senza montaggio dei mobili.'), e('e2', 'g-prima', 'Disdetta contratto luce e gas', 2), e('e3', 'g-prima', 'Scatoloni e nastro adesivo', 3), e('e4', 'g-prima', 'Cambio di residenza', 4),
      e('e4a', 'g-prima', 'Modulo online', 1, '', 'e4'), e('e4b', 'g-prima', 'Visita dei vigili', 2, '', 'e4'),
      e('e5', 'g-sett', 'Smontare armadio camera', 1), e('e5a', 'g-sett', 'Svuotare cassetti', 1, '', 'e5'), e('e5b', 'g-sett', 'Smontare ante', 2, '', 'e5'), e('e5c', 'g-sett', 'Imballare ripiani', 3, '', 'e5'),
      e('e6', 'g-sett', 'Pulizia vecchia casa', 2), e('e7', 'g-sett', 'Lettura contatori', 3),
      e('e8', 'g-dopo', 'Attivazione internet', 1), e('e9', 'g-dopo', 'Aggiornare indirizzo in banca', 2), e('e10', 'g-dopo', 'Festa per gli amici', 3),
      v('e1', 'c-st', 'ok'), v('e1', 'c-chi', ['p-simo']), v('e1', 'c-per', per(-20, -6)), v('e1', 'c-sc', gg(-6)), v('e1', 'c-pri', 5), v('e1', 'c-cat', ['casa']), v('e1', 'c-ric', true), v('e1', 'c-costo', 1250.5),
      v('e2', 'c-st', 'in'), v('e2', 'c-chi', ['p-giulia']), v('e2', 'c-per', per(-4, 3)), v('e2', 'c-sc', gg(3)), v('e2', 'c-pri', 3), v('e2', 'c-cat', ['serv']),
      v('e3', 'c-st', 'ok'), v('e3', 'c-chi', ['p-simo']), v('e3', 'c-per', per(-10, -8)), v('e3', 'c-pri', 2), v('e3', 'c-costo', 48.9), v('e3', 'c-cat', ['casa']), v('e3', 'c-ric', true),
      v('e4', 'c-st', 'in'), v('e4', 'c-chi', ['p-simo']), v('e4', 'c-per', per(-3, 5)), v('e4', 'c-sc', gg(-1)), v('e4', 'c-pri', 4), v('e4', 'c-cat', ['doc']), v('e4', 'c-link', { url: 'https://www.anagrafenazionale.interno.it', testo: 'ANPR' }),
      v('e4a', 'c-st', 'ok'), v('e4a', 'c-chi', ['p-simo']), v('e4b', 'c-st', 'da'), v('e4b', 'c-chi', ['p-simo']), v('e4b', 'c-sc', gg(4)),
      v('e5', 'c-st', 'in'), v('e5', 'c-chi', ['p-simo', 'p-giulia']), v('e5', 'c-per', per(7, 9)), v('e5', 'c-sc', gg(9)), v('e5', 'c-pri', 3),
      v('e5a', 'c-st', 'ok'), v('e5a', 'c-chi', ['p-giulia']), v('e5b', 'c-st', 'in'), v('e5b', 'c-chi', ['p-simo']), v('e5c', 'c-st', 'da'),
      v('e6', 'c-st', 'bl'), v('e6', 'c-chi', ['p-giulia']), v('e6', 'c-per', per(10, 11)), v('e6', 'c-sc', gg(11)), v('e6', 'c-costo', 180), v('e6', 'c-pri', 2),
      v('e7', 'c-st', 'da'), v('e7', 'c-per', per(12, 12)), v('e7', 'c-sc', gg(12)), v('e7', 'c-cat', ['serv']), v('e7', 'c-pri', 1),
      v('e8', 'c-st', 'da'), v('e8', 'c-chi', ['p-simo']), v('e8', 'c-per', per(13, 16)), v('e8', 'c-sc', gg(15)), v('e8', 'c-cat', ['serv']), v('e8', 'c-costo', 29.9), v('e8', 'c-pri', 4),
      v('e9', 'c-chi', ['p-simo']), v('e9', 'c-cat', ['doc']), v('e9', 'c-per', per(14, 20)),
      v('e10', 'c-per', per(25, 25)), v('e10', 'c-pri', 1),
      { t: 'crea', tab: 'commenti', dati: { id: 'k1', elemento: 'e1', autore: 'p-simo', testo: 'Scelta la seconda ditta: comprende anche lo smontaggio della cucina.' } }
    ]);
    await membro(t.id, 'p-giulia', 'editor'); await membro(t.id, 'p-marco', 'lettore');
    entraCome('p-giulia');
    await D.zeno.applica(t.id, [{ t: 'crea', tab: 'commenti', dati: { id: 'k2', elemento: 'e6', autore: 'p-giulia', testo: 'Aspetto la conferma della data di consegna delle chiavi.' } }, { t: 'cella', el: 'e2', col: 'c-costo', v: 35 }]);
    const b = await D.documenti.crea('zeno', 'Idee per il blog', '', 'z-blog');
    await D.documenti.descrivi(b.id, 'Articoli in preparazione e già pubblicati.');
    await D.zeno.applica(b.id, [
      g('b-bozze', 1, 'Bozze'), g('b-pub', 2, 'Pubblicati'),
      c('b-st', 'Stato', 'stato', 1, { opzioni: [{ id: 'idea', nome: 'Idea', colore: Z.COLORI[0] }, { id: 'scr', nome: 'In scrittura', colore: Z.COLORI[1] }, { id: 'rev', nome: 'In revisione', colore: Z.COLORI[4] }, { id: 'pub', nome: 'Pubblicato', colore: Z.COLORI[2], fatto: true }] }),
      c('b-aut', 'Owner', 'persona', 2), c('b-data', 'Uscita', 'data', 3), c('b-par', 'Parole', 'numero', 4, { decimali: 0 }), c('b-av', 'Avanzamento', 'avanzamento', 5),
      e('b1', 'b-bozze', 'Dieci app semplici per organizzarsi', 1), e('b1a', 'b-bozze', 'Scaletta', 1, '', 'b1'), e('b1b', 'b-bozze', 'Prima stesura', 2, '', 'b1'), e('b1c', 'b-bozze', 'Immagini', 3, '', 'b1'),
      e('b2', 'b-bozze', 'Come preparare un viaggio leggero', 2), e('b3', 'b-pub', 'Perché scrivere a mano aiuta a ricordare', 1),
      v('b1', 'b-st', 'scr'), v('b1', 'b-aut', ['p-simo']), v('b1', 'b-data', gg(5)), v('b1', 'b-par', 900), v('b1a', 'b-st', 'pub'), v('b1b', 'b-st', 'scr'), v('b1c', 'b-st', 'idea'),
      v('b2', 'b-st', 'idea'), v('b2', 'b-aut', ['p-giulia']),
      v('b3', 'b-st', 'pub'), v('b3', 'b-aut', ['p-giulia']), v('b3', 'b-data', gg(-12)), v('b3', 'b-par', 1400)
    ]);
    await membro(b.id, 'p-simo', 'editor');
  }

  N.Shell.avvia({
    app: 'zeno', nome: 'zeno', titoloInVista: true, versioneSemina: 4, aiutoHome: 'board', guida: Z.GUIDA, motto: 'Board di lavoro semplici, da condividere con pochi collaboratori.', logo: LOGO, icoDoc: ico('table'),
    titoloHome: 'Board', nuovo: 'Nuova board', vuoto: 'Nessuna board. Creane una con "Nuova board".',
    azioniHome: '<a class="btn" href="#/p/mie">' + ico('check') + 'Le mie attività</a>',
    /* accesso di prova (nucleo 0.5): un pulsante per ruolo, riferito alla board di esempio "Trasloco" */
    profiliProva: [
      { ruolo: 'admin', utente: 'p-simo', icona: 'star', desc: 'Crea board, modifica, invita e gestisce i ruoli' },
      { ruolo: 'editor', utente: 'p-giulia', icona: 'edit', desc: 'Modifica, commenta, invita Editor e Lettori' },
      { ruolo: 'lettore', utente: 'p-marco', icona: 'eye', desc: 'Guarda, commenta ed esporta, senza modificare' }
    ],
    semina,
    sceltaNuovo: Z.partenze.sceltaNuovo, introHome: Z.partenze.introHome, decoraHome: Z.partenze.decoraHome, benvenuto: true,
    /* scelta: { titolo } per la board vuota, { modello, esempi } per un modello del catalogo, { copia } per una tua board */
    creaContenuto: async (d, scelta) => {
      scelta = scelta || {};
      if (scelta.copia) {
        try { await daCopia(d, scelta.copia); UI.toast('Board creata da una tua board: stato, owner e date ripartono da zero'); return; }
        catch (e) { console.warn(e); UI.toast('Non riesco a leggere la board di partenza: creo una board vuota', 'bad'); }
      } else if (scelta.modello) {
        try { await daCatalogo(d, scelta); return; }
        catch (e) { console.warn(e); UI.toast('Non riesco a preparare il modello: creo una board vuota', 'bad'); }
      }
      await D.zeno.applica(d.id, scheletro((e1, cp) => [{ t: 'cella', el: e1, col: cp, v: [N.Shell.utente.id] }]));
    },
    apri: (doc, el, shell) => Z.apriBoard(doc, el, shell),
    /* con il server, all'uscita e quando la sessione non c'è più: via dal dispositivo ricerca e filtri di ogni board, e le code rimaste
       vuote. Una coda che ha ancora scritture da mandare resta nella scheda: partono quando la stessa persona rientra */
    pulisci: () => {
      const chiavi = (st) => { const l = []; for (let i = 0; i < st.length; i++) l.push(st.key(i)); return l; };
      try { chiavi(localStorage).forEach((k) => { if (k.indexOf('zeno:v:') === 0) localStorage.removeItem(k); }); } catch (e) { /* */ }
      try { chiavi(sessionStorage).forEach((k) => { if (k.indexOf('zcoda:') !== 0) return; let c = null; try { c = JSON.parse(sessionStorage.getItem(k)); } catch (e) { c = null; } if (!Array.isArray(c) || !c.length) sessionStorage.removeItem(k); }); } catch (e) { /* */ }
    },
    pagine: { mie: { disegna: mie } },
    esportaContenuto: esporta, importaContenuto: importa
  });
})(window.N = window.N || {});

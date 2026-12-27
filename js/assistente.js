// su richiesta: arriva con il pannello dell'assistente (nucleo/assistente.js), non con la pagina
/* zeno - assistente: che cosa si manda a Claude di una board e come la sua proposta diventa gruppi, elementi e celle. Le persone (owner) e i link
   non partono. La proposta diventa un elenco di operazioni, mostrato nella bozza e ricalcolato sulla board com'è al momento di "Applica";
   "Annulla" rimette solo ciò che nel frattempo non è stato cambiato da altri */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, Z = N.Z, esc = U.esc, MAX = 300, NOME = 200, DATA = /^\d{4}-\d{2}-\d{2}$/;
  const lista = (v) => (Array.isArray(v) ? v.slice(0, MAX) : []), testo = (v, n) => (typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, n) : ''), nome = (v) => testo(v, NOME * 4).replace(/\s+/g, ' ').slice(0, NOME).trim(), quanti = (n, uno, tanti) => (n === 1 ? '1 ' + uno : n + ' ' + tanti);
  const valida = (d) => DATA.test(d) && !isNaN(Date.parse(d)) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d, chiave = (s) => String(s || '').trim().toLowerCase();
  /* le colonne su cui l'assistente scrive: lo stato della board, la prima Data (meglio se si chiama "Scadenza") e la prima Valutazione (meglio se "Priorità") */
  const colonne = (B) => { const l = B.colonne(), prima = (tipo, n) => l.find((c) => c.tipo === tipo && chiave(c.nome) === n) || l.find((c) => c.tipo === tipo); return { stato: l.find((c) => c.id === B.calc.colonnaStato) || prima('stato', 'stato'), scadenza: prima('data', 'scadenza'), priorita: prima('valutazione', 'priorità') }; };
  const NUOVE = { scadenza: ['Scadenza', 'data'], priorita: ['Priorità', 'valutazione'] };

  /* dalla risposta alle operazioni. veri: Map id breve -> id vero (elementi e gruppi mandati a Claude); crea: aggiunge le colonne che mancano;
     mandati: Map id vero -> l'elemento com'era alla richiesta. Ciò che nel frattempo qualcuno ha cambiato non si sovrascrive e non si elimina */
  Z.pianoAssistente = function (B, r, veri, crea, mandati) {
    const altrui = (e, k, v) => { const m = mandati && mandati.get(e.id); return !!m && (k === 'cella' ? JSON.stringify(m.celle[v]) !== JSON.stringify(B.cella(e.id, v)) : (m[k] || '') !== (e[k] || '')); };
    const vivo = (id) => { const e = id && B.dati.elementi[id]; return e && !e.eliminato && !(B.dati.gruppi[e.gruppo] || { eliminato: 1 }).eliminato ? e : null; }, vero = (k) => (typeof k === 'string' && veri.has(k) ? veri.get(k) : null);
    const ops = [], righe = [], manca = new Set(), col = colonne(B), st = new Map(), via = new Set(), oggi = U.oggi(), n = { gruppi: 0, nuovi: 0, modifiche: 0, via: 0, ordine: 0, passate: 0, statiIgnoti: 0, altrui: 0 }, nuoveCol = [];
    ((col.stato && col.stato.opzioni) || []).forEach((o) => { st.set(chiave(o.nome), o); });
    const colonna = (k) => { if (col[k]) return col[k]; manca.add(k); if (!crea) return null; const c = { id: U.uid(), nome: NUOVE[k][0], tipo: NUOVE[k][1], ordine: B.prossimoOrdine('colonne') + nuoveCol.length }; nuoveCol.push(c); return (col[k] = c); };
    /* celle: { stato, scadenza, priorita } dalla risposta. `ora` legge il valore di adesso: si scrive solo ciò che cambia; `no` dice se l'ha toccato un altro */
    const celle = (x, el, ora, dice, no) => {
      const ferma = (c) => { if (!c || !no || !no(c)) return false; n.altrui++; return true; };
      if (typeof x.stato === 'string' && x.stato.trim()) { const o = st.get(chiave(x.stato)); if (!o) n.statiIgnoti++; else if (ora(col.stato) !== o.id && !ferma(col.stato)) { ops.push({ t: 'cella', el, col: col.stato.id, v: o.id }); dice('stato', o); } }
      if (typeof x.scadenza === 'string' && valida(x.scadenza.trim())) { const d = x.scadenza.trim(), c = colonna('scadenza'); if (!c || (ora(c) !== d && !ferma(c))) { if (c) ops.push({ t: 'cella', el, col: c.id, v: d }); if (d < oggi) n.passate++; dice('scadenza', d, !c); } }
      if (Number.isInteger(x.priorita) && x.priorita >= 1 && x.priorita <= 5) { const c = colonna('priorita'); if (!c || (ora(c) !== x.priorita && !ferma(c))) { if (c) ops.push({ t: 'cella', el, col: c.id, v: x.priorita }); dice('priorita', x.priorita, !c); } }
    };
    /* eliminazioni: con l'elemento va via anche ciò che contiene */
    lista(r.elimina).forEach((k) => { const e = vivo(vero(k)); if (!e || via.has(e.id)) return; const tutto = [e].concat(e.padre ? [] : B.figli(e.id)); if (mandati && tutto.some((x) => !mandati.has(x.id) || altrui(x, 'nome') || altrui(x, 'descrizione'))) { n.altrui++; return; } tutto.forEach((x) => { if (!via.has(x.id)) { via.add(x.id); ops.push({ t: 'agg', tab: 'elementi', id: x.id, dati: { eliminato: U.ora() } }); } }); n.via++; righe.push({ g: e.gruppo, tipo: 'via', nome: e.nome, sotto: !!e.padre }); });
    /* gruppi: uno che si chiama come uno che c'è già non se ne aggiunge un altro */
    const gr = new Map(), ci = B.gruppi(), nomi = new Map(), gNuovi = {}; ci.forEach((g) => { nomi.set(chiave(g.nome), g.id); });
    const nuovoGruppo = (nm) => { const g = { id: U.uid(), nome: nm, colore: Z.COLORI[(ci.length + n.gruppi + 4) % Z.COLORI.length], ordine: B.prossimoOrdine('gruppi') + n.gruppi }; ops.push({ t: 'crea', tab: 'gruppi', dati: g }); n.gruppi++; gNuovi[g.id] = g; nomi.set(chiave(nm), g.id); return g.id; };
    lista(r.gruppi).forEach((x) => { const nm = nome(x && x.nome); if (!nm || typeof x.id !== 'string' || veri.has(x.id) || gr.has(x.id)) return; gr.set(x.id, nomi.get(chiave(nm)) || nuovoGruppo(nm)); });
    const gruppo = (k) => (gr.has(k) ? gr.get(k) : ci.some((g) => g.id === vero(k)) ? vero(k) : null), primo = () => (B.gruppi()[0] || {}).id || Object.keys(gNuovi)[0] || nuovoGruppo('Da fare');
    /* elementi nuovi: prima i principali, poi i sotto-elementi (un livello solo: il figlio di un figlio sta accanto a lui) */
    const nati = new Map(), ord = {}, dopo = (k, base) => { ord[k] = (ord[k] === undefined ? base() : ord[k]) + 1; return ord[k] - 1; }, nuovi = lista(r.nuovi).filter((x, i, l) => x && typeof x.id === 'string' && !veri.has(x.id) && !gr.has(x.id) && nome(x.nome) && l.findIndex((y) => y && y.id === x.id) === i);
    const padreDi = (x) => { let k = x.padre; for (let i = 0; i < 5 && k; i++) { const e = vivo(vero(k)); if (e) return e.padre || e.id; const y = nuovi.find((z) => z.id === k); if (!y || y === x) return null; if (!y.padre) return nati.get(y.id) || null; k = y.padre; } return null; };
    const nasce = (x, padre) => {
      const id = U.uid(), g = padre ? (nati.has('g' + padre) ? nati.get('g' + padre) : B.dati.elementi[padre].gruppo) : gruppo(x.gruppo) || primo(), riga = { g, tipo: 'nuovo', id, padre, nome: nome(x.nome), descrizione: testo(x.descrizione, 5000) }, dati = { id, gruppo: g, nome: riga.nome, descrizione: riga.descrizione, ordine: padre ? dopo('p' + padre, () => B.prossimoOrdine('elementi', (e) => e.padre === padre)) : dopo('g' + g, () => B.prossimoOrdine('elementi', (e) => e.gruppo === g && !e.padre)) };
      if (padre) dati.padre = padre; else { nati.set(x.id, id); nati.set('g' + id, g); } ops.push({ t: 'crea', tab: 'elementi', dati }); celle(x, id, () => undefined, (k, v, senza) => { riga[k] = v; if (senza) riga.senza = true; }); n.nuovi++; righe.push(riga);
    };
    nuovi.filter((x) => !x.padre).forEach((x) => nasce(x, null)); nuovi.filter((x) => x.padre).forEach((x) => { const p = padreDi(x); if (p && !via.has(p)) nasce(x, p); else if (!p) nasce(x, null); });
    /* modifiche */
    const visti = new Set(); lista(r.modifiche).forEach((x) => {
      const e = x && vivo(vero(x.id)); if (!e || via.has(e.id) || visti.has(e.id)) return; visti.add(e.id); const dati = {}, riga = { g: e.gruppo, tipo: 'cambia', id: e.id, nome: e.nome, sotto: !!e.padre }, nm = nome(x.nome), d = typeof x.descrizione === 'string' ? testo(x.descrizione, 200001) : null, prima = ops.length;
      if (nm && nm !== e.nome && altrui(e, 'nome')) n.altrui++; else if (nm && nm !== e.nome) { dati.nome = nm; riga.nuovoNome = nm; } if (d !== null && d.length <= 200000 && d !== (e.descrizione || '').trim()) if (altrui(e, 'descrizione')) n.altrui++; else { dati.descrizione = d; riga.descrizione = d; riga.conDescrizione = true; }
      const g = e.padre ? null : gruppo(x.gruppo); if (g && g !== e.gruppo && altrui(e, 'gruppo')) n.altrui++; else if (g && g !== e.gruppo) { dati.gruppo = g; dati.ordine = dopo('g' + g, () => B.prossimoOrdine('elementi', (y) => y.gruppo === g && !y.padre)); riga.va = (gNuovi[g] || B.dati.gruppi[g]).nome; B.figli(e.id).forEach((f) => { if (!via.has(f.id)) ops.push({ t: 'agg', tab: 'elementi', id: f.id, dati: { gruppo: g } }); });
        /* anche i sotto-elementi appena nati seguono il padre */ ops.forEach((o) => { if (o.t === 'crea' && o.tab === 'elementi' && o.dati.padre === e.id) o.dati.gruppo = g; }); righe.forEach((q) => { if (q.tipo === 'nuovo' && q.padre === e.id) q.g = g; }); }
      if (Object.keys(dati).length) ops.push({ t: 'agg', tab: 'elementi', id: e.id, dati }); let detto = false; celle(x, e.id, (c) => (c && B.dati.colonne[c.id] ? B.cella(e.id, c.id) : undefined), (k, v, senza) => { riga[k] = v; detto = true; if (senza) riga.senza = true; }, (c) => altrui(e, 'cella', c.id)); if (ops.length > prima || detto) { if (ops.length > prima) n.modifiche++; righe.push(riga); }
    });
    /* ordine: dentro ogni gruppo gli elementi indicati si scambiano i posti che già occupano */
    const mosso = new Set(ops.filter((o) => o.t === 'agg' && o.dati.gruppo).map((o) => o.id)), perG = {}; Array.from(new Set(lista(r.ordine).map(vero))).forEach((id) => { const e = vivo(id); if (e && !e.padre && !via.has(id) && !mosso.has(id)) (perG[e.gruppo] = perG[e.gruppo] || []).push(e); });
    Object.keys(perG).forEach((g) => { const l = perG[g], tutti = B.elementi(g).filter((e) => !via.has(e.id) && !mosso.has(e.id)), posti = tutti.filter((e) => l.includes(e)); if (l.length < 2 || l.every((e, i) => e === posti[i])) return; const k = l.slice(), fila = tutti.map((e) => (l.includes(e) ? k.shift() : e)), pari = new Set(tutti.map((e) => e.ordine)).size < tutti.length; const v = tutti.map((e) => +e.ordine || 0), min = Math.min(...v), passo = (Math.max(...v) + 1 - min) / tutti.length; fila.forEach((e, i) => { const o = pari ? min + i * passo : tutti[i].ordine; if (e.ordine !== o) ops.push({ t: 'agg', tab: 'elementi', id: e.id, dati: { ordine: o } }); }); n.ordine += l.length; righe.push({ g, tipo: 'ordine', l: l.map((e) => e.nome) }); });
    return { ops: nuoveCol.map((c) => ({ t: 'crea', tab: 'colonne', dati: c })).concat(ops), righe, n, gNuovi, manca: Array.from(manca), padri: Array.from(new Set(righe.filter((x) => x.padre).map((x) => x.padre))) };
  };
  /* operazioni che tornano indietro, campo per campo: il resto riprende il valore di prima, se è ancora come lo si era lasciato; ciò che è nato si
     elimina, a meno che qualcuno non l'abbia già cambiato o non ci abbia messo dentro altro. Si guarda dal fondo: prima i figli, poi i padri e i gruppi */
  function inverse(B, ops) {
    const nate = ops.filter((o) => o.t === 'crea'), nato = new Set(nate.map((o) => o.dati.id)), uguale = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b), scritte = new Map(ops.filter((o) => o.t === 'cella').map((o) => [o.el + '|' + o.col, o.v]));
    const passi = ops.filter((o) => o.t !== 'crea').map((o) => { if (o.t === 'cella') return nato.has(o.el) ? null : { t: 'cella', el: o.el, col: o.col, v: o.v, prima: B.cella(o.el, o.col) }; const e = B.dati[o.tab][o.id], prima = {}; Object.keys(o.dati).forEach((k) => { prima[k] = e[k] === undefined ? null : e[k]; }); return { t: 'agg', tab: o.tab, id: o.id, dati: o.dati, prima }; }).filter(Boolean).reverse();
    return () => {
      let resta = 0; const via = new Set(), sposta = new Map(), l = [], el = () => Object.values(B.dati.elementi).filter((e) => e && !e.eliminato && !via.has(e.id));
      passi.forEach((p) => {
        if (p.t === 'cella') { if (uguale(B.cella(p.el, p.col), p.v)) l.push({ t: 'cella', el: p.el, col: p.col, v: p.prima === undefined ? null : p.prima }); else resta++; return; }
        const e = B.dati[p.tab][p.id] || {}, dati = {}; Object.keys(p.dati).forEach((k) => { if (uguale(e[k], p.dati[k])) dati[k] = p.prima[k]; else resta++; }); if (dati.gruppo) sposta.set(p.id, dati.gruppo); if (Object.keys(dati).length) l.push({ t: 'agg', tab: p.tab, id: p.id, dati });
      });
      const vuoto = { elementi: (o) => !el().some((e) => e.padre === o.dati.id), gruppi: (o) => !el().some((e) => (sposta.get(e.id) || e.gruppo) === o.dati.id), colonne: (o) => !el().some((e) => { const v = B.cella(e.id, o.dati.id); return v !== undefined && v !== null && !uguale(v, scritte.get(e.id + '|' + o.dati.id)); }) };
      const intatto = (o) => { const e = B.dati[o.tab][o.dati.id]; return ['nome', 'descrizione'].every((k) => (e[k] || '') === (o.dati[k] || '')) && (o.tab !== 'elementi' || B.colonne().every((c) => uguale(B.cella(e.id, c.id), scritte.get(e.id + '|' + c.id)))); };
      nate.slice().reverse().forEach((o) => { const e = B.dati[o.tab][o.dati.id]; if (!e || e.eliminato) return; if (!vuoto[o.tab](o) || !intatto(o)) { resta++; return; } via.add(e.id); l.push({ t: 'agg', tab: o.tab, id: e.id, dati: { eliminato: U.ora() } }); });
      if (l.length) B.invia(l); if (resta) UI.toast('Alcune cose erano già cambiate: sono rimaste come sono');
    };
  }

  /* ---------- la bozza: che cosa nasce e che cosa cambia, gruppo per gruppo ---------- */
  const corto = (t, k) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return esc(s.length > k ? s.slice(0, k - 3) + '...' : s); }, etichetta = (o) => '<span class="et" style="background:' + Z.colore(o.colore) + '">' + esc(o.nome) + '</span>';
  function elenco(B, p, ordinata) {
    const oggi = U.oggi(), dati = (x) => [x.stato ? etichetta(x.stato) : '', x.scadenza ? 'Scadenza ' + U.data(x.scadenza) + (x.scadenza < oggi ? ' (già passata)' : '') : '', x.priorita ? 'Priorità ' + x.priorita + ' su 5' : ''].filter(Boolean).join(' '), vuoto = (x) => (x ? '<small>' + x + '</small>' : '');
    const nuova = (x) => '<li' + (x.padre ? ' class="sub"' : '') + '><b>' + esc(x.nome) + '</b>' + vuoto(corto(x.descrizione, 160)) + vuoto(dati(x)) + '</li>', gruppi = Array.from(new Set(Object.keys(p.gNuovi).concat(p.righe.map((x) => x.g)))), g0 = B.gruppi().map((g) => g.id); gruppi.sort((a, b) => (g0.indexOf(a) + 1 || 1e6) - (g0.indexOf(b) + 1 || 1e6));
    const h = gruppi.map((g) => {
      const l = p.righe.filter((x) => x.g === g), nati = l.filter((x) => x.tipo === 'nuovo'), righe = nati.filter((x) => !x.padre).flatMap((x) => [nuova(x)].concat(nati.filter((y) => y.padre === x.id).map(nuova))), figli = nati.filter((x) => x.padre && !nati.some((y) => y.id === x.padre));
      Array.from(new Set(figli.map((x) => x.padre))).forEach((k) => { righe.push('<li><span class="muted">In "' + corto(B.dati.elementi[k].nome, 80) + '"</span></li>'); figli.filter((x) => x.padre === k).forEach((x) => righe.push(nuova(x))); });
      l.filter((x) => x.tipo === 'cambia').forEach((x) => righe.push('<li>' + (x.nuovoNome ? '<s>' + corto(x.nome, 120) + '</s><br><b>' + esc(x.nuovoNome) + '</b>' : '<b>' + corto(x.nome, 200) + '</b>') + (x.conDescrizione ? vuoto(x.descrizione ? 'Descrizione: ' + corto(x.descrizione, 400) : 'Descrizione tolta') : '') + (x.va ? vuoto('Passa nel gruppo "' + esc(x.va) + '"') : '') + vuoto(dati(x)) + '</li>'));
      l.filter((x) => x.tipo === 'ordine').forEach((x) => righe.push('<li>Nuovo ordine<ol class="ass-ord">' + x.l.map((t) => '<li>' + corto(t, 80) + '</li>').join('') + '</ol></li>')); l.filter((x) => x.tipo === 'via').forEach((x) => righe.push('<li class="via"><s>' + corto(x.nome, 120) + '</s><small>Eliminato' + (x.sotto ? '' : ', con i suoi sotto-elementi') + '</small></li>'));
      return '<h4>' + esc((p.gNuovi[g] || B.dati.gruppi[g] || {}).nome || 'Senza gruppo') + (p.gNuovi[g] ? ' (gruppo nuovo)' : '') + '</h4>' + (righe.length ? '<ul class="ass-l">' + righe.join('') + '</ul>' : '');
    }).join('');
    const n = p.n, somma = [n.gruppi && quanti(n.gruppi, 'gruppo nuovo', 'gruppi nuovi'), n.nuovi && quanti(n.nuovi, 'elemento nuovo', 'elementi nuovi'), n.modifiche && quanti(n.modifiche, 'elemento modificato', 'elementi modificati'), n.ordine && quanti(n.ordine, 'elemento riordinato', 'elementi riordinati'), n.via && quanti(n.via, 'elemento eliminato', 'elementi eliminati')].filter(Boolean).join(', '), nomi = p.manca.map((k) => '"' + NUOVE[k][0] + '"');
    return '<p class="muted small ass-somma">' + (somma || 'Cambiano solo valori per cui manca la colonna') + '</p>' + h + (p.manca.length ? '<label class="sw ass-man"><input type="checkbox" name="colonne"' + (!B.elementi().length || !p.ops.length ? ' checked' : '') + '><span><b>Aggiungi ' + (nomi.length === 1 ? 'la colonna ' : 'le colonne ') + nomi.join(' e ') + '</b><small class="muted">La board non ' + (nomi.length === 1 ? 'l\'ha' : 'le ha') + ': senza, quei valori non si scrivono.</small></span></label>' : '') + (n.altrui ? '<p class="muted small">' + (n.altrui === 1 ? 'Una cosa è stata cambiata dopo la richiesta: resta' : n.altrui + ' cose sono state cambiate dopo la richiesta: restano') + ' com\'è adesso.</p>' : '') + (n.ordine && ordinata ? '<p class="muted small">La vista è ordinata per una colonna: il nuovo ordine si vede togliendo l\'ordinamento.</p>' : '');
  }

  /* ---------- l'adattatore per il pannello. x: { B, doc, titolo(), ed, scelti() (id selezionati), ordinata(), apri(ids dei padri) } ---------- */
  Z.assistente = ({ B, doc, titolo, ed, scelti, ordinata, apri }) => {
    let veri = new Map(), mandati = new Map(); const tutti = () => B.gruppi().flatMap((g) => B.elementi(g.id).flatMap((e) => [e].concat(B.figli(e.id)))), miei = () => { const s = new Set(scelti()); return tutti().filter((e) => s.has(e.id) || s.has(e.padre)); };
    /* valori delle altre colonne, come si leggono sullo schermo: mai le persone e i link */
    const altri = (e, usate) => { const o = {}; B.colonne().forEach((c) => { if (usate.includes(c.id) || ['persona', 'link', 'avanzamento'].includes(c.tipo)) return; const v = B.cella(e.id, c.id); if (Z.T[c.tipo].vuoto(v)) return; o[c.nome || Z.T[c.tipo].nome] = String(Z.T[c.tipo].csv(v, c, Z.ctx)).slice(0, 500); }); return o; };
    return {
      app: 'zeno', ed, doc: doc.id, compiti: ed ? [['proponi', 'Proponi'], ['riassumi', 'Riassumi']] : [['riassumi', 'Riassumi']],
      ambito: () => ({ selezione: scelti().length ? miei().length : 0, tutto: tutti().length, nome: 'Tutta la board' }),
      segnaposto: (c) => (c === 'proponi' ? 'Per esempio: le attività per aprire un nuovo ufficio, divise per fase, con i passaggi principali' : 'Per esempio: solo ciò che è in ritardo o che scade questa settimana'),
      esempi: (c) => (c !== 'proponi' ? [] : !tutti().length ? ['Le attività per organizzare un evento, divise per fase', 'Un piano per il lancio di un prodotto', 'La lista delle cose da fare per un trasloco'] : scelti().length ? ['Scomponi in sotto-elementi', 'Proponi delle scadenze', 'Metti in ordine di importanza'] : ['Che cosa manca? Aggiungi le attività', 'Proponi delle scadenze', 'Rendi i nomi più chiari']),
      leggi(c, soloSel) {
        const l = soloSel ? miei() : tutti(), col = colonne(B), brevi = new Map(); veri = new Map(); mandati = new Map(l.map((e) => [e.id, { nome: e.nome, descrizione: e.descrizione, gruppo: e.gruppo, celle: Object.fromEntries(Object.values(col).filter(Boolean).map((k) => [k.id, B.cella(e.id, k.id)])) }])); if (!l.length && c !== 'proponi') return { errore: 'La board non ha ancora elementi da riassumere' };
        B.gruppi().forEach((g, i) => { brevi.set(g.id, 'g' + (i + 1)); veri.set('g' + (i + 1), g.id); }); l.forEach((e, i) => { brevi.set(e.id, 'e' + (i + 1)); veri.set('e' + (i + 1), e.id); });
        const usate = Object.values(col).filter(Boolean).map((x) => x.id), stato = (e) => { const o = col.stato && (col.stato.opzioni || []).find((x) => x.id === B.cella(e.id, col.stato.id)); return o && o.nome; };
        const dato = (e) => { const n = { id: brevi.get(e.id), gruppo: brevi.get(e.gruppo) }, a = altri(e, usate); if (e.padre) { n.padre = brevi.get(e.padre) || ''; if (!n.padre) n.sottoElementoDi = (B.dati.elementi[e.padre] || {}).nome; } n.nome = e.nome; if (e.descrizione) n.descrizione = e.descrizione; const s = stato(e), d = col.scadenza && B.cella(e.id, col.scadenza.id), p = col.priorita && B.cella(e.id, col.priorita.id); if (s) n.stato = s; if (B.fatto(e.id)) n.completato = true; if (d) n.scadenza = d; if (p) n.priorita = p; if (Object.keys(a).length) n.altro = a; return n; };
        const contenuto = { titolo: titolo(), parte: soloSel ? 'solo gli elementi selezionati' : 'tutta la board', gruppi: B.gruppi().map((g) => ({ id: brevi.get(g.id), nome: g.nome })), stati: ((col.stato && col.stato.opzioni) || []).map((o) => o.nome), elementi: l.map(dato) };
        return JSON.stringify(contenuto).length > 140000 ? { errore: 'C\'è troppo contenuto per una richiesta sola: seleziona una parte degli elementi' } : { contenuto, n: l.length };
      },
      bozza(c, r) {
        if (c === 'riassumi') return null; const p = Z.pianoAssistente(B, r, veri, false, mandati), vuota = !p.ops.length && !p.manca.length;
        return { vuota, html: vuota ? '<p class="muted">La board resta com\'è.</p>' : elenco(B, p, ordinata()), applica(el) {
          const k = el.querySelector('[name=colonne]'), q = Z.pianoAssistente(B, r, veri, !!(k && k.checked), mandati); if (!q.ops.length) { if (q.manca.length) { UI.toast('Senza la colonna non c\'è nulla da scrivere: spunta "Aggiungi"'); return null; } throw new Error('Nel frattempo la board è cambiata: non c\'è più nulla da applicare'); }
          const indietro = inverse(B, q.ops); apri(q.padri); B.invia(q.ops); return { testo: 'Proposta applicata', annulla: indietro };
        } };
      },
      riassunto: null
    };
  };
})(window.N = window.N || {});

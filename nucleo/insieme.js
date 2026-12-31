/* nucleo - iris + zeno: la pagina dei documenti collegati (#/p/insieme), gli avvisi di accesso e "Chiedi accesso". Uguale nelle due app.
   I gruppi non si creano: sono i documenti uniti da almeno un legame vivo, tra quelli che la persona può aprire. Nessun accesso si allarga
   da solo: gli avvisi dicono chi non può aprire che cosa, perché, e propongono un ruolo; decide sempre una persona */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, D = N.D, esc = U.esc, ico = UI.ico, S = () => N.Shell;
  const Insieme = N.Insieme = {};
  const NOMI = { iris: 'iris', zeno: 'zeno' }, DOC = { iris: ['lavagna', 'lavagne'], zeno: ['board', 'board'] };
  /* i marchi delle due app nella versione piatta, per le misure fino a 32 px; quella in rilievo, per le misure grandi, è img/marchio.svg */
  const FORME = { iris: '<path fill="#0E1D2A" d="M41 0H46.08C57.55 0 64 6.45 64 17.92V23H41z"/><path fill="#0E1D2A" d="M0 41V46.08C0 57.55 6.45 64 17.92 64H23V41z"/><path fill="#F2A64B" d="M0 17.92C0 6.45 6.45 0 17.92 0H42.67V42.67H0z"/><path fill="#58B9A8" d="M21.33 32.85C21.33 25.48 25.48 21.33 32.85 21.33H64V46.08C64 57.55 57.55 64 46.08 64H21.33z"/><path fill="#FFF4DE" d="M21.33 32.85C21.33 25.48 25.48 21.33 32.85 21.33H42.67V31.15C42.67 38.52 38.52 42.67 31.15 42.67H21.33z"/>',
    zeno: '<path fill="#0E1D2A" d="M0 17H64V47H0z"/><path fill="#F2A64B" d="M0 17.92C0 6.45 6.45 0 17.92 0H46.08C51.67 0 56.07 1.53 59.11 4.44L45 18H0z"/><path fill="#58B9A8" d="M64 46.08C64 57.55 57.55 64 46.08 64H17.92C12.33 64 7.93 62.47 4.89 59.56L19 46H64z"/><path fill="#FFF4DE" d="M59.11 4.44C62.31 7.48 64 12.04 64 17.92V18L24.18 46L4.89 59.56C1.69 56.52 0 51.96 0 46.08V46L39.82 18z"/>' };
  Insieme.logo = (app) => '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true">' + FORME[app] + '</svg>';
  /* il marchio di un'app, piccolo: dice da quale delle due arriva una cosa */
  Insieme.marchio = (app) => '<svg class="mk" viewBox="0 0 64 64" role="img" aria-label="' + (NOMI[app] || '') + '">' + (FORME[app] || '') + '</svg>';
  const quanti = (n, app) => n + ' ' + DOC[app][n === 1 ? 0 : 1];
  const voce = (n, uno, tanti) => (n === 1 ? '1 ' + uno : n + ' ' + tanti);

  /* ---------- modelli a coppie: template di iris e modelli di zeno che nascono insieme ---------- */
  Insieme.COPPIE = [
    { famiglia: 'retrospettiva', variante: 'bma', nomeTemplate: 'Retrospettiva', modello: 'azioni', nomeModello: 'Azioni' },
    { famiglia: 'riunione', variante: 'agenda', nomeTemplate: 'Riunione', modello: 'riunioni', nomeModello: 'Riunioni e azioni' },
    { famiglia: 'sprintdesign', variante: 'base', nomeTemplate: 'Design sprint', modello: 'progetto', nomeModello: 'Progetto a fasi' },
    { famiglia: 'brainstorming', variante: 'domanda', nomeTemplate: 'Brainstorming', modello: 'segnalazioni', nomeModello: 'Segnalazioni' }
  ];
  /* i template di iris da cui può partire la lavagna collegata a un'attività: '' è la lavagna vuota */
  Insieme.PARTENZE = [['', 'Vuota'], ['brainstorming/domanda', 'Brainstorming'], ['matrice/procontro', 'Pro e contro'], ['matrice/impatto', 'Impatto e sforzo'], ['mappa/radiale', 'Mappa mentale'], ['riunione/agenda', 'Riunione'], ['roadmap/opp', 'Roadmap'], ['perche/base', '5 perché']];
  /* "Retrospettiva di dicembre" ha per gemella "Azioni di dicembre"; un titolo libero resta riconoscibile in coda */
  Insieme.titoloGemello = (titolo, da, a) => { const t = String(titolo || '').trim(); return (t.toLowerCase().indexOf(da.toLowerCase()) === 0 ? a + t.slice(da.length) : a + ' - ' + t).slice(0, 200); };

  /* ---------- "Non hai accesso" ---------- */
  /* la richiesta arriva agli Admin del documento, dentro l'app: nessuna email */
  Insieme.chiedi = async (docId, b) => {
    if (b) b.disabled = true;
    try { await D.accessi.chiedi(docId); if (b) b.textContent = 'Richiesta inviata'; UI.toast('Richiesta inviata agli Admin del documento'); return true; }
    catch (e) { if (b) b.disabled = false; if (e.codice === 'esiste') UI.toast('Hai già accesso: ricarica la pagina'); else UI.errore(e); return false; }
  };
  /* app: quella del documento che non si apre. testo: che cosa si stava facendo */
  Insieme.senzaAccesso = (docId, app, testo) => {
    const w = UI.modale('<h2>Non hai accesso</h2><p class="muted">' + esc(testo || 'Questo collegamento porta a ' + (app === 'iris' ? 'una lavagna di iris' : 'una board di zeno') + ' a cui non hai accesso.') + ' Puoi chiederlo a chi la gestisce: riceverà la richiesta dentro l\'app.</p><div class="azioni"><button class="btn" data-x>Chiudi</button><button class="btn pri" data-chiedi>Chiedi accesso</button></div>', { classe: 'stretta' });
    w.el.querySelector('[data-chiedi]').onclick = (e) => Insieme.chiedi(docId, e.currentTarget);
    return w;
  };
  /* la pagina di un documento che non si può aprire */
  Insieme.chiuso = (el, docId) => {
    const app = S().cfg.app;
    el.innerHTML = '<div class="home"><div class="vuoto chiuso"><h1>Non hai accesso</h1><p class="muted">' + (app === 'iris' ? 'Questa lavagna' : 'Questa board') + ' non è condivisa con te. Puoi chiedere l\'accesso a chi la gestisce.</p><div class="azioni"><a class="btn" href="#/">Pagina iniziale</a><button class="btn pri" data-chiedi>Chiedi accesso</button></div></div></div>';
    el.querySelector('[data-chiedi]').onclick = (e) => Insieme.chiedi(docId, e.currentTarget);
  };

  /* ---------- avvisi e richieste ---------- */
  const chi = (p, px) => UI.avatar(p, px || 28), tit = (d) => '"' + d.titolo + '"';
  const rigaAvviso = (a, i) => '<div class="acc-r" data-i="' + i + '">' + chi(a.persona) + '<span class="ptx"><b>' + esc(a.persona.nome) + ' non è in ' + esc(tit(a.documento)) + '</b><small class="muted">' + esc(a.perche) + '</small></span><span class="acc-az"><button class="btn sm pri" data-acc="invita">Invita come ' + UI.ruolo(a.ruolo) + '</button><button class="btn sm" data-acc="ignora">Ignora</button></span></div>';
  const rigaRichiesta = (r, i) => '<div class="acc-r" data-i="' + i + '">' + chi(r.persona) + '<span class="ptx"><b>' + esc(r.persona.nome) + ' chiede accesso a ' + esc(tit(r.documento)) + '</b><small class="muted">' + esc(r.persona.email + ' - ' + U.fa(r.il)) + '</small></span><span class="acc-az"><button class="btn sm pri" data-ric="editor">Accetta come Editor</button><button class="btn sm" data-ric="lettore">Come Lettore</button><button class="btn sm" data-ric="">Rifiuta</button></span></div>';
  /* il riquadro "Accessi da sistemare": prima le richieste, poi gli avvisi "Serve", poi quelli "Facoltativo", chiusi. dopo: chiamata a ogni scelta */
  function riquadro(el, richieste, avvisi, dopo) {
    const serve = avvisi.filter((a) => a.tipo === 'serve'), fac = avvisi.filter((a) => a.tipo !== 'serve'); if (!richieste.length && !avvisi.length) { el.innerHTML = ''; return; }
    const parte = (l, base, r) => l.map((x) => r(x, base.indexOf(x))).join('');
    el.innerHTML = '<section class="acc' + (richieste.length || serve.length ? '' : ' solo-f') + '" aria-label="Accessi da sistemare">' + (richieste.length ? '<h3>Richieste di accesso</h3><div data-l="r">' + parte(richieste, richieste, rigaRichiesta) + '</div>' : '') +
      (serve.length || fac.length ? '<h3>Accessi da sistemare ' + S().i('accessi') + '</h3>' : '') + (serve.length ? '<div data-l="a"><p class="acc-t"><span class="chip serve">Serve</span></p>' + parte(serve, avvisi, rigaAvviso) + '</div>' : '') +
      (fac.length ? '<details' + (serve.length || richieste.length ? '' : ' open') + ' data-l="a"><summary><span class="chip">Facoltativo</span> <span>' + voce(fac.length, 'persona in un documento collegato', 'persone nei documenti collegati') + '</span></summary>' + parte(fac, avvisi, rigaAvviso) + '</details>' : '') + '</section>';
    el.onclick = async (e) => {
      const b = e.target.closest('[data-acc], [data-ric]'); if (!b) return; const riga = b.closest('.acc-r'), l = b.closest('[data-l]').dataset.l === 'r' ? richieste : avvisi, x = l[+riga.dataset.i];
      riga.querySelectorAll('button').forEach((q) => { q.disabled = true; });
      try {
        if (b.dataset.acc === 'invita') { const r = await D.accessi.invita(x.documento.id, x.persona.id, x.ruolo); UI.toast(r.diretto ? x.persona.nome + ' ora è in ' + tit(x.documento) : 'Invito mandato a ' + x.persona.nome); }
        else if (b.dataset.acc === 'ignora') await D.accessi.ignora(x.documento.id, x.persona.id, x.tipo);
        else { await D.accessi.rispondi(x.documento.id, x.persona.id, b.dataset.ric); UI.toast(b.dataset.ric ? x.persona.nome + ' ora è in ' + tit(x.documento) : 'Richiesta rifiutata'); }
        l.splice(l.indexOf(x), 1); riquadro(el, richieste, avvisi, dopo); Insieme.segnala(true); if (dopo) dopo(b.dataset.acc === 'ignora' ? 'ignora' : 'cambia');
      } catch (er) { riga.querySelectorAll('button').forEach((q) => { q.disabled = false; }); UI.errore(er); }
    };
  }
  /* solo chi può invitare vede avvisi e richieste: per gli altri gli elenchi arrivano vuoti. Un errore qui non ferma la pagina che li ospita */
  const leggi = async (docId) => { const [a, r] = await Promise.all([D.accessi.avvisi(docId || '').catch(() => []), D.accessi.richieste(docId || '').catch(() => [])]); return { avvisi: a, richieste: r }; };
  /* dentro la finestra Condividi di un documento */
  Insieme.monta = async (el, docId, dopo) => { if (!S().collegate() || !D.accessi) return; const x = await leggi(docId); if (el.isConnected) riquadro(el, x.richieste, x.avvisi, dopo); };
  /* il legame di un documento appena creato per questo: se non riesce, il documento nuovo (`nato`) non resta in giro da solo */
  Insieme.lega = async (tipo, lavagna, board, elemento, nato) => { try { return await D.legami.crea(tipo, lavagna, board, [{ oggetto: '', elemento: elemento || '' }]); } catch (e) { try { await D.documenti.elimina(nato); await D.documenti.distruggi(nato); } catch (x) { /* resta nel cestino */ } throw e; } };
  /* appena nasce un legame: se a qualcuno manca un accesso che gli serve, lo si dice subito a chi può rimediare. Si conclude quando la finestra si chiude */
  Insieme.dopoLegame = async (docId) => {
    const a = (await D.accessi.avvisi(docId).catch(() => [])).filter((x) => x.tipo === 'serve'); Insieme.segnala(true); if (!a.length || !S().doc) return;
    return new Promise((fine) => { const w = UI.modale('<h2>Accessi da sistemare</h2><p class="muted">Il collegamento c\'è. Qualcuno però non può aprire il documento collegato: scegli se invitarlo.</p><div data-el></div><div class="azioni"><button class="btn" data-x>Chiudi</button></div>', { classe: 'media', chiusa: fine });
      const el = w.el.querySelector('[data-el]'); riquadro(el, [], a, () => { if (!a.length) w.chiudi(); }); });
  };
  /* il segno sulla barra: su "Condividi" per il documento aperto, su "iris + zeno" per tutti. Si rilegge al più ogni due minuti, prima se si apre un altro documento */
  let letto = 0, di = '', dove = '', ultimo = { avvisi: [], richieste: [] }, inCorso = null, poi = 0;
  const mostraSegni = () => {
    const doc = S().doc, conta = (f) => ultimo.richieste.filter(f).length + ultimo.avvisi.filter((a) => a.tipo === 'serve' && f(a)).length, tutti = conta(() => true), qui = doc ? conta((x) => x.documento.id === doc.id || (x.da && x.da.id === doc.id)) : 0;
    const c = U.$('#top [data-c=condividi]'), s = U.$('#selapp [data-pos=insieme]'); if (c) { c.classList.toggle('punto', !!qui); c.title = qui ? 'Accessi da sistemare' : ''; } if (s) { s.classList.toggle('punto', !!tutti); s.title = tutti ? 'Accessi da sistemare' : ''; } Insieme.daSistemare = tutti;
  };
  Insieme.segnala = async (ora) => {
    if (!S().utente || S().ospite || !S().collegate()) return; if (di !== S().utente.id) { di = S().utente.id; letto = 0; ultimo = { avvisi: [], richieste: [] }; } mostraSegni(); const qui = (S().doc || {}).id || '', altro = !!qui && qui !== dove; dove = qui; const da = Date.now() - letto; if (!ora && da < (altro ? 3000 : 120000)) { /* un altro documento, ma si è appena letto: si rilegge tra poco, non mai */ if (altro && !poi) poi = setTimeout(() => { poi = 0; Insieme.segnala(true); }, 3000 - da); return; } if (inCorso) return inCorso; letto = Date.now();
    inCorso = leggi('').then((x) => { ultimo = x; mostraSegni(); }).catch(() => { /* i segni sono un di più */ }).then(() => { inCorso = null; }); return inCorso;
  };
  D.on((m) => { if (m && m.cosa === 'richieste') Insieme.segnala(true); });

  /* ---------- la pagina ---------- */
  /* componenti connesse: ogni gruppo con i suoi documenti (dal più collegato), i suoi legami riuniti per coppia e il nome */
  Insieme.gruppi = (legami, nomi) => {
    const doc = new Map(), capo = new Map(), radice = (x) => { while (capo.get(x) !== x) x = capo.get(x); return x; };
    const metti = (d, app) => { if (!doc.has(d.id)) { doc.set(d.id, { id: d.id, app, titolo: d.titolo || 'Senza titolo', n: 0 }); capo.set(d.id, d.id); } doc.get(d.id).n++; };
    legami.forEach((g) => { metti(g.lavagna, 'iris'); metti(g.board, 'zeno'); capo.set(radice(g.lavagna.id), radice(g.board.id)); });
    const gr = new Map(); doc.forEach((d) => { const r = radice(d.id); if (!gr.has(r)) gr.set(r, { docs: [], coppie: new Map() }); gr.get(r).docs.push(d); });
    legami.forEach((g) => { const c = gr.get(radice(g.board.id)).coppie, k = g.lavagna.id + '|' + g.board.id; if (!c.has(k)) c.set(k, { a: doc.get(g.lavagna.id), b: doc.get(g.board.id), legami: [] }); c.get(k).legami.push(g); });
    const piu = (x, y) => y.n - x.n || x.titolo.localeCompare(y.titolo, 'it') || (x.id < y.id ? -1 : 1);
    return Array.from(gr.values()).map((g) => {
      const docs = g.docs.sort(piu), dato = (nomi || []).find((n) => docs.some((d) => d.id === n.documento));
      return { docs, nome: dato ? dato.nome : docs[0].titolo, dato: dato ? dato.documento : '', coppie: Array.from(g.coppie.values()).map((c) => { const l = [c.a, c.b].sort(piu); return { da: l[0], a: l[1], legami: c.legami }; }).sort((x, y) => y.legami.length - x.legami.length || x.da.titolo.localeCompare(y.da.titolo, 'it')) };
    }).sort((x, y) => y.docs.length - x.docs.length || x.nome.localeCompare(y.nome, 'it'));
  };
  /* il motivo di ogni coppia, in parole */
  Insieme.motivo = (legami) => {
    const di = (t) => legami.filter((g) => g.tipo === t), out = [], c = di('coppia').length, l = di('lavagna'), el = l.filter((g) => g.elemento).length, p = di('postit').length, v = di('voto').length, s = di('scheda').length;
    if (c) out.push('gemelle'); if (l.length > el) out.push('lavagna collegata alla board'); if (el) out.push(el === 1 ? 'lavagna collegata a un elemento' : 'lavagna collegata a ' + el + ' elementi');
    if (p) out.push(voce(p, 'post-it collegato', 'post-it collegati')); if (v) out.push(voce(v, 'priorità dai voti', 'priorità dai voti')); if (s) out.push(voce(s, 'scheda viva', 'schede vive'));
    return out.join(', ');
  };
  const pillola = (d) => '<a class="pil" href="' + esc(S().linkDoc(d.app, d.id)) + '" data-doc="' + esc(d.id) + '">' + Insieme.marchio(d.app) + '<span class="pil-t">' + esc(d.titolo) + '</span>' + (d.app === 'zeno' ? '<b class="pil-p mono" data-perc="' + esc(d.id) + '"></b>' : '') + '</a>';
  const contenuto = (g) => { const b = g.docs.filter((d) => d.app === 'zeno').length, l = g.docs.length - b; return [b ? quanti(b, 'zeno') : '', l ? quanti(l, 'iris') : ''].filter(Boolean).join(', '); };
  const schedaGruppo = (g, i) => '<article class="gru" data-g="' + i + '"><header><h2>' + esc(g.nome) + '</h2><small class="muted">' + contenuto(g) + '</small><span class="sp"></span><button class="ib0" data-nome aria-label="Cambia nome al gruppo" title="Cambia nome al gruppo">' + ico('edit') + '</button></header><div class="pils">' + g.docs.map(pillola).join('') + '</div><p class="ey">Legami</p><ul class="lega">' +
    g.coppie.map((c) => '<li><span><b>' + esc(c.da.titolo) + '</b> con <b>' + esc(c.a.titolo) + '</b>: ' + esc(Insieme.motivo(c.legami)) + '</span></li>').join('') + '</ul><div data-acc></div></article>';
  Insieme.pagina = async (el, Shell) => {
    const sta = () => el.isConnected && Shell.rotta().r === 'p' && Shell.rotta().id === 'insieme';
    el.innerHTML = '<div class="home insieme"><div class="hhead"><div><p class="ey">iris + zeno</p><h1>Documenti collegati ' + Shell.i('insieme') + '</h1></div></div><div data-ric></div><div data-corpo><p class="muted">Carico...</p></div></div>';
    const corpo = el.querySelector('[data-corpo]'), ric = el.querySelector('[data-ric]'), perc = new Map(); let firma = '';
    const carica = async (zitto) => {
      let x; try { x = await Promise.all([D.legami.tutti(), D.documenti.elenca('zeno'), D.documenti.elenca('iris'), leggi('')]); } catch (e) { if (!zitto && sta()) corpo.innerHTML = '<p class="vuoto muted">Non riesco a leggere i documenti: ' + esc(e.message || 'riprova') + '</p>'; return; }
      if (!sta()) return; const [t, zeno, iris, acc] = x, gruppi = Insieme.gruppi(t.legami, t.nomi), dentro = new Set(gruppi.flatMap((g) => g.docs.map((d) => d.id)));
      const soli = zeno.concat(iris).filter((d) => !d.eliminato && !dentro.has(d.id)).sort((a, b) => String(b.modificato).localeCompare(String(a.modificato))), f = JSON.stringify([gruppi.map((g) => [g.nome, g.docs, g.coppie.map((c) => c.legami.length)]), soli.map((d) => [d.id, d.titolo]), acc]); if (zitto && f === firma) return; firma = f;
      corpo.innerHTML = (gruppi.length ? '<div class="grus">' + gruppi.map(schedaGruppo).join('') + '</div>' : '<p class="vuoto muted">Ancora nessun documento collegato. I gruppi nascono da soli quando mandi post-it a zeno tenendoli collegati, apri la lavagna di un\'attività, inserisci una scheda viva o crei due documenti gemelli.</p>') +
        (soli.length ? '<section class="solitari"><p class="ey">Senza collegamenti</p><div class="pils">' + soli.slice(0, 30).map((d) => pillola({ id: d.id, app: d.app, titolo: d.titolo })).join('') + (soli.length > 30 ? '<button class="btn sm" data-tutti>Mostra gli altri ' + (soli.length - 30) + '</button>' : '') + '</div></section>' : '') +
        (gruppi.length ? '<p class="muted small nota-g">Togliendo l\'ultimo legame il documento torna tra quelli senza collegamenti. Il nome del gruppo viene dal documento più collegato e si può cambiare: lo vedi solo tu.</p>' : '');
      riquadro(ric, acc.richieste, [], () => carica(true));
      U.$$('.gru', corpo).forEach((s, i) => { const ids = new Set(gruppi[i].docs.map((d) => d.id)); riquadro(s.querySelector('[data-acc]'), [], acc.avvisi.filter((a) => ids.has(a.documento.id)), (c) => { if (c === 'cambia') carica(true); }); });
      const scrivi = () => perc.forEach((p, id) => U.$$('[data-perc]', corpo).forEach((b) => { if (b.dataset.perc === id) { b.textContent = Math.round(p.percentuale) + '%'; b.title = p.completati + ' di ' + p.totali + ' completati'; } })); scrivi();
      corpo.onclick = async (e) => {
        if (e.target.closest('[data-tutti]')) { e.target.closest('[data-tutti]').outerHTML = soli.slice(30).map((d) => pillola({ id: d.id, app: d.app, titolo: d.titolo })).join(''); return; }
        const b = e.target.closest('[data-nome]'); if (!b) return; const g = gruppi[+b.closest('.gru').dataset.g], n = await UI.chiedi('Nome del gruppo', g.nome, 'Nome (vuoto: torna quello del documento più collegato)'); if (n === null) return;
        try { if (!n.trim()) { for (const q of t.nomi.filter((v) => g.docs.some((d) => d.id === v.documento))) await D.legami.nome(q.documento, ''); } else await D.legami.nome(g.dato || g.docs[0].id, n.trim()); carica(true); } catch (er) { UI.errore(er); }
      };
      /* l'avanzamento delle board arriva dopo, poche per volta: la pagina non lo aspetta */
      const coda = gruppi.flatMap((g) => g.docs.filter((d) => d.app === 'zeno')).slice(0, 40), uno = async () => { while (coda.length && sta()) { const d = coda.shift(); try { const s = await D.zeno.schede(d.id, [], U.oggi()); if (s.board.totali) { perc.set(d.id, s.board); scrivi(); } } catch (e) { /* la pillola resta senza percentuale */ } } }; uno(); uno(); uno();
    };
    await carica();
    /* chi torna sulla pagina la ritrova aggiornata; quando la si lascia gli ascolti si staccano da soli */
    const torna = () => { if (!sta()) { document.removeEventListener('visibilitychange', torna); clearInterval(giro); via(); return; } if (!document.hidden) carica(true); }, via = D.on((m) => { if (!sta()) return torna(); if (m && ['legami', 'richieste', 'membri', 'documenti'].includes(m.cosa)) carica(true); }), giro = setInterval(torna, 60000); /* qui non c'è un documento aperto: le novità si chiedono */
    document.addEventListener('visibilitychange', torna);
  };
})(window.N = window.N || {});

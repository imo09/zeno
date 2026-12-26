/* nucleo - guscio comune alle due app: accesso, pagina iniziale, profilo, rubrica, condivisione,
   presenza, stato di sincronizzazione, backup, tema */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, D = N.D, esc = U.esc, ico = UI.ico;
  const TAB = U.uid().slice(0, 8);

  /* stato di sincronizzazione (punto 281): sincronizzato, in attesa, offline */
  const Sync = {
    offline: false, attesa: 0, asc: [],
    imposta(o) { Object.assign(Sync, o); Sync.asc.forEach((f) => f()); Shell.disegnaStato && Shell.disegnaStato(); },
    on(f) { Sync.asc.push(f); }
  };

  /* presenza (punto 169): chi ha aperto lo stesso documento, tramite il canale tra schede */
  const Pres = {
    doc: null, altri: {}, timer: null,
    entra(doc) { Pres.esci(); Pres.doc = doc; Pres.batti(); Pres.timer = setInterval(Pres.batti, 4000); },
    esci() { if (Pres.doc) N.Canale.invia({ t: 'pres', doc: Pres.doc, tab: TAB, via: true }); clearInterval(Pres.timer); Pres.doc = null; Pres.altri = {}; Shell.disegnaPres(); },
    batti() { if (!Pres.doc || Sync.offline || !Shell.utente) return; const u = Shell.utente; N.Canale.invia({ t: 'pres', doc: Pres.doc, tab: TAB, u: { id: u.id, nome: u.nome || u.email, avatar: u.avatar }, ts: Date.now() }); Pres.pulisci(); },
    ricevi(m) {
      if (m.t !== 'pres' || m.doc !== Pres.doc || m.tab === TAB || Sync.offline) return;
      if (m.via) delete Pres.altri[m.tab]; else { const nuovo = !Pres.altri[m.tab]; Pres.altri[m.tab] = { u: m.u, ts: Date.now() }; if (nuovo) Pres.batti(); }
      Shell.disegnaPres();
    },
    pulisci() { const t = Date.now(); let c = false; Object.keys(Pres.altri).forEach((k) => { if (t - Pres.altri[k].ts > 11000) { delete Pres.altri[k]; c = true; } }); if (c) Shell.disegnaPres(); },
    persone() { const o = {}; Object.values(Pres.altri).forEach((x) => { if (x.u && x.u.id !== (Shell.utente || {}).id) o[x.u.id] = x.u; }); return Object.values(o); }
  };

  const GIORNI_BACKUP = 7, PRIMI = 8; /* promemoria di backup dopo tanti giorni; elenchi: i primi tanti, poi "Altri N" */
  const quanti = (n) => (n === 1 ? '1 documento' : n + ' documenti');
  const mem = (st, k, v) => { try { if (v === undefined) return st.getItem(k); if (v === null) st.removeItem(k); else st.setItem(k, v); } catch (e) { /* */ } return null; };

  /* lasciapassare dall'altra app (#/passa/<gettone>): il gettone si toglie dall'indirizzo appena letto, prima di qualunque altra cosa.
     Restituisce null se l'indirizzo non è un passaggio, una stringa vuota se il gettone non ha una forma valida */
  const GETTONE = /^[A-Za-z0-9._~-]{8,300}$/;
  const prendiPassa = () => {
    const m = /^#\/?passa(?:\/([^/?#]*))?/.exec(location.hash || ''); if (!m) return null;
    try { history.replaceState(null, '', location.pathname + location.search + '#/'); } catch (e) { location.hash = '#/'; }
    return GETTONE.test(m[1] || '') ? m[1] : '';
  };
  let passa = prendiPassa();

  /* moduli con la password: campo con il pulsante per mostrarla, errore dentro il riquadro del campo (uno alla volta), avviso del blocco
     maiuscole, pulsante che mostra il lavoro in corso (la derivazione della chiave dura di proposito) */
  const campoPwd = (o) => '<div class="campo"><label for="' + o.id + '">' + esc(o.etichetta) + '</label><span class="pwd"><input id="' + o.id + '" type="password" name="' + o.nome + '" autocomplete="' + o.auto + '" autocapitalize="none" spellcheck="false"' + (o.descritto ? ' aria-describedby="' + o.descritto + '"' : '') + '>' +
    '<button type="button" class="ib0 occhio" data-occhio aria-label="Mostra la password" title="Mostra la password" aria-pressed="false">' + ico('eye') + '</button></span>' + (o.sotto || '') + '<p class="maiusc small" hidden>Blocco maiuscole attivo</p></div>';
  const togliErr = (campo) => {
    const box = campo.closest('.campo') || campo.parentNode, e = box.querySelector('.aerr'); if (!e) return;
    e.remove(); campo.removeAttribute('aria-invalid'); const d = campo.dataset.desc || ''; delete campo.dataset.desc; if (d) campo.setAttribute('aria-describedby', d); else campo.removeAttribute('aria-describedby');
  };
  const errCampo = (campo, msg) => {
    const box = campo.closest('.campo') || campo.parentNode; let e = box.querySelector('.aerr');
    if (campo.form) Array.from(campo.form.elements).forEach((x) => { if (x !== campo && x.getAttribute && x.getAttribute('aria-invalid')) togliErr(x); });
    if (!e) {
      e = document.createElement('p'); e.className = 'aerr'; e.setAttribute('role', 'alert'); e.id = (campo.id || 'campo') + '-err'; box.appendChild(e);
      campo.dataset.desc = campo.getAttribute('aria-describedby') || ''; campo.setAttribute('aria-describedby', (campo.dataset.desc + ' ' + e.id).trim()); campo.setAttribute('aria-invalid', 'true');
    }
    e.textContent = msg; if (campo.focus) campo.focus();
  };
  const vivo = (f) => {
    f.addEventListener('click', (e) => {
      const b = e.target.closest('[data-occhio]'); if (!b) return; const i = b.parentNode.querySelector('input'), mostra = i.type === 'password', t = mostra ? 'Nascondi la password' : 'Mostra la password';
      i.type = mostra ? 'text' : 'password'; b.setAttribute('aria-pressed', String(mostra)); b.setAttribute('aria-label', t); b.title = t; b.innerHTML = ico(mostra ? 'eyeoff' : 'eye'); i.focus();
    });
    f.addEventListener('input', (e) => { if (e.target.getAttribute && e.target.getAttribute('aria-invalid')) togliErr(e.target); });
    const maiusc = (e) => { const i = e.target, a = i && i.closest && i.closest('.pwd') && i.closest('.campo').querySelector('.maiusc'); if (a && e.getModifierState) a.hidden = !e.getModifierState('CapsLock'); };
    f.addEventListener('keydown', maiusc); f.addEventListener('keyup', maiusc);
  };
  const lavoro = async (b, testo, fn) => {
    const f = b.form, prima = b.innerHTML, voce = f && f.querySelector('[role=status]'), fermi = f ? U.$$('button:not(:disabled)', f) : [b];
    fermi.forEach((x) => { x.disabled = true; }); b.setAttribute('aria-busy', 'true'); b.innerHTML = '<span class="giro" aria-hidden="true"></span>' + esc(testo); if (voce) voce.textContent = testo; if (f) f.dataset.occupato = '1';
    try { return await fn(); } finally { if (f) delete f.dataset.occupato; if (voce) voce.textContent = ''; if (b.isConnected) { fermi.forEach((x) => { x.disabled = false; }); b.removeAttribute('aria-busy'); b.innerHTML = prima; } }
  };
  const minuti = (sec) => (sec < 90 ? 'un minuto' : Math.ceil(sec / 60) + ' minuti');

  const Shell = {
    cfg: null, utente: null, vista: null, doc: null, persone: {}, versione: '', aggiorna: null, backupDaFare: undefined, ultimoBackup: null,
    async avvia(cfg) {
      Shell.cfg = cfg; Shell.versione = (N.APP || {}).versione || cfg.versione || ''; /* la versione si scrive solo in versione.js */
      if (N.Aiuto) N.Aiuto.capitoli = (cfg.guida || []).concat(N.Aiuto.COMUNI);
      document.documentElement.dataset.app = cfg.app;
      N.Canale.on(Pres.ricevi);
      D.on(async (m) => {
        if (Sync.offline || m.t !== 'dati') return;
        if (m.cosa === 'profili') Shell.persone = await D.profilo.leggi();
        if (!Shell.doc && (m.cosa === 'documenti' || m.cosa === 'membri') && Shell.rotta().r === '') Shell.disegna();
        if (Shell.doc && m.cosa === 'membri' && m.doc === Shell.doc.id) Shell.ricontrollaRuolo();
        if (m.cosa === 'sessioni' && Shell.suSessioni) Shell.suSessioni();
      });
      addEventListener('hashchange', () => Shell.disegna());
      addEventListener('beforeunload', () => Pres.esci());
      /* mai perdite silenziose: un errore dello strato dati che nessuno ha raccolto arriva comunque a schermo */
      addEventListener('unhandledrejection', (e) => { const r = e.reason; if (r && r.codice && r.message) { e.preventDefault(); UI.errore(r); } });
      if (!N.Avvio && typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => Shell.tema());
      if (N.KV.on) N.KV.on(() => Shell.archivio());
      Shell.servizio();
      return Shell.parti();
    },
    /* lettura dei dati e primo disegno. Se i dati non si leggono l'app non riparte vuota: lo dice e non tocca nulla */
    async parti() {
      const cfg = Shell.cfg;
      try {
        try { await D.semina(cfg.app, cfg.semina, cfg.versioneSemina); } catch (e) { if (N.KV.guasto === 'lettura') throw e; console.error(e); }
        Shell.persone = await D.profilo.leggi();
        Shell.utente = await D.accesso.utente();
      } catch (e) { console.error(e); return Shell.guasto(e); }
      Shell.tema(); Shell.archivio();
      if (passa !== null) { const g = passa; passa = null; return Shell.passaggio(g); }
      return Shell.disegna();
    },
    /* arrivo dall'altra app con il lasciapassare: se vale si entra come la stessa persona; se non vale più (scaduto, già usato, chiesto
       per un'altra app) resta ciò che c'era: la sessione di prima, oppure la schermata di accesso normale. Una sessione già aperta non
       si sostituisce mai in silenzio: se il passaggio è di un'altra persona si chiede conferma, dicendo chi c'è e chi arriva */
    async passaggio(g) {
      const prima = Shell.utente, chi = (x) => (x.nome ? x.nome + ' (' + x.email + ')' : x.email || 'un altro utente'); let p = null;
      if (prima) await Shell.disegna();
      const chiedi = (nuovo, attuale) => UI.conferma('Entrare come un altro utente?', 'Sei collegato come ' + chi(attuale) + '. Il passaggio dall\'altra app è di ' + chi(nuovo) + ': conferma solo se lo hai chiesto tu.', 'Entra come ' + (nuovo.nome || nuovo.email || 'un altro utente'));
      try { if (g) p = await D.accesso.usaLasciapassare(g, chiedi); } catch (e) { if (e.codice === 'rete' && !Shell.utente) Shell.errAccesso = e.message; else if (!e.codice) console.error(e); }
      if (p && (!prima || p.id !== prima.id)) return Shell.entrato(p);
      if (prima) return;
      if (!Shell.errAccesso) Shell.notaAccesso = 'Il passaggio dall\'altra app non è più valido: entra qui.';
      return Shell.disegna();
    },
    /* la sessione non vale più (scaduta, chiusa da un altro dispositivo): si torna alla schermata di accesso, dicendolo */
    sessioneCaduta(msg) {
      if (!Shell.utente) return;
      Shell.utente = null; Shell.doc = null; Shell.suSessioni = null; U.$$('.mfondo').forEach((m) => m.remove());
      UI.toast(msg || 'Sessione scaduta: entra di nuovo'); Shell.vai(''); Shell.disegna();
    },
    guasto(e) {
      const c = Shell.cfg, prova = D.modo === 'prova';
      U.$('#app').innerHTML = '<div class="accesso"><div class="acard" role="alert"><div class="abrand">' + c.logo + '<span class="abt"><b class="wm">' + esc(c.nome) + '</b><small><b>nautargo</b></small></span></div>' +
        '<h2>' + (prova ? 'I dati salvati non si leggono' : esc(c.nome) + ' non riesce a partire') + '</h2><p>' + (prova ? 'Non è stato cancellato nulla: i dati restano su questo dispositivo così come sono.' : 'Non è stato cancellato nulla: i tuoi documenti restano sul server.') + '</p><p class="muted small">' + esc(e && e.message ? e.message : '') + '</p>' +
        '<div class="azioni sx"><button class="btn pri" data-c="riprova">Riprova</button>' + (prova ? '<button class="btn" data-c="senza">Continua senza salvare</button><button class="btn link" data-c="azzera">Ricomincia da capo</button>' : '') + '</div></div></div>';
      UI.posaStriscia();
      U.$('#app').onclick = async (ev) => {
        const b = ev.target.closest('[data-c]'); if (!b) return; const k = b.dataset.c;
        if (k === 'riprova') location.reload();
        if (k === 'senza') { U.$('#app').onclick = null; N.KV.soloMemoria(); Shell.parti(); }
        if (k === 'azzera' && await UI.conferma('Cancellare i dati salvati?', 'I dati di questo dispositivo che non si leggono vengono cancellati e non si recuperano più.', 'Cancella e ricomincia', true)) { await N.KV.azzera(); location.reload(); }
      };
    },
    /* esito del salvataggio sul dispositivo (modalità prova): una striscia fissa finché il guasto dura, con il rimedio */
    archivio() {
      const g = N.KV.guasto, az = [];
      if (D.modo !== 'prova' || (g !== 'assente' && g !== 'scrittura')) { if (Shell.strArchivio) UI.striscia(null); Shell.strArchivio = false; return; }
      if (Shell.utente) az.push({ testo: 'Scarica backup', fai: () => Shell.scaricaBackup() });
      az.push({ testo: 'Riprova', fai: async () => { if (g === 'assente') return location.reload(); UI.toast(await N.KV.riprova() ? 'Il salvataggio è tornato' : 'Il salvataggio non riesce ancora'); } });
      UI.striscia(g === 'assente' ? 'Archivio non disponibile: nulla resta salvato.' : 'Non salvato sul dispositivo: lo spazio è finito.', az, Shell.i('salvataggio')); Shell.strArchivio = true;
    },
    /* tema e schermata di avvio seguono le preferenze del profilo; nucleo/avvio.js ne tiene la copia letta prima del primo disegno */
    tema() {
      const pr = (Shell.utente || {}).preferenze || {}, A = N.Avvio;
      if (A) { if (pr.avvio) A.imposta(pr.avvio); return A.tema(Shell.utente ? pr.tema || 'sistema' : undefined); }
      const t = pr.tema || 'sistema', scuro = t === 'scuro' || (t === 'sistema' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.tema = scuro ? 'scuro' : 'chiaro';
    },
    /* versione nuova: il service worker la prepara accanto a quella in uso; l'app lo dice con un avviso e il pulsante "Aggiorna",
       che prima salva e poi ricarica. Controlla all'apertura e ogni volta che l'app torna in primo piano. */
    servizio() {
      if (mem(sessionStorage, 'np:aggiornata')) { mem(sessionStorage, 'np:aggiornata', null); UI.toast('Aggiornata alla versione ' + Shell.versione); }
      if (window.__INLINE__ || !('serviceWorker' in navigator) || !(location.protocol === 'https:' || mem(localStorage, 'np:sw'))) return;
      const sw = navigator.serviceWorker; let servita = !!sw.controller, ricaricata = false, avviso = null;
      /* quando la versione nuova prende il comando la pagina si ricarica una volta, anche nelle altre schede; alla prima installazione no */
      sw.addEventListener('controllerchange', async () => {
        if (!servita) { servita = true; return; }
        if (ricaricata || !(await Shell.salvaPrima())) return;
        ricaricata = true; location.reload();
      });
      sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
        const pronta = (w) => {
          if (!w || !sw.controller) return; /* prima installazione: non c'è una versione vecchia da sostituire */
          Shell.aggiorna = async () => { if (!(await Shell.salvaPrima())) return; mem(sessionStorage, 'np:aggiornata', '1'); (reg.waiting || w).postMessage('aggiorna'); };
          if (avviso) avviso.remove(); /* un solo avviso, anche se escono due versioni di fila */
          avviso = UI.toast('Nuova versione pronta', '', { testo: 'Aggiorna', fai: () => Shell.aggiorna() }, { durata: 10 });
        };
        pronta(reg.waiting);
        reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') pronta(w); }); });
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { /* senza rete si riprova al prossimo ritorno */ }); });
      }).catch(() => { /* senza service worker l'app funziona lo stesso, solo non senza rete */ });
    },
    /* prima di ricaricare: chiude la modifica in corso, lascia salvare la vista aperta e aspetta che la coda parta */
    async salvaPrima() {
      try {
        const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur();
        if (Shell.vista && Shell.vista.salva) await Shell.vista.salva();
        for (let i = 0; i < 30 && Sync.attesa && !Sync.offline; i++) await new Promise((ok) => setTimeout(ok, 100));
        return true;
      } catch (e) { console.error(e); UI.toast('Non salvato: aggiornamento rimandato', 'bad'); return false; }
    },
    rotta() { const h = (location.hash || '').replace(/^#\/?/, '').split('/'); return { r: h[0] || '', id: h[1] || '' }; },
    vai(h) { location.hash = '#/' + (h || ''); },
    /* gli identificativi arrivano anche dai dati condivisi: si guarda solo ciò che l'elenco contiene davvero */
    nome(id) { const p = Object.prototype.hasOwnProperty.call(Shell.persone, id) ? Shell.persone[id] : null; return p ? (p.nome || p.email || 'Utente') : 'Utente'; },
    profiloDi(id) { return Object.prototype.hasOwnProperty.call(Shell.persone, id) ? Shell.persone[id] : { id, nome: '?' }; },

    async disegna() {
      UI.chiudiPop();
      const root = U.$('#app'), rt = Shell.rotta();
      if (rt.r === 'passa') return Shell.passaggio(prendiPassa());
      if (Shell.vista && (rt.r !== 'd' || !Shell.doc || rt.id !== Shell.doc.id)) { try { Shell.vista.chiudi && Shell.vista.chiudi(); } catch (e) { console.error(e); } Shell.vista = null; Shell.doc = null; Pres.esci(); }
      if (!Shell.utente) {
        if (rt.r === 'invito') { try { sessionStorage.setItem('np:invito', rt.id); } catch (e) { /* */ } }
        if (rt.r === 'accesso' && rt.id) {
          /* con il server il link non agisce alla sola apertura: serve un gesto, così né un programma che legge la posta né un link ricevuto da altri fanno entrare da soli */
          let resta = mem(localStorage, 'np:resta') !== '0';
          if (D.modo !== 'prova') { await Shell.accesso(root); const r = await Shell.confermaLink(resta); if (!r) return Shell.vai(''); resta = r.resta; }
          try { return Shell.entrato(await D.accesso.verificaLink(rt.id, resta), { daCodice: true }); } catch (e) { Shell.errAccesso = e.message; return Shell.vai(''); }
        }
        const err = Shell.errAccesso, nota = Shell.notaAccesso; Shell.errAccesso = null; Shell.notaAccesso = null;
        return Shell.accesso(root, err, nota);
      }
      if (rt.r === 'accesso') return Shell.vai('');
      if (rt.r === 'invito') {
        if (D.modo !== 'prova' && !(await UI.conferma('Unirti al documento?', 'Con questo link entri tra i collaboratori di un documento: gli altri vedranno il tuo nome.', 'Unisciti'))) return Shell.vai('');
        try { const doc = await D.condivisione.usaLink(rt.id); UI.toast('Sei stato aggiunto al documento'); return Shell.vai('d/' + doc); } catch (e) { UI.errore(e); return Shell.vai(''); }
      }
      if (rt.r === 'd' && Shell.doc && Shell.doc.id === rt.id) return;
      root.innerHTML = '<div class="guscio"><header class="top" id="top"></header><main class="vista" id="vista"></main></div>';
      UI.posaStriscia();
      if (rt.r === 'd') {
        try { Shell.doc = await D.documenti.apri(rt.id); } catch (e) { UI.errore(e); return Shell.vai(''); }
        if (Shell.doc.eliminato) { UI.toast('Il documento è nel cestino'); Shell.doc = null; return Shell.vai(''); }
        Shell.barra(); Pres.entra(Shell.doc.id);
        if (Shell.backupDaFare === undefined) Shell.promemoria();
        try { Shell.vista = await Shell.cfg.apri(Shell.doc, U.$('#vista'), Shell); } catch (e) { console.error(e); U.$('#vista').innerHTML = '<div class="vuoto"><p>Non è stato possibile aprire il documento.</p><p class="muted small">' + esc(e.message) + '</p></div>'; }
        return;
      }
      Shell.barra();
      const pag = Shell.cfg.pagine && Shell.cfg.pagine[rt.id];
      if (rt.r === 'p' && pag) return pag.disegna(U.$('#vista'), Shell);
      return Shell.home(U.$('#vista'));
    },

    /* barra superiore: marchio a sinistra; a destra stato, condivisione, ingranaggio (l'unica strada per le Impostazioni) e profilo */
    barra() {
      const c = Shell.cfg, u = Shell.utente, d = Shell.doc, top = U.$('#top');
      const pos = Shell.posizioni(), manca = Shell.passwordManca();
      top.classList.toggle('doc', !!d); top.classList.toggle('consel', pos.length === 2);
      top.innerHTML = '<a class="brand" href="#/" title="Pagina iniziale">' + c.logo + '<span class="bt"><b class="wm">' + esc(c.nome) + '</b><small><b>nautargo</b></small></span></a>' +
        (pos.length > 1 ? '<nav class="selapp' + (pos.length > 2 ? ' largo' : '') + '" id="selapp" aria-label="Cambia app">' + pos.map((p) => '<a href="' + esc(p.vista ? '#/p/' + p.vista : Shell.posAttiva(p) ? '#/' : Shell.indirizzo(p.app) + '/') + '" data-pos="' + esc(p.id) + '"' + (Shell.posAttiva(p) ? ' aria-current="page"' : '') + '>' + esc(p.nome) + '</a>').join('') + '</nav>' : '') +
        (d && !c.titoloInVista ? '<span class="sep">/</span><button class="titolo" data-c="rinomina" title="' + (d.ruolo === 'lettore' ? '' : 'Rinomina') + '"' + (d.ruolo === 'lettore' ? ' disabled' : '') + '>' + esc(d.titolo) + '</button><span class="chip ruolo">' + UI.ruolo(d.ruolo) + '</span>' : '') +
        '<span class="sp"></span><span class="pres" id="pres"></span><button class="stato" id="stato" data-pop data-c="stato"></button>' +
        (d ? '<button class="btn sm" data-c="condividi" aria-label="Condividi">' + ico('share') + '<span class="solo-l">Condividi</span></button>' : '') +
        '<button class="ib0 ing" id="ing" data-c="impostazioni">' + ico('gear') + '</button>' +
        '<button class="ib0 me' + (manca ? ' punto' : '') + '" data-pop data-c="me" aria-label="Menu utente' + (manca ? ': manca la password' : '') + '">' + UI.avatar(u, 32) + '</button>';
      Shell.disegnaStato(); Shell.disegnaPres(); Shell.disegnaPromemoria();
      if (N.Avvio) N.Avvio.barra();
      top.onclick = (e) => {
        /* selettore: un clic semplice passa all'altra app con il lasciapassare; con un tasto modificatore il link si apre com'è */
        const a = e.target.closest('[data-pos]'), p = a && Shell.posizioni().find((x) => x.id === a.dataset.pos);
        if (p) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); return Shell.cambiaApp(p, a); }
        const b = e.target.closest('[data-c]'); if (!b) return;
        const k = b.dataset.c;
        if (k === 'me') Shell.menuMe(b);
        if (k === 'stato') Shell.popStato(b);
        if (k === 'condividi') Shell.condividi(Shell.doc);
        if (k === 'rinomina') Shell.rinomina(Shell.doc);
        if (k === 'impostazioni') Shell.impostazioni();
      };
    },
    /* selettore delle app nella barra: le posizioni accese della configurazione (un'app con il suo indirizzo, oppure una vista del guscio) */
    posizioni() { const K = N.CONFIG || {}; return (K.selettore || []).filter((p) => p && p.id && !p.spenta && (p.vista || (K.app || {})[p.app])); },
    posAttiva(p) { const rt = Shell.rotta(), inVista = rt.r === 'p' && Shell.posizioni().some((x) => x.vista && x.vista === rt.id); return p.vista ? rt.r === 'p' && rt.id === p.vista : !inVista && p.app === Shell.cfg.app; },
    indirizzo(app) { return String(((N.CONFIG || {}).app || {})[app] || '').replace(/\/+$/, ''); },
    /* da un'app all'altra: salva, chiede al server un lasciapassare monouso e apre l'altra app, dove entra la stessa persona.
       In modalità prova le due app non condividono i dati del dispositivo: si va semplicemente all'altra app */
    async cambiaApp(p, el) {
      if (p.vista) return Shell.vai('p/' + p.vista);
      if (p.app === Shell.cfg.app) return Shell.vai('');
      const base = Shell.indirizzo(p.app); if (!base || Shell.inPassaggio) return;
      Shell.inPassaggio = true; if (el) el.setAttribute('aria-busy', 'true');
      try {
        if (!(await Shell.salvaPrima())) return;
        let g = '';
        if (D.modo !== 'prova' && Shell.utente) {
          /* senza rete non si parte; se il lasciapassare non arriva per altri motivi si va lo stesso, e di là si entra come sempre */
          try { g = (await D.accesso.lasciapassare(p.app)).gettone; } catch (e) { if (e.codice === 'rete') return UI.errore(e); if (!Shell.utente) return; console.warn(e); }
        }
        location.href = base + '/' + (GETTONE.test(g) ? '#/passa/' + g : '');
      } finally { Shell.inPassaggio = false; if (el && el.isConnected) el.removeAttribute('aria-busy'); }
    },
    /* promemoria di backup: un puntino sull'ingranaggio quando l'ultimo backup (o, se non c'è, il documento più vecchio) ha più di 7 giorni */
    async promemoria(docs) {
      try {
        const c = Shell.cfg, miei = (docs || await D.documenti.elenca(c.app)).filter((d) => d.ruolo === 'proprietario' && !d.eliminato);
        Shell.ultimoBackup = (await D.backup.ultimo(c.app)) || null;
        const da = Shell.ultimoBackup || miei.map((d) => d.creato).filter(Boolean).sort()[0];
        Shell.backupDaFare = !!(miei.length && da && Date.now() - new Date(da).getTime() > GIORNI_BACKUP * 86400000);
      } catch (e) { /* senza i dati non si ricorda nulla */ }
      Shell.disegnaPromemoria();
    },
    disegnaPromemoria() {
      const el = U.$('#ing'); if (!el) return; const t = 'Impostazioni' + (Shell.backupDaFare ? ': è ora di un backup' : '');
      el.classList.toggle('punto', !!Shell.backupDaFare); el.title = t; el.setAttribute('aria-label', t);
    },
    disegnaStato() {
      const el = U.$('#stato'); if (!el) return;
      const s = Sync.offline ? ['off', 'cloudoff', 'Offline'] : Sync.attesa ? ['att', 'sync', 'In attesa (' + Sync.attesa + ')'] : ['ok', 'cloud', 'Sincronizzato'];
      el.className = 'stato ' + s[0]; el.innerHTML = ico(s[1]) + '<span class="solo-l">' + s[2] + '</span>'; el.title = s[2];
    },
    disegnaPres() {
      const el = U.$('#pres'); if (!el) return;
      const p = Pres.persone(); el.innerHTML = p.slice(0, 4).map((x) => '<span class="pav" title="' + esc(x.nome) + ' sta guardando">' + UI.avatar(x, 26) + '</span>').join('') + (p.length > 4 ? '<span class="chip">+' + (p.length - 4) + '</span>' : '');
    },
    popStato(b) {
      const p = UI.pop(b, '<div class="pstato"><p class="ey">Sincronizzazione ' + Shell.i('sincronizzazione') + '</p><p>' + (Sync.offline ? 'Sei offline: le modifiche restano in coda e partono al rientro.' : Sync.attesa ? 'Ci sono modifiche in coda, in invio.' : 'Tutte le modifiche sono salvate.') + '</p>' +
        (D.modo === 'prova' ? '<label class="sw"><input type="checkbox" ' + (Sync.offline ? 'checked' : '') + '><span>Simula offline</span></label>' +
        '<p class="muted small">Modalità prova: i dati restano in questo browser. Apri l\'app in due schede, anche con utenti diversi, per vedere tempo reale, presenza e conflitti.</p>' : '<p class="muted small">I documenti sono salvati sul server di <b>nautargo</b> e si aggiornano in tempo reale tra i dispositivi.</p>') + '</div>', { destra: true });
      const sim = p.querySelector('input'); if (sim) sim.onchange = (e) => { Sync.imposta({ offline: e.target.checked }); if (!e.target.checked) Pres.batti(); UI.toast(e.target.checked ? 'Offline simulato: le modifiche vanno in coda' : 'Di nuovo online'); };
    },
    menuMe(b) {
      /* le altre app compaiono qui quando il selettore non è a vista nella barra (schermi stretti) */
      const u = Shell.utente, sel = U.$('#selapp'), altre = sel && sel.offsetParent ? [] : Shell.posizioni().filter((p) => !Shell.posAttiva(p));
      UI.menu(b, [
        { testo: (u.nome || u.email), ico: 'user', fai: () => Shell.profilo() },
        Shell.passwordManca() ? { testo: 'Imposta una password', ico: 'key', punto: true, fai: () => Shell.password() } : null,
        { testo: 'Rubrica', ico: 'book', fai: () => Shell.rubrica() },
        altre.length ? '-' : null].concat(altre.map((p) => ({ testo: 'Vai a ' + p.nome, ico: 'flip', fai: () => Shell.cambiaApp(p) })), [
        '-',
        D.modo === 'prova' ? { testo: 'Cambia utente (prova)', ico: 'users', fai: async () => { await D.accesso.esci(); Shell.utente = null; Shell.archivio(); Shell.vai(''); Shell.disegna(); } }
          : { testo: 'Esci', ico: 'out', fai: () => Shell.esci(false) },
        D.modo === 'prova' ? null : { testo: 'Esci da tutti i dispositivi', ico: 'out', fai: () => Shell.esci(true) }
      ]).filter((v) => v !== null));
    },
    /* uscita: senza rete avvisa che le modifiche non ancora inviate si perdono; "ovunque" chiude la sessione su ogni dispositivo */
    async esci(ovunque) {
      if (Sync.offline && !ovunque && !(await UI.conferma('Uscire senza rete?', 'Le copie tenute su questo dispositivo vengono cancellate: le modifiche non ancora inviate al server andranno perse.', 'Esci', true))) return;
      if (ovunque && !(await UI.conferma('Uscire da tutti i dispositivi?', 'Chiude l\'accesso su ogni telefono e computer, compreso questo. Per rientrare serviranno la password o un nuovo codice.', 'Esci ovunque'))) return;
      try { if (ovunque) await D.accesso.esciOvunque(); else await D.accesso.esci(); } catch (e) { return UI.errore(e); }
      Shell.utente = null; Shell.archivio(); Shell.vai(''); Shell.disegna();
    },
    /* eliminazione del conto: definitiva, chiede di riscrivere l'email */
    eliminaConto() {
      const u = Shell.utente;
      const w = UI.modale('<h2>Elimina il conto</h2><p class="muted">Vengono cancellati per sempre il tuo profilo, la rubrica e tutti i documenti di cui sei proprietario, in ogni app <b>nautargo</b> che usa questo accesso. I documenti degli altri restano, senza di te. Non si può annullare: se ti serve una copia, scarica prima un backup.</p>' +
        '<label class="campo"><span>Per confermare scrivi la tua email</span><input name="email" type="email" autocomplete="off" placeholder="' + esc(u.email) + '"></label><div class="azioni"><button class="btn" data-x>Annulla</button><button class="btn pericolo" data-si>Elimina il conto</button></div>', { classe: 'stretta' });
      w.el.querySelector('[data-si]').onclick = async () => {
        try { await D.profilo.elimina(w.el.querySelector('[name=email]').value); } catch (e) { return UI.errore(e); }
        w.chiudi(); Shell.utente = null; Shell.archivio(); Shell.vai(''); Shell.disegna(); UI.toast('Conto eliminato');
      };
    },
    async ricontrollaRuolo() {
      try { const d = await D.documenti.apri(Shell.doc.id); if (d.ruolo !== Shell.doc.ruolo) { UI.toast('Il tuo ruolo è cambiato: ' + UI.ruolo(d.ruolo)); Shell.doc = null; Shell.disegna(); } }
      catch (e) { UI.toast('Non hai più accesso a questo documento'); Shell.doc = null; Shell.vai(''); }
    },

    /* nucleo 0.5: ingresso dopo l'accesso (anche dal link dell'email e dal lasciapassare). Dopo una verifica con il codice o con il link
       (opz.daCodice), se il conto non ha una password, il flusso mostra il passo "Imposta una password": dopo il nome, per un conto nuovo.
       Con "Più tardi" si prosegue e su questo dispositivo il passo non torna: resta il promemoria nel menu finché la password manca */
    async entrato(p, opz) {
      Shell.utente = p; Shell.persone = await D.profilo.leggi(); Shell.tema(); Shell.archivio();
      try { if (p.email && !p.prova) localStorage.setItem('np:ultimaEmail', p.email); } catch (e) { /* */ }
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* */ }
      if (!p.nome) { const n = await UI.chiedi('Come ti chiami?', '', 'Nome visibile ai collaboratori'); if (n) { Shell.utente = await D.profilo.salva({ nome: n }); Shell.persone = await D.profilo.leggi(); } } /* il nome appena scelto vale subito anche tra le persone: autore, avatar */
      if (opz && opz.daCodice && Shell.passwordManca() && !mem(localStorage, 'np:pwdopo:' + Shell.utente.id)) await Shell.passoPassword();
      let inv = null; try { inv = sessionStorage.getItem('np:invito'); sessionStorage.removeItem('np:invito'); } catch (e) { /* */ }
      if (inv) Shell.vai('invito/' + inv); else if (Shell.rotta().r === 'accesso') Shell.vai(''); else Shell.disegna();
    },

    /* accesso: una sola schermata con email, password e "Resta collegato", più il codice via email, con cui nasce il conto e che resta
       sempre valido anche con la password dimenticata o bloccata. In prova il codice compare a schermo e c'è un pulsante per ogni ruolo */
    async accesso(root, errIniziale, nota) {
      const c = Shell.cfg, prova = D.modo === 'prova', mitt = (N.CONFIG || {}).mittente || 'noreply@nautargo.com', att = (N.CONFIG || {}).codice || { attesaSec: 60, durataMin: 10 };
      const utentiProva = prova ? await D.accesso.utentiProva() : [];
      const profili = (c.profiliProva || []).filter((x) => utentiProva.some((u) => u.id === x.utente));
      let ultima = mem(localStorage, 'np:ultimaEmail') || '', resta = mem(localStorage, 'np:resta') !== '0';
      const bott = profili.map((x) => { const p = utentiProva.find((u) => u.id === x.utente), r = UI.ruolo(x.ruolo); return '<button class="btn pruolo" data-u="' + x.utente + '" aria-label="Entra come ' + esc(r) + ' (' + esc(p.nome) + ')"><span class="pri-ico">' + ico(x.icona || 'user') + '</span><span class="pr-tx"><b>Entra come ' + esc(r) + '</b><small class="muted">' + esc(x.desc) + '</small></span><span class="pr-pers">' + UI.avatar(p, 24) + '<small>' + esc(p.nome) + '</small></span></button>'; }).join('');
      const vecchi = !profili.length && utentiProva.length ? '<p class="ey">Prova rapida, entra come</p><div class="plist">' + utentiProva.map((p) => '<button class="btn pv" data-u="' + p.id + '">' + UI.avatar(p, 26) + '<span>' + esc(p.nome) + '</span></button>').join('') + '</div>' : '';
      root.innerHTML = '<div class="accesso"><div class="acard"><div class="abrand">' + c.logo + '<span class="abt"><b class="wm">' + esc(c.nome) + '</b><small><b>nautargo</b></small></span></div><p class="muted">' + esc(c.motto) + '</p>' +
        '<div id="passo"></div>' +
        (profili.length ? '<div class="prova"><p class="ey">Prova senza email</p><p class="muted small">Ogni pulsante ti fa entrare con un ruolo diverso sui documenti di esempio</p><div class="plist">' + bott + '</div></div>' : vecchi ? '<div class="prova">' + vecchi + '</div>' : '') +
        '<p class="muted small piede">' + esc(c.nome) + ' ' + esc(Shell.versione) + ' - ' + (prova ? 'modalità prova: i dati restano su questo dispositivo' : 'accesso sicuro con codice via email o con password') + '<br><a href="privacy.html" target="_blank" rel="noopener">Informativa sulla privacy</a></p></div></div>';
      UI.posaStriscia(); if (N.Avvio) N.Avvio.barra();
      const passo = U.$('#passo'); let conto = null;
      const entra = (p, opz) => { clearInterval(conto); return Shell.entrato(p, opz); };
      /* primo passo: email e password, oppure il codice via email */
      const principale = (msg) => {
        clearInterval(conto);
        passo.innerHTML = (nota ? '<p class="nota small" role="status">' + esc(nota) + '</p>' : '') + '<form class="col fpw">' +
          '<div class="campo"><label for="a-email">Email</label><input id="a-email" type="email" name="email" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="nome@esempio.it" required value="' + esc(ultima) + '"></div>' +
          campoPwd({ id: 'a-pwd', nome: 'password', etichetta: 'Password', auto: 'current-password' }) +
          '<div class="resta"><label class="sw"><input type="checkbox" name="resta"' + (resta ? ' checked' : '') + '><span>Resta collegato</span></label>' + Shell.i('accesso') + '</div>' +
          '<button class="btn pri largo" data-entra>Accedi</button><p class="vh" role="status"></p>' +
          '<div class="acod"><p class="oppure"><span>oppure</span></p><h2 class="h3">Entra con un codice via email</h2><p class="muted small">La prima volta, o se non ricordi la password: ti mandiamo un codice di ' + (att.cifre || 6) + ' cifre da ' + esc(mitt) + '</p>' +
          '<button type="button" class="btn largo" data-codice>Ricevi il codice</button></div></form>';
        nota = null;
        const f = passo.querySelector('form'), bEntra = f.querySelector('[data-entra]'), bCodice = f.querySelector('[data-codice]'); vivo(f);
        if (msg) errCampo(f.email, msg);
        f.resta.onchange = () => { resta = f.resta.checked; mem(localStorage, 'np:resta', resta ? '1' : '0'); };
        f.onsubmit = (e) => {
          e.preventDefault(); if (f.dataset.occupato) return; const em = f.email.value, pw = f.password.value;
          if (!pw) return errCampo(f.password, 'Scrivi la password, oppure entra con un codice via email');
          lavoro(bEntra, 'Verifica in corso...', async () => {
            let p = null;
            try { p = await D.accesso.entra(em, await D.accesso.chiave(em, pw), resta); }
            catch (er) {
              if (er.codice === 'attesa') errCampo(f.password, 'Troppi tentativi: la password resta bloccata per ' + minuti(er.attesa || 60) + '. Intanto puoi entrare con un codice via email.');
              else errCampo(er.codice === 'email' ? f.email : f.password, er.message || 'Accesso non riuscito: riprova');
              if (er.codice === 'credenziali') f.password.select();
              return;
            }
            ultima = em; entra(p);
          });
        };
        bCodice.onclick = () => {
          if (f.dataset.occupato) return; const em = f.email.value;
          if (!f.noValidate && !f.email.checkValidity()) { f.email.reportValidity(); return; }
          lavoro(bCodice, 'Invio in corso...', async () => {
            try { const r = await D.accesso.inviaCodice(em); ultima = em; codice(em, r); }
            catch (er) { if (er.codice === 'attesa') codice(em, { attesaSec: er.attesa, durataMin: att.durataMin }, er.message); else errCampo(f.email, er.message); }
          });
        };
      };
      /* secondo passo: il codice ricevuto */
      const codice = (em, r, msg) => {
        passo.innerHTML = '<form class="col gap"><p>Abbiamo mandato il codice a <b>' + esc(em) + '</b> da <b>' + esc(mitt) + '</b>. Se non lo trovi, controlla Spam o Promozioni.</p>' +
          (prova && r.codiceProva ? '<div class="nota">Modalità prova: l\'email non parte. Il codice è <b class="mono">' + esc(r.codiceProva) + '</b>.<div class="riga"><button type="button" class="btn sm" data-inserisci>Inserisci il codice</button><button type="button" class="btn sm" data-link>Apri il link dell\'email</button></div></div>' : '') +
          '<div class="campo"><label for="a-cod">Codice di ' + (att.cifre || 6) + ' cifre</label><input id="a-cod" name="c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="mono codice" required></div><p class="muted small">Il codice vale ' + (r.durataMin || 10) + ' minuti' + (resta ? '' : '. Resterai collegato fino alla chiusura del browser') + '</p><button class="btn pri largo">Entra</button>' +
          '<button type="button" class="btn link" data-di-nuovo disabled></button><button type="button" class="btn link" data-cambia>Usa un\'altra email</button></form>';
        const f = passo.querySelector('form'), bn = f.querySelector('[data-di-nuovo]'); let resto = r.attesaSec || 60, inVolo = false;
        const disegnaConto = () => { if (resto > 0) { bn.disabled = true; bn.textContent = 'Invia di nuovo tra ' + resto + ' s'; } else { bn.disabled = false; bn.textContent = 'Invia di nuovo'; clearInterval(conto); } };
        const sblocca = () => { resto = 0; disegnaConto(); };
        disegnaConto(); clearInterval(conto); conto = setInterval(() => { resto--; disegnaConto(); }, 1000);
        vivo(f); f.c.focus(); if (msg) errCampo(f.c, msg);
        const invia = async () => {
          if (inVolo) return; inVolo = true;
          try { entra(await D.accesso.verificaCodice(em, f.c.value, null, resta), { daCodice: true }); } catch (er) { if (/Troppi|scaduto|Nessun/.test(er.message)) sblocca(); errCampo(f.c, er.message); }
          inVolo = false;
        };
        f.c.oninput = () => { f.c.value = f.c.value.replace(/\D/g, '').slice(0, 6); if (f.c.value.length === 6) invia(); };
        f.onsubmit = (e) => { e.preventDefault(); invia(); };
        const bi = f.querySelector('[data-inserisci]'); if (bi) bi.onclick = () => { f.c.value = r.codiceProva; invia(); };
        const bl = f.querySelector('[data-link]'); if (bl) bl.onclick = () => { clearInterval(conto); Shell.vai('accesso/' + r.linkProva); };
        bn.onclick = async () => { bn.disabled = true; try { const n = await D.accesso.inviaCodice(em); codice(em, n); } catch (er) { if (er.codice === 'attesa') { resto = er.attesa; disegnaConto(); } else errCampo(f.c, er.message); } };
        f.querySelector('[data-cambia]').onclick = () => principale();
      };
      principale(errIniziale);
      root.querySelectorAll('[data-u]').forEach((b) => { b.onclick = async () => { clearInterval(conto); Shell.entrato(await D.accesso.entraProva(b.dataset.u)); }; });
    },
    /* il link dell'email non agisce alla sola apertura: chiede conferma e, già che c'è, se restare collegati su questo dispositivo */
    confermaLink(resta) {
      return new Promise((ok) => {
        const w = UI.modale('<h2>Entrare con il link?</h2><p class="muted">Stai per entrare in ' + esc(Shell.cfg.nome) + ' su questo dispositivo con il link ricevuto via email. Conferma solo se il codice lo hai chiesto tu.</p>' +
          '<label class="sw"><input type="checkbox" name="resta"' + (resta ? ' checked' : '') + '><span>Resta collegato</span></label><div class="azioni"><button class="btn" data-x>Annulla</button><button class="btn pri" data-si>Entra</button></div>', { chiusa: () => ok(null), classe: 'stretta' });
        w.el.querySelector('[data-si]').onclick = () => { const r = w.el.querySelector('[name=resta]').checked; mem(localStorage, 'np:resta', r ? '1' : '0'); ok({ resta: r }); w.chiudi(true); };
      });
    },

    /* password: manca finché il conto non ne ha una (gli utenti di esempio della modalità prova non vengono sollecitati) */
    passwordManca() { const u = Shell.utente; return !!u && u.haPassword === false && !u.prova; },
    /* passo "Imposta una password" del flusso di accesso: prende il posto della schermata di accesso e finisce quando la password è
       impostata oppure con "Più tardi" */
    passoPassword() {
      return new Promise((ok) => {
        const c = Shell.cfg;
        U.$('#app').innerHTML = '<div class="accesso"><div class="acard"><div class="abrand">' + c.logo + '<span class="abt"><b class="wm">' + esc(c.nome) + '</b><small><b>nautargo</b></small></span></div>' +
          '<h2 class="apasso">Imposta una password ' + Shell.i('accesso') + '</h2><p class="muted">Con una password entri subito, senza aspettare il codice via email. Il codice resta sempre disponibile, anche se la dimentichi.</p><div data-pw></div></div></div>';
        UI.posaStriscia(); const el = U.$('#app [data-pw]');
        Shell.moduloPassword(el, { resto: 0, dopo: 'Più tardi', suDopo: () => { Shell.passwordDopo(); ok(); }, fatto: ok });
        const primo = el.querySelector('input:not([hidden])'); if (primo) primo.focus();
      });
    },
    /* "Più tardi": lo dice chiaro e su questo dispositivo il passo non torna; resta il promemoria nel menu */
    passwordDopo() {
      mem(localStorage, 'np:pwdopo:' + Shell.utente.id, '1');
      UI.toast('Va bene. Finché non la imposti entri con un codice via email: la trovi nel menu del profilo.', '', null, { durata: 7 });
    },
    async restoCodice() { try { return Shell.utente.haPassword === true ? await D.accesso.codiceRecente() : 0; } catch (e) { return 0; } },
    /* finestra "Imposta una password" (o "Cambia la password"), dalla voce del promemoria nel menu */
    async password() {
      const ha = Shell.utente.haPassword === true, resto = await Shell.restoCodice();
      const w = UI.modale('<h2>' + (ha ? 'Cambia la password' : 'Imposta una password') + ' ' + Shell.i('accesso') + '</h2>' + (ha ? '' : '<p class="muted">Con una password entri subito, senza aspettare il codice via email. Il codice resta sempre disponibile, anche se la dimentichi.</p>') + '<div data-pw></div>', { classe: 'stretta' });
      const el = w.el.querySelector('[data-pw]'); Shell.moduloPassword(el, { resto, dopo: ha ? 'Annulla' : 'Più tardi', suDopo: () => { w.chiudi(); if (!ha) Shell.passwordDopo(); }, fatto: () => w.chiudi() });
      const primo = el.querySelector('input:not([hidden])'); if (primo) setTimeout(() => primo.focus(), 40);
    },
    /* modulo per impostare o cambiare la password, nel Profilo e nella finestra qui sopra. La password attuale si chiede solo quando
       serve: il conto ne ha già una e non si è appena entrati con il codice. Decide comunque il server: se la chiede, il modulo la aggiunge */
    moduloPassword(el, opz) {
      opz = opz || {}; const u = Shell.utente, ha = u.haPassword === true, K = Object.assign({ min: 8, max: 200, senzaAttualeMin: 10 }, (N.CONFIG || {}).password), serve = ha && !(opz.resto > 0);
      const n = Shell.nModuli = (Shell.nModuli || 0) + 1, id = (k) => 'pw' + n + '-' + k;
      el.innerHTML = '<form class="col fpw"><input type="text" name="username" autocomplete="username" value="' + esc(u.email) + '" readonly hidden>' +
        (serve ? campoPwd({ id: id('a'), nome: 'attuale', etichetta: 'Password attuale', auto: 'current-password' }) : ha ? '<p class="nota small">Sei entrato da poco con il codice: ancora per ' + minuti(opz.resto / 1000) + ' puoi scegliere una password nuova senza scrivere quella attuale.</p>' : '') +
        campoPwd({ id: id('n'), nome: 'nuova', etichetta: ha ? 'Password nuova' : 'Password', auto: 'new-password', descritto: id('r'), sotto: '<p class="regola small" id="' + id('r') + '">' + ico('check') + '<span>Da ' + K.min + ' a ' + K.max + ' caratteri</span></p>' }) +
        campoPwd({ id: id('c'), nome: 'conferma', etichetta: 'Ripeti la password', auto: 'new-password' }) + '<p class="vh" role="status"></p>' +
        '<div class="azioni">' + (opz.dopo ? '<button type="button" class="btn" data-dopo>' + esc(opz.dopo) + '</button>' : '') + '<button class="btn pri" data-ok>' + (ha ? 'Cambia la password' : 'Imposta la password') + '</button></div>' +
        (serve ? '<p class="muted small">Non la ricordi? Esci ed entra con un codice via email: per ' + K.senzaAttualeMin + ' minuti potrai sceglierne una nuova senza quella attuale.</p>' : '') + '</form>';
      const f = el.querySelector('form'), regola = f.querySelector('.regola'); vivo(f);
      f.nuova.addEventListener('input', () => regola.classList.toggle('ok', !D.accesso.regola(f.nuova.value)));
      if (opz.dopo) f.querySelector('[data-dopo]').onclick = () => opz.suDopo && opz.suDopo();
      f.onsubmit = (e) => {
        e.preventDefault(); if (f.dataset.occupato) return; const nu = f.nuova.value, at = f.attuale ? f.attuale.value : '', guasto = D.accesso.regola(nu);
        if (f.attuale && !at) return errCampo(f.attuale, 'Scrivi la password attuale');
        if (guasto) return errCampo(f.nuova, guasto);
        if (nu !== f.conferma.value) return errCampo(f.conferma, 'Le due password non coincidono');
        lavoro(f.querySelector('[data-ok]'), 'Un momento...', async () => {
          try {
            const [k, ka] = await Promise.all([D.accesso.chiave(u.email, nu), at ? D.accesso.chiave(u.email, at) : null]);
            await D.accesso.impostaPassword(k, ka);
          } catch (er) {
            if (er.codice === 'attesa') return errCampo(f.attuale || f.nuova, 'Troppi tentativi: riprova tra ' + minuti(er.attesa || 60));
            if (er.codice !== 'credenziali') return errCampo(f.nuova, er.message || 'Password non impostata: riprova');
            if (f.attuale) { errCampo(f.attuale, er.message || 'La password attuale non è corretta'); return f.attuale.select(); }
            /* il server chiede la password attuale (il tempo dopo il codice è finito): il modulo la aggiunge, tenendo ciò che è già scritto */
            Shell.moduloPassword(el, Object.assign({}, opz, { resto: 0 })); const g = el.querySelector('form'); g.nuova.value = nu; g.conferma.value = nu; g.nuova.dispatchEvent(new Event('input'));
            return errCampo(g.attuale, 'Scrivi la password attuale');
          }
          Shell.utente = Object.assign({}, Shell.utente, { haPassword: true }); mem(localStorage, 'np:pwdopo:' + u.id, null);
          if (U.$('#top')) Shell.barra();
          UI.toast(ha ? 'Password cambiata: gli altri dispositivi dovranno entrare di nuovo' : 'Password impostata: la prossima volta entri con email e password');
          if (opz.fatto) opz.fatto();
        });
      };
    },

    /* pagina iniziale: documenti propri, condivisi, cestino; gli elenchi lunghi mostrano i primi e "Altri N" */
    async home(el) {
      const c = Shell.cfg, u = Shell.utente;
      const docs = await D.documenti.elenca(c.app);
      const miei = docs.filter((d) => d.ruolo === 'proprietario' && !d.eliminato), cond = docs.filter((d) => d.ruolo !== 'proprietario' && !d.eliminato), cest = docs.filter((d) => d.eliminato && d.ruolo === 'proprietario');
      const scheda = (d) => '<a class="dcard" data-doc="' + d.id + '" href="#/d/' + d.id + '"><span class="dico">' + c.icoDoc + '</span><span class="dtx"><b>' + esc(d.titolo) + '</b><small class="muted">' + esc(U.fa(d.modificato)) + (d.ruolo !== 'proprietario' ? ' - di ' + esc(Shell.nome(d.proprietario)) : '') + '</small></span>' +
        '<span class="dmem">' + d.membri.slice(0, 3).map((m) => UI.avatar(Shell.profiloDi(m), 22)).join('') + '</span>' + (d.ruolo !== 'proprietario' ? '<span class="chip">' + UI.ruolo(d.ruolo) + '</span>' : '') +
        '<button class="ib0" data-pop data-m="' + d.id + '" aria-label="Azioni">' + ico('menu') + '</button></a>';
      /* pagina iniziale del tutto vuota (nessun documento proprio o condiviso fuori dal cestino): porta la classe "vuota" e, se l'app
         dichiara un suo benvenuto (cfg.benvenuto), le sezioni vuote non si disegnano: al loro posto c'è ciò che l'app mette con decoraHome */
      const vuota = !miei.length && !cond.length, sezioni = !(vuota && c.benvenuto);
      el.innerHTML = '<div class="home' + (vuota ? ' vuota' : '') + '">' +
        '<div class="hhead"><div><p class="ey">Ciao ' + esc((u.nome || '').split(' ')[0] || '') + '</p><h1>' + esc(c.titoloHome) + ' ' + Shell.i(c.aiutoHome || '') + '</h1></div><div class="acts">' + (c.azioniHome || '') + '<button class="btn pri" data-c="nuovo">' + ico('plus') + esc(c.nuovo) + '</button></div></div>' +
        '<div id="intro-home"></div>' + (sezioni ? '<section><h2 class="sez">Tue <span class="cnt">' + miei.length + '</span></h2>' + (miei.length ? '<div class="dlist" data-l="mie">' + miei.map(scheda).join('') + '</div>' : '<p class="vuoto muted">' + esc(c.vuoto) + '</p>') + '</section>' +
        '<section><h2 class="sez">Condivise con te <span class="cnt">' + cond.length + '</span></h2>' + (cond.length ? '<div class="dlist" data-l="condivise">' + cond.map(scheda).join('') + '</div>' : '<p class="vuoto muted">Quando qualcuno ti invita, il documento compare qui.</p>') + '</section>' : '') +
        (cest.length ? '<details class="cest"><summary>' + ico('trash') + 'Cestino (' + cest.length + ')</summary><div class="dlist" data-l="cestino">' + cest.map((d) => '<div class="dcard off"><span class="dico">' + c.icoDoc + '</span><span class="dtx"><b>' + esc(d.titolo) + '</b><small class="muted">eliminato ' + esc(U.fa(d.eliminato)) + '</small></span><button class="btn sm" data-r="' + esc(d.id) + '">' + ico('undo') + 'Ripristina</button><button class="ib0" data-dd="' + esc(d.id) + '" aria-label="Elimina per sempre" title="Elimina per sempre">' + ico('trash') + '</button></div>').join('') + '</div></details>' : '') +
        '</div>';
      U.$$('[data-l]', el).forEach((l) => UI.accorcia(l, PRIMI, 'home-' + l.dataset.l));
      if (c.introHome) c.introHome(U.$('#intro-home', el), Shell);
      if (c.decoraHome) c.decoraHome(el, docs);
      Shell.promemoria(docs);
      el.onclick = async (e) => {
        const m = e.target.closest('[data-m]'), r = e.target.closest('[data-r]'), b = e.target.closest('[data-c]'), dd = e.target.closest('[data-dd]');
        if (dd) {
          const d = docs.find((x) => x.id === dd.dataset.dd); if (!d || !(await UI.conferma('Eliminare per sempre?', '"' + d.titolo + '" viene cancellato con tutto il contenuto, i file e le condivisioni. Non si può annullare.', 'Elimina per sempre', true))) return;
          try { await D.documenti.distruggi(d.id); UI.toast('Documento eliminato per sempre'); } catch (er) { UI.errore(er); } Shell.disegna(); return;
        }
        if (m) { e.preventDefault(); const d = docs.find((x) => x.id === m.dataset.m); const voci = [{ testo: 'Apri', ico: 'chev', fai: () => Shell.vai('d/' + d.id) }];
          if (d.ruolo !== 'lettore') voci.push({ testo: 'Rinomina', ico: 'edit', fai: () => Shell.rinomina(d) });
          if (d.ruolo === 'proprietario') voci.push({ testo: 'Condividi', ico: 'share', fai: () => Shell.condividi(d) }, '-', { testo: 'Sposta nel cestino', ico: 'trash', pericolo: true, fai: async () => {
            try { await D.documenti.elimina(d.id); UI.toast('Spostato nel cestino', '', { testo: 'Annulla', fai: async () => { try { await D.documenti.ripristina(d.id); } catch (er) { UI.errore(er); } Shell.disegna(); } }); } catch (er) { UI.errore(er); }
            Shell.disegna();
          } });
          if (d.ruolo !== 'proprietario') voci.push('-', { testo: 'Esci dal documento', ico: 'out', pericolo: true, fai: async () => {
            if (!(await UI.conferma('Uscire dal documento?', 'Non vedrai più "' + d.titolo + '". Per rientrare servirà un nuovo invito del proprietario.', 'Esci dal documento', true))) return;
            try { await D.condivisione.esci(d.id); UI.toast('Sei uscito dal documento'); } catch (er) { UI.errore(er); } Shell.disegna();
          } });
          UI.menu(m, voci); return; }
        if (r) { try { await D.documenti.ripristina(r.dataset.r); } catch (er) { UI.errore(er); } Shell.disegna(); return; }
        if (b && b.dataset.c === 'nuovo') return Shell.nuovo();
        if (b && c.azioneHome) c.azioneHome(b.dataset.c, Shell);
      };
    },
    async nuovo(preimpostata) {
      const c = Shell.cfg;
      try {
        const scelta = preimpostata || (c.sceltaNuovo ? await c.sceltaNuovo() : { titolo: await UI.chiedi(c.nuovo, '', 'Titolo') });
        if (!scelta || scelta.titolo === null) return;
        const d = await D.documenti.crea(c.app, scelta.titolo);
        await c.creaContenuto(d, scelta);
        Shell.vai('d/' + d.id);
      } catch (e) { UI.errore(e); }
    },
    async rinomina(d) {
      const t = await UI.chiedi('Rinomina', d.titolo, 'Titolo'); if (t === null || !t.trim()) return;
      try { await D.documenti.rinomina(d.id, t); if (Shell.doc && Shell.doc.id === d.id) { Shell.doc.titolo = t.trim(); Shell.barra(); } else Shell.disegna(); } catch (e) { UI.errore(e); }
    },

    /* profilo (punto 164): foto e nome, poi la password e i dispositivi collegati, che valgono subito senza "Salva".
       `apri` indica la sezione da mostrare aperta ('password' o 'dispositivi') */
    async profilo(apri) {
      const u = Shell.utente, resto = await Shell.restoCodice(); let avatar = u.avatar, elenco = [];
      const sez = (id, titolo, corpo) => '<details class="sezione" data-s="' + id + '"' + (apri === id ? ' open' : '') + '><summary><span>' + titolo + '</span><small data-r="' + id + '"></small>' + ico('chevd') + '</summary><div class="sez-c">' + corpo + '</div></details>';
      const w = UI.modale('<h2>Profilo</h2><div class="prof"><span id="pav">' + UI.avatar(u, 64) + '</span><div class="col gap"><button class="btn sm" data-c="foto">' + ico('image') + 'Cambia foto</button><button class="btn sm link" data-c="nofoto">Usa le iniziali</button></div></div>' +
        '<label class="campo"><span>Nome</span><input name="nome" autocomplete="name" value="' + esc(u.nome || '') + '"></label><label class="campo"><span>Email</span><input value="' + esc(u.email) + '" disabled></label>' +
        '<div class="azioni"><button class="btn" data-x>Annulla</button><button class="btn pri" data-c="salva">Salva</button></div>' +
        '<div class="psez">' + sez('password', 'Password ' + Shell.i('accesso'), '<div data-pw></div>') +
        sez('dispositivi', 'Dispositivi collegati ' + Shell.i('dispositivi'), '<div id="disp" class="plist2"><p class="muted small">Un momento...</p></div><div class="azioni sx"><button class="btn sm" data-c="altri" disabled>Esci dagli altri</button></div>') + '</div>' +
        (D.modo === 'prova' ? '' : '<p class="small"><button class="btn link" data-c="conto">Elimina il conto</button></p>'), { classe: 'stretta', chiusa: () => { Shell.suSessioni = null; } });
      const ridisegna = () => { U.$('#pav', w.el).innerHTML = UI.avatar(Object.assign({}, u, { avatar }), 64); };
      const riassunto = (id, t, punto) => { const e = w.el.querySelector('[data-r="' + id + '"]'); e.textContent = t; e.classList.toggle('punto', !!punto); };
      const modulo = async (r) => {
        riassunto('password', Shell.utente.haPassword === true ? 'impostata' : 'da impostare', Shell.passwordManca());
        Shell.moduloPassword(U.$('[data-pw]', w.el), { resto: r, fatto: async () => { const n = await Shell.restoCodice(); if (document.contains(w.el)) modulo(n); } });
      };
      /* dispositivi collegati: questo per primo, poi gli altri dal più recente; ognuno degli altri si scollega da qui */
      const dispositivi = async () => {
        const el = U.$('#disp', w.el); if (!el) return;
        try { elenco = await D.accesso.sessioni(); } catch (er) { el.innerHTML = '<p class="muted small">' + esc(er.message || 'L\'elenco non è disponibile') + '</p>'; riassunto('dispositivi', ''); return; }
        elenco = elenco.filter((x) => x.questa).concat(elenco.filter((x) => !x.questa));
        el.innerHTML = elenco.map((x, i) => '<div class="prow"><span class="dico disp">' + ico(/iPhone|iPad|Android|telefono|tablet/i.test(x.etichetta) ? 'phone' : 'monitor') + '</span><span class="ptx"><b>' + esc(x.etichetta) + '</b><small class="muted">' + esc([x.app, x.ultimoUso ? 'ultimo uso ' + U.fa(x.ultimoUso) : '', x.persistente ? '' : 'fino alla chiusura del browser'].filter(Boolean).join(' - ')) + '</small></span>' +
          (x.questa ? '<span class="chip">questo dispositivo</span>' : '<button class="btn sm" data-ses="' + i + '" aria-label="Scollega ' + esc(x.etichetta) + '">Scollega</button>') + '</div>').join('') || '<p class="muted small">Nessun dispositivo collegato.</p>';
        const altri = elenco.filter((x) => !x.questa).length; riassunto('dispositivi', altri ? (altri + 1) + ' dispositivi' : 'solo questo'); w.el.querySelector('[data-c=altri]').disabled = !altri;
      };
      Shell.suSessioni = dispositivi; modulo(resto); dispositivi();
      if (apri) setTimeout(() => { const d = w.el.querySelector('[data-s="' + apri + '"]'), c = d && (d.querySelector('.sez-c input:not([hidden])') || d.querySelector('summary')); if (d) d.scrollIntoView({ block: 'nearest' }); if (c) c.focus(); }, 60);
      w.el.onclick = async (e) => {
        const ses = e.target.closest('[data-ses]'), b = e.target.closest('[data-c]');
        try {
          if (ses) { const x = elenco[+ses.dataset.ses]; ses.disabled = true; await D.accesso.chiudiSessione(x.id); UI.toast('Scollegato: ' + x.etichetta); return dispositivi(); }
          if (!b) return;
          if (b.dataset.c === 'altri') {
            if (!(await UI.conferma('Uscire dagli altri dispositivi?', 'Resti collegato solo qui. Sugli altri telefoni e computer servirà entrare di nuovo.', 'Esci dagli altri'))) return;
            const r = await D.accesso.esciAltri(), n = (r && r.chiuse) || 0; UI.toast(n === 1 ? '1 dispositivo scollegato' : n + ' dispositivi scollegati'); return dispositivi();
          }
          if (b.dataset.c === 'conto') { w.chiudi(); return Shell.eliminaConto(); }
        } catch (er) { UI.errore(er); return dispositivi(); }
        try {
          if (b.dataset.c === 'foto') { const [f] = await U.scegliFile('image/*'); if (f) { avatar = (await U.riduciImmagine(f, 160)).dataUrl; ridisegna(); } }
          if (b.dataset.c === 'nofoto') { avatar = null; ridisegna(); }
          if (b.dataset.c === 'salva') { Shell.utente = await D.profilo.salva({ nome: w.el.querySelector('[name=nome]').value, avatar }); Shell.persone = await D.profilo.leggi(); Shell.tema(); w.chiudi(); Shell.barra(); UI.toast('Profilo salvato'); }
        } catch (er) { UI.errore(er && er.message ? er : new Error('La foto non si può leggere: scegline un\'altra')); }
      };
    },

    /* impostazioni: sezioni chiudibili con il riassunto in testata; ogni scelta vale subito e si salva da sola.
       In fondo nome, versione e firma. `apri` indica la sezione da mostrare aperta (per esempio 'backup'). */
    impostazioni(apri) {
      const c = Shell.cfg, A = N.Avvio, pr = Object.assign({ tema: 'sistema' }, Shell.utente.preferenze);
      const TEMI = [['sistema', 'Automatico'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']], AVVII = [['tempo', 'A tempo'], ['tocco', 'A tocco'], ['no', 'Spenta']];
      const dice = (l, v) => (l.find((x) => x[0] === v) || l[0])[1], icone0 = pr.spiegazioni !== false;
      if (A) pr.avvio = A.modo();
      const sez = (id, titolo, corpo, aperta) => '<details class="sezione" data-s="' + id + '"' + (aperta ? ' open' : '') + '><summary><span>' + titolo + '</span><small data-r="' + id + '"></small>' + ico('chevd') + '</summary><div class="sez-c">' + corpo + '</div></details>';
      const w = UI.modale('<h2>Impostazioni ' + Shell.i('impostazioni') + '</h2>' +
        sez('aspetto', 'Aspetto', '<div class="campo"><span>Tema</span>' + UI.segmenti('tema', TEMI, pr.tema, 'Tema') + '</div>' + (A ? '<div class="campo"><span>Schermata di avvio</span>' + UI.segmenti('avvio', AVVII, pr.avvio, 'Schermata di avvio') + '</div>' : ''), apri !== 'backup') +
        sez('aiuto', 'Aiuto', '<label class="sw"><input type="checkbox" name="spiegazioni"' + (icone0 ? ' checked' : '') + '><span>Icone <span class="ibtn finto">i</span> accanto alle funzioni</span></label><button class="btn" data-c="guida">' + ico('book') + 'Apri la Guida</button>', apri !== 'backup') +
        sez('backup', 'Backup ' + Shell.i('backup'), '<div class="azioni sx"><button class="btn" data-c="scarica">' + ico('down') + 'Scarica backup</button><button class="btn" data-c="ripristina">' + ico('up') + 'Ripristina da file</button></div><p class="muted small" id="spazio"></p>', apri === 'backup' || Shell.backupDaFare) +
        (Shell.aggiorna ? '<button class="btn pri largo" data-c="aggiorna">Aggiorna alla versione nuova</button>' : '') +
        '<p class="firma"><span class="mono">' + esc(c.nome) + ' ' + esc(Shell.versione) + (D.modo === 'prova' ? ' - modalità prova' : '') + '</span><b>nautargo</b></p>',
        { classe: 'stretta', chiusa: () => { if ((pr.spiegazioni !== false) !== icone0) Shell.ridisegna(); } });
      const riassunti = () => {
        const r = (id, t) => { const e = w.el.querySelector('[data-r="' + id + '"]'); if (e) e.textContent = t; };
        r('aspetto', dice(TEMI, pr.tema)); r('aiuto', pr.spiegazioni !== false ? 'icone accese' : 'icone spente');
        r('backup', Shell.ultimoBackup ? 'ultimo ' + U.fa(Shell.ultimoBackup) : 'mai fatto');
        w.el.querySelector('[data-r="backup"]').classList.toggle('punto', !!Shell.backupDaFare);
      };
      /* la scelta vale subito su questo dispositivo, poi si salva nel profilo: se il salvataggio non riesce l'app lo dice */
      const imposta = async (k, v) => {
        pr[k] = v; Shell.utente.preferenze = Object.assign({}, Shell.utente.preferenze, { [k]: v }); Shell.tema(); riassunti();
        try { Shell.utente = await D.profilo.salva({ preferenze: { [k]: v } }); } catch (er) { UI.errore(er); }
      };
      riassunti(); Shell.promemoria().then(riassunti);
      try { if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((s) => { const e = U.$('#spazio', w.el); if (e && s && s.usage != null) e.textContent = 'Spazio usato su questo dispositivo: ' + U.peso(s.usage); }); } catch (e) { /* */ }
      w.el.addEventListener('scelta', (e) => imposta(e.detail.nome, e.detail.valore));
      w.el.addEventListener('change', (e) => { if (e.target.name === 'spiegazioni') imposta('spiegazioni', e.target.checked); });
      w.el.onclick = async (e) => {
        const b = e.target.closest('[data-c]'); if (!b) return; const k = b.dataset.c;
        if (k === 'guida') return N.Aiuto.guida();
        if (k === 'aggiorna') return Shell.aggiorna();
        if (k === 'scarica') { await Shell.scaricaBackup(); riassunti(); }
        if (k === 'ripristina' && await Shell.ripristinaBackup()) w.chiudi();
      };
    },
    ridisegna() { if (Shell.vista) { try { Shell.vista.chiudi && Shell.vista.chiudi(); } catch (e) { console.error(e); } } Shell.vista = null; Shell.doc = null; Shell.disegna(); },
    i(id) { return N.Aiuto ? N.Aiuto.i(id) : ''; },

    /* rubrica (punto 165): condivisa tra le due app */
    async rubrica() {
      const w = UI.modale('<h2>Rubrica ' + Shell.i('rubrica') + '</h2><form class="riga"><input name="nome" placeholder="Nome" aria-label="Nome"><input name="email" type="email" placeholder="email@esempio.it" aria-label="Email" required><button class="btn pri">' + ico('plus') + 'Aggiungi</button></form><div id="rlist" class="plist2"></div>', { classe: 'media' });
      let r = [];
      const lista = async () => {
        r = await D.rubrica.elenca(); const el = U.$('#rlist', w.el); U.$$('.altri', w.el).forEach((x) => x.remove());
        el.innerHTML = r.length ? r.map((c) => '<div class="prow">' + UI.avatar({ id: c.utente || c.email, nome: c.nome }, 30) + '<span class="ptx"><b>' + esc(c.nome) + '</b><small class="muted">' + esc(c.email) + (c.utente ? '' : ' - non ancora registrato') + '</small></span><button class="ib0" data-del="' + c.id + '" aria-label="Rimuovi ' + esc(c.nome) + '">' + ico('trash') + '</button></div>').join('') : '<p class="muted">Nessun contatto: aggiungi nome ed email esatta.</p>';
        UI.accorcia(el, PRIMI, 'rubrica');
      };
      const prova = async (f) => { try { await f(); } catch (er) { UI.errore(er); } await lista().catch(() => { /* */ }); };
      await lista();
      w.el.querySelector('form').onsubmit = (e) => { e.preventDefault(); const f = e.target; prova(async () => { await D.rubrica.aggiungi({ nome: f.nome.value, email: f.email.value }); f.reset(); }); };
      /* eliminare non chiede conferma: si annulla dall'avviso */
      w.el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-del]'), c = b && r.find((x) => x.id === b.dataset.del); if (!c) return;
        prova(async () => { await D.rubrica.rimuovi(c.id); UI.toast('Rimosso: ' + c.nome, '', { testo: 'Annulla', fai: () => prova(() => D.rubrica.aggiungi({ nome: c.nome, email: c.email })) }); });
      });
    },

    /* condivisione (punto 166): membri e ruoli, invito da rubrica, link con ruolo e scadenza */
    async condividi(d) {
      const prop = d.ruolo === 'proprietario';
      const w = UI.modale('<h2>Condividi "' + esc(d.titolo) + '" ' + Shell.i('condivisione') + '</h2><div id="cmem" class="plist2"></div>' +
        (prop ? '<h3 class="h3">Invita dalla rubrica</h3><form class="riga" id="cinv"><select name="email" aria-label="Contatto" required></select><select name="ruolo" aria-label="Ruolo"><option value="editor">Editor</option><option value="lettore">Lettore</option></select><button class="btn pri">Invita</button></form>' +
          '<h3 class="h3">Link di invito</h3><form class="riga" id="clink"><select name="ruolo" aria-label="Ruolo del link"><option value="lettore">Lettore</option><option value="editor">Editor</option></select><select name="giorni" aria-label="Scadenza"><option value="7">Scade tra 7 giorni</option><option value="30">Scade tra 30 giorni</option><option value="0">Senza scadenza</option></select><button class="btn">' + ico('link') + 'Crea link</button></form><div id="clinks"></div>' : '<p class="muted small">Solo il proprietario gestisce inviti e ruoli.</p>'), { classe: 'media' });
      let mem = [];
      const ridisegna = async () => {
        mem = await D.condivisione.membri(d.id);
        U.$('#cmem', w.el).innerHTML = mem.map((m, i) => '<div class="prow">' + UI.avatar(m.utente ? Shell.profiloDi(m.utente) : { id: m.email, nome: m.email }, 30) + '<span class="ptx"><b>' + esc(m.nome) + (m.utente === Shell.utente.id ? ' (tu)' : '') + '</b><small class="muted">' + esc(m.inAttesa ? 'invito in attesa del primo accesso' : m.email || '') + '</small></span>' +
          (prop && m.ruolo !== 'proprietario' ? '<select data-ruolo="' + (m.utente || '') + '" aria-label="Ruolo di ' + esc(m.nome) + '"' + (m.inAttesa ? ' disabled' : '') + '><option value="editor"' + (m.ruolo === 'editor' ? ' selected' : '') + '>Editor</option><option value="lettore"' + (m.ruolo === 'lettore' ? ' selected' : '') + '>Lettore</option></select><button class="ib0" data-rim="' + i + '" aria-label="Rimuovi ' + esc(m.nome) + '">' + ico('x') + '</button>' : '<span class="chip">' + UI.ruolo(m.ruolo) + '</span>') + '</div>').join('');
        if (!prop) return;
        const rub = await D.rubrica.elenca(), gia = mem.map((m) => m.email);
        const sel = w.el.querySelector('#cinv [name=email]'), lib = rub.filter((c) => !gia.includes(c.email));
        sel.innerHTML = lib.length ? lib.map((c) => '<option value="' + esc(c.email) + '">' + esc(c.nome) + ' - ' + esc(c.email) + '</option>').join('') : '<option value="">Rubrica vuota o già tutti invitati</option>';
        sel.disabled = !lib.length; w.el.querySelector('#cinv button').disabled = !lib.length;
        const ls = await D.condivisione.links(d.id), base = location.href.split('#')[0];
        U.$('#clinks', w.el).innerHTML = ls.map((l) => { const scad = l.scadenza && new Date(l.scadenza) < new Date(); return '<div class="lrow' + (scad ? ' off' : '') + '"><input readonly aria-label="Link di invito" value="' + esc(base + '#/invito/' + l.codice) + '"><span class="chip">' + UI.ruolo(l.ruolo) + '</span><small class="muted">' + (l.scadenza ? (scad ? 'scaduto' : 'fino al ' + U.data(l.scadenza)) : 'senza scadenza') + '</small><button class="ib0" data-copia aria-label="Copia">' + ico('copy') + '</button><button class="ib0" data-rev="' + l.codice + '" aria-label="Revoca">' + ico('trash') + '</button></div>'; }).join('');
      };
      /* ogni scrittura dichiara l'esito: se non riesce lo dice e l'elenco torna a mostrare ciò che è salvato */
      const prova = async (f) => { try { await f(); } catch (er) { UI.errore(er); } await ridisegna().catch(() => { /* */ }); };
      await ridisegna();
      if (prop) {
        w.el.querySelector('#cinv').onsubmit = (e) => { e.preventDefault(); const f = e.target; if (!f.email.value) return; prova(async () => { const r = await D.condivisione.invita(d.id, f.email.value, f.ruolo.value); UI.toast(r.diretto ? 'Aggiunto al documento' : 'Invito in attesa: si attiva al primo accesso'); }); };
        w.el.querySelector('#clink').onsubmit = (e) => { e.preventDefault(); const f = e.target; prova(() => D.condivisione.creaLink(d.id, f.ruolo.value, +f.giorni.value)); };
      }
      w.el.addEventListener('change', (e) => { const s = e.target.closest('[data-ruolo]'); if (s) prova(async () => { await D.condivisione.cambiaRuolo(d.id, s.dataset.ruolo, s.value); UI.toast('Ruolo aggiornato'); }); });
      w.el.addEventListener('click', async (e) => {
        const r = e.target.closest('[data-rim]'), v = e.target.closest('[data-rev]'), cp = e.target.closest('[data-copia]');
        /* togliere una persona non chiede conferma: si annulla dall'avviso, che la invita di nuovo con lo stesso ruolo */
        if (r) { const m = mem[+r.dataset.rim]; prova(async () => { await D.condivisione.rimuovi(d.id, m.utente || '', m.invito || null); UI.toast('Rimosso: ' + m.nome, '', { testo: 'Annulla', fai: () => prova(() => D.condivisione.invita(d.id, m.email, m.ruolo)) }); }); }
        if (v) prova(async () => { await D.condivisione.revocaLink(v.dataset.rev); UI.toast('Link revocato'); });
        if (cp) { const i = cp.parentNode.querySelector('input'); i.select(); try { await navigator.clipboard.writeText(i.value); UI.toast('Link copiato'); } catch (er) { document.execCommand('copy'); UI.toast('Link copiato'); } }
      });
    },

    /* backup (punti 157, 170): un file con tutto; il ripristino dice prima che cosa entra e aggiunge copie, senza toccare l'esistente */
    backup() { Shell.impostazioni('backup'); },
    async scaricaBackup() {
      const c = Shell.cfg;
      try {
        const dati = await D.backup.esporta(c.app, c.esportaContenuto);
        U.scarica(JSON.stringify(dati, null, 1), c.app + '-backup-' + U.oggi() + '.json', 'application/json');
        UI.toast(quanti(dati.documenti.length) + ' nel backup'); await Shell.promemoria(); return true;
      } catch (er) { UI.errore(er); return false; }
    },
    async ripristinaBackup() {
      const c = Shell.cfg; let fatti = 0, n = 0;
      try {
        const [f] = await U.scegliFile('.json,application/json'); if (!f) return false;
        let dati = null; try { dati = JSON.parse(await U.leggiTesto(f)); } catch (e) { /* non è un file leggibile */ }
        if (!dati || dati.formato !== 'nautargo-backup' || dati.app !== c.app || !Array.isArray(dati.documenti)) throw new Error('Il file non è un backup di ' + c.nome);
        n = dati.documenti.length; if (!n) throw new Error('Il backup non contiene documenti');
        if (!(await UI.conferma('Ripristina da file', 'Il backup del ' + U.data(dati.data) + ' contiene ' + quanti(n) + ': ' + (n === 1 ? 'entra come copia' : 'entrano come copie') + ', senza toccare ciò che hai già.', 'Ripristina'))) return false;
        for (const x of dati.documenti) { const d = await D.documenti.crea(c.app, x.documento.titolo + ' (ripristino)'); await c.importaContenuto(d, x.contenuto); fatti++; }
        UI.toast(n === 1 ? '1 documento ripristinato' : n + ' documenti ripristinati'); Shell.disegna(); return true;
      } catch (er) { UI.errore(fatti ? new Error('Ripristino interrotto dopo ' + fatti + ' su ' + n + ': ' + er.message) : er); if (fatti) Shell.disegna(); return false; }
    }
  };

  N.Shell = Shell; N.Sync = Sync; N.Pres = Pres; N.TAB = TAB;
})(window.N = window.N || {});

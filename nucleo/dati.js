/* nucleo - strato dati isolato (punti 149, 167, 272).
   Questa è l'adattatore "locale": simula il server sul dispositivo, con le stesse regole dei ruoli
   che in produzione applicherà il database (RLS). L'adattatore Supabase avrà gli stessi nomi di funzione. */
(function (N) {
  'use strict';
  const U = N.U, KV = N.KV, C = N.Canale;
  const RUOLI = ['lettore', 'editor', 'proprietario'];
  const livello = (r) => RUOLI.indexOf(r);
  const errore = (codice, msg) => { const e = new Error(msg); e.codice = codice; return e; };
  /* la sessione di questa scheda nasce breve o persistente, come sul server:
     - breve: vive nella scheda (sessionStorage) fino alla sua scadenza; se non è di un utente di esempio passa alle altre schede che la chiedono;
     - persistente ("Resta collegato"): resta sul dispositivo (localStorage) e vale per ogni scheda che non ne ha una sua.
     Qui c'è solo il gettone: la sessione vera sta nella tabella "sessioni", come sul server. */
  const leggiJ = (a, k) => JSON.parse(a.getItem(k) || 'null');
  const sess = {
    _m: null, _semina: null,
    leggi() {
      if (sess._semina) return { u: sess._semina };
      const ora = Date.now(), vale = (s) => (s && typeof s === 'object' && s.u && s.g && (!s.scade || s.scade > ora) ? s : null);
      let s = null; try { s = leggiJ(sessionStorage, 'np:sessione'); } catch (e) { /* senza archivio vale la copia in memoria */ }
      if (vale(s) || vale(sess._m)) return vale(s) || sess._m;
      try { s = leggiJ(localStorage, 'np:sessione-prova'); } catch (e) { s = null; }
      return vale(s);
    },
    get() { const s = sess.leggi(); return s ? s.u : null; },
    metti(s) {
      sess._m = s;
      try { if (s.breve) sessionStorage.setItem('np:sessione', JSON.stringify(s)); else sessionStorage.removeItem('np:sessione'); } catch (e) { /* */ }
      if (!s.breve) { try { localStorage.setItem('np:sessione-prova', JSON.stringify(s)); } catch (e) { /* */ } }
      if (s.breve && !s.sola) Breve.tieni(); else Breve.lascia();
    },
    /* toglie la sessione in uso: quella della scheda, altrimenti quella che resta sul dispositivo */
    togli() {
      const s = sess.leggi(); sess._m = null; if (!s) return;
      try { sessionStorage.removeItem('np:sessione'); } catch (e) { /* */ }
      if (!s.breve) { try { const l = leggiJ(localStorage, 'np:sessione-prova'); if (l && l.g === s.g) localStorage.removeItem('np:sessione-prova'); } catch (e) { /* */ } }
      Breve.lascia();
    }
  };
  const tab = async (nome) => (await KV.get('srv:' + nome)) || {};
  const mutaTab = (nome, fn) => KV.muta('srv:' + nome, async (v) => { v = v || {}; const r = await fn(v); return r === undefined ? v : r; });
  const SCHEDA = U.uid();
  const avvisa = (cosa, extra) => C.invia(Object.assign({ t: 'dati', cosa, da: sess.get(), scheda: SCHEDA }, extra || {}));

  /* sessione breve ("Resta collegato" spento): una scheda nuova la chiede all'avvio a quelle già aperte della stessa app, così vale
     fino alla chiusura del browser. Chi ne tiene una lo segnala con un lucchetto condiviso: la scheda nuova aspetta solo se qualcuno può
     rispondere. Serve anche all'adattatore del server, che qui mette la sua risposta (offri). */
  const Breve = (() => {
    const app = () => (N.APP || {}).id || '', nome = () => 'np:breve:' + app(), lucchetti = () => (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request ? navigator.locks : null);
    let dai = () => null, tenuto = false, molla = null, giro = 0;
    C.on((m) => { if (!m || m.t !== 'sessione?' || m.app !== app() || !m.da) return; let s = null; try { s = dai(); } catch (e) { s = null; } if (s) C.invia({ t: 'sessione!', app: app(), per: m.da, s }); });
    return {
      offri(f) { dai = f; },
      tieni() { const l = lucchetti(); if (tenuto || !l) return; tenuto = true; const g = ++giro; try { l.request(nome(), { mode: 'shared' }, () => new Promise((ok) => { if (!tenuto || g !== giro) ok(); else molla = ok; })).catch(() => { /* */ }); } catch (e) { /* */ } },
      lascia() { tenuto = false; giro++; if (molla) { molla(); molla = null; } },
      async chiedi() {
        let attesa = 250; const l = lucchetti();
        try { if (l && l.query) { if (!((await l.query()).held || []).some((x) => x.name === nome())) return null; attesa = 1500; } } catch (e) { /* si aspetta poco */ }
        return new Promise((ok) => {
          const io = U.uid(); let via = () => { /* */ };
          const fine = (s) => { clearTimeout(t); via(); ok(s && typeof s === 'object' ? s : null); }, t = setTimeout(() => fine(null), attesa);
          via = C.on((m) => { if (m && m.t === 'sessione!' && m.per === io && m.app === app()) fine(m.s); });
          C.invia({ t: 'sessione?', app: app(), da: io });
        });
      }
    };
  })();

  async function io() { const id = sess.get(); if (!id) return null; const p = (await tab('profili'))[id]; return p ? Object.assign({ haPassword: false }, p) : null; }
  /* la sessione non vale più (scaduta, chiusa da un'altra scheda o da un altro dispositivo): il guscio torna alla schermata di accesso */
  function caduta() { sess.togli(); if (N.D === D && N.Shell && N.Shell.sessioneCaduta) N.Shell.sessioneCaduta('Sessione chiusa: entra di nuovo'); }
  async function devoEssere() { const u = await io(); if (!u) { if (N.Shell && N.Shell.utente) caduta(); throw errore('accesso', 'Accesso richiesto'); } return u; }
  async function ruoloSu(docId, uid) {
    const docs = await tab('documenti'); const d = docs[docId]; if (!d) return null;
    if (d.proprietario === uid) return 'proprietario';
    const m = (await tab('membri'))[docId + '|' + uid]; return m ? m.ruolo : null;
  }
  async function serve(docId, minimo) {
    const u = await devoEssere(); const r = await ruoloSu(docId, u.id);
    if (!r || livello(r) < livello(minimo)) throw errore('permesso', 'Il tuo ruolo su questo documento non consente l\'operazione');
    return { u, r };
  }
  /* inviti per email in attesa: si attivano al primo accesso con quella email */
  async function attivaInviti(u) {
    const inv = await tab('inviti'); let n = 0;
    for (const k of Object.keys(inv)) {
      const i = inv[k];
      if (i.tipo === 'email' && !i.usato && i.email === u.email) {
        await mutaTab('membri', (m) => { m[i.documento + '|' + u.id] = { documento: i.documento, utente: u.id, ruolo: i.ruolo, dal: U.ora() }; });
        await mutaTab('inviti', (t) => { t[k].usato = U.ora(); }); n++;
      }
    }
    return n;
  }

  const D = { modo: 'prova', RUOLI };

  /* nucleo 0.5: codici con scadenza, attesa e tentativi; la tabella "codici" è condivisa tra le schede come farà il server (piano 53-57) */
  const cfgCodice = () => (N.CONFIG && N.CONFIG.codice) || { cifre: 6, durataMin: 10, attesaSec: 60, tentativi: 5 };
  const cfgPwd = () => Object.assign({ min: 8, max: 200, giri: 600000, sale: 'nucleo-nautargo:', errori: 5, bloccoMin: 15, senzaAttualeMin: 10 }, (N.CONFIG || {}).password);
  const cfgSes = () => Object.assign({ giorni: 60, breveOre: 12 }, (N.CONFIG || {}).sessione);
  const EMAIL_OK = /^[^@\s]+@[^@\s]+\.[^@\s]+$/, CHIAVE_OK = /^[0-9a-f]{64}$/, APP_OK = ['iris', 'zeno'];
  const norma = (e) => String(e || '').trim().toLowerCase();
  const appQui = () => { try { return document.documentElement.dataset.app || (N.APP || {}).id || ''; } catch (e) { return (N.APP || {}).id || ''; } };
  const esa = (b) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  const cifra = () => (typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null);
  const sha = async (t) => esa(await cifra().digest('SHA-256', new TextEncoder().encode(t)));
  const minuti = (sec) => (sec < 90 ? 'un minuto' : Math.ceil(sec / 60) + ' minuti');
  /* etichetta del dispositivo, come la ricava il server dal browser che apre la sessione: "Chrome su Windows", "Safari su iPhone" */
  const etichetta = (ua) => {
    ua = String(ua || '');
    const b = /Edg\w*\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const o = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
    return o ? b + ' su ' + o : b;
  };
  /* una voce dell'elenco dei dispositivi, validata all'ingresso: vale anche per ciò che arriva dal server */
  const dataIso = (v) => { const d = typeof v === 'number' || typeof v === 'string' ? new Date(v) : null; return d && !isNaN(d.getTime()) ? d.toISOString() : null; };
  const voceSessione = (x) => (x && typeof x === 'object' && typeof x.id === 'string' && x.id && x.id.length <= 100
    ? { id: x.id, app: APP_OK.includes(x.app) ? x.app : '', etichetta: String(x.etichetta || '').trim().slice(0, 80) || 'Dispositivo', creata: dataIso(x.creata), ultimoUso: dataIso(x.ultimoUso), questa: x.questa === true, persistente: x.persistente === true } : null);
  const elencoSessioni = (l) => (Array.isArray(l) ? l : []).map(voceSessione).filter(Boolean).sort((a, b) => String(b.ultimoUso || '').localeCompare(String(a.ultimoUso || '')));
  /* apre una sessione nella tabella e la consegna a questa scheda */
  async function apriSessione(p, opz) {
    const ora = Date.now(), c = cfgSes(), g = U.codice(32), persistente = !!opz.resta, scade = ora + (persistente ? c.giorni * 86400000 : c.breveOre * 3600000);
    let ua = ''; try { ua = navigator.userAgent; } catch (e) { /* */ }
    await mutaTab('sessioni', (t) => {
      Object.keys(t).forEach((k) => { if (t[k].scade < ora) delete t[k]; });
      t[g] = { id: U.uid(), utente: p.id, app: appQui(), etichetta: etichetta(ua), creata: U.ora(), ultimoUso: U.ora(), persistente, scade, daCodice: opz.daCodice ? ora : null };
    });
    sess.metti({ u: p.id, g, scade: persistente ? 0 : scade, breve: !persistente, sola: !!opz.sola });
    await attivaInviti(p); avvisa('sessioni'); return io();
  }
  let chiesto = false;
  Breve.offri(() => { const s = sess.leggi(); return s && s.g && s.breve && !s.sola ? { u: s.u, g: s.g, scade: s.scade } : null; });
  /* una sessione chiusa altrove cade anche qui, come farebbe il server alla chiamata successiva */
  C.on(async (m) => {
    if (N.D !== D || !m || m.t !== 'dati' || m.cosa !== 'sessioni' || m.scheda === SCHEDA) return;
    const s = sess.leggi(); if (!s || !s.g) return;
    try { if (!(await tab('sessioni'))[s.g]) caduta(); } catch (e) { /* l'archivio non si legge: non si decide nulla */ }
  });

  D.accesso = {
    /* la regola della password si controlla qui, nel browser: restituisce il messaggio d'errore, oppure una stringa vuota */
    regola(p) { const n = Array.from(String(p == null ? '' : p)).length, c = cfgPwd(); return n < c.min ? 'La password deve avere almeno ' + c.min + ' caratteri' : n > c.max ? 'La password può avere al massimo ' + c.max + ' caratteri' : ''; },
    /* derivazione della chiave nel browser: al server arriva solo questa, mai la password. Lenta di proposito: chi chiama mostra che sta lavorando */
    async chiave(email, password) {
      const S = cifra(), c = cfgPwd(), te = new TextEncoder();
      if (!S) throw errore('browser', 'Qui il browser non consente l\'accesso con la password: entra con un codice via email');
      const k = await S.importKey('raw', te.encode(String(password).normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
      return esa(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(c.sale + norma(email)), iterations: c.giri }, k, 256));
    },
    async inviaCodice(email) {
      email = norma(email);
      if (!EMAIL_OK.test(email)) throw errore('email', 'Indirizzo email non valido');
      const cfg = cfgCodice(), esistente = (await tab('codici'))[email], ora = Date.now();
      if (esistente && ora - esistente.inviato < cfg.attesaSec * 1000) { const s = Math.ceil((cfg.attesaSec * 1000 - (ora - esistente.inviato)) / 1000); const e = errore('attesa', 'Puoi chiedere un nuovo codice tra ' + s + ' secondi'); e.attesa = s; throw e; }
      const c = String(Math.floor(Math.pow(10, cfg.cifre - 1) + Math.random() * 9 * Math.pow(10, cfg.cifre - 1))), link = U.codice(24);
      await mutaTab('codici', (t) => { t[email] = { codice: c, link, scade: ora + cfg.durataMin * 60000, inviato: ora, tentativi: 0 }; });
      return { inviato: true, mittente: (N.CONFIG || {}).mittente, durataMin: cfg.durataMin, attesaSec: cfg.attesaSec, codiceProva: c, linkProva: link };
    },
    /* `richiesta` lega il codice a chi lo ha chiesto: la usa il server, qui non serve. `resta` falso apre una sessione breve */
    async verificaCodice(email, codice, richiesta, resta) {
      email = norma(email); const cfg = cfgCodice(); let esito = null;
      await mutaTab('codici', (t) => {
        const c = t[email];
        if (!c) { esito = 'Nessun codice attivo per questa email: chiedine uno nuovo'; return; }
        if (c.scade < Date.now()) { delete t[email]; esito = 'Codice scaduto: chiedine uno nuovo'; return; }
        if (c.codice !== String(codice).trim()) { c.tentativi++; if (c.tentativi >= cfg.tentativi) { delete t[email]; esito = 'Troppi tentativi: chiedi un nuovo codice'; } else { const r = cfg.tentativi - c.tentativi; esito = 'Codice errato: ' + (r === 1 ? 'resta 1 tentativo' : 'restano ' + r + ' tentativi'); } return; }
        delete t[email];
      });
      if (esito) throw errore('codice', esito);
      return D.accesso._entra(email, { resta: resta !== false, daCodice: true });
    },
    async verificaLink(token, resta) {
      let email = null;
      await mutaTab('codici', (t) => { const k = Object.keys(t).find((x) => t[x].link === token && t[x].scade >= Date.now()); if (k) { email = k; delete t[k]; } });
      if (!email) throw errore('link', 'Il link non è più valido: chiedi un nuovo codice');
      return D.accesso._entra(email, { resta: resta !== false, daCodice: true });
    },
    /* accesso con la password. Un solo errore per conto inesistente, conto senza password e password errata; dopo tanti errori
       la password di quell'indirizzo resta bloccata (anche se il conto non esiste), mentre il codice via email funziona sempre */
    async entra(email, chiave, resta) {
      email = norma(email); chiave = String(chiave || ''); const c = cfgPwd(), ora = Date.now();
      const r0 = (await tab('password'))[email], prova = r0 && r0.impronta && CHIAVE_OK.test(chiave) ? await sha(r0.sale + chiave) : null;
      let attesa = 0, bene = false;
      await mutaTab('password', (t) => {
        const r = t[email] || (t[email] = { errori: 0, blocco: 0 });
        if (r.blocco > ora) { attesa = Math.ceil((r.blocco - ora) / 1000); return; }
        if (prova && r.impronta === prova && r.sale === r0.sale) { r.errori = 0; r.blocco = 0; bene = true; return; }
        r.errori = (r.errori || 0) + 1;
        if (r.errori >= c.errori) { r.errori = 0; r.blocco = ora + c.bloccoMin * 60000; attesa = c.bloccoMin * 60; }
      });
      if (attesa) { const e = errore('attesa', 'Troppi tentativi: la password resta bloccata per ' + minuti(attesa)); e.attesa = attesa; throw e; }
      const p = bene ? Object.values(await tab('profili')).find((x) => x.email === email) : null;
      if (!p) throw errore('credenziali', 'Email o password non corretti');
      return apriSessione(p, { resta: resta !== false, daCodice: false });
    },
    /* imposta o cambia la password. `attuale` (la chiave della password attuale) può mancare solo se il conto non ne ha una, oppure
       se la sessione è nata da un codice o da un link dell'email da pochi minuti. Chiude le altre sessioni del conto */
    async impostaPassword(chiave, attuale) {
      const u = await devoEssere(), s = sess.leggi(), c = cfgPwd(), ora = Date.now();
      if (!CHIAVE_OK.test(String(chiave || ''))) throw errore('password', 'Password non valida');
      const r0 = (await tab('password'))[u.email], ses = (await tab('sessioni'))[s.g];
      const recente = !!(ses && ses.daCodice && ora - ses.daCodice < c.senzaAttualeMin * 60000);
      if (r0 && r0.impronta && !recente && (!CHIAVE_OK.test(String(attuale || '')) || await sha(r0.sale + attuale) !== r0.impronta)) throw errore('credenziali', attuale ? 'La password attuale non è corretta' : 'Scrivi la password attuale');
      const sale = U.codice(16), impronta = await sha(sale + chiave); let chiuse = 0;
      await mutaTab('password', (t) => { t[u.email] = { sale, impronta, errori: 0, blocco: 0, il: U.ora() }; });
      await mutaTab('profili', (t) => { if (t[u.id]) t[u.id].haPassword = true; });
      await mutaTab('sessioni', (t) => { Object.keys(t).forEach((g) => { if (t[g].utente === u.id && g !== s.g) { delete t[g]; chiuse++; } }); });
      if (chiuse) avvisa('sessioni');
      return { ok: true };
    },
    /* per quanti millisecondi ancora si può impostare la password senza quella attuale (0: serve) */
    async codiceRecente() { const s = sess.leggi(), r = s && s.g ? (await tab('sessioni'))[s.g] : null, resto = r && r.daCodice ? r.daCodice + cfgPwd().senzaAttualeMin * 60000 - Date.now() : 0; return resto > 0 ? resto : 0; },
    /* dispositivi collegati: le sessioni aperte del conto, dalla più recente per ultimo uso */
    async sessioni() {
      const u = await devoEssere(), s = sess.leggi(), ora = Date.now(), t = await tab('sessioni');
      return elencoSessioni(Object.keys(t).filter((g) => t[g].utente === u.id && t[g].scade > ora).map((g) => Object.assign({}, t[g], { questa: g === s.g })));
    },
    async chiudiSessione(id) {
      const u = await devoEssere(), s = sess.leggi(); let mia = false;
      await mutaTab('sessioni', (t) => { Object.keys(t).forEach((g) => { if (t[g].id === id && t[g].utente === u.id) { mia = mia || g === s.g; delete t[g]; } }); });
      if (mia) sess.togli(); avvisa('sessioni'); return { ok: true };
    },
    async esciAltri() {
      const u = await devoEssere(), s = sess.leggi(); let chiuse = 0;
      await mutaTab('sessioni', (t) => { Object.keys(t).forEach((g) => { if (t[g].utente === u.id && g !== s.g) { delete t[g]; chiuse++; } }); });
      avvisa('sessioni'); return { chiuse };
    },
    /* da un'app all'altra: un gettone monouso che vale pochi secondi e solo per l'app di arrivo */
    async lasciapassare(app) {
      const u = await devoEssere(), s = sess.leggi(), ora = Date.now(); if (!APP_OK.includes(app)) throw errore('app', 'App sconosciuta');
      const g = U.codice(40), ses = (await tab('sessioni'))[s.g] || {};
      await mutaTab('lasciapassare', (t) => { Object.keys(t).forEach((k) => { if (t[k].scade < ora) delete t[k]; }); t[g] = { utente: u.id, app, persistente: !!ses.persistente, scade: ora + ((N.CONFIG || {}).lasciapassareSec || 30) * 1000 }; });
      return { gettone: g };
    },
    /* apre una sessione nuova per la stessa persona, lunga quanto quella di partenza; il gettone si consuma al primo uso, anche se
       rifiutato. Una sessione già aperta qui non si sostituisce mai in silenzio: se è della stessa persona resta quella; se è di
       un'altra decide `conferma(nuovo, attuale)` (senza conferma resta chi c'era) */
    async usaLasciapassare(gettone, conferma) {
      let r = null;
      await mutaTab('lasciapassare', (t) => { const x = t[String(gettone)]; if (!x) return; delete t[String(gettone)]; if (x.scade >= Date.now() && x.app === appQui()) r = x; });
      const p = r ? (await tab('profili'))[r.utente] : null;
      if (!p) throw errore('accesso', 'Il passaggio dall\'altra app non è più valido');
      const u = await io(); if (u && u.id === p.id) return u;
      if (u && !(conferma && await conferma({ id: p.id, nome: p.nome, email: p.email, avatar: p.avatar }, u))) return u;
      if (u) await D.accesso.esci();
      return apriSessione(p, { resta: r.persistente, daCodice: false });
    },
    async _entra(email, opz) {
      let p = Object.values(await tab('profili')).find((x) => x.email === email);
      if (!p) { p = { id: U.uid(), email, nome: '', avatar: null, preferenze: { tema: 'sistema' }, creato: U.ora() }; await mutaTab('profili', (t) => { t[p.id] = p; }); }
      return apriSessione(p, opz || { resta: true, daCodice: true });
    },
    /* gli utenti di esempio entrano con una sessione che resta nella scheda: così due schede possono avere utenti diversi */
    async entraProva(id) { const p = (await tab('profili'))[id]; if (!p) throw errore('accesso', 'Utente di prova inesistente'); return apriSessione(p, { resta: false, daCodice: false, sola: true }); },
    async utentiProva() { return Object.values(await tab('profili')).filter((p) => p.prova); },
    /* chi è collegato in questa scheda. Al primo giro una scheda senza sessione la chiede alle altre; poi la sessione si controlla sulla tabella */
    async utente() {
      if (!chiesto && !sess.leggi()) { chiesto = true; const s = await Breve.chiedi(); if (s && s.u && s.g && !sess.leggi()) sess.metti({ u: String(s.u), g: String(s.g), scade: +s.scade || 0, breve: true, sola: false }); }
      chiesto = true; const s = sess.leggi(); if (!s) return null; if (!s.g) return io();
      const ora = Date.now(), r = (await tab('sessioni'))[s.g];
      if (!r || r.utente !== s.u || r.scade < ora) { sess.togli(); return null; }
      /* l'ultimo uso è solo un'informazione: se non si riesce a scriverlo l'app parte lo stesso */
      mutaTab('sessioni', (t) => { const x = t[s.g]; if (!x) return; x.ultimoUso = U.ora(); if (x.persistente) x.scade = ora + cfgSes().giorni * 86400000; }).catch(() => { /* */ });
      if (s.breve && !s.sola) Breve.tieni();
      return io();
    },
    async esci() { const s = sess.leggi(); sess.togli(); if (!s || !s.g) return; try { await mutaTab('sessioni', (t) => { delete t[s.g]; }); } catch (e) { /* scadrà da sola */ } avvisa('sessioni'); }
  };
  D.accesso._voci = elencoSessioni;

  D.profilo = {
    async salva(dati) {
      const u = await devoEssere();
      await mutaTab('profili', (t) => { t[u.id] = Object.assign({}, t[u.id], { nome: dati.nome != null ? String(dati.nome).trim() : t[u.id].nome, avatar: dati.avatar !== undefined ? dati.avatar : t[u.id].avatar, preferenze: Object.assign({}, t[u.id].preferenze, dati.preferenze || {}) }); });
      avvisa('profili'); return io();
    },
    async leggi(ids) { const t = await tab('profili'); const o = {}; (ids || Object.keys(t)).forEach((id) => { if (t[id]) o[id] = { id, nome: t[id].nome || t[id].email, email: t[id].email, avatar: t[id].avatar }; }); return o; }
  };

  D.rubrica = {
    async elenca() { const u = await devoEssere(); const t = await tab('contatti'); const pr = await tab('profili'); return Object.values(t).filter((c) => c.proprietario === u.id).map((c) => { const p = Object.values(pr).find((x) => x.email === c.email); return Object.assign({}, c, { utente: p ? p.id : null, nomeProfilo: p ? p.nome : '' }); }).sort((a, b) => (a.nome || a.email).localeCompare(b.nome || b.email)); },
    async aggiungi(dati) {
      const u = await devoEssere(); const email = String(dati.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw errore('email', 'Indirizzo email non valido');
      if (email === u.email) throw errore('email', 'È il tuo indirizzo');
      const esiste = Object.values(await tab('contatti')).find((c) => c.proprietario === u.id && c.email === email);
      if (esiste) throw errore('doppio', 'Contatto già in rubrica');
      const c = { id: U.uid(), proprietario: u.id, email, nome: String(dati.nome || '').trim() || email.split('@')[0], creato: U.ora() };
      await mutaTab('contatti', (t) => { t[c.id] = c; }); return c;
    },
    async rimuovi(id) { const u = await devoEssere(); await mutaTab('contatti', (t) => { if (t[id] && t[id].proprietario === u.id) delete t[id]; }); }
  };

  D.documenti = {
    async elenca(app) {
      const u = await devoEssere(); const docs = await tab('documenti'); const mem = await tab('membri');
      const out = [];
      for (const d of Object.values(docs)) {
        if (d.app !== app) continue;
        const r = d.proprietario === u.id ? 'proprietario' : (mem[d.id + '|' + u.id] || {}).ruolo;
        if (!r) continue;
        const membri = [d.proprietario].concat(Object.values(mem).filter((m) => m.documento === d.id).map((m) => m.utente));
        out.push(Object.assign({}, d, { ruolo: r, membri }));
      }
      return out.sort((a, b) => String(b.modificato).localeCompare(String(a.modificato)));
    },
    async apri(id) { const u = await devoEssere(); const d = (await tab('documenti'))[id]; if (!d) throw errore('assente', 'Documento non trovato'); const r = await ruoloSu(id, u.id); if (!r) throw errore('permesso', 'Non hai accesso a questo documento'); return Object.assign({}, d, { ruolo: r }); },
    async crea(app, titolo, id) {
      const u = await devoEssere(); const d = { id: id || U.uid(), app, titolo: String(titolo || '').trim() || 'Senza titolo', proprietario: u.id, creato: U.ora(), modificato: U.ora(), eliminato: null };
      await mutaTab('documenti', (t) => { t[d.id] = d; }); avvisa('documenti'); return Object.assign({}, d, { ruolo: 'proprietario' });
    },
    async rinomina(id, titolo) { await serve(id, 'editor'); await mutaTab('documenti', (t) => { t[id].titolo = String(titolo || '').trim() || t[id].titolo; t[id].modificato = U.ora(); }); avvisa('documenti', { doc: id }); },
    async descrivi(id, testo) { await serve(id, 'editor'); await mutaTab('documenti', (t) => { t[id].descrizione = String(testo || '').trim(); t[id].modificato = U.ora(); }); avvisa('documenti', { doc: id }); },
    async tocca(id) { await mutaTab('documenti', (t) => { if (t[id]) t[id].modificato = U.ora(); }); },
    async elimina(id) { await serve(id, 'proprietario'); await mutaTab('documenti', (t) => { t[id].eliminato = U.ora(); }); avvisa('documenti', { doc: id }); },
    async ripristina(id) { await serve(id, 'proprietario'); await mutaTab('documenti', (t) => { t[id].eliminato = null; }); avvisa('documenti', { doc: id }); },
    /* eliminazione definitiva, solo dal cestino: documento, contenuto, file, membri e inviti. Non si annulla */
    async distruggi(id) {
      await serve(id, 'proprietario'); if (!(await tab('documenti'))[id].eliminato) throw errore('cestino', 'Prima sposta il documento nel cestino');
      await mutaTab('documenti', (t) => { delete t[id]; });
      await mutaTab('membri', (m) => { Object.keys(m).forEach((k) => { if (m[k].documento === id) delete m[k]; }); });
      await mutaTab('inviti', (t) => { Object.keys(t).forEach((k) => { if (t[k].documento === id) delete t[k]; }); });
      for (const k of await KV.chiavi('file:')) { const f = await KV.get(k); if (f && f.meta && f.meta.documento === id) await KV.del(k); }
      for (const k of ['z:', 'iv:', 'ic:']) await KV.del(k + id);
      try { indexedDB.deleteDatabase('iris-lavagna:' + id); } catch (e) { /* */ }
      avvisa('documenti', { doc: id });
    }
  };

  D.condivisione = {
    async membri(docId) {
      await serve(docId, 'lettore'); const d = (await tab('documenti'))[docId]; const pr = await tab('profili');
      const scheda = (id, ruolo) => ({ utente: id, nome: (pr[id] || {}).nome || (pr[id] || {}).email || '?', email: (pr[id] || {}).email, avatar: (pr[id] || {}).avatar, ruolo });
      const out = [scheda(d.proprietario, 'proprietario')];
      Object.values(await tab('membri')).filter((m) => m.documento === docId).forEach((m) => out.push(scheda(m.utente, m.ruolo)));
      Object.values(await tab('inviti')).filter((i) => i.documento === docId && i.tipo === 'email' && !i.usato).forEach((i) => out.push({ invito: i.codice, nome: i.email, email: i.email, ruolo: i.ruolo, inAttesa: true }));
      return out;
    },
    async invita(docId, email, ruolo) {
      const { u } = await serve(docId, 'proprietario'); email = String(email || '').trim().toLowerCase();
      if (!RUOLI.slice(0, 2).includes(ruolo)) throw errore('ruolo', 'Ruolo non valido');
      if (email === u.email) throw errore('email', 'Sei già il proprietario');
      const p = Object.values(await tab('profili')).find((x) => x.email === email);
      if (p) await mutaTab('membri', (m) => { m[docId + '|' + p.id] = { documento: docId, utente: p.id, ruolo, dal: U.ora() }; });
      else { const c = U.codice(16); await mutaTab('inviti', (t) => { t[c] = { codice: c, tipo: 'email', documento: docId, email, ruolo, creato: U.ora(), scadenza: null, usato: null }; }); }
      avvisa('membri', { doc: docId }); return { diretto: !!p };
    },
    async cambiaRuolo(docId, utente, ruolo) { await serve(docId, 'proprietario'); await mutaTab('membri', (m) => { const k = docId + '|' + utente; if (m[k]) m[k].ruolo = ruolo; }); avvisa('membri', { doc: docId }); },
    async rimuovi(docId, utente, invito) {
      await serve(docId, 'proprietario');
      if (invito) await mutaTab('inviti', (t) => { delete t[invito]; }); else await mutaTab('membri', (m) => { delete m[docId + '|' + utente]; });
      avvisa('membri', { doc: docId });
    },
    /* chi non è proprietario può uscire da solo da un documento condiviso con lui */
    async esci(docId) {
      const { u, r } = await serve(docId, 'lettore'); if (r === 'proprietario') throw errore('permesso', 'Il proprietario non può uscire dal proprio documento');
      await mutaTab('membri', (m) => { delete m[docId + '|' + u.id]; }); avvisa('membri', { doc: docId });
    },
    async creaLink(docId, ruolo, giorni) {
      await serve(docId, 'proprietario'); const c = U.codice(20);
      const i = { codice: c, tipo: 'link', documento: docId, ruolo, creato: U.ora(), scadenza: giorni ? new Date(Date.now() + giorni * 86400000).toISOString() : null, usato: null };
      await mutaTab('inviti', (t) => { t[c] = i; }); return i;
    },
    async links(docId) { await serve(docId, 'proprietario'); return Object.values(await tab('inviti')).filter((i) => i.documento === docId && i.tipo === 'link'); },
    async revocaLink(codice) { const i = (await tab('inviti'))[codice]; if (!i) return; await serve(i.documento, 'proprietario'); await mutaTab('inviti', (t) => { delete t[codice]; }); },
    async usaLink(codice) {
      const u = await devoEssere(); const i = (await tab('inviti'))[codice];
      if (!i || i.tipo !== 'link') throw errore('link', 'Link non valido o revocato');
      if (i.scadenza && new Date(i.scadenza) < new Date()) throw errore('scaduto', 'Il link è scaduto');
      const attuale = await ruoloSu(i.documento, u.id);
      if (!attuale || livello(attuale) < livello(i.ruolo)) await mutaTab('membri', (m) => { m[i.documento + '|' + u.id] = { documento: i.documento, utente: u.id, ruolo: i.ruolo, dal: U.ora() }; });
      avvisa('membri', { doc: i.documento }); return i.documento;
    }
  };

  /* file: in prova restano sul dispositivo come dataURL; in produzione andranno nello Storage privato */
  D.file = {
    LIMITE: 5 * 1024 * 1024,
    async carica(docId, dataUrl, nome, tipo) {
      await serve(docId, 'editor'); const dim = U.pesoDataUrl(dataUrl);
      if (dim > D.file.LIMITE) throw errore('peso', 'Il file supera 5 MB');
      const f = { id: U.uid(), documento: docId, nome: nome || 'file', tipo: tipo || '', dimensione: dim, creato: U.ora() };
      await KV.set('file:' + f.id, { meta: f, dati: dataUrl }); return f;
    },
    async url(id) { const f = await KV.get('file:' + id); if (!f) return null; await serve(f.meta.documento, 'lettore'); return f.dati; },
    async elimina(id) { const f = await KV.get('file:' + id); if (!f) return; await serve(f.meta.documento, 'editor'); await KV.del('file:' + id); }
  };

  /* zeno: board come insieme di tabelle; le celle hanno un numero di versione per i conflitti (punto 144) */
  const TAB_Z = ['gruppi', 'colonne', 'elementi', 'commenti', 'allegati'];
  const vuotaZ = () => ({ gruppi: {}, colonne: {}, elementi: {}, celle: {}, commenti: {}, allegati: {}, storico: [] });
  D.zeno = {
    async carica(id) { await serve(id, 'lettore'); return Object.assign(vuotaZ(), await KV.get('z:' + id)); },
    async applica(id, ops) {
      const { u, r } = await serve(id, 'lettore');
      const esito = { conflitti: [], celle: {}, rifiutate: [] };
      await KV.muta('z:' + id, (b) => {
        b = Object.assign(vuotaZ(), b); const ora = U.ora();
        ops.forEach((op) => {
          const soloCommento = op.tab === 'commenti' && (op.t === 'crea' || (op.t === 'agg' && b.commenti[op.id] && b.commenti[op.id].autore === u.id));
          if (r === 'lettore' && !soloCommento) { esito.rifiutate.push({ op, motivo: 'Ruolo Lettore: puoi solo commentare' }); return; }
          if (op.t === 'cella') {
            const k = op.el + '|' + op.col, cur = b.celle[k];
            if (cur && !op.forza && (cur.ver || 0) !== (op.base || 0) && JSON.stringify(cur.v) !== JSON.stringify(op.v)) { esito.conflitti.push({ op, attuale: cur }); return; }
            const nuova = { v: op.v, ver: (cur ? cur.ver || 0 : 0) + 1, da: u.id, il: ora };
            b.celle[k] = nuova; esito.celle[k] = nuova;
            b.storico.push({ id: U.uid(), el: op.el, col: op.col, prima: cur ? cur.v : null, dopo: op.v, da: u.id, il: ora });
          } else if (op.t === 'crea' && TAB_Z.includes(op.tab)) {
            b[op.tab][op.dati.id] = Object.assign({}, op.dati, { creato: op.dati.creato || ora, da: u.id });
          } else if (op.t === 'agg' && TAB_Z.includes(op.tab) && b[op.tab][op.id]) {
            const prima = b[op.tab][op.id];
            if (op.tab === 'elementi' && op.dati.nome !== undefined && op.dati.nome !== prima.nome) b.storico.push({ id: U.uid(), el: op.id, col: 'nome', prima: prima.nome, dopo: op.dati.nome, da: u.id, il: ora });
            b[op.tab][op.id] = Object.assign({}, prima, op.dati);
          }
        });
        const limite = new Date(Date.now() - 90 * 86400000).toISOString();
        b.storico = b.storico.filter((s) => s.il >= limite);
        return b;
      });
      if (ops.length > esito.rifiutate.length) { await D.documenti.tocca(id); avvisa('zeno', { doc: id }); }
      return esito;
    },
    async mie() {
      const u = await devoEssere(); const docs = (await D.documenti.elenca('zeno')).filter((d) => !d.eliminato); const out = [];
      for (const d of docs) {
        const b = Object.assign(vuotaZ(), await KV.get('z:' + d.id)), calc = D.zeno.calcola(b);
        const pers = Object.values(b.colonne).filter((c) => c.tipo === 'persona' && !c.eliminato).map((c) => c.id);
        const date = U.ordina(Object.values(b.colonne).filter((c) => (c.tipo === 'data' || c.tipo === 'timeline') && !c.eliminato));
        const stato = calc.colonnaStato ? b.colonne[calc.colonnaStato] : null;
        Object.values(b.elementi).forEach((e) => {
          if (calc.elementi[e.id] === undefined) return;
          if (!pers.some((c) => ((b.celle[e.id + '|' + c] || {}).v || []).includes(u.id))) return;
          const dc = date.find((c) => (b.celle[e.id + '|' + c.id] || {}).v); const dv = dc ? b.celle[e.id + '|' + dc.id].v : null;
          out.push({ board: d.id, boardTitolo: d.titolo, elemento: e.id, nome: e.nome, padre: e.padre ? (b.elementi[e.padre] || {}).nome : null, gruppo: (b.gruppi[e.gruppo] || {}).nome, data: dv && dv.da ? dv.da : dv, avanzamento: calc.elementi[e.id], stato: stato ? (stato.opzioni || []).find((o) => o.id === (b.celle[e.id + '|' + stato.id] || {}).v) : null });
        });
      }
      return out;
    },
    /* avanzamento (punti 195, 201): un elemento è completato quando il suo stato conta come "fatto";
       con sotto-elementi vale la quota di sotto-elementi completati; gruppo e board fanno la media.
       È il valore che Meridian leggerà per le attività del Gantt (R4). */
    calcola(b) {
      const cols = U.ordina(Object.values(b.colonne).filter((c) => !c.eliminato));
      const st = cols.find((c) => c.tipo === 'stato' && (c.opzioni || []).some((o) => o.fatto)) || cols.find((c) => c.tipo === 'stato');
      const opz = st ? st.opzioni || [] : [], esplicite = opz.some((o) => o.fatto);
      const fatte = new Set(opz.filter((o) => esplicite ? o.fatto : /^(fatto|completat|done|chiuso|pubblicat)/i.test(o.nome)).map((o) => o.id));
      const vivo = (e) => e && !e.eliminato && b.gruppi[e.gruppo] && !b.gruppi[e.gruppo].eliminato;
      const top = Object.values(b.elementi).filter((e) => vivo(e) && !e.padre);
      const sub = Object.values(b.elementi).filter((e) => vivo(e) && e.padre && vivo(b.elementi[e.padre]) && !b.elementi[e.padre].padre);
      const ok = (e) => !!st && fatte.has((b.celle[e.id + '|' + st.id] || {}).v);
      const figli = {}; sub.forEach((e) => { (figli[e.padre] = figli[e.padre] || []).push(e); });
      const el = {};
      sub.forEach((e) => { el[e.id] = ok(e) ? 100 : 0; });
      top.forEach((e) => { const f = figli[e.id] || []; el[e.id] = ok(e) ? 100 : f.length ? Math.round(100 * f.filter(ok).length / f.length) : 0; });
      const somma = (l) => ({ completati: l.filter((e) => el[e.id] === 100).length, totali: l.length, percentuale: l.length ? Math.round(l.reduce((s, e) => s + el[e.id], 0) / l.length) : 0 });
      const gruppi = {}; Object.values(b.gruppi).filter((g) => !g.eliminato).forEach((g) => { gruppi[g.id] = somma(top.filter((e) => e.gruppo === g.id)); });
      return { colonnaStato: st ? st.id : null, fatte: Array.from(fatte), board: somma(top), gruppi, elementi: el };
    },
    async avanzamento(id) { await serve(id, 'lettore'); const c = D.zeno.calcola(Object.assign(vuotaZ(), await KV.get('z:' + id))); return { board: c.board, gruppi: c.gruppi, elementi: c.elementi }; },
    async importa(id, b) { await serve(id, 'proprietario'); await KV.set('z:' + id, Object.assign(vuotaZ(), b, { storico: [] })); },
    async viste(boardId) { const u = await devoEssere(); return ((await KV.get('zv:' + u.id)) || []).filter((v) => v.board === boardId); },
    async salvaVista(v) { const u = await devoEssere(); await KV.muta('zv:' + u.id, (l) => { l = (l || []).filter((x) => x.id !== v.id); l.push(v); return l; }); },
    async eliminaVista(id) { const u = await devoEssere(); await KV.muta('zv:' + u.id, (l) => (l || []).filter((x) => x.id !== id)); }
  };

  /* iris: le versioni salvate della lavagna (punto 189); il documento Yjs vivo lo apre iris/js/sync.js */
  D.iris = {
    async versioni(id) { await serve(id, 'lettore'); return ((await KV.get('iv:' + id)) || []).map((v) => ({ id: v.id, il: v.il, da: v.da, nota: v.nota, automatica: v.automatica })).reverse(); },
    async salvaVersione(id, stato, nota, automatica) {
      const { u } = await serve(id, 'editor');
      await KV.muta('iv:' + id, (l) => { l = l || []; l.push({ id: U.uid(), il: U.ora(), da: u.id, nota: nota || '', automatica: !!automatica, stato }); return l.slice(-30); });
    },
    async leggiVersione(id, vid) { await serve(id, 'lettore'); return ((await KV.get('iv:' + id)) || []).find((v) => v.id === vid); },
    /* commenti fuori dal documento Yjs: così anche il Lettore può commentare senza poter modificare la lavagna */
    async commenti(id) { await serve(id, 'lettore'); return Object.values((await KV.get('ic:' + id)) || {}).filter((c) => !c.eliminato).sort((a, b) => String(a.il).localeCompare(b.il)); },
    async commenta(id, oggetto, testo) {
      const { u } = await serve(id, 'lettore'); const c = { id: U.uid(), oggetto, testo: String(testo || '').trim(), autore: u.id, il: U.ora(), risolto: false };
      if (!c.testo) return null;
      await KV.muta('ic:' + id, (t) => { t = t || {}; t[c.id] = c; return t; }); avvisa('iris-commenti', { doc: id }); return c;
    },
    async aggiornaCommento(id, cid, dati) {
      const { u, r } = await serve(id, 'lettore');
      await KV.muta('ic:' + id, (t) => { t = t || {}; const c = t[cid]; if (!c) return t; if (c.autore !== u.id && r === 'lettore') throw errore('permesso', 'Puoi modificare solo i tuoi commenti'); if (dati.eliminato && c.autore !== u.id && r !== 'proprietario') throw errore('permesso', 'Puoi eliminare solo i tuoi commenti'); t[cid] = Object.assign({}, c, dati); return t; });
      avvisa('iris-commenti', { doc: id });
    }
  };

  /* backup (punto 170): un file con tutti i documenti accessibili dell'app; il contenuto lo fornisce l'app */
  D.backup = {
    async esporta(app, contenuto) {
      const u = await devoEssere(); const docs = (await D.documenti.elenca(app)).filter((d) => !d.eliminato); const out = [];
      for (const d of docs) out.push({ documento: { id: d.id, titolo: d.titolo, creato: d.creato, modificato: d.modificato, ruolo: d.ruolo }, contenuto: await contenuto(d) });
      await KV.set('ultimoBackup:' + app + ':' + u.id, U.ora());
      return { formato: 'nautargo-backup', versione: 1, app, data: U.ora(), utente: u.email, documenti: out };
    },
    async ultimo(app) { const u = await io(); return u ? KV.get('ultimoBackup:' + app + ':' + u.id) : null; }
  };

  /* eventi dalle altre schede (in produzione: Supabase Realtime) */
  D.on = (f) => C.on((m) => { if (m && m.scheda !== SCHEDA) f(m); });
  D.invia = (m) => C.invia(Object.assign({ da: sess.get(), scheda: SCHEDA }, m));
  D._tab = tab; D._mutaTab = mutaTab; D._sess = sess; D._breve = Breve;

  /* dati di prova: tre persone, rubrica di Simo; ogni app aggiunge i suoi documenti */
  D.semina = async (app, seminaApp, versione) => {
    const chiave = 'srv:semina:' + app + (versione ? ':' + versione : '');
    if (!(await KV.get('srv:semina:nucleo'))) {
      const P = [['p-simo', 'simo@esempio.it', 'Simo'], ['p-giulia', 'giulia@esempio.it', 'Giulia Rinaldi'], ['p-marco', 'marco@esempio.it', 'Marco Ferri']];
      await mutaTab('profili', (t) => { P.forEach(([id, email, nome]) => { t[id] = { id, email, nome, avatar: null, preferenze: { tema: 'sistema' }, prova: true, creato: U.ora() }; }); });
      await mutaTab('contatti', (t) => { t['c1'] = { id: 'c1', proprietario: 'p-simo', email: 'giulia@esempio.it', nome: 'Giulia Rinaldi', creato: U.ora() }; t['c2'] = { id: 'c2', proprietario: 'p-simo', email: 'marco@esempio.it', nome: 'Marco Ferri', creato: U.ora() }; t['c3'] = { id: 'c3', proprietario: 'p-giulia', email: 'simo@esempio.it', nome: 'Simo', creato: U.ora() }; });
      await KV.set('srv:semina:nucleo', U.ora());
    }
    /* dispositivi simulati di Simo, per provare "Dispositivi collegati" senza un secondo dispositivo */
    if (!(await KV.get('srv:semina:dispositivi'))) {
      const fa = (ore) => new Date(Date.now() - ore * 3600000).toISOString();
      await mutaTab('sessioni', (t) => { [['zeno', 'Safari su iPhone', 30, 3], ['iris', 'Firefox su Windows', 400, 50]].forEach(([app, nome, nata, uso], i) => { t['esempio-' + i] = { id: 'd-esempio-' + i, utente: 'p-simo', app, etichetta: nome, creata: fa(nata), ultimoUso: fa(uso), persistente: true, scade: Date.now() + 60 * 86400000, daCodice: null }; }); });
      await KV.set('srv:semina:dispositivi', U.ora());
    }
    if (seminaApp && !(await KV.get(chiave))) {
      /* durante la semina l'utente di turno vale solo in memoria: una pagina ricaricata a metà non si ritrova dentro con un utente di esempio */
      try { await seminaApp({ D, entraCome: (id) => { sess._semina = id; }, membro: (doc, utente, ruolo) => mutaTab('membri', (m) => { m[doc + '|' + utente] = { documento: doc, utente, ruolo, dal: U.ora() }; }) }); } finally { sess._semina = null; }
      await KV.set(chiave, U.ora());
    }
  };

  N.D = D;
})(typeof window !== 'undefined' ? (window.N = window.N || {}) : (globalThis.N = globalThis.N || {}));

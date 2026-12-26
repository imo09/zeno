/* nucleo - strato dati isolato (punti 149, 167, 272).
   Questa è l'adattatore "locale": simula il server sul dispositivo, con le stesse regole dei ruoli
   che in produzione applicherà il database (RLS). L'adattatore Supabase avrà gli stessi nomi di funzione. */
(function (N) {
  'use strict';
  const U = N.U, KV = N.KV, C = N.Canale;
  /* ruoli che si assegnano, in ordine crescente. Il titolare è un Admin con un contrassegno (documenti.proprietario); chi legge con un link è "ospite" */
  const RUOLI = ['lettore', 'editor', 'admin'], NOMI_RUOLI = { lettore: 'Lettore', editor: 'Editor', admin: 'Admin' };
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

  async function io() { const id = sess.get(); if (!id) return null; const p = (await tab('profili'))[id]; if (!p) return null; const o = Object.assign({ haPassword: false }, p); if ((await elencoMaster()).includes(p.email)) o.master = true; return o; }
  /* la sessione non vale più (scaduta, chiusa da un'altra scheda o da un altro dispositivo): il guscio torna alla schermata di accesso */
  function caduta() { sess.togli(); if (N.D === D && N.Shell && N.Shell.sessioneCaduta) N.Shell.sessioneCaduta('Sessione chiusa: entra di nuovo'); }
  async function devoEssere() { if (ospite) throw errore('accesso', 'Accesso richiesto'); const u = await io(); if (!u) { if (N.Shell && N.Shell.utente) caduta(); throw errore('accesso', 'Accesso richiesto'); } return u; }
  /* lettura con il link: finché è impostato, questa scheda è un ospite e ogni chiamata vale solo per il documento del suo codice */
  let ospite = null, master0 = null;
  /* master di prova: gli indirizzi della tabella "config" (li mettono le prove con D._master) e di N.CONFIG.masterProva; di norma nessuno */
  async function elencoMaster() { if (!master0) master0 = (((await tab('config')).master) || []).concat((N.CONFIG || {}).masterProva || []).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean); return master0; }
  const breve = (email) => String(email || '').split('@')[0];
  const nomeDi = (p) => (p ? p.nome || breve(p.email) || '?' : '?');
  async function ruoloSu(docId, uid) {
    const docs = await tab('documenti'); const d = docs[docId]; if (!d) return null;
    if (d.proprietario === uid) return 'admin';
    const m = (await tab('membri'))[docId + '|' + uid]; return m ? m.ruolo : null;
  }
  /* il documento di un codice di lettura: un link di lettura non scaduto, oppure il link di un invito via email. Vale finché la lettura
     del documento è accesa e il documento non è nel cestino */
  async function docDaCodice(codice) {
    const inv = await tab('inviti'), i = Object.values(inv).find((x) => (x.tipo === 'lettura' && x.codice === codice) || (x.tipo === 'email' && x.leggi === codice && !x.senzaLettura));
    const d = i ? (await tab('documenti'))[i.documento] : null;
    if (!d || d.eliminato || d.lettura === false || (i.scadenza && new Date(i.scadenza) < new Date())) throw errore('link', 'Il link di lettura non è più valido');
    return d;
  }
  /* minimo "ospite": la funzione vale anche per chi legge con un link, solo sul suo documento */
  async function serve(docId, minimo) {
    if (ospite) { if (minimo !== 'ospite' || (await docDaCodice(ospite)).id !== docId) throw errore('accesso', 'Accesso richiesto'); return { u: null, r: 'ospite', titolare: false }; }
    const u = await devoEssere(); const r = await ruoloSu(docId, u.id);
    if (!r || livello(r) < livello(minimo === 'ospite' ? 'lettore' : minimo)) throw errore('permesso', 'Il tuo ruolo su questo documento non consente l\'operazione');
    return { u, r, titolare: (await tab('documenti'))[docId].proprietario === u.id };
  }
  /* chi gestisce la condivisione: il proprio ruolo, se si è Admin, se si è "capo" (titolare o master). Il master vale come titolare anche senza essere nel documento */
  async function gestione(docId, minimo) {
    const u = await devoEssere(), d = (await tab('documenti'))[docId]; if (!d) throw errore('assente', 'Documento non trovato');
    const r = await ruoloSu(docId, u.id), master = !!u.master, titolare = d.proprietario === u.id;
    if (!master && (!r || livello(r) < livello(minimo))) throw errore('permesso', 'Il tuo ruolo su questo documento non consente l\'operazione');
    return { u, d, r, master, titolare, admin: master || r === 'admin', capo: master || titolare };
  }
  /* registro del documento: ogni azione di gestione, di chiunque; quelle fatte in veste di master lo dicono */
  const annota = (docId, g, azione, dettaglio, titolo) => mutaTab('registro', (t) => { (t[docId] = t[docId] || []).unshift(Object.assign({ quando: U.ora(), chi: { utente: g.u.id, nome: nomeDi(g.u) }, master: !!g.master && g.r !== 'admin', azione, dettaglio }, titolo ? { titolo } : null)); t[docId] = t[docId].slice(0, 500); });
  /* chi scende di ruolo o lascia il documento non lascia in giro ciò che aveva creato con poteri che non ha più */
  const ricadute = (docId, uid, ruolo) => mutaTab('inviti', (t) => { Object.keys(t).forEach((k) => { const i = t[k]; if (i.documento !== docId || i.da !== uid) return; if (i.tipo !== 'email') { if (ruolo !== 'admin') delete t[k]; } else if (!i.usato && (!ruolo || ruolo === 'lettore' || (ruolo === 'editor' && i.ruolo === 'admin'))) delete t[k]; }); });
  /* inviti per email in attesa: si attivano al primo accesso con quella email */
  async function attivaInviti(u) {
    const inv = await tab('inviti'); let n = 0;
    for (const k of Object.keys(inv)) {
      const i = inv[k];
      if (i.tipo === 'email' && !i.usato && i.email === u.email) {
        if (!(await ruoloSu(i.documento, u.id))) await mutaTab('membri', (m) => { m[i.documento + '|' + u.id] = { documento: i.documento, utente: u.id, ruolo: i.ruolo, dal: U.ora() }; });
        await mutaTab('inviti', (t) => { if (t[k]) t[k].usato = U.ora(); }); n++;
      }
    }
    return n;
  }

  /* che cosa si può fare su un documento, dal ruolo che porta: l'unico punto in cui lo si decide, per il guscio e per le app */
  const permessi = (d) => {
    const r = d && d.ruolo ? d.ruolo : null, vivo = !!d && !d.eliminato, dentro = RUOLI.includes(r);
    return { ruolo: r, ospite: r === 'ospite', titolare: !!(d && d.titolare), admin: r === 'admin', legge: dentro || r === 'ospite', modifica: vivo && (r === 'admin' || r === 'editor'), commenta: vivo && dentro, esporta: dentro, invita: vivo && (r === 'admin' || r === 'editor') };
  };
  const D = { modo: 'prova', RUOLI, permessi };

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
    /* chi legge con un link riceve solo nome e immagine dei collaboratori del suo documento, mai le email */
    async leggi(ids) {
      const t = await tab('profili'), o = {};
      if (ospite) { const d = await docDaCodice(ospite); [d.proprietario].concat(Object.values(await tab('membri')).filter((m) => m.documento === d.id).map((m) => m.utente)).forEach((id) => { if (t[id] && (!ids || ids.includes(id))) o[id] = { id, nome: nomeDi(t[id]), avatar: t[id].avatar }; }); return o; }
      (ids || Object.keys(t)).forEach((id) => { if (t[id]) o[id] = { id, nome: nomeDi(t[id]), email: t[id].email, avatar: t[id].avatar }; }); return o;
    }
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

  const scheda = (d, r, uid) => Object.assign({}, d, { ruolo: r, titolare: !!uid && d.proprietario === uid, lettura: d.lettura !== false });
  D.documenti = {
    async elenca(app) {
      const u = await devoEssere(); const docs = await tab('documenti'); const mem = await tab('membri');
      const out = [];
      for (const d of Object.values(docs)) {
        if (d.app !== app) continue;
        const r = d.proprietario === u.id ? 'admin' : (mem[d.id + '|' + u.id] || {}).ruolo;
        if (!r) continue;
        const membri = [d.proprietario].concat(Object.values(mem).filter((m) => m.documento === d.id).map((m) => m.utente));
        out.push(Object.assign(scheda(d, r, u.id), { membri }));
      }
      return out.sort((a, b) => String(b.modificato).localeCompare(String(a.modificato)));
    },
    async apri(id) {
      if (ospite) { const d = await docDaCodice(ospite); if (d.id !== id) throw errore('accesso', 'Accesso richiesto'); return scheda(d, 'ospite', null); }
      const u = await devoEssere(); const d = (await tab('documenti'))[id]; if (!d) throw errore('assente', 'Documento non trovato'); const r = await ruoloSu(id, u.id); if (!r) throw errore('permesso', 'Non hai accesso a questo documento'); return scheda(d, r, u.id);
    },
    /* avvio: il template o il modello con cui il documento parte (lo applica la sua app alla prima apertura). id serve ai soli documenti di esempio */
    async crea(app, titolo, avvio, id) {
      const u = await devoEssere(); const d = { id: id || U.uid(), app, titolo: String(titolo || '').trim() || 'Senza titolo', proprietario: u.id, creato: U.ora(), modificato: U.ora(), eliminato: null, lettura: true };
      await mutaTab('documenti', (t) => { t[d.id] = d; }); if (/^[A-Za-z0-9_-]{1,40}(\/[A-Za-z0-9_-]{1,40})?$/.test(avvio || '')) await mutaTab('avvii', (t) => { t[d.id] = avvio; });
      avvisa('documenti'); return scheda(d, 'admin', u.id);
    },
    async avvio(id) { await serve(id, 'editor'); let v = null; await mutaTab('avvii', (t) => { if (U.ha(t, id)) { v = t[id]; delete t[id]; } }); return v; },
    async rinomina(id, titolo) { await serve(id, 'editor'); await mutaTab('documenti', (t) => { t[id].titolo = String(titolo || '').trim() || t[id].titolo; t[id].modificato = U.ora(); }); avvisa('documenti', { doc: id }); },
    async descrivi(id, testo) { await serve(id, 'editor'); await mutaTab('documenti', (t) => { t[id].descrizione = String(testo || '').trim(); t[id].modificato = U.ora(); }); avvisa('documenti', { doc: id }); },
    async tocca(id) { await mutaTab('documenti', (t) => { if (t[id]) t[id].modificato = U.ora(); }); },
    /* cestino e ripristino: gli Admin; un documento nel cestino non si legge più con il link */
    async elimina(id) { await serve(id, 'admin'); await mutaTab('documenti', (t) => { t[id].eliminato = U.ora(); }); avvisa('documenti', { doc: id }); avvisa('lettura', { doc: id }); },
    async ripristina(id) { await serve(id, 'admin'); await mutaTab('documenti', (t) => { t[id].eliminato = null; }); avvisa('documenti', { doc: id }); },
    /* eliminazione definitiva, solo dal cestino e solo per il titolare (o il master): documento, contenuto, file, membri, inviti, registro. Non si annulla */
    async distruggi(id) {
      const g = await gestione(id, 'admin'); if (!g.capo) throw errore('permesso', 'Solo il titolare elimina per sempre un documento');
      if (!g.d.eliminato) throw errore('cestino', 'Prima sposta il documento nel cestino');
      await mutaTab('documenti', (t) => { delete t[id]; });
      await mutaTab('membri', (m) => { Object.keys(m).forEach((k) => { if (m[k].documento === id) delete m[k]; }); });
      await mutaTab('inviti', (t) => { Object.keys(t).forEach((k) => { if (t[k].documento === id) delete t[k]; }); });
      /* eliminato in veste di master: il registro non sparisce con il documento e ne ricorda titolo e titolare */
      if (g.master && !g.titolare) await annota(id, g, 'elimina', 'Documento "' + g.d.titolo + '" eliminato per sempre (titolare: ' + nomeDi((await tab('profili'))[g.d.proprietario]) + ')', g.d.titolo);
      else await mutaTab('registro', (t) => { delete t[id]; });
      await mutaTab('avvii', (t) => { delete t[id]; }); await mutaTab('nomi_gruppi', (t) => { Object.keys(t).forEach((k) => { if (t[k].documento === id) delete t[k]; }); });
      for (const nome of ['legami', 'richieste', 'avvisi_ignorati']) await mutaTab(nome, (t) => { Object.keys(t).forEach((k) => { if (t[k].documento === id || t[k].lavagna === id || t[k].board === id) delete t[k]; }); });
      for (const k of await KV.chiavi('file:')) { const f = await KV.get(k); if (f && f.meta && f.meta.documento === id) await KV.del(k); }
      for (const k of ['z:', 'iv:', 'ic:']) await KV.del(k + id);
      try { indexedDB.deleteDatabase('iris-lavagna:' + id); } catch (e) { /* */ }
      avvisa('documenti', { doc: id });
    }
  };

  /* condivisione: persone, inviti via email, link, lettura con il link, registro. Le regole sono quelle del server:
     Admin: invita con ogni ruolo, cambia e toglie Editor e Lettori, gestisce inviti, link e lettura. Titolare (e master): in più declassa o
     toglie un Admin e cede il documento. Editor: invita come Editor o Lettore e ritira solo i propri inviti. Lettore: non invita */
  const GIORNO = 86400000, LIMITE_INVITI = 20, LIMITE_ATTESA = 50;
  const maschera = (email) => { const [a, b] = String(email || '').split('@'); return (a || '').slice(0, 1) + '***@' + (b || ''); };
  const contaInvito = async (u) => { const k = u.id + '|' + U.oggi(); let n = 0; await mutaTab('contatori', (t) => { Object.keys(t).forEach((x) => { if (x.split('|')[1] !== U.oggi()) delete t[x]; }); n = t[k] = (t[k] || 0) + 1; }); if (n > LIMITE_INVITI) throw errore('limite', 'Hai raggiunto il numero di inviti di oggi: riprova domani'); };
  /* l'invito via email: in prova l'email non parte, ma il link esiste e si può aprire (invitoProva), come con il server di prova */
  const nuovoInvito = (docId, email, ruolo, u, usato) => { const token = U.codice(40); return { codice: U.codice(16), token, leggi: U.codice(40), tipo: 'email', documento: docId, email, ruolo, da: u.id, creato: U.ora(), inviato: U.ora(), invii: 1, scadenza: null, usato: usato ? U.ora() : null }; };
  D.condivisione = {
    /* persone (il titolare per primo) e inviti in attesa. Le email e tutti gli inviti li vedono gli Admin; l'Editor vede la propria email e i propri inviti; il Lettore nomi e immagini */
    async membri(docId) {
      const g = await gestione(docId, 'lettore'), d = g.d, pr = await tab('profili'), ora = Date.now();
      const persona = (id, ruolo, tit) => { const p = pr[id] || {}, o = { utente: id, nome: nomeDi(p), avatar: p.avatar || null, ruolo }; if (tit) o.titolare = true; if (g.admin || id === g.u.id) o.email = p.email; return o; };
      const out = [persona(d.proprietario, 'admin', true)];
      Object.values(await tab('membri')).filter((m) => m.documento === docId).sort((a, b) => livello(b.ruolo) - livello(a.ruolo) || String(a.dal).localeCompare(String(b.dal))).forEach((m) => out.push(persona(m.utente, m.ruolo)));
      if (g.admin || g.r === 'editor') Object.values(await tab('inviti')).filter((i) => i.documento === docId && i.tipo === 'email' && !i.usato && (g.admin || i.da === g.u.id)).forEach((i) => {
        out.push({ invito: i.codice, email: i.email, nome: i.email, ruolo: i.ruolo, inAttesa: true, da: { utente: i.da, nome: nomeDi(pr[i.da]) }, inviato: i.inviato || null, invii: i.invii || 0, rinviabile: new Date(new Date(i.inviato || i.creato).getTime() + GIORNO).toISOString(), mio: i.da === g.u.id, _ora: ora });
      });
      return out.map((x) => { delete x._ora; return x; });
    },
    async invita(docId, email, ruolo) {
      const g = await gestione(docId, 'editor'); email = norma(email);
      if (!EMAIL_OK.test(email)) throw errore('email', 'Indirizzo email non valido');
      if (!RUOLI.includes(ruolo) || (!g.admin && ruolo === 'admin')) throw errore('ruolo', 'Con il tuo ruolo puoi invitare solo come Editor o Lettore');
      if (g.d.eliminato) throw errore('cestino', 'Il documento è nel cestino');
      const p = Object.values(await tab('profili')).find((x) => x.email === email), attuale = p ? await ruoloSu(docId, p.id) : null;
      /* il master che si aggiunge al documento: nessuna email, e l'aggiunta resta a registro */
      if (g.master && p && p.id === g.u.id && !attuale) { await mutaTab('membri', (m) => { m[docId + '|' + p.id] = { documento: docId, utente: p.id, ruolo, dal: U.ora() }; }); await annota(docId, g, 'entra', 'Aggiunta al documento come ' + NOMI_RUOLI[ruolo]); avvisa('membri', { doc: docId }); return { diretto: true, inviata: false }; }
      await contaInvito(g.u);
      if (attuale) {
        /* già nel documento: per un Admin un ruolo più alto vale come cambio di ruolo */
        if (!(g.admin && livello(ruolo) > livello(attuale))) throw errore('esiste', 'È già nel documento');
        await D.condivisione.cambiaRuolo(docId, p.id, ruolo); return { diretto: true, inviata: false };
      }
      const inv = await tab('inviti'), gia = Object.values(inv).find((i) => i.documento === docId && i.tipo === 'email' && i.email === email && !i.usato);
      if (gia && gia.ruolo === ruolo) { const resto = Math.ceil((new Date(gia.inviato || gia.creato).getTime() + GIORNO - Date.now()) / 1000); if (resto > 0) { const e = errore('attesa', 'Questo invito è già partito: si può mandare di nuovo dopo 24 ore'); e.attesa = resto; throw e; } }
      if (gia) { await mutaTab('inviti', (t) => { t[gia.codice].ruolo = ruolo; t[gia.codice].da = g.u.id; }); await annota(docId, g, 'invita', 'Invito a ' + email + ' come ' + NOMI_RUOLI[ruolo]); avvisa('membri', { doc: docId }); return { diretto: false, inviata: false }; }
      if (!p && Object.values(inv).filter((i) => i.documento === docId && !i.usato).length >= LIMITE_ATTESA) throw errore('limite', 'Troppi inviti e link in attesa su questo documento');
      const i = nuovoInvito(docId, email, ruolo, g.u, !!p);
      await mutaTab('inviti', (t) => { Object.keys(t).forEach((k) => { if (t[k].documento === docId && t[k].tipo === 'email' && t[k].email === email) delete t[k]; }); t[i.codice] = i; });
      if (p) await mutaTab('membri', (m) => { m[docId + '|' + p.id] = { documento: docId, utente: p.id, ruolo, dal: U.ora() }; });
      await annota(docId, g, 'invita', 'Invito a ' + email + ' come ' + NOMI_RUOLI[ruolo]); avvisa('membri', { doc: docId });
      return { diretto: !!p, inviata: true, invitoProva: { token: i.token } };
    },
    /* di nuovo l'email, con un link nuovo, non prima di 24 ore: chi ha mandato l'invito oppure un Admin */
    async rinvia(docId, invito, opz) {
      const g = await gestione(docId, 'editor'), i = (await tab('inviti'))[invito];
      if (!i || i.documento !== docId || i.tipo !== 'email' || i.usato) throw errore('assente', 'Invito non trovato');
      if (!g.admin && i.da !== g.u.id) throw errore('permesso', 'Puoi mandare di nuovo solo gli inviti mandati da te');
      const resto = Math.ceil((new Date(i.inviato || 0).getTime() + GIORNO - Date.now()) / 1000);
      if (i.inviato && resto > 0 && !(opz && opz.senzaAttesa)) { const e = errore('attesa', 'Si può mandare di nuovo dopo 24 ore dall\'ultimo invio'); e.attesa = resto; throw e; }
      await contaInvito(g.u); const token = U.codice(40);
      await mutaTab('inviti', (t) => { Object.assign(t[invito], { token, leggi: U.codice(40), inviato: U.ora(), invii: (t[invito].invii || 0) + 1, senzaLettura: false }); });
      await annota(docId, g, 'invita', 'Invito a ' + i.email + ' mandato di nuovo'); avvisa('membri', { doc: docId }); avvisa('lettura', { doc: docId });
      return { inviata: true, invitoProva: { token } };
    },
    async cambiaRuolo(docId, utente, ruolo) {
      const g = await gestione(docId, 'admin'); if (!RUOLI.includes(ruolo)) throw errore('ruolo', 'Ruolo non valido');
      const attuale = await ruoloSu(docId, utente); if (!attuale) throw errore('assente', 'Questa persona non è nel documento');
      if (utente === g.d.proprietario) throw errore('permesso', 'Il ruolo del titolare non si cambia: il documento si cede');
      if ((attuale === 'admin' || utente === g.u.id) && !g.capo) throw errore('permesso', 'Solo il titolare cambia il ruolo di un Admin');
      await mutaTab('membri', (m) => { const k = docId + '|' + utente; if (m[k]) m[k].ruolo = ruolo; });
      if (livello(ruolo) < livello(attuale)) await ricadute(docId, utente, ruolo);
      await annota(docId, g, 'ruolo', nomeDi((await tab('profili'))[utente]) + ' ora è ' + NOMI_RUOLI[ruolo]); avvisa('membri', { doc: docId });
    },
    /* cede il documento: il contrassegno di titolare passa a un Admin o a un Editor del documento, chi cede resta Admin */
    async cedi(docId, utente) {
      const g = await gestione(docId, 'admin'); if (!g.capo) throw errore('permesso', 'Solo il titolare cede il documento');
      if (utente === g.d.proprietario) throw errore('esiste', 'È già il titolare');
      const attuale = await ruoloSu(docId, utente); if (attuale !== 'admin' && attuale !== 'editor') throw errore('permesso', 'Il documento si cede a un Admin o a un Editor del documento');
      const prima = g.d.proprietario;
      await mutaTab('membri', (m) => { delete m[docId + '|' + utente]; m[docId + '|' + prima] = { documento: docId, utente: prima, ruolo: 'admin', dal: U.ora() }; });
      await mutaTab('documenti', (t) => { t[docId].proprietario = utente; });
      await annota(docId, g, 'cedi', 'Documento ceduto a ' + nomeDi((await tab('profili'))[utente])); avvisa('membri', { doc: docId }); avvisa('documenti', { doc: docId });
    },
    async rimuovi(docId, utente, invito) {
      const g = await gestione(docId, 'editor');
      if (invito) {
        const i = (await tab('inviti'))[invito]; if (!i || i.documento !== docId) return;
        if (!g.admin && i.da !== g.u.id) throw errore('permesso', 'Puoi ritirare solo gli inviti mandati da te');
        await mutaTab('inviti', (t) => { delete t[invito]; }); await annota(docId, g, 'rimuovi', 'Invito a ' + i.email + ' ritirato'); avvisa('membri', { doc: docId }); avvisa('lettura', { doc: docId }); return;
      }
      if (!g.admin) throw errore('permesso', 'Il tuo ruolo su questo documento non consente l\'operazione');
      const attuale = await ruoloSu(docId, utente); if (!attuale) return;
      if (utente === g.d.proprietario) throw errore('permesso', 'Il titolare non si toglie: il documento si cede');
      if (attuale === 'admin' && !g.capo) throw errore('permesso', 'Solo il titolare toglie un Admin');
      const p = (await tab('profili'))[utente] || {};
      await mutaTab('membri', (m) => { delete m[docId + '|' + utente]; }); await ricadute(docId, utente, null);
      await mutaTab('inviti', (t) => { Object.keys(t).forEach((k) => { if (t[k].documento === docId && t[k].tipo === 'email' && t[k].email === p.email) delete t[k]; }); });
      await annota(docId, g, 'rimuovi', nomeDi(p) + ' non è più nel documento'); avvisa('membri', { doc: docId }); avvisa('lettura', { doc: docId });
    },
    /* tutti possono uscire da soli da un documento, tranne il titolare */
    async esci(docId) {
      const { u, titolare } = await serve(docId, 'lettore'); if (titolare) throw errore('permesso', 'Il titolare non esce dal documento: prima lo cede');
      await mutaTab('membri', (m) => { delete m[docId + '|' + u.id]; }); await ricadute(docId, u.id, null);
      await mutaTab('inviti', (t) => { Object.keys(t).forEach((k) => { if (t[k].documento === docId && t[k].tipo === 'email' && t[k].email === u.email) delete t[k]; }); });
      avvisa('membri', { doc: docId });
    },
    /* lettura con il link: un interruttore del documento. Spegnerla fa cadere per sempre i link di lettura e la lettura dagli inviti già mandati */
    async lettura(docId, accesa) {
      const g = await gestione(docId, 'admin'); accesa = !!accesa;
      await mutaTab('documenti', (t) => { t[docId].lettura = accesa; });
      if (!accesa) await mutaTab('inviti', (t) => { Object.keys(t).forEach((k) => { if (t[k].documento !== docId) return; if (t[k].tipo === 'lettura') delete t[k]; else if (t[k].tipo === 'email') t[k].senzaLettura = true; }); });
      await annota(docId, g, 'lettura', accesa ? 'Lettura con il link accesa' : 'Lettura con il link spenta'); avvisa('documenti', { doc: docId }); avvisa('lettura', { doc: docId }); return { lettura: accesa };
    },
    async linkLettura(docId, giorni) {
      const g = await gestione(docId, 'admin'); if (g.d.lettura === false) throw errore('spenta', 'La lettura con il link è spenta');
      const ms = giorni && typeof giorni === 'object' ? +giorni.provaMs || 0 : (+giorni || 0) * GIORNO, i = { id: U.uid(), codice: U.codice(40), tipo: 'lettura', documento: docId, da: g.u.id, creato: U.ora(), scadenza: ms ? new Date(Date.now() + ms).toISOString() : null };
      await mutaTab('inviti', (t) => { t[i.codice] = i; }); await annota(docId, g, 'link', 'Link di lettura creato'); return { codice: i.codice, scadenza: i.scadenza };
    },
    /* link con ruolo: li creano gli Admin, solo per Lettore ed Editor */
    async creaLink(docId, ruolo, giorni) {
      const g = await gestione(docId, 'admin'); if (ruolo !== 'lettore' && ruolo !== 'editor') throw errore('ruolo', 'Un link porta solo il ruolo di Lettore o di Editor');
      const c = U.codice(20), i = { id: U.uid(), codice: c, tipo: 'link', documento: docId, ruolo, da: g.u.id, creato: U.ora(), scadenza: giorni ? new Date(Date.now() + giorni * GIORNO).toISOString() : null, usato: null };
      await mutaTab('inviti', (t) => { t[c] = i; }); await annota(docId, g, 'link', 'Link creato con il ruolo di ' + NOMI_RUOLI[ruolo]); return i;
    },
    /* `id` è l'identificativo pubblico del link: non è il codice e non apre nulla. Il master che non è nel documento vede che i link
       esistono ma non i codici (`codice: null`): con un codice leggerebbe, o entrerebbe, senza essersi aggiunto */
    async links(docId) {
      const g = await gestione(docId, 'admin'), pr = await tab('profili'), cieco = g.master && !g.r;
      return Object.values(await tab('inviti')).filter((i) => i.documento === docId && (i.tipo === 'link' || i.tipo === 'lettura')).map((i) => ({ id: i.id || null, codice: cieco ? null : i.codice, tipo: i.tipo, documento: docId, ruolo: i.tipo === 'lettura' ? 'ospite' : i.ruolo || null, creato: i.creato, scadenza: i.scadenza || null, usato: i.usato || null, da: i.da ? { utente: i.da, nome: nomeDi(pr[i.da]) } : null }));
    },
    /* con il documento come secondo argomento il primo può essere l'identificativo pubblico (o il codice) di un link di quel documento */
    async revocaLink(quale, docId) {
      const t0 = await tab('inviti'), i = docId ? Object.values(t0).find((x) => x.documento === docId && x.tipo !== 'email' && (x.id === quale || x.codice === quale)) : t0[quale]; if (!i || i.tipo === 'email') return;
      const codice = i.codice, g = await gestione(i.documento, 'admin'); await mutaTab('inviti', (t) => { delete t[codice]; }); await annota(i.documento, g, 'revoca', i.tipo === 'lettura' ? 'Link di lettura revocato' : 'Link revocato'); if (i.tipo === 'lettura') avvisa('lettura', { doc: i.documento }); },
    async usaLink(codice) {
      const u = await devoEssere(); const i = (await tab('inviti'))[codice];
      if (!i || i.tipo !== 'link') throw errore('link', 'Link non valido o revocato');
      if (i.scadenza && new Date(i.scadenza) < new Date()) throw errore('scaduto', 'Il link è scaduto');
      const attuale = await ruoloSu(i.documento, u.id);
      if (!attuale || livello(attuale) < livello(i.ruolo)) await mutaTab('membri', (m) => { m[i.documento + '|' + u.id] = { documento: i.documento, utente: u.id, ruolo: i.ruolo, dal: U.ora() }; });
      avvisa('membri', { doc: i.documento }); return i.documento;
    },
    /* attività di gestione del documento, per gli Admin: dalla più recente */
    async registro(docId) { await gestione(docId, 'admin'); return ((await tab('registro'))[docId] || []).slice(0, 200).map((x) => ({ quando: x.quando, chi: x.chi, master: !!x.master, azione: x.azione, dettaglio: x.dettaglio })); }
  };

  /* invito via email: il link fa leggere (se la lettura è accesa), non fa entrare in un conto. Per entrare serve il codice mandato all'indirizzo invitato */
  const invitoDa = async (token) => { const i = Object.values(await tab('inviti')).find((x) => x.tipo === 'email' && x.token === String(token)), d = i ? (await tab('documenti'))[i.documento] : null; if (!d) throw errore('link', 'L\'invito non è più valido'); return { i, d }; };
  D.invito = {
    async leggi(token) {
      const { i, d } = await invitoDa(token), da = (await tab('profili'))[i.da] || {}, lettura = d.lettura !== false && !i.senzaLettura && !d.eliminato;
      return Object.assign({ documento: d.id, titolo: d.titolo, app: d.app, da: { nome: nomeDi(da), avatar: da.avatar || null }, ruolo: i.ruolo, email: maschera(i.email), lettura }, lettura ? { codiceLettura: i.leggi } : {});
    },
    /* manda il codice di accesso all'indirizzo invitato, che il browser non conosce per intero */
    async codice(token) { const { i } = await invitoDa(token), r = await D.accesso.inviaCodice(i.email); return r; },
    async entra(token, codice, richiesta, resta) {
      const { i, d } = await invitoDa(token), nuovo = !Object.values(await tab('profili')).some((x) => x.email === i.email);
      const profilo = await D.accesso.verificaCodice(i.email, codice, richiesta, resta); return { profilo, documento: d.id, nuovo };
    }
  };

  /* ospite: chi legge con un link. Il codice di lettura prende il posto della sessione per le sole chiamate di lettura del suo documento;
     resta in memoria in questa scheda e non diventa mai una sessione */
  D.ospite = {
    get codice() { return ospite; },
    async entra(codice) { ospite = String(codice || ''); try { const d = await docDaCodice(ospite); return scheda(d, 'ospite', null); } catch (e) { ospite = null; throw e; } },
    async entraIn(codice) { return D.ospite.entra(codice); },
    esci() { ospite = null; }
  };

  /* master: gestione della piattaforma. Solo dati di gestione, mai il contenuto */
  const soloMaster = async () => { const u = await devoEssere(); if (!u.master) throw errore('permesso', 'Funzione riservata alla gestione della piattaforma'); return u; };
  D.master = {
    async documenti(ricerca, pagina) {
      await soloMaster(); const pr = await tab('profili'), mem = Object.values(await tab('membri')), q = String(ricerca || '').trim().toLowerCase(), n = Math.max(1, +pagina || 1), PER = 50;
      const tutti = Object.values(await tab('documenti')).map((d) => { const t = pr[d.proprietario] || {}; return { id: d.id, titolo: d.titolo, app: d.app, titolare: { utente: d.proprietario, nome: nomeDi(t), email: t.email || '' }, persone: 1 + mem.filter((m) => m.documento === d.id).length, modificato: d.modificato, eliminato: d.eliminato || null }; })
        .filter((d) => !q || [d.titolo, d.titolare.nome, d.titolare.email].some((x) => String(x || '').toLowerCase().includes(q))).sort((a, b) => String(b.modificato).localeCompare(String(a.modificato)));
      return { documenti: tutti.slice((n - 1) * PER, n * PER), pagina: n, altre: tutti.length > n * PER };
    },
    /* con un documento: il suo registro (anche di un documento che il master ha eliminato per sempre). Senza: le ultime 200 azioni fatte
       in veste di master su tutta la piattaforma, dalla più recente, con in più `documento` e `titolo` (per un documento eliminato, quello che aveva) */
    async registro(docId) {
      await soloMaster(); const reg = await tab('registro'), voce = (x) => ({ quando: x.quando, chi: x.chi, master: !!x.master, azione: x.azione, dettaglio: x.dettaglio });
      if (docId) return (reg[docId] || []).slice(0, 200).map(voce);
      const docs = await tab('documenti'), out = [];
      Object.keys(reg).forEach((id) => { const titolo = docs[id] ? docs[id].titolo : ((reg[id].find((x) => x.titolo) || {}).titolo || ''); reg[id].forEach((x) => { if (x.master) out.push(Object.assign(voce(x), { documento: id, titolo })); }); });
      return out.sort((a, b) => String(b.quando).localeCompare(String(a.quando))).slice(0, 200);
    }
  };
  /* solo per le prove: chi è master in modalità prova */
  D._master = async (email) => { await mutaTab('config', (t) => { t.master = [].concat(email || []); }); master0 = null; };

  /* file: in prova restano sul dispositivo come dataURL; in produzione andranno nello Storage privato */
  D.file = {
    LIMITE: 5 * 1024 * 1024,
    async carica(docId, dataUrl, nome, tipo) {
      await serve(docId, 'editor'); const dim = U.pesoDataUrl(dataUrl);
      if (dim > D.file.LIMITE) throw errore('peso', 'Il file supera 5 MB');
      const f = { id: U.uid(), documento: docId, nome: nome || 'file', tipo: tipo || '', dimensione: dim, creato: U.ora() };
      await KV.set('file:' + f.id, { meta: f, dati: dataUrl }); return f;
    },
    async url(id) { const f = await KV.get('file:' + id); if (!f) return null; await serve(f.meta.documento, 'ospite'); return f.dati; },
    async elimina(id) { const f = await KV.get('file:' + id); if (!f) return; await serve(f.meta.documento, 'editor'); await KV.del('file:' + id); }
  };

  /* zeno: board come insieme di tabelle; le celle hanno un numero di versione per i conflitti (punto 144) */
  const TAB_Z = ['gruppi', 'colonne', 'elementi', 'commenti', 'allegati'];
  const vuotaZ = () => ({ gruppi: {}, colonne: {}, elementi: {}, celle: {}, commenti: {}, allegati: {}, storico: [] });
  const leggiZ = async (id) => Object.assign(vuotaZ(), await KV.get('z:' + id));
  D.zeno = {
    /* chi legge con un link non riceve commenti né storico */
    async carica(id) { const { r } = await serve(id, 'ospite'); const b = Object.assign(vuotaZ(), await KV.get('z:' + id)); return r === 'ospite' ? Object.assign(b, { commenti: {}, storico: [] }) : b; },
    async applica(id, ops) {
      const { u, r } = await serve(id, 'lettore');
      const esito = { conflitti: [], celle: {}, rifiutate: [] };
      await KV.muta('z:' + id, (b) => {
        b = Object.assign(vuotaZ(), b); const ora = U.ora();
        ops.forEach((op) => {
          const dati0 = op.dati && typeof op.dati === 'object' ? op.dati : null, ha = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
          const mio = op.tab === 'commenti' && ((op.t === 'crea' && dati0 && (!ha(b.commenti, dati0.id) || b.commenti[dati0.id].autore === u.id)) || (op.t === 'agg' && ha(b.commenti, op.id) && b.commenti[op.id].autore === u.id));
          if (r === 'lettore' && !mio) { esito.rifiutate.push({ op, motivo: 'Ruolo Lettore: puoi solo commentare' }); return; }
          /* commenti, come sul server: li modifica solo l'autore. Sul commento di un altro, Editor e Admin possono soltanto segnarlo risolto o
             riaprirlo, e il solo Admin eliminarlo o ripristinarlo: ogni altro campo si scarta, e riscriverlo creandolo di nuovo non vale */
          if (op.tab === 'commenti' && !mio && (op.t === 'crea' ? dati0 && ha(b.commenti, dati0.id) : op.t === 'agg' && ha(b.commenti, op.id))) {
            const resta = {}; if (op.t === 'agg' && dati0 && typeof dati0.risolto === 'boolean') resta.risolto = dati0.risolto; if (op.t === 'agg' && dati0 && r === 'admin' && ha(dati0, 'eliminato')) resta.eliminato = dati0.eliminato;
            if (!Object.keys(resta).length) { esito.rifiutate.push({ op, motivo: dati0 && ha(dati0, 'eliminato') ? 'Puoi eliminare solo i tuoi commenti' : 'Puoi modificare solo i tuoi commenti' }); return; }
            op = Object.assign({}, op, { dati: resta });
          }
          if (op.t === 'cella') {
            const k = op.el + '|' + op.col, cur = b.celle[k];
            if (cur && !op.forza && (cur.ver || 0) !== (op.base || 0) && JSON.stringify(cur.v) !== JSON.stringify(op.v)) { esito.conflitti.push({ op, attuale: cur }); return; }
            const nuova = { v: op.v, ver: (cur ? cur.ver || 0 : 0) + 1, da: u.id, il: ora };
            b.celle[k] = nuova; esito.celle[k] = nuova;
            b.storico.push({ id: U.uid(), el: op.el, col: op.col, prima: cur ? cur.v : null, dopo: op.v, da: u.id, il: ora });
          } else if (op.t === 'crea' && TAB_Z.includes(op.tab)) {
            const era = b[op.tab][op.dati.id]; b[op.tab][op.dati.id] = Object.assign({}, op.dati, { creato: op.dati.creato || ora, da: u.id }, op.tab === 'commenti' ? { autore: era ? era.autore : u.id } : null);
          } else if (op.t === 'agg' && TAB_Z.includes(op.tab) && b[op.tab][op.id]) {
            const prima = b[op.tab][op.id];
            if (op.tab === 'elementi' && op.dati.nome !== undefined && op.dati.nome !== prima.nome) b.storico.push({ id: U.uid(), el: op.id, col: 'nome', prima: prima.nome, dopo: op.dati.nome, da: u.id, il: ora });
            b[op.tab][op.id] = Object.assign({}, prima, op.dati, op.tab === 'commenti' ? { autore: prima.autore } : null);
          }
        });
        const limite = new Date(Date.now() - 90 * 86400000).toISOString();
        b.storico = b.storico.filter((s) => s.il >= limite);
        return b;
      });
      if (ops.length > esito.rifiutate.length) { await D.documenti.tocca(id); avvisa('zeno', { doc: id }); }
      if (ops.some((o) => o.t === 'agg' && (o.tab === 'elementi' || o.tab === 'gruppi') && o.dati && U.ha(o.dati, 'eliminato'))) await aggiornaSospesi(id);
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
    async avanzamento(id) { await serve(id, 'ospite'); const c = D.zeno.calcola(Object.assign(vuotaZ(), await KV.get('z:' + id))); return { board: c.board, gruppi: c.gruppi, elementi: c.elementi }; },
    /* la board e alcuni suoi elementi in breve, per chi li mostra da fuori: stato, owner, scadenza (la prima data che ha un valore, o la fine del
       periodo), avanzamento e sotto-elementi. Un elemento che non c'è più vale null. Stessa funzione sul server */
    async schede(id, elementi, oggi) {
      const { r } = await serve(id, 'lettore'), d = (await tab('documenti'))[id]; if (d.app !== 'zeno') throw errore('app', 'Serve una board di zeno');
      oggi = /^\d{4}-\d{2}-\d{2}$/.test(oggi || '') ? oggi : U.oggi();
      const b = await leggiZ(id), calc = D.zeno.calcola(b), col = (t) => U.ordina(Object.values(b.colonne).filter((c) => !c.eliminato && t.includes(c.tipo))), st = calc.colonnaStato ? b.colonne[calc.colonnaStato] : null;
      const pers = col(['persona']), date = col(['data', 'timeline']), cella = (e, c) => (b.celle[e + '|' + c.id] || {}).v, giorno = (v) => { const x = v && typeof v === 'object' ? v.a || v.da : v; return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null; };
      const tardi = (e) => calc.elementi[e] !== 100 && date.some((c) => { const g = giorno(cella(e, c)); return !!g && g < oggi; }), vivi = Object.keys(calc.elementi), figli = (e) => vivi.filter((x) => b.elementi[x].padre === e);
      const una = (e) => {
        const f = figli(e), o = st ? (st.opzioni || []).find((x) => x.id === cella(e, st)) : null, dc = date.find((c) => giorno(cella(e, c))), pc = pers.find((c) => (cella(e, c) || []).length);
        return { nome: b.elementi[e].nome || '', stato: o ? { nome: o.nome || '', colore: o.colore || '', fatto: calc.fatte.includes(o.id) } : null, owner: pc ? cella(e, pc).slice(0, 10) : [], scadenza: dc ? giorno(cella(e, dc)) : null, ritardo: tardi(e), avanzamento: calc.elementi[e], fatti: f.filter((x) => calc.elementi[x] === 100).length, sotto: f.length };
      };
      const out = {}; (elementi || []).forEach((e) => { out[e] = U.ha(calc.elementi, e) ? una(e) : null; });
      return { id, titolo: d.titolo, ruolo: r, eliminato: !!d.eliminato, board: Object.assign({ ritardi: vivi.filter((e) => !b.elementi[e].padre && [e].concat(figli(e)).some(tardi)).length }, calc.board), elementi: out };
    },
    async importa(id, b) { await serve(id, 'admin'); await KV.set('z:' + id, Object.assign(vuotaZ(), b, { storico: [] })); },
    async viste(boardId) { const u = await devoEssere(); return ((await KV.get('zv:' + u.id)) || []).filter((v) => v.board === boardId); },
    async salvaVista(v) { const u = await devoEssere(); await KV.muta('zv:' + u.id, (l) => { l = (l || []).filter((x) => x.id !== v.id); l.push(v); return l; }); },
    async eliminaVista(id) { const u = await devoEssere(); await KV.muta('zv:' + u.id, (l) => (l || []).filter((x) => x.id !== id)); }
  };

  /* legami vivi tra lavagne di iris e board di zeno: le regole sono quelle del server (server/worker.js), che le spiega.
     Per ogni tipo: se vuole l'oggetto e l'elemento (1 sì, 0 no, 2 facoltativo) e il ruolo minimo sulla lavagna e sulla board per crearlo */
  const TIPI_LEGAME = { postit: [1, 1, 'editor', 'editor'], voto: [1, 1, 'editor', 'editor'], scheda: [1, 2, 'editor', 'lettore'], lavagna: [0, 2, 'editor', 'editor'], coppia: [0, 0, 'editor', 'editor'] };
  const viviZ = async (board, ids) => { const el = D.zeno.calcola(await leggiZ(board)).elementi; return ids.filter((x) => U.ha(el, x)); };
  async function aggiornaSospesi(board) {
    const mie = Object.values(await tab('legami')).filter((g) => g.board === board && g.elemento); if (!mie.length) return;
    const vivi = new Set(await viviZ(board, mie.map((g) => g.elemento))); await mutaTab('legami', (t) => { Object.values(t).forEach((g) => { if (g.board === board && g.elemento) g.sospeso = !vivi.has(g.elemento); }); }); avvisa('legami', { doc: board });
  }
  /* i legami che rispettano una condizione, come li vede la persona: del documento che non può aprire resta solo l'identificativo */
  async function legamiDi(u, cond) {
    const docs = await tab('documenti'), mem = await tab('membri'), ruolo = (d) => (d.proprietario === u.id ? 'admin' : (mem[d.id + '|' + u.id] || {}).ruolo || null);
    const capo = (id) => { const d = docs[id], r = ruolo(d); return r ? { id, titolo: d.titolo, ruolo: r, eliminato: !!d.eliminato, modificato: d.modificato } : { id, titolo: null, ruolo: null, eliminato: false, modificato: null }; };
    return Object.values(await tab('legami')).filter((g) => docs[g.lavagna] && docs[g.board] && cond(g)).sort((a, b) => a.n - b.n).map((g) => ({ id: g.id, tipo: g.tipo, lavagna: capo(g.lavagna), oggetto: g.oggetto, board: capo(g.board), elemento: g.elemento, chi: g.chi, il: g.il, sospeso: !!g.sospeso }));
  }
  const apertiEntrambi = (g) => !g.sospeso && g.lavagna.ruolo && g.board.ruolo && !g.lavagna.eliminato && !g.board.eliminato;
  D.legami = {
    async crea(tipo, lavagna, board, coppie) {
      await devoEssere(); const T = U.ha(TIPI_LEGAME, tipo) ? TIPI_LEGAME[tipo] : null, docs = await tab('documenti'); if (!T) throw errore('legame', 'Tipo di collegamento non valido');
      const cerca = async (id, app, minimo) => { const d = docs[id]; if (!d) throw errore('assente', 'Documento non trovato'); const x = await serve(id, minimo); if (d.eliminato) throw errore('cestino', 'Il documento è nel cestino'); if (d.app !== app) throw errore('app', app === 'iris' ? 'Serve una lavagna di iris' : 'Serve una board di zeno'); return x; };
      const { u } = await cerca(lavagna, 'iris', T[2]); await cerca(board, 'zeno', T[3]);
      const lista = (coppie && coppie.length ? coppie : [{}]).map((x) => ({ oggetto: x.oggetto || '', elemento: x.elemento || '' })), bene = (v, k) => k === 2 || !!v === !!k;
      if (lista.length > 200 || (!T[0] && lista.length > 1) || lista.some((x) => !bene(x.oggetto, T[0]) || !bene(x.elemento, T[1]))) throw errore('legame', 'Collegamento non valido');
      const el = Array.from(new Set(lista.map((x) => x.elemento).filter(Boolean))); if ((await viviZ(board, el)).length !== el.length) throw errore('assente', 'L\'elemento non è più nella board');
      const fatti = [], tutti = Object.values(await tab('legami')); if (Math.max(tutti.filter((g) => g.lavagna === lavagna).length, tutti.filter((g) => g.board === board).length) + lista.length > 1000) throw errore('limite', 'Troppi collegamenti su questo documento');
      /* una lavagna finita nel cestino non occupa il posto: lo lascia a quella nuova */
      if (tipo === 'lavagna') await mutaTab('legami', (t) => { Object.values(t).forEach((g) => { if (g.tipo === tipo && g.board === board && g.elemento === lista[0].elemento && (docs[g.lavagna] || {}).eliminato) delete t[g.id]; }); });
      await mutaTab('legami', (t) => { let n = Object.values(t).reduce((m, g) => Math.max(m, g.n || 0), 0); lista.forEach((x) => {
        if (Object.values(t).some((g) => (x.oggetto && g.lavagna === lavagna && g.oggetto === x.oggetto) || (tipo === 'lavagna' && g.tipo === tipo && g.board === board && g.elemento === x.elemento) || (g.tipo === tipo && g.lavagna === lavagna && g.board === board && g.oggetto === x.oggetto && g.elemento === x.elemento))) return;
        const g = { id: U.uid(), tipo, lavagna, oggetto: x.oggetto, board, elemento: x.elemento, chi: u.id, il: U.ora(), sospeso: false, n: ++n }; t[g.id] = g; fatti.push(g.id); }); });
      if (!fatti.length) throw errore('esiste', tipo === 'lavagna' ? 'C\'è già una lavagna collegata' : 'È già collegato');
      avvisa('legami', { doc: lavagna }); avvisa('legami', { doc: board }); return legamiDi(u, (g) => fatti.includes(g.id));
    },
    async togli(ids) {
      const u = await devoEssere(), l = (await legamiDi(u, (g) => (ids || []).includes(g.id))).filter((g) => [g.lavagna, g.board].some((d) => livello(d.ruolo) >= 1 && !d.eliminato));
      if (l.length) { await mutaTab('legami', (t) => { l.forEach((g) => { delete t[g.id]; }); }); Array.from(new Set(l.flatMap((g) => [g.lavagna.id, g.board.id]))).forEach((doc) => avvisa('legami', { doc })); }
      return { tolti: l.map((g) => g.id) };
    },
    async documento(docId) { const { u } = await serve(docId, 'lettore'); return legamiDi(u, (g) => g.lavagna === docId || g.board === docId); },
    async tutti() {
      const u = await devoEssere();
      return { legami: (await legamiDi(u, () => true)).filter(apertiEntrambi), nomi: Object.values(await tab('nomi_gruppi')).filter((x) => x.utente === u.id).sort((a, b) => String(b.il).localeCompare(a.il)).map((x) => ({ documento: x.documento, nome: x.nome })) };
    },
    async nome(docId, nome) { const { u } = await serve(docId, 'lettore'); nome = String(nome || '').trim().slice(0, 80); await mutaTab('nomi_gruppi', (t) => { const k = u.id + '|' + docId; if (nome) t[k] = { utente: u.id, documento: docId, nome, il: U.ora() }; else delete t[k]; }); }
  };
  /* accesso intelligente: chi, tra le persone dei documenti collegati, non può aprirne un altro dello stesso gruppo */
  D.accessi = {
    async avvisi(docId) {
      const u = await devoEssere(); if (docId) await serve(docId, 'lettore'); let l = (await D.legami.tutti()).legami; if (!l.length) return [];
      const capi = {}, radice = (x) => { while (capi[x] !== x) x = capi[x]; return x; }; l.forEach((g) => { [g.lavagna.id, g.board.id].forEach((x) => { if (!capi[x]) capi[x] = x; }); capi[radice(g.lavagna.id)] = radice(g.board.id); });
      if (docId) { if (!capi[docId]) return []; l = l.filter((g) => radice(g.lavagna.id) === radice(docId)); }
      const docs = {}, vicini = {}, tabD = await tab('documenti'), mem = Object.values(await tab('membri')), pr = await tab('profili'), dentro = {};
      l.forEach((g) => { docs[g.lavagna.id] = Object.assign({ app: 'iris' }, g.lavagna); docs[g.board.id] = Object.assign({ app: 'zeno' }, g.board); [[g.lavagna.id, g.board.id], [g.board.id, g.lavagna.id]].forEach(([a, b]) => { (vicini[a] = vicini[a] || new Set()).add(b); }); });
      const ids = Object.keys(docs), metti = (doc, chi, r) => { (dentro[chi] = dentro[chi] || {})[doc] = r; }; mem.forEach((m) => { if (docs[m.documento]) metti(m.documento, m.utente, m.ruolo); }); ids.forEach((id) => metti(id, tabD[id].proprietario, 'admin'));
      const ruolo = (chi, doc) => (dentro[chi] || {})[doc], out = {}, meno = (a, b) => (livello(a) <= livello(b) ? a : b);
      const avviso = (tipo, chi, doc, da, perche) => { const k = chi + '|' + doc; if (chi === u.id || out[k] || !dentro[chi] || ruolo(chi, doc) || livello(docs[doc].ruolo) < 1) return; out[k] = { tipo, persona: chi, documento: doc, da, ruolo: meno(ruolo(chi, da) || 'lettore', 'editor'), perche }; };
      for (const g of l) {
        if (!g.elemento || g.tipo === 'scheda') continue; const b = await leggiZ(g.board.id), nome = (b.elementi[g.elemento] || {}).nome || '';
        Object.values(b.colonne).filter((c) => c.tipo === 'persona' && !c.eliminato).forEach((c) => ((b.celle[g.elemento + '|' + c.id] || {}).v || []).forEach((chi) => { if (g.tipo === 'lavagna') avviso('serve', chi, g.lavagna.id, g.board.id, 'È owner di "' + nome + '", che ha questa lavagna collegata'); else avviso('serve', chi, g.board.id, g.lavagna.id, 'È owner di "' + nome + '", che è in questa board'); }));
      }
      const partenza = (chi, doc) => Array.from(vicini[doc] || []).filter((x) => ruolo(chi, x)).sort((a, b) => livello(ruolo(chi, b)) - livello(ruolo(chi, a)))[0];
      Object.values(await tab('richieste')).filter((x) => x.stato === 'tentativo' && docs[x.documento]).forEach((x) => { const da = partenza(x.utente, x.documento); if (da) avviso('serve', x.utente, x.documento, da, 'Ha provato a modificare un post-it collegato a questa board'); });
      Object.keys(dentro).forEach((chi) => ids.forEach((id) => {
        if (ruolo(chi, id)) return; let da = partenza(chi, id); const vicino = !!da; if (!da) da = Object.keys(dentro[chi]).find((x) => radice(x) === radice(id)); if (!da) return;
        avviso('facoltativo', chi, id, da, 'È in "' + docs[da].titolo + '"' + (vicino ? ', che è collegata a questo documento' : ', dello stesso gruppo'));
      }));
      const no = await tab('avvisi_ignorati'), breve = (id) => ({ id, app: docs[id].app, titolo: docs[id].titolo });
      return Object.values(out).filter((a) => pr[a.persona] && !no[[u.id, a.documento, a.persona, a.tipo].join('|')]).sort((a, b) => (a.tipo === 'serve' ? 0 : 1) - (b.tipo === 'serve' ? 0 : 1)).map((a) => ({ tipo: a.tipo, persona: { id: a.persona, nome: nomeDi(pr[a.persona]), avatar: pr[a.persona].avatar || null }, documento: breve(a.documento), da: breve(a.da), ruolo: a.ruolo, perche: a.perche }));
    },
    async ignora(docId, persona, tipo) { const { u } = await serve(docId, 'lettore'); await mutaTab('avvisi_ignorati', (t) => { t[[u.id, docId, persona, tipo].join('|')] = { utente: u.id, documento: docId, persona, tipo }; }); },
    async invita(docId, persona, ruolo) {
      const { u } = await serve(docId, 'editor'), vicini = (await legamiDi(u, (g) => g.lavagna === docId || g.board === docId)).map((g) => (g.lavagna.id === docId ? g.board : g.lavagna)).filter((d) => d.ruolo);
      const p = (await tab('profili'))[persona]; let sua = false; for (const d of p && vicini.length ? (await D.documenti.elenca('iris')).concat(await D.documenti.elenca('zeno')) : []) if (d.membri.includes(persona)) sua = true;
      if (!sua) throw errore('assente', 'Questa persona non è in un documento collegato');
      const x = await D.condivisione.invita(docId, p.email, ruolo); await mutaTab('richieste', (t) => { delete t[docId + '|' + persona]; }); if (x.diretto) avvisa('legami', {}); return { diretto: x.diretto, inviata: x.inviata };
    },
    async chiedi(docId) {
      const u = await devoEssere(), d = (await tab('documenti'))[docId]; if (!d || d.eliminato) throw errore('assente', 'Il documento non c\'è più'); if (await ruoloSu(docId, u.id)) throw errore('esiste', 'Hai già accesso a questo documento');
      const k = docId + '|' + u.id, r = (await tab('richieste'))[k]; if (r && r.stato === 'chiesta') return { chiesta: true, il: r.il };
      const resta = r && r.stato === 'rifiutata' ? Date.parse(r.il) + 86400000 - Date.now() : 0; if (resta > 0) { const e = errore('attesa', 'Hai già chiesto l\'accesso da poco: puoi chiederlo di nuovo tra ' + Math.ceil(resta / 3600000) + ' ore'); e.attesa = Math.ceil(resta / 1000); throw e; }
      const il = U.ora(); await mutaTab('richieste', (t) => { t[k] = { documento: docId, utente: u.id, stato: 'chiesta', il }; }); avvisa('richieste', { doc: docId }); return { chiesta: true, il };
    },
    async segna(board) { const u = await devoEssere(); if ((await legamiDi(u, (g) => g.board === board)).some((g) => g.lavagna.ruolo && !g.board.ruolo)) await mutaTab('richieste', (t) => { const k = board + '|' + u.id; if (!t[k]) t[k] = { documento: board, utente: u.id, stato: 'tentativo', il: U.ora() }; }); },
    async richieste(docId) {
      const u = await devoEssere(), docs = await tab('documenti'), pr = await tab('profili'), out = [];
      for (const r of Object.values(await tab('richieste')).sort((a, b) => String(a.il).localeCompare(b.il))) { const d = docs[r.documento], p = pr[r.utente]; if (r.stato !== 'chiesta' || !d || d.eliminato || !p || (docId && d.id !== docId) || (await ruoloSu(d.id, u.id)) !== 'admin' || await ruoloSu(d.id, p.id)) continue; out.push({ documento: { id: d.id, app: d.app, titolo: d.titolo }, persona: { id: p.id, nome: nomeDi(p), email: p.email, avatar: p.avatar || null }, il: r.il }); }
      return out;
    },
    async rispondi(docId, persona, ruolo) {
      const g = await gestione(docId, 'admin'), k = docId + '|' + persona; if (ruolo && ruolo !== 'lettore' && ruolo !== 'editor') throw errore('ruolo', 'Una richiesta si accetta come Editor o come Lettore'); if (g.d.eliminato) throw errore('cestino', 'Il documento è nel cestino: ripristinalo per invitare');
      let c = false; await mutaTab('richieste', (t) => { if (!t[k] || t[k].stato !== 'chiesta') return; c = true; if (ruolo) delete t[k]; else Object.assign(t[k], { stato: 'rifiutata', il: U.ora() }); }); if (!c) throw errore('assente', 'La richiesta non c\'è più');
      if (ruolo) { await mutaTab('membri', (m) => { if (!m[k] || livello(m[k].ruolo) < livello(ruolo)) m[k] = { documento: docId, utente: persona, ruolo, dal: U.ora() }; }); /* nel frattempo può aver avuto un ruolo più alto: non lo perde */ await annota(docId, g, 'invita', 'Richiesta di accesso di ' + nomeDi((await tab('profili'))[persona]) + ' accettata, come ' + NOMI_RUOLI[ruolo]); avvisa('membri', { doc: docId }); avvisa('legami', {}); }
      avvisa('richieste', { doc: docId });
    }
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
      const { u, r } = await serve(id, 'lettore'); dati = dati && typeof dati === 'object' ? dati : {};
      await KV.muta('ic:' + id, (t) => { t = t || {}; const c = t[cid]; if (!c) return t; if (c.autore !== u.id && r === 'lettore') throw errore('permesso', 'Puoi modificare solo i tuoi commenti'); if (dati.eliminato !== undefined && c.autore !== u.id && r !== 'admin') throw errore('permesso', 'Puoi eliminare solo i tuoi commenti');
        /* come sul server: sul commento di un altro passano solo "risolto" (Editor e Admin) ed "eliminato" (Admin); il testo lo cambia l'autore */
        const n = Object.assign({}, c); if (typeof dati.risolto === 'boolean') n.risolto = dati.risolto; if (dati.eliminato !== undefined) n.eliminato = dati.eliminato ? U.ora() : null; if (c.autore === u.id && typeof dati.testo === 'string' && dati.testo.trim()) n.testo = dati.testo.trim().slice(0, 5000);
        t[cid] = n; return t; });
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
  /* l'assistente ha bisogno del server: in prova non c'è */
  D.assistente = { stato: async () => ({ acceso: false }) };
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

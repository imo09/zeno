/* nucleo - adattatore "nuvola": le stesse funzioni dell'adattatore locale (nucleo/dati.js), ma i dati stanno sul server
   comune di iris e zeno (cartella server/). Si attiva quando N.CONFIG.api è valorizzato; altrimenti resta la modalità prova.
   Va caricato subito dopo nucleo/dati.js. */
(function (N) {
  'use strict';
  const API = String((N.CONFIG || {}).api || '').replace(/\/+$/, ''); if (!API) return;
  const U = N.U, KV = N.KV, P = N.D;
  const SCHEDA = U.uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
  const errore = (codice, msg, extra) => Object.assign(new Error(msg), { codice }, extra || {});
  const archivio = (quale) => ({
    get(k) { try { return quale().getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) quale().removeItem(k); else quale().setItem(k, v); } catch (e) { /* */ } }
  });
  const ls = archivio(() => localStorage), ss = archivio(() => sessionStorage), Breve = P._breve;
  const app = () => document.documentElement.dataset.app || '';
  const norma = (e) => String(e || '').trim().toLowerCase();
  /* sessione. Con "Resta collegato" il gettone resta sul dispositivo (localStorage); senza, vive nella scheda (sessionStorage) e passa
     alle altre schede della stessa app che lo chiedono all'avvio: vale fino alla chiusura del browser. `dove` è l'archivio in uso */
  let dove = ss, token = ss.get('np:token'), io = null;
  if (!token) { dove = ls; token = ls.get('np:token'); }
  try { io = JSON.parse(dove.get('np:profilo') || 'null'); } catch (e) { io = null; }
  if (!token) io = null;
  const breve = () => !!token && dove === ss;
  if (breve()) Breve.tieni();
  Breve.offri(() => (breve() ? { token, profilo: io, codiceIl: +ss.get('np:codiceIl') || 0 } : null));

  /* stato della rete: quando il server non risponde l'app passa a "offline" e riprova da sola */
  let giu = false, sonda = null, lettura = null; /* lettura: il codice dell'ospite, solo in memoria */
  const tasta = () => fetch(API + '/', { cache: 'no-store' }).then((r) => { if (r.ok) rete(true); }).catch(() => { /* */ });
  function rete(su) {
    if (su === !giu) return; giu = !su;
    clearInterval(sonda); if (giu) sonda = setInterval(tasta, 5000);
    if (N.Sync) N.Sync.imposta({ offline: giu });
    if (su && N.Pres) N.Pres.batti();
  }
  addEventListener('offline', () => rete(false));
  addEventListener('online', tasta);

  /* eventi sui dati: arrivano dal server attraverso la connessione del documento aperto */
  let asc = [];
  const emetti = (m) => asc.slice().forEach((f) => { try { f(m); } catch (e) { console.error(e); } });

  /* una scrittura che non arriva al server lo dice chiaro, con il rimedio: mai una perdita silenziosa */
  const LETTURE = ['condivisione.links', 'file.url', 'iris.leggiVersione', 'zeno.avanzamento', 'accessi.avvisi', 'accessi.richieste', 'documenti.avvio', 'assistente.stato', 'assistente.consumi', 'assistente.persone'];
  const scrive = (f) => f.indexOf('accesso.') !== 0 && !COPIA.includes(f) && !LETTURE.includes(f);
  const noRete = (f, causa) => errore('rete', scrive(f) ? 'Non salvato: ' + causa + '. Riprova quando torna la rete.' : causa.charAt(0).toUpperCase() + causa.slice(1) + ': riprova tra poco', { scrittura: scrive(f) });
  /* `gettone` sostituisce quello della sessione in uso (una stringa vuota: nessuno): serve alle chiamate che non riguardano
     la sessione di questa scheda, e in quel caso una risposta "accesso" non la fa cadere */
  async function chiama(f, a, gettone) {
    /* chi legge con un link manda il codice di lettura al posto del gettone: vale per le sole chiamate di lettura del suo documento */
    const ospite = !!lettura && gettone === undefined, t = gettone === undefined ? token : gettone, aut = ospite ? 'Lettura ' + lettura : t ? 'Bearer ' + t : ''; let r;
    try { r = await fetch(API + '/rpc', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, aut ? { authorization: aut } : {}), body: JSON.stringify({ f, a, app: app(), tab: SCHEDA }) }); }
    catch (e) { rete(false); throw noRete(f, 'connessione assente'); }
    let j = null; try { j = await r.json(); } catch (e) { /* risposta non leggibile */ }
    if (!j || j.errore || !r.ok) {
      if (!j && r.status >= 500) { rete(false); throw noRete(f, 'il server non risponde'); }
      rete(true);
      const x = (j && j.errore) || { codice: 'server', messaggio: (scrive(f) ? 'Non salvato: risposta inattesa dal server. Riprova tra poco.' : 'Risposta inattesa dal server: riprova tra poco') };
      if (x.codice === 'accesso' && token && gettone === undefined && !ospite) scaduta(); /* un rifiuto a una chiamata d'ospite non riguarda la sessione */
      throw errore(x.codice, x.messaggio, x.attesa ? { attesa: x.attesa } : null);
    }
    rete(true);
    return j.r;
  }
  /* le letture restano in copia sul dispositivo: se la rete manca si lavora sull'ultima copia */
  const COPIA = ['documenti.elenca', 'documenti.apri', 'profilo.leggi', 'rubrica.elenca', 'condivisione.membri', 'zeno.carica', 'zeno.viste', 'zeno.mie', 'iris.commenti', 'iris.versioni', 'zeno.schede', 'legami.documento', 'legami.tutti'];
  async function rpc(f, ...a) {
    const k = io && !lettura && COPIA.includes(f) ? 'nv:' + io.id + ':' + f + ':' + JSON.stringify(a) : null;
    try { const r = await chiama(f, a); if (k) KV.set(k, r).catch(() => { /* */ }); return r; }
    catch (e) { if (e.codice === 'rete' && k) { const v = await KV.get(k).catch(() => undefined); if (v !== undefined) return v; } throw e; }
  }

  /* il gettone resta nell'archivio della sessione finché non si esce; `corta` dice in quale archivio va una sessione nuova */
  const svuota = (a) => ['np:token', 'np:profilo', 'np:codiceIl'].forEach((k) => a.set(k, null));
  function ricorda(p, t, corta) {
    if (t !== undefined) { svuota(ss); if (!corta) svuota(ls); dove = corta ? ss : ls; token = t; dove.set('np:token', t); if (corta) Breve.tieni(); else Breve.lascia(); }
    io = p || null; dove.set('np:profilo', p ? JSON.stringify(p) : null);
  }
  /* la risposta di un accesso riuscito ({ token, profilo, haPassword }), validata: da qui in poi la scheda è collegata */
  function dentro(r, corta, daCodice) {
    if (!r || typeof r.token !== 'string' || !r.token || !r.profilo || typeof r.profilo !== 'object' || !r.profilo.id) throw errore('server', 'Risposta inattesa dal server: riprova tra poco');
    const p = Object.assign({}, r.profilo); if (typeof r.haPassword === 'boolean') p.haPassword = r.haPassword;
    ricorda(p, r.token, corta); dove.set('np:codiceIl', daCodice ? String(Date.now()) : null); return p;
  }
  /* archivi che le app aprono sul dispositivo per le copie dei documenti (le lavagne di iris): chi ne apre uno lo dichiara con
     N.Nuvola.tieni(nome), e l'elenco resta in localStorage. Così l'uscita li cancella tutti con certezza, anche dove il browser
     non sa elencare gli archivi (indexedDB.databases non c'è ovunque) */
  const ARCHIVI = 'np:archivi';
  const archivi = () => { try { const l = JSON.parse(ls.get(ARCHIVI) || '[]'); return Array.isArray(l) ? l.filter((x) => typeof x === 'string' && x) : []; } catch (e) { return []; } };
  const tieni = (nome) => { const l = archivi(); if (nome && !l.includes(nome)) { l.push(String(nome)); ls.set(ARCHIVI, JSON.stringify(l)); } };
  /* la cancellazione di un archivio ancora aperto aspetta che chi lo usa lo chiuda: il nome esce dall'elenco solo a cosa fatta */
  const cancella = (nome) => new Promise((ok) => {
    let r = null; try { r = indexedDB.deleteDatabase(nome); } catch (e) { return ok(false); }
    r.onsuccess = () => { const l = archivi().filter((x) => x !== nome); ls.set(ARCHIVI, l.length ? JSON.stringify(l) : null); ok(true); };
    r.onerror = () => ok(false); r.onblocked = () => ok(false);
  });
  /* tutto ciò che il dispositivo tiene dei documenti: copie delle letture e dei file, archivi delle lavagne e ciò che l'app dichiara
     con `pulisci` nella sua configurazione (appunti, filtri, code). Si svuota all'uscita, quando la sessione cade e all'avvio se non
     c'è più una sessione (quella breve finisce con il browser, ma le copie no) */
  async function svuotaCopie() {
    try { for (const k of await KV.chiavi('nv')) await KV.del(k); } catch (e) { /* */ }
    const nomi = archivi();
    try { if (indexedDB.databases) for (const d of await indexedDB.databases()) { if (d.name && d.name.indexOf('iris-lavagna:') === 0 && !nomi.includes(d.name)) nomi.push(d.name); } } catch (e) { /* vale l'elenco */ }
    nomi.forEach((x) => cancella(x));
    try { const c = N.Shell && N.Shell.cfg; if (c && c.pulisci) await c.pulisci(); } catch (e) { console.error(e); }
  }
  async function pulisci() {
    token = null; io = null; svuota(dove); Breve.lascia();
    Object.keys(canali).forEach((k) => ferma(canali[k]));
    await svuotaCopie();
  }
  function scaduta() {
    token = null; io = null; svuota(dove); Breve.lascia();
    Object.keys(canali).forEach((k) => ferma(canali[k]));
    svuotaCopie();
    if (N.Shell) N.Shell.sessioneCaduta('Sessione scaduta: entra di nuovo');
  }

  /* connessioni in tempo reale: una per documento aperto, condivisa tra presenza, eventi e lavagna; si riapre da sola */
  const canali = {};
  const ATTESE = [1000, 2000, 4000, 8000, 15000, 30000];
  function ferma(c) { c.fermo = true; clearTimeout(c.timer); clearInterval(c.batt); delete canali[c.doc]; if (c.ws) { try { c.ws.close(1000); } catch (e) { /* */ } } }
  function riprova(c) { if (c.fermo) return; clearTimeout(c.timer); c.timer = setTimeout(() => collega(c), ATTESE[Math.min(c.tent++, ATTESE.length - 1)]); }
  function collega(c) {
    if (c.fermo || (!token && !lettura)) return;
    let ws; try { ws = new WebSocket(API.replace(/^http/, 'ws') + '/ws/' + encodeURIComponent(c.doc), lettura ? ['np-lettura', lettura, SCHEDA] : ['np', token, SCHEDA]); } catch (e) { return riprova(c); }
    ws.binaryType = 'arraybuffer'; c.ws = ws;
    const dico = (m) => c.asc.slice().forEach((f) => { try { f(m); } catch (e) { console.error(e); } });
    ws.onopen = () => {
      c.aperto = true; c.tent = 0; c.ultimo = Date.now(); rete(true);
      clearInterval(c.batt); c.batt = setInterval(() => { if (Date.now() - c.ultimo > 70000) { try { ws.close(); } catch (e) { /* */ } return; } if (ws.readyState === 1) { try { ws.send('ping'); } catch (e) { /* */ } } }, 25000);
      dico({ t: 'aperto' });
    };
    ws.onmessage = (e) => {
      c.ultimo = Date.now();
      if (typeof e.data !== 'string') return dico({ t: 'bin', dati: new Uint8Array(e.data) });
      if (e.data === 'pong') return;
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (!m || typeof m !== 'object') return;
      m.doc = c.doc; dico(m);
      /* il numero di ospiti collegati arriva con il saluto del server e con la presenza */
      if (typeof m.ospiti === 'number') ascPres.slice().forEach((f) => f({ t: 'pres', doc: c.doc, ospiti: m.ospiti }));
      if (m.t === 'dati') emetti(m);
      else if (m.t === 'pres') { if (m.u && N.Shell && N.Shell.persone[m.u.id]) m.u.avatar = N.Shell.persone[m.u.id].avatar; ascPres.slice().forEach((f) => f(m)); }
      else if (m.t === 'via') ascPres.slice().forEach((f) => f({ t: 'pres', doc: c.doc, tab: m.tab, via: true }));
    };
    ws.onclose = (e) => {
      if (c.ws !== ws) return;
      const era = c.aperto; c.aperto = false; c.ws = null; clearInterval(c.batt);
      if (era) dico({ t: 'chiuso', codice: e.code }); /* il codice di chiusura dice il perché: 4403 accesso revocato, 4429 troppi ospiti, 4401 sessione finita */
      if (c.fermo) return;
      /* accesso revocato: lo dice a chi ascolta e riprova di rado */
      if (e.code === 4403) { c.tent = ATTESE.length; emetti({ t: 'dati', cosa: lettura ? 'lettura' : 'membri', doc: c.doc }); }
      /* troppi ospiti collegati: il documento si legge lo stesso, senza tempo reale; si riprova di rado */
      if (e.code === 4429) c.tent = ATTESE.length;
      /* sessione finita: il controllo dell'utente riporta alla schermata di accesso */
      if (e.code === 4401 && !lettura) { c.tent = ATTESE.length; D.accesso.utente().catch(() => { /* */ }); }
      riprova(c);
    };
    ws.onerror = () => { /* segue sempre onclose */ };
  }
  function canale(docId) {
    let c = canali[docId];
    if (!c) { c = canali[docId] = { doc: docId, n: 0, asc: [], ws: null, aperto: false, tent: 0, timer: null, batt: null, fermo: false, ultimo: 0 }; collega(c); }
    c.n++; let chiuso = false;
    return {
      get aperto() { return c.aperto; },
      invia(m) { if (!c.aperto || !c.ws || c.ws.readyState !== 1) return false; try { c.ws.send(typeof m === 'string' || m instanceof Uint8Array ? m : JSON.stringify(m)); return true; } catch (e) { return false; } },
      on(f) { c.asc.push(f); return () => { c.asc = c.asc.filter((x) => x !== f); }; },
      chiudi() { if (chiuso) return; chiuso = true; if (--c.n <= 0) ferma(c); }
    };
  }

  /* presenza: il guscio parla con N.Canale; qui i suoi messaggi passano dalla connessione del documento */
  let presCh = null, presDoc = null, ascPres = [];
  N.Canale = {
    invia(m) {
      if (!m || m.t !== 'pres' || !m.doc) return;
      if (m.via) { if (presCh && presDoc === m.doc) { presCh.invia(m); presCh.chiudi(); presCh = null; presDoc = null; } return; }
      if (presDoc !== m.doc) { if (presCh) presCh.chiudi(); presDoc = m.doc; presCh = canale(m.doc); presCh.on((x) => { if (x.t === 'aperto' && N.Pres) N.Pres.batti(); }); }
      presCh.invia(Object.assign({}, m, { u: m.u ? { id: m.u.id, nome: m.u.nome } : m.u }));
    },
    on(f) { ascPres.push(f); return () => { ascPres = ascPres.filter((x) => x !== f); }; }
  };

  const D = { modo: 'nuvola', RUOLI: P.RUOLI, permessi: P.permessi };
  const via = (ns, nomi) => { D[ns] = D[ns] || {}; nomi.forEach((n) => { D[ns][n] = (...a) => rpc(ns + '.' + n, ...a); }); };
  via('rubrica', ['elenca', 'aggiungi', 'rimuovi']);
  via('documenti', ['elenca', 'apri', 'crea', 'avvio', 'rinomina', 'descrivi', 'tocca', 'elimina', 'ripristina', 'distruggi']);
  via('condivisione', ['membri', 'invita', 'rinvia', 'cambiaRuolo', 'cedi', 'rimuovi', 'creaLink', 'links', 'revocaLink', 'usaLink', 'esci', 'lettura', 'linkLettura', 'registro']);
  via('master', ['documenti', 'registro']);
  via('zeno', ['carica', 'applica', 'mie', 'avanzamento', 'schede', 'importa', 'viste', 'salvaVista', 'eliminaVista']);
  via('iris', ['versioni', 'salvaVersione', 'leggiVersione', 'commenti', 'commenta', 'aggiornaCommento']);
  via('legami', ['crea', 'togli', 'documento', 'tutti', 'nome']);
  via('accessi', ['avvisi', 'ignora', 'invita', 'chiedi', 'segna', 'richieste', 'rispondi']);
  via('assistente', ['stato', 'consenso', 'consumi', 'imposta', 'ferma', 'persone', 'abilita']);
  /* una richiesta all'assistente: la risposta arriva a righe JSON mentre Claude lavora. avanti(caratteri scritti); `segnale` la interrompe,
     e si aspetta che il server abbia liberato il turno: così la richiesta seguente parte subito.
     Il server dà segno di sé ogni 10 secondi: se tace per 40 la connessione è caduta senza dirlo. Restituisce { r, costo }; se il flusso finisce senza una riga finale la richiesta è caduta a metà */
  D.assistente.chiedi = async (dati, avanti, segnale) => {
    try { return await domanda(dati, avanti, segnale); } catch (e) { if (e.codice === 'interrotta' || e.codice === 'rete') await D.assistente.ferma().catch(() => {}); throw e; }
  };
  D.assistente.silenzioMs = 40000;
  const domanda = async (dati, avanti, segnale) => {
    const taglio = new AbortController(), taglia = () => taglio.abort(); let muto; const vivo = () => { clearTimeout(muto); muto = setTimeout(taglia, D.assistente.silenzioMs); };
    if (segnale) { if (segnale.aborted) taglia(); segnale.addEventListener('abort', taglia); } vivo();
    try { return await ascolta(dati, avanti, segnale, taglio.signal, vivo); } finally { clearTimeout(muto); if (segnale) segnale.removeEventListener('abort', taglia); }
  };
  const ascolta = async (dati, avanti, segnale, taglio, vivo) => {
    const via2 = () => errore('interrotta', 'Richiesta interrotta'), caduta = () => (segnale && segnale.aborted ? via2() : errore('rete', 'La connessione è caduta durante la risposta: riprova')); let r;
    try { r = await fetch(API + '/assistente', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (token || '') }, body: JSON.stringify(Object.assign({ app: app(), tab: SCHEDA }, dati)), signal: taglio }); }
    catch (e) { if (segnale && segnale.aborted) throw via2(); rete(false); throw errore('rete', 'Connessione assente: riprova tra poco'); }
    if (!r.ok || !r.body) { const j = await r.json().catch(() => null), x = (j && j.errore) || { codice: 'server', messaggio: 'Risposta inattesa dal server: riprova tra poco' }; if (x.codice === 'accesso' && token) scaduta(); throw errore(x.codice, x.messaggio); }
    const l = r.body.getReader(), dec = new TextDecoder(); let resto = '';
    for (;;) {
      let p; try { p = await l.read(); } catch (e) { throw caduta(); } if (p.done) throw caduta(); vivo();
      const righe = (resto + dec.decode(p.value, { stream: true })).split('\n'); resto = righe.pop();
      for (const t of righe) { let m = null; try { m = JSON.parse(t); } catch (e) { continue; } if (!m) continue; if (m.t === 'avanti') avanti(+m.n || 0); else if (m.t === 'fine') return { r: m.r, costo: +m.costo || 0 }; else if (m.t === 'errore') throw errore(m.codice, m.messaggio); }
    }
  };
  D.zeno.calcola = P.zeno.calcola;

  /* `resta` parte sempre come booleano esplicito: solo `false` apre una sessione breve. Il server di prova, in locale, accetta anche un
     oggetto per una sessione breve di pochi istanti: passa com'è */
  const quanto = (resta) => (resta && typeof resta === 'object' ? resta : resta !== false), corta = (resta) => resta === false || (!!resta && typeof resta === 'object');
  let chiesto = false;
  D.accesso = {
    /* regola e derivazione della chiave stanno nel browser e sono le stesse della modalità prova: al server arriva solo la chiave */
    regola: P.accesso.regola, chiave: P.accesso.chiave,
    /* il server lega il codice a chi lo ha chiesto: la "richiesta" resta su questo dispositivo (anche se la pagina si ricarica) e accompagna la verifica */
    async inviaCodice(email) { const r = await rpc('accesso.inviaCodice', email); if (r && r.richiesta) ls.set('np:richiesta', JSON.stringify({ e: norma(email), r: r.richiesta })); return r; },
    /* `richiesta` di norma manca: vale quella tenuta da inviaCodice. `resta` falso apre una sessione breve */
    async verificaCodice(email, codice, richiesta, resta) {
      let q = null; try { q = JSON.parse(ls.get('np:richiesta') || 'null'); } catch (e) { q = null; }
      const r = await chiama('accesso.verificaCodice', [email, codice, richiesta || (q && q.e === norma(email) ? q.r : ''), quanto(resta)], ''); ls.set('np:richiesta', null); return dentro(r, corta(resta), true);
    },
    async verificaLink(t, resta) { return dentro(await chiama('accesso.verificaLink', [t, quanto(resta)], ''), corta(resta), true); },
    /* accesso con la password: `chiave` è la derivazione fatta qui (D.accesso.chiave). Errori: "credenziali", oppure "attesa" con i secondi */
    async entra(email, chiave, resta) { return dentro(await chiama('accesso.entra', [norma(email), chiave, quanto(resta)], ''), corta(resta), false); },
    /* imposta o cambia la password; `attuale` (la chiave della password attuale) può mancare se il conto non ne ha una o se si è appena entrati con il codice */
    async impostaPassword(chiave, attuale) { const r = await chiama('accesso.impostaPassword', [chiave, attuale || null]); if (io) ricorda(Object.assign({}, io, { haPassword: true })); return r; },
    /* per quanti millisecondi ancora si può impostare la password senza quella attuale, per quanto ne sa questa scheda (decide il server) */
    async codiceRecente() { const t = +dove.get('np:codiceIl') || 0, resto = t ? t + (((N.CONFIG || {}).password || {}).senzaAttualeMin || 10) * 60000 - Date.now() : 0; return token && resto > 0 ? resto : 0; },
    /* dispositivi collegati */
    async sessioni() { return P.accesso._voci(await chiama('accesso.sessioni', [])); },
    chiudiSessione: (id) => chiama('accesso.chiudiSessione', [id]),
    esciAltri: () => chiama('accesso.esciAltri', []),
    /* da un'app all'altra: il gettone monouso da mettere nell'indirizzo dell'app di arrivo */
    async lasciapassare(versoApp) { const r = await chiama('accesso.lasciapassare', [versoApp]); if (!r || typeof r.gettone !== 'string' || !r.gettone) throw errore('server', 'Risposta inattesa dal server: riprova tra poco'); return { gettone: r.gettone }; },
    /* all'arrivo: il server apre una sessione nuova per la stessa persona, lunga quanto quella di partenza (il gettone si consuma al
       primo uso). La chiamata parte senza la sessione di questa scheda, che un rifiuto non deve far cadere. Una sessione già aperta qui
       non si sostituisce mai in silenzio: se è della stessa persona resta quella e la nuova si chiude; se è di un'altra decide
       `conferma(nuovo, attuale)`, e senza conferma resta chi c'era */
    async usaLasciapassare(gettone, conferma) {
      const r = await chiama('accesso.usaLasciapassare', [gettone], '');
      if (!r || typeof r.token !== 'string' || !r.token || !r.profilo || typeof r.profilo !== 'object' || !r.profilo.id) throw errore('server', 'Risposta inattesa dal server: riprova tra poco');
      const chiudi = (t) => chiama('accesso.esci', [], t).catch(() => { /* scadrà da sola */ });
      if (token && io) {
        const stesso = io.id === r.profilo.id;
        if (stesso || !(conferma && await conferma({ id: r.profilo.id, nome: r.profilo.nome, email: r.profilo.email, avatar: r.profilo.avatar }, io))) { await chiudi(r.token); if (stesso && io && typeof r.haPassword === 'boolean') ricorda(Object.assign({}, io, { haPassword: r.haPassword })); return io; }
      }
      if (token) { await chiudi(token); await pulisci(); }
      /* la durata la decide il server: se la risposta non la dice, la si legge dall'elenco delle sessioni; nel dubbio vale quella breve */
      let corta = typeof r.persistente === 'boolean' ? !r.persistente : null;
      if (corta === null) { try { const mia = P.accesso._voci(await chiama('accesso.sessioni', [], r.token)).find((x) => x.questa); corta = !(mia && mia.persistente); } catch (e) { corta = true; } }
      return dentro(r, corta, false);
    },
    /* chi è collegato. Al primo giro una scheda senza sessione chiede quella breve alle altre schede aperte */
    async utente() {
      const primo = !chiesto; chiesto = true;
      if (primo && !token) { const s = await Breve.chiedi(); if (s && typeof s.token === 'string' && s.token && s.profilo && typeof s.profilo === 'object' && !token) { ricorda(s.profilo, s.token, true); ss.set('np:codiceIl', s.codiceIl ? String(+s.codiceIl || 0) : null); } }
      /* nessuna sessione (quella breve è finita con il browser): prima della schermata di accesso spariscono le copie rimaste */
      if (!token) { if (primo) await svuotaCopie(); return null; }
      try {
        const p = await chiama('accesso.utente', []); if (!p) { scaduta(); return null; }
        if (p.haPassword === undefined && io && io.id === p.id && io.haPassword !== undefined) p.haPassword = io.haPassword;
        ricorda(p); return p;
      } catch (e) { if (e.codice === 'rete') return io; if (e.codice === 'accesso') return null; throw e; }
    },
    async esci() {
      try { if (token) await chiama('accesso.esci', []); }
      catch (e) { /* si esce comunque da questo dispositivo */ if (e.codice === 'rete' && N.UI) N.UI.toast('Uscito da questo dispositivo. Senza rete la sessione sul server resta valida fino alla scadenza: quando torni online usa "Esci da tutti i dispositivi"', '', null, { durata: 9 }); }
      await pulisci();
    },
    /* chiude la sessione su ogni dispositivo, compreso questo */
    async esciOvunque() { await chiama('accesso.esciOvunque', []); await pulisci(); },
    async utentiProva() { return []; },
    async entraProva() { throw errore('accesso', 'Si entra con la password o con il codice ricevuto via email'); }
  };

  /* invito via email: il link fa leggere, non fa entrare. Per entrare il server manda il codice all'indirizzo invitato (che il browser
     non conosce per intero) e lo verifica con il token dell'invito. Sono chiamate senza sessione. La "richiesta" che lega il codice a
     chi lo ha chiesto porta con sé il token dell'invito: resta nella scheda (sessionStorage), quanto basta per il passo di accesso
     anche se la pagina si ricarica, e non sul dispositivo */
  D.invito = {
    leggi: (t) => chiama('invito.leggi', [t], ''),
    async codice(t) { const r = await chiama('invito.codice', [t], ''); if (r && r.richiesta) ss.set('np:richiesta', JSON.stringify({ e: 'invito:' + t, r: r.richiesta })); return r; },
    async entra(t, codice, richiesta, resta) {
      let q = null; try { q = JSON.parse(ss.get('np:richiesta') || 'null'); } catch (e) { q = null; }
      const r = await chiama('invito.entra', [t, codice, richiesta || (q && q.e === 'invito:' + t ? q.r : ''), quanto(resta)], ''); ss.set('np:richiesta', null); lettura = null;
      return { profilo: dentro(r, corta(resta), true), documento: r.documento, nuovo: !!r.nuovo };
    }
  };
  /* ospite: chi legge con un link. Il codice di lettura resta in memoria in questa scheda e non diventa mai una sessione;
     finché è impostato le chiamate e il tempo reale lo usano al posto del gettone */
  D.ospite = {
    get codice() { return lettura; },
    async entra(codice) { lettura = String(codice || ''); try { const d = await chiama('documenti.apri', [null]); if (!d || !d.id) throw errore('link', 'Il link di lettura non è più valido'); return d; } catch (e) { lettura = null; throw e; } },
    /* per il link di un invito, di cui il documento è già noto */
    async entraIn(codice, doc) { lettura = String(codice || ''); try { return await chiama('documenti.apri', [doc]); } catch (e) { lettura = null; throw e; } },
    esci() { lettura = null; }
  };

  D.profilo = {
    async salva(dati) { const p = await rpc('profilo.salva', dati); if (p && p.haPassword === undefined && io) p.haPassword = io.haPassword; ricorda(p); return p; },
    /* elimina il conto con tutti i propri documenti: chiede di riscrivere l'email, non si annulla */
    async elimina(conferma) { await rpc('profilo.elimina', conferma); await pulisci(); },
    /* chi legge con un link li chiede con il suo codice: il server gli dà nomi e immagini dei collaboratori, mai le email */
    async leggi(ids) { if (!token && !lettura) return {}; try { return await rpc('profilo.leggi', ids); } catch (e) { if (e.codice === 'rete' || e.codice === 'accesso') return {}; throw e; } }
  };

  /* file: una volta scaricato resta in copia sul dispositivo (un file non cambia mai, a parità di identificativo); per l'ospite no */
  const inVolo = {}, kf = (id) => 'nvf:' + (io ? io.id : '') + ':' + id; /* la copia di un file vale solo per chi lo ha scaricato */
  D.file = {
    LIMITE: 5 * 1024 * 1024,
    async carica(docId, dataUrl, nome, tipo) {
      if (U.pesoDataUrl(dataUrl) > D.file.LIMITE) throw errore('peso', 'Il file supera 5 MB');
      const f = await rpc('file.carica', docId, dataUrl, nome, tipo); KV.set(kf(f.id), dataUrl).catch(() => { /* */ }); return f;
    },
    url(id) {
      if (!inVolo[id]) inVolo[id] = (async () => {
        /* chi legge con un link non tiene nulla sul dispositivo: il file si chiede ogni volta al server, che decide se il link vale ancora */
        if (lettura) return rpc('file.url', id);
        const c = await KV.get(kf(id)).catch(() => null); if (c) return c;
        const d = await rpc('file.url', id); if (d) KV.set(kf(id), d).catch(() => { /* */ }); return d;
      })().finally(() => { delete inVolo[id]; });
      return inVolo[id];
    },
    async elimina(id) { await rpc('file.elimina', id); KV.del(kf(id)).catch(() => { /* */ }); }
  };

  /* backup: lo compone l'app, come in modalità prova */
  D.backup = {
    async esporta(nomeApp, contenuto) {
      if (!io) throw errore('accesso', 'Accesso richiesto');
      const docs = (await D.documenti.elenca(nomeApp)).filter((d) => !d.eliminato), out = [];
      for (const d of docs) out.push({ documento: { id: d.id, titolo: d.titolo, creato: d.creato, modificato: d.modificato, ruolo: d.ruolo }, contenuto: await contenuto(d) });
      await KV.set('ultimoBackup:' + nomeApp + ':' + io.id, U.ora());
      return { formato: 'nautargo-backup', versione: 1, app: nomeApp, data: U.ora(), utente: io.email, documenti: out };
    },
    async ultimo(nomeApp) { return io ? KV.get('ultimoBackup:' + nomeApp + ':' + io.id) : null; }
  };

  D.on = (f) => { asc.push(f); return () => { asc = asc.filter((x) => x !== f); }; };
  D.invia = () => { /* in nuvola gli eventi partono dal server */ };
  D.semina = async () => { /* niente dati di esempio sul server */ };

  /* al ritorno sulla scheda la pagina iniziale si aggiorna */
  let ultimaVista = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !token || Date.now() - ultimaVista < 20000) return;
    ultimaVista = Date.now(); if (giu) tasta(); else emetti({ t: 'dati', cosa: 'documenti' });
  });

  N.D = D;
  /* il documento non è più mio (tolto dai collaboratori): sul dispositivo non ne resta la copia */
  D.dimentica = async (docId) => {
    const segno = JSON.stringify(String(docId));
    try { for (const k of await KV.chiavi('nv:')) { if (String(k).indexOf(segno) > 0) await KV.del(k); } } catch (e) { /* */ }
    archivi().filter((x) => x.slice(x.indexOf(':') + 1) === String(docId)).forEach((x) => cancella(x));
  };

  N.Nuvola = { api: API, scheda: SCHEDA, canale, scarto: 0, tieni };
})(window.N = window.N || {});

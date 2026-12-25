/* nucleo - adattatore "nuvola": le stesse funzioni dell'adattatore locale (nucleo/dati.js), ma i dati stanno sul server
   comune di iris e zeno (cartella server/). Si attiva quando N.CONFIG.api è valorizzato; altrimenti resta la modalità prova.
   Va caricato subito dopo nucleo/dati.js. */
(function (N) {
  'use strict';
  const API = String((N.CONFIG || {}).api || '').replace(/\/+$/, ''); if (!API) return;
  const U = N.U, KV = N.KV, P = N.D;
  const SCHEDA = U.uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
  const errore = (codice, msg, extra) => Object.assign(new Error(msg), { codice }, extra || {});
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* */ } }
  };
  const app = () => document.documentElement.dataset.app || '';
  const norma = (e) => String(e || '').trim().toLowerCase();
  let token = ls.get('np:token'), io = null;
  try { io = JSON.parse(ls.get('np:profilo') || 'null'); } catch (e) { io = null; }
  if (!token) io = null;

  /* stato della rete: quando il server non risponde l'app passa a "offline" e riprova da sola */
  let giu = false, sonda = null;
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
  const LETTURE = ['condivisione.links', 'file.url', 'iris.leggiVersione', 'zeno.avanzamento'];
  const scrive = (f) => f.indexOf('accesso.') !== 0 && !COPIA.includes(f) && !LETTURE.includes(f);
  const noRete = (f, causa) => errore('rete', scrive(f) ? 'Non salvato: ' + causa + '. Riprova quando torna la rete.' : causa.charAt(0).toUpperCase() + causa.slice(1) + ': riprova tra poco', { scrittura: scrive(f) });
  async function chiama(f, a) {
    let r;
    try { r = await fetch(API + '/rpc', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, token ? { authorization: 'Bearer ' + token } : {}), body: JSON.stringify({ f, a, app: app(), tab: SCHEDA }) }); }
    catch (e) { rete(false); throw noRete(f, 'connessione assente'); }
    let j = null; try { j = await r.json(); } catch (e) { /* risposta non leggibile */ }
    if (!j || j.errore || !r.ok) {
      if (!j && r.status >= 500) { rete(false); throw noRete(f, 'il server non risponde'); }
      rete(true);
      const x = (j && j.errore) || { codice: 'server', messaggio: (scrive(f) ? 'Non salvato: risposta inattesa dal server. Riprova tra poco.' : 'Risposta inattesa dal server: riprova tra poco') };
      if (x.codice === 'accesso' && token) scaduta();
      throw errore(x.codice, x.messaggio, x.attesa ? { attesa: x.attesa } : null);
    }
    rete(true);
    return j.r;
  }
  /* le letture restano in copia sul dispositivo: se la rete manca si lavora sull'ultima copia */
  const COPIA = ['documenti.elenca', 'documenti.apri', 'profilo.leggi', 'rubrica.elenca', 'condivisione.membri', 'zeno.carica', 'zeno.viste', 'zeno.mie', 'iris.commenti', 'iris.versioni'];
  async function rpc(f, ...a) {
    const k = io && COPIA.includes(f) ? 'nv:' + io.id + ':' + f + ':' + JSON.stringify(a) : null;
    try { const r = await chiama(f, a); if (k) KV.set(k, r).catch(() => { /* */ }); return r; }
    catch (e) { if (e.codice === 'rete' && k) { const v = await KV.get(k).catch(() => undefined); if (v !== undefined) return v; } throw e; }
  }

  /* sessione: il gettone resta su questo dispositivo finché non si esce */
  function ricorda(p, t) { if (t !== undefined) { token = t; ls.set('np:token', t); } io = p || null; ls.set('np:profilo', p ? JSON.stringify(p) : null); }
  async function pulisci() {
    token = null; io = null; ls.set('np:token', null); ls.set('np:profilo', null);
    Object.keys(canali).forEach((k) => ferma(canali[k]));
    try { for (const k of await KV.chiavi('nv')) await KV.del(k); } catch (e) { /* */ }
    try { if (indexedDB.databases) for (const d of await indexedDB.databases()) { if (d.name && d.name.indexOf('iris-lavagna:') === 0) indexedDB.deleteDatabase(d.name); } } catch (e) { /* */ }
  }
  function scaduta() {
    token = null; io = null; ls.set('np:token', null); ls.set('np:profilo', null);
    Object.keys(canali).forEach((k) => ferma(canali[k]));
    KV.chiavi('nv').then((ks) => ks.forEach((k) => KV.del(k).catch(() => { /* */ }))).catch(() => { /* */ });
    if (N.Shell && N.Shell.utente) { N.Shell.utente = null; N.Shell.doc = null; if (N.UI) N.UI.toast('Sessione scaduta: entra di nuovo'); N.Shell.vai(''); N.Shell.disegna(); }
  }

  /* connessioni in tempo reale: una per documento aperto, condivisa tra presenza, eventi e lavagna; si riapre da sola */
  const canali = {};
  const ATTESE = [1000, 2000, 4000, 8000, 15000, 30000];
  function ferma(c) { c.fermo = true; clearTimeout(c.timer); clearInterval(c.batt); delete canali[c.doc]; if (c.ws) { try { c.ws.close(1000); } catch (e) { /* */ } } }
  function riprova(c) { if (c.fermo) return; clearTimeout(c.timer); c.timer = setTimeout(() => collega(c), ATTESE[Math.min(c.tent++, ATTESE.length - 1)]); }
  function collega(c) {
    if (c.fermo || !token) return;
    let ws; try { ws = new WebSocket(API.replace(/^http/, 'ws') + '/ws/' + encodeURIComponent(c.doc), ['np', token, SCHEDA]); } catch (e) { return riprova(c); }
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
      if (m.t === 'dati') emetti(m);
      else if (m.t === 'pres') { if (m.u && N.Shell && N.Shell.persone[m.u.id]) m.u.avatar = N.Shell.persone[m.u.id].avatar; ascPres.slice().forEach((f) => f(m)); }
      else if (m.t === 'via') ascPres.slice().forEach((f) => f({ t: 'pres', doc: c.doc, tab: m.tab, via: true }));
    };
    ws.onclose = (e) => {
      if (c.ws !== ws) return;
      const era = c.aperto; c.aperto = false; c.ws = null; clearInterval(c.batt);
      if (era) dico({ t: 'chiuso' });
      if (c.fermo) return;
      /* accesso revocato: lo dice a chi ascolta e riprova di rado */
      if (e.code === 4403) { c.tent = ATTESE.length; emetti({ t: 'dati', cosa: 'membri', doc: c.doc }); }
      /* sessione finita: il controllo dell'utente riporta alla schermata di accesso */
      if (e.code === 4401) { c.tent = ATTESE.length; D.accesso.utente().catch(() => { /* */ }); }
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

  const D = { modo: 'nuvola', RUOLI: P.RUOLI };
  const via = (ns, nomi) => { D[ns] = D[ns] || {}; nomi.forEach((n) => { D[ns][n] = (...a) => rpc(ns + '.' + n, ...a); }); };
  via('rubrica', ['elenca', 'aggiungi', 'rimuovi']);
  via('documenti', ['elenca', 'apri', 'crea', 'rinomina', 'descrivi', 'tocca', 'elimina', 'ripristina', 'distruggi']);
  via('condivisione', ['membri', 'invita', 'cambiaRuolo', 'rimuovi', 'creaLink', 'links', 'revocaLink', 'usaLink', 'esci']);
  via('zeno', ['carica', 'applica', 'mie', 'avanzamento', 'importa', 'viste', 'salvaVista', 'eliminaVista']);
  via('iris', ['versioni', 'salvaVersione', 'leggiVersione', 'commenti', 'commenta', 'aggiornaCommento']);
  D.zeno.calcola = P.zeno.calcola;

  D.accesso = {
    /* il server lega il codice a chi lo ha chiesto: la "richiesta" resta su questo dispositivo (anche se la pagina si ricarica) e accompagna la verifica */
    async inviaCodice(email) { const r = await rpc('accesso.inviaCodice', email); if (r && r.richiesta) ls.set('np:richiesta', JSON.stringify({ e: norma(email), r: r.richiesta })); return r; },
    async verificaCodice(email, codice) {
      let q = null; try { q = JSON.parse(ls.get('np:richiesta') || 'null'); } catch (e) { q = null; }
      const r = await rpc('accesso.verificaCodice', email, codice, q && q.e === norma(email) ? q.r : ''); ls.set('np:richiesta', null); ricorda(r.profilo, r.token); return r.profilo;
    },
    async verificaLink(t) { const r = await rpc('accesso.verificaLink', t); ricorda(r.profilo, r.token); return r.profilo; },
    async utente() {
      if (!token) return null;
      try { const p = await chiama('accesso.utente', []); if (!p) { scaduta(); return null; } ricorda(p); return p; }
      catch (e) { if (e.codice === 'rete') return io; if (e.codice === 'accesso') return null; throw e; }
    },
    async esci() {
      try { if (token) await chiama('accesso.esci', []); }
      catch (e) { /* si esce comunque da questo dispositivo */ if (e.codice === 'rete' && N.UI) N.UI.toast('Uscito da questo dispositivo. Senza rete la sessione sul server resta valida fino alla scadenza: quando torni online usa "Esci da tutti i dispositivi"', '', null, { durata: 9000 }); }
      await pulisci();
    },
    /* chiude la sessione su ogni dispositivo, compreso questo */
    async esciOvunque() { await chiama('accesso.esciOvunque', []); await pulisci(); },
    async utentiProva() { return []; },
    async entraProva() { throw errore('accesso', 'Si entra con il codice ricevuto via email'); }
  };

  D.profilo = {
    async salva(dati) { const p = await rpc('profilo.salva', dati); ricorda(p); return p; },
    /* elimina il conto con tutti i propri documenti: chiede di riscrivere l'email, non si annulla */
    async elimina(conferma) { await rpc('profilo.elimina', conferma); await pulisci(); },
    async leggi(ids) { if (!token) return {}; try { return await rpc('profilo.leggi', ids); } catch (e) { if (e.codice === 'rete' || e.codice === 'accesso') return {}; throw e; } }
  };

  /* file: una volta scaricato resta in copia sul dispositivo (un file non cambia mai, a parità di identificativo) */
  const inVolo = {}, kf = (id) => 'nvf:' + (io ? io.id : '') + ':' + id; /* la copia di un file vale solo per chi lo ha scaricato */
  D.file = {
    LIMITE: 5 * 1024 * 1024,
    async carica(docId, dataUrl, nome, tipo) {
      if (U.pesoDataUrl(dataUrl) > D.file.LIMITE) throw errore('peso', 'Il file supera 5 MB');
      const f = await rpc('file.carica', docId, dataUrl, nome, tipo); KV.set(kf(f.id), dataUrl).catch(() => { /* */ }); return f;
    },
    url(id) {
      if (!inVolo[id]) inVolo[id] = (async () => {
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
  N.Nuvola = { api: API, scheda: SCHEDA, canale, scarto: 0 };
})(window.N = window.N || {});

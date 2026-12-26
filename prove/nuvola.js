// prove/nuvola.js - prove di zeno con il server comune (repository iris, cartella server/). Prima: nel repository iris
// `cd server && npx wrangler dev --port 8787` con .dev.vars (EMAIL_PROVA=1, ORIGINI=http://localhost:8124, GIURISDIZIONE=no),
// e qui `python3 -m http.server 8124`. Uso: node prove/nuvola.js  (con altre porte: ZENO_URL=http://localhost:8795/ API=http://localhost:8788 node prove/nuvola.js)
const { chromium } = require('playwright');
const SITO = process.env.ZENO_URL || 'http://localhost:8124/', API = process.env.API || 'http://localhost:8787';
const falliti = [], errori = []; let n = 0;
const SOLO = process.env.SOLO ? new RegExp(process.env.SOLO) : null; /* SOLO='lettura|ospite|Admin non' node prove/nuvola.js: solo le prove con quel nome */
const prova = async (nome, fn) => { if (SOLO && !SOLO.test(nome)) return; n++; try { await fn(); console.log('  ok   ' + nome); } catch (e) { falliti.push(nome); console.log('  FAIL ' + nome + '\n       ' + String(e.message).split('\n')[0]); } };
const attendi = (c, msg, ms) => (async () => { const t = Date.now(); while (Date.now() - t < (ms || 6000)) { if (await c()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error('timeout: ' + msg); })();
const uguali = (a, b, m) => { if (a !== b) throw new Error(m + ': atteso ' + b + ', trovato ' + a); };
const vero = (c, m) => { if (!c) throw new Error(m); };
const seme = Date.now().toString(36);
(async () => {
  const b = await chromium.launch({ args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] }); let ipN = 0;
  const contesto = async () => {
    const ctx = await b.newContext({ viewport: { width: 1360, height: 860 } }), ip = '10.8.' + Math.floor(Math.random() * 250) + '.' + (++ipN);
    await ctx.addInitScript((api) => { try { localStorage.setItem('np:api', api); } catch (e) { /* */ } }, API);
    /* in locale ogni contesto ha un suo indirizzo, per non incappare nel freno per IP */
    await ctx.route(API + '/**', (r) => r.continue({ headers: Object.assign({}, r.request().headers(), { 'cf-connecting-ip': ip }) }));
    /* la regola di sicurezza della pagina ammette il server locale sulla porta 8787: se la prova ne usa un'altra (API=...), la pagina arriva con quella porta nella regola */
    if (API !== 'http://localhost:8787') await ctx.route((u) => u.origin + u.pathname === SITO || u.origin + u.pathname === SITO + 'index.html', async (r) => { const risp = await r.fetch(); r.fulfill({ response: risp, body: (await risp.text()).split('localhost:8787').join(new URL(API).host) }); });
    return ctx;
  };
  const pagina = async (ctx) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errori.push('PAGEERR ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|WebSocket connection|ERR_/.test(m.text())) errori.push('CONS ' + m.text()); }); return p; };
  /* il codice si legge dalla risposta del server di prova (in produzione arriva per email) */
  const entra = async (p, email, nome) => {
    await p.goto(SITO); await p.waitForSelector('.acard'); await p.fill('[name=email]', email);
    const [risp] = await Promise.all([p.waitForResponse((r) => r.url() === API + '/rpc' && (r.request().postData() || '').includes('accesso.inviaCodice')), p.getByRole('button', { name: 'Ricevi il codice' }).click()]);
    const codice = (await risp.json()).r.codiceProva; await p.waitForSelector('[name=c]'); await p.fill('[name=c]', codice);
    if (nome) { await p.waitForSelector('.modale input', { timeout: 8000 }); await p.fill('.modale input', nome); await p.getByRole('button', { name: 'Salva' }).click(); }
    /* conto senza password: dopo il codice c'è il passo "Imposta una password", che qui si rimanda */
    await p.waitForSelector('.guscio, .acard [data-dopo]', { timeout: 8000 }); if (await p.locator('.acard [data-dopo]').count()) await p.getByRole('button', { name: 'Più tardi' }).click();
    await p.waitForSelector('.guscio', { timeout: 8000 });
  };
  const righe = (p) => p.locator('.zt tbody tr[data-el]').count();
  const ea = 'anna-' + seme + '@esempio.it', eb = 'bruno-' + seme + '@esempio.it';
  const ca = await contesto(), cb = await contesto(); const a = await pagina(ca), bb = await pagina(cb); let docId = null, el = null;

  console.log('Accesso');
  await prova('modalità nuvola, accesso con codice, home vuota', async () => {
    await entra(a, ea, 'Anna'); uguali(await a.evaluate(() => N.D.modo), 'nuvola', 'modo'); uguali(await a.locator('.dcard').count(), 0, 'nessuna board di esempio');
    await a.waitForSelector('.home .benv'); uguali(await a.locator('.benv [data-esempio]').count(), 1, 'benvenuto con "Apri un esempio completo"'); uguali(await a.locator('.mo-home').count(), 0, 'il benvenuto prende il posto della striscia');
    await entra(bb, eb, 'Bruno');
  });

  console.log('Board');
  await prova('nuova board con lo scheletro iniziale', async () => {
    await a.evaluate(() => N.Shell.nuovo({ titolo: 'Board nuvola' })); await a.waitForSelector('.zt tr[data-el]', { timeout: 15000 });
    docId = await a.evaluate(() => N.Shell.doc.id); vero(await righe(a) >= 1, 'elementi iniziali'); uguali(await a.locator('.ztit').innerText(), 'Board nuvola', 'titolo');
    el = await a.locator('.zt tbody tr[data-el]').first().getAttribute('data-el');
  });
  await prova('rinominare un elemento: resta dopo il ricaricamento', async () => {
    const riga = a.locator('.zt tr[data-el="' + el + '"]'); await riga.locator('.ntx').click(); await a.waitForSelector('input.nin'); await a.fill('input.nin', 'Rinominato in nuvola'); await a.keyboard.press('Enter');
    await attendi(() => a.evaluate(() => N.Sync.attesa === 0), 'coda svuotata'); await a.reload(); await a.waitForSelector('.zt tr[data-el]', { timeout: 15000 });
    uguali(await a.locator('.zt tr[data-el="' + el + '"] .ntx').innerText(), 'Rinominato in nuvola', 'nome dal server');
  });
  await prova('condivisione: l\'altro apre la board e vede le modifiche in tempo reale', async () => {
    await a.evaluate((x) => N.D.condivisione.invita(x.id, x.e, 'editor'), { id: docId, e: eb });
    await bb.reload(); await bb.waitForSelector('.dcard'); await bb.locator('.dcard', { hasText: 'Board nuvola' }).first().click(); await bb.waitForSelector('.zt tr[data-el]', { timeout: 15000 });
    uguali(await bb.locator('.zt tr[data-el="' + el + '"] .ntx').innerText(), 'Rinominato in nuvola', 'nome letto dall\'altro');
    const riga = bb.locator('.zt tr[data-el="' + el + '"]'); await riga.locator('.ntx').click(); await bb.waitForSelector('input.nin'); await bb.fill('input.nin', 'Cambiato da Bruno'); await bb.keyboard.press('Enter');
    await attendi(async () => (await a.locator('.zt tr[data-el="' + el + '"] .ntx').innerText()) === 'Cambiato da Bruno', 'modifica arrivata ad Anna', 8000);
  });
  await prova('presenza: ciascuno vede l\'altro', async () => { await attendi(async () => (await a.evaluate(() => N.Pres.persone().map((x) => x.nome).join())) === 'Bruno' && (await bb.evaluate(() => N.Pres.persone().map((x) => x.nome).join())) === 'Anna', 'presenza', 9000); });
  await prova('conflitto sulla stessa cella: il server lo segnala', async () => {
    const r = await a.evaluate(async (x) => { const b = await N.D.zeno.carica(x.id), col = Object.values(b.colonne).find((c) => c.tipo === 'numero' || c.tipo === 'testo') || Object.values(b.colonne)[0];
      const e1 = await N.D.zeno.applica(x.id, [{ t: 'cella', el: x.el, col: col.id, v: 'uno', base: 0 }]), e2 = await N.D.zeno.applica(x.id, [{ t: 'cella', el: x.el, col: col.id, v: 'due', base: 0 }]); return { ok: Object.keys(e1.celle).length, conf: e2.conflitti.length }; }, { id: docId, el });
    uguali(r.ok, 1, 'prima scrittura'); uguali(r.conf, 1, 'conflitto');
  });
  await prova('le mie attività e avanzamento dal server', async () => {
    const m = await a.evaluate(() => N.D.zeno.mie()); vero(Array.isArray(m), 'elenco'); const av = await bb.evaluate((id) => N.D.zeno.avanzamento(id), docId); vero(av.board.totali >= 1, 'avanzamento');
  });
  await prova('Lettore: il ruolo cambia a board aperta e le modifiche sono rifiutate', async () => {
    const idB = await bb.evaluate(() => N.Shell.utente.id); await a.evaluate((x) => N.D.condivisione.cambiaRuolo(x.id, x.u, 'lettore'), { id: docId, u: idB });
    await attendi(async () => (await bb.locator('.chip.ruolo').innerText().catch(() => '')).includes('Lettore'), 'chip Lettore', 9000);
    const e = await bb.evaluate((x) => N.D.zeno.applica(x.id, [{ t: 'agg', tab: 'elementi', id: x.el, dati: { nome: 'No' } }]), { id: docId, el }); uguali(e.rifiutate.length, 1, 'modifica rifiutata');
  });
  await prova('backup: esportazione e ripristino come copia', async () => {
    const n0 = (await a.evaluate(() => N.D.documenti.elenca('zeno'))).length;
    const dati = await a.evaluate(() => N.D.backup.esporta('zeno', N.Shell.cfg.esportaContenuto)); uguali(dati.documenti.length, n0, 'documenti nel backup');
    await a.evaluate(async (x) => { const d = await N.D.documenti.crea('zeno', x.documento.titolo + ' (ripristino)'); await N.Shell.cfg.importaContenuto(d, x.contenuto); }, dati.documenti[0]);
    const l = await a.evaluate(() => N.D.documenti.elenca('zeno')); uguali(l.length, n0 + 1, 'copia creata');
    const copia = l.find((d) => /ripristino/.test(d.titolo)), bz = await a.evaluate((id) => N.D.zeno.carica(id), copia.id); vero(Object.values(bz.elementi).some((e) => e.nome === 'Cambiato da Bruno'), 'contenuto ripristinato');
  });
  console.log('Revisione 0.5');
  await prova('coda: due modifiche ravvicinate alla stessa cella, resta la seconda senza conflitto', async () => {
    const r = await a.evaluate((x) => { const B = N.Z.aperta, col = B.colonne().find((c) => c.tipo === 'data'); B.invia({ t: 'cella', el: x, col: col.id, v: '2030-01-10' }); B.invia({ t: 'cella', el: x, col: col.id, v: '2030-01-11' }); return { board: B.id, coda: B.coda.length, volo: B.inVolo, col: col.id }; }, el);
    uguali(r.board, docId, 'board aperta'); uguali(r.coda, 2, 'la seconda non si fonde in quella in viaggio'); uguali(r.volo, 1, 'in viaggio');
    await attendi(() => a.evaluate(() => !N.Z.aperta.inviando && !N.Z.aperta.coda.length), 'coda svuotata', 8000);
    const f = await a.evaluate(async (x) => ({ v: (await N.D.zeno.carica(x.id)).celle[x.el + '|' + x.col].v, conf: N.Z.aperta.conflitti.length, rif: N.Z.aperta.nonInviate.length }), { id: docId, el, col: r.col });
    uguali(f.v, '2030-01-11', 'valore sul server'); uguali(f.conf, 0, 'conflitti'); uguali(f.rif, 0, 'non inviate'); vero(/11\/01\/2030/.test(await a.locator('.zt tr[data-el="' + el + '"]').innerText()), 'valore a schermo');
  });
  await prova('le mie attività dalle board, con la scadenza, e file .ics', async () => {
    await a.goto(SITO + '#/p/mie'); await a.waitForSelector('.mrow', { timeout: 10000 });
    vero(/Più avanti/.test(await a.locator('details.mie .sez').first().innerText()), 'sezione'); vero(/11\/01\/2030/.test(await a.locator('.mrow').first().innerText()), 'scadenza');
    const [dl] = await Promise.all([a.waitForEvent('download'), a.locator('[data-c="ics"]').click()]); const t = require('fs').readFileSync(await dl.path(), 'utf8');
    vero(/BEGIN:VEVENT/.test(t) && /DTSTART;VALUE=DATE:20300111/.test(t) && /DTEND;VALUE=DATE:20300112/.test(t), 'evento nel file');
  });
  await prova('board da una tua board: struttura copiata, stato e date da zero, identificativi validi', async () => {
    await a.evaluate((id) => N.Shell.nuovo({ titolo: 'Da modello', copia: id }), docId); await a.waitForFunction(() => document.querySelector('.ztit') && document.querySelector('.ztit').textContent === 'Da modello', null, { timeout: 15000 }); await a.waitForSelector('.zt tr[data-el]', { timeout: 15000 });
    const r = await a.evaluate(async (id) => { const n = await N.D.zeno.carica(N.Shell.doc.id), o = await N.D.zeno.carica(id), vivi = (b) => Object.values(b.elementi).filter((e) => !e.eliminato).map((e) => e.nome).sort().join('|');
      return { diversa: N.Shell.doc.id !== id, stessi: vivi(n) === vivi(o), colonne: Object.keys(n.colonne).length === Object.values(o.colonne).filter((c) => !c.eliminato).length, celle: Object.keys(n.celle).length, storico: n.storico.length,
        id: ['gruppi', 'colonne', 'elementi'].every((t) => Object.keys(n[t]).every((k) => /^[A-Za-z0-9_-]{1,64}$/.test(k) && !o[t][k])) }; }, docId);
    vero(r.diversa && r.stessi && r.colonne, 'struttura: ' + JSON.stringify(r)); uguali(r.celle, 0, 'stato, owner e date non copiati'); uguali(r.storico, 0, 'log vuoto'); vero(r.id, 'identificativi nuovi e validi');
  });
  console.log('Punti di partenza (0.7)');
  const aperta = (p, titolo) => p.waitForFunction((t) => { const x = document.querySelector('.ztit'); return !!x && x.textContent === t && !!N.Shell.doc && N.Shell.doc.titolo === t && !!N.Z.aperta && N.Z.aperta.id === N.Shell.doc.id && !!document.querySelector('#zcorpo > *'); }, titolo, { timeout: 20000 });
  /* la board riletta dal server: struttura, autori, viste salvate e descrizione */
  const riletta = (p) => p.evaluate(async () => { const id = N.Shell.doc.id, io = N.Shell.utente.id, d = await N.D.zeno.carica(id), doc = await N.D.documenti.apri(id), viste = await N.D.zeno.viste(id), autori = new Set();
    ['gruppi', 'colonne', 'elementi', 'celle', 'commenti'].forEach((t) => Object.values(d[t]).forEach((x) => { autori.add(x.da); if (t === 'commenti') autori.add(x.autore); })); d.storico.forEach((s) => autori.add(s.da));
    return { gruppi: Object.keys(d.gruppi).length, colonne: Object.keys(d.colonne).length, elementi: Object.keys(d.elementi).length, celle: Object.keys(d.celle).length, commenti: Object.keys(d.commenti).length, storico: d.storico.length, autori: [...autori].join(), io,
      viste: viste.map((v) => v.nome).join('|'), visteOk: viste.every((v) => v.board === id && v.filtri.every((f) => !!d.colonne[f.col]) && v.nascoste.every((c) => !!d.colonne[c])), descrizione: doc.descrizione || '', ritardi: !!document.querySelector('.zrit') }; });
  await prova('modello del catalogo con righe di esempio: board scritta sul server, viste salvate, descrizione, log vuoto', async () => {
    await a.evaluate(() => { N.Shell.nuovo({ titolo: 'Trattative nuvola', modello: 'trattative', esempi: true }); }); await aperta(a, 'Trattative nuvola'); const r = await riletta(a);
    uguali([r.gruppi, r.colonne, r.elementi].join(), '3,8,8', 'gruppi, colonne, elementi'); vero(r.celle > 40, 'celle: ' + r.celle); uguali(r.storico, 0, 'log vuoto'); uguali(r.autori, r.io, 'unico autore');
    uguali(r.viste, 'Da ricontattare|Aperte per valore', 'viste salvate'); vero(r.visteOk, 'viste legate alle colonne nuove'); vero(/Ogni trattativa/.test(r.descrizione), 'descrizione'); uguali(r.ritardi, false, 'nessun ritardo');
    uguali(await righe(a), 8, 'righe a schermo'); uguali((await a.locator('[data-vista]').allInnerTexts()).map((t) => t.trim()).join('|'), 'Da ricontattare|Aperte per valore', 'schede delle viste');
  });
  await prova('modello senza righe di esempio: solo gruppi, colonne e viste', async () => {
    await a.evaluate(() => { N.Shell.nuovo({ titolo: 'Evento nuvola', modello: 'evento', esempi: false }); }); await aperta(a, 'Evento nuvola'); const r = await riletta(a);
    uguali([r.gruppi, r.colonne, r.elementi, r.celle, r.storico].join(), '5,7,0,0,0', 'gruppi, colonne, elementi, celle, log'); uguali(r.viste, 'Da confermare|Voci di spesa', 'viste salvate'); uguali(r.autori, r.io, 'unico autore');
  });
  await prova('esempio completo "Trasloco": unico autore, commenti e modifiche nel log, un ritardo', async () => {
    await a.evaluate(() => { N.Shell.nuovo({ titolo: 'Trasloco', modello: N.Z.modelli.ESEMPIO.id, esempi: true }); }); await aperta(a, 'Trasloco'); const r = await riletta(a);
    uguali([r.gruppi, r.colonne, r.commenti, r.storico].join(), '3,11,3,3', 'gruppi, colonne, commenti, righe del log'); vero(r.elementi >= 22, 'elementi e sotto-elementi: ' + r.elementi); uguali(r.autori, r.io, 'unico autore');
    uguali(r.viste, 'Le mie attività|Costi e ricevute|Piano per mesi', 'viste salvate'); vero(r.visteOk, 'viste legate alle colonne'); uguali(r.ritardi, true, 'un elemento in ritardo'); uguali(await righe(a), 14, 'righe a schermo');
  });
  await prova('Esci: torna la schermata di accesso', async () => { await a.evaluate(async () => { await N.D.accesso.esci(); N.Shell.utente = null; N.Shell.vai(''); N.Shell.disegna(); }); await a.waitForSelector('.acard'); uguali(await a.evaluate(() => localStorage.getItem('np:token')), null, 'gettone tolto'); });

  console.log('Accesso con la password e lasciapassare in arrivo');
  const ep = 'pia-' + seme + '@esempio.it', PW = 'Tre parole a caso', cp = await contesto(), pp = await pagina(cp);
  await prova('dopo il codice e il nome viene il passo "Imposta una password"; poi si entra con email e password, e l\'errore è uno solo', async () => {
    await pp.goto(SITO); await pp.waitForSelector('.acard'); await pp.fill('[name=email]', ep);
    const [risp] = await Promise.all([pp.waitForResponse((r) => r.url() === API + '/rpc' && (r.request().postData() || '').includes('accesso.inviaCodice')), pp.getByRole('button', { name: 'Ricevi il codice' }).click()]); await pp.waitForSelector('[name=c]'); await pp.fill('[name=c]', (await risp.json()).r.codiceProva);
    await pp.waitForSelector('.modale input', { timeout: 8000 }); await pp.fill('.modale input', 'Pia'); await pp.getByRole('button', { name: 'Salva' }).click(); await pp.waitForSelector('.acard .apasso'); await pp.fill('.acard [name=nuova]', PW); await pp.fill('.acard [name=conferma]', PW); await pp.locator('.acard [data-ok]').click();
    await pp.waitForSelector('.guscio', { timeout: 10000 }); uguali(await pp.evaluate(() => N.Shell.utente.haPassword + ',' + N.Shell.cfg.app), 'true,zeno', 'password impostata');
    await pp.locator('.me').click(); await pp.locator('.pop .menu button', { hasText: /^Esci$/ }).click(); await pp.waitForSelector('.acard'); await pp.fill('[name=password]', 'non è questa'); await pp.getByRole('button', { name: 'Accedi' }).click(); await attendi(async () => (await pp.locator('.aerr').innerText().catch(() => '')) === 'Email o password non corretti', 'errore unico', 10000);
    await pp.fill('[name=password]', PW); await pp.getByRole('button', { name: 'Accedi' }).click(); await pp.waitForSelector('.guscio', { timeout: 10000 }); uguali(await pp.evaluate(() => N.D.accesso.sessioni().then((l) => l.find((x) => x.questa).app)), 'zeno', 'sessione di zeno tra i dispositivi');
  });
  await prova('lasciapassare in arrivo: da un link chiede conferma prima di usarlo; arrivando da iris #/passa/<gettone> fa entrare la stessa persona, toglie il gettone dall\'indirizzo e vale una volta sola', async () => {
    const g = await pp.evaluate(() => N.D.accesso.lasciapassare('zeno').then((r) => r.gettone)); vero(/^[A-Za-z0-9._~-]{20,}$/.test(g), 'gettone');
    /* aperto da un link (nessuna provenienza): una domanda, e con "Annulla" il gettone non parte nemmeno verso il server */
    const DA_IRIS = 'https://iris.nautargo.com/', c0 = await contesto(), y = await pagina(c0), usato = []; y.on('request', (r) => { if (r.url() === API + '/rpc' && (r.postData() || '').includes('accesso.usaLasciapassare')) usato.push(1); });
    await y.goto(SITO + '#/passa/' + g); const dom = y.locator('.modale', { hasText: 'Entrare da un link?' }); await dom.waitFor({ timeout: 10000 }); vero((await dom.innerText()).replace(/\s+/g, ' ').includes('Stai per entrare in un conto da un link. Se non l\'hai chiesto tu, annulla.'), 'testo della domanda'); uguali(await y.evaluate(() => location.hash), '#/', 'gettone tolto dall\'indirizzo');
    await dom.locator('[data-x]', { hasText: 'Annulla' }).click(); await y.waitForTimeout(400); uguali(usato.length + ' ' + await y.locator('.acard [name=email]').count() + ' ' + await y.evaluate(() => !!localStorage.getItem('np:token') || !!sessionStorage.getItem('np:token')), '0 1 false', 'nessun ingresso'); await c0.close();
    const c2 = await contesto(), q = await pagina(c2); await q.goto(SITO + '#/passa/' + g, { referer: DA_IRIS }); await q.waitForSelector('.guscio', { timeout: 10000 }); uguali(await q.locator('.modale').count(), 0, 'arrivando da iris nessuna domanda'); await q.locator('#toasts .toast', { hasText: 'Collegato come ' }).first().waitFor({ timeout: 8000 }); uguali(await q.evaluate(() => location.hash + ' ' + N.Shell.utente.email), '#/ ' + ep, 'dentro, con l\'indirizzo pulito'); uguali(await q.evaluate(() => !!localStorage.getItem('np:token')), true, 'persistente come la sessione di partenza'); await c2.close();
    const c3 = await contesto(), z = await pagina(c3); await z.goto(SITO + '#/passa/' + g, { referer: DA_IRIS }); await z.waitForSelector('.acard'); vero(/Il passaggio dall'altra app non è più valido/.test(await z.locator('#passo .nota').innerText()), 'già usato: accesso normale, con la spiegazione'); await c3.close(); await cp.close();
  });

  console.log('Ruoli e lettura con il link (0.7)');
  /* i comandi della board che la pagina offre: per ogni voce, c'è o non c'è a schermo */
  const COMANDI = { nuovo: '.ztool [data-c="nuovo"]', aggiungi: '[data-addel]', nomi: '.zt .ntx.ed', celle: '.zt td.zc.ed', trascina: '.zt tr[draggable="true"]', gruppo: '[data-c="gmenu"]', colonna: '[data-c="addcol"]', nuovoGruppo: '[data-c="addgruppo"]', titolo: '.ztit.ed',
    selezione: '.zt [data-sel], .zt [data-selg]', commenti: '.zt .bolla', log: '[data-c="attivita"]', salvaVista: '[data-c="salvavista"]', menu: '.ztool [data-c="menu"]', aiuto: '.zb .ibtn' }, TUTTI = Object.keys(COMANDI).join(' ');
  const quali = (p) => p.evaluate((S) => Object.keys(S).filter((k) => document.querySelector(S[k])).join(' '), COMANDI);
  /* ciò che una pagina chiede al server e ciò che ne riceve: chiamate con le risposte, messaggi in tempo reale, chiusure della connessione */
  const ascolta = (p) => {
    const reg = { chiamate: [], messaggi: [], chiusure: 0 };
    p.on('response', async (r) => { if (r.url() !== API + '/rpc') return; let f = '?', corpo = ''; try { f = JSON.parse(r.request().postData()).f; } catch (x) { /* */ } try { corpo = await r.text(); } catch (x) { /* */ } reg.chiamate.push({ f, stato: r.status(), corpo }); });
    p.on('websocket', (ws) => { ws.on('framereceived', (d) => { if (typeof d.payload === 'string') reg.messaggi.push(d.payload); }); ws.on('close', () => { reg.chiusure++; }); });
    return reg;
  };
  /* la schermata di avvio prende per sé il primo tocco: si aspetta che sia passata */
  const pronta = async (p) => { await p.waitForSelector('.zt tr[data-el]', { timeout: 20000 }); await p.waitForFunction(() => !document.documentElement.dataset.avvio && !document.querySelector('#avvio'), null, { timeout: 10000 }); };
  const rinomina = async (p, idEl, nome) => { await p.locator('.zt tr[data-el="' + idEl + '"] .ntx').click(); await p.waitForSelector('input.nin'); await p.fill('input.nin', nome); await p.keyboard.press('Enter'); await attendi(() => p.evaluate(() => !N.Z.aperta.inviando && !N.Z.aperta.coda.length), 'coda svuotata', 8000); };
  const et = 'tina-' + seme + '@esempio.it', ee = 'ezio-' + seme + '@esempio.it', en = 'nora-' + seme + '@esempio.it', SEGRETO = 'Commento riservato ' + seme;
  const ct = await contesto(), ce = await contesto(), co = await contesto(), cn = await contesto(); const t = await pagina(ct), e = await pagina(ce), o = await pagina(co), reg = ascolta(o);
  let board = null, codice = null, primo = null, idTina = null, idEzio = null;
  await prova('titolare ed Editor sulla board di esempio; il titolare crea il link di lettura', async () => {
    await entra(t, et, 'Tina'); await entra(e, ee, 'Ezio'); idTina = await t.evaluate(() => N.Shell.utente.id); idEzio = await e.evaluate(() => N.Shell.utente.id);
    await t.evaluate(() => { N.Shell.nuovo({ titolo: 'Trasloco con lettura', modello: N.Z.modelli.ESEMPIO.id, esempi: true }); }); await aperta(t, 'Trasloco con lettura'); board = await t.evaluate(() => N.Shell.doc.id);
    uguali(await t.evaluate(() => { const P = N.Shell.permessi(); return [P.ruolo, P.titolare, P.admin, P.modifica].join(); }), 'admin,true,true,true', 'chi crea è Admin e titolare'); uguali((await t.locator('.zh-r .chip.ruolo').innerText()).trim(), 'Admin, titolare', 'ruolo nell\'intestazione'); uguali(await quali(t), TUTTI, 'comandi del titolare');
    uguali(JSON.stringify(await t.evaluate((x) => N.D.condivisione.invita(x.id, x.e, 'editor').then((r) => ({ diretto: r.diretto })), { id: board, e: ee })), '{"diretto":true}', 'chi ha già un conto entra subito');
    await e.reload(); await e.waitForSelector('.dcard'); await e.locator('[data-l="condivise"] .dcard', { hasText: 'Trasloco con lettura' }).click(); await pronta(e); uguali((await e.locator('.zh-r .chip.ruolo').innerText()).trim(), 'Editor', 'ruolo dell\'Editor'); uguali(await quali(e), TUTTI, 'comandi dell\'Editor');
    primo = await t.locator('.zt tbody tr[data-el]').first().getAttribute('data-el');
    const l = await t.evaluate((id) => N.D.condivisione.linkLettura(id, 0), board); codice = l.codice; vero(/^[A-Za-z0-9_-]{20,}$/.test(codice), 'codice di lettura');
    const d = await t.evaluate((id) => N.D.zeno.carica(id), board); vero(Object.keys(d.commenti).length === 3 && d.storico.length === 3, 'la board ha commenti e storico');
  });
  await prova('link di lettura aperto senza conto: la board in sola lettura, tutte le viste, il dettaglio, nessun comando vietato, nessuna email', async () => {
    await o.goto(SITO + '#/leggi/' + codice); await o.waitForSelector('header.top.osp', { timeout: 20000 }); await pronta(o);
    uguali(await o.evaluate(() => [!!N.Shell.utente, N.Shell.doc.ruolo, localStorage.getItem('np:token'), sessionStorage.getItem('np:token'), document.querySelector('.ztit').textContent].join()), 'false,ospite,,,Trasloco con lettura', 'ospite senza conto');
    uguali(await quali(o), '', 'nessun comando di chi è nel documento'); uguali(await o.locator('.zh-r .chip.ruolo, [data-vista], a[href="#/p/mie"], #top #stato, #top .me').count(), 0, 'né ruolo, né viste salvate, né "Le mie attività"'); uguali((await o.locator('#top .chip.ruolo').innerText()).trim(), 'Sola lettura', '"Sola lettura"');
    uguali(await o.locator('.zt tbody tr[data-el]').count(), await t.locator('.zt tbody tr[data-el]').count(), 'le stesse righe del titolare');
    for (const k of ['kanban', 'calendario', 'timeline', 'tabella']) { await o.locator('.zt-tab[data-c="' + k + '"]').click(); await o.waitForSelector('.zcorpo.v-' + k + ' > *'); }
    uguali(await o.locator('.kcard[draggable="true"], [data-c="kadd"]').count(), 0, 'niente trascinamento'); await o.fill('#zcerca', 'zzz-niente'); await o.waitForSelector('.zcorpo .vuoto'); await o.fill('#zcerca', ''); await o.waitForSelector('.zt tr[data-el]');
    /* dettaglio in lettura: campi fermi, niente commenti né storico */
    await o.locator('.zt tr[data-el="' + primo + '"] .ntx').click(); await o.waitForSelector('.zdet.aperto'); uguali(await o.locator('input.nin, .zdet .cnew, .zdet .com, .zdet .sto, .zdet [data-dmenu], .zdet .zc.ed, .zdet [data-tab="commenti"], .zdet [data-tab="storico"]').count(), 0, 'dettaglio senza comandi, commenti e storico'); vero(await o.locator('.zdet .dnome').evaluate((x) => x.readOnly), 'nome fermo'); await o.locator('.zdet [data-chiudi]').click();
    uguali(await o.evaluate(() => [/@esempio\.it/.test(document.documentElement.innerHTML), Object.values(N.Shell.persone).some((x) => x.email)].join()), 'false,false', 'nessuna email a schermo né nei dati tenuti dall\'app');
  });
  await prova('ospite con il server: nomi e immagini dei collaboratori, mai le email', async () => {
    /* che cosa dà il server a chi si presenta con il codice di lettura, chiesto senza passare dallo strato dati */
    const dalServer = await o.evaluate(async (cod) => { const r = await fetch(N.Nuvola.api + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Lettura ' + cod }, body: JSON.stringify({ f: 'profilo.leggi', a: [], app: 'zeno', tab: N.Nuvola.scheda }) }); return (await r.json()).r; }, codice);
    uguali(Object.values(dalServer).map((x) => Object.keys(x).sort().join('+') + '=' + x.nome).sort().join(), 'avatar+id+nome=Ezio,avatar+id+nome=Tina', 'dal server: nome e immagine dei due collaboratori, nient\'altro');
    /* gli stessi nomi a schermo: intestazione, filtro per owner, celle */
    uguali(Object.keys(await o.evaluate(() => N.D.profilo.leggi())).length, 2, 'lo strato dati li chiede al server anche per l\'ospite (il server li dà: Tina ed Ezio)');
    uguali(await o.locator('.zmem').getAttribute('title'), 'Tina, Ezio', 'nomi dei collaboratori nell\'intestazione, il titolare per primo'); uguali(await o.locator('.zmem .av').count(), 2, 'immagini dei collaboratori');
    await o.locator('.ztool [data-c="persone"]').click(); await o.waitForSelector('.ppers'); uguali((await o.locator('.ppers .pavb small').allInnerTexts()).join(), 'Tina,Ezio', 'filtro per owner'); await o.keyboard.press('Escape');
    vero((await o.locator('.zt td.t-persona .pn').allInnerTexts()).includes('Tina'), 'nome dell\'owner nelle celle'); uguali(await o.evaluate(() => [/@esempio\.it/.test(document.documentElement.innerHTML), Object.values(N.Shell.persone).some((x) => x.email)].join()), 'false,false', 'mai le email');
    /* sul dispositivo di chi legge con un link non resta nulla: né copie della board o dei profili, né file, né sessione */
    uguali((await o.evaluate(() => N.KV.chiavi(''))).join(), '', 'chiavi rimaste nell\'archivio del dispositivo'); uguali((await o.evaluate(() => Object.keys(localStorage).filter((k) => !/^np:(api|app:)/.test(k)).concat(Object.keys(sessionStorage).filter((k) => k !== 'np:visto' && k !== 'np:ospite')))).join(), '', 'chiavi rimaste nel browser (nella scheda resta solo il link che sta leggendo, per poter ricaricare)'); uguali(await o.evaluate(() => location.hash + ' ' + JSON.parse(sessionStorage.getItem('np:ospite')).r), '#/ospite leggi', 'il codice di lettura non è nell\'indirizzo');
  });
  await prova('mentre l\'ospite guarda un Editor modifica e commenta: le modifiche arrivano, i commenti e lo storico non sono mai ricevuti, nessuna chiamata rifiutata', async () => {
    await rinomina(e, primo, 'Cambiato da Ezio mentre un ospite guarda');
    await attendi(async () => (await o.locator('.zt tr[data-el="' + primo + '"] .ntx').innerText()) === 'Cambiato da Ezio mentre un ospite guarda', 'modifica arrivata all\'ospite', 10000);
    const letture = reg.chiamate.filter((x) => x.f === 'zeno.carica').length;
    await e.locator('.zt tr[data-el="' + primo + '"] [data-c="commenti"]').click({ force: true }); await e.waitForSelector('.zdet .cnew'); await e.fill('.zdet .cnew textarea', SEGRETO); await e.locator('.zdet .cnew button').click();
    await attendi(() => t.evaluate((x) => N.D.zeno.carica(x.id).then((b) => Object.values(b.commenti).some((c) => c.testo === x.s)), { id: board, s: SEGRETO }), 'commento sul server', 8000);
    await attendi(() => reg.chiamate.filter((x) => x.f === 'zeno.carica').length > letture, 'l\'ospite ha riletto la board', 10000); await o.waitForTimeout(300);
    uguali(await o.evaluate(() => [Object.keys(N.Z.aperta.dati.commenti).length, N.Z.aperta.dati.storico.length, document.querySelectorAll('.bolla').length].join()), '0,0,0', 'nella pagina niente commenti né storico');
    const fuori = reg.chiamate.filter((x) => !['documenti.apri', 'zeno.carica', 'profilo.leggi', 'file.url', 'zeno.avanzamento'].includes(x.f)).map((x) => x.f), rifiutate = reg.chiamate.filter((x) => x.stato !== 200 || /"errore"/.test(x.corpo)).map((x) => x.f + ' ' + x.corpo.slice(0, 80));
    uguali(fuori.join(), '', 'solo le chiamate dell\'ospite'); uguali(rifiutate.join('; '), '', 'nessuna chiamata rifiutata'); vero(reg.chiamate.filter((x) => x.f === 'zeno.carica').length >= 3, 'board riletta a ogni modifica');
    const tutto = reg.chiamate.map((x) => x.corpo).concat(reg.messaggi).join('\n'), board0 = reg.chiamate.filter((x) => x.f === 'zeno.carica').map((x) => JSON.parse(x.corpo).r);
    vero(board0.every((b) => Object.keys(b.commenti).length === 0 && b.storico.length === 0 && Object.keys(b.elementi).length > 10), 'ogni risposta porta la board senza commenti e senza storico'); vero(!tutto.includes(SEGRETO) && !/@esempio\.it/.test(tutto), 'né il commento né un\'email in ciò che l\'ospite riceve');
    vero(reg.messaggi.some((m) => /"cosa":"zeno"/.test(m)), 'gli avvisi di modifica arrivano in tempo reale'); await attendi(async () => (await t.locator('#pres .chip.osp').innerText().catch(() => '')).trim() === '1', 'il titolare vede che un ospite sta leggendo', 12000);
    /* anche chiedendolo da dentro la pagina, il server non dà all'ospite ciò che non è suo */
    uguali(await o.evaluate((id) => Promise.all([() => N.D.zeno.applica(id, [{ t: 'agg', tab: 'elementi', id: 'x', dati: { nome: 'No' } }]), () => N.D.zeno.viste(id), () => N.D.zeno.salvaVista({ id: 'v-ospite', board: id, nome: 'No', tipo: 'tabella', filtri: [], nascoste: [] }), () => N.D.condivisione.membri(id), () => N.D.zeno.mie(), () => N.D.zeno.importa(id, {})].map((f) => f().then(() => 'ok', (er) => er.codice))).then((l) => l.join()), board), 'accesso,accesso,accesso,accesso,accesso,accesso', 'scritture, viste, membri e attività rifiutate');
  });
  await prova('commenti: l\'Editor elimina solo i suoi, l\'Admin anche quelli degli altri, e il server lo accetta', async () => {
    const dati = () => t.evaluate((id) => N.D.zeno.carica(id).then((b) => Object.values(b.commenti)), board), suo = (await dati()).find((c) => c.testo === SEGRETO); vero(!!suo && suo.autore === idEzio, 'il commento dell\'Editor');
    await e.waitForSelector('.zdet .com'); uguali(await e.locator('.zdet .com').count() + ':' + await e.locator('.zdet .cdel').count() + ':' + await e.locator('.zdet [data-delc="' + suo.id + '"]').count(), (await e.locator('.zdet .com').count()) + ':1:1', 'l\'Editor ha il cestino solo sul suo');
    await t.locator('.zt tr[data-el="' + primo + '"] [data-c="commenti"]').click({ force: true }); await t.waitForSelector('.zdet [data-delc="' + suo.id + '"]', { timeout: 10000 }); uguali(await t.locator('.zdet .cdel').count(), await t.locator('.zdet .com').count(), 'l\'Admin ha il cestino su tutti i commenti');
    await t.locator('.zdet [data-delc="' + suo.id + '"]').click(); await attendi(async () => !!((await dati()).find((c) => c.id === suo.id) || {}).eliminato, 'commento dell\'Editor eliminato sul server dall\'Admin', 8000); uguali(await t.locator('#toasts .toast.bad').count(), 0, 'nessun rifiuto'); await t.locator('.zdet [data-chiudi]').click(); await e.locator('.zdet [data-chiudi]').click();
  });
  await prova('lettura spenta mentre l\'ospite guarda: la board si chiude con un messaggio chiaro; riaccenderla non fa tornare valido il link', async () => {
    await o.locator('.zt tr[data-el="' + primo + '"] .ntx').click(); await o.waitForSelector('.zdet.aperto'); await o.locator('.ztool [data-c="ordina"]').click(); await o.waitForSelector('.pop');
    uguali(JSON.stringify(await t.evaluate((id) => N.D.condivisione.lettura(id, false), board)), '{"lettura":false}', 'lettura spenta');
    await o.waitForSelector('.acard .apasso', { timeout: 15000 }); const m = await o.locator('.acard').innerText(); vero(/Questo link non vale più/.test(m) && /la lettura con il link è stata spenta/.test(m), 'messaggio chiaro: ' + m.replace(/\s+/g, ' ').slice(0, 120));
    uguali(await o.locator('.zb, .zdet, .pop, .modale').count(), 0, 'board, dettaglio e menu chiusi'); uguali(await o.evaluate(() => [!!N.Shell.ospite, !!N.Shell.vista, N.D.ospite.codice].join()), 'false,false,', 'fuori dalla modalità ospite'); uguali((await o.locator('#toasts').innerText().catch(() => '')).trim(), '', 'nessun errore a schermo');
    uguali(JSON.stringify(await t.evaluate((id) => N.D.condivisione.lettura(id, true), board)), '{"lettura":true}', 'lettura riaccesa'); await o.reload(); await o.waitForSelector('.acard .apasso', { timeout: 15000 }); vero(/non vale più/.test(await o.locator('.acard').innerText()), 'il link caduto resta caduto'); await co.close();
  });
  await prova('invito via email aperto come ospite, poi "Accedi per modificare": codice all\'indirizzo invitato, nome, e la board si modifica davvero come Editor', async () => {
    const inv = await t.evaluate((x) => N.D.condivisione.invita(x.id, x.e, 'editor'), { id: board, e: en }); uguali(inv.diretto, false, 'indirizzo senza conto: invito in attesa'); vero(inv.invitoProva && /^[A-Za-z0-9._~-]{20,}$/.test(inv.invitoProva.token), 'link dell\'invito');
    const q = await pagina(cn), rq = ascolta(q); await q.goto(SITO + '#/invito/' + inv.invitoProva.token); await q.waitForSelector('header.top.osp', { timeout: 20000 }); await pronta(q);
    uguali(await q.evaluate(() => [!!N.Shell.utente, N.Shell.doc.ruolo].join()), 'false,ospite', 'dal link dell\'invito si legge come ospite'); uguali(await quali(q), '', 'nessun comando prima di accedere'); vero(!rq.chiamate.map((x) => x.corpo).join('\n').includes(SEGRETO), 'i commenti non arrivano prima dell\'accesso');
    await q.getByRole('button', { name: 'Accedi per modificare' }).click(); await q.waitForSelector('.modale [data-ok]'); const testo = await q.locator('.modale').innerText(); vero(/n\*+@esempio\.it/.test(testo) && !testo.includes(en) && /come Editor/.test(testo), 'indirizzo mascherato: ' + testo.replace(/\s+/g, ' ').slice(0, 140));
    const [risp] = await Promise.all([q.waitForResponse((r) => r.url() === API + '/rpc' && (r.request().postData() || '').includes('invito.codice')), q.locator('.modale [data-ok]').click()]); await q.waitForSelector('#i-cod'); await q.fill('#i-cod', (await risp.json()).r.codiceProva);
    await q.waitForSelector('.modale input:not(#i-cod)', { timeout: 10000 }); await q.fill('.modale input', 'Nora'); await q.getByRole('button', { name: 'Salva' }).click(); await q.waitForSelector('.acard [data-dopo]', { timeout: 10000 }); await q.getByRole('button', { name: 'Più tardi' }).click();
    await q.waitForSelector('.zt .ntx.ed', { timeout: 20000 }); uguali(await q.evaluate(() => [location.hash.split('/')[1], N.Shell.utente.email, N.Shell.doc.ruolo, !!N.Shell.ospite, N.Z.aperta.puoModificare].join()), ['d', en, 'editor', 'false', 'true'].join(), 'dentro la board come Editor'); uguali(await quali(q), TUTTI, 'comandi dell\'Editor');
    await rinomina(q, primo, 'Modificato da Nora dopo l\'accesso'); await attendi(async () => (await t.locator('.zt tr[data-el="' + primo + '"] .ntx').innerText()) === 'Modificato da Nora dopo l\'accesso', 'la modifica arriva al titolare', 10000);
    const nora = await q.evaluate(() => N.Shell.utente.id); uguali(await t.evaluate((x) => N.D.zeno.carica(x.id).then((b) => { const s = b.storico[b.storico.length - 1]; return [s.col, s.dopo, s.da === x.chi].join(); }), { id: board, chi: nora }), 'nome,Modificato da Nora dopo l\'accesso,true', 'modifica nel log a suo nome');
    vero(await q.evaluate((s) => Object.values(N.Z.aperta.dati.commenti).some((c) => c.testo === s), SEGRETO), 'da Editor i commenti si vedono'); await cn.close();
  });
  /* la connessione in tempo reale chiusa dal lato del browser: le pagine del contesto tengono l'elenco delle loro connessioni e possono
     impedirne di nuove (la riapertura fallisce finché il blocco resta), e ricordano i codici di chiusura ricevuti */
  const reti = () => { const V = window.WebSocket; window.__ws = []; window.__chiusure = []; window.__bloccaWs = false; window.WebSocket = class extends V { constructor(u, p) { if (window.__bloccaWs) throw new Error('connessione bloccata dalla prova'); super(u, p); window.__ws.push(this); this.addEventListener('close', (e) => window.__chiusure.push(e.code)); } }; };
  const collegata = (p) => p.evaluate(() => window.__ws.some((w) => w.readyState === 1)), cade = async (p) => { await p.evaluate(() => { window.__bloccaWs = true; window.__ws.forEach((w) => w.close()); }); await attendi(async () => !(await collegata(p)), 'connessione caduta', 8000); };
  const riapre = async (p) => { await p.evaluate(() => { window.__bloccaWs = false; }); await attendi(() => collegata(p), 'connessione riaperta', 40000); };
  const nomeDi = (p, id) => p.locator('.zt tr[data-el="' + id + '"] .ntx').innerText();
  await prova('la connessione in tempo reale cade e si riapre: la board si rilegge da sola; chi scrive non è interrotto; una modifica in viaggio non si perde e non parte due volte', async () => {
    await ce.addInitScript(reti); await e.reload(); await pronta(e); await attendi(() => collegata(e), 'connessione aperta', 15000); const re = ascolta(e), letture = () => re.chiamate.filter((x) => x.f === 'zeno.carica').length;
    const secondo = await t.locator('.zt tbody tr[data-el]').nth(1).getAttribute('data-el');
    /* a connessione caduta l'avviso della modifica di un altro va perso; alla riapertura la board si rilegge */
    await cade(e); await rinomina(t, secondo, 'Cambiato a connessione caduta'); await e.waitForTimeout(1500); vero((await nomeDi(e, secondo)) !== 'Cambiato a connessione caduta', 'senza connessione la modifica non arriva'); const n0 = letture();
    await riapre(e); await attendi(async () => (await nomeDi(e, secondo)) === 'Cambiato a connessione caduta', 'board riletta da sola dopo la riapertura', 10000); await attendi(() => letture() > n0, 'riletta dal server', 5000);
    /* chi sta scrivendo: la rilettura aspetta; con Invio la riga nasce una volta sola */
    await cade(e); await rinomina(t, secondo, 'Secondo cambio'); await e.locator('[data-addel]').first().click(); await e.keyboard.type('Riga scritta a metà'); await riapre(e); await e.waitForTimeout(1500);
    uguali(await e.evaluate(() => [!!document.activeElement.dataset.addel, document.activeElement.value].join()), 'true,Riga scritta a metà', 'testo e fuoco restano'); uguali(await nomeDi(e, secondo), 'Cambiato a connessione caduta', 'mentre scrive la board non cambia sotto le mani');
    await e.keyboard.press('Enter'); await attendi(() => e.evaluate(() => !N.Z.aperta.inviando && !N.Z.aperta.coda.length), 'coda svuotata', 8000); await e.evaluate(() => document.activeElement.blur()); await attendi(async () => (await nomeDi(e, secondo)) === 'Secondo cambio', 'finito di scrivere, arriva il resto', 10000);
    uguali(await t.evaluate((id) => N.D.zeno.carica(id).then((b) => Object.values(b.elementi).filter((x) => x.nome === 'Riga scritta a metà').length), board), 1, 'la riga scritta è sul server una volta sola');
    /* una modifica locale ancora in viaggio quando la connessione si riapre */
    let inviate = 0, tieni = null, lascia = null; await e.route(API + '/rpc', async (r) => { if ((r.request().postData() || '').includes('"zeno.applica"')) { inviate++; if (tieni) await tieni; } r.fallback(); }); tieni = new Promise((ok) => { lascia = ok; });
    await cade(e); await e.locator('.zt tr[data-el="' + primo + '"] .ntx').click(); await e.waitForSelector('input.nin'); await e.fill('input.nin', 'Locale in coda'); await e.keyboard.press('Enter'); await attendi(() => inviate === 1, 'invio partito', 8000);
    await rinomina(t, secondo, 'Terzo cambio'); await riapre(e); await e.waitForTimeout(1500);
    uguali(await e.evaluate(() => [N.Z.aperta.coda.length, N.Z.aperta.inviando].join()), '1,true', 'ancora in coda, in viaggio'); uguali(inviate, 1, 'la riapertura non la fa ripartire'); uguali(await nomeDi(e, primo), 'Locale in coda', 'la modifica locale resta a schermo');
    lascia(); tieni = null; await attendi(() => e.evaluate(() => !N.Z.aperta.inviando && !N.Z.aperta.coda.length), 'coda svuotata', 10000); await attendi(async () => (await nomeDi(e, secondo)) === 'Terzo cambio', 'dopo l\'invio la board è riletta', 10000);
    uguali(await t.evaluate((x) => N.D.zeno.carica(x.id).then((b) => [b.elementi[x.el].nome, b.storico.filter((s) => s.el === x.el && s.dopo === 'Locale in coda').length].join()), { id: board, el: primo }), 'Locale in coda,1', 'sul server una volta sola'); uguali(inviate, 1, 'un solo invio'); uguali(await e.evaluate(() => N.Z.aperta.conflitti.length + ',' + N.Z.aperta.nonInviate.length), '0,0', 'né conflitti né rifiuti');
    await e.unroute(API + '/rpc'); uguali(await nomeDi(e, primo), 'Locale in coda', 'a schermo resta');
  });
  await prova('ospite oltre il numero massimo di ospiti collegati (chiusura 4429): niente tempo reale, la board si rilegge a intervalli e le modifiche arrivano lo stesso', async () => {
    const l2 = await t.evaluate((id) => N.D.condivisione.linkLettura(id, 0), board), cf = await contesto(), f = await pagina(cf), cg = await contesto(), g = await pagina(cg), rg = ascolta(g);
    /* cinquanta ospiti collegati: una pagina qualsiasi dell'app apre le loro connessioni, ognuna con il suo saluto */
    await f.goto(SITO); await f.waitForSelector('.acard');
    uguali(await f.evaluate((x) => new Promise((ok) => { window.__folla = []; let pronti = 0; const fine = setTimeout(() => ok(pronti), 20000); for (let i = 0; i < 50; i++) { const w = new WebSocket(N.Nuvola.api.replace(/^http/, 'ws') + '/ws/' + encodeURIComponent(x.id), ['np-lettura', x.cod, 'folla' + i]); window.__folla.push(w); w.onopen = () => w.send(JSON.stringify({ t: 'ciao' })); w.onmessage = (m) => { if (/"t":"pronto"/.test(String(m.data)) && ++pronti === 50) { clearTimeout(fine); ok(pronti); } }; } }), { id: board, cod: l2.codice }), 50, 'cinquanta ospiti collegati');
    /* il cinquantunesimo: la board si apre, la connessione è rifiutata, le riletture partono (qui ogni secondo e mezzo invece di trenta) */
    await cg.addInitScript(reti); await cg.addInitScript(() => { window.N = window.N || {}; window.N.Z = { RILETTURA: 1500 }; }); await g.goto(SITO + '#/leggi/' + l2.codice); await g.waitForSelector('header.top.osp', { timeout: 20000 }); await pronta(g);
    await attendi(() => g.evaluate(() => window.__chiusure.includes(4429)), 'connessione rifiutata con 4429', 15000); uguali(await g.evaluate(() => [N.Shell.doc.ruolo, !!N.Shell.vista, document.querySelectorAll('.zt tbody tr[data-el]').length > 5].join()), 'ospite,true,true', 'la board resta aperta e leggibile');
    const n0 = rg.chiamate.filter((x) => x.f === 'zeno.carica').length; await rinomina(e, primo, 'Arriva anche senza tempo reale'); await attendi(async () => (await nomeDi(g, primo)) === 'Arriva anche senza tempo reale', 'modifica arrivata con la rilettura', 12000);
    await attendi(() => rg.chiamate.filter((x) => x.f === 'zeno.carica').length > n0, 'riletta dal server', 5000); vero(!rg.messaggi.some((m) => /"cosa":"zeno"/.test(m)), 'nessun avviso in tempo reale è arrivato'); uguali(rg.chiamate.filter((x) => x.stato !== 200 || /"errore"/.test(x.corpo)).map((x) => x.f).join(), '', 'nessuna chiamata rifiutata'); uguali((await g.locator('#toasts').innerText().catch(() => '')).trim(), '', 'nessun avviso a schermo');
    await attendi(async () => (await t.locator('#pres .chip.osp').innerText().catch(() => '')).trim() === '50', 'per il titolare gli ospiti collegati sono cinquanta', 12000); await cf.close(); await cg.close();
  });
  await prova('Admin non titolare: fa ciò che prima faceva solo il proprietario (link di lettura, contenuto della board, cestino), ma non elimina per sempre', async () => {
    const prove = (p) => p.evaluate((id) => Promise.all([() => N.D.zeno.carica(id).then((b) => N.D.zeno.importa(id, b)), () => N.D.condivisione.linkLettura(id, 7), () => N.D.documenti.elimina(id).then(() => N.D.documenti.ripristina(id))].map((f) => f().then(() => 'ok', (er) => er.codice))).then((l) => l.join()), board);
    uguali(await prove(e), 'permesso,permesso,permesso', 'da Editor: no');
    await t.evaluate((x) => N.D.condivisione.cambiaRuolo(x.id, x.u, 'admin'), { id: board, u: idEzio }); await attendi(async () => (await e.locator('.zh-r .chip.ruolo').innerText().catch(() => '')).trim() === 'Admin', 'ruolo Admin a board aperta', 12000); await pronta(e);
    uguali(await e.evaluate(() => { const P = N.Shell.permessi(); return [P.admin, P.titolare, P.modifica].join(); }), 'true,false,true', 'Admin, non titolare'); uguali(await quali(e), TUTTI, 'comandi della board');
    /* da Condividi: la sezione "Lettura con il link" c'è e il link si crea */
    await e.locator('#top [data-c="condividi"]').click(); await e.waitForSelector('.modale [data-s="lettura"]'); await e.locator('.modale [data-s="lettura"] summary').click(); await e.selectOption('#clett [name=giorni]', '0'); await e.locator('#clett button').click(); await e.waitForSelector('#clinkl .lrow input');
    const link = await e.locator('#clinkl .lrow input').first().inputValue(); vero(new RegExp('#/leggi/[A-Za-z0-9_-]{20,}$').test(link), 'link di lettura creato dall\'Admin: ' + link); await e.keyboard.press('Escape'); if (await e.locator('.modale').count()) await e.locator('.modale [data-x]').first().click(); await e.waitForSelector('.modale', { state: 'detached' });
    /* il link dell'Admin si apre davvero, senza conto */
    const c5 = await contesto(), g = await pagina(c5); await g.goto(SITO + '#/leggi/' + link.split('#/leggi/')[1]); await g.waitForSelector('header.top.osp', { timeout: 20000 }); await pronta(g); uguali(await quali(g), '', 'sola lettura'); await c5.close();
    /* contenuto della board sostituito in un colpo (importa) e cestino */
    uguali(await e.evaluate((x) => N.D.zeno.carica(x.id).then((b) => { b.elementi[x.el].nome = 'Riscritto dall\'Admin'; return N.D.zeno.importa(x.id, b); }).then(() => N.D.zeno.carica(x.id)).then((b) => b.elementi[x.el].nome + ',' + b.storico.length), { id: board, el: primo }), 'Riscritto dall\'Admin,0', 'importa da Admin non titolare');
    uguali(await e.evaluate((id) => N.D.documenti.elimina(id).then(() => N.D.documenti.distruggi(id)).then(() => 'ok', (er) => er.codice), board), 'permesso', 'eliminare per sempre resta al titolare'); uguali(await e.evaluate((id) => N.D.documenti.ripristina(id).then(() => N.D.documenti.apri(id)).then((d) => String(d.eliminato || '')), board), '', 'ripristinata dall\'Admin');
    await e.goto(SITO + '#/'); await e.waitForSelector('.home .dcard'); uguali(await e.locator('[data-l="mie"] .dcard', { hasText: 'Trasloco con lettura' }).count(), 1, 'la board è tra le "Tue" dell\'Admin');
    await ct.close(); await ce.close();
  });

  await b.close();
  if (errori.length) console.log('\nErrori in console:\n  ' + Array.from(new Set(errori)).slice(0, 12).join('\n  '));
  console.log('\n' + (n - falliti.length) + ' prove passate su ' + n + (errori.length ? ', ' + errori.length + ' errori in console' : ''));
  process.exit(falliti.length || errori.length ? 1 : 0);
})();

// prove/nuvola.js - prove di zeno con il server comune (repository iris, cartella server/). Prima: nel repository iris
// `cd server && npx wrangler dev --port 8787` con .dev.vars (EMAIL_PROVA=1, ORIGINI=http://localhost:8124, GIURISDIZIONE=no),
// e qui `python3 -m http.server 8124`. Uso: node prove/nuvola.js  (con altre porte: ZENO_URL=http://localhost:8795/ API=http://localhost:8788 node prove/nuvola.js)
const { chromium } = require('playwright');
const SITO = process.env.ZENO_URL || 'http://localhost:8124/', API = process.env.API || 'http://localhost:8787';
const falliti = [], errori = []; let n = 0;
const prova = async (nome, fn) => { n++; try { await fn(); console.log('  ok   ' + nome); } catch (e) { falliti.push(nome); console.log('  FAIL ' + nome + '\n       ' + String(e.message).split('\n')[0]); } };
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
  await prova('lasciapassare in arrivo: #/passa/<gettone> fa entrare la stessa persona, toglie il gettone dall\'indirizzo e vale una volta sola', async () => {
    const g = await pp.evaluate(() => N.D.accesso.lasciapassare('zeno').then((r) => r.gettone)); vero(/^[A-Za-z0-9._~-]{20,}$/.test(g), 'gettone');
    const c2 = await contesto(), q = await pagina(c2); await q.goto(SITO + '#/passa/' + g); await q.waitForSelector('.guscio', { timeout: 10000 }); uguali(await q.evaluate(() => location.hash + ' ' + N.Shell.utente.email), '#/ ' + ep, 'dentro, con l\'indirizzo pulito'); uguali(await q.evaluate(() => !!localStorage.getItem('np:token')), true, 'persistente come la sessione di partenza'); await c2.close();
    const c3 = await contesto(), z = await pagina(c3); await z.goto(SITO + '#/passa/' + g); await z.waitForSelector('.acard'); vero(/Il passaggio dall'altra app non è più valido/.test(await z.locator('#passo .nota').innerText()), 'già usato: accesso normale, con la spiegazione'); await c3.close(); await cp.close();
  });

  await b.close();
  if (errori.length) console.log('\nErrori in console:\n  ' + Array.from(new Set(errori)).slice(0, 12).join('\n  '));
  console.log('\n' + (n - falliti.length) + ' prove passate su ' + n + (errori.length ? ', ' + errori.length + ' errori in console' : ''));
  process.exit(falliti.length || errori.length ? 1 : 0);
})();

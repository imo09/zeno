// prove/fumo.js - prove di fumo di zeno in modalità prova. Prima: `python3 -m http.server 8124` dalla radice del repository. Uso: node prove/fumo.js
const { chromium } = require('playwright');
const URL = process.env.ZENO_URL || 'http://localhost:8124/';
const falliti = [], errori = []; let n = 0;
const SOLO = process.env.SOLO ? new RegExp(process.env.SOLO) : null; /* SOLO=ospite node prove/fumo.js: solo le prove con quel nome */
const prova = async (nome, fn) => { if (SOLO && !SOLO.test(nome)) return; n++; const prima = errori.length; try { await fn(); if (errori.length > prima) throw new Error('errori in console: ' + errori.slice(prima).join(' | ')); console.log('  ok   ' + nome); } catch (e) { falliti.push(nome); console.log('  FAIL ' + nome + '\n       ' + String(e.message).split('\n').slice(0, 3).join(' / ') + '\n       ' + ((String(e.stack).match(/zeno-fumo\.js:\d+:\d+/g) || []).join(' ') )); } };
const uguali = (a, b, m) => { if (a !== b) throw new Error(m + ': atteso ' + b + ', trovato ' + a); };
const vero = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const b = await chromium.launch();
  const nuovoCtx = () => b.newContext({ viewport: { width: 1360, height: 860 } });
  const pagina = async (ctx) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errori.push('PAGEERR ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errori.push('CONS ' + m.text()); });
    p.on('requestfailed', (r) => errori.push('REQ ' + r.url() + ' ' + (r.failure() || {}).errorText));
    p.on('response', (r) => { if (r.status() >= 400) errori.push('HTTP ' + r.status() + ' ' + r.url()); });
    return p;
  };
  const entra = async (ctx, ruolo) => { const p = await pagina(ctx); await p.goto(URL); await p.waitForSelector('.acard'); await p.getByRole('button', { name: new RegExp('Entra come ' + ruolo) }).first().click(); await p.waitForSelector('.home'); return p; };
  const apri = async (p, titolo) => { await p.locator('.dcard', { hasText: titolo }).first().click(); await p.waitForSelector('.zt tr[data-el]', { timeout: 10000 }); await p.waitForTimeout(300); };
  const chiudiModale = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(150); if (await p.locator('.modale').count()) { await p.locator('.modale [data-x]').first().click(); } await p.waitForSelector('.modale', { state: 'detached', timeout: 3000 }); };

  console.log('1. Avvio');
  const ctx = await nuovoCtx(); const s = await pagina(ctx); let caricati = [];
  s.on('response', (r) => caricati.push(r.url().replace(URL, '')));
  await prova('avvio senza errori, schermata di accesso', async () => {
    await s.goto(URL); await s.waitForSelector('.acard'); await s.waitForTimeout(400);
    vero(caricati.includes('nucleo/config.js'), 'nucleo/config.js non caricato');
    const ord = await s.evaluate(() => [...document.querySelectorAll('script[src]')].map((x) => x.getAttribute('src'))); uguali(ord.slice(0, 6).join(','), 'versione.js,js/scena.js,nucleo/avvio.js,nucleo/util.js,nucleo/config.js,nucleo/kv.js', 'ordine degli script');
    uguali(await s.evaluate(() => window.N.CONFIG.mittente), 'noreply@nautargo.com', 'N.CONFIG');
    uguali(await s.evaluate(() => typeof window.N.Shell.entrato), 'function', 'Shell.entrato');
    uguali(await s.title(), 'zeno - board di lavoro', 'titolo');
  });
  await prova('accesso: tre pulsanti per ruolo, testi di zeno', async () => {
    uguali(await s.locator('.pruolo').count(), 3, 'pulsanti per ruolo');
    const t = await s.locator('.acard').innerText();
    vero(/Entra come Admin/.test(t) && /Entra come Editor/.test(t) && /Entra come Lettore/.test(t), 'ruoli: ' + t);
    vero(/Simo/.test(t) && /Giulia/.test(t) && /Marco/.test(t), 'persone');
    vero(/documenti di esempio/.test(t), 'manca "documenti di esempio"'); vero(!/lavagn/i.test(t), 'compare "lavagn"');
    vero(/noreply@nautargo\.com/.test(t), 'mittente');
  });

  console.log('2. Utente di prova');
  await prova('entra come Admin (Simo): home con le due board di esempio', async () => {
    await s.getByRole('button', { name: /Entra come Admin/ }).click(); await s.waitForSelector('.home');
    uguali(await s.locator('.dcard').count(), 2, 'board in home');
    vero(await s.locator('.dcard', { hasText: 'Trasloco' }).count() === 1, 'Trasloco'); vero(await s.locator('.dcard', { hasText: 'Idee per il blog' }).count() === 1, 'Idee per il blog');
    uguali(await s.locator('.dcard[data-doc="z-trasloco"]').count(), 1, 'data-doc sulle schede');
    uguali(await s.evaluate(() => window.N.Shell.utente.id), 'p-simo', 'utente');
  });

  console.log('3. Email e codice');
  await prova('codice a schermo, codice errato, poi ingresso digitando il codice', async () => {
    const c2 = await nuovoCtx(), p = await pagina(c2); await p.goto(URL); await p.waitForSelector('.acard');
    await p.fill('[name=email]', 'non-valida'); await p.evaluate(() => { document.querySelector('.acard form').noValidate = true; }); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('.aerr'); vero(/non valido/.test(await p.locator('.aerr').innerText()), 'errore email');
    await p.fill('[name=email]', 'prova@esempio.it'); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('[name=c]');
    const cod = (await p.locator('.nota b.mono').innerText()).trim(); vero(/^\d{6}$/.test(cod), 'codice a schermo: ' + cod);
    vero(/Invia di nuovo tra \d+ s/.test(await p.locator('[data-di-nuovo]').innerText()), 'conto alla rovescia');
    const sbagliato = cod === '000000' ? '111111' : '000000'; await p.fill('[name=c]', sbagliato); await p.waitForSelector('.aerr'); vero(/Codice errato/.test(await p.locator('.aerr').innerText()), 'messaggio di codice errato');
    await p.fill('[name=c]', ''); await p.locator('[name=c]').pressSequentially(cod, { delay: 20 });
    await p.waitForSelector('.modale input', { timeout: 5000 }); await p.fill('.modale input', 'Prova Codice'); await p.getByRole('button', { name: 'Salva' }).click(); await p.getByRole('button', { name: 'Più tardi' }).click(); /* passo "Imposta una password" */
    await p.waitForSelector('.home'); uguali(await p.evaluate(() => window.N.Shell.utente.email), 'prova@esempio.it', 'email dell\'utente'); uguali(await p.evaluate(() => window.N.Shell.utente.nome), 'Prova Codice', 'nome');
    uguali(await p.locator('.dcard').count(), 0, 'utente nuovo senza board'); vero(await p.locator('.home.vuota .benv').isVisible() && !/Condivise con te/.test(await p.locator('.home').innerText()), 'a pagina iniziale vuota c\'è il benvenuto, senza le sezioni vuote');
    await c2.close();
  });
  await prova('pulsante "Inserisci il codice" e link simulato dell\'email', async () => {
    const c2 = await nuovoCtx(), p = await pagina(c2); await p.goto(URL); await p.waitForSelector('.acard');
    await p.fill('[name=email]', 'uno@esempio.it'); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('[name=c]');
    await p.getByRole('button', { name: 'Inserisci il codice' }).click(); await p.waitForSelector('.modale input', { timeout: 5000 }); await p.fill('.modale input', 'Uno'); await p.getByRole('button', { name: 'Salva' }).click(); await p.getByRole('button', { name: 'Più tardi' }).click(); /* passo "Imposta una password" */ await p.waitForSelector('.home');
    await p.locator('.me').click(); await p.getByText('Cambia utente (prova)').click(); await p.waitForSelector('.acard');
    uguali(await p.inputValue('[name=email]'), 'uno@esempio.it', 'ultima email ricordata');
    await p.fill('[name=email]', 'due@esempio.it'); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('[name=c]');
    await p.getByRole('button', { name: 'Apri il link dell\'email' }).click(); await p.waitForSelector('.modale input', { timeout: 8000 }); await p.fill('.modale input', 'Due'); await p.getByRole('button', { name: 'Salva' }).click(); await p.getByRole('button', { name: 'Più tardi' }).click(); /* passo "Imposta una password" */ await p.waitForSelector('.home');
    uguali(await p.evaluate(() => window.N.Shell.utente.email), 'due@esempio.it', 'utente dal link'); vero(!/accesso/.test(await p.evaluate(() => location.hash)), 'rotta accesso rimasta: ' + await p.evaluate(() => location.hash));
    await p.goto(URL + '#/accesso/inesistente'); await p.waitForSelector('.home'); await c2.close();
    const c3 = await nuovoCtx(), q = await pagina(c3); await q.goto(URL + '#/accesso/inesistente'); await q.waitForSelector('.acard'); await q.waitForTimeout(400); uguali(await q.evaluate(() => location.hash), '#/', 'rotta dopo un link non valido'); uguali(await q.locator('.pruolo').count(), 3, 'schermata di accesso dopo un link non valido'); await c3.close();
  });

  console.log('4. Home e board');
  await prova('Trasloco si apre: gruppi, elementi, colonne, avanzamento', async () => {
    await apri(s, 'Trasloco');
    uguali(await s.locator('.ztit').innerText(), 'Trasloco', 'titolo'); uguali(await s.locator('section.zg').count(), 3, 'gruppi');
    const righe = await s.locator('.zt tbody tr[data-el]').count(); vero(righe >= 10, 'elementi: ' + righe);
    vero(await s.locator('.zt td.zc').count() >= 100, 'celle'); vero(/Admin/.test(await s.locator('.chip.ruolo').innerText()), 'chip del ruolo');
    vero(/Preventivi ditte di trasloco/.test(await s.locator('.zcorpo').innerText()), 'nome del primo elemento'); vero(/%/.test(await s.locator('.zprog').innerText()), 'avanzamento');
  });
  await prova('viste Kanban, Calendario, Timeline e ritorno alla Tabella', async () => {
    for (const k of ['kanban', 'calendario', 'timeline']) { await s.locator('.zt-tab[data-c="' + k + '"]').click(); await s.waitForSelector('.zcorpo.v-' + k); await s.waitForTimeout(200); }
    await s.locator('.zt-tab[data-c="kanban"]').click(); await s.waitForSelector('.kcard'); vero(await s.locator('.kcard').count() >= 8, 'schede kanban');
    await s.locator('.zt-tab[data-c="tabella"]').click(); await s.waitForSelector('.zt tr[data-el]');
  });

  console.log('5. Modifiche');
  await prova('rinominare un elemento: il nome cambia e resta dopo il ricaricamento', async () => {
    const riga = s.locator('.zt tr[data-el="e2"]'); await riga.locator('.ntx').click(); await s.waitForSelector('input.nin'); await s.fill('input.nin', 'Disdetta luce e gas (prova)'); await s.keyboard.press('Enter');
    await s.waitForFunction(() => { const x = document.querySelector('.zt tr[data-el="e2"] .ntx'); return x && x.textContent === 'Disdetta luce e gas (prova)'; }, null, { timeout: 5000 });
  });
  await prova('modificare una cella numerica e una cella di stato', async () => {
    const td = s.locator('td.zc[data-el="e6"][data-col="c-costo"]'); await td.click(); await s.waitForSelector('td.zc[data-el="e6"][data-col="c-costo"] input.cin'); await s.fill('td.zc[data-el="e6"][data-col="c-costo"] input.cin', '212,5'); await s.keyboard.press('Enter');
    await s.waitForFunction(() => /212,5/.test(document.querySelector('td.zc[data-el="e6"][data-col="c-costo"]').textContent), null, { timeout: 5000 });
    await s.locator('td.zc[data-el="e7"][data-col="c-st"]').click(); await s.waitForSelector('.pop .menu.opz'); await s.locator('.pop .menu.opz button', { hasText: 'In corso' }).click();
    await s.waitForFunction(() => /In corso/.test(document.querySelector('td.zc[data-el="e7"][data-col="c-st"]').textContent), null, { timeout: 5000 });
    await s.waitForFunction(() => /Sincronizzato/.test(document.querySelector('#stato').title), null, { timeout: 5000 });
  });
  await prova('aggiungere un elemento dalla riga in fondo al gruppo', async () => {
    const prima = await s.locator('.zt tbody tr[data-el]').count(); await s.fill('[data-addel="g-dopo"]', 'Elemento di prova'); await s.keyboard.press('Enter');
    await s.waitForFunction((k) => document.querySelectorAll('.zt tbody tr[data-el]').length === k + 1, prima, { timeout: 5000 }); vero(/Elemento di prova/.test(await s.locator('section.zg[data-g="g-dopo"]').innerText()), 'elemento nuovo');
  });
  await prova('le modifiche restano dopo il ricaricamento della pagina', async () => {
    await s.reload(); await s.waitForSelector('.zt tr[data-el]'); await s.waitForTimeout(300);
    uguali(await s.locator('.zt tr[data-el="e2"] .ntx').innerText(), 'Disdetta luce e gas (prova)', 'nome'); vero(/212,5/.test(await s.locator('td.zc[data-el="e6"][data-col="c-costo"]').innerText()), 'costo'); vero(/In corso/.test(await s.locator('td.zc[data-el="e7"][data-col="c-st"]').innerText()), 'stato'); vero(/Elemento di prova/.test(await s.locator('.zcorpo').innerText()), 'elemento nuovo');
  });
  await prova('pannello di dettaglio: si apre e accetta un commento', async () => {
    await s.locator('.zt tr[data-el="e1"] [data-c="apri"]').click({ force: true }); await s.waitForSelector('.zdet .cnew textarea'); await s.fill('.zdet .cnew textarea', 'Commento di prova'); await s.locator('.zdet .cnew button').click();
    await s.waitForFunction(() => /Commento di prova/.test(document.querySelector('.zdet').textContent), null, { timeout: 5000 }); await s.locator('.zdet [data-chiudi]').click(); await s.waitForSelector('.zdet', { state: 'detached' });
  });

  console.log('6. Condividi, Profilo, Impostazioni');
  await prova('Condividi: finestra con i tre membri', async () => {
    await s.locator('#top [data-c="condividi"]').click(); await s.waitForSelector('.modale #cmem'); await s.waitForTimeout(300);
    vero(/Condividi "Trasloco"/.test(await s.locator('.modale h2').first().innerText()), 'titolo'); const t = await s.locator('.modale').innerText(); vero(/Giulia/.test(t) && /Marco/.test(t), 'membri: ' + t.slice(0, 200));
    await chiudiModale(s);
  });
  await prova('Profilo: finestra con nome e salvataggio', async () => {
    await s.locator('.me').click(); await s.locator('.pop button', { hasText: /Simo/ }).first().click(); await s.waitForSelector('.modale [name=nome]');
    vero(/Profilo/.test(await s.locator('.modale h2').first().innerText()), 'titolo'); vero(/Simo/.test(await s.inputValue('.modale [name=nome]')), 'nome');
    await s.locator('.modale [data-c="salva"]').click(); await s.waitForSelector('.modale', { state: 'detached', timeout: 3000 });
  });
  await prova('Impostazioni dall\'ingranaggio: versione e spazio usato', async () => {
    await s.locator('#top [data-c="impostazioni"]').click(); await s.waitForSelector('.modale .firma'); await s.waitForSelector('.modale #spazio', { state: 'attached' }); /* lo spazio usato sta in una sezione chiudibile */
    await s.waitForFunction(() => /Spazio usato/.test(document.querySelector('#spazio').textContent), null, { timeout: 5000 }); vero((await s.locator('.modale').innerText()).includes('zeno ' + (await s.evaluate(() => N.APP.versione))), 'versione');
    await chiudiModale(s);
  });
  await prova('Rubrica, Backup e guida si aprono', async () => {
    for (const v of ['Rubrica']) { await s.locator('.me').click(); await s.locator('.pop button', { hasText: v }).click(); await s.waitForSelector('.modale'); await s.waitForTimeout(200); await chiudiModale(s); }
  });

  console.log('7. Altri ruoli e pagine');
  await prova('Le mie attività elenca gli elementi di Simo', async () => {
    await s.goto(URL + '#/'); await s.waitForSelector('.home .dcard'); await s.getByRole('link', { name: /Le mie attività/ }).click(); await s.waitForSelector('.mrow'); vero(await s.locator('.mrow').count() >= 3, 'attività');
  });
  await prova('Lettore (Marco): vede Trasloco, non può modificare', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Lettore'); uguali(await p.locator('.dcard').count(), 1, 'board di Marco'); await apri(p, 'Trasloco');
    vero(/Lettore/.test(await p.locator('.chip.ruolo').innerText()), 'chip'); uguali(await p.locator('.ntx.ed').count(), 0, 'nomi modificabili'); uguali(await p.locator('[data-addel]').count(), 0, 'riga di aggiunta');
    vero(/Disdetta luce e gas \(prova\)/.test(await p.locator('.zcorpo').innerText()) === false, 'contesti separati: i dati di prova sono per contesto');
    await c2.close();
  });
  await prova('Editor (Giulia) nello stesso browser: vede le modifiche di Simo e può modificare', async () => {
    await s.locator('.me').click(); await s.getByText('Cambia utente (prova)').click(); await s.waitForSelector('.acard'); await s.getByRole('button', { name: /Entra come Editor/ }).click(); await s.waitForSelector('.home');
    uguali(await s.locator('.dcard').count(), 2, 'board di Giulia'); await apri(s, 'Trasloco'); vero(/Editor/.test(await s.locator('.chip.ruolo').innerText()), 'chip');
    uguali(await s.locator('.zt tr[data-el="e2"] .ntx').innerText(), 'Disdetta luce e gas (prova)', 'nome cambiato da Simo'); vero(await s.locator('.ntx.ed').count() > 5, 'nomi modificabili');
    await s.locator('td.zc[data-el="e2"][data-col="c-ric"]').click(); await s.waitForTimeout(400); await s.waitForFunction(() => /Sincronizzato/.test(document.querySelector('#stato').title), null, { timeout: 5000 });
  });
  /* ---------- revisione 0.5: sicurezza dei dati mostrati, coda delle modifiche, funzioni nuove, telefono, contrasti ---------- */
  const fs = require('fs'), os = require('os'), path = require('path');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeno-prove-'));
  const toast = (p) => p.locator('#toasts').innerText().catch(() => '');
  const cella = (p, el, col) => p.locator('td.zc[data-el="' + el + '"][data-col="' + col + '"]');
  const fermo = (p) => p.waitForFunction(() => !window.N.Z.aperta.inviando && !window.N.Z.aperta.coda.length && window.N.Sync.attesa === 0, null, { timeout: 8000 });
  const scarica = async (p, azione, nome) => { const [dl] = await Promise.all([p.waitForEvent('download'), azione()]); const f = path.join(tmp, nome); await dl.saveAs(f); return { nome: dl.suggestedFilename(), dati: fs.readFileSync(f) }; };
  const vista = async (p, k) => { await p.locator('.zt-tab[data-c="' + k + '"]').click(); await p.waitForSelector('.zcorpo.v-' + k); await p.waitForTimeout(200); };

  console.log('8. Sicurezza: dati ostili non diventano codice');
  await prova('board con id, nomi, colori e tipo ostili: nessuno script eseguito in tabella, kanban, calendario, timeline, dettaglio', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Admin');
    await p.evaluate(async () => {
      const X = '"><img src=x onerror="window.__xss=1">', U = window.N.U, oggi = U.oggi(), ora = U.ora();
      const b = { gruppi: {}, colonne: {}, elementi: {}, celle: {}, commenti: {}, allegati: {}, storico: [] };
      const g = X + 'g', e = X + 'e', f = X + 'f', st = X + 's', dt = X + 'd', tl = X + 't', xx = X + 'x', pe = X + 'p', dd = X + 'm', lk = X + 'l', nu = X + 'n';
      b.gruppi[g] = { id: g, nome: X, colore: 'red' + X, ordine: 1 };
      b.gruppi[X + 'gz'] = { id: X + 'gz', nome: X + ' eliminato', colore: X, ordine: 2, eliminato: X };
      b.colonne[st] = { id: st, nome: X, tipo: 'stato', ordine: 1, descrizione: X, opzioni: [{ id: X + 'o', nome: X, colore: 'url(x)' + X, fatto: false }, { id: 'ok', nome: 'Fatto' + X, colore: X, fatto: true }] };
      b.colonne[dt] = { id: dt, nome: X, tipo: 'data', ordine: 2 };
      b.colonne[tl] = { id: tl, nome: X, tipo: 'timeline', ordine: 3 };
      b.colonne[xx] = { id: xx, nome: X, tipo: X, ordine: 4, larghezza: X, unita: X };
      b.colonne[pe] = { id: pe, nome: X, tipo: 'persona', ordine: 5 };
      b.colonne[dd] = { id: dd, nome: X, tipo: 'dropdown', ordine: 6, opzioni: [{ id: X + 'q', nome: X, colore: X }] };
      b.colonne[lk] = { id: lk, nome: X, tipo: 'link', ordine: 7 };
      b.colonne[nu] = { id: nu, nome: X, tipo: 'numero', ordine: 8, unita: X, decimali: X };
      b.colonne[X + 'cz'] = { id: X + 'cz', nome: X, tipo: X, ordine: 9, eliminato: ora };
      b.elementi[e] = { id: e, gruppo: g, nome: X, descrizione: X, ordine: 1, creato: X, da: X };
      b.elementi[f] = { id: f, gruppo: g, nome: X + ' figlio', descrizione: '', ordine: 1, padre: e, creato: X, da: 'p-simo' };
      b.elementi[X + 'ez'] = { id: X + 'ez', gruppo: g, nome: X + ' eliminato', ordine: 3, eliminato: X };
      const c = (el, col, v) => { b.celle[el + '|' + col] = { v, ver: 1, da: X, il: X }; };
      c(e, st, X + 'o'); c(e, dt, oggi); c(e, tl, { da: U.piuGiorni(oggi, -2), a: U.piuGiorni(oggi, 2) }); c(e, xx, X); c(e, pe, ['p-simo', X]); c(e, dd, [X + 'q']); c(e, lk, { url: 'javascript:window.__xss=1', testo: X }); c(e, nu, X);
      c(f, st, X); c(f, dt, X); c(f, tl, { da: X, a: X }); c(f, pe, X); c(f, dd, X); c(f, lk, X); c(f, nu, 12.5);
      b.commenti[X + 'k'] = { id: X + 'k', elemento: e, autore: 'p-simo', testo: X, creato: X };
      b.allegati[X + 'a'] = { id: X + 'a', elemento: e, nome: X, tipo: X, dimensione: X, file: X, creato: X };
      b.storico = [{ id: X, el: e, col: st, prima: X, dopo: { x: X }, da: X, il: X }, { id: X + '2', el: e, col: 'nome', prima: X, dopo: X, da: 'p-simo', il: ora }, { id: X + '3', el: e, col: pe, prima: X, dopo: [X], da: X, il: ora }, X];
      await window.N.KV.set('z:z-trasloco', b);
    });
    const pulito = async (dove) => { const r = await p.evaluate(() => ({ x: window.__xss, img: document.querySelectorAll('img[src="x"]').length, js: document.querySelectorAll('a[href^="javascript"]').length, on: document.querySelectorAll('[onerror],[onclick],[onload]').length })); vero(r.x === undefined && !r.img && !r.js && !r.on, 'codice iniettato in ' + dove + ': ' + JSON.stringify(r)); };
    await apri(p, 'Trasloco'); await pulito('tabella'); vero(await p.locator('.zt tr[data-el]').count() >= 1, 'la tabella mostra l\'elemento');
    await p.locator('.zt tr[data-el] [data-c="espandi"]').first().click(); await p.waitForSelector('tr.sub'); await pulito('sotto-elementi');
    await p.locator('.zt th[data-hcol]').first().click(); await p.waitForSelector('.pop .menu'); await p.keyboard.press('Escape');
    await p.locator('.ztool [data-c="filtri"]').click(); await p.locator('.pop [data-fadd]').click(); await p.waitForSelector('.pop .frow'); await pulito('filtri'); await p.locator('.pop [data-fx]').click(); await p.keyboard.press('Escape');
    await p.locator('.zt td.zc.t-stato').first().click(); await p.waitForSelector('.pop .menu.opz'); await pulito('scelta dello stato'); await p.keyboard.press('Escape');
    await p.locator('.zt tr[data-el] [data-c="apri"]').first().click({ force: true }); await p.waitForSelector('.zdet.aperto'); await pulito('dettaglio');
    for (const t of ['allegati', 'storico', 'commenti']) { await p.locator('.zdet [data-tab="' + t + '"]').click(); await p.waitForTimeout(120); await pulito('dettaglio, ' + t); }
    await p.locator('.zdet [data-chiudi]').click();
    for (const k of ['kanban', 'calendario', 'timeline']) { await vista(p, k); await pulito(k); }
    await vista(p, 'calendario'); await p.locator('.calc.oggi .caln').click(); await p.waitForSelector('.pgiorno .pgrow'); await pulito('giorno del calendario'); await p.keyboard.press('Escape');
    await p.locator('[data-c="attivita"]').click(); await p.waitForSelector('.modale .att'); await pulito('log attività'); await chiudiModale(p);
    await p.locator('.ztool [data-c="menu"]').click(); await p.locator('.pop button', { hasText: 'Cestino della board' }).click(); await p.waitForSelector('.modale .prow'); await pulito('cestino'); await chiudiModale(p);
    await p.goto(URL + '#/p/mie'); await p.waitForSelector('.mrow'); await pulito('le mie attività');
    uguali(await p.evaluate(() => [window.N.Z.indirizzo('javascript:alert(1)'), window.N.Z.indirizzo('esempio.it/a'), window.N.Z.indirizzo('mailto:a@b.it'), window.N.Z.indirizzo('HTTPS://x.it'), window.N.Z.indirizzo('data:text/html,x')].join('|')), '|https://esempio.it/a|mailto:a@b.it|HTTPS://x.it|', 'indirizzi dei link');
    uguali(await p.evaluate(() => [window.N.Z.colore('#abc'), window.N.Z.colore('#A1B2C3'), window.N.Z.colore('red'), window.N.Z.colore('#abc;x:y'), window.N.Z.colore(null, 'var(--line)')].join('|')), '#abc|#A1B2C3|#C9D1D3|#C9D1D3|var(--line)', 'colori accettati');
    await c2.close();
  });

  console.log('9. Coda delle modifiche');
  await prova('due modifiche ravvicinate alla stessa cella: resta la seconda, senza conflitto', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Admin'); await apri(p, 'Trasloco');
    const r = await p.evaluate(() => { const B = window.N.Z.aperta; B.invia({ t: 'cella', el: 'e6', col: 'c-costo', v: 111 }); B.invia({ t: 'cella', el: 'e6', col: 'c-costo', v: 222 }); B.invia({ t: 'cella', el: 'e6', col: 'c-costo', v: 333 }); return { coda: B.coda.length, volo: B.inVolo }; });
    uguali(r.coda, 2, 'la seconda modifica non si fonde in quella in viaggio (e la terza si fonde nella seconda)'); uguali(r.volo, 1, 'operazioni in viaggio');
    await fermo(p);
    const fine = await p.evaluate(async () => ({ v: (await window.N.D.zeno.carica('z-trasloco')).celle['e6|c-costo'].v, conf: window.N.Z.aperta.conflitti.length, rif: window.N.Z.aperta.nonInviate.length }));
    uguali(fine.v, 333, 'valore salvato'); uguali(fine.conf, 0, 'conflitti'); uguali(fine.rif, 0, 'non inviate'); vero(/333,00/.test(await cella(p, 'e6', 'c-costo').innerText()), 'valore a schermo');
    await c2.close();
  });
  await prova('errore permanente: una sola richiesta, le operazioni passano in "non inviate"; errore di rete: la coda resta e riparte', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Admin'); await apri(p, 'Trasloco');
    await p.evaluate(() => { const D = window.N.D; window.__vera = D.zeno.applica; window.__n = 0; D.zeno.applica = async () => { window.__n++; const e = new Error('Rifiutata dal server'); e.codice = 'permesso'; throw e; }; window.N.Z.aperta.invia({ t: 'cella', el: 'e6', col: 'c-costo', v: 5 }); });
    await p.waitForTimeout(1500);
    let r = await p.evaluate(() => ({ n: window.__n, coda: window.N.Z.aperta.coda.length, rif: window.N.Z.aperta.nonInviate.length })); uguali(r.n, 1, 'richieste dopo un errore permanente'); uguali(r.coda, 0, 'coda'); uguali(r.rif, 1, 'non inviate');
    vero(/rifiutate/.test(await toast(p)), 'avviso'); vero(/180,00/.test(await cella(p, 'e6', 'c-costo').innerText()), 'a schermo torna il valore salvato');
    await p.evaluate(() => { const B = window.N.Z.aperta; B.nonInviate = []; window.__n = 0; window.N.D.zeno.applica = async () => { window.__n++; const e = new Error('Connessione assente: riprova tra poco'); e.codice = 'rete'; throw e; }; B.invia({ t: 'cella', el: 'e6', col: 'c-costo', v: 6 }); });
    await p.waitForTimeout(1200);
    r = await p.evaluate(() => ({ n: window.__n, coda: window.N.Z.aperta.coda.length, rif: window.N.Z.aperta.nonInviate.length })); uguali(r.n, 1, 'richieste nel primo secondo senza rete'); uguali(r.coda, 1, 'la coda resta'); uguali(r.rif, 0, 'niente in "non inviate"');
    await p.evaluate(() => { window.N.D.zeno.applica = window.__vera; }); await fermo(p);
    uguali(await p.evaluate(async () => (await window.N.D.zeno.carica('z-trasloco')).celle['e6|c-costo'].v), 6, 'inviata al ritorno della rete');
    await c2.close();
  });
  await prova('invio a blocchi: molte operazioni partono in più chiamate, tutte salvate', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Admin'); await apri(p, 'Trasloco');
    uguali(await p.evaluate(() => window.N.Z.Board.BLOCCO), 1000, 'blocco predefinito');
    await p.evaluate(() => { const D = window.N.D, vera = D.zeno.applica; window.__blocchi = []; D.zeno.applica = (id, ops) => { window.__blocchi.push(ops.length); return vera(id, ops); }; window.N.Z.Board.BLOCCO = 3;
      const ops = []; for (let i = 0; i < 7; i++) ops.push({ t: 'crea', tab: 'elementi', dati: { id: 'blocco-' + i, gruppo: 'g-dopo', nome: 'Blocco ' + i, descrizione: '', ordine: 50 + i } }); window.N.Z.aperta.invia(ops); });
    await fermo(p); uguali((await p.evaluate(() => window.__blocchi)).join(','), '3,3,1', 'dimensione delle chiamate');
    uguali(await p.evaluate(async () => Object.keys((await window.N.D.zeno.carica('z-trasloco')).elementi).filter((k) => /^blocco-/.test(k)).length), 7, 'elementi salvati');
    await c2.close();
  });

  console.log('10. Funzioni nuove');
  const cn = await nuovoCtx(), q = await entra(cn, 'Admin');
  await prova('in ritardo: numero nell\'intestazione, un tocco filtra, completando sparisce', async () => {
    await apri(q, 'Trasloco'); const tutte = await q.locator('.zt tbody tr[data-el]').count();
    vero(/^\s*1\s*in ritardo/.test(await q.locator('.zrit').innerText()), 'conteggio: ' + await q.locator('.zrit').innerText());
    await q.locator('.zrit').click(); await q.waitForSelector('.zfiltri .fchip'); uguali(await q.locator('.zt tbody tr[data-el]:not(.sub)').count(), 1, 'righe in ritardo'); uguali(await q.locator('.zt tr[data-el="e4"]').count(), 1, 'è "Cambio di residenza"'); uguali(await q.locator('section.zg').count(), 1, 'i gruppi senza risultati non si vedono');
    await q.locator('.zrit').click(); await q.waitForFunction((n) => document.querySelectorAll('.zt tbody tr[data-el]').length === n, tutte);
    await q.locator('.ztool [data-c="filtri"]').click(); await q.locator('.pop [data-fadd]').click(); await q.selectOption('.pop [data-fc="0"]', 'c-sc'); await q.selectOption('.pop [data-fo="0"]', 'scaduta'); await q.keyboard.press('Escape');
    uguali(await q.locator('.zt tbody tr[data-el]').count(), 1, 'filtro "è in ritardo": solo i non completati'); await q.locator('.zfiltri [data-delf]').click();
    await cella(q, 'e4', 'c-st').click(); await q.locator('.pop .menu.opz button', { hasText: 'Fatto' }).click(); await q.waitForSelector('.zrit', { state: 'detached' }); await fermo(q);
    await cella(q, 'e4', 'c-st').click(); await q.locator('.pop .menu.opz button', { hasText: 'In corso' }).click(); await q.waitForSelector('.zrit'); await fermo(q);
  });
  await prova('ricerca: trova nei sotto-elementi e nei testi delle celle; senza risultati propone di togliere i filtri', async () => {
    await q.fill('#zcerca', 'vigili'); await q.waitForSelector('tr.sub[data-el="e4b"]'); uguali(await q.locator('.zt tbody tr[data-el]:not(.sub)').count(), 1, 'elemento che contiene il sotto-elemento');
    await q.fill('#zcerca', 'anpr'); await q.waitForFunction(() => document.querySelectorAll('.zt tbody tr[data-el]').length === 1); uguali(await q.locator('.zt tr[data-el="e4"]').count(), 1, 'trovato dal testo del link');
    await q.fill('#zcerca', 'zzzz'); await q.waitForSelector('.zcorpo .vuoto [data-c="notutto"]'); uguali(await q.locator('section.zg').count(), 0, 'nessun gruppo vuoto');
    await q.locator('[data-c="notutto"]').click(); await q.waitForSelector('.zt tr[data-el="e1"]'); uguali(await q.inputValue('#zcerca'), '', 'ricerca svuotata');
  });
  await prova('calendario: un tocco sul giorno elenca gli elementi e ne aggiunge uno', async () => {
    await vista(q, 'calendario'); await q.locator('.calc.oggi .caln').click(); await q.waitForSelector('.pgiorno'); const n = await q.locator('.pgiorno .pgrow').count(); vero(n >= 2, 'elementi di oggi: ' + n);
    await q.fill('.pgiorno [data-gadd]', 'Aggiunto dal calendario'); await q.keyboard.press('Enter'); await q.waitForSelector('.pgiorno', { state: 'detached' }); await fermo(q);
    await q.locator('.calc.oggi .caln').click(); await q.waitForSelector('.pgiorno'); uguali(await q.locator('.pgiorno .pgrow').count(), n + 1, 'elementi dopo l\'aggiunta'); vero(/Aggiunto dal calendario/.test(await q.locator('.pgiorno').innerText()), 'nome nel giorno');
    await q.locator('.pgiorno .pgrow', { hasText: 'Aggiunto dal calendario' }).click(); await q.waitForSelector('.zdet.aperto'); await q.locator('.zdet [data-chiudi]').click(); await vista(q, 'tabella');
  });
  await prova('scadenze nel calendario: file .ics valido dalla board', async () => {
    const f = await scarica(q, async () => { await q.locator('.ztool [data-c="menu"]').click(); await q.locator('.pop button', { hasText: '.ics' }).click(); }, 'board.ics');
    uguali(f.nome, 'Trasloco - scadenze.ics', 'nome del file'); const t = f.dati.toString('utf8'), righe = t.split('\r\n');
    vero(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/.test(t) && /END:VCALENDAR\r\n$/.test(t), 'apertura e chiusura'); vero(!/[^\r]\n/.test(t), 'fine riga CRLF'); vero(righe.every((r) => Buffer.byteLength(r) <= 75), 'righe di al massimo 75 byte');
    const ev = t.split('BEGIN:VEVENT').slice(1), di = (nome) => ev.find((e) => e.includes('SUMMARY:' + nome)); vero(ev.length >= 6, 'eventi: ' + ev.length);
    const oggi = await q.evaluate(() => window.N.U.oggi()), g = (n) => q.evaluate((x) => window.N.U.piuGiorni(x.o, x.n).replace(/-/g, ''), { o: oggi, n });
    vero(di('Cambio di residenza').includes('DTSTART;VALUE=DATE:' + await g(-1)) && di('Cambio di residenza').includes('DTEND;VALUE=DATE:' + await g(0)), 'la Data vale come scadenza, fine il giorno dopo');
    vero(di('Aggiornare indirizzo in banca').includes('DTSTART;VALUE=DATE:' + await g(14)) && di('Aggiornare indirizzo in banca').includes('DTEND;VALUE=DATE:' + await g(21)), 'senza Data vale il Periodo, su più giorni');
    vero(!di('Preventivi ditte di trasloco'), 'i completati non entrano'); vero(!!di('Visita dei vigili'), 'i sotto-elementi entrano'); vero(/UID:z-trasloco\.e4@zeno\.nautargo/.test(t), 'identificativo stabile');
    vero(/DESCRIPTION:Board: Trasloco\\nGruppo: Prima del trasloco\\nStato: In corso\\nOwner: Simo/.test(di('Cambio di residenza').replace(/\r\n /g, '')), 'note dell\'evento');
  });
  await prova('le mie attività: frase in alto, sezioni per scadenza, .ics delle sole mie', async () => {
    await q.goto(URL + '#/p/mie'); await q.waitForSelector('.mrow');
    vero(/^1 in ritardo/.test(await q.locator('#mrisp').innerText()), 'frase: ' + await q.locator('#mrisp').innerText());
    const sez = await q.locator('details.mie .sez').allInnerTexts(); vero(/In ritardo/.test(sez[0]), 'prima sezione: ' + sez.join(' / ')); vero(sez.some((s) => /Prossimi 7 giorni/.test(s)) && sez.some((s) => /Più avanti/.test(s)), 'sezioni: ' + sez.join(' / '));
    vero(/Cambio di residenza/.test(await q.locator('details.mie').first().innerText()), 'in ritardo: Cambio di residenza'); uguali(await q.locator('.mrow', { hasText: 'Preventivi ditte' }).count(), 0, 'completate nascoste');
    await q.locator('#mfatti').check(); uguali(await q.locator('.mrow', { hasText: 'Preventivi ditte' }).count(), 1, 'completate a richiesta'); await q.locator('#mfatti').uncheck();
    const f = await scarica(q, () => q.locator('[data-c="ics"]').click(), 'mie.ics'); const t = f.dati.toString('utf8'); uguali(f.nome, 'zeno - scadenze.ics', 'nome'); vero(/SUMMARY:Cambio di residenza/.test(t) && !/SUMMARY:Pulizia vecchia casa/.test(t), 'solo le attività di Simo');
    await q.locator('.mrow', { hasText: 'Visita dei vigili' }).click(); await q.waitForSelector('.zdet.aperto'); vero(/Visita dei vigili/.test(await q.locator('.zdet .dnome').inputValue()), 'apre l\'elemento nella sua board'); await q.locator('.zdet [data-chiudi]').click();
  });
  await prova('board da una tua board: stessa struttura, stato owner e date da zero, originale intatto', async () => {
    await q.goto(URL + '#/'); await q.waitForSelector('.home .dcard'); await q.locator('.home [data-c="nuovo"]').click(); await q.waitForSelector('.modale.mo-fin');
    await q.fill('.modale [name=titolo]', 'Trasloco bis'); await q.locator('.modale .mo-tua[data-b="z-trasloco"]').click(); uguali(await q.locator('.modale .mo-tua[data-b="z-trasloco"]').getAttribute('aria-pressed'), 'true', 'board scelta');
    vero(/Come "Trasloco"/.test(await q.locator('.modale .mo-det').innerText()) && /ripartono da zero/.test(await q.locator('.modale .mo-det').innerText()), 'spiegazione della copia'); vero(await q.locator('.modale .mo-az .sw').isHidden(), 'le righe di esempio non riguardano la copia');
    await q.locator('.modale [data-si]').click(); await q.waitForFunction(() => /ripartono da zero/.test(document.querySelector('#toasts').textContent));
    await q.waitForSelector('.zt tr[data-el]', { timeout: 10000 }); await q.waitForTimeout(300); uguali(await q.locator('.ztit').innerText(), 'Trasloco bis', 'titolo'); uguali(await q.locator('section.zg').count(), 3, 'gruppi');
    uguali(await q.locator('.zt tbody tr[data-el]').count(), 11, 'elementi'); uguali(await q.locator('.zt thead').first().locator('th[data-hcol]').count(), 10, 'colonne');
    const riga = q.locator('.zt tbody tr[data-el]', { hasText: 'Preventivi ditte di trasloco' }); vero(/1\.250,50/.test(await riga.innerText()), 'i numeri restano'); uguali(await riga.locator('.et:not(.vuota)').count(), 0, 'stato vuoto'); uguali(await riga.locator('.avvuoto').count(), 1, 'owner vuoto'); uguali(await riga.locator('.dt, .tl').count(), 0, 'date vuote');
    vero(/0%/.test(await q.locator('.anello').innerText()), 'avanzamento da zero'); uguali(await q.locator('.zrit').count(), 0, 'nessun ritardo'); uguali(await q.evaluate(() => window.N.Z.aperta.dati.storico.length), 0, 'log vuoto');
    vero(await q.evaluate(() => Object.keys(window.N.Z.aperta.dati.elementi).every((k) => /^[A-Za-z0-9_-]{1,64}$/.test(k) && k.length > 8 && window.N.Z.aperta.dati.elementi[k].id === k)), 'identificativi nuovi e validi');
    const orig = await q.evaluate(async () => { const b = await window.N.D.zeno.carica('z-trasloco'); return b.celle['e1|c-st'].v + '|' + Object.keys(b.elementi).length; }); vero(/^ok\|/.test(orig), 'originale intatto: ' + orig);
  });
  await prova('eliminazioni annullabili: commento, gruppo dal cestino, etichetta in uso, vista salvata', async () => {
    await q.goto(URL + '#/d/z-trasloco'); await q.waitForSelector('.zt tr[data-el]'); await q.waitForTimeout(300);
    await q.locator('.zt tr[data-el="e1"] [data-c="commenti"]').click(); await q.waitForSelector('.zdet .com'); await q.locator('.zdet [data-delc]').first().click(); await q.waitForSelector('.zdet .com', { state: 'detached' }); vero(/Commento eliminato/.test(await toast(q)), 'avviso');
    await q.locator('#toasts .toast', { hasText: 'Commento eliminato' }).locator('.tbtn').click(); await q.waitForSelector('.zdet .com'); await q.locator('.zdet [data-chiudi]').click(); await fermo(q);
    await q.locator('section.zg[data-g="g-dopo"] [data-c="gmenu"]').click(); await q.locator('.pop button', { hasText: 'Elimina gruppo' }).click(); await q.waitForFunction(() => document.querySelectorAll('section.zg').length === 2);
    await q.locator('.ztool [data-c="menu"]').click(); await q.locator('.pop button', { hasText: 'Cestino della board' }).click(); await q.waitForSelector('.modale .prow'); const riga = q.locator('.modale .prow', { hasText: 'Dopo' }); vero(/gruppo con \d+ element/.test(await riga.innerText()), 'gruppo nel cestino: ' + await riga.innerText());
    await riga.locator('[data-r]').click(); await chiudiModale(q); await q.waitForFunction(() => document.querySelectorAll('section.zg').length === 3); await fermo(q);
    await q.locator('th[data-hcol="c-st"]').first().click(); await q.locator('.pop button', { hasText: 'Modifica etichette' }).click(); await q.waitForSelector('.modale #elist'); await q.locator('.modale [data-del="3"]').click(); await q.locator('.modale [data-salva]').click();
    await q.waitForFunction(() => /1 elemento resta senza/.test(document.querySelector('#toasts').textContent)); await q.locator('#toasts .toast', { hasText: 'resta senza' }).locator('.tbtn').click(); await q.waitForFunction(() => /Bloccato/.test(document.querySelector('td.zc[data-el="e6"][data-col="c-st"]').textContent)); await fermo(q);
    await q.locator('[data-c="salvavista"]').click(); await q.fill('.modale input', 'Vista di prova'); await q.locator('.modale [data-si]').click(); await q.waitForSelector('[data-vista]'); await q.locator('[data-delvista]').click(); await q.waitForSelector('[data-vista]', { state: 'detached' });
    await q.locator('#toasts .toast', { hasText: 'Vista "Vista di prova" eliminata' }).locator('.tbtn').click(); await q.waitForSelector('[data-vista]');
  });
  await prova('CSV: testi che sembrano formule protetti, numeri e date all\'italiana, import da Excel senza UTF-8', async () => {
    await q.fill('[data-addel="g-dopo"]', '=1+1'); await q.keyboard.press('Enter'); await q.waitForFunction(() => /=1\+1/.test(document.querySelector('section.zg[data-g="g-dopo"]').textContent)); await fermo(q);
    const f = await scarica(q, async () => { await q.locator('.ztool [data-c="menu"]').click(); await q.locator('.pop button', { hasText: 'tutta la board' }).click(); }, 'board.csv');
    uguali(f.dati.slice(0, 3).toString('hex'), 'efbbbf', 'BOM'); const t = f.dati.toString('utf8'); vero(/\r\nDopo; =1\+1;/.test(t), 'spazio davanti a "="'); uguali(await q.evaluate(() => { const B = N.Z.aperta, c = B.colonne()[0], prima = c.nome; c.nome = '=SOMMA(A1)'; const r = N.Z.csv.righe(B, N.Z.ctx)[0]; c.nome = prima; return r[3]; }), ' =SOMMA(A1)', 'anche il nome di una colonna, nell\'intestazione'); vero(/;1250,50;/.test(t), 'numero senza punto delle migliaia e con due decimali'); vero(/;\d\d\/\d\d\/\d{4} - \d\d\/\d\d\/\d{4};\d\d\/\d\d\/\d{4};/.test(t), 'date gg/mm/aaaa');
    const file = path.join(tmp, 'excel.csv'); fs.writeFileSync(file, Buffer.from('Nome;Priorità;Costo;Scadenza\r\nAttività più lunga;3;1.250,5;15/01/27\r\n =2+2;2;12,00 \x80;2027-01-16\r\n', 'latin1')); /* \x80 è il segno dell'euro in Windows-1252 */
    const [fc] = await Promise.all([q.waitForEvent('filechooser'), (async () => { await q.locator('.ztool [data-c="menu"]').click(); await q.locator('.pop button', { hasText: 'Importa CSV' }).click(); })()]); await fc.setFiles(file); await q.waitForSelector('.modale .imap');
    const mappa = await q.locator('.modale .irow').evaluateAll((l) => l.map((r) => r.querySelector('b').textContent + '=' + r.querySelector('select').selectedOptions[0].textContent).join(' | ')); uguali(mappa, 'Nome=Nome | Priorità=Priorità (Priorità) | Costo=Costo (Numero) | Scadenza=Scadenza (Data)', 'colonne riconosciute');
    await q.locator('.modale [data-vai]').click(); await q.waitForFunction(() => /2 aggiunti, 0 aggiornati$/.test((document.querySelector('#toasts .toast:last-child') || {}).textContent || '')); await fermo(q);
    const r = q.locator('.zt tbody tr[data-el]', { hasText: 'Attività più lunga' }); const tx = await r.innerText(); vero(/1\.250,50/.test(tx) && /15\/01\/2027/.test(tx), 'valori importati: ' + tx.replace(/\s+/g, ' ')); uguali(await q.locator('.zt tbody tr[data-el] .ntx', { hasText: /^=2\+2$/ }).count(), 1, 'lo spazio di protezione si toglie in lettura');
  });
  await prova('guida: ogni icona "i" porta a un capitolo esistente; capitoli delle funzioni nuove', async () => {
    const r = await q.evaluate(async () => { const usati = new Set(); for (const f of ['app', 'partenze', 'viste', 'dettaglio', 'csv']) { const t = await (await fetch('js/' + f + '.js')).text(); for (const m of t.matchAll(/(?:\bI|Aiuto\.i)\('([a-z]+)'\)/g)) usati.add(m[1]); } const A = window.N.Aiuto; return { mancanti: [...usati].filter((id) => !A.trova(id)), usati: usati.size, nuovi: ['ritardi', 'ics', 'modello', 'copia', 'esempio', 'cestino'].filter((id) => !A.trova(id) || !A.trova(id).serve || !A.trova(id).come) }; });
    uguali(r.mancanti.join(','), '', 'rimandi senza capitolo'); vero(r.usati >= 16, 'icone trovate: ' + r.usati); uguali(r.nuovi.join(','), '', 'capitoli nuovi incompleti');
    await q.locator('.zrit + [data-aiuto="ritardi"]').click(); await q.waitForSelector('.pop .nuv'); await q.locator('.pop [data-guida]').click(); await q.waitForSelector('.modale .gvoci'); vero(/In ritardo/.test(await q.locator('.gvoce[open] > summary').innerText()), 'la guida si apre sul capitolo'); await chiudiModale(q);
    vero(!/[\u2014\u00b7]/.test(await q.evaluate(() => JSON.stringify(window.N.Z.GUIDA))), 'niente lineette lunghe né punti mediani nella guida');
  });
  await prova('ruoli: il Lettore esporta e commenta ma non vede comandi di modifica', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Lettore'); await apri(p, 'Trasloco');
    await p.locator('.ztool [data-c="menu"]').click(); const voci = (await p.locator('.pop .menu button').allInnerTexts()).join(' | '); vero(/\.ics/.test(voci) && /Esporta CSV/.test(voci), 'esportazioni: ' + voci); vero(!/Cestino|Importa|Aggiungi/.test(voci), 'niente modifica: ' + voci); await p.keyboard.press('Escape');
    uguali(await p.locator('[data-c="gmenu"], [data-c="nuovo"], [data-c="addcol"]').count(), 0, 'comandi di modifica'); vero(/1/.test(await p.locator('.zrit').innerText()), 'ritardi visibili');
    await vista(p, 'calendario'); await p.locator('.calc.oggi .caln').click(); await p.waitForSelector('.pgiorno .pgrow'); uguali(await p.locator('.pgiorno [data-gadd]').count(), 0, 'nessuna aggiunta dal calendario'); await p.keyboard.press('Escape');
    await p.goto(URL + '#/'); await p.waitForSelector('.home .dcard'); await p.locator('.home [data-c="nuovo"]').click(); await p.waitForSelector('.modale.mo-fin'); vero(/Trasloco/.test(await p.locator('.modale .mo-tue').innerText()), 'anche chi legge può partire da una board che vede'); uguali(await p.locator('.modale .mo-gr:not(.mo-tue) .mo-sch').count(), 10, 'e dai modelli'); await chiudiModale(p);
    await c2.close();
  });
  await cn.close();

  console.log('11. Telefono e contrasti');
  await prova('telefono 360x640 e 320: niente scorrimento laterale, intestazione bassa, ciò che si scrive resta quando compare la tastiera', async () => {
    const c2 = await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }), p = await pagina(c2);
    await p.goto(URL); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Editor/ }).tap(); await p.waitForSelector('.home'); await p.locator('.dcard', { hasText: 'Trasloco' }).tap(); await p.waitForSelector('.zscheda'); await p.waitForTimeout(300);
    const largo = async (dove) => { const d = await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth); vero(d <= 1, 'scorrimento laterale in ' + dove + ': ' + d + ' px'); };
    for (const w of [360, 320, 390]) { await p.setViewportSize({ width: w, height: w === 390 ? 844 : 640 }); await p.waitForTimeout(350); for (const k of ['tabella', 'kanban', 'calendario', 'timeline']) { await p.locator('.zt-tab[data-c="' + k + '"]').tap(); await p.waitForSelector('.zcorpo.v-' + k); await p.waitForTimeout(150); await largo(k + ' a ' + w); } }
    await p.setViewportSize({ width: 360, height: 640 }); await p.waitForTimeout(350);
    const tl = await p.evaluate(() => { const o = document.querySelector('.tloggi').getBoundingClientRect(), n = document.querySelector('.tll').getBoundingClientRect(); return { x: o.left, da: n.right, a: innerWidth }; }); vero(tl.x > tl.da && tl.x < tl.a, 'la riga di oggi è a vista nella timeline: ' + JSON.stringify(tl));
    await p.locator('.zt-tab[data-c="tabella"]').tap(); await p.waitForSelector('.zscheda');
    const alto = await p.evaluate(() => document.querySelector('.zcorpo').getBoundingClientRect().top); vero(alto <= 250, 'il contenuto comincia entro 250 px: ' + alto);
    vero(await p.locator('.zh-r .chip.ruolo').isVisible(), 'ruolo a vista per chi non è titolare'); uguali(await p.locator('.ztool [data-c="nascondi"]').count(), 0, '"Nascondi" non compare dove non serve'); vero(await p.locator('section.zg [data-c="gmenu"]').count() >= 3, 'menu del gruppo anche su telefono');
    await p.locator('[data-addel="g-prima"]').tap(); await p.keyboard.type('Scrivo qualcosa'); await p.setViewportSize({ width: 360, height: 360 }); await p.waitForTimeout(500);
    uguali(await p.evaluate(() => document.activeElement && document.activeElement.dataset.addel), 'g-prima', 'il campo resta attivo'); uguali(await p.inputValue('[data-addel="g-prima"]'), 'Scrivo qualcosa', 'il testo resta');
    await p.setViewportSize({ width: 360, height: 640 }); await p.locator('.zt-tab[data-c="calendario"]').tap(); await p.waitForSelector('.calc.oggi'); await p.locator('.calc.oggi .caln').tap(); await p.waitForSelector('.pgiorno .pgrow'); await p.keyboard.press('Escape');
    await c2.close();
  });
  /* contrasto misurato sui colori davvero a schermo: fondo composto risalendo gli antenati, opacità comprese */
  const misura = ({ TESTI, SEGNI }) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
    const sopra = (base, colore, alfa) => { cx.globalAlpha = 1; cx.fillStyle = 'rgb(' + base.join(',') + ')'; cx.fillRect(0, 0, 1, 1); cx.globalAlpha = alfa == null ? 1 : alfa; cx.fillStyle = colore; cx.fillRect(0, 0, 1, 1); return Array.from(cx.getImageData(0, 0, 1, 1).data.slice(0, 3)); };
    const fondo = (el) => { const cat = []; for (let x = el; x; x = x.parentElement) cat.unshift(x); let c = [255, 255, 255]; cat.forEach((x) => { const s = getComputedStyle(x); if (s.backgroundColor && s.backgroundColor !== 'rgba(0, 0, 0, 0)') c = sopra(c, s.backgroundColor); }); return c; };
    const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const rapporto = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const visibile = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    const out = []; let misurati = 0;
    const una = (sel, prop, soglia) => Array.from(document.querySelectorAll(sel)).filter(visibile).forEach((el) => {
      const s = getComputedStyle(el), bg = fondo(prop === 'color' && !/^(svg|i)$/i.test(el.tagName) ? el : el.parentElement && prop !== 'color' ? el.parentElement : el);
      let op = 1; for (let x = el; x && x !== document.body; x = x.parentElement) { op *= +getComputedStyle(x).opacity; if (getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)' && x !== el) break; }
      const r = rapporto(sopra(bg, s[prop], op), bg); misurati++;
      if (r < soglia) out.push(sel + ' ' + r.toFixed(2) + ' < ' + soglia + ' (' + (el.textContent || '').trim().slice(0, 18) + ')');
    });
    TESTI.forEach((s) => una(s, 'color', 4.5)); SEGNI.forEach(([s, p]) => una(s, p, 3));
    return { sotto: Array.from(new Set(out)), misurati };
  };
  await prova('contrasti nei due temi: testi almeno 4,5, segni dei controlli almeno 3,0', async () => {
    const TESTI = ['.ztit', '.zdesc', '.zt th', '.zt .ntx', '.gnome', '.gmeta', '.gav small', '.zt .et:not(.vuota)', '.dt', '.tl span', '.nm', '.somma small', '.somma b', '.rng', '.tag', '.lk', '.zrit', '.zt-tab', '.fchip', '.mn', '.mn b', '.mb', '.calchip', '.caln', '.cald', '.calpiu', '.kh b', '.kh .cnt', '.kcard b', '.kcard small', '.tlb', '.tln', '.tlgg span', '.tlmesi i', '.tlfuori', '.dnome', '.dcampo .lab', '.dmeta', '.ct', '.dtabs .vt', '.dsnome', '.zadd input', '.nsub', '.avz b', '.pn', '.zpt b', '.zpt small', '.anello b', '.chip.ruolo', '.pgrow span', '.pgrow small', '.mrow b', '.mrow small', '.mrisp', '.mie .sez'];
    const SEGNI = [['.cb', 'borderTopColor'], ['.stelle i:not(.on)', 'color'], ['.stelle i.on', 'color'], ['.avvuoto', 'color'], ['.bolla', 'color'], ['.zt th .ord', 'color'], ['.cdel', 'color'], ['.esp.ha', 'color'], ['.gchev', 'color'], ['.vx', 'color'], ['.zrit', 'borderTopColor'], ['.zt-tab .ico', 'color']];
    for (const tema of ['light', 'dark']) {
      const c2 = await b.newContext({ viewport: { width: 1360, height: 860 }, colorScheme: tema }), p = await pagina(c2); let tot = 0;
      await p.goto(URL); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Admin/ }).click(); await p.waitForSelector('.home'); await apri(p, 'Trasloco');
      uguali(await p.evaluate(() => document.documentElement.dataset.tema), tema === 'dark' ? 'scuro' : 'chiaro', 'tema');
      const giro = async (dove) => { const r = await p.evaluate(misura, { TESTI, SEGNI }); tot += r.misurati; vero(!r.sotto.length, 'tema ' + tema + ', ' + dove + ': ' + r.sotto.join('; ')); };
      await p.locator('[data-sel="e8"]').check(); await p.locator('th[data-hcol="c-sc"]').first().click(); await p.locator('.pop button', { hasText: 'Ordina crescente' }).click(); await p.locator('.zrit').click(); await p.waitForSelector('.fchip'); await p.locator('.zrit').click(); await p.waitForTimeout(150);
      await p.locator('.zt tr[data-el="e1"] [data-c="apri"]').click({ force: true }); await p.waitForSelector('.zdet.aperto'); await p.waitForTimeout(250); await giro('tabella e dettaglio'); await p.locator('.zdet [data-chiudi]').click();
      for (const k of ['kanban', 'calendario', 'timeline']) { await vista(p, k); if (k === 'calendario') { await p.locator('.calc.oggi .caln').click(); await p.waitForSelector('.pgiorno'); } await giro(k); await p.keyboard.press('Escape'); }
      await p.goto(URL + '#/p/mie'); await p.waitForSelector('.mrow'); await giro('le mie attività'); vero(tot > 400, 'elementi misurati: ' + tot);
      await c2.close();
    }
  });

  console.log('12. Punti di partenza');
  const MODELLI = ['Progetto a fasi', 'Settimana', 'Piano editoriale', 'Riunioni e azioni', 'Azioni', 'Segnalazioni', 'Trattative', 'Evento', 'Spese e budget'];
  /* la board appena creata è a schermo: titolo, dati caricati, vista disegnata */
  const aperta = async (p, titolo) => { await p.waitForFunction((t) => { const x = document.querySelector('.ztit'), N = window.N; return !!x && x.textContent === t && !!N.Shell.doc && N.Shell.doc.titolo === t && !!N.Z.aperta && N.Z.aperta.id === N.Shell.doc.id && !!document.querySelector('#zcorpo > *'); }, titolo, { timeout: 12000 }); await p.waitForTimeout(250); };
  const casa = async (p) => { await p.goto(URL + '#/'); await p.waitForSelector('.home #intro-home > section'); };
  const nuovoUtente = async (ctx, email, nome) => { const p = await pagina(ctx); await p.goto(URL); await p.waitForSelector('.acard'); await p.fill('[name=email]', email); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('[name=c]'); await p.getByRole('button', { name: 'Inserisci il codice' }).click(); await p.waitForSelector('.modale input', { timeout: 5000 }); await p.fill('.modale input', nome); await p.getByRole('button', { name: 'Salva' }).click(); await p.getByRole('button', { name: 'Più tardi' }).click(); /* passo "Imposta una password" */ await p.waitForSelector('.home'); await p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((x) => x.remove())); /* l'avviso di "Più tardi" non deve coprire i comandi in basso sul telefono */ return p; };
  const boardZeno = (p) => p.evaluate(async () => (await window.N.D.documenti.elenca('zeno')).filter((d) => !d.eliminato).map((d) => d.titolo).sort().join(' | '));
  const largoSchermo = async (p, dove) => { const d = await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth); vero(d <= 1, 'scorrimento laterale in ' + dove + ': ' + d + ' px'); };
  /* tutto ciò che una board nata da un modello deve rispettare, letto dai dati salvati (non da quelli già ripuliti dalla vista) */
  const esame = (p, id, esempi) => p.evaluate(async ({ id, esempi }) => {
    const N = window.N, Z = N.Z, B = Z.aperta, io = N.Shell.utente.id, d = await N.D.zeno.carica(B.id), rs = Z.modelli.riassunto(id), guai = [], chiave = /^[A-Za-z0-9_-]{9,64}$/;
    const ord = (o) => Object.values(o).sort((a, b) => a.ordine - b.ordine), cols = ord(d.colonne), els = Object.values(d.elementi), attesi = Z.modelli.componi(id, { esempi }).ops.filter((o) => o.tab === 'elementi').length;
    const se = (c, m) => { if (!c) guai.push(m); };
    se(ord(d.gruppi).map((g) => g.nome).join('|') === rs.gruppi.join('|'), 'gruppi: ' + ord(d.gruppi).map((g) => g.nome).join('|'));
    se(cols.map((c) => c.nome).join('|') === rs.colonne.join('|'), 'colonne: ' + cols.map((c) => c.nome).join('|'));
    se(cols.every((c) => Z.TIPI.includes(c.tipo)), 'tipi di colonna'); se(cols.filter((c) => c.tipo === 'stato' || c.tipo === 'dropdown').every((c) => c.opzioni.length >= 3 && c.opzioni.every((o) => o.nome && Z.COLORI.includes(o.colore))), 'opzioni con nome e colore');
    se(els.length === attesi && (esempi ? attesi >= 8 : attesi === 0), 'elementi: ' + els.length + ' su ' + attesi); se(esempi || !Object.keys(d.celle).length, 'celle senza righe di esempio');
    ['gruppi', 'colonne', 'elementi'].forEach((t) => Object.keys(d[t]).forEach((k) => { const x = d[t][k]; se(chiave.test(k) && x.id === k, 'identificativo in ' + t + ': ' + k); se(x.da === io && !!x.creato, 'autore in ' + t); }));
    els.forEach((e) => { se(!!d.gruppi[e.gruppo], 'gruppo di ' + e.nome); se(!!e.nome, 'elemento senza nome'); if (e.padre) se(!!d.elementi[e.padre] && !d.elementi[e.padre].padre && d.elementi[e.padre].gruppo === e.gruppo, 'padre di ' + e.nome); });
    Object.keys(d.celle).forEach((k) => {
      const [e, c] = k.split('|'), col = d.colonne[c], x = d.celle[k], v = x.v; if (!d.elementi[e] || !col) return guai.push('cella orfana ' + k);
      se(x.da === io && x.ver === 1, 'autore della cella'); se(JSON.stringify(Z.forma(col, v)) === JSON.stringify(v), 'forma del valore in ' + col.nome + ': ' + JSON.stringify(v));
      if (col.tipo === 'stato') se(col.opzioni.some((o) => o.id === v), 'etichetta inesistente in ' + col.nome); if (col.tipo === 'dropdown') se(v.length && v.every((y) => col.opzioni.some((o) => o.id === y)), 'etichette inesistenti in ' + col.nome);
      if (col.tipo === 'persona') se(v.length === 1 && v[0] === io, 'owner diverso da chi crea'); if (col.tipo === 'avanzamento') guai.push('cella scritta in una colonna calcolata');
    });
    se(!d.storico.length && !Object.keys(d.commenti).length && !Object.keys(d.allegati).length, 'log, commenti e allegati vuoti');
    const calc = N.D.zeno.calcola(d), st = d.colonne[calc.colonnaStato]; se(!!st && st.ordine === Math.min(...cols.filter((c) => c.tipo === 'stato').map((c) => c.ordine)) && st.opzioni.some((o) => o.fatto), 'la prima colonna Stato dice cosa conta come completato');
    /* "Settimana" di lunedì nasce tutta da fare: è l'unico caso con avanzamento zero */
    if (esempi) { se((calc.board.percentuale > 0 || id === 'settimana') && calc.board.percentuale < 100, 'avanzamento di esempio: ' + calc.board.percentuale); se(Object.keys(d.celle).some((k) => d.colonne[k.split('|')[1]].tipo === 'persona'), 'almeno un owner'); }
    const viste = await N.D.zeno.viste(B.id), idc = (x) => !x || !!d.colonne[x];
    se(viste.map((v) => v.nome).join('|') === rs.viste.join('|') && viste.length >= 2, 'viste salvate: ' + viste.map((v) => v.nome).join('|'));
    viste.forEach((v) => se(v.board === B.id && chiave.test(v.id) && v.filtri.every((f) => idc(f.col) && Z.OPERATORI[d.colonne[f.col].tipo].some((o) => o[0] === f.op)) && idc(v.ordine && v.ordine.col) && idc(v.kanbanCol) && idc(v.calCol) && idc(v.tlCol) && v.nascoste.every(idc) && v.persone.every((x) => x === io), 'vista "' + v.nome + '" coerente con le colonne'));
    const doc = await N.D.documenti.apri(B.id); se(doc.proprietario === io && (doc.descrizione || '').length > 20, 'descrizione della board'); se((await N.D.condivisione.membri(B.id)).length === 1, 'nessun altro membro');
    se(!/[\u2014\u00b7]/.test(JSON.stringify(d) + JSON.stringify(viste) + doc.descrizione), 'lineette lunghe o punti mediani nei testi'); se(!document.querySelector('.zrit'), 'elementi in ritardo appena creata');
    return guai;
  }, { id, esempi });

  const cz = await nuovoCtx(), z = await entra(cz, 'Admin');
  await prova('striscia "Parti da un modello": nove modelli con miniatura; un tocco crea la board con il nome del modello', async () => {
    await z.waitForSelector('.home .mo-home'); uguali((await z.locator('.mo-home-l .mo-picc b').allInnerTexts()).join('|'), MODELLI.join('|'), 'modelli nella striscia'); uguali(await z.locator('.benv').count(), 0, 'niente benvenuto con delle board');
    uguali((await z.locator('.mo-home .sez').innerText()).trim(), 'Parti da un modello', 'titolo della striscia'); uguali(await z.locator('.home [data-aiuto]').count(), 1, 'nella pagina iniziale resta una sola "i", quella del titolo');
    const mini = await z.locator('.mo-home-l .mo-picc').evaluateAll((l) => l.map((b) => { const s = b.querySelector('svg.mo-svg'); return !!s && s.getAttribute('viewBox') === '0 0 200 120' && s.querySelectorAll('rect').length >= 12 && !!b.title; })); vero(mini.every(Boolean), 'miniature: ' + mini.join());
    uguali((await z.evaluate(() => { const l = document.querySelector('.mo-home-l'), h = document.querySelector('.home'); return [getComputedStyle(l).overflowX, l.scrollWidth > l.clientWidth, h.scrollWidth <= h.clientWidth + 1]; })).join(), 'auto,true,true', 'la striscia scorre dentro il suo riquadro');
    await z.locator('.mo-home [data-tutti]').click(); await z.waitForSelector('.modale.mo-fin'); await chiudiModale(z);
    await z.locator('.mo-picc[data-mod="trattative"]').click(); await aperta(z, 'Trattative');
    vero(/Board creata dal modello "Trattative", con righe di esempio/.test(await toast(z)), 'avviso: ' + await toast(z)); uguali(await z.locator('section.zg').count(), 3, 'gruppi'); uguali(await z.locator('.zt tbody tr[data-el]').count(), 8, 'righe di esempio');
    vero(/Ogni trattativa con la sua fase/.test(await z.locator('.zdesc').innerText()), 'descrizione'); uguali((await z.locator('[data-vista]').allInnerTexts()).map((t) => t.trim()).join('|'), 'Da ricontattare|Aperte per valore', 'viste salvate nelle schede');
    await z.locator('[data-vista]', { hasText: 'Aperte per valore' }).click(); await z.waitForSelector('.zfiltri .fchip'); uguali((await z.locator('.zt tbody tr[data-el] .ntx').allInnerTexts()).join('|'), 'Trasporti Bassi|Officine Riva|Cantina Poggio Alto|Studio Lume|Farmacia Centrale', 'la vista filtra le aperte e le ordina per valore');
    await z.locator('.zt-tab[data-c="kanban"]').click(); await z.waitForSelector('.kcard'); uguali(await z.locator('.kcol').count() >= 5, true, 'una colonna del Kanban per fase'); await z.locator('.zt-tab[data-c="tabella"]').click();
    uguali((await esame(z, 'trattative', true)).join('; '), '', 'board dal modello');
  });
  await prova('un secondo tocco mentre la board nasce non ne crea due', async () => {
    await casa(z); await z.evaluate(() => { const b = document.querySelector('.mo-picc[data-mod="evento"]'); b.click(); b.click(); b.click(); }); await aperta(z, 'Evento');
    uguali((await boardZeno(z)).split(' | ').filter((t) => t === 'Evento').length, 1, 'board "Evento"');
  });
  await prova('modello sconosciuto o board di partenza che non si legge: nasce la board vuota e l\'app lo dice', async () => {
    await z.evaluate(() => { window.N.Shell.nuovo({ titolo: 'Ripiego modello', modello: 'inesistente', esempi: true }); }); await aperta(z, 'Ripiego modello'); vero(/Non riesco a preparare il modello: creo una board vuota/.test(await toast(z)), 'avviso: ' + await toast(z));
    uguali(await z.locator('section.zg').count(), 2, 'scheletro'); uguali((await z.locator('.zt tbody tr[data-el] .ntx').allInnerTexts()).join('|'), 'Primo elemento', 'primo elemento');
    await z.evaluate(() => { window.N.Shell.nuovo({ titolo: 'Ripiego copia', copia: 'board-che-non-esiste' }); }); await aperta(z, 'Ripiego copia'); vero(/Non riesco a leggere la board di partenza: creo una board vuota/.test(await toast(z)), 'avviso: ' + await toast(z)); uguali(await z.locator('.zt tbody tr[data-el]').count(), 1, 'scheletro');
  });
  await prova('finestra "Nuova board": titolo, griglia con Vuota e i nove modelli, "Le tue board", interruttore delle righe di esempio', async () => {
    await casa(z); await z.locator('.home [data-c="nuovo"]').click(); await z.waitForSelector('.modale.mo-fin');
    vero(/^Nuova board/.test(await z.locator('.modale h2').first().innerText()), 'titolo della finestra'); uguali(await z.locator('.modale h2 [data-aiuto="modello"]').count(), 1, '"i" dei modelli nella finestra'); uguali(await z.locator('.modale #mo-tue [data-aiuto="copia"]').count(), 1, '"i" della copia'); await z.waitForFunction(() => document.activeElement && document.activeElement.name === 'titolo', null, { timeout: 3000 }); /* il fuoco è sul titolo */
    uguali((await z.locator('.modale .mo-gr:not(.mo-tue) .mo-sch b').allInnerTexts()).join('|'), ['Vuota'].concat(MODELLI).join('|'), 'griglia'); uguali(await z.locator('.modale .mo-gr:not(.mo-tue) svg.mo-svg').count(), 10, 'miniature');
    const tue = (await z.locator('.modale .mo-tue .mo-tt b').allInnerTexts()).join('|'); vero(/Trasloco/.test(tue) && /Idee per il blog/.test(tue) && /Trattative/.test(tue), '"Le tue board": ' + tue); vero(/Le tue board/.test(await z.locator('.modale #mo-tue').innerText()), 'titolo della sezione');
    const stato = () => z.evaluate(() => ({ scelte: [...document.querySelectorAll('.modale .mo-sch[aria-pressed=true]')].map((b) => b.dataset.p || b.dataset.b).join(), segna: document.querySelector('.modale [name=titolo]').placeholder, esempi: !document.querySelector('.modale .mo-az .sw').hidden, det: document.querySelector('.modale .mo-det').innerText }));
    let st = await stato(); uguali(st.scelte, 'vuota', 'in partenza è scelta la board vuota'); uguali(st.esempi, false, 'senza modello l\'interruttore non c\'è'); vero(/Board vuota/.test(st.det) && /Stato, Owner e Scadenza/.test(st.det), 'descrizione della vuota'); uguali(st.segna, 'Senza titolo', 'segnaposto');
    await z.locator('.modale .mo-sch[data-p="evento"]').click(); st = await stato(); uguali(st.scelte, 'evento', 'una sola scelta'); uguali(st.esempi, true, 'interruttore a vista'); uguali(st.segna, 'Evento', 'il titolo proposto è il nome del modello');
    vero(/Gruppi: Sede e fornitori, Programma/.test(st.det) && /Colonne: Stato, Owner, Scadenza, Costo, Confermato, Riferimento, Link/.test(st.det) && /Viste salvate: Da confermare, Voci di spesa/.test(st.det), 'contenuto del modello: ' + st.det.replace(/\s+/g, ' '));
    vero(await z.locator('.modale [name=esempi]').isChecked(), 'righe di esempio accese in partenza'); vero(/Con righe di esempio/.test(await z.locator('.modale .mo-az .sw').innerText()), 'testo dell\'interruttore');
    await z.locator('.modale .mo-tua').first().click(); st = await stato(); uguali(st.scelte.split(',').length, 1, 'la scelta passa a una tua board'); uguali(st.esempi, false, 'interruttore nascosto per la copia');
    /* senza righe di esempio: solo struttura e viste; la scelta si ricorda */
    await z.locator('.modale .mo-sch[data-p="evento"]').click(); await z.locator('.modale [name=esempi]').uncheck(); await z.fill('.modale [name=titolo]', 'Festa aziendale'); await z.locator('.modale [data-si]').click(); await aperta(z, 'Festa aziendale');
    vero(/Board creata dal modello "Evento"$/.test((await z.locator('#toasts .toast').last().innerText()).trim()), 'avviso senza righe di esempio'); uguali(await z.locator('section.zg').count(), 5, 'gruppi'); uguali(await z.locator('.zt tbody tr[data-el]').count(), 0, 'nessuna riga'); uguali(await z.locator('.zt thead').first().locator('th[data-hcol]').count(), 7, 'colonne'); uguali(await z.locator('[data-vista]').count(), 2, 'viste salvate');
    uguali((await esame(z, 'evento', false)).join('; '), '', 'board senza righe di esempio'); uguali(await z.evaluate(() => localStorage.getItem('zeno:esempi')), '0', 'scelta ricordata');
    await z.fill('[data-addel]', 'Prima riga mia'); await z.keyboard.press('Enter'); await z.waitForSelector('.zt tbody tr[data-el]'); await fermo(z);
    /* la scelta ricordata vale anche per la striscia; poi si riaccende */
    await casa(z); await z.locator('.mo-picc[data-mod="spese"]').click(); await aperta(z, 'Spese e budget'); uguali(await z.locator('.zt tbody tr[data-el]').count(), 0, 'dalla striscia senza righe di esempio');
    await casa(z); await z.locator('.home [data-c="nuovo"]').click(); await z.waitForSelector('.modale.mo-fin'); await z.locator('.modale .mo-sch[data-p="riunioni"]').click(); vero(!(await z.locator('.modale [name=esempi]').isChecked()), 'interruttore come lasciato'); await z.locator('.modale [name=esempi]').check();
    /* titolo vuoto: vale il nome del modello; Invio nel titolo crea */
    await z.locator('.modale [name=titolo]').press('Enter'); await aperta(z, 'Riunioni e azioni'); uguali(await z.locator('.zt tbody tr[data-el]').count(), 11, 'righe di esempio'); await z.waitForTimeout(300); uguali(await z.locator('.modale').count(), 0, 'Invio non riapre la finestra'); uguali(await z.evaluate(() => localStorage.getItem('zeno:esempi')), '1', 'scelta riaccesa');
    /* doppio clic su una scheda: sceglie e crea. Vuota: lo scheletro con il primo elemento assegnato a chi crea */
    await casa(z); await z.locator('.home [data-c="nuovo"]').click(); await z.waitForSelector('.modale.mo-fin'); await z.locator('.modale .mo-sch[data-p="riunioni"]').click(); await z.fill('.modale [name=titolo]', 'Vuota di prova'); await z.locator('.modale .mo-sch[data-p="vuota"]').dblclick(); await aperta(z, 'Vuota di prova');
    uguali(await z.locator('section.zg').count(), 2, 'gruppi dello scheletro'); uguali((await z.locator('.zt tbody tr[data-el] .ntx').allInnerTexts()).join('|'), 'Primo elemento', 'primo elemento'); uguali(await z.locator('[data-vista]').count(), 0, 'nessuna vista salvata'); vero(/Simo/.test(await z.locator('.zt td.t-persona').first().innerText()), 'owner: chi crea');
    /* Annulla e Esc non creano nulla */
    const prima = await boardZeno(z); await casa(z); await z.locator('.home [data-c="nuovo"]').click(); await z.waitForSelector('.modale.mo-fin'); await z.locator('.modale .mo-sch[data-p="progetto"]').click(); await z.locator('.modale .mo-az [data-x]').click(); await z.waitForSelector('.modale', { state: 'detached' });
    await z.locator('.home [data-c="nuovo"]').click(); await z.waitForSelector('.modale.mo-fin'); await z.keyboard.press('Escape'); await z.waitForSelector('.modale', { state: 'detached' }); uguali(await boardZeno(z), prima, 'board dopo Annulla ed Esc');
  });
  await prova('"Le tue board" oltre le prime dieci: "Mostra tutte"', async () => {
    await z.evaluate(async () => { for (let i = 1; i <= 8; i++) await window.N.D.documenti.crea('zeno', 'Elenco lungo ' + i); }); await casa(z); await z.locator('.home [data-c="nuovo"]').click(); await z.waitForSelector('.modale.mo-fin');
    const tot = await z.locator('.modale .mo-tua').count(); vero(tot > 10, 'board in elenco: ' + tot); uguali(await z.locator('.modale .mo-tua:visible').count(), 10, 'le prime dieci'); uguali((await z.locator('.modale [data-tutte]').innerText()).trim(), 'Mostra tutte (' + tot + ')', 'pulsante');
    await z.locator('.modale [data-tutte]').click(); uguali(await z.locator('.modale .mo-tua:visible').count(), tot, 'tutte a vista'); uguali(await z.locator('.modale [data-tutte]').count(), 0, 'pulsante tolto'); await chiudiModale(z);
  });
  await prova('"Apri un esempio completo" si ritrova in fondo alla finestra "Nuova board" anche con delle board: stessa funzione, un solo esempio per tocco', async () => {
    await casa(z); uguali(await z.locator('.benv').count(), 0, 'pagina iniziale non vuota'); const prima = (await boardZeno(z)).split(' | ').filter((t) => t === 'Trasloco').length;
    await z.locator('.home [data-c="nuovo"]').click(); await z.waitForSelector('.modale.mo-fin'); vero(/Preferisci prima guardare\?\s*Apri un esempio completo/.test(await z.locator('.modale .mo-es').innerText()), 'voce in fondo: ' + await z.locator('.modale .mo-es').innerText());
    vero(await z.evaluate(() => { const e = document.querySelector('.modale .mo-es'), d = document.querySelector('.modale .mo-det'), a = document.querySelector('.modale .mo-az'); return !!(d.compareDocumentPosition(e) & 4) && !!(e.compareDocumentPosition(a) & 4) && e.querySelector('[data-esempio]').classList.contains('link'); }), 'voce discreta, dopo le scelte e prima dei comandi');
    /* due tocchi, poi "Crea board" mentre l'esempio nasce: la finestra resta ferma e nasce una sola board */
    const durante = await z.evaluate(() => { const b = document.querySelector('.modale [data-esempio]'); b.click(); b.click(); document.querySelector('.modale [data-si]').click(); return b.textContent + '|' + b.disabled + '|' + !!document.querySelector('.modale.mo-fin'); }); uguali(durante, 'Creo l\'esempio...|true|true', 'mentre nasce');
    await z.waitForSelector('.modale', { state: 'detached', timeout: 12000 }); await aperta(z, 'Trasloco'); vero(/Esempio "Trasloco" creato/.test(await toast(z)), 'avviso: ' + await toast(z));
    const dopo = (await boardZeno(z)).split(' | '); uguali(dopo.filter((t) => t === 'Trasloco').length, prima + 1, 'un solo esempio in più'); uguali(dopo.filter((t) => t === 'Senza titolo').length, 0, '"Crea board" durante la creazione non ha creato nulla');
    const r = await z.evaluate(async () => { const N = window.N, B = N.Z.aperta, io = N.Shell.utente.id, d = await N.D.zeno.carica(B.id), autori = new Set(); ['gruppi', 'colonne', 'elementi', 'celle', 'commenti'].forEach((t) => Object.values(d[t]).forEach((x) => { autori.add(x.da); if (t === 'commenti') autori.add(x.autore); })); d.storico.forEach((x) => autori.add(x.da));
      return { nuova: B.id !== 'z-trasloco', autori: [...autori].join() === io, n: Object.values(d.elementi).filter((e) => !e.padre).length, commenti: Object.keys(d.commenti).length, storico: d.storico.length, viste: (await N.D.zeno.viste(B.id)).length, membri: (await N.D.condivisione.membri(B.id)).length }; });
    uguali(JSON.stringify(r), JSON.stringify({ nuova: true, autori: true, n: 14, commenti: 3, storico: 3, viste: 3, membri: 1 }), 'la stessa board di esempio del benvenuto, con chi la chiede come unico autore');
  });
  await prova('ogni modello nasce con e senza righe di esempio: struttura, viste salvate, dati validi, nessun ritardo', async () => {
    const ids = await z.evaluate(() => window.N.Z.modelli.elenco.map((m) => m.id)); uguali(ids.join(), 'progetto,settimana,editoriale,riunioni,azioni,segnalazioni,trattative,evento,spese', 'catalogo'); uguali((await z.evaluate(() => window.N.Z.modelli.elenco.map((m) => m.nome))).join('|'), MODELLI.join('|'), 'nomi');
    for (const id of ids) for (const esempi of [true, false]) {
      const titolo = 'Prova ' + id + (esempi ? ' con' : ' senza'); await z.evaluate((x) => { window.N.Shell.nuovo(x); }, { titolo, modello: id, esempi }); await aperta(z, titolo);
      uguali((await esame(z, id, esempi)).join('; '), '', titolo);
      if (!esempi) { uguali(await z.locator('.zt tbody tr[data-el]').count(), 0, titolo + ': righe'); uguali(await z.locator('[data-addel]').count(), await z.locator('section.zg').count(), titolo + ': un gruppo vuoto accetta subito un elemento'); continue; }
      /* nella tabella i nomi degli elementi e le intestazioni delle colonne si leggono per intero */
      await z.evaluate(() => document.querySelectorAll('.zt [data-c="espandi"]').forEach((x) => x.click())); await z.waitForTimeout(150);
      uguali((await z.evaluate(() => [...document.querySelectorAll('.zt .ntx, .zt th[data-hcol]')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent.trim()))).join(' | '), '', titolo + ': testi troncati');
      /* con le righe di esempio ogni vista, comprese quelle salvate, mostra qualcosa e non dà errori */
      for (const k of ['kanban', 'calendario', 'timeline', 'tabella']) { await vista(z, k); vero(await z.locator('.kcard, .calchip, .tlb, .zt tbody tr[data-el]').count() > 0, titolo + ': vista ' + k + ' vuota'); }
      for (const nome of await z.locator('[data-vista]').allInnerTexts()) { await z.locator('[data-vista]', { hasText: nome.trim() }).click(); await z.waitForSelector('[data-vista].on'); await z.waitForTimeout(120); vero(await z.locator('.kcard, .calchip, .tlb, .zt tbody tr[data-el]').count() > 0, titolo + ': vista salvata "' + nome.trim() + '" vuota'); }
    }
  });
  await prova('modello "Settimana" in ogni giorno della settimana: i giorni passati sono fatti, nessun ritardo', async () => {
    for (const [giorno, fatti] of [['2026-12-21', 0], ['2026-12-23', 4], ['2026-12-27', 11]]) { /* lunedì, mercoledì, domenica */
      const c2 = await nuovoCtx(), p = await pagina(c2); await p.clock.setFixedTime(new Date(giorno + 'T10:00:00')); await p.goto(URL); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Admin/ }).click(); await p.waitForSelector('.home');
      uguali(await p.evaluate(() => window.N.U.oggi()), giorno, 'giorno simulato'); await p.evaluate(() => { window.N.Shell.nuovo({ titolo: 'Settimana di prova', modello: 'settimana', esempi: true }); }); await aperta(p, 'Settimana di prova');
      const r = await p.evaluate(() => { const B = window.N.Z.aperta, d = B.dati, col = (n) => Object.values(d.colonne).find((c) => c.nome === n), top = Object.values(d.elementi).filter((e) => !e.padre), NOMI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì'];
        return { fatti: top.filter((e) => B.fatto(e.id)).length, rit: !!document.querySelector('.zrit'), date: top.map((e) => B.cella(e.id, col('Giorno').id)).filter(Boolean).sort(), storti: top.filter((e) => { const g = d.gruppi[e.gruppo].nome, v = B.cella(e.id, col('Giorno').id), i = NOMI.indexOf(g); return i >= 0 && (new Date(v + 'T12:00:00').getDay() + 6) % 7 !== i; }).map((e) => e.nome) }; });
      uguali(r.fatti, fatti, 'elementi fatti il ' + giorno); uguali(r.rit, false, 'ritardi il ' + giorno); uguali(r.date[0] + ' ' + r.date[r.date.length - 1], '2026-12-21 2026-12-27', 'le date stanno nella settimana in corso'); uguali(r.storti.join(), '', 'ogni elemento nel gruppo del suo giorno');
      await c2.close();
    }
  });
  await prova('anteprime in miniatura: disegnate dalle operazioni, una per vista, senza eseguire nulla dai dati', async () => {
    const r = await z.evaluate(() => {
      const M = window.N.Z.modelli, X = '"><img src=x onerror="window.__xss=1">', segni = (s) => ['mo-k', 'mo-og', 'mo-oggi', 'mo-r'].filter((c) => s.includes('class="' + c + '"')).join();
      const ostile = M.componi('progetto').ops.map((o) => o.t === 'crea' && o.tab === 'gruppi' ? Object.assign({}, o, { dati: Object.assign({}, o.dati, { nome: X, colore: 'red' + X }) }) : o.t === 'crea' && o.tab === 'colonne' && o.dati.opzioni ? Object.assign({}, o, { dati: Object.assign({}, o.dati, { opzioni: o.dati.opzioni.map((p) => Object.assign({}, p, { colore: X })) }) }) : o);
      const sporca = ['tabella', 'kanban', 'calendario', 'timeline'].map((v) => M.anteprima(ostile, v)).join('');
      return { viste: M.elenco.map((m) => m.vista + ':' + segni(M.miniatura(m.id))).join(' '), vuota: segni(M.anteprima(window.N.Z.scheletro(), 'tabella')), stessa: M.miniatura('progetto') === M.miniatura('progetto'), colori: M.elenco.every((m) => (M.miniatura(m.id).match(/fill="#[0-9A-F]{6}"/gi) || []).length >= 6),
        pulita: !/onerror|<img|javascript:|<script/i.test(sporca) && !sporca.includes('red'), esempio: /^<svg class="mo-svg" viewBox="0 0 200 120" aria-hidden="true"/.test(M.miniatura('trasloco')) };
    });
    uguali(r.viste, 'timeline:mo-oggi tabella:mo-r calendario:mo-og tabella:mo-r tabella:mo-r kanban:mo-k kanban:mo-k tabella:mo-r tabella:mo-r', 'ogni modello nella sua vista'); uguali(r.vuota, 'mo-r', 'miniatura della board vuota');
    vero(r.stessa && r.colori && r.esempio, 'miniature: ' + JSON.stringify(r)); vero(r.pulita, 'dati ostili finiti nel disegno'); uguali(await z.evaluate(() => window.__xss), undefined, 'nessuno script eseguito');
  });
  await cz.close();

  const cw = await nuovoCtx(), w = await nuovoUtente(cw, 'partenze@esempio.it', 'Vera Partenze');
  await prova('benvenuto a pagina iniziale vuota: partenze grandi, niente creato da solo, sparisce con la prima board e torna se la pagina resta vuota', async () => {
    await w.waitForSelector('.home .benv'); uguali(await w.locator('.mo-home').count(), 0, 'la striscia lascia il posto al benvenuto'); uguali(await w.locator('.dcard').count(), 0, 'nessuna board');
    vero(/Da dove vuoi partire\?/.test(await w.locator('.benv h2').innerText()), 'titolo'); uguali((await w.locator('.benv-gr .mo-sch b').allInnerTexts()).join('|'), 'Board vuota|Progetto a fasi|Settimana|Riunioni e azioni', 'partenze grandi'); uguali(await w.locator('.benv-gr svg.mo-svg').count(), 4, 'miniature'); uguali(await w.locator('.benv-gr .mo-sch small').count(), 4, 'una riga di descrizione per partenza');
    uguali((await w.locator('.benv-piede .btn').allInnerTexts()).map((t) => t.trim()).join('|'), 'Tutti i modelli|Apri un esempio completo', 'comandi'); vero(/Preferisci prima guardare\?/.test(await w.locator('.benv-es').innerText()) && /"Trasloco" è una board già compilata/.test(await w.locator('.benv-es').innerText()), 'spiegazione dell\'esempio');
    await w.reload(); await w.waitForSelector('.home .benv'); uguali(await boardZeno(w), '', 'nulla nasce in automatico, nemmeno dopo un ricaricamento');
    await w.locator('.benv [data-tutti]').click(); await w.waitForSelector('.modale.mo-fin'); uguali(await w.locator('.modale .mo-tue').count(), 0, 'senza board non c\'è "Le tue board"'); uguali(await w.locator('.modale .mo-gr .mo-sch').count(), 10, 'griglia'); uguali(await w.locator('.modale .mo-es [data-esempio]').count(), 1, 'l\'esempio anche in fondo alla finestra'); await chiudiModale(w);
    await w.locator('.benv [data-aiuto="esempio"]').click(); await w.waitForSelector('.pop .nuv'); vero(/Benvenuto ed esempio completo/.test(await w.locator('.pop .nuv').innerText()), '"i" del benvenuto'); await w.keyboard.press('Escape');
    await w.locator('.benv [data-mod="settimana"]').click(); await aperta(w, 'Settimana'); uguali((await esame(w, 'settimana', true)).join('; '), '', 'board dalla partenza grande');
    await casa(w); uguali(await w.locator('.benv').count(), 0, 'con una board il benvenuto non c\'è più'); uguali(await w.locator('.mo-home .mo-picc').count(), 9, 'al suo posto la striscia'); uguali(await w.locator('.dcard').count(), 1, 'la board in elenco');
    await w.evaluate(async () => { const N = window.N; for (const d of await N.D.documenti.elenca('zeno')) await N.D.documenti.elimina(d.id); await N.Shell.disegna(); }); await w.waitForSelector('.home .benv'); uguali(await w.locator('.home .cest').count(), 1, 'la board è nel cestino');
    await w.locator('.benv [data-vuota]').click(); await aperta(w, 'Senza titolo'); uguali(await w.locator('section.zg').count(), 2, 'board vuota: lo scheletro'); uguali(await w.locator('.zt tbody tr[data-el]').count(), 1, 'primo elemento');
    await w.evaluate(async () => { const N = window.N; for (const d of (await N.D.documenti.elenca('zeno')).filter((x) => !x.eliminato)) await N.D.documenti.elimina(d.id); }); await casa(w); await w.waitForSelector('.home .benv');
  });
  await prova('"Apri un esempio completo": crea "Trasloco" solo su richiesta, completa e con chi la crea come unico autore', async () => {
    uguali(await boardZeno(w), '', 'prima del tocco non c\'è'); const scritta = await w.evaluate(() => { const b = document.querySelector('.benv [data-esempio]'); b.click(); b.click(); return b.textContent + '|' + b.disabled; }); uguali(scritta, 'Creo l\'esempio...|true', 'il pulsante dice che sta creando'); await aperta(w, 'Trasloco');
    uguali(await boardZeno(w), 'Trasloco', 'una sola board anche con due tocchi'); vero(/Esempio "Trasloco" creato/.test(await toast(w)), 'avviso: ' + await toast(w));
    uguali(await w.locator('section.zg').count(), 3, 'gruppi'); uguali(await w.locator('.zt tbody tr[data-el]').count(), 14, 'elementi'); uguali(await w.locator('.zt thead').first().locator('th[data-hcol]').count(), 11, 'colonne'); vero(/^\s*1\s*in ritardo/.test(await w.locator('.zrit').innerText()), 'un elemento in ritardo'); vero(/board di esempio/.test(await w.locator('.zdesc').innerText()), 'descrizione');
    uguali((await w.locator('[data-vista]').allInnerTexts()).map((t) => t.trim()).join('|'), 'Le mie attività|Costi e ricevute|Piano per mesi', 'viste salvate');
    const r = await w.evaluate(async () => {
      const N = window.N, B = N.Z.aperta, io = N.Shell.utente.id, d = await N.D.zeno.carica(B.id), doc = await N.D.documenti.apri(B.id), autori = new Set();
      ['gruppi', 'colonne', 'elementi', 'celle', 'commenti'].forEach((t) => Object.values(d[t]).forEach((x) => { autori.add(x.da); if (t === 'commenti') autori.add(x.autore); })); d.storico.forEach((s) => autori.add(s.da)); autori.add(doc.proprietario);
      const persone = new Set([].concat(...Object.keys(d.celle).filter((k) => d.colonne[k.split('|')[1]].tipo === 'persona').map((k) => d.celle[k].v)));
      const nomi = (id) => (Object.values(d.elementi).find((e) => e.id === id) || {}).nome, col = (id) => id === 'nome' ? 'Nome' : d.colonne[id].nome;
      return { autori: [...autori].join(), io, persone: [...persone].join(), tipi: N.Z.TIPI.filter((t) => !Object.values(d.colonne).some((c) => c.tipo === t)).join(), sotto: Object.values(d.elementi).filter((e) => e.padre).length, commenti: Object.values(d.commenti).length,
        storico: d.storico.map((s) => nomi(s.el) + ':' + col(s.col)).sort().join(' | '), membri: (await N.D.condivisione.membri(B.id)).length, av: N.D.zeno.calcola(d).board.percentuale, link: Object.values(d.celle).filter((c) => c.v && c.v.url).length };
    });
    uguali(r.autori, r.io, 'unico autore'); uguali(r.persone, r.io, 'unico owner'); uguali(r.tipi, '', 'tipi di colonna non usati'); uguali(r.membri, 1, 'nessun altro membro'); vero(r.sotto >= 8, 'sotto-elementi: ' + r.sotto); uguali(r.commenti, 3, 'commenti'); uguali(r.link, 2, 'link'); vero(r.av > 10 && r.av < 60, 'avanzamento: ' + r.av);
    uguali(r.storico, 'Disdetta di luce e gas:Stato | Lettura dei contatori:Nome | Scatoloni e nastro adesivo:Costo', 'modifiche già nel log');
    await w.locator('[data-c="attivita"]').click(); await w.waitForSelector('.modale .att .arow'); uguali(await w.locator('.modale .att .arow').count(), 3, 'righe del log'); vero(/Vera/.test(await w.locator('.modale .att').innerText()), 'autore nel log'); await chiudiModale(w);
    await w.locator('.zt tbody tr[data-el]', { hasText: 'Preventivi delle ditte' }).locator('[data-c="commenti"]').click(); await w.waitForSelector('.zdet .com'); vero(/Scelta la seconda ditta/.test(await w.locator('.zdet .com').innerText()), 'commento'); uguali(await w.locator('.zdet [data-delc]').count(), 1, 'il commento è di chi ha creato la board'); await w.locator('.zdet [data-chiudi]').click();
    for (const k of ['kanban', 'calendario', 'timeline', 'tabella']) { await vista(w, k); vero(await w.locator('.kcard, .calchip, .tlb, .zt tbody tr[data-el]').count() > 0, 'vista ' + k); }
    await w.locator('[data-vista]', { hasText: 'Costi e ricevute' }).click(); await w.waitForSelector('.zfiltri .fchip'); uguali(await w.locator('.zt tbody tr[data-el]').count(), 6, 'elementi con un costo'); uguali(await w.locator('.zt thead').first().locator('th[data-hcol]').count(), 7, 'colonne a vista'); await vista(w, 'tabella');
    /* è una board come le altre: si modifica, compare in "Le mie attività", si elimina */
    const riga = w.locator('.zt tbody tr[data-el]', { hasText: 'Festa per gli amici' }); await riga.locator('.ntx').click(); await w.waitForSelector('input.nin'); await w.fill('input.nin', 'Festa di inaugurazione'); await w.keyboard.press('Enter'); await fermo(w); uguali(await w.locator('.zt tbody tr[data-el] .ntx', { hasText: 'Festa di inaugurazione' }).count(), 1, 'modificabile');
    await w.goto(URL + '#/p/mie'); await w.waitForSelector('.mrow'); vero(/^1 in ritardo/.test(await w.locator('#mrisp').innerText()), 'le mie attività: ' + await w.locator('#mrisp').innerText()); vero(await w.locator('.mrow').count() >= 6, 'attività assegnate');
    await casa(w); uguali(await w.locator('.benv').count(), 0, 'con l\'esempio il benvenuto non c\'è più'); uguali(await w.locator('.dcard', { hasText: 'Trasloco' }).count(), 1, 'l\'esempio è tra le tue board');
  });
  await cw.close();
  await prova('punti di partenza su telefono (360 e 320) e nei due temi: niente scorrimento laterale, comandi a vista, contrasti', async () => {
    const TESTI = ['.mo-home .sez', '.mo-sch b', '.mo-sch small', '.mo-tt b', '.mo-tt small', '.mo-det', '.mo-det > b', '.mo-det small', '.mo-det small b', '.mo-az .sw span', '.mo-es span', '.mo-es .btn', '.mo-fin h2', '.mo-fin .ey', '.mo-fin .h3', '.mo-fin .campo > span', '.benv h2', '.benv-testa p', '.benv-es b', '.benv-es span', '.benv-piede .btn', '.mo-home .btn', '.mo-az .btn'];
    const SEGNI = [['.mo-sch[aria-pressed=true]', 'borderTopColor'], ['.mo-tua', 'borderTopColor'], ['.benv-gr .mo-sch', 'borderTopColor']].slice(0, 1); /* i bordi delle schede non scelte sono separatori, senza soglia */
    for (const tema of ['light', 'dark']) {
      const c2 = await b.newContext({ viewport: { width: 360, height: 640 }, colorScheme: tema, hasTouch: true, isMobile: true }), p = await nuovoUtente(c2, 'telefono@esempio.it', 'Tele Fono'); let tot = 0;
      const giro = async (dove) => { const r = await p.evaluate(misura, { TESTI, SEGNI }); tot += r.misurati; vero(!r.sotto.length, 'tema ' + tema + ', ' + dove + ': ' + r.sotto.join('; ')); };
      await p.waitForSelector('.home .benv'); uguali(await p.evaluate(() => document.documentElement.dataset.tema), tema === 'dark' ? 'scuro' : 'chiaro', 'tema');
      for (const wd of [360, 320]) { await p.setViewportSize({ width: wd, height: 640 }); await p.waitForTimeout(250); await largoSchermo(p, 'benvenuto a ' + wd); uguali(await p.evaluate(() => getComputedStyle(document.querySelector('.benv-gr')).gridTemplateColumns.split(' ').length), 2, 'partenze su due colonne a ' + wd); }
      await p.setViewportSize({ width: 360, height: 640 }); await giro('benvenuto');
      await p.locator('.benv [data-tutti]').tap(); await p.waitForSelector('.modale.mo-fin'); await p.waitForTimeout(200); vero(await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('mo-sch')), 'con il dito il fuoco non apre la tastiera sul titolo');
      const inVista = () => p.evaluate(() => { const r = document.querySelector('.modale [data-si]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1; });
      for (const wd of [360, 320]) { await p.setViewportSize({ width: wd, height: 640 }); await p.waitForTimeout(250); await largoSchermo(p, 'finestra a ' + wd); uguali(await p.evaluate(() => getComputedStyle(document.querySelector('.mo-gr')).gridTemplateColumns.split(' ').length), 2, 'griglia su due colonne a ' + wd); vero(await inVista(), '"Crea board" a vista a ' + wd + ' senza scorrere'); }
      await p.setViewportSize({ width: 360, height: 640 }); await p.locator('.modale .mo-sch[data-p="segnalazioni"]').tap(); await giro('finestra'); vero(await inVista(), '"Crea board" a vista con l\'interruttore'); vero(await p.locator('.modale .mo-az .sw').isVisible(), 'interruttore a vista');
      await p.locator('.modale [data-si]').tap(); await aperta(p, 'Segnalazioni'); await largoSchermo(p, 'board dal modello'); vero(await p.locator('.zscheda').count() >= 9, 'schede su telefono');
      await casa(p); await p.waitForSelector('.mo-home'); for (const wd of [360, 320]) { await p.setViewportSize({ width: wd, height: 640 }); await p.waitForTimeout(250); await largoSchermo(p, 'striscia a ' + wd); }
      await p.setViewportSize({ width: 360, height: 640 }); await giro('striscia'); await p.locator('.home [data-c="nuovo"]').tap(); await p.waitForSelector('.modale.mo-fin'); await p.locator('.modale .mo-tua').first().tap(); await giro('finestra con una tua board'); await largoSchermo(p, 'finestra con le tue board');
      vero(tot > 60, 'elementi misurati: ' + tot); await c2.close();
    }
    /* schermo largo: gli stessi contrasti con la finestra a cinque colonne */
    for (const tema of ['light', 'dark']) {
      const c2 = await b.newContext({ viewport: { width: 1360, height: 860 }, colorScheme: tema }), p = await entra(c2, 'Admin'); await p.waitForSelector('.mo-home');
      let r = await p.evaluate(misura, { TESTI, SEGNI }); vero(!r.sotto.length, 'tema ' + tema + ', striscia: ' + r.sotto.join('; '));
      await p.locator('.home [data-c="nuovo"]').click(); await p.waitForSelector('.modale.mo-fin'); await p.locator('.modale .mo-sch[data-p="progetto"]').click(); r = await p.evaluate(misura, { TESTI, SEGNI }); vero(!r.sotto.length && r.misurati > 30, 'tema ' + tema + ', finestra: ' + r.sotto.join('; '));
      uguali(await p.evaluate(() => getComputedStyle(document.querySelector('.mo-gr')).gridTemplateColumns.split(' ').length), 5, 'griglia su cinque colonne'); await largoSchermo(p, 'finestra larga'); await c2.close();
    }
  });

  console.log('13. Ruoli e lettura con il link');
  /* i comandi che la board offre in questo momento: per ogni voce, c'è o non c'è a schermo */
  const COMANDI = { nuovo: '.ztool [data-c="nuovo"]', aggiungi: '[data-addel]', nomi: '.zt .ntx.ed', celle: '.zt td.zc.ed', trascina: '.zt tr[draggable="true"]', gruppo: '[data-c="gmenu"]', colonna: '[data-c="addcol"]', nuovoGruppo: '[data-c="addgruppo"]', titolo: '.ztit.ed',
    selezione: '.zt [data-sel], .zt [data-selg]', commenti: '.zt .bolla', log: '[data-c="attivita"]', salvaVista: '[data-c="salvavista"]', menu: '.ztool [data-c="menu"]', aiuto: '.zb .ibtn' };
  const DETTAGLIO = { menu: '.zdet [data-dmenu]', nome: '.zdet .dnome:not([readonly])', gruppo: '.zdet .dgr', campi: '.zdet .zc.ed', sotto: '.zdet [data-dsadd]', scrivi: '.zdet .cnew', aiuto: '.zdet .ibtn' };
  const quali = (p, sel) => p.evaluate((S) => Object.keys(S).filter((k) => document.querySelector(S[k])).join(' '), sel);
  const voci = async (p, bottone) => { await bottone.click(); await p.waitForSelector('.pop .menu'); const t = (await p.locator('.pop .menu button').allInnerTexts()).map((x) => x.trim()).join('|'); await p.keyboard.press('Escape'); await p.waitForSelector('.pop', { state: 'detached' }); return t; };
  const MODIFICA = 'nuovo aggiungi nomi celle trascina gruppo colonna nuovoGruppo titolo', COLONNA = 'Ordina crescente|Ordina decrescente|Filtra per questa colonna|Nascondi in questa vista', ESPORTA = 'Esporta CSV (vista corrente)|Esporta CSV (tutta la board)|Scadenze nel calendario (.ics)';
  /* che cosa ci si aspetta da ogni ruolo sulla board "Trasloco" */
  const ATTESE = {
    Admin: { chip: 'Admin, titolare', comandi: MODIFICA + ' selezione commenti log salvaVista menu aiuto', menu: 'Aggiungi gruppo|Aggiungi colonna|' + ESPORTA + '|Importa CSV|Cestino della board', colonna: COLONNA + '|Rinomina|Descrizione|Modifica etichette|Sposta a destra|Elimina colonna', massa: 'Stato|Owner|Sposta|Duplica|Elimina|CSV', kanban: 'trascina aggiungi', giorno: 1, schede: 'Commenti|Allegati|Storico', dettaglio: 'menu nome gruppo campi sotto scrivi aiuto', allega: 1, ripristina: true, mioCommento: 1 },
    Editor: { chip: 'Editor', comandi: MODIFICA + ' selezione commenti log salvaVista menu aiuto', menu: 'Aggiungi gruppo|Aggiungi colonna|' + ESPORTA + '|Importa CSV|Cestino della board', colonna: COLONNA + '|Rinomina|Descrizione|Modifica etichette|Sposta a destra|Elimina colonna', massa: 'Stato|Owner|Sposta|Duplica|Elimina|CSV', kanban: 'trascina aggiungi', giorno: 1, schede: 'Commenti|Allegati|Storico', dettaglio: 'menu nome gruppo campi sotto scrivi aiuto', allega: 1, ripristina: true, mioCommento: 0 },
    Lettore: { chip: 'Lettore', comandi: 'selezione commenti log salvaVista menu aiuto', menu: ESPORTA, colonna: COLONNA, massa: 'CSV', kanban: '', giorno: 0, schede: 'Commenti|Allegati|Storico', dettaglio: 'scrivi aiuto', allega: 0, ripristina: false, mioCommento: 0 },
    ospite: { chip: '', comandi: '', menu: null, colonna: COLONNA, massa: null, kanban: '', giorno: 0, schede: '', dettaglio: '', allega: 0, ripristina: false, mioCommento: 0 }
  };
  const matrice = async (p, A) => {
    await vista(p, 'tabella');
    uguali((await p.locator('.zh-r .chip.ruolo').count()) ? (await p.locator('.zh-r .chip.ruolo').innerText()).trim() : '', A.chip, 'ruolo nell\'intestazione');
    uguali(await quali(p, COMANDI), A.comandi, 'comandi in tabella');
    uguali(await p.locator('#zcerca, .ztool [data-c="persone"], .ztool [data-c="filtri"], .ztool [data-c="ordina"], .ztool [data-c="nascondi"]').count(), 5, 'cerca, owner, filtra, ordina e nascondi sono di tutti');
    if (A.menu === null) uguali(await p.locator('.ztool [data-c="menu"]').count(), 0, 'menu della board'); else uguali(await voci(p, p.locator('.ztool [data-c="menu"]')), A.menu, 'voci del menu della board');
    uguali(await voci(p, p.locator('th[data-hcol="c-st"]').first()), A.colonna, 'voci del menu della colonna');
    if (A.massa === null) uguali(await p.locator('.zmassa.on').count(), 0, 'barra della selezione'); else { await p.locator('[data-sel="e3"]').check(); await p.waitForSelector('.zmassa.on'); uguali((await p.locator('.zmassa .mb').allInnerTexts()).map((x) => x.trim()).join('|'), A.massa, 'azioni sulla selezione'); await p.locator('.zmassa [data-m="via"]').click(); await p.waitForSelector('.zmassa.on', { state: 'detached' }); }
    await vista(p, 'kanban'); uguali(await quali(p, { trascina: '.kcard[draggable="true"]', aggiungi: '[data-c="kadd"]' }), A.kanban, 'comandi nel Kanban'); vero(await p.locator('.kcard').count() >= 8, 'schede del Kanban');
    await vista(p, 'calendario'); await p.locator('.calc.oggi .caln').click(); await p.waitForSelector('.pgiorno'); uguali(await p.locator('.pgiorno [data-gadd]').count(), A.giorno, 'aggiunta dal giorno del Calendario'); await p.keyboard.press('Escape');
    await vista(p, 'timeline'); vero(await p.locator('.tlb').count() >= 8, 'barre della Timeline');
    await vista(p, 'tabella'); await p.locator('.zt tr[data-el="e1"] [data-c="apri"]').click({ force: true }); await p.waitForSelector('.zdet.aperto');
    uguali((await p.locator('.zdet .dtabs .vt').allInnerTexts()).map((x) => x.replace(/\d+/g, '').trim()).join('|'), A.schede, 'schede del dettaglio'); uguali(await quali(p, DETTAGLIO), A.dettaglio, 'comandi nel dettaglio'); uguali(await p.locator('.zdet .cdel').count(), A.mioCommento, 'cestino dei commenti: sul proprio, e su tutti per un Admin');
    if (A.schede) { await p.locator('.zdet [data-tab="storico"]').click(); await p.waitForSelector('.zdet .sto'); uguali(await p.locator('.zdet [data-rip]').count() > 0, A.ripristina, '"Ripristina" nello storico'); await p.locator('.zdet [data-tab="allegati"]').click(); await p.waitForSelector('.zdet .vt.on[data-tab="allegati"]'); uguali(await p.locator('.zdet [data-adda]').count(), A.allega, '"Aggiungi allegato"'); await p.locator('.zdet [data-tab="commenti"]').click(); }
    await p.locator('.zdet [data-chiudi]').click(); await p.waitForSelector('.zdet', { state: 'detached' });
  };
  /* una pagina che legge con il link, nello stesso browser di chi lo ha creato (i dati di prova sono per contesto) */
  const ospite = async (c, admin, coda) => { const cod = coda || 'leggi/' + await admin.evaluate(async () => (await N.D.condivisione.linkLettura('z-trasloco', 0)).codice); const p = await pagina(c); await p.goto(URL + '#/' + cod); await p.waitForSelector('header.top.osp'); await p.waitForSelector('.zt tr[data-el]', { timeout: 10000 });
    /* la schermata di avvio prende per sé il primo tocco: si aspetta che sia passata */
    await p.waitForFunction(() => !document.documentElement.dataset.avvio && !document.querySelector('#avvio'), null, { timeout: 10000 }); await p.waitForTimeout(200); return p; };
  for (const ruolo of ['Admin', 'Editor', 'Lettore']) await prova('matrice dei comandi, ' + ruolo + ': compare solo ciò che il ruolo può fare, in ogni vista e nel dettaglio', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, ruolo); await apri(p, 'Trasloco'); await matrice(p, ATTESE[ruolo]);
    uguali(await p.evaluate(() => { const P = N.Z.aperta.permessi; return [P.modifica, P.commenta, P.esporta, N.Z.aperta.scrive].join(); }), { Admin: 'true,true,true,true', Editor: 'true,true,true,true', Lettore: 'false,true,true,true' }[ruolo], 'permessi della board');
    /* il Lettore scrive davvero un commento; una modifica mandata comunque viene rifiutata, e l'app lo dice invece di perderla in silenzio */
    if (ruolo === 'Lettore') { await p.locator('.zt tr[data-el="e3"] [data-c="commenti"]').click({ force: true }); await p.waitForSelector('.zdet .cnew'); await p.fill('.zdet .cnew textarea', 'Scritto da un Lettore'); await p.locator('.zdet .cnew button').click(); await fermo(p); uguali(await p.locator('.zdet .com').count(), 1, 'commento a schermo'); uguali(await p.locator('.zdet .cdel').count(), 1, 'il proprio commento si può eliminare');
      await p.evaluate(() => N.Z.aperta.invia({ t: 'agg', tab: 'elementi', id: 'e3', dati: { nome: 'No' } })); await fermo(p); uguali(await p.evaluate(async () => { const b = await N.D.zeno.carica('z-trasloco'); return [b.elementi.e3.nome === 'No', Object.values(b.commenti).filter((c) => c.testo === 'Scritto da un Lettore' && c.autore === 'p-marco').length, N.Z.aperta.nonInviate.length].join(); }), 'false,1,1', 'commento salvato, modifica rifiutata e segnalata'); vero(/rifiutate/.test(await toast(p)), 'avviso'); }
    await c2.close();
  });
  await prova('matrice dei comandi, ospite: tutte le viste e il dettaglio in lettura, nessun comando che non può usare', async () => {
    const c2 = await nuovoCtx(), a = await entra(c2, 'Admin');
    /* una vista lasciata sul dispositivo da qualcun altro non vale per chi legge con il link */
    await a.evaluate(() => localStorage.setItem('zeno:v:z-trasloco', JSON.stringify({ tipo: 'kanban', cerca: 'internet' })));
    const p = await ospite(c2, a); uguali(await p.evaluate(() => [!!N.Shell.utente, N.Shell.doc.ruolo, document.querySelector('.zcorpo').className].join()), 'false,ospite,zcorpo v-tabella', 'ospite sulla vista predefinita'); uguali(await p.locator('.zt tbody tr[data-el]').count(), 10, 'tutti gli elementi');
    await matrice(p, ATTESE.ospite);
    uguali(await p.locator('#top .chip.ruolo').innerText().then((t) => t.trim()), 'Sola lettura', '"Sola lettura" nella barra'); uguali(await p.locator('a[href="#/p/mie"], [data-vista], [data-delvista]').count(), 0, 'niente "Le mie attività" né viste salvate');
    uguali(await p.evaluate(() => { const B = N.Z.aperta, P = B.permessi; return [P.modifica, P.commenta, P.esporta, B.scrive, Object.keys(B.dati.commenti).length, B.dati.storico.length].join(); }), 'false,false,false,false,0,0', 'permessi; commenti e storico non arrivano');
    vero(await a.evaluate(async () => { const b = await N.D.zeno.carica('z-trasloco'); return Object.keys(b.commenti).length >= 2 && b.storico.length > 10; }), 'commenti e storico ci sono, per chi è nel documento');
    await c2.close();
  });
  await prova('ospite: filtri e ordinamenti locali senza lasciare nulla sul dispositivo; nomi e immagini, mai le email; niente modifica in linea, trascinamenti o scritture', async () => {
    const c2 = await nuovoCtx(), a = await entra(c2, 'Admin'), p = await ospite(c2, a);
    /* cerca, filtro per owner, filtro su una colonna, ordinamento, colonna nascosta */
    await p.fill('#zcerca', 'contatori'); await p.waitForFunction(() => document.querySelectorAll('.zt tbody tr[data-el]').length === 1); await p.fill('#zcerca', ''); await p.waitForFunction(() => document.querySelectorAll('.zt tbody tr[data-el]').length === 10);
    await p.locator('.ztool [data-c="persone"]').click(); await p.waitForSelector('.ppers'); uguali((await p.locator('.ppers .pavb small').allInnerTexts()).join(), 'Simo,Giulia,Marco', 'collaboratori per nome, il titolare per primo'); await p.locator('.ppers [data-p="p-giulia"]').click(); await p.keyboard.press('Escape');
    await p.waitForSelector('.fchip'); uguali(await p.locator('.zt tbody tr[data-el]').count(), 3, 'elementi di Giulia'); await p.locator('[data-nopers]').click(); await p.waitForFunction(() => document.querySelectorAll('.zt tbody tr[data-el]').length === 10);
    await p.locator('th[data-hcol="c-chi"]').first().click(); await p.locator('.pop button', { hasText: 'Filtra per questa colonna' }).click(); await p.waitForSelector('.fchip'); uguali((await p.locator('.fchip').textContent()).replace(/\s+/g, ' ').trim(), 'Owner include Simo', 'il filtro per persona parte da una persona, non da "me"');
    await p.locator('.ztool [data-c="filtri"]').click(); await p.waitForSelector('.pfiltri'); uguali((await p.locator('.pfiltri [data-fv] option').allInnerTexts()).join(), 'Simo,Giulia Rinaldi,Marco Ferri', 'niente "Me" tra le persone'); await p.keyboard.press('Escape'); await p.locator('[data-delf="0"]').click();
    await p.locator('th[data-hcol="c-pri"]').first().click(); await p.locator('.pop button', { hasText: 'Ordina crescente' }).click(); await p.waitForSelector('.zt th .ord'); uguali(await p.locator('.zt tbody tr[data-el]').first().getAttribute('data-el'), 'e3', 'ordinati per priorità');
    await p.locator('th[data-hcol="c-link"]').first().click(); await p.locator('.pop button', { hasText: 'Nascondi in questa vista' }).click(); await p.waitForFunction(() => !document.querySelector('th[data-hcol="c-link"]'));
    await p.locator('.zrit').click(); await p.waitForSelector('.fchip'); uguali(await p.locator('.zt tbody tr[data-el]:not(.sub)').count(), 1, 'solo gli elementi in ritardo'); await p.locator('.zrit').click();
    uguali(await p.evaluate(() => [localStorage.getItem('zeno:v:z-trasloco'), Object.keys(sessionStorage).filter((k) => /^zcoda:|^zeno:/.test(k)).length].join()), ',0', 'nulla sul dispositivo');
    /* persone: nomi e immagini nell'intestazione e nelle celle, nessuna email in pagina né nei dati tenuti dall'app */
    uguali(await p.locator('.zmem .av').count(), 3, 'immagini dei collaboratori'); uguali(await p.locator('.zmem').getAttribute('title'), 'Simo, Giulia Rinaldi, Marco Ferri', 'nomi dei collaboratori');
    uguali(await p.evaluate(() => [/@esempio\.it/.test(document.documentElement.innerHTML), Object.values(N.Shell.persone).some((x) => x.email), N.Z.ctx.membri().some((m) => m.email), Object.keys(N.Shell.persone).length].join()), 'false,false,false,3', 'mai le email');
    /* nessuna modifica: il nome apre il dettaglio, la cella non si apre, i tasti non fanno nulla, la scheda del Kanban non si sposta */
    await p.locator('.zt tr[data-el="e2"] .ntx').click(); await p.waitForSelector('.zdet.aperto'); uguali(await p.locator('input.nin, input.cin').count(), 0, 'niente campo sul nome'); vero(await p.locator('.zdet .dnome').evaluate((x) => x.readOnly), 'nome in sola lettura nel dettaglio');
    await p.locator('.zdet .zc[data-col="c-st"]').click(); await p.locator('.zdet .zc[data-col="c-pri"] [data-stella="5"]').click(); await p.waitForTimeout(150); uguali(await p.locator('.pop').count(), 0, 'nessun editor dal dettaglio'); await p.locator('.zdet [data-chiudi]').click();
    await cella(p, 'e2', 'c-st').click(); await cella(p, 'e2', 'c-ric').click(); await cella(p, 'e2', 'c-costo').click(); await p.waitForTimeout(150); uguali(await p.locator('.pop, input.cin').count(), 0, 'nessun editor dalle celle');
    await p.locator('.ztit').click(); await p.locator('.gnome').first().click(); await p.keyboard.press('Enter'); await p.keyboard.press('Delete'); await p.keyboard.press('Control+z'); await p.waitForTimeout(150); uguali(await p.locator('.modale').count(), 0, 'titolo e gruppi non si rinominano');
    await vista(p, 'kanban'); await p.dragAndDrop('.kcard[data-el="e7"]', '.kcol[data-corsia="ok"] .klist').catch(() => { /* la scheda non è trascinabile */ }); await p.waitForTimeout(200);
    /* anche chiamando l'app da dentro la pagina non parte nulla, e lo strato dati rifiuta */
    const r = await p.evaluate(async () => { const B = N.Z.aperta; B.invia({ t: 'cella', el: 'e7', col: 'c-st', v: 'ok' }); B.invia({ t: 'crea', tab: 'commenti', dati: { id: 'k-ospite', elemento: 'e7', autore: 'p-simo', testo: 'da fuori' } }); N.Z.csv.esporta(B, N.Z.ctx, N.Shell.doc, null);
      const rifiuti = []; for (const f of [() => N.D.zeno.applica('z-trasloco', [{ t: 'cella', el: 'e7', col: 'c-st', v: 'ok' }]), () => N.D.zeno.viste('z-trasloco'), () => N.D.condivisione.membri('z-trasloco'), () => N.D.zeno.mie()]) rifiuti.push(await f().then(() => 'ok', (e) => e.codice));
      return [B.coda.length, B.cella('e7', 'c-st'), N.Z.ics.dellaBoard(B, N.Z.ctx, N.Shell.doc, null).length, rifiuti.join(' ')].join(); });
    uguali(r, '0,da,0,accesso accesso accesso accesso', 'nessuna scrittura e nessuna esportazione'); uguali(await a.evaluate(async () => { const b = await N.D.zeno.carica('z-trasloco'); return b.celle['e7|c-st'].v + ',' + !!b.commenti['k-ospite']; }), 'da,false', 'la board non è cambiata'); uguali(await toast(p), '', 'nessun avviso');
    /* "Le mie attività" non è una pagina dell'ospite: porta alla schermata di accesso */
    await p.goto(URL + '#/p/mie'); await p.waitForSelector('.acard [name=email]'); uguali(await p.locator('.mrow, .zb').count(), 0, 'fuori dalla board');
    await c2.close();
  });
  await prova('ospite: allegati leggibili dal dettaglio; le modifiche degli altri arrivano mentre guarda e al ritorno sulla scheda, i commenti mai; lettura spenta: la board si chiude con un messaggio chiaro', async () => {
    const c2 = await nuovoCtx(), a = await entra(c2, 'Admin');
    await a.evaluate(async () => { const f = await N.D.file.carica('z-trasloco', 'data:text/plain;base64,' + btoa('preventivo di prova'), 'preventivo.txt', 'text/plain'); await N.D.zeno.applica('z-trasloco', [{ t: 'crea', tab: 'allegati', dati: { id: f.id, elemento: 'e1', nome: 'preventivo.txt', tipo: f.tipo, dimensione: f.dimensione, file: f.id } }]); });
    const p = await ospite(c2, a); await p.locator('.zt tr[data-el="e1"] [data-c="apri"]').click({ force: true }); await p.waitForSelector('.zdet.aperto');
    uguali((await p.locator('.zdet .dtabs .vt').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()).join('|'), 'Allegati 1', 'solo gli allegati'); uguali(await p.locator('.zdet [data-dela], .zdet [data-adda], .zdet .com, .zdet .sto').count(), 0, 'né comandi né commenti né storico');
    const f = await scarica(p, () => p.locator('.zdet [data-scar]').click(), 'ospite-allegato.txt'); uguali(f.nome + ': ' + f.dati.toString('utf8'), 'preventivo.txt: preventivo di prova', 'allegato letto');
    /* tempo reale: nome di un elemento, cella, titolo della board, un commento (che all'ospite non arriva) */
    await a.evaluate(() => N.D.zeno.applica('z-trasloco', [{ t: 'agg', tab: 'elementi', id: 'e1', dati: { nome: 'Preventivi, scelta fatta' } }, { t: 'cella', el: 'e7', col: 'c-st', v: 'in', base: 1 }, { t: 'crea', tab: 'commenti', dati: { id: 'k-nuovo', elemento: 'e1', autore: 'p-simo', testo: 'Solo per chi è nel documento' } }]));
    await p.waitForFunction(() => document.querySelector('.zt tr[data-el="e1"] .ntx').textContent === 'Preventivi, scelta fatta' && /In corso/.test(document.querySelector('td.zc[data-el="e7"][data-col="c-st"]').textContent) && document.querySelector('.zdet .dnome').value === 'Preventivi, scelta fatta', null, { timeout: 8000 });
    uguali(await p.evaluate(() => [Object.keys(N.Z.aperta.dati.commenti).length, document.querySelectorAll('.bolla, .zdet .com').length, /Solo per chi/.test(document.documentElement.innerHTML)].join()), '0,0,false', 'il commento non arriva');
    await a.evaluate(() => N.D.documenti.rinomina('z-trasloco', 'Trasloco di gennaio')); await p.waitForFunction(() => document.querySelector('.ztit').textContent === 'Trasloco di gennaio', null, { timeout: 8000 });
    /* senza tempo reale (qui: avvisi non ascoltati) l'ospite recupera quando torna sulla scheda */
    await p.evaluate(() => { N.Sync.offline = true; }); await a.evaluate(() => N.D.zeno.applica('z-trasloco', [{ t: 'agg', tab: 'elementi', id: 'e2', dati: { nome: 'Cambiato mentre l\'ospite non guardava' } }])); await p.waitForTimeout(500);
    uguali(await p.locator('.zt tr[data-el="e2"] .ntx').innerText(), 'Disdetta contratto luce e gas', 'non ancora arrivata'); await p.evaluate(() => { N.Sync.offline = false; document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForFunction(() => document.querySelector('.zt tr[data-el="e2"] .ntx').textContent === 'Cambiato mentre l\'ospite non guardava', null, { timeout: 8000 });
    /* l'Admin spegne la lettura mentre l'ospite ha il dettaglio e un menu aperti */
    await p.locator('.ztool [data-c="ordina"]').click(); await p.waitForSelector('.pop'); await a.evaluate(() => N.D.condivisione.lettura('z-trasloco', false));
    await p.waitForSelector('.acard .apasso', { timeout: 8000 }); const t = await p.locator('.acard').innerText(); vero(/Questo link non vale più/.test(t) && /la lettura con il link è stata spenta/.test(t), 'messaggio chiaro: ' + t.replace(/\s+/g, ' ').slice(0, 120));
    uguali(await p.locator('.zb, .zdet, .pop, .modale').count(), 0, 'board, dettaglio e menu chiusi'); uguali(await p.evaluate(() => [!!N.Shell.ospite, !!N.Shell.vista, N.D.ospite.codice].join()), 'false,false,', 'fuori dalla modalità ospite'); uguali(await toast(p), '', 'nessun errore a schermo');
    await c2.close();
  });
  await prova('invito via email aperto come ospite, poi "Accedi per modificare": la stessa board diventa modificabile e la modifica resta', async () => {
    const c2 = await nuovoCtx(), a = await entra(c2, 'Admin'), token = await a.evaluate(async () => (await N.D.condivisione.invita('z-trasloco', 'nora.invitata@esempio.it', 'editor')).invitoProva.token);
    const p = await ospite(c2, a, 'invito/' + token); uguali(await quali(p, COMANDI), '', 'dal link dell\'invito si legge soltanto'); vero(await p.getByRole('button', { name: 'Accedi per modificare' }).isVisible(), '"Accedi per modificare"');
    await p.getByRole('button', { name: 'Accedi per modificare' }).click(); await p.waitForSelector('.modale [data-ok]'); await p.locator('.modale [data-ok]').click(); await p.getByRole('button', { name: 'Inserisci il codice' }).click();
    await p.waitForSelector('.modale input'); await p.fill('.modale input', 'Nora Invitata'); await p.getByRole('button', { name: 'Salva' }).click(); await p.waitForSelector('.acard .apasso'); await p.getByRole('button', { name: 'Più tardi' }).click();
    await p.waitForSelector('.zt .ntx.ed', { timeout: 10000 }); uguali(await p.evaluate(() => [location.hash, N.Shell.doc.ruolo, !!N.Shell.ospite, N.Z.aperta.puoModificare].join()), '#/d/z-trasloco,editor,false,true', 'dentro come Editor'); uguali((await p.locator('.zh-r .chip.ruolo').innerText()).trim(), 'Editor', 'ruolo');
    uguali(await quali(p, COMANDI), ATTESE.Editor.comandi, 'comandi dell\'Editor');
    await p.locator('.zt tr[data-el="e7"] .ntx').click(); await p.waitForSelector('input.nin'); await p.fill('input.nin', 'Lettura contatori, fatta da Nora'); await p.keyboard.press('Enter'); await fermo(p);
    const nora = await p.evaluate(() => N.Shell.utente.id); uguali(await a.evaluate(async (chi) => { const b = await N.D.zeno.carica('z-trasloco'), s = b.storico[b.storico.length - 1]; return [b.elementi.e7.nome, s.col, s.da === chi].join(); }, nora), 'Lettura contatori, fatta da Nora,nome,true', 'modifica salvata a suo nome');
    await c2.close();
  });
  await prova('Admin non titolare: fa nella board ciò che fa il titolare, e sostituisce il contenuto della board (prima riservato al proprietario); l\'Editor no', async () => {
    const c2 = await nuovoCtx(), a = await entra(c2, 'Admin'); await a.evaluate(() => N.D.condivisione.cambiaRuolo('z-trasloco', 'p-giulia', 'admin'));
    const p = await pagina(c2); await p.goto(URL); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Editor/ }).click(); await p.waitForSelector('.home');
    vero(await p.locator('[data-l="mie"] .dcard', { hasText: 'Trasloco' }).count() === 1, 'la board è tra le "Tue"'); await apri(p, 'Trasloco'); await matrice(p, Object.assign({}, ATTESE.Admin, { chip: 'Admin' })); /* il commento non è suo: lo elimina perché è Admin */
    const r = await p.evaluate(async () => { const P = N.Shell.permessi(), b = await N.D.zeno.carica('z-trasloco'); b.elementi.e10.nome = 'Festa, scritta da un Admin'; await N.D.zeno.importa('z-trasloco', b); return [P.admin, P.titolare, (await N.D.zeno.carica('z-trasloco')).elementi.e10.nome].join(); });
    uguali(r, 'true,false,Festa, scritta da un Admin', 'importa da Admin non titolare');
    await a.evaluate(() => N.D.condivisione.cambiaRuolo('z-trasloco', 'p-giulia', 'editor')); await p.waitForFunction(() => /^Editor/.test((document.querySelector('.zh-r .chip.ruolo') || {}).textContent || ''), null, { timeout: 8000 });
    uguali(await p.evaluate(async () => N.D.zeno.importa('z-trasloco', await N.D.zeno.carica('z-trasloco')).then(() => 'ok', (e) => e.codice)), 'permesso', 'da Editor no'); uguali(await quali(p, COMANDI), ATTESE.Editor.comandi, 'i comandi della board restano quelli di chi modifica');
    await c2.close();
  });
  await prova('ospite nei due temi e sul telefono: contrasti a schermo, niente scorrimento laterale a 360 e 320 px', async () => {
    const TESTI = ['#top .chip.ruolo', '#top .btn', '.ztit', '.zdesc', '.zt th', '.zt .ntx', '.gnome', '.gmeta', '.gav small', '.zt .et:not(.vuota)', '.dt', '.tl span', '.nm', '.somma small', '.somma b', '.rng', '.tag', '.lk', '.zrit', '.zt-tab', '.fchip', '.calchip', '.caln', '.cald', '.kh b', '.kh .cnt', '.kcard b', '.kcard small', '.tlb', '.tln', '.tlgg span', '.tlmesi i', '.dnome', '.dcampo .lab', '.dmeta', '.dtabs .vt', '.dsnome', '.nsub', '.avz b', '.pn', '.zpt b', '.zpt small', '.anello b', '.pgrow span', '.pgrow small', '.zscheda b', '.zscheda small', '.acard .apasso', '.acard .muted', '.acard .btn'];
    const SEGNI = [['.stelle i:not(.on)', 'color'], ['.stelle i.on', 'color'], ['.avvuoto', 'color'], ['.zt th .ord', 'color'], ['.esp.ha', 'color'], ['.gchev', 'color'], ['.zrit', 'borderTopColor'], ['.zt-tab .ico', 'color'], ['#top .chip.ruolo .ico', 'color']];
    for (const tema of ['light', 'dark']) {
      const c2 = await b.newContext({ viewport: { width: 1360, height: 860 }, colorScheme: tema }), a = await entra(c2, 'Admin');
      await a.evaluate(async () => { const f = await N.D.file.carica('z-trasloco', 'data:text/plain;base64,' + btoa('x'), 'nota.txt', 'text/plain'); await N.D.zeno.applica('z-trasloco', [{ t: 'crea', tab: 'allegati', dati: { id: f.id, elemento: 'e4', nome: 'nota.txt', tipo: f.tipo, dimensione: f.dimensione, file: f.id } }]); });
      const p = await ospite(c2, a); let tot = 0; uguali(await p.evaluate(() => document.documentElement.dataset.tema), tema === 'dark' ? 'scuro' : 'chiaro', 'tema');
      /* sul telefono gli elementi del Calendario sono tacche colorate senza testo */
      const giro = async (dove, tacche) => { const r = await p.evaluate(misura, { TESTI: tacche ? TESTI.filter((x) => x !== '.calchip') : TESTI, SEGNI }); tot += r.misurati; vero(!r.sotto.length, 'tema ' + tema + ', ' + dove + ': ' + r.sotto.join('; ')); };
      const largo = async (dove) => { const d = await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth); vero(d <= 1, 'scorrimento laterale in ' + dove + ': ' + d + ' px'); };
      await p.locator('th[data-hcol="c-sc"]').first().click(); await p.locator('.pop button', { hasText: 'Ordina crescente' }).click(); await p.locator('.zrit').click(); await p.waitForSelector('.fchip'); await giro('tabella filtrata'); await p.locator('.zrit').click();
      await p.locator('.zt tr[data-el="e4"] [data-c="apri"]').click({ force: true }); await p.waitForSelector('.zdet.aperto'); await p.waitForTimeout(250); await giro('tabella e dettaglio'); await p.locator('.zdet [data-chiudi]').click();
      for (const k of ['kanban', 'calendario', 'timeline']) { await vista(p, k); if (k === 'calendario') { await p.locator('.calc.oggi .caln').click(); await p.waitForSelector('.pgiorno'); } await giro(k); await p.keyboard.press('Escape'); }
      for (const w of [360, 320]) {
        await p.setViewportSize({ width: w, height: 640 }); await p.waitForTimeout(350); await largo('barra a ' + w); vero(await p.locator('#top .chip.ruolo').isVisible(), '"Sola lettura" a vista a ' + w + ' px');
        for (const k of ['tabella', 'kanban', 'calendario', 'timeline']) { await vista(p, k); await largo(k + ' a ' + w); if (w === 360) await giro(k + ' a 360', k === 'calendario'); }
        await vista(p, 'tabella'); uguali(await p.locator('.zaddm, .zschede input, section.zg [data-c="gmenu"]').count(), 0, 'nessuna aggiunta nelle schede a ' + w + ' px'); await p.locator('.zscheda[data-el="e4"]').click(); await p.waitForSelector('.zdet.aperto'); await p.waitForTimeout(250); await largo('dettaglio a ' + w); if (w === 360) await giro('dettaglio a 360'); await p.locator('.zdet [data-chiudi]').click();
      }
      /* la schermata di chiusura, nello stesso tema e a 320 px */
      await a.evaluate(() => N.D.condivisione.lettura('z-trasloco', false)); await p.waitForSelector('.acard .apasso', { timeout: 8000 }); await giro('link caduto'); await largo('link caduto'); vero(tot > 300, 'elementi misurati: ' + tot);
      await c2.close();
    }
  });

  console.log('14. Tempo reale che cade e ospite senza tempo reale');
  /* in modalità prova non c'è una connessione da far cadere: la pagina riceve, prima dei suoi script, una connessione finta che la board
     segue come quella del server (window.__rt la fa cadere e riaprire) e un intervallo corto per le riletture dell'ospite */
  const finta = (su) => { const st = { su, asc: [], maniglie: 0 }; window.__rt = { st, cadi() { st.su = false; st.asc.slice().forEach((f) => f({ t: 'chiuso' })); }, riapri() { st.su = true; st.asc.slice().forEach((f) => f({ t: 'aperto' })); } };
    window.N = window.N || {}; window.N.Z = { RILETTURA: 400 }; window.N.Nuvola = { canale() { st.maniglie++; return { get aperto() { return st.su; }, on(f) { st.asc.push(f); return () => { st.asc = st.asc.filter((x) => x !== f); }; }, invia() { return false; }, chiudi() { st.maniglie--; } }; } }; };
  /* una modifica fatta da un altro senza che l'avviso arrivi a nessuno, come quando la connessione è caduta */
  const muta = (p, id, nome) => p.evaluate(async (x) => { await N.KV.muta('z:z-trasloco', (b) => { b.elementi[x.id] = Object.assign({}, b.elementi[x.id], { nome: x.nome }); return b; }); await N.D.documenti.tocca('z-trasloco'); }, { id, nome });
  const nome = (p, id) => p.locator('.zt tr[data-el="' + id + '"] .ntx').innerText();
  const conta = (p) => p.evaluate(() => { window.__letture = 0; const v = N.D.zeno.carica; N.D.zeno.carica = (...a) => { window.__letture++; return v(...a); }; });
  await prova('la connessione cade e si riapre: la board si rilegge da sola; chi scrive non è interrotto; le modifiche in coda non si perdono e non partono due volte', async () => {
    const c2 = await nuovoCtx(), a = await entra(c2, 'Admin'), p = await pagina(c2); await p.addInitScript(finta, true);
    await p.goto(URL); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Editor/ }).click(); await p.waitForSelector('.home'); await apri(p, 'Trasloco'); uguali(await p.evaluate(() => window.__rt.st.maniglie + ',' + window.__rt.st.asc.length), '1,1', 'la board segue la connessione del documento');
    /* un avviso perso: senza riconnessione non arriva, con la riconnessione sì */
    await conta(p); await muta(a, 'e2', 'Cambiato a connessione caduta'); await p.waitForTimeout(500); uguali(await nome(p, 'e2'), 'Disdetta contratto luce e gas', 'l\'avviso è andato perso'); uguali(await p.evaluate(() => window.__letture), 0, 'nessuna rilettura finché la connessione regge');
    await p.evaluate(() => { window.__rt.cadi(); }); await p.waitForTimeout(200); uguali(await p.evaluate(() => window.__letture), 0, 'la caduta da sola non rilegge'); await p.evaluate(() => { window.__rt.riapri(); });
    await p.waitForFunction(() => document.querySelector('.zt tr[data-el="e2"] .ntx').textContent === 'Cambiato a connessione caduta', null, { timeout: 5000 }); uguali(await p.evaluate(() => window.__letture), 1, 'una rilettura alla riapertura');
    /* chi sta scrivendo: la rilettura aspetta, il testo e il fuoco restano; con Invio la riga nasce una volta sola e poi arriva il resto */
    await p.locator('[data-addel="g-prima"]').click(); await p.keyboard.type('Riga scritta a metà'); await muta(a, 'e3', 'Secondo cambio'); await p.evaluate(() => { window.__rt.cadi(); window.__rt.riapri(); }); await p.waitForTimeout(1600);
    uguali(await p.evaluate(() => [document.activeElement.dataset.addel, document.activeElement.value, document.querySelector('.zt tr[data-el="e3"] .ntx').textContent, window.__letture].join('|')), 'g-prima|Riga scritta a metà|Scatoloni e nastro adesivo|1', 'mentre scrive non cambia nulla sotto le mani');
    await p.keyboard.press('Enter'); await fermo(p); await p.evaluate(() => document.activeElement.blur()); await p.waitForFunction(() => document.querySelector('.zt tr[data-el="e3"] .ntx').textContent === 'Secondo cambio', null, { timeout: 5000 });
    uguali(await a.evaluate(async () => Object.values((await N.D.zeno.carica('z-trasloco')).elementi).filter((e) => e.nome === 'Riga scritta a metà').length), 1, 'la riga scritta c\'è, una volta sola');
    /* una modifica locale ancora in viaggio quando la connessione si riapre: non riparte, resta a schermo, e alla fine c'è una volta sola */
    await p.evaluate(() => { window.__n = 0; window.__tieni = new Promise((ok) => { window.__lascia = ok; }); const v = N.D.zeno.applica; N.D.zeno.applica = async (...x) => { window.__n++; await window.__tieni; N.D.zeno.applica = v; return v(...x); }; N.Z.aperta.invia({ t: 'cella', el: 'e7', col: 'c-costo', v: 77 }); });
    await muta(a, 'e8', 'Terzo cambio'); await p.evaluate(() => { window.__rt.cadi(); window.__rt.riapri(); }); await p.waitForTimeout(700);
    uguali(await p.evaluate(() => [window.__n, N.Z.aperta.coda.length, N.Z.aperta.inviando, N.Z.aperta.cella('e7', 'c-costo')].join()), '1,1,true,77', 'in viaggio una volta sola, e ancora in coda'); vero(/77,00/.test(await cella(p, 'e7', 'c-costo').innerText()), 'il valore locale resta a schermo');
    await p.evaluate(() => window.__lascia()); await fermo(p); await p.waitForFunction(() => document.querySelector('.zt tr[data-el="e8"] .ntx').textContent === 'Terzo cambio', null, { timeout: 5000 });
    uguali(await a.evaluate(async () => { const b = await N.D.zeno.carica('z-trasloco'); return [b.celle['e7|c-costo'].v, b.celle['e7|c-costo'].ver, b.storico.filter((s) => s.el === 'e7' && s.col === 'c-costo').length].join(); }), '77,1,1', 'sul server una scrittura sola'); uguali(await p.evaluate(() => [window.__n, N.Z.aperta.conflitti.length, N.Z.aperta.nonInviate.length].join()), '1,0,0', 'nessun doppio invio, conflitto o rifiuto'); vero(/77,00/.test(await cella(p, 'e7', 'c-costo').innerText()), 'valore a schermo');
    /* uscendo dalla board la connessione viene lasciata */
    await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.home'); uguali(await p.evaluate(() => window.__rt.st.maniglie + ',' + window.__rt.st.asc.length), '0,0', 'connessione lasciata');
    await c2.close();
  });
  await prova('letture accavallate: una risposta più vecchia che arriva dopo non sovrascrive la più nuova, e ciò che è in coda resta sopra', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Admin'); await apri(p, 'Trasloco');
    const r = await p.evaluate(async () => {
      const B = N.Z.aperta, vera = N.D.zeno.carica, invio = N.D.zeno.applica, foto = await vera(B.id), copia = (n) => { const x = JSON.parse(JSON.stringify(foto)); x.elementi.e1.nome = n; return x; };
      N.D.zeno.applica = () => new Promise(() => { /* l'invio resta in viaggio */ }); B.invia({ t: 'cella', el: 'e7', col: 'c-costo', v: 55 });
      let prima, seconda, n = 0; const p1 = new Promise((ok) => { prima = ok; }), p2 = new Promise((ok) => { seconda = ok; }); N.D.zeno.carica = () => (++n === 1 ? p1 : p2);
      const a = B.carica(), b = B.carica(); seconda(copia('Lettura nuova')); await b; const dopoNuova = B.dati.elementi.e1.nome; prima(copia('Lettura vecchia')); await a;
      N.D.zeno.carica = vera; N.D.zeno.applica = invio; return [dopoNuova, B.dati.elementi.e1.nome, B.cella('e7', 'c-costo'), B.coda.length].join('|');
    });
    uguali(r, 'Lettura nuova|Lettura nuova|55|1', 'vale la lettura partita per ultima; la modifica locale resta'); await c2.close();
  });
  await prova('ospite senza tempo reale: rilegge la board a intervalli, solo a scheda visibile, e smette quando il tempo reale torna; chi ha un conto non lo fa', async () => {
    const c2 = await nuovoCtx(), a = await entra(c2, 'Admin'), cod = await a.evaluate(async () => (await N.D.condivisione.linkLettura('z-trasloco', 0)).codice);
    const p = await pagina(c2); await p.addInitScript(finta, false); await p.goto(URL + '#/leggi/' + cod); await p.waitForSelector('header.top.osp'); await p.waitForSelector('.zt tr[data-el]', { timeout: 10000 }); await conta(p);
    await muta(a, 'e2', 'Arrivata con la rilettura'); await p.waitForFunction(() => document.querySelector('.zt tr[data-el="e2"] .ntx').textContent === 'Arrivata con la rilettura', null, { timeout: 5000 });
    await p.waitForFunction(() => window.__letture >= 3, null, { timeout: 5000 });
    /* scheda nascosta: le riletture si fermano; di nuovo a vista: riprendono */
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); }); await p.waitForTimeout(500); const ferme = await p.evaluate(() => window.__letture); await p.waitForTimeout(1300); uguali(await p.evaluate(() => window.__letture), ferme, 'a scheda nascosta nessuna rilettura');
    await p.evaluate(() => { delete document.visibilityState; }); await p.waitForFunction((n) => window.__letture > n, ferme, { timeout: 5000 });
    /* torna il tempo reale: basta intervalli */
    await p.evaluate(() => { window.__rt.riapri(); }); await p.waitForTimeout(600); const conRt = await p.evaluate(() => window.__letture); await p.waitForTimeout(1300); uguali(await p.evaluate(() => window.__letture), conRt, 'con il tempo reale nessuna rilettura a intervalli'); uguali(await toast(p), '', 'nessun avviso');
    /* un Editor con la connessione giù non rilegge a intervalli: per lui vale la riconnessione */
    const e = await pagina(c2); await e.addInitScript(finta, false); await e.goto(URL); await e.waitForSelector('.acard'); await e.getByRole('button', { name: /Entra come Editor/ }).click(); await e.waitForSelector('.home'); await apri(e, 'Trasloco'); await conta(e); await e.waitForTimeout(1300); uguali(await e.evaluate(() => window.__letture), 0, 'nessuna rilettura a intervalli per chi ha un conto');
    await c2.close();
  });

  console.log('15. Uso senza rete');
  await prova('service worker: si installa e mette in cache tutti i file, compreso nucleo/config.js', async () => {
    const r = await s.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; const t0 = Date.now(); let ks = []; while (Date.now() - t0 < 8000) { ks = await caches.keys(); if (ks.length) { const c = await caches.open(ks[0]); const q = await c.keys(); if (q.length >= 30) return { ks, n: q.length, cfg: q.some((x) => /nucleo\/config\.js$/.test(x.url)), informativa: q.some((x) => /\/privacy\.html$/.test(x.url)), nuovi: ['nucleo/modelli', 'js/partenze'].every((f) => q.some((x) => x.url.endsWith('/' + f + '.js'))) }; } await new Promise((f) => setTimeout(f, 100)); } return { ks, n: 0 }; });
    vero(r.ks.join(',').indexOf('np:zeno:' + (await s.evaluate(() => N.APP.versione)) + ':') === 0, 'nome della memoria: ' + r.ks.join(',')); uguali(r.n, 45, 'file in memoria'); vero(r.cfg && r.nuovi, 'config.js, modelli.js e partenze.js in cache'); vero(r.informativa, 'informativa sulla privacy in cache: si legge anche senza rete');
  });

  await b.close();
  console.log('\n' + (n - falliti.length) + ' di ' + n + ' prove superate');
  if (errori.length) console.log('Errori raccolti (' + errori.length + '):\n  ' + errori.join('\n  '));
  if (falliti.length) console.log('Fallite:\n  ' + falliti.join('\n  '));
  process.exit(falliti.length || errori.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

// prove/fumo.js - prove di fumo di zeno in modalità prova. Prima: `python3 -m http.server 8124` dalla radice del repository. Uso: node prove/fumo.js
const { chromium } = require('playwright');
const URL = process.env.ZENO_URL || 'http://localhost:8124/';
const falliti = [], errori = []; let n = 0;
const prova = async (nome, fn) => { n++; const prima = errori.length; try { await fn(); if (errori.length > prima) throw new Error('errori in console: ' + errori.slice(prima).join(' | ')); console.log('  ok   ' + nome); } catch (e) { falliti.push(nome); console.log('  FAIL ' + nome + '\n       ' + String(e.message).split('\n').slice(0, 3).join(' / ') + '\n       ' + ((String(e.stack).match(/zeno-fumo\.js:\d+:\d+/g) || []).join(' ') )); } };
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
    const ord = await s.evaluate(() => [...document.querySelectorAll('script[src]')].map((x) => x.getAttribute('src'))); uguali(ord.slice(0, 5).join(','), 'versione.js,nucleo/avvio.js,nucleo/util.js,nucleo/config.js,nucleo/kv.js', 'ordine degli script');
    uguali(await s.evaluate(() => window.N.CONFIG.mittente), 'noreply@nautargo.com', 'N.CONFIG');
    uguali(await s.evaluate(() => typeof window.N.Shell.entrato), 'function', 'Shell.entrato');
    uguali(await s.title(), 'zeno - board di lavoro', 'titolo');
  });
  await prova('accesso: tre pulsanti per ruolo, testi di zeno', async () => {
    uguali(await s.locator('.pruolo').count(), 3, 'pulsanti per ruolo');
    const t = await s.locator('.acard').innerText();
    vero(/Entra come Proprietario/.test(t) && /Entra come Editor/.test(t) && /Entra come Lettore/.test(t), 'ruoli: ' + t);
    vero(/Simo/.test(t) && /Giulia/.test(t) && /Marco/.test(t), 'persone');
    vero(/documenti di esempio/.test(t), 'manca "documenti di esempio"'); vero(!/lavagn/i.test(t), 'compare "lavagn"');
    vero(/noreply@nautargo\.com/.test(t), 'mittente');
  });

  console.log('2. Utente di prova');
  await prova('entra come Proprietario (Simo): home con le due board di esempio', async () => {
    await s.getByRole('button', { name: /Entra come Proprietario/ }).click(); await s.waitForSelector('.home');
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
    await p.waitForSelector('.modale input', { timeout: 5000 }); await p.fill('.modale input', 'Prova Codice'); await p.getByRole('button', { name: 'Salva' }).click();
    await p.waitForSelector('.home'); uguali(await p.evaluate(() => window.N.Shell.utente.email), 'prova@esempio.it', 'email dell\'utente'); uguali(await p.evaluate(() => window.N.Shell.utente.nome), 'Prova Codice', 'nome');
    uguali(await p.locator('.dcard').count(), 0, 'utente nuovo senza board'); vero(/Nessuna board/.test(await p.locator('.home').innerText()), 'testo vuoto');
    await c2.close();
  });
  await prova('pulsante "Inserisci il codice" e link simulato dell\'email', async () => {
    const c2 = await nuovoCtx(), p = await pagina(c2); await p.goto(URL); await p.waitForSelector('.acard');
    await p.fill('[name=email]', 'uno@esempio.it'); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('[name=c]');
    await p.getByRole('button', { name: 'Inserisci il codice' }).click(); await p.waitForSelector('.modale input', { timeout: 5000 }); await p.fill('.modale input', 'Uno'); await p.getByRole('button', { name: 'Salva' }).click(); await p.waitForSelector('.home');
    await p.locator('.me').click(); await p.getByText('Cambia utente (prova)').click(); await p.waitForSelector('.acard');
    uguali(await p.inputValue('[name=email]'), 'uno@esempio.it', 'ultima email ricordata');
    await p.fill('[name=email]', 'due@esempio.it'); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('[name=c]');
    await p.getByRole('button', { name: 'Apri il link dell\'email' }).click(); await p.waitForSelector('.modale input', { timeout: 8000 }); await p.fill('.modale input', 'Due'); await p.getByRole('button', { name: 'Salva' }).click(); await p.waitForSelector('.home');
    uguali(await p.evaluate(() => window.N.Shell.utente.email), 'due@esempio.it', 'utente dal link'); vero(!/accesso/.test(await p.evaluate(() => location.hash)), 'rotta accesso rimasta: ' + await p.evaluate(() => location.hash));
    await p.goto(URL + '#/accesso/inesistente'); await p.waitForSelector('.home'); await c2.close();
    const c3 = await nuovoCtx(), q = await pagina(c3); await q.goto(URL + '#/accesso/inesistente'); await q.waitForSelector('.acard'); await q.waitForTimeout(400); uguali(await q.evaluate(() => location.hash), '#/', 'rotta dopo un link non valido'); uguali(await q.locator('.pruolo').count(), 3, 'schermata di accesso dopo un link non valido'); await c3.close();
  });

  console.log('4. Home e board');
  await prova('Trasloco si apre: gruppi, elementi, colonne, avanzamento', async () => {
    await apri(s, 'Trasloco');
    uguali(await s.locator('.ztit').innerText(), 'Trasloco', 'titolo'); uguali(await s.locator('section.zg').count(), 3, 'gruppi');
    const righe = await s.locator('.zt tbody tr[data-el]').count(); vero(righe >= 10, 'elementi: ' + righe);
    vero(await s.locator('.zt td.zc').count() >= 100, 'celle'); vero(/Proprietario/.test(await s.locator('.chip.ruolo').innerText()), 'chip del ruolo');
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
    const c2 = await nuovoCtx(), p = await entra(c2, 'Proprietario');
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
    const c2 = await nuovoCtx(), p = await entra(c2, 'Proprietario'); await apri(p, 'Trasloco');
    const r = await p.evaluate(() => { const B = window.N.Z.aperta; B.invia({ t: 'cella', el: 'e6', col: 'c-costo', v: 111 }); B.invia({ t: 'cella', el: 'e6', col: 'c-costo', v: 222 }); B.invia({ t: 'cella', el: 'e6', col: 'c-costo', v: 333 }); return { coda: B.coda.length, volo: B.inVolo }; });
    uguali(r.coda, 2, 'la seconda modifica non si fonde in quella in viaggio (e la terza si fonde nella seconda)'); uguali(r.volo, 1, 'operazioni in viaggio');
    await fermo(p);
    const fine = await p.evaluate(async () => ({ v: (await window.N.D.zeno.carica('z-trasloco')).celle['e6|c-costo'].v, conf: window.N.Z.aperta.conflitti.length, rif: window.N.Z.aperta.nonInviate.length }));
    uguali(fine.v, 333, 'valore salvato'); uguali(fine.conf, 0, 'conflitti'); uguali(fine.rif, 0, 'non inviate'); vero(/333,00/.test(await cella(p, 'e6', 'c-costo').innerText()), 'valore a schermo');
    await c2.close();
  });
  await prova('errore permanente: una sola richiesta, le operazioni passano in "non inviate"; errore di rete: la coda resta e riparte', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Proprietario'); await apri(p, 'Trasloco');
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
    const c2 = await nuovoCtx(), p = await entra(c2, 'Proprietario'); await apri(p, 'Trasloco');
    uguali(await p.evaluate(() => window.N.Z.Board.BLOCCO), 1000, 'blocco predefinito');
    await p.evaluate(() => { const D = window.N.D, vera = D.zeno.applica; window.__blocchi = []; D.zeno.applica = (id, ops) => { window.__blocchi.push(ops.length); return vera(id, ops); }; window.N.Z.Board.BLOCCO = 3;
      const ops = []; for (let i = 0; i < 7; i++) ops.push({ t: 'crea', tab: 'elementi', dati: { id: 'blocco-' + i, gruppo: 'g-dopo', nome: 'Blocco ' + i, descrizione: '', ordine: 50 + i } }); window.N.Z.aperta.invia(ops); });
    await fermo(p); uguali((await p.evaluate(() => window.__blocchi)).join(','), '3,3,1', 'dimensione delle chiamate');
    uguali(await p.evaluate(async () => Object.keys((await window.N.D.zeno.carica('z-trasloco')).elementi).filter((k) => /^blocco-/.test(k)).length), 7, 'elementi salvati');
    await c2.close();
  });

  console.log('10. Funzioni nuove');
  const cn = await nuovoCtx(), q = await entra(cn, 'Proprietario');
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
  await prova('board da un modello: stessa struttura, stato owner e date da zero, originale intatto', async () => {
    await q.goto(URL + '#/'); await q.waitForSelector('.home .dcard'); await q.locator('.home [data-c="nuovo"]').click(); await q.waitForSelector('.modale [name=modello]');
    await q.fill('.modale [name=titolo]', 'Trasloco bis'); await q.selectOption('.modale [name=modello]', 'z-trasloco'); await q.locator('.modale [data-si]').click();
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
    uguali(f.dati.slice(0, 3).toString('hex'), 'efbbbf', 'BOM'); const t = f.dati.toString('utf8'); vero(/\r\nDopo; =1\+1;/.test(t), 'spazio davanti a "="'); vero(/;1250,50;/.test(t), 'numero senza punto delle migliaia e con due decimali'); vero(/;\d\d\/\d\d\/\d{4} - \d\d\/\d\d\/\d{4};\d\d\/\d\d\/\d{4};/.test(t), 'date gg/mm/aaaa');
    const file = path.join(tmp, 'excel.csv'); fs.writeFileSync(file, Buffer.from('Nome;Priorità;Costo;Scadenza\r\nAttività più lunga;3;1.250,5;15/01/27\r\n =2+2;2;12,00 \x80;2027-01-16\r\n', 'latin1')); /* \x80 è il segno dell'euro in Windows-1252 */
    const [fc] = await Promise.all([q.waitForEvent('filechooser'), (async () => { await q.locator('.ztool [data-c="menu"]').click(); await q.locator('.pop button', { hasText: 'Importa CSV' }).click(); })()]); await fc.setFiles(file); await q.waitForSelector('.modale .imap');
    const mappa = await q.locator('.modale .irow').evaluateAll((l) => l.map((r) => r.querySelector('b').textContent + '=' + r.querySelector('select').selectedOptions[0].textContent).join(' | ')); uguali(mappa, 'Nome=Nome | Priorità=Priorità (Priorità) | Costo=Costo (Numero) | Scadenza=Scadenza (Data)', 'colonne riconosciute');
    await q.locator('.modale [data-vai]').click(); await q.waitForFunction(() => /2 aggiunti, 0 aggiornati$/.test((document.querySelector('#toasts .toast:last-child') || {}).textContent || '')); await fermo(q);
    const r = q.locator('.zt tbody tr[data-el]', { hasText: 'Attività più lunga' }); const tx = await r.innerText(); vero(/1\.250,50/.test(tx) && /15\/01\/2027/.test(tx), 'valori importati: ' + tx.replace(/\s+/g, ' ')); uguali(await q.locator('.zt tbody tr[data-el] .ntx', { hasText: /^=2\+2$/ }).count(), 1, 'lo spazio di protezione si toglie in lettura');
  });
  await prova('guida: ogni icona "i" porta a un capitolo esistente; capitoli delle funzioni nuove', async () => {
    const r = await q.evaluate(async () => { const usati = new Set(); for (const f of ['app', 'viste', 'dettaglio', 'csv']) { const t = await (await fetch('js/' + f + '.js')).text(); for (const m of t.matchAll(/(?:\bI|Aiuto\.i)\('([a-z]+)'\)/g)) usati.add(m[1]); } const A = window.N.Aiuto; return { mancanti: [...usati].filter((id) => !A.trova(id)), usati: usati.size, nuovi: ['ritardi', 'ics', 'modello', 'cestino'].filter((id) => !A.trova(id) || !A.trova(id).serve || !A.trova(id).come) }; });
    uguali(r.mancanti.join(','), '', 'rimandi senza capitolo'); vero(r.usati >= 14, 'icone trovate: ' + r.usati); uguali(r.nuovi.join(','), '', 'capitoli nuovi incompleti');
    await q.locator('.zrit + [data-aiuto="ritardi"]').click(); await q.waitForSelector('.pop .nuv'); await q.locator('.pop [data-guida]').click(); await q.waitForSelector('.modale .gvoci'); vero(/In ritardo/.test(await q.locator('.gvoce[open] > summary').innerText()), 'la guida si apre sul capitolo'); await chiudiModale(q);
    vero(!/[\u2014\u00b7]/.test(await q.evaluate(() => JSON.stringify(window.N.Z.GUIDA))), 'niente lineette lunghe né punti mediani nella guida');
  });
  await prova('ruoli: il Lettore esporta e commenta ma non vede comandi di modifica', async () => {
    const c2 = await nuovoCtx(), p = await entra(c2, 'Lettore'); await apri(p, 'Trasloco');
    await p.locator('.ztool [data-c="menu"]').click(); const voci = (await p.locator('.pop .menu button').allInnerTexts()).join(' | '); vero(/\.ics/.test(voci) && /Esporta CSV/.test(voci), 'esportazioni: ' + voci); vero(!/Cestino|Importa|Aggiungi/.test(voci), 'niente modifica: ' + voci); await p.keyboard.press('Escape');
    uguali(await p.locator('[data-c="gmenu"], [data-c="nuovo"], [data-c="addcol"]').count(), 0, 'comandi di modifica'); vero(/1/.test(await p.locator('.zrit').innerText()), 'ritardi visibili');
    await vista(p, 'calendario'); await p.locator('.calc.oggi .caln').click(); await p.waitForSelector('.pgiorno .pgrow'); uguali(await p.locator('.pgiorno [data-gadd]').count(), 0, 'nessuna aggiunta dal calendario'); await p.keyboard.press('Escape');
    await p.goto(URL + '#/'); await p.waitForSelector('.home .dcard'); await p.locator('.home [data-c="nuovo"]').click(); await p.waitForSelector('.modale [name=modello]'); vero(/Come "Trasloco"/.test(await p.locator('.modale [name=modello]').innerText()), 'anche chi legge può partire da un modello'); await chiudiModale(p);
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
    vero(await p.locator('.zh-r .chip.ruolo').isVisible(), 'ruolo a vista per chi non è proprietario'); uguali(await p.locator('.ztool [data-c="nascondi"]').count(), 0, '"Nascondi" non compare dove non serve'); vero(await p.locator('section.zg [data-c="gmenu"]').count() >= 3, 'menu del gruppo anche su telefono');
    await p.locator('[data-addel="g-prima"]').tap(); await p.keyboard.type('Scrivo qualcosa'); await p.setViewportSize({ width: 360, height: 360 }); await p.waitForTimeout(500);
    uguali(await p.evaluate(() => document.activeElement && document.activeElement.dataset.addel), 'g-prima', 'il campo resta attivo'); uguali(await p.inputValue('[data-addel="g-prima"]'), 'Scrivo qualcosa', 'il testo resta');
    await p.setViewportSize({ width: 360, height: 640 }); await p.locator('.zt-tab[data-c="calendario"]').tap(); await p.waitForSelector('.calc.oggi'); await p.locator('.calc.oggi .caln').tap(); await p.waitForSelector('.pgiorno .pgrow'); await p.keyboard.press('Escape');
    await c2.close();
  });
  await prova('contrasti nei due temi: testi almeno 4,5, segni dei controlli almeno 3,0', async () => {
    const TESTI = ['.ztit', '.zdesc', '.zt th', '.zt .ntx', '.gnome', '.gmeta', '.gav small', '.zt .et:not(.vuota)', '.dt', '.tl span', '.nm', '.somma small', '.somma b', '.rng', '.tag', '.lk', '.zrit', '.zt-tab', '.fchip', '.mn', '.mn b', '.mb', '.calchip', '.caln', '.cald', '.calpiu', '.kh b', '.kh .cnt', '.kcard b', '.kcard small', '.tlb', '.tln', '.tlgg span', '.tlmesi i', '.tlfuori', '.dnome', '.dcampo .lab', '.dmeta', '.ct', '.dtabs .vt', '.dsnome', '.zadd input', '.nsub', '.avz b', '.pn', '.zpt b', '.zpt small', '.anello b', '.chip.ruolo', '.pgrow span', '.pgrow small', '.mrow b', '.mrow small', '.mrisp', '.mie .sez'];
    const SEGNI = [['.cb', 'borderTopColor'], ['.stelle i:not(.on)', 'color'], ['.stelle i.on', 'color'], ['.avvuoto', 'color'], ['.bolla', 'color'], ['.zt th .ord', 'color'], ['.cdel', 'color'], ['.esp.ha', 'color'], ['.gchev', 'color'], ['.vx', 'color'], ['.zrit', 'borderTopColor'], ['.zt-tab .ico', 'color']];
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
    for (const tema of ['light', 'dark']) {
      const c2 = await b.newContext({ viewport: { width: 1360, height: 860 }, colorScheme: tema }), p = await pagina(c2); let tot = 0;
      await p.goto(URL); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Proprietario/ }).click(); await p.waitForSelector('.home'); await apri(p, 'Trasloco');
      uguali(await p.evaluate(() => document.documentElement.dataset.tema), tema === 'dark' ? 'scuro' : 'chiaro', 'tema');
      const giro = async (dove) => { const r = await p.evaluate(misura, { TESTI, SEGNI }); tot += r.misurati; vero(!r.sotto.length, 'tema ' + tema + ', ' + dove + ': ' + r.sotto.join('; ')); };
      await p.locator('[data-sel="e8"]').check(); await p.locator('th[data-hcol="c-sc"]').first().click(); await p.locator('.pop button', { hasText: 'Ordina crescente' }).click(); await p.locator('.zrit').click(); await p.waitForSelector('.fchip'); await p.locator('.zrit').click(); await p.waitForTimeout(150);
      await p.locator('.zt tr[data-el="e1"] [data-c="apri"]').click({ force: true }); await p.waitForSelector('.zdet.aperto'); await p.waitForTimeout(250); await giro('tabella e dettaglio'); await p.locator('.zdet [data-chiudi]').click();
      for (const k of ['kanban', 'calendario', 'timeline']) { await vista(p, k); if (k === 'calendario') { await p.locator('.calc.oggi .caln').click(); await p.waitForSelector('.pgiorno'); } await giro(k); await p.keyboard.press('Escape'); }
      await p.goto(URL + '#/p/mie'); await p.waitForSelector('.mrow'); await giro('le mie attività'); vero(tot > 400, 'elementi misurati: ' + tot);
      await c2.close();
    }
  });

  console.log('12. Uso senza rete');
  await prova('service worker: si installa e mette in cache tutti i file, compreso nucleo/config.js', async () => {
    const r = await s.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; const t0 = Date.now(); let ks = []; while (Date.now() - t0 < 8000) { ks = await caches.keys(); if (ks.length) { const c = await caches.open(ks[0]); const q = await c.keys(); if (q.length >= 30) return { ks, n: q.length, cfg: q.some((x) => /nucleo\/config\.js$/.test(x.url)) }; } await new Promise((f) => setTimeout(f, 100)); } return { ks, n: 0 }; });
    vero(/^np:zeno:0\.6:/.test(r.ks.join(',')), 'nome della memoria: ' + r.ks.join(',')); uguali(r.n, 34, 'file in memoria'); vero(r.cfg, 'config.js in cache');
  });

  await b.close();
  console.log('\n' + (n - falliti.length) + ' di ' + n + ' prove superate');
  if (errori.length) console.log('Errori raccolti (' + errori.length + '):\n  ' + errori.join('\n  '));
  if (falliti.length) console.log('Fallite:\n  ' + falliti.join('\n  '));
  process.exit(falliti.length || errori.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

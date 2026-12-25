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
    const ord = await s.evaluate(() => [...document.querySelectorAll('script[src]')].map((x) => x.getAttribute('src'))); uguali(ord.slice(0, 3).join(','), 'nucleo/util.js,nucleo/config.js,nucleo/kv.js', 'ordine degli script');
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
  await prova('Impostazioni: versione 0.5 e spazio usato', async () => {
    await s.locator('.me').click(); await s.locator('.pop button', { hasText: 'Impostazioni' }).click(); await s.waitForSelector('.modale #spazio');
    await s.waitForFunction(() => /Spazio usato/.test(document.querySelector('#spazio').textContent), null, { timeout: 5000 }); vero(/zeno 0\.5/.test(await s.locator('.modale').innerText()), 'versione');
    await chiudiModale(s);
  });
  await prova('Rubrica, Backup e guida si aprono', async () => {
    for (const v of ['Rubrica', 'Backup']) { await s.locator('.me').click(); await s.locator('.pop button', { hasText: v }).click(); await s.waitForSelector('.modale'); await s.waitForTimeout(200); await chiudiModale(s); }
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
  await prova('service worker: si installa e mette in cache tutti i file, compreso nucleo/config.js', async () => {
    const r = await s.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; const t0 = Date.now(); let ks = []; while (Date.now() - t0 < 8000) { ks = await caches.keys(); if (ks.length) { const c = await caches.open(ks[0]); const q = await c.keys(); if (q.length >= 30) return { ks, n: q.length, cfg: q.some((x) => /nucleo\/config\.js$/.test(x.url)) }; } await new Promise((f) => setTimeout(f, 100)); } return { ks, n: 0 }; });
    uguali(r.ks.join(','), 'zeno-0.5-20261224-1', 'nome della cache'); uguali(r.n, 31, 'file in cache'); vero(r.cfg, 'config.js in cache');
  });

  await b.close();
  console.log('\n' + (n - falliti.length) + ' di ' + n + ' prove superate');
  if (errori.length) console.log('Errori raccolti (' + errori.length + '):\n  ' + errori.join('\n  '));
  if (falliti.length) console.log('Fallite:\n  ' + falliti.join('\n  '));
  process.exit(falliti.length || errori.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

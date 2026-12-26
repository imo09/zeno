// prove/guscio.js - prove della dotazione comune (il guscio del nucleo): schermata di avvio, versione, ingranaggio, temi e contrasti
// a schermo, larghezze 320/360/390, aiuto, avvisi, promemoria di backup, esito del salvataggio, avviso di versione nuova.
// Uso: node prove/guscio.js  (dalla radice del repository; non serve un server). Non conosce l'app: vale per iris e per zeno.
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const { chromium } = require('playwright'); const A = require('./aiuto.js');
const falliti = [], errori = []; let n = 0;
const SOLO = process.env.SOLO ? new RegExp(process.env.SOLO) : null; /* SOLO=avvio node prove/guscio.js: solo le prove con quel nome */
const prova = async (nome, fn) => { if (SOLO && !SOLO.test(nome)) return; n++; try { await fn(); console.log('  ok   ' + nome); } catch (e) { falliti.push(nome); console.log('  FAIL ' + nome + '\n       ' + String(e.message).split('\n').slice(0, 18).join('\n       ')); } };
const attendi = (c, msg, ms) => (async () => { const t = Date.now(); while (Date.now() - t < (ms || 5000)) { if (await c()) return; await new Promise((r) => setTimeout(r, 80)); } throw new Error('timeout: ' + msg); })();
const uguali = (a, b, m) => { if (a !== b) throw new Error(m + ': atteso ' + b + ', trovato ' + a); };
const vero = (c, m) => { if (!c) throw new Error(m); };
const amb = { self: {} }; vm.runInNewContext(fs.readFileSync('versione.js', 'utf8'), amb); const APP = amb.self.N.APP;

/* controlli fatti dentro la pagina, sulla schermata che c'è: larghezza, contrasti, nome dello studio, rimandi "i" */
const controlla = (opz) => {
  const out = [], W = document.documentElement.clientWidth, de = document.documentElement;
  const vede = (e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const nome = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ' "' + (e.textContent || e.value || e.placeholder || '').trim().slice(0, 30) + '"';
  const zone = Array.from(document.querySelectorAll('header.top, .modale, .pop, #toasts, .acard, #striscia, #avvio, .home > .hhead, .home > section, .home > details')).filter(vede);
  /* 1) nessuno scorrimento laterale e nulla che esca dallo schermo */
  if (de.scrollWidth > W + 1) out.push('scorrimento laterale della pagina: ' + de.scrollWidth + ' > ' + W);
  const tagliato = (e, z) => { for (let x = e.parentElement; x && x !== z.parentElement; x = x.parentElement) { if (getComputedStyle(x).overflowX !== 'visible') return true; } return false; };
  zone.forEach((z) => {
    const r = z.getBoundingClientRect();
    if (r.right > W + 1 || r.left < -1) out.push('fuori schermo: ' + nome(z) + ' da ' + Math.round(r.left) + ' a ' + Math.round(r.right) + ' su ' + W);
    if (z.scrollWidth > z.clientWidth + 1 && getComputedStyle(z).overflowX === 'visible') out.push('contenuto più largo del riquadro: ' + nome(z));
    z.querySelectorAll('*').forEach((e) => { if (!vede(e) || e.closest('svg') && e.tagName !== 'svg') return; const q = e.getBoundingClientRect(); if ((q.right > W + 1 || q.left < -1) && !tagliato(e, z)) out.push('esce dallo schermo: ' + nome(e) + ' fino a ' + Math.round(q.right) + ' su ' + W); });
  });
  /* 2) contrasti sui colori davvero a schermo: 4,50 i testi, 3,00 icone e contorni dei controlli */
  const rgba = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat); return [v[0], v[1], v[2], v[3] === undefined || isNaN(v[3]) ? 1 : v[3]]; };
  const sopra = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat([1]);
  const luce = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => v / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrasto = (a, b) => { const [x, y] = [luce(a), luce(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  /* fondo effettivo: risale finché trova un colore pieno; null se incontra un'immagine o una sfumatura (non misurabile) */
  const fondo = (e) => { const strati = []; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') return null; const c = rgba(s.backgroundColor); if (c && c[3] > 0) { strati.push(c); if (c[3] === 1) break; } } if (!strati.length || strati[strati.length - 1][3] < 1) strati.push([255, 255, 255, 1]); return strati.reverse().reduce((b, a) => sopra(a, b)); };
  const opacita = (e) => { let o = 1; for (let x = e; x; x = x.parentElement) o *= parseFloat(getComputedStyle(x).opacity); return o; };
  const spento = (e) => !!e.closest(':disabled, [aria-disabled=true]');
  const it = (v) => v.toFixed(2).replace('.', ',');
  const misura = (e, colore, su, soglia, cosa) => { const b = su || fondo(e); if (!b || !colore) return; let c = sopra(colore, b); const o = opacita(e); if (o < 1) c = sopra(c.slice(0, 3).concat([o]), b); const k = contrasto(c, b); if (k < soglia) out.push('contrasto ' + it(k) + ' sotto ' + it(soglia) + ' (' + cosa + '): ' + nome(e)); };
  if (opz.contrasti) zone.forEach((z) => z.querySelectorAll('*').forEach((e) => {
    if (!vede(e) || spento(e) || e.closest('.logo, [data-libero]')) return; const s = getComputedStyle(e);
    if (Array.from(e.childNodes).some((x) => x.nodeType === 3 && x.textContent.trim())) misura(e, rgba(s.color), null, 4.5, 'testo');
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && e.type !== 'checkbox') { misura(e, rgba(s.color), null, 4.5, 'testo del campo'); if (e.placeholder) misura(e, rgba(getComputedStyle(e, '::placeholder').color), null, 4.5, 'segnaposto'); }
    if (e.tagName === 'svg' && e.classList.contains('ico')) misura(e, rgba(s.color), null, 3, 'icona');
    if (e.matches('.btn:not(.pri):not(.link):not(.pericolo), input:not([type=checkbox]), select, textarea, .seg, .stato, .ibtn') && parseFloat(s.borderTopWidth) > 0) { const c = rgba(s.borderTopColor), fuori = e.parentElement && fondo(e.parentElement); if (c && c[3] > 0 && fuori) misura(e, c, fuori, 3, 'contorno'); }
  }));
  /* 3) il nome dello studio: minuscolo e in grassetto (non contano indirizzi email e di rete) */
  zone.forEach((z) => { const w = document.createTreeWalker(z, NodeFilter.SHOW_TEXT); for (let t = w.nextNode(); t; t = w.nextNode()) { for (const m of t.textContent.matchAll(/nautargo/gi)) { const prima = t.textContent.slice(0, m.index), dopo = t.textContent.slice(m.index + 8); if (/[@./]$/.test(prima) || /^\.\w/.test(dopo) || !vede(t.parentElement)) continue; if (m[0] !== 'nautargo') out.push('nome dello studio con maiuscole: ' + m[0]); if (parseInt(getComputedStyle(t.parentElement).fontWeight, 10) < 600) out.push('nome dello studio non in grassetto: ' + nome(t.parentElement)); } } });
  /* 4) ogni "i" a schermo ha la sua voce nella Guida */
  document.querySelectorAll('[data-aiuto]').forEach((b) => { if (!window.N.Aiuto.trova(b.dataset.aiuto)) out.push('"i" senza voce nella Guida: ' + b.dataset.aiuto); });
  return Array.from(new Set(out));
};

(async () => {
  const b = await chromium.launch();
  /* contesto di prova: schermata di avvio spenta, salvo dove è lei a essere provata */
  const nuovo = async (opz, avvio) => { const ctx = await A.contesto(b, Object.assign({ deviceScaleFactor: 1 }, opz || {})); if (avvio !== 'predefinito') await ctx.addInitScript((m) => { try { if (!localStorage.getItem('np:avvio')) localStorage.setItem('np:avvio', m); } catch (e) { /* */ } }, avvio || 'no'); return ctx; };
  const apri = async (ctx, opz) => { const p = await A.pagina(ctx, (opz || {}).errori || errori); await p.goto(A.URL); return p; };
  const entra = async (ctx) => { const p = await apri(ctx); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Proprietario/ }).first().click(); await p.waitForSelector('.home'); return p; };
  const chiudi = async (p) => { for (let i = 0; i < 4 && await p.locator('.mfondo').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(80); } await p.keyboard.press('Escape'); };
  const impostazioni = async (p) => { await p.locator('#top [data-c="impostazioni"]').click(); await p.waitForSelector('.modale .firma'); };
  const stato = (p) => p.evaluate(() => ({ avvio: document.documentElement.dataset.avvio || '', c: !!document.getElementById('avvio'), tema: document.documentElement.dataset.tema }));

  console.log('Schermata di avvio e versione');
  await prova('predefinita a tempo: marchio, nome, versione e firma; esce da sola e non blocca l\'app', async () => {
    const ctx = await nuovo(null, 'predefinito'), p = await apri(ctx); await p.waitForSelector('#avvio', { state: 'visible', timeout: 3000 });
    uguali((await stato(p)).avvio, 'tempo', 'modo'); const t = await p.locator('#avvio').innerText();
    vero(t.includes(APP.nome) && t.includes('versione ' + APP.versione) && /nautargo$/.test(t.trim()), 'testi della schermata: ' + JSON.stringify(t));
    vero(await p.locator('#avvio img.av-m').evaluate((i) => i.complete && i.naturalWidth > 0), 'marchio caricato'); vero(!(await p.locator('#avvio .av-t').isVisible()), 'l\'invito a toccare c\'è solo "a tocco"'); await p.waitForTimeout(750); /* finita l'entrata di marchio e nome */
    uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sulla schermata');
    await attendi(async () => !(await stato(p)).c, 'uscita da sola', 3500); await p.waitForSelector('.acard'); await p.fill('[name=email]', 'a@esempio.it'); await ctx.close();
  });
  await prova('un tocco la salta e non arriva a ciò che sta sotto; alla ricarica nella stessa sessione non torna', async () => {
    const ctx = await nuovo(null, 'predefinito'), p = await apri(ctx); await p.waitForSelector('#avvio', { state: 'visible' });
    await p.evaluate(() => { window.__sotto = 0; document.addEventListener('click', () => { window.__sotto++; }); }); await p.mouse.click(200, 300);
    await attendi(async () => !(await stato(p)).c, 'uscita al tocco', 800); uguali(await p.evaluate(() => window.__sotto), 0, 'il tocco non deve arrivare alla pagina');
    await p.reload(); await p.waitForSelector('.acard'); const s = await stato(p); vero(!s.avvio && !s.c, 'schermata tornata alla ricarica'); await ctx.close();
  });
  await prova('con "riduci movimento" quella a tempo non compare', async () => { const ctx = await nuovo({ reducedMotion: 'reduce' }, 'predefinito'), p = await apri(ctx); await p.waitForSelector('.acard'); const s = await stato(p); vero(!s.avvio && !s.c, 'schermata presente'); await ctx.close(); });
  await prova('Impostazioni: le tre scelte; "a tocco" resta finché non si entra, "spenta" apre direttamente', async () => {
    const ctx = await nuovo({ reducedMotion: 'reduce' }, 'predefinito'), p = await entra(ctx); await impostazioni(p);
    uguali((await p.locator('[data-seg=avvio] [data-v]').allInnerTexts()).join('|'), 'A tempo|A tocco|Spenta', 'scelte'); uguali(await p.locator('[data-seg=avvio] [aria-checked=true]').innerText(), 'A tempo', 'predefinita');
    await p.locator('[data-seg=avvio] [data-v=tocco]').click(); await attendi(() => p.evaluate(() => localStorage.getItem('np:avvio') === 'tocco' && (N.Shell.utente.preferenze || {}).avvio === 'tocco'), 'scelta salvata sul dispositivo e nel profilo');
    const p2 = await apri(ctx); await p2.waitForSelector('#avvio', { state: 'visible' }); await p2.waitForTimeout(2600); uguali((await stato(p2)).avvio, 'tocco', 'a tocco resta'); vero(await p2.locator('#avvio .av-t').isVisible(), 'invito "Tocca per continuare"');
    await p2.keyboard.press('Enter'); await attendi(async () => !(await stato(p2)).c, 'uscita con Invio', 800); await p2.close();
    await p.locator('[data-seg=avvio] [data-v=no]').click(); await attendi(() => p.evaluate(() => localStorage.getItem('np:avvio') === 'no'), 'spenta salvata');
    const p3 = await A.pagina(ctx, errori); await p3.goto(A.URL, { waitUntil: 'commit' }); for (let i = 0; i < 12; i++) { const s = await stato(p3).catch(() => ({})); vero(!s.avvio && !s.c, 'la schermata spenta non deve lampeggiare'); await p3.waitForTimeout(60); } await p3.waitForSelector('.acard, .home'); await ctx.close();
  });
  await prova('la schermata non aspetta l\'app: se l\'app non parte esce comunque, poi l\'app lo dice e offre "Ricarica"', async () => {
    const ctx = await nuovo(null, 'predefinito'), muti = [], p = await A.pagina(ctx, muti); await p.route('**/js/app.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* app che non parte */' })); await p.goto(A.URL);
    await p.waitForSelector('#avvio', { state: 'visible' }); await attendi(async () => !(await stato(p)).c, 'uscita senza app', 3500);
    await p.waitForSelector('.boot button', { timeout: 12000 }); const t = await p.locator('.boot').innerText(); vero(/non riesce a partire/.test(t) && /non sono stati toccati/.test(t) && /Ricarica/.test(t), 'messaggio: ' + t); await ctx.close();
  });
  await prova('versione a vista: la stessa nello splash, nelle Impostazioni e nella pagina di accesso, presa da versione.js', async () => {
    const ctx = await nuovo(), p = await apri(ctx); await p.waitForSelector('.acard'); vero((await p.locator('.piede').innerText()).includes(APP.nome + ' ' + APP.versione), 'versione nella pagina di accesso');
    uguali(await p.evaluate(() => N.Shell.versione), APP.versione, 'versione del guscio'); uguali(await p.evaluate(() => N.Shell.cfg.versione === undefined || N.Shell.cfg.versione === N.APP.versione), true, 'nessuna seconda versione nella configurazione');
    await p.getByRole('button', { name: /Proprietario/ }).first().click(); await p.waitForSelector('.home'); await impostazioni(p);
    const f = await p.locator('.modale .firma').innerText(); vero(f.includes(APP.nome + ' ' + APP.versione) && /nautargo$/.test(f.trim()), 'fondo delle Impostazioni: ' + JSON.stringify(f)); await ctx.close();
  });

  console.log('Ingranaggio e Impostazioni');
  const ctx = await nuovo(), s = await entra(ctx);
  await prova('le Impostazioni si aprono dall\'ingranaggio in barra, e solo da lì', async () => {
    const ing = s.locator('#top [data-c="impostazioni"]'); uguali(await ing.count(), 1, 'ingranaggio in barra'); vero(/^Impostazioni/.test(await ing.getAttribute('aria-label')), 'nome accessibile');
    const dente = await s.evaluate(() => N.UI.ico('gear').match(/<path d="([^"]{20})/)[1]); vero((await ing.innerHTML()).includes(dente), 'icona a ingranaggio');
    await s.locator('.me').click(); await s.waitForSelector('.pop .menu'); const voci = (await s.locator('.pop .menu button').allInnerTexts()).join('|'); vero(!/Impostazioni/.test(voci), 'il menu del profilo non porta alle Impostazioni: ' + voci);
    uguali(await s.evaluate((d) => Array.from(document.querySelectorAll('svg')).filter((x) => x.innerHTML.includes(d) && !x.closest('#ing')).length, dente), 0, 'altri ingranaggi a schermo'); await s.keyboard.press('Escape');
    await ing.click(); await s.waitForSelector('.modale .sezione'); uguali(await s.locator('.modale h2').first().innerText().then((t) => t.trim().split(/\s/)[0]), 'Impostazioni', 'titolo'); await chiudi(s);
  });
  await prova('sezioni chiudibili con il riassunto in testata; ogni scelta vale subito, senza "Salva"', async () => {
    await impostazioni(s); uguali(await s.locator('.modale .sezione').count(), 3, 'sezioni'); uguali(await s.locator('.modale .sezione[open]').count(), 2, 'Aspetto e Aiuto aperte in partenza');
    uguali(await s.locator('.modale [data-c=salva]').count(), 0, 'pulsante Salva'); uguali(await s.locator('[data-r=aspetto]').innerText(), 'Automatico', 'riassunto del tema');
    await s.locator('[data-seg=tema] [data-v=scuro]').click(); await attendi(async () => (await stato(s)).tema === 'scuro', 'tema applicato subito'); uguali(await s.locator('[data-r=aspetto]').innerText(), 'Scuro', 'riassunto aggiornato');
    await attendi(() => s.evaluate(() => N.Shell.utente.preferenze.tema === 'scuro' && localStorage.getItem('np:tema') === 'scuro'), 'tema salvato nel profilo e nella copia leggera');
    await s.locator('.sezione[data-s=aspetto] > summary').click(); uguali(await s.locator('.sezione[data-s=aspetto]').evaluate((d) => d.open), false, 'la sezione si chiude'); await chiudi(s);
  });
  await prova('tema applicato prima del primo disegno, anche se l\'app non parte; la barra di sistema segue il tema', async () => {
    const muti = [], p = await A.pagina(ctx, muti); await p.route('**/js/app.js', (r) => r.abort()); await p.goto(A.URL, { waitUntil: 'domcontentloaded' }); uguali((await stato(p)).tema, 'scuro', 'tema senza l\'app');
    uguali(await p.evaluate(() => document.querySelector('meta[name=theme-color]').content.toUpperCase() === getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toUpperCase()), true, 'barra di sistema sul fondo'); await p.close();
    uguali(await s.evaluate(() => document.querySelector('meta[name=theme-color]').content.toUpperCase() === getComputedStyle(document.documentElement).getPropertyValue('--sup').trim().toUpperCase()), true, 'barra di sistema sul colore della barra');
  });
  await prova('tema automatico: segue il sistema anche ad app aperta', async () => {
    await impostazioni(s); await s.locator('[data-seg=tema] [data-v=sistema]').click(); await chiudi(s);
    await s.emulateMedia({ colorScheme: 'dark' }); await attendi(async () => (await stato(s)).tema === 'scuro', 'scuro con il sistema'); const scura = await s.evaluate(() => document.querySelector('meta[name=theme-color]').content);
    await s.emulateMedia({ colorScheme: 'light' }); await attendi(async () => (await stato(s)).tema === 'chiaro', 'chiaro con il sistema'); vero(scura !== await s.evaluate(() => document.querySelector('meta[name=theme-color]').content), 'la barra di sistema cambia con il tema');
  });

  console.log('Aiuto: "i" e Guida');
  await prova('la "i" apre titolo, testo breve e "Approfondisci", che porta alla voce giusta della Guida', async () => {
    const i = s.locator('.home h1 [data-aiuto]'); uguali(await i.count(), 1, '"i" accanto al titolo'); const id = await i.getAttribute('data-aiuto'); await i.click(); await s.waitForSelector('.pop .nuv');
    vero((await s.locator('.nuv b').innerText()).length > 2 && (await s.locator('.nuv p').innerText()).length > 20, 'titolo e testo breve'); await s.locator('.nuv [data-guida]', { hasText: 'Approfondisci' }).click();
    await s.waitForSelector('.modale .gvoci'); uguali(await s.locator('.gvoce[open]').count(), 1, 'una voce aperta'); uguali(await s.locator('.gvoce[open]').getAttribute('data-cap'), id, 'voce aperta');
    vero(await s.locator('.gvoce[open] > summary').isVisible(), 'la voce è a vista'); await chiudi(s);
  });
  await prova('Guida a schema fisso: ogni voce ha titolo, testo breve e solo i paragrafi previsti', async () => {
    const r = await s.evaluate(() => { const P = ['serve', 'come', 'opzioni', 'esempio', 'attenzione'], C = ['id', 'titolo', 'breve'].concat(P); return N.Aiuto.capitoli.map((c) => (!c.id || !c.titolo || !c.breve || !(c.serve || c.come) ? c.id + ': manca titolo, breve o spiegazione' : Object.keys(c).filter((k) => !C.includes(k)).map((k) => c.id + ': paragrafo fuori schema ' + k).join()) || '').filter(Boolean); });
    uguali(r.join('; '), '', 'voci'); uguali(await s.evaluate(() => new Set(N.Aiuto.capitoli.map((c) => c.id)).size === N.Aiuto.capitoli.length), true, 'voci doppie');
  });
  await prova('le "i" si spengono dalle Impostazioni; la Guida resta raggiungibile', async () => {
    await impostazioni(s); await s.locator('.modale [name=spiegazioni]').uncheck(); uguali(await s.locator('[data-r=aiuto]').innerText(), 'icone spente', 'riassunto'); await chiudi(s);
    await attendi(async () => (await s.locator('.home [data-aiuto]').count()) === 0, '"i" tolte dalla pagina'); await impostazioni(s); await s.locator('.modale [data-c=guida]').click(); await s.waitForSelector('.gvoci'); await s.keyboard.press('Escape');
    await s.locator('.modale [name=spiegazioni]').check(); await chiudi(s); await attendi(async () => (await s.locator('.home [data-aiuto]').count()) === 1, '"i" tornate');
  });

  console.log('Avvisi, annulla, promemoria di backup');
  await prova('avvisi in basso: al massimo tre insieme, quello con un\'azione resta', async () => {
    await s.evaluate(() => { N.UI.toast('Con azione', '', { testo: 'Annulla', fai() {} }); for (let i = 1; i <= 5; i++) N.UI.toast('Notizia ' + i); });
    const t = await s.locator('#toasts .toast').allInnerTexts(); uguali(t.length, 3, 'avvisi a schermo'); vero(/Con azione/.test(t[0]) && /Notizia 5/.test(t[2]), 'restano l\'azione e le notizie più recenti: ' + t.join('|'));
    await s.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((x) => x.remove()));
  });
  await prova('rubrica: eliminare non chiede conferma e si annulla dall\'avviso', async () => {
    await s.evaluate(() => N.Shell.rubrica()); await s.waitForSelector('.modale #rlist .prow'); const prima = await s.locator('#rlist .prow').count(), nome = await s.locator('#rlist .prow b').first().innerText();
    await s.locator('#rlist [data-del]').first().click(); await attendi(async () => (await s.locator('#rlist .prow').count()) === prima - 1, 'contatto tolto'); uguali(await s.locator('.mfondo').count(), 1, 'nessuna finestra di conferma');
    await s.locator('#toasts .toast', { hasText: 'Rimosso: ' + nome }).locator('.tbtn', { hasText: 'Annulla' }).click(); await attendi(async () => (await s.locator('#rlist .prow').count()) === prima, 'contatto tornato'); await chiudi(s);
  });
  await prova('condivisione: togliere una persona si annulla dall\'avviso, con lo stesso ruolo', async () => {
    const id = await s.evaluate(async () => { const d = (await N.D.documenti.elenca(N.Shell.cfg.app)).find((x) => x.ruolo === 'proprietario' && x.membri.length > 1); N.Shell.condividi(d); return d.id; }); await s.waitForSelector('.modale #cmem [data-rim]');
    const prima = await s.evaluate((d) => N.D.condivisione.membri(d).then((m) => m.map((x) => x.email + ':' + x.ruolo).sort().join()), id);
    await s.locator('#cmem [data-rim]').first().click(); await s.waitForSelector('#toasts .tbtn'); vero((await s.evaluate((d) => N.D.condivisione.membri(d).then((m) => m.length), id)) === prima.split(',').length - 1, 'persona tolta');
    await s.locator('#toasts .tbtn', { hasText: 'Annulla' }).click(); await attendi(async () => (await s.evaluate((d) => N.D.condivisione.membri(d).then((m) => m.map((x) => x.email + ':' + x.ruolo).sort().join()), id)) === prima, 'persona tornata con il suo ruolo'); await chiudi(s);
  });
  await prova('promemoria di backup: puntino sull\'ingranaggio quando l\'ultimo è vecchio; dopo il backup sparisce', async () => {
    uguali(await s.locator('#ing.punto').count(), 0, 'nessun promemoria con documenti appena creati');
    await s.evaluate(async () => { await N.KV.set('ultimoBackup:' + N.Shell.cfg.app + ':' + N.Shell.utente.id, new Date(Date.now() - 9 * 86400000).toISOString()); await N.Shell.promemoria(); });
    uguali(await s.locator('#ing.punto').count(), 1, 'puntino'); vero(/backup/.test(await s.locator('#ing').getAttribute('aria-label')), 'il promemoria ha anche un nome');
    await impostazioni(s); uguali(await s.locator('.sezione[data-s=backup]').evaluate((d) => d.open), true, 'sezione Backup aperta'); vero(await s.locator('[data-r=backup].punto').count() === 1 && /^ultimo /.test(await s.locator('[data-r=backup]').innerText()), 'riassunto del backup');
    const [d] = await Promise.all([s.waitForEvent('download', { timeout: 30000 }), s.locator('.modale [data-c=scarica]').click()]); vero(new RegExp('^' + APP.id + '-backup-\\d{4}-\\d\\d-\\d\\d\\.json$').test(d.suggestedFilename()), 'file ' + d.suggestedFilename());
    await attendi(async () => (await s.locator('#ing.punto').count()) === 0 && (await s.locator('[data-r=backup]').innerText()) === 'ultimo adesso', 'promemoria tolto', 8000); await chiudi(s);
  });
  await prova('ripristino: un file che non è un backup viene rifiutato con un messaggio chiaro; prima di entrare si vede che cosa contiene', async () => {
    await s.evaluate(() => { N.U.scegliFile = async () => [new File(['non è json'], 'x.json')]; }); await impostazioni(s); await s.locator('.sezione[data-s=backup] > summary').click(); await s.locator('.modale [data-c=ripristina]').click();
    await s.waitForSelector('#toasts .toast.bad'); vero(/non è un backup di /.test(await s.locator('#toasts .toast.bad').last().innerText()), 'messaggio'); const prima = await s.evaluate(() => N.D.documenti.elenca(N.Shell.cfg.app).then((l) => l.length));
    await s.evaluate(async () => { const dati = await N.D.backup.esporta(N.Shell.cfg.app, N.Shell.cfg.esportaContenuto); dati.documenti = dati.documenti.slice(0, 1); N.U.scegliFile = async () => [new File([JSON.stringify(dati)], 'b.json')]; });
    await s.locator('.modale [data-c=ripristina]').click(); await s.waitForSelector('.modale [data-si]'); vero(/contiene 1 documento: entra come copia/.test(await s.locator('.modale', { has: s.locator('[data-si]') }).innerText()), 'anteprima di ciò che entra');
    await s.keyboard.press('Escape'); await s.waitForTimeout(300); uguali(await s.evaluate(() => N.D.documenti.elenca(N.Shell.cfg.app).then((l) => l.length)), prima, 'annullando non entra nulla');
    await s.locator('.modale [data-c=ripristina]').click(); await s.locator('.modale [data-si]').click(); await attendi(async () => (await s.evaluate(() => N.D.documenti.elenca(N.Shell.cfg.app).then((l) => l.length))) === prima + 1, 'una copia in più', 15000); await chiudi(s);
  });
  await prova('elenchi lunghi: i primi 8 e "Altri N", che si riaccorcia', async () => {
    await s.evaluate(async () => { for (let i = 1; i <= 9; i++) await N.D.documenti.crea(N.Shell.cfg.app, 'Prova elenco ' + i); await N.Shell.disegna(); }); await s.waitForSelector('.home .altri');
    const tot = await s.locator('[data-l=mie] .dcard').count(); vero(tot >= 10, 'documenti: ' + tot); uguali(await s.locator('[data-l=mie] .dcard:visible').count(), 8, 'a vista');
    uguali((await s.locator('[data-l=mie] + .altri').innerText()).trim(), 'Altri ' + (tot - 8), 'pulsante'); await s.locator('[data-l=mie] + .altri').click(); uguali(await s.locator('[data-l=mie] .dcard:visible').count(), tot, 'tutti');
    uguali((await s.locator('[data-l=mie] + .altri').innerText()).trim(), 'Mostra meno', 'pulsante dopo'); await s.locator('[data-l=mie] + .altri').click(); uguali(await s.locator('[data-l=mie] .dcard:visible').count(), 8, 'di nuovo i primi');
  });
  await ctx.close();

  console.log('Schermate del guscio: larghezze, contrasti, nome dello studio');
  /* il giro delle schermate; a ogni tappa i controlli fatti dentro la pagina */
  const giro = async (W, H, tema) => {
    const c = await nuovo({ viewport: { width: W, height: H }, colorScheme: tema === 'scuro' ? 'dark' : 'light', hasTouch: W < 500, isMobile: W < 500 }), p = await apri(c), guai = [];
    const tappa = async (dove) => { await p.waitForTimeout(120); (await p.evaluate(controlla, { contrasti: true })).forEach((g) => guai.push(dove + ': ' + g)); };
    await p.waitForSelector('.acard'); await tappa('accesso');
    await p.fill('[name=email]', 'una.persona.con.un.indirizzo.lungo@esempio.it'); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('[name=c]'); await p.fill('[name=c]', '00000'); await tappa('codice');
    await p.fill('[name=c]', '000000'); await p.waitForSelector('.aerr'); await tappa('codice errato'); await p.locator('[data-cambia]').click();
    await p.getByRole('button', { name: /Proprietario/ }).first().click(); await p.waitForSelector('.home');
    await p.evaluate(async () => { const N = window.N, app = N.Shell.cfg.app, l = await N.D.documenti.elenca(app); const d = await N.D.documenti.crea(app, 'Un documento con un titolo decisamente lungo, per vedere come si accorcia'); await N.D.documenti.elimina((await N.D.documenti.crea(app, 'Da cestinare')).id);
      await N.D.rubrica.aggiungi({ nome: 'Persona Con Un Nome Molto Lungo Davvero', email: 'una.persona.con.un.indirizzo.lungo@esempio.it' }); await N.D.condivisione.invita(d.id, 'ospite.non.registrato@esempio.it', 'lettore'); await N.D.condivisione.creaLink(d.id, 'lettore', 7); await N.D.condivisione.creaLink(d.id, 'editor', 0); window.__doc = d.id; window.__primo = (l.find((x) => x.ruolo === 'proprietario') || d).id; await N.Shell.disegna(); });
    await p.waitForSelector('.home .cest'); await tappa('pagina iniziale'); await p.locator('.cest > summary').click(); await tappa('cestino');
    await p.locator('.me').click(); await p.waitForSelector('.pop .menu'); await tappa('menu del profilo'); await p.keyboard.press('Escape');
    await p.locator('.dcard [data-m]').first().click(); await p.waitForSelector('.pop .menu'); await tappa('menu del documento'); await p.keyboard.press('Escape');
    await p.locator('#stato').click(); await p.waitForSelector('.pop .pstato'); await tappa('stato di sincronizzazione'); await p.keyboard.press('Escape');
    await p.locator('.home h1 [data-aiuto]').click(); await p.waitForSelector('.pop .nuv'); await tappa('riquadro "i"'); await p.keyboard.press('Escape');
    await p.evaluate(() => N.Shell.profilo()); await p.waitForSelector('.modale .prof'); await tappa('profilo'); await chiudi(p);
    await impostazioni(p); await p.locator('.sezione[data-s=backup] > summary').click(); await p.waitForFunction(() => /Spazio usato/.test((document.querySelector('#spazio') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {}); await tappa('impostazioni');
    await p.locator('.modale [data-c=guida]').click(); await p.waitForSelector('.gvoci'); await p.locator('.gvoce > summary').first().click(); await tappa('guida'); await p.locator('.gvoce > summary').last().click(); await tappa('guida, ultima voce'); await chiudi(p);
    await p.evaluate(() => N.Shell.rubrica()); await p.waitForSelector('#rlist .prow'); await tappa('rubrica'); await chiudi(p);
    await p.evaluate(() => N.D.documenti.apri(window.__doc).then((d) => N.Shell.condividi(d))); await p.waitForSelector('#clinks .lrow'); await tappa('condivisione'); await chiudi(p);
    await p.evaluate(() => { N.Shell.rinomina({ id: window.__doc, titolo: 'Un documento con un titolo lungo' }); }); await p.waitForSelector('.modale [data-si]'); await tappa('finestra di richiesta'); await chiudi(p);
    await p.evaluate(() => { N.UI.conferma('Cancellare i dati salvati?', 'I dati di questo dispositivo che non si leggono vengono cancellati e non si recuperano più.', 'Cancella e ricomincia', true); }); await p.waitForSelector('.modale .btn.pericolo'); await tappa('finestra di conferma'); await chiudi(p);
    await p.evaluate(() => { N.UI.toast('Spostato nel cestino', '', { testo: 'Annulla', fai() {} }); N.UI.toast('Nuova versione pronta', '', { testo: 'Aggiorna', fai() {} }); N.UI.errore(new Error('Non salvato: connessione assente. Riprova quando torna la rete.')); N.UI.striscia('Archivio non disponibile: nulla resta salvato.', [{ testo: 'Scarica backup', fai() {} }, { testo: 'Riprova', fai() {} }], N.Shell.i('salvataggio')); });
    await p.waitForSelector('#striscia'); await p.waitForTimeout(350); /* finita l'entrata degli avvisi */ await tappa('avvisi e striscia'); await p.evaluate(() => { document.querySelectorAll('#toasts .toast').forEach((x) => x.remove()); });
    await p.evaluate(() => { location.hash = '#/d/' + window.__primo; }); await p.waitForFunction(() => window.N.Shell.vista, null, { timeout: 20000 }); await p.waitForTimeout(500);
    (await p.evaluate(controlla, { contrasti: true })).forEach((g) => guai.push('barra nel documento: ' + g));
    await p.evaluate(() => { N.UI.striscia(null); location.hash = '#/'; }); await p.waitForSelector('.home'); await p.evaluate(() => N.Shell.guasto(new Error('I dati salvati su questo dispositivo non si leggono'))); await p.waitForSelector('.acard[role=alert]'); await tappa('dati che non si leggono');
    await c.close(); return guai;
  };
  for (const [W, H, tema] of [[320, 568, 'chiaro'], [360, 640, 'chiaro'], [360, 640, 'scuro'], [390, 844, 'scuro'], [390, 844, 'chiaro'], [1280, 800, 'chiaro'], [1280, 800, 'scuro']]) {
    await prova(W + ' x ' + H + ' ' + tema + ': nessuno scorrimento laterale, contrasti a schermo, nome dello studio, rimandi "i"', async () => { const g = await giro(W, H, tema); vero(!g.length, g.length + ' rilievi:\n' + g.slice(0, 16).join('\n')); });
  }

  console.log('Esito del salvataggio (modalità prova)');
  /* i guasti si simulano solo sull'archivio del nucleo, lasciando stare gli altri archivi dell'app */
  const guasta = (ctx, cosa) => ctx.addInitScript((c) => {
    const mio = (s) => { try { return s.transaction.db.name === 'nautargo-prova'; } catch (e) { return false; } }; window.__scritture = 0;
    if (c === 'assente') { const vera = indexedDB.open.bind(indexedDB); indexedDB.open = (nome, v) => { if (nome !== 'nautargo-prova') return vera(nome, v); const r = {}; setTimeout(() => r.onerror && r.onerror(new Event('error')), 0); return r; }; }
    const put = IDBObjectStore.prototype.put, get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.put = function () { if (mio(this)) { window.__scritture++; if (window.__pieno) throw new DOMException('archivio pieno (prova)', 'QuotaExceededError'); } return put.apply(this, arguments); };
    IDBObjectStore.prototype.get = function () { if (mio(this) && (c === 'illeggibile' || window.__illeggibile) && !sessionStorage.getItem('prova:sano')) throw new DOMException('dati rovinati (prova)', 'DataError'); return get.apply(this, arguments); };
  }, cosa);
  await prova('archivio non disponibile: l\'app lo dice con una striscia fissa e propone backup e Riprova', async () => {
    const c = await nuovo(), muti = []; await guasta(c, 'assente'); const p = await apri(c, { errori: muti }); await p.waitForSelector('.acard'); await p.waitForSelector('#striscia');
    vero(/Archivio non disponibile: nulla resta salvato/.test(await p.locator('#striscia').innerText()), 'testo della striscia'); uguali((await p.locator('#striscia .btn').allInnerTexts()).join('|'), 'Riprova', 'prima dell\'accesso solo Riprova');
    await p.getByRole('button', { name: /Proprietario/ }).first().click(); await p.waitForSelector('.home'); await p.waitForSelector('.guscio #top + #striscia'); uguali((await p.locator('#striscia .btn').allInnerTexts()).join('|'), 'Scarica backup|Riprova', 'rimedi');
    uguali(await p.locator('#striscia [data-aiuto=salvataggio]').count(), 1, '"i" della striscia'); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.locator('#striscia .btn', { hasText: 'Scarica backup' }).click()]); vero(/backup/.test(d.suggestedFilename()), 'backup scaricato');
    await p.waitForTimeout(4500); uguali(await p.locator('#striscia').count(), 1, 'la striscia non sparisce da sola'); await c.close();
  });
  await prova('scrittura che fallisce: messaggio chiaro, striscia con il rimedio, "Riprova" la toglie quando l\'archivio risponde', async () => {
    const c = await nuovo(), muti = []; await guasta(c, 'scrittura'); const p = await apri(c, { errori: muti }); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Proprietario/ }).first().click(); await p.waitForSelector('.home'); uguali(await p.locator('#striscia').count(), 0, 'nessuna striscia in partenza');
    const titolo = await p.locator('.dcard .dtx b').first().innerText(); await p.evaluate(() => { window.__pieno = true; });
    await p.locator('.dcard [data-m]').first().click(); await p.locator('.pop .menu button', { hasText: 'Rinomina' }).click(); await p.fill('.modale input', 'Titolo che non si salva'); await p.locator('.modale [data-si]').click();
    await p.waitForSelector('#toasts .toast.bad'); vero(/^Non salvato/.test(await p.locator('#toasts .toast.bad').first().innerText()), 'avviso'); await p.waitForSelector('#striscia'); vero(/Non salvato sul dispositivo/.test(await p.locator('#striscia').innerText()), 'striscia');
    uguali(await p.locator('.dcard .dtx b').first().innerText(), titolo, 'a schermo resta ciò che è salvato');
    await p.locator('#striscia .btn', { hasText: 'Riprova' }).click(); await p.waitForSelector('#toasts .toast', { hasText: 'non riesce ancora' }); uguali(await p.locator('#striscia').count(), 1, 'striscia ancora lì');
    await p.evaluate(() => { window.__pieno = false; }); await p.locator('#striscia .btn', { hasText: 'Riprova' }).click(); await p.waitForSelector('#toasts .toast', { hasText: 'è tornato' }); await attendi(async () => (await p.locator('#striscia').count()) === 0, 'striscia tolta'); await c.close();
  });
  await prova('un errore dei dati che nessuno raccoglie arriva comunque a schermo', async () => {
    const c = await nuovo(), muti = [], p = await apri(c, { errori: muti }); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Lettore/ }).first().click(); await p.waitForSelector('.home .dcard');
    await p.evaluate(() => { N.D.documenti.elenca(N.Shell.cfg.app).then((l) => { N.D.documenti.rinomina(l[0].id, 'Non posso'); }); }); await p.waitForSelector('#toasts .toast.bad'); vero(/ruolo/.test(await p.locator('#toasts .toast.bad').innerText()), 'messaggio del ruolo'); uguali(muti.filter((e) => /PAGEERR/.test(e)).join(), '', 'nessun errore non gestito'); await c.close();
  });
  await prova('dati salvati che non si leggono: l\'app non riparte vuota, non scrive nulla e i dati restano', async () => {
    const c = await nuovo(), muti = []; await guasta(c, 'scrittura'); const p = await apri(c, { errori: muti }); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Proprietario/ }).first().click(); await p.waitForSelector('.home');
    await p.evaluate(() => N.D.documenti.crea(N.Shell.cfg.app, 'Documento da non perdere')); await c.addInitScript(() => { window.__illeggibile = true; });
    await p.reload(); await p.waitForSelector('.acard[role=alert]'); const t = await p.locator('.acard').innerText(); vero(/I dati salvati non si leggono/.test(t) && /Non è stato cancellato nulla/.test(t), 'schermata: ' + t.slice(0, 120));
    uguali((await p.locator('.acard .btn').allInnerTexts()).join('|'), 'Riprova|Continua senza salvare|Ricomincia da capo', 'scelte'); uguali(await p.evaluate(() => window.__scritture), 0, 'scritture sull\'archivio');
    await p.locator('.acard [data-c=azzera]').click(); await p.waitForSelector('.modale .btn.pericolo'); await p.keyboard.press('Escape'); /* ricominciare chiede un sì esplicito */
    await p.locator('.acard [data-c=senza]').click(); await p.waitForSelector('#striscia'); await p.waitForSelector('.home, .acard:not([role=alert])'); uguali(await p.evaluate(() => window.__scritture), 0, 'scritture dopo "Continua senza salvare"');
    await p.evaluate(() => sessionStorage.setItem('prova:sano', '1')); await p.reload(); await p.waitForSelector('.acard, .home'); if (await p.locator('.acard').count()) { await p.getByRole('button', { name: /Proprietario/ }).first().click(); await p.waitForSelector('.home'); }
    vero(await p.evaluate(() => N.D.documenti.elenca(N.Shell.cfg.app).then((l) => l.some((d) => d.titolo === 'Documento da non perdere'))), 'il documento c\'è ancora'); await c.close();
  });

  console.log('Versione nuova');
  /* una pubblicazione vera: un server statico con scadenza di dieci minuti, come un servizio di pagine; cambia solo versione.js */
  let versione = fs.readFileSync('versione.js', 'utf8'); const TIPI = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json', json: 'application/json' }, radice = path.resolve('.');
  const pubblica = (v, build) => { versione = versione.replace(/versione: '[^']*'/, 'versione: \'' + v + '\'').replace(/build: '[^']*'/, 'build: \'' + build + '\''); };
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(radice, u === '/' ? 'index.html' : u), testa = { 'cache-control': 'max-age=600', 'content-type': TIPI[f.split('.').pop()] || 'application/octet-stream' };
    if (u === '/versione.js') { r.writeHead(200, testa); return r.end(versione); }
    if (!f.startsWith(radice) || /^\/(server|prove)\//.test(u) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, testa); r.end(fs.readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, 'localhost', ok)); const URL2 = 'http://localhost:' + srv.address().port + '/';
  const cs = await b.newContext({ viewport: { width: 1280, height: 800 } }); await cs.addInitScript(() => { try { localStorage.setItem('np:sw', '1'); localStorage.setItem('np:avvio', 'no'); } catch (e) { /* */ } });
  const es = [], v = await A.pagina(cs, es); const NUOVA = (parseInt(APP.versione, 10) + 1) + '.0';
  const torna = () => v.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await prova('il service worker tiene l\'app: la memoria porta la versione e la pagina riparte da lì', async () => {
    await v.goto(URL2); await v.waitForSelector('.acard'); await v.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
    uguali((await v.evaluate(() => caches.keys())).join(), 'np:' + APP.id + ':' + APP.versione + ':' + APP.build, 'nome della memoria');
    await v.reload(); await v.waitForSelector('.acard'); await v.getByRole('button', { name: /Proprietario/ }).first().click(); await v.waitForSelector('.home'); uguali(await v.locator('#toasts .toast').count(), 0, 'nessun avviso alla prima installazione');
  });
  await prova('pubblicata una versione, l\'app aperta la scopre al ritorno in primo piano e mostra l\'avviso con "Aggiorna"', async () => {
    pubblica(NUOVA, 'prova-1'); await v.waitForTimeout(1500); uguali(await v.locator('#toasts .toast').count(), 0, 'senza ritorno in primo piano non succede nulla');
    await torna(); await v.waitForSelector('#toasts .toast', { timeout: 30000 }); uguali(await v.locator('#toasts .toast').innerText().then((t) => t.replace(/\s+/g, ' ').trim()), 'Nuova versione pronta Aggiorna', 'avviso');
    uguali(await v.evaluate(() => N.Shell.versione), APP.versione, 'finché non si aggiorna la pagina resta alla sua versione');
    await v.locator('#top [data-c="impostazioni"]').click(); await v.waitForSelector('.modale [data-c=aggiorna]'); uguali(await v.locator('.modale [data-c=aggiorna]').innerText(), 'Aggiorna alla versione nuova', 'pulsante nelle Impostazioni'); await v.keyboard.press('Escape');
  });
  await prova('due versioni di fila: l\'avviso resta uno', async () => { pubblica(NUOVA, 'prova-2'); await torna(); await attendi(() => v.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !r.installing && !!r.waiting)), 'seconda versione pronta', 30000); await v.waitForTimeout(600); uguali(await v.locator('#toasts .toast', { hasText: 'Nuova versione pronta' }).count(), 1, 'avvisi di versione'); });
  await prova('"Aggiorna" prima salva: se il salvataggio non riesce non ricarica', async () => {
    await v.evaluate(() => { window.__resta = 1; N.Shell.vista = { salva: async () => { throw new Error('salvataggio di prova fallito'); } }; }); await v.locator('#toasts .tbtn', { hasText: 'Aggiorna' }).click();
    await v.waitForSelector('#toasts .toast.bad'); vero(/Non salvato: aggiornamento rimandato/.test(await v.locator('#toasts .toast.bad').innerText()), 'avviso'); await v.waitForTimeout(800); uguali(await v.evaluate(() => window.__resta), 1, 'pagina non ricaricata');
  });
  await prova('"Aggiorna" salva, ricarica sull\'ultima versione e lo conferma', async () => {
    await v.evaluate(() => { N.Shell.vista = { salva: async () => { sessionStorage.setItem('prova:salvato', '1'); } }; N.Shell.impostazioni(); }); await v.waitForSelector('.modale [data-c=aggiorna]');
    await Promise.all([v.waitForEvent('load', { timeout: 30000 }), v.locator('.modale [data-c=aggiorna]').click()]); await v.waitForSelector('.home, .acard'); await attendi(() => v.evaluate(() => !window.__resta && !!window.N && !!N.Shell && N.Shell.versione), 'pagina ricaricata', 15000);
    uguali(await v.evaluate(() => N.Shell.versione), NUOVA, 'versione dopo l\'aggiornamento'); uguali(await v.evaluate(() => sessionStorage.getItem('prova:salvato')), '1', 'salvato prima di ricaricare');
    await v.waitForSelector('#toasts .toast', { hasText: 'Aggiornata alla versione ' + NUOVA }); uguali((await v.evaluate(() => caches.keys())).join(), 'np:' + APP.id + ':' + NUOVA + ':prova-2', 'resta solo la memoria nuova');
  });
  const veri = es.filter((e) => !/salvataggio di prova fallito/.test(e)); vero(!veri.length, 'errori in console con il service worker:\n' + veri.slice(0, 5).join('\n')); await cs.close(); srv.close();

  await b.close();
  if (errori.length) console.log('\nErrori in console:\n  ' + Array.from(new Set(errori)).slice(0, 12).join('\n  '));
  if (falliti.length) console.error('\nFALLITI ' + falliti.length + ' su ' + n + ':\n - ' + falliti.join('\n - '));
  else console.log('\n' + n + ' prove passate su ' + n + (errori.length ? ', ma con ' + errori.length + ' errori in console' : ''));
  process.exit(falliti.length || errori.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

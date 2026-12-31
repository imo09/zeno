// prove/guscio.js - prove della dotazione comune (il guscio del nucleo): schermata di avvio, versione, ingranaggio, temi e contrasti
// a schermo, larghezze 320/360/390, aiuto, avvisi, promemoria di backup, accesso con la password, dispositivi collegati, selettore
// delle app e lasciapassare (in modalità prova), esito del salvataggio, avviso di versione nuova.
// Uso: node prove/guscio.js  (dalla radice del repository; non serve un server). Non conosce l'app: vale per iris e per zeno.
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm'), crypto = require('crypto');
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
  const entra = async (ctx) => { const p = await apri(ctx); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Admin/ }).first().click(); await p.waitForSelector('.home'); return p; };
  const chiudi = async (p) => { for (let i = 0; i < 4 && await p.locator('.mfondo').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(80); } await p.keyboard.press('Escape'); };
  const impostazioni = async (p) => { await p.locator('#top [data-c="impostazioni"]').click(); await p.waitForSelector('.modale .firma'); };
  const stato = (p) => p.evaluate(() => ({ avvio: document.documentElement.dataset.avvio || '', c: !!document.getElementById('avvio'), tema: document.documentElement.dataset.tema }));

  console.log('Schermata di avvio e versione');
  await prova('predefinita a tempo: marchio, nome, versione e firma; esce da sola e non blocca l\'app', async () => {
    const ctx = await nuovo(null, 'predefinito'), p = await apri(ctx); await p.waitForSelector('#avvio', { state: 'visible', timeout: 3000 });
    uguali((await stato(p)).avvio, 'tempo', 'modo'); const t = await p.locator('#avvio').innerText();
    vero(t.includes(APP.nome) && t.includes('versione ' + APP.versione) && /nautargo$/.test(t.trim()), 'testi della schermata: ' + JSON.stringify(t));
    vero(await p.locator('#avvio .av-m').evaluate((m) => m.querySelectorAll('svg path').length > 3 && m.getBoundingClientRect().width === 88), 'scena del marchio'); vero(!(await p.locator('#avvio .av-t').isVisible()), 'l\'invito a toccare c\'è solo "a tocco"'); await p.waitForTimeout(1500); /* finita l'entrata di marchio e nome */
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
    await p.getByRole('button', { name: /Entra come Admin/ }).first().click(); await p.waitForSelector('.home'); await impostazioni(p);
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
  await prova('finestra di richiesta: Invio nel campo conferma e chiude, senza riaprirla dal pulsante che riprende il fuoco', async () => {
    await s.evaluate(() => { window.__volte = 0; window.__valori = []; const b = document.createElement('button'); b.id = 'prova-chiedi'; b.textContent = 'Chiedi'; b.onclick = () => { window.__volte++; N.UI.chiedi('Nome della vista', 'Prima').then((v) => window.__valori.push(v)); }; document.querySelector('.home').prepend(b); });
    await s.locator('#prova-chiedi').click(); await s.waitForSelector('.modale input'); await s.fill('.modale input', 'Seconda'); await s.locator('.modale input').press('Enter'); await s.waitForTimeout(400);
    uguali(await s.evaluate(() => window.__volte + ' volte, valori ' + window.__valori.join()), '1 volte, valori Seconda', 'una sola finestra, con il valore scritto'); uguali(await s.locator('.modale').count(), 0, 'finestra chiusa'); uguali(await s.evaluate(() => document.activeElement.id), 'prova-chiedi', 'il fuoco torna dov\'era');
    await s.evaluate(() => document.getElementById('prova-chiedi').remove());
  });
  await prova('rubrica: eliminare non chiede conferma e si annulla dall\'avviso', async () => {
    await s.evaluate(() => N.Shell.rubrica()); await s.waitForSelector('.modale #rlist .prow'); const prima = await s.locator('#rlist .prow').count(), nome = await s.locator('#rlist .prow b').first().innerText();
    await s.locator('#rlist [data-del]').first().click(); await attendi(async () => (await s.locator('#rlist .prow').count()) === prima - 1, 'contatto tolto'); uguali(await s.locator('.mfondo').count(), 1, 'nessuna finestra di conferma');
    await s.locator('#toasts .toast', { hasText: 'Rimosso: ' + nome }).locator('.tbtn', { hasText: 'Annulla' }).click(); await attendi(async () => (await s.locator('#rlist .prow').count()) === prima, 'contatto tornato'); await chiudi(s);
  });
  await prova('condivisione: togliere una persona si annulla dall\'avviso, con lo stesso ruolo', async () => {
    const id = await s.evaluate(async () => { const d = (await N.D.documenti.elenca(N.Shell.cfg.app)).find((x) => x.titolare && x.membri.length > 1); N.Shell.condividi(d); return d.id; }); await s.waitForSelector('.modale #cmem [data-rim]');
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


  console.log('Accesso con la password');
  const PW = 'Tre parole a caso', PW2 = 'un\'altra password, più lunga', PW3 = 'la terza è quella buona', EM = 'anna@esempio.it', ALTRA = APP.id === 'iris' ? 'zeno' : 'iris', DA_ALTRA = 'https://' + ALTRA + '.nautargo.com/'; /* DA_ALTRA: l'indirizzo da cui si arriva quando il passaggio parte dall'altra app */
  const daLink = (p) => p.locator('.modale', { hasText: 'Entrare da un link?' }), altroUtente = (p) => p.locator('.modale', { hasText: 'Entrare come un altro utente?' });
  const ca = await nuovo(); let a = await apri(ca);
  /* accesso con il codice (in prova compare a schermo). Un conto senza password trova poi il passo "Imposta una password": qui lo si rimanda, a meno che la prova non voglia fermarsi lì */
  const conCodice = async (p, email, nome, alPasso) => { await p.waitForSelector('.acard'); await p.fill('[name=email]', email); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.getByRole('button', { name: 'Inserisci il codice' }).click(); if (nome) { await p.waitForSelector('.modale input'); await p.fill('.modale input', nome); await p.getByRole('button', { name: 'Salva' }).click(); } await p.waitForSelector('.home, .acard [data-dopo]'); if (alPasso) return; if (await p.locator('.acard [data-dopo]').count()) await p.getByRole('button', { name: 'Più tardi' }).click(); await p.waitForSelector('.home'); };
  const conPassword = async (p, email, pw) => { await p.fill('[name=email]', email); await p.fill('[name=password]', pw); await p.getByRole('button', { name: 'Accedi' }).click(); };
  const risposta = (p) => attendi(async () => (await p.locator('.acard .aerr').count()) === 1 && await p.getByRole('button', { name: 'Accedi' }).isEnabled(), 'risposta all\'accesso', 8000);
  const esci = async (p) => { await p.locator('.me').click(); await p.locator('.pop .menu button', { hasText: 'Cambia utente (prova)' }).click(); await p.waitForSelector('.acard'); };
  const avviso = (p, testo) => p.locator('#toasts .toast', { hasText: testo }).first().waitFor({ timeout: 8000 });
  /* il pulsante mostra il lavoro in corso: lo si osserva dentro la pagina, perché la derivazione può durare poco */
  const osserva = (p, sel) => p.evaluate((q) => { window.__occupato = false; new MutationObserver(() => { const b = document.querySelector(q); if (b && b.disabled && b.getAttribute('aria-busy') === 'true' && b.querySelector('.giro')) window.__occupato = true; }).observe(document.body, { subtree: true, attributes: true, childList: true }); }, sel);
  await prova('schermata unica: email, password, "Resta collegato", codice via email e un pulsante per ruolo; campi pronti per i gestori di password', async () => {
    await a.waitForSelector('.acard'); uguali(await a.locator('.acard form').count(), 1, 'un solo modulo');
    uguali(await a.getByLabel('Email').getAttribute('autocomplete'), 'username', 'email'); uguali(await a.getByLabel('Password', { exact: true }).getAttribute('autocomplete'), 'current-password', 'password');
    uguali(await a.getByLabel('Resta collegato').isChecked(), true, '"Resta collegato" acceso in partenza');
    vero(await a.getByRole('button', { name: 'Accedi' }).isVisible() && await a.getByRole('button', { name: 'Ricevi il codice' }).isVisible(), 'pulsanti'); vero(/Entra con un codice via email/.test(await a.locator('.acard').innerText()), 'codice via email');
    uguali(await a.locator('.pruolo').count(), await a.evaluate(() => (N.Shell.cfg.profiliProva || []).length), 'un pulsante per ruolo');
    await a.fill('[name=password]', 'segreta'); const occhio = a.locator('.acard [data-occhio]'); uguali(await occhio.getAttribute('aria-pressed'), 'false', 'nascosta in partenza');
    await occhio.click(); uguali(await a.locator('[name=password]').getAttribute('type'), 'text', 'mostrata'); uguali(await occhio.getAttribute('aria-label'), 'Nascondi la password', 'nome del pulsante'); uguali(await a.evaluate(() => document.activeElement.name), 'password', 'il fuoco resta nel campo');
    await occhio.click(); uguali(await a.locator('[name=password]').getAttribute('type'), 'password', 'di nuovo nascosta');
    /* senza password lo dice e indica il codice; l'errore è legato al campo e sparisce scrivendo */
    await a.fill('[name=email]', 'chi@esempio.it'); await a.fill('[name=password]', ''); await a.locator('[name=password]').press('Enter'); await a.waitForSelector('.aerr'); vero(/Scrivi la password, oppure entra con un codice/.test(await a.locator('.aerr').innerText()), 'messaggio');
    uguali(await a.locator('[name=password]').getAttribute('aria-invalid'), 'true', 'campo segnato'); vero((await a.locator('[name=password]').getAttribute('aria-describedby') || '').includes(await a.locator('.aerr').getAttribute('id')), 'errore legato al campo'); uguali(await a.locator('.aerr').getAttribute('role'), 'alert', 'errore annunciato');
    await a.locator('[name=password]').pressSequentially('x'); uguali(await a.locator('.aerr').count(), 0, 'l\'errore va via scrivendo'); uguali(await a.locator('[name=password]').getAttribute('aria-invalid'), null, 'campo non più segnato');
  });
  await prova('la chiave si deriva nel browser come da contratto (PBKDF2-SHA-256, 600.000 giri, sale dall\'email normalizzata) e la regola è da 8 a 200 caratteri', async () => {
    uguali(await a.evaluate(() => N.D.accesso.chiave('  Anna@Esempio.IT ', 'Tre parole a caso')), crypto.pbkdf2Sync(PW, 'nucleo-nautargo:' + EM, 600000, 32, 'sha256').toString('hex'), 'chiave');
    uguali((await a.evaluate(() => [7, 8, 200, 201].map((n) => (N.D.accesso.regola('x'.repeat(n)) ? 'no' : 'sì')))).join(), 'no,sì,sì,no', 'regola');
  });
  await prova('password errata o conto inesistente: un solo messaggio, con il lavoro in corso a vista', async () => {
    await osserva(a, '.acard [data-entra]'); await conPassword(a, 'nessuno@esempio.it', 'una password qualsiasi'); await risposta(a); uguali(await a.locator('.aerr').innerText(), 'Email o password non corretti', 'messaggio'); uguali(await a.evaluate(() => window.__occupato), true, 'pulsante in attesa durante la verifica');
  });
  await prova('primo accesso con il codice: dopo il nome viene il passo "Imposta una password"; "Più tardi" avvisa, fa proseguire e lascia il promemoria nel menu', async () => {
    await conCodice(a, EM, 'Anna Prova', true); await a.waitForSelector('.acard .apasso'); uguali(await a.locator('.home').count(), 0, 'il passo viene prima della pagina iniziale'); vero(/^Imposta una password/.test(await a.locator('.acard .apasso').innerText()), 'titolo del passo');
    uguali(await a.evaluate(() => document.activeElement.name), 'nuova', 'il fuoco è nel primo campo'); uguali(await a.locator('.acard [name=attuale]').count(), 0, 'nessuna password attuale da chiedere'); uguali((await a.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sul passo');
    await a.getByRole('button', { name: 'Più tardi' }).click(); await avviso(a, 'Finché non la imposti entri con un codice via email'); await a.waitForSelector('.home'); uguali(await a.evaluate(() => N.Shell.utente.haPassword), false, 'conto senza password');
    uguali(await a.evaluate(() => N.Shell.nome(N.Shell.utente.id) + '|' + N.Shell.profiloDi(N.Shell.utente.id).nome), 'Anna Prova|Anna Prova', 'il nome appena scelto vale subito tra le persone');
    uguali(await a.locator('.me.punto').count(), 1, 'segno sul menu del profilo'); vero(/password/.test(await a.locator('.me').getAttribute('aria-label')), 'il promemoria ha anche un nome');
    await a.reload(); await a.waitForSelector('.home'); uguali(await a.locator('.acard').count(), 0, 'ricaricando il passo non torna'); uguali(await a.locator('.me.punto').count(), 1, 'il promemoria resta');
    await a.locator('.me').click(); await a.waitForSelector('.pop .menu'); uguali(await a.locator('.pop .menu button.punto', { hasText: 'Imposta una password' }).count(), 1, 'voce del promemoria');
    /* dalla voce si apre la finestra; anche lì "Più tardi" chiude dicendolo */
    await a.locator('.pop .menu button', { hasText: 'Imposta una password' }).click(); await a.waitForSelector('.modale [name=nuova]'); await a.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((x) => x.remove()));
    await a.locator('.modale button', { hasText: 'Più tardi' }).click(); await avviso(a, 'Finché non la imposti'); await a.waitForSelector('.modale', { state: 'detached' }); uguali(await a.locator('.me.punto').count(), 1, 'promemoria ancora lì');
    /* scelto "Più tardi", su questo dispositivo un altro accesso con il codice non ripropone il passo: basta il promemoria */
    await esci(a); await conCodice(a, EM, null, true); await a.waitForSelector('.home'); uguali(await a.locator('.acard').count(), 0, 'nessun passo dopo "Più tardi"'); uguali(await a.locator('.me.punto').count(), 1, 'promemoria');
  });
  await prova('pagina iniziale vuota: se l\'app dichiara un benvenuto (cfg.benvenuto) il nucleo non disegna le sezioni vuote', async () => {
    await a.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((x) => x.remove())); const era = await a.evaluate(() => N.Shell.cfg.benvenuto), sezioni = async (b) => { await a.evaluate((x) => { N.Shell.cfg.benvenuto = x; return N.Shell.disegna(); }, b); await a.waitForSelector('.home'); return (await a.locator('.home > section').count()) + ' sezioni, vuota ' + (await a.locator('.home.vuota').count()); };
    uguali(await sezioni(false), '2 sezioni, vuota 1', 'senza benvenuto dichiarato resta come sempre'); vero(/Condivise con te/.test(await a.locator('.home').innerText()), 'sezioni vuote a vista');
    uguali(await sezioni(true), '0 sezioni, vuota 1', 'con il benvenuto le sezioni vuote non si disegnano'); uguali(await a.locator('.home #intro-home').count(), 1, 'resta il posto per il benvenuto dell\'app'); uguali((await a.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli');
    /* con un documento, anche solo condiviso, le sezioni tornano */
    const id = await a.evaluate(() => N.D.documenti.crea(N.Shell.cfg.app, 'Prova benvenuto').then((d) => d.id)); uguali(await sezioni(true), '2 sezioni, vuota 0', 'con un documento'); await a.evaluate((d) => N.D.documenti.elimina(d), id);
    uguali(await sezioni(true), '0 sezioni, vuota 1', 'un documento nel cestino non conta'); uguali(await a.locator('.home .cest').count(), 1, 'il cestino resta'); await a.evaluate((d) => N.D.documenti.distruggi(d), id); await sezioni(era);
  });
  await prova('su un dispositivo nuovo il passo torna a ogni accesso con il codice finché la password manca; impostarla: regola, conferma, attesa durante la derivazione, poi il promemoria sparisce', async () => {
    await a.evaluate(() => localStorage.removeItem('np:pwdopo:' + N.Shell.utente.id)); await esci(a); await conCodice(a, EM, null, true); await a.waitForSelector('.acard [name=nuova]');
    uguali(await a.locator('.acard [name=nuova]').getAttribute('autocomplete'), 'new-password', 'password nuova'); uguali(await a.locator('.acard [name=conferma]').getAttribute('autocomplete'), 'new-password', 'conferma');
    uguali(await a.locator('.acard [name=username]').inputValue(), EM, 'email per il gestore di password'); uguali(await a.locator('.acard [name=attuale]').count(), 0, 'nessuna password attuale da chiedere'); vero(/Da 8 a 200 caratteri/.test(await a.locator('.acard .regola').innerText()), 'regola a vista');
    await a.fill('.acard [name=nuova]', 'corta'); await a.locator('.acard [data-ok]').click(); vero(/almeno 8 caratteri/.test(await a.locator('.acard .aerr').innerText()), 'troppo corta'); uguali(await a.locator('.acard .regola.ok').count(), 0, 'regola non soddisfatta');
    await a.fill('.acard [name=nuova]', 'x'.repeat(201)); await a.locator('.acard [data-ok]').click(); vero(/al massimo 200 caratteri/.test(await a.locator('.acard .aerr').innerText()), 'troppo lunga');
    await a.fill('.acard [name=nuova]', PW); uguali(await a.locator('.acard .regola.ok').count(), 1, 'regola soddisfatta'); await a.fill('.acard [name=conferma]', PW + '!'); await a.locator('.acard [name=conferma]').press('Enter'); vero(/non coincidono/.test(await a.locator('.acard .aerr').innerText()), 'conferma diversa');
    uguali(await a.locator('.acard .aerr').count(), 1, 'un errore alla volta'); await osserva(a, '.acard [data-ok]'); await a.fill('.acard [name=conferma]', PW); await a.locator('.acard [data-ok]').click(); await avviso(a, 'Password impostata');
    uguali(await a.evaluate(() => window.__occupato), true, 'attesa a vista'); await a.waitForSelector('.home'); uguali(await a.locator('.me.punto').count(), 0, 'promemoria tolto'); uguali(await a.evaluate(() => N.Shell.utente.haPassword), true, 'profilo aggiornato');
    await a.reload(); await a.waitForSelector('.home'); uguali(await a.evaluate(() => N.Shell.utente.haPassword), true, 'resta dopo il ricaricamento'); uguali(await a.locator('.me.punto').count(), 0, 'nessun promemoria');
    /* della password non resta nulla di leggibile: solo un'impronta con il suo sale */
    const t = await a.evaluate(() => N.D._tab('password')); vero(!JSON.stringify(t).includes(PW) && /^[0-9a-f]{64}$/.test(t[EM].impronta) && t[EM].impronta !== crypto.pbkdf2Sync(PW, 'nucleo-nautargo:' + EM, 600000, 32, 'sha256').toString('hex'), 'impronta');
  });
  await prova('accesso con email e password; "Resta collegato" acceso: la sessione resta sul dispositivo e vale per una scheda nuova', async () => {
    await esci(a); uguali(await a.inputValue('[name=email]'), EM, 'ultima email ricordata'); await a.fill('[name=password]', PW); await a.locator('[name=password]').press('Enter'); await a.waitForSelector('.home'); uguali(await a.evaluate(() => N.Shell.utente.email), EM, 'utente');
    vero(await a.evaluate(() => !!localStorage.getItem('np:sessione-prova') && !sessionStorage.getItem('np:sessione')), 'sessione sul dispositivo'); uguali(await a.evaluate(() => N.D.accesso.sessioni().then((l) => l.length + ':' + l[0].questa + ':' + l[0].persistente)), '1:true:true', 'sessione persistente');
    const p2 = await apri(ca); await p2.waitForSelector('.home'); uguali(await p2.evaluate(() => N.Shell.utente.email), EM, 'la scheda nuova è già dentro');
    /* uscendo da una scheda la sessione si chiude: cade anche nell'altra, che lo dice */
    await esci(p2); await avviso(a, 'Sessione chiusa'); await a.waitForSelector('.acard'); await p2.close();
  });
  await prova('"Resta collegato" spento: sessione breve, che passa alle schede aperte e finisce con la chiusura del browser o alla scadenza', async () => {
    await a.getByLabel('Resta collegato').uncheck(); await conPassword(a, EM, PW); await a.waitForSelector('.home');
    vero(await a.evaluate(() => !localStorage.getItem('np:sessione-prova') && !!sessionStorage.getItem('np:sessione')), 'sessione solo nella scheda'); uguali(await a.evaluate(() => N.D.accesso.sessioni().then((l) => l.find((x) => x.questa).persistente)), false, 'sessione breve');
    let p2 = await apri(ca); await p2.waitForSelector('.home'); uguali(await p2.evaluate(() => N.Shell.utente.email), EM, 'la scheda nuova la riceve da quella aperta'); uguali(await p2.evaluate(() => N.D.accesso.sessioni().then((l) => l.length)), 1, 'è la stessa sessione');
    await a.close(); await p2.reload(); await p2.waitForSelector('.home'); /* chiusa la prima scheda, la sessione vive nella seconda */
    /* chiuse tutte le schede (il browser) la sessione breve non c'è più; la scelta di "Resta collegato" è ricordata */
    await p2.close(); a = await apri(ca); await a.waitForSelector('.acard'); uguali(await a.getByLabel('Resta collegato').isChecked(), false, 'scelta ricordata');
    /* scadenza: passate le ore previste la sessione non vale più */
    await conPassword(a, EM, PW); await a.waitForSelector('.home'); uguali(await a.evaluate(() => { const s = JSON.parse(sessionStorage.getItem('np:sessione')), ore = (s.scade - Date.now()) / 3600000; return ore > 11.9 && ore <= 12; }), true, 'dura al massimo 12 ore');
    await a.evaluate(() => N.D._mutaTab('sessioni', (t) => { Object.values(t).forEach((x) => { if (x.utente === N.Shell.utente.id) x.scade = Date.now() - 1000; }); })); await a.reload(); await a.waitForSelector('.acard');
    /* gli utenti di esempio restano nella loro scheda: due schede possono avere utenti diversi */
    await a.getByRole('button', { name: /Entra come Admin/ }).first().click(); await a.waitForSelector('.home'); p2 = await apri(ca); await p2.waitForSelector('.acard'); await p2.close(); await esci(a);
  });
  await prova('dopo 5 password errate la password resta bloccata 15 minuti, anche per un indirizzo senza conto; il codice via email funziona sempre', async () => {
    await a.getByLabel('Resta collegato').check();
    for (let i = 1; i <= 5; i++) { await conPassword(a, EM, 'sbagliata ' + i); await risposta(a); const t = await a.locator('.aerr').innerText(); if (i < 5) uguali(t, 'Email o password non corretti', 'errore ' + i); else vero(/^Troppi tentativi: la password resta bloccata per 15 minuti/.test(t) && /codice via email/.test(t), 'blocco al quinto errore: ' + t); }
    await conPassword(a, EM, PW); await risposta(a); vero(/bloccata per 15 minuti/.test(await a.locator('.aerr').innerText()), 'bloccata anche con la password giusta');
    uguali(await a.evaluate(async () => { const out = []; for (let i = 0; i < 6; i++) { try { await N.D.accesso.entra('fantasma@esempio.it', 'ab'.repeat(32), true); out.push('dentro'); } catch (e) { out.push(e.codice + (e.attesa ? ':' + (e.attesa > 890 && e.attesa <= 900) : '')); } } return out.join(); }), 'credenziali,credenziali,credenziali,credenziali,attesa:true,attesa:true', 'stesso comportamento per un indirizzo senza conto');
    await a.getByRole('button', { name: 'Ricevi il codice' }).click(); await a.getByRole('button', { name: 'Inserisci il codice' }).click(); await a.waitForSelector('.home'); uguali(await a.evaluate(() => N.Shell.utente.email), EM, 'dentro con il codice durante il blocco');
    /* finito il blocco la password vale di nuovo */
    await a.evaluate((e) => N.D._mutaTab('password', (t) => { t[e].blocco = Date.now() - 1; }), EM); await esci(a); await conPassword(a, EM, PW); await a.waitForSelector('.home');
  });

  console.log('Profilo: password e dispositivi collegati');
  /* la finestra porta il fuoco nella sezione aperta poco dopo essersi disegnata: si aspetta che sia arrivato, altrimenti lo toglie al campo che la prova sta scrivendo */
  const profilo = async (p, sezione) => { await p.evaluate((x) => N.Shell.profilo(x), sezione); await p.waitForSelector('.modale [data-s=' + sezione + '][open]'); await p.waitForFunction((x) => { const a = document.activeElement; return !!a && !!a.closest && !!a.closest('.modale [data-s=' + x + ']'); }, sezione); };
  await prova('password dal Profilo: serve quella attuale; cambiarla scollega gli altri dispositivi', async () => {
    /* una seconda sessione dello stesso conto, in un'altra scheda */
    const p2 = await apri(ca); await p2.waitForSelector('.home'); await p2.evaluate(async ([e, pw]) => { await N.D.accesso.entra(e, await N.D.accesso.chiave(e, pw), false); }, [EM, PW]); uguali(await a.evaluate(() => N.D.accesso.sessioni().then((l) => l.length)), 2, 'due sessioni');
    await profilo(a, 'password'); uguali(await a.locator('[data-r=password]').innerText(), 'impostata', 'riassunto'); uguali(await a.locator('.modale [name=attuale]').getAttribute('autocomplete'), 'current-password', 'password attuale');
    await a.fill('.modale [name=nuova]', PW2); await a.fill('.modale [name=conferma]', PW2); await a.locator('.modale [data-ok]').click(); vero(/Scrivi la password attuale/.test(await a.locator('.modale .aerr').innerText()), 'attuale mancante');
    await a.fill('.modale [name=attuale]', 'non è questa'); await a.locator('.modale [data-ok]').click(); await a.locator('.modale .aerr').waitFor({ timeout: 8000 }); uguali(await a.locator('.modale .aerr').innerText(), 'La password attuale non è corretta', 'attuale errata');
    await a.fill('.modale [name=attuale]', PW); await a.locator('.modale [data-ok]').click(); await avviso(a, 'Password cambiata: gli altri dispositivi dovranno entrare di nuovo');
    await avviso(p2, 'Sessione chiusa'); await p2.waitForSelector('.acard'); await p2.close(); uguali(await a.evaluate(() => N.D.accesso.sessioni().then((l) => l.length)), 1, 'resta solo questa sessione'); await chiudi(a);
    await esci(a); await conPassword(a, EM, PW); await risposta(a); uguali(await a.locator('.aerr').innerText(), 'Email o password non corretti', 'la vecchia non vale più'); await conPassword(a, EM, PW2); await a.waitForSelector('.home');
  });
  await prova('dopo un accesso con il codice, per 10 minuti la password si cambia senza quella attuale; poi il server la chiede e il modulo la aggiunge', async () => {
    await esci(a); await a.getByRole('button', { name: 'Ricevi il codice' }).click(); await a.getByRole('button', { name: 'Inserisci il codice' }).click(); await a.waitForSelector('.home');
    await profilo(a, 'password'); uguali(await a.locator('.modale [name=attuale]').count(), 0, 'nessuna password attuale'); vero(/Sei entrato da poco con il codice: ancora per 10 minuti/.test(await a.locator('.modale .fpw .nota').innerText()), 'spiegazione');
    await a.fill('.modale [name=nuova]', PW3); await a.fill('.modale [name=conferma]', PW3); await a.locator('.modale [data-ok]').click(); await avviso(a, 'Password cambiata'); await attendi(async () => (await a.locator('.modale [name=nuova]').inputValue()) === '', 'modulo pronto per un altro cambio');
    /* passati i 10 minuti il modulo ancora aperto non lo sa: il server rifiuta e il campo compare, senza perdere ciò che è scritto */
    await a.evaluate(() => N.D._mutaTab('sessioni', (t) => { Object.values(t).forEach((x) => { if (x.daCodice) x.daCodice = Date.now() - 11 * 60000; }); }));
    await a.fill('.modale [name=nuova]', PW); await a.fill('.modale [name=conferma]', PW); await a.locator('.modale [data-ok]').click(); await a.waitForSelector('.modale [name=attuale]'); uguali(await a.locator('.modale .aerr').innerText(), 'Scrivi la password attuale', 'il server la chiede');
    uguali(await a.locator('.modale [name=nuova]').inputValue() + '|' + await a.locator('.modale [name=conferma]').inputValue(), PW + '|' + PW, 'ciò che era scritto resta'); await a.fill('.modale [name=attuale]', PW3); await a.locator('.modale [data-ok]').click(); await avviso(a, 'Password cambiata');
    await chiudi(a); await profilo(a, 'password'); uguali(await a.locator('.modale [name=attuale]').count(), 1, 'ora il modulo chiede quella attuale'); await chiudi(a);
  });
  await prova('dispositivi collegati: app, etichetta, ultimo uso, "questo dispositivo"; scollegarne uno; "Esci dagli altri"', async () => {
    await esci(a); await a.getByRole('button', { name: /Entra come Admin/ }).first().click(); await a.waitForSelector('.home'); uguali(await a.locator('.me.punto').count(), 0, 'gli utenti di esempio non vengono sollecitati');
    await profilo(a, 'dispositivi'); await attendi(async () => (await a.locator('#disp .prow').count()) === 3, 'tre dispositivi'); const righe = (await a.locator('#disp .prow').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
    vero(/questo dispositivo/.test(righe[0]) && new RegExp('\\b' + APP.id + ' - ultimo uso adesso').test(righe[0]) && /^\w+ su \w+/.test(righe[0]), 'questo dispositivo per primo: ' + righe[0]);
    vero(/^Safari su iPhone zeno - ultimo uso 3 h fa/.test(righe[1]) && /^Firefox su Windows iris - ultimo uso 2 g fa/.test(righe[2]), 'gli altri dal più recente: ' + righe.slice(1).join(' | '));
    uguali(await a.locator('#disp .prow').first().locator('button').count(), 0, 'questo dispositivo non si scollega da qui'); uguali(await a.locator('[data-r=dispositivi]').innerText(), '3 dispositivi', 'riassunto');
    await a.getByRole('button', { name: 'Scollega Safari su iPhone' }).click(); await avviso(a, 'Scollegato: Safari su iPhone'); await attendi(async () => (await a.locator('#disp .prow').count()) === 2, 'uno in meno');
    /* un accesso nuovo compare da solo nell'elenco; "Esci dagli altri" chiede conferma, li chiude, e l'altra scheda torna all'accesso */
    const p2 = await apri(ca); await p2.waitForSelector('.acard'); await p2.getByRole('button', { name: /Entra come Admin/ }).first().click(); await p2.waitForSelector('.home'); await attendi(async () => (await a.locator('#disp .prow').count()) === 3, 'accesso nuovo in elenco');
    await a.locator('.modale [data-c=altri]').click(); await a.locator('.modale [data-si]', { hasText: 'Esci dagli altri' }).click(); await avviso(a, '2 dispositivi scollegati'); await attendi(async () => (await a.locator('#disp .prow').count()) === 1, 'resta solo questo');
    uguali(await a.locator('[data-r=dispositivi]').innerText(), 'solo questo', 'riassunto dopo'); uguali(await a.locator('.modale [data-c=altri]').isDisabled(), true, '"Esci dagli altri" spento');
    await avviso(p2, 'Sessione chiusa'); await p2.waitForSelector('.acard'); await p2.close(); await chiudi(a);
  });
  await prova('etichetta del dispositivo e voci dell\'elenco: validate all\'ingresso, anche se arrivano dal server', async () => {
    const r = await a.evaluate(() => N.D.accesso._voci([{ id: 'a', app: 'zeno', etichetta: '<b>x</b>', creata: 1700000000000, ultimoUso: '2026-01-02T10:00:00.000Z', questa: 1, persistente: true }, { id: 'b', app: 'altro', etichetta: 'y'.repeat(200), ultimoUso: 'ieri' }, { app: 'iris' }, null, 'x']));
    uguali(JSON.stringify(r), JSON.stringify([{ id: 'a', app: 'zeno', etichetta: '<b>x</b>', creata: '2023-11-14T22:13:20.000Z', ultimoUso: '2026-01-02T10:00:00.000Z', questa: false, persistente: true }, { id: 'b', app: '', etichetta: 'y'.repeat(80), creata: null, ultimoUso: null, questa: false, persistente: false }]), 'voci');
  });

  console.log('Selettore delle app e lasciapassare');
  /* la terza posizione c'è quando le due app vedono gli stessi documenti: qui, in modalità prova su indirizzi diversi, lo si finge */
  const terza = (p, accesa) => p.evaluate((si) => { N.Shell.collegate = () => si; N.Shell.barra(); }, accesa);
  await prova('selettore "iris | zeno" nella barra: segna l\'app in uso, porta all\'altra; pronto per la terza posizione', async () => {
    uguali((await a.locator('#selapp a').allInnerTexts()).join('|'), 'iris|zeno', 'posizioni: la terza c\'è solo se le due app vedono gli stessi documenti'); uguali(await a.locator('#selapp a[aria-current=page]').innerText(), APP.id, 'app in uso'); uguali(await a.locator('#selapp a[aria-current=page]').getAttribute('href'), '#/', 'l\'app in uso porta alla pagina iniziale');
    uguali(await a.locator('#selapp a[data-pos=' + ALTRA + ']').getAttribute('href'), 'https://' + ALTRA + '.nautargo.com/', 'indirizzo dell\'altra app'); uguali((await a.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sulla barra');
    await terza(a, true); uguali((await a.locator('#selapp a').allInnerTexts()).join('|'), 'iris|zeno|iris + zeno', 'tre posizioni'); vero(await a.locator('#selapp a').last().isVisible(), 'terza posizione a vista'); uguali((await a.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli con tre posizioni'); await terza(a, false);
    /* in modalità prova il selettore porta semplicemente all'altra app; l'indirizzo qui è sostituito in locale, come per np:api */
    const c2 = await nuovo(); await c2.addInitScript((k) => { try { localStorage.setItem('np:app:' + k, 'http://localhost:8123/altra-app/'); } catch (e) { /* */ } }, ALTRA); await c2.route('**/altra-app/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>altra app</title>' }));
    let p = await entra(c2); uguali(await p.locator('#selapp a[data-pos=' + ALTRA + ']').getAttribute('href'), 'http://localhost:8123/altra-app/', 'indirizzo sostituito'); await p.locator('#selapp a[data-pos=' + ALTRA + ']').click(); await p.waitForURL('http://localhost:8123/altra-app/'); await p.close();
    /* con il server: prima il lasciapassare per l'app di arrivo, poi l'indirizzo con il gettone (qui il server è finto) */
    p = await entra(c2); await p.evaluate(() => { N.D.modo = 'nuvola'; N.D.accesso.lasciapassare = async (app) => { sessionStorage.setItem('prova:verso', app); return { gettone: 'gettone-di-prova-0123456789' }; }; });
    await p.locator('#selapp a[data-pos=' + ALTRA + ']').click(); await p.waitForURL('http://localhost:8123/altra-app/#/passa/gettone-di-prova-0123456789'); await p.goBack(); await p.waitForSelector('.home, .acard'); uguali(await p.evaluate(() => sessionStorage.getItem('prova:verso')), ALTRA, 'lasciapassare chiesto per l\'app di arrivo'); await c2.close();
  });
  await prova('assistente: il pulsante c\'è solo se il server dice che la persona è abilitata; nel dubbio non c\'è', async () => {
    const c = await nuovo(), p = await entra(c); uguali(await p.evaluate(() => N.Shell.assistente()), false, 'in modalità prova');
    const r = await p.evaluate(async () => { const io = N.Shell.utente, modo = N.D.modo, stato = N.D.assistente.stato, esiti = []; N.D.modo = 'nuvola';
      for (const [k, s] of [['a', { acceso: true, abilitato: false }], ['b', { acceso: true }], ['c', { acceso: false, abilitato: true }], ['d', { acceso: true, abilitato: 'sì' }], ['e', null], ['f', { acceso: true, abilitato: true }]]) { N.D.assistente.stato = async () => s; N.Shell.utente = Object.assign({}, io, { id: io.id + k }); esiti.push(await N.Shell.assistente()); }
      N.Shell.utente = io; N.D.modo = modo; N.D.assistente.stato = stato; return esiti.join(); });
    uguali(r, 'false,false,false,false,false,true', 'non abilitata, risposta senza il dato, assistente spento, valore strano, nessuna risposta, abilitata'); await c.close();
  });
  await prova('selettore su telefono: nessuno scorrimento laterale; dentro un documento, o con tre posizioni, passa nel menu del profilo', async () => {
    for (const W of [320, 360]) {
      const c = await nuovo({ viewport: { width: W, height: 640 }, hasTouch: true, isMobile: true }), p = await entra(c), voci = async () => { await p.locator('.me').click(); await p.waitForSelector('.pop .menu'); const v = (await p.locator('.pop .menu button', { hasText: 'Vai a ' }).allInnerTexts()).map((t) => t.trim()).join('|'), g = (await p.evaluate(controlla, { contrasti: true })).join('; '); await p.keyboard.press('Escape'); return v + (g ? ' - ' + g : ''); };
      vero(await p.locator('#selapp').isVisible(), W + ': selettore a vista nella pagina iniziale'); uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', W + ': controlli'); uguali(await voci(), '', W + ': nel menu non serve');
      await terza(p, true); vero(!(await p.locator('#selapp').isVisible()), W + ': con tre posizioni lascia il posto'); uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', W + ': controlli con tre posizioni'); uguali(await voci(), 'Vai a ' + ALTRA + '|Vai a iris + zeno', W + ': voci nel menu'); await terza(p, false);
      await p.locator('.dcard').first().click(); await p.waitForFunction(() => window.N.Shell.vista, null, { timeout: 20000 }); await p.waitForTimeout(400); vero(!(await p.locator('#selapp').isVisible()), W + ': nel documento lascia il posto al titolo'); uguali(await voci(), 'Vai a ' + ALTRA, W + ': voce nel menu, dentro il documento'); await c.close();
    }
  });
  await prova('lasciapassare: arrivando dall\'altra app #/passa/<gettone> fa entrare la stessa persona senza domande, toglie subito il gettone dall\'indirizzo e vale una volta sola', async () => {
    const passa = (app) => a.evaluate((x) => N.D.accesso.lasciapassare(x).then((r) => r.gettone), app), arriva = async (g) => { const p = await A.pagina(ca, errori); await p.goto(A.URL + '#/passa/' + g, { referer: DA_ALTRA }); await p.waitForSelector('.home, .acard'); return p; };
    const g = await passa(APP.id), prima = await a.evaluate(() => N.D.accesso.sessioni().then((l) => l.length)); vero(/^[a-z0-9]{40}$/.test(g), 'gettone');
    let p = await arriva(g); await p.waitForSelector('.home'); uguali(await p.evaluate(() => location.hash), '#/', 'gettone tolto dall\'indirizzo'); uguali(await p.evaluate(() => N.Shell.utente.id), await a.evaluate(() => N.Shell.utente.id), 'stessa persona'); uguali(await p.evaluate(() => document.referrer), DA_ALTRA, 'arrivo dall\'altra app'); uguali(await p.locator('.modale').count(), 0, 'nessuna domanda'); await avviso(p, 'Collegato come ' + await a.evaluate(() => N.Shell.utente.nome));
    const mia = await p.evaluate(() => N.D.accesso.sessioni().then((l) => ({ n: l.length, q: l.find((x) => x.questa) }))); uguali(mia.n, prima + 1, 'sessione nuova'); uguali(mia.q.app + ':' + mia.q.persistente, APP.id + ':false', 'app di arrivo e durata della sessione di partenza'); await p.close();
    /* già usato: la schermata di accesso normale, con una riga che lo spiega */
    p = await arriva(g); await p.waitForSelector('.acard'); uguali(await p.evaluate(() => location.hash), '#/', 'indirizzo pulito anche se non vale'); vero(/Il passaggio dall'altra app non è più valido/.test(await p.locator('#passo .nota').innerText()), 'spiegazione'); vero(await p.locator('[name=email]').isVisible() && await p.locator('[name=password]').isVisible(), 'schermata di accesso normale'); await p.close();
    /* chiesto per un'altra app, scaduto, senza forma */
    p = await arriva(await passa(ALTRA)); await p.waitForSelector('.acard'); await p.close();
    const g3 = await passa(APP.id); await a.evaluate((x) => N.D._mutaTab('lasciapassare', (t) => { t[x].scade = Date.now() - 1; }), g3); p = await arriva(g3); await p.waitForSelector('.acard'); await p.close();
    p = await arriva('%3Cb%3E'); await p.waitForSelector('.acard'); uguali(await p.evaluate(() => location.hash), '#/', 'indirizzo pulito'); await p.close();
    /* dove si è già dentro come la stessa persona resta la sessione che c'è */
    const g4 = await passa(APP.id), n = await a.evaluate(() => N.D.accesso.sessioni().then((l) => l.length)); await a.evaluate((x) => { location.hash = '#/passa/' + x; }, g4); await attendi(() => a.evaluate(() => location.hash === '#/'), 'gettone tolto'); await a.waitForSelector('.home');
    /* ad app aperta il gettone arriva da un link, non dal caricamento dall'altra app: prima di consumarlo si chiede */
    await daLink(a).locator('[data-si]').click(); await a.waitForSelector('.modale', { state: 'detached' }); await attendi(() => a.evaluate((x) => N.D._tab('lasciapassare').then((t) => !t[x]), g4), 'gettone usato dopo la conferma');
    uguali(await a.evaluate(() => N.D.accesso.sessioni().then((l) => l.length)), n, 'nessuna sessione in più'); uguali(await a.evaluate((x) => N.D._tab('lasciapassare').then((t) => !!t[x]), g4), false, 'gettone consumato');
  });
  await prova('lasciapassare da un link (non arrivando dall\'altra app): prima di consumare il gettone si chiede conferma; con "Annulla" non si entra e il gettone resta intatto', async () => {
    const passa = () => a.evaluate((x) => N.D.accesso.lasciapassare(x).then((r) => r.gettone), APP.id), ce = (p, g) => p.evaluate((x) => N.D._tab('lasciapassare').then((t) => !!t[x]), g), nome = await a.evaluate(() => N.Shell.utente.nome);
    /* nessuna sessione e nessuna provenienza: sotto c'è la schermata di accesso, sopra la domanda; intanto il gettone non è stato usato */
    const g = await passa(), p = await A.pagina(ca, errori); await p.goto(A.URL + '#/passa/' + g); await daLink(p).waitFor(); const t = (await daLink(p).innerText()).replace(/\s+/g, ' ');
    vero(t.includes('Stai per entrare in un conto da un link. Se non l\'hai chiesto tu, annulla.') && /Annulla/.test(t) && /Continua/.test(t), 'domanda: ' + t); uguali(await p.evaluate(() => location.hash + ' ' + document.referrer + ' ' + !!N.Shell.utente), '#/  false', 'gettone tolto dall\'indirizzo, nessuno dentro');
    uguali(await p.locator('.acard [name=email]').count() + ':' + await ce(p, g), '1:true', 'sotto la schermata di accesso, gettone intatto'); uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sulla domanda');
    await daLink(p).locator('[data-x]', { hasText: 'Annulla' }).click(); await p.waitForSelector('.modale', { state: 'detached' }); await p.waitForTimeout(250); uguali(await p.evaluate(() => !!N.Shell.utente) + ':' + await ce(p, g) + ':' + await p.locator('.acard [name=email]').count() + ':' + await p.locator('#passo .nota').count(), 'false:true:1:0', 'con "Annulla": nessun ingresso, gettone non consumato, accesso normale');
    /* da un altro sito, o da una pagina della stessa app: non è l'altra app, si chiede lo stesso; con "Continua" si entra e un avviso dice come chi */
    await p.goto('about:blank'); await p.goto(A.URL + '#/passa/' + g, { referer: A.URL }); await daLink(p).waitFor(); await daLink(p).locator('[data-x]', { hasText: 'Annulla' }).click();
    await p.goto('about:blank'); await p.goto(A.URL + '#/passa/' + g, { referer: 'https://esempio.it/pagina' }); await daLink(p).waitFor(); uguali(await ce(p, g), true, 'ancora intatto'); await daLink(p).locator('[data-si]').click(); await p.waitForSelector('.home');
    uguali(await p.evaluate(() => N.Shell.utente.nome), nome, 'dentro come la persona del gettone'); await avviso(p, 'Collegato come ' + nome); uguali(await ce(p, g), false, 'gettone consumato'); await esci(p); await p.close();
  });
  await prova('lasciapassare di un\'altra persona: la sessione che c\'è non si sostituisce in silenzio, si chiede conferma dicendo chi c\'è e chi arriva', async () => {
    const passa = () => a.evaluate((x) => N.D.accesso.lasciapassare(x).then((r) => r.gettone), APP.id), chi = (p) => p.evaluate(() => N.Shell.utente.id);
    const p = await apri(ca); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Editor/ }).first().click(); await p.waitForSelector('.home'); const io = await chi(p), nome = await p.evaluate(() => N.Shell.utente.nome); vero(io !== await chi(a), 'due persone diverse');
    /* all'apertura dell'app: sotto si disegna la pagina di chi c'era, sopra la domanda */
    await p.goto('about:blank'); await p.goto(A.URL + '#/passa/' + await passa(), { referer: DA_ALTRA }); await p.waitForSelector('.modale [data-si]'); uguali(await p.locator('.home').count() + ' pagina, ' + await p.locator('.boot').count() + ' avvio', '1 pagina, 0 avvio', 'sotto la domanda c\'è la pagina iniziale'); const t = await p.locator('.modale').innerText();
    vero(/Entrare come un altro utente\?/.test(t) && t.includes('Sei collegato come ' + nome) && /Il passaggio dall'altra app è di Simo/.test(t) && /Entra come Simo/.test(t), 'domanda: ' + t.replace(/\s+/g, ' ')); uguali(await p.evaluate(() => location.hash), '#/', 'gettone tolto dall\'indirizzo'); uguali(await chi(p), io, 'intanto resta chi c\'era');
    await p.locator('.modale [data-x]', { hasText: 'Annulla' }).click(); await p.waitForSelector('.modale', { state: 'detached' }); uguali(await chi(p), io, 'senza conferma resta chi c\'era'); uguali(await p.evaluate(() => N.D.documenti.elenca(N.Shell.cfg.app).then(() => 'dentro')), 'dentro', 'la sessione di prima vale ancora');
    await p.reload(); await p.waitForSelector('.home'); uguali(await p.locator('.modale').count(), 0, 'ricaricando non succede nulla: il gettone non è più nell\'indirizzo');
    /* ad app aperta, con la conferma */
    await p.evaluate((x) => { location.hash = '#/passa/' + x; }, await passa()); await daLink(p).locator('[data-si]').click(); await altroUtente(p).locator('[data-si]').click(); await attendi(async () => (await chi(p)) === await chi(a), 'con la conferma entra l\'altra persona'); await p.waitForSelector('.home'); await avviso(p, 'Collegato come ' + await a.evaluate(() => N.Shell.utente.nome));
    uguali(await p.evaluate((u) => N.D._tab('sessioni').then((s) => Object.values(s).filter((x) => x.utente === u).length), io), 0, 'la sessione di chi c\'era è chiusa'); await p.close();
  });
  await ca.close();

  console.log('Ruoli, condivisione, lettura con il link, gestione della piattaforma');
  /* gli errori delle pagine di chi legge con un link si raccolgono anche a parte: la prova in fondo al gruppo li vuole a zero */
  const cr = await nuovo(), daOspite = [], paginaOspite = async () => { const p = await cr.newPage(); p.on('pageerror', (e) => { daOspite.push('PAGEERR ' + (e.stack || e.message)); errori.push('PAGEERR ' + e.message); }); p.on('console', (m) => { if (m.type() === 'error') { daOspite.push('CONS ' + m.text()); errori.push('CONS ' + m.text()); } }); return p; }; let r = await entra(cr);
  /* agire come una persona qualunque dentro la pagina: l'utente di turno vale solo in memoria, come nella semina dei dati di esempio */
  const esito = (p, come, fn, ...a) => p.evaluate(async ([chi, f, arg]) => { const D = N.D, prima = D._sess._semina; D._sess._semina = chi; try { await (new Function('D', 'a', 'return (' + f + ')(D, a)'))(D, arg); return 'ok'; } catch (e) { return e.codice || ('ERRORE ' + e.message); } finally { D._sess._semina = prima; } }, [come, fn.toString(), a]);
  await prova('matrice dei permessi: titolare, Admin, Editor, Lettore, chi non è nel documento e il master', async () => {
    await r.evaluate(async () => { const D = N.D, ora = new Date().toISOString(); await D._mutaTab('profili', (t) => { ['a2', 'a3', 'e1', 'e2', 'l1', 'l2', 'fuori', 'capo'].forEach((k) => { t['q-' + k] = { id: 'q-' + k, email: k + '@prova.esempio.it', nome: 'Persona ' + k, avatar: null, preferenze: {}, creato: ora }; }); }); await D._master(['capo@prova.esempio.it']);
      /* un documento nuovo per ogni azione: titolare Simo, due Admin, due Editor, due Lettori, un invito in attesa mandato dal titolare */
      window.__nuovo = async () => { const prima = D._sess._semina; D._sess._semina = 'p-simo'; const d = await D.documenti.crea(N.Shell.cfg.app, 'Matrice'); await D._mutaTab('membri', (m) => { [['a2', 'admin'], ['a3', 'admin'], ['e1', 'editor'], ['e2', 'editor'], ['l1', 'lettore'], ['l2', 'lettore']].forEach(([k, ruolo]) => { m[d.id + '|q-' + k] = { documento: d.id, utente: 'q-' + k, ruolo, dal: ora }; }); }); await D._mutaTab('inviti', (t) => { const c = 'inv-' + d.id; t[c] = { codice: c, token: 'tok-' + d.id, leggi: 'leggi-' + d.id, tipo: 'email', documento: d.id, email: 'attesa@prova.esempio.it', ruolo: 'lettore', da: 'p-simo', creato: ora, inviato: ora, invii: 1, scadenza: null, usato: null }; }); D._sess._semina = prima; return d.id; }; });
    const AZIONI = [
      ['rinomina', async (D, [d]) => D.documenti.rinomina(d, 'Altro titolo')],
      ['invita come Lettore', async (D, [d]) => D.condivisione.invita(d, 'nuovo@prova.esempio.it', 'lettore')],
      ['invita come Admin', async (D, [d]) => D.condivisione.invita(d, 'nuovo@prova.esempio.it', 'admin')],
      ['cambia il ruolo di un Lettore', async (D, [d]) => D.condivisione.cambiaRuolo(d, 'q-l2', 'editor')],
      ['promuove un Editor ad Admin', async (D, [d]) => D.condivisione.cambiaRuolo(d, 'q-e2', 'admin')],
      ['declassa un Admin', async (D, [d]) => D.condivisione.cambiaRuolo(d, 'q-a3', 'editor')],
      ['toglie un Editor', async (D, [d]) => D.condivisione.rimuovi(d, 'q-e2', null)],
      ['toglie un Admin', async (D, [d]) => D.condivisione.rimuovi(d, 'q-a3', null)],
      ['ritira un invito altrui', async (D, [d]) => { const i = Object.values(await D._tab('inviti')).find((x) => x.documento === d && x.email === 'attesa@prova.esempio.it'); return D.condivisione.rimuovi(d, '', i.codice); }],
      ['crea un link con ruolo', async (D, [d]) => D.condivisione.creaLink(d, 'lettore', 7)],
      ['crea un link di lettura', async (D, [d]) => D.condivisione.linkLettura(d, 7)],
      ['spegne la lettura', async (D, [d]) => D.condivisione.lettura(d, false)],
      ['legge il registro', async (D, [d]) => D.condivisione.registro(d)],
      ['sposta nel cestino', async (D, [d]) => D.documenti.elimina(d)],
      ['elimina per sempre', async (D, [d]) => { const prima = D._sess._semina; D._sess._semina = 'p-simo'; await D.documenti.elimina(d); D._sess._semina = prima; return D.documenti.distruggi(d); }],
      ['cede il documento', async (D, [d]) => D.condivisione.cedi(d, 'q-e1')],
      ['esce dal documento', async (D, [d]) => D.condivisione.esci(d)]
    ];
    const ATTESO = { /* nell'ordine delle azioni: s = riesce, - = permesso negato, r = ruolo non ammesso */
      'p-simo': 'sssssssssssssssss'.slice(0, 16) + '-', 'q-a2': 'sssss-s-ssssss--s', 'q-e1': 'ssr------------' + '-s', 'q-l1': '----------------s', 'q-fuori': '-----------------', 'q-capo': '-ssssssssssss-ss-'
    };
    const nomi = { 'p-simo': 'titolare', 'q-a2': 'Admin', 'q-e1': 'Editor', 'q-l1': 'Lettore', 'q-fuori': 'chi non è nel documento', 'q-capo': 'master (non nel documento)' }, guai = [];
    for (const chi of Object.keys(ATTESO)) { let riga = ''; for (const [nome, fn] of AZIONI) { const d = await r.evaluate(() => window.__nuovo()), e = await esito(r, chi, fn, d), c = e === 'ok' ? 's' : e === 'permesso' ? '-' : e === 'ruolo' ? 'r' : '?(' + e + ')'; riga += c; if (c !== ATTESO[chi][riga.length - 1] && c.length === 1) guai.push(nomi[chi] + ', ' + nome + ': ' + e); else if (c.length > 1) guai.push(nomi[chi] + ', ' + nome + ': ' + e); } }
    vero(!guai.length, guai.length + ' caselle diverse dalle regole:\n' + guai.join('\n'));
    /* chi vede che cosa in "membri": le email solo agli Admin (e al master); l'Editor la propria e i propri inviti; il Lettore nomi e immagini */
    const d = await r.evaluate(() => window.__nuovo()); await esito(r, 'q-e1', async (D, [x]) => D.condivisione.invita(x, 'da.editor@prova.esempio.it', 'lettore'), d);
    const vede = (chi) => r.evaluate(async ([c, x]) => { const D = N.D; D._sess._semina = c; try { const m = await D.condivisione.membri(x); return m.filter((y) => !y.inAttesa).filter((y) => y.email).length + ' email, ' + m.filter((y) => y.inAttesa).map((y) => y.email.split('@')[0] + (y.mio ? ' (mio)' : '') + ' da ' + y.da.nome).join(' e ') + (m[0].titolare && m[0].ruolo === 'admin' ? ', titolare per primo' : ''); } finally { D._sess._semina = null; } }, [chi, d]);
    uguali(await vede('q-a2'), '7 email, attesa da Simo e da.editor da Persona e1, titolare per primo', 'Admin'); uguali(await vede('q-e1'), '1 email, da.editor (mio) da Persona e1, titolare per primo', 'Editor'); uguali(await vede('q-l1'), '1 email, , titolare per primo', 'Lettore'); uguali(await vede('q-capo'), '7 email, attesa da Simo e da.editor da Persona e1, titolare per primo', 'master');
    uguali(JSON.stringify(await r.evaluate(() => ['admin', 'editor', 'lettore', 'ospite', null].map((x) => { const P = N.Shell.permessi({ ruolo: x, titolare: false }); return (P.modifica ? 'm' : '') + (P.commenta ? 'c' : '') + (P.esporta ? 'e' : '') + (P.invita ? 'i' : '') + (P.admin ? 'a' : '') + (P.ospite ? 'o' : '') + (P.legge ? 'l' : ''); }))), JSON.stringify(['mceial', 'mceil', 'cel', 'ol', '']), 'Shell.permessi');
  });
  await prova('commenti, in prova come sul server: li modifica solo l\'autore, li elimina l\'autore o un Admin, "risolto" lo segnano Editor e Admin, il Lettore solo sui propri', async () => {
    const d = await r.evaluate(() => window.__nuovo());
    /* lavagna di iris: un commento dell'Editor e uno del Lettore */
    const ci = await r.evaluate(async (x) => { const D = N.D, prima = D._sess._semina, out = {}; for (const k of ['e1', 'l1']) { D._sess._semina = 'q-' + k; out[k] = (await D.iris.commenta(x, 'ogg', 'Scritto da ' + k)).id; } D._sess._semina = prima; return out; }, d);
    const leggiI = () => r.evaluate(async (x) => { const D = N.D, prima = D._sess._semina; D._sess._semina = 'p-simo'; const l = await D.iris.commenti(x); D._sess._semina = prima; return l.map((c) => [c.autore, c.testo, c.risolto].join('|')).join(' '); }, d);
    const agg = (chi, cid, dati) => esito(r, chi, async (D, [x, c, y]) => D.iris.aggiornaCommento(x, c, y), d, cid, dati);
    uguali([await agg('q-l2', ci.e1, { risolto: true }), await agg('q-l2', ci.e1, { testo: 'Riscritto' }), await agg('q-l2', ci.e1, { eliminato: true }), await agg('q-l1', ci.l1, { risolto: true, testo: 'Corretto da chi lo ha scritto' })].join(), 'permesso,permesso,permesso,ok', 'Lettore: nulla sui commenti altrui, tutto sui propri');
    uguali([await agg('q-e2', ci.e1, { risolto: true, testo: 'Riscritto da un altro Editor', autore: 'q-e2' }), await agg('q-e2', ci.e1, { eliminato: true }), await agg('q-a2', ci.l1, { testo: 'Riscritto da un Admin', risolto: false })].join(), 'ok,permesso,ok', 'Editor e Admin sul commento di un altro');
    uguali(await leggiI(), 'q-e1|Scritto da e1|true q-l1|Corretto da chi lo ha scritto|false', 'sul commento di un altro passa solo "risolto": testo e autore restano');
    uguali([await agg('q-a2', ci.e1, { eliminato: true }), await leggiI(), await agg('q-e2', ci.e1, { eliminato: null }), await agg('p-simo', ci.e1, { eliminato: null }), (await leggiI()).split(' q-l1')[0]].join(' / '), 'ok / q-l1|Corretto da chi lo ha scritto|false / permesso / ok / q-e1|Scritto da e1|true', 'elimina e ripristina: l\'Admin sì, un altro Editor no');
    /* board di zeno: le stesse regole, dentro zeno.applica */
    const app = (chi, op) => r.evaluate(async ([x, c, o]) => { const D = N.D, prima = D._sess._semina; D._sess._semina = c; try { const e = await D.zeno.applica(x, [o]); return e.rifiutate.length ? e.rifiutate[0].motivo : 'ok'; } catch (er) { return er.codice; } finally { D._sess._semina = prima; } }, [d, chi, op]);
    const leggiZ = () => r.evaluate(async (x) => { const D = N.D, prima = D._sess._semina; D._sess._semina = 'p-simo'; const b = await D.zeno.carica(x); D._sess._semina = prima; return Object.values(b.commenti).map((c) => [c.id, c.autore, c.testo, !!c.risolto, !!c.eliminato].join('|')).sort().join(' '); }, d);
    uguali([await app('q-e1', { t: 'crea', tab: 'commenti', dati: { id: 'k-e', elemento: 'el', autore: 'q-a2', testo: 'Di e1' } }), await app('q-l1', { t: 'crea', tab: 'commenti', dati: { id: 'k-l', elemento: 'el', autore: 'q-l1', testo: 'Di l1' } })].join(), 'ok,ok', 'commentano Editor e Lettore'); uguali(await leggiZ(), 'k-e|q-e1|Di e1|false|false k-l|q-l1|Di l1|false|false', 'l\'autore è chi scrive, qualunque cosa dichiari');
    uguali([await app('q-l2', { t: 'agg', tab: 'commenti', id: 'k-e', dati: { risolto: true } }), await app('q-l2', { t: 'crea', tab: 'commenti', dati: { id: 'k-e', testo: 'Riscritto creandolo di nuovo' } }), await app('q-l1', { t: 'agg', tab: 'commenti', id: 'k-l', dati: { testo: 'Di l1, corretto' } }), await app('q-l1', { t: 'agg', tab: 'elementi', id: 'el', dati: { nome: 'x' } })].join(' / '), 'Ruolo Lettore: puoi solo commentare / Ruolo Lettore: puoi solo commentare / ok / Ruolo Lettore: puoi solo commentare', 'Lettore');
    uguali([await app('q-e2', { t: 'agg', tab: 'commenti', id: 'k-e', dati: { testo: 'Riscritto' } }), await app('q-e2', { t: 'crea', tab: 'commenti', dati: { id: 'k-e', testo: 'Riscritto creandolo di nuovo' } }), await app('q-e2', { t: 'agg', tab: 'commenti', id: 'k-e', dati: { eliminato: 'ora' } }), await app('q-e2', { t: 'agg', tab: 'commenti', id: 'k-e', dati: { risolto: true, testo: 'Riscritto', autore: 'q-e2' } })].join(' / '), 'Puoi modificare solo i tuoi commenti / Puoi modificare solo i tuoi commenti / Puoi eliminare solo i tuoi commenti / ok', 'un altro Editor');
    uguali(await leggiZ(), 'k-e|q-e1|Di e1|true|false k-l|q-l1|Di l1, corretto|false|false', 'passa solo "risolto"'); uguali([await app('q-a2', { t: 'agg', tab: 'commenti', id: 'k-l', dati: { eliminato: 'ora', testo: 'Riscritto' } }), await app('q-l1', { t: 'agg', tab: 'commenti', id: 'k-l', dati: { eliminato: null } })].join(), 'ok,ok', 'l\'Admin elimina, l\'autore ripristina'); uguali(await leggiZ(), 'k-e|q-e1|Di e1|true|false k-l|q-l1|Di l1, corretto|false|false', 'testo intatto dopo l\'eliminazione dell\'Admin');
  });
  await prova('inviti: stessa coppia entro 24 ore, ruolo diverso, chi è già dentro, limite del giorno, "Invia di nuovo"', async () => {
    const azzera = () => r.evaluate(() => N.D._mutaTab('contatori', () => ({}))); await azzera(); const d = await r.evaluate(() => window.__nuovo()), inv = (chi, email, ruolo) => r.evaluate(async ([c, x, e, ru]) => { const D = N.D; D._sess._semina = c; try { const o = await D.condivisione.invita(x, e, ru); return (o.diretto ? 'diretto' : 'attesa') + (o.inviata ? ', inviata' : ''); } catch (er) { return er.codice + (er.attesa ? ' ' + (er.attesa > 86000) : ''); } finally { D._sess._semina = null; } }, [chi, d, email, ruolo]);
    uguali(await inv('q-a2', 'x@prova.esempio.it', 'lettore'), 'attesa, inviata', 'invito nuovo'); uguali(await inv('q-a2', 'x@prova.esempio.it', 'lettore'), 'attesa true', 'stesso invito entro 24 ore'); uguali(await inv('q-a2', 'x@prova.esempio.it', 'editor'), 'attesa', 'ruolo diverso: vale subito, senza un\'altra email');
    uguali(await inv('q-a2', 'l1@prova.esempio.it', 'lettore'), 'esiste', 'già nel documento'); uguali(await inv('q-a2', 'l1@prova.esempio.it', 'editor'), 'diretto', 'per un Admin un ruolo più alto è un cambio di ruolo'); uguali(await inv('q-e1', 'l2@prova.esempio.it', 'editor'), 'esiste', 'per un Editor no');
    uguali(await inv('q-a2', 'fuori@prova.esempio.it', 'editor'), 'diretto, inviata', 'chi ha già un conto entra subito'); uguali(await inv('q-a2', 'non-valida', 'lettore'), 'email', 'indirizzo non valido');
    /* "Invia di nuovo": non prima di 24 ore; il link di prima non vale più */
    const rin = (chi, opz) => r.evaluate(async ([c, x, o]) => { const D = N.D; D._sess._semina = c; try { const i = Object.values(await D._tab('inviti')).find((y) => y.documento === x && y.email === 'x@prova.esempio.it'), prima = i.token; await D.condivisione.rinvia(x, i.codice, o); const dopo = Object.values(await D._tab('inviti')).find((y) => y.codice === i.codice); try { await D.invito.leggi(prima); return 'il link vecchio vale ancora'; } catch (e) { return e.codice + ', invii ' + dopo.invii; } } catch (er) { return er.codice; } finally { D._sess._semina = null; } }, [chi, d, opz || null]);
    uguali(await rin('q-a2'), 'attesa', 'troppo presto'); uguali(await rin('q-e1', { senzaAttesa: true }), 'permesso', 'un Editor non rinvia gli inviti altrui'); uguali(await rin('q-a2', { senzaAttesa: true }), 'link, invii 2', 'rinviato con un link nuovo');
    uguali(await r.evaluate(async (x) => { const D = N.D; D._sess._semina = 'q-a3'; let ultimo = ''; try { for (let i = 0; i < 21; i++) { try { await D.condivisione.invita(x, 'tanti' + i + '@prova.esempio.it', 'lettore'); ultimo = 'ok ' + (i + 1); } catch (e) { ultimo = e.codice + ' al ' + (i + 1); break; } } } finally { D._sess._semina = null; } return ultimo; }, d), 'limite al 21', 'al massimo 20 inviti al giorno per persona'); await azzera();
  });
  await prova('Condividi per l\'Admin titolare: campo unico, invito con chi lo ha mandato, "Invia di nuovo" spento con il motivo, ruoli e titolare', async () => {
    const id = await r.evaluate(async () => { const d = await N.D.documenti.crea(N.Shell.cfg.app, 'Piano condiviso'); await N.D.condivisione.invita(d.id, 'giulia@esempio.it', 'editor'); await N.D.condivisione.invita(d.id, 'marco@esempio.it', 'lettore'); window.__piano = d.id; N.Shell.condividi(await N.D.documenti.apri(d.id)); return d.id; }); await r.waitForSelector('.modale #cmem .prow');
    uguali(await r.locator('#cinv [name=email]').getAttribute('list'), 'crub', 'il campo propone la rubrica'); vero(await r.locator('#crub option').count() >= 0 && (await r.locator('#cinv [name=ruolo] option').allInnerTexts()).join('|') === 'Admin|Editor|Lettore', 'ruoli tra cui scegliere');
    const righe = async () => (await r.locator('#cmem .prow').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()); vero(/^S Simo \(tu\) simo@esempio.it Admin titolare$/.test((await righe())[0]), 'titolare per primo, con il contrassegno: ' + (await righe())[0]);
    uguali(await r.locator('#cmem [data-ruolo]').count(), 2, 'ruolo modificabile per Editor e Lettore'); uguali((await r.locator('#cmem [data-ruolo]').first().locator('option').allInnerTexts()).join('|'), 'Admin|Editor|Lettore', 'si può promuovere ad Admin');
    await r.fill('#cinv [name=email]', 'nuova.persona@esempio.it'); await r.locator('#cinv [name=ruolo]').selectOption('lettore'); await r.locator('#cinv button').click(); await avviso(r, 'Invito inviato a nuova.persona@esempio.it'); await r.waitForSelector('#catt .prow');
    const att = (await r.locator('#catt .prow').innerText()).replace(/\s+/g, ' '); vero(/nuova\.persona@esempio\.it invitato da te - email del \d\d\/\d\d\/\d{4}/.test(att) && /Si può inviare di nuovo dal \d\d\/\d\d\/\d{4} \d\d:\d\d/.test(att) && /Lettore/.test(att), 'invito in attesa: ' + att); uguali(await r.locator('#catt [data-rinvia]').isDisabled(), true, '"Invia di nuovo" spento fino alla data');
    /* passate le 24 ore si riaccende; un'email mai partita lo dice */
    await r.evaluate((x) => N.D._mutaTab('inviti', (t) => { Object.values(t).forEach((i) => { if (i.documento === x && !i.usato) i.inviato = new Date(Date.now() - 25 * 3600000).toISOString(); }); }), id); await r.locator('#cmem [data-ruolo]').last().selectOption('editor'); await avviso(r, 'Ruolo aggiornato'); await attendi(async () => !(await r.locator('#catt [data-rinvia]').isDisabled()), '"Invia di nuovo" acceso');
    await r.locator('#catt [data-rinvia]').click(); await avviso(r, 'Invito inviato a nuova.persona@esempio.it'); await attendi(() => r.locator('#catt [data-rinvia]').isDisabled(), 'di nuovo spento dopo l\'invio');
    await r.evaluate((x) => N.D._mutaTab('inviti', (t) => { Object.values(t).forEach((i) => { if (i.documento === x && !i.usato) i.inviato = null; }); }), id); await r.locator('#cmem [data-ruolo]').last().selectOption('lettore'); await attendi(async () => /email non ancora partita/.test(await r.locator('#catt .prow').innerText()), 'email mai partita'); uguali(await r.locator('#catt [data-rinvia]').isDisabled(), false, 'e si può inviare');
    /* promuovere ad Admin; poi un Admin non titolare non è modificabile da un altro Admin, ma dal titolare sì */
    await r.locator('#cmem [data-ruolo]').first().selectOption('admin'); await avviso(r, 'Ruolo aggiornato'); await attendi(async () => /Giulia Rinaldi giulia@esempio.it/.test((await righe())[1]), 'Giulia ora è Admin'); uguali(await r.locator('#cmem [data-ruolo]').count(), 2, 'il titolare cambia anche il ruolo di un Admin');
    /* lettura con il link e link di lettura */
    await r.locator('.sezione[data-s=lettura] > summary > span').click(); uguali(await r.locator('[name=lettura]').isChecked(), true, 'lettura accesa in partenza'); await r.locator('#clett button').click(); await r.waitForSelector('#clinkl .lrow'); vero(/#\/leggi\/[a-z0-9]{40}$/.test(await r.locator('#clinkl input').inputValue()), 'indirizzo del link di lettura'); uguali(await r.locator('[data-r=lettura]').innerText(), '1 link', 'riassunto');
    await r.locator('[name=lettura]').uncheck(); await r.waitForSelector('.modale [data-si]'); vero(/cadono subito e non tornano validi/.test(await r.locator('.modale', { has: r.locator('[data-si]') }).innerText()), 'la conferma dice che cosa comporta'); await r.locator('.modale [data-si]').click(); await avviso(r, 'Lettura con il link spenta');
    await attendi(async () => (await r.locator('#clinkl .lrow').count()) === 0 && await r.locator('#clett button').isDisabled(), 'link caduti, creazione spenta'); await r.locator('[name=lettura]').check(); await avviso(r, 'Lettura con il link accesa'); uguali(await r.locator('#clinkl .lrow').count(), 0, 'i link caduti non tornano');
    /* attività di gestione */
    await r.locator('.sezione[data-s=registro] > summary > span').click(); await r.waitForFunction(() => { const e = document.querySelector('#creg'); return e && e.children.length && !/Un momento/.test(e.textContent); }); const reg = (await r.locator('#creg').innerText()).replace(/\s+/g, ' '); vero(/Simo Lettura con il link accesa/.test(reg) && /Simo Giulia Rinaldi ora è Admin/.test(reg) && /Invito a nuova\.persona@esempio\.it come Lettore/.test(reg), 'registro: ' + reg.slice(0, 200));
    /* cedere il documento: la conferma dice che cosa comporta; dopo, chi cede resta Admin */
    await r.locator('.sezione[data-s=cedi] > summary > span').click(); uguali((await r.locator('#ccedi option').allInnerTexts()).join('|'), 'Giulia Rinaldi - Admin', 'si cede a un Admin o a un Editor'); await r.locator('#ccedi button').click(); const t = await r.locator('.modale', { has: r.locator('[data-si]') }).innerText();
    vero(/Cedere il documento a Giulia Rinaldi\?/.test(t) && /diventa titolare/.test(t) && /Tu resti Admin/.test(t) && /dovrà cedertelo/.test(t), 'conferma: ' + t.replace(/\s+/g, ' ')); await r.locator('.modale [data-si]').click(); await avviso(r, 'Documento ceduto a Giulia Rinaldi'); await r.waitForSelector('.modale', { state: 'detached' });
    await r.waitForSelector('.dcard[data-doc="' + id + '"]'); const scheda = (await r.locator('.dcard[data-doc="' + id + '"]').innerText()).replace(/\s+/g, ' '); vero(/di Giulia Rinaldi/.test(scheda) && /Admin/.test(scheda), 'in "Tue" resta, con chi è il titolare e l\'etichetta Admin: ' + scheda); uguali(await r.locator('[data-l=mie] .dcard[data-doc="' + id + '"]').count(), 1, 'tra le "Tue"');
    await r.locator('.dcard[data-doc="' + id + '"] [data-m]').click(); const voci = (await r.locator('.pop .menu button').allInnerTexts()).map((x) => x.trim()).join('|'); uguali(voci, 'Apri|Rinomina|Condividi|Sposta nel cestino|Esci dal documento', 'menu di un Admin non titolare'); await r.keyboard.press('Escape');
  });
  await prova('Condividi per Editor e Lettore: ognuno vede solo ciò che può fare', async () => {
    const id = await r.evaluate(() => window.__piano), p = await apri(cr); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Lettore/ }).first().click(); await p.waitForSelector('.home');
    /* Marco, Lettore: le persone, senza email altrui e senza comandi */
    await p.evaluate((x) => N.D.documenti.apri(x).then((d) => N.Shell.condividi(d)), id); await p.waitForSelector('.modale #cmem .prow'); vero(/^Persone di/.test(await p.locator('.modale h2').innerText()), 'titolo'); uguali(await p.locator('.modale #cinv, .modale [data-ruolo], .modale [data-rim], .modale .sezione, .modale #catt .prow').count(), 0, 'nessun comando per il Lettore');
    const testo = await p.locator('.modale').innerText(); vero(/Invitano gli Admin e gli Editor/.test(testo) && !/giulia@esempio\.it|simo@esempio\.it/.test(testo) && /marco@esempio\.it/.test(testo), 'solo la propria email'); await chiudi(p);
    /* promosso a Editor dal titolare: invita come Editor o Lettore, vede e ritira solo i propri inviti */
    await esito(r, 'p-giulia', async (D, [x]) => D.condivisione.cambiaRuolo(x, 'p-marco', 'editor'), id); await p.evaluate((x) => N.D.documenti.apri(x).then((d) => N.Shell.condividi(d)), id); await p.waitForSelector('.modale #cinv');
    uguali((await p.locator('#cinv [name=ruolo] option').allInnerTexts()).join('|'), 'Editor|Lettore', 'ruoli che un Editor può dare'); uguali(await p.locator('.modale [data-ruolo], .modale .sezione, .modale #catt .prow').count(), 0, 'niente ruoli, link, lettura, registro, né inviti altrui');
    await p.fill('#cinv [name=email]', 'da.marco@esempio.it'); await p.locator('#cinv button').click(); await p.waitForSelector('#catt .prow'); uguali(await p.locator('#catt .prow').count(), 1, 'vede il proprio invito'); vero(/invitato da te/.test(await p.locator('#catt .prow').innerText()), 'mandato da lui');
    await p.locator('#catt [data-rim]').click(); await avviso(p, 'Invito ritirato: da.marco@esempio.it'); await attendi(async () => (await p.locator('#catt .prow').count()) === 0, 'invito ritirato'); await p.close();
  });
  await prova('link dell\'email d\'invito: si legge subito senza conto, in una barra ridotta; "Accedi per modificare" manda il codice all\'indirizzo invitato, poi nome, password e documento', async () => {
    const { id, token } = await r.evaluate(async () => { const d = await N.D.documenti.crea(N.Shell.cfg.app, 'Documento con invito'); if (N.Shell.cfg.creaContenuto) await N.Shell.cfg.creaContenuto(d, { titolo: d.titolo }); const o = await N.D.condivisione.invita(d.id, 'nora.invitata@esempio.it', 'editor'); window.__invito = d.id; return { id: d.id, token: o.invitoProva.token }; });
    const p = await paginaOspite(); await p.goto(A.URL + '#/invito/' + token); await p.waitForSelector('header.top.osp'); await p.waitForFunction(() => window.N.Shell.ospite && window.N.Shell.doc, null, { timeout: 20000 });
    uguali(await p.evaluate(() => [!!N.Shell.utente, N.Shell.doc.ruolo, N.Shell.permessi().ospite, N.Shell.permessi().modifica, N.Shell.permessi().commenta, N.Shell.permessi().esporta].join()), 'false,ospite,true,false,false,false', 'modalità ospite'); vero(/Sola lettura/.test(await p.locator('#top .chip.ruolo').innerText()), 'scritta "Sola lettura"');
    uguali(await p.locator('#top #stato, #top #ing, #top .me, #top [data-c=condividi], #top #selapp').count(), 0, 'barra ridotta'); vero(await p.getByRole('button', { name: 'Accedi per modificare' }).isVisible(), '"Accedi per modificare"');
    uguali(await p.evaluate(() => [sessionStorage.getItem('np:sessione'), localStorage.getItem('np:sessione-prova')].join()), ',', 'il codice di lettura non diventa una sessione'); uguali(await p.evaluate(() => N.D.documenti.elenca(N.Shell.cfg.app).then(() => 'ok', (e) => e.codice)), 'accesso', 'solo il suo documento'); uguali(await p.evaluate(() => Object.values(N.Shell.persone).filter((x) => x.email).length + ' email, ' + Object.keys(N.Shell.persone).length + ' persone'), '0 email, 1 persone', 'nomi dei collaboratori, mai le email');
    uguali(await p.evaluate(() => location.hash), '#/ospite', 'il token dell\'invito non resta nell\'indirizzo'); await p.reload(); await p.waitForSelector('header.top.osp'); await p.waitForFunction(() => window.N.Shell.ospite && window.N.Shell.doc, null, { timeout: 20000 }); uguali(await p.evaluate(() => location.hash), '#/ospite', 'la pagina resta ricaricabile, senza il token nell\'indirizzo');
    /* il titolare vede che qualcuno sta leggendo, senza nome */
    await r.evaluate((x) => { location.hash = '#/d/' + x; }, id); await r.waitForFunction(() => window.N.Shell.vista, null, { timeout: 20000 }); await attendi(async () => (await r.locator('#pres .chip.osp').count()) === 1, 'ospite contato nella barra del titolare', 12000); uguali((await r.locator('#pres .chip.osp').innerText()).trim(), '1', 'un ospite'); uguali(await r.locator('#pres .pav').count(), 0, 'senza nome né avatar');
    /* accedere: codice all'indirizzo invitato, che qui si vede mascherato */
    await p.getByRole('button', { name: 'Accedi per modificare' }).click(); await p.waitForSelector('.modale [data-ok]'); const t = await p.locator('.modale').innerText(); vero(/n\*\*\*@esempio\.it/.test(t) && !/nora\.invitata/.test(t) && /come Editor/.test(t), 'indirizzo mascherato: ' + t.replace(/\s+/g, ' ').slice(0, 160));
    await p.locator('.modale [data-ok]').click(); await p.getByRole('button', { name: 'Inserisci il codice' }).click(); await p.waitForSelector('.modale input'); await p.fill('.modale input', 'Nora Invitata'); await p.getByRole('button', { name: 'Salva' }).click();
    await p.waitForSelector('.acard .apasso'); await p.getByRole('button', { name: 'Più tardi' }).click(); await p.waitForFunction(() => window.N.Shell.vista && !window.N.Shell.ospite, null, { timeout: 20000 });
    uguali(await p.evaluate(() => [location.hash, N.Shell.utente.email, N.Shell.doc.ruolo, N.Shell.permessi().modifica].join()), '#/d/' + id + ',nora.invitata@esempio.it,editor,true', 'dentro il documento con il ruolo dell\'invito'); uguali(await p.locator('#top .me').count(), 1, 'barra completa'); uguali(await p.evaluate(() => sessionStorage.getItem('np:ospite')), null, 'lasciata la lettura, la scheda dimentica il link'); await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.home'); await esci(p); await p.close();
    await r.evaluate(() => { location.hash = '#/'; }); await r.waitForSelector('.home');
  });
  await prova('link di lettura: sola lettura senza conto; lettura spenta, link revocato o non valido: una schermata chiara', async () => {
    const { id, codice } = await r.evaluate(async () => { const o = await N.D.condivisione.linkLettura(window.__invito, 0); return { id: window.__invito, codice: o.codice }; });
    const p = await paginaOspite(); await p.goto(A.URL + '#/leggi/' + codice); await p.waitForSelector('header.top.osp'); await p.waitForFunction(() => window.N.Shell.ospite && window.N.Shell.doc, null, { timeout: 20000 }); uguali(await p.evaluate(() => N.Shell.doc.ruolo + ',' + location.hash), 'ospite,#/ospite', 'ospite dal link di lettura, con il codice fuori dall\'indirizzo'); await p.reload(); await p.waitForFunction(() => window.N && window.N.Shell && window.N.Shell.ospite && window.N.Shell.doc, null, { timeout: 20000 }); uguali(await p.evaluate(() => location.hash), '#/ospite', 'ricaricata, legge ancora');
    uguali(await p.getByRole('button', { name: 'Accedi per modificare' }).count(), 0, 'un link di lettura non porta a un conto'); vero(await p.locator('#top a.btn', { hasText: 'Accedi' }).isVisible(), 'resta "Accedi"'); uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sulla barra dell\'ospite'); for (const [W, tema] of [[360, 'dark'], [320, 'light']]) { await p.setViewportSize({ width: W, height: 640 }); await p.emulateMedia({ colorScheme: tema }); await p.waitForTimeout(250); uguali((await p.evaluate(controlla, { contrasti: true })).filter((g) => /header|#top|titolo|chip|brand/.test(g)).join('; '), '', 'barra dell\'ospite a ' + W + ' px, tema ' + tema); } await p.setViewportSize({ width: 1360, height: 860 });
    /* l'Admin revoca il link: chi sta leggendo lo sa subito */
    await r.evaluate((c) => N.D.condivisione.revocaLink(c), codice); await p.waitForSelector('.acard .apasso'); vero(/Questo link non vale più/.test(await p.locator('.acard').innerText()) && /Chiedi un link nuovo/.test(await p.locator('.acard').innerText()), 'schermata chiara'); uguali(await p.evaluate(() => !!N.Shell.ospite + ',' + N.D.ospite.codice), 'false,null', 'fuori dalla modalità ospite');
    uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sulla schermata'); await p.getByRole('button', { name: 'Vai all\'accesso' }).click(); await p.waitForSelector('.acard [name=email]'); uguali(await p.evaluate(() => location.hash + ' ' + sessionStorage.getItem('np:ospite')), '#/ null', 'tornando all\'accesso il codice è dimenticato'); await p.evaluate(() => { location.hash = '#/ospite'; }); await attendi(() => p.evaluate(() => location.hash === '#/'), 'senza un link da leggere #/ospite porta all\'accesso');
    await p.goto(A.URL + '#/leggi/non-esiste-questo-codice'); await p.reload(); await p.waitForSelector('.acard .apasso'); vero(/non vale più/.test(await p.locator('.acard').innerText()), 'codice non valido');
    /* invito con la lettura spenta: titolo, chi invita e "Accedi per modificare" */
    const token = await r.evaluate(async () => { const o = await N.D.condivisione.invita(window.__invito, 'altra.invitata@esempio.it', 'lettore'); await N.D.condivisione.lettura(window.__invito, false); return o.invitoProva.token; });
    await p.goto(A.URL + '#/invito/' + token); await p.reload(); await p.waitForSelector('.acard .apasso'); const t = (await p.locator('.acard').innerText()).replace(/\s+/g, ' '); vero(/Simo ti ha invitato a "Documento con invito"/.test(t) && /come Lettore/.test(t) && /a\*\*\*@esempio\.it/.test(t), 'invito senza lettura: ' + t); vero(await p.getByRole('button', { name: 'Accedi per modificare' }).isVisible(), 'si può accedere');
    /* invito ritirato: il link non vale più */
    await r.evaluate(async () => { const i = (await N.D.condivisione.membri(window.__invito)).find((x) => x.inAttesa && x.email === 'altra.invitata@esempio.it'); await N.D.condivisione.rimuovi(window.__invito, '', i.invito); }); await p.reload(); await p.waitForSelector('.acard'); await attendi(async () => (await p.locator('.acard [name=email]').count()) === 1, 'un invito ritirato porta all\'accesso normale'); await p.close();
  });
  await prova('link con ruolo aperto senza sessione: il codice esce subito dall\'indirizzo e dopo l\'accesso si passa al documento senza ricaricare; al Lettore la barra dice "Persone"', async () => {
    const { id, l } = await r.evaluate(async () => { const d = await N.D.documenti.crea(N.Shell.cfg.app, 'Documento da link'); if (N.Shell.cfg.creaContenuto) await N.Shell.cfg.creaContenuto(d, { titolo: d.titolo }); return { id: d.id, l: (await N.D.condivisione.creaLink(d.id, 'lettore', 0)).codice }; });
    const p = await A.pagina(cr, errori); await p.goto(A.URL + '#/link/' + l); await p.waitForSelector('.acard [name=email]'); uguali(await p.evaluate(() => location.hash), '#/', 'codice tolto dall\'indirizzo appena letto'); vero(!(await p.evaluate(() => document.documentElement.outerHTML)).includes(l), 'codice non scritto nella pagina');
    await p.evaluate(() => { window.__stessaPagina = true; }); await p.getByRole('button', { name: /Entra come Editor/ }).first().click(); await avviso(p, 'Sei stato aggiunto al documento'); await p.waitForFunction((x) => window.N.Shell.vista && window.N.Shell.doc && window.N.Shell.doc.id === x, id, { timeout: 20000 });
    uguali(await p.evaluate(() => [window.__stessaPagina === true, location.hash === '#/d/' + N.Shell.doc.id, !!document.querySelector('#passo'), !!document.querySelector('#top'), N.Shell.doc.ruolo, sessionStorage.getItem('np:invito')].join()), 'true,true,false,true,lettore,', 'nel documento senza ricaricare, e il codice non aspetta più nella scheda');
    await p.goBack(); await p.waitForSelector('.home'); uguali(await p.evaluate(() => location.hash), '#/', 'nella cronologia non c\'è il link');
    /* chi non può invitare trova "Persone", chi può "Condividi" */
    await p.evaluate((x) => { location.hash = '#/d/' + x; }, id); await p.waitForFunction(() => window.N.Shell.vista, null, { timeout: 20000 }); uguali(await p.locator('#top [data-c=condividi]').getAttribute('aria-label') + '|' + (await p.locator('#top [data-c=condividi]').innerText()).trim(), 'Persone|Persone', 'pulsante del Lettore');
    await r.evaluate((x) => { location.hash = '#/d/' + x; }, id); await r.waitForFunction(() => window.N.Shell.vista, null, { timeout: 20000 }); uguali(await r.locator('#top [data-c=condividi]').getAttribute('aria-label'), 'Condividi', 'pulsante dell\'Admin'); await r.evaluate(() => { location.hash = '#/'; }); await r.waitForSelector('.home');
    /* link dell'email di accesso: il token esce dall'indirizzo anche quando non vale */
    await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.home'); await esci(p); await p.evaluate(() => { location.hash = '#/accesso/' + 'x'.repeat(40); }); await attendi(() => p.evaluate(() => location.hash === '#/'), 'token tolto dall\'indirizzo'); await p.waitForSelector('.acard .aerr'); await p.close();
  });
  await prova('rotte e valori ostili: #/p/constructor porta alla pagina iniziale, un ruolo sconosciuto non diventa marcatura, le celle di testo del CSV non diventano formule', async () => {
    for (const h of ['p/constructor', 'p/__proto__', 'p/toString']) { await r.evaluate((x) => { location.hash = '#/' + x; }, h); await r.waitForTimeout(250); uguali(await r.locator('.home').count() + ':' + await r.locator('#top').count(), '1:1', '#/' + h); }
    await r.evaluate(() => { location.hash = '#/'; }); await r.waitForSelector('.home');
    uguali(await r.evaluate(() => [N.UI.ruolo('admin'), N.UI.ruolo('<b>x</b>'), N.UI.ruolo('constructor'), N.UI.ruolo(null)].join('|')), 'Admin|&lt;b&gt;x&lt;/b&gt;|constructor|', 'ruoli');
    uguali(await r.evaluate(() => JSON.stringify(['=1+1', '+39', '-5', '@a', '\tx', '\rx', 'ciao', ' già', '', null, 7].map(N.U.csvSicuro))), JSON.stringify([' =1+1', ' +39', ' -5', ' @a', ' \tx', ' \rx', 'ciao', ' già', '', '', '7']), 'testi resi sicuri'); uguali(await r.evaluate(() => ['=1+1', '-5', '\tx', 'ciao', ' già'].map((x) => N.U.csvPulito(N.U.csvSicuro(x)) === x).join()), 'true,true,true,true,true', 'in lettura tornano com\'erano');
  });
  await prova('dentro la cornice di un altro sito l\'app non parte e lo dice', async () => {
    const c = await nuovo(); await c.route('http://localhost:8125/**', (q) => q.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>altro sito</title><iframe src="' + A.URL + '" width="900" height="600"></iframe>' }));
    const p = await A.pagina(c, errori); await p.goto('http://localhost:8125/cornice'); const f = p.frameLocator('iframe'); await f.locator('#app .boot a.btn').waitFor(); const t = (await f.locator('#app').innerText()).replace(/\s+/g, ' ');
    vero(t.includes(APP.nome + ' non si apre dentro un\'altra pagina.') && t.includes('Apri ' + APP.nome), 'messaggio: ' + t); await p.waitForTimeout(600); uguali(await f.locator('.acard, .guscio, #avvio').count(), 0, 'nessuna schermata dell\'app'); uguali(await p.frames()[1].evaluate(() => String(N.Shell.cfg) + ' ' + N.Avvio.cornice), 'null true', 'guscio non avviato');
    uguali(await f.locator('#app .boot a.btn').getAttribute('target') + ' ' + await f.locator('#app .boot a.btn').getAttribute('href'), '_blank ' + A.URL, 'il link apre l\'app in una scheda sua'); await c.close();
    /* da sola, la stessa pagina parte */
    uguali(await r.evaluate(() => N.Avvio.cornice), false, 'fuori da una cornice');
  });
  await prova('link con ruolo: rotta propria (#/link/...), e i link di prima (#/invito/...) funzionano ancora', async () => {
    const l = await r.evaluate(async () => { await N.D.condivisione.lettura(window.__invito, true); return (await N.D.condivisione.creaLink(window.__invito, 'lettore', 7)).codice; }); const p = await apri(cr); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Editor/ }).first().click(); await p.waitForSelector('.home');
    await p.evaluate((c) => { location.hash = '#/invito/' + c; }, l); await avviso(p, 'Sei stato aggiunto al documento'); await p.waitForFunction(() => window.N.Shell.vista && window.N.Shell.doc.ruolo === 'lettore', null, { timeout: 20000 });
    const l2 = await r.evaluate(async () => (await N.D.condivisione.creaLink(window.__piano, 'editor', 0)).codice), prima = await p.evaluate(() => N.Shell.doc.id); await p.evaluate((c) => { location.hash = '#/link/' + c; }, l2); await p.waitForFunction((x) => window.N.Shell.vista && window.N.Shell.doc && window.N.Shell.doc.id !== x, prima, { timeout: 20000 }); await p.close();
  });
  await prova('Gestione piattaforma: solo per il master; ricerca, dati di gestione, persone e ruoli, registro, "Aggiungimi al documento"', async () => {
    await r.evaluate(() => { location.hash = '#/gestione'; }); await attendi(() => r.evaluate(() => location.hash === '#/'), 'chi non è master torna alla pagina iniziale'); await r.locator('.me').click(); uguali(await r.locator('.pop .menu button', { hasText: 'Gestione piattaforma' }).count(), 0, 'voce nascosta a chi non è master'); await r.keyboard.press('Escape');
    const p = await apri(cr); await p.waitForSelector('.acard'); await p.evaluate(() => N.D._master(['marco@esempio.it'])); await p.getByRole('button', { name: /Entra come Lettore/ }).first().click(); await p.waitForSelector('.home'); uguali(await p.evaluate(() => N.Shell.utente.master), true, 'profilo del master');
    await p.locator('.me').click(); await p.locator('.pop .menu button', { hasText: 'Gestione piattaforma' }).click(); await p.waitForSelector('.gest #glist .grow'); uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sulla pagina');
    await p.fill('#gcerca [name=q]', 'Documento con invito'); await p.locator('#gcerca button').click(); await attendi(async () => (await p.locator('#glist .grow').count()) === 1, 'ricerca per titolo'); const riga = (await p.locator('#glist .grow').innerText()).replace(/\s+/g, ' ');
    vero(new RegExp('Documento con invito ' + APP.id + ' - titolare Simo \\(simo@esempio\\.it\\) - \\d+ persone - modificato ').test(riga), 'dati di gestione: ' + riga); uguali(await p.evaluate(() => N.D.documenti.apri(window.__gid = null) .then(() => 'ok', (e) => e.codice)), 'assente', 'senza id nulla');
    const id = await r.evaluate(() => window.__invito); uguali(await p.evaluate((x) => N.D.documenti.apri(x).then(() => 'aperto', (e) => e.codice), id), 'permesso', 'il contenuto non si apre senza essersi aggiunti');
    /* persone e ruoli: come il titolare, con le email */
    await p.locator('#glist [data-g]').click(); await p.locator('.pop .menu button', { hasText: 'Persone e ruoli' }).click(); await p.waitForSelector('.modale #cmem .prow'); vero(/simo@esempio\.it/.test(await p.locator('#cmem').innerText()), 'vede le email'); vero(await p.locator('#cmem [data-ruolo]').count() >= 1 && await p.locator('.modale .sezione[data-s=cedi]').count() === 1, 'cambia i ruoli e può cedere');
    await p.locator('#cmem [data-ruolo]').first().selectOption('admin'); await avviso(p, 'Ruolo aggiornato');
    /* i link del documento: finché non è tra i collaboratori ne vede tipo, ruolo, scadenza e creazione, non il codice; li revoca, non li copia */
    await r.evaluate(async (x) => { for (const l of await N.D.condivisione.links(x)) await N.D.condivisione.revocaLink(l.codice); await N.D.condivisione.linkLettura(x, 7); await N.D.condivisione.creaLink(x, 'editor', 0); await N.D.condivisione.creaLink(x, 'lettore', 30); }, id);
    const visti = await p.evaluate((x) => N.D.condivisione.links(x), id); uguali(visti.map((l) => [l.tipo, l.ruolo, l.codice, typeof l.id, !!l.creato, (l.da || {}).nome].join('/')).sort().join(' '), 'lettura/ospite//string/true/Simo link/editor//string/true/Simo link/lettore//string/true/Simo', 'dallo strato dati: link senza codice');
    await chiudi(p); await p.locator('#glist [data-g]').click(); await p.locator('.pop .menu button', { hasText: 'Persone e ruoli' }).click(); await p.waitForSelector('.modale #cmem .prow'); await p.locator('.modale .sezione[data-s=lettura] > summary').click(); await p.locator('.modale .sezione[data-s=link] > summary').click(); await p.waitForSelector('#clinks .lrow.cieco');
    uguali([await p.locator('#clinkl .lrow.cieco').count(), await p.locator('#clinks .lrow.cieco').count(), await p.locator('.modale .lrow input, .modale .lrow [data-copia], .modale .lrow [data-rev]').count(), await p.locator('.modale .lrow [data-rev-id]').count()].join(), '1,2,0,3', 'righe dei link: nessun indirizzo, nessun "Copia link", solo "Revoca"');
    vero(/Per vedere i link aggiungiti al documento/.test(await p.locator('#clinkl .lnota').innerText()) && /Per vedere i link aggiungiti al documento/.test(await p.locator('#clinks .lnota').innerText()), 'riga che spiega perché'); const rl = (await p.locator('#clinks').innerText()).replace(/\s+/g, ' '), tuttaFinestra = await p.locator('.modale').innerHTML();
    vero(/Link con ruolo creato il \d\d\/\d\d\/\d{4} da Simo Editor senza scadenza/.test(rl) && /Lettore fino al \d\d\/\d\d\/\d{4}/.test(rl), 'tipo, ruolo, scadenza e creazione: ' + rl); vero(!/#\/(leggi|link)\//.test(tuttaFinestra), 'un indirizzo di link nella finestra'); uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sulla finestra');
    await p.locator('#clinks .lrow', { hasText: 'Lettore' }).locator('[data-rev-id]').click(); await avviso(p, 'Link revocato'); await attendi(async () => (await p.locator('#clinks .lrow').count()) === 1, 'link revocato dal master senza conoscerne il codice'); uguali(await r.evaluate((x) => N.D.condivisione.links(x).then((l) => l.map((y) => y.tipo + (y.ruolo ? ' ' + y.ruolo : '') + ' ' + (typeof y.codice === 'string' && y.codice.length >= 20)).sort().join()), id), 'lettura ospite true,link editor true', 'il titolare vede i suoi link, con il codice'); await chiudi(p);
    /* aggiungersi: l'avviso dice che resta a registro; poi il contenuto si apre */
    await p.locator('#glist [data-g]').click(); await p.locator('.pop .menu button', { hasText: 'Aggiungimi al documento' }).click(); await p.waitForSelector('.modale [data-si]'); vero(/resta nel registro del documento/.test(await p.locator('.modale').innerText()), 'avviso'); await p.locator('.modale [name=ruolo]').selectOption('lettore'); await p.locator('.modale [data-si]').click(); await avviso(p, 'Sei tra i collaboratori');
    uguali(await p.evaluate((x) => N.D.documenti.apri(x).then((d) => d.ruolo, (e) => e.codice), id), 'lettore', 'ora il contenuto si apre, con quel ruolo');
    await p.locator('#glist [data-g]').click(); await p.locator('.pop .menu button', { hasText: 'Registro' }).click(); await p.waitForFunction(() => { const e = document.querySelector('#greg'); return e && e.children.length && !/Un momento/.test(e.textContent); }); const reg = (await p.locator('#greg').innerText()).replace(/\s+/g, ' '); vero(/Marco Ferri master Aggiunta al documento come Lettore/.test(reg) && /Marco Ferri master .* ora è Admin/.test(reg), 'azioni del master a registro: ' + reg.slice(0, 220)); await chiudi(p);
    /* una volta nel documento i link li vede per intero, e li copia */
    uguali(await p.evaluate((x) => N.D.condivisione.links(x).then((l) => l.every((y) => typeof y.codice === 'string' && y.codice.length >= 20)), id), true, 'dopo essersi aggiunto vede i codici'); await p.locator('#glist [data-g]').click(); await p.locator('.pop .menu button', { hasText: 'Persone e ruoli' }).click(); await p.waitForSelector('.modale #cmem .prow'); await p.locator('.modale .sezione[data-s=link] > summary').click(); await p.waitForSelector('#clinks .lrow input');
    uguali([await p.locator('.modale .lrow.cieco, .modale .lnota').count(), await p.locator('#clinks .lrow [data-copia]').count()].join(), '0,1', '"Copia link" tornato, nota tolta'); await chiudi(p);
    /* gli Admin del documento le vedono nelle loro attività di gestione */
    uguali(await r.evaluate((x) => N.D.condivisione.registro(x).then((l) => l.filter((y) => y.master).map((y) => y.azione).sort().join()), id), 'entra,revoca,ruolo', 'visibili agli Admin');
  });
  await prova('Gestione piattaforma, scheda "Registro del master": le azioni fatte in veste di master su tutti i documenti, anche su quelli eliminati per sempre', async () => {
    const p = cr.pages().find((x) => x !== r && !x.isClosed() && /gestione/.test(x.url())), id = await r.evaluate(() => window.__invito);
    /* un documento del titolare finisce nel cestino e il master, che non ne fa parte, lo elimina per sempre: la traccia resta, con il titolo */
    const perso = await r.evaluate(async () => { const d = await N.D.documenti.crea(N.Shell.cfg.app, 'Tolto <i>dal</i> master'); await N.D.condivisione.linkLettura(d.id, 0); await N.D.documenti.elimina(d.id); return d.id; });
    uguali(await p.evaluate((x) => N.D.documenti.distruggi(x).then(() => 'ok', (e) => e.codice), perso), 'ok', 'eliminato per sempre dal master'); uguali(await r.evaluate((x) => N.D.documenti.apri(x).then(() => 'aperto', (e) => e.codice), perso), 'assente', 'il documento non esiste più');
    /* nel registro ci sono anche le azioni del master della prova sui permessi: qui contano quelle di Marco */
    const ogni = await p.evaluate(() => N.D.master.registro(null)), tutto = ogni.filter((x) => x.chi && x.chi.nome === 'Marco Ferri'); vero(ogni.length <= 200 && ogni.every((x, i) => x.master === true && x.documento && typeof x.titolo === 'string' && x.quando && x.chi && x.chi.nome && x.azione && x.dettaglio && (!i || ogni[i - 1].quando >= x.quando)), 'forma e ordine delle righe: ' + JSON.stringify(ogni[0]));
    uguali(tutto.map((x) => x.azione).join(), 'elimina,entra,revoca,ruolo', 'solo le azioni in veste di master, dalla più recente'); uguali(tutto[0].documento + '|' + tutto[0].titolo, perso + '|Tolto <i>dal</i> master', 'documento eliminato: resta il titolo che aveva'); vero(tutto.slice(1).every((x) => x.documento === id && /^Documento con invito/.test(x.titolo)), 'documento e titolo delle altre righe');
    uguali(JSON.stringify(await p.evaluate(() => N.D.master.registro())), JSON.stringify(ogni), 'senza argomento vale come null'); uguali(await p.evaluate((x) => N.D.master.registro(x).then((l) => l.map((y) => y.azione).join()), perso), 'elimina,link', 'il registro del documento eliminato risponde ancora al master');
    uguali(await r.evaluate(() => N.D.master.registro(null).then(() => 'ok', (e) => e.codice)), 'permesso', 'chi non è master non lo legge');
    /* la scheda: accanto a "Documenti" */
    uguali((await p.locator('.gschede [data-seg=scheda] button').allInnerTexts()).join(), 'Documenti,Registro del master', 'schede'); await p.locator('.gschede [data-v=registro]').click(); await p.waitForSelector('#gregm .grow'); uguali(await p.locator('#gregm .grow').count(), ogni.length, 'righe');
    const righe = (await p.locator('#gregm .grow', { hasText: 'Marco Ferri' }).allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()); vero(/^Documento "Tolto <i>dal<\/i> master" eliminato per sempre \(titolare: Simo\) \d\d\/\d\d\/\d{4} \d\d:\d\d - Marco Ferri - documento "Tolto <i>dal<\/i> master"$/.test(righe[0]), 'riga del documento eliminato, con il titolo mostrato come testo: ' + righe[0]);
    vero(/^Aggiunta al documento come Lettore .* - Marco Ferri - documento "Documento con invito/.test(righe[1]), 'riga dell\'aggiunta: ' + righe[1]); uguali(await p.locator('#gregm i').count(), 0, 'titolo interpretato come HTML'); uguali((await p.evaluate(controlla, { contrasti: true })).join('; '), '', 'controlli sulla scheda');
    /* da una riga si apre il registro di quel documento, anche se non esiste più */
    await p.locator('#gregm .grow [data-gr]').first().click(); await p.waitForFunction(() => { const e = document.querySelector('#greg'); return e && e.children.length && !/Un momento/.test(e.textContent); }); vero(/Registro di "Tolto <i>dal<\/i> master"/.test(await p.locator('.modale h2').innerText()) && /Link di lettura creato/.test(await p.locator('#greg').innerText()), 'registro del documento eliminato'); await chiudi(p);
    await p.locator('.gschede [data-v=documenti]').click(); await p.waitForSelector('#glist .grow'); uguali(await p.locator('#gregm').count(), 0, 'ritorno ai documenti');
    /* il server può rispondere con dati rotti: la scheda non inciampa */
    await p.evaluate(() => { window.__reg = N.D.master.registro; N.D.master.registro = async () => [null, 7, { dettaglio: '<b>x</b>', chi: null, documento: 9, titolo: null }]; }); await p.locator('.gschede [data-v=registro]').click(); await p.waitForSelector('#gregm .grow'); uguali([await p.locator('#gregm .grow').count(), await p.locator('#gregm b b').count()].join(), '1,0', 'righe non valide scartate, testo mostrato com\'è'); vero(/Qualcuno - documento senza titolo/.test(await p.locator('#gregm').innerText()), 'campi mancanti');
    await p.evaluate(() => { N.D.master.registro = window.__reg; N.Shell.schedaGestione = null; }); await p.evaluate(() => N.D._master([])); await p.close();
  });
  await prova('nessun errore nelle pagine di chi legge con un link, né del nucleo né dell\'app', async () => { vero(!daOspite.length, daOspite.slice(0, 4).join('\n')); await cr.close(); });

  console.log('Adattatore del server (con un server finto, dentro il browser di prova)');
  /* un server finto, quanto basta al contratto dell'accesso: risponde alle chiamate del nucleo senza rete e ricorda che cosa ha ricevuto.
     Le prove con il server vero stanno in prove/nuvola.js */
  const API = 'http://localhost:8787', ALTROVE = 'http://localhost:8125/altra-app'; /* l'altra app sta su un'altra origine, come in produzione */
  const finto = () => {
    const S = { conti: {}, sessioni: {}, passi: {}, chiamate: [], n: 0, blocco: false, recente: false };
    const err = (codice, messaggio, extra) => ({ errore: Object.assign({ codice, messaggio }, extra || {}) }), ora = () => new Date().toISOString();
    const profilo = (c) => ({ id: c.id, email: c.email, nome: c.nome, avatar: null, preferenze: { tema: 'sistema' }, creato: '2026-12-01T10:00:00.000Z', haPassword: !!c.chiave });
    const conto = (email, nome) => Object.values(S.conti).find((c) => c.email === email) || (S.conti['u' + (++S.n)] = { id: 'u' + S.n, email, nome: nome || '', chiave: null });
    const apriS = (c, app, resta, etichetta) => { const token = 'gettone' + (++S.n) + crypto.randomBytes(20).toString('hex'); S.sessioni[token] = { id: 's' + S.n, utente: c.id, app: app || '', etichetta: etichetta || 'Chrome su Linux', creata: ora(), ultimoUso: ora(), persistente: resta !== false }; return { token, profilo: profilo(c), haPassword: !!c.chiave }; };
    const devo = (x) => { if (!x.io) throw err('accesso', 'Accesso richiesto'); return x.io; };
    const F = {
      'accesso.inviaCodice': () => ({ inviato: true, richiesta: 'richiesta-di-prova', mittente: 'noreply@nautargo.com', durataMin: 10, attesaSec: 60 }),
      'accesso.verificaCodice': (x, email, codice, richiesta, resta) => (codice === '123456' && richiesta === 'richiesta-di-prova' ? apriS(conto(email), x.app, resta) : err('codice', 'Codice errato: restano 4 tentativi')),
      'accesso.entra': (x, email, chiave, resta) => { const c = Object.values(S.conti).find((y) => y.email === email); if (S.blocco) return err('attesa', 'Troppi tentativi: riprova più tardi', { attesa: 897 }); return c && c.chiave && c.chiave === chiave ? apriS(c, x.app, resta) : err('credenziali', 'Email o password non corretti'); },
      'accesso.impostaPassword': (x, chiave, attuale) => { const c = devo(x); if (!/^[0-9a-f]{64}$/.test(chiave)) return err('password', 'Password non valida'); if (c.chiave && !S.recente && attuale !== c.chiave) return err('credenziali', attuale ? 'La password attuale non è corretta' : 'Scrivi la password attuale'); c.chiave = chiave; Object.keys(S.sessioni).forEach((t) => { if (S.sessioni[t].utente === c.id && t !== x.token) delete S.sessioni[t]; }); return { ok: true }; },
      'accesso.utente': (x) => (x.io ? profilo(x.io) : null),
      'accesso.esci': (x) => { delete S.sessioni[x.token]; return null; },
      'accesso.sessioni': (x) => { const c = devo(x); return Object.keys(S.sessioni).filter((t) => S.sessioni[t].utente === c.id).map((t) => Object.assign({}, S.sessioni[t], { utente: undefined, questa: t === x.token })).sort((a, b) => (b.questa ? 1 : 0) - (a.questa ? 1 : 0)); },
      'accesso.chiudiSessione': (x, id) => { const c = devo(x); Object.keys(S.sessioni).forEach((t) => { if (S.sessioni[t].id === id && S.sessioni[t].utente === c.id) delete S.sessioni[t]; }); return { ok: true }; },
      'accesso.esciAltri': (x) => { const c = devo(x); let chiuse = 0; Object.keys(S.sessioni).forEach((t) => { if (S.sessioni[t].utente === c.id && t !== x.token) { delete S.sessioni[t]; chiuse++; } }); return { chiuse }; },
      'accesso.lasciapassare': (x, app) => { const c = devo(x); if (!['iris', 'zeno'].includes(app)) return err('app', 'App sconosciuta'); return { gettone: S.passo(c.email, app, x.ses.persistente) }; },
      'accesso.usaLasciapassare': (x, g) => { const p = S.passi[g]; delete S.passi[g]; return p && p.app === x.app ? apriS(S.conti[p.utente], x.app, p.persistente) : err('accesso', 'Accesso richiesto'); },
      'profilo.leggi': (x) => { const c = devo(x); return { [c.id]: { id: c.id, nome: c.nome || c.email, email: c.email, avatar: null } }; },
      'profilo.salva': (x, dati) => { const c = devo(x); if (dati && dati.nome != null) c.nome = String(dati.nome); return profilo(c); },
      'documenti.elenca': (x) => { devo(x); return []; }
    };
    S.conto = conto; S.apri = apriS; S.di = (c) => Object.keys(S.sessioni).filter((t) => S.sessioni[t].utente === c.id);
    S.passo = (email, app, persistente) => { const g = crypto.randomBytes(24).toString('hex'); S.passi[g] = { utente: conto(email).id, app, persistente: persistente !== false }; return g; };
    S.ultima = (nome) => S.chiamate.filter((c) => c.f === nome).pop();
    S.rotta = async (r) => {
      const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (q.method() !== 'POST') return r.fulfill({ status: 200, headers: cors, contentType: 'text/plain', body: 'ok' });
      const c = JSON.parse(q.postData() || '{}'), aut = (await q.allHeaders()).authorization || '', token = aut.indexOf('Bearer ') === 0 ? aut.slice(7) : null, ses = token ? S.sessioni[token] : null;
      S.chiamate.push({ f: c.f, a: c.a, app: c.app, aut: !!aut, token }); let out;
      try { out = F[c.f] ? F[c.f]({ app: c.app, token, ses, io: ses ? S.conti[ses.utente] : null }, ...(c.a || [])) : err('server', 'Funzione non prevista dal server finto: ' + c.f); } catch (e) { out = e && e.errore ? e : err('server', String(e && e.message)); }
      return r.fulfill({ status: out && out.errore ? (out.errore.codice === 'accesso' ? 401 : 400) : 200, headers: cors, contentType: 'application/json', body: JSON.stringify(out && out.errore ? out : { r: out === undefined ? null : out }) });
    };
    return S;
  };
  const S = finto(), muti = [], BRUNO = 'bruno@esempio.it', CARLA = 'carla@esempio.it', CHIAVE = (e, p) => crypto.pbkdf2Sync(p, 'nucleo-nautargo:' + e, 600000, 32, 'sha256').toString('hex');
  const conServer = async () => { const c = await nuovo(); await c.addInitScript(([api, k, u]) => { try { localStorage.setItem('np:api', api); localStorage.setItem('np:app:' + k, u); } catch (e) { /* */ } }, [API, ALTRA, ALTROVE]); await c.route(API + '/**', S.rotta); await c.route('**/altra-app/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>altra app</title>' })); return c; };
  const gettone = (p) => p.evaluate(() => [localStorage.getItem('np:token') ? 'dispositivo' : '', sessionStorage.getItem('np:token') ? 'scheda' : ''].join(''));
  const cn = await conServer(); let w = await apri(cn, { errori: muti });
  await prova('con il server: codice, nome e passo "Imposta una password"; al server arrivano un booleano per "Resta collegato" e la sola chiave derivata', async () => {
    await w.waitForSelector('.acard'); uguali(await w.evaluate(() => N.D.modo), 'nuvola', 'modo'); uguali(await w.locator('.prova').count(), 0, 'nessun pulsante di prova'); vero(/accesso sicuro con codice via email o con password/.test(await w.locator('.piede').innerText()), 'piede');
    await w.fill('[name=email]', BRUNO); await w.getByRole('button', { name: 'Ricevi il codice' }).click(); await w.fill('[name=c]', '123456'); await w.waitForSelector('.modale input'); await w.fill('.modale input', 'Bruno'); await w.getByRole('button', { name: 'Salva' }).click(); await w.waitForSelector('.acard .apasso');
    const c = S.ultima('accesso.verificaCodice'); uguali(JSON.stringify(c.a) + ' aut ' + c.aut + ' app ' + c.app, JSON.stringify([BRUNO, '123456', 'richiesta-di-prova', true]) + ' aut false app ' + APP.id, 'chiamata di verifica'); uguali(await gettone(w), 'dispositivo', 'sessione sul dispositivo');
    uguali(await w.evaluate(() => N.Shell.nome(N.Shell.utente.id)), 'Bruno', 'il nome vale subito tra le persone');
    await w.fill('.acard [name=nuova]', PW); await w.fill('.acard [name=conferma]', PW); await w.locator('.acard [data-ok]').click(); await avviso(w, 'Password impostata'); await w.waitForSelector('.home');
    uguali(JSON.stringify(S.ultima('accesso.impostaPassword').a), JSON.stringify([CHIAVE(BRUNO, PW), null]), 'al server la chiave, senza quella attuale'); vero(!JSON.stringify(S.chiamate).includes(PW), 'la password non lascia il browser');
    await w.reload(); await w.waitForSelector('.home'); uguali(await w.locator('.me.punto').count(), 0, 'dopo il ricaricamento il server dice che la password c\'è');
  });
  await prova('con il server: password, errori e blocco; "Resta collegato" spento tiene la sessione nella scheda e la passa alle altre; sessione chiusa dal server', async () => {
    await w.locator('.me').click(); await w.locator('.pop .menu button', { hasText: /^Esci$/ }).click(); await w.waitForSelector('.acard'); uguali(await gettone(w), '', 'gettone tolto'); uguali(S.di(S.conto(BRUNO)).length, 0, 'sessione chiusa sul server');
    await conPassword(w, BRUNO, 'non è questa'); await risposta(w); uguali(await w.locator('.aerr').innerText(), 'Email o password non corretti', 'errore unico'); uguali(S.ultima('accesso.entra').aut, false, 'accesso senza una sessione vecchia');
    S.blocco = true; await conPassword(w, BRUNO, PW); await risposta(w); uguali(await w.locator('.aerr').innerText(), 'Troppi tentativi: la password resta bloccata per 15 minuti. Intanto puoi entrare con un codice via email.', 'blocco con il tempo che resta'); S.blocco = false;
    await w.getByLabel('Resta collegato').uncheck(); await conPassword(w, BRUNO, PW); await w.waitForSelector('.home'); uguali(JSON.stringify(S.ultima('accesso.entra').a), JSON.stringify([BRUNO, CHIAVE(BRUNO, PW), false]), 'chiamata di accesso'); uguali(await gettone(w), 'scheda', 'sessione breve: solo nella scheda');
    const p2 = await apri(cn, { errori: muti }); await p2.waitForSelector('.home'); uguali(await gettone(p2), 'scheda', 'la scheda nuova la riceve'); uguali(await p2.evaluate(() => sessionStorage.getItem('np:token')), await w.evaluate(() => sessionStorage.getItem('np:token')), 'è la stessa sessione'); uguali(S.di(S.conto(BRUNO)).length, 1, 'una sola sessione sul server'); await p2.close();
    /* il server chiude la sessione (scaduta, o chiusa da un altro dispositivo): alla prima chiamata l'app torna all'accesso e lo dice */
    S.di(S.conto(BRUNO)).forEach((t) => { delete S.sessioni[t]; }); await w.evaluate(() => N.D.documenti.elenca(N.Shell.cfg.app).catch(() => { /* */ })); await avviso(w, 'Sessione scaduta: entra di nuovo'); await w.waitForSelector('.acard'); uguali(await gettone(w), '', 'gettone tolto');
  });
  await prova('con il server: dispositivi collegati dall\'elenco del server (anche senza app o sconosciuti), "Scollega" ed "Esci dagli altri"; password dal Profilo', async () => {
    await w.getByLabel('Resta collegato').check(); await conPassword(w, BRUNO, PW); await w.waitForSelector('.home'); const c = S.conto(BRUNO);
    S.apri(c, '', true, 'Dispositivo sconosciuto'); S.apri(c, ALTRA, false, 'Safari su iPhone'); Object.values(S.sessioni).forEach((x, i) => { x.ultimoUso = new Date(Date.now() - i * 3 * 3600000).toISOString(); });
    await profilo(w, 'dispositivi'); await attendi(async () => (await w.locator('#disp .prow').count()) === 3, 'tre dispositivi'); const righe = (await w.locator('#disp .prow').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    uguali(righe.join(' | '), 'Chrome su Linux ' + APP.id + ' - ultimo uso adesso questo dispositivo | Dispositivo sconosciuto ultimo uso 3 h fa Scollega | Safari su iPhone ' + ALTRA + ' - ultimo uso 6 h fa - fino alla chiusura del browser Scollega', 'elenco');
    const id = Object.values(S.sessioni).find((x) => x.etichetta === 'Safari su iPhone').id; await w.getByRole('button', { name: 'Scollega Safari su iPhone' }).click(); await avviso(w, 'Scollegato: Safari su iPhone'); uguali(JSON.stringify(S.ultima('accesso.chiudiSessione').a), JSON.stringify([id]), 'sessione chiusa per identificativo');
    await attendi(async () => (await w.locator('#disp .prow').count()) === 2, 'uno in meno'); await w.locator('.modale [data-c=altri]').click(); await w.locator('.modale [data-si]').click(); await avviso(w, '1 dispositivo scollegato'); await attendi(async () => (await w.locator('#disp .prow').count()) === 1, 'resta solo questo'); uguali(S.di(c).length, 1, 'sul server resta una sessione');
    /* password: il server chiede quella attuale e dice che cosa non va; dopo il cambio, con quella vecchia non si entra */
    await w.locator('.sezione[data-s=password] > summary > span').click(); await w.fill('.modale [name=attuale]', 'non è questa'); await w.fill('.modale [name=nuova]', PW2); await w.fill('.modale [name=conferma]', PW2); await w.locator('.modale [data-ok]').click(); await w.locator('.modale .aerr').waitFor(); uguali(await w.locator('.modale .aerr').innerText(), 'La password attuale non è corretta', 'messaggio del server');
    await w.fill('.modale [name=attuale]', PW); await w.locator('.modale [data-ok]').click(); await avviso(w, 'Password cambiata'); uguali(JSON.stringify(S.ultima('accesso.impostaPassword').a), JSON.stringify([CHIAVE(BRUNO, PW2), CHIAVE(BRUNO, PW)]), 'chiave nuova e chiave attuale'); await chiudi(w);
  });
  await prova('con il server: il selettore chiede il lasciapassare per l\'app di arrivo e apre il suo indirizzo con il gettone', async () => {
    await w.locator('#selapp a[data-pos=' + ALTRA + ']').click(); await w.waitForURL(/altra-app\/#\/passa\/[0-9a-f]{48}$/); const c = S.ultima('accesso.lasciapassare'); uguali(JSON.stringify(c.a) + ' aut ' + c.aut, JSON.stringify([ALTRA]) + ' aut true', 'chiamata');
    vero(w.url().indexOf(ALTROVE + '/#/passa/' + Object.keys(S.passi)[0]) === 0, 'indirizzo dell\'altra app con il gettone: ' + w.url()); await w.close();
  });
  await prova('con il server: arrivo con il lasciapassare, senza la sessione di prima nella chiamata; stessa persona, altra persona con conferma, gettone rifiutato', async () => {
    const bruno = S.conto(BRUNO), carla = S.conto(CARLA, 'Carla'), c2 = await conServer(), tok = (p) => p.evaluate(() => sessionStorage.getItem('np:token') || localStorage.getItem('np:token')), vai = async (p, g) => { await p.evaluate((x) => { location.hash = '#/passa/' + x; }, g); await daLink(p).locator('[data-si]').click(); }; /* ad app aperta il gettone arriva da un link: si conferma prima di usarlo */
    /* nessuna sessione: si entra come la persona del gettone, per la durata della sessione di partenza */
    const p = await A.pagina(c2, muti); await p.goto(A.URL + '#/passa/' + S.passo(BRUNO, APP.id, false), { referer: ALTROVE + '/' }); await p.waitForSelector('.home'); await avviso(p, 'Collegato come Bruno'); uguali(await p.evaluate(() => location.hash + ' ' + N.Shell.utente.email), '#/ ' + BRUNO, 'dentro, con l\'indirizzo pulito');
    let c = S.ultima('accesso.usaLasciapassare'); uguali('aut ' + c.aut + ' app ' + c.app, 'aut false app ' + APP.id, 'chiamata senza sessione, con l\'app di arrivo'); uguali(await gettone(p), 'scheda', 'breve come la sessione di partenza'); const t1 = await tok(p);
    /* stessa persona già dentro: resta la sessione che c'è e quella appena aperta dal server si chiude */
    await vai(p, S.passo(BRUNO, APP.id, true)); await attendi(() => p.evaluate(() => location.hash === '#/'), 'gettone tolto'); await attendi(async () => S.chiamate[S.chiamate.length - 1].f === 'accesso.esci', 'sessione nuova chiusa'); uguali(await tok(p), t1, 'stessa sessione di prima'); uguali(S.ultima('accesso.usaLasciapassare').aut, false, 'chiamata senza la sessione di prima'); vero(S.di(bruno).includes(t1) && S.di(bruno).length === 2, 'sul server non resta una sessione in più: ' + S.di(bruno).length);
    /* gettone rifiutato: la sessione valida non cade */
    await attendi(async () => (await p.locator('#toasts .toast').count()) === 0, 'avvisi di prima passati', 12000); await vai(p, 'f'.repeat(48)); await attendi(async () => S.ultima('accesso.usaLasciapassare').a[0] === 'f'.repeat(48), 'gettone provato'); await p.waitForTimeout(300); uguali(await tok(p), t1, 'sessione ancora lì'); uguali(await p.locator('.home').count() + ':' + await p.locator('#toasts .toast').count(), '1:0', 'nessuna uscita e nessun avviso');
    /* altra persona: si chiede conferma; senza, resta chi c'era e la sessione aperta dal server si chiude */
    await vai(p, S.passo(CARLA, APP.id, true)); await altroUtente(p).waitFor(); const t = (await altroUtente(p).innerText()).replace(/\s+/g, ' '); vero(t.includes('Sei collegato come Bruno (' + BRUNO + ')') && t.includes('è di Carla (' + CARLA + ')') && /Entra come Carla/.test(t), 'domanda: ' + t);
    await altroUtente(p).locator('[data-x]', { hasText: 'Annulla' }).click(); await attendi(async () => S.di(carla).length === 0, 'sessione di Carla chiusa'); uguali(await tok(p), t1, 'resta Bruno'); uguali(await p.evaluate(() => N.Shell.utente.email), BRUNO, 'utente');
    await vai(p, S.passo(CARLA, APP.id, true)); await altroUtente(p).locator('[data-si]').click(); await attendi(() => p.evaluate((e) => N.Shell.utente && N.Shell.utente.email === e, CARLA), 'entra Carla'); await avviso(p, 'Collegato come Carla'); await p.waitForSelector('.home'); uguali(await gettone(p), 'dispositivo', 'persistente come la sessione di partenza');
    vero(!S.di(bruno).includes(t1) && S.di(carla).length === 1 && S.di(carla)[0] === await tok(p), 'chiusa la sessione di Bruno, aperta quella di Carla'); await c2.close();
  });
  await prova('con il server: nessun errore inatteso in console', async () => { const veri = muti.filter((e) => !/Failed to load resource/.test(e)); vero(!veri.length, veri.slice(0, 5).join('\n')); await cn.close(); });

  console.log('Schermate del guscio: larghezze, contrasti, nome dello studio');
  /* il giro delle schermate; a ogni tappa i controlli fatti dentro la pagina */
  const giro = async (W, H, tema) => {
    const c = await nuovo({ viewport: { width: W, height: H }, colorScheme: tema === 'scuro' ? 'dark' : 'light', hasTouch: W < 500, isMobile: W < 500 }), p = await apri(c), guai = [];
    const tappa = async (dove) => { await p.waitForTimeout(120); (await p.evaluate(controlla, { contrasti: true })).forEach((g) => guai.push(dove + ': ' + g)); };
    await p.waitForSelector('.acard'); await tappa('accesso');
    await p.fill('[name=email]', 'una.persona.con.un.indirizzo.lungo@esempio.it'); await p.fill('[name=password]', 'non è questa'); await p.getByRole('button', { name: 'Accedi' }).click(); await p.waitForSelector('.aerr'); await tappa('accesso, password errata');
    await p.evaluate(async () => { for (let i = 0; i < 5; i++) await N.D.accesso.entra('una.persona.con.un.indirizzo.lungo@esempio.it', '', true).catch(() => { /* */ }); }); await p.getByRole('button', { name: 'Accedi' }).click(); await p.waitForFunction(() => /bloccata/.test((document.querySelector('.aerr') || {}).textContent || '')); await tappa('accesso, password bloccata');
    await p.fill('[name=email]', 'una.persona.con.un.indirizzo.lungo@esempio.it'); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.waitForSelector('[name=c]'); await p.fill('[name=c]', '00000'); await tappa('codice');
    await p.fill('[name=c]', '000000'); await p.waitForSelector('.aerr'); await tappa('codice errato'); await p.locator('[data-cambia]').click();
    await p.getByRole('button', { name: /Entra come Admin/ }).first().click(); await p.waitForSelector('.home');
    await p.evaluate(async () => { const N = window.N, app = N.Shell.cfg.app, l = await N.D.documenti.elenca(app); const d = await N.D.documenti.crea(app, 'Un documento con un titolo decisamente lungo, per vedere come si accorcia'); await N.D.documenti.elimina((await N.D.documenti.crea(app, 'Da cestinare')).id);
      await N.D.rubrica.aggiungi({ nome: 'Persona Con Un Nome Molto Lungo Davvero', email: 'una.persona.con.un.indirizzo.lungo@esempio.it' }); await N.D.condivisione.invita(d.id, 'ospite.non.registrato@esempio.it', 'lettore'); await N.D.condivisione.creaLink(d.id, 'lettore', 7); await N.D.condivisione.creaLink(d.id, 'editor', 0); await N.D.condivisione.linkLettura(d.id, 7); window.__doc = d.id; window.__primo = (l.find((x) => x.titolare) || d).id; await N.Shell.disegna(); });
    await p.waitForSelector('.home .cest'); await tappa('pagina iniziale'); await p.locator('.cest > summary').click(); await tappa('cestino');
    await p.locator('.me').click(); await p.waitForSelector('.pop .menu'); await tappa('menu del profilo'); await p.keyboard.press('Escape');
    await p.locator('.dcard [data-m]').first().click(); await p.waitForSelector('.pop .menu'); await tappa('menu del documento'); await p.keyboard.press('Escape');
    await p.locator('#stato').click(); await p.waitForSelector('.pop .pstato'); await tappa('stato di sincronizzazione'); await p.keyboard.press('Escape');
    await p.locator('.home h1 [data-aiuto]').click(); await p.waitForSelector('.pop .nuv'); await tappa('riquadro "i"'); await p.keyboard.press('Escape');
    await p.evaluate(() => N.Shell.profilo()); await p.waitForSelector('.modale .prof'); await tappa('profilo'); await chiudi(p);
    await impostazioni(p); await p.locator('.sezione[data-s=backup] > summary').click(); await p.waitForFunction(() => /Spazio usato/.test((document.querySelector('#spazio') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {}); await tappa('impostazioni');
    await p.locator('.modale [data-c=guida]').click(); await p.waitForSelector('.gvoci'); await p.locator('.gvoce > summary').first().click(); await tappa('guida'); await p.locator('.gvoce > summary').last().click(); await tappa('guida, ultima voce'); await chiudi(p);
    await p.evaluate(() => N.Shell.rubrica()); await p.waitForSelector('#rlist .prow'); await tappa('rubrica'); await chiudi(p);
    await p.evaluate(() => N.D.documenti.apri(window.__doc).then((d) => N.Shell.condividi(d))); await p.waitForSelector('#catt .prow'); await tappa('condivisione'); for (const x of ['lettura', 'link', 'cedi', 'registro']) await p.locator('.sezione[data-s=' + x + '] > summary > span').click(); await p.waitForSelector('#clinks .lrow'); await p.waitForSelector('#creg p'); await tappa('condivisione, sezioni aperte'); await chiudi(p);
    await p.evaluate(() => { N.Shell.rinomina({ id: window.__doc, titolo: 'Un documento con un titolo lungo' }); }); await p.waitForSelector('.modale [data-si]'); await tappa('finestra di richiesta'); await chiudi(p);
    await p.evaluate(() => { N.UI.conferma('Cancellare i dati salvati?', 'I dati di questo dispositivo che non si leggono vengono cancellati e non si recuperano più.', 'Cancella e ricomincia', true); }); await p.waitForSelector('.modale .btn.pericolo'); await tappa('finestra di conferma'); await chiudi(p);
    await p.evaluate(() => { N.UI.toast('Spostato nel cestino', '', { testo: 'Annulla', fai() {} }); N.UI.toast('Nuova versione pronta', '', { testo: 'Aggiorna', fai() {} }); N.UI.errore(new Error('Non salvato: connessione assente. Riprova quando torna la rete.')); N.UI.striscia('Archivio non disponibile: nulla resta salvato.', [{ testo: 'Scarica backup', fai() {} }, { testo: 'Riprova', fai() {} }], N.Shell.i('salvataggio')); });
    await p.waitForSelector('#striscia'); await p.waitForTimeout(350); /* finita l'entrata degli avvisi */ await tappa('avvisi e striscia'); await p.evaluate(() => { document.querySelectorAll('#toasts .toast').forEach((x) => x.remove()); });
    await p.evaluate(() => { location.hash = '#/d/' + window.__primo; }); await p.waitForFunction(() => window.N.Shell.vista, null, { timeout: 20000 }); await p.waitForTimeout(500);
    (await p.evaluate(controlla, { contrasti: true })).forEach((g) => guai.push('barra nel documento: ' + g));
    await p.evaluate(() => { N.UI.striscia(null); location.hash = '#/'; }); await p.waitForSelector('.home');
    /* conto nato con il codice: passo "Imposta una password", promemoria nel menu, finestra della password, Profilo con password e dispositivi */
    await p.locator('.me').click(); await p.locator('.pop .menu button', { hasText: 'Cambia utente (prova)' }).click(); await p.waitForSelector('.acard'); await p.fill('[name=email]', 'un.conto.nuovo.con.un.indirizzo.lungo@esempio.it'); await p.getByRole('button', { name: 'Ricevi il codice' }).click(); await p.getByRole('button', { name: 'Inserisci il codice' }).click();
    await p.waitForSelector('.modale input'); await p.fill('.modale input', 'Persona Nuova Con Un Nome Lungo'); await p.getByRole('button', { name: 'Salva' }).click(); await p.waitForSelector('.acard [name=nuova]'); await p.fill('.acard [name=nuova]', 'corta'); await p.locator('.acard [data-ok]').click(); await p.waitForSelector('.acard .aerr'); await tappa('passo "Imposta una password"');
    await p.getByRole('button', { name: 'Più tardi' }).click(); await p.waitForSelector('.home'); await p.waitForTimeout(350); await tappa('pagina iniziale con l\'avviso di "Più tardi"'); await p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((x) => x.remove()));
    await p.locator('.me').click(); await p.waitForSelector('.pop .menu button.punto'); await tappa('menu con il promemoria'); await p.keyboard.press('Escape');
    await p.locator('.me').click(); await p.locator('.pop .menu button', { hasText: 'Imposta una password' }).click(); await p.waitForSelector('.modale [name=nuova]'); await p.fill('.modale [name=nuova]', 'corta'); await p.locator('.modale [data-ok]').click(); await p.waitForSelector('.modale .aerr'); await tappa('imposta una password'); await chiudi(p);
    await p.evaluate(() => N.Shell.profilo('password')); await p.waitForSelector('.modale [data-s=password][open] [name=nuova]'); await p.locator('.sezione[data-s=dispositivi] > summary > span').click(); await p.waitForSelector('#disp .prow'); await tappa('profilo, password e dispositivi'); await chiudi(p);
    /* gestione della piattaforma e schermate dei link, con un master di prova */
    await p.evaluate(async () => { await N.D._master([N.Shell.utente.email]); N.Shell.utente = await N.D.accesso.utente(); location.hash = '#/gestione'; }); await p.waitForSelector('.gest #glist .grow, .gest #glist .vuoto'); await tappa('gestione della piattaforma');
    await p.locator('#glist [data-g]').first().click(); await p.waitForSelector('.pop .menu'); await tappa('gestione, menu del documento'); await p.locator('.pop .menu button', { hasText: 'Aggiungimi al documento' }).click(); await p.waitForSelector('.modale [data-si]'); await tappa('aggiungimi al documento'); await chiudi(p);
    /* un documento di un'altra persona, di cui il master non fa parte: i link senza indirizzo in "Persone e ruoli", poi la scheda "Registro del master" */
    await p.evaluate(async () => { const D = N.D, prima = D._sess._semina; D._sess._semina = 'p-giulia'; const d = await D.documenti.crea(N.Shell.cfg.app, 'Un documento di un\'altra persona con un titolo lungo, visto da chi gestisce la piattaforma'); await D.condivisione.linkLettura(d.id, 7); await D.condivisione.creaLink(d.id, 'editor', 0); await D.condivisione.creaLink(d.id, 'lettore', 30); D._sess._semina = prima; await D.condivisione.revocaLink((await D.condivisione.links(d.id)).find((l) => l.ruolo === 'lettore').id, d.id); });
    await p.fill('#gcerca [name=q]', 'altra persona'); await p.locator('#gcerca button').click(); await p.waitForFunction(() => document.querySelectorAll('#glist .grow').length === 1); await p.locator('#glist [data-g]').click(); await p.locator('.pop .menu button', { hasText: 'Persone e ruoli' }).click(); await p.waitForSelector('.modale #cmem .prow');
    await p.locator('.modale .sezione[data-s=lettura] > summary').click(); await p.locator('.modale .sezione[data-s=link] > summary').click(); await p.waitForSelector('#clinks .lrow.cieco'); await tappa('persone e ruoli per il master, link senza indirizzo'); await chiudi(p);
    await p.locator('.gschede [data-v=registro]').click(); await p.waitForSelector('#gregm .grow'); await tappa('registro del master'); await p.locator('#gregm [data-gr]').first().click(); await p.waitForSelector('.modale #greg p'); await tappa('registro del documento, dal registro del master'); await chiudi(p); await p.evaluate(() => { N.Shell.schedaGestione = null; });
    await p.evaluate(() => N.Shell.accediInvito('x', { titolo: 'Un documento con un titolo decisamente lungo, per vedere come va a capo', ruolo: 'editor', email: 'u***@un-dominio-piuttosto-lungo.esempio.it' })); await p.waitForSelector('.modale [data-ok]'); await tappa('accedi per modificare'); await chiudi(p);
    await p.evaluate(async () => { await N.D._master([]); N.Shell.schermo(document.querySelector('#app'), 'Una persona con un nome lungo ti ha invitato a "Un documento con un titolo lungo"', 'Sei stato invitato come Editor. Per aprire il documento accedi con l\'indirizzo a cui è arrivato l\'invito (u***@un-dominio-piuttosto-lungo.esempio.it).', [{ testo: 'Accedi per modificare', fai() {} }, { testo: 'Vai all\'accesso', fai() {} }]); }); await p.waitForSelector('.acard .apasso'); await tappa('schermata di un link');
    await p.evaluate(() => N.Shell.guasto(new Error('I dati salvati su questo dispositivo non si leggono'))); await p.waitForSelector('.acard[role=alert]'); await tappa('dati che non si leggono');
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
    await p.getByRole('button', { name: /Entra come Admin/ }).first().click(); await p.waitForSelector('.home'); await p.waitForSelector('.guscio #top + #striscia'); uguali((await p.locator('#striscia .btn').allInnerTexts()).join('|'), 'Scarica backup|Riprova', 'rimedi');
    uguali(await p.locator('#striscia [data-aiuto=salvataggio]').count(), 1, '"i" della striscia'); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.locator('#striscia .btn', { hasText: 'Scarica backup' }).click()]); vero(/backup/.test(d.suggestedFilename()), 'backup scaricato');
    await p.waitForTimeout(4500); uguali(await p.locator('#striscia').count(), 1, 'la striscia non sparisce da sola'); await c.close();
  });
  await prova('scrittura che fallisce: messaggio chiaro, striscia con il rimedio, "Riprova" la toglie quando l\'archivio risponde', async () => {
    const c = await nuovo(), muti = []; await guasta(c, 'scrittura'); const p = await apri(c, { errori: muti }); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Admin/ }).first().click(); await p.waitForSelector('.home'); uguali(await p.locator('#striscia').count(), 0, 'nessuna striscia in partenza');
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
    const c = await nuovo(), muti = []; await guasta(c, 'scrittura'); const p = await apri(c, { errori: muti }); await p.waitForSelector('.acard'); await p.getByRole('button', { name: /Entra come Admin/ }).first().click(); await p.waitForSelector('.home');
    await p.evaluate(() => N.D.documenti.crea(N.Shell.cfg.app, 'Documento da non perdere')); await c.addInitScript(() => { window.__illeggibile = true; });
    await p.reload(); await p.waitForSelector('.acard[role=alert]'); const t = await p.locator('.acard').innerText(); vero(/I dati salvati non si leggono/.test(t) && /Non è stato cancellato nulla/.test(t), 'schermata: ' + t.slice(0, 120));
    uguali((await p.locator('.acard .btn').allInnerTexts()).join('|'), 'Riprova|Continua senza salvare|Ricomincia da capo', 'scelte'); uguali(await p.evaluate(() => window.__scritture), 0, 'scritture sull\'archivio');
    await p.locator('.acard [data-c=azzera]').click(); await p.waitForSelector('.modale .btn.pericolo'); await p.keyboard.press('Escape'); /* ricominciare chiede un sì esplicito */
    await p.locator('.acard [data-c=senza]').click(); await p.waitForSelector('#striscia'); await p.waitForSelector('.home, .acard:not([role=alert])'); uguali(await p.evaluate(() => window.__scritture), 0, 'scritture dopo "Continua senza salvare"');
    await p.evaluate(() => sessionStorage.setItem('prova:sano', '1')); await p.reload(); await p.waitForSelector('.acard, .home'); if (await p.locator('.acard').count()) { await p.getByRole('button', { name: /Entra come Admin/ }).first().click(); await p.waitForSelector('.home'); }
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
    await v.reload(); await v.waitForSelector('.acard'); await v.getByRole('button', { name: /Entra come Admin/ }).first().click(); await v.waitForSelector('.home'); uguali(await v.locator('#toasts .toast').count(), 0, 'nessun avviso alla prima installazione');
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

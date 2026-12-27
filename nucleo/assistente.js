// su richiesta: arriva con la prima apertura del pannello, non con la pagina
/* nucleo - assistente: il pannello con cui si chiede una proposta o un riassunto a Claude, e le pagine del master (chi può usarlo, consumi). Uguale nelle due app,
   si carica alla prima apertura insieme a js/assistente.js, che sa leggere il documento e applicare la proposta.
   Il pannello non tocca mai il documento da solo: la proposta compare come bozza, e la applica la persona.
   L'adattatore dell'app: { app, ed, doc, compiti: [[id, nome]], ambito() -> { selezione, tutto }, esempi(compito), segnaposto(compito),
   leggi(compito, soloSelezione) -> { contenuto, n, avviso? }, bozza(compito, r) -> { html, vuota, applica(el) -> { testo, annulla? } , ok? }, riassunto?(r) } */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, D = N.D, S = N.Shell, esc = U.esc, ico = UI.ico, As = N.Assistente = {};
  const usd = (v) => (v > 0 && v < 0.005 ? 'meno di 0,01' : U.num(v, 2)), numero = (n) => U.num(n, 0);
  let ap = null; /* pannello aperto */

  const CONSENSO = '<h3>Prima di cominciare</h3><p>L\'assistente usa Claude, un servizio di Anthropic. Quando gli chiedi qualcosa, la tua richiesta e il contenuto su cui lavora escono dal server europeo e vengono mandati ad Anthropic.</p>' +
    '<ul><li>Parte solo ciò che scegli: la selezione oppure il documento aperto, con il suo titolo e i nomi dei gruppi, mai gli altri tuoi documenti.</li><li>Nomi ed email delle persone, owner, commenti e allegati non partono. Quello che è scritto nel documento sì, anche se nomina qualcuno.</li>' +
    '<li>Anthropic può conservare richieste e risposte fino a 30 giorni, per la sicurezza del servizio. Qui si registrano solo quanto hai usato e quanto è costato, mai il testo.</li><li>Se detti la richiesta, la voce la trascrive il browser, che può mandarla al suo fornitore (per esempio Google con Chrome): qui arriva solo il testo.</li><li>L\'assistente propone e basta: nulla cambia finché non premi "Applica".</li></ul><p>Puoi disattivarlo quando vuoi da questo pannello. <a href="privacy.html" target="_blank" rel="noopener">Informativa sulla privacy</a></p>';
  const FERMI = { totale: 'L\'assistente ha raggiunto il tetto di spesa del mese per tutti: torna disponibile il primo del mese prossimo.', mese: 'Hai raggiunto il tuo tetto di spesa del mese: l\'assistente torna disponibile il primo del mese prossimo.', giorno: 'Hai raggiunto il tuo tetto di spesa di oggi: l\'assistente torna disponibile domani.' };
  const Voce = window.SpeechRecognition || window.webkitSpeechRecognition, tocco = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

  As.chiudi = () => { if (!ap) return; const p = ap; ap = null; p.smetti(); if (p.ferma) p.ferma.abort(); clearTimeout(p.segue); removeEventListener('resize', p.posa); document.body.classList.remove('ass-ap'); p.el.remove(); if (p.a.chiuso) p.a.chiuso(); if (p.da && p.da.isConnected) p.da.focus(); };
  /* una proposta pronta è già stata pagata: prima di buttarla si chiede */
  const lascia = async () => { const p = ap; if (!p || p.dubbio) return; if (p.fase === 'bozza' && p.bozza && !p.bozza.vuota) { p.dubbio = true; const si = await UI.conferma('Chiudi senza applicare?', 'La proposta va persa: per riaverla va chiesta di nuovo.', 'Chiudi'); p.dubbio = false; if (!si) return; } if (ap === p) As.chiudi(); };
  As.aperto = () => !!ap;
  /* a: l'adattatore; da: il pulsante che apre, dove torna il fuoco */
  As.apri = async (a, da) => {
    if (ap) return lascia();
    const el = document.createElement('aside'), p = ap = { a, da, el, st: null, compito: a.compiti[0][0], testi: {}, sel: true, errore: '', bozza: null, ferma: null, voce: null };
    el.className = 'ass'; el.setAttribute('aria-label', 'Assistente'); el.innerHTML = '<header><h2>Assistente ' + S.i('assistente') + '</h2><span class="sp"></span><button class="ib0" data-chiudi aria-label="Chiudi l\'assistente">' + ico('x') + '</button></header><div class="ass-c"><p class="muted small">Un momento...</p></div><p class="solo-sr" role="status" aria-live="polite"></p>';
    p.posa = () => { const t = U.$('#top'); el.style.setProperty('--su', (t ? Math.max(0, t.getBoundingClientRect().bottom) : 0) + 'px'); }; p.posa(); addEventListener('resize', p.posa);
    const c = el.querySelector('.ass-c'), dico = (t) => { el.querySelector('[role=status]').textContent = t; }, vivo = () => ap === p;
    p.smetti = () => { if (p.voce) { const v = p.voce; p.voce = null; try { v.stop(); } catch (e) { /* già fermo */ } } };
    (document.querySelector('.guscio') || document.body).appendChild(el); document.body.classList.add('ass-ap'); el.querySelector('[data-chiudi]').focus();

    const testo = () => { const t = c.querySelector('[name=richiesta]'); if (t) p.testi[p.compito] = t.value; return (p.testi[p.compito] || '').trim(); };
    const spesa = () => { const s = p.st; return s.master ? 'Questo mese hai usato ' + usd(s.mese.speso) + ' USD: per te non c\'è un tetto.' : 'Oggi ' + usd(s.giorno.speso) + ' di ' + usd(s.giorno.tetto) + ' USD, questo mese ' + usd(s.mese.speso) + ' di ' + usd(s.mese.tetto) + ' USD.'; };
    const modello = () => { let m = ''; try { m = localStorage.getItem('np:modello') || ''; } catch (e) { /* */ } return p.st.modelli.some((x) => x.id === m) ? m : p.st.modello; };

    /* le due parti del modulo che seguono la selezione, disegnate anche da sole per non toccare il resto */
    const parti = (am) => { const es = a.esempi(p.compito); return {
      es: es.length ? '<div class="ass-es" role="group" aria-label="Esempi">' + es.map((x) => '<button type="button" class="chip" data-es="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>' : '',
      am: am.selezione ? '<div class="ass-a"><span class="muted small">Lavora su</span>' + UI.segmenti('ambito', [['sel', 'Selezione (' + am.selezione + ')'], ['tutto', am.nome]], p.sel ? 'sel' : 'tutto', 'Lavora su') + '</div>' : '<p class="muted small ass-a">Lavora su: ' + esc(am.nome.toLowerCase()) + (am.tutto ? ' (' + am.tutto + ')' : ', che è vuota') + '.</p>' }; };

    /* ---------- le schermate del pannello ---------- */
    function modulo(fuoco) {
      p.fase = 'modulo'; const s = p.st, x = p.parti = parti(a.ambito()), prop = p.compito !== 'riassumi', righe = (p.testi[p.compito] || '');
      c.innerHTML = (p.errore ? '<p class="ass-err" role="alert">' + ico('alert') + '<span>' + esc(p.errore) + (p.altra ? ' <button type="button" class="linkb" data-libera>Interrompi quella in corso</button>' : '') + '</span></p>' : '') + (s.soglia ? '<p class="ass-avv">' + ico('info') + '<span>La spesa del mese di tutta la piattaforma ha raggiunto il ' + s.soglia + '% del tetto. <a href="#/gestione" data-consumi>Vedi i consumi</a></span></p>' : '') +
        (s.pieno ? '<p class="ass-avv">' + ico('info') + '<span>' + esc(FERMI[s.pieno] || FERMI.totale) + '</span></p>' : '') +
        (a.compiti.length > 1 ? UI.segmenti('compito', a.compiti, p.compito, 'Che cosa vuoi') : '<p class="muted small">Con il ruolo Lettore puoi chiedere un riassunto; per proporre modifiche serve il ruolo Editor.</p>') +
        '<form class="ass-f"><label class="campo"><span>' + (prop && p.compito !== 'azioni' ? 'Che cosa ti serve?' : 'Indicazioni (facoltative)') + '</span><textarea name="richiesta" rows="4" maxlength="4000" placeholder="' + esc(a.segnaposto(p.compito)) + '">' + esc(righe) + '</textarea></label>' +
        '<div class="ass-v">' + (Voce ? '<button type="button" class="btn sm" data-detta aria-pressed="false">' + ico('mic') + '<span>Detta</span></button>' : tocco ? '<small class="muted">Per dettare usa il microfono della tastiera.</small>' : '') + '</div>' +
        '<div data-parte="es">' + x.es + '</div><div data-parte="am">' + x.am + '</div>' +
        '<label class="campo ass-m"><span>Modello</span><select name="modello">' + s.modelli.map((m) => '<option value="' + esc(m.id) + '"' + (m.id === modello() ? ' selected' : '') + '>' + esc(m.nome + ' - ' + m.nota) + '</option>').join('') + '</select></label>' +
        '<button class="btn pri largo"' + (s.pieno ? ' disabled' : '') + '>' + ico('spark') + ({ proponi: 'Prepara una proposta', riassumi: 'Riassumi', azioni: 'Trova le azioni' })[p.compito] + '</button></form><p class="muted small ass-p">' + spesa() + ' <button type="button" class="linkb" data-spegni>Disattiva l\'assistente</button></p>';
      if (fuoco) { const t = c.querySelector('textarea'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
    }
    function chiuso(titolo, frase, riprova) { p.fase = 'chiuso'; c.innerHTML = '<div class="ass-vuoto"><h3>' + esc(titolo) + '</h3><p class="muted">' + esc(frase) + '</p>' + (riprova ? '<button class="btn" data-riprova>Riprova</button>' : '') + '</div>'; }
    function consenso() { p.fase = 'consenso'; c.innerHTML = '<div class="ass-cons">' + CONSENSO + '<button class="btn pri largo" data-attiva>Attiva l\'assistente</button></div>'; }
    function attesa() { p.fase = 'attesa'; c.innerHTML = '<div class="ass-att"><span class="ass-giro" aria-hidden="true"></span><p data-stato>Claude sta leggendo e pensando...</p><p class="muted small">Di solito servono da pochi secondi a un minuto. Puoi continuare a lavorare: il pannello resta qui.</p><button class="btn" data-ferma>Interrompi</button></div>'; dico('Richiesta inviata'); c.querySelector('[data-ferma]').focus({ preventScroll: true }); }
    function bozza(r, costo) {
      const b = p.bozza = a.bozza(p.compito, r); p.fase = 'bozza'; p.costo = costo; p.risposta = r;
      const nota = '<p class="muted small ass-p">Costo di questa risposta: ' + usd(costo) + ' USD. Claude può sbagliare: controlla prima di usare.</p>';
      if (p.compito === 'riassumi') {
        const punti = (Array.isArray(r.punti) ? r.punti : []).map(String).filter((x) => x.trim()).slice(0, 20), titolo = String(r.titolo || 'Riassunto');
        p.copia = titolo + '\n\n' + punti.map((x) => '- ' + x).join('\n'); p.sunto = { titolo, punti };
        c.innerHTML = '<div class="ass-b"><h3 tabindex="-1">' + esc(titolo) + '</h3><ul class="ass-r">' + punti.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div><div class="ass-az"><button class="btn pri" data-copia>' + ico('copy') + 'Copia</button>' + (a.riassunto ? '<button class="btn" data-metti>' + esc(a.riassunto.nome) + '</button>' : '') + '<button class="btn" data-indietro>Nuova richiesta</button></div>' + nota;
      } else {
        const m = String(r.messaggio || '').trim();
        c.innerHTML = '<div class="ass-b"><h3 tabindex="-1">' + (b.vuota ? 'Nessuna modifica' : 'Bozza') + '</h3>' + (m ? '<p>' + esc(m) + '</p>' : '') + b.html + '</div><div class="ass-az">' + (b.vuota ? '' : '<button class="btn pri" data-applica>' + esc(b.ok || 'Applica') + '</button>') + '<button class="btn" data-scarta>' + (b.vuota ? 'Nuova richiesta' : 'Scarta') + '</button>' + (b.vuota ? '' : '<button class="btn link" data-indietro>Cambia la richiesta</button>') + '</div>' + nota;
      }
      dico(p.compito === 'riassumi' ? 'Riassunto pronto' : b.vuota ? 'Nessuna modifica proposta' : 'Bozza pronta: scegli se applicarla'); c.scrollTop = 0; c.querySelector('h3').focus({ preventScroll: true });
    }

    /* ---------- che cosa si può fare ---------- */
    async function stato(poi) {
      let s; try { s = await D.assistente.stato(); } catch (e) { if (!vivo()) return; /* ciò che si sapeva resta buono: chi ha scritto una richiesta non la perde */ if (p.st && poi) { p.errore = p.errore || e.message || ''; return poi(); } return chiuso('Non raggiungibile', e.message || 'Riprova tra poco', true); }
      if (!vivo()) return; p.st = s; if (!s.acceso) return chiuso('Assistente spento', 'L\'assistente non è attivo su questa piattaforma.'); if (s.abilitato !== true) return chiuso('Assistente non abilitato', 'L\'assistente non è abilitato per il tuo conto: lo abilita chi gestisce la piattaforma.'); if (!s.consenso) return consenso(); (poi || modulo)();
    }
    async function chiedi() {
      p.smetti(); const richiesta = testo(), m = c.querySelector('[name=modello]').value; p.errore = ''; p.altra = false;
      if (p.compito === 'proponi' && !richiesta) { const t = c.querySelector('textarea'); t.focus(); return UI.toast('Scrivi che cosa ti serve'); }
      const x = a.leggi(p.compito, p.sel && a.ambito().selezione > 0); if (x.errore) return UI.toast(x.errore, 'bad');
      const ferma = p.ferma = new AbortController(); attesa(); let r;
      try { r = await D.assistente.chiedi({ doc: a.doc, compito: a.app + '.' + p.compito, modello: m, richiesta, contenuto: x.contenuto, oggi: U.oggi() }, (n) => { const e = vivo() && c.querySelector('[data-stato]'); if (e) e.textContent = n ? 'Claude sta scrivendo la risposta (' + numero(n) + ' caratteri)...' : e.textContent; }, ferma.signal); }
      catch (e) { p.ferma = null; if (!vivo()) return; if (e.codice === 'consenso' || e.codice === 'abilitazione') return stato(); p.errore = e.codice === 'interrotta' ? '' : e.message || 'Richiesta non riuscita'; p.altra = e.codice === 'occupato'; if (!p.errore) dico('Richiesta interrotta'); return stato(() => modulo(true)); }
      p.ferma = null; if (!vivo()) return; try { bozza(r.r, r.costo); } catch (e) { console.error(e); p.errore = 'La risposta è arrivata in una forma che l\'app non sa leggere: riprova'; modulo(); }
    }
    const via = () => { p.bozza = null; p.fase = ''; c.querySelectorAll('button').forEach((x) => { x.disabled = true; }); };
    async function applica(b) {
      b.disabled = true; let e; try { e = await p.bozza.applica(c); } catch (er) { b.disabled = false; return UI.errore(er); }
      if (!e) { b.disabled = false; return; }
      if (e.testo) UI.toast(e.testo, '', e.annulla ? { testo: 'Annulla', fai: e.annulla } : null, { durata: 8 }); p.testi[p.compito] = ''; via(); if (vivo()) stato(() => modulo(false));
    }
    /* dettatura del browser: il testo si aggiunge a quello scritto e si può correggere prima di mandarlo */
    function detta(b) {
      if (p.voce) return p.smetti(); const t = c.querySelector('textarea'), base = t.value ? t.value.replace(/\s*$/, ' ') : '', v = p.voce = new Voce(); let detto = '';
      v.lang = 'it-IT'; v.interimResults = true; v.continuous = true; const segno = (si) => { if (!b.isConnected) return; b.setAttribute('aria-pressed', String(si)); b.classList.toggle('attivo', si); b.querySelector('span').textContent = si ? 'Smetti di dettare' : 'Detta'; };
      v.onresult = (e) => { let bozza2 = ''; detto = ''; for (let i = 0; i < e.results.length; i++) { const x = e.results[i][0].transcript; if (e.results[i].isFinal) detto += x; else bozza2 += x; } if (t.isConnected) { t.value = (base + detto + bozza2).slice(0, 4000); p.testi[p.compito] = t.value; } };
      v.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') UI.toast('Il browser non ha il permesso di usare il microfono', 'bad'); else if (e.error !== 'aborted' && e.error !== 'no-speech') UI.toast('La dettatura non è disponibile in questo momento', 'bad'); };
      v.onend = () => { if (p.voce === v) p.voce = null; segno(false); }; try { v.start(); segno(true); t.focus(); } catch (e) { p.voce = null; UI.toast('La dettatura non è disponibile in questo momento', 'bad'); }
    }
    el.addEventListener('scelta', (e) => { if (e.detail.nome === 'ambito') p.sel = e.detail.valore === 'sel'; if (e.detail.nome === 'compito') { p.smetti(); testo(); p.compito = e.detail.valore; p.errore = ''; p.altra = false; modulo(); const g = c.querySelector('[data-seg=compito] [aria-checked=true]'); if (g) g.focus(); } });
    el.addEventListener('change', (e) => { if (e.target.name === 'modello') try { localStorage.setItem('np:modello', e.target.value); } catch (er) { /* */ } });
    el.addEventListener('submit', (e) => { e.preventDefault(); if (p.fase === 'modulo') chiedi(); });
    el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); if (p.fase !== 'attesa') lascia(); } if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.name === 'richiesta') { e.preventDefault(); if (!p.st.pieno) chiedi(); } });
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('button, a'); if (!b) return; const d = b.dataset;
      if ('chiudi' in d) return lascia(); if ('riprova' in d) return stato(() => modulo(true)); if ('libera' in d) { b.disabled = true; try { await D.assistente.ferma(); p.errore = ''; p.altra = false; } catch (er) { b.disabled = false; return UI.errore(er); } return modulo(true); } if ('ferma' in d) return p.ferma && p.ferma.abort(); if ('detta' in d) return detta(b); if ('applica' in d) return applica(b);
      if ('es' in d) { const t = c.querySelector('textarea'); p.smetti(); t.value = d.es; t.focus(); return; }
      if ('scarta' in d) { p.testi[p.compito] = ''; via(); return stato(() => modulo(true)); } if ('indietro' in d) { via(); if (p.compito === 'riassumi') p.testi.riassumi = ''; return stato(() => modulo(true)); }
      if ('copia' in d) { try { await navigator.clipboard.writeText(p.copia); UI.toast('Riassunto copiato'); } catch (er) { UI.toast('Il browser non permette di copiare', 'bad'); } return; }
      if ('metti' in d) { const x = a.riassunto.fai(p.sunto); if (x) { b.disabled = true; UI.toast(x.testo, '', x.annulla ? { testo: 'Annulla', fai: x.annulla } : null); } return; }
      if ('attiva' in d) { b.disabled = true; try { await D.assistente.consenso(true); } catch (er) { b.disabled = false; return UI.errore(er); } return stato(() => modulo(true)); }
      if ('spegni' in d) { try { await D.assistente.consenso(false); UI.toast('Assistente disattivato'); } catch (er) { return UI.errore(er); } return As.chiudi(); }
      if ('consumi' in d) S.schedaGestione = 'assistente';
      if (b.closest('[data-sceltabozza]') && p.bozza.scelta) p.bozza.scelta(b, c);
    });
    /* la selezione può cambiare mentre il pannello è aperto, anche molte volte al secondo: conteggio ed esempi la seguono, il resto non si tocca */
    p.ambito = () => { clearTimeout(p.segue); p.segue = setTimeout(() => {
      if (!vivo() || p.fase !== 'modulo') return; const x = parti(a.ambito());
      ['es', 'am'].forEach((k) => { if (x[k] === p.parti[k]) return; const q = c.querySelector('[data-parte=' + k + ']'), f = q.contains(document.activeElement) && document.activeElement.dataset.v; q.innerHTML = x[k]; if (f !== false) { const g = q.querySelector('[data-v="' + (f || '') + '"]') || c.querySelector('textarea'); g.focus({ preventScroll: true }); } }); p.parti = x;
    }, 120); };
    return stato(() => modulo(!tocco));
  };
  As.ambito = () => { if (ap && ap.ambito) ap.ambito(); };

  /* ---------- chi può usarlo (Gestione piattaforma) ---------- */
  /* le persone della piattaforma con un interruttore ciascuna: chi gestisce la piattaforma lo può usare sempre, gli altri solo se abilitati qui.
     Ciò che arriva dal server si legge con prudenza: una riga senza id non si disegna */
  As.persone = async (el) => {
    let pagina = 1, ricerca = '', l = [], abilitate = 0;
    el.innerHTML = '<section class="ass-chi"><h2>Chi può usarlo</h2><p class="muted small">Chi gestisce la piattaforma può sempre usare l\'assistente. Ogni altra persona lo vede e lo usa solo dopo che la abiliti qui; l\'abilitazione si toglie quando vuoi, e i consumi restano. <b data-n></b></p>' +
      '<form class="riga" role="search"><input type="search" name="q" placeholder="Nome o email" aria-label="Cerca tra le persone"><button class="btn">' + ico('search') + 'Cerca</button></form><div class="glist" data-l><p class="muted small">Un momento...</p></div><div class="azioni sx" data-pg></div></section>';
    const L = el.querySelector('[data-l]'), conta = () => { el.querySelector('[data-n]').textContent = abilitate === 1 ? '1 persona abilitata.' : abilitate ? numero(abilitate) + ' persone abilitate.' : 'Nessuna persona abilitata.'; };
    const riga = (p, i) => { const chi = p.nome || p.email || 'Senza nome'; return '<span class="dtx"><b>' + esc(chi) + (p.master ? ' <span class="chip tit">master</span>' : '') + '</b><small class="muted">' + esc([p.nome ? p.email : '', p.master ? 'Gestisce la piattaforma: lo può usare sempre' : p.abilitato ? 'Abilitata' + (p.da ? ' da ' + p.da : '') + (p.il ? ' il ' + U.dataOra(p.il) : '') : 'Non abilitata'].filter(Boolean).join(' - ')) + '</small></span>' +
      '<label class="sw"><input type="checkbox" data-ab="' + i + '"' + (p.abilitato ? ' checked' : '') + (p.master ? ' disabled' : '') + ' aria-label="Assistente per ' + esc(chi) + '"><span>Assistente</span></label>'; };
    const elenco = async () => {
      let r; try { r = await D.assistente.persone(ricerca, pagina); } catch (e) { L.innerHTML = '<p class="vuoto muted">' + esc(e.message || 'Elenco non disponibile') + '</p>'; return; }
      l = (Array.isArray(r && r.persone) ? r.persone : []).filter((p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id).map((p) => ({ id: p.id, nome: typeof p.nome === 'string' ? p.nome : '', email: typeof p.email === 'string' ? p.email : '', master: p.master === true, abilitato: p.abilitato === true, il: typeof p.il === 'string' ? p.il : '', da: typeof p.da === 'string' ? p.da : '' }));
      abilitate = +(r && r.abilitate) || 0; conta();
      L.innerHTML = l.length ? l.map((p, i) => '<div class="dcard grow">' + riga(p, i) + '</div>').join('') : '<p class="vuoto muted">Nessuna persona' + (ricerca ? ' per questa ricerca' : '') + '.</p>';
      el.querySelector('[data-pg]').innerHTML = (pagina > 1 || (r && r.altre)) ? '<button class="btn sm" data-p="-1"' + (pagina > 1 ? '' : ' disabled') + '>Precedenti</button><span class="muted small">Pagina ' + pagina + '</span><button class="btn sm" data-p="1"' + (r && r.altre ? '' : ' disabled') + '>Successive</button>' : '';
    };
    el.querySelector('form').onsubmit = (e) => { e.preventDefault(); ricerca = e.target.q.value.trim(); pagina = 1; elenco(); };
    el.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) { pagina = Math.max(1, pagina + (+b.dataset.p)); elenco(); } };
    el.onchange = async (e) => {
      const b = e.target.closest('[data-ab]'), p = b && l[+b.dataset.ab]; if (!p) return; const si = b.checked, chi = p.nome || p.email || 'questa persona'; b.disabled = true;
      try { await D.assistente.abilita(p.id, si); } catch (er) { if (b.isConnected) { b.checked = !si; b.disabled = false; } return UI.errore(er); }
      if (p.abilitato !== si) abilitate = Math.max(0, abilitate + (si ? 1 : -1)); Object.assign(p, { abilitato: si, il: si ? new Date().toISOString() : '', da: si ? (S.utente && (S.utente.nome || S.utente.email)) || '' : '' }); conta();
      UI.toast(si ? 'Assistente abilitato per ' + chi : 'Assistente tolto a ' + chi);
      if (b.isConnected) { const c = b.closest('.dcard'); c.innerHTML = riga(p, +b.dataset.ab); c.querySelector('input').focus({ preventScroll: true }); }
    };
    return elenco();
  };

  /* ---------- pagina dei consumi (Gestione piattaforma) ---------- */
  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'], nomeMese = (m) => MESI[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
  const spostaMese = (m, d) => { const x = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + d, 1)); return x.toISOString().slice(0, 7); };
  As.consumi = async (el, mese) => {
    el.innerHTML = '<p class="muted small">Un momento...</p>'; let r; try { r = await D.assistente.consumi(mese || ''); } catch (e) { el.innerHTML = '<p class="vuoto muted">' + esc(e.message || 'Consumi non disponibili') + '</p>'; return; }
    const adesso = new Date().toISOString().slice(0, 7), questo = r.mese === adesso, i = r.impostazioni, nm = (id) => (r.modelli.find((m) => m.id === id) || {}).nome || id, su = i.totale > 0 ? Math.min(100, r.totale.costo / i.totale * 100) : 100;
    const tab = (titolo, l, nome) => '<section class="ass-t"><h3>' + titolo + '</h3>' + (l.length ? '<div class="ass-tab"><table><thead><tr><th scope="col">' + titolo.replace('Per ', '').replace(/^./, (x) => x.toUpperCase()) + '</th><th scope="col">Richieste</th><th scope="col">Token letti</th><th scope="col">Token scritti</th><th scope="col">USD</th></tr></thead><tbody>' +
      l.map((x) => '<tr><th scope="row">' + nome(x) + '</th><td>' + numero(x.richieste) + '</td><td>' + numero(x.entrata) + '</td><td>' + numero(x.uscita) + '</td><td>' + U.num(x.costo, 2) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted small">Nessuna richiesta.</p>') + '</section>';
    const max = Math.max(...r.giorni.map((g) => g.costo), 0), quanti = new Date(Date.UTC(+r.mese.slice(0, 4), +r.mese.slice(5), 0)).getUTCDate(), per = Object.fromEntries(r.giorni.map((g) => [+g.giorno.slice(8), g]));
    el.innerHTML = (r.chiave ? '' : '<p class="ass-avv">' + ico('info') + '<span>Il server non ha ancora la chiave delle API di Claude (ANTHROPIC_API_KEY): finché manca, l\'assistente resta spento per tutti.</span></p>') + (r.soglia ? '<p class="ass-avv">' + ico('alert') + '<span>La spesa del mese ha raggiunto il ' + r.soglia + '% del tetto complessivo' + (r.soglia === 100 ? ': l\'assistente è fermo per tutti, tranne che per te.' : '.') + '</span></p>' : '') +
      '<div class="ass-mese"><button class="ib0" data-m="-1" aria-label="Mese precedente">' + ico('chevl') + '</button><h2>' + esc(nomeMese(r.mese)) + '</h2><button class="ib0" data-m="1" aria-label="Mese successivo"' + (questo ? ' disabled' : '') + '>' + ico('chev') + '</button></div>' +
      '<div class="ass-tot"><div><b>' + U.num(r.totale.costo, 2) + ' USD</b><small class="muted">' + (questo ? 'su un tetto di ' + U.num(i.totale, 2) + ' USD' : 'spesi nel mese') + '</small></div><div><b>' + numero(r.totale.richieste) + '</b><small class="muted">richieste</small></div><div><b>' + numero(r.totale.entrata + r.totale.uscita) + '</b><small class="muted">token</small></div></div>' + (questo ? '<div class="ass-bar" role="img" aria-label="' + U.num(su, 0) + '% del tetto"><i style="width:' + su.toFixed(1) + '%"></i></div>' : '') +
      '<section class="ass-t"><h3>Per giorno</h3><div class="ass-g" role="img" aria-label="Spesa per giorno, al massimo ' + U.num(max, 2) + ' USD in un giorno">' + Array.from({ length: quanti }, (v, k) => { const g = per[k + 1], h = g && max ? Math.max(4, g.costo / max * 100) : 0; return '<span title="' + (k + 1) + ' ' + esc(nomeMese(r.mese)) + ': ' + U.num(g ? g.costo : 0, 2) + ' USD, ' + numero(g ? g.richieste : 0) + ' richieste"><i style="height:' + h.toFixed(1) + '%"></i><small>' + ((k + 1) % 5 === 0 || k === 0 ? k + 1 : '') + '</small></span>'; }).join('') + '</div></section>' +
      tab('Per persona', r.persone, (x) => esc(x.nome || x.email || 'Senza nome') + (x.email && x.nome ? '<small class="muted">' + esc(x.email) + '</small>' : '')) + tab('Per modello', r.perModello, (x) => esc(nm(x.id))) + tab('Per app', r.perApp, (x) => esc(x.id)) +
      '<form class="ass-imp"><h3>Impostazioni</h3><label class="sw"><input type="checkbox" name="attivo"' + (i.attivo ? ' checked' : '') + '><span><b>Assistente acceso</b><small class="muted">Spento, nessuno può mandare richieste.</small></span></label><label class="campo"><span>Modello iniziale</span><select name="modello">' + r.modelli.map((m) => '<option value="' + esc(m.id) + '"' + (m.id === i.modello ? ' selected' : '') + '>' + esc(m.nome) + '</option>').join('') + '</select></label>' +
      '<div class="ass-tetti">' + [['giorno', 'Tetto al giorno per persona'], ['mese', 'Tetto al mese per persona'], ['totale', 'Tetto al mese per tutti']].map(([k, t]) => '<label class="campo"><span>' + t + ' (USD)</span><input name="' + k + '" inputmode="decimal" autocomplete="off" required value="' + U.num(i[k], 2).replace(/\./g, '') + '"></label>').join('') + '</div><p class="muted small">Chi gestisce la piattaforma non ha tetti, ma la sua spesa conta nel totale. Al 50%, all\'80% e al 100% del tetto per tutti arriva un avviso anche per email.</p><button class="btn pri">Salva</button></form>';
    el.onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) As.consumi(el, spostaMese(r.mese, +b.dataset.m)); };
    el.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, x = { attivo: f.attivo.checked, modello: f.modello.value }; for (const k of ['giorno', 'mese', 'totale']) { const s = f[k].value.trim(), v = /^\d{1,5}(?:[.,]\d{1,2})?$/.test(s) ? +s.replace(',', '.') : NaN; if (!(v >= 0 && v <= 10000)) { f[k].focus(); return UI.toast('Un tetto è un numero tra 0 e 10.000, con al massimo due decimali', 'bad'); } x[k] = v; }
      const b = f.querySelector('.btn'); b.disabled = true; try { await D.assistente.imposta(x); UI.toast('Impostazioni salvate'); } catch (er) { b.disabled = false; return UI.errore(er); } As.consumi(el, r.mese);
    };
  };
})(window.N = window.N || {});

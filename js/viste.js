/* zeno - vista della board, sul modello di monday (0.3): intestazione con avanzamento, schede delle viste,
   barra strumenti, Tabella con gruppi, sotto-elementi e riepiloghi, Kanban, Calendario, selezione multipla,
   editor delle celle, filtri, colonne nascoste e viste salvate (punti 173-178, 190).
   Ogni comando compare solo a chi può usarlo (N.Shell.permessi): Admin ed Editor modificano; il Lettore commenta, esporta e
   salva le sue viste; chi legge con un link (ospite) passa tra le viste, cerca, filtra, ordina e apre il dettaglio, e basta:
   niente commenti, log, esportazione, viste salvate, selezione, e nessuna spiegazione di comandi che non ha */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, D = N.D, esc = U.esc, ico = UI.ico;
  const Z = N.Z = N.Z || {};
  const T = () => Z.T;
  const telefono = () => matchMedia('(max-width: 720px)').matches;
  const LARG = { testo: 180, stato: 132, persona: 120, timeline: 168, data: 118, valutazione: 120, avanzamento: 140, numero: 120, dropdown: 170, checkbox: 92, link: 160 };
  const GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
  const giorni = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);

  Z.apriBoard = async function (doc, root, shell) {
    const P = shell.permessi(doc), osp = P.ospite, ed = P.modifica;
    const I = (id) => (N.Aiuto && !osp ? N.Aiuto.i(id) : '');
    const B = await new Z.Board(doc, shell.utente).carica();
    /* le persone della board. L'ospite non può chiedere l'elenco dei collaboratori: ha i profili che il server gli dà
       (nomi e immagini, mai le email), con il titolare per primo */
    const daProfili = (pp) => Object.keys(pp || {}).filter((id) => pp[id] && typeof pp[id] === 'object').map((id) => ({ utente: id, nome: shell.nome(id) })).sort((a, b) => (b.utente === doc.proprietario) - (a.utente === doc.proprietario) || a.nome.localeCompare(b.nome, 'it'));
    const leggiMembri = async () => {
      if (!osp) return D.condivisione.membri(doc.id);
      let pp = null; try { pp = await D.profilo.leggi(); } catch (e) { /* restano i profili già noti */ }
      if (!pp || typeof pp !== 'object' || !Object.keys(pp).length) return daProfili(shell.persone);
      Object.keys(pp).forEach((id) => { if (pp[id] && typeof pp[id] === 'object') shell.persone[id] = pp[id]; });
      return daProfili(pp);
    };
    let membri = osp ? daProfili(shell.persone) : await leggiMembri();
    let info = doc;
    const chiaveV = 'zeno:v:' + doc.id;
    let V = { tipo: 'tabella', filtri: [], ordine: null, cerca: '', kanbanCol: null, calCol: null, mese: null, tlCol: null, tlScala: 'giorni', vistaId: null, chiusi: {}, aperti: {}, nascoste: [], persone: [], ritardo: false };
    /* l'ospite parte sempre dalla vista predefinita: filtri e ordine valgono finché guarda, e sul dispositivo non resta nulla */
    if (!osp) { try { V = Object.assign(V, JSON.parse(localStorage.getItem(chiaveV) || '{}')); } catch (e) { /* */ } }
    let viste = osp ? [] : await D.zeno.viste(doc.id);
    let sel = null, attesa = null, chiuso = false, scorriOggi = V.tipo === 'timeline';
    const selez = new Set(); let conAss = false; if (!osp) shell.assistente().then((si) => { if (si && !chiuso) { conAss = true; barra(); } });
    const salvaV = () => { if (osp) return; try { localStorage.setItem(chiaveV, JSON.stringify(V)); } catch (e) { /* */ } };
    const ctx = { nome: (id) => shell.nome(id), profilo: (id) => shell.profiloDi(id), io: () => (shell.utente ? shell.utente.id : null), membri: () => membri.filter((m) => m.utente), puoModificare: ed };
    /* nei filtri per persona "Me" vale solo per chi ha un conto */
    const primaPersona = () => (osp ? (ctx.membri()[0] || {}).utente || '' : 'io');
    Z.ctx = ctx; Z.aperta = B; /* la board aperta, a disposizione delle prove */

    root.innerHTML = '<div class="zb"><header class="zhead" id="zhead"></header><nav class="ztabs" id="ztabs"></nav><div class="zlega" id="zlega" hidden></div><div class="ztool" id="ztool"></div><div class="zfiltri" id="zfiltri"></div><div class="zcorpo" id="zcorpo"></div><div class="zmassa" id="zmassa"></div></div>';
    const corpo = U.$('#zcorpo', root);
    /* collegamenti con iris: lavagne della board e dei suoi elementi, elementi appena arrivati */
    const lav = Z.lavagne.motore(doc, P, () => { if (chiuso) return; lega(); if (!B.elementi().length) disegnaCorpo(); if (sel) Z.dettaglio.aggiorna(); }), nov = Z.lavagne.novita(B, osp);

    /* ---------- dati della vista ---------- */
    const colPer = (id) => B.dati.colonne[id];
    const colonne = () => B.colonne().filter((c) => !V.nascoste.includes(c.id));
    const statoCol = () => { const s = B.colonne().filter((c) => c.tipo === 'stato'); return s.find((c) => c.id === V.kanbanCol) || s.find((c) => c.id === B.calc.colonnaStato) || s[0]; };
    const tlCol = () => { const s = B.colonne().filter((c) => c.tipo === 'timeline' || c.tipo === 'data'); return s.find((c) => c.id === V.tlCol) || s.find((c) => c.tipo === 'timeline') || s[0]; };
    const calCol = () => { const s = B.colonne().filter((c) => c.tipo === 'data' || c.tipo === 'timeline'); return s.find((c) => c.id === V.calCol) || s[0]; };
    const coloreStato = (e) => { const st = colPer(B.calc.colonnaStato || '') || statoCol(); const o = st ? (st.opzioni || []).find((x) => x.id === B.cella(e.id, st.id)) : null; return Z.colore(o && o.colore, 'var(--line)'); };
    /* in ritardo: una Data passata o un Periodo finito, su un elemento non completato */
    const inRitardo = (id) => { if (B.fatto(id)) return false; const oggi = U.oggi(); return B.colonne().some((c) => { const v = B.cella(id, c.id); return c.tipo === 'data' ? !!v && v < oggi : c.tipo === 'timeline' ? !!(v && v.da) && (v.a || v.da) < oggi : false; }); };
    const ritardi = () => Object.keys(B.calc.elementi).filter(inRitardo).length;
    /* la ricerca guarda nome, descrizione e i testi delle celle (stato, owner, etichette, testo, link) */
    const TROVA = ['testo', 'link', 'stato', 'dropdown', 'persona'];
    const trova = (e, q) => (String(e.nome || '') + '\n' + String(e.descrizione || '') + '\n' + B.colonne().filter((c) => TROVA.includes(c.tipo)).map((c) => T()[c.tipo].csv(B.cella(e.id, c.id), c, ctx)).join('\n')).toLowerCase().includes(q);
    const filtrando = () => !!(V.cerca || V.filtri.length || V.persone.length || V.ritardo);
    /* con ricerca o filtro "in ritardo" i sotto-elementi trovati si vedono senza aprire l'elemento */
    const apertoPer = (e, f) => !!V.aperti[e.id] || (V.ritardo && f.some((x) => inRitardo(x.id))) || (!!V.cerca && !trova(e, V.cerca.toLowerCase()) && f.some((x) => trova(x, V.cerca.toLowerCase())));
    function visibili(gruppo) {
      let l = B.elementi(gruppo).filter((e) => !(B.dati.gruppi[e.gruppo] || {}).eliminato);
      if (V.cerca) { const q = V.cerca.toLowerCase(); l = l.filter((e) => trova(e, q) || B.figli(e.id).some((f) => trova(f, q))); }
      if (V.ritardo) l = l.filter((e) => [e].concat(B.figli(e.id)).some((x) => inRitardo(x.id)));
      if (V.persone.length) { const pc = B.colonne().filter((c) => c.tipo === 'persona'); l = l.filter((e) => [e].concat(B.figli(e.id)).some((x) => pc.some((c) => (B.cella(x.id, c.id) || []).some((p) => V.persone.includes(p))))); }
      V.filtri.forEach((f) => { const c = colPer(f.col); if (c && !c.eliminato) l = l.filter((e) => Z.passa(f, B.valore(e.id, c), c, ctx, B.fatto(e.id))); });
      if (V.ordine) {
        const o = V.ordine, c = colPer(o.col);
        l.sort((a, b) => o.dir * (o.col === 'nome' ? String(a.nome).localeCompare(String(b.nome), 'it') : c ? T()[c.tipo].confronta(B.valore(a.id, c), B.valore(b.id, c), c, ctx) : 0));
      }
      return l;
    }
    const ncomm = (e) => Object.values(B.dati.commenti).filter((x) => x.elemento === e.id && !x.eliminato).length;
    /* la selezione multipla serve a chi può farci qualcosa (modificare o esportare); il fumetto dei commenti a chi li vede */
    const selezione = ed || P.esporta;
    const casella = (id) => (selezione ? '<input type="checkbox" data-sel="' + esc(id) + '"' + (selez.has(id) ? ' checked' : '') + ' aria-label="Seleziona">' : '');
    const bolla = (e) => { if (osp) return ''; const nc = ncomm(e); return '<button class="bolla' + (nc ? ' ha' : '') + '" data-c="commenti" title="Commenti">' + ico('chat') + (nc ? '<small>' + nc + '</small>' : '') + '</button>'; };
    const tv = (v, c) => { if (!c) return v == null || v === '' ? 'vuoto' : String(v); const s = T()[c.tipo].csv(v, c, ctx); return s === '' ? 'vuoto' : s; };

    /* ---------- intestazione: titolo, descrizione, avanzamento, membri ---------- */
    function intestazione() {
      const av = B.calc.board, mem = membri.filter((m) => m.utente), rit = ritardi();
      U.$('#zhead', root).innerHTML = '<div class="zh-l"><h1 class="ztit' + (ed ? ' ed' : '') + '" data-c="titolo">' + esc(info.titolo) + '</h1>' +
        '<p class="zdesc' + (info.descrizione ? '' : ' vuota') + (ed ? ' ed' : '') + '" data-c="desc">' + esc(info.descrizione || (ed ? 'Aggiungi una descrizione della board' : '')) + '</p></div>' +
        '<div class="zh-r">' + (rit || V.ritardo ? '<button class="zrit' + (V.ritardo ? ' on' : '') + '" data-c="ritardo" aria-pressed="' + !!V.ritardo + '" title="' + (V.ritardo ? 'Mostra di nuovo tutti gli elementi' : 'Mostra solo gli elementi in ritardo') + '">' + ico('alert') + '<b>' + rit + '</b><span class="solo-l">in ritardo</span></button>' + I('ritardi') : '') + '<div class="zprog" title="Avanzamento della board: media degli elementi; è il valore che Meridian leggerà"><span class="anello" style="--p:' + av.percentuale + '"><b>' + av.percentuale + '%</b></span><span class="zpt"><b>Avanzamento ' + I('avanzamento') + '</b><small>' + av.completati + ' di ' + av.totali + ' completati</small></span></div>' +
        '<span class="zmem" title="' + esc(mem.map((m) => m.nome).join(', ')) + '">' + mem.slice(0, 4).map((m) => UI.avatar(ctx.profilo(m.utente), 28)).join('') + (mem.length > 4 ? '<span class="chip">+' + (mem.length - 4) + '</span>' : '') + '</span>' +
        /* chi legge con un link ha già "Sola lettura" nella barra in alto, e non ha il log */
        (osp ? '' : '<span class="chip ruolo r-' + esc(doc.ruolo) + (doc.titolare ? ' tit' : '') + '">' + esc(UI.ruolo(doc.ruolo)) + (doc.titolare ? ', titolare' : '') + '</span>' + I('ruoliboard') + '<button class="btn sm" data-c="attivita" title="Log attività: chi ha cambiato cosa" aria-label="Log attività">' + ico('clock') + '<span class="solo-l">Log attività</span></button>' + I('log')) + '</div>';
    }

    /* ---------- schede delle viste e barra strumenti ---------- */
    function schede() {
      const t = (k, i, n) => '<button class="zt-tab' + (!V.vistaId && V.tipo === k ? ' on' : '') + '" data-c="' + k + '">' + ico(i) + '<span>' + n + '</span></button>';
      U.$('#ztabs', root).innerHTML = t('tabella', 'table', 'Tabella principale') + t('kanban', 'kanban', 'Kanban') + t('calendario', 'cal', 'Calendario') + t('timeline', 'timeline', 'Timeline') +
        viste.map((v) => '<button class="zt-tab' + (V.vistaId === v.id ? ' on' : '') + '" data-vista="' + esc(v.id) + '">' + ico(v.tipo === 'kanban' ? 'kanban' : v.tipo === 'calendario' ? 'cal' : v.tipo === 'timeline' ? 'timeline' : 'table') + '<span>' + esc(v.nome) + '</span>' + (V.vistaId === v.id ? '<span class="vx" data-delvista="' + esc(v.id) + '" title="Elimina vista">' + ico('x') + '</span>' : '') + '</button>').join('') +
        (osp ? '' : '<button class="zt-tab piu" data-c="salvavista" title="Salva la vista attuale con un nome">' + ico('plus') + '</button><span class="ztab-i">' + I('viste') + '</span>');
    }
    function barra() {
      const nf = V.filtri.length, np = V.persone.length, nn = V.nascoste.length;
      const sc = (lista, attiva, id) => '<select class="sm" id="' + id + '">' + lista.map((c) => '<option value="' + esc(c.id) + '"' + (attiva && attiva.id === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '</select>';
      U.$('#ztool', root).innerHTML = (ed ? '<span class="nuovo"><button class="btn sm pri" data-c="nuovo" title="Nuovo elemento" aria-label="Nuovo elemento">' + ico('plus') + '<span class="solo-l">Nuovo elemento</span></button><button class="btn sm pri freccia" data-pop data-c="nuovomenu" aria-label="Altre creazioni">' + ico('chevd') + '</button></span>' : '') +
        '<label class="cerca">' + ico('search') + '<input id="zcerca" type="search" placeholder="Cerca" aria-label="Cerca negli elementi" value="' + esc(V.cerca) + '"></label>' +
        '<button class="btn sm t' + (np ? ' attivo' : '') + '" data-pop data-c="persone" title="Owner" aria-label="Filtra per owner">' + ico('user') + '<span class="solo-l">Owner</span>' + (np ? '<span class="cnt">' + np + '</span>' : '') + '</button>' +
        '<button class="btn sm t' + (nf ? ' attivo' : '') + '" data-pop data-c="filtri" title="Filtra" aria-label="Filtra">' + ico('filter') + '<span class="solo-l">Filtra</span>' + (nf ? '<span class="cnt">' + nf + '</span>' : '') + '</button>' +
        '<button class="btn sm t' + (V.ordine ? ' attivo' : '') + '" data-pop data-c="ordina" title="Ordina" aria-label="Ordina">' + ico('sort') + '<span class="solo-l">Ordina</span></button>' +
        (V.tipo === 'tabella' && !telefono() ? '<button class="btn sm t' + (nn ? ' attivo' : '') + '" data-pop data-c="nascondi">' + ico('grid') + '<span class="solo-l">Nascondi</span>' + (nn ? '<span class="cnt">' + nn + '</span>' : '') + '</button>' : '') +
        (V.tipo === 'kanban' && B.colonne().some((c) => c.tipo === 'stato') ? sc(B.colonne().filter((c) => c.tipo === 'stato'), statoCol(), 'zkcol') : '') +
        (V.tipo === 'calendario' && calCol() ? sc(B.colonne().filter((c) => c.tipo === 'data' || c.tipo === 'timeline'), calCol(), 'zccol') : '') +
        (V.tipo === 'timeline' && tlCol() ? sc(B.colonne().filter((c) => c.tipo === 'timeline' || c.tipo === 'data'), tlCol(), 'ztcol') + '<select class="sm" id="ztscala" title="Scala"><option value="giorni"' + (V.tlScala !== 'mesi' ? ' selected' : '') + '>Giorni</option><option value="mesi"' + (V.tlScala === 'mesi' ? ' selected' : '') + '>Mesi</option></select>' : '') +
        I('strumenti') + '<span class="sp"></span>' + (conAss ? '<button class="btn sm con-ass" data-c="assistente" title="Assistente" aria-label="Assistente">' + ico('spark') + '<span class="solo-l">Assistente</span></button>' : '') + (osp ? '' : '<button class="ib0" data-pop data-c="menu" aria-label="Altre azioni">' + ico('menu') + '</button>');
      U.$('#zfiltri', root).innerHTML = (V.ritardo ? '<span class="fchip"><b>In ritardo</b><button class="ib0" data-noritardo aria-label="Togli il filtro in ritardo">' + ico('x') + '</button></span>' : '') + (np ? '<span class="fchip">Owner: <b>' + esc(V.persone.map((p) => ctx.nome(p).split(' ')[0]).join(', ')) + '</b><button class="ib0" data-nopers aria-label="Togli">' + ico('x') + '</button></span>' : '') +
        V.filtri.map((f, i) => { const c = colPer(f.col); if (!c) return ''; const op = (Z.OPERATORI[c.tipo].find((o) => o[0] === f.op) || [])[1]; return '<span class="fchip">' + esc(c.nome) + ' ' + esc(op || '') + ' <b>' + esc(valoreFiltro(f, c)) + '</b><button class="ib0" data-delf="' + i + '" aria-label="Togli filtro">' + ico('x') + '</button></span>'; }).join('') +
        (nf + np + (V.ritardo ? 1 : 0) > 1 ? '<button class="btn sm link" data-c="nofiltri">Togli tutti</button>' : '');
      const k = U.$('#zkcol', root); if (k) k.onchange = () => { V.kanbanCol = k.value; salvaV(); disegnaCorpo(); };
      const cc = U.$('#zccol', root); if (cc) cc.onchange = () => { V.calCol = cc.value; salvaV(); disegnaCorpo(); };
      const tc = U.$('#ztcol', root); if (tc) tc.onchange = () => { V.tlCol = tc.value; salvaV(); scorriOggi = true; disegnaCorpo(); };
      const ts = U.$('#ztscala', root); if (ts) ts.onchange = () => { V.tlScala = ts.value; salvaV(); scorriOggi = true; disegnaCorpo(); };
      const c = U.$('#zcerca', root); c.oninput = U.debounce(() => { V.cerca = c.value; salvaV(); disegnaCorpo(); }, 150);
    }
    function valoreFiltro(f, c) {
      if (Z.SENZA_VALORE.includes(f.op)) return '';
      if (c.tipo === 'stato' || c.tipo === 'dropdown') return ((c.opzioni || []).find((o) => o.id === f.val) || {}).nome || '';
      if (c.tipo === 'persona') return f.val === 'io' ? 'me' : ctx.nome(f.val);
      if (c.tipo === 'data') return U.data(f.val);
      return f.val || '';
    }

    /* ---------- corpo ---------- */
    function lega() { const x = U.$('#zlega', root), h = lav.striscia(ed); x.innerHTML = h; x.hidden = !h; }
    function disegna() { intestazione(); schede(); lega(); barra(); disegnaCorpo(); }
    function disegnaCorpo() {
      nov.aggiorna();
      const sx = corpo.scrollLeft, sy = corpo.scrollTop;
      corpo.className = 'zcorpo v-' + V.tipo;
      if (V.tipo === 'kanban') corpo.innerHTML = kanban();
      else if (V.tipo === 'calendario') corpo.innerHTML = calendario();
      else if (V.tipo === 'timeline') corpo.innerHTML = timelineVista();
      else corpo.innerHTML = telefono() ? schedeTel() : tabella();
      corpo.scrollLeft = sx; corpo.scrollTop = sy;
      if (V.tipo === 'timeline' && scorriOggi) { scorriOggi = false; const o = U.$('.tloggi', corpo), n = U.$('.tll', corpo); if (o && n) corpo.scrollLeft = Math.max(0, +o.dataset.x - (corpo.clientWidth - n.offsetWidth) / 3); }
      B.cambiate.clear(); massa();
      if (sel) Z.dettaglio.aggiorna();
    }
    const cellaHtml = (e, c) => {
      const t = T()[c.tipo], k = e.id + '|' + c.id, mod = ed && !t.calcolata;
      return '<td class="zc t-' + esc(c.tipo) + (B.cambiate.has(k) ? ' flash' : '') + (mod ? ' ed' : '') + '" data-el="' + esc(e.id) + '" data-col="' + esc(c.id) + '">' + (t.mostra(B.valore(e.id, c), c, ctx, B.fatto(e.id)) || Z.lavagne.nata(e, c)) + '</td>';
    };
    function riga(e, cols) {
      const f = B.figli(e.id), aperto = apertoPer(e, f), trasc = ed && !V.ordine;
      return '<tr data-el="' + esc(e.id) + '" class="' + (nov.nuovi.has(e.id) ? 'nuova ' : '') + (selez.has(e.id) ? 'scelta ' : '') + (sel === e.id ? 'sel' : '') + '"' + (trasc ? ' draggable="true"' : '') + '><td class="zsel">' + casella(e.id) + '</td>' +
        '<td class="zn"><span class="maniglia">' + (trasc ? ico('drag') : '') + '</span>' + (f.length || ed ? '<button class="esp' + (f.length ? ' ha' : '') + '" data-c="espandi" title="' + (f.length ? f.length + ' sotto-elementi' : 'Aggiungi sotto-elementi') + '">' + ico(aperto ? 'chevd' : 'chev') + '</button>' : '<span class="esp" aria-hidden="true"></span>') +
        '<span class="ntx' + (ed ? ' ed' : '') + '" data-c="nome">' + esc(e.nome || 'Senza nome') + '</span>' + (f.length ? '<button class="nsub" data-c="espandi" title="Sotto-elementi">' + f.length + '</button>' : '') +
        '<button class="apri" data-c="apri">Apri</button>' + bolla(e) + '</td>' +
        cols.map((c) => cellaHtml(e, c)).join('') + '<td></td></tr>' + (aperto ? sottoRighe(e, f, cols) : '');
    }
    function sottoRighe(e, f, cols) {
      return f.map((s) => '<tr class="sub' + (selez.has(s.id) ? ' scelta' : '') + (sel === s.id ? ' sel' : '') + '" data-el="' + esc(s.id) + '"><td class="zsel">' + casella(s.id) + '</td><td class="zn"><span class="ind"></span><span class="ntx' + (ed ? ' ed' : '') + '" data-c="nome">' + esc(s.nome || 'Senza nome') + '</span><button class="apri" data-c="apri">Apri</button>' + bolla(s) + '</td>' + cols.map((c) => cellaHtml(s, c)).join('') + '<td></td></tr>').join('') +
        (ed ? '<tr class="subadd"><td></td><td colspan="' + (cols.length + 2) + '"><input data-addsub="' + esc(e.id) + '" placeholder="+ Aggiungi sotto-elemento"></td></tr>' : (f.length ? '' : '<tr class="subadd"><td></td><td colspan="' + (cols.length + 2) + '" class="muted small">Nessun sotto-elemento</td></tr>'));
    }
    /* la board gemella appena nata dice da dove arrivano le attività */
    const inAttesa = () => !!lav.gemella() && !B.elementi().length;
    const vuotoGruppo = () => (inAttesa() ? 'Le azioni arrivano dalla lavagna' : 'Nessun elemento in questo gruppo');
    const nessuno = () => '<div class="vuoto">Nessun elemento corrisponde a ricerca e filtri. <button class="btn sm" data-c="notutto">Togli ricerca e filtri</button></div>';
    function tabella() {
      const cols = colonne(), gr = B.gruppi();
      const largh = cols.map((c) => +c.larghezza || LARG[c.tipo] || 160);
      const tot = 36 + 340 + largh.reduce((a, b) => a + b, 0) + 44;
      if (!gr.length) return '<div class="vuoto">Nessun gruppo. ' + (ed ? '<button class="btn sm" data-c="addgruppo">' + ico('plus') + 'Aggiungi gruppo</button>' : '') + '</div>';
      const fil = filtrando(); let primo = true;
      const out = gr.map((g) => {
        const els = visibili(g.id), chiusoG = V.chiusi[g.id], av = B.calc.gruppi[g.id] || { completati: 0, totali: 0, percentuale: 0 };
        if (fil && !els.length) return '';
        const gi = primo ? 0 : 1; primo = false;
        const tuttiSel = els.length && els.every((e) => selez.has(e.id));
        return '<section class="zg" data-g="' + esc(g.id) + '" style="--gc:' + Z.colore(g.colore) + '"><div class="zgh"><button class="ib0 gchev" data-c="chiudi" aria-label="Apri o chiudi gruppo">' + ico(chiusoG ? 'chev' : 'chevd') + '</button><b class="gnome' + (ed ? ' ed' : '') + '" data-c="gnome">' + esc(g.nome) + '</b>' +
          '<span class="gmeta">' + els.length + (els.length === 1 ? ' elemento' : ' elementi') + '</span><span class="gav" title="Avanzamento del gruppo">' + Z.barra(av.percentuale) + '<small>' + av.completati + ' di ' + av.totali + ' completati</small></span>' + (gi === 0 ? I('gruppi') : '') + (ed ? '<button class="ib0" data-pop data-c="gmenu" aria-label="Azioni gruppo">' + ico('menu') + '</button>' : '') + '</div>' +
          (chiusoG ? '' : '<div class="ztw"><table class="zt" style="width:' + tot + 'px"><colgroup><col style="width:36px"><col style="width:340px">' + largh.map((w) => '<col style="width:' + w + 'px">').join('') + '<col style="width:44px"></colgroup>' +
          '<thead><tr><th class="zsel">' + (selezione ? '<input type="checkbox" data-selg="' + esc(g.id) + '"' + (tuttiSel ? ' checked' : '') + ' aria-label="Seleziona tutto il gruppo">' : '') + '</th><th class="zhn">Elemento' + (gi === 0 ? I('colonne') : '') + '</th>' + cols.map((c) => '<th data-hcol="' + esc(c.id) + '" data-pop' + (c.descrizione ? ' title="' + esc(c.descrizione) + '"' : '') + '><span class="hico">' + ico(T()[c.tipo].ico) + '</span>' + esc(c.nome) + (c.descrizione ? ico('info', 'hinfo') : '') + (V.ordine && V.ordine.col === c.id ? ico(V.ordine.dir > 0 ? 'down' : 'up', 'ord') : '') + '</th>').join('') + '<th>' + (ed ? '<button class="ib0" data-pop data-c="addcol" aria-label="Aggiungi colonna">' + ico('plus') + '</button>' : '') + '</th></tr></thead><tbody>' +
          els.map((e) => riga(e, cols)).join('') +
          (ed && !els.length && inAttesa() && gi === 0 ? '<tr class="zadd"><td></td><td colspan="' + (cols.length + 2) + '" class="muted small znes">' + vuotoGruppo() + '</td></tr>' : '') + (ed ? '<tr class="zadd"><td></td><td colspan="' + (cols.length + 2) + '"><input data-addel="' + esc(g.id) + '" placeholder="+ Aggiungi elemento"></td></tr>' : (els.length ? '' : '<tr class="zadd"><td></td><td colspan="' + (cols.length + 2) + '" class="muted small znes">' + vuotoGruppo() + '</td></tr>')) +
          '</tbody>' + (els.length ? '<tfoot><tr class="zpiede"><td></td><td></td>' + cols.map((c) => '<td class="p-' + esc(c.tipo) + '">' + (T()[c.tipo].piede ? T()[c.tipo].piede(els.map((e) => B.valore(e.id, c)), c, ctx) : '') + '</td>').join('') + '<td></td></tr></tfoot>' : '') + '</table></div>') + '</section>';
      }).join('');
      return (out || nessuno()) + (ed && !fil ? '<button class="btn sm addg" data-c="addgruppo">' + ico('plus') + 'Aggiungi gruppo</button>' : '');
    }
    function schedeTel() {
      const cols = B.colonne(), st = statoCol(), pers = cols.find((c) => c.tipo === 'persona'), dt = cols.find((c) => c.tipo === 'timeline') || cols.find((c) => c.tipo === 'data');
      const fil = filtrando();
      if (!B.gruppi().length) return '<div class="vuoto">Nessun gruppo. ' + (ed ? '<button class="btn sm" data-c="addgruppo">' + ico('plus') + 'Aggiungi gruppo</button>' : '') + '</div>';
      const out = B.gruppi().map((g) => { const els = visibili(g.id), av = B.calc.gruppi[g.id] || {}; if (fil && !els.length) return ''; return '<section class="zg" data-g="' + esc(g.id) + '" style="--gc:' + Z.colore(g.colore) + '"><div class="zgh"><button class="ib0 gchev" data-c="chiudi" aria-label="Apri o chiudi gruppo">' + ico(V.chiusi[g.id] ? 'chev' : 'chevd') + '</button><b class="gnome">' + esc(g.nome) + '</b><span class="gmeta">' + els.length + '</span><span class="gav">' + Z.barra(av.percentuale) + '</span>' + (ed ? '<button class="ib0" data-pop data-c="gmenu" aria-label="Azioni gruppo">' + ico('menu') + '</button>' : '') + '</div>' +
        (V.chiusi[g.id] ? '' : '<div class="zschede">' + els.map((e) => { const f = B.figli(e.id); return '<button class="zscheda' + (nov.nuovi.has(e.id) ? ' nuova' : '') + '" data-el="' + esc(e.id) + '" data-c="apri" style="--sc:' + coloreStato(e) + '"><b>' + esc(e.nome || 'Senza nome') + '</b><span class="zsm">' + (st ? T().stato.mostra(B.cella(e.id, st.id), st) : '') + (dt ? T()[dt.tipo].mostra(B.cella(e.id, dt.id), dt, ctx, B.fatto(e.id)) : '') + (pers ? T().persona.mostra(B.cella(e.id, pers.id), pers, ctx) : '') + '</span>' + (f.length ? '<span class="zsm">' + Z.barra(B.calc.elementi[e.id]) + '<small class="muted">' + f.length + ' sotto-elementi</small></span>' : '') + '</button>'; }).join('') +
          (ed ? '<input class="zaddm" data-addel="' + esc(g.id) + '" placeholder="+ Aggiungi elemento" enterkeyhint="done">' : (els.length ? '' : '<p class="muted small">' + vuotoGruppo() + '</p>')) + '</div>') + '</section>'; }).join('');
      return out || nessuno();
    }
    function kanban() {
      const st = statoCol();
      if (!st) return '<div class="vuoto">Il Kanban usa una colonna di tipo Stato. ' + (ed ? '<button class="btn sm" data-c="addstato">Aggiungi colonna Stato</button>' : '') + '</div>';
      const cols = B.colonne().filter((c) => c.id !== st.id && ['persona', 'timeline', 'data', 'valutazione', 'numero'].includes(c.tipo)).slice(0, 3);
      const tutti = visibili(null);
      if (!tutti.length && filtrando()) return nessuno();
      const corsie = (st.opzioni || []).map((o) => ({ id: o.id, nome: o.nome, colore: Z.colore(o.colore) })).concat([{ id: '', nome: 'Senza stato', colore: 'var(--line)' }]);
      return '<div class="kb">' + corsie.map((c) => { const els = tutti.filter((e) => (B.cella(e.id, st.id) || '') === c.id); if (!c.id && !els.length) return ''; return '<div class="kcol" data-corsia="' + esc(c.id) + '"><div class="kh' + (c.id ? '' : ' kvuota') + '" style="--kc:' + c.colore + '"><b>' + esc(c.nome) + '</b><span class="cnt">' + els.length + '</span></div><div class="klist">' +
        els.map((e) => { const f = B.figli(e.id); return '<div class="kcard' + (sel === e.id ? ' sel' : '') + '" data-el="' + esc(e.id) + '" data-c="apri" style="--sc:' + c.colore + ';--gc:' + Z.colore((B.dati.gruppi[e.gruppo] || {}).colore, Z.COLORI[2]) + '"' + (ed ? ' draggable="true"' : '') + '><b>' + esc(e.nome || 'Senza nome') + '</b><small class="muted">' + esc((B.dati.gruppi[e.gruppo] || {}).nome || '') + '</small><div class="kmeta">' + cols.map((cc) => T()[cc.tipo].mostra(B.valore(e.id, cc), cc, Object.assign({}, ctx, { puoModificare: false }), B.fatto(e.id))).join('') + (ncomm(e) ? '<span class="chip">' + ico('chat') + ncomm(e) + '</span>' : '') + '</div>' + (f.length ? '<div class="kprog">' + Z.barra(B.calc.elementi[e.id]) + '<small class="muted">' + f.filter((x) => B.fatto(x.id)).length + '/' + f.length + '</small></div>' : '') + '</div>'; }).join('') +
        (ed && c.id ? '<button class="kadd" data-c="kadd" data-corsia="' + esc(c.id) + '">' + ico('plus') + 'Aggiungi</button>' : '') + '</div></div>'; }).join('') + '</div>';
    }
    /* calendario (punto 190): elementi sulla data o sul periodo scelto */
    function perGiorno(dc, primo, ultimo) {
      const per = {}, metti = (g, e) => { (per[g] = per[g] || []).push(e); };
      visibili(null).forEach((e) => {
        const v = B.cella(e.id, dc.id); if (!v) return;
        if (dc.tipo === 'data') { if (v >= primo && v <= ultimo) metti(v, e); return; }
        if (!v.da) return; let g = v.da < primo ? primo : v.da; const fine = (v.a || v.da) > ultimo ? ultimo : (v.a || v.da);
        while (g <= fine) { metti(g, e); g = U.piuGiorni(g, 1); }
      });
      return per;
    }
    const nomeGiorno = (g) => { const d = new Date(g + 'T12:00:00'); return GIORNI[(d.getDay() + 6) % 7] + ' ' + d.getDate() + ' ' + Z.MESI_LUNGHI[d.getMonth()]; };
    /* finestrella del giorno: tutti gli elementi (anche quelli oltre i primi tre) e l'aggiunta, al tocco */
    function popGiorno(cella) {
      const g = cella.dataset.giorno, dc = calCol(); if (!dc) return;
      const l = perGiorno(dc, g, g)[g] || [];
      const p = UI.pop(cella, '<div class="pgiorno"><p class="ey">' + nomeGiorno(g) + '</p>' +
        (l.length ? l.map((e) => '<button class="pgrow" data-ap="' + esc(e.id) + '" style="--cc:' + coloreStato(e) + '"><span>' + esc(e.nome || 'Senza nome') + '</span><small>' + esc((B.dati.gruppi[e.gruppo] || {}).nome || '') + '</small></button>').join('') : '<p class="muted small">Nessun elemento in questo giorno.</p>') +
        (ed ? '<input data-gadd placeholder="+ Aggiungi elemento" enterkeyhint="done" aria-label="Aggiungi un elemento in questo giorno">' : '') + '</div>', { noFocus: !ed || matchMedia('(pointer: coarse)').matches });
      p.addEventListener('click', (e) => { const r = e.target.closest('[data-ap]'); if (r) { UI.chiudiPop(); apri(r.dataset.ap); } });
      p.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !e.target.matches('[data-gadd]') || !e.target.value.trim()) return;
        const nome = e.target.value.trim(); UI.chiudiPop();
        const id = nuovoElemento(null, nome, (nid) => [{ t: 'cella', el: nid, col: dc.id, v: dc.tipo === 'data' ? g : { da: g, a: g }, base: 0 }]);
        if (id) UI.toast('Aggiunto il ' + U.data(g) + ' in ' + (B.dati.gruppi[B.dati.elementi[id].gruppo] || {}).nome);
      });
    }
    function calendario() {
      const dc = calCol();
      if (!dc) return '<div class="vuoto">Il Calendario usa una colonna Data o Periodo. ' + (ed ? '<button class="btn sm" data-c="adddata">Aggiungi colonna Data</button>' : '') + '</div>';
      const m = V.mese || U.oggi().slice(0, 7), y = +m.slice(0, 4), mm = +m.slice(5, 7);
      const off = (new Date(y, mm - 1, 1).getDay() + 6) % 7, n = new Date(y, mm, 0).getDate();
      const iso = (d) => m + '-' + String(d).padStart(2, '0'), primo = iso(1), ultimo = iso(n), oggi = U.oggi();
      const per = perGiorno(dc, primo, ultimo);
      const celle = []; for (let i = 0; i < off; i++) celle.push(null); for (let d = 1; d <= n; d++) celle.push(iso(d)); while (celle.length % 7) celle.push(null);
      return '<div class="cal"><div class="calh"><button class="ib0" data-c="meseprec" aria-label="Mese precedente">' + ico('chev', 'gira') + '</button><b>' + Z.MESI_LUNGHI[mm - 1] + ' ' + y + '</b><button class="ib0" data-c="mesesucc" aria-label="Mese successivo">' + ico('chev') + '</button><button class="btn sm" data-c="meseoggi">Oggi</button><span class="sp"></span><small class="muted">Tocca un giorno per vedere tutti gli elementi' + (ed ? ' e aggiungerne' : '') + '</small></div>' +
        '<div class="calg">' + GIORNI.map((d) => '<span class="cald">' + d + '</span>').join('') + celle.map((g) => { if (!g) return '<div class="calc fuori"></div>'; const l = per[g] || []; return '<div class="calc' + (g === oggi ? ' oggi' : '') + '" data-giorno="' + esc(g) + '" tabindex="0" aria-label="' + nomeGiorno(g) + ', ' + (l.length === 1 ? '1 elemento' : l.length + ' elementi') + '"><span class="caln">' + (+g.slice(8)) + '</span>' + l.slice(0, 3).map((e) => '<button class="calchip" data-c="apri" data-el="' + esc(e.id) + '" style="--cc:' + coloreStato(e) + '" title="' + esc(e.nome) + '">' + esc(e.nome || 'Senza nome') + '</button>').join('') + (l.length > 3 ? '<small class="calpiu">+' + (l.length - 3) + '<span class="solo-l">' + (l.length === 4 ? ' altro' : ' altri') + '</span></small>' : '') + '</div>'; }).join('') + '</div></div>';
    }

    /* timeline (punto 463): barre sul Periodo, per gruppo; la pianificazione vera resta a Meridian */
    function timelineVista() {
      const tc = tlCol();
      if (!tc) return '<div class="vuoto">La Timeline usa una colonna Periodo o Data. ' + (ed ? '<button class="btn sm" data-c="addperiodo">Aggiungi colonna Periodo</button>' : '') + '</div>';
      const px = V.tlScala === 'mesi' ? 9 : 30, oggi = U.oggi();
      const rng = (e) => { const v = B.cella(e.id, tc.id); if (!v) return null; if (tc.tipo === 'timeline') return v.da ? { da: v.da, a: v.a || v.da } : null; return { da: v, a: v }; };
      const fil = filtrando(), gr = B.gruppi().map((g) => ({ g, els: visibili(g.id).map((e) => ({ e, r: rng(e) })) })).filter((x) => !fil || x.els.length);
      if (fil && !gr.length) return nessuno();
      const tutte = [].concat.apply([], gr.map((x) => x.els.filter((y) => y.r).map((y) => y.r)));
      let ini = tutte.length ? tutte.map((r) => r.da).sort()[0] : U.piuGiorni(oggi, -7), fin = tutte.length ? tutte.map((r) => r.a).sort().pop() : U.piuGiorni(oggi, 30);
      if (oggi < ini) ini = oggi; if (oggi > fin) fin = oggi;
      ini = U.piuGiorni(ini, -3); fin = U.piuGiorni(fin, V.tlScala === 'mesi' ? 20 : 7);
      const n = giorni(ini, fin) + 1, W = n * px, x = (d) => giorni(ini, d) * px;
      const gg = []; for (let i = 0; i < n; i++) gg.push(U.piuGiorni(ini, i));
      const mesi = []; gg.forEach((d) => { const k = d.slice(0, 7); if (!mesi.length || mesi[mesi.length - 1].k !== k) mesi.push({ k, n: 0 }); mesi[mesi.length - 1].n++; });
      const dow = (d) => (new Date(d + 'T12:00:00').getDay() + 6) % 7;
      const testa = '<div class="tlmesi">' + mesi.map((m) => '<span style="width:' + (m.n * px) + 'px">' + (m.n * px > 70 ? '<i>' + Z.MESI_LUNGHI[+m.k.slice(5) - 1] + ' ' + m.k.slice(0, 4) + '</i>' : '') + '</span>').join('') + '</div><div class="tlgg">' +
        gg.map((d) => '<span class="' + (dow(d) > 4 ? 'fe' : '') + (d === oggi ? ' og' : '') + '" style="width:' + px + 'px">' + (px >= 30 || dow(d) === 0 ? +d.slice(8) : '') + '</span>').join('') + '</div>';
      const barra = (e, r, g) => { const f = B.fatto(e.id), w = Math.max(px, (giorni(r.da, r.a) + 1) * px); const rit = !f && r.a < oggi; return '<button class="tlb' + (f ? ' fatta' : rit ? ' rit' : '') + '" data-c="apri" data-el="' + esc(e.id) + '" style="left:' + x(r.da) + 'px;width:' + w + 'px;--gc:' + Z.colore(g.colore, Z.COLORI[2]) + '" title="' + esc(e.nome + ': ' + Z.intervallo(r.da, r.a) + (rit ? ' - in ritardo' : '')) + '"><span>' + esc(w > 90 ? e.nome : '') + '</span></button>' + (w <= 90 ? '<span class="tlfuori" style="left:' + (x(r.da) + w + 6) + 'px">' + esc(e.nome) + '</span>' : ''); };
      return '<div class="tlv" style="width:calc(var(--tll) + ' + W + 'px);--px:' + px + 'px"><span class="tloggi" data-x="' + x(oggi) + '" style="left:calc(var(--tll) + ' + (x(oggi) + px / 2) + 'px)" title="Oggi"></span>' +
        '<div class="tlr tlh"><div class="tll"></div><div class="tlt" style="width:' + W + 'px">' + testa + '</div></div>' +
        gr.map(({ g, els }) => '<div class="tlr tlg" style="--gc:' + Z.colore(g.colore) + '"><div class="tll"><b>' + esc(g.nome) + '</b><small>' + Z.barra((B.calc.gruppi[g.id] || {}).percentuale || 0) + '</small></div><div class="tlt" style="width:' + W + 'px"></div></div>' +
          els.map(({ e, r }) => '<div class="tlr"><div class="tll"><button class="tln" data-c="apri" data-el="' + esc(e.id) + '">' + esc(e.nome || 'Senza nome') + '</button>' + (r ? '' : '<small class="muted">senza ' + esc(tc.nome.toLowerCase()) + '</small>') + '</div><div class="tlt" style="width:' + W + 'px">' + (r ? barra(e, r, g) : '') + '</div></div>').join('')).join('') + '</div>';
    }

    /* ---------- selezione multipla e azioni di massa ---------- */
    function massa() {
      const el = U.$('#zmassa', root); if (N.Assistente) N.Assistente.ambito(); /* il pannello aperto segue la selezione */
      for (const id of Array.from(selez)) { const e = B.dati.elementi[id]; if (!e || e.eliminato) selez.delete(id); }
      if (!selez.size) { el.classList.remove('on'); el.innerHTML = ''; return; }
      el.classList.add('on');
      el.innerHTML = '<span class="mn"><b>' + selez.size + '</b> ' + (selez.size === 1 ? 'selezionato' : 'selezionati') + '</span>' +
        (ed ? '<button class="mb" data-pop data-m="stato">' + ico('check') + 'Stato</button><button class="mb" data-pop data-m="persona">' + ico('user') + 'Owner</button><button class="mb" data-pop data-m="sposta">' + ico('chev') + 'Sposta</button><button class="mb" data-m="duplica">' + ico('copy') + 'Duplica</button><button class="mb rosso" data-m="elimina">' + ico('trash') + 'Elimina</button>' : '') +
        (P.esporta ? '<button class="mb" data-m="csv">' + ico('down') + 'CSV</button>' : '') + I('selezione') + '<button class="ib0" data-m="via" aria-label="Annulla la selezione">' + ico('x') + '</button>';
    }
    /* assistente: il pannello è del nucleo, qui ci sono il pulsante e ciò che gli serve della board */
    const apriAss = (b) => shell.apriAssistente(b, () => Z.assistente({ B, doc, ed, titolo: () => info.titolo, scelti: () => Array.from(selez), ordinata: () => !!V.ordine, apri: (l) => { l.forEach((id) => { V.aperti[id] = true; }); salvaV(); } }));
    function azioneMassa(b) {
      const ids = Array.from(selez), k = b.dataset.m;
      if (k === 'via') { selez.clear(); return disegnaCorpo(); }
      if (k === 'csv' ? !P.esporta : !ed) return;
      if (k === 'stato') { const st = statoCol(); if (!st) return UI.toast('Nessuna colonna Stato'); return UI.menu(b, (st.opzioni || []).map((o) => ({ testo: o.nome, fai: () => { B.invia(ids.map((id) => ({ t: 'cella', el: id, col: st.id, v: o.id }))); } })).concat(['-', { testo: 'Nessuno', fai: () => B.invia(ids.map((id) => ({ t: 'cella', el: id, col: st.id, v: null }))) }]), { destra: false }); }
      if (k === 'persona') {
        const pc = B.colonne().find((c) => c.tipo === 'persona'); if (!pc) return UI.toast('Nessuna colonna Owner');
        return UI.menu(b, ctx.membri().map((m) => ({ testo: m.nome, fai: () => { const tutti = ids.every((id) => (B.cella(id, pc.id) || []).includes(m.utente)); B.invia(ids.map((id) => { const s = new Set(B.cella(id, pc.id) || []); if (tutti) s.delete(m.utente); else s.add(m.utente); return { t: 'cella', el: id, col: pc.id, v: s.size ? Array.from(s) : null }; })); UI.toast(tutti ? m.nome + ' tolto' : m.nome + ' assegnato'); } })), { destra: false });
      }
      if (k === 'sposta') return UI.menu(b, B.gruppi().map((g) => ({ testo: g.nome, fai: () => { const ops = []; ids.map((id) => B.dati.elementi[id]).filter((e) => !e.padre).forEach((e) => { ops.push({ t: 'agg', tab: 'elementi', id: e.id, dati: { gruppo: g.id, ordine: B.prossimoOrdine('elementi', (x) => x.gruppo === g.id) + ops.length } }); B.figli(e.id).forEach((f) => ops.push({ t: 'agg', tab: 'elementi', id: f.id, dati: { gruppo: g.id } })); }); B.invia(ops); selez.clear(); UI.toast('Spostati in ' + g.nome); } })), { destra: false });
      if (k === 'duplica') { ids.filter((id) => !B.dati.elementi[id].padre).forEach(duplica); selez.clear(); return UI.toast('Elementi duplicati'); }
      if (k === 'elimina') { const tutti = new Set(ids); ids.forEach((id) => B.figli(id).forEach((f) => tutti.add(f.id))); selez.clear(); return elimina('elementi', Array.from(tutti), tutti.size + ' eliminati'); }
      if (k === 'csv') return Z.csv.esporta(B, ctx, doc, null, new Set(ids));
    }

    /* ---------- editor delle celle (anche dal pannello di dettaglio) ---------- */
    function salvaCella(el, col, v) { B.invia({ t: 'cella', el, col, v }); }
    function modifica(td, bersaglio) {
      const el = td.dataset.el, c = colPer(td.dataset.col); if (!c || !ed) return;
      const v = B.cella(el, c.id), tipo = T()[c.tipo].editor;
      if (!tipo) return UI.toast('Calcolato dallo stato dei sotto-elementi');
      if (tipo === 'toggle') return salvaCella(el, c.id, !v);
      if (tipo === 'stelle') { const s = bersaglio && bersaglio.closest('[data-stella]'); if (!s) return; const n = +s.dataset.stella; return salvaCella(el, c.id, n === v ? null : n); }
      if (tipo === 'input') {
        const val = c.tipo === 'numero' ? (v == null ? '' : String(v).replace('.', ',')) : (v || '');
        td.innerHTML = '<input class="cin' + (c.tipo === 'numero' ? ' mono' : '') + '"' + (c.tipo === 'numero' ? ' inputmode="decimal"' : '') + ' value="' + esc(val) + '">';
        const i = td.querySelector('input'); i.focus(); i.select();
        let fatto = false;
        const fine = (salva) => { if (fatto) return; fatto = true; if (salva) { let nv = c.tipo === 'numero' ? U.leggiNum(i.value) : i.value.trim() || null; if (c.tipo === 'numero' && i.value.trim() && nv === null) { UI.toast('Numero non valido'); nv = v; } if (JSON.stringify(nv) !== JSON.stringify(v == null ? null : v)) return salvaCella(el, c.id, nv); } disegnaCorpo(); };
        i.onkeydown = (e) => { if (e.key === 'Enter') fine(true); if (e.key === 'Escape') fine(false); };
        i.onblur = () => fine(true); return;
      }
      if (tipo === 'etichetta') {
        const p = UI.pop(td, '<div class="menu opz">' + (c.opzioni || []).map((o) => '<button data-o="' + esc(o.id) + '"' + (o.id === v ? ' class="on"' : '') + '><span class="et" style="background:' + Z.colore(o.colore) + '">' + esc(o.nome) + '</span></button>').join('') + '<button data-o="">Nessuno</button><hr><button data-etichette>' + ico('edit') + 'Modifica etichette</button></div>');
        p.onclick = (e) => { const b = e.target.closest('[data-o]'); if (b) { UI.chiudiPop(); salvaCella(el, c.id, b.dataset.o || null); } if (e.target.closest('[data-etichette]')) { UI.chiudiPop(); etichette(c); } };
        return;
      }
      if (tipo === 'multi' || tipo === 'persone') {
        const lista = tipo === 'multi' ? (c.opzioni || []).map((o) => [o.id, '<span class="tag" style="--tc:' + Z.colore(o.colore) + '">' + esc(o.nome) + '</span>']) : ctx.membri().map((m) => [m.utente, UI.avatar(ctx.profilo(m.utente), 24) + '<span>' + esc(m.nome) + '</span>']);
        const cur = new Set(v || []);
        const p = UI.pop(td, '<div class="menu chk">' + lista.map(([id, h]) => '<label><input type="checkbox" value="' + esc(id) + '"' + (cur.has(id) ? ' checked' : '') + '>' + h + '</label>').join('') + (tipo === 'multi' ? '<hr><button data-etichette>' + ico('edit') + 'Modifica etichette</button>' : '') + '</div>', { noFocus: true });
        p.onchange = () => { const nv = U.$$('input:checked', p).map((x) => x.value); salvaCella(el, c.id, nv.length ? nv : null); };
        p.onclick = (e) => { if (e.target.closest('[data-etichette]')) { UI.chiudiPop(); etichette(c); } };
        return;
      }
      if (tipo === 'data') {
        const p = UI.pop(td, '<div class="pdata"><input type="date" value="' + esc(v || '') + '"><div class="riga"><button class="btn sm" data-oggi>Oggi</button><button class="btn sm link" data-no>Rimuovi</button></div></div>');
        const i = p.querySelector('input');
        i.onchange = () => { if (i.value) { UI.chiudiPop(); salvaCella(el, c.id, i.value); } };
        p.querySelector('[data-oggi]').onclick = () => { UI.chiudiPop(); salvaCella(el, c.id, U.oggi()); };
        p.querySelector('[data-no]').onclick = () => { UI.chiudiPop(); salvaCella(el, c.id, null); };
        return;
      }
      if (tipo === 'periodo') {
        const p = UI.pop(td, '<form class="pdata"><label class="campo"><span>Inizio</span><input type="date" name="da" value="' + esc((v || {}).da || '') + '" required></label><label class="campo"><span>Fine</span><input type="date" name="a" value="' + esc((v || {}).a || '') + '"></label><div class="riga"><button class="btn sm pri">Salva</button><button type="button" class="btn sm link" data-no>Rimuovi</button></div></form>');
        const f = p.querySelector('form');
        f.onsubmit = (e) => { e.preventDefault(); const da = f.da.value, a = f.a.value || da; UI.chiudiPop(); salvaCella(el, c.id, da <= a ? { da, a } : { da: a, a: da }); };
        p.querySelector('[data-no]').onclick = () => { UI.chiudiPop(); salvaCella(el, c.id, null); };
        return;
      }
      if (tipo === 'link') {
        const p = UI.pop(td, '<form class="plink"><label class="campo"><span>Indirizzo</span><input name="url" value="' + esc((v || {}).url || '') + '" placeholder="https://"></label><label class="campo"><span>Testo da mostrare</span><input name="testo" value="' + esc((v || {}).testo || '') + '"></label><div class="riga"><button class="btn sm pri">Salva</button><button type="button" class="btn sm link" data-no>Rimuovi</button></div></form>');
        const f = p.querySelector('form');
        f.onsubmit = (e) => { e.preventDefault(); UI.chiudiPop(); salvaCella(el, c.id, f.url.value.trim() ? { url: f.url.value.trim(), testo: f.testo.value.trim() } : null); };
        p.querySelector('[data-no]').onclick = () => { UI.chiudiPop(); salvaCella(el, c.id, null); };
      }
    }
    function modificaNome(span) {
      const tr = span.closest('[data-el]'), e = B.dati.elementi[tr.dataset.el];
      if (!ed) return apri(e.id);
      span.outerHTML = '<input class="cin nin" value="' + esc(e.nome || '') + '">';
      const i = U.$('.nin', tr); i.focus(); i.select(); let f = false;
      const fine = (s) => { if (f) return; f = true; if (s && i.value.trim() && i.value.trim() !== e.nome) return B.invia({ t: 'agg', tab: 'elementi', id: e.id, dati: { nome: i.value.trim() } }); disegnaCorpo(); };
      i.onkeydown = (ev) => { if (ev.key === 'Enter') fine(true); if (ev.key === 'Escape') fine(false); }; i.onblur = () => fine(true);
    }
    /* etichette di Stato ed Etichette: nome, colore, "conta come completato" (solo Stato) */
    function etichette(c) {
      let o = U.clone(c.opzioni || []); const st = c.tipo === 'stato';
      const w = UI.modale('<h2>Etichette di "' + esc(c.nome) + '" ' + (st ? I('avanzamento') : '') + '</h2>' + (st ? '<p class="muted small">Spunta le etichette che contano come completato: servono all\'avanzamento e a Meridian.</p>' : '') + '<div id="elist"></div><button class="btn sm" data-add>' + ico('plus') + 'Aggiungi etichetta</button><div class="azioni"><button class="btn" data-x>Annulla</button><button class="btn pri" data-salva>Salva</button></div>', { classe: 'stretta' });
      const lista = () => { U.$('#elist', w.el).innerHTML = o.map((x, i) => '<div class="erow"><button class="sw0" data-col="' + i + '" style="background:' + Z.colore(x.colore) + '" title="Cambia colore"></button><input data-n="' + i + '" value="' + esc(x.nome) + '">' + (st ? '<label class="efatto" title="Conta come completato"><input type="checkbox" data-f="' + i + '"' + (x.fatto ? ' checked' : '') + '>' + ico('check') + '</label>' : '') + '<button class="ib0" data-del="' + i + '">' + ico('trash') + '</button></div>').join(''); };
      lista();
      w.el.addEventListener('input', (e) => { const i = e.target.dataset.n; if (i !== undefined) o[+i].nome = e.target.value; });
      w.el.addEventListener('change', (e) => { const i = e.target.dataset.f; if (i !== undefined) o[+i].fatto = e.target.checked; });
      w.el.addEventListener('click', (e) => {
        const cb = e.target.closest('[data-col]'), d = e.target.closest('[data-del]');
        if (cb) { const x = o[+cb.dataset.col]; x.colore = Z.COLORI[(Z.COLORI.indexOf(x.colore) + 1) % Z.COLORI.length]; lista(); }
        if (d) { o.splice(+d.dataset.del, 1); lista(); }
        if (e.target.closest('[data-add]')) { o.push({ id: U.uid(), nome: 'Nuova', colore: Z.COLORI[o.length % Z.COLORI.length] }); lista(); }
        if (e.target.closest('[data-salva]')) {
          o = o.filter((x) => x.nome.trim()); const prima = c.opzioni || [], tolte = prima.filter((x) => !o.some((y) => y.id === x.id)).map((x) => x.id);
          const orfani = tolte.length ? Object.keys(B.calc.elementi).filter((id) => [].concat(B.cella(id, c.id) || []).some((v) => tolte.includes(v))).length : 0;
          B.invia({ t: 'agg', tab: 'colonne', id: c.id, dati: { opzioni: o } }); w.chiudi();
          if (orfani) UI.toast((orfani === 1 ? '1 elemento resta' : orfani + ' elementi restano') + ' senza l\'etichetta tolta', '', { testo: 'Annulla', fai: () => B.invia({ t: 'agg', tab: 'colonne', id: c.id, dati: { opzioni: prima } }) });
        }
      });
    }

    /* ---------- azioni ---------- */
    function nuovoElemento(gruppo, nome, extra, padre) {
      const g = padre ? B.dati.elementi[padre].gruppo : gruppo || (B.gruppi()[0] || {}).id;
      if (!g) { UI.toast('Crea prima un gruppo'); return null; }
      const id = U.uid(), dati = { id, gruppo: g, nome: nome || (padre ? 'Nuovo sotto-elemento' : 'Nuovo elemento'), descrizione: '', ordine: padre ? B.prossimoOrdine('elementi', (e) => e.padre === padre) : B.prossimoOrdine('elementi', (e) => e.gruppo === g && !e.padre) };
      if (padre) dati.padre = padre;
      B.invia([{ t: 'crea', tab: 'elementi', dati }].concat(extra ? extra(id) : []));
      return id;
    }
    function duplica(id) {
      const e0 = B.dati.elementi[id]; if (!e0) return null;
      const copia = (x, nid, padre) => [{ t: 'crea', tab: 'elementi', dati: Object.assign({ id: nid, gruppo: x.gruppo, nome: x.nome + (padre ? '' : ' (copia)'), descrizione: x.descrizione || '', ordine: x.ordine + 0.01 }, padre ? { padre } : (x.padre ? { padre: x.padre } : {})) }]
        .concat(B.colonne().filter((c) => B.cella(x.id, c.id) != null).map((c) => ({ t: 'cella', el: nid, col: c.id, v: B.cella(x.id, c.id), base: 0 })));
      const nid = U.uid(); let ops = copia(e0, nid);
      if (!e0.padre) B.figli(id).forEach((f) => { ops = ops.concat(copia(f, U.uid(), nid)); });
      B.invia(ops); return nid;
    }
    function nuovaColonna(tipo) {
      const id = U.uid(), dati = { id, nome: T()[tipo].nome, tipo, ordine: B.prossimoOrdine('colonne') };
      if (tipo === 'stato') dati.opzioni = Z.statoPredefinito().map((o) => Object.assign({}, o, { id: U.uid() }));
      if (tipo === 'dropdown') dati.opzioni = [{ id: U.uid(), nome: 'Opzione 1', colore: Z.COLORI[4] }, { id: U.uid(), nome: 'Opzione 2', colore: Z.COLORI[5] }];
      B.invia({ t: 'crea', tab: 'colonne', dati }); return id;
    }
    function elimina(tab, ids, testo) {
      const ora = U.ora();
      B.invia(ids.map((id) => ({ t: 'agg', tab, id, dati: { eliminato: ora } })));
      UI.toast(testo, '', { testo: 'Annulla', fai: () => B.invia(ids.map((id) => ({ t: 'agg', tab, id, dati: { eliminato: null } }))) });
    }
    function menuColonna(th) {
      const c = colPer(th.dataset.hcol), cols = B.colonne(), i = cols.indexOf(c);
      const ord = (dir) => { V.ordine = { col: c.id, dir }; V.vistaId = null; salvaV(); disegna(); };
      const voci = [{ testo: 'Ordina crescente', ico: 'down', fai: () => ord(1) }, { testo: 'Ordina decrescente', ico: 'up', fai: () => ord(-1) }, { testo: 'Filtra per questa colonna', ico: 'filter', fai: () => aggiungiFiltro(c) }, { testo: 'Nascondi in questa vista', ico: 'grid', fai: () => { V.nascoste.push(c.id); V.vistaId = null; salvaV(); disegna(); } }];
      if (ed) {
        voci.push('-', { testo: 'Rinomina', ico: 'edit', fai: async () => { const n = await UI.chiedi('Rinomina colonna', c.nome); if (n && n.trim()) B.invia({ t: 'agg', tab: 'colonne', id: c.id, dati: { nome: n.trim() } }); } });
        voci.push({ testo: 'Descrizione', ico: 'info', fai: async () => { const n = await UI.chiedi('Descrizione della colonna', c.descrizione || '', 'Compare passando sul titolo'); if (n !== null) B.invia({ t: 'agg', tab: 'colonne', id: c.id, dati: { descrizione: n.trim() } }); } });
        if (c.tipo === 'stato' || c.tipo === 'dropdown') voci.push({ testo: 'Modifica etichette', ico: 'edit', fai: () => etichette(c) });
        if (c.tipo === 'numero') voci.push({ testo: 'Unità di misura' + (c.unita ? ' (' + c.unita + ')' : ''), ico: 'edit', fai: async () => { const n = await UI.chiedi('Unità di misura', c.unita || '', 'Es. €, h, kg'); if (n !== null) B.invia({ t: 'agg', tab: 'colonne', id: c.id, dati: { unita: n.trim() } }); } });
        const scambia = (j) => { const a = cols[i], b = cols[j]; B.invia([{ t: 'agg', tab: 'colonne', id: a.id, dati: { ordine: b.ordine } }, { t: 'agg', tab: 'colonne', id: b.id, dati: { ordine: a.ordine } }]); };
        if (i > 0) voci.push({ testo: 'Sposta a sinistra', ico: 'alignL', fai: () => scambia(i - 1) });
        if (i < cols.length - 1) voci.push({ testo: 'Sposta a destra', ico: 'alignR', fai: () => scambia(i + 1) });
        voci.push('-', { testo: 'Elimina colonna', ico: 'trash', pericolo: true, fai: () => elimina('colonne', [c.id], 'Colonna eliminata') });
      }
      UI.menu(th, voci, { destra: false });
    }
    function menuGruppo(b) {
      const g = B.dati.gruppi[b.closest('[data-g]').dataset.g];
      UI.menu(b, [
        { testo: 'Rinomina', ico: 'edit', fai: async () => { const n = await UI.chiedi('Rinomina gruppo', g.nome); if (n && n.trim()) B.invia({ t: 'agg', tab: 'gruppi', id: g.id, dati: { nome: n.trim() } }); } },
        { testo: 'Cambia colore', ico: 'star', fai: () => B.invia({ t: 'agg', tab: 'gruppi', id: g.id, dati: { colore: Z.COLORI[(Z.COLORI.indexOf(g.colore) + 1) % Z.COLORI.length] } }) },
        { testo: 'Seleziona tutti gli elementi', ico: 'check', fai: () => { visibili(g.id).forEach((e) => selez.add(e.id)); disegnaCorpo(); } },
        '-', { testo: 'Elimina gruppo', ico: 'trash', pericolo: true, fai: () => elimina('gruppi', [g.id], 'Gruppo eliminato') }
      ]);
    }
    function aggiungiGruppo() { const id = U.uid(); B.invia({ t: 'crea', tab: 'gruppi', dati: { id, nome: 'Nuovo gruppo', colore: Z.COLORI[(B.gruppi().length + 4) % Z.COLORI.length], ordine: B.prossimoOrdine('gruppi') } }); return id; }
    function menuAddCol(b) { UI.menu(b, Z.TIPI.map((t) => ({ testo: T()[t].nome, ico: T()[t].ico, fai: () => nuovaColonna(t) }))); }

    /* filtri, persone, colonne nascoste, ordinamenti */
    function aggiungiFiltro(c) { const op = Z.OPERATORI[c.tipo][0][0]; V.filtri.push({ col: c.id, op, val: c.tipo === 'stato' || c.tipo === 'dropdown' ? ((c.opzioni || [])[0] || {}).id : c.tipo === 'persona' ? primaPersona() : c.tipo === 'data' ? U.oggi() : '' }); V.vistaId = null; salvaV(); disegna(); }
    function popFiltri(b) {
      const cols = B.colonne();
      const valIn = (f, c, i) => {
        if (Z.SENZA_VALORE.includes(f.op)) return '';
        if (c.tipo === 'stato' || c.tipo === 'dropdown') return '<select data-fv="' + i + '">' + (c.opzioni || []).map((o) => '<option value="' + esc(o.id) + '"' + (o.id === f.val ? ' selected' : '') + '>' + esc(o.nome) + '</option>').join('') + '</select>';
        if (c.tipo === 'persona') return '<select data-fv="' + i + '">' + (osp ? '' : '<option value="io">Me</option>') + ctx.membri().map((m) => '<option value="' + esc(m.utente) + '"' + (m.utente === f.val ? ' selected' : '') + '>' + esc(m.nome) + '</option>').join('') + '</select>';
        if (c.tipo === 'data') return '<input type="date" data-fv="' + i + '" value="' + esc(f.val || '') + '">';
        return '<input data-fv="' + i + '" value="' + esc(f.val || '') + '" placeholder="valore">';
      };
      const html = () => '<div class="pfiltri"><p class="ey">Filtri</p>' + (V.filtri.length ? '' : '<p class="muted small">Nessun filtro attivo.</p>') + V.filtri.map((f, i) => { const c = colPer(f.col); return '<div class="frow"><select data-fc="' + i + '">' + cols.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === f.col ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('') + '</select><select data-fo="' + i + '">' + Z.OPERATORI[c.tipo].map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === f.op ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' + valIn(f, c, i) + '<button class="ib0" data-fx="' + i + '">' + ico('x') + '</button></div>'; }).join('') +
        '<div class="riga"><button class="btn sm" data-fadd>' + ico('plus') + 'Aggiungi filtro</button></div></div>';
      const p = UI.pop(b, html(), { noFocus: true });
      const rifai = () => { p.innerHTML = html(); salvaV(); barra(); disegnaCorpo(); };
      p.addEventListener('change', (e) => {
        const t = e.target, d = t.dataset;
        if (d.fc !== undefined) { const c = colPer(t.value); V.filtri[+d.fc] = { col: c.id, op: Z.OPERATORI[c.tipo][0][0], val: c.tipo === 'stato' || c.tipo === 'dropdown' ? ((c.opzioni || [])[0] || {}).id : c.tipo === 'persona' ? primaPersona() : '' }; }
        if (d.fo !== undefined) V.filtri[+d.fo].op = t.value;
        if (d.fv !== undefined) V.filtri[+d.fv].val = t.value;
        V.vistaId = null; rifai();
      });
      p.addEventListener('click', (e) => {
        if (e.target.closest('[data-fadd]')) { V.filtri.push({ col: cols[0].id, op: Z.OPERATORI[cols[0].tipo][0][0], val: '' }); rifai(); }
        const x = e.target.closest('[data-fx]'); if (x) { V.filtri.splice(+x.dataset.fx, 1); rifai(); }
      });
    }
    function popPersone(b) {
      const html = () => '<div class="ppers"><p class="ey">Mostra gli elementi di</p><div class="pavs">' + ctx.membri().map((m) => '<button class="pavb' + (V.persone.includes(m.utente) ? ' on' : '') + '" data-p="' + esc(m.utente) + '" title="' + esc(m.nome) + '">' + UI.avatar(ctx.profilo(m.utente), 34) + '<small>' + esc(m.nome.split(' ')[0]) + '</small></button>').join('') + '</div>' + (V.persone.length ? '<button class="btn sm link" data-pno>Tutti</button>' : '') + '</div>';
      const p = UI.pop(b, html(), { noFocus: true, destra: false });
      p.addEventListener('click', (e) => {
        const x = e.target.closest('[data-p]'); if (x) { const id = x.dataset.p; V.persone = V.persone.includes(id) ? V.persone.filter((y) => y !== id) : V.persone.concat(id); }
        if (e.target.closest('[data-pno]')) V.persone = [];
        if (x || e.target.closest('[data-pno]')) { V.vistaId = null; salvaV(); p.innerHTML = html(); barra(); disegnaCorpo(); }
      });
    }
    function popNascondi(b) {
      const html = () => '<div class="menu chk"><p class="ey">Colonne visibili</p>' + B.colonne().map((c) => '<label><input type="checkbox" value="' + esc(c.id) + '"' + (V.nascoste.includes(c.id) ? '' : ' checked') + '>' + ico(T()[c.tipo].ico) + '<span>' + esc(c.nome) + '</span></label>').join('') + (V.nascoste.length ? '<hr><button data-tutte>Mostra tutte</button>' : '') + '</div>';
      const p = UI.pop(b, html(), { noFocus: true, destra: false });
      p.addEventListener('change', () => { V.nascoste = U.$$('input:not(:checked)', p).map((x) => x.value); V.vistaId = null; salvaV(); barra(); disegnaCorpo(); });
      p.addEventListener('click', (e) => { if (e.target.closest('[data-tutte]')) { V.nascoste = []; salvaV(); p.innerHTML = html(); barra(); disegnaCorpo(); } });
    }
    function popOrdina(b) {
      const o = V.ordine || {};
      UI.menu(b, [{ testo: 'Ordine manuale', attiva: !V.ordine, fai: () => { V.ordine = null; salvaV(); disegna(); } }, '-', { testo: 'Nome', attiva: o.col === 'nome', fai: () => { V.ordine = { col: 'nome', dir: o.col === 'nome' ? -o.dir : 1 }; salvaV(); disegna(); } }]
        .concat(B.colonne().map((c) => ({ testo: c.nome + (o.col === c.id ? (o.dir > 0 ? ' (crescente)' : ' (decrescente)') : ''), attiva: o.col === c.id, fai: () => { V.ordine = { col: c.id, dir: o.col === c.id ? -o.dir : 1 }; V.vistaId = null; salvaV(); disegna(); } }))));
    }
    async function salvaVista() {
      if (osp) return;
      const n = await UI.chiedi('Salva vista', '', 'Nome della vista (filtri, ordine e colonne attuali)'); if (!n || !n.trim()) return;
      const v = { id: U.uid(), board: doc.id, nome: n.trim(), tipo: V.tipo, filtri: U.clone(V.filtri), ordine: V.ordine, kanbanCol: V.kanbanCol, calCol: V.calCol, tlCol: V.tlCol, tlScala: V.tlScala, cerca: V.cerca, nascoste: V.nascoste.slice(), persone: V.persone.slice(), ritardo: !!V.ritardo };
      await D.zeno.salvaVista(v); viste = await D.zeno.viste(doc.id); V.vistaId = v.id; salvaV(); schede(); UI.toast('Vista salvata');
    }
    function menuBoard(b) {
      const voci = [];
      if (ed) voci.push({ testo: 'Aggiungi gruppo', ico: 'plus', fai: aggiungiGruppo }, { testo: 'Aggiungi colonna', ico: 'plus', fai: () => menuAddCol(b) });
      if (lav.attiva) { const g = lav.di(''); if (g || ed) voci.push({ testo: g ? (g.lavagna.ruolo ? 'Apri lavagna' : 'Lavagna: chiedi accesso') : 'Crea lavagna', ico: 'link', fai: () => (g ? lav.apri(g, b) : lav.crea('', info.titolo, b)) }); }
      if (P.esporta) voci.push('-', { testo: 'Esporta CSV (vista corrente)', ico: 'down', fai: () => Z.csv.esporta(B, ctx, doc, visibili) }, { testo: 'Esporta CSV (tutta la board)', ico: 'down', fai: () => Z.csv.esporta(B, ctx, doc, null) },
        { testo: 'Scadenze nel calendario (.ics)', ico: 'cal', fai: () => Z.ics.esporta(Z.ics.dellaBoard(B, ctx, doc, visibili), doc.titolo) });
      if (ed) voci.push({ testo: 'Importa CSV', ico: 'up', fai: () => Z.csv.importa(B, ctx) }, '-', { testo: 'Cestino della board', ico: 'trash', fai: cestino });
      if (B.nonInviate.length) voci.push({ testo: 'Modifiche non inviate (' + B.nonInviate.length + ')', ico: 'alert', fai: nonInviate });
      if (voci.length) UI.menu(b, voci);
    }
    /* log attività della board: chi ha cambiato cosa, dallo storico. Lo vede chi è nel documento, non chi legge con un link */
    function attivita() {
      if (osp) return;
      const l = B.dati.storico.slice().reverse().slice(0, 150);
      const w = UI.modale('<h2>Log attività ' + I('log') + '</h2><p class="muted small">Ogni modifica di nomi e celle, dalla più recente; si conserva per 90 giorni.</p>' + (l.length ? '<div class="att">' + l.map((s) => { const c = s.col === 'nome' ? null : colPer(s.col), e = B.dati.elementi[s.el]; return '<button class="arow" data-ap="' + esc(s.el) + '">' + UI.avatar(ctx.profilo(s.da), 28) + '<span class="atx"><span><b>' + esc(ctx.nome(s.da)) + '</b> ha cambiato <b>' + esc(s.col === 'nome' ? 'il nome' : c ? c.nome : 'una colonna eliminata') + '</b> di <b>' + esc(e ? e.nome : 'un elemento eliminato') + '</b></span><small><span class="prima">' + esc(tv(s.prima, c)) + '</span> ' + ico('chev') + ' ' + esc(tv(s.dopo, c)) + '</small></span><small class="muted">' + esc(U.fa(s.il)) + '</small></button>'; }).join('') + '</div>' : '<p class="muted">Nessuna modifica registrata negli ultimi 90 giorni.</p>'), { classe: 'media' });
      w.el.onclick = (e) => { const r = e.target.closest('[data-ap]'); if (r && B.dati.elementi[r.dataset.ap] && !B.dati.elementi[r.dataset.ap].eliminato) { w.chiudi(); apri(r.dataset.ap); } };
    }
    /* cestino della board: elementi, gruppi e colonne eliminati si recuperano anche dopo l'avviso con "Annulla" */
    function cestino() {
      const dopo = (a, b) => String(b.eliminato).localeCompare(String(a.eliminato));
      const gr = Object.values(B.dati.gruppi).filter((g) => g.eliminato).sort(dopo), co = Object.values(B.dati.colonne).filter((c) => c.eliminato).sort(dopo);
      const el = Object.values(B.dati.elementi).filter((e) => e.eliminato).sort(dopo);
      const riga = (tab, x, nome, nota) => '<div class="prow"><span class="ptx"><b>' + esc(nome) + '</b><small class="muted">' + esc(nota) + (nota ? ', ' : '') + 'eliminato ' + esc(U.fa(x.eliminato)) + '</small></span><button class="btn sm" data-r="' + esc(x.id) + '" data-tab="' + tab + '">' + ico('undo') + 'Ripristina</button></div>';
      const figliDi = (g) => Object.values(B.dati.elementi).filter((e) => e.gruppo === g.id && !e.eliminato && !e.padre).length;
      const w = UI.modale('<h2>Cestino della board ' + I('cestino') + '</h2>' + (gr.length + co.length + el.length ? '<div class="plist2">' +
        gr.map((g) => riga('gruppi', g, g.nome, 'gruppo con ' + (figliDi(g) === 1 ? '1 elemento' : figliDi(g) + ' elementi'))).join('') +
        co.map((c) => riga('colonne', c, c.nome, 'colonna ' + T()[c.tipo].nome)).join('') +
        el.map((e) => riga('elementi', e, e.nome || 'Senza nome', e.padre ? 'sotto-elemento' : '')).join('') + '</div>' : '<p class="muted">Il cestino è vuoto: qui trovi elementi, gruppi e colonne eliminati.</p>'), { classe: 'stretta' });
      w.el.onclick = (e) => {
        const r = e.target.closest('[data-r]'); if (!r) return;
        const tab = r.dataset.tab, x = B.dati[tab][r.dataset.r], ops = [{ t: 'agg', tab, id: x.id, dati: { eliminato: null } }];
        if (tab === 'elementi') {
          if ((B.dati.gruppi[x.gruppo] || {}).eliminato) ops.push({ t: 'agg', tab: 'gruppi', id: x.gruppo, dati: { eliminato: null } });
          if (x.padre && (B.dati.elementi[x.padre] || {}).eliminato) ops.push({ t: 'agg', tab: 'elementi', id: x.padre, dati: { eliminato: null } });
        }
        B.invia(ops); r.closest('.prow').remove(); UI.toast('Ripristinato');
      };
    }
    function nonInviate() {
      const w = UI.modale('<h2>Modifiche non inviate</h2><p class="muted">Il server le ha rifiutate. Puoi riprovare (per esempio dopo che un Admin ti ha ridato il ruolo) oppure scartarle.</p><div class="plist2">' + B.nonInviate.map((x) => '<div class="prow"><span class="ptx"><b>' + esc(descriviOp(x.op)) + '</b><small class="muted">' + esc(x.motivo) + '</small></span></div>').join('') + '</div><div class="azioni"><button class="btn" data-scarta>Scarta tutte</button><button class="btn pri" data-riprova>Riprova</button></div>', { classe: 'stretta' });
      w.el.onclick = (e) => {
        if (e.target.closest('[data-scarta]')) { B.nonInviate = []; w.chiudi(); B.carica().then(disegna); }
        if (e.target.closest('[data-riprova]')) { const ops = B.nonInviate.map((x) => x.op); B.nonInviate = []; w.chiudi(); B.invia(ops); }
      };
    }
    function descriviOp(op) {
      if (op.t === 'cella') { const c = colPer(op.col), e = B.dati.elementi[op.el]; return (c ? c.nome : 'Cella') + ' di "' + (e ? e.nome : '?') + '"'; }
      return ({ crea: 'Nuovo ', agg: 'Modifica di ' }[op.t] || '') + ({ elementi: 'elemento', gruppi: 'gruppo', colonne: 'colonna', commenti: 'commento', allegati: 'allegato' }[op.tab] || op.tab);
    }
    async function rinominaBoard() { const t = await UI.chiedi('Rinomina board', info.titolo, 'Titolo'); if (!t || !t.trim()) return; try { await D.documenti.rinomina(doc.id, t); info = Object.assign({}, info, { titolo: t.trim() }); shell.doc.titolo = t.trim(); intestazione(); } catch (e) { UI.errore(e); } }
    async function descriviBoard() { const t = await UI.chiedi('Descrizione della board', info.descrizione || '', 'A cosa serve questa board'); if (t === null) return; try { await D.documenti.descrivi(doc.id, t); info = Object.assign({}, info, { descrizione: t.trim() }); intestazione(); } catch (e) { UI.errore(e); } }
    function cambiaMese(n) { const m = V.mese || U.oggi().slice(0, 7); const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); V.mese = n === 0 ? null : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); salvaV(); disegnaCorpo(); }

    /* ---------- eventi ---------- */
    /* comandi che scrivono nella board: valgono solo per chi la modifica, anche se qualcosa li facesse arrivare fin qui */
    const SOLO_ED = ['nuovo', 'nuovomenu', 'addgruppo', 'addcol', 'addstato', 'adddata', 'addperiodo', 'gmenu', 'kadd'];
    root.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-lk]') || t.closest('input[type=checkbox]')) return;
      const lg = t.closest('[data-lega]'); if (lg) return lav.clicStriscia(lg);
      const mb = t.closest('[data-m]'); if (mb) return azioneMassa(mb);
      if (t.closest('[data-nopers]')) { V.persone = []; salvaV(); return disegna(); }
      if (t.closest('[data-noritardo]')) { V.ritardo = false; V.vistaId = null; salvaV(); return disegna(); }
      const df = t.closest('[data-delf]'); if (df) { V.filtri.splice(+df.dataset.delf, 1); V.vistaId = null; salvaV(); return disegna(); }
      const dv = t.closest('[data-delvista]'); if (dv) {
        e.stopPropagation(); const vecchia = viste.find((x) => x.id === dv.dataset.delvista);
        D.zeno.eliminaVista(dv.dataset.delvista).then(async () => {
          viste = await D.zeno.viste(doc.id); V.vistaId = null; salvaV(); disegna();
          if (vecchia) UI.toast('Vista "' + vecchia.nome + '" eliminata', '', { testo: 'Annulla', fai: async () => { try { await D.zeno.salvaVista(vecchia); viste = await D.zeno.viste(doc.id); schede(); } catch (er) { UI.errore(er); } } });
        }).catch(UI.errore);
        return;
      }
      const vs = t.closest('[data-vista]'); if (vs) { const v = viste.find((x) => x.id === vs.dataset.vista); Object.assign(V, { tipo: v.tipo, filtri: U.clone(v.filtri || []), ordine: v.ordine, kanbanCol: v.kanbanCol, calCol: v.calCol, tlCol: v.tlCol, tlScala: v.tlScala || 'giorni', cerca: v.cerca || '', nascoste: (v.nascoste || []).slice(), persone: (v.persone || []).slice(), ritardo: !!v.ritardo, vistaId: v.id }); selez.clear(); salvaV(); return disegna(); }
      const th = t.closest('[data-hcol]'); if (th) return menuColonna(th);
      const b = t.closest('[data-c]');
      if (b) {
        const k = b.dataset.c;
        if (!ed && SOLO_ED.includes(k)) return;
        if (k === 'tabella' || k === 'kanban' || k === 'calendario' || k === 'timeline') { V.tipo = k; V.vistaId = null; scorriOggi = k === 'timeline'; salvaV(); return disegna(); }
        if (k === 'addperiodo') { V.tlCol = nuovaColonna('timeline'); salvaV(); return; }
        if (k === 'titolo') return ed && rinominaBoard();
        if (k === 'desc') return ed ? descriviBoard() : b.classList.toggle('tutta');
        if (k === 'ritardo') { V.ritardo = !V.ritardo; V.vistaId = null; salvaV(); return disegna(); }
        if (k === 'notutto') { V.filtri = []; V.persone = []; V.ritardo = false; V.cerca = ''; V.vistaId = null; salvaV(); return disegna(); }
        if (k === 'attivita') return attivita();
        if (k === 'filtri') return popFiltri(b);
        if (k === 'persone') return popPersone(b);
        if (k === 'nascondi') return popNascondi(b);
        if (k === 'ordina') return popOrdina(b);
        if (k === 'nofiltri') { V.filtri = []; V.persone = []; V.ritardo = false; V.vistaId = null; salvaV(); return disegna(); }
        if (k === 'salvavista') return salvaVista();
        if (k === 'menu') return menuBoard(b);
        if (k === 'assistente') return apriAss(b);
        if (k === 'nuovo') { const id = nuovoElemento((B.gruppi()[0] || {}).id); if (id) apri(id); return; }
        if (k === 'nuovomenu') return UI.menu(b, [{ testo: 'Nuovo gruppo', ico: 'plus', fai: aggiungiGruppo }, { testo: 'Nuova colonna', ico: 'plus', fai: () => menuAddCol(b) }, { testo: 'Importa da CSV', ico: 'up', fai: () => Z.csv.importa(B, ctx) }], { destra: false });
        if (k === 'addgruppo') return aggiungiGruppo();
        if (k === 'addcol') return menuAddCol(b);
        if (k === 'addstato') { V.kanbanCol = nuovaColonna('stato'); salvaV(); return; }
        if (k === 'adddata') { V.calCol = nuovaColonna('data'); salvaV(); return; }
        if (k === 'gmenu') return menuGruppo(b);
        if (k === 'chiudi') { const g = b.closest('[data-g]').dataset.g; V.chiusi[g] = !V.chiusi[g]; salvaV(); return disegnaCorpo(); }
        if (k === 'gnome' && ed) { const g = B.dati.gruppi[b.closest('[data-g]').dataset.g]; UI.chiedi('Rinomina gruppo', g.nome).then((n) => { if (n && n.trim()) B.invia({ t: 'agg', tab: 'gruppi', id: g.id, dati: { nome: n.trim() } }); }); return; }
        if (k === 'espandi') { const id = b.closest('[data-el]').dataset.el; V.aperti[id] = !V.aperti[id]; salvaV(); disegnaCorpo(); if (V.aperti[id] && ed && !B.figli(id).length) { const i = U.$('[data-addsub="' + CSS.escape(id) + '"]', root); if (i) i.focus(); } return; }
        if (k === 'nome') return modificaNome(b);
        if (k === 'apri') return apri(b.closest('[data-el]').dataset.el);
        if (k === 'commenti') return apri(b.closest('[data-el]').dataset.el, osp ? null : 'commenti');
        if (k === 'kadd') { const st = statoCol(), cor = b.dataset.corsia; const id = nuovoElemento(null, null, (nid) => [{ t: 'cella', el: nid, col: st.id, v: cor, base: 0 }]); if (id) apri(id); return; }
        if (k === 'meseprec') return cambiaMese(-1);
        if (k === 'mesesucc') return cambiaMese(1);
        if (k === 'meseoggi') return cambiaMese(0);
      }
      const td = t.closest('td.zc'); if (td && corpo.contains(td)) return modifica(td, t);
      const gc = t.closest('.calc[data-giorno]'); if (gc) return popGiorno(gc);
    });
    root.addEventListener('change', (e) => {
      const s = e.target.closest('[data-sel]'), g = e.target.closest('[data-selg]');
      if (!selezione) return;
      if (s) { if (s.checked) selez.add(s.dataset.sel); else selez.delete(s.dataset.sel); s.closest('tr').classList.toggle('scelta', s.checked); massa(); const sez = s.closest('[data-g]'); if (sez) { const all = visibili(sez.dataset.g).every((x) => selez.has(x.id)); const h = U.$('[data-selg]', sez); if (h) h.checked = all; } }
      if (g) { visibili(g.dataset.selg).forEach((x) => { if (g.checked) selez.add(x.id); else selez.delete(x.id); }); disegnaCorpo(); }
    });
    root.addEventListener('keydown', (e) => {
      const i = e.target.closest('[data-addel]'), s = e.target.closest('[data-addsub]');
      if (e.key === 'Enter' && e.target.matches('.calc[data-giorno]')) return popGiorno(e.target);
      if (!ed) return;
      if (i && e.key === 'Enter' && i.value.trim()) { const g = i.dataset.addel; nuovoElemento(g, i.value.trim()); setTimeout(() => { const n = U.$('[data-addel="' + CSS.escape(g) + '"]', root); if (n) n.focus(); }, 30); }
      if (s && e.key === 'Enter' && s.value.trim()) { const p = s.dataset.addsub; nuovoElemento(null, s.value.trim(), null, p); setTimeout(() => { const n = U.$('[data-addsub="' + CSS.escape(p) + '"]', root); if (n) n.focus(); }, 30); }
    });
    /* trascinamento: righe nella tabella (ordine e gruppo), schede tra le corsie del Kanban */
    let trascinato = null;
    root.addEventListener('dragstart', (e) => { const r = ed && e.target.closest('[data-el][draggable]'); if (!r) return; trascinato = r.dataset.el; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', trascinato); } catch (er) { /* */ } r.classList.add('trasc'); });
    root.addEventListener('dragend', () => { trascinato = null; U.$$('.trasc,.sopra', root).forEach((x) => x.classList.remove('trasc', 'sopra')); });
    root.addEventListener('dragover', (e) => { if (!trascinato) return; const z = e.target.closest('tr[data-el]:not(.sub),.kcol'); if (z) { e.preventDefault(); U.$$('.sopra', root).forEach((x) => x.classList.remove('sopra')); z.classList.add('sopra'); } });
    root.addEventListener('drop', (e) => {
      if (!trascinato) return; e.preventDefault();
      const kc = e.target.closest('.kcol');
      if (kc) { const st = statoCol(); B.invia({ t: 'cella', el: trascinato, col: st.id, v: kc.dataset.corsia || null }); return; }
      const tr = e.target.closest('tr[data-el]:not(.sub)'); if (!tr || tr.dataset.el === trascinato) return;
      const dest = B.dati.elementi[tr.dataset.el], lista = B.elementi(dest.gruppo).filter((x) => x.id !== trascinato), i = lista.findIndex((x) => x.id === dest.id);
      const prima = lista[i - 1], ordine = prima ? (prima.ordine + dest.ordine) / 2 : dest.ordine - 1;
      B.invia([{ t: 'agg', tab: 'elementi', id: trascinato, dati: { gruppo: dest.gruppo, ordine } }].concat(B.figli(trascinato).map((f) => ({ t: 'agg', tab: 'elementi', id: f.id, dati: { gruppo: dest.gruppo } }))));
    });

    /* ---------- dettaglio, conflitti, tempo reale ---------- */
    function apri(id, tab) { if (N.Assistente && N.Assistente.aperto() && innerWidth < 1000) N.Assistente.chiudi(); sel = id; Z.dettaglio.apri(B, id, { ctx, lav, modifica, elimina, nuovoElemento, duplica, apri, membri: () => membri, chiudi: () => { sel = null; disegnaCorpo(); } }, tab); disegnaCorpo(); }
    const occupato = () => !!document.querySelector('.pop') || (document.activeElement && document.activeElement.closest && document.activeElement.closest('.zb,.zdet') && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox');
    async function ricarica() {
      if (chiuso) return;
      if (occupato()) { clearTimeout(attesa); attesa = setTimeout(ricarica, 700); return; }
      if (!osp) { await B.carica(); return disegna(); }
      /* ospite: se la board non si legge più (lettura spenta, link ritirato o scaduto) lo si chiede al guscio, che chiude la board
         e mostra la sua schermata; senza rete resta a schermo ciò che c'è */
      try { await B.carica(); } catch (e) { if (chiuso || (e && e.codice === 'rete')) return; if (e && (e.codice === 'link' || e.codice === 'accesso')) return shell.ricontrollaLettura(); throw e; }
      if (!chiuso) disegna();
    }
    B.on((why) => {
      if (why === 'conflitti') Z.dettaglio.conflitti(B, ctx);
      if (why === 'rifiutate') UI.toast('Alcune modifiche sono state rifiutate dal server', 'bad', { testo: 'Vedi', fai: nonInviate });
      if (why === 'locale' || why === 'server') { if (why === 'server' && occupato()) return ricarica(); intestazione(); disegnaCorpo(); }
    });
    const stacca = D.on(async (m) => {
      if (N.Sync.offline) return;
      if (m.cosa === 'zeno' && m.doc === doc.id) ricarica();
      if (m.cosa === 'membri' && m.doc === doc.id) { membri = await leggiMembri(); if (chiuso) return; intestazione(); if (osp) disegnaCorpo(); }
      if (m.cosa === 'documenti' && m.doc === doc.id) { try { info = await D.documenti.apri(doc.id); intestazione(); } catch (er) { /* */ } }
    });
    let eraOffline = N.Sync.offline;
    const suSync = () => { if (eraOffline === N.Sync.offline) return; eraOffline = N.Sync.offline; if (!N.Sync.offline && !chiuso) { B.svuota(); if (!B.coda.length) ricarica(); } };
    N.Sync.on(suSync);
    /* dopo un tratto senza tempo reale gli avvisi degli altri possono essersi persi: la board si rilegge da sola. Se ci sono modifiche
       locali in coda partono prima quelle, e l'invio rilegge alla fine: non si perdono e non partono due volte. Chi sta scrivendo non
       viene interrotto: ricarica() aspetta che abbia finito */
    function riallinea() { if (chiuso || N.Sync.offline) return; if (B.coda.length || B.inviando) B.svuota(); else ricarica(); }
    /* all'apertura la board è letta prima che la connessione sia pronta: se nel frattempo il documento è cambiato, si rilegge */
    async function confronta() { let d = null; try { d = await D.documenti.apri(doc.id); } catch (e) { return; } if (!chiuso && d && d.modificato !== doc.modificato) riallinea(); }
    /* tempo reale della board: con il server è la connessione del documento (la stessa della presenza), che si riapre da sola dopo
       una caduta. In modalità prova gli avvisi passano tra le schede dello stesso browser e non c'è una connessione da seguire */
    const ch = N.Nuvola && N.Nuvola.canale ? N.Nuvola.canale(doc.id) : null; let caduta = false, prima = true;
    const staccaCh = ch ? ch.on((m) => {
      if (chiuso) return;
      if (m.t === 'chiuso') caduta = true;
      else if (m.t === 'aperto') { if (caduta) { caduta = false; prima = false; riallinea(); } else if (prima) { prima = false; confronta(); } }
    }) : null;
    if (ch && ch.aperto) { prima = false; confronta(); }
    /* l'ospite che torna sulla scheda rilegge la board: recupera ciò che è cambiato mentre non guardava e si accorge se il link non
       vale più. Finché resta senza tempo reale (oltre il numero massimo di ospiti collegati la connessione è rifiutata) la rilegge
       a intervalli regolari, solo a scheda visibile */
    let ultimoRitorno = 0;
    const suRitorno = () => { if (chiuso || document.visibilityState !== 'visible' || N.Sync.offline || Date.now() - ultimoRitorno < 5000) return; ultimoRitorno = Date.now(); ricarica(); };
    if (osp) document.addEventListener('visibilitychange', suRitorno);
    const ogni = Math.max(200, +Z.RILETTURA || 30000); /* 30 secondi; le prove lo accorciano con Z.RILETTURA */
    const giro = osp && ch ? setInterval(() => { if (chiuso || ch.aperto || document.visibilityState !== 'visible' || N.Sync.offline || Date.now() - B.lettaIl < ogni / 2) return; ricarica(); }, ogni) : null;
    let larghezza = innerWidth;
    const suRidim = U.debounce(() => { if (chiuso || innerWidth === larghezza) return; larghezza = innerWidth; UI.chiudiPop(); barra(); disegnaCorpo(); }, 200);
    addEventListener('resize', suRidim);
    disegna(); lav.leggi();
    const vai = (id) => { const e0 = B.dati.elementi[id]; if (!e0 || e0.eliminato) return false; if (e0.padre) { V.aperti[e0.padre] = true; disegnaCorpo(); } apri(id); const r = U.$('[data-el="' + CSS.escape(id) + '"]', corpo); if (r) r.scrollIntoView({ block: 'center' }); return true; };
    let daAprire = null; try { daAprire = sessionStorage.getItem('zeno:apriEl'); sessionStorage.removeItem('zeno:apriEl'); } catch (e) { /* */ }
    if (daAprire) vai(daAprire);
    if (B.coda.length) B.svuota();
    return {
      /* un indirizzo che punta a un elemento della board aperta (anche da iris) ne apre il dettaglio */
      vai(id) { if (!vai(id)) UI.toast('Elemento eliminato o non più disponibile'); },
      chiudi() { chiuso = true; nov.segna(); lav.chiudi(); clearTimeout(attesa); UI.chiudiPop(); stacca(); removeEventListener('resize', suRidim); document.removeEventListener('visibilitychange', suRitorno); clearInterval(giro); if (staccaCh) staccaCh(); if (ch) ch.chiudi(); N.Sync.asc = N.Sync.asc.filter((f) => f !== suSync); Z.dettaglio.chiudi(true); N.Sync.imposta({ attesa: 0 }); }
    };
  };
})(window.N = window.N || {});

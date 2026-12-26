/* zeno - import ed export CSV in formato italiano (punti 153, 181): separatore ";", decimali con ",",
   date gg/mm/aaaa, BOM UTF-8 per Excel. I sotto-elementi seguono il loro elemento, con la colonna "Elemento padre".
   In fondo: le scadenze come file .ics, per portarle in un calendario (legame leggero, senza server).
   Esporta chi è nel documento (Admin, Editor, Lettore), importa chi lo modifica; chi legge con un link né l'uno né l'altro. */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, esc = U.esc;
  const Z = N.Z = N.Z || {};

  /* Excel legge come formula un testo che comincia con = + - @: uno spazio davanti lo lascia testo (in lettura si toglie) */
  const TESTUALI = ['testo', 'link', 'stato', 'dropdown', 'persona'];
  const sicuro = (s) => /^[=+\-@]/.test(String(s == null ? '' : s)) ? ' ' + s : s;
  const pulito = (s) => String(s == null ? '' : s).replace(/^ (?=[=+\-@])/, '');
  /* Excel salva "CSV (delimitato dal separatore di elenco)" in Windows-1252: se il file non è UTF-8 valido si legge così */
  const leggiCsv = async (f) => { const buf = await f.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); } };

  Z.csv = {
    leggiFile: leggiCsv,
    righe(B, ctx, visibili, scelti) {
      const cols = B.colonne();
      const out = [['Gruppo', 'Nome', 'Elemento padre'].concat(cols.map((c) => c.nome), ['Descrizione'])];
      const riga = (g, e, padre) => out.push([sicuro(g.nome), sicuro(e.nome), padre ? sicuro(padre.nome) : ''].concat(cols.map((c) => { const v = Z.T[c.tipo].csv(B.valore(e.id, c), c, ctx); return TESTUALI.includes(c.tipo) ? sicuro(v) : v; }), [sicuro(e.descrizione || '')]));
      B.gruppi().forEach((g) => (visibili ? visibili(g.id) : B.elementi(g.id)).forEach((e) => {
        const figli = B.figli(e.id);
        if (!scelti || scelti.has(e.id)) riga(g, e);
        figli.forEach((f) => { if (!scelti || scelti.has(f.id) || scelti.has(e.id)) riga(g, f, e); });
      }));
      return out;
    },
    esporta(B, ctx, doc, visibili, scelti) {
      if (!B.permessi.esporta) return;
      const r = Z.csv.righe(B, ctx, visibili, scelti);
      U.scarica(U.csvScrivi(r), (doc.titolo || 'board').replace(/[^\w\- àèéìòù]+/gi, '').trim() + ' - ' + U.data(U.oggi()).replace(/\//g, '-') + '.csv', 'text/csv;charset=utf-8');
      UI.toast((r.length - 1) + ' righe esportate');
    },
    /* abbina le intestazioni alle colonne, poi aggiunge o aggiorna per nome */
    piano(B, ctx, righe, mappa, modo) {
      const cols = B.colonne(), ops = [], stat = { nuovi: 0, aggiornati: 0, scartati: 0 };
      const gruppiNome = {}; B.gruppi().forEach((g) => { gruppiNome[g.nome.toLowerCase()] = g.id; });
      const nuoveCol = {};
      mappa.forEach((m, i) => { if (m === '+') { const id = U.uid(); nuoveCol[i] = id; ops.push({ t: 'crea', tab: 'colonne', dati: { id, nome: righe[0][i] || 'Colonna', tipo: 'testo', ordine: B.prossimoOrdine('colonne') + i } }); } });
      const colDi = (i) => nuoveCol[i] ? { id: nuoveCol[i], tipo: 'testo' } : cols.find((c) => c.id === mappa[i]);
      const perNome = {}; Object.values(B.dati.elementi).filter((e) => !e.eliminato).forEach((e) => { perNome[String(e.nome).toLowerCase()] = e; });
      const iN = mappa.indexOf('nome'), iG = mappa.indexOf('gruppo'), iD = mappa.indexOf('descrizione'), iP = mappa.indexOf('padre');
      let ordine = B.prossimoOrdine('elementi');
      const gruppoDi = (gn) => {
        if (!gn) return null; let gid = gruppiNome[gn.toLowerCase()];
        if (!gid) { gid = U.uid(); gruppiNome[gn.toLowerCase()] = gid; ops.push({ t: 'crea', tab: 'gruppi', dati: { id: gid, nome: gn, colore: Z.COLORI[Object.keys(gruppiNome).length % Z.COLORI.length], ordine: B.prossimoOrdine('gruppi') + Object.keys(gruppiNome).length } }); }
        return gid;
      };
      righe.slice(1).forEach((r) => {
        const nome = iN >= 0 ? String(r[iN] || '').trim() : ''; if (!nome) { stat.scartati++; return; }
        const padre = iP >= 0 && String(r[iP] || '').trim() ? perNome[String(r[iP]).trim().toLowerCase()] : null;
        let gid = padre ? padre.gruppo : gruppoDi(iG >= 0 ? String(r[iG] || '').trim() : '');
        let e = modo === 'aggiorna' ? perNome[nome.toLowerCase()] : null;
        if (!e) {
          if (!gid) gid = (B.gruppi()[0] || {}).id || Object.values(gruppiNome)[0] || gruppoDi('Importati');
          e = { id: U.uid(), gruppo: gid, nome };
          ops.push({ t: 'crea', tab: 'elementi', dati: Object.assign({ id: e.id, gruppo: gid, nome, descrizione: iD >= 0 ? r[iD] || '' : '', ordine: ordine++ }, padre ? { padre: padre.id } : {}) });
          stat.nuovi++; perNome[nome.toLowerCase()] = e;
        } else { stat.aggiornati++; const d = {}; if (gid && gid !== e.gruppo && !e.padre) d.gruppo = gid; if (iD >= 0) d.descrizione = r[iD] || ''; if (Object.keys(d).length) ops.push({ t: 'agg', tab: 'elementi', id: e.id, dati: d }); }
        mappa.forEach((m, i) => { const c = colDi(i); if (!c || ['nome', 'gruppo', 'descrizione', 'padre', ''].includes(m)) return; const s = r[i]; if (s === undefined || String(s).trim() === '') return; const v = Z.T[c.tipo].daCsv(s, c, ctx); if (v === null || v === undefined) { stat.scartati++; return; } ops.push({ t: 'cella', el: e.id, col: c.id, v }); });
      });
      return { ops, stat };
    },
    async importa(B, ctx) {
      if (!B.puoModificare) return;
      const [f] = await U.scegliFile('.csv,text/csv'); if (!f) return;
      let righe;
      try { righe = U.csvLeggi(await leggiCsv(f)).map((r) => r.map(pulito)); } catch (er) { return UI.errore(new Error('Non riesco a leggere il file: ' + (er.message || 'formato non riconosciuto'))); }
      if (righe.length < 2) return UI.toast('Il file non contiene righe da importare');
      const cols = B.colonne().filter((c) => !Z.T[c.tipo].calcolata);
      const auto = (h) => { h = String(h || '').trim().toLowerCase(); if (['nome', 'elemento', 'attività', 'titolo'].includes(h)) return 'nome'; if (h === 'gruppo') return 'gruppo'; if (h === 'descrizione') return 'descrizione'; if (['elemento padre', 'padre'].includes(h)) return 'padre'; if (B.colonne().some((x) => x.nome.toLowerCase() === h && Z.T[x.tipo].calcolata)) return ''; const c = cols.find((x) => x.nome.toLowerCase() === h); return c ? c.id : '+'; };
      const mappa = righe[0].map(auto);
      if (!mappa.includes('nome')) mappa[0] = 'nome';
      const opz = '<option value="">Ignora</option><option value="nome">Nome</option><option value="gruppo">Gruppo</option><option value="padre">Elemento padre</option><option value="descrizione">Descrizione</option>' + cols.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.nome) + ' (' + Z.T[c.tipo].nome + ')</option>').join('') + '<option value="+">Nuova colonna di testo</option>';
      const w = UI.modale('<h2>Importa CSV ' + (N.Aiuto ? N.Aiuto.i('csv') : '') + '</h2><p class="muted small">' + (righe.length - 1) + ' righe trovate in "' + esc(f.name) + '". Abbina le colonne del file a quelle della board.</p>' +
        '<div class="imap">' + righe[0].map((h, i) => '<div class="irow"><span><b>' + esc(h || 'Colonna ' + (i + 1)) + '</b><small class="muted">' + esc(righe.slice(1, 3).map((r) => r[i]).filter(Boolean).join(' / ').slice(0, 60)) + '</small></span><select data-m="' + i + '">' + opz + '</select></div>').join('') + '</div>' +
        '<div class="riga"><label class="sw"><input type="radio" name="modo" value="aggiungi" checked><span>Aggiungi come nuovi elementi</span></label><label class="sw"><input type="radio" name="modo" value="aggiorna"><span>Aggiorna gli elementi con lo stesso nome</span></label></div>' +
        '<div class="azioni"><button class="btn" data-x>Annulla</button><button class="btn pri" data-vai>Importa</button></div>', { classe: 'media' });
      U.$$('[data-m]', w.el).forEach((s) => { s.value = mappa[+s.dataset.m]; });
      w.el.querySelector('[data-vai]').onclick = () => {
        const m = U.$$('[data-m]', w.el).map((s) => s.value);
        if (!m.includes('nome')) return UI.toast('Indica quale colonna contiene il nome');
        const { ops, stat } = Z.csv.piano(B, ctx, righe, m, w.el.querySelector('[name=modo]:checked').value);
        w.chiudi(); B.invia(ops);
        UI.toast(stat.nuovi + ' aggiunti, ' + stat.aggiornati + ' aggiornati' + (stat.scartati ? ', ' + (stat.scartati === 1 ? '1 valore non riconosciuto' : stat.scartati + ' valori non riconosciuti') : ''));
      };
    }
  };

  /* calendario .ics: un evento di un giorno intero (o di più giorni) per ogni elemento con una data.
     L'identificativo dell'evento è quello dell'elemento: importando di nuovo, il calendario aggiorna invece di duplicare. */
  const p2 = (n) => String(n).padStart(2, '0');
  const giornoIcs = (iso) => String(iso).slice(0, 10).replace(/-/g, '');
  const testoIcs = (t) => String(t == null ? '' : t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  /* righe di al massimo 75 byte (RFC 5545): le più lunghe continuano a capo con uno spazio */
  const piega = (riga) => {
    const enc = new TextEncoder(); let out = '', cur = '', n = 0;
    for (const ch of riga) { const b = enc.encode(ch).length; if (n + b > 73) { out += cur + '\r\n '; cur = ''; n = 1; } cur += ch; n += b; }
    return out + cur;
  };
  Z.ics = {
    /* la scadenza di un elemento: la prima colonna Data con un valore; se manca, il primo Periodo */
    scadenza(celle, colonne) {
      const d = colonne.find((c) => c.tipo === 'data' && celle(c)); if (d) return { da: celle(d), a: celle(d), colonna: d.nome };
      const p = colonne.find((c) => c.tipo === 'timeline' && (celle(c) || {}).da); if (p) { const v = celle(p); return { da: v.da, a: v.a || v.da, colonna: p.nome }; }
      return null;
    },
    /* eventi: [{ id, titolo, da, a, note, url }] con date aaaa-mm-gg, fine compresa */
    testo(eventi, nome) {
      const d = new Date(), ora = d.getUTCFullYear() + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()) + 'T' + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + p2(d.getUTCSeconds()) + 'Z';
      const r = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//nautargo//zeno//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + testoIcs(nome)];
      eventi.forEach((e) => {
        r.push('BEGIN:VEVENT', 'UID:' + String(e.id).replace(/[^\w.-]/g, '-') + '@zeno.nautargo', 'DTSTAMP:' + ora, 'DTSTART;VALUE=DATE:' + giornoIcs(e.da), 'DTEND;VALUE=DATE:' + giornoIcs(U.piuGiorni(e.a || e.da, 1)), 'SUMMARY:' + testoIcs(e.titolo));
        if (e.note) r.push('DESCRIPTION:' + testoIcs(e.note));
        if (e.url) r.push('URL:' + e.url);
        r.push('TRANSP:TRANSPARENT', 'END:VEVENT');
      });
      r.push('END:VCALENDAR');
      return r.map(piega).join('\r\n') + '\r\n';
    },
    /* gli elementi non completati della vista (con i loro sotto-elementi) che hanno una data */
    dellaBoard(B, ctx, doc, visibili) {
      if (!B.permessi.esporta) return [];
      const cols = B.colonne(), st = B.calc.colonnaStato ? B.dati.colonne[B.calc.colonnaStato] : null, pers = cols.filter((c) => c.tipo === 'persona'), out = [];
      const url = location.href.split('#')[0] + '#/d/' + doc.id;
      const uno = (g, e, padre) => {
        if (B.fatto(e.id)) return; const s = Z.ics.scadenza((c) => B.cella(e.id, c.id), cols); if (!s) return;
        const chi = Array.from(new Set([].concat.apply([], pers.map((c) => B.cella(e.id, c.id) || [])))).map((id) => ctx.nome(id)).join(', ');
        const stato = st ? Z.T.stato.csv(B.cella(e.id, st.id), st) : '';
        out.push({ id: doc.id + '.' + e.id, titolo: e.nome || 'Senza nome', da: s.da, a: s.a, url, note: ['Board: ' + doc.titolo, 'Gruppo: ' + g.nome].concat(padre ? ['Elemento: ' + padre.nome] : [], stato ? ['Stato: ' + stato] : [], chi ? ['Owner: ' + chi] : [], e.descrizione ? ['', e.descrizione] : []).join('\n') });
      };
      B.gruppi().forEach((g) => (visibili ? visibili(g.id) : B.elementi(g.id)).forEach((e) => { uno(g, e); B.figli(e.id).forEach((f) => uno(g, f, e)); }));
      return out;
    },
    /* sul telefono passa dalla condivisione di sistema (così il file si apre nel calendario), altrimenti scarica */
    async esporta(eventi, nome) {
      if (!eventi.length) return UI.toast('Nessun elemento da completare con una data: niente da esportare');
      const file = String(nome || 'zeno').replace(/[^\w\- àèéìòù]+/gi, '').trim() + ' - scadenze.ics', testo = Z.ics.testo(eventi, nome || 'zeno');
      try {
        const f = new File([testo], file, { type: 'text/calendar' });
        if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: nome }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      U.scarica(testo, file, 'text/calendar;charset=utf-8');
      UI.toast((eventi.length === 1 ? '1 scadenza esportata' : eventi.length + ' scadenze esportate') + ': apri il file per aggiungerle al calendario');
    }
  };
})(window.N = window.N || {});

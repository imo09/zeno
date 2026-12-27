/* nucleo - catalogo dei modelli di zeno: nove board pronte (gruppi, colonne, viste salvate, righe di esempio) e la board di esempio
   "Trasloco". // su richiesta: zeno lo carica all'avvio, iris quando crea una board (la gemella di una lavagna, o quella a cui mandare
   i post-it). Ogni modello è scritto in forma breve e si compone in un elenco di operazioni nel formato di `scheletro` (js/app.js di zeno):
   { t: 'crea', tab, dati } per gruppi, colonne, elementi e commenti, { t: 'cella', el, col, v } per i valori.
   Dalle stesse operazioni si disegna l'anteprima in miniatura */
(function (N) {
  'use strict';
  const U = N.U, Z = N.Z = N.Z || {};
  /* la palette di gruppi ed etichette e gli stati di una board nuova */
  const C = Z.COLORI = ['#C9D1D3', '#EBC583', '#93CDBF', '#E2A098', '#B4C8E2', '#CBBDE2', '#C3DCA8', '#E9BDC8', '#F0DC9E', '#A3D0DE'];
  Z.statoPredefinito = () => [
    { id: 'o-da', nome: 'Da fare', colore: C[0] }, { id: 'o-in', nome: 'In corso', colore: C[1] },
    { id: 'o-ok', nome: 'Fatto', colore: C[2], fatto: true }, { id: 'o-bl', nome: 'Bloccato', colore: C[3] }
  ];

  /* etichette di stato più usate: [id, nome, colore, conta come completato] */
  const DA = ['da', 'Da fare', 0], IN = ['in', 'In corso', 1], OK = ['ok', 'Fatto', 2, true], BL = ['bl', 'Bloccato', 3];

  /* forma breve di un modello:
     gruppi   [nome, colore]
     colonne  [chiave, nome, tipo, { opzioni: [[id, nome, colore, fatto]], unita, decimali, descrizione, larghezza }]
     viste    { nome, tipo, filtri: [[chiave, operatore, valore]], ordine: [chiave, verso], kanban, cal, tl, scala, nascoste: [chiavi], mie }
     righe    (x) => [[gruppo, nome, { chiave: valore }, { desc, sotto: [[nome, valori]], commenti: [testi], poi: { chiave: valore }, poiNome }]]
              con x = { io: [utente], oggi, g(n): la data a n giorni da oggi, p(a, b): un periodo, lun: i giorni da oggi al lunedì }
     "poi" e "poiNome" sono modifiche fatte dopo la creazione: lasciano una traccia nel log attività della board di esempio */
  const MODELLI = [
    { id: 'progetto', nome: 'Progetto a fasi', vista: 'timeline',
      breve: 'Un progetto dall\'avvio alla chiusura: fasi, periodi, milestone e avanzamento.',
      descrizione: 'Il progetto diviso per fasi: per ogni attività chi la segue, quando si svolge e a che punto è.',
      gruppi: [['Avvio', 4], ['Progettazione', 5], ['Realizzazione', 1], ['Chiusura', 2]],
      colonne: [
        ['st', 'Stato', 'stato', { opzioni: [DA, IN, ['rev', 'In revisione', 5], OK, BL], descrizione: 'Fatto conta come completato' }],
        ['chi', 'Owner', 'persona'], ['per', 'Periodo', 'timeline'], ['pri', 'Priorità', 'valutazione'],
        ['av', 'Avanzamento', 'avanzamento', { descrizione: 'Calcolato dallo stato dei sotto-elementi' }],
        ['ms', 'Milestone', 'checkbox', { descrizione: 'I traguardi che chiudono una fase', larghezza: 116 }], ['note', 'Note', 'testo']],
      viste: [{ nome: 'Milestone', filtri: [['ms', 'si']], nascoste: ['pri', 'av'] }, { nome: 'Piano per mesi', tipo: 'timeline', tl: 'per', scala: 'mesi' }],
      righe: (x) => [
        [0, 'Obiettivi e richieste', { st: 'ok', chi: x.io, per: x.p(-24, -19), pri: 4, note: 'Sentiti vendite, assistenza e direzione' }],
        [0, 'Definire budget e tempi', { st: 'ok', per: x.p(-18, -15), pri: 4 }],
        [0, 'Riunione di avvio', { st: 'ok', per: x.p(-14, -14), pri: 3, ms: true, note: 'Approvato il piano di lavoro' }],
        [1, 'Mappa dei contenuti', { st: 'ok', chi: x.io, per: x.p(-13, -8), pri: 3 }],
        [1, 'Bozze grafiche', { st: 'rev', per: x.p(-7, 2), pri: 5, note: 'In attesa delle osservazioni sul secondo giro' }, { desc: 'Tre proposte per la pagina iniziale, poi le pagine interne sulla proposta scelta.', sotto: [['Pagina iniziale', { st: 'ok' }], ['Pagina di prodotto', { st: 'ok' }], ['Contatti e modulo', { st: 'in' }]] }],
        [1, 'Approvazione del progetto', { st: 'da', per: x.p(4, 4), pri: 5, ms: true }],
        [2, 'Testi e immagini definitivi', { st: 'in', chi: x.io, per: x.p(-3, 10), pri: 4 }, { sotto: [['Testi delle pagine principali', { st: 'in' }], ['Fotografie', { st: 'da' }], ['Traduzione in inglese', { st: 'da' }]] }],
        [2, 'Sviluppo delle pagine', { st: 'da', per: x.p(5, 19), pri: 4 }],
        [2, 'Prove sui dispositivi', { st: 'da', per: x.p(20, 24), pri: 3, note: 'Telefono, tablet e computer' }],
        [3, 'Messa in linea', { st: 'da', per: x.p(26, 26), pri: 5, ms: true }],
        [3, 'Formazione interna', { st: 'da', per: x.p(27, 28), pri: 2, note: 'Per chi aggiornerà il sito' }],
        [3, 'Bilancio del progetto', { st: 'da', per: x.p(33, 33), pri: 2, note: 'Cosa ha funzionato e cosa cambiare la prossima volta' }]
      ] },
    { id: 'settimana', nome: 'Settimana', vista: 'tabella',
      breve: 'Le cose da fare giorno per giorno, dal lunedì al fine settimana.',
      descrizione: 'Il piano della settimana, un gruppo per giorno. Quello che resta indietro si sposta in "Più avanti".',
      gruppi: [['Lunedì', 4], ['Martedì', 9], ['Mercoledì', 2], ['Giovedì', 6], ['Venerdì', 1], ['Fine settimana', 7], ['Più avanti', 0]],
      colonne: [
        ['st', 'Stato', 'stato', { opzioni: [DA, IN, OK, ['rim', 'Rimandato', 5]], descrizione: 'Fatto conta come completato' }],
        ['chi', 'Owner', 'persona'], ['gio', 'Giorno', 'data'], ['ora', 'Ora', 'testo', { larghezza: 90 }], ['dur', 'Durata', 'numero', { unita: 'h' }],
        ['area', 'Area', 'dropdown', { opzioni: [['lav', 'Lavoro', 4], ['casa', 'Casa', 6], ['pers', 'Personale', 7]] }], ['pri', 'Priorità', 'valutazione']],
      viste: [{ nome: 'Ancora da fare', filtri: [['st', 'nonuno', 'ok']], ordine: ['gio', 1] }, { nome: 'Solo lavoro', filtri: [['area', 'ha', 'lav']] }],
      righe: (x) => {
        /* i giorni già passati risultano fatti, così la board nasce senza ritardi in qualunque giorno la si crei */
        const d = (n) => x.g(x.lun + n), st = (n) => (d(n) < x.oggi ? 'ok' : 'da'), r = (g, n, nome, v, extra) => [g, nome, Object.assign({ st: st(n), gio: d(n) }, v), extra];
        return [
          r(0, 0, 'Riunione di squadra', { chi: x.io, ora: '09:30', dur: 1, area: ['lav'], pri: 3 }),
          r(0, 0, 'Email arretrate', { dur: 0.5, area: ['lav'], pri: 2 }),
          r(1, 1, 'Preparare la presentazione', { chi: x.io, dur: 2, area: ['lav'], pri: 5 }, { sotto: [['Scaletta', { st: st(1) }], ['Grafici', { st: st(1) }], ['Prova a voce', { st: st(1) }]] }),
          r(1, 1, 'Spesa della settimana', { ora: '18:00', dur: 1, area: ['casa'], pri: 2 }),
          r(2, 2, 'Chiamare il commercialista', { ora: '11:00', dur: 0.5, area: ['lav'], pri: 4 }),
          r(2, 2, 'Palestra', { ora: '18:30', dur: 1, area: ['pers'], pri: 2 }),
          r(3, 3, 'Presentazione al cliente', { chi: x.io, ora: '15:00', dur: 1.5, area: ['lav'], pri: 5 }),
          r(3, 3, 'Bolletta della luce', { dur: 0.25, area: ['casa'], pri: 4 }),
          r(4, 4, 'Bilancio della settimana', { ora: '16:30', dur: 0.5, area: ['lav'], pri: 3 }),
          r(4, 4, 'Cena con gli amici', { ora: '20:30', area: ['pers'], pri: 1 }),
          r(5, 5, 'Sistemare il balcone', { dur: 2, area: ['casa'], pri: 2 }),
          r(5, 6, 'Gita al lago', { area: ['pers'], pri: 1 }),
          [6, 'Abbonamento del treno', { st: 'da', area: ['casa'], pri: 3 }],
          [6, 'Visita dal dentista', { st: 'rim', area: ['pers'], pri: 2 }]
        ];
      } },
    { id: 'editoriale', nome: 'Piano editoriale', vista: 'calendario',
      breve: 'Articoli, newsletter e post dall\'idea all\'uscita, con il calendario delle pubblicazioni.',
      descrizione: 'I contenuti in preparazione e quelli già usciti, divisi per canale. La data di uscita li mette nel calendario.',
      gruppi: [['Blog', 4], ['Newsletter', 5], ['Social', 7]],
      colonne: [
        ['st', 'Stato', 'stato', { opzioni: [['idea', 'Idea', 0], ['scr', 'In scrittura', 1], ['rev', 'In revisione', 5], ['prog', 'Programmato', 9], ['pub', 'Pubblicato', 2, true]], descrizione: 'Pubblicato conta come completato' }],
        ['chi', 'Autore', 'persona'], ['usc', 'Uscita', 'data'],
        ['fmt', 'Formato', 'dropdown', { opzioni: [['art', 'Articolo', 4], ['guida', 'Guida', 6], ['int', 'Intervista', 8], ['video', 'Video', 3], ['post', 'Post', 7]] }],
        ['arg', 'Argomento', 'dropdown', { opzioni: [['prod', 'Prodotto', 9], ['casi', 'Storie dei clienti', 1], ['nov', 'Novità', 2], ['dietro', 'Dietro le quinte', 5]] }],
        ['par', 'Parole', 'numero', { decimali: 0 }], ['bozza', 'Bozza', 'link']],
      viste: [{ nome: 'Calendario delle uscite', tipo: 'calendario', cal: 'usc' }, { nome: 'Da pubblicare', filtri: [['st', 'nonuno', 'pub']], ordine: ['usc', 1] }],
      righe: (x) => [
        [0, 'Come nasce un preventivo', { st: 'pub', usc: x.g(-10), fmt: ['guida'], arg: ['dietro'], par: 1200, bozza: { url: 'https://esempio.it/blog/preventivo', testo: 'Articolo' } }],
        [0, 'Cambiare gestionale', { st: 'rev', chi: x.io, usc: x.g(3), fmt: ['art'], arg: ['prod'], par: 900 }, { desc: 'Titolo di lavoro: "Tre domande da farsi prima di cambiare gestionale". Taglio pratico, senza nomi di prodotti; chiudere con l\'invito a chiedere una dimostrazione.' }],
        [0, 'Intervista a un cliente', { st: 'scr', usc: x.g(10), fmt: ['int'], arg: ['casi'] }, { desc: 'Un anno di lavoro insieme, raccontato da chi ci ha scelto.', sotto: [['Domande', { st: 'pub' }], ['Registrazione', { st: 'pub' }], ['Trascrizione e taglio', { st: 'scr' }]] }],
        [0, 'Guida alle novità', { st: 'idea', fmt: ['guida'], arg: ['nov'] }],
        [1, 'Newsletter del mese', { st: 'prog', chi: x.io, usc: x.g(6), arg: ['nov'], par: 450 }],
        [1, 'Invito alla presentazione', { st: 'scr', usc: x.g(12), arg: ['prod'], par: 300 }],
        [2, 'Un giorno in magazzino', { st: 'pub', usc: x.g(-4), fmt: ['video'], arg: ['dietro'] }],
        [2, 'Lancio del nuovo articolo', { st: 'pub', usc: x.g(-9), fmt: ['post'], arg: ['dietro'] }],
        [2, 'Serie "Lo sapevi?"', { st: 'prog', chi: x.io, usc: x.g(2), fmt: ['post'], arg: ['prod'] }, { sotto: [['Primo consiglio', { st: 'prog' }], ['Secondo consiglio', { st: 'prog' }], ['Terzo consiglio', { st: 'rev' }]] }],
        [2, 'Racconto della fiera', { st: 'idea', usc: x.g(20), fmt: ['video'], arg: ['nov'] }]
      ] },
    { id: 'riunioni', nome: 'Riunioni e azioni', vista: 'tabella',
      breve: 'I punti da discutere, le azioni uscite dalle riunioni con chi le segue, le decisioni prese.',
      descrizione: 'L\'ordine del giorno della prossima riunione, le azioni ancora aperte e le decisioni prese.',
      gruppi: [['Ordine del giorno', 4], ['Azioni aperte', 1], ['Decisioni prese', 2]],
      colonne: [
        ['st', 'Stato', 'stato', { opzioni: [DA, IN, OK, ['rim', 'Rimandato', 5]], descrizione: 'Fatto conta come completato' }],
        ['chi', 'Owner', 'persona'], ['sc', 'Scadenza', 'data'],
        ['tipo', 'Tipo', 'dropdown', { opzioni: [['az', 'Azione', 1], ['dec', 'Decisione', 2], ['disc', 'Da discutere', 4], ['info', 'Informazione', 0]] }],
        ['riu', 'Riunione', 'dropdown', { opzioni: [['coord', 'Coordinamento', 9], ['cli', 'Clienti', 7], ['dir', 'Direzione', 5]], descrizione: 'La riunione in cui se ne è parlato' }],
        ['pri', 'Priorità', 'valutazione'], ['note', 'Note', 'testo']],
      viste: [{ nome: 'Le mie azioni', mie: true, filtri: [['st', 'nonuno', 'ok']] }, { nome: 'Azioni per scadenza', filtri: [['tipo', 'ha', 'az'], ['st', 'nonuno', 'ok']], ordine: ['sc', 1] }],
      righe: (x) => [
        [0, 'Stato del progetto pilota', { tipo: ['disc'], riu: ['coord'], pri: 4, note: '10 minuti' }],
        [0, 'Turni per le ferie', { tipo: ['disc'], riu: ['coord'], pri: 3, note: 'Chi copre agosto' }],
        [0, 'Nuovo listino', { tipo: ['info'], riu: ['dir'], pri: 2, note: 'In vigore dal mese prossimo' }],
        [1, 'Mandare il verbale', { st: 'ok', chi: x.io, sc: x.g(-5), tipo: ['az'], riu: ['coord'], pri: 2 }],
        [1, 'Preventivi per il catalogo', { st: 'in', chi: x.io, sc: x.g(3), tipo: ['az'], riu: ['coord'], pri: 4, note: 'Due arrivati, manca il terzo' }, { sotto: [['Tipografia in città', { st: 'ok' }], ['Stampa online', { st: 'ok' }], ['Fornitore attuale', { st: 'da' }]] }],
        [1, 'Data della dimostrazione', { st: 'da', sc: x.g(5), tipo: ['az'], riu: ['cli'], pri: 5 }],
        [1, 'Piano delle consegne', { st: 'da', sc: x.g(8), tipo: ['az'], riu: ['cli'], pri: 3 }],
        [1, 'Contratto di assistenza', { st: 'rim', sc: x.g(20), tipo: ['az'], riu: ['dir'], pri: 2, note: 'Dopo la chiusura del trimestre' }],
        [2, 'Coordinamento ogni lunedì', { st: 'ok', tipo: ['dec'], riu: ['coord'], note: 'Alle 9:30, al massimo 30 minuti' }],
        [2, 'Email unica per i clienti', { st: 'ok', tipo: ['dec'], riu: ['cli'], note: 'Le richieste arrivano tutte lì' }],
        [2, 'Spesa per la fiera', { st: 'ok', tipo: ['dec'], riu: ['dir'], note: 'Approvata fino a 3.000,00 €' }]
      ] },
    { id: 'azioni', nome: 'Azioni', vista: 'tabella',
      breve: 'Un elenco di azioni con chi le segue, la scadenza e la priorità. È la gemella di una retrospettiva.',
      descrizione: 'Le azioni decise insieme: chi le segue, entro quando, a che punto sono.',
      gruppi: [['Da fare', 1], ['Più avanti', 4]],
      colonne: [
        ['st', 'Stato', 'stato', { opzioni: [DA, IN, OK, BL], descrizione: 'Fatto conta come completato' }],
        ['chi', 'Owner', 'persona'], ['sc', 'Scadenza', 'data'], ['pri', 'Priorità', 'valutazione'], ['note', 'Note', 'testo']],
      viste: [{ nome: 'Le mie azioni', mie: true, filtri: [['st', 'nonuno', 'ok']] }, { nome: 'Per scadenza', filtri: [['st', 'nonuno', 'ok']], ordine: ['sc', 1] }],
      righe: (x) => [
        [0, 'Una sola cartella condivisa', { st: 'in', chi: x.io, sc: x.g(4), pri: 4, note: 'Dentro i documenti di tutti i progetti' }, { sotto: [['Struttura delle cartelle', { st: 'ok' }], ['Spostare i file', { st: 'in' }], ['Avvisare la squadra', { st: 'da' }]] }],
        [0, 'Meno notifiche', { st: 'da', sc: x.g(7), pri: 3, note: 'Un riepilogo al giorno' }],
        [0, 'Riunione breve il lunedì', { st: 'ok', chi: x.io, sc: x.g(-3), pri: 3 }],
        [0, 'Modello per i verbali', { st: 'da', sc: x.g(10), pri: 2 }],
        [1, 'Corso sul nuovo strumento', { st: 'da', pri: 2, note: 'Dopo la fine del trimestre' }]
      ] },
    { id: 'segnalazioni', nome: 'Segnalazioni', vista: 'kanban',
      breve: 'Problemi e richieste da valutare, assegnare e chiudere, con gravità e scadenza.',
      descrizione: 'Le segnalazioni arrivano in "Da valutare", passano in lavorazione con una persona e una scadenza, poi si chiudono.',
      gruppi: [['Da valutare', 3], ['In lavorazione', 1], ['Chiuse', 2]],
      colonne: [
        ['st', 'Stato', 'stato', { opzioni: [['nuova', 'Nuova', 4], ['conf', 'Confermata', 8], ['lav', 'In lavorazione', 1], ['ver', 'In verifica', 5], ['ris', 'Risolta', 2, true], ['no', 'Non si interviene', 0, true]], descrizione: 'Risolta e Non si interviene contano come completate' }],
        ['grav', 'Gravità', 'stato', { opzioni: [['bloc', 'Bloccante', 3], ['alta', 'Alta', 1], ['media', 'Media', 8], ['bassa', 'Bassa', 0]] }],
        ['chi', 'Assegnata a', 'persona'], ['entro', 'Entro il', 'data'],
        ['area', 'Area', 'dropdown', { opzioni: [['sito', 'Sito', 4], ['app', 'App', 9], ['pag', 'Pagamenti', 6], ['acc', 'Account', 7]] }],
        ['orig', 'Segnalata da', 'testo'], ['link', 'Link', 'link']],
      viste: [{ nome: 'Per gravità', tipo: 'kanban', kanban: 'grav' }, { nome: 'Aperte per scadenza', filtri: [['st', 'nonuno', 'ris'], ['st', 'nonuno', 'no']], ordine: ['entro', 1] }],
      righe: (x) => [
        [0, 'Modulo senza conferma', { st: 'nuova', grav: 'media', area: ['sito'], orig: 'Cliente, via email' }, { desc: 'Nel modulo dei contatti, dopo "Invia" la pagina resta ferma: il messaggio arriva, ma chi scrive non lo sa e lo manda due volte.' }],
        [0, 'Fatture PDF senza logo', { st: 'nuova', grav: 'bassa', area: ['pag'], orig: 'Amministrazione' }],
        [0, 'Esportare gli ordini', { st: 'nuova', grav: 'bassa', area: ['acc'], orig: 'Assistenza' }],
        [1, 'Carta rifiutata', { st: 'lav', grav: 'bloc', chi: x.io, entro: x.g(1), area: ['pag'], orig: 'Tre clienti', link: { url: 'https://esempio.it/segnalazioni/214', testo: 'Segnalazione 214' } }, { desc: 'Il pagamento con carta è rifiutato al secondo tentativo, anche con carte valide.', sotto: [['Riprodurre il problema', { st: 'ris' }], ['Correzione', { st: 'lav' }], ['Prova con le carte di test', { st: 'nuova' }]] }],
        [1, 'L\'app si chiude da sola', { st: 'conf', grav: 'alta', entro: x.g(4), area: ['app'], orig: 'Recensione' }, { desc: 'Succede aprendo le notifiche, su alcuni telefoni.' }],
        [1, 'Nome errato nelle email', { st: 'ver', grav: 'media', chi: x.io, entro: x.g(2), area: ['acc'], orig: 'Interna' }],
        [2, 'Pagina dei prezzi lenta', { st: 'ris', grav: 'media', entro: x.g(-6), area: ['sito'], orig: 'Interna' }],
        [2, 'Refuso nelle condizioni', { st: 'ris', grav: 'bassa', area: ['sito'], orig: 'Cliente' }],
        [2, 'Richiesta: tema scuro', { st: 'no', grav: 'bassa', area: ['acc'], orig: 'Cliente' }, { desc: 'Richiesta valutata: per ora non è in programma.' }]
      ] },
    { id: 'trattative', nome: 'Trattative', vista: 'kanban',
      breve: 'Le trattative commerciali dal primo contatto alla chiusura, con valore e prossimo contatto.',
      descrizione: 'Ogni trattativa con la sua fase, il valore e la data del prossimo contatto. Nel Kanban le schede si spostano da una fase all\'altra.',
      gruppi: [['In corso', 4], ['Vinte', 2], ['Perse', 3]],
      colonne: [
        ['fase', 'Fase', 'stato', { opzioni: [['cont', 'Primo contatto', 0], ['prop', 'Proposta inviata', 8], ['neg', 'Negoziazione', 1], ['vinta', 'Vinta', 2, true], ['persa', 'Persa', 3, true]], descrizione: 'Vinta e Persa contano come chiuse' }],
        ['chi', 'Owner', 'persona'], ['val', 'Valore', 'numero', { unita: '€' }], ['prob', 'Probabilità', 'valutazione', { descrizione: 'Quanto è probabile che si chiuda, da 1 a 5' }],
        ['pc', 'Prossimo contatto', 'data', { larghezza: 152 }], ['ogg', 'Oggetto', 'testo', { descrizione: 'Che cosa si sta proponendo' }],
        ['orig', 'Origine', 'dropdown', { opzioni: [['pass', 'Passaparola', 6], ['sito', 'Sito', 4], ['fiera', 'Fiera', 5], ['tel', 'Chiamata', 9]] }], ['mail', 'Email', 'link']],
      viste: [{ nome: 'Da ricontattare', filtri: [['pc', 'settimana']], ordine: ['pc', 1] }, { nome: 'Aperte per valore', filtri: [['fase', 'nonuno', 'vinta'], ['fase', 'nonuno', 'persa']], ordine: ['val', -1] }],
      righe: (x) => [
        [0, 'Officine Riva', { fase: 'neg', chi: x.io, val: 18500, prob: 4, pc: x.g(2), ogg: 'Manutenzione annuale', orig: ['pass'], mail: { url: 'mailto:acquisti@esempio.it', testo: 'acquisti@esempio.it' } }, { desc: 'Chiedono uno sconto sul secondo anno: da decidere prima della prossima telefonata.' }],
        [0, 'Studio Lume', { fase: 'prop', chi: x.io, val: 7200, prob: 3, pc: x.g(4), ogg: 'Sito e identità visiva', orig: ['sito'] }],
        [0, 'Cantina Poggio Alto', { fase: 'prop', val: 12800, prob: 3, pc: x.g(6), ogg: 'Negozio online', orig: ['fiera'] }],
        [0, 'Trasporti Bassi', { fase: 'cont', val: 24000, prob: 1, pc: x.g(1), ogg: 'Gestione della flotta', orig: ['tel'] }],
        [0, 'Farmacia Centrale', { fase: 'cont', val: 3600, prob: 2, pc: x.g(9), ogg: 'Turni e ferie', orig: ['pass'] }],
        [1, 'Panificio Tre Spighe', { fase: 'vinta', chi: x.io, val: 9400, prob: 5, ogg: 'Ordini dei negozi', orig: ['pass'] }],
        [1, 'Scuola di musica Diapason', { fase: 'vinta', val: 4800, prob: 5, ogg: 'Iscrizioni online', orig: ['sito'] }],
        [2, 'Hotel Belvedere', { fase: 'persa', val: 15000, ogg: 'Prenotazioni dirette', orig: ['fiera'] }, { desc: 'Hanno scelto un fornitore già collegato al loro gestionale. Da risentire tra un anno.' }]
      ] },
    { id: 'evento', nome: 'Evento', vista: 'tabella',
      breve: 'Tutto quello che serve per organizzare un evento: sede, programma, inviti, costi.',
      descrizione: 'Le cose da fare per l\'evento, dalla sede ai ringraziamenti, con scadenze, costi e conferme dei fornitori.',
      gruppi: [['Sede e fornitori', 4], ['Programma', 5], ['Inviti e comunicazione', 7], ['Il giorno dell\'evento', 1], ['Dopo l\'evento', 2]],
      colonne: [
        ['st', 'Stato', 'stato', { opzioni: [DA, IN, ['att', 'In attesa di risposta', 5], OK], descrizione: 'Fatto conta come completato' }],
        ['chi', 'Owner', 'persona'], ['sc', 'Scadenza', 'data'], ['costo', 'Costo', 'numero', { unita: '€' }],
        ['conf', 'Confermato', 'checkbox', { descrizione: 'Il fornitore o la persona ha confermato', larghezza: 136 }], ['rif', 'Riferimento', 'testo'], ['link', 'Link', 'link']],
      viste: [{ nome: 'Da confermare', filtri: [['conf', 'no'], ['st', 'nonuno', 'ok']], ordine: ['sc', 1] }, { nome: 'Voci di spesa', filtri: [['costo', '>', '0']], nascoste: ['rif', 'link'] }],
      righe: (x) => [
        [0, 'Prenotare la sala', { st: 'ok', chi: x.io, sc: x.g(-12), costo: 1200, conf: true, rif: 'Centro congressi, sala B' }],
        [0, 'Rinfresco per 80 persone', { st: 'att', sc: x.g(4), costo: 1600, rif: 'Chiesti due preventivi' }, { sotto: [['Menu e intolleranze', { st: 'in' }], ['Conferma del numero di persone', { st: 'da' }]] }],
        [0, 'Audio, video e microfoni', { st: 'in', sc: x.g(8), costo: 450, rif: 'In parte compreso nella sala' }],
        [0, 'Fotografie e riprese', { st: 'da', sc: x.g(14), costo: 600 }],
        [1, 'Invitare i relatori', { st: 'ok', chi: x.io, sc: x.g(-8), conf: true }],
        [1, 'Scaletta della giornata', { st: 'in', chi: x.io, sc: x.g(6), link: { url: 'https://esempio.it/evento/scaletta', testo: 'Bozza della scaletta' } }, { sotto: [['Orari e pause', { st: 'ok' }], ['Chi presenta ogni intervento', { st: 'in' }], ['Tempo per le domande', { st: 'da' }]] }],
        [1, 'Presentazioni dei relatori', { st: 'da', sc: x.g(22) }],
        [2, 'Pagina di iscrizione', { st: 'ok', sc: x.g(-5), conf: true, link: { url: 'https://esempio.it/evento', testo: 'Pagina dell\'evento' } }],
        [2, 'Inviti via email', { st: 'in', chi: x.io, sc: x.g(2) }],
        [2, 'Promemoria agli iscritti', { st: 'da', sc: x.g(23) }, { desc: 'Una settimana prima dell\'evento, con orari e indicazioni per arrivare.' }],
        [2, 'Cartellini e programmi', { st: 'da', sc: x.g(25), costo: 180 }],
        [3, 'Allestimento della sala', { st: 'da', sc: x.g(30) }],
        [3, 'Accoglienza degli ospiti', { st: 'da', sc: x.g(30) }],
        [4, 'Ringraziamenti e materiali', { st: 'da', sc: x.g(32) }],
        [4, 'Questionario di gradimento', { st: 'da', sc: x.g(33) }],
        [4, 'Saldo dei fornitori', { st: 'da', sc: x.g(40) }]
      ] },
    { id: 'spese', nome: 'Spese e budget', vista: 'tabella',
      breve: 'Quanto era previsto e quanto si è speso, voce per voce, con scadenze e ricevute.',
      descrizione: 'Previsto e speso a confronto: in fondo a ogni gruppo ci sono le somme delle due colonne.',
      gruppi: [['Costi fissi', 4], ['Costi variabili', 1], ['Una tantum', 5]],
      colonne: [
        ['st', 'Stato', 'stato', { opzioni: [['prev', 'Prevista', 0], ['dap', 'Da pagare', 1], ['pag', 'Pagata', 2, true]], descrizione: 'Pagata conta come completata' }],
        ['prev', 'Previsto', 'numero', { unita: '€' }], ['speso', 'Speso', 'numero', { unita: '€' }], ['sc', 'Scadenza', 'data'],
        ['cat', 'Categoria', 'dropdown', { opzioni: [['sede', 'Sede', 4], ['ute', 'Utenze', 9], ['sw', 'Programmi', 5], ['viaggi', 'Viaggi', 6], ['mat', 'Materiali', 8], ['serv', 'Servizi', 7]] }],
        ['chi', 'Pagata da', 'persona'], ['ric', 'Ricevuta', 'checkbox'], ['note', 'Note', 'testo']],
      viste: [{ nome: 'Da pagare', filtri: [['st', 'uno', 'dap']], ordine: ['sc', 1] }, { nome: 'Pagate senza ricevuta', filtri: [['st', 'uno', 'pag'], ['ric', 'no']] }],
      righe: (x) => [
        [0, 'Affitto dell\'ufficio', { st: 'pag', prev: 1200, speso: 1200, sc: x.g(-20), cat: ['sede'], chi: x.io, ric: true }],
        [0, 'Luce e gas', { st: 'dap', prev: 180, speso: 212.4, sc: x.g(5), cat: ['ute'], note: 'Conguaglio del bimestre' }],
        [0, 'Internet e telefoni', { st: 'pag', prev: 65, speso: 64.9, sc: x.g(-12), cat: ['ute'], chi: x.io, ric: true }],
        [0, 'Licenze dei programmi', { st: 'pag', prev: 140, speso: 152, sc: x.g(-8), cat: ['sw'], ric: true, note: 'Aggiunta una licenza' }],
        [0, 'Commercialista', { st: 'prev', prev: 250, sc: x.g(18), cat: ['serv'] }],
        [1, 'Trasferta dal cliente', { st: 'pag', prev: 300, speso: 268.5, sc: x.g(-6), cat: ['viaggi'], chi: x.io, note: 'Manca la ricevuta del parcheggio' }, { sotto: [['Treno', { st: 'pag', speso: 96, ric: true }], ['Albergo', { st: 'pag', speso: 142.5, ric: true }], ['Parcheggio', { st: 'pag', speso: 30 }]] }],
        [1, 'Cancelleria e toner', { st: 'dap', prev: 90, speso: 74.3, sc: x.g(3), cat: ['mat'] }],
        [1, 'Spedizioni', { st: 'prev', prev: 120, sc: x.g(12), cat: ['serv'] }],
        [2, 'Sedia ergonomica', { st: 'pag', prev: 280, speso: 259, sc: x.g(-15), cat: ['mat'], ric: true }],
        [2, 'Corso di aggiornamento', { st: 'prev', prev: 450, sc: x.g(25), cat: ['serv'], note: 'Iscrizione entro fine mese' }],
        [2, 'Riparazione stampante', { st: 'dap', speso: 85, sc: x.g(1), cat: ['mat'], note: 'Non prevista' }]
      ] }
  ];

  /* la board di esempio: usa ogni tipo di colonna, sotto-elementi, commenti, un ritardo, viste salvate e qualche modifica nel log */
  const ESEMPIO = { id: 'trasloco', nome: 'Trasloco', vista: 'tabella',
    breve: 'Un trasloco dall\'inizio alla fine, già compilato: per vedere zeno al lavoro.',
    descrizione: 'Tutto quello che serve per il trasloco, diviso per fasi. È una board di esempio: modificala o eliminala quando vuoi.',
    gruppi: [['Prima del trasloco', 2], ['Settimana del trasloco', 1], ['Dopo', 4]],
    colonne: [
      ['st', 'Stato', 'stato', { opzioni: [DA, IN, OK, BL], descrizione: 'Fatto conta come completato' }], ['chi', 'Owner', 'persona'], ['per', 'Periodo', 'timeline'], ['sc', 'Scadenza', 'data'],
      ['pri', 'Priorità', 'valutazione'], ['av', 'Avanzamento', 'avanzamento', { descrizione: 'Calcolato dallo stato dei sotto-elementi' }], ['costo', 'Costo', 'numero', { unita: '€' }],
      ['cat', 'Categoria', 'dropdown', { opzioni: [['casa', 'Casa', 6], ['doc', 'Documenti', 4], ['serv', 'Servizi', 5]] }],
      ['ric', 'Ricevuta', 'checkbox'], ['link', 'Link', 'link'], ['note', 'Note', 'testo']],
    viste: [{ nome: 'Le mie attività', mie: true, filtri: [['st', 'nonuno', 'ok']], ordine: ['sc', 1] }, { nome: 'Costi e ricevute', filtri: [['costo', '>', '0']], nascoste: ['per', 'pri', 'av', 'link'] }, { nome: 'Piano per mesi', tipo: 'timeline', tl: 'per', scala: 'mesi' }],
    righe: (x) => [
      [0, 'Preventivi delle ditte', { st: 'ok', chi: x.io, per: x.p(-20, -6), sc: x.g(-6), pri: 5, costo: 1250.5, cat: ['casa'], ric: true, note: 'Tre ditte sentite' }, { desc: 'Chiedere almeno tre preventivi, con e senza montaggio dei mobili.', commenti: ['Scelta la seconda ditta: comprende anche lo smontaggio della cucina.'] }],
      [0, 'Disdetta di luce e gas', { st: 'da', chi: x.io, per: x.p(-4, 3), sc: x.g(3), pri: 3, costo: 35, cat: ['serv'] }, { poi: { st: 'in' } }],
      [0, 'Scatoloni e nastro adesivo', { st: 'ok', per: x.p(-10, -8), pri: 2, costo: 45, cat: ['casa'], ric: true }, { poi: { costo: 48.9 } }],
      [0, 'Cambio di residenza', { st: 'in', chi: x.io, per: x.p(-3, 5), sc: x.g(-1), pri: 4, cat: ['doc'], link: { url: 'https://esempio.it/comune/residenza', testo: 'Sportello online' }, note: 'Si fa online' }, { desc: 'La richiesta si presenta online; poi passano i vigili a verificare.', sotto: [['Modulo online', { st: 'ok', chi: x.io }], ['Visita dei vigili', { st: 'da', chi: x.io, sc: x.g(4) }]] }],
      [0, 'Avvisare il condominio', { st: 'ok', per: x.p(-9, -9), pri: 2, cat: ['casa'], note: 'Ascensore prenotato' }],
      [1, 'Smontare l\'armadio', { st: 'in', chi: x.io, per: x.p(7, 9), sc: x.g(9), pri: 3, cat: ['casa'] }, { sotto: [['Svuotare i cassetti', { st: 'ok' }], ['Smontare le ante', { st: 'in', chi: x.io }], ['Imballare i ripiani', { st: 'da' }]] }],
      [1, 'Imballare la cucina', { st: 'da', per: x.p(8, 10), sc: x.g(10), pri: 4, cat: ['casa'] }, { sotto: [['Piatti e bicchieri', { st: 'da' }], ['Pentole', { st: 'da' }], ['Dispensa', { st: 'da' }]] }],
      [1, 'Pulizia della vecchia casa', { st: 'bl', per: x.p(10, 11), sc: x.g(11), pri: 2, costo: 180, cat: ['casa'], note: 'Serve la data di consegna' }, { commenti: ['In attesa della conferma della data di consegna delle chiavi.'] }],
      [1, 'Contatori', { st: 'da', per: x.p(12, 12), sc: x.g(12), pri: 1, cat: ['serv'] }, { poiNome: 'Lettura dei contatori', desc: 'Fotografare i contatori di luce, gas e acqua nel giorno della consegna.' }],
      [1, 'Giorno del trasloco', { st: 'da', chi: x.io, per: x.p(11, 11), sc: x.g(11), pri: 5, cat: ['casa'] }, { desc: 'La ditta arriva alle 8:00. Il saldo è già compreso nel preventivo.', commenti: ['Ricordarsi di lasciare libero il posto davanti al portone.'] }],
      [2, 'Attivazione di internet', { st: 'da', chi: x.io, per: x.p(13, 16), sc: x.g(15), pri: 4, costo: 29.9, cat: ['serv'], link: { url: 'https://esempio.it/fibra', testo: 'Offerta scelta' } }],
      [2, 'Nuovo indirizzo in banca', { st: 'da', chi: x.io, per: x.p(14, 20), pri: 2, cat: ['doc'] }],
      [2, 'Montare i mobili', { st: 'da', per: x.p(13, 18), sc: x.g(18), pri: 3, cat: ['casa'] }],
      [2, 'Festa per gli amici', { st: 'da', per: x.p(25, 25), pri: 1, costo: 120, cat: ['casa'] }]
    ] };

  const trova = (id) => MODELLI.find((m) => m.id === id) || (id === ESEMPIO.id ? ESEMPIO : null);

  /* compone un modello: { ops, dopo, viste, descrizione }. "ops" è l'elenco nel formato di scheletro; "dopo" sono le operazioni
     da applicare a board creata (commenti e modifiche che lasciano traccia nel log); le viste salvate aspettano l'id della board */
  function componi(id, opz) {
    const m = trova(id); if (!m) throw new Error('Modello non trovato');
    opz = opz || {};
    const io = opz.utente || 'io', oggi = U.oggi(), g = (n) => U.piuGiorni(oggi, n), ops = [], dopo = [], idc = {};
    const x = { io: [io], oggi, g, p: (a, b) => ({ da: g(a), a: g(b) }), lun: -((new Date(oggi + 'T12:00:00').getDay() + 6) % 7) };
    const idg = m.gruppi.map(([nome, colore], i) => { const k = U.uid(); ops.push({ t: 'crea', tab: 'gruppi', dati: { id: k, nome, colore: C[colore], ordine: i + 1 } }); return k; });
    m.colonne.forEach(([k, nome, tipo, extra], i) => {
      const dati = Object.assign({ id: (idc[k] = U.uid()), nome, tipo, ordine: i + 1 }, extra || {});
      if (dati.opzioni) dati.opzioni = dati.opzioni.map(([oid, onome, ocol, fatto]) => Object.assign({ id: oid, nome: onome, colore: C[ocol] }, fatto ? { fatto: true } : {}));
      ops.push({ t: 'crea', tab: 'colonne', dati });
    });
    if (opz.esempi !== false) {
      const posto = {}, celle = (el, valori, dove) => Object.keys(valori || {}).forEach((k) => dove.push(Object.assign({ t: 'cella', el, col: idc[k], v: valori[k] }, dove === dopo ? { forza: true } : {})));
      m.righe(x).forEach(([gr, nome, valori, extra]) => {
        const el = U.uid(); extra = extra || {};
        ops.push({ t: 'crea', tab: 'elementi', dati: { id: el, gruppo: idg[gr], nome, descrizione: extra.desc || '', ordine: (posto[gr] = (posto[gr] || 0) + 1) } });
        celle(el, valori, ops);
        (extra.sotto || []).forEach(([snome, svalori], i) => { const s = U.uid(); ops.push({ t: 'crea', tab: 'elementi', dati: { id: s, gruppo: idg[gr], nome: snome, descrizione: '', ordine: i + 1, padre: el } }); celle(s, svalori, ops); });
        (extra.commenti || []).forEach((testo) => dopo.push({ t: 'crea', tab: 'commenti', dati: { id: U.uid(), elemento: el, autore: io, testo } }));
        celle(el, extra.poi, dopo);
        if (extra.poiNome) dopo.push({ t: 'agg', tab: 'elementi', id: el, dati: { nome: extra.poiNome } });
      });
    }
    const viste = (m.viste || []).map((v) => ({ id: U.uid(), nome: v.nome, tipo: v.tipo || 'tabella', filtri: (v.filtri || []).map(([k, op, val]) => ({ col: idc[k], op, val: val === undefined ? '' : val })),
      ordine: v.ordine ? { col: idc[v.ordine[0]], dir: v.ordine[1] } : null, kanbanCol: v.kanban ? idc[v.kanban] : null, calCol: v.cal ? idc[v.cal] : null, tlCol: v.tl ? idc[v.tl] : null, tlScala: v.scala || 'giorni',
      cerca: '', nascoste: (v.nascoste || []).map((k) => idc[k]), persone: v.mie ? [io] : [], ritardo: false }));
    return { modello: m, ops, dopo, viste, descrizione: m.descrizione };
  }

  /* dalle operazioni alla board intera, nella forma che D.zeno.importa scrive in un colpo solo (e con il log vuoto) */
  function board(ops, utente) {
    const ora = U.ora(), b = { gruppi: {}, colonne: {}, elementi: {}, celle: {}, commenti: {}, allegati: {} };
    ops.forEach((op) => {
      if (op.t === 'crea' && b[op.tab]) b[op.tab][op.dati.id] = Object.assign({}, op.dati, { creato: ora, da: utente });
      else if (op.t === 'cella') b.celle[op.el + '|' + op.col] = { v: op.v, ver: 1, da: utente, il: ora };
    });
    return b;
  }

  /* ---------- anteprima in miniatura: un disegno 200 x 120 fatto dalle operazioni, nella vista che meglio racconta il modello.
     I colori di gruppi ed etichette sono quelli veri; il resto segue il tema con le classi mo-* di css/zeno.css ---------- */
  const n1 = (v) => Math.round(v * 10) / 10;
  const R = (x, y, w, h, r, cls, fill) => '<rect x="' + n1(x) + '" y="' + n1(y) + '" width="' + n1(Math.max(0, w)) + '" height="' + n1(h) + '"' + (r ? ' rx="' + r + '"' : '') + (cls ? ' class="' + cls + '"' : '') + (fill ? ' fill="' + Z.colore(fill) + '"' : '') + '/>';
  const giorni = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  function anteprima(ops, vista) {
    const b = board(ops, ''), calc = N.D.zeno.calcola(b), cella = (el, col) => (b.celle[el + '|' + col.id] || {}).v, oggi = U.oggi();
    const gruppi = U.ordina(Object.values(b.gruppi)), colonne = U.ordina(Object.values(b.colonne)), righe = (g) => U.ordina(Object.values(b.elementi).filter((e) => !e.padre && (!g || e.gruppo === g.id)));
    const stato = colonne.find((c) => c.tipo === 'stato'), opz = (c, id) => (c.opzioni || []).find((o) => o.id === id), lungo = (s, k, min, max) => Math.max(min, Math.min(max, String(s || '').length * k));
    const tinta = (e) => { const o = stato && opz(stato, cella(e.id, stato)); return o ? o.colore : (b.gruppi[e.gruppo] || {}).colore; };
    let s = '';
    if (vista === 'kanban' && stato) {
      const cols = stato.opzioni.slice(0, 4), w = (184 - (cols.length - 1) * 5) / cols.length;
      cols.forEach((o, i) => {
        const x = 8 + i * (w + 5), schede = righe().filter((e) => cella(e.id, stato) === o.id).slice(0, 3);
        s += R(x, 8, w, 104, 4, 'mo-k') + R(x + 4, 13, lungo(o.nome, 1.9, 16, w - 8), 5, 2.5, '', o.colore);
        schede.forEach((e, j) => { const y = 24 + j * 27; s += R(x + 3, y, w - 6, 23, 3, 'mo-c') + R(x + 3, y, 2.5, 23, 1, '', o.colore) + R(x + 9, y + 5, lungo(e.nome, 0.8, 14, w - 16), 3, 1.5, 'mo-n') + R(x + 9, y + 11, (w - 16) * 0.6, 3, 1.5, 'mo-v') + '<circle cx="' + n1(x + w - 8) + '" cy="' + (y + 17) + '" r="2.6" class="' + (colonne.some((c) => c.tipo === 'persona' && (cella(e.id, c) || []).length) ? 'mo-p' : 'mo-o') + '"/>'; });
      });
    } else if (vista === 'calendario') {
      const dc = colonne.find((c) => c.tipo === 'data') || colonne.find((c) => c.tipo === 'timeline'), wd = (new Date(oggi + 'T12:00:00').getDay() + 6) % 7, pieni = {};
      for (let i = 0; i < 7; i++) s += R(11 + i * 26.3, 8, 12, 3, 1.5, 'mo-v');
      for (let i = 0; i < 28; i++) s += R(8 + (i % 7) * 26.3, 16 + Math.floor(i / 7) * 24, 25.3, 23, 2, i === 7 + wd ? 'mo-og' : 'mo-g');
      if (dc) righe().forEach((e) => {
        const v = cella(e.id, dc), d = v && (v.da || v); if (!d) return;
        const i = 7 + wd + giorni(oggi, d), k = (pieni[i] = (pieni[i] || 0) + 1); if (i < 0 || i > 27 || k > 2) return;
        s += R(10 + (i % 7) * 26.3, 16 + Math.floor(i / 7) * 24 + 6 + (k - 1) * 7.5, 21.3, 5.5, 2, '', tinta(e));
      });
    } else if (vista === 'timeline') {
      const tc = colonne.find((c) => c.tipo === 'timeline') || colonne.find((c) => c.tipo === 'data'), l = tc ? righe().map((e) => { const v = cella(e.id, tc); return v ? { e, da: v.da || v, a: v.a || v.da || v } : null; }).filter(Boolean) : [];
      /* al massimo nove righe, prese a distanza regolare lungo tutta la board */
      const ordinati = gruppi.reduce((a, g) => a.concat(l.filter((r) => r.e.gruppo === g.id)), []), k = Math.min(9, ordinati.length), visti = ordinati.filter((r, i) => k === ordinati.length || Array.from({ length: k }, (_, j) => Math.round(j * (ordinati.length - 1) / (k - 1))).includes(i));
      const min = visti.map((r) => r.da).sort()[0] || oggi, max = visti.map((r) => r.a).sort().pop() || oggi, tot = Math.max(7, giorni(min, max) + 1), px = 132 / tot, x0 = 60;
      for (let i = 0; i <= 4; i++) s += '<path d="M' + n1(x0 + i * 33) + ' 6V114" class="mo-l"/>';
      visti.forEach((r, i) => { const y = 9 + i * 11.6; s += R(8, y + 2.5, lungo(r.e.nome, 0.9, 16, 44), 3, 1.5, 'mo-n') + R(x0 + giorni(min, r.da) * px, y, Math.max(4, (giorni(r.da, r.a) + 1) * px), 8, 4, calc.elementi[r.e.id] === 100 ? 'mo-fatta' : '', (b.gruppi[r.e.gruppo] || {}).colore); });
      if (oggi >= min && oggi <= max) s += '<path d="M' + n1(x0 + (giorni(min, oggi) + 0.5) * px) + ' 4V116" class="mo-oggi"/>';
    } else {
      /* tabella: i primi gruppi, con le celle disegnate secondo il tipo delle prime quattro colonne */
      const cols = colonne.slice(0, 4), per = gruppi.length > 3 ? 1 : gruppi.length === 3 ? 2 : 3; let y = 7;
      const segno = (c, e, x, yy) => {
        const v = c.tipo === 'avanzamento' ? calc.elementi[e.id] : cella(e.id, c), o = c.tipo === 'stato' ? opz(c, v) : null;
        if (c.tipo === 'stato') return o ? R(x, yy + 2, 21, 5, 2.5, '', o.colore) : R(x, yy + 2, 21, 5, 2.5, 'mo-g');
        if (c.tipo === 'persona') return '<circle cx="' + (x + 4) + '" cy="' + n1(yy + 4.5) + '" r="2.7" class="' + ((v || []).length ? 'mo-p' : 'mo-o') + '"/>';
        if (c.tipo === 'timeline') return v ? R(x, yy + 2.5, 21, 4, 2, 'mo-g') + R(x, yy + 2.5, calc.elementi[e.id] === 100 ? 21 : 9, 4, 2, 'mo-v') : '';
        if (c.tipo === 'valutazione') return [0, 1, 2, 3, 4].map((i) => '<circle cx="' + n1(x + 2 + i * 4.4) + '" cy="' + n1(yy + 4.5) + '" r="1.5" class="' + ((v || 0) > i ? 'mo-st' : 'mo-g') + '"/>').join('');
        if (c.tipo === 'avanzamento') return R(x, yy + 3, 21, 3, 1.5, 'mo-g') + (v ? R(x, yy + 3, 21 * v / 100, 3, 1.5, 'mo-ok') : '');
        if (c.tipo === 'dropdown') return (v || []).slice(0, 2).map((id, i) => { const t = opz(c, id); return t ? R(x + i * 11, yy + 2.5, 10, 4, 2, '', t.colore) : ''; }).join('');
        if (c.tipo === 'checkbox') return R(x + 1, yy + 1.5, 6, 6, 1.5, v ? 'mo-ok' : 'mo-o');
        if (c.tipo === 'numero') return v == null ? '' : R(x + 7, yy + 3, 14, 3, 1.5, 'mo-n');
        return v ? R(x, yy + 3, c.tipo === 'data' ? 14 : 18, 3, 1.5, c.tipo === 'link' ? 'mo-lk' : 'mo-v') : '';
      };
      gruppi.forEach((gr) => {
        const l = righe(gr).slice(0, per); if (y + 8 + Math.max(1, l.length) * 10 > 118) return;
        s += R(8, y, lungo(gr.nome, 2, 18, 60), 5, 2.5, '', gr.colore); y += 8;
        (l.length ? l : [null]).forEach((e) => {
          s += R(8, y, 184, 9, 2, 'mo-r') + R(8, y, 2.5, 9, 1, '', gr.colore);
          if (e) s += R(14, y + 3, lungo(e.nome, 1.2, 20, 64), 3, 1.5, 'mo-n') + cols.map((c, i) => segno(c, e, 86 + i * 27, y)).join('');
          else s += R(14, y + 3, 30, 3, 1.5, 'mo-g');
          y += 10;
        });
        y += 4;
      });
    }
    return '<svg class="mo-svg" viewBox="0 0 200 120" aria-hidden="true" focusable="false">' + s + '</svg>';
  }
  const memoria = {};
  const miniatura = (id) => memoria[id + U.oggi()] || (memoria[id + U.oggi()] = anteprima(componi(id).ops, trova(id).vista));

  /* cosa contiene un modello, in parole: serve alla finestra "Nuova board" */
  const riassunto = (id) => { const m = trova(id); return { gruppi: m.gruppi.map((g) => g[0]), colonne: m.colonne.map((c) => c[1]), viste: (m.viste || []).map((v) => v.nome) }; };

  /* riempie una board appena creata con un modello, a nome di chi crea: gruppi, colonne ed elementi in un colpo solo e con il log vuoto, poi
     ciò che lascia traccia nel log, la descrizione e le viste salvate. Se si ferma dopo la prima scrittura la board c'è: `manca` dice che cosa */
  async function scrivi(d, id, esempi) {
    const D = N.D, io = N.Shell.utente.id, x = componi(id, { esempi: esempi !== false, utente: io }); await D.zeno.importa(d.id, board(x.ops, io)); x.manca = '';
    try {
      if (x.dopo.length) { const e = await D.zeno.applica(d.id, x.dopo); if ((e.rifiutate || []).length || (e.conflitti || []).length) throw new Error('alcune modifiche di esempio non sono state accettate'); }
      if (x.descrizione) await D.documenti.descrivi(d.id, x.descrizione);
      for (const v of x.viste) await D.zeno.salvaVista(Object.assign({ board: d.id }, v));
    } catch (e) { console.warn(e); x.manca = (e && e.message) || 'descrizione o viste salvate non sono arrivate'; }
    return x;
  }
  /* board nuova da un modello, tutta o niente: se il contenuto non arriva la board non resta in elenco */
  async function crea(titolo, id, esempi) { const D = N.D, d = await D.documenti.crea('zeno', titolo); try { await scrivi(d, id, esempi); } catch (e) { await D.documenti.elimina(d.id).catch(() => { /* resta vuota */ }); throw e; } return d; }

  Z.modelli = { elenco: MODELLI.map((m) => ({ id: m.id, nome: m.nome, breve: m.breve, vista: m.vista })), ESEMPIO: { id: ESEMPIO.id, nome: ESEMPIO.nome, breve: ESEMPIO.breve }, trova, componi, board, scrivi, crea, anteprima, miniatura, riassunto };
})(window.N = window.N || {});

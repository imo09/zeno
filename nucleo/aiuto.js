/* nucleo - spiegazioni: icone "i" con una nuvoletta breve (titolo, una o due frasi, "Approfondisci") e la Guida a paragrafi fissi.
   "i" e Guida leggono le stesse voci. Le icone si spengono nelle Impostazioni; la Guida resta sempre raggiungibile da lì. */
(function (N) {
  'use strict';
  const U = N.U, UI = N.UI, esc = U.esc, ico = UI.ico;
  const PROVA = !N.D || N.D.modo === 'prova';
  const PAR = [['serve', 'A cosa serve'], ['come', 'Come funziona'], ['opzioni', 'Opzioni'], ['esempio', 'Esempio'], ['attenzione', 'Attenzione']];

  const A = {
    capitoli: [],
    /* capitoli comuni alle due app; ogni app aggiunge i suoi prima di questi */
    COMUNI: [
      { id: 'accesso', titolo: 'Accesso', breve: 'Entri con email e password, oppure con un codice di 6 cifre che ricevi da noreply@nautargo.com. "Resta collegato" decide per quanto.',
        serve: 'Riconosce chi sei, così vedi solo i documenti tuoi e quelli condivisi con te.',
        come: 'La prima volta scrivi l\'email e premi "Ricevi il codice": con il codice nasce il conto, e subito dopo ti viene proposto di impostare una password. Da allora entri con email e password. Il codice via email resta sempre disponibile, anche se la password è dimenticata o bloccata.',
        opzioni: '"Resta collegato" acceso: resti dentro su questo dispositivo per 60 giorni, rinnovati ogni volta che usi l\'app. Spento: fino alla chiusura del browser, e al massimo 12 ore. La password ha da 8 a 200 caratteri; la imposti o la cambi dal Profilo. Con "Più tardi" la rimandi: un segno sul menu del profilo la ricorda finché manca.',
        attenzione: 'Il codice vale 10 minuti e si può chiedere di nuovo dopo un minuto. Dopo 5 password errate la password resta bloccata 15 minuti. Per cambiare password serve quella attuale, tranne nei 10 minuti dopo un accesso con il codice: se l\'hai dimenticata, entra con il codice e scegline una nuova. Cambiarla scollega gli altri dispositivi.' + (PROVA ? ' In modalità prova l\'email non parte: il codice compare a schermo e puoi entrare con un pulsante per ogni ruolo.' : '') },
      { id: 'dispositivi', titolo: 'Dispositivi collegati', breve: 'L\'elenco dei telefoni e dei computer in cui sei dentro con il tuo conto, in iris e in zeno.',
        serve: 'Vedi dove il tuo conto è aperto e chiudi l\'accesso dove non serve più, per esempio su un computer non tuo.',
        come: 'Dal menu del profilo apri il Profilo e poi "Dispositivi collegati". Ogni riga dice app, browser e sistema, e quando è stato usato l\'ultima volta; quello da cui guardi è segnato "questo dispositivo".',
        opzioni: '"Scollega" chiude l\'accesso su un dispositivo. "Esci dagli altri" li chiude tutti tranne questo.',
        attenzione: 'Un dispositivo scollegato deve entrare di nuovo, con la password o con il codice. Entrare da un dispositivo nuovo non chiude gli altri.' + (PROVA ? ' In modalità prova i dispositivi sono simulati su questo browser.' : '') },
      { id: 'app', titolo: 'Passare tra iris e zeno', breve: 'Il selettore "iris | zeno" in alto porta all\'altra app senza chiedere di nuovo l\'accesso.',
        serve: 'Le due app usano lo stesso conto: lavori nell\'una e nell\'altra senza rifare l\'accesso.',
        come: 'Tocca il nome dell\'altra app nella barra in alto. L\'app salva, poi apre l\'altra con te già dentro, per la stessa durata dell\'accesso da cui parti. Sugli schermi stretti, dentro un documento, la voce "Vai a ..." è nel menu del profilo.',
        attenzione: PROVA ? 'In modalità prova i dati restano nel browser e le due app non li condividono: il selettore apre semplicemente l\'altra app.' : 'Il passaggio vale una volta sola e per pochi secondi: se scade, nell\'altra app compare la normale schermata di accesso.' },
      { id: 'condivisione', titolo: 'Condivisione e ruoli', breve: 'Inviti dalla rubrica o con un link; ogni persona ha un ruolo: Proprietario, Editor o Lettore.',
        serve: 'Decide chi vede e chi modifica un documento.',
        come: 'Dal pulsante Condividi scegli un contatto e il ruolo, oppure crei un link con ruolo e scadenza. Chi non ha ancora un account riceve un invito che si attiva al primo accesso.',
        opzioni: 'Proprietario: tutto, compresi inviti, ruoli e cestino. Editor: modifica i contenuti. Lettore: legge, esporta e commenta.',
        attenzione: 'Un link vale per chiunque lo riceva finché non scade o lo revochi.' },
      { id: 'eliminazione', titolo: 'Cestino, uscita ed eliminazione', breve: 'Un documento eliminato va nel cestino e si ripristina; da lì si può cancellare per sempre.',
        serve: 'Niente sparisce per sbaglio: l\'eliminazione definitiva è un passo separato, con conferma.',
        come: 'Dal menu di un documento scegli "Sposta nel cestino"; nella pagina iniziale apri il Cestino per ripristinarlo o, con l\'icona del bidone, eliminarlo per sempre. Finché è nel cestino si legge ma non si modifica.',
        opzioni: 'Su un documento condiviso con te trovi "Esci dal documento": non lo vedrai più, per gli altri resta com\'è.' + (PROVA ? '' : ' Nel menu del profilo "Esci da tutti i dispositivi" chiude l\'accesso ovunque; nel Profilo "Elimina il conto" cancella profilo, rubrica e tutti i tuoi documenti.'),
        attenzione: 'L\'eliminazione definitiva' + (PROVA ? '' : ' e quella del conto') + ' non si annulla: se ti serve una copia, scarica prima un backup.' },
      { id: 'rubrica', titolo: 'Rubrica', breve: 'I tuoi collaboratori, gli stessi in zeno e in iris.',
        serve: 'Ti evita di riscrivere le email ogni volta che condividi.',
        come: 'Dal menu del tuo profilo apri Rubrica e aggiungi nome ed email esatta. Non esiste un elenco pubblico degli utenti.' },
      { id: 'sincronizzazione', titolo: 'Sincronizzazione e offline', breve: 'Il pulsante in alto dice se tutto è salvato, se ci sono modifiche in coda o se sei offline.',
        serve: 'Puoi lavorare anche senza rete: le modifiche restano in coda e partono al rientro.',
        come: 'Ogni modifica si salva subito sul dispositivo e poi sul server. Se nel frattempo qualcun altro ha cambiato la stessa cella di zeno, l\'app ti fa scegliere quale versione tenere; in iris le modifiche si fondono da sole.',
        opzioni: PROVA ? '"Simula offline" serve a provare questo comportamento in modalità prova.' : 'Senza rete restano leggibili i documenti già aperti su questo dispositivo.',
        attenzione: PROVA ? 'In modalità prova i dati restano in questo browser: tempo reale e presenza funzionano tra schede dello stesso browser.' : 'Con Esci le copie tenute su questo dispositivo vengono cancellate: i documenti restano sul server.' },
      { id: 'backup', titolo: 'Backup', breve: 'Un file con tutti i tuoi documenti, da conservare dove vuoi.',
        serve: 'È la tua copia di sicurezza, anche se il servizio avesse problemi.',
        come: 'Tocca l\'ingranaggio in alto, apri Backup e premi "Scarica backup". "Ripristina da file" dice prima che cosa contiene il file, poi aggiunge i documenti come copie, senza toccare quelli esistenti.',
        attenzione: 'Un puntino sull\'ingranaggio ricorda il backup quando l\'ultimo ha più di 7 giorni.' },
      { id: 'salvataggio', titolo: 'Salvataggio', breve: 'Ogni modifica si salva da sola' + (PROVA ? ' su questo dispositivo' : ' sul server') + '; se non riesce, l\'app lo dice e propone il rimedio.',
        serve: 'Non perdere lavoro senza saperlo.',
        come: PROVA ? 'In modalità prova i dati stanno nell\'archivio di questo browser. Se l\'archivio manca o è pieno compare una striscia sotto la barra: "Scarica backup" mette al sicuro i documenti, "Riprova" tenta di nuovo.'
          : 'Se la rete manca o il server non risponde, l\'avviso dice "Non salvato": la modifica va rifatta quando lo stato in alto torna "Sincronizzato". Dentro un documento aperto le modifiche restano in coda e partono da sole.',
        attenzione: 'Se all\'avvio i dati salvati non si leggono, l\'app non riparte vuota: lo dice e non cancella nulla.' + (PROVA ? ' La navigazione privata e la pulizia dei dati del browser cancellano ciò che è salvato sul dispositivo: per questo c\'è il backup.' : '') },
      { id: 'impostazioni', titolo: 'Impostazioni e spiegazioni', breve: 'Tema, schermata di avvio, icone "i", Guida e backup: tutto dall\'ingranaggio in alto.',
        serve: 'Adatta l\'app a come ti trovi meglio.',
        come: 'Tocca l\'ingranaggio. Ogni scelta vale subito, senza conferma: il tema, la schermata di avvio, le icone "i" accese o spente.',
        opzioni: 'Tema: chiaro, scuro o automatico, che segue il dispositivo. Schermata di avvio: a tempo (dura poco più di un secondo e un tocco la salta), a tocco (resta finché non tocchi) oppure spenta.',
        attenzione: 'Spegnere le icone non toglie la Guida: resta sempre nelle Impostazioni. Con "riduci movimento" attivo sul dispositivo la schermata a tempo non compare.' },
      { id: 'aggiornamenti', titolo: 'Versione e aggiornamenti', breve: 'Quando esce una versione nuova compare un avviso con il pulsante "Aggiorna".',
        serve: 'Avere l\'ultima versione senza perdere ciò che stai facendo.',
        come: '"Aggiorna" salva, ricarica l\'app sulla versione nuova e lo conferma. Se lasci passare l\'avviso, il pulsante resta in fondo alle Impostazioni, accanto al numero di versione.',
        attenzione: 'Se non fai nulla, la versione nuova entra alla prossima apertura dell\'app.' }
    ],
    attive() { return (((N.Shell || {}).utente || {}).preferenze || {}).spiegazioni !== false; },
    /* l'icona da mettere accanto a una funzione; vuota se le spiegazioni sono spente. Un rimando senza voce nella Guida è un errore */
    i(id) {
      if (!id) return ''; if (!A.trova(id)) { console.error('Guida: nessuna voce "' + id + '"'); return ''; }
      return A.attive() ? '<button type="button" class="ibtn" data-aiuto="' + esc(id) + '" data-pop aria-label="Spiegazione" title="Spiegazione">i</button>' : '';
    },
    trova(id) { return A.capitoli.find((c) => c.id === id); },
    nuvoletta(b) {
      const c = A.trova(b.dataset.aiuto); if (!c) return;
      const p = UI.pop(b, '<div class="nuv"><b>' + esc(c.titolo) + '</b><p>' + esc(c.breve) + '</p><button class="btn sm link" data-guida="' + esc(c.id) + '">Approfondisci</button></div>', { noFocus: true, destra: false });
      p.querySelector('[data-guida]').onclick = () => { UI.chiudiPop(); A.guida(c.id); };
    },
    /* la Guida: l'elenco delle voci, chiuse, con aperta quella richiesta; ogni voce segue gli stessi paragrafi */
    guida(id) {
      const w = UI.modale('<h2>Guida di ' + esc(N.Shell.cfg.nome) + '</h2><div class="gvoci">' + A.capitoli.map((c) => '<details class="gvoce" name="guida" data-cap="' + esc(c.id) + '"' + (c.id === id ? ' open' : '') + '><summary>' + esc(c.titolo) + ico('chevd') + '</summary><p class="gbreve">' + esc(c.breve) + '</p>' +
        PAR.filter(([k]) => c[k]).map(([k, t]) => '<p><b>' + t + '.</b> ' + esc(c[k]) + '</p>').join('') + '</details>').join('') + '</div>', { classe: 'media' });
      const v = id && w.el.querySelector('[data-cap="' + id + '"]'), box = w.el.querySelector('.gvoci');
      if (v) setTimeout(() => { box.scrollTop = v.offsetTop - box.offsetTop; }, 30);
    }
  };
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-aiuto]'); if (!b) return;
    e.preventDefault(); e.stopPropagation(); A.nuvoletta(b);
  }, true);

  N.Aiuto = A;
})(window.N = window.N || {});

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
      { id: 'app', titolo: 'Passare tra iris e zeno', breve: 'Il selettore "iris | zeno | iris + zeno" in alto porta all\'altra app, o alla pagina dei documenti collegati, senza chiedere di nuovo l\'accesso.',
        serve: 'Le due app usano lo stesso conto: lavori nell\'una e nell\'altra senza rifare l\'accesso.',
        come: 'Tocca il nome dell\'altra app nella barra in alto. L\'app salva, poi apre l\'altra con te già dentro, per la stessa durata dell\'accesso da cui parti. Sugli schermi stretti, dentro un documento, la voce "Vai a ..." è nel menu del profilo. Anche i segni "in zeno" sui post-it, le schede vive e le strisce dei documenti collegati portano dritto al documento o all\'attività giusta.',
        attenzione: PROVA ? 'In modalità prova i dati restano nel browser e le due app non li condividono: il selettore apre semplicemente l\'altra app.' : 'Il passaggio vale una volta sola e per pochi secondi: se scade, nell\'altra app compare la normale schermata di accesso.' },
      { id: 'insieme', titolo: 'iris + zeno', breve: 'La voce "iris + zeno" del selettore mostra i documenti collegati tra loro, a gruppi, con il motivo di ogni legame.',
        serve: 'Vedere insieme tutto ciò che riguarda lo stesso lavoro: la lavagna dove è nato e la board dove va avanti.',
        come: 'I gruppi non si creano: nascono quando mandi post-it o voti a zeno tenendoli collegati, apri la lavagna di un elemento, inserisci una scheda viva o crei due documenti gemelli. Le board mostrano la percentuale di avanzamento. In fondo ci sono i documenti senza collegamenti.',
        opzioni: 'Il nome del gruppo viene dal documento più collegato; con la matita lo cambi, e lo vedi solo tu.',
        attenzione: 'Un legame si vede solo se puoi aprire entrambi i documenti. Togliendo l\'ultimo legame il documento torna tra quelli senza collegamenti.' + (PROVA ? ' In modalità prova la voce compare solo se le due app condividono l\'indirizzo.' : '') },
      { id: 'accessi', titolo: 'Accessi da sistemare', breve: 'Quando due documenti sono collegati, l\'app segnala chi è in uno e non nell\'altro. Decidi tu se invitarlo.',
        serve: 'Evitare che un collegamento porti qualcuno davanti a una porta chiusa.',
        come: 'Gli avvisi compaiono in Condividi, nella pagina "iris + zeno" e appena nasce un legame. "Serve" vuol dire che la persona ne ha bisogno: è owner di un\'attività collegata, o ha provato a modificarla. "Facoltativo" vuol dire solo che è in un documento collegato. "Invita come ..." manda un invito con il ruolo proposto, "Ignora" toglie l\'avviso per te.',
        opzioni: 'Chi apre un documento che non è condiviso con lui trova "Chiedi accesso": la richiesta arriva agli Admin dentro l\'app, che la accettano come Editor o Lettore, o la rifiutano. Dopo un rifiuto si può chiedere di nuovo il giorno dopo.',
        attenzione: 'Nessun accesso si allarga da solo: collegare due documenti non condivide nulla. Gli avvisi li vede chi ha accesso a entrambi e può invitare in quello che manca.' },
      { id: 'assistente', titolo: 'Assistente', breve: PROVA ? 'Con il server, l\'assistente prepara bozze e riassunti a partire da ciò che gli chiedi. In modalità prova non c\'è.' : 'Chiedi a parole una bozza o un riassunto: Claude, un servizio di Anthropic, prepara una proposta e tu decidi se applicarla.',
        serve: 'Partire da una descrizione invece che dal foglio bianco, rimettere in ordine ciò che c\'è, capire in fretta un documento lungo.',
        come: 'Il pulsante "Assistente" c\'è per chi è stato abilitato da chi gestisce la piattaforma: se non lo vedi, chiedi a lui. Aprilo nel documento, scrivi o detta che cosa ti serve e scegli se lavorare su ciò che hai selezionato o su tutto. La risposta compare come bozza: "Applica" la mette nel documento, "Scarta" la butta. Dopo averla applicata puoi annullarla.',
        opzioni: 'Editor e Admin chiedono proposte e riassunti, i Lettori solo riassunti. Il modello si sceglie nel pannello: Opus è il più capace, Haiku il più economico. In iris "Azioni" trova le cose da fare scritte sulla lavagna e le manda a zeno.',
        attenzione: 'La prima volta va attivato: ciò che chiedi e il contenuto su cui lavora vengono mandati ad Anthropic, che può conservarli fino a 30 giorni. C\'è un tetto di spesa al giorno e al mese per persona. Claude può sbagliare: controlla la bozza prima di applicarla.' },
      { id: 'condivisione', titolo: 'Condivisione e ruoli', breve: 'Dal pulsante Condividi inviti le persone per email; ognuna ha un ruolo: Admin, Editor o Lettore. Uno degli Admin è il titolare.',
        serve: 'Decide chi vede, chi modifica e chi gestisce un documento.',
        come: 'Apri Condividi, scrivi un\'email (o scegli un contatto della rubrica scrivendone il nome), scegli il ruolo e premi Invita. Sotto trovi le persone del documento con il loro ruolo e gli inviti ancora in attesa.',
        opzioni: 'Admin: invita con ogni ruolo, cambia il ruolo di Editor e Lettori, li toglie, gestisce link e lettura con il link, sposta nel cestino. Editor: modifica i contenuti e invita come Editor o Lettore. Lettore: legge, commenta ed esporta. Gli Admin possono essere più di uno e tra loro non si cambiano il ruolo né si tolgono: lo fa solo il titolare.',
        attenzione: 'Ognuno vede in Condividi solo ciò che può fare. Le email delle persone le vedono gli Admin; gli altri vedono nomi e immagini. Le azioni di gestione restano scritte in "Attività di gestione", visibile agli Admin.' },
      { id: 'inviti', titolo: 'Inviti via email', breve: 'Chi inviti riceve da noreply@nautargo.com un\'email con il link al documento: lo legge subito, e per modificarlo accede con quell\'indirizzo.',
        serve: 'Portare una persona nel documento anche se non ha ancora un conto.',
        come: 'L\'email dice chi invita, il titolo, il ruolo e porta il link. Aprendolo si legge il documento; "Accedi per modificare" manda un codice all\'indirizzo invitato, e con quel codice nasce il conto. Chi ha già un conto entra subito nel documento.',
        opzioni: 'Un invito in attesa si può ritirare, oppure inviare di nuovo dopo 24 ore: il link di prima smette di valere. Accanto a ogni invito c\'è chi lo ha mandato. Un Editor vede e ritira solo gli inviti mandati da lui.',
        attenzione: 'Il link inoltrato ad altri fa solo leggere: senza il codice arrivato all\'indirizzo invitato non si entra. Si possono mandare al massimo 20 inviti al giorno. L\'email non contiene testo libero.' + (PROVA ? ' In modalità prova l\'email non parte: l\'avviso dopo l\'invito offre "Apri il link".' : '') },
      { id: 'lettura', titolo: 'Lettura con il link', breve: 'Chi apre un link di lettura, o il link di un invito, vede il documento senza accedere: può solo guardare.',
        serve: 'Far vedere un documento a chi non ha un conto, senza dargli modo di cambiarlo.',
        come: 'In Condividi, alla voce "Lettura con il link", un Admin crea un link di lettura con o senza scadenza e lo manda a chi vuole. Chi lo apre vede il contenuto, i nomi e le immagini dei collaboratori, in una barra ridotta con la scritta "Sola lettura".',
        opzioni: 'L\'interruttore "Chi ha un link può leggere senza accedere" vale per tutto il documento: è acceso in partenza.',
        attenzione: 'Chi legge con il link non commenta, non esporta, non vede lo storico né le email. Spegnere l\'interruttore fa cadere subito tutti i link di lettura e la lettura dagli inviti già mandati: riaccendendolo non tornano validi, ne servono di nuovi.' },
      { id: 'cessione', titolo: 'Titolare e cessione', breve: 'Il titolare è l\'Admin sul cui spazio conta il documento, all\'inizio chi lo crea. Può cederlo a un Admin o a un Editor.',
        serve: 'Passare un documento a chi lo porterà avanti, senza perderne l\'accesso.',
        come: 'In Condividi apri "Cedi il documento", scegli la persona e conferma. Lei diventa titolare e Admin; tu resti Admin.',
        opzioni: 'Solo il titolare elimina per sempre il documento, cambia il ruolo degli altri Admin o li toglie, e cede il documento.',
        attenzione: 'La cessione non si annulla da sola: per riavere il documento serve che il nuovo titolare lo ceda di nuovo. Se chi lo riceve non ha più spazio, la cessione non riesce. Il titolare non può uscire dal documento: prima lo cede.' },
      { id: 'gestione', titolo: 'Gestione piattaforma', breve: 'Una pagina riservata a chi gestisce la piattaforma: cerca i documenti e ne sistema persone, ruoli e titolare.',
        serve: 'Rimediare quando un documento resta senza chi lo gestisce, o quando serve cambiarne il titolare.',
        come: 'Dal menu del profilo apri "Gestione piattaforma". L\'elenco mostra solo i dati di gestione: titolo, app, titolare, numero di persone, ultima modifica. Dal menu di ogni documento si aprono persone e ruoli e il registro. La scheda "Assistente" dice chi può usarlo: cerchi una persona e accendi o spegni "Assistente" per lei; chi gestisce la piattaforma lo può usare sempre. Più sotto mostra quanto si spende e regola tetti, modello iniziale e interruttore generale. La scheda "Registro del master" raccoglie le ultime azioni fatte da qui su tutti i documenti, anche su quelli eliminati per sempre.',
        opzioni: '"Aggiungimi al documento" ti mette tra i collaboratori con il ruolo che scegli: solo così ne apri il contenuto. Finché non sei nel documento, dei suoi link vedi tipo, ruolo, scadenza e creazione, non l\'indirizzo: li puoi revocare, non copiare.',
        attenzione: 'Ogni azione fatta da qui resta nel registro del documento, con il segno "master", e la vedono i suoi Admin. Togliere l\'assistente a una persona ferma anche la richiesta che ha in corso; i suoi consumi restano. La voce compare solo a chi è indicato come gestore nella configurazione del server: da qui non si aggiungono e non si cambiano i gestori.' },
      { id: 'eliminazione', titolo: 'Cestino, uscita ed eliminazione', breve: 'Un documento eliminato va nel cestino e si ripristina; da lì si può cancellare per sempre.',
        serve: 'Niente sparisce per sbaglio: l\'eliminazione definitiva è un passo separato, con conferma.',
        come: 'Dal menu di un documento un Admin sceglie "Sposta nel cestino"; nella pagina iniziale apre il Cestino per ripristinarlo. Con l\'icona del bidone il titolare lo elimina per sempre. Finché è nel cestino si legge ma non si modifica.',
        opzioni: 'Su un documento condiviso con te trovi "Esci dal documento": non lo vedrai più, per gli altri resta com\'è.' + (PROVA ? '' : ' Nel menu del profilo "Esci da tutti i dispositivi" chiude l\'accesso ovunque; nel Profilo "Elimina il conto" cancella profilo, rubrica e i documenti di cui sei titolare (quelli con altri Admin passano a loro).'),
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

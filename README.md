# zeno

Board di lavoro di nautargo, PWA statica pubblicata con GitHub Pages su `zeno.nautargo.com`. Nessun passaggio di build: i file del repository sono quelli serviti.

- `nucleo/`: guscio comune a iris, identico nei due repository (accesso, impostazioni, aiuto, stile, strato dati). Il server comune sta nel repository iris, cartella `server/`.
- `versione.js`: l'unico punto in cui si scrivono nome e versione.
- `nucleo/modelli.js`: catalogo dei modelli (nove board pronte e la board di esempio "Trasloco"), scritti come elenchi di operazioni; `js/partenze.js`: striscia dei modelli nella pagina iniziale, finestra "Nuova board", benvenuto a pagina iniziale vuota.
- `privacy.html`: informativa sulla privacy, uguale nelle due app. `sw.js`: elenco dei file tenuti per l'uso senza rete, informativa compresa.
- Sicurezza della pagina: `index.html` e `privacy.html` dichiarano la regola di sicurezza dei contenuti in un `meta`. Il divieto di mostrare l'app nella cornice di un altro sito (`frame-ancestors`) vale solo come intestazione del server, e GitHub Pages non permette di aggiungerne: per questo `nucleo/avvio.js` controlla `window.top` e dentro una cornice l'app non parte. `connect-src` ammette anche il server locale sulla porta 8787: serve allo sviluppo in locale e alle prove, che usano la pagina così com'è.
- Stato e scelte fino alla 0.5: `iris-zeno-handoff-0.5.md` nel repository iris. Piano della 0.7 e delle versioni seguenti: `iris-zeno-piano-0.7.md`; stato della 0.8 e della 0.9: `iris-zeno-handoff-0.8.md` e `iris-zeno-handoff-0.9.md`, sempre nel repository iris.

## Novità della 0.9

1. **Assistente**: dal pulsante "Assistente" si chiede a parole una proposta o un riassunto a Claude, un servizio di Anthropic. La risposta è una bozza: cambia la board solo chi preme "Applica", e "Annulla" rimette ciò che c'era, tranne quello che nel frattempo è stato cambiato.
2. **Proposte**: gruppi, elementi e sotto-elementi da una descrizione; nomi più chiari, attività scomposte, scadenze, priorità, ordine, su tutta la board o sugli elementi selezionati. Se manca la colonna per una scadenza o una priorità, la bozza propone di aggiungerla.
3. **Che cosa non parte**: owner, link, commenti e allegati restano sul server.
4. **Voce** e **consumi**: come in iris.
5. **Chi può usarlo**: il master sempre; ogni altra persona solo dopo che il master l'ha abilitata da "Gestione piattaforma", scheda "Assistente". Per gli altri il pulsante non c'è.

Il pannello è `nucleo/assistente.js`, uguale nelle due app; `js/assistente.js` legge la board e trasforma la proposta in operazioni. Arrivano alla prima apertura. Le prove sono nel repository iris, `prove/assistente.js`.

## Novità della 0.8

1. **Attività da iris**: i post-it e i voti mandati da una lavagna arrivano come elementi, con la colonna "Origine" che riporta al post-it; quelli appena arrivati sono in evidenza.
2. **Lavagna di un elemento**: nel dettaglio, sezione "Lavagna", si crea o si apre la lavagna di iris collegata; per la board la stessa voce è nel menu.
3. **Gemelle**: con i modelli "Azioni" (nuovo), "Riunioni e azioni", "Progetto a fasi" e "Segnalazioni" nasce anche la lavagna gemella in iris.
4. **iris + zeno** e **Accessi da sistemare**: come in iris (`nucleo/insieme.js`).

I collegamenti sono in `js/lavagne.js`. Le prove delle due app insieme sono nel repository iris, `prove/legami.js`.

## Novità della 0.7

1. **Punti di partenza**: catalogo di modelli pronti, striscia nella pagina iniziale, benvenuto a pagina iniziale vuota con "Apri un esempio completo" (creato solo su richiesta).
2. **Accesso**: password accanto al codice via email, "Resta collegato", dispositivi collegati nel Profilo, passaggio tra zeno e iris dal selettore nella barra.
3. **Ruoli**: Admin, Editor e Lettore; uno degli Admin è il titolare, che può cedere la board. "Condividi" invita per email e mostra inviti in attesa, link e attività di gestione.
4. **Lettura con il link**: chi apre il link di un invito o un link di lettura vede la board senza conto, con nomi e immagini dei collaboratori e mai le email; apre il dettaglio e scarica gli allegati; non vede commenti e storico, non esporta, e sul suo dispositivo non resta nulla. Un Admin la spegne da "Condividi".
5. **Gestione piattaforma**, per il master indicato nella configurazione del server: documenti con i soli dati di gestione, persone e ruoli, "Registro del master".
6. **Commenti**: il testo lo cambia solo l'autore; elimina l'autore o un Admin.

## Prove

Con Playwright installato, dalla radice.

- `node prove/guscio.js` e `node prove/contrasti.js`: dotazione comune, le stesse di iris; servono i file da sole (`prove/aiuto.js`).
- `node prove/fumo.js`: la board in modalità prova. Prima `python3 -m http.server 8124` dalla radice (con un'altra porta: `ZENO_URL=http://localhost:8795/ node prove/fumo.js`).
- `node prove/nuvola.js`: con il server locale acceso (repository iris, `server/README.md`) e le pagine servite come sopra; con altre porte `ZENO_URL=http://localhost:8795/ API=http://localhost:8788 node prove/nuvola.js`.

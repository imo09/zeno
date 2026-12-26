# zeno

Board di lavoro di nautargo, PWA statica pubblicata con GitHub Pages su `zeno.nautargo.com`. Nessun passaggio di build: i file del repository sono quelli serviti.

- `nucleo/`: guscio comune a iris, identico nei due repository (accesso, impostazioni, aiuto, stile, strato dati). Il server comune sta nel repository iris, cartella `server/`.
- `versione.js`: l'unico punto in cui si scrivono nome e versione.
- `js/modelli.js`: catalogo dei modelli (otto board pronte e la board di esempio "Trasloco"), scritti come elenchi di operazioni; `js/partenze.js`: striscia dei modelli nella pagina iniziale, finestra "Nuova board", benvenuto a pagina iniziale vuota.
- Stato, scelte e cose da fare: `iris-zeno-handoff-0.5.md` nel repository iris.
- Prove (serve Playwright; prima `python3 -m http.server 8124` dalla radice): `node prove/fumo.js` (modalità prova), `node prove/nuvola.js` (con il server locale acceso), `node prove/contrasti.js`, `node prove/guscio.js` (dotazione comune).

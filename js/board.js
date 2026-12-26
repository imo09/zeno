/* zeno - copia locale della board, coda delle modifiche ("posta in uscita"), invio e conflitti per cella
   (punti 144, 168, 274-279). Lo schermo non aspetta mai la rete: ogni modifica si applica subito qui.
   Che cosa si può fare lo dice il guscio (N.Shell.permessi): Admin ed Editor modificano, il Lettore commenta ed esporta,
   chi legge con un link (ospite, senza utente) guarda soltanto: non ha coda e nulla di suo parte verso il server. */
(function (N) {
  'use strict';
  const U = N.U, D = N.D, UI = N.UI;
  const Z = N.Z = N.Z || {};

  class Board {
    constructor(doc, utente) {
      this.id = doc.id; this.doc = doc; this.utente = utente; this.dati = null; this.coda = []; this.inviando = false;
      this.conflitti = []; this.nonInviate = []; this.asc = []; this.cambiate = new Set();
      this.inVolo = 0; this.tentativi = 0; this.ritento = null; this.giro = 0; this.lettaIl = 0;
      this.io = utente ? utente.id : null; this.permessi = N.Shell.permessi(doc);
      this.chiaveCoda = this.io ? 'zcoda:' + this.io + ':' + doc.id : null;
    }
    on(f) { this.asc.push(f); }
    avvisa(why) { this.asc.forEach((f) => f(why)); }
    get puoModificare() { return this.permessi.modifica; }
    /* scrive qualcosa chi modifica o commenta: per tutti gli altri la coda resta vuota */
    get scrive() { return !!this.io && (this.permessi.modifica || this.permessi.commenta); }
    leggiCoda() { if (!this.scrive) return []; try { return JSON.parse(sessionStorage.getItem(this.chiaveCoda) || '[]'); } catch (e) { return []; } }
    salvaCoda() { if (!this.scrive) return; try { sessionStorage.setItem(this.chiaveCoda, JSON.stringify(this.coda)); } catch (e) { /* */ } N.Sync.imposta({ attesa: this.coda.length }); }

    /* legge la board dal server e ci rimette sopra le modifiche locali ancora in coda (quelle già inviate sono nella risposta, le altre
       restano in coda: nessuna si perde e nessuna parte due volte). Le letture possono accavallarsi (avviso di un altro, fine di un invio,
       riconnessione): vale l'ultima partita, e una risposta più vecchia che arriva dopo non la sovrascrive */
    async carica() {
      const giro = ++this.giro, server = Z.sana(await D.zeno.carica(this.id));
      if (giro !== this.giro && this.dati) return this;
      const prima = this.dati; this.lettaIl = Date.now();
      this.coda = this.leggiCoda();
      this.coda.forEach((op) => Board.applica(server, op, this.io));
      this.cambiate = new Set();
      if (prima) Object.keys(server.celle).forEach((k) => { if (!prima.celle[k] || prima.celle[k].ver !== server.celle[k].ver) this.cambiate.add(k); });
      this.dati = server; this.ricalcola(); N.Sync.imposta({ attesa: this.coda.length });
      return this;
    }

    /* applica un'operazione alla copia locale, con la stessa logica del server ma senza controlli */
    static applica(b, op, uid) {
      const ora = U.ora();
      if (op.t === 'cella') { const k = op.el + '|' + op.col, cur = b.celle[k]; b.celle[k] = { v: op.v, ver: cur ? cur.ver : 0, da: uid, il: ora, locale: true }; }
      else if (op.t === 'crea') b[op.tab][op.dati.id] = Object.assign({ creato: ora, da: uid }, op.dati);
      else if (op.t === 'agg' && b[op.tab][op.id]) b[op.tab][op.id] = Object.assign({}, b[op.tab][op.id], op.dati);
    }

    /* accoda: due modifiche della stessa cella in coda diventano una sola, con la versione di partenza.
       Non si fonde mai dentro un'operazione già in viaggio (le prime "inVolo" della coda): andrebbe persa */
    invia(ops) {
      if (!this.scrive) return;
      ops = [].concat(ops);
      ops.forEach((op) => {
        if (op.t === 'cella' && op.base === undefined) op.base = (this.dati.celle[op.el + '|' + op.col] || {}).ver || 0;
        Board.applica(this.dati, op, this.io);
        const doppia = op.t === 'cella' && this.coda.find((x, i) => i >= this.inVolo && x.t === 'cella' && x.el === op.el && x.col === op.col);
        if (doppia) { doppia.v = op.v; if (op.forza) doppia.forza = true; }
        else this.coda.push(op);
      });
      this.salvaCoda(); this.ricalcola(); this.avvisa('locale');
      this.svuota();
    }
    cella(el, col) { return (this.dati.celle[el + '|' + col] || {}).v; }

    /* invio a blocchi di al massimo 1000 operazioni: si spedisce una copia e, a risposta arrivata, si tolgono dalla coda
       solo quelle spedite. Errore di rete: la coda resta e si riprova con attesa crescente. Ogni altro errore non si
       risolve riprovando: quelle operazioni passano in "non inviate" e l'app lo dice una volta */
    async svuota() {
      if (this.inviando || N.Sync.offline || !this.coda.length || !this.scrive) return;
      this.inviando = true; clearTimeout(this.ritento);
      const ops = this.coda.slice(0, Board.BLOCCO).map((op) => Object.assign({}, op)); this.inVolo = ops.length;
      let esito = null, attesa = 50;
      try { esito = await D.zeno.applica(this.id, ops); }
      catch (e) {
        if (e && e.codice === 'rete') { if (!this.tentativi) UI.errore(e); this.tentativi++; attesa = Math.min(30000, 1000 * Math.pow(2, this.tentativi)); }
        else {
          console.warn(e); this.tentativi = 0;
          this.nonInviate = this.nonInviate.concat(ops.map((op) => ({ op, motivo: (e && e.message) || 'Operazione non riuscita' })));
          this.coda = this.coda.slice(ops.length); this.salvaCoda(); this.avvisa('rifiutate');
        }
      }
      this.inVolo = 0;
      if (esito) {
        this.coda = this.coda.slice(ops.length); this.tentativi = 0;
        /* una modifica alla stessa cella accodata nel frattempo parte dalla versione appena scritta, non da quella vecchia */
        this.coda.forEach((op) => { const n = op.t === 'cella' && (esito.celle || {})[op.el + '|' + op.col]; if (n) op.base = n.ver; });
        this.salvaCoda();
        this.conflitti = this.conflitti.concat(esito.conflitti || []);
        if ((esito.rifiutate || []).length) { this.nonInviate = this.nonInviate.concat(esito.rifiutate); this.avvisa('rifiutate'); }
      }
      /* si rilegge dal server anche dopo un rifiuto, così lo schermo torna a ciò che è salvato davvero */
      if (esito || !this.tentativi) { try { await this.carica(); this.avvisa('server'); } catch (e) { if (!e || e.codice !== 'rete') console.warn(e); } }
      this.inviando = false;
      if (this.conflitti.length) this.avvisa('conflitti');
      if (this.coda.length && !N.Sync.offline) this.ritento = setTimeout(() => this.svuota(), attesa);
    }

    ricalcola() { this.calc = D.zeno.calcola(this.dati); }
    /* elementi visibili in ordine, con eliminati esclusi; i sotto-elementi hanno "padre" */
    gruppi() { return U.ordina(Object.values(this.dati.gruppi).filter((g) => !g.eliminato)); }
    colonne() { return U.ordina(Object.values(this.dati.colonne).filter((c) => !c.eliminato)); }
    elementi(gruppo) { return U.ordina(Object.values(this.dati.elementi).filter((e) => !e.eliminato && !e.padre && (!gruppo || e.gruppo === gruppo))); }
    figli(id) { return U.ordina(Object.values(this.dati.elementi).filter((e) => !e.eliminato && e.padre === id)); }
    /* valore da mostrare: per l'avanzamento è calcolato, per le altre colonne è la cella */
    valore(el, c) { return c.tipo === 'avanzamento' ? (this.calc.elementi[el] || 0) : this.cella(el, c.id); }
    fatto(el) { return this.calc.elementi[el] === 100; }
    prossimoOrdine(tab, filtro) { const l = Object.values(this.dati[tab]).filter(filtro || (() => true)); return l.length ? Math.max.apply(null, l.map((x) => x.ordine || 0)) + 1 : 1; }
  }
  Board.BLOCCO = 1000;
  Z.Board = Board;
})(window.N = window.N || {});

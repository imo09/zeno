/* nucleo - archivio chiave/valore sul dispositivo (IndexedDB, con riserva in memoria) e canale tra schede */
(function (N) {
  'use strict';
  const NOME = 'nautargo-prova', STORE = 'kv';
  let dbp = null;
  const mem = new Map();
  const haIdb = () => { try { return typeof indexedDB !== 'undefined' && !!indexedDB; } catch (e) { return false; } };

  function apri() {
    if (dbp) return dbp;
    dbp = new Promise((ok) => {
      const no = () => { segnala('assente'); ok(null); };
      if (!haIdb()) return no();
      try {
        const r = indexedDB.open(NOME, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => ok(r.result);
        r.onerror = no;
        r.onblocked = no;
      } catch (e) { no(); }
    });
    return dbp;
  }
  function tx(modo, fn) {
    return apri().then((db) => new Promise((ok, ko) => {
      if (!db) return ok(fn(null));
      const t = db.transaction(STORE, modo), s = t.objectStore(STORE);
      let out; const r = fn(s);
      if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => ok(out); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error);
    }));
  }

  /* esito dichiarato: una scrittura o una lettura che non riesce non passa in silenzio.
     KV.guasto vale null (tutto bene), 'assente' (l'archivio del browser non c'è: si lavora in memoria e nulla resta),
     'scrittura' (l'ultima scrittura non è riuscita, di solito per spazio finito) o 'lettura'. Chi ascolta con KV.on lo mostra. */
  const asc = [];
  function segnala(g) { if (KV.guasto === g) return; KV.guasto = g; asc.slice().forEach((f) => { try { f(g); } catch (e) { console.error(e); } }); }
  const guasto = (tipo, msg, causa) => { segnala(tipo); return Object.assign(new Error(msg), { codice: 'archivio', causa }); };
  const scrivi = (fn) => tx('readwrite', fn).then((r) => { if (KV.guasto === 'scrittura') segnala(null); return r; }, (e) => { throw guasto('scrittura', 'Non salvato: lo spazio su questo dispositivo è finito o non è disponibile', e); });
  const leggi = (fn) => tx('readonly', fn).catch((e) => { throw guasto('lettura', 'I dati salvati su questo dispositivo non si leggono', e); });

  const KV = {
    memoria: false, guasto: null,
    on(f) { asc.push(f); return () => { const i = asc.indexOf(f); if (i >= 0) asc.splice(i, 1); }; },
    async get(k) { if (KV.memoria || !(await apri())) return U2(mem.get(k)); return leggi((s) => s.get(k)); },
    async set(k, v) { if (KV.memoria || !(await apri())) { mem.set(k, U2(v)); return; } return scrivi((s) => s.put(v, k)); },
    async del(k) { if (KV.memoria || !(await apri())) { mem.delete(k); return; } return scrivi((s) => s.delete(k)); },
    async chiavi(pref) {
      let ks;
      if (KV.memoria || !(await apri())) ks = Array.from(mem.keys());
      else ks = await leggi((s) => s.getAllKeys());
      return (ks || []).filter((k) => !pref || String(k).indexOf(pref) === 0);
    },
    /* lettura, modifica e scrittura sotto lucchetto, così due schede non si sovrascrivono */
    async muta(k, fn) {
      const lavoro = async () => { const v = await KV.get(k); const nv = await fn(v); if (nv !== undefined) await KV.set(k, nv); return nv; };
      if (typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request) return navigator.locks.request('np:' + k, lavoro);
      return lavoro();
    },
    /* prova a scrivere di nuovo dopo un guasto: vero se l'archivio risponde */
    async riprova() { if (KV.memoria || !(await apri())) return false; try { await KV.set('np:prova', Date.now()); await KV.del('np:prova'); segnala(null); return true; } catch (e) { return false; } },
    /* da qui in poi si lavora in memoria, senza toccare l'archivio (dati illeggibili: non si sovrascrivono) */
    soloMemoria() { KV.memoria = true; segnala('assente'); },
    /* cancella l'archivio del dispositivo: solo su richiesta esplicita */
    azzera() { return new Promise((ok) => { try { const r = indexedDB.deleteDatabase(NOME); r.onsuccess = r.onerror = r.onblocked = () => ok(); } catch (e) { ok(); } }); }
  };
  /* copia profonda per la memoria, come farebbe IndexedDB */
  function U2(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  /* canale tra schede dello stesso browser: simula il tempo reale del server */
  const ascolto = [];
  let bc = null;
  try { if (typeof BroadcastChannel !== 'undefined') { bc = new BroadcastChannel(NOME); bc.onmessage = (e) => ascolto.forEach((f) => f(e.data)); } } catch (e) { bc = null; }
  const Canale = {
    invia(msg) { if (bc) try { bc.postMessage(msg); } catch (e) { /* */ } },
    on(f) { ascolto.push(f); return () => { const i = ascolto.indexOf(f); if (i >= 0) ascolto.splice(i, 1); }; }
  };

  N.KV = KV;
  N.Canale = Canale;
})(typeof window !== 'undefined' ? (window.N = window.N || {}) : (globalThis.N = globalThis.N || {}));

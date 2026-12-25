// prove/contrasti.js - contrasti dei due temi, senza browser. Uso: node prove/contrasti.js  (dalla radice del repository)
// Soglie: 4,50 per i testi, 3,00 per segni e contorni dei controlli. Zero coppie sotto soglia, in chiaro e in scuro.
// Misura tre cose: 1) i ruoli del nucleo sui fondi su cui stanno (elenco COPPIE); 2) ogni regola CSS, del nucleo e dell'app, che
// scrive insieme colore e fondo; 3) le coppie proprie dell'app (elenco APP, in fondo). In più rifiuta, come colore di un testo,
// un ruolo che non è fra quelli misurati. Chi usa un ruolo su un fondo nuovo aggiunge la coppia e rifà la prova.
const fs = require('fs'), path = require('path');
const R = process.argv.slice(2).find((a) => a.indexOf('--') !== 0) || '.', leggi = (f) => fs.readFileSync(path.join(R, f), 'utf8'), DETTAGLIO = process.argv.includes('--tutte');
const TESTO = 4.5, SEGNO = 3, err = [], righe = [];
const it = (n) => n.toFixed(2).replace('.', ',');

/* ---- colori ---- */
const esa = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const luce = (rgb) => { const [r, g, b] = rgb.map((v) => v / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrasto = (a, b) => { const [x, y] = [luce(esa(a)), luce(esa(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/* ---- i due temi: gli stessi ruoli, scritti come colori pieni ---- */
const nucleo = leggi('nucleo/stile.css');
const ruoli = (re) => Object.fromEntries(Array.from(((nucleo.match(re) || ['', ''])[1]).matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{3,8})\s*;/g)).map((m) => [m[1], m[2]]));
const chiaro = ruoli(/:root \{([\s\S]*?)\n\}/), soloScuro = ruoli(/\[data-tema=scuro\] \{([\s\S]*?)\n\}/);
const TEMI = { chiaro, scuro: Object.assign({}, chiaro, soloScuro) };
if (!Object.keys(chiaro).length || !Object.keys(soloScuro).length) err.push('nucleo/stile.css: non trovo i due blocchi dei temi');
const FISSI = ['ink', 'nebbia', 'ottone', 'sabbia', 'ruggine', 'verde']; /* la palette d'origine: uguale nei due temi */
Object.keys(chiaro).filter((k) => !FISSI.includes(k) && !(k in soloScuro)).forEach((k) => err.push('il ruolo --' + k + ' non ha un valore nel tema scuro'));

/* ---- 1) ruoli del nucleo ---- */
const PIANI = ['bg', 'sup', 'sup2'], su = (ruolo, fondi, soglia, cosa) => fondi.map((f) => [ruolo, f, soglia, cosa]);
const COPPIE = [
  ...su('fg', PIANI.concat(['hover', 'sel', 'accb', 'line2', 'badb', 'warnb', 'okb']), TESTO, 'testo'),
  ...su('muted', PIANI.concat(['hover', 'sel', 'accb', 'line2']), TESTO, 'testo secondario, segnaposto dei campi, etichette'),
  ...su('acct', PIANI.concat(['hover', 'accb']), TESTO, 'accento per scrivere e per i segni: "i", icone dei documenti, fuoco, puntino del promemoria'),
  ...su('bad', PIANI.concat(['hover', 'badb']), TESTO, 'errori e azioni distruttive'),
  ...su('ok', ['sup', 'okb'], TESTO, 'positivo'),
  ...su('warn', ['sup', 'warnb', 'accb'], TESTO, 'attesa, etichetta del ruolo'),
  ['prifg', 'pri', TESTO, 'pulsante principale, segmento scelto'],
  ['avvfg', 'avv', TESTO, 'avviso in basso'], ['avvaz', 'avv', TESTO, 'azione dentro l\'avviso'],
  ['#FFFFFF', 'ruggine', TESTO, 'avviso di errore, pulsante distruttivo'],
  ...su('bordo', PIANI.concat(['hover']), SEGNO, 'contorno di pulsanti, campi, segmenti, "i"'),
  ...su('verde', PIANI, SEGNO, 'casella di spunta accesa'),
  ...su('ok', PIANI, SEGNO, 'icona dello stato')
];
/* le iniziali bianche sui colori delle persone (nucleo/util.js) */
const persone = ((leggi('nucleo/util.js').match(/const COLORI = \[([^\]]*)\]/) || ['', ''])[1].match(/#[0-9A-Fa-f]{6}/g)) || [];
if (!persone.length) err.push('nucleo/util.js: non trovo i colori delle persone');
persone.forEach((c) => COPPIE.push(['#FFFFFF', c, TESTO, 'iniziali e nome sul colore di una persona']));

/* ---- 3) coppie proprie dell'app ---- */
const APP = [];
/* iris: il testo degli oggetti della lavagna sulle tinte dei post-it (js/template.js); gli oggetti hanno gli stessi colori nei due temi */
if (fs.existsSync(path.join(R, 'js/template.js'))) {
  const tinte = ((leggi('js/template.js').match(/I\.COLORI = \{([^}]*)\}/) || ['', ''])[1].match(/#[0-9A-Fa-f]{6}/g)) || [];
  if (!tinte.length) err.push('js/template.js: non trovo le tinte degli oggetti');
  tinte.forEach((c) => APP.push(['#1E2A33', c, TESTO, 'testo degli oggetti sulle tinte']));
}

/* ---- misura ---- */
const valore = (v, t) => (v[0] === '#' ? v : t[v]);
for (const [nome, t] of Object.entries(TEMI)) {
  for (const [ruolo, fondo, soglia, cosa] of COPPIE.concat(APP)) {
    const a = valore(ruolo, t), b = valore(fondo, t);
    if (!a || !b) { err.push('ruolo mancante: ' + ruolo + ' o ' + fondo); continue; }
    const c = contrasto(a, b), riga = nome + ': ' + ruolo + ' ' + (ruolo[0] === '#' ? '' : a + ' ') + 'su ' + fondo + ' ' + (fondo[0] === '#' ? '' : b + ' ') + it(c) + ' (soglia ' + it(soglia) + ') - ' + cosa;
    righe.push(riga); if (c < soglia) err.push('sotto soglia, ' + riga);
  }
}

/* ---- 2) regole CSS: colore e fondo scritti insieme; ruoli usati per scrivere ---- */
const MISURATI = new Set(COPPIE.filter((c) => c[2] === TESTO && c[0][0] !== '#').map((c) => c[0]));
/* regole che colorano un'icona o un segno, non un testo: soglia 3,00. L'app può aggiungere le sue in prove/contrasti-app.js ({ segni: '...' }) */
let EXTRA = {}; try { EXTRA = require(path.resolve(R, 'prove/contrasti-app.js')); } catch (e) { /* nessuna aggiunta dell'app */ }
const SEGNI = new RegExp('\\.dico\\b|\\.lk-ico\\b|\\.pri-ico\\b' + (EXTRA.segni ? '|' + EXTRA.segni : ''));
const fogli = ['nucleo/stile.css'].concat(fs.readdirSync(path.join(R, 'css')).filter((f) => f.endsWith('.css')).map((f) => 'css/' + f));
const risolvi = (v, t) => {
  v = String(v || '').replace(/!important/, '').trim(); let m;
  if ((m = v.match(/^var\(--([\w-]+)(?:,\s*(#[0-9A-Fa-f]{3,8}))?\)$/))) return t[m[1]] || m[2] || null;
  if (/^#[0-9A-Fa-f]{3}$|^#[0-9A-Fa-f]{6}$/.test(v)) return v;
  return null; /* trasparenze, sfumature, inherit: non misurabili qui, le misura la prova a schermo */
};
let nRegole = 0;
fogli.forEach((f) => {
  let css = leggi(f).replace(/\/\*[\s\S]*?\*\//g, '');
  css = css.replace(/@(?:font-face|keyframes)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@media[^{]*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g, '$1');
  const regole = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g)).map((m) => ({ sel: m[1].trim().replace(/\s+/g, ' '), col: (m[2].match(/(?:^|[;\s])color:\s*([^;]+)/) || [])[1], fondo: (m[2].match(/(?:^|[;\s])background(?:-color)?:\s*([^;]+)/) || [])[1] }));
  regole.forEach((r) => {
    if (!r.col) return;
    /* un ruolo usato per scrivere deve essere fra quelli misurati */
    const ruolo = (r.col.match(/^var\(--([\w-]+)/) || [])[1];
    if (ruolo && !MISURATI.has(ruolo) && !SEGNI.test(r.sel) && !(r.fondo && risolvi(r.fondo, chiaro))) err.push(f + ': "' + r.sel + '" scrive con --' + ruolo + ', che non è misurato come testo: usa un ruolo misurato o dichiara anche il fondo');
    if (!r.fondo) return;
    const soloScura = /^\[data-tema=scuro\]/.test(r.sel);
    for (const [nome, t] of Object.entries(TEMI)) {
      if (soloScura && nome === 'chiaro') continue;
      /* nel tema scuro una regola [data-tema=scuro] con lo stesso selettore prende il posto di quella generale */
      if (!soloScura && nome === 'scuro' && regole.some((x) => x.sel === '[data-tema=scuro] ' + r.sel && x.col && x.fondo)) continue;
      const a = risolvi(r.col, t), b = risolvi(r.fondo, t); if (!a || !b) continue;
      const soglia = SEGNI.test(r.sel) ? SEGNO : TESTO, c = contrasto(a, b), riga = nome + ': ' + f + ' "' + r.sel + '" ' + a + ' su ' + b + ' ' + it(c) + ' (soglia ' + it(soglia) + ')';
      nRegole++; righe.push(riga); if (c < soglia) err.push('sotto soglia, ' + riga);
    }
  });
});

if (DETTAGLIO) righe.forEach((r) => console.log(r));
console.log('contrasti: ' + (COPPIE.length + APP.length) + ' coppie di ruoli e ' + nRegole + ' misure di regole con colore e fondo, nei due temi' + (DETTAGLIO ? '' : ' (elenco completo con --tutte)'));
if (err.length) { console.error(err.join('\n')); console.error('SOTTO SOGLIA O ERRORI: ' + err.length); process.exit(1); }
console.log('OK');

// prove/aiuto.js - contesto del browser di prova: serve i file del repository senza un server (intercetta le richieste)
const fs = require('fs'), path = require('path'), { URL } = require('url');
const TIPI = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json', json: 'application/json' };
exports.URL = process.env.IRIS_URL || 'http://localhost:8123/';
exports.contesto = async (browser, opz) => {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1360, height: 860 } }, opz || {}));
  if (!process.env.IRIS_URL) {
    const radice = path.resolve(process.env.IRIS_DIR || '.');
    await ctx.route('**/*', (r) => {
      const u = new URL(r.request().url()); if (u.origin !== 'http://localhost:8123') return r.abort();
      let f = path.join(radice, decodeURIComponent(u.pathname)); if (u.pathname === '/') f = path.join(radice, 'index.html');
      if (!f.startsWith(radice) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TIPI[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
  }
  return ctx;
};
exports.pagina = async (ctx, errori) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errori.push('PAGEERR ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errori.push('CONS ' + m.text()); }); return p; };

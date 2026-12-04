// Arma la página web pública del tablero (una sola página, con los datos de la noche adentro).
// Uso: node exportar_web.js PAGINA_DIR DATOS_DIR STORE_JSON D3_MIN_JS SALIDA_HTML "FECHA TEXTO"
//  PAGINA_DIR: index.html, ft.css y los .js del tablero (los files/* de la base del artifact)
//  DATOS_DIR: facturas.csv bancos.csv cuadre.csv huecos.csv egresos.csv reglas.csv vencimientos.csv
//  STORE_JSON: {"saldos":[...],"compromisos":[...]} (lo cargado en Flujo de caja; [] si no hay)
const fs = require('fs');
const path = require('path');
const [pdir, ddir, storeFile, d3Path, out, fecha] = process.argv.slice(2);
let page = fs.readFileSync(path.join(pdir, 'index.html'), 'utf8');
page = page.replace('<meta name="dash-one-writer">', '').replace(/<meta name="dash-form"[^>]*>/, '');
page = page.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, f) => '<style>' + fs.readFileSync(path.join(pdir, f), 'utf8') + '</style>');
page = page.replace(/<script src="([^"]+)"><\/script>/g, (m, f) => '<script>' + fs.readFileSync(path.join(pdir, f), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>');
const ds = {};
for (const id of ['facturas', 'bancos', 'cuadre', 'huecos', 'egresos', 'reglas', 'vencimientos']) {
  const p = path.join(ddir, id + '.csv');
  ds[id] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
}
const store = fs.existsSync(storeFile) ? JSON.parse(fs.readFileSync(storeFile, 'utf8')) : {};
const tokens = `
:root{--font-anthropic-sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;--font-anthropic-serif:Georgia,"Times New Roman",serif;
--cds-gap-xs:4px;--cds-gap-sm:8px;--cds-gap-md:12px;--cds-gap-lg:20px;--cds-gap-xl:28px;--cds-pad-xs:6px;--cds-pad-sm:8px;--cds-pad-md:12px;--cds-pad-lg:16px;--cds-radius:8px;
--cds-font-size-title:1.9rem;--cds-font-size-heading:1.15rem;--cds-font-size-body:0.95rem;--cds-font-size-caption:0.8rem;--cds-font-weight-medium:600;
--color-bg:#ffffff;--color-panel:#f6f5f2;--color-fg:#1f1e1c;--color-fg-muted:#6b6862;--color-border-line:#e3e0da;--color-ok:#2f7d4f;--color-warn:#a8650b;--color-bad:#b3261e;
--cds-text-secondary:#6b6862;--cds-chart-axis:#c9c5bd;--cds-chart-grid:#ece9e3;--cds-chart-muted:#b9b5ad;--cds-chart-status-critical:#b3261e;--cds-surface-popover:#ffffff;--cds-border:#e3e0da;--cds-shadow-popover:0 4px 16px rgba(0,0,0,.12)}
@media (prefers-color-scheme:dark){:root{--color-bg:#1c1b19;--color-panel:#262522;--color-fg:#ecebe8;--color-fg-muted:#a6a39c;--color-border-line:#3a3834;--color-ok:#6cc08b;--color-warn:#e0a24a;--color-bad:#ef7a72;
--cds-text-secondary:#a6a39c;--cds-chart-axis:#55524c;--cds-chart-grid:#33312d;--cds-chart-muted:#6f6b64;--cds-chart-status-critical:#ef7a72;--cds-surface-popover:#262522;--cds-border:#3a3834}}
html,body{margin:0;background:var(--color-bg);color:var(--color-fg)}
body{padding:20px 16px 48px;max-width:1280px;margin:0 auto;box-sizing:border-box;overflow-x:hidden}
.dash-select{font:inherit;font-size:var(--cds-font-size-body);padding:6px 28px 6px 8px;border:1px solid var(--color-border-line);border-radius:var(--cds-radius);background-color:var(--color-bg);color:var(--color-fg);max-width:100%}
.ft-web{font:13px/1.5 var(--font-anthropic-sans);background:var(--color-panel);border:1px solid var(--color-border-line);border-radius:8px;padding:8px 12px;margin-bottom:16px;color:var(--color-fg-muted)}
.ft-form,#fl-msg-saldo,#fl-msg-comp,#fl-msg-saldo-num,#fl-msg-comp-num,#fl-ok-saldo,#fl-ok-comp,.ft-saldos-lista button,#fl-saldos .ft-btn,#fl-compromisos .ft-btn{display:none !important}
`;
const runtime = `
const __DATA = ${JSON.stringify(ds).replace(/</g, '\\u003c')};
const __STORE = ${JSON.stringify(store).replace(/</g, '\\u003c')};
const DATA = {}; for (const k in __DATA) DATA[k] = __DATA[k] ? d3.csvParse(__DATA[k]) : [];
for (const k of ['saldos', 'compromisos']) DATA[k] = Array.isArray(__STORE[k]) ? __STORE[k] : [];
let params = {}; const draws = []; const cbs = []; const calcs = {};
const dark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
window.claude = { use: async () => null };
window.dash = {
  colors: dark ? ['#8fb3e0', '#e0a27a'] : ['#2f5f98', '#c46a3a'],
  params: () => params,
  data: (id) => {
    const c = calcs[id];
    if (c) { try { return { status: 'ok', data: c.fn(...c.inputs.map((i) => dash.data(i).data)) }; } catch (e) { console.error('calc ' + id, e); return { status: 'error', data: null }; } }
    return DATA[id] ? { status: 'ok', data: DATA[id] } : { status: 'missing', data: [] };
  },
  calc: (id, o) => { calcs[id] = o; },
  loader: () => {},
  draw: (k, fn) => draws.push([k, fn]),
  setParams: (o) => { for (const [k, v] of Object.entries(o)) { if (v === null) delete params[k]; else params[k] = v; } run(); },
  resetParams: () => { params = {}; run(); },
  onData: (f) => cbs.push(f),
  setLink: (id) => { try { history.replaceState(null, '', '#' + id); } catch (e) {} },
  refresh: () => {},
};
function run() {
  cbs.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  for (const [k, fn] of draws) for (const el of document.querySelectorAll('[data-draw="' + k + '"]')) { if (el.closest('[hidden]')) continue; try { fn(el); } catch (e) { console.error(k, e); } }
}
let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(run, 120); });
window.addEventListener('load', run);
window.addEventListener('beforeprint', () => setTimeout(run, 0));
`;
const d3src = fs.readFileSync(d3Path, 'utf8');
const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive"><title>Tablero FUNTOPIA</title><style>${tokens}</style>
<script>${d3src}</script><script>${runtime}</script></head><body>
<div class="ft-web">Datos al ${fecha}. Esta página se actualiza sola cada noche. Los saldos y pagos se cargan en el tablero de Claude.</div>
${page}
</body></html>`;
fs.writeFileSync(out, html);
console.log('ok', (html.length / 1e6).toFixed(2) + ' MB');

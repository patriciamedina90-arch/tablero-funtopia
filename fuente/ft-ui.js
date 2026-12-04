// Controles: solo escuchan y fijan valores.
(() => {
  const FTc = window.FT;
  const setP = (k, v) => dash.setParams({ [k]: v === '' || v === null || v === undefined ? null : v });
  const each = (sel, fn) => { for (const el of document.querySelectorAll(sel)) fn(el); };

  // filtros generales
  for (const id of ['f-estado', 'f-precio', 'f-agente', 'f-banco', 'f-tipo']) each('#' + id, (el) => { const k = id.slice(2); el.value = FTc.P()[k] ?? ''; el.addEventListener('change', () => setP(k, el.value)); });
  each('#f-q', (el) => { el.value = FTc.P().q ?? ''; let t; el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => setP('q', el.value.trim()), 300); }); });
  each('#f-limpiar', (el) => el.addEventListener('click', () => {
    dash.setParams({ desde: null, hasta: null, q: null, estado: null, precio: null, agente: null, banco: null, tipo: null });
    each('#f-q, #f-estado, #f-precio, #f-agente, #f-banco, #f-tipo', (i) => { i.value = ''; });
  }));

  // pestañas y botones que llevan a una pestaña
  each('.ft-tab', (b) => b.addEventListener('click', () => FTc.abrir(b.getAttribute('aria-controls'))));
  each('[data-ir]', (b) => b.addEventListener('click', () => { if (b.dataset.nivel) dash.setParams({ al_nivel: b.dataset.nivel, al_area: null }); else if (b.dataset.ir === 'alertas') dash.setParams({ al_nivel: null }); FTc.abrir(b.dataset.ir); }));
  const h0 = location.hash.slice(1);
  if (h0 && document.getElementById(h0)?.classList.contains('ft-panel')) FTc.abrir(h0);

  // alertas
  each('#al-nivel', (el) => { el.value = FTc.P().al_nivel ?? ''; el.addEventListener('change', () => setP('al_nivel', el.value)); });

  // flujo de caja
  each('#fl-sem', (el) => { el.value = String(FTc.P().fl_sem ?? '8'); el.addEventListener('change', () => setP('fl_sem', el.value === '8' ? null : Number(el.value))); });
  each('#fl-esc', (el) => { el.value = FTc.P().fl_esc ?? 'base'; el.addEventListener('change', () => setP('fl_esc', el.value === 'base' ? null : el.value)); });
  each('#fl-div', (el) => { el.checked = FTc.P().fl_div === 'si'; el.addEventListener('change', () => setP('fl_div', el.checked ? 'si' : null)); });
  each('#fl-ventas', (el) => {
    el.value = FTc.P().fl_ventas ?? ''; let t;
    el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { const v = el.value.trim(); setP('fl_ventas', v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v)); }, 500); });
  });
  each('#fl-reset', (b) => b.addEventListener('click', () => {
    dash.setParams({ fl_sem: null, fl_esc: null, fl_div: null, fl_ventas: null });
    each('#fl-sem', (el) => { el.value = '8'; }); each('#fl-esc', (el) => { el.value = 'base'; }); each('#fl-div', (el) => { el.checked = false; }); each('#fl-ventas', (el) => { el.value = ''; });
  }));
  const hoy = new Date(); const hoyTxt = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  each('#fl-form-saldo input[name=fecha], #fl-form-comp input[name=fecha]', (el) => { if (!el.value) el.value = hoyTxt; });
  each('#fl-form-saldo select[name=cuenta]', (sel) => {
    const pon = () => { const usd = sel.value === 'chase' || sel.value === 'efectivo'; each('#fl-form-saldo select[name=moneda]', (m) => { m.value = usd ? 'USD' : 'Bs'; }); };
    sel.addEventListener('change', pon); pon();
  });

  const guardar = async (path, row, msgId, okId) => {
    let bien = true;
    try { const db = await claude.use('db'); if (!db) throw new Error('sin db'); await db.doc(path).set(row); } catch (e) { bien = false; }
    each('#' + msgId, (p) => { p.hidden = bien; });
    each('#' + okId, (p) => { p.hidden = !bien; clearTimeout(p._t); p._t = setTimeout(() => { p.hidden = true; }, 3000); });
    return bien;
  };
  const numero = (s) => { s = String(s || '').trim().replace(/\s/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return Number(s); };
  each('#fl-form-saldo', (form) => form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(form); const saldo = numero(fd.get('saldo'));
    if (!Number.isFinite(saldo)) { each('#fl-msg-saldo-num', (p) => { p.hidden = false; }); return; }
    each('#fl-msg-saldo-num', (p) => { p.hidden = true; });
    const cuenta = String(fd.get('cuenta'));
    if (await guardar('data/flujo/saldos/' + cuenta, { cuenta, saldo, moneda: String(fd.get('moneda')), fecha: String(fd.get('fecha') || hoyTxt) }, 'fl-msg-saldo', 'fl-ok-saldo')) each('#fl-form-saldo input[name=saldo]', (i) => { i.value = ''; });
  }));
  each('#fl-form-comp', (form) => form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(form); const monto = numero(fd.get('monto')); const concepto = String(fd.get('concepto') || '').trim();
    if (!Number.isFinite(monto) || monto <= 0 || !concepto || !fd.get('fecha')) { each('#fl-msg-comp-num', (p) => { p.hidden = false; }); return; }
    each('#fl-msg-comp-num', (p) => { p.hidden = true; });
    const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (await guardar('data/flujo/compromisos/' + id, { fecha: String(fd.get('fecha')), concepto: concepto.slice(0, 120), tipo: String(fd.get('tipo')), monto, moneda: String(fd.get('moneda')) }, 'fl-msg-comp', 'fl-ok-comp')) {
      each('#fl-form-comp input[name=concepto], #fl-form-comp input[name=monto]', (i) => { i.value = ''; });
    }
  }));

  // impresión: todas las pestañas, una por página
  let abiertos = null;
  window.addEventListener('beforeprint', () => { if (abiertos) return; abiertos = [...document.querySelectorAll('.ft-panel')].map((s) => [s, s.hidden]); for (const [s] of abiertos) s.hidden = false; });
  window.addEventListener('afterprint', () => { if (!abiertos) return; for (const [s, h] of abiertos) s.hidden = h; abiertos = null; });

  dash.onData(() => {
    const el = document.querySelector('#f-q');
    if (el && document.activeElement !== el) el.value = FTc.P().q ?? '';
    for (const id of ['estado', 'precio', 'agente', 'banco', 'tipo']) { const s = document.querySelector('#f-' + id); if (s) s.value = FTc.P()[id] ?? ''; }
    const n = document.querySelector('#al-nivel'); if (n) n.value = FTc.P().al_nivel ?? '';
  });
})();

  window.FT = (() => {
    const loc = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const n = (v) => (v === null || v === undefined || v === '' ? null : +v);
    const day = 864e5;
    const iso = (s) => (s ? Date.parse(s + 'T00:00:00Z') : null);
    const hoy = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
    const mesNombre = (ym) => (ym ? MESES.at(+ym.slice(5, 7) - 1) + ' ' + ym.slice(0, 4) : '—');
    const mesCorto = (ym) => MESES.at(+ym.slice(5, 7) - 1).slice(0, 3) + ' ' + ym.slice(2, 4);
    const fmt = {
      usd: loc.format(',.0f'), usd2: loc.format(',.2f'), int: loc.format(',d'),
      pct: (v) => loc.format('.1f')(v) + ' %',
      mill: (v) => loc.format(',.1f')(v / 1e6),
      corto: (v) => (Math.abs(v) >= 1000 ? loc.format(',.0f')(v / 1000) + ' mil' : loc.format(',.0f')(v)),
      fecha: (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : ''),
    };
    const P = () => dash.params();
    const facturas = () => { const s = dash.data('facturas'); return s.status === 'ok' ? s.data : null; };
    const bancos = () => { const s = dash.data('bancos'); return s.status === 'ok' ? s.data : null; };
    const meses = () => {
      const s = new Set();
      for (const r of facturas() || []) if (r.mes || r.fecha) s.add(r.mes || r.fecha.slice(0, 7));
      for (const r of bancos() || []) if (r.fecha) s.add(r.fecha.slice(0, 7));
      return [...s].sort();
    };
    const rango = () => {
      const m = meses(); const p = P();
      const d = p.desde && m.includes(p.desde) ? p.desde : m.at(0);
      let h = p.hasta && m.includes(p.hasta) ? p.hasta : m.at(-1);
      if (h < d) h = d;
      return [d, h];
    };
    const precioGrupo = (v) => { const x = n(v); if (x === null) return 'otro'; for (const k of [3.04, 3.23, 3.8]) if (Math.abs(x - k) < 0.005) return String(k); return 'otro'; };
    const texto = (s) => String(s ?? '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const pasaQ = (r, campos) => { const q = texto(P().q); if (!q) return true; return campos.some((c) => texto(r[c]).includes(q)); };
    const pasaFactura = (r) => {
      const p = P();
      if (p.estado && r.estado !== p.estado) return false;
      if (p.precio && precioGrupo(r.precio_unidad) !== p.precio) return false;
      if (p.agente && (r.agente_retencion || 'no') !== p.agente) return false;
      if (p.tipo && r.tipo_doc !== p.tipo) return false;
      return pasaQ(r, ['cliente', 'factura', 'numero', 'nota', 'observacion', 'ref_banco', 'banco_cobro', 'guia']);
    };
    const pasaMov = (m) => { const p = P(); if (p.banco && m.banco !== p.banco) return false; return pasaQ(m, ['concepto', 'cliente', 'rif', 'referencia', 'facturas', 'categoria', 'banco']); };
    const valida = (r) => r.estado !== 'Anulada' && r.tipo_doc !== 'Nota de entrega';
    const mesF = (r) => r.mes || (r.fecha || '').slice(0, 7);
    const enRango = (s, d, h) => { const m = (s || '').slice(0, 7); return m && m >= d && m <= h; };
    const diasVencida = (r) => { const rec = iso(r.recepcion); return rec === null ? null : Math.floor((hoy() - (rec + 15 * day)) / day); };
    const PROPIO = 'Entre cuentas propias';
    const COBRO = (m) => m.tipo === 'Crédito' && (m.categoria === 'Cobro o ingreso' || m.categoria.startsWith('Transferencia mismo banco'));

    let _rk = null, _r = null;
    const resumen = () => {
      const all = facturas(); if (!all) return null;
      const key = JSON.stringify(P()) + all.length;
      if (key === _rk) return _r;
      const [d, h] = rango();
      const sel = all.filter(pasaFactura);
      const per = sel.filter((r) => valida(r) && enRango(mesF(r), d, h));
      const anul = sel.filter((r) => r.estado === 'Anulada' && enRango(mesF(r), d, h));
      const pc = sel.filter((r) => r.estado === 'Por cobrar');
      const fact = d3.sum(per, (r) => n(r.total_usd) || 0);
      const venc = pc.filter((r) => (diasVencida(r) ?? -1) > 0);
      const pagos = sel.filter((r) => r.estado === 'Pagada' && enRango(r.fecha_pago, d, h));
      const dif = pagos.filter((r) => { const f = n(r.faltante_bs), t = n(r.total_a_pagar_bs); return f !== null && t && Math.abs(f) > Math.max(100, t * 0.01); }).map((r) => {
        const f = n(r.faltante_bs), tasa = n(r.tasa_pago);
        const ivaRet = (n(r.iva_bs) || 0) * 0.75 * (n(r.descuento) || 1);
        const sinRet = !n(r.retencion_bs) && ivaRet > 0 && Math.abs(Math.abs(f) - ivaRet) <= ivaRet * 0.02;
        return { ...r, dif_bs: f, dif_usd: tasa ? f / tasa : null, causa: sinRet ? (f < 0 ? 'Retención no registrada' : 'Pagó el IVA completo, sin retener') : f < 0 ? 'Pago incompleto o tasa distinta' : 'Pago de más o tasa distinta' };
      });
      _rk = key;
      _r = { d, h, sel, per, anul, pc, fact, venc, pagos, dif, clientes: new Set(per.map((r) => r.cliente)).size };
      return _r;
    };
    let _bk = null, _b = null;
    const resumenBanco = () => {
      const all = bancos(); if (!all || !facturas()) return null;
      const key = JSON.stringify(P()) + all.length;
      if (key === _bk) return _b;
      const [d, h] = rango();
      const per = all.filter((m) => enRango(m.fecha, d, h) && pasaMov(m));
      const ing = per.filter(COBRO);
      const conc = ing.filter((m) => m.conciliacion === 'Conciliado con factura');
      const sin = ing.filter((m) => m.conciliacion !== 'Conciliado con factura');
      const ent = per.filter((m) => m.tipo === 'Crédito' && m.categoria !== PROPIO);
      const sal = per.filter((m) => m.tipo === 'Débito' && m.categoria !== PROPIO);
      const sop = per.filter((m) => m.soporte && m.soporte !== 'Con soporte').map((m) => ({ ...m, dias: Math.floor((hoy() - iso(m.fecha)) / day), documento: documento(m) }));
      const s = (a) => d3.sum(a, (m) => n(m.monto_bs) || 0);
      _bk = key;
      _b = { d, h, per, ing, conc, sin, ent, sal, sop, s, sIng: s(ing), sConc: s(conc), sSin: s(sin), sEnt: s(ent), sSal: s(sal) };
      return _b;
    };
    const documento = (m) => {
      const c = m.categoria;
      if (m.tipo === 'Crédito') return m.conciliacion.startsWith('Cliente') ? 'Factura o abono del cliente por este monto' : c === PROPIO ? 'Estado de cuenta de la otra cuenta' : 'Factura, préstamo, aporte o venta de divisas que lo explique';
      if (c === PROPIO) return 'Estado de cuenta de la otra cuenta';
      if (m.categoria_egreso === 'Compra de divisas') return 'Soporte de la compra de divisas (recibo del vendedor)';
      if (m.categoria_egreso && m.categoria_egreso.startsWith('Pago')) return 'Recibo de pago firmado';
      if (c === 'Impuestos SENIAT') return 'Planilla de pago SENIAT';
      if (c === 'Nómina') return 'Recibos de nómina';
      if (c === 'Pagos a personas') return 'Recibo o factura (comisión, servicio, préstamo)';
      if (c === 'Compras con tarjeta') return 'Factura de la compra';
      if (c.startsWith('Compra de divisas')) return 'Comprobante de la operación cambiaria';
      return 'Factura del proveedor a nombre de FUNTOPIA';
    };
    const tip = (host) => {
      let t = host.querySelector(':scope > .ft-tip');
      if (!t) { t = document.createElement('div'); t.className = 'ft-tip'; t.hidden = true; host.append(t); }
      return {
        show(ev, lines) {
          t.replaceChildren(...lines.map(([a, b], i) => { const el = document.createElement('div'); if (b !== undefined) { const sp = document.createElement('span'); sp.textContent = a + ' '; el.append(sp, document.createTextNode(b)); } else el.textContent = a; if (i === 0) el.style.fontWeight = '500'; return el; }));
          t.hidden = false;
          const hb = host.getBoundingClientRect();
          let x = ev.clientX - hb.left + 12; const y = ev.clientY - hb.top - 10;
          if (x + t.offsetWidth > hb.width) x = Math.max(0, ev.clientX - hb.left - t.offsetWidth - 12);
          t.style.left = x + 'px'; t.style.top = Math.max(0, y) + 'px';
        },
        hide() { t.hidden = true; },
      };
    };

    // ---------- tabla tipo Excel ----------
    const numParse = (s) => { s = String(s).trim(); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (!/^-?\d+\.\d{1,2}$/.test(s)) s = s.replace(/\./g, ''); return parseFloat(s); };
    const numMatch = (v, q) => {
      if (v === null || v === undefined || v === '' || isNaN(+v)) return /^\(vac/i.test(q);
      const x = +v; q = q.replace(/\s/g, '');
      let m = q.match(/^([<>]=?|=)(.+)$/);
      if (m) { const k = numParse(m[2]); if (isNaN(k)) return true; return m[1] === '>' ? x > k : m[1] === '>=' ? x >= k : m[1] === '<' ? x < k : m[1] === '<=' ? x <= k : Math.abs(x - k) < 0.005; }
      m = q.match(/^(-?[\d.,]+)(?:-|a|\.\.)(-?[\d.,]+)$/);
      if (m) { const a = numParse(m[1]), b = numParse(m[2]); return x >= Math.min(a, b) && x <= Math.max(a, b); }
      const k = numParse(q); if (isNaN(k)) return true;
      return Math.abs(x - k) <= Math.max(0.01, Math.abs(k) * 0.005);
    };
    const G = {};
    const valOf = (c, r) => (c.get ? c.get(r) : r[c.k]);
    const grid = (el, id, cols, rows, opt = {}) => {
      const st = G[id] || (G[id] = { sort: opt.sort || null, dir: opt.dir ?? -1, f: {}, page: 0 });
      const PS = 100;
      if (!el._g) {
        el.replaceChildren();
        const bar = document.createElement('div'); bar.className = 'ft-gbar';
        const count = document.createElement('span'); count.className = 'ft-gcount';
        const mk = (t) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ft-btn'; b.textContent = t; return b; };
        const prev = mk('‹ Anterior'), next = mk('Siguiente ›'), limpiar = mk('Quitar filtros de columnas'), copiar = mk('Copiar para Excel'), bajar = mk('Descargar CSV');
        const msg = document.createElement('span');
        bar.append(count, prev, next, limpiar, copiar, bajar, msg);
        const wrap = document.createElement('div'); wrap.className = 'ft-table-wrap';
        const table = document.createElement('table'); table.className = 'ft-table';
        const thead = document.createElement('thead'); const tr1 = document.createElement('tr'); const tr2 = document.createElement('tr'); tr2.className = 'ft-frow';
        const inputs = {}; const sorts = {};
        for (const c of cols) {
          const th = document.createElement('th'); if (c.num) th.className = 'ft-num';
          const b = document.createElement('button'); b.type = 'button'; b.className = 'ft-sort'; b.textContent = c.label;
          b.onclick = () => { if (st.sort === c.k) st.dir = -st.dir; else { st.sort = c.k; st.dir = c.num || c.date ? -1 : 1; } el._render(); };
          sorts[c.k] = b; th.append(b); tr1.append(th);
          const th2 = document.createElement('th');
          let inp;
          if (c.cat) { inp = document.createElement('select'); inp.append(new Option('Todos', '')); }
          else { inp = document.createElement('input'); inp.type = 'search'; inp.placeholder = c.num ? '>, <, a-b' : c.date ? 'aaaa-mm o dd/mm' : 'contiene…'; }
          inp.className = 'ft-fil'; inp.setAttribute('aria-label', 'Filtrar ' + c.label); inp.value = st.f[c.k] || '';
          let t;
          const apply = () => { st.f[c.k] = inp.value; st.page = 0; inp.classList.toggle('ft-on', !!inp.value); el._render(); };
          inp.addEventListener(c.cat ? 'change' : 'input', () => { clearTimeout(t); t = setTimeout(apply, c.cat ? 0 : 250); });
          inputs[c.k] = inp; th2.append(inp); tr2.append(th2);
        }
        thead.append(tr1, tr2);
        const tbody = document.createElement('tbody'); const tfoot = document.createElement('tfoot');
        table.append(thead, tbody, tfoot); wrap.append(table);
        el.append(bar, wrap);
        prev.onclick = () => { st.page--; el._render(); };
        next.onclick = () => { st.page++; el._render(); };
        limpiar.onclick = () => { st.f = {}; st.page = 0; for (const i of Object.values(inputs)) { i.value = ''; i.classList.remove('ft-on'); } el._render(); };
        const plano = (c, r) => { const v = valOf(c, r); if (v === null || v === undefined) return ''; if (c.num && v !== '') return String(v).replace('.', ','); return String(v); };
        const tsv = (sep) => [cols.map((c) => c.label), ...el._filtered.map((r) => cols.map((c) => plano(c, r)))].map((a) => a.map((s) => (sep === ';' && /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s.replace(/[\t\n]/g, ' '))).join(sep)).join('\n');
        const aviso = (s) => { msg.textContent = s; setTimeout(() => { msg.textContent = ''; }, 3000); };
        copiar.onclick = async () => {
          const txt = tsv('\t');
          try { await navigator.clipboard.writeText(txt); aviso('Copiadas ' + fmt.int(el._filtered.length) + ' filas. Pégalas en Excel.'); }
          catch { const ta = document.createElement('textarea'); ta.value = txt; document.body.append(ta); ta.select(); try { document.execCommand('copy'); aviso('Copiadas ' + fmt.int(el._filtered.length) + ' filas.'); } catch { aviso('El navegador no permitió copiar.'); } ta.remove(); }
        };
        bajar.onclick = () => {
          try { const blob = new Blob(['﻿' + tsv(';')], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = id + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
          catch { aviso('El navegador no permitió descargar; usa Copiar para Excel.'); }
        };
        el._g = { count, prev, next, inputs, sorts, tbody, tfoot };
        el._render = () => {
          const g = el._g;
          const act = cols.filter((c) => st.f[c.k]);
          let f = el._rows.filter((r) => act.every((c) => {
            const q = st.f[c.k]; const v = valOf(c, r);
            if (c.cat) return (v === '' || v === null || v === undefined ? '(vacío)' : String(v)) === q;
            if (c.num) return numMatch(v, q);
            const tq = texto(q); return texto(v).includes(tq) || (c.date && texto(fmt.fecha(v)).includes(tq));
          }));
          if (st.sort) {
            const c = cols.find((x) => x.k === st.sort);
            if (c) f = [...f].sort((a, b) => {
              const va = valOf(c, a), vb = valOf(c, b);
              const ea = va === '' || va === null || va === undefined, eb = vb === '' || vb === null || vb === undefined;
              if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
              return (c.num ? +va - +vb : String(va).localeCompare(String(vb), 'es')) * st.dir;
            });
          }
          el._filtered = f;
          for (const [k, b] of Object.entries(g.sorts)) { if (k === st.sort) b.dataset.dir = st.dir > 0 ? '▲' : '▼'; else delete b.dataset.dir; }
          const pages = Math.max(1, Math.ceil(f.length / PS));
          st.page = Math.min(Math.max(0, st.page), pages - 1);
          const a = st.page * PS, z = Math.min(f.length, a + PS);
          g.count.textContent = f.length ? `Filas ${fmt.int(a + 1)} a ${fmt.int(z)} de ${fmt.int(f.length)}` + (f.length < el._rows.length ? ` (filtradas de ${fmt.int(el._rows.length)})` : '') : 'Ninguna fila con estos filtros';
          g.prev.disabled = st.page === 0; g.next.disabled = st.page >= pages - 1;
          const frag = document.createDocumentFragment();
          for (const r of f.slice(a, z)) {
            const tr = document.createElement('tr');
            if (opt.onRow) { tr.className = 'ft-click'; tr.tabIndex = 0; tr.onclick = () => opt.onRow(r); tr.onkeydown = (e) => { if (e.key === 'Enter') opt.onRow(r); }; }
            for (const c of cols) {
              const td = document.createElement('td'); const v = valOf(c, r);
              td.className = c.num ? 'ft-num' : c.wrap ? 'ft-wrap' : 'ft-nw';
              const txt = v === null || v === undefined || v === '' ? '' : c.fmt ? c.fmt(v, r) : c.date ? fmt.fecha(v) : String(v);
              if (c.pill && txt) { const s = document.createElement('span'); s.className = 'ft-pill ' + (c.pill(v, r) || ''); s.textContent = txt; td.append(s); }
              else { td.textContent = txt; if (c.num && +v < 0) td.classList.add('ft-neg'); }
              tr.append(td);
            }
            frag.append(tr);
          }
          g.tbody.replaceChildren(frag);
          const tot = cols.some((c) => c.sum);
          g.tfoot.replaceChildren();
          if (tot && f.length) {
            const tr = document.createElement('tr');
            cols.forEach((c, i) => { const td = document.createElement('td'); td.className = c.num ? 'ft-num' : 'ft-nw'; if (c.sum) { const s = d3.sum(f, (r) => +valOf(c, r) || 0); td.textContent = c.fmt ? c.fmt(s) : fmt.usd2(s); } else if (i === 0) td.textContent = 'Total filtrado'; tr.append(td); });
            g.tfoot.append(tr);
          }
        };
      }
      el._rows = rows;
      for (const c of cols) if (c.cat) {
        const sel = el._g.inputs[c.k]; const cur = st.f[c.k] || '';
        const vals = [...new Set(rows.map((r) => { const v = valOf(c, r); return v === '' || v === null || v === undefined ? '(vacío)' : String(v); }))].sort((a, b) => a.localeCompare(b, 'es'));
        if (cur && !vals.includes(cur)) vals.unshift(cur);
        sel.replaceChildren(new Option('Todos', ''), ...vals.map((v) => new Option(c.catLabel ? c.catLabel(v) : v, v)));
        sel.value = cur; sel.classList.toggle('ft-on', !!cur);
      }
      el._render();
    };

    return { mesF, n, iso, hoy, day, MESES, mesNombre, mesCorto, fmt, P, meses, rango, precioGrupo, pasaFactura, pasaMov, valida, enRango, facturas, bancos, diasVencida, resumen, resumenBanco, tip, grid, PROPIO, COBRO, texto };
  })();
window.FT.abrir = (id) => {
  if (!document.getElementById(id)) return;
  for (const b of document.querySelectorAll('.ft-tab')) b.setAttribute('aria-selected', String(b.getAttribute('aria-controls') === id));
  for (const s of document.querySelectorAll('.ft-panel')) s.hidden = s.id !== id;
  for (const f of document.querySelectorAll('#filtros')) f.hidden = id === 'alertas' || id === 'flujo';
  dash.setLink(id);
  const nav = document.querySelector('.ft-tabs');
  if (nav && nav.getBoundingClientRect().top < 0) nav.scrollIntoView({ block: 'start' });
  window.dispatchEvent(new Event('resize'));
};

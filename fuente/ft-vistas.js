(() => {
  const F = window.FT;
  const fm = F.fmt;
  const dashText = (fn) => (el) => { const v = fn(); el.textContent = v === null || v === undefined ? '—' : v; };
  const vacio = (el, txt) => { el.replaceChildren(); const p = document.createElement('p'); p.className = 'ft-note'; p.textContent = txt; el.append(p); };
  const estadoFuente = (id) => dash.data(id).status;
  const bs = (v) => fm.usd2(v);
  const usd = (v) => '$' + fm.usd2(v);
  const filtrarCliente = (c) => c && dash.setParams({ q: c });

  // ---- período y filtros activos
  const selMes = (k) => (sel) => {
    const m = F.meses();
    if (!m.length) { sel.replaceChildren(); return; }
    const [d, h] = F.rango();
    sel.replaceChildren(...m.map((x) => new Option(F.mesNombre(x), x)));
    sel.value = k === 'desde' ? d : h;
    sel.onchange = () => dash.setParams({ [k]: sel.value });
  };
  dash.draw('sel-desde', selMes('desde'));
  dash.draw('sel-hasta', selMes('hasta'));
  dash.draw('activos', (el) => {
    const p = F.P(); const parts = [];
    if (p.q) parts.push('búsqueda "' + p.q + '"');
    if (p.banco) parts.push(p.banco);
    if (p.estado) parts.push('estado ' + p.estado.toLowerCase());
    if (p.precio) parts.push('precio ' + (p.precio === 'otro' ? 'otro o sin dato' : p.precio.replace('.', ',')));
    if (p.agente) parts.push(p.agente === 'si' ? 'solo agentes de retención' : 'solo no agentes');
    if (p.tipo) parts.push(p.tipo.toLowerCase());
    el.textContent = parts.length ? 'Filtrando por: ' + parts.join(' · ') + '. Aplica a todas las pestañas.' : 'Sin filtros: se muestra todo. Los filtros aplican a todas las pestañas.';
  });

  // ---- encabezado
  dash.draw('r-desde', dashText(() => { const r = F.resumen(); return r && F.mesNombre(r.d); }));
  dash.draw('r-hasta', dashText(() => { const r = F.resumen(); return r && F.mesNombre(r.h); }));
  dash.draw('r-fact', dashText(() => { const r = F.resumen(); return r && fm.usd(r.fact); }));
  dash.draw('r-n', dashText(() => { const r = F.resumen(); return r && fm.int(r.per.length); }));
  dash.draw('r-pc', dashText(() => { const r = F.resumen(); return r && fm.usd(d3.sum(r.pc, (x) => F.n(x.total_usd) || 0)); }));
  dash.draw('r-venc', dashText(() => { const r = F.resumen(); return r && fm.usd(d3.sum(r.venc, (x) => F.n(x.total_usd) || 0)); }));
  dash.draw('r-sin', dashText(() => { const b = F.resumenBanco(); return b && fm.int(b.sop.length) + ' (' + fm.mill(b.s(b.sop)) + ' millones de Bs)'; }));

  // ---- KPIs resumen
  dash.draw('k-fact', dashText(() => { const r = F.resumen(); return r && '$' + fm.usd(r.fact); }));
  dash.draw('k-fact-n', dashText(() => { const r = F.resumen(); if (!r) return null; const a = d3.sum(r.anul, (x) => F.n(x.total_usd) || 0); return fm.int(r.per.length) + ' documentos · ' + fm.int(r.clientes) + ' clientes' + (a ? ' · sin $' + fm.usd2(a) + ' anulados' : ''); }));
  dash.draw('k-cob', dashText(() => { const r = F.resumen(); return r && fm.mill(d3.sum(r.pagos, (x) => F.n(x.pagado_bs) || 0)) + ' M Bs'; }));
  dash.draw('k-cob-n', dashText(() => { const r = F.resumen(); return r && fm.int(r.pagos.length) + ' facturas pagadas en el período'; }));
  dash.draw('k-pc', dashText(() => { const r = F.resumen(); return r && '$' + fm.usd(d3.sum(r.pc, (x) => F.n(x.total_usd) || 0)); }));
  dash.draw('k-pc-n', dashText(() => { const r = F.resumen(); return r && fm.int(r.pc.length) + ' facturas sin pago registrado'; }));
  dash.draw('k-venc', dashText(() => { const r = F.resumen(); return r && '$' + fm.usd(d3.sum(r.venc, (x) => F.n(x.total_usd) || 0)); }));
  dash.draw('k-sin', dashText(() => { const r = F.resumen(); return r && fm.int(r.venc.length) + ' vencidas · ' + fm.int(r.pc.filter((x) => !x.recepcion).length) + ' sin fecha de entrega'; }));
  dash.draw('b-ing', dashText(() => { const b = F.resumenBanco(); return b && fm.mill(b.sEnt) + ' M'; }));
  dash.draw('b-ing-n', dashText(() => { const b = F.resumenBanco(); return b && fm.int(b.ent.length) + ' entradas'; }));
  dash.draw('b-sal', dashText(() => { const b = F.resumenBanco(); return b && fm.mill(b.sSal) + ' M'; }));
  dash.draw('b-sal-n', dashText(() => { const b = F.resumenBanco(); return b && fm.int(b.sal.length) + ' salidas, con comisiones'; }));
  dash.draw('b-conc', dashText(() => { const b = F.resumenBanco(); return b && (b.sIng ? fm.pct((b.sConc / b.sIng) * 100) : '—'); }));
  dash.draw('b-conc-n', dashText(() => { const b = F.resumenBanco(); return b && fm.int(b.conc.length) + ' de ' + fm.int(b.ing.length) + ' cobros, por monto'; }));
  dash.draw('s-tot', dashText(() => { const b = F.resumenBanco(); return b && fm.mill(b.s(b.sop)) + ' M'; }));
  dash.draw('s-tot-n', dashText(() => { const b = F.resumenBanco(); return b && fm.int(b.sop.length) + ' movimientos por documentar'; }));

  // ---- saldo por banco
  dash.draw('res-bancos-body', (tb) => {
    const all = F.bancos(); tb.replaceChildren(); if (!all || !F.facturas()) return;
    const [d, h] = F.rango(); const p = F.P();
    const FALTAN = { 'Banco Activo': 'nov 2025, may 2026', Banplus: 'nov 2025 a ene 2026', Banesco: 'Ninguno' };
    for (const bn of ['Banesco', 'Banco Activo', 'Banplus']) {
      if (p.banco && p.banco !== bn) continue;
      const rows = all.filter((m) => m.banco === bn && F.enRango(m.fecha, d, h));
      const tr = document.createElement('tr'); tr.className = 'ft-click'; tr.tabIndex = 0;
      const td = (t, c) => { const x = document.createElement('td'); x.textContent = t; if (c) x.className = c; return x; };
      if (!rows.length) { tr.append(td(bn), td(''), td('Sin movimientos en el período', ''), td(''), td(''), td(''), td(''), td(''), td(FALTAN[bn])); tb.append(tr); continue; }
      const byId = [...rows].sort((a, b) => +a.id - +b.id);
      const f0 = byId[0], fz = byId.at(-1);
      const ini = +f0.saldo_bs - (f0.tipo === 'Crédito' ? +f0.monto_bs : -f0.monto_bs);
      const s = (fn) => d3.sum(rows.filter(fn), (m) => +m.monto_bs);
      const ent = s((m) => m.tipo === 'Crédito' && m.categoria !== F.PROPIO), sal = s((m) => m.tipo === 'Débito' && m.categoria !== F.PROPIO);
      const tra = s((m) => m.tipo === 'Crédito' && m.categoria === F.PROPIO) - s((m) => m.tipo === 'Débito' && m.categoria === F.PROPIO);
      tr.append(td(bn), td(f0.cuenta), td(bs(ini), 'ft-num'), td(bs(ent), 'ft-num'), td(bs(sal), 'ft-num'), td(bs(tra), 'ft-num' + (tra < 0 ? ' ft-neg' : '')), td(bs(+fz.saldo_bs), 'ft-num'), td(fm.int(rows.length), 'ft-num'), td(FALTAN[bn]));
      tr.onclick = () => dash.setParams({ banco: bn });
      tb.append(tr);
    }
  });

  // ---- gráficos
  dash.draw('meses-chart', (el) => {
    const all = F.facturas();
    if (!all) { vacio(el, estadoFuente('facturas') === 'error' ? 'No se pudo cargar' : '—'); return; }
    const [d, h] = F.rango();
    const sel = all.filter((r) => F.valida(r) && F.pasaFactura(r));
    const rows = d3.rollups(sel, (v) => ({ usd: d3.sum(v, (r) => F.n(r.total_usd) || 0), n: v.length }), (r) => F.mesF(r)).map(([mes, o]) => ({ mes, ...o })).sort((a, b) => a.mes.localeCompare(b.mes));
    if (!rows.length) { vacio(el, 'No hay facturas con estos filtros.'); return; }
    const cur = new Date().toISOString().slice(0, 7);
    const W = el.clientWidth || 600, H = 250, m = { t: 22, r: 8, b: 28, l: 48 };
    el.replaceChildren();
    const tt = F.tip(el);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Facturación mensual en dólares');
    const x = d3.scaleBand().domain(rows.map((r) => r.mes)).range([m.l, W - m.r]).padding(0.25);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.usd) || 1]).nice().range([H - m.b, m.t]);
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat((v) => fm.corto(v))).call((g) => g.select('.domain').remove());
    const step = Math.ceil(rows.length / Math.max(1, Math.floor((W - m.l) / 52)));
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSizeOuter(0).tickFormat((k, i) => (i % step ? '' : F.mesCorto(k))));
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('class', 'ft-click')
      .attr('x', (r) => x(r.mes)).attr('width', x.bandwidth()).attr('y', (r) => y(r.usd)).attr('height', (r) => y(0) - y(r.usd)).attr('rx', 2)
      .style('fill', dash.colors[0]).style('opacity', (r) => (r.mes < d || r.mes > h ? 0.25 : r.mes === cur ? 0.5 : 1))
      .on('pointermove', (ev, r) => tt.show(ev, [[F.mesNombre(r.mes) + (r.mes === cur ? ' (en curso)' : '')], ['Facturado', '$' + fm.usd(r.usd)], ['Facturas', fm.int(r.n)]]))
      .on('pointerleave', () => tt.hide())
      .on('click', (ev, r) => dash.setParams({ desde: r.mes, hasta: r.mes }));
  });

  const hbars = (el, rows, opt) => {
    const W = el.clientWidth || 400, rowH = 28, m = { t: 4, r: 80, b: 4 };
    el.replaceChildren();
    const tt = F.tip(el);
    const svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', opt.aria);
    const t = svg.append('g').selectAll('text').data(rows).join('text').attr('x', 0).attr('y', (r, i) => m.t + i * rowH + rowH / 2 + 4).text((r) => opt.label(r));
    const lw = Math.min(W * 0.5, (d3.max(t.nodes(), (nd) => nd.getComputedTextLength()) || 0) + 10);
    t.each(function () { const nd = this; let s = nd.textContent; while (nd.getComputedTextLength() > lw - 10 && s.length > 4) { s = s.slice(0, -2); nd.textContent = s + '…'; } });
    svg.attr('viewBox', `0 0 ${W} ${m.t + rows.length * rowH + m.b}`);
    const x = d3.scaleLinear().domain([0, d3.max(rows, opt.value) || 1]).range([lw, W - m.r]);
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('class', opt.click ? 'ft-click' : null)
      .attr('x', lw).attr('y', (r, i) => m.t + i * rowH + 6).attr('height', rowH - 12).attr('width', (r) => Math.max(0, x(opt.value(r)) - lw)).attr('rx', 2)
      .style('fill', opt.color)
      .on('pointermove', (ev, r) => tt.show(ev, opt.tip(r))).on('pointerleave', () => tt.hide())
      .on('click', (ev, r) => opt.click && opt.click(r));
    svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'ft-val').attr('x', (r) => x(opt.value(r)) + 6).attr('y', (r, i) => m.t + i * rowH + rowH / 2 + 4).text((r) => opt.fmt(opt.value(r)));
    if (opt.click) t.attr('class', 'ft-click').on('click', (ev, r) => opt.click(r));
  };

  dash.draw('antig-chart', (el) => {
    const r = F.resumen();
    if (!r) { vacio(el, '—'); return; }
    const tr = ['Por vencer', 'Vencidas 1 a 15 días', 'Vencidas 16 a 30 días', 'Vencidas más de 30 días', 'Sin fecha de entrega'];
    const o = tr.map((t) => ({ tramo: t, usd: 0, n: 0 }));
    for (const f of r.pc) { const dv = F.diasVencida(f); const i = dv === null ? 4 : dv <= 0 ? 0 : dv <= 15 ? 1 : dv <= 30 ? 2 : 3; o[i].usd += F.n(f.total_usd) || 0; o[i].n += 1; }
    if (!r.pc.length) { vacio(el, 'No hay facturas por cobrar con estos filtros.'); return; }
    hbars(el, o, { aria: 'Cuentas por cobrar por antigüedad', label: (d) => d.tramo, value: (d) => d.usd, fmt: (v) => '$' + fm.usd(v),
      color: (d) => (d.tramo === 'Por vencer' ? dash.colors[0] : d.tramo.startsWith('Sin') ? 'var(--cds-chart-muted)' : d.tramo.includes('más de 30') ? 'var(--cds-chart-status-critical)' : 'var(--color-warn)'),
      tip: (d) => [[d.tramo], ['Saldo', '$' + fm.usd(d.usd)], ['Facturas', fm.int(d.n)]] });
  });

  dash.draw('clientes-chart', (el) => {
    const r = F.resumen();
    if (!r) { vacio(el, '—'); return; }
    const rows = d3.rollups(r.per, (v) => ({ usd: d3.sum(v, (x) => F.n(x.total_usd) || 0), n: v.length }), (x) => x.cliente).map(([cliente, o]) => ({ cliente, ...o })).sort((a, b) => b.usd - a.usd).slice(0, 12);
    if (!rows.length) { vacio(el, 'No hay ventas con estos filtros.'); return; }
    hbars(el, rows, { aria: 'Clientes que más compran', label: (d) => d.cliente, value: (d) => d.usd, fmt: (v) => '$' + fm.corto(v), color: () => dash.colors[0],
      tip: (d) => [[d.cliente], ['Facturado', '$' + fm.usd(d.usd)], ['Facturas', fm.int(d.n)]], click: (d) => filtrarCliente(d.cliente) });
  });

  dash.draw('precios-chart', (el) => {
    const r = F.resumen();
    if (!r) { vacio(el, '—'); return; }
    const g = { '3.04': 0, '3.23': 0, '3.8': 0, otro: 0 };
    for (const f of r.per) g[F.precioGrupo(f.precio_unidad)] += F.n(f.base_usd) || 0;
    const tot = d3.sum(Object.values(g)) || 1;
    const rows = Object.entries(g).map(([k, v]) => ({ k, v }));
    hbars(el, rows, { aria: 'Facturación por precio por unidad', label: (d) => (d.k === 'otro' ? 'Otro o sin dato' : '$' + d.k.replace('.', ',').padEnd(4, '0')), value: (d) => d.v, fmt: (v) => '$' + fm.corto(v),
      color: (d) => (d.k === 'otro' ? 'var(--cds-chart-muted)' : dash.colors[0]),
      tip: (d) => [[d.k === 'otro' ? 'Otro o sin dato' : 'Precio $' + d.k.replace('.', ',')], ['Base imponible', '$' + fm.usd(d.v)], ['Parte del total', fm.pct((d.v / tot) * 100)]],
      click: (d) => dash.setParams({ precio: d.k }) });
  });

  dash.draw('leg-ent', (el) => { el.style.background = dash.colors[0]; });
  dash.draw('leg-sal', (el) => { el.style.background = dash.colors[1] || 'var(--cds-chart-muted)'; });

  dash.draw('banco-chart', (el) => {
    const all = F.bancos();
    if (!all || !F.facturas()) { vacio(el, estadoFuente('bancos') === 'error' ? 'No se pudo cargar' : '—'); return; }
    const [d, h] = F.rango();
    const ext = all.filter((m) => m.categoria !== F.PROPIO && F.pasaMov(m));
    const meses = [...new Set(ext.map((m) => m.fecha.slice(0, 7)))].sort();
    if (!meses.length) { vacio(el, 'No hay movimientos con estos filtros.'); return; }
    const rows = meses.map((mes) => ({ mes, ent: 0, sal: 0 }));
    const ix = new Map(rows.map((r) => [r.mes, r]));
    for (const m of ext) { const r = ix.get(m.fecha.slice(0, 7)); if (m.tipo === 'Crédito') r.ent += +m.monto_bs; else r.sal += +m.monto_bs; }
    const W = el.clientWidth || 600, H = 250, mg = { t: 16, r: 8, b: 28, l: 44 };
    el.replaceChildren();
    const tt = F.tip(el);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Entradas y salidas mensuales');
    const x = d3.scaleBand().domain(meses).range([mg.l, W - mg.r]).padding(0.2);
    const x1 = d3.scaleBand().domain(['ent', 'sal']).range([0, x.bandwidth()]).padding(0.08);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => Math.max(r.ent, r.sal)) || 1]).nice().range([H - mg.b, mg.t]);
    svg.append('g').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - mg.l - mg.r)).tickFormat((v) => fm.mill(v))).call((g) => g.select('.domain').remove());
    const step = Math.ceil(meses.length / Math.max(1, Math.floor((W - mg.l) / 52)));
    svg.append('g').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).tickSizeOuter(0).tickFormat((k, i) => (i % step ? '' : F.mesCorto(k))));
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(${x(r.mes)},0)`).style('opacity', (r) => (r.mes < d || r.mes > h ? 0.3 : 1));
    for (const [k, c] of [['ent', dash.colors[0]], ['sal', dash.colors[1] || 'var(--cds-chart-muted)']]) {
      g.append('rect').attr('class', 'ft-click').attr('x', x1(k)).attr('width', x1.bandwidth()).attr('y', (r) => y(r[k])).attr('height', (r) => y(0) - y(r[k])).attr('rx', 2).style('fill', c)
        .on('pointermove', (ev, r) => tt.show(ev, [[F.mesNombre(r.mes)], ['Entradas', fm.mill(r.ent) + ' M Bs'], ['Salidas', fm.mill(r.sal) + ' M Bs'], ['Neto', fm.mill(r.ent - r.sal) + ' M Bs']]))
        .on('pointerleave', () => tt.hide())
        .on('click', (ev, r) => dash.setParams({ desde: r.mes, hasta: r.mes }));
    }
  });

  const porCat = (el, sel, color, aria) => {
    const b = F.resumenBanco();
    if (!b) { vacio(el, '—'); return; }
    const rows = d3.rollups(sel(b), (v) => ({ v: d3.sum(v, (m) => +m.monto_bs), n: v.length }), (m) => m.categoria).map(([k, o]) => ({ k, ...o })).sort((a, c) => c.v - a.v);
    if (!rows.length) { vacio(el, 'No hay movimientos con estos filtros.'); return; }
    hbars(el, rows, { aria, label: (d) => d.k, value: (d) => d.v, fmt: (v) => fm.mill(v) + ' M', color, tip: (d) => [[d.k], ['Monto', fm.mill(d.v) + ' M Bs'], ['Movimientos', fm.int(d.n)]], click: (d) => dash.setParams({ q: d.k }) });
  };
  dash.draw('salidas-chart', (el) => porCat(el, (b) => b.sal.map((m) => (m.categoria_egreso ? { ...m, categoria: m.categoria_egreso } : m)), (d) => (d.k === 'Impuestos SENIAT' ? 'var(--color-warn)' : dash.colors[1] || 'var(--cds-chart-muted)'), 'Salidas por tipo'));
  dash.draw('entradas-chart', (el) => porCat(el, (b) => b.ent, () => dash.colors[0], 'Entradas por tipo'));
  dash.draw('sop-chart', (el) => porCat(el, (b) => b.sop, (d) => 'var(--color-warn)', 'Movimientos sin soporte por tipo'));

  dash.draw('conc-chart', (el) => {
    const b = F.resumenBanco();
    if (!b) { vacio(el, '—'); return; }
    if (!b.ing.length) { vacio(el, 'No hay cobros en el período.'); return; }
    const rows = d3.rollups(b.ing, (v) => ({ v: d3.sum(v, (m) => +m.monto_bs), n: v.length }), (m) => m.conciliacion).map(([k, o]) => ({ k, ...o })).sort((a, c) => c.v - a.v);
    hbars(el, rows, { aria: 'Cobros por estado de conciliación', label: (d) => d.k, value: (d) => d.v, fmt: (v) => fm.mill(v) + ' M',
      color: (d) => (d.k.startsWith('Conciliado') ? 'var(--color-ok)' : d.k.startsWith('Cliente') ? dash.colors[0] : 'var(--color-warn)'), tip: (d) => [[d.k], ['Monto', fm.mill(d.v) + ' M Bs'], ['Entradas', fm.int(d.n)]] });
  });
  dash.draw('ubic-chart', (el) => {
    const r = F.resumen();
    if (!r) { vacio(el, '—'); return; }
    const pg = r.pagos.filter((x) => x.estado_banco);
    if (!pg.length) { vacio(el, 'No hay pagos en el período.'); return; }
    const rows = d3.rollups(pg, (v) => ({ v: d3.sum(v, (x) => F.n(x.pagado_bs) || 0), n: v.length }), (x) => x.estado_banco).map(([k, o]) => ({ k, ...o })).sort((a, c) => c.v - a.v);
    hbars(el, rows, { aria: 'Pagos del Excel ubicados en banco', label: (d) => d.k, value: (d) => d.v, fmt: (v) => fm.mill(v) + ' M',
      color: (d) => (d.k.startsWith('Ubicado') ? 'var(--color-ok)' : 'var(--color-warn)'), tip: (d) => [[d.k], ['Pagado', fm.mill(d.v) + ' M Bs'], ['Facturas', fm.int(d.n)]] });
  });
  dash.draw('conc-kpis', (el) => {
    const all = F.bancos(); el.replaceChildren(); if (!all || !F.facturas()) return;
    const [d, h] = F.rango();
    for (const bn of ['Banesco', 'Banco Activo', 'Banplus']) {
      if (F.P().banco && F.P().banco !== bn) continue;
      const ing = all.filter((m) => m.banco === bn && F.COBRO(m) && F.enRango(m.fecha, d, h) && F.pasaMov(m));
      const tot = d3.sum(ing, (m) => +m.monto_bs), ok = d3.sum(ing.filter((m) => m.conciliacion === 'Conciliado con factura'), (m) => +m.monto_bs);
      const c = document.createElement('div'); c.className = 'ft-card';
      const p = (cls, t) => { const x = document.createElement('p'); x.className = cls; x.textContent = t; return x; };
      c.append(p('ft-kpi-label', bn + ': cobros que cuadran'), p('ft-kpi-value', tot ? fm.pct((ok / tot) * 100) : '—'), p('ft-kpi-note', fm.int(ing.filter((m) => m.conciliacion === 'Conciliado con factura').length) + ' de ' + fm.int(ing.length) + ' entradas · ' + fm.mill(tot - ok) + ' M Bs por documentar'));
      el.append(c);
    }
  });

  // ---- tabla de deudores
  dash.draw('deudores-body', (tb) => {
    const r = F.resumen(); tb.replaceChildren(); if (!r) return;
    const g = d3.rollups(r.pc, (v) => ({ usd: d3.sum(v, (x) => F.n(x.total_usd) || 0), n: v.length, peor: d3.max(v, (x) => F.diasVencida(x) ?? -Infinity) }), (x) => x.cliente)
      .map(([cliente, o]) => ({ cliente, ...o })).sort((a, b) => b.usd - a.usd).slice(0, 30);
    for (const d of g) {
      const tr = document.createElement('tr'); tr.className = 'ft-click'; tr.tabIndex = 0;
      const td = (t, c) => { const x = document.createElement('td'); x.textContent = t; if (c) x.className = c; return x; };
      const sit = d.peor > 0 ? ['Vencida hace ' + d.peor + ' días', 'ft-bad'] : d.peor > -Infinity ? ['Por vencer', 'ft-ok'] : ['Sin fecha de entrega', 'ft-warn'];
      const pc = document.createElement('td'); const s = document.createElement('span'); s.className = 'ft-pill ' + sit[1]; s.textContent = sit[0]; pc.append(s);
      tr.append(td(d.cliente), td(fm.int(d.n), 'ft-num'), td('$' + fm.usd2(d.usd), 'ft-num'), pc);
      tr.onclick = () => filtrarCliente(d.cliente);
      tr.onkeydown = (e) => { if (e.key === 'Enter') filtrarCliente(d.cliente); };
      tb.append(tr);
    }
  });

  // ---- tablas tipo Excel
  const estadoPill = (v) => (v === 'Pagada' ? 'ft-ok' : v === 'Por cobrar' ? 'ft-warn' : v === 'Anulada' ? 'ft-bad' : '');
  const concPill = (v) => (v.startsWith('Conciliado') || v.startsWith('Cuadra') || v.startsWith('Traspaso cuadrado') || v.startsWith('Soportado') || v === 'Con soporte' || v.startsWith('Ubicado') ? 'ft-ok' : v.startsWith('Cliente') || v.startsWith('Identificado') || v.startsWith('Concepto por') || v === 'Revisar' || v.startsWith('Falta planilla') || v.startsWith('Fuera') ? 'ft-warn' : 'ft-bad');
  const C = {
    factura: { k: 'factura', label: 'Factura' },
    cliente: { k: 'cliente', label: 'Cliente', wrap: true },
    nota: { k: 'nota', label: 'Nota', cat: true },
    hoja: { k: 'hoja', label: 'Pestaña', cat: true },
    fecha: { k: 'fecha', label: 'Emisión', date: true },
    recepcion: { k: 'recepcion', label: 'Entrega', date: true },
    vence: { k: 'vence', label: 'Vence', date: true },
    fecha_pago: { k: 'fecha_pago', label: 'Pago', date: true },
    total_usd: { k: 'total_usd', label: 'Total USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    base_usd: { k: 'base_usd', label: 'Base USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    iva_bs: { k: 'iva_bs', label: 'IVA Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    descuento: { k: 'descuento', label: '% a pagar', num: true, fmt: (v) => fm.pct(+v * 100) },
    tasa_pago: { k: 'tasa_pago', label: 'Tasa', num: true, fmt: (v) => fm.usd2(+v) },
    total_a_pagar_bs: { k: 'total_a_pagar_bs', label: 'A pagar Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    retencion_bs: { k: 'retencion_bs', label: 'Retención Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    pagado_bs: { k: 'pagado_bs', label: 'Pagado Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    faltante_bs: { k: 'faltante_bs', label: 'Faltante Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    precio_unidad: { k: 'precio_unidad', label: 'Precio', num: true, fmt: (v) => fm.usd2(+v) },
    agente: { k: 'agente_retencion', label: 'Agente ret.', cat: true, get: (r) => r.agente_retencion || 'no' },
    estado: { k: 'estado', label: 'Estado', cat: true, pill: estadoPill },
    estado_banco: { k: 'estado_banco', label: 'En banco', cat: true, pill: (v) => concPill(v) },
    banco_cobro: { k: 'banco_cobro', label: 'Banco', cat: true },
    fecha_banco: { k: 'fecha_banco', label: 'Fecha banco', date: true },
    ref_banco: { k: 'ref_banco', label: 'Ref. banco' },
    dias_atraso: { k: 'dias_atraso', label: 'Días tras vencer', num: true, fmt: (v) => fm.int(+v) },
    observacion: { k: 'observacion', label: 'Observaciones', wrap: true },
    tipo_doc: { k: 'tipo_doc', label: 'Tipo', cat: true },
    numero: { k: 'numero', label: 'Número' },
    mes: { k: 'mes', label: 'Mes (pestaña)', cat: true, catLabel: (v) => (v === '(vacío)' ? v : F.mesNombre(v)) },
    fila: { k: 'fila', label: 'Fila Excel', num: true, fmt: (v) => String(v) },
    nc: { k: 'nc', label: 'Nota de crédito', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    guia: { k: 'guia', label: 'Guía' },
    venta_real_usd: { k: 'venta_real_usd', label: 'Venta real USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    repetido: { k: 'repetido', label: 'Número repetido', cat: true, pill: () => 'ft-warn' },
    avisos: { k: 'avisos', label: 'Avisos del Excel', wrap: true },
  };
  const colsFact = ['numero', 'tipo_doc', 'cliente', 'estado', 'mes', 'fecha', 'recepcion', 'vence', 'fecha_pago', 'total_usd', 'nc', 'base_usd', 'venta_real_usd', 'descuento', 'iva_bs', 'tasa_pago', 'total_a_pagar_bs', 'retencion_bs', 'pagado_bs', 'faltante_bs', 'precio_unidad', 'agente', 'dias_atraso', 'estado_banco', 'banco_cobro', 'fecha_banco', 'ref_banco', 'guia', 'nota', 'observacion', 'hoja', 'fila', 'repetido', 'avisos'].map((k) => C[k]);

  dash.draw('g-facturas', (el) => {
    const all = F.facturas(); if (!all) { el._g = null; vacio(el, estadoFuente('facturas') === 'error' ? 'No se pudo cargar' : 'Cargando…'); return; }
    const [d, h] = F.rango();
    F.grid(el, 'facturas', colsFact, all.filter((r) => F.pasaFactura(r) && F.enRango(F.mesF(r), d, h)), { sort: 'fecha', dir: -1 });
  });

  dash.draw('g-cxc', (el) => {
    const r = F.resumen(); if (!r) { el._g = null; vacio(el, 'Cargando…'); return; }
    const rows = r.pc.map((x) => { const dv = F.diasVencida(x); return { ...x, dv, tramo: dv === null ? 'Sin fecha de entrega' : dv <= 0 ? 'Por vencer' : dv <= 15 ? '1 a 15 días' : dv <= 30 ? '16 a 30 días' : 'Más de 30 días' }; });
    F.grid(el, 'cxc', [C.numero, C.tipo_doc, C.cliente, C.fecha, C.recepcion, { k: 'vence15', label: 'Vence (15 días)', date: true, get: (x) => (x.recepcion ? new Date(F.iso(x.recepcion) + 15 * F.day).toISOString().slice(0, 10) : '') },
      { k: 'dv', label: 'Días vencida', num: true, fmt: (v) => fm.int(+v) }, { k: 'tramo', label: 'Antigüedad', cat: true, pill: (v) => (v === 'Por vencer' ? 'ft-ok' : v.startsWith('Más') ? 'ft-bad' : 'ft-warn') },
      C.total_usd, C.base_usd, C.iva_bs, C.precio_unidad, C.agente, C.nota, C.hoja, C.observacion], rows, { sort: 'dv', dir: -1, onRow: (x) => filtrarCliente(x.cliente) });
  });

  dash.draw('g-clientes', (el) => {
    const r = F.resumen(); if (!r) { el._g = null; vacio(el, 'Cargando…'); return; }
    const by = d3.group(r.sel.filter((x) => x.cliente), (x) => x.cliente);
    const rows = [];
    for (const [cliente, v] of by) {
      const per = v.filter((x) => F.valida(x) && F.enRango(F.mesF(x), r.d, r.h));
      const pg = v.filter((x) => x.estado === 'Pagada' && F.enRango(x.fecha_pago, r.d, r.h));
      const pc = v.filter((x) => x.estado === 'Por cobrar');
      const venc = pc.filter((x) => (F.diasVencida(x) ?? -1) > 0);
      const dias = v.filter((x) => x.fecha_pago && x.recepcion).map((x) => (F.iso(x.fecha_pago) - F.iso(x.recepcion)) / F.day);
      const precios = d3.rollups(v.filter((x) => F.n(x.precio_unidad)), (a) => a.length, (x) => (+x.precio_unidad).toFixed(2)).sort((a, b) => b[1] - a[1]);
      const ub = pg.filter((x) => x.estado_banco === 'Ubicado en banco').length;
      rows.push({ cliente, n: per.length, fact: d3.sum(per, (x) => F.n(x.total_usd) || 0), cob: d3.sum(pg, (x) => F.n(x.pagado_bs) || 0), npc: pc.length,
        pc: d3.sum(pc, (x) => F.n(x.total_usd) || 0), venc: d3.sum(venc, (x) => F.n(x.total_usd) || 0), peor: venc.length ? d3.max(venc, (x) => F.diasVencida(x)) : '',
        ult: d3.max(v, (x) => x.fecha) || '', ultpago: d3.max(v, (x) => x.fecha_pago) || '', dias: dias.length ? d3.mean(dias) : '',
        agente: v.some((x) => x.agente_retencion === 'si') ? 'si' : 'no', precio: precios.length ? precios[0][0] : '', ubic: pg.length ? (ub / pg.length) * 100 : '', ret: d3.sum(pg, (x) => F.n(x.retencion_bs) || 0) });
    }
    F.grid(el, 'clientes', [
      { k: 'cliente', label: 'Cliente', wrap: true }, { k: 'n', label: 'Facturas', num: true, sum: true, fmt: (v) => fm.int(+v) }, { k: 'fact', label: 'Facturado USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
      { k: 'cob', label: 'Cobrado Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) }, { k: 'ret', label: 'Retenido Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
      { k: 'npc', label: 'Facturas por cobrar', num: true, sum: true, fmt: (v) => fm.int(+v) }, { k: 'pc', label: 'Por cobrar USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
      { k: 'venc', label: 'Vencido USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) }, { k: 'peor', label: 'Días vencida (peor)', num: true, fmt: (v) => fm.int(+v) },
      { k: 'dias', label: 'Días para pagar', num: true, fmt: (v) => fm.int(Math.round(+v)) }, { k: 'ult', label: 'Última compra', date: true }, { k: 'ultpago', label: 'Último pago', date: true },
      { k: 'agente', label: 'Agente ret.', cat: true }, { k: 'precio', label: 'Precio habitual', cat: true, catLabel: (v) => v.replace('.', ',') , fmt: (v) => String(v).replace('.', ',') },
      { k: 'ubic', label: '% pagos en banco', num: true, fmt: (v) => fm.pct(+v) }], rows, { sort: 'fact', dir: -1, onRow: (x) => filtrarCliente(x.cliente) });
  });

  const M = {
    fecha: { k: 'fecha', label: 'Fecha', date: true },
    banco: { k: 'banco', label: 'Banco', cat: true },
    referencia: { k: 'referencia', label: 'Referencia' },
    concepto: { k: 'concepto', label: 'Concepto en el banco', wrap: true },
    tipo: { k: 'tipo', label: 'Tipo', cat: true },
    categoria: { k: 'categoria', label: 'Categoría', cat: true },
    entra: { k: 'entra', label: 'Entrada Bs', num: true, sum: true, get: (m) => (m.tipo === 'Crédito' ? +m.monto_bs : ''), fmt: (v) => fm.usd2(+v) },
    sale: { k: 'sale', label: 'Salida Bs', num: true, sum: true, get: (m) => (m.tipo === 'Débito' ? +m.monto_bs : ''), fmt: (v) => fm.usd2(+v) },
    monto: { k: 'monto_bs', label: 'Monto Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    saldo: { k: 'saldo_bs', label: 'Saldo Bs', num: true, fmt: (v) => fm.usd2(+v) },
    usd: { k: 'monto_usd_aprox', label: '≈ USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
    tasa: { k: 'tasa_aprox', label: 'Tasa aprox.', num: true, fmt: (v) => fm.usd2(+v) },
    rif: { k: 'rif', label: 'RIF o cédula' },
    conc: { k: 'conciliacion', label: 'Conciliación', cat: true, pill: (v) => concPill(v) },
    soporte: { k: 'soporte', label: 'Soporte', cat: true, pill: (v) => concPill(v) },
    cliente: { k: 'cliente', label: 'Cliente', wrap: true },
    facturas: { k: 'facturas', label: 'Facturas' },
    contraparte: { k: 'contraparte', label: 'Contrapartida' },
    wa: { k: 'egreso_whatsapp', label: 'Concepto (WhatsApp)', wrap: true },
    catEg: { k: 'categoria_egreso', label: 'Tipo de egreso', cat: true },
    cuenta: { k: 'cuenta', label: 'Cuenta', cat: true },
  };
  const movsPer = () => { const b = F.resumenBanco(); return b ? b.per : null; };

  dash.draw('g-movs', (el) => {
    const per = movsPer(); if (!per) { el._g = null; vacio(el, estadoFuente('bancos') === 'error' ? 'No se pudo cargar' : 'Cargando…'); return; }
    F.grid(el, 'movs', [M.fecha, M.banco, M.referencia, M.concepto, M.tipo, M.categoria, M.catEg, M.entra, M.sale, M.saldo, M.usd, M.tasa, M.rif, M.conc, M.soporte, M.wa, M.cliente, M.facturas, M.contraparte, M.cuenta], per, { sort: 'fecha', dir: -1 });
  });

  dash.draw('g-sinfact', (el) => {
    const b = F.resumenBanco(); if (!b) { el._g = null; vacio(el, 'Cargando…'); return; }
    F.grid(el, 'sinfact', [M.fecha, M.banco, M.referencia, M.concepto, M.monto, M.usd, M.rif, M.conc, { ...M.cliente, label: 'Cliente probable' }, M.categoria], b.sin, { sort: 'monto_bs', dir: -1 });
  });

  dash.draw('g-noubic', (el) => {
    const r = F.resumen(); if (!r) { el._g = null; vacio(el, 'Cargando…'); return; }
    const p = F.P();
    const rows = r.pagos.filter((x) => x.estado_banco === 'No ubicado en banco' || x.estado_banco === 'Fuera del período de bancos');
    F.grid(el, 'noubic', [C.numero, C.tipo_doc, C.cliente, C.fecha_pago, C.pagado_bs, C.total_a_pagar_bs, C.retencion_bs, C.tasa_pago, C.total_usd, C.estado_banco, C.nota, C.observacion], p.banco ? [] : rows, { sort: 'pagado_bs', dir: -1, onRow: (x) => filtrarCliente(x.cliente) });
  });

  dash.draw('g-dif', (el) => {
    const r = F.resumen(); if (!r) { el._g = null; vacio(el, 'Cargando…'); return; }
    F.grid(el, 'dif', [C.numero, C.cliente, C.fecha_pago, C.total_a_pagar_bs, C.pagado_bs, { k: 'dif_bs', label: 'Diferencia Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
      { k: 'dif_usd', label: 'Diferencia USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) }, C.retencion_bs, C.iva_bs, C.agente,
      { k: 'causa', label: 'Causa probable', cat: true, pill: (v) => (v.startsWith('Retención') || v.startsWith('Pagó el IVA') ? 'ft-warn' : v.includes('incompleto') ? 'ft-bad' : '') }], r.dif, { sort: 'dif_usd', dir: 1, onRow: (x) => filtrarCliente(x.cliente) });
  });

  dash.draw('g-trasp', (el) => {
    const per = movsPer(); if (!per) { el._g = null; vacio(el, 'Cargando…'); return; }
    F.grid(el, 'trasp', [M.fecha, M.banco, M.referencia, M.concepto, M.tipo, M.monto, M.conc, M.contraparte], per.filter((m) => m.categoria === F.PROPIO), { sort: 'fecha', dir: -1 });
  });

  dash.draw('g-soporte', (el) => {
    const b = F.resumenBanco(); if (!b) { el._g = null; vacio(el, 'Cargando…'); return; }
    F.grid(el, 'soporte', [M.fecha, { k: 'dias', label: 'Días pendiente', num: true, fmt: (v) => fm.int(+v) }, M.banco, M.referencia, M.concepto, M.tipo, M.categoria, M.monto, M.usd, M.rif,
      { k: 'documento', label: 'Documento que falta', cat: true }, M.catEg, M.soporte, M.wa, M.conc, { ...M.cliente, label: 'Cliente probable' }], b.sop, { sort: 'monto_bs', dir: -1 });
  });

  const sopK = (fn, lab) => [dashText(() => { const b = F.resumenBanco(); return b && fm.mill(b.s(b.sop.filter(fn))) + ' M'; }), dashText(() => { const b = F.resumenBanco(); return b && fm.int(b.sop.filter(fn).length) + ' ' + lab; })];
  { const [a, b] = sopK((m) => m.tipo === 'Crédito' && m.soporte === 'Sin soporte', 'entradas'); dash.draw('s-ing', a); dash.draw('s-ing-n', b); }
  { const [a, b] = sopK((m) => m.tipo === 'Débito' && m.soporte === 'Sin soporte', 'salidas'); dash.draw('s-gas', a); dash.draw('s-gas-n', b); }
  { const [a, b] = sopK((m) => m.soporte === 'Revisar', 'planillas SENIAT o traspasos'); dash.draw('s-rev', a); dash.draw('s-rev-n', b); }
  { const [a, b] = sopK((m) => m.dias > 30, 'movimientos con más de 30 días'); dash.draw('s-30', a); dash.draw('s-30-n', b); }
  dash.draw('g-cuadre', (el) => {
    const s = dash.data('cuadre'); if (s.status !== 'ok') { el._g = null; vacio(el, s.status === 'error' ? 'No se pudo cargar' : 'Cargando…'); return; }
    const u = (v) => fm.usd2(+v);
    F.grid(el, 'cuadre', [{ k: 'mes', label: 'Mes', fmt: (v) => F.mesNombre(v) }, { k: 'hoja', label: 'Pestaña' }, { k: 'documentos', label: 'Filas', num: true, sum: true, fmt: (v) => fm.int(+v) },
      { k: 'facturas', label: 'Facturas', num: true, sum: true, fmt: (v) => fm.int(+v) }, { k: 'notas_entrega', label: 'Notas de entrega', num: true, sum: true, fmt: (v) => fm.int(+v) },
      { k: 'consignacion', label: 'Consignación', num: true, sum: true, fmt: (v) => fm.int(+v) }, { k: 'anuladas', label: 'Anuladas', num: true, sum: true, fmt: (v) => fm.int(+v) },
      { k: 'total_excel', label: 'Total del Excel USD', num: true, sum: true, fmt: u }, { k: 'total_filas', label: 'Total de las filas USD', num: true, sum: true, fmt: u },
      { k: 'diferencia', label: 'Diferencia USD', num: true, sum: true, fmt: u }, { k: 'anuladas_usd', label: 'Anuladas USD', num: true, sum: true, fmt: u }, { k: 'notas_entrega_usd', label: 'Notas de entrega USD (no son venta)', num: true, sum: true, fmt: u },
      { k: 'facturado_neto', label: 'Facturado neto USD', num: true, sum: true, fmt: u }, { k: 'por_cobrar_usd', label: 'Por cobrar USD', num: true, sum: true, fmt: u },
      { k: 'pagado_bs', label: 'Pagado Bs', num: true, sum: true, fmt: u }, { k: 'retencion_bs', label: 'Retenido Bs', num: true, sum: true, fmt: u },
      { k: 'explicacion', label: 'Explicación', wrap: true, pill: (v) => (v.startsWith('Cuadra') ? 'ft-ok' : 'ft-warn') }], s.data, { sort: 'mes', dir: 1 });
  });
  const WA_COLS = [{ k: 'fecha', label: 'Fecha', date: true }, { k: 'hora', label: 'Hora' }, { k: 'autor', label: 'Quién', cat: true },
      { k: 'categoria_egreso', label: 'Tipo de egreso', cat: true }, { k: 'texto', label: 'Mensaje', wrap: true },
      { k: 'monto', label: 'Monto Bs', num: true, sum: true, fmt: (v) => fm.usd2(+v) }, { k: 'usd_comprados', label: 'USD comprados', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
      { k: 'tasa_implicita', label: 'Tasa Bs/USD', num: true, fmt: (v) => fm.usd2(+v) },
      { k: 'beneficiario', label: 'Beneficiario', wrap: true }, { k: 'banco_origen', label: 'Desde', cat: true }, { k: 'referencia', label: 'Referencia' },
      { k: 'conciliacion', label: 'Conciliación', cat: true, pill: (v) => (v.startsWith('Cuadra') ? 'ft-ok' : v.startsWith('Falta leer') ? 'ft-warn' : v.startsWith('Pendiente') || v.startsWith('Es un') || v.startsWith('Descart') ? '' : 'ft-bad') },
      { k: 'banco', label: 'Banco (estado de cuenta)', cat: true }, { k: 'fecha_banco', label: 'Fecha banco', date: true }, { k: 'ref_banco', label: 'Ref. banco' },
      { k: 'comprobante', label: 'Con comprobante', cat: true }, { k: 'adjunto', label: 'Imagen(es)', wrap: true },
      { k: 'revisar', label: 'Revisar', wrap: true }, { k: 'estado_revision', label: 'Revisión', cat: true }];
  const waKpis = (el) => {
    const s = dash.data('egresos'); el.replaceChildren(); if (s.status !== 'ok') return;
    const [d, h] = F.rango(); const q = F.texto(F.P().q);
    const rows = s.data.filter((e) => e.tipo === 'Egreso' && e.estado_revision !== 'Descartado' && F.enRango(e.fecha, d, h) && (!q || F.texto(e.texto + ' ' + e.autor + ' ' + e.concepto).includes(q)));
    const bsOf = (e) => (e.moneda === 'USD' ? 0 : +e.monto || 0), usdOf = (e) => (e.moneda === 'USD' ? +e.monto || 0 : 0);
    const card = (lab, val, note) => { const c = document.createElement('div'); c.className = 'ft-card'; for (const [cls, t] of [['ft-kpi-label', lab], ['ft-kpi-value', val], ['ft-kpi-note', note]]) { const p = document.createElement('p'); p.className = cls; p.textContent = t; c.append(p); } el.append(c); };
    const g = (fn) => rows.filter(fn);
    const ok = g((e) => e.conciliacion.startsWith('Cuadra')), pend = g((e) => e.conciliacion.startsWith('Pendiente')), no = g((e) => e.conciliacion.startsWith('No aparece') || e.conciliacion.startsWith('Pago en divisas'));
    card('Egresos reportados', fm.mill(d3.sum(rows, bsOf)) + ' M Bs', fm.int(rows.length) + ' mensajes' + (d3.sum(rows, usdOf) ? ' · $' + fm.usd2(d3.sum(rows, usdOf)) + ' en divisas' : ''));
    card('Cuadran con el banco', fm.int(ok.length), fm.mill(d3.sum(ok, bsOf)) + ' M Bs');
    card('No aparecen en el banco', fm.int(no.length), fm.mill(d3.sum(no, bsOf)) + ' M Bs' + (d3.sum(no, usdOf) ? ' · $' + fm.usd2(d3.sum(no, usdOf)) : ''));
    card('Esperando el banco', fm.int(pend.length), 'falta el movimiento bancario de esa fecha');
    const div = rows.filter((e) => e.categoria_egreso === 'Compra de divisas' && e.estado_revision !== 'Descartado');
    const usdC = d3.sum(div, (e) => +e.usd_comprados || 0), bsC = d3.sum(div, (e) => +e.monto || 0);
    card('Dólares comprados', '$' + fm.usd(usdC), fm.mill(bsC) + ' M Bs' + (usdC ? ' · tasa media ' + fm.usd2(bsC / d3.sum(div.filter((e) => +e.monto), (e) => +e.usd_comprados || 0)) : ''));
  };
  dash.draw('wa-kpis', waKpis);
  dash.draw('conc-wa-kpis', waKpis);
  dash.draw('g-wa', (el) => {
    const s = dash.data('egresos'); if (s.status !== 'ok') { el._g = null; vacio(el, s.status === 'error' ? 'No se pudo cargar' : 'Cargando…'); return; }
    const [d, h] = F.rango(); const q = F.texto(F.P().q);
    const rows = s.data.filter((e) => F.enRango(e.fecha, d, h) && (!q || F.texto(e.texto + ' ' + e.autor + ' ' + e.concepto + ' ' + e.ref_banco).includes(q)));
    if (!s.data.length) { el._g = null; vacio(el, 'Aún no hay chats cargados. Sube el chat exportado a la carpeta FUNTOPIA/Entrada/WhatsApp y se procesa esa noche a las 11.'); return; }
    F.grid(el, 'wa', WA_COLS, rows, { sort: 'fecha', dir: -1 });
  });
  dash.draw('g-huecos', (el) => {
    const s = dash.data('huecos'); if (s.status !== 'ok') { el._g = null; vacio(el, s.status === 'error' ? 'No se pudo cargar' : 'Cargando…'); return; }
    F.grid(el, 'huecos', [{ k: 'desde', label: 'Desde' }, { k: 'hasta', label: 'Hasta' }, { k: 'cantidad', label: 'Cantidad', num: true, sum: true, fmt: (v) => fm.int(+v) },
      { k: 'mes_anterior', label: 'Mes de la anterior', fmt: (v) => v.split(',').map(F.mesNombre).join(', ') }, { k: 'mes_siguiente', label: 'Mes de la siguiente', fmt: (v) => v.split(',').map(F.mesNombre).join(', ') },
      { k: 'comentario', label: 'Qué hacer', wrap: true }], s.data, { sort: 'desde', dir: 1 });
  });
  dash.draw('g-avisos', (el) => {
    const all = F.facturas(); if (!all) { el._g = null; vacio(el, 'Cargando…'); return; }
    F.grid(el, 'avisos', [C.hoja, C.fila, C.numero, C.tipo_doc, C.cliente, C.estado, C.total_usd, C.pagado_bs, C.fecha_pago, C.repetido, C.avisos],
      all.filter((r) => r.repetido || (r.avisos && r.avisos.replace(/fuera del total del Excel[^;]*;?\s*/g, '').trim())), { sort: 'hoja', dir: 1 });
  });
  dash.draw('g-conc-wa', (el) => {
    const s = dash.data('egresos'); if (s.status !== 'ok') { el._g = null; vacio(el, 'Cargando…'); return; }
    const [d, h] = F.rango(); const q = F.texto(F.P().q);
    const rows = s.data.filter((e) => e.tipo === 'Egreso' && F.enRango(e.fecha, d, h) && (!q || F.texto(e.texto + ' ' + e.beneficiario + ' ' + e.categoria_egreso).includes(q)));
    if (!s.data.length) { el._g = null; vacio(el, 'Aún no hay chats cargados.'); return; }
    F.grid(el, 'conc-wa', WA_COLS, rows, { sort: 'fecha', dir: -1 });
  });
  dash.draw('concepto-chart', (el) => porCat(el, (b) => b.per.filter((m) => m.categoria_egreso).map((m) => ({ ...m, categoria: m.categoria_egreso })), () => dash.colors[1] || 'var(--cds-chart-muted)', 'Salidas con concepto identificado'));
  dash.draw('g-concepto', (el) => {
    const per = movsPer(); if (!per) { el._g = null; vacio(el, 'Cargando…'); return; }
    F.grid(el, 'concepto', [M.fecha, M.banco, M.referencia, M.concepto, M.catEg, M.wa, M.monto, M.usd, M.rif, M.conc, M.soporte], per.filter((m) => m.categoria_egreso), { sort: 'fecha', dir: -1 });
  });
  dash.draw('g-reglas', (el) => {
    const s = dash.data('reglas'); if (s.status !== 'ok') { el._g = null; vacio(el, s.status === 'error' ? 'No se pudo cargar' : 'Cargando…'); return; }
    const u = (v) => fm.usd2(+v);
    F.grid(el, 'reglas', [{ k: 'identificacion', label: 'Cédula o RIF' }, { k: 'nombre', label: 'Nombre', wrap: true }, { k: 'concepto', label: 'Concepto', cat: true },
      { k: 'veces_whatsapp', label: 'Veces en el chat', num: true, sum: true, fmt: (v) => fm.int(+v) }, { k: 'monto_whatsapp_bs', label: 'Bs en el chat', num: true, sum: true, fmt: u },
      { k: 'salidas_banco_identificadas', label: 'Salidas del banco', num: true, sum: true, fmt: (v) => fm.int(+v) }, { k: 'monto_banco_bs', label: 'Bs en el banco', num: true, sum: true, fmt: u }],
      s.data, { sort: 'monto_banco_bs', dir: -1, onRow: (r) => dash.setParams({ q: r.identificacion.slice(1) }) });
  });
})();

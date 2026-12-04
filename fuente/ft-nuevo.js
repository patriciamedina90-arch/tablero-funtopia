// Dibujos de Inicio, Alertas y Flujo de caja.
(() => {
  const F = window.FT, fm = F.fmt;
  const ok = (id) => { const s = dash.data(id); return s.status === 'ok' && Array.isArray(s.data) ? s.data : null; };
  const st = (id) => dash.data(id).status;
  const usd = (v) => (v === null || v === undefined || v === '' ? '' : (+v < 0 ? '−$' : '$') + fm.usd(Math.abs(+v)));
  const fecha = (s) => fm.fecha(s);
  const fechaCorta = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '');
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const texto = (el, v) => { el.textContent = v === null || v === undefined || v === '' ? '—' : v; };
  const NIVEL = { Urgente: 'ft-bad', Importante: 'ft-warn', 'Para revisar': '' };
  const TAB = { cxc: 'Por cobrar', clientes: 'Clientes', facturas: 'Facturas', bancos: 'Movimientos de banco', conciliacion: 'Conciliación', soporte: 'Sin soporte', whatsapp: 'Egresos WhatsApp', cuadre: 'Cuadre con el Excel', flujo: 'Flujo de caja', alertas: 'Alertas' };

  // ---- frescura y frase de caja
  dash.draw('frescura', (el) => {
    const f = F.facturas(), b = F.bancos(), e = ok('egresos');
    if (!f || !b) { el.textContent = '—'; return; }
    const hoy = new Date().toISOString().slice(0, 10);
    const mx = (a, k) => d3.max(a.filter((r) => r[k] && r[k] <= hoy), (r) => r[k]);
    el.textContent = 'Excel al ' + fecha(mx(f, 'fecha')) + ' · bancos al ' + fecha(mx(b, 'fecha')) + (e && e.length ? ' · chat al ' + fecha(mx(e, 'fecha')) : '');
  });
  dash.draw('r-fl-modo', () => { const div = F.P().fl_div === 'si'; for (const s of document.querySelectorAll('.ft-fl-sin')) s.hidden = div; for (const s of document.querySelectorAll('.ft-fl-con')) s.hidden = !div; });
  dash.draw('r-fl-sem', (el) => { const r = ok('flujo'); texto(el, r ? fm.int(r.length) : null); });
  dash.draw('r-fl-fin', (el) => { const r = ok('flujo'); texto(el, r && r.length ? usd(r.at(-1).saldo_final) : null); });
  dash.draw('r-fl-min', (el) => { const r = ok('flujo'); if (!r || !r.length) { texto(el, null); return; } const m = d3.least(r, (w) => +w.saldo_final); texto(el, usd(m.saldo_final) + ' la semana del ' + fechaCorta(m.desde)); });

  // ---- alertas
  const alertas = () => ok('alertas');
  const cuenta = (n) => () => { const a = alertas(); return a ? a.filter((x) => x.nivel === n).length : null; };
  for (const [k, n] of [['n-urg', 'Urgente'], ['n-imp', 'Importante'], ['n-rev', 'Para revisar']]) dash.draw(k, (el) => { const c = cuenta(n)(); el.textContent = c === null ? '—' : fm.int(c); });
  dash.draw('badge-alertas', (el) => { const a = alertas(); const c = a ? a.filter((x) => x.orden <= 2).length : 0; el.textContent = c ? fm.int(c) : ''; el.hidden = !c; });
  dash.draw('strip-top', (el) => { const a = alertas(); el.textContent = !a ? '—' : a.length ? (a[0].nivel === 'Urgente' ? 'Lo primero: ' : 'Lo más importante: ') + a[0].titulo + '.' : 'No hay alertas.'; });

  const tarjeta = (a, corta) => {
    const c = mk('article', 'ft-alerta ' + (NIVEL[a.nivel] || 'ft-info'));
    c.id = 'alerta-' + a.id;
    const top = mk('div', 'ft-al-top');
    top.append(mk('span', 'ft-pill ' + (NIVEL[a.nivel] || ''), a.nivel), mk('span', 'ft-al-area', a.area));
    if (a.monto_usd !== '' && a.monto_usd !== null && a.monto_usd !== undefined && +a.monto_usd) top.append(mk('span', 'ft-al-monto', usd(a.monto_usd)));
    c.append(top, mk('h3', 'ft-al-tit', a.titulo));
    if (!corta) { if (a.detalle) c.append(mk('p', 'ft-al-det', a.detalle)); if (a.accion) { const p = mk('p', 'ft-al-acc'); p.append(mk('b', '', 'Qué hacer: '), document.createTextNode(a.accion)); c.append(p); } }
    if (a.ir && a.ir !== 'alertas') {
      const b = mk('button', 'ft-btn ft-btn-link', 'Ver en ' + (TAB[a.ir] || a.ir) + ' →'); b.type = 'button';
      b.onclick = () => { if (a.q) dash.setParams({ q: a.q }); F.abrir(a.ir); };
      c.append(b);
    }
    return c;
  };
  dash.draw('alertas-lista', (el) => {
    const a = alertas();
    if (!a) { el.replaceChildren(mk('p', 'ft-note', st('alertas') === 'error' ? 'No se pudieron calcular las alertas.' : 'Calculando…')); return; }
    const p = F.P();
    const f = a.filter((x) => (!p.al_area || x.area === p.al_area) && (!p.al_nivel || x.nivel === p.al_nivel));
    if (!f.length) { el.replaceChildren(mk('p', 'ft-note', a.length ? 'Ninguna alerta con estos filtros.' : 'No hay alertas. Todo en orden.')); return; }
    const frag = document.createDocumentFragment();
    for (const n of ['Urgente', 'Importante', 'Para revisar']) {
      const g = f.filter((x) => x.nivel === n); if (!g.length) continue;
      frag.append(mk('h3', 'ft-al-grupo ' + (NIVEL[n] || ''), n + ' · ' + g.length));
      const grid = mk('div', 'ft-al-grid'); for (const x of g) grid.append(tarjeta(x)); frag.append(grid);
    }
    el.replaceChildren(frag);
  });
  dash.draw('ini-alertas', (el) => {
    const a = alertas();
    if (!a) { el.replaceChildren(mk('p', 'ft-note', 'Calculando…')); return; }
    const t = a.filter((x) => x.orden <= 2).slice(0, 5);
    if (!t.length) { el.replaceChildren(mk('p', 'ft-note', 'Nada urgente ni importante. Bien.')); return; }
    el.replaceChildren(...t.map((x) => tarjeta(x, true)));
  });
  dash.draw('al-area', (sel) => {
    const a = alertas() || []; const cur = F.P().al_area || '';
    const areas = [...new Set(a.map((x) => x.area))].sort((x, y) => x.localeCompare(y, 'es'));
    sel.replaceChildren(new Option('Todas', ''), ...areas.map((x) => new Option(x + ' (' + a.filter((y) => y.area === x).length + ')', x)));
    sel.value = areas.includes(cur) ? cur : '';
    sel.onchange = () => dash.setParams({ al_area: sel.value || null });
  });
  dash.draw('venc-body', (tb) => {
    const v = ok('vencimientos'); tb.replaceChildren(); if (!v) return;
    const hoy = new Date().toISOString().slice(0, 10);
    for (const r of [...v].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
      const tr = mk('tr'); tr.dataset.key = encodeURIComponent(r.fecha) + ',' + encodeURIComponent(r.obligacion); if (r.fecha < hoy) tr.className = 'ft-pasado';
      const d = Math.round((Date.parse(r.fecha) - Date.parse(hoy)) / 864e5);
      const sit = mk('td'); sit.append(mk('span', 'ft-pill ' + (r.fecha < hoy ? '' : d <= 4 ? 'ft-bad' : d <= 10 ? 'ft-warn' : 'ft-ok'), r.fecha < hoy ? 'Pasó' : d === 0 ? 'Hoy' : 'En ' + d + (d === 1 ? ' día' : ' días')));
      tr.append(mk('td', 'ft-nw', fecha(r.fecha)), mk('td', 'ft-wrap', r.obligacion), mk('td', '', r.periodo), sit);
      tb.append(tr);
    }
  });

  // ---- flujo: tarjetas
  const fl = () => ok('flujo');
  const kpi = (fn) => (el) => { const r = fl(); texto(el, r && r.length ? fn(r) : null); };
  dash.draw('fl-k-ini', kpi((r) => usd(r[0].saldo_inicial)));
  dash.draw('fl-k-ini-n', (el) => { const s = ok('saldos'); el.textContent = s && s.length ? 'Saldos que cargaste (' + s.length + ' cuentas)' : 'Del último estado de cuenta: carga los de hoy abajo'; el.classList.toggle('ft-warn-t', !(s && s.length)); });
  dash.draw('fl-k-ent', kpi((r) => usd(d3.sum(r, (w) => +w.entradas))));
  dash.draw('fl-k-ent-n', kpi((r) => usd(d3.sum(r, (w) => +w.cobranza)) + ' de facturas ya emitidas'));
  dash.draw('fl-k-sal', kpi((r) => usd(d3.sum(r, (w) => +w.salidas))));
  dash.draw('fl-k-sal-n', kpi((r) => (d3.sum(r, (w) => +w.divisas) ? 'incluye compra de divisas' : 'sin contar compra de divisas')));
  dash.draw('fl-k-fin', (el) => { kpi((r) => usd(r.at(-1).saldo_final))(el); const r = fl(); el.classList.toggle('ft-neg', !!(r && r.length && +r.at(-1).saldo_final < 0)); });
  dash.draw('fl-k-fin-n', kpi((r) => (F.P().fl_div === 'si' ? '' : 'antes de comprar divisas · ') + 'al ' + fechaCorta(r.at(-1).hasta)));
  dash.draw('fl-k-min', (el) => { kpi((r) => usd(d3.min(r, (w) => +w.saldo_final)))(el); const r = fl(); el.classList.toggle('ft-neg', !!(r && r.length && d3.min(r, (w) => +w.saldo_final) < 0)); });
  dash.draw('fl-k-min-n', kpi((r) => { const m = d3.least(r, (w) => +w.saldo_final); return 'semana del ' + fechaCorta(m.desde) + (+m.saldo_final < 0 ? ': faltaría dinero' : ''); }));
  dash.draw('ini-fl-hoy', kpi((r) => usd(r[0].saldo_inicial)));
  dash.draw('ini-fl-min', kpi((r) => usd(d3.min(r, (w) => +w.saldo_final))));
  dash.draw('ini-fl-min-n', kpi((r) => 'semana del ' + fechaCorta(d3.least(r, (w) => +w.saldo_final).desde)));
  dash.draw('ini-fl-fin', kpi((r) => usd(r.at(-1).saldo_final)));
  dash.draw('ini-fl-fin-n', kpi((r) => 'en ' + r.length + ' semanas' + (F.P().fl_div === 'si' ? '' : ', antes de comprar divisas')));

  // ---- flujo: gráfico
  const grafico = (el, alto, conEjes) => {
    const r = fl();
    if (!r) { el.replaceChildren(mk('p', 'ft-note', st('flujo') === 'error' ? 'No se pudo calcular el flujo.' : '—')); return; }
    if (!r.length) { el.replaceChildren(mk('p', 'ft-note', 'Sin semanas que mostrar.')); return; }
    const W = el.clientWidth || 600, H = alto, m = { t: 18, r: 10, b: 26, l: conEjes ? 52 : 8 };
    el.replaceChildren();
    const tt = F.tip(el);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Flujo de caja proyectado: entradas, salidas y saldo al cierre de cada semana');
    const x = d3.scaleBand().domain(r.map((w) => w.semana)).range([m.l, W - m.r]).padding(0.22);
    const x1 = d3.scaleBand().domain(['e', 's']).range([0, x.bandwidth()]).padding(0.1);
    const lo = Math.min(0, d3.min(r, (w) => +w.saldo_final)), hi = Math.max(d3.max(r, (w) => Math.max(+w.entradas, +w.salidas, +w.saldo_final, +w.saldo_inicial)), 1);
    const y = d3.scaleLinear().domain([lo, hi]).nice().range([H - m.b, m.t]);
    if (conEjes) svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat((v) => (v < 0 ? '−' : '') + fm.corto(Math.abs(v)))).call((g) => g.select('.domain').remove());
    const step = Math.ceil(r.length / Math.max(1, Math.floor((W - m.l) / 46)));
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickSizeOuter(0).tickFormat((k, i) => (i % step ? '' : fechaCorta(r[i].desde))));
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-axis)');
    const g = svg.append('g').selectAll('g').data(r).join('g').attr('transform', (w) => `translate(${x(w.semana)},0)`);
    const lineas = (w) => [[w.semana + ': ' + fecha(w.desde) + ' al ' + fecha(w.hasta)], ['Empieza con', usd(w.saldo_inicial)], ['Entradas', usd(w.entradas)], ['  cobro de facturas', usd(w.cobranza)], ['  ventas nuevas', usd(w.ventas_nuevas)], ['Salidas', usd(w.salidas)], ['Cierra con', usd(w.saldo_final)]];
    for (const [k, campo, color] of [['e', 'entradas', dash.colors[0]], ['s', 'salidas', dash.colors[1] || 'var(--cds-chart-muted)']]) {
      g.append('rect').attr('x', x1(k)).attr('width', x1.bandwidth()).attr('y', (w) => y(Math.max(0, +w[campo]))).attr('height', (w) => Math.abs(y(0) - y(+w[campo]))).attr('rx', 2).style('fill', color).style('opacity', 0.85)
        .on('pointermove', (ev, w) => tt.show(ev, lineas(w))).on('pointerleave', () => tt.hide());
    }
    const cx = (w) => x(w.semana) + x.bandwidth() / 2;
    svg.append('path').datum(r).attr('d', d3.line().x(cx).y((w) => y(+w.saldo_final))).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 2);
    svg.append('g').selectAll('circle').data(r).join('circle').attr('cx', cx).attr('cy', (w) => y(+w.saldo_final)).attr('r', 4)
      .style('fill', (w) => (+w.saldo_final < 0 ? 'var(--cds-chart-status-critical)' : 'var(--color-fg)')).style('stroke', 'var(--color-bg)').style('stroke-width', 1.5)
      .on('pointermove', (ev, w) => tt.show(ev, lineas(w))).on('pointerleave', () => tt.hide());
    if (conEjes && W > 520) svg.append('g').selectAll('text').data(r).join('text').attr('class', 'ft-val').attr('x', cx).attr('y', (w) => y(+w.saldo_final) - 9).attr('text-anchor', 'middle').text((w) => fm.corto(+w.saldo_final));
  };
  dash.draw('fl-chart', (el) => grafico(el, 300, true));
  dash.draw('ini-fl-chart', (el) => grafico(el, 170, false));
  dash.draw('leg-fl-e', (el) => { el.style.background = dash.colors[0]; });
  dash.draw('leg-fl-s', (el) => { el.style.background = dash.colors[1] || 'var(--cds-chart-muted)'; });

  // ---- flujo: tabla por semana
  const COLS = ['saldo_inicial', 'cobranza', 'ventas_nuevas', 'otros_ingresos', 'entradas', 'gastos', 'impuestos', 'comisiones', 'otras_salidas', 'divisas', 'salidas', 'neto', 'saldo_final'];
  dash.draw('fl-body', (tb) => {
    const r = fl(); tb.replaceChildren(); if (!r) return;
    for (const w of r) {
      const tr = mk('tr');
      tr.append(mk('td', 'ft-nw', w.semana), mk('td', 'ft-nw', fechaCorta(w.desde) + ' al ' + fechaCorta(w.hasta)));
      for (const k of COLS) { const td = mk('td', 'ft-num' + (+w[k] < 0 ? ' ft-neg' : '') + (k === 'entradas' || k === 'salidas' || k === 'saldo_final' ? ' ft-fuerte' : ''), fm.usd(+w[k])); tr.append(td); }
      tb.append(tr);
    }
    const t = mk('tr', 'ft-total'); t.append(mk('td', 'ft-nw', 'Total'), mk('td'));
    for (const k of COLS) t.append(mk('td', 'ft-num ft-fuerte', ['saldo_inicial', 'saldo_final'].includes(k) ? '' : fm.usd(d3.sum(r, (w) => +w[k]))));
    tb.append(t);
  });
  dash.draw('fl-sup-body', (tb) => {
    const s = ok('flujo_supuestos'); tb.replaceChildren(); if (!s) return;
    for (const r of s) { const tr = mk('tr'); tr.append(mk('td', 'ft-nw', r.supuesto), mk('td', 'ft-nw ft-fuerte', r.valor), mk('td', 'ft-wrap', r.nota)); tb.append(tr); }
  });
  dash.draw('g-fl-cobros', (el) => {
    const c = ok('flujo_cobros'); if (!c) { el._g = null; el.replaceChildren(mk('p', 'ft-note', 'Calculando…')); return; }
    F.grid(el, 'fl-cobros', [{ k: 'factura', label: 'Factura' }, { k: 'cliente', label: 'Cliente', wrap: true }, { k: 'monto_usd', label: 'Cobro esperado USD', num: true, sum: true, fmt: (v) => fm.usd2(+v) },
      { k: 'entrega', label: 'Entrega', date: true }, { k: 'dias_cliente', label: 'Días que suele tardar', num: true, fmt: (v) => fm.int(+v) }, { k: 'esperado', label: 'Fecha esperada', date: true },
      { k: 'semana', label: 'Semana', cat: true }, { k: 'situacion', label: 'Situación', cat: true, pill: (v) => (v.startsWith('Al día') ? 'ft-ok' : v.startsWith('Dudosa') ? 'ft-bad' : 'ft-warn') }], c, { sort: 'esperado', dir: 1, onRow: (x) => { dash.setParams({ q: x.cliente }); F.abrir('cxc'); } });
  });

  // ---- saldos y compromisos guardados
  const borrar = async (path, msgId) => {
    let bien = true;
    try { const db = await claude.use('db'); if (!db) throw new Error('sin db'); await db.doc(path).delete(); } catch (e) { bien = false; }
    for (const p of document.querySelectorAll('#' + msgId)) p.hidden = bien;
  };
  dash.draw('fl-saldos-lista', (el) => {
    const s = ok('saldos');
    if (!s) { el.replaceChildren(mk('p', 'ft-note', st('saldos') === 'error' ? 'No se pudieron leer los saldos.' : '—')); return; }
    if (!s.length) { el.replaceChildren(mk('p', 'ft-note', 'Todavía no hay saldos cargados. El flujo usa los del último estado de cuenta.')); return; }
    const t = mk('table', 'ft-table'); const th = mk('thead'); const h = mk('tr');
    for (const x of ['Cuenta', 'Saldo', 'Moneda', 'Al día', '']) h.append(mk('th', x === 'Saldo' ? 'ft-num' : '', x));
    th.append(h); const tb = mk('tbody');
    for (const r of [...s].sort((a, b) => String(a.cuenta).localeCompare(String(b.cuenta)))) {
      const tr = mk('tr'); const del = mk('button', 'ft-btn', 'Quitar'); del.type = 'button'; del.onclick = () => borrar('data/flujo/saldos/' + r.id, 'fl-msg-saldo');
      const bt = mk('td'); bt.append(del);
      tr.append(mk('td', 'ft-nw', FTF.CUENTAS[r.cuenta] || r.cuenta), mk('td', 'ft-num', fm.usd2(+r.saldo)), mk('td', '', r.moneda), mk('td', 'ft-nw', fecha(r.fecha)), bt);
      tb.append(tr);
    }
    t.append(th, tb); const w = mk('div', 'ft-table-wrap'); w.append(t); el.replaceChildren(w);
  });
  dash.draw('fl-comp-lista', (el) => {
    const s = ok('compromisos');
    if (!s) { el.replaceChildren(mk('p', 'ft-note', st('compromisos') === 'error' ? 'No se pudieron leer.' : '—')); return; }
    const hoy = new Date().toISOString().slice(0, 10);
    if (!s.length) { el.replaceChildren(mk('p', 'ft-note', 'No hay pagos ni cobros cargados.')); return; }
    const t = mk('table', 'ft-table'); const th = mk('thead'); const h = mk('tr');
    for (const x of ['Fecha', 'Concepto', 'Tipo', 'Monto', '']) h.append(mk('th', x === 'Monto' ? 'ft-num' : '', x));
    th.append(h); const tb = mk('tbody');
    for (const r of [...s].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))) {
      const tr = mk('tr', r.fecha < hoy ? 'ft-pasado' : ''); const del = mk('button', 'ft-btn', 'Quitar'); del.type = 'button'; del.onclick = () => borrar('data/flujo/compromisos/' + r.id, 'fl-msg-comp');
      const bt = mk('td'); bt.append(del);
      const tp = mk('td'); tp.append(mk('span', 'ft-pill ' + (r.tipo === 'Entrada' ? 'ft-ok' : 'ft-warn'), r.tipo));
      tr.append(mk('td', 'ft-nw', fecha(r.fecha)), mk('td', 'ft-wrap', r.concepto), tp, mk('td', 'ft-num', (r.moneda === 'Bs' ? 'Bs ' : '$') + fm.usd2(+r.monto)), bt);
      tb.append(tr);
    }
    t.append(th, tb); const w = mk('div', 'ft-table-wrap'); w.append(t); el.replaceChildren(w);
  });
})();

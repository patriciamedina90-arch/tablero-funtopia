// Flujo de caja proyectado y alertas. Todo se calcula en el navegador con los datos del tablero.
window.FTF = (() => {
  const DAY = 864e5;
  const iso = (s) => (s ? Date.parse(String(s).slice(0, 10) + 'T00:00:00Z') : NaN);
  const ymd = (t) => new Date(t).toISOString().slice(0, 10);
  const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
  const hoyUTC = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const valida = (r) => r.estado !== 'Anulada' && r.tipo_doc !== 'Nota de entrega';
  const mediana = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const filas = (x) => (Array.isArray(x) ? x : []);
  const grupo = (m) => {
    const c = m.categoria || '';
    if (c === 'Entre cuentas propias' || c === 'Inversiones') return null;
    if (m.categoria_egreso === 'Compra de divisas' || c.startsWith('Compra de divisas') || c.startsWith('Transferencias a terceros')) return 'divisas';
    if (c === 'Impuestos SENIAT') return 'impuestos';
    if (c === 'Comisiones bancarias') return 'comisiones';
    return 'gastos';
  };
  // Lo que de verdad entra al banco: el agente de retención se queda con el 75 % del IVA.
  const cobroDe = (r) => { const t = num(r.total_usd), b = num(r.base_usd); return r.agente_retencion === 'si' && b > 0 && t > b ? t - (t - b) * 0.75 : t; };
  const tasaRef = (facturas, bancos) => {
    let t = null, f = '';
    for (const r of facturas) if (r.fecha_pago && num(r.tasa_pago) > 0 && r.fecha_pago >= f) { f = r.fecha_pago; t = num(r.tasa_pago); }
    if (!t) for (const m of bancos) if (num(m.tasa_aprox) > 0 && m.fecha >= f) { f = m.fecha; t = num(m.tasa_aprox); }
    return { tasa: t || 1, fecha: f };
  };
  const CUENTAS = { banesco: 'Banesco (Bs)', activo: 'Banco Activo (Bs)', banplus: 'Banplus (Bs)', chase: 'Chase (USD)', efectivo: 'Efectivo en dólares', otra: 'Otra cuenta' };

  let _k = null, _v = null;
  const proyectar = (facturas, bancos, saldos, compromisos, p) => {
    facturas = filas(facturas); bancos = filas(bancos); saldos = filas(saldos); compromisos = filas(compromisos); p = p || {};
    const semanas = [4, 8, 13].includes(+p.fl_sem) ? +p.fl_sem : 8;
    const esc = ['conservador', 'optimista'].includes(p.fl_esc) ? p.fl_esc : 'base';
    const conDivisas = p.fl_div === 'si';
    const ventasManual = p.fl_ventas !== undefined && p.fl_ventas !== null && p.fl_ventas !== '' && Number.isFinite(+p.fl_ventas) ? +p.fl_ventas : null;
    const hoy = hoyUTC();
    const key = [facturas.length, facturas.at(-1)?.id, bancos.length, JSON.stringify(saldos), JSON.stringify(compromisos), semanas, esc, conDivisas, ventasManual, hoy].join('|');
    if (key === _k) return _v;
    const lunes = hoy - ((new Date(hoy).getUTCDay() + 6) % 7) * DAY;
    const semDe = (t) => Math.floor((t - lunes) / (7 * DAY));
    const { tasa, fecha: fechaTasa } = tasaRef(facturas, bancos);

    // 1. Saldo inicial
    let saldoIni = 0, origen, fechaSaldo = '';
    const sv = saldos.filter((s) => s && s.cuenta && Number.isFinite(parseFloat(s.saldo)));
    if (sv.length) {
      for (const s of sv) { saldoIni += s.moneda === 'USD' ? num(s.saldo) : num(s.saldo) / tasa; if (!fechaSaldo || (s.fecha && s.fecha < fechaSaldo)) fechaSaldo = s.fecha || ''; }
      origen = 'Saldos cargados en el tablero (' + sv.length + ' cuentas)';
    } else {
      const ult = new Map();
      for (const m of bancos) { const k = m.banco + '|' + m.cuenta; if (!ult.has(k) || +m.id > +ult.get(k).id) ult.set(k, m); }
      for (const m of ult.values()) { saldoIni += num(m.saldo_bs) / tasa; if (m.fecha > fechaSaldo) fechaSaldo = m.fecha; }
      origen = 'Último estado de cuenta de cada banco (sin Chase ni efectivo)';
    }

    // 2. Cuánto tarda cada cliente en pagar (desde la entrega), último año
    const desde = ymd(hoy - 365 * DAY);
    const porCli = new Map(); const todos = []; const emis = [];
    for (const r of facturas) {
      if (!r.fecha_pago || r.fecha_pago < desde) continue;
      if (r.recepcion) { const d = Math.min(120, Math.max(0, (iso(r.fecha_pago) - iso(r.recepcion)) / DAY)); todos.push(d); if (!porCli.has(r.cliente)) porCli.set(r.cliente, []); porCli.get(r.cliente).push(d); }
      if (r.fecha) emis.push(Math.min(120, Math.max(0, (iso(r.fecha_pago) - iso(r.fecha)) / DAY)));
    }
    const dGlobal = mediana(todos) ?? 15, dEmision = mediana(emis) ?? 18;
    const diasCli = (c) => { const a = porCli.get(c); return a && a.length >= 2 ? d3.mean(a) : dGlobal; };

    // 3. Cobranza de lo que ya está facturado
    const cobros = []; const cobranza = new Array(semanas).fill(0); let dudoso = 0, despues = 0;
    for (const r of facturas) {
      if (r.estado !== 'Por cobrar' || !valida(r)) continue;
      const monto = cobroDe(r); if (!monto) continue;
      let dc = diasCli(r.cliente); if (esc === 'optimista') dc *= 0.8;
      let esperado = r.recepcion ? iso(r.recepcion) + dc * DAY : r.fecha ? iso(r.fecha) + dEmision * DAY : hoy;
      let situacion = 'Al día';
      if (esperado < hoy) {
        const atraso = Math.round((hoy - esperado) / DAY);
        // Las atrasadas no entran todas ya: mientras más atraso, más tarda en cobrarse.
        const espera = esc === 'optimista' ? 0 : esc === 'conservador' ? (atraso > 15 ? 2 : 1) : atraso > 30 ? 2 : atraso > 15 ? 1 : 0;
        if (atraso > (esc === 'conservador' ? 30 : esc === 'optimista' ? 180 : 90)) situacion = 'Dudosa: no se cuenta (' + atraso + ' días de atraso)';
        else { esperado = lunes + espera * 7 * DAY + Math.max(0, hoy - lunes) * (espera ? 0 : 1); situacion = 'Atrasada ' + atraso + ' días: se espera ' + (espera ? 'en ' + (espera + 1) + ' semanas' : 'esta semana'); }
      }
      const w = semDe(esperado);
      let semana = '';
      if (situacion.startsWith('Dudosa')) dudoso += monto;
      else if (w >= semanas) { semana = 'Después'; despues += monto; }
      else { semana = 'Sem ' + (Math.max(0, w) + 1); cobranza[Math.max(0, w)] += monto; }
      cobros.push({ factura: r.numero || r.factura, cliente: r.cliente, monto_usd: Math.round(monto * 100) / 100, entrega: r.recepcion || '', esperado: ymd(esperado), semana, situacion, dias_cliente: Math.round(dc) });
    }

    // 4. Ventas nuevas: mediana de los últimos 6 meses cerrados
    const mesAct = ymd(hoy).slice(0, 7);
    const porMes = new Map(); let tot6 = 0, cob6 = 0;
    for (const r of facturas) { if (!valida(r) || !r.mes || r.mes >= mesAct) continue; porMes.set(r.mes, (porMes.get(r.mes) || 0) + num(r.total_usd)); }
    const ult6 = [...porMes.keys()].sort().slice(-6);
    for (const r of facturas) if (valida(r) && ult6.includes(r.mes)) { tot6 += num(r.total_usd); cob6 += cobroDe(r); }
    const ventasMed = mediana(ult6.map((m) => porMes.get(m))) || 0;
    const factorV = esc === 'conservador' ? 0.7 : esc === 'optimista' ? 1.15 : 1;
    const ventasMes = ventasManual ?? ventasMed * factorV;
    const partCobro = tot6 ? cob6 / tot6 : 1;
    const lag = Math.ceil(dEmision / 7);
    const ventasSem = (ventasMes * 12) / 52 * partCobro;

    // 5. Salidas: promedio mensual de los últimos 3 meses de banco
    const meses = [...new Set(bancos.map((m) => (m.fecha || '').slice(0, 7)).filter(Boolean))].sort().slice(-3);
    const g = { gastos: 0, impuestos: 0, comisiones: 0, divisas: 0 };
    for (const m of bancos) {
      if (m.tipo !== 'Débito' || !meses.includes((m.fecha || '').slice(0, 7))) continue;
      const k = grupo(m); if (!k) continue;
      g[k] += num(m.monto_usd_aprox) || (num(m.tasa_aprox) ? num(m.monto_bs) / num(m.tasa_aprox) : 0);
    }
    const fGasto = esc === 'conservador' ? 1.1 : 1;
    const sem = (k) => ((g[k] / Math.max(1, meses.length)) * 12) / 52 * (k === 'divisas' ? 1 : fGasto);

    // 6. Compromisos conocidos que cargó la dueña
    const otrosIng = new Array(semanas).fill(0), otrasSal = new Array(semanas).fill(0);
    for (const c of compromisos) {
      const t = iso(c.fecha); if (!Number.isFinite(t) || t < lunes) continue;
      const w = semDe(t); if (w >= semanas) continue;
      const usd = c.moneda === 'Bs' ? num(c.monto) / tasa : num(c.monto);
      if (c.tipo === 'Entrada') otrosIng[w] += usd; else otrasSal[w] += usd;
    }

    const r2 = (v) => Math.round(v * 100) / 100;
    const rows = []; let saldo = saldoIni;
    for (let w = 0; w < semanas; w++) {
      const d0 = lunes + w * 7 * DAY;
      const ventas = w >= lag ? ventasSem : 0;
      const entradas = cobranza[w] + ventas + otrosIng[w];
      const gastos = sem('gastos'), impuestos = sem('impuestos'), comisiones = sem('comisiones'), divisas = conDivisas ? sem('divisas') : 0;
      const salidas = gastos + impuestos + comisiones + otrasSal[w] + divisas;
      const ini = saldo; saldo = saldo + entradas - salidas;
      rows.push({ semana: 'Sem ' + (w + 1), desde: ymd(d0), hasta: ymd(d0 + 6 * DAY), saldo_inicial: r2(ini), cobranza: r2(cobranza[w]), ventas_nuevas: r2(ventas), otros_ingresos: r2(otrosIng[w]),
        entradas: r2(entradas), gastos: r2(gastos), impuestos: r2(impuestos), comisiones: r2(comisiones), otras_salidas: r2(otrasSal[w]), divisas: r2(divisas), salidas: r2(salidas), neto: r2(entradas - salidas), saldo_final: r2(saldo) });
    }
    const f = (v) => '$' + d3.format(',.0f')(v).replace(/,/g, '.');
    const fd = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : 'sin fecha');
    const nombreMes = (m) => ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
    const supuestos = [
      { supuesto: 'Saldo de partida', valor: f(saldoIni), nota: origen + ', al ' + fd(fechaSaldo) + '. Los bolívares se pasan a dólares a la tasa de referencia.' },
      { supuesto: 'Tasa de referencia', valor: d3.format(',.2f')(tasa).replace(/,/g, '_').replace('.', ',').replace(/_/g, '.') + ' Bs/USD', nota: 'La del último pago anotado en el Excel (' + fd(fechaTasa) + ').' },
      { supuesto: 'Escenario', valor: esc === 'base' ? 'Base' : esc === 'conservador' ? 'Conservador' : 'Optimista', nota: esc === 'conservador' ? 'Ventas al 70 %, gastos +10 % y no se cuentan las facturas con más de 30 días de atraso.' : esc === 'optimista' ? 'Ventas al 115 % y clientes que pagan un 20 % más rápido.' : 'Ventas y gastos como en los últimos meses.' },
      { supuesto: 'Cobro de facturas pendientes', valor: f(d3.sum(cobranza)), nota: 'Cada factura por cobrar entra cuando ese cliente suele pagar (' + d3.format('.0f')(dGlobal) + ' días desde la entrega si no hay historia). Las atrasadas se esperan esta semana si llevan hasta 15 días de atraso, la próxima si llevan hasta 30 y en la tercera semana si llevan más' + (esc === 'conservador' ? '. Las de más de 30 días de atraso no se cuentan' : esc === 'optimista' ? ' (en este escenario, todas esta semana). Las de más de 180 días no se cuentan' : '. Las de más de 90 días de atraso no se cuentan: lo más probable es que ya se cobraron sin anotarlo o que no se cobren') + '. Ya descuenta la retención de IVA.' + (dudoso ? ' Dudosas sin contar: ' + f(dudoso) + '.' : '') + (despues ? ' Después del horizonte: ' + f(despues) + '.' : '') },
      { supuesto: 'Ventas nuevas por mes', valor: f(ventasMes), nota: (ventasManual !== null ? 'Monto escrito a mano.' : 'Mediana de ' + ult6.map(nombreMes).join(', ') + (factorV !== 1 ? ', ajustada al escenario' : '') + '.') + ' Se cobran desde la semana ' + (lag + 1) + ' (los clientes pagan unos ' + d3.format('.0f')(dEmision) + ' días después de facturar).' },
      { supuesto: 'Gastos, proveedores y nómina', valor: f(sem('gastos') * 52 / 12) + ' al mes', nota: 'Promedio de las salidas de ' + meses.map(nombreMes).join(', ') + ': pagos a empresas, a personas, proveedores, tarjetas y nómina.' },
      { supuesto: 'Impuestos SENIAT', valor: f(sem('impuestos') * 52 / 12) + ' al mes', nota: 'Promedio de los mismos meses. Las fechas exactas están en Alertas.' },
      { supuesto: 'Comisiones bancarias', valor: f(sem('comisiones') * 52 / 12) + ' al mes', nota: 'Promedio de los mismos meses.' },
      { supuesto: 'Compra de divisas y transferencias sin RIF', valor: f((g.divisas / Math.max(1, meses.length))) + ' al mes', nota: conDivisas ? 'Incluidas como salida.' : 'No se restan: el saldo final es lo que queda disponible para comprar divisas o pagar proveedores.' },
    ];
    _k = key;
    _v = { semanas: rows, supuestos, cobros, resumen: { saldoIni, origen, fechaSaldo, tasa, conDivisas, dudoso, despues, ventasMes, lunes } };
    return _v;
  };
  return { proyectar, CUENTAS, iso, ymd, num, hoyUTC, DAY, valida, mediana, cobroDe };
})();

window.FTA = (() => {
  const { iso, ymd, num, hoyUTC, DAY, valida, mediana } = window.FTF;
  const f$ = (v) => '$' + d3.format(',.0f')(v).replace(/,/g, '.');
  const fd = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '');
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const nm = (m) => MES[+m.slice(5, 7) - 1] + (m.slice(0, 4) !== String(new Date().getFullYear()) ? ' ' + m.slice(0, 4) : '');
  const mesMas = (m) => { let y = +m.slice(0, 4), k = +m.slice(5, 7) + 1; if (k > 12) { k = 1; y++; } return y + '-' + String(k).padStart(2, '0'); };
  const ORDEN = { Urgente: 1, Importante: 2, 'Para revisar': 3 };
  const top = (rows, by, n = 3) => d3.rollups(rows, (v) => d3.sum(v, (r) => num(r.total_usd)), (r) => r[by]).sort((a, b) => b[1] - a[1]).slice(0, n).map(([c, v]) => c + ' (' + f$(v) + ')').join(', ');
  const generar = (facturas, bancos, egresos, huecos, vencimientos, saldos, flujo) => {
    const F = Array.isArray(facturas) ? facturas : [], B = Array.isArray(bancos) ? bancos : [], E = Array.isArray(egresos) ? egresos : [], H = Array.isArray(huecos) ? huecos : [], V = Array.isArray(vencimientos) ? vencimientos : [], S = Array.isArray(saldos) ? saldos : [], FL = Array.isArray(flujo) ? flujo : [];
    const out = []; const add = (o) => out.push({ cantidad: '', monto_usd: '', q: '', ...o, orden: ORDEN[o.nivel] });
    const hoy = hoyUTC();
    const dias = (s) => Math.floor((hoy - iso(s)) / DAY);

    // ---- Impuestos: próximos vencimientos (RIF terminal 6)
    const prox = V.filter((v) => v.fecha && iso(v.fecha) >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
    for (const [fecha, vs] of d3.groups(prox.filter((v) => iso(v.fecha) - hoy <= 10 * DAY), (v) => v.fecha)) {
      const d = Math.round((iso(fecha) - hoy) / DAY);
      add({ id: 'seniat-' + fecha, nivel: d <= 4 ? 'Urgente' : 'Importante', area: 'Impuestos', cantidad: vs.length, titulo: (d === 0 ? 'Vence hoy' : d === 1 ? 'Vence mañana' : 'Vence en ' + d + ' días') + ' (' + fd(fecha) + '): ' + (vs.length === 1 ? vs[0].obligacion : vs.length + ' declaraciones de impuestos'),
        detalle: vs.map((v) => v.obligacion + ' (' + v.periodo + ')').join('; ') + '. Calendario de contribuyentes especiales, RIF terminado en 6.', accion: 'Preparar las declaraciones y los pagos con Ana. El tablero no declara ni paga nada.', ir: 'alertas' });
    }
    if (V.length && !prox.length) add({ id: 'seniat-calendario', nivel: 'Importante', area: 'Impuestos', titulo: 'No hay fechas de impuestos cargadas para lo que viene', detalle: 'El calendario cargado ya pasó.', accion: 'Pedir que se cargue el calendario de contribuyentes especiales del año nuevo.', ir: 'alertas' });

    // ---- Cobranza
    const pc = F.filter((r) => r.estado === 'Por cobrar' && valida(r));
    const dv = (r) => (r.recepcion ? Math.floor((hoy - iso(r.recepcion)) / DAY) - 15 : null);
    const v90 = pc.filter((r) => (dv(r) ?? -1) > 90), v30 = pc.filter((r) => { const x = dv(r); return x !== null && x > 30 && x <= 90; }), v1 = pc.filter((r) => { const x = dv(r); return x !== null && x > 0 && x <= 30; });
    const sum = (a) => d3.sum(a, (r) => num(r.total_usd));
    if (v90.length) add({ id: 'cxc-90', nivel: 'Importante', area: 'Cobranza', titulo: v90.length + (v90.length === 1 ? ' factura sigue' : ' facturas siguen') + ' por cobrar con más de 3 meses de atraso', cantidad: v90.length, monto_usd: sum(v90), detalle: 'La más vieja es del ' + fd(d3.min(v90, (r) => r.fecha)) + '. ' + top(v90, 'cliente') + '. Lo más probable es que se cobraron y no se anotó el pago, o que ya no se van a cobrar.', accion: 'Revisar cada una con el cliente y anotar el pago en el Excel, o pasarla a incobrable con Ana.', ir: 'cxc' });
    if (v30.length) add({ id: 'cxc-30', nivel: 'Urgente', area: 'Cobranza', titulo: v30.length + (v30.length === 1 ? ' factura vencida' : ' facturas vencidas') + ' hace más de 30 días', cantidad: v30.length, monto_usd: sum(v30), detalle: 'Quién debe más: ' + top(v30, 'cliente') + '.', accion: 'Llamar a estos clientes y acordar fecha de pago. Si ya pagaron, anotar el pago en el Excel.', ir: 'cxc' });
    if (v1.length) add({ id: 'cxc-1-30', nivel: 'Importante', area: 'Cobranza', titulo: v1.length + (v1.length === 1 ? ' factura vencida' : ' facturas vencidas') + ' en el último mes', cantidad: v1.length, monto_usd: sum(v1), detalle: 'Pasaron los 15 días desde la entrega. ' + top(v1, 'cliente') + '.', accion: 'Enviar recordatorio de pago.', ir: 'cxc' });
    const v7 = pc.filter((r) => { const x = dv(r); return x !== null && x <= 0 && x > -7; });
    if (v7.length) add({ id: 'cxc-semana', nivel: 'Para revisar', area: 'Cobranza', titulo: v7.length + (v7.length === 1 ? ' factura vence' : ' facturas vencen') + ' esta semana', cantidad: v7.length, monto_usd: sum(v7), detalle: top(v7, 'cliente') + '.', accion: 'Avisar a los clientes antes de que venzan.', ir: 'cxc' });
    const sinRec = pc.filter((r) => !r.recepcion);
    if (sinRec.length) add({ id: 'cxc-sin-entrega', nivel: 'Importante', area: 'Cobranza', titulo: sinRec.length + ' facturas por cobrar sin fecha de entrega', cantidad: sinRec.length, monto_usd: sum(sinRec), detalle: 'Sin esa fecha no se sabe cuándo vencen. ' + top(sinRec, 'cliente') + '.', accion: 'Anotar en el Excel la fecha en que el cliente recibió la mercancía.', ir: 'cxc' });
    const totPc = sum(pc);
    if (totPc > 0) {
      const [c1, v] = d3.rollups(pc, (a) => sum(a), (r) => r.cliente).sort((a, b) => b[1] - a[1])[0];
      if (v / totPc > 0.3 && new Set(pc.map((r) => r.cliente)).size > 2) add({ id: 'cxc-concentracion', nivel: 'Para revisar', area: 'Cobranza', titulo: c1 + ' tiene el ' + Math.round((v / totPc) * 100) + ' % de lo que te deben', monto_usd: v, detalle: 'Mucho riesgo en un solo cliente: si se atrasa, se nota en la caja.', accion: 'Vigilar sus pagos y su límite de crédito.', ir: 'cxc', q: c1 });
    }
    const dif = F.filter((r) => r.estado === 'Pagada' && r.fecha_pago && dias(r.fecha_pago) <= 60 && Math.abs(num(r.faltante_bs)) > Math.max(100, num(r.total_a_pagar_bs) * 0.01) && num(r.total_a_pagar_bs));
    if (dif.length) add({ id: 'pagos-diferencia', nivel: 'Importante', area: 'Cobranza', titulo: dif.length + ' pagos de los últimos 60 días no cuadran con lo facturado', cantidad: dif.length, monto_usd: d3.sum(dif, (r) => (num(r.tasa_pago) ? Math.abs(num(r.faltante_bs)) / num(r.tasa_pago) : 0)), detalle: 'Casi siempre es una retención de IVA sin anotar o un pago incompleto.', accion: 'Revisar en Conciliación, «Pagos que no cuadran», y reclamar el comprobante de retención o la diferencia.', ir: 'conciliacion' });

    // ---- Facturación
    const mesAct = ymd(hoy).slice(0, 7);
    const porMes = d3.rollup(F.filter((r) => valida(r) && r.mes), (a) => sum(a), (r) => r.mes);
    const cerrados = [...porMes.keys()].filter((m) => m < mesAct).sort();
    const ant = cerrados.at(-1), base = cerrados.slice(-7, -1);
    const med = mediana(base.map((m) => porMes.get(m))) || 0;
    if (ant && med && porMes.get(ant) < med * 0.6) add({ id: 'ventas-mes', nivel: 'Urgente', area: 'Facturación', titulo: 'En ' + nm(ant) + ' se facturó ' + f$(porMes.get(ant)) + ', un ' + Math.round((1 - porMes.get(ant) / med) * 100) + ' % menos de lo normal', monto_usd: porMes.get(ant), detalle: 'Lo normal en los 6 meses anteriores es ' + f$(med) + ' al mes. Puede ser una baja real de ventas o facturas que faltan por anotar en el Excel.', accion: 'Confirmar que todas las facturas del mes estén en el Excel.', ir: 'facturas' });
    const dia = new Date(hoy).getUTCDate(), dMes = new Date(Date.UTC(new Date(hoy).getUTCFullYear(), new Date(hoy).getUTCMonth() + 1, 0)).getUTCDate();
    const act = porMes.get(mesAct) || 0;
    if (dia >= 7 && med && act < (med * dia) / dMes * 0.5) add({ id: 'ventas-ritmo', nivel: 'Importante', area: 'Facturación', titulo: 'Este mes vas en ' + f$(act) + ' facturado', monto_usd: act, detalle: 'A esta altura del mes lo normal sería unos ' + f$((med * dia) / dMes) + '.', accion: 'Revisar pedidos pendientes por facturar.', ir: 'facturas' });
    const ultF = d3.max(F.filter((r) => valida(r) && r.fecha && r.fecha <= ymd(hoy)), (r) => r.fecha);
    if (ultF && dias(ultF) > 5) add({ id: 'sin-facturar', nivel: 'Importante', area: 'Facturación', titulo: 'No se ha anotado ninguna factura desde el ' + fd(ultF), detalle: dias(ultF) + ' días sin facturas nuevas en el Excel.', accion: 'Confirmar si hubo ventas y anotarlas.', ir: 'facturas' });
    const nH = d3.sum(H, (h) => num(h.cantidad));
    if (nH) add({ id: 'huecos', nivel: 'Importante', area: 'Facturación', titulo: nH + ' números de factura no aparecen en el Excel', cantidad: nH, detalle: 'Huecos en la numeración. Ante el SENIAT cada número debe estar emitido o anulado.', accion: 'Confirmar en PS Kloud si están anuladas o faltan por anotar.', ir: 'cuadre' });
    const rep = F.filter((r) => r.repetido);
    if (rep.length) add({ id: 'repetidos', nivel: 'Para revisar', area: 'Facturación', titulo: rep.length + ' filas del Excel con número repetido', cantidad: rep.length, detalle: 'El mismo número aparece dos veces.', accion: 'Corregir en el Excel.', ir: 'cuadre' });
    const sm = F.filter((r) => r.estado === 'Sin monto' && r.fecha && dias(r.fecha) <= 60);
    if (sm.length) add({ id: 'sin-monto', nivel: 'Para revisar', area: 'Facturación', titulo: sm.length + ' documentos recientes sin monto en el Excel', cantidad: sm.length, detalle: sm.slice(0, 5).map((r) => r.numero).join(', ') + '.', accion: 'Completar el monto o marcarlos como anulados.', ir: 'facturas' });
    // clientes que dejaron de comprar
    const desde6 = ymd(hoy - 180 * DAY), corte = ymd(hoy - 45 * DAY);
    const cli = d3.rollups(F.filter((r) => valida(r) && r.fecha >= desde6 && r.cliente), (a) => ({ n: a.length, usd: sum(a), ult: d3.max(a, (r) => r.fecha) }), (r) => r.cliente);
    const idos = cli.filter(([, o]) => o.n >= 4 && o.ult < corte).sort((a, b) => b[1].usd - a[1].usd);
    if (idos.length) add({ id: 'clientes-inactivos', nivel: 'Para revisar', area: 'Clientes', titulo: idos.length + ' clientes frecuentes no compran hace más de 45 días', cantidad: idos.length, monto_usd: d3.sum(idos, ([, o]) => o.usd), detalle: idos.slice(0, 4).map(([c, o]) => c + ' (última ' + fd(o.ult) + ')').join(', ') + '.', accion: 'Que ventas los contacte.', ir: 'clientes' });

    // ---- Bancos y soportes
    const ultB = d3.max(B, (m) => m.fecha);
    const mesAnt = ymd(Date.UTC(new Date(hoy).getUTCFullYear(), new Date(hoy).getUTCMonth(), 0)).slice(0, 7);
    if (ultB && ultB.slice(0, 7) < mesAnt) {
      const sig = mesMas(ultB.slice(0, 7));
      add({ id: 'bancos-viejos', nivel: new Date(hoy).getUTCDate() >= 10 ? 'Urgente' : 'Importante', area: 'Bancos', titulo: 'Los bancos solo llegan hasta el ' + fd(ultB), detalle: 'Sin los estados de cuenta desde ' + nm(sig) + ' no se pueden conciliar los cobros ni los egresos del chat, y el flujo de caja arranca con saldos viejos.', accion: 'Subir a la carpeta Bancos de Drive los PDF de Banesco, Banco Activo y Banplus desde ' + nm(sig) + '.', ir: 'bancos' });
    }
    const falt = [];
    for (const [bn, a] of d3.group(B, (m) => m.banco)) {
      const ms = new Set(a.map((m) => m.fecha.slice(0, 7))); const s = [...ms].sort();
      for (let m = s[0]; m <= s.at(-1); m = mesMas(m)) if (!ms.has(m)) falt.push(bn + ' ' + nm(m));
    }
    if (falt.length) add({ id: 'bancos-faltan', nivel: 'Importante', area: 'Bancos', titulo: falt.length === 1 ? 'Falta un mes de estado de cuenta' : 'Faltan ' + falt.length + ' meses de estados de cuenta', cantidad: falt.length, detalle: falt.join(', ') + '. Tampoco hay estados de Chase.', accion: 'Descargarlos del banco y subirlos a la carpeta Bancos.', ir: 'bancos' });
    const sinSopG = B.filter((m) => m.tipo === 'Débito' && m.soporte === 'Sin soporte' && dias(m.fecha) > 30);
    if (sinSopG.length) add({ id: 'gastos-sin-soporte', nivel: 'Importante', area: 'Soportes', titulo: sinSopG.length + ' salidas de banco sin factura ni recibo, con más de 30 días', cantidad: sinSopG.length, monto_usd: d3.sum(sinSopG, (m) => num(m.monto_usd_aprox)), detalle: 'Un gasto sin factura no se puede deducir del ISLR ni da crédito de IVA.', accion: 'Buscar los soportes, empezando por los de mayor monto (pestaña Sin soporte).', ir: 'soporte' });
    const sinSopI = B.filter((m) => m.tipo === 'Crédito' && m.soporte === 'Sin soporte');
    if (sinSopI.length) add({ id: 'ingresos-sin-soporte', nivel: 'Importante', area: 'Soportes', titulo: sinSopI.length + ' entradas al banco sin factura que las explique', cantidad: sinSopI.length, monto_usd: d3.sum(sinSopI, (m) => num(m.monto_usd_aprox)), detalle: 'Ante una fiscalización, una entrada sin factura puede verse como una venta no declarada.', accion: 'Identificar cada una: cobro de factura, préstamo, aporte de socios o venta de divisas.', ir: 'conciliacion' });
    const seniat = B.filter((m) => m.conciliacion === 'Falta planilla SENIAT');
    if (seniat.length) add({ id: 'planillas-seniat', nivel: 'Importante', area: 'Impuestos', titulo: seniat.length + ' pagos al SENIAT sin su planilla', cantidad: seniat.length, monto_usd: d3.sum(seniat, (m) => num(m.monto_usd_aprox)), detalle: 'El banco muestra el pago pero falta la planilla que lo soporta.', accion: 'Descargar las planillas del portal del SENIAT y guardarlas.', ir: 'soporte', q: 'SENIAT' });
    const tr = B.filter((m) => m.conciliacion === 'Traspaso sin contrapartida');
    if (tr.length) add({ id: 'traspasos', nivel: 'Para revisar', area: 'Bancos', titulo: tr.length + ' traspasos entre cuentas propias sin la otra mitad', cantidad: tr.length, detalle: 'Casi siempre falta el estado de cuenta del otro banco ese mes.', accion: 'Se resuelve al subir los meses que faltan.', ir: 'conciliacion' });

    // ---- Chat de egresos
    const ultE = d3.max(E, (e) => e.fecha);
    if (ultE && dias(ultE) > 7) add({ id: 'chat-viejo', nivel: 'Importante', area: 'Egresos WhatsApp', titulo: 'El chat de egresos llega solo hasta el ' + fd(ultE), detalle: dias(ultE) + ' días sin egresos nuevos en el tablero.', accion: 'Exportar el chat «Transferencias Funtopia» con archivos y subirlo a la carpeta WhatsApp de Drive.', ir: 'whatsapp' });
    const noB = E.filter((e) => e.tipo === 'Egreso' && /^No aparece|^Pago en divisas/.test(e.conciliacion || ''));
    if (noB.length) add({ id: 'chat-no-banco', nivel: 'Importante', area: 'Egresos WhatsApp', titulo: noB.length + ' egresos del chat no aparecen en el banco', cantidad: noB.length, detalle: 'Reportados en WhatsApp pero sin la salida en el estado de cuenta.', accion: 'Confirmar desde qué cuenta salieron.', ir: 'conciliacion' });
    const rev = E.filter((e) => e.revisar && e.estado_revision !== 'Descartado');
    if (rev.length) add({ id: 'chat-revisar', nivel: 'Para revisar', area: 'Egresos WhatsApp', titulo: rev.length + ' egresos del chat necesitan revisión', cantidad: rev.length, detalle: rev.slice(0, 3).map((e) => fd(e.fecha) + ' ' + (e.texto || '').slice(0, 30)).join(' · '), accion: 'Ver la columna Revisar en Egresos WhatsApp.', ir: 'whatsapp' });

    // ---- Flujo de caja
    const neg = FL.find((w) => num(w.saldo_final) < 0);
    if (neg) add({ id: 'flujo-negativo', nivel: 'Urgente', area: 'Flujo de caja', titulo: 'La caja quedaría en negativo la semana del ' + fd(neg.desde), monto_usd: num(neg.saldo_final), detalle: 'Según la proyección elegida en Flujo de caja.', accion: 'Adelantar cobros, mover pagos o frenar compras de divisas.', ir: 'flujo' });
    if (!S.length) add({ id: 'flujo-saldos', nivel: 'Importante', area: 'Flujo de caja', titulo: 'El flujo de caja arranca con saldos del último estado de cuenta', detalle: 'No se han cargado los saldos de hoy, ni Chase ni el efectivo.', accion: 'Escribirlos en Flujo de caja, «Saldos de hoy».', ir: 'flujo' });

    return out.sort((a, b) => a.orden - b.orden || (+b.monto_usd || 0) - (+a.monto_usd || 0));
  };
  return { generar };
})();

dash.calc('flujo', { inputs: ['facturas', 'bancos', 'saldos', 'compromisos'], title: 'Flujo de caja proyectado por semana',
  description: 'Saldo de partida, cobros esperados de las facturas por cobrar, ventas nuevas estimadas y salidas promedio de los últimos 3 meses de banco, en dólares a la tasa de referencia.',
  fn: (facturas, bancos, saldos, compromisos) => FTF.proyectar(facturas, bancos, saldos, compromisos, dash.params()).semanas });
dash.calc('flujo_supuestos', { inputs: ['facturas', 'bancos', 'saldos', 'compromisos'], title: 'Supuestos del flujo de caja', description: 'De dónde sale cada línea del flujo proyectado.',
  fn: (facturas, bancos, saldos, compromisos) => FTF.proyectar(facturas, bancos, saldos, compromisos, dash.params()).supuestos });
dash.calc('flujo_cobros', { inputs: ['facturas', 'bancos', 'saldos', 'compromisos'], title: 'Cobros esperados por factura', description: 'Cada factura por cobrar con la semana en que se espera el pago, según lo que tarda ese cliente.',
  fn: (facturas, bancos, saldos, compromisos) => FTF.proyectar(facturas, bancos, saldos, compromisos, dash.params()).cobros });
dash.calc('alertas', { inputs: ['facturas', 'bancos', 'egresos', 'huecos', 'vencimientos', 'saldos', 'flujo'], title: 'Alertas', description: 'Lo que conviene atender: cobranza, facturación, bancos, soportes, impuestos y caja.',
  fn: (facturas, bancos, egresos, huecos, vencimientos, saldos, flujo) => FTA.generar(facturas, bancos, egresos, huecos, vencimientos, saldos, flujo) });

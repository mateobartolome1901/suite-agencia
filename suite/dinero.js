// Dinero: Finanzas (#finanzas), Cobros / Suscripciones (#cobros) y Ventas de la agencia (#ag-ventas). Todo en USD;
// lo que viene en otra moneda (pesos colombianos) se muestra en su moneda con el equivalente en dólares al lado.
(function () {
  var D = { menu: null, negocio: null, mes: null, datos: null, filtro: null };
  var MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var CONCEPTO = { setup: 'Setup', cuota: 'Pago de producto', fee: 'Fee mensual', comision: 'Comisión', otro: 'Otro' };
  var EST = { pagado: ['Pagado', 'cumple'], pendiente: ['Pendiente', 'cerca'], vencido: ['Vencido', 'falta'] };

  function S() { return window.SUITE; }
  function esc(s) { return S().esc(s == null ? '' : s); }
  function us(x) { return x == null ? '—' : S().us(x); }
  function cfg() { return NEGOCIOS[D.negocio]; }
  function corta(s) { if (!s) return '—'; var p = s.split('-'); return +p[2] + ' ' + MES[+p[1] - 1]; }
  function hoyIso() { return new Date().toISOString().slice(0, 10); }
  function api(ruta, metodo, cuerpo) {
    var op = { method: metodo || 'GET', credentials: 'same-origin', headers: {} };
    if (cuerpo) { op.headers['Content-Type'] = 'application/json'; op.headers['X-CSRF'] = S().sesion().csrf; op.body = JSON.stringify(cuerpo); }
    return fetch('/api/' + D.negocio + ruta, op).then(function (r) {
      if (r.status === 401) { location.href = '/ingresar'; throw new Error('sin sesión'); }
      if (!r.ok) throw new Error(r.status === 400 ? 'Revisá los datos' : r.status === 403 ? 'Solo el administrador' : 'Error ' + r.status);
      return r.json();
    });
  }
  function principal(h) { document.getElementById('principal').innerHTML = h; window.dcPostRender(); }
  function capa(h) {
    var c = document.getElementById('d-capa');
    if (!c) { c = document.createElement('div'); c.id = 'd-capa'; document.body.appendChild(c); }
    c.innerHTML = h ? '<div class="cal-velo" data-d-cerrar></div><aside class="fc-capa ficha-cita" role="dialog" aria-modal="true"><div class="fc-cabeza"><div class="e19" style="flex:1"><h2 class="fc-titulo">' + h[0] + '</h2></div><button type="button" class="fc-volver" data-d-cerrar aria-label="Cerrar">✕</button></div>' + h[1] + '</aside>' : '';
  }
  function navMes(titulo, extra) {
    var c = S().ctx();
    return '<div class="cal-barra"><h2 class="titulo-cal">' + esc(titulo || c.periodoTxt || (c.desde + ' a ' + c.hasta)) + '</h2><div class="cal-paso">' + (extra || '') + '</div></div>';
  }
  function cabecera(titulo, sub) { return '<header><div class="e19"><h1 class="titulo-1">' + esc(titulo) + '</h1><span class="e30">' + sub + '</span></div></header>'; }
  function tabla(cab, filas, vacio) {
    return '<div class="rend-scroll"><table class="rend-tabla"><thead><tr>' + cab.map(function (c) { return '<th' + (c[1] ? ' class="rend-num"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (filas.length ? filas.join('') : '<tr><td colspan="' + cab.length + '" class="e11">' + esc(vacio) + '</td></tr>') + '</tbody></table></div>';
  }
  function barras(obj, total, color) {
    var ks = Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; });
    if (!ks.length) return '<p class="vacio">Nada en el período.</p>';
    var max = obj[ks[0]] || 1;
    return '<div class="e33">' + ks.map(function (k) {
      return '<div class="fin-cat"><span class="fin-cat-n">' + esc(k) + '</span><span class="rend-barra"><span style="width:' + Math.max(3, obj[k] / max * 100) + '%;background:' + color + ';box-shadow:none"></span></span><span class="fin-cat-v">' + us(obj[k]) + ' <small>' + (total ? Math.round(obj[k] / total * 100) : 0) + '%</small></span></div>';
    }).join('') + '</div>';
  }

  // ---- Finanzas ----
  function vistaFinanzas(r) {
    var c = cfg(), t = S().tarjeta, s = r.socios;
    var h = cabecera('Finanzas', 'Ingresos, gastos y lo que falta cobrar · USD' + (r.tasas && r.tasas.COP && c.id === 'plastia' ? ' · 1 USD = ' + Math.round(r.tasas.COP).toLocaleString('es-CO') + ' COP' : ''));
    h += navMes(null, '<button type="button" class="fin-boton" data-d-mov="ingreso">+ Ingreso</button><button type="button" class="fin-boton" data-d-mov="gasto">+ Gasto</button>' + (s ? '<button type="button" class="btn-sec" data-d-mov="transferencia">+ Transferencia</button>' : ''));
    var cards = [
      t({ nombre: 'Cash collected', clave: true, valor: us(r.total_ingresos), sub: 'todo lo cobrado en el período' }),
      t({ nombre: 'Gastos', valor: us(r.total_gastos), pct: r.total_ingresos ? Math.round(r.total_gastos / r.total_ingresos * 100) : null, sub: 'incluye ' + us(r.pauta_propia) + ' de pauta propia' }),
      t({ nombre: 'Flujo de caja neto', oro: r.flujo > 0, valor: us(r.flujo), sub: 'cobrado − gastos' }),
      t({ nombre: 'Por cobrar', clave: true, ambar: r.por_cobrar > 0, valor: us(r.por_cobrar), sub: us(r.vencido) + ' vencido', ir: ['Ver cobros', 'cobros'] })
    ];
    if (c.modelo === 'comision') {
      cards.push(t({ nombre: 'Comisiones generadas', valor: us(r.comisiones.comision), sub: us(r.comisiones.comision_cobrada) + ' ya cobradas', ir: ['Ver cierres', 'cierres'] }));
      cards.push(t({ nombre: 'Closers por pagar', valor: us(r.comisiones.closer), sub: c.cobro.pctCloser + '% de la comisión de lo que cerraron' }));
    } else {
      if (s) cards.push(t({ nombre: 'Entre socios', ambar: !!(s.monto > 1), valor: s.sin_reglas ? 'Sin reglas' : s.monto > 1 ? us(s.monto) : 'Al día',
        sub: s.sin_reglas ? 'cargá cómo se reparte en Finanzas › Socios' : s.monto > 1 ? (s.de || 'La empresa') + ' le transfiere a ' + s.a + ' (todo el historial)' : 'nadie le debe nada a nadie', ir: ['Ver socios', 'socios'] }));
    }
    h += '<div class="grilla" style="--n:3">' + cards.join('') + '</div>';
    h += '<div class="bloques">' + S().bloque('Ingresos por categoría', barras(r.ingresos, r.total_ingresos, 'var(--verde)')) + S().bloque('Gastos por categoría', barras(r.gastos, r.total_gastos, 'var(--rojo)')) + '</div>';
    if (r.por_cliente && r.por_cliente.length) h += S().bloque('Por ' + c.voc.cuenta.toLowerCase(), tabla([[c.voc.cuenta], ['Ingresos', 1], ['Gastos', 1], ['Neto', 1]], r.por_cliente.map(function (x) {
      return '<tr><td><strong>' + esc(x.cliente) + '</strong></td><td class="rend-num">' + us(x.ingresos) + '</td><td class="rend-num">' + us(x.gastos) + '</td><td class="rend-num">' + us(x.ingresos - x.gastos) + '</td></tr>';
    }), ''));
    var movs = r.movimientos.map(function (m) {
      var cli = (r.clientes || []).filter(function (x) { return x.id === m.cuenta_id; })[0];
      return '<tr><td>' + corta(m.fecha) + '</td><td><span class="rend-estado" data-estado="' + (m.tipo === 'ingreso' ? 'cumple' : m.tipo === 'gasto' ? 'falta' : '') + '">' + ({ ingreso: 'Ingreso', gasto: 'Gasto', transferencia: 'Transferencia' })[m.tipo] + '</span></td><td>' + esc(m.categoria || (m.socio ? m.socio + ' → ' + m.socio_destino : '—')) + '</td><td>' + esc(m.concepto) + (cli ? '<br><span class="e12">' + esc(cli.nombre) + '</span>' : '') + '</td><td class="rend-num">' + S().conUsd(m.monto, m.moneda, m.monto_usd) + '</td><td><button type="button" class="e126" data-d-borrar-mov="' + m.id + '">Quitar</button></td></tr>';
    });
    h += '<section class="e22"><div class="e19"><h2 class="titulo-2">Movimientos del período</h2><p class="e44">ingresos y gastos cargados a mano · los cobros pagados y la pauta propia entran solos</p></div><div class="caja">' +
      tabla([['Fecha'], ['Tipo'], ['Categoría'], ['Concepto'], ['Monto', 1], ['']], movs, 'Todavía no cargaste movimientos en el período.') + '</div></section>';
    var cob = r.cobros_pagados.map(function (x) { return '<tr><td>' + corta(x.pagado) + '</td><td><strong>' + esc(x.cuenta) + '</strong></td><td>' + CONCEPTO[x.concepto] + (x.periodo ? ' · ' + x.periodo : '') + '</td><td class="rend-num">' + S().conUsd(x.monto, x.moneda, x.monto_usd) + '</td></tr>'; });
    h += '<section class="e22"><div class="e19"><h2 class="titulo-2">Cobros pagados en el período</h2></div><div class="caja">' + tabla([['Pagado'], [cfg().voc.cuenta], ['Concepto'], ['Monto', 1]], cob, 'Ningún cobro marcado como pagado en el período.') + '</div></section>';
    return h;
  }
  function formMov(tipo) {
    var c = cfg(), cats = (D.datos.categorias || {})[tipo] || [], socios = (D.datos.socios && D.datos.socios.nombres) || c.socios.map(function (s) { return s.nombre; });
    var clientes = D.datos.clientes || [];
    var h = '<form class="e22" id="d-form-mov" data-tipo="' + tipo + '"><div class="fc-rapidos">' +
      '<label class="ct-dato">Fecha<input class="ct-input" type="date" name="fecha" required value="' + hoyIso() + '"></label>' +
      '<label class="ct-dato">Monto<input class="ct-input" name="monto" inputmode="decimal" required></label>' +
      '<label class="ct-dato">Moneda<select class="ct-input" name="moneda"><option>USD</option><option>COP</option></select></label>';
    if (tipo === 'transferencia') {
      h += '<label class="ct-dato">De<select class="ct-input" name="socio">' + socios.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') + '</select></label>' +
        '<label class="ct-dato">A<select class="ct-input" name="socio_destino">' + socios.slice().reverse().map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') + '</select></label>';
    } else {
      h += '<label class="ct-dato">Categoría<select class="ct-input" name="categoria">' + cats.map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') + '</select></label>' +
        (socios.length > 1 ? '<label class="ct-dato">' + (tipo === 'gasto' ? 'Lo pagó' : 'Lo cobró') + '<select class="ct-input" name="socio"><option value="">La empresa</option>' + socios.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') + '</select></label>' : '');
    }
    if (tipo !== 'transferencia' && clientes.length) h += '<label class="ct-dato">' + esc(c.voc.cuenta) + ' (opcional)<select class="ct-input" name="cuenta_id"><option value="">Ninguno en particular</option>' + clientes.map(function (x) { return '<option value="' + x.id + '">' + esc(x.nombre) + '</option>'; }).join('') + '</select></label>';
    h += '<label class="ct-dato ct-dato--ancho">Concepto<input class="ct-input" name="concepto" maxlength="200" placeholder="' + (tipo === 'transferencia' ? 'Liquidación del lunes' : '') + '"></label></div>' +
      '<button type="submit" class="fin-boton" style="width:100%">Guardar</button><p class="e12" id="d-msg" style="margin:0"></p></form>';
    capa([{ ingreso: 'Nuevo ingreso', gasto: 'Nuevo gasto', transferencia: 'Transferencia entre socios' }[tipo], h]);
  }

  // ---- Cobros / Suscripciones ----
  function vistaCobros(r) {
    var c = cfg(), v = c.voc, t = S().tarjeta, fee = c.modelo === 'fee';
    var h = cabecera(fee ? 'Cobros y suscripciones' : 'Cobros', fee ? 'Cuotas de cada cierre, fee mensual de los suscriptores (se genera solo cada mes) y mora · USD' : 'Setups de las ' + esc(v.cuentas.toLowerCase()) + ' y comisiones por cobrar · USD');
    h += '<div class="cal-barra"><span></span><div class="cal-paso"><button type="button" class="fin-boton" data-d-cobro>+ Registrar cobro</button></div></div>';
    h += '<div class="grilla" style="--n:4">' + [
      t({ nombre: fee ? 'MRR' : 'Cobrado este mes', clave: true, valor: us(fee ? r.mrr : r.cobrado_mes), sub: fee ? r.planes.filter(function (p) { return p.suscriptor && !p.baja; }).length + ' suscriptores activos' : 'setups y comisiones' }),
      t({ nombre: 'Cobrado este mes', valor: us(r.cobrado_mes), sub: 'marcado como pagado' }),
      t({ nombre: 'Por cobrar', ambar: r.por_cobrar > 0, valor: us(r.por_cobrar), sub: 'pendiente + vencido' }),
      t({ nombre: 'Vencido', valor: us(r.vencido), sub: r.cobros.filter(function (x) { return x.estado === 'vencido'; }).length + ' cobros con mora' })
    ].join('') + '</div>';
    if (fee) {
      var planes = r.planes.map(function (p) {
        var e = EST[p.estado_mes] || ['Sin fee', ''];
        return '<tr><td><strong>' + esc(p.nombre) + '</strong>' + (p.productos && p.productos.length ? '<br><span class="e12">' + esc(p.productos.join(' · ')) + '</span>' : '') + '</td><td class="rend-num">' + us(p.setup) + '</td><td class="rend-num">' + (p.suscriptor ? us(p.fee) : '<span class="e12">pago único</span>') + '</td><td>' + (p.renueva ? 'renueva ' + corta(p.renueva) : corta(p.alta)) + '</td><td>' + (p.suscriptor ? '<span class="rend-estado" data-estado="' + e[1] + '">' + e[0] + '</span>' + (p.mora ? ' <span class="e12">' + p.mora + ' días</span>' : '') : '—') + '</td><td>' +
          (p.cobro_mes && p.estado_mes !== 'pagado' ? '<button type="button" class="e126" data-d-pagar="' + p.cobro_mes + '">Marcar pagado</button>' : '') + '</td></tr>';
      });
      h += '<section class="e22"><div class="e19"><h2 class="titulo-2">' + esc(v.cuentas) + ' y lo que compraron</h2><p class="e44">sale de los cierres (Ventas › Cierres): solo los productos con fee mensual son suscripción</p></div><div class="caja">' +
        tabla([[v.cuenta], ['Precio', 1], ['Fee', 1], ['Alta / renovación'], ['Fee de este mes'], ['']], planes, 'Todavía no hay cierres: se registran en Ventas › Cierres.') + '</div></section>';
    }
    var filas = r.cobros.filter(function (x) { return !D.filtro || x.estado === D.filtro; }).map(function (x) {
      var e = EST[x.estado];
      return '<tr><td>' + corta(x.vence) + '</td><td><strong>' + esc(x.cuenta) + '</strong></td><td>' + CONCEPTO[x.concepto] + (x.periodo ? ' · ' + x.periodo : '') + (x.nota ? ' <span class="e12">' + esc(x.nota) + '</span>' : '') + '</td><td class="rend-num">' + S().conUsd(x.monto, x.moneda, x.monto_usd) + '</td><td><span class="rend-estado" data-estado="' + e[1] + '">' + e[0] + '</span>' + (x.mora ? ' <span class="e12">' + x.mora + ' días</span>' : '') + (x.pagado ? ' <span class="e12">' + corta(x.pagado) + '</span>' : '') + '</td><td>' +
        (x.pagado ? '<button type="button" class="e126" data-d-despagar="' + x.id + '">Deshacer</button>' : '<button type="button" class="e126" data-d-pagar="' + x.id + '">Marcar pagado</button>') + ' <button type="button" class="e126" data-d-borrar-cobro="' + x.id + '">Quitar</button></td></tr>';
    });
    var chips = '<div class="e53" role="group" aria-label="Filtrar">' + [[null, 'Todos'], ['vencido', 'Vencidos'], ['pendiente', 'Pendientes'], ['pagado', 'Pagados']].map(function (f) {
      return '<button type="button" class="e94" data-d-filtro="' + (f[0] || '') + '" aria-pressed="' + (D.filtro === f[0]) + '">' + f[1] + '</button>';
    }).join('') + '</div>';
    h += '<section class="e22"><div class="e19"><h2 class="titulo-2">Cobros</h2></div>' + chips + '<div class="caja">' + tabla([['Vence'], [v.cuenta], ['Concepto'], ['Monto', 1], ['Estado'], ['']], filas, 'Sin cobros.') + '</div></section>';
    return h;
  }
  function formCobro() {
    var c = cfg();
    api('/cuentas').then(function (cuentas) {
      var cl = cuentas.filter(function (x) { return !x.propia && x.activo; });
      var h = '<form class="e22" id="d-form-cobro"><div class="fc-rapidos">' +
        '<label class="ct-dato ct-dato--ancho">' + esc(c.voc.cuenta) + '<select class="ct-input" name="cuenta_id" required>' + cl.map(function (x) { return '<option value="' + x.id + '">' + esc(x.nombre) + '</option>'; }).join('') + '</select></label>' +
        '<label class="ct-dato">Concepto<select class="ct-input" name="concepto"><option value="setup">Setup</option><option value="comision">Comisión</option><option value="fee">Fee mensual</option><option value="otro">Otro</option></select></label>' +
        '<label class="ct-dato">Monto<input class="ct-input" name="monto" inputmode="decimal" required value="' + (c.cobro.setup || '') + '"></label>' +
        '<label class="ct-dato">Moneda<select class="ct-input" name="moneda"><option>USD</option><option>COP</option></select></label>' +
        '<label class="ct-dato">Vence<input class="ct-input" type="date" name="vence" value="' + hoyIso() + '"></label>' +
        '<label class="ct-dato">Pagado el (si ya pagó)<input class="ct-input" type="date" name="pagado"></label>' +
        '<label class="ct-dato ct-dato--ancho">Nota<input class="ct-input" name="nota" maxlength="200"></label></div>' +
        '<button type="submit" class="fin-boton" style="width:100%">Guardar</button><p class="e12" id="d-msg" style="margin:0"></p></form>';
      capa(['Registrar cobro', h]);
    });
  }

  // ---- Ventas de la agencia ----
  var ESTC = { pagado: ['Pagado', 'cumple'], esperando_pago: ['Esperando el pago', 'cerca'] };
  function vistaAgencia(r) {
    var c = cfg(), t = S().tarjeta, v = c.voc, fee = c.modelo === 'fee';
    var h = '<header><div class="e19"><h1 class="titulo-1">Cierres · ' + esc(S().ctx().nombreCuenta) + '</h1><span class="e30">' + esc(r.embudo) + ': llamadas de venta, ' + esc(v.cuentas.toLowerCase()) + ' que cerraron y lo que facturan · USD</span></div>' +
      '<div class="cab-filtros e36"><button type="button" class="fin-boton" data-c-nuevo-cierre>+ Registrar cierre</button></div></header>';
    h += '<div class="grilla" style="--n:4">' + [
      t({ nombre: v.cuentas + ' nuevos', clave: true, valor: String(r.cierres), sub: 'pagaron en el período · tasa de cierre ' + (r.tasa_cierre == null ? '—' : Math.round(r.tasa_cierre) + '%') + ' de las asistidas' }),
      t({ nombre: 'Cobrado por cierres', valor: us(r.setups_cobrados), sub: us(r.setups_pendientes) + ' de cuotas que vencen en el período sin pagar' }),
      t({ nombre: 'CAC', valor: us(r.cac), sub: us(r.gasto) + ' de pauta ÷ ' + v.cuentas.toLowerCase() + ' nuevos' }),
      t({ nombre: fee ? 'MRR' : v.cuentas + ' activos', clave: fee, valor: fee ? us(r.mrr) : String(r.activos), sub: fee ? r.activos + ' suscriptores activos (productos con fee)' : 'con plan cargado' }),
      t({ nombre: 'Citas agendadas', valor: String(r.agendadas), sub: r.desde_anuncios + ' de anuncios · Meta dice ' + r.agendas_meta + ' · costo por cita ' + us(r.costo_cita) }),
      t({ nombre: 'Llamadas asistidas', valor: String(r.asistidas), pct: r.pct_asistencia == null ? null : Math.round(r.pct_asistencia), sub: 'de las ' + r.del_periodo + ' con fecha en el período (solo las ya pasadas)' }),
      t({ nombre: 'Llamadas de hoy', valor: String(r.agenda.hoy), sub: r.agenda.proximos_7 + ' en 7 días · ' + r.agenda.sin_marcar + ' sin marcar', ir: ['Ver citas', 'citas'] }),
      t({ nombre: 'Por renovar', ambar: (r.renovaciones || []).length > 0, valor: String((r.renovaciones || []).length), sub: 'pagos únicos que terminan en los próximos 45 días' })
    ].join('') + '</div>';
    var lista = r.cierres_lista || [];
    var d0 = r.desde, d1 = r.hasta;
    var delPeriodo = lista.filter(function (x) { return (x.fecha >= d0 && x.fecha <= d1) || (x.pagado_el && x.pagado_el >= d0 && x.pagado_el <= d1) || x.estado === 'esperando_pago'; });
    function filaC(x) {
      var e = ESTC[x.estado], pend = x.cuotas.filter(function (q) { return !q.pagado; });
      return '<tr><td><strong>' + esc(x.cuenta) + '</strong><br><span class="e12">' + esc(x.producto) + ' · ' + esc(x.modalidad || '') + '</span></td><td>' + corta(x.fecha) + '</td><td class="rend-num">' + us(x.precio) + (x.fee ? '<br><span class="e12">+ ' + us(x.fee) + '/mes</span>' : '') + '</td>' +
        '<td class="rend-num">' + us(x.cobrado) + '</td><td><span class="rend-estado" data-estado="' + e[1] + '">' + e[0] + '</span>' + (pend.length ? '<br><span class="e12">' + pend.length + ' cuota' + (pend.length > 1 ? 's' : '') + ' por cobrar · próxima ' + corta(pend[0].vence) + '</span>' : '') + '</td>' +
        '<td>' + (x.fin ? 'Renueva ' + corta(x.fin) + (x.dias_renovacion != null && x.dias_renovacion <= 45 ? ' <span class="rend-estado" data-estado="' + (x.dias_renovacion < 0 ? 'falta' : 'cerca') + '">' + (x.dias_renovacion < 0 ? 'venció' : 'en ' + x.dias_renovacion + ' días') + '</span>' : '') : x.suscriptor ? 'Suscriptor activo' : '—') + '</td>' +
        '<td><button type="button" class="e126" data-d-borrar-cierre="' + x.id + '">Quitar</button></td></tr>';
    }
    h += '<section class="e22"><div class="e19"><h2 class="titulo-2">Cierres</h2><p class="e44">del período y los que esperan el pago · un ' + esc(v.cuenta.toLowerCase()) + ' cuenta como cerrado cuando paga</p></div><div class="caja">' +
      tabla([[v.cuenta + ' · producto'], ['Cierre'], ['Precio', 1], ['Cobrado', 1], ['Estado'], ['Recurrencia']].concat([['']]), delPeriodo.map(filaC), lista.length ? 'Ningún cierre en el período.' : 'Todavía no hay cierres registrados: tocá «Registrar cierre».') + '</div></section>';
    var otros = lista.filter(function (x) { return delPeriodo.indexOf(x) < 0; });
    if (otros.length) h += '<details class="caja" style="padding:14px"><summary class="fin-h3" style="cursor:pointer">Cierres anteriores (' + otros.length + ')</summary>' + tabla([[v.cuenta + ' · producto'], ['Cierre'], ['Precio', 1], ['Cobrado', 1], ['Estado'], ['Recurrencia'], ['']], otros.map(filaC), '') + '</details>';
    if (r.demo) h += '<p class="ini-nota">Llamadas y pauta de ejemplo hasta que el worker tenga acceso a la subcuenta propia en GHL y a Meta.</p>';
    return h;
  }

  // ---- Cargar y eventos ----
  function cargar() {
    var menu = D.menu, negocio = D.negocio;
    var c = S().ctx(), q = '?desde=' + c.desde + '&hasta=' + c.hasta;
    var ruta = menu === 'finanzas' ? '/finanzas' + q : menu === 'cobros' ? '/cobros' : '/ventas-agencia' + q;
    return api(ruta).then(function (r) {
      if (D.menu !== menu || D.negocio !== negocio) return;
      D.datos = r;
      principal(menu === 'finanzas' ? vistaFinanzas(r) : menu === 'cobros' ? vistaCobros(r) : vistaAgencia(r));
    }).catch(function (e) { if (D.menu) principal('<section class="caja ini-bloque"><h3 class="fin-h3">No se pudo cargar</h3><p class="e52" style="margin:0">' + esc(e.message) + '.</p></section>'); });
  }
  window.SUITE_CIERRE_LISTO = function () { if (D.menu === 'ag-ventas') cargar(); };
  function mostrar(menu, negocio) {
    D.menu = menu; D.negocio = negocio; cargar();
  }
  function num(s) { s = String(s || '').trim(); if (/,/.test(s) && /\./.test(s)) s = s.replace(/\./g, ''); s = s.replace(',', '.'); return s === '' ? null : Number(s); }
  function guardar(p) { p.then(function () { capa(''); SONIDO.sonar('listo'); cargar(); }).catch(function (e) { var m = document.getElementById('d-msg'); if (m) m.textContent = 'No se pudo guardar: ' + e.message + '.'; else alert(e.message); }); }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null; if (!t || !D.menu) return;
    var b;
    if (t.closest('[data-d-cerrar]')) { capa(''); return; }
    if ((b = t.closest('[data-d-mov]'))) { formMov(b.getAttribute('data-d-mov')); return; }
    if (t.closest('[data-d-cobro]')) { formCobro(); return; }
    if ((b = t.closest('[data-d-filtro]'))) { D.filtro = b.getAttribute('data-d-filtro') || null; principal(vistaCobros(D.datos)); return; }
    if ((b = t.closest('[data-d-pagar]'))) { guardar(api('/cobros/' + b.getAttribute('data-d-pagar'), 'PATCH', { pagado: hoyIso() })); return; }
    if ((b = t.closest('[data-d-despagar]'))) { guardar(api('/cobros/' + b.getAttribute('data-d-despagar'), 'PATCH', { pagado: null })); return; }
    if ((b = t.closest('[data-d-borrar-cierre]'))) {
      if (b.getAttribute('data-confirmar') !== '1') { b.setAttribute('data-confirmar', '1'); b.textContent = '¿Quitar el cierre y sus cobros?'; return; }
      guardar(api('/cierres/' + b.getAttribute('data-d-borrar-cierre'), 'PATCH', { borrar: true })); return;
    }
    if ((b = t.closest('[data-d-borrar-cobro], [data-d-borrar-mov]'))) {
      if (b.getAttribute('data-confirmar') !== '1') { b.setAttribute('data-confirmar', '1'); b.textContent = '¿Seguro?'; return; }
      var id = b.getAttribute('data-d-borrar-cobro');
      guardar(api(id ? '/cobros/' + id : '/movimientos/' + b.getAttribute('data-d-borrar-mov'), 'PATCH', { borrar: true }));
    }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.id === 'd-form-mov') {
      e.preventDefault();
      var tipo = f.getAttribute('data-tipo'), cuerpo = { tipo: tipo, fecha: f.fecha.value, monto: num(f.monto.value), moneda: f.moneda.value, concepto: f.concepto.value };
      if (f.categoria) cuerpo.categoria = f.categoria.value;
      if (f.socio) cuerpo.socio = f.socio.value;
      if (f.socio_destino) cuerpo.socio_destino = f.socio_destino.value;
      if (f.cuenta_id && f.cuenta_id.value) cuerpo.cuenta_id = +f.cuenta_id.value;
      if (!(cuerpo.monto > 0)) { document.getElementById('d-msg').textContent = 'El monto tiene que ser un número.'; return; }
      guardar(api('/movimientos', 'POST', cuerpo));
    }
    if (f.id === 'd-form-cobro') {
      e.preventDefault();
      var c = { cuenta_id: +f.cuenta_id.value, concepto: f.concepto.value, monto: num(f.monto.value), moneda: f.moneda.value, vence: f.vence.value, pagado: f.pagado.value || null, nota: f.nota.value };
      if (!(c.monto > 0)) { document.getElementById('d-msg').textContent = 'El monto tiene que ser un número.'; return; }
      guardar(api('/cobros', 'POST', c));
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var c = document.getElementById('d-capa'); if (c && c.innerHTML) capa(''); } });

  window.MENUS_API = window.MENUS_API || {};
  ['finanzas', 'cobros', 'ag-ventas'].forEach(function (k) { window.MENUS_API[k] = mostrar; });
  var salir = window.MENUS_API_SALIR;
  window.MENUS_API_SALIR = function () { D.menu = null; capa(''); if (salir) salir(); };
})();

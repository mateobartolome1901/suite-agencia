// Productos (#productos), Socios (#socios) y el formulario «Registrar cierre» que usa Cierres de nuestra empresa.
(function () {
  var C = { menu: null, negocio: null, datos: null, cierre: null, prod: null, regla: null };
  var MODO = { por_cierre: 'Por cierre', semanal: 'Semanal (los lunes)' };

  function S() { return window.SUITE; }
  function esc(s) { return S().esc(s == null ? '' : s); }
  function us(x) { return x == null ? '—' : S().us(x); }
  function us2(x) { return x == null ? '—' : 'US$' + Number(x).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function negocio() { return C.negocio || S().negocio(); }
  function cfg() { return NEGOCIOS[negocio()]; }
  function corta(s) { if (!s) return '—'; var m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], p = s.slice(0, 10).split('-'); return +p[2] + ' ' + m[+p[1] - 1] + (p[0] !== String(new Date().getFullYear()) ? ' ' + p[0].slice(2) : ''); }
  function num(s) { s = String(s == null ? '' : s).trim(); if (/,/.test(s) && /\./.test(s)) s = s.replace(/\./g, ''); s = s.replace(',', '.'); return s === '' ? null : Number(s); }
  function masDias(iso, n) { var p = iso.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)); return d.toISOString().slice(0, 10); }
  function masMeses(iso, n) { var p = iso.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1 + n, Math.min(+p[2], 28))); return d.toISOString().slice(0, 10); }
  function api(ruta, metodo, cuerpo) {
    var op = { method: metodo || 'GET', credentials: 'same-origin', headers: {} };
    if (cuerpo) { op.headers['Content-Type'] = 'application/json'; op.headers['X-CSRF'] = S().sesion().csrf; op.body = JSON.stringify(cuerpo); }
    return fetch('/api/' + negocio() + ruta, op).then(function (r) {
      if (r.status === 401) { location.href = '/ingresar'; throw new Error('sin sesión'); }
      if (!r.ok) throw new Error(r.status === 400 ? 'Revisá los datos' : r.status === 403 ? 'Solo el administrador' : 'Error ' + r.status);
      return r.json();
    });
  }
  function principal(h) { document.getElementById('principal').innerHTML = h; window.dcPostRender(); }
  function capa(titulo, cuerpo) {
    var c = document.getElementById('c-capa');
    if (!c) { c = document.createElement('div'); c.id = 'c-capa'; document.body.appendChild(c); }
    c.innerHTML = titulo ? '<div class="cal-velo" data-c-cerrar></div><aside class="fc-capa ficha-cita" role="dialog" aria-modal="true" style="width:min(640px,100vw)"><div class="fc-cabeza"><div class="e19" style="flex:1"><h2 class="fc-titulo">' + esc(titulo) + '</h2></div><button type="button" class="fc-volver" data-c-cerrar aria-label="Cerrar">✕</button></div>' + cuerpo + '</aside>' : '';
  }
  function cabecera(t, sub, botones) { return '<header><div class="e19"><h1 class="titulo-1">' + esc(t) + '</h1><span class="e30">' + sub + '</span></div>' + (botones ? '<div class="cab-filtros e36">' + botones + '</div>' : '') + '</header>'; }
  function tabla(cab, filas, vacio) {
    return '<div class="rend-scroll"><table class="rend-tabla"><thead><tr>' + cab.map(function (c) { return '<th' + (c[1] ? ' class="rend-num"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (filas.length ? filas.join('') : '<tr><td colspan="' + cab.length + '" class="e11">' + esc(vacio) + '</td></tr>') + '</tbody></table></div>';
  }
  function msg(t) { var m = document.getElementById('c-msg'); if (m) m.textContent = t; }

  // ---------- Registrar un cierre ----------
  // Cliente + producto → montos del producto (editables) → forma de pago → cuotas (editables). Genera los cobros.
  var F = null;
  function abrirCierre(alListo) {
    F = { alListo: alListo, datos: null };
    capa('Registrar un cierre', '<p class="vacio">Cargando productos y clientes…</p>');
    api('/cierres').then(function (r) {
      F.datos = r;
      var p = r.productos[0] || null;
      F.v = { cliente: '', nuevo: '', producto: p ? String(p.id) : '', fecha: r.hoy, precio: p ? p.precio : '', fee: p && p.fee ? p.fee : '', fee_desde: '', plan: 0, pauta: '', nota: '', cuotas: [] };
      recalcular(true); pintarCierre();
    }).catch(function (e) { capa('Registrar un cierre', '<p class="vacio">No se pudo cargar: ' + esc(e.message) + '.</p>'); });
  }
  function prodElegido() { var id = +F.v.producto; return F.datos.productos.filter(function (p) { return p.id === id; })[0] || null; }
  function planesDe(p) { return (p && p.planes && p.planes.length) ? p.planes : [{ nombre: 'Contado', cuotas: [{ pct: 100, dias: 0 }] }]; }
  function recalcular(todo) {
    var p = prodElegido(), v = F.v;
    if (todo && p) { v.precio = p.precio; v.fee = p.fee || ''; }
    if (v.fee && (todo || !v.fee_desde)) v.fee_desde = masMeses(v.fecha, ((p && p.fee_desde_mes) || 2) - 1);
    var plan = planesDe(p)[v.plan] || planesDe(p)[0], precio = num(v.precio) || 0, acum = 0;
    v.cuotas = plan.cuotas.map(function (c, i) {
      var m = i === plan.cuotas.length - 1 ? Math.round((precio - acum) * 100) / 100 : Math.round(precio * c.pct) / 100;
      acum += m;
      return { monto: m, vence: masDias(v.fecha, c.dias), pagado: c.dias === 0 };
    });
  }
  function pintarCierre() {
    var r = F.datos, v = F.v, p = prodElegido(), planes = planesDe(p), voc = cfg().voc;
    var total = v.cuotas.reduce(function (a, c) { return a + (num(c.monto) || 0); }, 0), dif = Math.abs(total - (num(v.precio) || 0)) > 1;
    var h = '<form class="e22" id="c-form-cierre"><section class="fc-seccion"><div class="fc-rapidos">' +
      '<label class="ct-dato ct-dato--ancho">' + esc(voc.cuenta) + '<select class="ct-input" data-cf="cliente"><option value="">Elegí…</option><option value="nuevo"' + (v.cliente === 'nuevo' ? ' selected' : '') + '>+ ' + esc(voc.cuenta) + ' nuevo</option>' +
      r.clientes.map(function (c) { return '<option value="' + c.id + '"' + (String(c.id) === v.cliente ? ' selected' : '') + '>' + esc(c.nombre) + '</option>'; }).join('') + '</select></label>' +
      (v.cliente === 'nuevo' ? '<label class="ct-dato ct-dato--ancho">Nombre del ' + esc(voc.cuenta.toLowerCase()) + ' nuevo<input class="ct-input" data-cf="nuevo" value="' + esc(v.nuevo) + '" required></label>' : '') +
      '<label class="ct-dato ct-dato--ancho">Producto<select class="ct-input" data-cf="producto">' + r.productos.map(function (x) { return '<option value="' + x.id + '"' + (String(x.id) === v.producto ? ' selected' : '') + '>' + esc(x.nombre) + '</option>'; }).join('') + '<option value=""' + (!v.producto ? ' selected' : '') + '>Otro (sin catálogo)</option></select></label>' +
      '<label class="ct-dato">Fecha del cierre<input class="ct-input" type="date" data-cf="fecha" value="' + esc(v.fecha) + '"></label>' +
      '<label class="ct-dato">Precio acordado (USD)<input class="ct-input" inputmode="decimal" data-cf="precio" value="' + esc(v.precio) + '"></label>' +
      '<label class="ct-dato">Fee mensual (USD)<input class="ct-input" inputmode="decimal" data-cf="fee" value="' + esc(v.fee) + '" placeholder="sin fee"></label>' +
      (num(v.fee) ? '<label class="ct-dato">Primer fee<input class="ct-input" type="date" data-cf="fee_desde" value="' + esc(v.fee_desde) + '"></label>' : '') +
      '</div>' + (p && p.duracion_meses ? '<p class="e12" style="margin:0">Pago único por ' + p.duracion_meses + ' meses: la renovación queda para el ' + corta(masMeses(v.fecha, p.duracion_meses)) + '.</p>' : '') + '</section>';
    h += '<section class="fc-seccion"><h3 class="fin-h3">Forma de pago</h3><div class="e53" role="group" aria-label="Forma de pago">' + planes.map(function (pl, i) {
      return '<button type="button" class="e94" data-cf-plan="' + i + '" aria-pressed="' + (v.plan === i) + '">' + esc(pl.nombre) + '</button>';
    }).join('') + '</div>' +
      '<div class="rend-scroll"><table class="rend-tabla"><thead><tr><th>Pago</th><th class="rend-num">Monto</th><th>Vence</th><th>Ya pagó</th><th></th></tr></thead><tbody>' + v.cuotas.map(function (c, i) {
        return '<tr><td>' + (v.cuotas.length > 1 ? 'Cuota ' + (i + 1) : 'Contado') + '</td><td class="rend-num"><input class="ct-input" style="width:7.5em;text-align:right" inputmode="decimal" data-cf-monto="' + i + '" value="' + esc(c.monto) + '"></td>' +
          '<td><input class="ct-input" type="date" data-cf-vence="' + i + '" value="' + esc(c.vence) + '"></td><td><input type="checkbox" data-cf-pagado="' + i + '"' + (c.pagado ? ' checked' : '') + ' aria-label="Ya pagó la cuota ' + (i + 1) + '"></td>' +
          '<td>' + (v.cuotas.length > 1 ? '<button type="button" class="e126" data-cf-quitar="' + i + '">Quitar</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><button type="button" class="e126" data-cf-mas>+ Agregar cuota</button><span class="' + (dif ? 'chat-aviso' : 'e12') + '">Suma de los pagos: ' + us2(total) + (dif ? ' · tiene que dar ' + us2(num(v.precio)) : ' ✓') + '</span></div>' +
      '<p class="e12" style="margin:0">Cada pago entra a Finanzas y a Cobros con su fecha. El ' + esc(voc.cuenta.toLowerCase()) + ' cuenta como cerrado cuando entra el primer pago' + (num(v.fee) ? '; el fee se genera solo cada mes desde el ' + corta(v.fee_desde) : '') + '.</p></section>';
    if (r.modo_reparto === 'por_cierre') h += '<section class="fc-seccion"><label class="ct-dato">Pauta que trajo este cierre (USD, se devuelve primero a quien la puso)<input class="ct-input" inputmode="decimal" data-cf="pauta" value="' + esc(v.pauta) + '"></label></section>';
    h += '<label class="ct-dato ct-dato--ancho">Nota (descuento, condiciones…)<input class="ct-input" data-cf="nota" maxlength="300" value="' + esc(v.nota) + '"></label>' +
      '<button type="submit" class="fin-boton" style="width:100%"' + (dif ? ' disabled' : '') + '>Registrar cierre</button><p class="e12" id="c-msg" style="margin:0"></p></form>';
    capa('Registrar un cierre', h);
  }
  function enviarCierre() {
    var v = F.v, p = prodElegido();
    if (!v.cliente) return msg('Elegí el ' + cfg().voc.cuenta.toLowerCase() + '.');
    if (v.cliente === 'nuevo' && !v.nuevo.trim()) return msg('Escribí el nombre del ' + cfg().voc.cuenta.toLowerCase() + ' nuevo.');
    var cuerpo = { fecha: v.fecha, precio: num(v.precio), fee: num(v.fee), fee_desde: num(v.fee) ? v.fee_desde : null, producto_id: p ? p.id : null,
      modalidad: planesDe(p)[v.plan] ? planesDe(p)[v.plan].nombre : 'Contado', pauta: num(v.pauta), nota: v.nota,
      cuotas: v.cuotas.map(function (c) { return { monto: num(c.monto), vence: c.vence, pagado: c.pagado ? c.vence : null }; }) };
    if (v.cliente === 'nuevo') cuerpo.cliente_nuevo = v.nuevo.trim(); else cuerpo.cuenta_id = +v.cliente;
    msg('Guardando…');
    api('/cierres', 'POST', cuerpo).then(function () {
      capa(''); SONIDO.sonar('listo');
      if (S().recargarCtx) S().recargarCtx();
      if (F.alListo) F.alListo();
    }).catch(function (e) { msg('No se pudo guardar: ' + e.message + '.'); });
  }

  // ---------- Productos ----------
  function vistaProductos(r, cs) {
    var voc = cfg().voc;
    var h = cabecera('Productos', 'Precio, fee mensual, duración y planes de cuotas. Al registrar un cierre se cargan estos montos (y se pueden cambiar).', '<button type="button" class="fin-boton" data-c-prod="nuevo">+ Producto</button>');
    var por = {};
    cs.cierres.forEach(function (x) {
      var k = x.producto_id || x.producto; por[k] = por[k] || { cierres: 0, subs: 0, renuevan: 0, cobrado: 0 };
      if (x.estado === 'pagado') por[k].cierres++;
      if (x.suscriptor) por[k].subs++;
      if (x.dias_renovacion != null && x.estado === 'pagado' && x.dias_renovacion <= 45) por[k].renuevan++;
      por[k].cobrado += x.cobrado;
    });
    var filas = r.productos.map(function (p) {
      var e = por[p.id] || { cierres: 0, subs: 0, renuevan: 0, cobrado: 0 };
      return '<tr data-c-prod="' + p.id + '" style="cursor:pointer"><td><strong>' + esc(p.nombre) + '</strong>' + (p.activo ? '' : ' <span class="rend-estado">Pausado</span>') + '<br><span class="e12">' +
        (p.fee ? 'Suscripción: setup + ' + us(p.fee) + '/mes desde el mes ' + (p.fee_desde_mes || 2) : 'Pago único' + (p.duracion_meses ? ' por ' + p.duracion_meses + ' meses (se mide por renovación)' : '')) + '</span></td>' +
        '<td class="rend-num">' + us(p.precio) + '</td><td class="rend-num">' + (p.fee ? us(p.fee) : '—') + '</td><td>' + esc(p.planes.map(function (x) { return x.nombre; }).join(' · ')) + '</td>' +
        '<td class="rend-num">' + e.cierres + '</td><td class="rend-num">' + (p.fee ? e.subs + ' activos' : e.renuevan ? e.renuevan + ' por renovar' : '—') + '</td><td class="rend-num">' + us(e.cobrado) + '</td></tr>';
    });
    h += '<div class="caja">' + tabla([['Producto'], ['Precio', 1], ['Fee', 1], ['Formas de pago'], [voc.cuentas, 1], ['Recurrencia', 1], ['Cobrado', 1]], filas, 'Todavía no hay productos.') + '</div>';
    h += '<p class="ini-nota">Solo los ' + esc(voc.cuentas.toLowerCase()) + ' con un producto con fee mensual son suscriptores activos (recurrencia). Los de pago único se miden por renovación al terminar su período.</p>';
    return h;
  }
  function editorProducto(p) {
    var nuevo = !p;
    p = p || { nombre: '', precio: '', fee: null, fee_desde_mes: 2, duracion_meses: null, activo: true, planes: [{ nombre: 'Contado', cuotas: [{ pct: 100, dias: 0 }] }] };
    C.prod = JSON.parse(JSON.stringify(p));
    pintarProducto(nuevo);
  }
  function pintarProducto(nuevo) {
    var p = C.prod;
    var h = '<form class="e22" id="c-form-prod" data-id="' + (nuevo ? '' : p.id) + '"><div class="fc-rapidos">' +
      '<label class="ct-dato ct-dato--ancho">Nombre<input class="ct-input" data-cp="nombre" required value="' + esc(p.nombre) + '"></label>' +
      '<label class="ct-dato">Precio / setup (USD)<input class="ct-input" inputmode="decimal" data-cp="precio" value="' + esc(p.precio) + '"></label>' +
      '<label class="ct-dato">Fee mensual (USD)<input class="ct-input" inputmode="decimal" data-cp="fee" value="' + esc(p.fee || '') + '" placeholder="sin fee = pago único"></label>' +
      '<label class="ct-dato">El fee arranca el mes<input class="ct-input" inputmode="numeric" data-cp="fee_desde_mes" value="' + esc(p.fee_desde_mes || 2) + '"></label>' +
      '<label class="ct-dato">Duración (meses, pago único)<input class="ct-input" inputmode="numeric" data-cp="duracion_meses" value="' + esc(p.duracion_meses || '') + '"></label>' +
      '<label class="e91"><input type="checkbox" data-cp="activo"' + (p.activo ? ' checked' : '') + '> Se ofrece (aparece al registrar un cierre)</label></div>';
    h += '<section class="fc-seccion"><h3 class="fin-h3">Formas de pago</h3><p class="e12" style="margin:0">Cada plan reparte el precio en cuotas: porcentaje y a cuántos días del cierre vence cada una.</p>' + p.planes.map(function (pl, i) {
      var suma = pl.cuotas.reduce(function (a, c) { return a + (+c.pct || 0); }, 0);
      return '<div class="caja" style="padding:12px;display:flex;flex-direction:column;gap:8px"><div style="display:flex;gap:8px;align-items:center"><input class="ct-input" style="flex:1" data-cpl="' + i + '" value="' + esc(pl.nombre) + '" aria-label="Nombre del plan">' +
        (p.planes.length > 1 ? '<button type="button" class="e126" data-cpl-quitar="' + i + '">Quitar plan</button>' : '') + '</div>' +
        pl.cuotas.map(function (c, j) {
          return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="e12" style="width:5em">Cuota ' + (j + 1) + '</span><input class="ct-input" style="width:6em;text-align:right" inputmode="decimal" data-cc-pct="' + i + ':' + j + '" value="' + esc(c.pct) + '" aria-label="Porcentaje"><span class="e12">% a</span>' +
            '<input class="ct-input" style="width:5em;text-align:right" inputmode="numeric" data-cc-dias="' + i + ':' + j + '" value="' + esc(c.dias) + '" aria-label="Días"><span class="e12">días</span>' + (pl.cuotas.length > 1 ? '<button type="button" class="e126" data-cc-quitar="' + i + ':' + j + '">Quitar</button>' : '') + '</div>';
        }).join('') + '<div style="display:flex;justify-content:space-between"><button type="button" class="e126" data-cc-mas="' + i + '">+ Cuota</button><span class="' + (Math.abs(suma - 100) > 0.5 ? 'chat-aviso' : 'e12') + '">suma ' + suma + '%</span></div></div>';
    }).join('') + '<button type="button" class="e126" data-cpl-mas>+ Otra forma de pago</button></section>' +
      '<button type="submit" class="fin-boton" style="width:100%">Guardar</button><p class="e12" id="c-msg" style="margin:0"></p></form>';
    capa(nuevo ? 'Producto nuevo' : p.nombre, h);
  }
  function leerProducto() {
    var p = C.prod;
    Array.prototype.forEach.call(document.querySelectorAll('[data-cp]'), function (el) {
      var k = el.getAttribute('data-cp');
      p[k] = el.type === 'checkbox' ? el.checked : el.value;
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cpl]'), function (el) { p.planes[+el.getAttribute('data-cpl')].nombre = el.value; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cc-pct]'), function (el) { var k = el.getAttribute('data-cc-pct').split(':'); p.planes[+k[0]].cuotas[+k[1]].pct = num(el.value); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cc-dias]'), function (el) { var k = el.getAttribute('data-cc-dias').split(':'); p.planes[+k[0]].cuotas[+k[1]].dias = num(el.value); });
  }

  // ---------- Socios ----------
  function vistaSocios(r) {
    var soc = r.socios, t = S().tarjeta, tot = r.totales || {};
    var h = cabecera('Socios', 'Cómo se reparte cada cobro según la regla de cuando se cerró. Lo anterior queda con su propia regla.',
      '<button type="button" class="fin-boton" data-c-trans>+ Transferencia</button><button type="button" class="btn-sec" data-c-regla="nueva">+ Regla</button>');
    if (!r.reglas.length) {
      h += '<section class="caja ini-bloque"><h3 class="fin-h3">Todavía no hay reglas de reparto</h3><p class="e52" style="margin:0">Cargá la primera: desde cuándo vale, porcentajes, quién pone la pauta y a quién le entran los cobros.</p></section>';
      return h;
    }
    var sal = tot.saldo || {}, debe = soc.filter(function (s) { return sal[s] < -1; })[0], cobra = soc.filter(function (s) { return sal[s] > 1; })[0];
    h += '<div class="grilla" style="--n:3">' + t({ nombre: 'Para quedar al día', clave: true, ambar: !!cobra, valor: cobra ? us2(sal[cobra]) : 'Al día', sub: cobra ? (debe || 'La empresa') + ' le transfiere a ' + cobra : 'nadie le debe nada a nadie' }) +
      soc.map(function (s) { return t({ nombre: s, valor: us2(tot.corresponde[s] || 0), sub: 'le corresponde (lo que adelantó y se le devolvió + su ganancia) · ya recibió ' + us2(tot.recibio[s] || 0) }); }).join('') + '</div>';
    if (r.pendiente_pauta > 1) h += '<p class="ini-nota">Quedan ' + us2(r.pendiente_pauta) + ' de pauta de cierres por devolver: salen de las próximas cuotas de esos clientes.</p>';
    // reglas
    h += '<section class="e22"><div class="e19"><h2 class="titulo-2">Reglas</h2><p class="e44">cada cierre usa la regla de su fecha; las cuotas que entran después siguen esa misma regla</p></div><div class="grilla" style="--n:3">' + r.reglas.slice().reverse().map(function (g) {
      var exc = Object.keys(g.por_producto || {}).map(function (k) {
        var p = r.productos.filter(function (x) { return String(x.id) === k; })[0];
        return (p ? p.nombre : 'Producto ' + k) + ': ' + g.por_producto[k].filter(function (x) { return x[1]; }).map(function (x) { return x[0] + ' ' + x[1] + '%'; }).join(' / ');
      });
      return '<article class="kpi" data-c-regla="' + g.id + '" style="cursor:pointer"><div class="kpi-cab"><span class="kpi-nombre">' + esc(g.nombre) + '</span>' + (g.estado === 'propuesta' ? '<span class="rend-estado" data-estado="cerca">Propuesta</span>' : '<span class="rend-estado" data-estado="cumple">Vigente</span>') + '</div>' +
        '<div class="kpi-cuerpo"><div class="kpi-valores"><div class="kpi-valor" style="font-size:22px">' + esc(g.socios.map(function (x) { return x[0] + ' ' + x[1] + '%'; }).join(' · ')) + '</div>' +
        '<div class="kpi-sub">' + corta(g.desde) + ' → ' + (g.hasta ? corta(g.hasta) : 'sigue') + ' · ' + MODO[g.modo] + '<br>Pauta: ' + esc(g.pone_pauta || '—') + ' (se le devuelve primero) · Cobra: ' + esc(g.cobra || '—') +
        (exc.length ? '<br>' + esc(exc.join(' · ')) : '') + (g.nota ? '<br><em>' + esc(g.nota) + '</em>' : '') + '</div></div></div></article>';
    }).join('') + '</div></section>';
    // cuentas
    var lineas = r.lineas.slice().reverse().map(function (l) {
      var det = esc(l.detalle);
      if (l.tipo === 'semana') det = '<strong>' + det + '</strong><br><span class="e12">cobrado ' + us2(l.cobrado) + ' − pauta ' + us2(l.pauta) + (l.costos ? ' − costos ' + us2(l.costos) : '') + (l.arrastre_anterior > 0.01 ? ' − arrastre ' + us2(l.arrastre_anterior) : '') + (l.arrastre > 0.01 ? ' · pasa ' + us2(l.arrastre) + ' a la semana siguiente' : '') + (l.en_curso ? '' : ' · se liquida el ' + corta(l.liquida)) + '</span>';
      return '<tr><td>' + corta(l.fecha) + '</td><td>' + det + '<br><span class="e12">' + esc(l.regla) + '</span></td><td class="rend-num">' + (l.cobrado ? us2(l.cobrado) : '—') + '</td><td class="rend-num">' + (l.adelantos ? us2(l.adelantos) : '—') + '</td>' +
        soc.map(function (s) { var v = (l.recupera[s] || 0) + (l.reparte[s] || 0); return '<td class="rend-num">' + (Math.abs(v) > 0.004 ? us2(v) : '—') + '</td>'; }).join('') + '</tr>';
    });
    h += '<section class="e22"><div class="e19"><h2 class="titulo-2">Cuentas</h2><p class="e44">cada cobro (reglas por cierre) o cada semana (reglas semanales): lo que entró, lo que se devuelve primero y lo que le toca a cada uno</p></div><div class="caja">' +
      tabla([['Fecha'], ['Detalle'], ['Entró', 1], ['Se devuelve', 1]].concat(soc.map(function (s) { return [s, 1]; })), lineas, 'Todavía no entró ningún cobro con estas reglas.') + '</div></section>';
    var pend = r.por_cobrar.map(function (f) {
      return '<tr><td>' + corta(f.vence) + '</td><td>' + esc(f.detalle) + '<br><span class="e12">' + esc(f.regla) + '</span></td><td class="rend-num">' + us2(f.monto) + '</td>' +
        soc.map(function (s) { return '<td class="rend-num">' + (f.reparte ? us2(f.reparte[s] || 0) : '<span class="e12">en su semana</span>') + '</td>'; }).join('') + '</tr>';
    });
    h += '<div class="bloques">' + S().bloque('Lo que falta entrar', tabla([['Vence'], ['Cobro'], ['Monto', 1]].concat(soc.map(function (s) { return [s, 1]; })), pend, 'No hay cuotas pendientes.')) +
      S().bloque('Transferencias entre socios', tabla([['Fecha'], ['De → a'], ['Monto', 1]], (r.transferencias || []).slice().reverse().map(function (x) { return '<tr><td>' + corta(x.fecha) + '</td><td>' + esc(x.de) + ' → ' + esc(x.a) + (x.nota ? '<br><span class="e12">' + esc(x.nota) + '</span>' : '') + '</td><td class="rend-num">' + us2(x.monto) + '</td></tr>'; }), 'Sin transferencias todavía.')) + '</div>';
    return h;
  }
  function editorRegla(g) {
    var r = C.datos, nueva = !g, soc = r.socios.length ? r.socios : ['Socio 1', 'Socio 2'];
    var ult = r.reglas[r.reglas.length - 1];
    g = g || { nombre: '', desde: r.hoy, hasta: null, modo: 'semanal', socios: ult ? ult.socios : soc.map(function (s, i) { return [s, i ? 0 : 100]; }), por_producto: {}, pone_pauta: ult ? ult.pone_pauta : soc[0], cobra: ult ? ult.cobra : soc[0], estado: 'vigente', nota: '' };
    var h = '<form class="e22" id="c-form-regla" data-id="' + (nueva ? '' : g.id) + '"><div class="fc-rapidos">' +
      '<label class="ct-dato ct-dato--ancho">Nombre<input class="ct-input" name="nombre" required value="' + esc(g.nombre) + '" placeholder="Acuerdo 80/20 con liquidación semanal"></label>' +
      '<label class="ct-dato">Vale para cierres desde<input class="ct-input" type="date" name="desde" required value="' + esc(g.desde) + '"></label>' +
      '<label class="ct-dato">Hasta (vacío = sigue)<input class="ct-input" type="date" name="hasta" value="' + esc(g.hasta || '') + '"></label>' +
      '<label class="ct-dato">Cómo se liquida<select class="ct-input" name="modo">' + Object.keys(MODO).map(function (k) { return '<option value="' + k + '"' + (g.modo === k ? ' selected' : '') + '>' + MODO[k] + '</option>'; }).join('') + '</select></label>' +
      '<label class="ct-dato">Estado<select class="ct-input" name="estado"><option value="vigente"' + (g.estado !== 'propuesta' ? ' selected' : '') + '>Vigente</option><option value="propuesta"' + (g.estado === 'propuesta' ? ' selected' : '') + '>Propuesta (falta confirmar)</option></select></label></div>' +
      '<section class="fc-seccion"><h3 class="fin-h3">Socios y porcentajes de la ganancia</h3>' + g.socios.concat([['', '']]).map(function (x, i) {
        return '<div style="display:flex;gap:8px"><input class="ct-input" style="flex:1" name="s_n_' + i + '" value="' + esc(x[0]) + '" placeholder="' + (i >= g.socios.length ? 'Otro socio (opcional)' : 'Nombre') + '" aria-label="Socio"><input class="ct-input" style="width:6em;text-align:right" name="s_p_' + i + '" inputmode="decimal" value="' + esc(x[1]) + '" aria-label="Porcentaje"><span class="e12" style="align-self:center">%</span></div>';
      }).join('') +
      '<div class="fc-rapidos"><label class="ct-dato">Pone la pauta (se le devuelve primero)<input class="ct-input" name="pone_pauta" value="' + esc(g.pone_pauta || '') + '"></label>' +
      '<label class="ct-dato">Le entran los cobros<input class="ct-input" name="cobra" value="' + esc(g.cobra || '') + '"></label></div></section>' +
      '<section class="fc-seccion"><h3 class="fin-h3">Excepciones por producto (opcional)</h3><p class="e12" style="margin:0">Si un producto se reparte distinto (p. ej. el coaching es 100% de Luis). Formato: «Luis 100, Mateo 0». Vacío = los porcentajes de arriba.</p>' +
      r.productos.map(function (p) {
        var v = (g.por_producto || {})[String(p.id)];
        return '<label class="ct-dato ct-dato--ancho">' + esc(p.nombre) + '<input class="ct-input" data-c-exc="' + p.id + '" value="' + esc(v ? v.map(function (x) { return x[0] + ' ' + x[1]; }).join(', ') : '') + '"></label>';
      }).join('') + '</section>' +
      '<label class="ct-dato ct-dato--ancho">Nota<input class="ct-input" name="nota" value="' + esc(g.nota || '') + '" maxlength="500"></label>' +
      '<button type="submit" class="fin-boton" style="width:100%">Guardar</button>' + (nueva ? '' : '<button type="button" class="e126" data-c-borrar-regla="' + g.id + '">Quitar esta regla</button>') + '<p class="e12" id="c-msg" style="margin:0"></p></form>';
    capa(nueva ? 'Regla de reparto nueva' : g.nombre, h);
  }
  function formTrans() {
    var soc = C.datos.socios, sal = (C.datos.totales || {}).saldo || {};
    var a = soc.filter(function (s) { return sal[s] > 1; })[0], de = soc.filter(function (s) { return sal[s] < -1; })[0];
    var h = '<form class="e22" id="c-form-trans"><div class="fc-rapidos">' +
      '<label class="ct-dato">Fecha<input class="ct-input" type="date" name="fecha" value="' + esc(C.datos.hoy) + '"></label>' +
      '<label class="ct-dato">Monto (USD)<input class="ct-input" name="monto" inputmode="decimal" value="' + (a ? (Math.round(sal[a] * 100) / 100) : '') + '"></label>' +
      '<label class="ct-dato">De<select class="ct-input" name="socio">' + soc.map(function (s) { return '<option' + (s === de ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></label>' +
      '<label class="ct-dato">A<select class="ct-input" name="socio_destino">' + soc.map(function (s) { return '<option' + (s === a ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></label>' +
      '<label class="ct-dato ct-dato--ancho">Nota<input class="ct-input" name="concepto" placeholder="Liquidación del lunes"></label></div>' +
      '<button type="submit" class="fin-boton" style="width:100%">Guardar</button><p class="e12" id="c-msg" style="margin:0"></p></form>';
    capa('Transferencia entre socios', h);
  }

  // ---------- Cargar y eventos ----------
  function cargar() {
    var menu = C.menu, neg = C.negocio;
    var p = menu === 'productos' ? Promise.all([api('/productos'), api('/cierres')]).then(function (x) { C.datos = x; return vistaProductos(x[0], x[1]); })
      : api('/socios').then(function (r) { C.datos = r; return vistaSocios(r); });
    return p.then(function (h) { if (C.menu === menu && C.negocio === neg) principal(h); })
      .catch(function (e) { if (C.menu) principal('<section class="caja ini-bloque"><h3 class="fin-h3">No se pudo cargar</h3><p class="e52" style="margin:0">' + esc(e.message) + '.</p></section>'); });
  }
  function mostrar(menu, neg) { C.menu = menu; C.negocio = neg; cargar(); }
  function listo() { capa(''); SONIDO.sonar('listo'); if (C.menu) cargar(); }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null; if (!t) return;
    var b;
    if (t.closest('[data-c-cerrar]')) { capa(''); return; }
    if ((b = t.closest('[data-c-nuevo-cierre]'))) { abrirCierre(window.SUITE_CIERRE_LISTO); return; }
    if (F && document.getElementById('c-form-cierre')) {
      if ((b = t.closest('[data-cf-plan]'))) { F.v.plan = +b.getAttribute('data-cf-plan'); recalcular(false); pintarCierre(); return; }
      if (t.closest('[data-cf-mas]')) { var u = F.v.cuotas[F.v.cuotas.length - 1]; F.v.cuotas.push({ monto: 0, vence: masDias(u ? u.vence : F.v.fecha, 30), pagado: false }); pintarCierre(); return; }
      if ((b = t.closest('[data-cf-quitar]'))) { F.v.cuotas.splice(+b.getAttribute('data-cf-quitar'), 1); pintarCierre(); return; }
    }
    if (!C.menu) return;
    if ((b = t.closest('[data-c-prod]'))) { var id = b.getAttribute('data-c-prod'); editorProducto(id === 'nuevo' ? null : C.datos[0].productos.filter(function (x) { return String(x.id) === id; })[0]); return; }
    if (C.prod && document.getElementById('c-form-prod')) {
      var nuevo = !document.getElementById('c-form-prod').getAttribute('data-id');
      if (t.closest('[data-cpl-mas]')) { leerProducto(); C.prod.planes.push({ nombre: 'En cuotas', cuotas: [{ pct: 50, dias: 0 }, { pct: 50, dias: 30 }] }); pintarProducto(nuevo); return; }
      if ((b = t.closest('[data-cpl-quitar]'))) { leerProducto(); C.prod.planes.splice(+b.getAttribute('data-cpl-quitar'), 1); pintarProducto(nuevo); return; }
      if ((b = t.closest('[data-cc-mas]'))) { leerProducto(); C.prod.planes[+b.getAttribute('data-cc-mas')].cuotas.push({ pct: 0, dias: 30 }); pintarProducto(nuevo); return; }
      if ((b = t.closest('[data-cc-quitar]'))) { leerProducto(); var k = b.getAttribute('data-cc-quitar').split(':'); C.prod.planes[+k[0]].cuotas.splice(+k[1], 1); pintarProducto(nuevo); return; }
    }
    if ((b = t.closest('[data-c-regla]'))) { var rid = b.getAttribute('data-c-regla'); editorRegla(rid === 'nueva' ? null : C.datos.reglas.filter(function (x) { return String(x.id) === rid; })[0]); return; }
    if (t.closest('[data-c-trans]')) { formTrans(); return; }
    if ((b = t.closest('[data-c-borrar-regla]'))) {
      if (b.getAttribute('data-confirmar') !== '1') { b.setAttribute('data-confirmar', '1'); b.textContent = '¿Seguro? Tocá de nuevo'; return; }
      api('/reglas/' + b.getAttribute('data-c-borrar-regla'), 'PATCH', { borrar: true }).then(listo).catch(function (err) { msg(err.message); });
    }
  });
  document.addEventListener('input', function (e) {
    var el = e.target; if (!F || !el.closest || !el.closest('#c-form-cierre')) return;
    var k = el.getAttribute('data-cf'), i;
    if (k && k !== 'cliente' && k !== 'producto') F.v[k] = el.value;
    if ((i = el.getAttribute('data-cf-monto')) != null) F.v.cuotas[+i].monto = el.value;
    if ((i = el.getAttribute('data-cf-vence')) != null) F.v.cuotas[+i].vence = el.value;
  });
  document.addEventListener('change', function (e) {
    var el = e.target; if (!F || !el.closest || !el.closest('#c-form-cierre')) return;
    var k = el.getAttribute('data-cf'), i;
    if (k === 'cliente') { F.v.cliente = el.value; pintarCierre(); return; }
    if (k === 'producto') { F.v.producto = el.value; F.v.plan = 0; recalcular(true); pintarCierre(); return; }
    if (k === 'fecha' || k === 'precio') { F.v[k] = el.value; recalcular(false); pintarCierre(); return; }
    if (k === 'fee') { F.v.fee = el.value; if (num(el.value) && !F.v.fee_desde) recalcular(false); pintarCierre(); return; }
    if ((i = el.getAttribute('data-cf-pagado')) != null) F.v.cuotas[+i].pagado = el.checked;
    if (el.hasAttribute('data-cf-monto')) pintarCierre();
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.id === 'c-form-cierre') { e.preventDefault(); enviarCierre(); return; }
    if (f.id === 'c-form-prod') {
      e.preventDefault(); leerProducto();
      var p = C.prod, id = f.getAttribute('data-id');
      var cuerpo = { nombre: p.nombre, precio: num(p.precio), fee: num(p.fee), fee_desde_mes: num(p.fee_desde_mes) || 2, duracion_meses: num(p.duracion_meses), activo: !!p.activo,
        planes: p.planes.map(function (pl) { return { nombre: pl.nombre, cuotas: pl.cuotas.map(function (c) { return { pct: +c.pct, dias: +c.dias }; }) }; }) };
      if (!cuerpo.nombre || cuerpo.precio == null) return msg('Falta el nombre o el precio.');
      api(id ? '/productos/' + id : '/productos', id ? 'PATCH' : 'POST', cuerpo).then(listo).catch(function (err) { msg('No se pudo guardar: ' + err.message + ' (cada forma de pago tiene que sumar 100%).'); });
      return;
    }
    if (f.id === 'c-form-regla') {
      e.preventDefault();
      var soc = [];
      for (var i = 0; f['s_n_' + i]; i++) { var n = f['s_n_' + i].value.trim(), v = num(f['s_p_' + i].value); if (n && v != null) soc.push([n, v]); }
      var exc = {}, mal = false;
      Array.prototype.forEach.call(document.querySelectorAll('[data-c-exc]'), function (el) {
        var txt = el.value.trim(); if (!txt) return;
        var l = txt.split(',').map(function (x) { var m = x.trim().match(/^(.+?)\s+([\d.,]+)\s*%?$/); return m ? [m[1].trim(), num(m[2])] : null; });
        if (l.some(function (x) { return !x; })) mal = true; else exc[el.getAttribute('data-c-exc')] = l;
      });
      if (mal) return msg('Revisá las excepciones: «Nombre número, Nombre número».');
      var rid = f.getAttribute('data-id');
      var cuerpo2 = { nombre: f.nombre.value, desde: f.desde.value, hasta: f.hasta.value || null, modo: f.modo.value, estado: f.estado.value, socios: soc, por_producto: exc,
        pone_pauta: f.pone_pauta.value.trim() || null, cobra: f.cobra.value.trim() || null, nota: f.nota.value };
      api(rid ? '/reglas/' + rid : '/reglas', rid ? 'PATCH' : 'POST', cuerpo2).then(listo).catch(function (err) { msg('No se pudo guardar: ' + err.message + ' (los porcentajes tienen que sumar 100).'); });
      return;
    }
    if (f.id === 'c-form-trans') {
      e.preventDefault();
      var monto = num(f.monto.value);
      if (!(monto > 0) || f.socio.value === f.socio_destino.value) return msg('Revisá el monto y quién le pasa a quién.');
      api('/movimientos', 'POST', { tipo: 'transferencia', fecha: f.fecha.value, monto: monto, moneda: 'USD', socio: f.socio.value, socio_destino: f.socio_destino.value, concepto: f.concepto.value })
        .then(listo).catch(function (err) { msg('No se pudo guardar: ' + err.message + '.'); });
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var c = document.getElementById('c-capa'); if (c && c.innerHTML) capa(''); } });

  window.SUITE_CIERRES = { abrir: abrirCierre };
  window.MENUS_API = window.MENUS_API || {};
  window.MENUS_API.productos = mostrar;
  window.MENUS_API.socios = mostrar;
  var salir = window.MENUS_API_SALIR;
  window.MENUS_API_SALIR = function () { C.menu = null; capa(''); if (salir) salir(); };
})();

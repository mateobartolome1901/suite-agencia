// Suite de agencia: menú lateral con selector de negocio (como subcuentas) e Inicio por modelo de cobro.
(function () {
  var HOY = new Date(), DIAS_MES = new Date(HOY.getFullYear(), HOY.getMonth() + 1, 0).getDate(), AVANCE = HOY.getDate() / DIAS_MES;
  var MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  var estado = { negocio: leer('suite_negocio', 'plastia'), menu: (location.hash || '#resumen').slice(1), vista: 'mes', mes: HOY.getMonth(), anio: HOY.getFullYear(), grupos: JSON.parse(leer('suite_grupos', '{}')) };
  var SESION = null; // la completa /api/sesion; sin servidor queda en null (vista de ejemplo)
  var REAL = {};     // negocio -> true cuando el Inicio ya tiene los datos del servidor
  var CTX = {};      // negocio -> /api/<negocio>/contexto (cuentas que ve el usuario, hoy del negocio, glosario)
  // Período elegido arriba (igual en todas las pestañas). Por defecto, los últimos 30 días.
  var PERIODOS = [['hoy', 'Hoy'], ['7d', 'Últimos 7 días'], ['30d', 'Últimos 30 días'], ['mes', 'Este mes'], ['mes_ant', 'Mes pasado'], ['90d', 'Últimos 90 días'], ['rango', 'Elegir fechas…']];
  var PER = (function () { try { return JSON.parse(leer('suite_periodo', '') || '{}'); } catch (e) { return {}; } })();
  if (!PER.tipo) PER = { tipo: '30d' };
  if (!NEGOCIOS[estado.negocio]) estado.negocio = 'plastia';
  // Menús por rol: el admin ve todo; el resto, lo de su trabajo (o la lista que le armó el admin en Usuarios)
  var MENUS_ROL = {
    vendedor: ['campanas', 'citas', 'llamadas', 'seguimientos', 'cierres', 'contactos', 'conversaciones', 'rendimiento', 'semanal', 'tareas', 'guiones', 'tablero-edicion', 'storyboards', 'estilos', 'redes'],
    operador: ['citas', 'contactos', 'cierres']
  };
  function menuPermitido(id) {
    if (!SESION || SESION.rol === 'admin') return true;
    var lista = (SESION.menus && SESION.menus.length) ? SESION.menus : (MENUS_ROL[SESION.rol] || []);
    // menús guardados con los nombres de antes de la reestructura
    lista = lista.map(function (m) { return MENU_VIEJO[m] ? MENU_VIEJO[m][0] : m; });
    return lista.indexOf(id) >= 0;
  }
  function menusDe(cfg) {
    return cfg.menus.map(function (g) { return { grupo: g.grupo, items: g.items.filter(function (it) { return menuPermitido(it[0]); }) }; })
      .filter(function (g) { return g.items.length; });
  }
  function negociosVisibles() { return SESION ? SESION.negocios.filter(function (n) { return NEGOCIOS[n]; }) : Object.keys(NEGOCIOS); }

  function leer(k, def) { try { var v = localStorage.getItem(k); return v === null ? def : v; } catch (e) { return def; } }
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function us(n) { return (n < 0 ? '−' : '') + 'US$' + Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  // Estado contra la proyección: cumple si va al ritmo, cerca si llega al 80% del ritmo, falta si no
  function juicio(real, proy) { if (!proy) return ''; var r = real / (proy * AVANCE); return r >= 1 ? 'cumple' : r >= 0.8 ? 'cerca' : 'falta'; }

  // ---- Íconos de trazo (duotono: relleno leve + trazo) ----
  var ICO = {
    casa: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    etiqueta: 'M3 4v7l9.5 9.5a1.5 1.5 0 0 0 2.1 0l5.9-5.9a1.5 1.5 0 0 0 0-2.1L11 3H4a1 1 0 0 0-1 1zM7.5 7.5h.01',
    reparto: 'M12 3v9h9a9 9 0 1 1-9-9zM15 3.5a9 9 0 0 1 5.5 5.5H15z',
    tendencia: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    megafono: 'M3 10v4a1 1 0 0 0 1 1h3l7 4V5L7 9H4a1 1 0 0 0-1 1zM18 8.5a5 5 0 0 1 0 7',
    billetera: 'M4 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8l3-4h11M16 14h2',
    check: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 12l3 3 5-6',
    ruta: 'M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 9v3a4 4 0 0 0 4 4h5',
    calendario: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
    chat: 'M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4V5a1 1 0 0 1 1-1z',
    personas: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6',
    reloj: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    trofeo: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8',
    informe: 'M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 12h6M9 16h6M9 8h3',
    libro: 'M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 0 2 1h12v-3',
    tarjeta: 'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3 10h18M7 15h4',
    ficha: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 8h6M9 12h6M9 16h3',
    diana: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h.01',
    usuario: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    guion: 'M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 13h6M9 17h4',
    tablero: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z',
    video: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM10 9.5v5l4-2.5z',
    paleta: 'M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM15 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'
  };
  var ICO_EXTRA = { conversaciones: '#7BA7E8', semanal: '#93A9E2' };
  function ico(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICO[k] + '" fill="currentColor" fill-opacity=".16"/></svg>'; }
  var CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  // ---- Menú lateral ----
  function lateral() {
    var cfg = NEGOCIOS[estado.negocio];
    var html = '<div class="lateral-cab"><div class="lateral-marca"><span class="lateral-logo">' + cfg.logo + '</span><span class="lateral-titulo">Panel de performance</span></div>' +
      '<button class="lateral-plegar" type="button" id="plegar" aria-label="Achicar el menú"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/></svg></button></div>';
    html += '<div class="neg" data-pop="negocio"><button class="neg-btn" type="button" id="neg-btn" aria-haspopup="menu" aria-expanded="false" style="--ico:' + cfg.ico + '">' +
      '<span class="neg-sigla">' + cfg.sigla + '</span><span class="neg-txt"><strong>' + esc(cfg.nombre) + '</strong><span>' + esc(cfg.modeloTxt) + '</span></span><span class="neg-flecha">' + CHEV + '</span></button>' +
      '<div class="pop" role="menu" id="neg-menu" hidden>' + negociosVisibles().map(function (k) {
        var n = NEGOCIOS[k];
        return '<button class="neg-op" type="button" role="menuitemradio" data-negocio="' + k + '" aria-checked="' + (k === estado.negocio) + '" style="--ico:' + n.ico + '"><span class="neg-sigla">' + n.sigla + '</span><span class="neg-txt"><strong>' + esc(n.nombre) + '</strong><span>' + esc(n.modeloTxt) + '</span></span></button>';
      }).join('') + '</div></div>';
    html += '<div class="lateral-cuerpo"><nav aria-label="Menús">';
    menusDe(cfg).forEach(function (g) {
      var links = g.items.map(function (it) {
        var activo = it[0] === estado.menu;
        var st = (activo ? 'background: var(--nav-activo); box-shadow: var(--nav-activo-sombra);' : '') + (ICO_EXTRA[it[0]] ? '--ico:' + ICO_EXTRA[it[0]] + ';' : '');
        return '<a href="#' + it[0] + '"' + (activo ? ' aria-current="page"' : '') + (st ? ' style="' + st + '"' : '') + '><span class="nav-ico">' + ico(it[2]) + '</span>' + esc(it[1]) + (it[3] ? '<span class="nav-proceso">' + esc(it[3]) + '</span>' : '') + '</a>';
      }).join('');
      if (!g.grupo) { html += '<div class="nav-bloque">' + links + '</div>'; return; }
      var abierto = estado.grupos[g.grupo] !== 0;
      html += '<div class="nav-bloque"><button class="nav-grupo" type="button" data-grupo="' + esc(g.grupo) + '" aria-expanded="' + abierto + '">' + esc(g.grupo) + CHEV + '</button>' +
        '<div class="nav-sub"' + (abierto ? '' : ' hidden') + '>' + links + '</div></div>';
    });
    html += '</nav><div class="lateral-pie">' + (SESION ? '<span class="e12">' + esc(SESION.email) + '</span><button class="sonido-btn" type="button" id="salir" data-sin-sonido>Salir</button>' : '<span class="fase">Datos de ejemplo</span>') + '<button class="sonido-btn" type="button" id="sonido" data-sin-sonido aria-pressed="' + SONIDO.activo() + '">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/></svg>Sonidos</button></div></div>';
    document.getElementById('lateral').innerHTML = html;
  }

  // ---- Barra de arriba: Cliente · Período (la misma en todas las pestañas) ----
  // Acciones secundarias de una pantalla: un solo botón «Opciones» que no compite con la navegación
  function opciones(items) {
    items = items.filter(Boolean);
    if (!items.length) return '';
    return '<details class="mas"><summary class="btn-sec">Opciones<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><div class="mas-menu" role="menu">' +
      items.map(function (i) { return '<button type="button" role="menuitem" ' + i[1] + '>' + esc(i[0]) + '</button>'; }).join('') + '</div></details>';
  }
  document.addEventListener('click', function (e) {
    var abiertos = document.querySelectorAll('details.mas[open]');
    Array.prototype.forEach.call(abiertos, function (d) { if (!d.contains(e.target) || e.target.closest('.mas-menu button')) d.removeAttribute('open'); });
  }, true);
  function iso(d) { return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }
  function fechaD(s) { var p = s.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function masDias(s, n) { var d = fechaD(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  function hoyNegocio() {
    var c = CTX[estado.negocio];
    if (c && c.hoy) return c.hoy;
    var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function rangoPeriodo() {
    var h = hoyNegocio(), d = fechaD(h);
    switch (PER.tipo) {
      case 'hoy': return [h, h];
      case '7d': return [masDias(h, -6), h];
      case '90d': return [masDias(h, -89), h];
      case 'mes': return [h.slice(0, 8) + '01', h];
      case 'mes_ant': var fin = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0))); return [fin.slice(0, 8) + '01', fin];
      case 'rango': if (PER.desde && PER.hasta && PER.desde <= PER.hasta) return [PER.desde, PER.hasta]; return [masDias(h, -29), h];
      default: return [masDias(h, -29), h];
    }
  }
  var MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function corta(s) { var p = s.split('-'); return +p[2] + ' ' + MES3[+p[1] - 1]; }
  function cuentasCtx() { return (CTX[estado.negocio] && CTX[estado.negocio].cuentas) || []; }
  function puedePropia() { return !SESION || SESION.rol === 'admin'; }
  function cuentaElegida() {
    var c = leer('suite_cuenta_' + estado.negocio, puedePropia() ? 'propia' : 'clientes'), lista = cuentasCtx();
    if (c === 'propia' && !puedePropia()) c = 'clientes';
    if (/^\d+$/.test(c) && CTX[estado.negocio] && !lista.some(function (x) { return String(x.id) === c; })) c = puedePropia() ? 'propia' : 'clientes';
    return c;
  }
  function infoCuenta() {
    var c = cuentaElegida(), lista = cuentasCtx(), cfg = NEGOCIOS[estado.negocio];
    var propia = lista.filter(function (x) { return x.propia; })[0];
    if (c === 'propia') return { clave: c, nombre: 'Nuestra empresa', propia: true, cuenta: propia || null };
    if (c === 'clientes') return { clave: c, nombre: 'Todos los ' + cfg.voc.cuentas.toLowerCase(), propia: false, cuenta: null };
    var una = lista.filter(function (x) { return String(x.id) === c; })[0];
    return { clave: c, nombre: una ? una.nombre : c, propia: !!(una && una.propia), cuenta: una || null };
  }
  function ctx() {
    var r = rangoPeriodo(), i = infoCuenta();
    return { negocio: estado.negocio, cuenta: i.clave, propia: i.propia, nombreCuenta: i.nombre, cuentaInfo: i.cuenta, desde: r[0], hasta: r[1], hoy: hoyNegocio(),
      periodo: PER.tipo, periodoTxt: (PERIODOS.filter(function (p) { return p[0] === PER.tipo; })[0] || ['', ''])[1] };
  }
  // Parámetros para la API: ?cuenta=…&desde=…&hasta=… (más los que agregue cada pantalla)
  function q(extra) {
    var c = ctx(), p = 'cuenta=' + encodeURIComponent(c.cuenta) + '&desde=' + c.desde + '&hasta=' + c.hasta;
    return '?' + p + (extra ? '&' + extra : '');
  }
  function barraCtx() {
    var el = document.getElementById('ctx-barra'); if (!el) return;
    var cfg = NEGOCIOS[estado.negocio], c = ctx(), lista = cuentasCtx();
    // El negocio se elige en un solo lugar: arriba del menú de la izquierda
    var h = '', ops = '';
    if (puedePropia()) ops += '<option value="propia"' + (c.cuenta === 'propia' ? ' selected' : '') + '>Nuestra empresa (' + esc(cfg.corto) + ')</option>';
    var clientes = lista.filter(function (x) { return !x.propia; });
    ops += '<option value="clientes"' + (c.cuenta === 'clientes' ? ' selected' : '') + '>Todos los ' + esc(cfg.voc.cuentas.toLowerCase()) + ' (' + clientes.length + ')</option>';
    if (clientes.length) ops += '<optgroup label="' + esc(cfg.voc.cuentas) + '">' + clientes.map(function (x) { return '<option value="' + x.id + '"' + (c.cuenta === String(x.id) ? ' selected' : '') + '>' + esc(x.nombre) + '</option>'; }).join('') + '</optgroup>';
    h += '<label class="ctx-campo"><span>Cliente</span><select class="ctx-sel" id="ctx-cuenta">' + ops + '</select></label>';
    h += '<label class="ctx-campo"><span>Período</span><select class="ctx-sel" id="ctx-periodo">' + PERIODOS.map(function (p) { return '<option value="' + p[0] + '"' + (p[0] === PER.tipo ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select></label>';
    if (PER.tipo === 'rango') {
      h += '<label class="ctx-campo"><span>Desde</span><input class="ctx-sel" type="date" id="ctx-desde" value="' + c.desde + '" max="' + c.hoy + '"></label>' +
        '<label class="ctx-campo"><span>Hasta</span><input class="ctx-sel" type="date" id="ctx-hasta" value="' + c.hasta + '"></label>';
    }
    h += '<span class="ctx-rango">' + corta(c.desde) + (c.hasta !== c.desde ? ' – ' + corta(c.hasta) : '') + '</span>';
    el.innerHTML = h;
  }
  function cargarCtx(n) {
    if (!SESION || CTX[n]) return Promise.resolve(CTX[n]);
    return fetch('/api/' + n + '/contexto', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { CTX[n] = d || { cuentas: [] }; return CTX[n]; }).catch(function () { CTX[n] = { cuentas: [] }; return CTX[n]; });
  }
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.id || t.id.indexOf('ctx-') !== 0) return;
    if (t.id === 'ctx-negocio') { estado.negocio = t.value; guardar('suite_negocio', t.value); SONIDO.sonar('menu'); REAL = {}; }
    else if (t.id === 'ctx-cuenta') guardar('suite_cuenta_' + estado.negocio, t.value);
    else if (t.id === 'ctx-periodo') {
      var r0 = rangoPeriodo(); PER = { tipo: t.value };
      if (t.value === 'rango') { PER.desde = r0[0]; PER.hasta = r0[1]; }
      guardar('suite_periodo', JSON.stringify(PER));
    } else if (t.id === 'ctx-desde' || t.id === 'ctx-hasta') {
      PER = { tipo: 'rango', desde: document.getElementById('ctx-desde').value, hasta: document.getElementById('ctx-hasta').value };
      if (!PER.desde || !PER.hasta || PER.desde > PER.hasta) return;
      guardar('suite_periodo', JSON.stringify(PER));
    } else return;
    REAL = {};
    render();
  });

  // ---- Piezas comunes ----
  function tarjeta(o) {
    var cls = 'kpi' + (o.clave ? ' kpi--clave' : '') + (o.oro ? ' kpi--oro' : '');
    var h = '<article class="' + cls + '"><div class="kpi-cab"><span class="kpi-nombre">' + esc(o.nombre) + '</span>' + (o.vari ? '<span class="pill var ' + o.vari[1] + '">' + o.vari[0] + '</span>' : '') + '</div>';
    h += '<div class="kpi-cuerpo"><div class="kpi-valores"><div class="kpi-valor"' + (o.ambar ? ' style="color: var(--ambar-texto)"' : '') + '>' + esc(o.valor) + (o.pct != null ? ' <span class="kpi-pct">' + o.pct + '%</span>' : '') + '</div>';
    h += '<div class="kpi-sub">' + esc(o.sub || '') + '</div></div>';
    if (o.barra) {
      var b = o.barra, est = b.estado || '';
      h += '<div class="ini-meta"><span class="rend-barra ini-barra" data-estado="' + est + '"><span style="width:' + Math.max(2, Math.min(100, b.pct)) + '%"></span><i style="left:' + Math.round(AVANCE * 100) + '%"></i></span><span class="ini-proy">' + esc(b.txt) + '</span></div>';
    }
    h += '</div>';
    if (o.ir) h += '<button class="kpi-ir" type="button" data-ir="' + o.ir[1] + '">' + esc(o.ir[0]) + ' →</button>';
    return h + '</article>';
  }
  function secItem(nombre, valor, sub, p) {
    return '<li class="sec-item"><span class="sec-nombre">' + esc(nombre) + '</span><span class="sec-valor">' + esc(valor) + (p != null ? ' <span class="kpi-pct">' + p + '%</span>' : '') + '</span><span class="sec-sub">' + esc(sub) + '</span></li>';
  }
  function secundarias(clave, items, ir) {
    return '<section class="sec" data-sec="' + clave + '"><button class="sec-cab" type="button" aria-expanded="true">Métricas secundarias <span class="sec-n">' + items.length + '</span><span class="sec-flecha"></span></button>' +
      '<ul class="sec-lista">' + items.join('') + '</ul>' + (ir ? '<div class="sec-pie"><button class="rend-link kpi-ir" type="button" data-ir="' + ir[1] + '">' + esc(ir[0]) + ' →</button></div>' : '') + '</section>';
  }
  function bloque(titulo, cuerpo, ir, extra) {
    return '<section class="caja ini-bloque' + (extra || '') + '"><div class="ini-bloque-cab"><h3 class="fin-h3">' + esc(titulo) + '</h3>' + (ir ? '<button class="kpi-ir" type="button" data-ir="' + ir[1] + '">' + esc(ir[0]) + ' →</button>' : '') + '</div>' + cuerpo + '</section>';
  }
  function anillo(p, monto, txt, ritmo) {
    var r = 52, c = 2 * Math.PI * r, largo = Math.min(1, p / 100) * c;
    var ang = AVANCE * 2 * Math.PI - Math.PI / 2, x1 = 60 + Math.cos(ang) * 44, y1 = 60 + Math.sin(ang) * 44, x2 = 60 + Math.cos(ang) * 66, y2 = 60 + Math.sin(ang) * 66;
    return '<div class="ini-proy-cuerpo"><div class="ini-anillo-graf"><svg viewBox="0 0 120 120"><circle class="ini-anillo-fondo" cx="60" cy="60" r="' + r + '"/>' +
      '<circle class="ini-anillo-arco" cx="60" cy="60" r="' + r + '" stroke-dasharray="' + largo.toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 60 60)"/>' +
      '<line class="ini-anillo-marca" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"/></svg><span class="ini-anillo-pct">' + p + '%</span></div>' +
      '<div class="ini-proy-txt"><span class="ini-anillo-monto">' + esc(monto) + '</span><p class="ini-anillo-txt">' + esc(txt) + '</p><span class="ini-anillo-ritmo">' + esc(ritmo) + '</span></div></div>';
  }
  function lineas(filas) {
    return '<ul class="ini-lineas">' + filas.map(function (f) {
      var p = pct(f[1], f[2]), est = juicio(f[1], f[2]);
      return '<li><span class="ini-linea-n">' + esc(f[0]) + '</span><span class="ini-linea-v">' + (f[3] ? f[1] : us(f[1])) + ' <small>de ' + (f[3] ? f[2] : us(f[2])) + '</small></span>' +
        '<span class="rend-barra"><span style="width:' + Math.max(2, Math.min(100, p)) + '%"></span></span><strong class="ini-est" data-estado="' + est + '" style="text-align:right">' + p + '%</strong></li>';
    }).join('') + '</ul>';
  }
  var DONA_COLOR = { comisiones: '#2E9E6B', setup: '#8B6CC8', fees: '#B38A26', otros: '#6B7A72' };
  function dona(cats, centroTxt) {
    var total = cats.reduce(function (a, c) { return a + c[1]; }, 0), r = 80, C = 2 * Math.PI * r, ini = 0;
    var capas = '', dets = '';
    cats.forEach(function (c, i) {
      var len = total ? c[1] / total * C : 0;
      capas += '<svg class="fin-dona-capa" viewBox="0 0 200 200"><circle class="fin-dona-arco" data-i="' + i + '" cx="100" cy="100" r="' + r + '" stroke="' + DONA_COLOR[c[2]] + '" stroke-dasharray="' + Math.max(0, len - 3).toFixed(1) + ' ' + C.toFixed(1) + '" stroke-dashoffset="' + (-ini).toFixed(1) + '" transform="rotate(-90 100 100)"/></svg>';
      dets += '<div class="fin-dona-det" data-i="' + i + '"><span>' + esc(c[0]) + '</span><strong>' + us(c[1]) + '</strong><span>' + pct(c[1], total) + '%</span></div>';
      ini += len;
    });
    var ley = cats.map(function (c, i) { return '<li data-i="' + i + '" tabindex="0"><span class="fin-dona-color" style="background:' + DONA_COLOR[c[2]] + '"></span><span class="fin-dona-n">' + esc(c[0]) + '</span><span class="fin-dona-v">' + us(c[1]) + ' <small>' + pct(c[1], total) + '%</small></span></li>'; }).join('');
    return '<div class="fin-dona"><div class="fin-dona-graf"><svg viewBox="0 0 200 200"><circle class="fin-dona-fondo" cx="100" cy="100" r="' + r + '"/></svg>' + capas +
      '<div class="fin-dona-centro"><div class="fin-dona-total" style="display:flex;flex-direction:column;align-items:center;gap:2px"><span>' + esc(centroTxt) + '</span><strong>' + us(total) + '</strong></div>' + dets + '</div></div><ul class="fin-dona-ley">' + ley + '</ul></div>';
  }
  function meses(filas, actual) {
    var max = Math.max.apply(null, filas.map(function (f) { return Math.max(f[1], f[2]); }));
    return '<ul class="ini-meses">' + filas.map(function (f) {
      var es = f[0] === actual;
      return '<li data-actual="' + es + '" data-cumple="' + (!es && f[1] >= f[2]) + '"><span class="ini-mes-n">' + f[0] + '</span><span class="ini-mes-barra"><span style="width:' + Math.max(2, f[1] / max * 100) + '%"></span><i style="left:' + (f[2] / max * 100) + '%"></i></span><span class="ini-mes-v">' + us(f[1]) + '</span></li>';
    }).join('') + '</ul><p class="ini-nota">Últimos 5 meses · resaltado el período elegido · la marca blanca es la proyección del mes</p>';
  }
  function ranking(filas) {
    var max = Math.max.apply(null, filas.map(function (f) { return f[1]; })) || 1;
    return '<ol class="ini-ranking">' + filas.map(function (f, i) {
      return '<li><span class="rend-pos' + (i < 3 ? ' rend-pos--' + (i + 1) : '') + '">' + (i + 1) + '</span><div class="ini-ranking-cuerpo"><div class="ini-ranking-cab"><strong>' + esc(f[0]) + '</strong><span class="ini-ranking-total">' + f[2] + '</span></div>' +
        '<span class="rend-barra"><span style="width:' + Math.max(2, f[1] / max * 100) + '%"></span></span><span class="ini-ranking-sub">' + esc(f[3]) + '</span></div></li>';
    }).join('') + '</ol>';
  }
  function alertas(lista) {
    return '<ul class="rend-alertas">' + lista.map(function (a) {
      return '<li class="rend-alerta ini-alerta" data-nivel="' + a[0] + '"><div><strong>' + esc(a[1]) + '</strong><span>' + esc(a[2]) + '</span></div><button class="rend-link kpi-ir" type="button" data-ir="' + a[4] + '">' + esc(a[3]) + ' →</button></li>';
    }).join('') + '</ul>';
  }
  function tareas(lista) {
    if (!lista.length) return '<p class="vacio">Nada pendiente para hoy.</p>';
    return '<div>' + lista.map(function (t) { return '<div class="ini-pend"><span class="ini-pend-tipo" data-nivel="' + (t[1] === 'Vencida' ? 'falta' : '') + '">' + t[1] + '</span><span>' + esc(t[0]) + '</span></div>'; }).join('') + '</div>';
  }
  function actividad(d) {
    var EST = { 'Asistió': 'cumple', 'Sin marcar': 'cerca', 'Canceló': '' };
    return '<div class="ini-cuentas">' + d.conteoHoy.map(function (c) { return '<span class="ini-cuenta"><strong>' + c[0] + '</strong>' + esc(c[1]) + '</span>'; }).join('') + '</div>' +
      '<div class="ini-hoy">' + d.hoy.map(function (c) {
        return '<button class="ini-hoy-cita" type="button"' + (c[4] === 'Canceló' ? ' style="opacity:.55"' : '') + '><span class="ini-hoy-hora">' + c[0] + '</span><span class="ini-hoy-tipo">' + esc(c[1]) + '</span><span class="ini-hoy-nombre"><strong>' + esc(c[2]) + '</strong><span>' + esc(c[3]) + '</span></span><span class="ini-est" data-estado="' + EST[c[4]] + '">' + c[4] + '</span></button>';
      }).join('') + '</div>';
  }

  // ---- Cabecera con período y filtros ----
  function cabecera(titulo, sub) {
    var per = MESES[estado.mes] + ' ' + estado.anio;
    return '<header><div class="e19"><h1 class="titulo-1">' + esc(titulo) + '</h1><span class="e30">' + esc(sub.replace('{per}', per)) + '</span></div></header>';
  }
  // Inicio: el embudo del período y la cuenta de arriba, con los mismos números que Campañas (misma API)
  function inicioEmbudo() {
    return '<section class="caja ini-bloque" id="ini-embudo"><div class="ini-bloque-cab"><h3 class="fin-h3">Publicidad y ventas · ' + esc(ctx().nombreCuenta) + ' · ' + esc(ctx().periodoTxt.toLowerCase()) + '</h3>' +
      '<button class="kpi-ir" type="button" data-ir="campanas">Ver campañas →</button></div><p class="vacio">Cargando…</p></section>';
  }
  function llenarEmbudo() {
    var el = document.getElementById('ini-embudo'); if (!el || !SESION) { if (el) el.remove(); return; }
    var n = estado.negocio;
    fetch('/api/' + n + '/panel' + q(), { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
      var el2 = document.getElementById('ini-embudo'); if (!el2 || estado.negocio !== n) return;
      if (!r) { el2.querySelector('.vacio').textContent = 'Sin datos para esta cuenta.'; return; }
      var k = r.kpi, din = function (x) { return x == null ? '—' : us(x); };
      el2.querySelector('.vacio').outerHTML = '<div class="grilla" style="--n:4">' +
        tarjeta({ nombre: 'Gasto', valor: din(k.gasto.valor), sub: 'campañas que cuentan' }) +
        tarjeta({ nombre: 'Citas agendadas', clave: true, valor: String(k.citas.valor), sub: k.de_anuncios.valor + ' de anuncios · ' + k.agendas_meta.valor + ' según Meta' }) +
        tarjeta({ nombre: 'Costo por cita', clave: true, valor: din(k.costo_cita.valor), sub: 'gasto ÷ citas agendadas' }) +
        tarjeta({ nombre: '% de asistencia', valor: k.pct_asistencia.valor == null ? '—' : Math.round(k.pct_asistencia.valor) + '%', sub: k.asistio.valor + ' asistieron de ' + r.totales.pasadas + ' que ya pasaron' }) + '</div>';
    }).catch(function () {});
  }

  // ---- Inicio: comisión (Plastia) ----
  function inicioComision(cfg, d) {
    var c = calcPlastia(d, cfg), t = c.t;
    var gastos = d.gastos.reduce(function (a, g) { return a + g[1]; }, 0), stripe = (d.gastos.filter(function (g) { return /Stripe/.test(g[0]); })[0] || [0, 0])[1];
    var cash = c.setup + t.cobrado, cashNeto = cash - stripe, flujo = cashNeto - (gastos - stripe), porCobrar = t.comision - t.cobrado;
    var factura = c.setup + t.comision, comisionando = c.filas.filter(function (f) { return f.comision > 0; }).length;
    var closerPend = t.comision ? t.closer * (porCobrar / t.comision) : 0;
    var h = cabecera('Inicio', 'Salud del negocio · USD');
    h += inicioEmbudo() + '<h2 class="titulo-2">Dinero · mes en curso (' + MESES[estado.mes] + ')</h2>';
    h += '<div class="grilla" style="--n:3">' +
      tarjeta({ nombre: 'Facturación', clave: true, valor: us(factura), sub: 'setups + comisiones generadas · ' + t.cirugias + ' cirugías', barra: { pct: pct(factura, d.proy.comisiones + d.proy.setups * cfg.cobro.setup), estado: juicio(factura, d.proy.comisiones + d.proy.setups * cfg.cobro.setup), txt: pct(factura, d.proy.comisiones + d.proy.setups * cfg.cobro.setup) + '% de ' + us(d.proy.comisiones + d.proy.setups * cfg.cobro.setup) + ' proyectado' }, ir: ['Ver ingresos', 'finanzas'] }) +
      tarjeta({ nombre: 'Cash collected neto', valor: us(cashNeto), pct: pct(cashNeto, cash), sub: 'sin ' + us(stripe) + ' de comisión de Stripe', ir: ['Ver finanzas', 'finanzas'] }) +
      tarjeta({ nombre: 'Flujo de caja neto', oro: true, valor: us(flujo), pct: pct(flujo, cashNeto), sub: 'cash neto menos ' + us(gastos - stripe) + ' de gastos', barra: { pct: pct(flujo, d.proy.flujo), txt: pct(flujo, d.proy.flujo) + '% de ' + us(d.proy.flujo) + ' proyectado' }, ir: ['Ver gastos', 'finanzas'] }) +
      tarjeta({ nombre: 'Comisiones por cobrar', clave: true, ambar: true, valor: us(porCobrar), sub: '25% del margen · ' + (c.filas.filter(function (f) { return f.comision > f.cobrado; }).length) + ' clínicas · margen = venta − costos de cirugía − pauta', ir: ['Ver cobros pendientes', 'bitacora'] }) +
      tarjeta({ nombre: 'Clínicas nuevas', valor: String(d.setups.length), sub: 'setup de ' + us(cfg.cobro.setup) + ' cada una', barra: { pct: pct(d.setups.length, d.proy.setups), estado: juicio(d.setups.length, d.proy.setups), txt: pct(d.setups.length, d.proy.setups) + '% de ' + d.proy.setups + ' proyectadas' }, ir: ['Ver incorporaciones', 'finanzas'] }) +
      tarjeta({ nombre: 'Clínicas comisionando', valor: String(comisionando), sub: 'con comisiones generadas · promedio ' + us(t.comision / (comisionando || 1)) + ' por clínica', barra: { pct: pct(comisionando, d.proy.cuentas), estado: juicio(comisionando, d.proy.cuentas), txt: pct(comisionando, d.proy.cuentas) + '% de ' + d.proy.cuentas + ' proyectadas' }, ir: ['Ver bitácora', 'bitacora'] }) +
      '</div>';
    h += secundarias('ini-plastia', [
      secItem('Gastos', us(gastos), 'pauta propia, herramientas, Stripe', pct(gastos, cash)),
      secItem('Ventas de cirugías', us(t.venta), t.cirugias + ' cirugías vendidas por las clínicas'),
      secItem('Margen de las clínicas', us(t.margen), 'venta − ' + us(t.costos) + ' de costos − ' + us(t.pauta) + ' de pauta'),
      secItem('Pauta de clínicas', us(t.pauta), 'campañas que corre Plastia para las clínicas · proyectado ' + us(d.proy.pautaCuentas)),
      secItem('Pauta propia (Plastia)', us(d.pautaPropia), 'para conseguir clínicas nuevas · proyectado ' + us(d.proy.pautaPropia)),
      secItem('Comisiones de closers por pagar', us(closerPend), '25% de la comisión de Plastia · generado ' + us(t.closer))
    ], ['Ver el detalle en Finanzas', 'finanzas']);
    var pc = pct(cash, d.proy.cash);
    h += '<div class="bloques">' +
      bloque('Proyección del mes', anillo(pc, us(cash) + ' de ' + us(d.proy.cash), 'Faltan ' + us(Math.max(0, d.proy.cash * AVANCE - cash)) + ' para ir al ritmo (la marca es dónde habría que estar hoy).', 'Pasó el ' + Math.round(AVANCE * 100) + '% del período') +
        lineas([['Cash collected', cash, d.proy.cash], ['Setups', c.setup, d.proy.setups * cfg.cobro.setup], ['Comisiones', t.comision, d.proy.comisiones], ['Flujo de caja neto', flujo, d.proy.flujo], ['Clínicas nuevas', d.setups.length, d.proy.setups, true], ['Pauta propia', d.pautaPropia, d.proy.pautaPropia], ['Pauta de clínicas', t.pauta, d.proy.pautaCuentas]]) +
        '<p class="ini-nota">Proyección de Indicadores · comisiones calculadas sobre la bitácora de cirugías.</p>', ['Ver proyección', 'indicadores'], ' ini-proyeccion" data-estado="' + juicio(cash, d.proy.cash)) +
      bloque('Ganancia por categoría', dona([['Comisiones de cirugías', t.comision, 'comisiones'], ['Setups de clínicas', c.setup, 'setup']], 'Facturado'), ['Ver finanzas', 'finanzas']) + '</div>';
    var mesesD = d.meses.slice(); mesesD[4] = [mesesD[4][0], cash, mesesD[4][2]];
    h += '<div class="bloques">' + bloque('Cash collected por mes', meses(mesesD, mesesD[4][0]), ['Ver ingresos', 'finanzas']) +
      bloque('Ranking de clínicas según comisiones', ranking(c.filas.slice().sort(function (a, b) { return b.comision - a.comision; }).map(function (f) { return [f.n, f.comision, us(f.comision), 'cobrado ' + us(f.cobrado) + ' · ' + f.cirugias + ' cirugía' + (f.cirugias > 1 ? 's' : '')]; })), ['Ver bitácora', 'bitacora']) + '</div>';
    h += '<div class="bloques">' + bloque('Alertas y accionables', alertas(d.alertas), null) + bloque('Tareas de hoy', tareas(d.tareas), ['Ver tareas', 'tareas']) + '</div>';
    h += '<div class="bloques">' + bloque('Actividad de hoy', actividad(d), ['Ver citas', 'calendario']) + '<div></div></div>';
    return h;
  }

  // ---- Inicio: fee mensual (TPA) ----
  function inicioFee(cfg, d) {
    var c = calcTpa(d, cfg);
    var gastos = d.gastos.reduce(function (a, g) { return a + g[1]; }, 0), stripe = (d.gastos.filter(function (g) { return /Stripe/.test(g[0]); })[0] || [0, 0])[1];
    var cash = c.setup + c.pagado, cashNeto = cash - stripe, flujo = cashNeto - (gastos - stripe), nuevos = d.nuevos != null ? d.nuevos : d.setups.length;
    var porCobrar = c.vencido + c.pendiente, ltv = cfg.cobro.setup + cfg.cobro.fee * 8;
    var h = cabecera('Inicio', 'Salud del negocio · USD');
    h += inicioEmbudo() + '<h2 class="titulo-2">Dinero · mes en curso (' + MESES[estado.mes] + ')</h2>';
    h += '<div class="grilla" style="--n:3">' +
      tarjeta({ nombre: 'MRR', clave: true, valor: us(c.mrr), sub: c.activos + ' clientes × ' + us(cfg.cobro.fee) + ' de fee mensual', barra: { pct: pct(c.mrr, d.proy.mrr), estado: c.mrr >= d.proy.mrr ? 'cumple' : 'cerca', txt: pct(c.mrr, d.proy.mrr) + '% de ' + us(d.proy.mrr) + ' proyectado' }, ir: ['Ver suscripciones', 'cobros'] }) +
      tarjeta({ nombre: 'Cash collected neto', valor: us(cashNeto), pct: pct(cashNeto, cash), sub: 'setups + fees cobrados · sin ' + us(stripe) + ' de Stripe', ir: ['Ver finanzas', 'finanzas'] }) +
      tarjeta({ nombre: 'Flujo de caja neto', oro: true, valor: us(flujo), pct: pct(flujo, cashNeto), sub: 'cash neto menos ' + us(gastos - stripe) + ' de gastos', barra: { pct: pct(flujo, d.proy.flujo), txt: pct(flujo, d.proy.flujo) + '% de ' + us(d.proy.flujo) + ' proyectado' }, ir: ['Ver gastos', 'finanzas'] }) +
      tarjeta({ nombre: 'Fees por cobrar', clave: true, ambar: true, valor: us(porCobrar), sub: us(c.vencido) + ' vencido · ' + us(c.pendiente) + ' por vencer', ir: ['Ver suscripciones', 'cobros'] }) +
      tarjeta({ nombre: 'Clientes nuevos', valor: String(nuevos), sub: 'cerraron y pagaron en el mes', barra: { pct: pct(nuevos, d.proy.setups), estado: juicio(nuevos, d.proy.setups), txt: pct(nuevos, d.proy.setups) + '% de ' + d.proy.setups + ' proyectados' }, ir: ['Ver ventas TPA', 'ag-ventas'] }) +
      tarjeta({ nombre: 'Clientes activos', valor: String(c.activos), sub: d.bajas + ' bajas este mes · churn ' + pct(d.bajas, c.activos) + '%', barra: { pct: pct(c.activos, d.proy.cuentas), estado: juicio(c.activos, d.proy.cuentas), txt: pct(c.activos, d.proy.cuentas) + '% de ' + d.proy.cuentas + ' proyectados' }, ir: ['Ver clientes', 'recursos'] }) +
      '</div>';
    h += secundarias('ini-tpa', [
      secItem('Gastos', us(gastos), 'pauta propia, herramientas, Stripe', pct(gastos, cash)),
      secItem('Pauta propia (TPA)', us(d.pautaPropia), 'Meta y YouTube · proyectado ' + us(d.proy.pautaPropia)),
      (d.entreSocios && !d.entreSocios.sin_reglas ? secItem('Entre socios', us(d.entreSocios.monto), d.entreSocios.monto ? d.entreSocios.de + ' le transfiere a ' + d.entreSocios.a + ' · todo el historial' : 'al día') : ''),
      secItem('LTV estimado', us(ltv), 'setup + 8 meses de fee promedio'),
      secItem('Churn del mes', d.bajas + ' bajas', 'sobre ' + c.activos + ' clientes activos', pct(d.bajas, c.activos))
    ], ['Ver el detalle en Finanzas', 'finanzas']);
    var pc = pct(cash, d.proy.cash);
    h += '<div class="bloques">' +
      bloque('Proyección del mes', anillo(pc, us(cash) + ' de ' + us(d.proy.cash), 'Faltan ' + us(Math.max(0, d.proy.cash * AVANCE - cash)) + ' para ir al ritmo (la marca es dónde habría que estar hoy).', 'Pasó el ' + Math.round(AVANCE * 100) + '% del período') +
        lineas([['Cash collected', cash, d.proy.cash], ['Setups', c.setup, d.proy.setups * cfg.cobro.setup], ['Fees cobrados', c.pagado, d.proy.mrr], ['Flujo de caja neto', flujo, d.proy.flujo], ['Clientes nuevos', nuevos, d.proy.setups, true], ['Pauta propia', d.pautaPropia, d.proy.pautaPropia]]) +
        '<p class="ini-nota">Proyección de Indicadores: clientes × fee, setups y churn esperado.</p>', ['Ver proyección', 'indicadores'], ' ini-proyeccion" data-estado="' + juicio(cash, d.proy.cash)) +
      bloque('Ingresos por categoría', dona([['Fees mensuales', c.pagado, 'fees'], ['Setups', c.setup, 'setup']], 'Cash collected'), ['Ver finanzas', 'finanzas']) + '</div>';
    var mesesD = d.meses.slice(); mesesD[4] = [mesesD[4][0], cash, mesesD[4][2]];
    h += '<div class="bloques">' + bloque('Cash collected por mes', meses(mesesD, mesesD[4][0]), ['Ver ingresos', 'finanzas']) +
      bloque('Ranking de clientes por retorno', ranking(d.cuentas.slice().sort(function (a, b) { return b.roi - a.roi; }).slice(0, 5).map(function (x) { return [x.n, x.roi, x.roi ? x.roi.toFixed(1) + 'x' : '—', x.citas + ' citas en el mes · fee ' + ({ pagado: 'pagado', pendiente: 'pendiente', vencido: 'vencido' })[x.estado]]; })), ['Ver cierres', 'bitacora']) + '</div>';
    h += '<div class="bloques">' + bloque('Alertas y accionables', alertas(d.alertas), null) + bloque('Tareas de hoy', tareas(d.tareas), ['Ver tareas', 'tareas']) + '</div>';
    h += '<div class="bloques">' + bloque('Actividad de hoy', actividad(d), ['Ver citas', 'calendario']) + '<div></div></div>';
    return h;
  }

  // ---- Finanzas con socios: pauta propia cargada a la tarjeta de un socio y transferencias del otro ----
  function pautaSocios(cfg, d) {
    var gasto = d.pautaMov.reduce(function (a, m) { return a + m[3]; }, 0);
    var parte = {}; cfg.socios.forEach(function (s) { parte[s.nombre] = gasto * s.pct / 100; });
    var puso = {}; cfg.socios.forEach(function (s) { puso[s.nombre] = 0; });
    puso[d.pagadorPauta] += gasto;
    d.transferencias.forEach(function (t) { puso[t[1]] += t[3]; puso[t[2]] -= t[3]; });
    var otro = cfg.socios.filter(function (s) { return s.nombre !== d.pagadorPauta; })[0].nombre;
    return { gasto: gasto, parte: parte, puso: puso, otro: otro, transferido: d.transferencias.reduce(function (a, t) { return a + t[3]; }, 0), saldo: Math.max(0, parte[otro] - puso[otro]) };
  }
  function finanzasSocios(cfg, d) {
    var p = pautaSocios(cfg, d), pag = d.pagadorPauta;
    var h = cabecera('Finanzas', '{per} · Ingresos, gastos y socios · USD');
    h += '<div class="grilla" style="--n:4">' +
      tarjeta({ nombre: 'Gasto en pauta propia', clave: true, valor: us(p.gasto), sub: 'Meta + YouTube · cargado a la tarjeta de ' + pag }) +
      tarjeta({ nombre: 'Parte de cada socio', valor: us(p.gasto / cfg.socios.length), sub: cfg.socios.map(function (s) { return s.nombre + ' ' + s.pct + '%'; }).join(' · ') }) +
      tarjeta({ nombre: 'Transferido por ' + p.otro, valor: us(p.transferido), sub: d.transferencias.length + ' transferencias a ' + pag, barra: { pct: pct(p.transferido, p.parte[p.otro]), estado: p.saldo ? 'cerca' : 'cumple', txt: pct(p.transferido, p.parte[p.otro]) + '% de su parte (' + us(p.parte[p.otro]) + ')' } }) +
      tarjeta({ nombre: 'Saldo ' + p.otro + ' → ' + pag, valor: us(p.saldo), ambar: p.saldo > 0, sub: p.saldo ? 'lo que falta transferir para quedar 50/50' : 'al día: cada socio puso su parte' }) +
      '</div>';
    var max = Math.max.apply(null, cfg.socios.map(function (s) { return Math.max(p.puso[s.nombre], p.parte[s.nombre]); })) || 1;
    var aportes = '<div class="e33">' + cfg.socios.map(function (s) {
      var est = p.puso[s.nombre] >= p.parte[s.nombre] - 0.5 ? 'repartido' : 'pendiente';
      return '<div class="fin-cat" data-est="' + est + '"><span class="fin-cat-n">' + esc(s.nombre) + (s.nombre === pag ? ' · paga con su tarjeta' : ' · le transfiere a ' + pag) + '</span><span class="rend-barra"><span style="width:' + Math.max(2, p.puso[s.nombre] / max * 100) + '%"></span></span><span class="fin-cat-v">' + us(p.puso[s.nombre]) + ' <small>de ' + us(p.parte[s.nombre]) + '</small></span></div>';
    }).join('') + '<p class="ini-nota">Aporte neto a la pauta del período: lo que pagó cada uno, descontando lo que se transfirieron entre ellos.</p></div>';
    var mov = '<div class="rend-scroll"><table class="rend-tabla"><thead><tr><th>Fecha</th><th>Plataforma</th><th>Campaña</th><th class="rend-num">Gasto</th></tr></thead><tbody>' +
      d.pautaMov.slice().reverse().map(function (m) { return '<tr><td>' + m[0] + '</td><td>' + esc(m[1]) + '</td><td>' + esc(m[2]) + '</td><td class="rend-num">' + us(m[3]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    var trans = '<div class="rend-scroll"><table class="rend-tabla"><thead><tr><th>Fecha</th><th>De → a</th><th>Nota</th><th class="rend-num">Monto</th></tr></thead><tbody>' +
      d.transferencias.slice().reverse().map(function (t) { return '<tr><td>' + t[0] + '</td><td>' + esc(t[1]) + ' → ' + esc(t[2]) + '</td><td>' + esc(t[4]) + '</td><td class="rend-num">' + us(t[3]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    var form = '<form class="e57" id="form-transf"><label class="e100">Monto (US$)<input class="e182" name="monto" type="number" min="1" step="1" required placeholder="' + Math.round(p.saldo || 100) + '"></label>' +
      '<label class="e101">Nota<input class="e182" name="nota" type="text" placeholder="Mi parte, semana 3"></label><button class="fin-boton" type="submit">Registrar transferencia</button></form>';
    h += '<div class="bloques">' + bloque('Aportes de cada socio a la pauta', aportes, null) + bloque('Transferencias ' + p.otro + ' → ' + pag, form + trans, null) + '</div>';
    h += bloque('Gasto de la cuenta publicitaria', mov + '<p class="ini-nota">En la fase 1 el gasto se lee solo de Meta y YouTube; las transferencias se guardan en la base de finanzas (fase 4). En esta vista de ejemplo no quedan guardadas.</p>', null);
    h += '<section class="caja ini-bloque"><div class="ini-bloque-cab"><h3 class="fin-h3">Resto de Finanzas</h3><span class="fase">Fase F4</span></div><p class="e52" style="margin:0">' + esc(MENU_INFO.finanzas[1]) + '</p></section>';
    return h;
  }

  function enConstruccion(cfg, id) {
    var item = null; cfg.menus.forEach(function (g) { g.items.forEach(function (it) { if (it[0] === id) item = it; }); });
    if (!item) { estado.menu = 'resumen'; return inicio(); }
    var info = MENU_INFO[id] || ['', ''];
    return '<header><div class="e19"><h1 class="titulo-1">' + esc(item[1]) + '</h1><span class="e30">' + esc(info[0]) + ' · ' + esc(cfg.nombre) + '</span></div></header>' +
      '<section class="caja ini-bloque"><div class="ini-bloque-cab"><h3 class="fin-h3">Qué va a mostrar</h3><span class="fase">' + esc(item[3] || 'En proceso') + '</span></div><p class="e52" style="margin:0">' + esc(info[1]) + '</p>' +
      '<button class="kpi-ir" type="button" data-ir="resumen">Volver al Inicio →</button></section>';
  }
  function inicio() { var cfg = NEGOCIOS[estado.negocio], d = DEMO[estado.negocio]; return cfg.modelo === 'comision' ? inicioComision(cfg, d) : inicioFee(cfg, d); }

  function existeMenu(id) { var hay = false; menusDe(NEGOCIOS[estado.negocio]).forEach(function (g) { g.items.forEach(function (it) { if (it[0] === id) hay = true; }); }); return hay; }
  function titulo() { var t = 'Inicio'; NEGOCIOS[estado.negocio].menus.forEach(function (g) { g.items.forEach(function (it) { if (it[0] === estado.menu) t = it[1]; }); }); return t; }
  function render() {
    if (MENU_VIEJO[estado.menu]) {  // enlace de antes de la reestructura
      var v = MENU_VIEJO[estado.menu];
      if (v[1]) guardar('suite_cuenta_' + estado.negocio, v[1] === 'propia' && !puedePropia() ? 'clientes' : v[1]);
      estado.menu = v[0];
      try { history.replaceState(null, '', '#' + v[0]); } catch (e) { /* sin historial */ }
    }
    if (SESION && !CTX[estado.negocio]) {
      var nn = estado.negocio;
      document.getElementById('principal').innerHTML = '<header><div class="e19"><h1 class="titulo-1">' + esc(titulo()) + '</h1><span class="e30">Cargando…</span></div></header>';
      cargarCtx(nn).then(function () { render(); });
      return;
    }
    var cfg = NEGOCIOS[estado.negocio];
    if (!existeMenu(estado.menu) && estado.menu !== 'resumen' || (estado.menu === 'resumen' && !menuPermitido('resumen'))) {
      var primero = menusDe(cfg)[0]; estado.menu = primero ? primero.items[0][0] : 'resumen';
    }
    document.documentElement.setAttribute('data-negocio', estado.negocio);
    var tema = document.getElementById('tema'); if (tema.getAttribute('href') !== 'temas/' + estado.negocio + '.css') tema.setAttribute('href', 'temas/' + estado.negocio + '.css');
    document.title = titulo() + ' · ' + cfg.nombre;
    lateral();
    barraCtx();
    document.getElementById('movil-titulo').textContent = titulo();
    if (window.MENUS_API_SALIR) window.MENUS_API_SALIR();
    if (SESION && window.MENUS_API && MENUS_API[estado.menu] && existeMenu(estado.menu)) {
      document.getElementById('principal').innerHTML = '<header><div class="e19"><h1 class="titulo-1">' + esc(titulo()) + '</h1><span class="e30">Cargando…</span></div></header>';
      MENUS_API[estado.menu](estado.menu, estado.negocio);
      return;
    }
    if (estado.menu === 'resumen' && SESION && !REAL[estado.negocio]) {
      document.getElementById('principal').innerHTML = '<header><div class="e19"><h1 class="titulo-1">Inicio</h1><span class="e30">Cargando…</span></div></header>';
      var n = estado.negocio;
      fetch('/api/' + n + '/resumen', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d) { DEMO[n] = d; REAL[n] = true; } else REAL[n] = 'ejemplo';
        if (estado.menu === 'resumen' && estado.negocio === n) render();
      }).catch(function () { REAL[n] = 'ejemplo'; render(); });
      return;
    }
    document.getElementById('principal').innerHTML = estado.menu === 'resumen' ? inicio() : enConstruccion(cfg, estado.menu);
    if (estado.menu === 'resumen') llenarEmbudo();
    window.dcPostRender();
  }

  // ---- Eventos ----
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null; if (!t) return;
    var b;
    if ((b = t.closest('#neg-btn'))) { var m = document.getElementById('neg-menu'), ab = m.hidden; m.hidden = !ab; b.setAttribute('aria-expanded', String(ab)); return; }
    if ((b = t.closest('.neg-op[data-negocio]'))) {
      var n = b.getAttribute('data-negocio');
      if (n !== estado.negocio) { estado.negocio = n; guardar('suite_negocio', n); SONIDO.sonar('menu'); }
      document.documentElement.classList.remove('movil-menu'); render(); return;
    }
    if (!t.closest('[data-pop]')) { var mm = document.getElementById('neg-menu'); if (mm && !mm.hidden) { mm.hidden = true; document.getElementById('neg-btn').setAttribute('aria-expanded', 'false'); } }
    if ((b = t.closest('[data-grupo]'))) { var g = b.getAttribute('data-grupo'); estado.grupos[g] = estado.grupos[g] === 0 ? 1 : 0; guardar('suite_grupos', JSON.stringify(estado.grupos)); lateral(); return; }
    if ((b = t.closest('[data-ir]'))) { location.hash = b.getAttribute('data-ir'); return; }
    if (t.closest('#salir')) { fetch('/auth/salir', { method: 'POST', headers: { 'X-CSRF': SESION.csrf }, credentials: 'same-origin' }).then(function () { location.href = '/ingresar'; }); return; }
    if (t.closest('#sonido')) { var on = SONIDO.alternar(); t.closest('#sonido').setAttribute('aria-pressed', String(on)); return; }
    if (t.closest('#plegar')) { document.documentElement.classList.toggle('lat-mini'); guardar('suite_lat_mini', document.documentElement.classList.contains('lat-mini') ? '1' : '0'); return; }
    if (t.closest('#movil-menu-btn')) { document.documentElement.classList.add('movil-menu'); return; }
    if (t.closest('.movil-velo') || t.closest('.lateral nav a')) { document.documentElement.classList.remove('movil-menu'); }
  });
  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'form-transf' || SESION) return;
    e.preventDefault();
    var f = e.target, monto = Math.round(+f.monto.value), d = DEMO[estado.negocio], cfg = NEGOCIOS[estado.negocio];
    if (!(monto > 0)) return;
    var p = pautaSocios(cfg, d);
    d.transferencias.push([HOY.getDate() + ' nov', p.otro, d.pagadorPauta, monto, f.nota.value || 'Transferencia de pauta']);
    SONIDO.sonar('listo'); render();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var mm = document.getElementById('neg-menu'); if (mm && !mm.hidden) { mm.hidden = true; document.getElementById('neg-btn').setAttribute('aria-expanded', 'false'); }
    document.documentElement.classList.remove('movil-menu');
  });
  window.addEventListener('hashchange', function () { estado.menu = (location.hash || '#resumen').slice(1); render(); window.scrollTo(0, 0); });
  // Monto en su moneda; si no es USD, con el equivalente en dólares al lado
  function plata(x, mon) {
    if (x == null) return '—';
    mon = (mon || 'USD').toUpperCase();
    if (mon === 'USD') return us(x);
    return (x < 0 ? '−' : '') + '$' + Math.round(Math.abs(x)).toLocaleString('es-CO') + ' ' + mon;
  }
  function conUsd(x, mon, usd) { return (mon || 'USD').toUpperCase() === 'USD' || x == null ? plata(x, 'USD') : plata(x, mon) + ' <span class="e12">≈ ' + us(usd || 0) + '</span>'; }
  window.SUITE = { esc: esc, us: us, plata: plata, conUsd: conUsd, tarjeta: tarjeta, opciones: opciones, secItem: secItem, secundarias: secundarias, bloque: bloque, menusDe: menusDe,
    negocio: function () { return estado.negocio; }, sesion: function () { return SESION; }, ctx: ctx, q: q, cuentas: cuentasCtx,
    // Una pantalla cambia la cuenta de arriba (p. ej. «ver solo este cliente»)
    elegirCuenta: function (c) { guardar('suite_cuenta_' + estado.negocio, String(c)); render(); },
    recargarCtx: function () { delete CTX[estado.negocio]; return cargarCtx(estado.negocio); } };
  if (leer('suite_lat_mini', '0') === '1') document.documentElement.classList.add('lat-mini');
  // Con servidor: sesión obligatoria (sin sesión va a /ingresar). Sin servidor (archivo estático): vista de ejemplo.
  fetch('/api/sesion', { credentials: 'same-origin' }).then(function (r) {
    if (r.status === 401) { location.href = '/ingresar'; return null; }
    return r.ok ? r.json() : null;
  }).then(function (s) {
    if (s) {
      SESION = s;
      if (negociosVisibles().indexOf(estado.negocio) < 0) estado.negocio = negociosVisibles()[0] || 'plastia';
    }
    render();
  }).catch(function () { render(); });
})();

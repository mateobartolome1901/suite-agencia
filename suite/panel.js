// Publicidad › Campañas: tarjetas (elegibles y ordenables por cuenta), anuncios (trazabilidad), cruce con Meta y qué cuenta
// (campañas y calendarios elegidos desde esta misma pantalla). Lee /api/<negocio>/panel y /trazabilidad con la cuenta y el
// período de la barra de arriba (window.SUITE.ctx). Usa las piezas comunes de app.js y las clases de marca.css.
(function () {
  var P = { pestana: 'resumen', filtro: 'todas', glosario: false, editar: false, fuentes: null, cuentaCfg: null, guardando: false, aviso: '' };
  var ultimo = null; // { menu, negocio, clave } que se está mostrando, para no pintar respuestas viejas
  var R = null;      // última respuesta de /panel

  function S() { return window.SUITE; }
  function esc(s) { return S().esc(s == null ? '' : s); }
  function n0(x) { return x == null ? '—' : Math.round(x).toLocaleString('en-US'); }
  function plata(x) { return x == null ? '—' : '$' + (x < 100 && x % 1 ? x.toFixed(1) : Math.round(x).toLocaleString('en-US')); }
  function pctTxt(x) { return x == null ? '—' : Math.round(x) + '%'; }
  function fechaCorta(s) { var m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']; var p = s.split('-'); return +p[2] + ' ' + m[+p[1] - 1]; }
  function vari(cambio, menosEsMejor) {
    if (cambio == null || !isFinite(cambio)) return null;
    var bueno = menosEsMejor ? cambio <= 0 : cambio >= 0;
    return [(cambio > 0 ? '+' : '−') + Math.abs(cambio).toFixed(1) + '%', bueno ? 'bien' : 'mal'];
  }
  function spark(serie) {
    var v = (serie || []).map(function (x) { return x == null ? null : +x; }), hay = v.filter(function (x) { return x != null; });
    if (hay.length < 2) return '';
    var max = Math.max.apply(null, hay), min = Math.min.apply(null, hay), rango = max - min || 1, paso = 100 / (v.length - 1), pts = [];
    v.forEach(function (x, i) { if (x != null) pts.push((i * paso).toFixed(1) + ' ' + (30 - (x - min) / rango * 26).toFixed(1)); });
    var linea = 'M' + pts.join(' L');
    return '<svg class="kpi-spark" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true"><path class="kpi-area" d="' + linea + ' L' + pts[pts.length - 1].split(' ')[0] + ' 34 L' + pts[0].split(' ')[0] + ' 34Z"/><path class="kpi-linea" d="' + linea + '"/></svg>';
  }
  function kpi(o) {
    var cls = 'kpi' + (o.clave ? ' kpi--clave' : '');
    var h = '<article class="' + cls + '"><div class="kpi-cab"><span class="kpi-nombre">' + esc(o.nombre) + '</span>' + (o.vari ? '<span class="pill var ' + o.vari[1] + '">' + o.vari[0] + '</span>' : '') + '</div>';
    h += '<div class="kpi-cuerpo"><div class="kpi-valores"><div class="kpi-valor">' + esc(o.valor) + (o.pct != null ? ' <span class="kpi-pct">' + o.pct + '</span>' : '') + '</div><div class="kpi-sub">' + esc(o.sub || '') + '</div></div>';
    if (o.meta) h += '<span class="kpi-meta" data-estado="' + o.meta[1] + '">' + esc(o.meta[0]) + '</span><span class="juego-barra" data-estado="' + o.meta[1] + '"><span style="width:' + o.meta[2] + '%"></span></span>';
    h += '</div>' + (o.serie ? spark(o.serie) : '') + '</article>';
    return h;
  }
  function contraMeta(valor, meta) {
    if (valor == null || !meta) return null;
    return ['Meta ' + Math.round(meta) + '%', valor >= meta ? 'cumple' : valor >= meta * 0.9 ? 'cerca' : 'falta', Math.max(4, Math.min(100, valor / meta * 100))];
  }
  function seccion(titulo, sub, cuerpo, derecha) {
    return '<section class="e22"><div class="e136"><div class="e19"><h2 class="titulo-2">' + esc(titulo) + '</h2>' + (sub ? '<p class="e44">' + esc(sub) + '</p>' : '') + '</div>' + (derecha || '') + '</div>' + cuerpo + '</section>';
  }
  function bloqueGraf(titulo, sub, cuerpo) {
    return '<section class="caja ini-bloque"><div class="e19"><h3 class="fin-h3">' + esc(titulo) + '</h3><span class="e12">' + esc(sub) + '</span></div>' + cuerpo + '</section>';
  }
  function punto(color) { return '<span class="punto" style="background:' + color + '"></span>'; }
  function esAdmin() { return S().sesion() && S().sesion().rol === 'admin'; }

  // ---- Catálogo de tarjetas: una sola definición por métrica (glosario del servidor) ----
  // clave -> [nombre, formato, menos es mejor, texto de abajo]
  var CAT = {
    gasto: ['Gasto', 'plata', false, function (r) { return 'campañas que cuentan · vs ' + plata(r.kpi.gasto.anterior) + ' ant.'; }],
    citas: ['Citas agendadas', 'n', false, function (r) { return 'en el calendario · ' + r.kpi.de_anuncios.valor + ' de anuncios · vs ' + n0(r.kpi.citas.anterior) + ' ant.'; }],
    costo_cita: ['Costo por cita', 'plata', true, function (r) { return 'gasto ÷ citas agendadas · vs ' + plata(r.kpi.costo_cita.anterior) + ' ant.'; }],
    de_anuncios: ['Citas de anuncios', 'n', false, function (r) { return 'el contacto trae el anuncio de origen'; }],
    agendas_meta: ['Agendas según Meta', 'n', false, function (r) { return 'para cruzar: el calendario tiene ' + r.kpi.citas.valor; }],
    leads: ['Leads', 'n', false, function (r) { return 'que reporta la plataforma · vs ' + n0(r.kpi.leads.anterior) + ' ant.'; }],
    costo_lead: ['Costo por lead', 'plata', true, function (r) { return 'gasto ÷ leads · vs ' + plata(r.kpi.costo_lead.anterior) + ' ant.'; }],
    pct_agenda: ['% de agendamiento', 'pct', false, function (r) { return 'citas agendadas ÷ leads'; }],
    del_periodo: ['Citas del período', 'n', false, function (r) { return 'por fecha de la reunión (incluye segundas reuniones)'; }],
    asistio: ['Asistieron', 'n', false, function (r) { return r.secundarias.no_asistio + ' no se presentaron · ' + r.totales.pasadas + ' ya pasaron'; }],
    pct_asistencia: ['% de asistencia', 'pct', false, function (r) { return 'asistieron ÷ citas que ya pasaron · vs ' + pctTxt(r.kpi.pct_asistencia.anterior) + ' ant.'; }],
    costo_asistente: ['Costo por asistencia', 'plata', true, function (r) { return 'gasto ÷ asistieron · vs ' + plata(r.kpi.costo_asistente.anterior) + ' ant.'; }],
    no_asistio: ['No se presentaron', 'n', true, function (r) { return 'vs ' + r.secundarias.no_asistio_ant + ' ant.'; }],
    canceladas: ['Cancelaciones', 'n', true, function (r) { return 'vs ' + r.secundarias.canceladas_ant + ' ant.'; }],
    sin_marcar: ['Sin marcar', 'n', true, function (r) { return 'ya pasaron y siguen sin estado'; }],
    clics: ['Clics', 'n', false, function (r) { return n0(r.secundarias.impresiones) + ' impresiones'; }],
    impresiones: ['Impresiones', 'n', false, function () { return 'veces que se vieron los anuncios'; }]
  };
  var CLAVES = ['costo_cita', 'costo_lead', 'pct_asistencia', 'costo_asistente'];
  function fabrica(r) {
    // Si la cuenta no capta leads (la plataforma no reporta ninguno), no aparecen las tarjetas de leads
    if (!r.kpi.leads.valor && !r.kpi.leads.anterior) return ['gasto', 'citas', 'costo_cita', 'agendas_meta', 'asistio', 'pct_asistencia', 'costo_asistente', 'sin_marcar'];
    return ['gasto', 'leads', 'costo_lead', 'citas', 'costo_cita', 'pct_agenda', 'pct_asistencia', 'costo_asistente'];
  }
  // Dónde se guarda la elección: en la cuenta elegida; para «todos los clientes», en la cuenta propia
  function dondeGuardar() {
    var c = S().ctx(), lista = S().cuentas(), propia = lista.filter(function (x) { return x.propia; })[0];
    if (c.cuentaInfo) return { cuenta: c.cuentaInfo, clave: 'campanas' };
    if (c.cuenta === 'clientes' && propia) return { cuenta: propia, clave: 'clientes.campanas' };
    return null;
  }
  function elegidas(r) {
    var d = dondeGuardar(), lista = d && d.cuenta.tarjetas && d.cuenta.tarjetas[d.clave];
    return (lista && lista.length ? lista : fabrica(r)).filter(function (k) { return CAT[k]; });
  }
  function tarjetaDe(k, r) {
    var c = CAT[k], x = r.kpi[k], v = x ? x.valor : null;
    var valor = c[1] === 'plata' ? plata(v) : c[1] === 'pct' ? pctTxt(v) : n0(v);
    var o = { nombre: c[0], valor: valor, sub: c[3](r), vari: x ? vari(x.cambio, c[2]) : null, serie: x ? x.serie : null, clave: CLAVES.indexOf(k) >= 0 };
    if (k === 'costo_cita' && v != null) {
      var obj = r.objetivo;
      o.meta = ['Objetivo ' + plata(obj) + ' · ' + (v <= obj ? '−' : '+') + plata(Math.abs(v - obj)), v <= obj ? 'cumple' : v <= obj * 1.3 ? 'cerca' : 'falta', Math.max(4, Math.min(100, obj / v * 100))];
    }
    if (k === 'pct_asistencia') o.meta = contraMeta(v, r.metas && r.metas.pct_asistencia);
    if (k === 'agendas_meta' && v != null && v !== r.kpi.citas.valor) o.sub = 'el calendario tiene ' + r.kpi.citas.valor + ' · ver el cruce por campaña';
    return kpi(o);
  }
  function editorTarjetas(r) {
    var lista = elegidas(r), resto = Object.keys(CAT).filter(function (k) { return lista.indexOf(k) < 0; });
    var filas = lista.concat(resto).map(function (k) {
      var on = lista.indexOf(k) >= 0, i = lista.indexOf(k);
      return '<div class="tj-fila"><label><input type="checkbox" data-tj-on="' + k + '"' + (on ? ' checked' : '') + '>' + esc(CAT[k][0]) + '</label>' +
        '<button type="button" data-tj-mover="' + k + '" data-tj-dir="-1" aria-label="Subir"' + (on && i > 0 ? '' : ' disabled') + '>↑</button>' +
        '<button type="button" data-tj-mover="' + k + '" data-tj-dir="1" aria-label="Bajar"' + (on && i < lista.length - 1 ? '' : ' disabled') + '>↓</button></div>';
    }).join('');
    return '<section class="caja ini-bloque"><div class="ini-bloque-cab"><h3 class="fin-h3">Tarjetas de ' + esc(S().ctx().nombreCuenta) + '</h3>' +
      '<button class="kpi-ir" type="button" data-tj-fabrica>Volver a las de fábrica</button></div><p class="e44" style="margin:0">Marcá las que querés ver y ordenalas con las flechas. Se guarda para esta cuenta.</p>' +
      '<div class="tj-editor">' + filas + '</div><div><button class="fin-boton" type="button" data-tj-listo>Listo</button></div></section>';
  }
  function guardarTarjetas(lista) {
    var d = dondeGuardar(); if (!d) return;
    var tj = Object.assign({}, d.cuenta.tarjetas || {});
    if (lista) tj[d.clave] = lista; else delete tj[d.clave];
    d.cuenta.tarjetas = tj;  // se ve al instante; el servidor lo guarda
    pintar();
    api('/cuentas/' + d.cuenta.id, 'PATCH', { tarjetas: tj }).catch(function (e) { P.aviso = 'No se pudo guardar: ' + e.message; pintar(); });
  }

  function api(ruta, metodo, cuerpo) {
    var op = { method: metodo || 'GET', credentials: 'same-origin', headers: {} };
    if (cuerpo) { op.headers['Content-Type'] = 'application/json'; op.headers['X-CSRF'] = S().sesion().csrf; op.body = JSON.stringify(cuerpo); }
    return fetch('/api/' + S().negocio() + ruta, op).then(function (resp) {
      if (resp.status === 401) { location.href = '/ingresar'; throw new Error('sin sesión'); }
      if (!resp.ok) throw new Error(resp.status === 403 ? 'No tenés permiso' : 'Error ' + resp.status);
      return resp.json();
    });
  }

  var SEM = { critico: ['Crítico', 'var(--rojo)'], atencion: ['Atención', 'var(--ambar)'], bien: ['Bien', 'var(--verde)'], sin_datos: ['Sin datos', 'var(--gris)'] };
  var VER = { escalar: ['Escalar', 'cumple'], mantener: ['Mantener', ''], revisar: ['Revisar', 'falta'], pausar: ['Pausar', 'falta'], sin_datos: ['Aprendiendo', ''] };

  function cabeza(r) {
    var c = S().ctx();
    var h = '<header><div class="e19"><h1 class="titulo-1">Campañas · ' + esc(c.nombreCuenta) + '</h1><span class="e30">' + fechaCorta(r.desde) + '–' + fechaCorta(r.hasta) +
      ' vs ' + fechaCorta(r.anterior.desde) + '–' + fechaCorta(r.anterior.hasta) + ' · ' + esc(r.embudo) + '</span></div>' +
      '<div class="cab-filtros e36"><button class="btn-sec" type="button" data-p-glosario aria-expanded="' + P.glosario + '">Glosario</button>' +
      (esAdmin() && dondeGuardar() ? '<button class="btn-sec" type="button" data-p-editar aria-expanded="' + P.editar + '">Personalizar tarjetas</button>' : '') + '</div></header>';
    var pest = [['resumen', 'Resumen'], ['anuncios', 'Anuncios'], ['meta', 'Cruce con Meta']];
    if (esAdmin() && c.cuentaInfo) pest.push(['fuentes', 'Qué cuenta']);
    h += '<div class="seg" role="group" aria-label="Vista" style="align-self:flex-start">' + pest.map(function (p) { return '<button type="button" data-p-pestana="' + p[0] + '" aria-pressed="' + (P.pestana === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</div>';
    if (P.aviso) h += '<div class="rend-alerta" data-nivel="cerca"><div class="e3"><span>' + esc(P.aviso) + '</span></div></div>';
    if (P.glosario) h += '<section class="caja ini-bloque"><div class="ini-bloque-cab"><h3 class="fin-h3">Glosario (igual en todas las pantallas)</h3></div><dl class="e33" style="margin:0">' +
      Object.keys(r.glosario).map(function (k) { return '<div><dt class="e7">' + esc(k) + '</dt><dd class="e11" style="margin:0">' + esc(r.glosario[k]) + '</dd></div>'; }).join('') + '</dl></section>';
    return h;
  }
  function avisos(r) {
    var lista = (r.avisos || []).slice();
    if (r.demo) lista.unshift('Estás viendo datos de ejemplo: el worker todavía no tiene acceso a GHL, Meta ni YouTube.');
    if (!r.cuentas_disponibles.length) lista.unshift('No hay ' + (S().ctx().propia ? 'cuenta propia' : NEGOCIOS[S().negocio()].voc.cuentas.toLowerCase()) + ' cargados para esta selección. Se agregan en Configuración › Cuentas y conexiones.');
    if (!lista.length) return '';
    return seccion('Pendientes para que los datos sean exactos', null, '<div class="caja"><ul class="e144">' + lista.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></div>');
  }

  function vistaResumen(r) {
    var voc = NEGOCIOS[S().negocio()].voc, obj = r.objetivo, h = '';
    if (P.editar) h += editorTarjetas(r);
    var lista = elegidas(r);
    h += '<div class="grilla" style="--n:4">' + lista.map(function (k) { return tarjetaDe(k, r); }).join('') + '</div>';
    h += seccion('Agenda', 'del calendario de GHL', '<div class="bloques">' + kpi({ nombre: 'Citas de hoy', clave: true, valor: n0(r.agenda.hoy), sub: r.agenda.proximos_7 + ' en los próximos 7 días' }) +
      '<article class="kpi kpi--alerta"><div class="kpi-cab"><span class="kpi-nombre">Sin marcar</span></div><div class="kpi-cuerpo"><div class="kpi-valores"><div class="kpi-valor">' + n0(r.agenda.sin_marcar) + '</div><div class="kpi-sub">citas que ya pasaron y siguen sin estado</div></div></div></article></div>',
      '<button class="kpi-ir" type="button" data-ir="citas">Ver citas →</button>');
    var v = r.veredictos;
    h += '<div class="bloques">' + seccion('Anuncios', 'qué hacer con cada anuncio en el período',
      '<div class="grilla" style="--n:3">' + kpi({ nombre: 'Para pausar', valor: String(v.pausar), sub: 'gastan sin resultados' }) + kpi({ nombre: 'Para revisar', valor: String(v.revisar), sub: 'costo alto' }) + kpi({ nombre: 'Para escalar', clave: true, valor: String(v.escalar), sub: 'costo bajo' }) + '</div>',
      '<button class="kpi-ir" type="button" data-p-pestana="anuncios">Ver anuncios →</button>') +
      '<section class="caja ini-bloque"><div class="ini-bloque-cab"><h3 class="fin-h3">Alertas</h3></div>' + (r.alertas.length ? '<ul class="rend-alertas">' + r.alertas.map(function (a) {
        return '<li class="rend-alerta" data-nivel="' + a.nivel + '"><div class="e3"><strong>' + esc(a.cuenta) + '</strong><span>' + esc(a.texto) + '</span></div></li>';
      }).join('') + '</ul>' : '<p class="vacio">Sin alertas en el período.</p>') + '</section></div>';
    // Varias cuentas: semáforo y tabla por cuenta (con un clic se elige esa cuenta arriba)
    if (r.cuentas.length > 1) {
      var sem = r.semaforo, total = 0; Object.keys(sem).forEach(function (e) { total += sem[e].length; });
      h += seccion('Semáforo de ' + voc.cuentas.toLowerCase(), total + ' ' + voc.cuentas.toLowerCase() + ' · por costo por cita (verde hasta ' + plata(obj) + ', rojo arriba de ' + plata(r.objetivo_rojo) + ')',
        '<div class="caja borde-vivo"><div class="semaforo-barra">' + Object.keys(SEM).map(function (e) { return sem[e].length ? '<span style="flex:' + sem[e].length + ';background:' + SEM[e][1] + '"></span>' : ''; }).join('') + '</div>' +
        '<div class="grilla" style="--n:4">' + Object.keys(SEM).map(function (e) {
          return '<div class="e19"><div class="e64"><strong class="e91">' + punto(SEM[e][1]) + SEM[e][0] + '</strong><strong class="e118">' + sem[e].length + '</strong></div><span class="e12">' + (sem[e].length ? esc(sem[e].join(', ')) : '—') + '</span></div>';
        }).join('') + '</div></div>');
      var filas = r.cuentas.filter(function (f) { return P.filtro === 'todas' || f.estado === P.filtro; });
      var chips = '<div class="e53" role="group" aria-label="Filtrar por estado">' + [['todas', 'Todas', 'var(--menta)']].concat(Object.keys(SEM).map(function (e) { return [e, SEM[e][0], SEM[e][1]]; })).map(function (c) {
        var n = c[0] === 'todas' ? r.cuentas.length : r.cuentas.filter(function (f) { return f.estado === c[0]; }).length;
        return '<button type="button" class="e94" data-p-filtro="' + c[0] + '" aria-pressed="' + (P.filtro === c[0]) + '">' + punto(c[2]) + c[1] + ' <span class="e12">' + n + '</span></button>';
      }).join('') + '</div>';
      var tabla = '<div class="rend-scroll"><table class="rend-tabla"><thead><tr><th>' + esc(voc.cuenta) + '</th><th class="rend-num">Gasto</th><th class="rend-num">Citas agendadas</th><th class="rend-num">Costo/cita</th><th class="rend-num">vs ant.</th><th class="rend-num">Leads</th><th class="rend-num">Asistencia</th><th class="rend-num">Sin marcar</th><th class="rend-num">Próx. 7 días</th></tr></thead><tbody>' +
        filas.map(function (f) {
          var cv = vari(f.cambio_costo_cita, true);
          return '<tr><td><button type="button" class="e91" data-p-cuenta="' + f.id + '" style="background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:0">' + punto(SEM[f.estado][1]) + '<div class="e3"><strong>' + esc(f.nombre) + '</strong><span class="e12">' + esc(f.nota) + '</span></div></button></td>' +
            '<td class="rend-num">' + plata(f.gasto || null) + '</td><td class="rend-num">' + f.citas + '</td><td class="rend-num"><strong>' + plata(f.costo_cita) + '</strong></td>' +
            '<td class="rend-num" style="color:' + (cv ? (cv[1] === 'bien' ? 'var(--verde-texto)' : 'var(--rojo-texto)') : 'var(--texto-4)') + '">' + (cv ? cv[0] : '—') + '</td><td class="rend-num">' + (f.leads ? n0(f.leads) : '—') + '</td>' +
            '<td class="rend-num">' + (f.pasadas ? pctTxt(f.pct_asistencia) + ' <span class="e12">(' + f.asistio + ' de ' + f.pasadas + ')</span>' : '—') + '</td>' +
            '<td class="rend-num"' + (f.sin_marcar ? ' style="color:var(--ambar-texto)"' : '') + '>' + f.sin_marcar + '</td><td class="rend-num">' + f.proximos_7 + '</td></tr>';
        }).join('') + (filas.length ? '' : '<tr><td colspan="9" class="e11">Nada en este estado.</td></tr>') + '</tbody></table></div>';
      h += seccion('Por ' + voc.cuenta.toLowerCase(), 'tocá una para verla sola', chips + tabla);
    }
    h += '<div class="bloques">' + bloqueGraf('Leads y citas agendadas por día', S().ctx().nombreCuenta, tendencia(r.tendencia, r.kpi.leads.valor > 0)) + '<div></div></div>';
    return h;
  }
  function tendencia(dias, conLeads) {
    if (!dias.length) return '';
    var W = 560, H = 180, max = Math.max.apply(null, dias.map(function (d) { return Math.max(conLeads ? d.leads : 0, d.citas); })) || 1, paso = dias.length > 1 ? (W - 30) / (dias.length - 1) : 0;
    function linea(k) { return dias.map(function (d, i) { return (i ? 'L' : 'M') + (30 + i * paso).toFixed(1) + ' ' + (H - 24 - d[k] / max * (H - 40)).toFixed(1); }).join(' '); }
    var cada = Math.ceil(dias.length / 7), ejes = '';
    dias.forEach(function (d, i) { if (i % cada === 0 || i === dias.length - 1) ejes += '<text x="' + (30 + i * paso).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle">' + fechaCorta(d.dia) + '</text>'; });
    return '<div class="e64"><span></span><span class="e12">' + (conLeads ? punto('var(--menta)') + 'Leads &nbsp; ' : '') + punto('var(--serie-2)') + 'Citas agendadas</span></div>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto" role="img" aria-label="Citas por día">' +
      '<g fill="var(--texto-4)" font-size="11">' + ejes + '<text x="0" y="20">' + max + '</text><text x="0" y="' + (H - 24) + '">0</text></g>' +
      '<line x1="30" x2="' + W + '" y1="' + (H - 24) + '" y2="' + (H - 24) + '" stroke="var(--linea)"/>' +
      (conLeads ? '<path d="' + linea('leads') + '" fill="none" stroke="var(--menta)" stroke-width="2" stroke-linejoin="round"/>' : '') +
      '<path d="' + linea('citas') + '" fill="none" stroke="var(--serie-2)" stroke-width="2" stroke-linejoin="round"/></svg>';
  }

  function vistaMeta(r) {
    var filas = r.por_campana || [], tg = 0, tc = 0, tm = 0;
    filas.forEach(function (f) { tg += f.gasto; tc += f.citas; tm += f.agendas_meta; });
    var tabla = '<div class="rend-scroll"><table class="rend-tabla"><thead><tr><th>Campaña</th><th class="rend-num">Gasto</th><th class="rend-num">Citas agendadas de anuncios</th><th class="rend-num">Agendas según Meta</th><th class="rend-num">Costo por cita</th></tr></thead><tbody>' +
      filas.map(function (f) { return '<tr><td><strong>' + esc(f.campana) + '</strong></td><td class="rend-num">' + plata(f.gasto) + '</td><td class="rend-num">' + f.citas + '</td><td class="rend-num">' + f.agendas_meta + '</td><td class="rend-num"><strong>' + plata(f.costo_cita) + '</strong></td></tr>'; }).join('') +
      (filas.length ? '<tr><td><strong>Total</strong></td><td class="rend-num"><strong>' + plata(tg) + '</strong></td><td class="rend-num"><strong>' + tc + '</strong></td><td class="rend-num"><strong>' + tm + '</strong></td><td class="rend-num"><strong>' + plata(tc ? tg / tc : null) + '</strong></td></tr>' : '<tr><td colspan="5" class="e11">Sin campañas con gasto en el período.</td></tr>') + '</tbody></table></div>';
    var k = r.kpi, sin = k.citas.valor - k.de_anuncios.valor;
    var nota = 'Calendario: ' + k.citas.valor + ' citas agendadas en el período (' + k.de_anuncios.valor + ' de anuncios' + (sin ? ', ' + sin + ' sin anuncio de origen' : '') + '). Meta: ' + k.agendas_meta.valor + ' agendas. ' +
      'La diferencia suele ser: contactos que agendaron dos veces (acá cuentan una), citas que Meta atribuye a otro día, o citas cuyo contacto no trae el anuncio.';
    return seccion('Cruce con Meta', 'el gasto es el mismo que muestra el Administrador de anuncios para estas campañas y fechas', '<div class="caja">' + tabla + '<p class="ini-nota">' + esc(nota) + '</p></div>');
  }

  function vistaAnuncios(t) {
    var cfg = NEGOCIOS[S().negocio()];
    var cuerpo = '<p class="e44">' + (t.una_cuenta ? 'todos los anuncios de esta cuenta' : t.cuentas_disponibles.length + ' ' + cfg.voc.cuentas.toLowerCase() + ': solo anuncios para pausar, revisar o escalar · elegí una sola cuenta arriba para ver todos') + '</p>';
    if (t.mejor || t.mas_cara) {
      cuerpo += '<div class="bloques">';
      if (t.mejor) cuerpo += '<div class="rend-alerta" style="border-color:var(--verde-borde);background:var(--verde-fondo)"><div class="e3"><strong style="color:var(--verde-texto)">Mejor anuncio · ' + esc(t.mejor.cuenta) + '</strong><span>"' + esc(t.mejor.anuncio) + '" trajo ' + t.mejor.citas + ' citas a ' + plata(t.mejor.costo_cita) + ' cada una.</span></div></div>';
      if (t.mas_cara) cuerpo += '<div class="rend-alerta" data-nivel="cerca"><div class="e3"><strong>Cita más cara · ' + esc(t.mas_cara.cuenta) + '</strong><span>"' + esc(t.mas_cara.anuncio) + '" saca citas a ' + plata(t.mas_cara.costo_cita) + ' (' + t.mas_cara.citas + ' citas con ' + plata(t.mas_cara.gasto) + ').</span></div></div>';
      cuerpo += '</div>';
    }
    var conLeads = t.anuncios.some(function (a) { return a.leads; });
    cuerpo += '<div class="rend-scroll"><table class="rend-tabla"><thead><tr><th>Anuncio</th><th class="rend-num">Gasto</th>' + (conLeads ? '<th class="rend-num">Leads</th>' : '') + '<th class="rend-num">Citas agendadas</th><th class="rend-num">Según Meta</th>' + (conLeads ? '<th class="rend-num">Costo/lead</th>' : '') + '<th class="rend-num">Costo/cita</th><th>Qué hacer</th></tr></thead><tbody>' +
      t.anuncios.map(function (a) {
        var v = VER[a.veredicto];
        return '<tr><td><div class="e3"><strong>' + esc(a.anuncio) + '</strong><span class="e12">' + esc(a.cuenta) + ' · ' + esc(a.campana) + ' · ' + (a.plataforma === 'youtube' ? 'YouTube' : 'Meta') + '</span></div></td>' +
          '<td class="rend-num">' + plata(a.gasto) + '</td>' + (conLeads ? '<td class="rend-num">' + n0(a.leads) + '</td>' : '') + '<td class="rend-num"><strong>' + a.citas + '</strong></td><td class="rend-num">' + (a.agendas_meta || 0) + '</td>' +
          (conLeads ? '<td class="rend-num e30">' + plata(a.costo_lead) + '</td>' : '') + '<td class="rend-num"><strong>' + plata(a.costo_cita) + '</strong></td><td><span class="rend-estado" data-estado="' + v[1] + '">' + v[0] + '</span></td></tr>';
      }).join('') + (t.anuncios.length ? '' : '<tr><td colspan="8" class="e11">Ningún anuncio para mostrar en el período.</td></tr>') + '</tbody></table></div>';
    cuerpo += '<p class="ini-nota">El cruce es por ID del anuncio (o campaña + nombre del anuncio si GHL no lo trae); las copias con el mismo nombre dentro de una campaña se suman. ' + t.sin_anuncio + ' citas del período no traen el anuncio de origen.</p>';
    return '<section class="caja ini-bloque"><div class="e19"><h2 class="titulo-2">Qué anuncios traen citas</h2></div>' + cuerpo + '</section>';
  }

  // ---- Qué cuenta: campañas y calendarios de esta cuenta, elegidos acá mismo ----
  var TIPOS = [['calificacion', 'Llamada de venta / evaluación'], ['principal', 'Cita principal'], ['entrada', 'Primer contacto']];
  function vistaFuentes() {
    var f = P.fuentes, cu = P.cuentaCfg, c = S().ctx();
    if (!f || !cu) return '<section class="caja ini-bloque"><p class="vacio">Leyendo campañas de Meta y calendarios de GHL…</p></section>';
    var pasoCuenta = c.propia ? 'calificacion' : 'principal';
    var elegC = {}; (cu.campanas || []).forEach(function (x) { elegC[x.id] = 1; });
    var pref = (cu.campanas_prefijos && cu.campanas_prefijos.length ? cu.campanas_prefijos : (cu.prefijos_fabrica || []));
    function auto(nombre) { var n = (nombre || '').toLowerCase(); return pref.some(function (p) { return p && n.indexOf(p.toLowerCase()) === 0; }); }
    var camp = f.campanas.slice().sort(function (a, b) { return (b.estado === 'ACTIVE') - (a.estado === 'ACTIVE') || a.nombre.localeCompare(b.nombre); });
    var h = '<section class="caja ini-bloque"><div class="ini-bloque-cab"><h3 class="fin-h3">Campañas que cuentan · ' + esc(cu.nombre) + '</h3></div>' +
      '<p class="e44" style="margin:0">Cuentan las que marques y, solas, las que empiezan con alguno de estos comienzos de nombre (separados por coma). Si no marcás ninguna y no hay comienzos, cuentan todas las de la cuenta publicitaria.</p>' +
      '<label class="e100">Comienzan con<input class="e182" id="fu-prefijos" type="text" value="' + esc(pref.join(', ')) + '" placeholder="TPA, RMA | Top Producer"></label>' +
      '<div class="fu-lista">' + (camp.length ? camp.map(function (x) {
        var a = auto(x.nombre);
        return '<label class="fu-fila"' + (a ? ' data-auto' : '') + '><input type="checkbox" data-fu-camp="' + esc(x.id) + '" data-nombre="' + esc(x.nombre) + '"' + (elegC[x.id] ? ' checked' : '') + '>' +
          '<span><strong>' + esc(x.nombre) + '</strong> <span class="e12">' + esc(x.estado === 'ACTIVE' ? 'activa' : (x.estado || '').toLowerCase()) + (a ? ' · cuenta sola por el nombre' : '') + '</span></span></label>';
      }).join('') : '<p class="vacio">No se pudieron leer campañas de Meta para esta cuenta.</p>') + '</div></section>';
    var elegK = {}; (cu.calendarios || []).forEach(function (x) { elegK[x.id] = x.tipo; });
    h += '<section class="caja ini-bloque"><div class="ini-bloque-cab"><h3 class="fin-h3">Calendarios de GHL que cuentan</h3></div>' +
      '<p class="e44" style="margin:0">Marcá todos los calendarios donde se agendan las ' + (c.propia ? 'llamadas de venta' : 'citas') + ' de esta cuenta (cada embudo puede usar uno distinto). ' +
      (c.propia ? 'Para nuestra empresa cuentan los de tipo «Llamada de venta».' : 'Para los clientes cuentan los de tipo «Cita principal».') + '</p>' +
      '<div class="fu-lista">' + (f.calendarios.length ? f.calendarios.map(function (x) {
        var t = elegK[x.id];
        return '<div class="fu-fila"><input type="checkbox" id="fu-k-' + esc(x.id) + '" data-fu-cal="' + esc(x.id) + '" data-nombre="' + esc(x.nombre) + '"' + (t ? ' checked' : '') + '>' +
          '<label for="fu-k-' + esc(x.id) + '"><strong>' + esc(x.nombre) + '</strong>' + (x.activo ? '' : ' <span class="e12">inactivo</span>') + '</label>' +
          '<select data-fu-tipo="' + esc(x.id) + '" aria-label="Tipo de cita">' + TIPOS.map(function (o) { return '<option value="' + o[0] + '"' + ((t || pasoCuenta) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>';
      }).join('') : '<p class="vacio">No se pudieron leer calendarios de GHL para esta cuenta.</p>') + '</div></section>';
    if (f.avisos && f.avisos.length) h += '<div class="caja"><ul class="e144">' + f.avisos.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></div>';
    h += '<div><button class="fin-boton" type="button" data-fu-guardar' + (P.guardando ? ' disabled' : '') + '>' + (P.guardando ? 'Guardando…' : 'Guardar y actualizar los números') + '</button></div>';
    return h;
  }
  function cargarFuentes() {
    var c = S().ctx(); if (!c.cuentaInfo) return;
    var id = c.cuentaInfo.id; P.fuentes = null; P.cuentaCfg = null;
    Promise.all([api('/cuentas/' + id + '/fuentes'), api('/cuentas')]).then(function (x) {
      if (S().ctx().cuentaInfo && S().ctx().cuentaInfo.id === id) {
        P.fuentes = x[0]; P.cuentaCfg = x[1].filter(function (k) { return k.id === id; })[0] || null;
        pintar();
      }
    }).catch(function (e) { P.aviso = 'No se pudieron leer las fuentes: ' + e.message; pintar(); });
  }
  function guardarFuentes() {
    var c = S().ctx(), id = c.cuentaInfo.id, pr = document.getElementById('fu-prefijos');
    var campanas = [].map.call(document.querySelectorAll('[data-fu-camp]:checked'), function (x) { return { id: x.getAttribute('data-fu-camp'), nombre: x.getAttribute('data-nombre') }; });
    var cals = [].map.call(document.querySelectorAll('[data-fu-cal]:checked'), function (x) {
      var k = x.getAttribute('data-fu-cal'), sel = document.querySelector('[data-fu-tipo="' + k + '"]');
      return { id: k, nombre: x.getAttribute('data-nombre'), tipo: sel ? sel.value : 'principal' };
    });
    var prefijos = (pr ? pr.value : '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    P.guardando = true; pintar();
    api('/cuentas/' + id, 'PATCH', { campanas: campanas, calendarios: cals, campanas_prefijos: prefijos })
      .then(function () { return api('/actualizar', 'POST', {}); })
      .then(function () {
        P.guardando = false; P.aviso = 'Guardado. Leyendo GHL y Meta de nuevo: en uno o dos minutos los números se actualizan solos.';
        P.pestana = 'resumen'; mostrar(ultimo.menu, ultimo.negocio);
        setTimeout(function () { if (ultimo) { P.aviso = ''; mostrar(ultimo.menu, ultimo.negocio); } }, 90000);
      })
      .catch(function (e) { P.guardando = false; P.aviso = 'No se pudo guardar: ' + e.message; pintar(); });
  }

  var T = null; // trazabilidad
  function pintar() {
    if (!R || !ultimo) return;
    var h = cabeza(R);
    if (P.pestana === 'anuncios') h += T ? vistaAnuncios(T) : '<p class="vacio">Cargando anuncios…</p>';
    else if (P.pestana === 'meta') h += vistaMeta(R);
    else if (P.pestana === 'fuentes') h += vistaFuentes();
    else h += vistaResumen(R);
    h += avisos(R);
    document.getElementById('principal').innerHTML = h;
    window.dcPostRender();
  }

  function mostrar(menu, negocio) {
    var clave = S().q();
    if (!ultimo || ultimo.negocio !== negocio || ultimo.clave !== clave) { T = null; P.fuentes = null; P.cuentaCfg = null; if (ultimo && ultimo.clave !== clave && P.pestana === 'fuentes' && !S().ctx().cuentaInfo) P.pestana = 'resumen'; }
    ultimo = { menu: menu, negocio: negocio, clave: clave };
    var principal = document.getElementById('principal');
    fetch('/api/' + negocio + '/panel' + clave, { credentials: 'same-origin' }).then(function (resp) {
      if (resp.status === 401) { location.href = '/ingresar'; throw new Error('sin sesión'); }
      if (!resp.ok) throw new Error(resp.status === 403 ? 'No tenés permiso para ver esta cuenta' : 'Error ' + resp.status);
      return resp.json();
    }).then(function (r) {
      if (!ultimo || ultimo.clave !== clave || ultimo.negocio !== negocio) return;
      R = r; pintar();
      if (P.pestana === 'anuncios' && !T) cargarTraz();
      if (P.pestana === 'fuentes' && !P.fuentes) cargarFuentes();
    }).catch(function (e) {
      if (!ultimo || ultimo.clave !== clave) return;
      principal.innerHTML = '<header><div class="e19"><h1 class="titulo-1">Campañas</h1></div></header><section class="caja ini-bloque"><h3 class="fin-h3">No se pudieron cargar los datos</h3><p class="e52" style="margin:0">' + esc(e.message) + '</p></section>';
    });
  }
  function cargarTraz() {
    var clave = ultimo.clave;
    fetch('/api/' + ultimo.negocio + '/trazabilidad' + clave, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (t) { if (ultimo && ultimo.clave === clave) { T = t || { anuncios: [], sin_anuncio: 0, cuentas_disponibles: [] }; pintar(); } });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null; if (!t || !ultimo || !R) return;
    var b;
    if ((b = t.closest('[data-p-pestana]'))) {
      P.pestana = b.getAttribute('data-p-pestana'); pintar();
      if (P.pestana === 'anuncios' && !T) cargarTraz();
      if (P.pestana === 'fuentes' && !P.fuentes) cargarFuentes();
      return;
    }
    if ((b = t.closest('[data-p-filtro]'))) { P.filtro = b.getAttribute('data-p-filtro'); pintar(); return; }
    if (t.closest('[data-p-glosario]')) { P.glosario = !P.glosario; pintar(); return; }
    if (t.closest('[data-p-editar]')) { P.editar = !P.editar; P.pestana = 'resumen'; pintar(); return; }
    if (t.closest('[data-tj-listo]')) { P.editar = false; pintar(); return; }
    if (t.closest('[data-tj-fabrica]')) { guardarTarjetas(null); return; }
    if ((b = t.closest('[data-tj-mover]'))) {
      var lista = elegidas(R).slice(), k = b.getAttribute('data-tj-mover'), i = lista.indexOf(k), j = i + (+b.getAttribute('data-tj-dir'));
      if (i < 0 || j < 0 || j >= lista.length) return;
      lista[i] = lista[j]; lista[j] = k; guardarTarjetas(lista); return;
    }
    if ((b = t.closest('[data-p-cuenta]'))) { S().elegirCuenta(b.getAttribute('data-p-cuenta')); return; }
    if (t.closest('[data-fu-guardar]')) { guardarFuentes(); return; }
  });
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || !ultimo || !R) return;
    if (t.hasAttribute && t.hasAttribute('data-tj-on')) {
      var lista = elegidas(R).slice(), k = t.getAttribute('data-tj-on');
      if (t.checked && lista.indexOf(k) < 0) lista.push(k);
      if (!t.checked) lista = lista.filter(function (x) { return x !== k; });
      if (lista.length) guardarTarjetas(lista);
    }
  });

  window.MENUS_API = Object.assign(window.MENUS_API || {}, { campanas: mostrar });
  var salir = window.MENUS_API_SALIR;
  window.MENUS_API_SALIR = function () { ultimo = null; R = null; T = null; P.filtro = 'todas'; P.editar = false; P.aviso = P.guardando ? P.aviso : ''; if (salir) salir(); };
})();

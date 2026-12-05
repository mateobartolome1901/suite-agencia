"""Reparto entre socios con reglas por período (configurables, sin casos especiales en el código).

Cada regla dice, para los cierres hechos entre «desde» y «hasta»:
- socios y porcentajes (y excepciones por producto),
- quién adelanta la pauta (se le devuelve primero) y a quién le entran los cobros,
- el modo:
  · por_cierre: cada cierre trae su pauta (la del tramo que lo trajo, editable). De cada pago del cierre primero se
    devuelve esa pauta a quien la puso y el resto se reparte con los porcentajes.
  · semanal: semanas de lunes a domingo. Cobrado − pauta de la semana − costos − arrastre negativo → porcentajes.
    Primero se devuelve lo adelantado (pauta, costos, arrastre); si no alcanza, lo que falta pasa a la semana siguiente.
Los cobros siguen la regla de la fecha de su cierre (una cuota que entra hoy de un cierre viejo usa la regla vieja).
Cobros sin cierre, ingresos y gastos sueltos siguen la regla de su fecha.

Saldo: a cada socio le corresponde lo que recupera (lo que adelantó y ya se devolvió) + su ganancia; ya recibió los
cobros que le entraron más las transferencias netas. La diferencia es lo que falta transferir.
"""
import datetime as dt

from sqlalchemy import select

from . import db, dinero

MODOS = ('por_cierre', 'semanal')


def reglas_de(motor, negocio):
    t = db.reglas_reparto
    with motor.connect() as c:
        return [dict(f._mapping) for f in c.execute(select(t).where(t.c.negocio == negocio, t.c.activo.is_(True)).order_by(t.c.desde, t.c.id))]


def regla_publica(r):
    return {'id': r['id'], 'nombre': r['nombre'], 'desde': r['desde'].isoformat(), 'hasta': r['hasta'].isoformat() if r['hasta'] else None,
            'modo': r['modo'], 'socios': r['socios'] or [], 'por_producto': r['por_producto'] or {}, 'pone_pauta': r['pone_pauta'],
            'cobra': r['cobra'], 'estado': r['estado'] or 'vigente', 'nota': r['nota'] or ''}


def nombres_socios(reglas, cfg):
    vistos = []
    for r in reglas:
        for n, _ in r['socios'] or []:
            if n not in vistos:
                vistos.append(n)
    for n, _ in cfg.get('socios') or []:
        if n not in vistos:
            vistos.append(n)
    return vistos


def _regla(reglas, fecha):
    for r in reversed(reglas):
        if r['desde'] <= fecha and (not r['hasta'] or fecha <= r['hasta']):
            return r
    return None


def _pcts(r, producto_id=None):
    p = (r['por_producto'] or {}).get(str(producto_id)) if producto_id else None
    return p or r['socios'] or []


def _sumar(a, b, k=1.0):
    for s, v in b.items():
        if s:
            a[s] = a.get(s, 0.0) + v * k


def _repartir(monto, pcts):
    return {s: monto * p / 100 for s, p in pcts}


def liquidar(motor, negocio, hoy, cfg):
    """Todas las líneas desde la primera regla hasta hoy. Cada línea: fecha, tipo, detalle, cobrado, adelantos,
    recupera {socio: monto}, reparte {socio: monto}, regla."""
    reglas = reglas_de(motor, negocio)
    if not reglas:
        return {'reglas': [], 'lineas': [], 'socios': nombres_socios([], cfg), 'totales': {}, 'pendiente_pauta': 0}
    t = dinero.tasas_de(motor, negocio)
    nombres = {c['id']: c['nombre'] for c in db.cuentas_de(motor, negocio, solo_activas=False)}
    inicio = reglas[0]['desde']
    with motor.connect() as c:
        cierres = {f.id: dict(f._mapping) for f in c.execute(select(db.cierres).where(db.cierres.c.negocio == negocio, db.cierres.c.activo.is_(True)))}
    cobros = [x for x in dinero.cobros_de(motor, negocio) if x['pagado'] and inicio <= x['pagado'] <= hoy]
    movs = dinero.movimientos_de(motor, negocio, inicio, hoy)
    _, pauta_filas = dinero.pauta_propia(motor, negocio, inicio, hoy)
    lineas = []
    semanas = {}  # (regla_id, lunes) -> acumulado de la semana

    def semana(r, fecha):
        lunes = fecha - dt.timedelta(days=fecha.weekday())
        k = (r['id'], lunes)
        if k not in semanas:
            semanas[k] = {'regla': r, 'lunes': lunes, 'cobrado': 0.0, 'cobros': [], 'adelantos': {}, 'pauta': 0.0, 'costos': 0.0}
        return semanas[k]

    # 1) cobros
    pauta_restante = {}
    for x in sorted(cobros, key=lambda x: (x['pagado'], x['id'])):
        ci = cierres.get(x['cierre_id']) if x.get('cierre_id') else None
        r = _regla(reglas, ci['fecha'] if ci else x['pagado'])
        if not r:
            continue
        monto = dinero.monedas.a_usd(x['monto'], x['moneda'], t)
        det = nombres.get(x['cuenta_id'], '—') + ' · ' + (x['nota'] or x['concepto'])
        if r['modo'] == 'semanal':
            w = semana(r, x['pagado'])
            w['cobrado'] += monto
            w['cobros'].append(det)
            continue
        recupera = {}
        if ci and ci.get('pauta') and r['pone_pauta']:
            resto = pauta_restante.setdefault(ci['id'], ci['pauta'])
            vuelve = min(resto, monto)
            if vuelve > 0:
                recupera[r['pone_pauta']] = vuelve
                pauta_restante[ci['id']] = resto - vuelve
        ganancia = monto - sum(recupera.values())
        lineas.append({'fecha': x['pagado'].isoformat(), 'tipo': 'cobro', 'detalle': det, 'cobrado': monto, 'cobra': r['cobra'],
                       'adelantos': sum(recupera.values()), 'recupera': recupera,
                       'reparte': _repartir(ganancia, _pcts(r, ci['producto_id'] if ci else None)), 'regla': r['nombre'], 'regla_id': r['id']})

    # 2) ingresos y gastos sueltos
    for m in movs:
        r = _regla(reglas, m['fecha'])
        if not r or m['tipo'] == 'transferencia':
            continue
        monto = dinero.monedas.a_usd(m['monto'], m['moneda'], t)
        quien = (m['socio'] or r['cobra']) if m['tipo'] == 'ingreso' else (m['socio'] or r['pone_pauta'])
        det = (m['concepto'] or m['categoria'] or m['tipo']) + (' · ' + nombres[m['cuenta_id']] if m.get('cuenta_id') in nombres else '')
        if r['modo'] == 'semanal':
            w = semana(r, m['fecha'])
            if m['tipo'] == 'ingreso':
                w['cobrado'] += monto
                w['cobros'].append(det)
            else:
                w['costos'] += monto
                _sumar(w['adelantos'], {quien: monto})
            continue
        if m['tipo'] == 'ingreso':
            lineas.append({'fecha': m['fecha'].isoformat(), 'tipo': 'ingreso', 'detalle': det, 'cobrado': monto, 'cobra': quien,
                           'adelantos': 0.0, 'recupera': {}, 'reparte': _repartir(monto, _pcts(r)), 'regla': r['nombre'], 'regla_id': r['id']})
        else:
            lineas.append({'fecha': m['fecha'].isoformat(), 'tipo': 'gasto', 'detalle': det, 'cobrado': 0.0, 'cobra': None,
                           'adelantos': monto, 'recupera': {quien: monto} if quien else {}, 'reparte': _repartir(-monto, _pcts(r)), 'regla': r['nombre'], 'regla_id': r['id']})

    # 3) pauta de las reglas semanales (la de las reglas por cierre va en cada cierre)
    for f in pauta_filas:
        fecha = dt.date.fromisoformat(f[0])
        r = _regla(reglas, fecha)
        if r and r['modo'] == 'semanal':
            w = semana(r, fecha)
            w['pauta'] += f[3]
            if r['pone_pauta']:
                _sumar(w['adelantos'], {r['pone_pauta']: f[3]})

    # 4) cerrar las semanas en orden, con arrastre por regla
    arrastre = {}
    for k in sorted(semanas, key=lambda k: (k[1], k[0])):
        w = semanas[k]
        r = w['regla']
        adel = dict(w['adelantos'])
        _sumar(adel, arrastre.get(r['id'], {}))
        total_adel = sum(adel.values())
        domingo = w['lunes'] + dt.timedelta(days=6)
        en_curso = domingo >= hoy
        if w['cobrado'] >= total_adel:
            recupera, ganancia, queda = adel, w['cobrado'] - total_adel, {}
        else:
            k_ = w['cobrado'] / total_adel if total_adel else 0
            recupera = {s: v * k_ for s, v in adel.items()}
            ganancia, queda = 0.0, {s: v * (1 - k_) for s, v in adel.items()}
        arrastre[r['id']] = queda
        lineas.append({'fecha': max(w['lunes'], r['desde']).isoformat(), 'hasta': min(domingo, hoy).isoformat(), 'tipo': 'semana',
                       'detalle': 'Semana del %s al %s%s' % (max(w['lunes'], r['desde']).strftime('%d/%m'), domingo.strftime('%d/%m'), ' (en curso)' if en_curso else ''),
                       'liquida': (domingo + dt.timedelta(days=1)).isoformat(), 'en_curso': en_curso,
                       'cobrado': w['cobrado'], 'cobra': r['cobra'], 'pauta': w['pauta'], 'costos': w['costos'],
                       'arrastre_anterior': total_adel - w['pauta'] - w['costos'], 'adelantos': total_adel,
                       'recupera': recupera, 'reparte': _repartir(ganancia, _pcts(r)), 'arrastre': sum(queda.values()),
                       'cobros': w['cobros'], 'regla': r['nombre'], 'regla_id': r['id']})
    lineas.sort(key=lambda l: (l['fecha'], l['tipo'] != 'semana'))

    # 5) totales y saldo entre socios
    socios = nombres_socios(reglas, cfg)
    corresponde = {s: 0.0 for s in socios}
    recibio = {s: 0.0 for s in socios}
    for l in lineas:
        _sumar(corresponde, l['recupera'])
        _sumar(corresponde, l['reparte'])
        if l['cobrado'] and l.get('cobra'):  # sin «cobra» definido no se sabe quién tiene la plata
            _sumar(recibio, {l['cobra']: l['cobrado']})
    transferencias = []
    for m in movs:
        if m['tipo'] == 'transferencia':
            v = dinero.monedas.a_usd(m['monto'], m['moneda'], t)
            _sumar(recibio, {m['socio']: -v, m['socio_destino']: v})
            transferencias.append({'fecha': m['fecha'].isoformat(), 'de': m['socio'], 'a': m['socio_destino'], 'monto': v, 'nota': m['concepto'] or ''})
    saldo = {s: corresponde.get(s, 0) - recibio.get(s, 0) for s in socios}
    # pauta de cierres todavía sin devolver (cierres por cobrar)
    pend = sum(ci['pauta'] or 0 for ci in cierres.values() if (_regla(reglas, ci['fecha']) or {}).get('modo') == 'por_cierre') - \
        sum(sum(l['recupera'].values()) for l in lineas if l['tipo'] == 'cobro')
    return {'reglas': [regla_publica(r) for r in reglas], 'lineas': lineas, 'socios': socios,
            'totales': {'corresponde': corresponde, 'recibio': recibio, 'saldo': saldo,
                        'cobrado': sum(l['cobrado'] for l in lineas)},
            'transferencias': transferencias, 'pendiente_pauta': max(0.0, pend), 'arrastre': {k: sum(v.values()) for k, v in arrastre.items()}}


def por_cobrar(motor, negocio, hoy, cfg, reglas=None):
    """Cómo se repartirían los cobros pendientes (cuotas y fees), con la regla de su cierre. Orientativo."""
    reglas = reglas if reglas is not None else reglas_de(motor, negocio)
    if not reglas:
        return []
    nombres = {c['id']: c['nombre'] for c in db.cuentas_de(motor, negocio, solo_activas=False)}
    t = dinero.tasas_de(motor, negocio)
    with motor.connect() as c:
        cierres = {f.id: dict(f._mapping) for f in c.execute(select(db.cierres).where(db.cierres.c.negocio == negocio, db.cierres.c.activo.is_(True)))}
    filas = []
    for x in dinero.cobros_de(motor, negocio):
        if x['pagado'] or x['concepto'] != 'cuota':
            continue
        ci = cierres.get(x.get('cierre_id'))
        r = _regla(reglas, ci['fecha'] if ci else (x['vence'] or hoy))
        if not r:
            continue
        monto = dinero.monedas.a_usd(x['monto'], x['moneda'], t)
        filas.append({'vence': x['vence'].isoformat() if x['vence'] else None, 'detalle': nombres.get(x['cuenta_id'], '—') + ' · ' + (x['nota'] or ''),
                      'monto': monto, 'regla': r['nombre'], 'modo': r['modo'],
                      'reparte': _repartir(monto, _pcts(r, ci['producto_id'] if ci else None)) if r['modo'] == 'por_cierre' else None})
    return sorted(filas, key=lambda f: f['vence'] or '')

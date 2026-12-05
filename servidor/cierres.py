"""Productos y cierres.

- Productos: catálogo por negocio (precio, fee mensual opcional, duración, planes de cuotas). Se siembra una vez
  desde config y después se edita en la suite.
- Cierre: cliente + producto con montos acordados. Genera sus cobros: una cuota por cada pago del plan y, si tiene
  fee, un fee por mes desde fee_desde. Un cliente cuenta como cerrado recién cuando paga la primera cuota.
"""
import datetime as dt

from sqlalchemy import insert, select, update

from . import db
from .config import NEGOCIOS


def sumar_meses(d, n):
    m = d.month - 1 + n
    a, m = d.year + m // 12, m % 12 + 1
    return dt.date(a, m, min(d.day, 28))


# ---------- Productos ----------

def sembrar_productos(motor, negocio):
    t = db.productos
    with motor.begin() as c:
        if c.execute(select(t.c.id).where(t.c.negocio == negocio)).first():
            return
        for i, p in enumerate(NEGOCIOS[negocio].get('productos') or []):
            c.execute(insert(t).values(negocio=negocio, nombre=p['nombre'], precio=p['precio'], fee=p.get('fee'),
                                       fee_desde_mes=p.get('fee_desde_mes', 2), duracion_meses=p.get('duracion_meses'),
                                       planes=p.get('planes') or [], orden=i, activo=True))


def productos_de(motor, negocio, todos=False):
    sembrar_productos(motor, negocio)
    t = db.productos
    q = select(t).where(t.c.negocio == negocio)
    if not todos:
        q = q.where(t.c.activo.is_(True))
    with motor.connect() as c:
        return [dict(f._mapping) for f in c.execute(q.order_by(t.c.orden, t.c.id))]


def producto_publico(p):
    return {'id': p['id'], 'nombre': p['nombre'], 'precio': p['precio'], 'fee': p['fee'], 'fee_desde_mes': p['fee_desde_mes'] or 2,
            'duracion_meses': p['duracion_meses'], 'planes': p['planes'] or [], 'activo': bool(p['activo']),
            'tipo': 'suscripcion' if p['fee'] else 'unico'}


def validar_planes(planes):
    """[{nombre, cuotas: [{pct, dias}]}]: cada plan suma 100%."""
    if not isinstance(planes, list) or len(planes) > 12:
        return None
    limpio = []
    for p in planes:
        if not isinstance(p, dict) or not str(p.get('nombre') or '').strip():
            return None
        cuotas = p.get('cuotas')
        if not isinstance(cuotas, list) or not 1 <= len(cuotas) <= 36:
            return None
        cs = []
        for x in cuotas:
            try:
                pct, dias = float(x['pct']), int(x['dias'])
            except (KeyError, TypeError, ValueError):
                return None
            if pct <= 0 or dias < 0 or dias > 2000:
                return None
            cs.append({'pct': pct, 'dias': dias})
        if abs(sum(x['pct'] for x in cs) - 100) > 0.5:
            return None
        limpio.append({'nombre': str(p['nombre']).strip()[:80], 'cuotas': cs})
    return limpio


# ---------- Cierres ----------

def cierres_de(motor, negocio, cuenta_ids=None):
    t = db.cierres
    q = select(t).where(t.c.negocio == negocio, t.c.activo.is_(True))
    if cuenta_ids is not None:
        q = q.where(t.c.cuenta_id.in_(list(cuenta_ids) or [-1]))
    with motor.connect() as c:
        return [dict(f._mapping) for f in c.execute(q.order_by(t.c.fecha.desc(), t.c.id.desc()))]


def crear_cierre(motor, negocio, d, cuotas, quien):
    """d: cuenta_id, producto_id, producto, fecha, precio, fee, fee_desde, fin, modalidad, pauta, nota.
    cuotas: [{monto, vence, pagado}]. Devuelve el id."""
    with motor.begin() as c:
        cid = c.execute(insert(db.cierres).values(negocio=negocio, quien=quien, activo=True, **d)).inserted_primary_key[0]
        n = len(cuotas)
        for i, x in enumerate(cuotas):
            c.execute(insert(db.cobros).values(negocio=negocio, cuenta_id=d['cuenta_id'], concepto='cuota', periodo=None,
                                               monto=x['monto'], moneda='USD', vence=x['vence'], pagado=x.get('pagado'),
                                               nota=(d['producto'] or 'Cierre')[:150] + (' · cuota %d de %d' % (i + 1, n) if n > 1 else ' · contado'),
                                               quien=quien, activo=True, cierre_id=cid))
    generar_fees_cierres(motor, negocio, d['fecha'])
    return cid


def borrar_cierre(motor, negocio, cierre_id):
    with motor.begin() as c:
        c.execute(update(db.cierres).where(db.cierres.c.id == cierre_id, db.cierres.c.negocio == negocio).values(activo=False))
        c.execute(update(db.cobros).where(db.cobros.c.cierre_id == cierre_id, db.cobros.c.negocio == negocio).values(activo=False))


def generar_fees_cierres(motor, negocio, hoy):
    """Un fee por mes por cada cierre con fee, desde fee_desde hasta el mes que viene (así el próximo ya figura
    como pendiente). Se corta si el cliente tiene baja."""
    t = db.cobros
    tope = sumar_meses(hoy, 1)
    with motor.begin() as c:
        cierres = c.execute(select(db.cierres).where(db.cierres.c.negocio == negocio, db.cierres.c.activo.is_(True),
                                                     db.cierres.c.fee > 0)).all()
        if not cierres:
            return
        bajas = {f.id: f.baja for f in c.execute(select(db.cuentas.c.id, db.cuentas.c.baja).where(db.cuentas.c.negocio == negocio))}
        hay = {(f.cierre_id, f.periodo) for f in c.execute(select(t.c.cierre_id, t.c.periodo).where(
            t.c.negocio == negocio, t.c.concepto == 'fee', t.c.cierre_id.isnot(None)))}
        for ci in cierres:
            d = ci.fee_desde or sumar_meses(ci.fecha, 1)
            fin = min(tope, bajas.get(ci.cuenta_id)) if bajas.get(ci.cuenta_id) else tope
            while d <= fin:
                per = d.strftime('%Y-%m')
                if (ci.id, per) not in hay:
                    c.execute(insert(t).values(negocio=negocio, cuenta_id=ci.cuenta_id, concepto='fee', periodo=per, monto=ci.fee,
                                               moneda='USD', vence=d, nota='Fee · ' + (ci.producto or '')[:150], quien='automático',
                                               activo=True, cierre_id=ci.id))
                d = sumar_meses(d, 1)


def con_cierres(motor, negocio):
    """Ids de cuentas que tienen algún cierre (sus fees salen de los cierres, no del plan de la ficha)."""
    with motor.connect() as c:
        return {f.cuenta_id for f in c.execute(select(db.cierres.c.cuenta_id).where(
            db.cierres.c.negocio == negocio, db.cierres.c.activo.is_(True)))}


def resumen(motor, negocio, hoy, nombres, cobros_pub):
    """Cierres con su estado (pagado = entró al menos un pago), suscriptores activos y renovaciones."""
    por_cierre = {}
    for x in cobros_pub:
        if x.get('cierre_id'):
            por_cierre.setdefault(x['cierre_id'], []).append(x)
    bajas = {c['id']: c.get('baja') for c in db.cuentas_de(motor, negocio, solo_activas=False)}
    lista = []
    for ci in cierres_de(motor, negocio):
        cs = sorted(por_cierre.get(ci['id'], []), key=lambda x: (x['vence'] or '', x['id']))
        cuotas = [x for x in cs if x['concepto'] == 'cuota']
        pagos = [x['pagado'] for x in cs if x['pagado']]
        baja = bajas.get(ci['cuenta_id'])
        lista.append({
            'id': ci['id'], 'cuenta_id': ci['cuenta_id'], 'cuenta': nombres.get(ci['cuenta_id'], '—'), 'producto': ci['producto'],
            'producto_id': ci['producto_id'], 'fecha': ci['fecha'].isoformat(), 'precio': ci['precio'], 'fee': ci['fee'],
            'fee_desde': ci['fee_desde'].isoformat() if ci['fee_desde'] else None, 'fin': ci['fin'].isoformat() if ci['fin'] else None,
            'modalidad': ci['modalidad'], 'pauta': ci['pauta'], 'nota': ci['nota'] or '',
            'pagado_el': min(pagos) if pagos else None, 'estado': 'pagado' if pagos else 'esperando_pago',
            'cobrado': sum(x['monto_usd'] for x in cs if x['pagado']),
            'pendiente': sum(x['monto_usd'] for x in cuotas if not x['pagado']),
            'suscriptor': bool(ci['fee'] and pagos and not (baja and baja <= hoy)),
            'dias_renovacion': (ci['fin'] - hoy).days if ci['fin'] else None,
            'cuotas': [{'id': x['id'], 'monto': x['monto'], 'vence': x['vence'], 'pagado': x['pagado'], 'estado': x['estado']} for x in cuotas]})
    return lista

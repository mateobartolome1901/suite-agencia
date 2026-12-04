"""Meta Ads (Graph API): gasto, impresiones, clics y leads por anuncio y por día.

META_ACCESS_TOKEN de un usuario del sistema del Business Manager con ads_read y read_insights, con acceso a cada
cuenta publicitaria (las propias de cada negocio y las de los clientes).
"""
import json
import time

import requests

# Acciones que cuentan como lead (formularios nativos, píxel y mensajes)
ACCIONES_LEAD = ('lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead')


# Agendas (evento Schedule del píxel o de la API de conversiones). Si no hay, la conversión personalizada (TPA usa una).
ACCIONES_AGENDA = ('schedule_total', 'offsite_conversion.fb_pixel_schedule', 'onsite_web_schedule', 'schedule_website',
                   'offsite_conversion.fb_pixel_custom')


class ErrorMeta(Exception):
    pass


def agendas_de(acciones):
    valores = {a.get('action_type'): float(a.get('value', 0)) for a in acciones or []}
    for tipo in ACCIONES_AGENDA:
        if tipo in valores:
            return int(valores[tipo])
    return 0


def leads_de(acciones):
    valores = {a.get('action_type'): float(a.get('value', 0)) for a in acciones or []}
    for tipo in ACCIONES_LEAD:  # en orden de preferencia; no se suman porque se solapan
        if tipo in valores:
            return int(valores[tipo])
    return 0


class Meta:
    def __init__(self, token, version='v21.0', sesion=None):
        # Uno o varios tokens (uno por portfolio comercial): cada cuenta publicitaria usa el primero que la ve.
        self.tokens = [t for t in ([token] if isinstance(token, str) else list(token)) if t]
        self.token = self.tokens[0] if self.tokens else ''
        self._de_cuenta = {}
        self.base = f'https://graph.facebook.com/{version}'
        self.s = sesion or requests.Session()

    def insights(self, cuenta_act, desde, hasta):
        """Filas [{fecha, ad_id, ad_name, adset_name, campaign_name, gasto, impresiones, clics, leads, agendas}]."""
        if not cuenta_act.startswith('act_'):
            cuenta_act = 'act_' + cuenta_act
        url = f'{self.base}/{cuenta_act}/insights'
        params = {'level': 'ad', 'time_increment': 1, 'limit': 500, 'access_token': self.token_de(cuenta_act),
                  'fields': 'ad_id,ad_name,adset_name,campaign_id,campaign_name,spend,impressions,clicks,actions',
                  'time_range': json.dumps({'since': desde.isoformat(), 'until': hasta.isoformat()})}
        filas = []
        while url:
            for intento in range(4):
                r = self.s.get(url, params=params, timeout=60)
                if r.status_code in (429, 500, 503) or (r.status_code == 400 and '"code":17' in r.text):
                    time.sleep(5 * (intento + 1))  # límite de uso de la API
                    continue
                break
            if r.status_code >= 400:
                raise ErrorMeta(f'Meta {cuenta_act}: {r.status_code} {r.text[:200]}')
            cuerpo = r.json()
            for x in cuerpo.get('data', []):
                filas.append({'fecha': x['date_start'], 'ad_id': x['ad_id'], 'ad_name': x.get('ad_name', ''),
                              'adset_name': x.get('adset_name', ''), 'campaign_name': x.get('campaign_name', ''),
                              'campaign_id': x.get('campaign_id', ''),
                              'gasto': float(x.get('spend', 0)), 'impresiones': int(x.get('impressions', 0)),
                              'clics': int(x.get('clicks', 0)), 'leads': leads_de(x.get('actions')),
                              'agendas': agendas_de(x.get('actions'))})
            url = cuerpo.get('paging', {}).get('next')
            params = None  # la URL de "next" ya trae todo
        return filas

    def token_de(self, cuenta_act):
        """Token que tiene acceso a esa cuenta (con un solo token, ese)."""
        act = cuenta_act if cuenta_act.startswith('act_') else 'act_' + cuenta_act
        if len(self.tokens) <= 1:
            return self.token
        if act not in self._de_cuenta:
            for t in self.tokens:
                r = self.s.get(f'{self.base}/{act}', params={'fields': 'id', 'access_token': t}, timeout=60)
                if r.status_code < 400:
                    self._de_cuenta[act] = t
                    break
            else:
                self._de_cuenta[act] = self.token
        return self._de_cuenta[act]

    def cuentas(self):
        """Cuentas publicitarias que ven todos los tokens: [{name, account_id, currency}]."""
        vistas = {}
        for t in self.tokens:
            for x in self._get('me/adaccounts', _token=t, fields='name,account_id,currency', limit=200).get('data', []):
                vistas.setdefault(x.get('account_id'), x)
        return list(vistas.values())

    def _get(self, ruta, _token=None, **params):
        params['access_token'] = _token or (self.token_de(ruta.split('/')[0]) if ruta.startswith('act_') else self.token)
        r = self.s.get(f'{self.base}/{ruta}', params=params, timeout=60)
        if r.status_code >= 400:
            raise ErrorMeta(f'Meta {ruta}: {r.status_code} {r.text[:200]}')
        return r.json()

    def moneda(self, cuenta_act):
        """Moneda de la cuenta publicitaria (el gasto viene en esta moneda)."""
        act = cuenta_act if cuenta_act.startswith('act_') else 'act_' + cuenta_act
        return self._get(act, fields='currency,name').get('currency', 'USD')

    def campanas(self, cuenta_act):
        """Campañas de la cuenta para elegir cuáles cuentan: [{id, nombre, estado}]."""
        act = cuenta_act if cuenta_act.startswith('act_') else 'act_' + cuenta_act
        d = self._get(act + '/campaigns', fields='id,name,effective_status', limit=200)
        return [{'id': x['id'], 'nombre': x.get('name', ''), 'estado': x.get('effective_status', '')} for x in d.get('data', [])]

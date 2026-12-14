"""Offline V3 schema regression adapter. No network."""
import json, datetime, urllib.request, urllib.parse, pathlib, tempfile, os, hashlib, re, time, urllib.error
ROOT=pathlib.Path(__file__).resolve().parents[1]; DATA=ROOT/'data'
ARC='eip155:5042'; USDC='0x3600000000000000000000000000000000000000'
CIRCLE='fixture://catalog'
def write(*args): raise PermissionError('Publication disabled')
def get(*args): raise PermissionError('Network disabled')
def valid_url(x):
    try: return isinstance(x,str) and urllib.parse.urlsplit(x).scheme=='https' and bool(urllib.parse.urlsplit(x).hostname) and urllib.parse.urlsplit(x).username is None
    except ValueError: return False
def normalize(items):
    out={}
    for x in items:
        if not isinstance(x,dict) or not isinstance(x.get('metadata'),dict) or not isinstance(x.get('accepts'),list) or not isinstance(x.get('resource'),str): raise ValueError('catalog schema changed')
        m=x['metadata']; p=m.get('provider') or {}; offers=[]
        if not isinstance(p,dict): raise ValueError('provider schema')
        for a in x['accepts']:
            if not isinstance(a,dict): raise ValueError('accepts schema')
            if a.get('network')!=ARC or str(a.get('asset','')).lower()!=USDC or a.get('scheme')!='exact': continue
            amount=a.get('amount'); pay=a.get('payTo')
            if not isinstance(amount,str) or not re.fullmatch(r'[0-9]{1,16}',amount) or int(amount)>10**14 or not isinstance(pay,str) or not re.fullmatch(r'0x[a-fA-F0-9]{40}',pay): continue
            extra=a.get('extra') or {}
            if not isinstance(extra,dict): raise ValueError('offer extra schema')
            method=extra.get('assetTransferMethod',a.get('assetTransferMethod'))
            rail='gateway' if extra.get('name')=='GatewayWalletBatched' or method=='gateway' else 'vanilla' if method in ('eip3009','permit2','eip3009-client-broadcast') or extra.get('name') in ('USD Coin','USDC') else 'unknown'
            offers.append({'atomic':int(amount),'payTo':pay.lower(),'rail':rail,'scheme':'exact','transferMethod':method if isinstance(method,str) else None})
        if not valid_url(x['resource']) or not offers: continue
        resource=x['resource']; method=str(m.get('method','')); typ=str(x.get('type','')); provider=str(p.get('name') or 'Unknown'); label=str(m.get('description') or resource)
        key=hashlib.sha256(json.dumps([provider,resource,method,typ,m.get('path'),m.get('toolName')],sort_keys=True).encode()).hexdigest()[:24]
        # Different terms must not be silently collapsed to a single equivalent offer.
        offers=sorted({json.dumps(a,sort_keys=True):a for a in offers}.values(),key=lambda a:(a['atomic'],a['rail'],a['payTo'],a['transferMethod'] or '')); lo=offers[0]['atomic']; hi=offers[-1]['atomic']
        row={'id':key,'provider':provider,'name':label,'resource':resource,'method':method,'type':typ,'category':str(p.get('category') or 'UNKNOWN'),'atomic':lo,'maxAtomic':hi,'offers':offers,'railPrices':{rail:min(a['atomic'] for a in offers if a['rail']==rail) for rail in ('gateway','vanilla','unknown') if any(a['rail']==rail for a in offers)},'docsUrl':p.get('docsUrl') if valid_url(p.get('docsUrl')) else None,'gateway':m.get('supportsCircleGateway') is True,'x402':m.get('supportsVanillax402') is True,'siwx':m.get('siwx') is True,'updated':x.get('lastUpdated'),'website':p.get('website') if valid_url(p.get('website')) else None}
        if key in out and out[key]!=row: raise ValueError('ambiguous duplicate listing')
        out[key]=row
    return sorted(out.values(),key=lambda r:r['id'])
def fetch_catalog(fetch=get):
    a=scan(fetch)
    if a!=scan(fetch): raise ValueError('unstable snapshot')
    return a
def scan(fetch):
    items=[]; offset=0; total=None
    for _ in range(256):
        page=fetch(CIRCLE+'?'+urllib.parse.urlencode({'network':ARC,'limit':200,'offset':offset}))
        rows=page.get('items'); p=page.get('pagination',{}); n=p.get('total')
        if not isinstance(rows,list) or type(n)!=int or n<0 or n>40000 or p.get('offset')!=offset or len(rows)>200: raise ValueError('invalid pagination')
        if total is None: total=n
        if n!=total: raise ValueError('catalog changed during pagination; retry later')
        items.extend(rows); offset+=len(rows)
        if offset>=total:
            if offset!=total: raise ValueError('pagination mismatch')
            break
        if not rows: raise ValueError('truncated pagination')
    else: raise ValueError("page limit")
    rows=normalize(items)
    if len(rows)!=total: raise ValueError('duplicate or rejected row')
    return rows,total
def catalog():
    return fetch_catalog()
def change_ledger(prev, rows, stamp):
    # Compare complete snapshots only. First refresh is a baseline, not new listings.
    if not prev.get('checked'): return []
    before={r['id']:r for r in prev['items']}; after={r['id']:r for r in rows}
    changes=[]
    for key in sorted(before.keys() | after.keys()):
        a,b=before.get(key),after.get(key)
        kind='added' if a is None else 'removed' if b is None else 'price' if (a['atomic'],a['maxAtomic'],a.get('railPrices'))!=(b['atomic'],b['maxAtomic'],b.get('railPrices')) else None
        if kind:
            row=b or a
            changes.append({'id':key,'kind':kind,'provider':row['provider'],'name':row['name'],'old':a['atomic'] if a else None,'new':b['atomic'] if b else None,'oldRails':a.get('railPrices') if a else None,'newRails':b.get('railPrices') if b else None,'observed':stamp})
    return (changes+prev.get('changes',[]))[:2000]

def price_history(previous, rows, day):
    # A daily close, not an intraday chart. Keep only 30 calendar days; missing days stay missing.
    cutoff=(datetime.date.fromisoformat(day)-datetime.timedelta(days=29)).isoformat()
    out={}
    for key,values in previous.items():
        points=[p for p in values if p[0]>=cutoff and p[0]!=day]
        if points: out[key]=points[-29:]
    for r in rows:
        out.setdefault(r['id'],[]).append([day,r['atomic'],r['maxAtomic']])
    return out


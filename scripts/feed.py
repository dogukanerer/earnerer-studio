"""Read-only, fail-closed projection with split-pin rights lock and idempotent HEAD sync."""
import csv, datetime as dt, hashlib, json, math, os, pathlib, re, sys, time
import urllib.request as net, urllib.error as err, urllib.parse
from collections import Counter
from tempfile import NamedTemporaryFile

P = pathlib.Path
UTC = dt.timezone.utc
PUBLIC = 'https://dogukanerer.github.io/earnerer-studio/'
POLICY = P('rights/sources.json')

def digest(b): return hashlib.sha256(b).hexdigest()

policy = json.loads(POLICY.read_bytes())
reg = policy['sources'][0]
pin = reg['pin']
APPROVED_CATEGORIES = ('ai-agents', 'developer-tools', 'payments', 'infrastructure', 'wallets', 'bridges')
CATEGORY_FLOORS = {
    'ai-agents': 10,
    'developer-tools': 5,
    'payments': 35,
    'infrastructure': 20,
    'wallets': 15,
    'bridges': 10,
}
EXCLUDED_SLUGS = frozenset({
    'defillama',
    'coingecko',
    'predictagent',
    'sodex-bridge',
    'binance-wallet',
    'bitget-wallet',
    'gate-web3',
    'kucoin-web3',
    'okx-wallet',
    'backpack',
    'polymarket',
    'merkl',
    'morpho',
    'glassnode',
    'tanod',
    'arcbounty',
    'usyc',
})
EXCLUDED_SUBSTRINGS = (
    'polymarket', 'defillama', 'coingecko', 'merkl', 'morpho',
    'arcbounty', 'tanod', 'glassnode', 'usyc', 'predictagent',
    'sodex', 'binance', 'bitget', 'kucoin', 'okx', 'gate-web3',
)
MODIFICATIONS_NOTE = (
    'Selected fields, filtered excluded third-party entries, translated labels, '
    'status comparisons and native-unit differences. Independent, no endorsement or warranty. builder.registrai.cc'
)
LEGACY_MODIFICATIONS_NOTE = (
    'Selected fields, translated labels, status comparisons and native-unit differences. '
    'Independent, no endorsement or warranty. builder.registrai.cc'
)
fields, metrics, columns = reg['fields'].values()

def is_excluded(slug, name=''):
    s = (slug or '').lower()
    n = (name or '').lower()
    if s in EXCLUDED_SLUGS:
        return True
    blob = s + ' ' + n
    return any(tok in blob for tok in EXCLUDED_SUBSTRINGS)

class Rights(Exception): pass

def check(v):
    if not v: raise ValueError('Snapshot integrity failure')

def unique(pairs):
    d = dict(pairs)
    check(len(d) == len(pairs))
    return d

def parse(b):
    try: return json.loads(b, object_pairs_hook=unique, parse_constant=lambda _: check(False))
    except (UnicodeError, ValueError): raise ValueError('Invalid JSON') from None

def stamp(): return dt.datetime.now(UTC).isoformat()

def date(x):
    check(isinstance(x, str) and re.fullmatch(r'\d{4}-\d\d-\d\d', x) and dt.date.fromisoformat(x) <= dt.datetime.now(UTC).date())
    return x

def instant(x):
    check(isinstance(x, str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|\+00:00)', x))
    d = dt.datetime.fromisoformat(x.replace('Z', '+00:00'))
    check(d <= dt.datetime.now(UTC))
    return d

def valid_url(x):
    return isinstance(x, str) and bool(re.fullmatch(r'https://builder\.registrai\.cc/ecosystem/[a-z0-9_-]{1,100}/', x))

class Direct(net.HTTPRedirectHandler):
    def redirect_request(self, *args): raise ValueError('redirect')

def fetch(url):
    check(isinstance(url, str))
    u = urllib.parse.urlsplit(url)
    check(u.scheme == 'https' and u.hostname and u.username is None and u.password is None and u.port is None)
    prefix = reg['base'].split('{sha}')[0]
    if url not in (reg['head'], PUBLIC + 'manifest.json', PUBLIC + 'evidence.json'):
        check(u.hostname in reg['allowedHosts'] and url.startswith(prefix))
        sha, _, path = url[len(prefix):].partition('/')
        allowed_paths = set(reg['allowedPaths'])
        check(re.fullmatch('[0-9a-f]{40}', sha) and path in allowed_paths and path in (reg['evidence'].keys() | reg['fields'].keys()))
    headers = {'User-Agent': 'earnerer-studio-feed/5.1'}
    if u.hostname == 'api.github.com':
        headers['Accept'] = 'application/vnd.github+json'
        token = os.getenv('GITHUB_TOKEN')
        if token:
            headers['Authorization'] = 'Bearer ' + token
    req = net.Request(url, headers=headers)
    for i in range(3):
        delay = 2 ** i
        try:
            with net.build_opener(Direct).open(req, timeout=12) as r:
                raw = r.read(4000001)
                if len(raw) > 4000000: raise ValueError('size')
                return raw
        except err.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or i == 2: raise
            delay = max(delay, int(e.headers.get('Retry-After', '0')))
            if delay > 20: raise
        except (err.URLError, TimeoutError):
            if i == 2: raise
        time.sleep(delay)

def row(k, a):
    check(re.fullmatch('[a-z0-9_-]{1,100}', k) and isinstance(a['name'], str) and 0 < len(a['name'].strip()) <= 120 and not re.search(r'[<>\x00-\x1f]', a['name']))
    check(a['status'] in ('announced', 'deployed', 'live') and a['category'] in APPROVED_CATEGORIES and valid_url(a['url']) and a['url'].endswith('/' + k + '/'))
    date(a['last_reviewed'])

def category_counts(items):
    return dict(sorted(Counter(a['category'] for a in items.values()).items()))

def project(x, prev):
    rows = x['entities']
    check(type(x['version']) == int and x['version'] == 1 and type(x['count']) == int and isinstance(rows, list) and len(rows) == x['count'] and 200 <= len(rows) <= 5000)
    if prev.get('count'):
        check(len(rows) >= int(prev['count'] * 0.95))
    check(date(x['updated']) >= prev.get('updated', ''))
    ids = set()
    out = {}
    for a in rows:
        k = a['slug']
        check(re.fullmatch('[a-z0-9_-]{1,100}', k) and k not in ids and a['status'] in ('announced', 'deployed', 'live') and type(a['category']) == str and a['category'].strip())
        ids.add(k)
        if a['category'] not in APPROVED_CATEGORIES or is_excluded(k, a.get('name', '')): continue
        row(k, a)
        check(a['last_reviewed'] >= prev.get('items', {}).get(k, {}).get('last_reviewed', ''))
        out[k] = {f: a[f] for f in fields if f != 'slug'}
    counts = category_counts(out)
    check(set(counts) == set(APPROVED_CATEGORIES))
    prev_filtered = (
        category_counts({k: v for k, v in prev['items'].items() if not is_excluded(k, v.get('name', ''))})
        if prev.get('items') else prev.get('categoryCounts', {})
    )
    for c, floor in CATEGORY_FLOORS.items():
        check(counts[c] >= floor)
        if prev_filtered.get(c):
            check(counts[c] >= int(prev_filtered[c] * 0.90))
    return out

def amount(x):
    check(type(x) in (int, float) and math.isfinite(x) and 0 <= x < 1e15)

def numbers(x):
    check(type(x['version']) == int and x['version'] == 1)
    result = {}
    for path in metrics:
        k, f = path.split('.')
        result.setdefault(k, {})[f] = x[k][f]
    a, b = result['network'], result['stablecoins']
    check(type(a['chain_id']) == int and a['chain_id'] == 5042 and type(a['block_height']) == int and 0 < a['block_height'] < 2 ** 53)
    amount(a['block_time_s'])
    check(0 < a['block_time_s'] <= 300)
    for f in columns[1:]: amount(b[f])
    for group in (a, b): instant(group['as_of'])
    return result

def daily(raw):
    reader = csv.DictReader(raw.decode('utf8').splitlines())
    check(reader.fieldnames is not None and len(set(reader.fieldnames)) == len(reader.fieldnames) and set(columns) <= set(reader.fieldnames))
    result = []
    for r in reader:
        check(None not in r and len(result) < 5000)
        d = date(r[columns[0]])
        check(not result or d > result[-1][0])
        pair = [float(r[f]) for f in columns[1:]]
        for v in pair: amount(v)
        result.append([d, *pair])
    check(result)
    return result

def attribution(sha, checked, updated, num, hist, mods=MODIFICATIONS_NOTE):
    return dict(
        creator='Registrai',
        title='Arc ecosystem data',
        url='https://github.com/registrai-multichain/arc-ecosystem/tree/' + sha,
        license=reg['license'],
        source=sha,
        retrieved=checked,
        observedAsOf=dict(
            projects=updated,
            network=num['network']['as_of'],
            stablecoins=num['stablecoins']['as_of'],
            daily=hist[-1][0],
        ),
        modifications=mods,
    )

def scope():
    today = stamp()[:10]
    if (
        digest(POLICY.read_bytes()) != POLICY_HASH
        or policy.get('unknown') != 'disabled'
        or reg['decision'] != 'allowed'
        or today > policy['reviewBy']
        or today > reg['reviewBy']
    ):
        raise Rights()

def normalize_readme(raw):
    """Strip ONLY the 4 auto-generated daily count/date/supply lines; keep all prose/license/terms verbatim."""
    try:
        text = raw.decode('utf8')
    except UnicodeDecodeError:
        raise Rights() from None
    text = re.sub(
        r'^(Open data on the Arc ecosystem from Registrai \(registrai\.cc\): )\d+( projects with status and sources, daily app activity and Arc chain figures\. CC BY 4\.0\. Updated )\d{4}-\d{2}-\d{2}( UTC\.)$',
        r'\g<1>#\g<2>YYYY-MM-DD\g<3>', text, count=1, flags=re.M)
    text = re.sub(
        r'^\d+( projects: )\d+( live on Arc mainnet, )\d+( deployed, )\d+( announced\.)',
        r'#\g<1>#\g<2>#\g<3>#\g<4>', text, count=1, flags=re.M)
    text = re.sub(
        r'^(- USDC on Arc: )[\d,]+(; EURC: )[\d,]+(, read from the chain on )\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4}(\.)$',
        r'\g<1>#\g<2>#\g<3>DD MONTH YYYY\g<4>', text, count=1, flags=re.M)
    text = re.sub(
        r'^(Registrai, Arc ecosystem data, builder\.registrai\.cc, CC BY 4\.0, retrieved )\d{4}-\d{2}-\d{2}(\.)$',
        r'\g<1>YYYY-MM-DD\g<2>', text, count=1, flags=re.M)
    return text.encode('utf8')

def terms(sha):
    """Split-pin lock: LICENSE, lib.mjs, refresh.mjs exact SHA-256; README.md exact normalized body SHA-256."""
    scope()
    check(re.fullmatch('[0-9a-f]{40}', sha))
    base = reg['base'].format(sha=sha)
    for f, h in reg['evidence'].items():
        raw = fetch(base + f)
        if digest(raw) == h: continue
        if f == 'README.md' and digest(normalize_readme(raw)) == reg['readmeNormalizedSha256']:
            continue
        raise Rights()
    return base

def validate(d, allow_legacy=False):
    check(d['schema'] == 5)
    if d.get('suspended'):
        check(d == dict(schema=5, suspended=True, checked=d['checked'], items={}, changes=[]))
        instant(d['checked'])
        return
    scope()
    check(set(d) == set('schema checked updated sha count unique selected rejected categoryCounts items changes numbers daily attribution'.split()))
    t = instant(d['checked'])
    check(re.fullmatch('[a-f0-9]{40}', d['sha']))
    check(type(d['count']) == int and 200 <= d['count'] == d['unique'] <= 5000 and d['rejected'] == 0)
    check(type(d['selected']) == int and d['selected'] == len(d['items']))
    date(d['updated'])
    counts = category_counts(d['items'])
    check(d['categoryCounts'] == counts and set(counts) == set(APPROVED_CATEGORIES))
    for c, floor in CATEGORY_FLOORS.items():
        check(counts[c] >= floor)
    for k, a in d['items'].items():
        check(set(a) == set(fields[1:]))
        row(k, a)
        if not allow_legacy:
            check(not is_excluded(k, a['name']))
    check(numbers(dict(d['numbers'], version=1)) == d['numbers'])
    check(all(instant(v['as_of']) <= t for v in d['numbers'].values()))
    last = ''
    for day, u, e in d['daily']:
        check(date(day) > last)
        amount(u)
        amount(e)
        last = day
    check(last and len(d['daily']) <= 5000 and len(d['changes']) <= 2000)
    valid_attrs = [attribution(d['sha'], d['checked'], d['updated'], d['numbers'], d['daily'], MODIFICATIONS_NOTE)]
    if allow_legacy:
        valid_attrs.append(attribution(d['sha'], d['checked'], d['updated'], d['numbers'], d['daily'], LEGACY_MODIFICATIONS_NOTE))
    check(d['attribution'] in valid_attrs)
    for when, k, a, b in d['changes']:
        check(instant(when) <= t and re.fullmatch('[a-z0-9_-]{1,100}', k) and a != b and {a, b} <= {None, 'live', 'announced', 'deployed'})
        if not allow_legacy:
            check(not is_excluded(k))

def refresh(prev, sha, base=None):
    base = base or terms(sha)
    x = parse(fetch(base + 'data/ecosystem.json'))
    items = project(x, prev)
    total = x['count']
    updated = x['updated']
    del x
    num = numbers(parse(fetch(base + 'data/arc-numbers.json')))
    hist = daily(fetch(base + 'data/arc-daily.csv'))
    t = stamp()
    if prev:
        check(instant(t) > instant(prev['checked']))
        if prev.get('numbers'):
            for k, a in num.items(): check(instant(a['as_of']) >= instant(prev['numbers'][k]['as_of']))
            check(num['network']['block_height'] >= prev['numbers']['network']['block_height'])
            known = {r[0]: r for r in hist}
            check(all(known.get(r[0]) == r for r in prev['daily']))
    old = prev.get('items', {})
    events = []
    for k in sorted(set(old) | set(items)):
        if is_excluded(k): continue
        a, b = old.get(k, {}).get('status'), items.get(k, {}).get('status')
        if a != b and old and (k in old or prev.get('schema') == 5):
            events.append([t, k, a, b])
    cutoff = (instant(t) - dt.timedelta(days=90)).isoformat()
    d = dict(
        schema=5,
        checked=t,
        updated=updated,
        sha=sha,
        count=total,
        unique=total,
        selected=len(items),
        rejected=0,
        categoryCounts=category_counts(items),
        items=items,
        numbers=num,
        daily=hist,
        attribution=attribution(sha, t, updated, num, hist),
        changes=(events + [e for e in prev.get('changes', []) if e[0] >= cutoff and not is_excluded(e[1])])[:2000],
    )
    validate(d)
    return d

def sync(prev, sha):
    """Idempotent split-pin sync: if prev is valid under V6 rules and upstream SHA is unchanged, perform 0 data downloads."""
    scope()
    check(re.fullmatch('[0-9a-f]{40}', sha))
    if (
        prev
        and not prev.get('suspended')
        and prev.get('sha') == sha
        and not any(is_excluded(k, a.get('name', '')) for k, a in prev.get('items', {}).items())
        and prev.get('attribution', {}).get('modifications') == MODIFICATIONS_NOTE
    ):
        validate(prev)
        return prev, False
    base = terms(sha)
    return refresh(prev, sha, base), True

def status(d):
    t = d['checked']
    if d.get('suspended'):
        return dict(schema=5, status='review-required', lastAttempt=t, policyReviewed=policy['reviewed'], reviewBy=policy['reviewBy'])
    result = dict(schema=5, attribution=d['attribution'], policyReviewed=policy['reviewed'], reviewBy=policy['reviewBy'], fields={})
    for k, day, ttl in [('projects', d['updated'], 30), ('daily', d['daily'][-1][0], 2), *((k, a['as_of'], 2) for k, a in d['numbers'].items())]:
        expiry = instant(day if 'T' in day else day + 'T00:00:00Z') + dt.timedelta(days=ttl)
        result['fields'][k] = dict(lastSuccess=t, lastAttempt=t, sourceAsOf=day, expiry=expiry.isoformat(), status='stale' if instant(t) > expiry else 'observed')
    return result

def write(path, obj):
    with NamedTemporaryFile('w', dir=path.parent, delete=False) as f:
        json.dump(obj, f, sort_keys=True, allow_nan=False)
        tmp = f.name
    os.replace(tmp, path)

def previous(allow_bootstrap=False):
    try:
        m = parse(fetch(PUBLIC + 'manifest.json'))
    except err.HTTPError as e:
        if e.code == 404 and allow_bootstrap and P('data/evidence.json').exists():
            local = parse(P('data/evidence.json').read_bytes())
            validate(local)
            return local
        raise
    check(re.fullmatch('[0-9a-f]{40}', m['release']))
    raw = fetch(PUBLIC + 'evidence.json')
    check(digest(raw) == m['files']['evidence.json'])
    d = parse(raw)
    check(m.get('schema') == 5)
    check(set(m) == set('schema release policy source checked suspended files'.split()))
    check(re.fullmatch('[0-9a-f]{64}', m['policy']))
    if m.get('suspended'):
        check(d.get('suspended') is True and m['checked'] == d['checked'])
        if os.getenv('GITHUB_ACTIONS'):
            import subprocess
            subprocess.run(['git', 'merge-base', '--is-ancestor', m['release'], 'HEAD'], check=True)
        return {}
    validate(d, allow_legacy=True)
    check(m['source'] == d['sha'] and m['checked'] == d['checked'])
    if os.getenv('GITHUB_ACTIONS'):
        import subprocess
        subprocess.run(['git', 'merge-base', '--is-ancestor', m['release'], 'HEAD'], check=True)
    return d

POLICY_HASH = 'f312894084d2fd4f37ceb4e1edbb432ab4bb8aa1a01b19aff5a6a91c470a0392'

if __name__ == '__main__':
    updated_flag = True
    try:
        scope()
        if '--clean' in sys.argv: raise Rights()
        sha = pin if '--pin' in sys.argv else parse(fetch(reg['head']))['sha']
        if '--published' in sys.argv:
            prev = previous(allow_bootstrap=True)
        else:
            prev = parse(P('data/evidence.json').read_bytes()) if P('data/evidence.json').exists() else {}
        if '--force' in sys.argv:
            base = terms(sha)
            d = refresh(prev, sha, base)
        else:
            d, updated_flag = sync(prev, sha)
    except Rights:
        d = dict(schema=5, suspended=True, checked=stamp(), items={}, changes=[])
    write(P('data/evidence.json'), d)
    write(P('data/status.json'), status(d))
    mode = 'review-required' if d.get('suspended') else ('approved' if updated_flag else 'unchanged')
    print(mode, len(d['items']), d['checked'])

from feed import P, parse, check, validate, status, digest, POLICY_HASH
import subprocess, re

FILES = {'index.html', 'mark.svg', 'robots.txt', 'sitemap.xml', 'reproduce.py', 'evidence.json', 'data/status.json'}

BANNED_PUBLISHED_TERMS = (
    b'tvl_usd',
    b'all_stablecoins_usd',
    b'defillama',
    b'coingecko',
    b'polymarket',
    b'merkl',
    b'morpho',
    b'circle marketplace',
    b'circle agent marketplace',
    b'arcbounty',
    b'tanod',
    b'glassnode',
    b'usyc',
    b'predictagent',
    b'sodex',
    b'binance-wallet',
    b'bitget-wallet',
    b'gate-web3',
    b'kucoin-web3',
    b'okx-wallet',
    b'airdrop',
)

def verify(read, release=None):
    m = parse(read('manifest.json'))
    check(set(m) == set('schema release policy source checked suspended files'.split()) and m['schema'] == 5 and m['policy'] == POLICY_HASH)
    check(set(m['files']) == FILES and re.fullmatch('[0-9a-f]{40}', m['release']) and m['release'] == release)
    for f, h in m['files'].items():
        b = read(f)
        check(len(b) <= 500000 and digest(b) == h)
        low = b.lower()
        check(not any(x in low for x in BANNED_PUBLISHED_TERMS))
        # Ensure zero legacy EarnArc URLs or brand leaks in published files (only earnarc/4.0 JSON import parser token allowed)
        cleaned = low.replace(b'earnarc/4.0', b'')
        check(b'earnarc' not in cleaned)
        if f == 'index.html':
            check(b'localstorage.clear' not in low)
            check(not any(x in low for x in (b'innerhtml', b'outerhtml', b'insertadjacenthtml', b'document.write')))
            check(b"default-src 'none'" in low and b"connect-src 'none'" in low)
    d = parse(read('evidence.json'))
    validate(d)
    check(d.get('sha') == m['source'] and d['checked'] == m['checked'] and m['suspended'] is bool(d.get('suspended')))
    if not d.get('suspended'):
        check(d['attribution']['license'] == 'https://creativecommons.org/licenses/by/4.0/')
        check(set(d['attribution']['observedAsOf']) == {'projects', 'network', 'stablecoins', 'daily'})
    check(status(d) == parse(read('data/status.json')))
    return m

if __name__ == '__main__':
    root = P('_site')
    check({p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()} == FILES | {'manifest.json'})
    print(verify(lambda f: (root / f).read_bytes(), subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()))

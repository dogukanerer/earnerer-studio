import base64, subprocess, tempfile, shutil
from feed import *
from verify import verify, FILES

def sri(text):
    return base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()

def public_rights_summary():
    """Minimal safe summary of rights/sources.json for the Rights Center UI (no excluded field names)."""
    rows = []
    for s in policy['sources']:
        rows.append(dict(
            id=s['id'],
            owner=s['owner'],
            decision=s['decision'],
            reviewed=s['reviewed'],
            reviewBy=s['reviewBy'],
            pin=s['pin'],
            license=s['license'],
            operations=s['operations'],
            fields={k: v for k, v in s['fields'].items()},
            timestamps=s['timestamps'],
            budget=s['budget'],
            cost=s['cost'],
        ))
    return dict(reviewed=policy['reviewed'], reviewBy=policy['reviewBy'], unknown=policy['unknown'], sources=rows)

def build():
    d = parse(P('data/evidence.json').read_bytes())
    validate(d)
    health = status(d)
    check(health == parse(P('data/status.json').read_bytes()))
    root = P('_site')
    with tempfile.TemporaryDirectory(dir='.') as temp:
        site = P(temp) / 'release'
        site.mkdir()
        css = P('desk.css').read_text()
        shell = P('template.html').read_text()
        script = shell.split('<script>')[1].split('</script>')[0]
        inline = json.dumps(
            dict(d, health=health, rights=public_rights_summary()),
            ensure_ascii=True,
            separators=(',', ':'),
        ).replace('<', '\\u003c')
        script = (
            script.replace('// MODEL', P('engine.js').read_text())
            .replace('// DESK', P('desk.js').read_text())
            .replace('FEED_JSON', inline)
        )
        html = (
            shell.split('<script>')[0]
            .replace('/* DESK */', css)
            .replace('SCRIPT_HASH', sri(script))
            .replace('STYLE_HASH', sri(css))
            + '<script>' + script + '</script>'
            + shell.split('</script>')[1]
        )
        check(len(html.encode()) < 500000)
        (site / 'index.html').write_text(html)
        for f in ['mark.svg', 'reproduce.py']:
            shutil.copyfile(f, site / f)
        (site / 'data').mkdir()
        write(site / 'evidence.json', d)
        write(site / 'data/status.json', health)
        (site / 'robots.txt').write_text('User-agent: *\nAllow: /\nSitemap: ' + PUBLIC + 'sitemap.xml\n')
        (site / 'sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + PUBLIC + '</loc></url></urlset>')
        release = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
        check(os.getenv('GITHUB_SHA', release) == release)
        manifest = dict(
            schema=5,
            release=release,
            policy=POLICY_HASH,
            source=d.get('sha'),
            checked=d['checked'],
            suspended=bool(d.get('suspended')),
            files={f: digest((site / f).read_bytes()) for f in sorted(FILES)},
        )
        write(site / 'manifest.json', manifest)
        verify(lambda f: (site / f).read_bytes(), release)
        check(not root.is_symlink())
        if root.exists(): root.rename(P(temp) / 'old')
        site.rename(root)

if __name__ == '__main__':
    build()

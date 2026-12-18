from playwright.sync_api import sync_playwright
from pathlib import Path
import sys, json, subprocess, os

url = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] else Path('_site/index.html').resolve().as_uri()
shots = Path(sys.argv[2]) if len(sys.argv) > 2 else None
if shots:
    shots.mkdir(parents=True, exist_ok=True)
axe = Path('node_modules/axe-core/axe.min.js')
if not axe.exists(): axe = Path('..') / axe

ALL_VIEWS = [
    'workflow', 'work', 'lab', 'radar', 'saved', 'market',
    'changes', 'sources', 'today', 'build', 'gas', 'batch', 'preflight', 'tracker',
]
BANNED_UI_TERMS = (
    'polymarket', 'defillama', 'coingecko', 'merkl', 'morpho',
    'circle agent marketplace', 'arcbounty', 'tanod', 'glassnode', 'usyc', 'airdrop',
)

launch_kwargs = {}
if os.getenv('PLAYWRIGHT_CHROME_PATH'):
    launch_kwargs['executable_path'] = os.getenv('PLAYWRIGHT_CHROME_PATH')

with sync_playwright() as p:
    b = p.chromium.launch(**launch_kwargs)
    errors = []
    requests = []
    fail = set()
    count = 0
    axe_scans = 0
    t = b.new_page(reduced_motion='reduce')
    t.on('pageerror', lambda e: errors.append(str(e)))
    t.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    t.on('request', lambda r: requests.append(r.url) if not r.url.startswith(('file:', 'http://127.0.0.1:', 'blob:', 'data:')) else None)
    t.add_init_script("window.cls=0;new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)cls+=e.value})).observe({type:'layout-shift',buffered:true})")
    t.goto(url + '#workflow')
    print(t.title(), errors, flush=True)
    assert 'Earnerer Studio' in t.title()
    t.evaluate(axe.read_text() + '\n;void 0')
    for lang in ['en', 'tr']:
        for w in [1440, 390, 320, 375, 768, 1024, 1920]:
            t.set_viewport_size(dict(width=w, height=844 if w < 768 else 900))
            for k in ALL_VIEWS:
                t.evaluate('(k)=>{history.replaceState(null,"","#"+k);render()}', k)
                assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'), (lang, w, k)
                count += 1
                if w == 1440:
                    body_low = t.inner_text('body').lower()
                    for term in BANNED_UI_TERMS:
                        assert term not in body_low, (lang, k, term)
                if shots and w in (1440, 390) and lang == 'en' and k in ('today', 'build', 'gas', 'batch', 'preflight', 'workflow'):
                    t.screenshot(path=str(shots / f'{lang}-{k}-{w}.png'), full_page=True)
                if w in [1440, 390]:
                    axe_scans += 1
                    for x in t.evaluate('async()=> (await axe.run()).violations.map(x=>[x.id,x.nodes[0].target])'):
                        fail.add(str(x))
        t.click('#lang')
    print(count, f'layout checks, {axe_scans} axe scans', fail, errors, flush=True)
    assert not fail and not errors and not requests, (fail, errors, requests)

    t.keyboard.press('Tab')
    assert t.evaluate('document.activeElement!==document.body')

    # Rights Center structured registry and Discover historical separation
    t.evaluate("go('sources')")
    sources_text = t.inner_text('main')
    assert 'Registrai' in sources_text and '2027-03-14' in sources_text
    t.evaluate("go('work')")
    assert 'Historical / closed rounds' in t.inner_text('main')

    # Module A: Arc Gas Envelope & Reserve
    t.evaluate("go('gas')")
    gas_text = t.inner_text('main')
    assert 'SYNTHETIC / PROTOCOL BASELINE' in gas_text and '1125.000000000000000000 USDC' in gas_text
    t.get_by_label('Normal gas (Gwei)', exact=True).fill('15')
    assert 'underpriced' in t.inner_text('main').lower()
    t.get_by_role('button', name='Copy Scenario Link', exact=True).click()
    gas_hash = t.evaluate('location.hash')
    assert gas_hash.startswith('#gas?') and 'normalGwei=15' in gas_hash
    with t.expect_download() as g_csv:
        t.get_by_role('button', name='Export CSV', exact=True).click()
    assert g_csv.value.suggested_filename == 'arc-gas-envelope.csv'

    # Module B: Batch Payout (Multicall3From) & Failure Policy + negative savings CSV check
    t.evaluate("go('batch')")
    batch_text = t.inner_text('main')
    assert 'SYNTHETIC / PROTOCOL BASELINE' in batch_text and '36.66%' in batch_text
    t.get_by_label('Recipients (1–1,000)', exact=True).fill('1')
    t.get_by_label('Blocked/zero addresses', exact=True).fill('0')
    with t.expect_download() as b_csv:
        t.get_by_role('button', name='Export CSV', exact=True).click()
    b_csv_text = b_csv.value.path().read_text()
    assert ',-26000,' in b_csv_text  # negative numeric preserved unquoted!

    # Module C: Arc Mainnet Preflight Audit + .md/.json downloads
    t.evaluate("go('preflight')")
    assert 'READY' in t.inner_text('main')
    t.locator('label', has_text='Wallet / signer type').locator('select').select_option('erc4337_safe')
    t.get_by_label('maxFeePerGas strategy (Gwei)', exact=True).fill('10')
    assert 'BLOCKED' in t.inner_text('main') and 'CALLFROM_SCA_MEMO' in t.inner_text('main')
    with t.expect_download() as pf_md:
        t.get_by_role('button', name='Download Preflight Report (.md)', exact=True).click()
    assert pf_md.value.suggested_filename == 'arc-mainnet-preflight-report.md'
    assert 'CALLFROM_SCA_MEMO' in pf_md.value.path().read_text()
    with t.expect_download() as pf_json:
        t.get_by_role('button', name='Download Preflight Report (.json)', exact=True).click()
    pf_obj = json.loads(pf_json.value.path().read_text())
    assert pf_obj['overall'] == 'BLOCKED' and pf_obj['counts']['blocker'] == 3

    # 4 Synthetic templates, inline confirmation (no native dialog), 2D matrix, billing comparison
    dialogs = []
    def dismiss(d):
        dialogs.append(d.message)
        d.dismiss()
    t.on('dialog', dismiss)
    t.evaluate("go('workflow')")
    wf_text = t.inner_text('main').lower()
    assert 'synthetic example' in wf_text and 'billing mode comparison' in wf_text and '2d break-even & sensitivity matrix' in wf_text
    assert t.locator('table.matrix tbody tr').count() == 4
    t.get_by_role('button', name='Micro-Payment API Agent', exact=True).click()
    t.get_by_role('button', name='Confirm replace', exact=True).click()
    assert not dialogs and 'Metered query stage' in t.locator('input').first.input_value()

    # Build: BigInt 18<->6 converter, scale table, and Builder Evidence Pack (MD + JSON)
    t.evaluate("go('build')")
    build_text = t.inner_text('main')
    assert '1500000000000000000' in build_text and '1500000' in build_text and '100,000' in build_text
    t.get_by_label('Project idea', exact=True).fill('=SUM(1,2) Arc tool')
    with t.expect_download() as md_dl:
        t.get_by_role('button', name='Export Evidence Pack (Markdown)', exact=True).click()
    assert md_dl.value.suggested_filename == 'earnerer-studio-evidence-pack.md'
    md_text = md_dl.value.path().read_text()
    assert "'=SUM(1,2) Arc tool" in md_text and '1500000000000000000' in md_text and 'does not guarantee' in md_text.lower()
    with t.expect_download() as json_dl:
        t.get_by_role('button', name='Export Evidence Pack (JSON)', exact=True).click()
    assert json_dl.value.suggested_filename == 'earnerer-studio-evidence-pack.json'
    pack_obj = json.loads(json_dl.value.path().read_text())
    assert pack_obj['schema'] == 'earnerer-studio/evidence-pack-5.1' and pack_obj['arcUsdcUnits']['converter']['native18'] == '1500000000000000000'

    # Lab rail, CSV formula neutralization + negative profit preserved unquoted, JSON replay, offline calc
    t.evaluate("go('lab')")
    t.wait_for_selector('select')
    t.locator('select').first.select_option('vanilla / eip3009')
    t.get_by_label('Provider / service', exact=True).fill('=SUM(1,2)')
    for label, value in [('Low price / call', '0.015'), ('High price / call', '0.015')]:
        t.get_by_label(label, exact=True).fill(value)
    def click(v): t.get_by_role('button', name=v, exact=True).first.click(timeout=12000)
    click('Save copy')
    t.wait_for_selector('article')
    assert 'vanilla / eip3009' in t.inner_text('article')
    t.locator('article').get_by_text('Workflow', exact=True).click()
    t.wait_for_selector('select')
    assert t.locator('select').first.input_value() == 'vanilla / eip3009'
    with t.expect_download() as d: click('JSON')
    assert d.value.suggested_filename == 'earnerer-studio.json'
    path = d.value.path()
    x = json.loads(path.read_bytes())
    assert x['output']['cost'] == [15, 15]
    result = json.loads(subprocess.check_output([sys.executable, 'reproduce.py', str(path)]))
    assert result['cost'] == [15, 15]
    t.set_input_files('input[type=file]', path)
    with t.expect_download() as d: click('CSV')
    csv_bytes = d.value.path().read_bytes()
    assert b'vanilla / eip3009' in csv_bytes and b'"\'=SUM(1,2)"' in csv_bytes and b'"profit",-15,-15' in csv_bytes

    t.context.set_offline(True)
    t.get_by_label('Attempted tasks').fill('0')
    assert '0.00' in t.inner_text('aside')
    t.context.set_offline(False)

    # Legacy V3/V4 migration
    t.evaluate("['earnerer_studio_v5_','earnerer_arc_v5_','earnerer.v5.'].forEach(p=>localStorage.removeItem(p+'ea4-saved'));localStorage.setItem('ea4-saved','null');localStorage.setItem('ea-basket','{\"legacy\":5}');localStorage.setItem('ea-saved','[\"grant\"]')")
    t.goto(url + '#saved')
    t.reload()
    assert 'legacy' in t.inner_text('main') and 'Developer Grants' in t.inner_text('main')
    assert not errors and not requests, (errors, requests)
    print('PASS V6 Gas/Batch/Preflight + Permalink + templates, 2D matrix, BigInt, Evidence Pack, rails, migration, JSON, CSV, offline, replay, Rights Center')

    t.evaluate("go('lab')")
    t.wait_for_selector('select')
    t.locator('select').first.select_option('gateway')
    t.get_by_label('Low price / call', exact=True).fill('0.007')
    t.get_by_label('High price / call', exact=True).fill('0.007')
    click('Save copy')
    t.wait_for_selector('article')
    t.locator('article').get_by_text('Cost Lab', exact=True).click()
    t.get_by_label('High price / call', exact=True).fill('0.015')
    t.locator('select').first.select_option('vanilla / eip3009')
    click('Workspace')
    t.wait_for_selector('article')
    assert 'Review basket' in t.inner_text('article') and '7.00' in t.inner_text('article')
    t.go_back()
    t.wait_for_selector('select')

    for content in (b'null', b'{', b'x' * 65537):
        t.set_input_files('input[type=file]', dict(name='bad.json', mimeType='application/json', buffer=content))
    t.wait_for_timeout(150)
    assert not dialogs and "Invalid scenario" in t.inner_text("#notice")

    t.set_viewport_size(dict(width=1440, height=960))
    t.evaluate("document.documentElement.style.zoom='200%'")
    for k in ['today', 'work', 'workflow', 'lab', 'saved', 'radar', 'sources', 'build', 'gas', 'batch', 'preflight']:
        t.evaluate('(k)=>{history.replaceState(null,"","#"+k);render()}', k)
        assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'), k
    assert not errors and not requests, (errors, requests)
    print('PASS price retention, invalid files, history, CSS zoom 200%, 0 external requests')

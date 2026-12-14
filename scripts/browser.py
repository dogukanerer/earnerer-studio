from playwright.sync_api import sync_playwright
from pathlib import Path
import sys, json, subprocess

url = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] else Path('_site/index.html').resolve().as_uri()
shots = Path(sys.argv[2]) if len(sys.argv) > 2 else None
axe = Path('node_modules/axe-core/axe.min.js')
if not axe.exists(): axe = Path('..') / axe

with sync_playwright() as p:
    b = p.chromium.launch()
    errors = []
    fail = set()
    count = 0
    t = b.new_page(reduced_motion='reduce')
    t.on('pageerror', lambda e: errors.append(str(e)))
    t.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    t.add_init_script("window.cls=0;new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)cls+=e.value})).observe({type:'layout-shift',buffered:true})")
    t.goto(url + '#workflow')
    print(t.title(), errors, flush=True)
    assert 'Earnerer Studio' in t.title()
    t.evaluate(axe.read_text() + '\n;void 0')
    for lang in ['en', 'tr']:
        for w in [1440, 390, 320, 375, 768, 1024, 1920]:
            t.set_viewport_size(dict(width=w, height=844 if w < 768 else 900))
            for k in ['workflow', 'work', 'lab', 'radar', 'saved', 'market', 'changes', 'sources', 'today', 'build', 'tracker']:
                t.evaluate('(k)=>{history.replaceState(null,"","#"+k);render()}', k)
                assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'), (lang, w, k)
                count += 1
                if shots and w in (1440, 390):
                    t.screenshot(path=str(shots / f'{lang}-{k}-{w}.png'), full_page=True)
                if w in [1440, 390]:
                    for x in t.evaluate('async()=> (await axe.run()).violations.map(x=>[x.id,x.nodes[0].target])'):
                        fail.add(str(x))
        t.click('#lang')
    print(count, 'layout checks, 44 axe scans', fail, errors, flush=True)
    assert not fail and not errors

    t.keyboard.press('Tab')
    assert t.evaluate('document.activeElement!==document.body')

    # Rights Center structured registry and Discover historical separation
    t.evaluate("go('sources')")
    sources_text = t.inner_text('main')
    assert 'Registrai' in sources_text and 'Circle' in sources_text and 'ArcBounty' in sources_text and '2027-03-14' in sources_text
    t.evaluate("go('work')")
    assert 'Historical / closed rounds' in t.inner_text('main')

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

    # Lab rail, CSV formula neutralization, JSON replay, offline calc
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
    assert b'vanilla / eip3009' in csv_bytes and b'"\'=SUM(1,2)"' in csv_bytes

    t.context.set_offline(True)
    t.get_by_label('Attempted tasks').fill('0')
    assert '0.00' in t.inner_text('aside')
    t.context.set_offline(False)

    # Legacy V3/V4 migration
    t.evaluate("['earnerer_studio_v5_','earnerer_arc_v5_','earnerer.v5.'].forEach(p=>localStorage.removeItem(p+'ea4-saved'));localStorage.setItem('ea4-saved','null');localStorage.setItem('ea-basket','{\"legacy\":5}');localStorage.setItem('ea-saved','[\"grant\"]')")
    t.goto(url + '#saved')
    t.reload()
    assert 'legacy' in t.inner_text('main') and 'Developer Grants' in t.inner_text('main')
    assert not errors, errors
    print('PASS templates, 2D matrix, BigInt, Evidence Pack, rails, migration, JSON, CSV, offline, replay, Rights Center')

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
    for k in ['today', 'work', 'workflow', 'lab', 'saved', 'radar', 'sources', 'build']:
        t.evaluate('(k)=>{history.replaceState(null,"","#"+k);render()}', k)
        assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'), k
    assert not errors, errors
    print('PASS price retention, invalid files, history, CSS zoom 200%')

from playwright.sync_api import sync_playwright
from pathlib import Path

url = Path('_site/index.html').resolve().as_uri()
with sync_playwright() as pw:
    b = pw.chromium.launch()
    t = b.new_page()
    t.goto(url + '#workflow')
    # 20 plans x 20 max-length stages (>250,000 chars) under earnerer_studio_v5_* + Base sentinels
    t.evaluate("""()=>{
    let d=structuredClone(plans.workflow)
    d.stages=Array.from({length:20},(_,i)=>({...stage('X'.repeat(120)),terms:'T'.repeat(120),id:'s'.repeat(58)+i,extra:1000000,attempts:10,latency:1000000,charge:'success',calls:10000,lo:999.999999,hi:999.999999,rail:'vanilla / eip3009',url:'https://example.org/'+'a'.repeat(96)}))
    let full=Array(20).fill(d)
    if(JSON.stringify(full).length<=250000||!store.set('ea4-saved',full))throw Error('capacity')
    if(!localStorage.getItem('earnerer_studio_v5_ea4-saved'))throw Error('namespace')
    localStorage.setItem('unrelated','sentinel')
    localStorage.setItem('earnerer_base_saved','base-project-sentinel')
    localStorage.setItem('earnerer_state','base-state-sentinel')
    }""")
    t.reload()
    assert t.evaluate('saved.length===20&&saved[19].stages.length===20')

    # One-way migration from earnerer_arc_v5_* to earnerer_studio_v5_*
    t.evaluate("""()=>{
    localStorage.removeItem('earnerer_studio_v5_ea4-saved')
    let s=structuredClone(plans.workflow);s.fixed=77
    localStorage.setItem('earnerer_arc_v5_ea4-saved',JSON.stringify({schema:5,value:[s]}))
    }""")
    t.reload()
    assert t.evaluate('saved.length===1&&saved[0].fixed===77')

    # Legacy duplicate stage IDs repaired on migration
    t.evaluate("""()=>{
    ['earnerer_studio_v5_','earnerer_arc_v5_','earnerer.v5.'].forEach(p=>localStorage.removeItem(p+'ea4-saved'))
    let s=structuredClone(plans.workflow);s.stages[1].id=s.stages[0].id
    localStorage.setItem('ea4-saved',JSON.stringify([s]))
    }""")
    t.reload()
    assert t.evaluate("saved[0].stages[0].id!==saved[0].stages[1].id")

    # Build canvas persists across reload
    t.goto(url + '#build')
    t.get_by_label('Project idea', exact=True).fill('Arc research indexer')
    t.reload()
    assert t.get_by_label('Project idea', exact=True).input_value() == 'Arc research indexer'

    # Corrupt JSON does not silently overwrite stored raw string; warning stays visible
    t.goto(url + '#workflow')
    t.evaluate("localStorage.setItem(prefix+'ea4-saved','{broken')")
    t.reload()
    t.get_by_text('Save copy', exact=True).click()
    assert t.evaluate("localStorage.getItem(prefix+'ea4-saved')==='{broken'&&saved.length===1")
    assert t.inner_text('#warning')

    # Scoped erase removes Studio/Arc/legacy ea* keys ONLY, leaving Base and unrelated keys intact
    t.on('dialog', lambda d: d.accept())
    t.get_by_text('Clear local records', exact=True).click()
    t.wait_for_load_state()
    assert t.evaluate("localStorage.getItem('unrelated')==='sentinel'&&localStorage.getItem('earnerer_base_saved')==='base-project-sentinel'&&localStorage.getItem('earnerer_state')==='base-state-sentinel'")

    # Quota exceeded and private-mode disabled localStorage fallback to memory + persistent warning
    for js in ["Storage.prototype.setItem=()=>{throw Error('quota')}", "Object.defineProperty(window,'localStorage',{get:()=>{throw Error('private')}})"]:
        p = b.new_page()
        p.add_init_script(js)
        p.goto(url + '#workflow')
        p.get_by_text('Save copy', exact=True).click()
        p.get_by_text('Price Book', exact=True).wait_for()
        assert p.inner_text('#warning') and p.evaluate('saved.length===1')
    print('PASS large workspace, studio namespace isolation, one-way migration, duplicate V4, canvas, corrupt JSON, scoped erase, quota, disabled storage')

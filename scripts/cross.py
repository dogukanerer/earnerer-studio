from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os,sys,threading,http.server,functools
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory='_site'))
threading.Thread(target=server.serve_forever,daemon=True).start()
urls=[Path('_site/index.html').resolve().as_uri(),'http://127.0.0.1:%s/'%server.server_port]
with sync_playwright() as pw:
 for name in sys.argv[1:] or ['chromium','webkit','firefox']:
  kw={'executable_path':os.getenv('PLAYWRIGHT_CHROME_PATH')} if name=='chromium' and os.getenv('PLAYWRIGHT_CHROME_PATH') else {}
  browser=getattr(pw,name).launch(**kw)
  for url in urls:
   errors=[];requests=[]
   t=browser.new_page(reduced_motion='reduce')
   t.set_default_timeout(15000)
   t.on('pageerror',lambda x:errors.append(str(x)))
   t.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
   t.on('request',lambda r:requests.append(r.url) if not r.url.startswith(('file:','http://127.0.0.1:','blob:','data:')) else None)
   print(name,url.split(':')[0],flush=True);t.goto(url);t.wait_for_selector('h1')
   t.keyboard.press('Alt+Tab' if name=='webkit' else 'Tab');assert t.evaluate("document.activeElement.id==='skip'"),name
   t.keyboard.press('Enter');assert t.evaluate("document.activeElement.id==='content'")
   def button(v):return t.get_by_role('button',name=v,exact=True).first
   def click(v):button(v).click()
   def field(v):return t.get_by_label(v,exact=True).first
   click('Discover');t.get_by_text('Builder routes',exact=True).first.wait_for();click('Builder Desk');t.get_by_text('Project evidence',exact=True).wait_for();t.wait_for_selector('article');t.wait_for_selector('select');field('Search').fill('anthropic')
   btn=button('Save');btn.focus();t.keyboard.press('Enter')
   assert field('Search').input_value()=='anthropic' and t.evaluate("document.activeElement.textContent==='Unsave'")
   click('Economics')
   t.wait_for_selector('section')
   first=t.evaluate('plans.workflow.stages[0].date')
   field('Low price / call').fill('0.004')
   assert first==t.evaluate('plans.workflow.stages[0].date')
   t.locator('section summary').first.click();click('Add to Price Book')
   click('Save copy');t.get_by_text('Price Book',exact=True).wait_for();click('Compare quotes');t.wait_for_selector('.comparison section')
   assert t.locator('.comparison section').count()==2
   click('Build');field('Gas units').fill('100000');field('Gas price · 10⁻¹⁸ USDC').fill('1000000000')
   assert '0.000100000000000000 USDC' in t.inner_text('main')
   click('Gas Envelope');t.get_by_text('1125.000000000000000000 USDC').first.wait_for()
   click('Batch Payout');t.get_by_text('36.66%').first.wait_for()
   click('Preflight Audit');t.get_by_text('READY',exact=True).first.wait_for()
   click('Workspace');t.get_by_text('Price Book',exact=True).wait_for();t.wait_for_selector('article');click('Applications')
   field('Project or program').fill('<script>test</script>');field('Optional date').fill('2026-12-15');click('Save record')
   assert '<script>test</script>' in t.inner_text('main') and not t.locator('main script').count()
   t.reload();assert 'test' in t.inner_text('main')
   click('Edit');field('Project or program').fill('Edited');click('Save record')
   assert 'Edited' in t.inner_text('main')
   t.locator('#lang').click();assert t.locator('html').get_attribute('lang')=='tr'
   for w in (320,375,390,768,1024,1440,1920):
    t.set_viewport_size(dict(width=w,height=844))
    for k in ['today','work','radar','lab','workflow','saved','market','build','gas','batch','preflight','tracker','sources','changes']:
     t.evaluate('(k)=>{history.replaceState(null,"","#"+k);render()}',k)
     assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),(name,w,k)
   assert not requests and not errors,(requests,errors)
   print(name,url.split(':')[0],'PASS interactions + 77 TR layouts',flush=True)
   t.close()
  browser.close()

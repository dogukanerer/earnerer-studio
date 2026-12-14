import copy, unittest, json, subprocess, sys, pathlib, datetime, urllib.error
from unittest.mock import patch
import feed
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'tests' / 'fixtures'))
import v3_update_fixture as update
from test_core import item
sys.path.insert(0,'.')
from reproduce import calculate

class Data(unittest.TestCase):
    def test_duplicate_page(self):
        pages=iter([dict(items=[item()],pagination=dict(total=2,offset=i)) for i in range(2)])
        with self.assertRaises(ValueError):update.fetch_catalog(lambda _:next(pages))
    def test_churn(self):
        pages=iter([dict(items=[item(v)],pagination=dict(total=1,offset=0)) for v in ('7000','15000')])
        with self.assertRaises(ValueError):update.fetch_catalog(lambda _:next(pages))
    def test_rights(self):
        with self.assertRaises(PermissionError):update.catalog()
    def test_zero(self):
        self.assertEqual(update.fetch_catalog(lambda _:dict(items=[],pagination=dict(total=0,offset=0))),([],0))
    def test_coverage(self):
        data=json.loads(pathlib.Path('data/evidence.json').read_text())
        rows=[dict(a,slug=k) for k,a in data['items'].items()]
        rows.extend(dict(slug='t'+str(i),category='other',status='live') for i in range(300))
        x=dict(entities=rows,count=len(rows),version=1,updated=data['updated'])
        self.assertEqual(feed.project(x,{}),data['items'])
        for change in [dict(count=1),dict(entities=None),dict(updated='2099-01-01'),dict(entities=rows[:-1]+rows[:1])]:
            with self.assertRaises(ValueError):feed.project(dict(x,**change),{})
        with self.assertRaises(ValueError):feed.project(x,dict(updated='2098-01-01'))
    @patch('feed.time.sleep')
    @patch('feed.net.build_opener')
    def test_retry(self,op,sleep):
        op.return_value.open.side_effect=[urllib.error.HTTPError('',429,'',{'Retry-After':'5'},None),TimeoutError(),TimeoutError()]
        with self.assertRaises(TimeoutError):feed.fetch(feed.reg['head'])
        self.assertEqual(sleep.call_args_list[0].args,(5,))
    def test_credentials(self):
        self.assertFalse(update.valid_url('https://:pwd@example.org'))
class Math(unittest.TestCase):
    def setUp(self):
        def q(n,a,b,p):return dict(name='Test',id='a'+str(n),terms='',date='2026-01-01T00:00:00.000Z',calls=n,lo=a,hi=b,success=p,rail='manual')
        self.s=dict(tasks=1000,sale=.15,fixed=5,retry=2,fee=0,budget=100,mixed=False,stages=[q(3,.007,.01,95),q(1,.02,.04,90)])
    def js(self,s):
        return json.loads(subprocess.check_output(['node','-e',"""const e=require('./engine.js');try{console.log(JSON.stringify(e.estimate(e.decode(process.argv[1]))))}catch{console.log('null')}""",json.dumps(dict(input=s,version='earnarc/4.0'))]))
    def compare(self,x,y):
        if isinstance(y,dict):
            self.assertEqual(x.keys(),y.keys())
            for k in y:self.compare(x[k],y[k])
        elif isinstance(y,list):
            self.assertEqual(len(x),len(y))
            for a,b in zip(x,y):self.compare(a,b)
        elif type(y)==float:self.assertAlmostEqual(x,y,8)
        else:self.assertEqual(x,y)
    def test_example(self):
        r=self.js(self.s)
        for a,b in zip([r['completed'],*r['cost'],*r['profit']],[982.59354703125,48.83033309375,80.0921399375,67.2968921171875,98.5586989609375]):self.assertAlmostEqual(a,b,10)
    def test_parity(self):
        for p in (0,50,100,95):
            for retry in (1,2,10):
                for tasks in (0,1000):
                    s=dict(self.s,retry=retry,tasks=tasks,sale=0,fee=.003)
                    s['stages'][0]['success']=p
                    r=self.js(s)
                    for k,v in calculate(s).items():
                        self.compare(r[k],v)
    def test_bad(self):
        for d in [dict(tasks=None),dict(tasks=1e22),dict(stages=[]),dict(retry=0),dict(foo='bar')]:self.assertIsNone(self.js(dict(self.s,**d)))
        self.s['stages'][0]['rail']='gateway'
        self.assertIsNone(self.js(self.s))
        self.assertIsNotNone(self.js(dict(self.s,mixed=True)))
        self.s['stages'][0]['rail']='unsupported'
        self.assertIsNone(self.js(dict(self.s,mixed=True)))
    def test_zero_cost(self):
        for q in self.s['stages']:q.update(lo=0,hi=0)
        self.assertEqual(self.js(dict(self.s,fixed=0))['cost'],[0,0])
class Manifest(unittest.TestCase):
    def test_tamper(self):
        from verify import verify
        with self.assertRaises(ValueError):verify(lambda f:'{"files":{"index.html":"bad","reproduce.py":"bad","evidence.json":"bad"}}' if f=='manifest.json' else b'bad')

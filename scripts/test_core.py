import pathlib, sys, unittest, urllib.parse
from unittest.mock import patch
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'tests' / 'fixtures'))
import v3_update_fixture as update

def item(amount='7000',network=update.ARC):
    return {'resource':'https://example.com/search','type':'http','metadata':{'provider':{'name':'Test','category':'WEB_SEARCH_RESEARCH'},'description':'Fixture','method':'GET','supportsCircleGateway':True},'accepts':[{'network':network,'asset':update.USDC,'scheme':'exact','amount':amount,'payTo':'0x'+'1'*40}]}
class TestCore(unittest.TestCase):
    def test_price(self): self.assertEqual(update.normalize([item()])[0]['atomic']/1e6,.007)
    def test_network(self): self.assertEqual(update.normalize([item(network='eip155:8453')]),[])
    def test_invalid_price(self): self.assertEqual(update.normalize([item('NaN')]),[])
    def test_unknown_asset(self):
        x=item();x['accepts'][0]['asset']='0x'+'2'*40;self.assertEqual(update.normalize([x]),[])
    def test_range(self):
        x=item();x['accepts'].append(dict(x['accepts'][0],amount='12000'));r=update.normalize([x])[0];self.assertEqual((r['atomic'],r['maxAtomic']),(7000,12000))
    def test_dedup(self): self.assertEqual(len(update.normalize([item(),item()])),1)
    def test_bad_schema(self):
        with self.assertRaises(ValueError):update.normalize([{}])
    def test_pagination(self):
        def fetch(url):
            o=int(urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)['offset'][0]);x=item();x['resource']+=str(o);return {'items':[x],'pagination':{'total':2,'offset':o}}
        rows,n=update.fetch_catalog(fetch);self.assertEqual((len(rows),n),(2,2))
    def test_truncated(self):
        with self.assertRaises(ValueError):update.fetch_catalog(lambda _: {'items':[],'pagination':{'total':2,'offset':0}})
    def test_atomic_failover(self):
        with patch.object(update,'fetch_catalog',side_effect=ValueError('offline')),patch.object(update,'write') as w:
            with self.assertRaises(ValueError):update.catalog()
            w.assert_not_called()
if __name__=='__main__':unittest.main()

class TestHistory(unittest.TestCase):
    def test_daily_close(self):
        prior={'a':[['2026-12-13',2,3],['2026-12-14',3,4]]}
        self.assertEqual(update.price_history(prior,[{'id':'a','atomic':5,'maxAtomic':6}],'2026-12-14')['a'],[['2026-12-13',2,3],['2026-12-14',5,6]])
    def test_retention_and_gaps(self):
        self.assertEqual(update.price_history({'a':[['2026-10-01',2,3],['2026-12-01',3,4]]},[],'2026-12-14'),{'a':[['2026-12-01',3,4]]})
    def test_bad_url(self): self.assertFalse(update.valid_url('https://[bad'))

class TestUpgrade(unittest.TestCase):
    def test_rail_prices(self):
        x=item(); x['accepts'][0]['extra']={'name':'GatewayWalletBatched'}
        x['accepts'].append(dict(x['accepts'][0],amount='15000',extra={'name':'USD Coin'}))
        row=update.normalize([x])[0]
        self.assertEqual(row['railPrices'],{'gateway':7000,'vanilla':15000})
        self.assertEqual(len(row['offers']),2)
    def test_identical_price_different_rails(self):
        x=item(); x['accepts'][0]['extra']={'name':'GatewayWalletBatched'}
        x['accepts'].append(dict(x['accepts'][0],extra={'assetTransferMethod':'permit2'}))
        self.assertEqual(len(update.normalize([x])[0]['offers']),2)
    def test_unknown_not_vanilla(self):
        self.assertEqual(update.normalize([item()])[0]['railPrices'],{'unknown':7000})
    def test_rail_change_same_global_price(self):
        a=update.normalize([item()])[0]; b=dict(a,railPrices={'gateway':7000})
        self.assertEqual(update.change_ledger({'checked':'2026-12-13','items':[a]},[b],'2026-12-14')[0]['kind'],'price')
    def test_baseline_not_addition(self):
        self.assertEqual(update.change_ledger({'checked':None,'items':[]},update.normalize([item()]),'2026-12-14'),[])
    def test_added_removed(self):
        a=update.normalize([item()])[0]; b=dict(a,id='new')
        self.assertEqual({x['kind'] for x in update.change_ledger({'checked':'2026-12-13','items':[a]},[b],'2026-12-14')},{'added','removed'})
    def test_same_price_no_change(self):
        a=update.normalize([item()])[0]
        self.assertEqual(update.change_ledger({'checked':'2026-12-13','items':[a]},[a],'2026-12-14'),[])

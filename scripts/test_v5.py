import json, random, math, subprocess, sys, unittest, copy, pathlib, urllib.error, datetime as dt
from unittest.mock import patch
import feed
sys.path.insert(0, '.')
from reproduce import calculate, replay

def plan(n=1):
    return dict(tasks=10, retry=1, fixed=5, budget=10, sale=1, fee=0, mixed=False, stages=[dict(name='Test', date='2026-01-02T00:00:00.000Z', id='q' + str(i), terms='', rail='manual', calls=1, lo=0, hi=0, success=100) for i in range(n)])

def js(cases):
    return json.loads(subprocess.check_output(['node', '-e', """const e=require('./engine.js');console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(s=>{try{return e.estimate(s)}catch{return null}})))"""], input=json.dumps(cases).encode()))

def raw(s, ver='earnerer-studio/6.0'):
    return json.dumps(dict(input=s, version=ver)).encode()

class Economics(unittest.TestCase):
    def same(self, a, b):
        if isinstance(a, list):
            self.assertEqual(len(a), len(b))
            for x, y in zip(a, b): self.same(x, y)
        elif isinstance(a, dict):
            self.assertEqual(a.keys(), b.keys())
            for k in a: self.same(a[k], b[k])
        elif isinstance(b, float):
            self.assertTrue(math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-9), (a, b))
        else:
            self.assertEqual(a, b)

    def test_budget(self):
        cases = [dict(plan(), budget=n) for n in (0, 5, 6)]
        for price, budget in [(.1, .3), (1e-12, 1), (.01, 0)]:
            s = dict(plan(), fixed=0, budget=budget)
            s['stages'][0].update(lo=price, hi=price)
            cases.append(s)
        partial = dict(plan(), fixed=5, budget=10)
        partial['stages'][0].update(lo=0, hi=0.5)
        cases.append(partial)
        exact_fixed = dict(plan(), fixed=10, budget=10)
        exact_fixed['stages'][0].update(lo=0.1, hi=0.2)
        cases.append(exact_fixed)
        r = js(cases)
        self.assertEqual([i['capacity'][0] for i in r], [0, None, None, 3, 1000000, 0, 10, 0])
        self.assertEqual([i['budgetState'] for i in r[:3]], ['infeasible', 'unbounded', 'unbounded'])
        self.assertEqual(r[6]['budgetState'], 'partial')
        self.assertEqual(r[6]['capacity'], [10, None])
        self.assertEqual(r[7]['budgetState'], 'bounded')
        self.assertEqual(r[7]['capacity'], [0, 0])
        for i, c in zip(r, cases): self.same(i, calculate(c))

    def test_random(self):
        rng = random.Random(5042)
        cases = []
        for i in range(150):
            s = plan(rng.randint(1, 4))
            s.update(processing=rng.choice([0, 2.5, 100]), retry=rng.choice([1, 2, 10]), fee=.0004, tasks=rng.choice([0, 500, 1000000]))
            for q in s['stages']:
                q.update(success=rng.choice([0, 100, 50, 95, 1e-7]), calls=rng.randint(1, 5), attempts=rng.randint(0, 10), lo=.003, hi=.006, charge=rng.choice(['success', 'all']), latency=8, extra=.0003)
            cases.append(s)
        maxcase = plan(20)
        for q in maxcase['stages']: q.update(calls=10000, success=100, hi=1000, attempts=10)
        cases.append(maxcase)
        for result, s in zip(js(cases), cases):
            self.same(result, calculate(s))
            self.assertLessEqual(result['cost'][1], result['upper'] + 1e-7)

    def test_4_synthetic_templates_exact_parity(self):
        data = json.loads(subprocess.check_output(['node', '-e', """const e=require('./engine.js');console.log(JSON.stringify(e.syntheticTemplates.map(t=>({key:t.key,ev:e.evidence(t.plan)}))))"""]))
        self.assertEqual(len(data), 4)
        self.assertEqual([t['key'] for t in data], ['micro-payment-agent', 'verification-pipeline', 'bonded-task-run', 'settlement-batch'])
        for t in data:
            ev = t['ev']
            self.assertEqual(ev['version'], 'earnerer-studio/6.0')
            py_out = replay(json.dumps(ev).encode())
            self.same(ev['output'], py_out)

    def test_sensitivity_matrix_and_billing_comparison_parity(self):
        s = plan(2)
        s.update(tasks=1000, fixed=5, sale=0.25, retry=3, fee=0.001, budget=200, processing=1.5)
        s['stages'][0].update(calls=2, lo=0.01, hi=0.02, success=90, charge='all')
        s['stages'][1].update(calls=1, lo=0.03, hi=0.05, success=85, charge='success')
        res = json.loads(subprocess.check_output(['node', '-e', """const e=require('./engine.js');const s=JSON.parse(process.argv[1]);console.log(JSON.stringify({mat:e.sensitivityMatrix(s),bill:e.billingComparison(s)}))""", json.dumps(s)]))
        self.assertEqual(res['mat']['shifts'], [-10, -5, 0, 5])
        self.assertEqual(res['mat']['multipliers'], [0.9, 1.0, 1.1])
        for row in res['mat']['rows']:
            for cell in row['cells']:
                clone = copy.deepcopy(s)
                for q in clone['stages']:
                    q['success'] = min(100, max(0, q['success'] + row['shift']))
                    q['lo'] = min(1000, q['lo'] * cell['mult'])
                    q['hi'] = min(1000, max(q['lo'], q['hi'] * cell['mult']))
                py = calculate(clone)
                self.same(cell['profit'], py['profit'])
                self.same(cell['cost'], py['cost'])
        all_s = copy.deepcopy(s)
        suc_s = copy.deepcopy(s)
        for q in all_s['stages']: q['charge'] = 'all'
        for q in suc_s['stages']: q['charge'] = 'success'
        py_all, py_suc = calculate(all_s), calculate(suc_s)
        self.same(res['bill']['all'], py_all)
        self.same(res['bill']['successOnly'], py_suc)
        self.same(res['bill']['costDelta'], [py_all['cost'][0] - py_suc['cost'][0], py_all['cost'][1] - py_suc['cost'][1]])

    def test_bigint_usdc_18_6_converter_and_scale_table(self):
        out = json.loads(subprocess.check_output(['node', '-e', """const e=require('./engine.js');console.log(JSON.stringify({
            a: e.convertUsdc('1.5', 'usdc'),
            b: e.convertUsdc('0.000000000000000001', 'usdc'),
            c: e.convertUsdc('1500000000000000000', 'native18'),
            d: e.convertUsdc('1500000', 'erc20_6'),
            e: e.convertUsdc('0', 'usdc'),
            f: e.convertUsdc('999999999999.123456', 'usdc'),
            scale: e.scaleTable('21000', '1000000000', '5000'),
            bad: ['-1', '1.2.3', 'abc', ''].map(v=>{try{return e.convertUsdc(v,'usdc')}catch{return null}})
        }))"""]))
        self.assertEqual(out['a'], {'humanUsdc': '1.500000000000000000', 'native18': '1500000000000000000', 'erc20_6': '1500000', 'subMicroRemainder': '0', 'exactInErc20': True})
        self.assertEqual(out['b'], {'humanUsdc': '0.000000000000000001', 'native18': '1', 'erc20_6': '0', 'subMicroRemainder': '1', 'exactInErc20': False})
        self.assertEqual(out['c'], out['a'])
        self.assertEqual(out['d'], out['a'])
        self.assertEqual(out['e']['native18'], '0')
        self.assertEqual(out['f']['erc20_6'], '999999999999123456')
        self.assertEqual([r['calls'] for r in out['scale']], [1, 1000, 10000, 100000])
        self.assertEqual(out['scale'][0]['usdc'], '0.005021000000000000')
        self.assertEqual(out['scale'][3]['usdc'], '502.100000000000000000')
        self.assertEqual(out['bad'], [None, None, None, None])

    def test_underflow(self):
        s = plan()
        s['stages'][0].update(calls=10000, success=1)
        self.assertTrue(js([s])[0]['underflow'])
        self.same(js([s])[0], calculate(s))

    def test_invalid(self):
        cases = [dict(plan(), tasks=True), dict(plan(), processing=101)]
        for values in [dict(id='q0'), dict(date='2026-02-31T00:00:00.000Z'), dict(url='https://a:b@host'), dict(charge='free'), dict(extra=-1)]:
            s = plan(2)
            s['stages'][1].update(values)
            cases.append(s)
        self.assertEqual(js(cases), [None] * len(cases))
        for c in cases:
            with self.assertRaises(ValueError): replay(raw(c))

    def test_legacy_v4_and_v5_version_compat(self):
        s = plan(2)
        s['stages'][1]['id'] = s['stages'][0]['id']
        with self.assertRaises(ValueError): replay(raw(s, 'earnerer-studio/5.1'))
        with self.assertRaises(ValueError): replay(raw(s, 'earnerer/5.0'))
        out_py = replay(raw(s, 'earnarc/4.0'))
        out_js = json.loads(subprocess.check_output(['node', '-e', """const e=require('./engine.js');const s=e.decode(process.argv[1]);if(s.stages[0].id===s.stages[1].id)process.exit(2);console.log(JSON.stringify(e.estimate(s)))""", raw(s, 'earnarc/4.0').decode()]))
        self.same(out_js, out_py)
        s2 = plan(1)
        self.same(replay(raw(s2, 'earnerer/5.0')), replay(raw(s2, 'earnerer-studio/5.1')))

    def test_boundary(self):
        b = raw(plan()).ljust(65536)
        replay(b)
        for x in [b + b' ', b'{}', b'{"input":null}', b'{"version":NaN}']:
            with self.assertRaises(ValueError): replay(x)

    def test_units(self):
        text = subprocess.check_output(['node', '-e', """let p=require('./engine.js').payment;console.log(p('2','1','1','3'))"""])
        self.assertEqual(text.strip(), b'0.000003000000000006')

class Sources(unittest.TestCase):
    def setUp(self):
        self.d = feed.parse(feed.P('data/evidence.json').read_bytes())

    def test_endpoint(self):
        with self.assertRaises(ValueError): feed.fetch('https://example.com')
        with self.assertRaises(ValueError): feed.fetch('http://raw.githubusercontent.com/registrai-multichain/arc-ecosystem/' + feed.pin + '/LICENSE')
        with self.assertRaises(ValueError): feed.fetch('https://raw.githubusercontent.com:443/registrai-multichain/arc-ecosystem/' + feed.pin + '/LICENSE')

    def test_approved(self):
        feed.validate(self.d)
        self.assertEqual(len(self.d['items']), 118)
        self.assertEqual(self.d['selected'], 118)
        st = feed.status(self.d)
        self.assertEqual(st['fields']['daily']['status'], 'stale')
        self.assertEqual(st['attribution']['license'], 'https://creativecommons.org/licenses/by/4.0/')

    def test_split_pin_fail_closed_on_any_of_4_files(self):
        sample_readme = (
            "# Arc ecosystem data\n\n"
            "Open data on the Arc ecosystem from Registrai (registrai.cc): 297 projects with status and sources, daily app activity and Arc chain figures. CC BY 4.0. Updated 2026-12-14 UTC.\n\n"
            "297 projects: 142 live on Arc mainnet, 21 deployed, 134 announced. Each has a page.\n\n"
            "- USDC on Arc: 1,940,005,030; EURC: 16,802,682, read from the chain on 14 December 2026.\n\n"
            "## License\nData and this README: CC BY 4.0.\n\n"
            "## Cite\n\n"
            "Registrai, Arc ecosystem data, builder.registrai.cc, CC BY 4.0, retrieved 2026-12-14.\n"
        ).encode()
        routine_readme = (
            "# Arc ecosystem data\n\n"
            "Open data on the Arc ecosystem from Registrai (registrai.cc): 305 projects with status and sources, daily app activity and Arc chain figures. CC BY 4.0. Updated 2027-01-05 UTC.\n\n"
            "305 projects: 150 live on Arc mainnet, 22 deployed, 133 announced. Each has a page.\n\n"
            "- USDC on Arc: 2,100,000,000; EURC: 18,500,000, read from the chain on 5 January 2027.\n\n"
            "## License\nData and this README: CC BY 4.0.\n\n"
            "## Cite\n\n"
            "Registrai, Arc ecosystem data, builder.registrai.cc, CC BY 4.0, retrieved 2027-01-05.\n"
        ).encode()
        license_changed_readme = routine_readme.replace(b'Data and this README: CC BY 4.0.', b'Data and this README: CC BY-NC 4.0.')
        valid_map = {f: (sample_readme if f == 'README.md' else f.encode()) for f in feed.reg['evidence']}
        fake_hashes = {f: feed.digest(b) for f, b in valid_map.items()}
        norm_hash = feed.digest(feed.normalize_readme(sample_readme))
        with patch.dict(feed.reg['evidence'], fake_hashes, clear=True), patch.dict(feed.reg, {'readmeNormalizedSha256': norm_hash}):
            # 1. Exact match passes
            with patch.object(feed, 'fetch', side_effect=lambda u: valid_map[u.split(feed.pin + '/')[1]]):
                feed.terms(feed.pin)
            # 2. Routine daily date/count/supply refresh in README.md passes
            with patch.object(feed, 'fetch', side_effect=lambda u: routine_readme if u.endswith('/README.md') else valid_map[u.split(feed.pin + '/')[1]]):
                feed.terms(feed.pin)
            # 3. ANY word/license change in README.md fails closed (Rights)
            with patch.object(feed, 'fetch', side_effect=lambda u: license_changed_readme if u.endswith('/README.md') else valid_map[u.split(feed.pin + '/')[1]]):
                with self.assertRaises(feed.Rights):
                    feed.terms(feed.pin)
            # 4. Mutating ANY byte of LICENSE, scripts/lib.mjs, or scripts/refresh.mjs fails closed (Rights)
            for mutated in ('LICENSE', 'scripts/lib.mjs', 'scripts/refresh.mjs'):
                def getter(u, m=mutated):
                    path = u.split(feed.pin + '/')[1]
                    return valid_map[path] + (b'1' if path == m else b'')
                with patch.object(feed, 'fetch', side_effect=getter):
                    with self.assertRaises(feed.Rights):
                        feed.terms(feed.pin)

    def test_idempotent_sync_zero_downloads_when_head_unchanged(self):
        with patch.object(feed, 'fetch', side_effect=AssertionError('should not fetch when SHA unchanged')):
            out, changed = feed.sync(self.d, self.d['sha'])
        self.assertFalse(changed)
        self.assertEqual(out, self.d)

    def test_bootstrap_404_allowed_and_500_fails_closed(self):
        err404 = urllib.error.HTTPError(feed.PUBLIC + 'manifest.json', 404, 'Not Found', {}, None)
        err500 = urllib.error.HTTPError(feed.PUBLIC + 'manifest.json', 500, 'Server Error', {}, None)
        with patch.object(feed, 'fetch', side_effect=err404):
            boot = feed.previous(allow_bootstrap=True)
            self.assertEqual(boot['sha'], self.d['sha'])
        with patch.object(feed, 'fetch', side_effect=err500):
            with self.assertRaises(urllib.error.HTTPError):
                feed.previous(allow_bootstrap=True)
        err404.close()
        err500.close()

    def test_suspended(self):
        with patch.object(feed, 'POLICY_HASH', 'foo'), patch.object(feed, 'fetch') as get:
            with self.assertRaises(feed.Rights): feed.terms(feed.pin)
            get.assert_not_called()
        with patch.object(feed, 'fetch', return_value=b'changed terms'):
            with self.assertRaises(feed.Rights): feed.terms(feed.pin)

    def test_review_deadline_fail_closed(self):
        with patch.object(feed, 'stamp', return_value='2027-03-15T00:00:00+00:00'):
            with self.assertRaises(feed.Rights): feed.scope()

    def test_clean_suspended_mode(self):
        clean = dict(schema=5, suspended=True, checked=feed.stamp(), items={}, changes=[])
        feed.validate(clean)
        st = feed.status(clean)
        self.assertEqual(st['status'], 'review-required')
        self.assertNotIn('fields', st)

    def test_predecessor(self):
        with patch.object(feed, 'fetch', side_effect=TimeoutError):
            with self.assertRaises(TimeoutError): feed.previous()
        with patch.object(feed, 'fetch', side_effect=[json.dumps(dict(release='0' * 40, files={'evidence.json': 'bad'})).encode(), b'{}']):
            with self.assertRaises(ValueError): feed.previous()

    def test_policy_renewal_from_suspended(self):
        clean = dict(schema=5, suspended=True, checked='2026-12-14T16:00:00+00:00', items={}, changes=[])
        raw_ev = json.dumps(clean).encode()
        head_sha = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
        manifest = dict(
            schema=5,
            release=head_sha,
            policy='0' * 64,
            source=None,
            checked=clean['checked'],
            suspended=True,
            files={'evidence.json': feed.digest(raw_ev)},
        )
        with patch.object(feed, 'fetch', side_effect=[json.dumps(manifest).encode(), raw_ev]):
            self.assertEqual(feed.previous(), {})

    def test_upstream_growth_allowed_and_collapse_blocked(self):
        rows = [dict(a, slug=k) for k, a in self.d['items'].items()]
        rows.extend(dict(slug='other_' + str(i), category='other', status='live') for i in range(179))
        extra = dict(slug='new-agent-x', name='New Agent X', category='ai-agents', status='announced', url='https://builder.registrai.cc/ecosystem/new-agent-x/', last_reviewed='2026-12-14')
        x = dict(entities=rows + [extra], count=len(rows) + 1, version=1, updated='2026-12-14')
        out = feed.project(x, self.d)
        self.assertEqual(len(out), 119)
        self.assertIn('new-agent-x', out)
        collapsed = [r for r in rows if r['category'] != 'bridges']
        with self.assertRaises(ValueError):
            feed.project(dict(entities=collapsed, count=len(collapsed), version=1, updated='2026-12-14'), self.d)

    def test_historical_correction_fail_closed(self):
        rows = [dict(a, slug=k) for k, a in self.d['items'].items()]
        rows.extend(dict(slug='other_' + str(i), category='other', status='live') for i in range(179))
        eco = json.dumps(dict(entities=rows, count=len(rows), version=1, updated=self.d['updated'])).encode()
        num = json.dumps(dict(self.d['numbers'], version=1)).encode()
        mutated_daily = copy.deepcopy(self.d['daily'])
        mutated_daily[0][1] += 1.0
        csv_bytes = ('snapshot_date,usdc_supply,eurc_supply\n' + '\n'.join(f'{d},{u},{e}' for d, u, e in mutated_daily)).encode()
        with patch.object(feed, 'fetch', side_effect=[eco, num, csv_bytes]):
            with self.assertRaises(ValueError):
                feed.refresh(self.d, self.d['sha'], base='https://raw.githubusercontent.com/registrai-multichain/arc-ecosystem/' + self.d['sha'] + '/')

    def test_injection(self):
        for k in ['tvl_usd', 'all_stablecoins_usd', 'description', 'foreign']:
            d = copy.deepcopy(self.d)
            d['numbers']['stablecoins'][k] = 10
            with self.assertRaises(ValueError): feed.validate(d)
            self.assertNotIn(k, feed.numbers(dict(d['numbers'], version=1))['stablecoins'])

    def test_invalid_dates(self):
        for x in ('2026-10-30', '2026-02-30T00:00:00Z', '2099-01-01T00:00:00Z', '2026-10-31T01:00:00'):
            with self.assertRaises(ValueError): feed.instant(x)

    def test_bad_hosts(self):
        for host in ['builder.registrai.cc.evil.example', 'a@builder.registrai.cc', 'builder.registrai.cc:443']:
            self.assertFalse(feed.valid_url('https://' + host + '/ecosystem/name/'))
        with self.assertRaises(ValueError): feed.Direct().redirect_request(None, None, None, None, None, None)

    def test_daily(self):
        head = b'snapshot_date,usdc_supply,eurc_supply,tvl_usd\n'
        row = b'2026-11-01,3,5,secret\n'
        self.assertEqual(feed.daily(head + row), [['2026-11-01', 3, 5]])
        for bad in (row + row, row.replace(b',3,', b',NaN,'), row.replace(b',3,', b',,')):
            with self.assertRaises(ValueError): feed.daily(head + bad)

    def test_lost_record(self):
        self.d['items'].pop(next(iter(self.d['items'])))
        with self.assertRaises(ValueError): feed.validate(self.d)

    def test_production_isolation_and_rpc_disabled(self):
        rpc = [s for s in feed.policy['sources'] if s['id'] == 'arc-rpc'][0]
        self.assertEqual(rpc['decision'], 'disabled')
        self.assertEqual(rpc['allowedHosts'], [])
        self.assertEqual(rpc['fields'], {})
        for rel in ['scripts/feed.py', 'scripts/build.py', 'scripts/verify.py', 'reproduce.py', '.github/workflows/pages.yml', 'desk.js']:
            text = pathlib.Path(rel).read_text().lower()
            for banned in ('v3_update_fixture', 'import update', 'from update', 'agents.circle.com/api', 'arcbounty.app/api', 'rpc.mainnet.arc.io', 'rpc.testnet.arc.io'):
                self.assertNotIn(banned, text, (rel, banned))
        self.assertFalse(pathlib.Path('scripts/update.py').exists())
        self.assertTrue(pathlib.Path('tests/fixtures/v3_update_fixture.py').exists())

    def test_github_token_scoped_to_api_host_only(self):
        seen = []
        class Resp:
            def __enter__(self): return self
            def __exit__(self, *a): pass
            def read(self, n): return b'{}'
        def fake_open(req, timeout=12):
            seen.append((req.full_url, dict(req.header_items())))
            return Resp()
        with patch.dict('os.environ', {'GITHUB_TOKEN': 'test-ephemeral-token'}), patch('feed.net.build_opener') as op:
            op.return_value.open.side_effect = fake_open
            feed.fetch(feed.reg['head'])
            feed.fetch(feed.reg['base'].format(sha=feed.pin) + 'LICENSE')
            feed.fetch(feed.PUBLIC + 'manifest.json')
        self.assertEqual(seen[0][1].get('Authorization'), 'Bearer test-ephemeral-token')
        self.assertNotIn('Authorization', seen[1][1])
        self.assertNotIn('Authorization', seen[2][1])

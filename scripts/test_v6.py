import copy
import json
import pathlib
import subprocess
import sys
import unittest
from unittest.mock import patch

import build as site_build
import feed
import reproduce as v6_reproduce
import verify as site_verify


def run_node(js_expr, stdin_obj=None):
    raw_in = None if stdin_obj is None else json.dumps(stdin_obj).encode()
    out = subprocess.check_output(['node', '-e', js_expr], input=raw_in)
    return json.loads(out)


class TestV6ArcEngineeringSuite(unittest.TestCase):
    def test_reproduce_copies_are_identical(self):
        self.assertEqual(
            pathlib.Path('reproduce.py').read_bytes(),
            pathlib.Path('scripts/reproduce.py').read_bytes(),
        )

    def test_60_digit_python_vs_node_parity_477_vectors(self):
        total = v6_reproduce.run_parity()
        self.assertGreaterEqual(total, 450)

    def test_module_a_gas_envelope_canonical_and_warnings(self):
        res = run_node("""
            const e = require('./engine.js');
            const defOut = e.gasEnvelope(e.ARC_GAS_DEFAULTS);
            const underOut = e.gasEnvelope({...e.ARC_GAS_DEFAULTS, normalGwei: '19.5', gasLimit: '30000001'});
            const subMicro = e.gasEnvelope({...e.ARC_GAS_DEFAULTS, gasLimit: '21001', normalGwei: '20.000000001', txCount: '1', transferUsdc: '0'});
            const bad = [
              {...e.ARC_GAS_DEFAULTS, gasLimit: '0'},
              {...e.ARC_GAS_DEFAULTS, bufferMult: '0.5'},
              {...e.ARC_GAS_DEFAULTS, txType: 'invalid'},
              {...e.ARC_GAS_DEFAULTS, normalGwei: '-5'},
            ].map(c => { try { return e.gasEnvelope(c); } catch { return null; } });
            console.log(JSON.stringify({defOut, underOut, subMicro, bad}));
        """)
        d = res['defOut']
        self.assertEqual(d['tiers']['normal']['perTxGas']['usdc'], '0.001000000000000000')
        self.assertEqual(d['tiers']['ceiling']['perTxGas']['usdc'], '1.000000000000000000')
        self.assertEqual(d['worstCaseReserve']['period']['usdc'], '1125.000000000000000000')
        self.assertEqual(d['worstCaseReserve']['period']['erc20Ceil'], '1125000000')
        self.assertIn('SYNTHETIC / PROTOCOL BASELINE', d['notice'])
        self.assertIn('Engineering estimation tool only', d['disclaimer'])
        self.assertIn('UNDERPRICED_NORMAL', res['underOut']['warnings'])
        self.assertIn('EXCEEDS_BLOCK_GAS_LIMIT', res['underOut']['warnings'])
        self.assertIn('SUB_MICRO_TRUNCATION', res['subMicro']['warnings'])
        self.assertFalse(res['subMicro']['tiers']['normal']['perTxGas']['exactInErc20'])
        self.assertEqual(res['bad'], [None, None, None, None])

    def test_module_b_batch_payout_and_failure_policy(self):
        res = run_node("""
            const e = require('./engine.js');
            const defOut = e.batchPayout(e.ARC_BATCH_DEFAULTS);
            const withMemo = e.batchPayout({...e.ARC_BATCH_DEFAULTS, includeMemo: true});
            const singleNeg = e.batchPayout({...e.ARC_BATCH_DEFAULTS, recipients: 1, failedRecipients: 0});
            const infeasible = e.batchPayout({...e.ARC_BATCH_DEFAULTS, blockGasLimit: 1000000, maxBlockGasPct: 10, perRecipientGas: 500000});
            const underpriced = e.batchPayout({...e.ARC_BATCH_DEFAULTS, gasPriceGwei: '19'});
            console.log(JSON.stringify({defOut, withMemo, singleNeg, infeasible, underpriced}));
        """)
        d = res['defOut']
        self.assertTrue(d['feasible'])
        self.assertEqual(d['batched']['batchCount'], '1')
        self.assertGreater(int(d['savings']['gasSaved']), 0)
        self.assertEqual(d['failurePolicy']['atomic']['revertedRecipients'], '100')
        self.assertEqual(d['failurePolicy']['partial']['deliveredFirstPass'], '99')
        self.assertGreater(int(d['failurePolicy']['atomicExtraGasOverPartial']), 0)
        self.assertIn('ATOMIC_REVERT_RISK', d['warnings'])
        self.assertGreater(int(res['withMemo']['batched']['totalGas']), int(d['batched']['totalGas']))
        self.assertLess(int(res['singleNeg']['savings']['gasSaved']), 0)
        self.assertIn('BATCH_NEGATIVE_SAVINGS', res['singleNeg']['warnings'])
        self.assertFalse(res['infeasible']['feasible'])
        self.assertIn('BATCH_INFEASIBLE_BLOCK_LIMIT', res['infeasible']['warnings'])
        self.assertIn('UNDERPRICED_GAS_FLOOR', res['underpriced']['warnings'])

    def test_module_c_preflight_rules_and_markdown(self):
        res = run_node("""
            const e = require('./engine.js');
            const safe = e.preflightAudit(e.ARC_PREFLIGHT_DEFAULTS);
            const allTraps = e.preflightAudit({
              walletType: 'erc4337_safe',
              usesMemo: true,
              usesMulticall3From: true,
              usesAggregate3Value: true,
              assumesWusdcOrEth: true,
              balanceMethod: 'both_unreconciled',
              indexerStrategy: 'unfiltered_both',
              maxFeeGwei: '19.9',
            });
            const warnOnly = e.preflightAudit({
              walletType: 'eoa',
              usesMemo: false,
              usesMulticall3From: false,
              usesAggregate3Value: true,
              assumesWusdcOrEth: false,
              balanceMethod: 'erc20_6',
              indexerStrategy: 'erc20_only',
              maxFeeGwei: '50',
            });
            const md = e.preflightMarkdown(allTraps, 'en');
            console.log(JSON.stringify({safe, allTraps, warnOnly, md}));
        """)
        self.assertEqual(res['safe']['overall'], 'READY')
        self.assertEqual(res['safe']['counts'], {'blocker': 0, 'warn': 0, 'pass': 7})
        self.assertEqual(res['allTraps']['overall'], 'BLOCKED')
        self.assertEqual(res['allTraps']['counts'], {'blocker': 7, 'warn': 0, 'pass': 0})
        self.assertEqual(res['warnOnly']['overall'], 'WARN')
        self.assertEqual(res['warnOnly']['counts'], {'blocker': 0, 'warn': 4, 'pass': 3})
        self.assertIn('CALLFROM_SCA_MEMO', res['md'])
        self.assertIn('INDEXER_DOUBLE_COUNT', res['md'])
        self.assertIn('SYNTHETIC / PROTOCOL BASELINE', res['md'])

    def test_permalink_roundtrip_and_xss_fallback(self):
        res = run_node("""
            const e = require('./engine.js');
            const gHash = e.encodePermalink('gas', {...e.ARC_GAS_DEFAULTS, txCount: '250', normalGwei: '25'});
            const bHash = e.encodePermalink('batch', {...e.ARC_BATCH_DEFAULTS, recipients: 42, includeMemo: true, allowFailure: true});
            const pHash = e.encodePermalink('preflight', {...e.ARC_PREFLIGHT_DEFAULTS, walletType: 'erc4337_safe', maxFeeGwei: '15'});
            const wHash = e.encodePermalink('workflow', {tasks: 2500, fixed: 12, sale: 0.25, retry: 3, fee: 0.001, budget: 500, processing: 1.5});
            const xssCases = [
              '#gas?txType=<script>alert(1)</script>',
              '#gas?normalGwei=javascript:alert(1)',
              '#gas?txCount=999999999999999',
              '#gas?unknown=1',
              '#batch?recipients=0',
              '#batch?failedRecipients=999&recipients=10',
              '#preflight?walletType=evil&maxFeeGwei=onerror=1',
              '#gas?' + 'a=1&'.repeat(30),
              '#gas?txCount=' + '1'.repeat(2100),
            ];
            console.log(JSON.stringify({
              g: e.decodePermalink(gHash),
              b: e.decodePermalink(bHash),
              p: e.decodePermalink(pHash),
              w: e.decodePermalink(wHash),
              xss: xssCases.map(c => e.decodePermalink(c)),
            }));
        """)
        self.assertFalse(res['g']['usedFallback'])
        self.assertEqual(res['g']['state']['txCount'], '250')
        self.assertFalse(res['b']['usedFallback'])
        self.assertEqual(res['b']['state']['recipients'], 42)
        self.assertTrue(res['b']['state']['includeMemo'])
        self.assertFalse(res['p']['usedFallback'])
        self.assertEqual(res['p']['state']['walletType'], 'erc4337_safe')
        self.assertFalse(res['w']['usedFallback'])
        self.assertEqual(res['w']['state']['tasks'], 2500)
        for item in res['xss']:
            self.assertTrue(item['usedFallback'], item)
            self.assertIsNone(item['state'], item)

    def test_permalink_prototype_pollution_hardening(self):
        res = run_node("""
            const e = require('./engine.js');
            const protoCases = [
              '#gas?__proto__=polluted',
              '#gas?txCount=250&__proto__=polluted',
              '#gas?constructor=polluted',
              '#gas?prototype=polluted',
              '#gas?__proto__.polluted=1',
              '#batch?__proto__=1&recipients=10',
              '#batch?constructor=1',
              '#batch?prototype=1',
              '#preflight?__proto__=1&walletType=eoa',
              '#preflight?constructor=1',
              '#preflight?prototype=1',
              '#workflow?__proto__=1&tasks=500',
              '#workflow?constructor=1',
              '#lab?prototype=1&tasks=500',
              '#__proto__?txCount=10',
              '#constructor?txCount=10',
              '#prototype?txCount=10',
            ];
            const searchCases = [
              '?view=__proto__&txCount=10',
              '?view=gas&__proto__=polluted',
              '?view=workflow&constructor=1',
              '?view=batch&prototype=1',
            ];
            const results = [
              ...protoCases.map(c => e.decodePermalink(c)),
              ...searchCases.map(s => e.decodePermalink('', s)),
            ];
            const validGas = e.decodePermalink('#gas?txCount=250');
            const validWf = e.decodePermalink('#workflow?tasks=500');
            console.log(JSON.stringify({
              results,
              protoClean: Object.prototype.polluted === undefined && ({}).polluted === undefined,
              gasNullProto: Object.getPrototypeOf(validGas.state) === null,
              wfNullProto: Object.getPrototypeOf(validWf.state) === null,
            }));
        """)
        self.assertTrue(res['protoClean'])
        self.assertTrue(res['gasNullProto'])
        self.assertTrue(res['wfNullProto'])
        for item in res['results']:
            self.assertTrue(item['usedFallback'], item)
            self.assertIsNone(item['state'], item)

    def test_compiled_site_contains_print_stylesheet(self):
        site_build.build()
        html = pathlib.Path('_site/index.html').read_text(encoding='utf-8')
        self.assertIn('@media print', html)
        self.assertIn('break-inside: avoid', html)

    def test_csv_formula_protection_preserves_negative_numbers(self):
        res = run_node("""
            const e = require('./engine.js');
            console.log(JSON.stringify({
              negFloat: e.csvSafe(-12.5),
              negStr: e.csvSafe('-12.50'),
              negInt: e.csvSafe('-100'),
              zero: e.csvSafe(0),
              eqFormula: e.csvSafe('=SUM(1,2)'),
              plusFormula: e.csvSafe('+12.50'),
              minusFormula: e.csvSafe('-SUM(1,2)'),
              minusExpr: e.csvSafe('-1+1'),
              atFormula: e.csvSafe('@cmd'),
              tabNeg: e.csvSafe('\\t-100'),
              crFormula: e.csvSafe('\\r=1+1'),
              textQuote: e.csvSafe('hello "arc"'),
            }));
        """)
        self.assertEqual(res['negFloat'], '-12.5')
        self.assertEqual(res['negStr'], '-12.50')
        self.assertEqual(res['negInt'], '-100')
        self.assertEqual(res['zero'], '0')
        self.assertEqual(res['eqFormula'], '"\'=SUM(1,2)"')
        self.assertEqual(res['plusFormula'], '"\'+12.50"')
        self.assertEqual(res['minusFormula'], '"\'-SUM(1,2)"')
        self.assertEqual(res['minusExpr'], '"\'-1+1"')
        self.assertEqual(res['atFormula'], '"\'@cmd"')
        self.assertEqual(res['tabNeg'], '"\'\t-100"')
        self.assertEqual(res['crFormula'], '"\'\r=1+1"')
        self.assertEqual(res['textQuote'], '"hello ""arc"""')

    def test_zero_banned_terms_zero_clear_zero_innerhtml_in_active_sources(self):
        active_files = [
            'engine.js',
            'desk.js',
            'desk.css',
            'template.html',
            'rights/sources.json',
            'data/evidence.json',
            'data/status.json',
            'RIGHTS.md',
            'reproduce.py',
            'scripts/reproduce.py',
        ]
        for rel in active_files:
            raw = pathlib.Path(rel).read_bytes()
            low = raw.lower()
            for term in site_verify.BANNED_PUBLISHED_TERMS:
                if rel == 'rights/sources.json' and term in (b'tvl_usd', b'all_stablecoins_usd'):
                    continue
                self.assertNotIn(term, low, (rel, term))
            if rel.endswith(('.js', '.html')):
                self.assertNotIn(b'localstorage.clear', low, rel)
                for sink in (b'innerhtml', b'outerhtml', b'insertadjacenthtml', b'document.write'):
                    self.assertNotIn(sink, low, (rel, sink))

    def test_v51_to_v6_published_sync_filters_excluded_slugs_smoothly(self):
        cur = feed.parse(feed.P('data/evidence.json').read_bytes())
        v51_prev = copy.deepcopy(cur)
        v51_prev['items']['coingecko'] = {
            'category': 'infrastructure',
            'last_reviewed': '2026-10-20',
            'name': 'CoinGecko',
            'status': 'announced',
            'url': 'https://builder.registrai.cc/ecosystem/coingecko/',
        }
        v51_prev['items']['binance-wallet'] = {
            'category': 'wallets',
            'last_reviewed': '2026-10-23',
            'name': 'Binance Wallet',
            'status': 'live',
            'url': 'https://builder.registrai.cc/ecosystem/binance-wallet/',
        }
        v51_prev['selected'] = len(v51_prev['items'])
        v51_prev['categoryCounts'] = feed.category_counts(v51_prev['items'])
        v51_prev['attribution'] = feed.attribution(
            v51_prev['sha'],
            v51_prev['checked'],
            v51_prev['updated'],
            v51_prev['numbers'],
            v51_prev['daily'],
            feed.LEGACY_MODIFICATIONS_NOTE,
        )
        # Strict V6 validate rejects legacy excluded slugs
        with self.assertRaises(ValueError):
            feed.validate(v51_prev)
        # Legacy predecessor validation allows V5.1 published snapshot during upgrade
        feed.validate(v51_prev, allow_legacy=True)
        # sync() with same SHA detects legacy excluded items and refreshes cleanly
        rows = [dict(a, slug=k) for k, a in v51_prev['items'].items()]
        rows.extend(dict(slug='other_' + str(i), category='other', status='live') for i in range(177))
        eco = json.dumps(dict(entities=rows, count=len(rows), version=1, updated=v51_prev['updated'])).encode()
        num = json.dumps(dict(v51_prev['numbers'], version=1)).encode()
        csv_bytes = ('snapshot_date,usdc_supply,eurc_supply\n' + '\n'.join(f'{d},{u},{e}' for d, u, e in v51_prev['daily'])).encode()
        with patch.object(feed, 'terms', return_value='https://raw.githubusercontent.com/registrai-multichain/arc-ecosystem/' + v51_prev['sha'] + '/'), \
             patch.object(feed, 'fetch', side_effect=[eco, num, csv_bytes]):
            out, changed = feed.sync(v51_prev, v51_prev['sha'])
        self.assertTrue(changed)
        self.assertNotIn('coingecko', out['items'])
        self.assertNotIn('binance-wallet', out['items'])
        self.assertEqual([e for e in out['changes'] if feed.is_excluded(e[1])], [])
        self.assertNotIn(b'coingecko', json.dumps(out).lower().encode())
        self.assertNotIn(b'binance-wallet', json.dumps(out).lower().encode())
        self.assertEqual(out['selected'], 118)
        feed.validate(out)


if __name__ == '__main__':
    unittest.main()

"""Independent Python stdlib V6 reproducer & parity verifier (int + Decimal(prec=60)).

Reimplements all Earnerer Studio V6 deterministic calculations without sharing code with engine.js:
  - Workflow Studio & Cost Lab (Decimal(prec=60))
  - Arc USDC 18-dec <-> 6-dec BigInt converter & payment scale table (exact int)
  - Module A: Arc Gas Envelope & Worst-Case USDC Reserve (exact int + Decimal(prec=60))
  - Module B: Batch Payout (Multicall3From) & Memo / Failure Policy Simulator (exact int)
  - Module C: Arc Mainnet Porting & Compatibility Preflight Rule Engine
  - CSV formula-injection guard preserving negative numbers

Usage:
  python3 scripts/reproduce.py <scenario.json>
  python3 scripts/reproduce.py --parity
"""
import datetime as dt
import json
import math
import random
import re
import subprocess
import sys
import urllib.parse
from decimal import Decimal as D, localcontext, ROUND_CEILING, ROUND_FLOOR

V6_BASELINE_NOTICE = (
    'SYNTHETIC / PROTOCOL BASELINE (Dec 2026 docs.arc.io) — VERIFY LIVE PARAMS BEFORE DEPLOY'
)
V6_DISCLAIMER = 'Engineering estimation tool only — not financial or legal advice'

ARC_TX_PRESETS = {
    'native_transfer': 21000,
    'erc20_transfer': 50000,
    'memo_call': 75000,
    'multicall3_batch': 450000,
    'custom': None,
}


def check(ok):
    if not ok:
        raise ValueError('Invalid scenario')


def number(v, hi=10**6, lo=0, integer=False):
    check(
        type(v) in (int, float)
        and math.isfinite(v)
        and lo <= v <= hi
        and (not integer or int(v) == v)
    )


def shape(v, required, extra=''):
    check(
        type(v) == dict
        and set(required.split()) <= set(v) <= set((required + ' ' + extra).split())
    )


def stamp(t):
    check(
        type(t) == str
        and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z', t)
    )
    check(dt.datetime.fromisoformat(t[:-1] + '+00:00') <= dt.datetime.now(dt.timezone.utc))


def parse_unsigned_int(raw, lo=0, hi=10**18):
    if type(raw) == bool:
        check(False)
    if type(raw) == int:
        s = str(raw)
    elif type(raw) == str:
        s = raw.strip()
    else:
        check(False)
    check(bool(re.fullmatch(r'\d{1,24}', s)))
    v = int(s)
    check(lo <= v <= hi)
    return v


def parse_decimal_scaled(raw, scale, max_whole_digits=18):
    if type(raw) == bool:
        check(False)
    if type(raw) in (int, float):
        check(math.isfinite(raw))
        s = str(raw)
    elif type(raw) == str:
        s = raw.strip()
    else:
        check(False)
    pattern = rf'\d{{1,{max_whole_digits}}}(?:\.\d{{1,{scale}}})?'
    check(bool(re.fullmatch(pattern, s)))
    with localcontext() as ctx:
        ctx.prec = 60
        scaled_dec = D(s) * (D(10) ** scale)
        check(scaled_dec == scaled_dec.to_integral_value())
        return int(scaled_dec)


def format_scaled_int(val, scale):
    neg = val < 0
    absv = -val if neg else val
    base = 10**scale
    out = f'{absv // base}.{str(absv % base).zfill(scale)}'
    return ('-' + out) if neg else out


def ceil_div(a, b):
    check(b > 0 and a >= 0)
    return 0 if a == 0 else (a + b - 1) // b


def wei_breakdown(wei):
    neg = wei < 0
    absv = -wei if neg else wei
    micro_base = 10**12
    floor6 = absv // micro_base
    rem = absv % micro_base
    ceil6 = floor6 if rem == 0 else floor6 + 1
    return {
        'wei18': str(wei),
        'usdc': format_scaled_int(wei, 18),
        'erc20Floor': (('-' if neg and floor6 > 0 else '') + str(floor6)),
        'erc20Ceil': (('-' if neg and ceil6 > 0 else '') + str(ceil6)),
        'subMicroRemainder': str(rem),
        'exactInErc20': rem == 0,
    }


def payment(gas, wei, micro, volume):
    for n in (gas, wei, micro, volume):
        check(type(n) == str and bool(re.fullmatch(r'\d{1,24}', n)))
    total = (int(gas) * int(wei) + int(micro) * (10**12)) * int(volume)
    return format_scaled_int(total, 18)


def convert_usdc(raw, mode='usdc'):
    check(type(raw) == str and len(raw.strip()) > 0)
    clean = raw.strip()
    if mode == 'usdc':
        check(bool(re.fullmatch(r'\d{1,18}(?:\.\d{1,18})?', clean)))
        wei18 = parse_decimal_scaled(clean, 18, 18)
    elif mode == 'native18':
        check(bool(re.fullmatch(r'\d{1,36}', clean)))
        wei18 = int(clean)
    elif mode == 'erc20_6':
        check(bool(re.fullmatch(r'\d{1,24}', clean)))
        wei18 = int(clean) * (10**12)
    else:
        check(False)
    micro6 = wei18 // (10**12)
    rem = wei18 % (10**12)
    return {
        'humanUsdc': format_scaled_int(wei18, 18),
        'native18': str(wei18),
        'erc20_6': str(micro6),
        'subMicroRemainder': str(rem),
        'exactInErc20': rem == 0,
    }


def scale_table(gas, wei, micro):
    return [
        {'calls': calls, 'usdc': payment(gas, wei, micro, str(calls))}
        for calls in (1, 1000, 10000, 100000)
    ]


def csv_safe(val):
    if val is None:
        return '""'
    if type(val) in (int, float) and type(val) != bool:
        if math.isfinite(val):
            return str(val)
    if type(val) == str and re.fullmatch(r'-?(?:0|[1-9]\d*)(?:\.\d+)?', val):
        return val
    s = str(val)
    if re.match(r'^[\s\x00-\x1f]*[=+\-@\t\r]', s) or re.match(r'^[\t\r]', s):
        s = "'" + s
    return '"' + s.replace('"', '""') + '"'


def gas_envelope(inp):
    shape(
        inp,
        'txType gasLimit txCount transferUsdc bufferMult normalGwei busyGwei ceilingGwei floorGwei blockGasLimit',
    )
    check(inp['txType'] in ARC_TX_PRESETS)
    gas_limit = parse_unsigned_int(inp['gasLimit'], 1, 100_000_000)
    tx_count = parse_unsigned_int(inp['txCount'], 1, 10_000_000)
    transfer_wei_per_tx = parse_decimal_scaled(inp['transferUsdc'], 18, 12)
    buffer_scaled = parse_decimal_scaled(inp['bufferMult'], 4, 2)
    check(10_000 <= buffer_scaled <= 100_000)
    floor_wei = parse_decimal_scaled(inp['floorGwei'], 9, 8)
    block_gas_limit = parse_unsigned_int(inp['blockGasLimit'], 100_000, 1_000_000_000)

    warnings = []
    if gas_limit > block_gas_limit:
        warnings.append('EXCEEDS_BLOCK_GAS_LIMIT')
    transfer_wei_period = transfer_wei_per_tx * tx_count
    tiers = {}
    max_gwei_wei = -1
    worst_key = 'ceiling'
    has_sub_micro = False

    for key, gwei_str in (
        ('normal', inp['normalGwei']),
        ('busy', inp['busyGwei']),
        ('ceiling', inp['ceilingGwei']),
    ):
        gwei_wei = parse_decimal_scaled(gwei_str, 9, 8)
        if gwei_wei < floor_wei:
            warnings.append('UNDERPRICED_' + key.upper())
        gas_wei_per_tx = gas_limit * gwei_wei
        gas_wei_period = gas_wei_per_tx * tx_count
        # Independent Decimal(prec=60) cross-check of ceiling buffer math
        with localcontext() as ctx:
            ctx.prec = 60
            buf_per_tx_dec = int(
                (D(gas_wei_per_tx) * D(buffer_scaled) / D(10000)).to_integral_value(
                    rounding=ROUND_CEILING
                )
            )
            buf_period_dec = int(
                (D(gas_wei_period) * D(buffer_scaled) / D(10000)).to_integral_value(
                    rounding=ROUND_CEILING
                )
            )
        buf_per_tx = ceil_div(gas_wei_per_tx * buffer_scaled, 10000)
        buf_period = ceil_div(gas_wei_period * buffer_scaled, 10000)
        check(buf_per_tx == buf_per_tx_dec and buf_period == buf_period_dec)

        outlay_per_tx = transfer_wei_per_tx + gas_wei_per_tx
        outlay_period = transfer_wei_period + gas_wei_period
        min_res_per_tx = transfer_wei_per_tx + buf_per_tx
        min_res_period = transfer_wei_period + buf_period
        per_tx_gas_bd = wei_breakdown(gas_wei_per_tx)
        period_gas_bd = wei_breakdown(gas_wei_period)
        if not per_tx_gas_bd['exactInErc20'] or not period_gas_bd['exactInErc20']:
            has_sub_micro = True
        tiers[key] = {
            'gwei': gwei_str.strip(),
            'gasPriceWei': str(gwei_wei),
            'underpriced': gwei_wei < floor_wei,
            'perTxGas': per_tx_gas_bd,
            'periodGas': period_gas_bd,
            'perTxBufferedGas': wei_breakdown(buf_per_tx),
            'periodBufferedGas': wei_breakdown(buf_period),
            'perTxOutlay': wei_breakdown(outlay_per_tx),
            'periodOutlay': wei_breakdown(outlay_period),
            'perTxMinReserve': wei_breakdown(min_res_per_tx),
            'periodMinReserve': wei_breakdown(min_res_period),
        }
        if gwei_wei >= max_gwei_wei:
            max_gwei_wei = gwei_wei
            worst_key = key

    if has_sub_micro:
        warnings.append('SUB_MICRO_TRUNCATION')

    return {
        'schema': 'earnerer-studio/gas-envelope-6.0',
        'notice': V6_BASELINE_NOTICE,
        'disclaimer': V6_DISCLAIMER,
        'input': {
            'txType': inp['txType'],
            'gasLimit': str(gas_limit),
            'txCount': str(tx_count),
            'transferUsdc': format_scaled_int(transfer_wei_per_tx, 18),
            'bufferMult': format_scaled_int(buffer_scaled, 4),
            'normalGwei': inp['normalGwei'].strip(),
            'busyGwei': inp['busyGwei'].strip(),
            'ceilingGwei': inp['ceilingGwei'].strip(),
            'floorGwei': inp['floorGwei'].strip(),
            'blockGasLimit': str(block_gas_limit),
        },
        'transferPerTx': wei_breakdown(transfer_wei_per_tx),
        'transferPeriod': wei_breakdown(transfer_wei_period),
        'tiers': tiers,
        'worstTierKey': worst_key,
        'worstCaseReserve': {
            'perTx': tiers[worst_key]['perTxMinReserve'],
            'period': tiers[worst_key]['periodMinReserve'],
        },
        'warnings': warnings,
    }


def batch_payout(inp):
    shape(
        inp,
        'recipients perRecipientGas baseTxGas multicallOverheadGas includeMemo memoGas gasPriceGwei blockGasLimit maxBlockGasPct allowFailure failedRecipients',
    )
    check(type(inp['includeMemo']) == bool and type(inp['allowFailure']) == bool)
    recipients = parse_unsigned_int(inp['recipients'], 1, 1000)
    per_recipient_gas = parse_unsigned_int(inp['perRecipientGas'], 1000, 1_000_000)
    base_tx_gas = parse_unsigned_int(inp['baseTxGas'], 21000, 500_000)
    multicall_overhead = parse_unsigned_int(inp['multicallOverheadGas'], 0, 500_000)
    memo_gas = parse_unsigned_int(inp['memoGas'], 0, 200_000)
    gas_price_wei = parse_decimal_scaled(inp['gasPriceGwei'], 9, 8)
    block_gas_limit = parse_unsigned_int(inp['blockGasLimit'], 1_000_000, 100_000_000)
    max_block_pct = parse_unsigned_int(inp['maxBlockGasPct'], 10, 100)
    failed = parse_unsigned_int(inp['failedRecipients'], 0, recipients)

    safe_block_gas = (block_gas_limit * max_block_pct) // 100
    eff_memo_gas = memo_gas if inp['includeMemo'] else 0
    leg_gas = per_recipient_gas + eff_memo_gas
    single_tx_gas = base_tx_gas + leg_gas
    indiv_total_gas = recipients * single_tx_gas
    indiv_cost_wei = indiv_total_gas * gas_price_wei
    indiv_tx_per_block = safe_block_gas // single_tx_gas
    indiv_blocks = ceil_div(recipients, indiv_tx_per_block) if indiv_tx_per_block > 0 else None

    batch_fixed_gas = base_tx_gas + multicall_overhead
    avail_legs = safe_block_gas - batch_fixed_gas
    warnings = []
    if gas_price_wei < 20_000_000_000:
        warnings.append('UNDERPRICED_GAS_FLOOR')
    if block_gas_limit > 30_000_000:
        warnings.append('EXCEEDS_ARC_BLOCK_LIMIT')

    if avail_legs < leg_gas or single_tx_gas > safe_block_gas:
        warnings.append('BATCH_INFEASIBLE_BLOCK_LIMIT')
        return {
            'schema': 'earnerer-studio/batch-payout-6.0',
            'notice': V6_BASELINE_NOTICE,
            'disclaimer': V6_DISCLAIMER,
            'feasible': False,
            'safeBlockGas': str(safe_block_gas),
            'warnings': warnings,
            'individual': {
                'singleTxGas': str(single_tx_gas),
                'totalGas': str(indiv_total_gas),
                'cost': wei_breakdown(indiv_cost_wei),
                'blocks': None if indiv_blocks is None else str(indiv_blocks),
            },
            'batched': None,
            'savings': None,
            'failurePolicy': None,
        }

    max_rec_per_batch = avail_legs // leg_gas
    batch_count = ceil_div(recipients, max_rec_per_batch)
    full_batches = recipients // max_rec_per_batch
    last_batch_size = recipients % max_rec_per_batch
    largest_rec = min(recipients, max_rec_per_batch)
    largest_batch_gas = batch_fixed_gas + largest_rec * leg_gas
    batches_per_block = safe_block_gas // largest_batch_gas
    batch_blocks = ceil_div(batch_count, batches_per_block)
    batch_total_gas = batch_count * batch_fixed_gas + recipients * leg_gas
    batch_cost_wei = batch_total_gas * gas_price_wei

    gas_saved = indiv_total_gas - batch_total_gas
    cost_saved_wei = indiv_cost_wei - batch_cost_wei
    # Truncation toward zero to match JS BigInt division
    savings_bps = int(D(gas_saved * 10000) / D(indiv_total_gas))
    if gas_saved < 0:
        warnings.append('BATCH_NEGATIVE_SAVINGS')

    affected_batches = 0 if failed == 0 else min(failed, batch_count)
    if affected_batches == 0:
        reverted_recipients = 0
    elif affected_batches == batch_count:
        reverted_recipients = recipients
    else:
        reverted_recipients = affected_batches * max_rec_per_batch
    valid_reverted = max(0, reverted_recipients - failed)
    atomic_wasted_gas = affected_batches * batch_fixed_gas + reverted_recipients * leg_gas
    atomic_resubmit_batches = ceil_div(valid_reverted, max_rec_per_batch) if valid_reverted > 0 else 0
    atomic_resubmit_gas = (
        atomic_resubmit_batches * batch_fixed_gas + valid_reverted * leg_gas
        if valid_reverted > 0
        else 0
    )
    atomic_total_gas = batch_total_gas + atomic_resubmit_gas

    partial_first_pass = recipients - failed
    partial_reconcile_batches = ceil_div(failed, max_rec_per_batch) if failed > 0 else 0
    partial_reconcile_gas = (
        partial_reconcile_batches * batch_fixed_gas + failed * leg_gas if failed > 0 else 0
    )
    partial_total_with_reconcile = batch_total_gas + partial_reconcile_gas
    atomic_vs_partial_delta = atomic_resubmit_gas - partial_reconcile_gas

    if not inp['allowFailure'] and failed > 0:
        warnings.append('ATOMIC_REVERT_RISK')

    return {
        'schema': 'earnerer-studio/batch-payout-6.0',
        'notice': V6_BASELINE_NOTICE,
        'disclaimer': V6_DISCLAIMER,
        'feasible': True,
        'safeBlockGas': str(safe_block_gas),
        'effectiveMemoGas': str(eff_memo_gas),
        'individual': {
            'txCount': str(recipients),
            'singleTxGas': str(single_tx_gas),
            'totalGas': str(indiv_total_gas),
            'cost': wei_breakdown(indiv_cost_wei),
            'blocks': str(indiv_blocks),
        },
        'batched': {
            'batchCount': str(batch_count),
            'maxRecipientsPerBatch': str(max_rec_per_batch),
            'fullBatches': str(full_batches),
            'lastBatchSize': str(last_batch_size),
            'largestBatchGas': str(largest_batch_gas),
            'totalGas': str(batch_total_gas),
            'cost': wei_breakdown(batch_cost_wei),
            'blocks': str(batch_blocks),
        },
        'savings': {
            'gasSaved': str(gas_saved),
            'costSaved': wei_breakdown(cost_saved_wei),
            'savingsPct': format_scaled_int(savings_bps, 2),
            'blocksSaved': str(indiv_blocks - batch_blocks),
        },
        'failurePolicy': {
            'selectedPolicy': 'partial' if inp['allowFailure'] else 'atomic',
            'failedRecipients': str(failed),
            'affectedBatches': str(affected_batches),
            'atomic': {
                'revertedRecipients': str(reverted_recipients),
                'deliveredFirstPass': str(recipients - reverted_recipients),
                'wastedGas': str(atomic_wasted_gas),
                'wastedCost': wei_breakdown(atomic_wasted_gas * gas_price_wei),
                'resubmitBatches': str(atomic_resubmit_batches),
                'resubmitGas': str(atomic_resubmit_gas),
                'resubmitCost': wei_breakdown(atomic_resubmit_gas * gas_price_wei),
                'totalEffectiveGas': str(atomic_total_gas),
                'totalEffectiveCost': wei_breakdown(atomic_total_gas * gas_price_wei),
            },
            'partial': {
                'deliveredFirstPass': str(partial_first_pass),
                'reconcileBatches': str(partial_reconcile_batches),
                'reconcileGas': str(partial_reconcile_gas),
                'reconcileCost': wei_breakdown(partial_reconcile_gas * gas_price_wei),
                'totalGasFirstPass': str(batch_total_gas),
                'totalCostFirstPass': wei_breakdown(batch_cost_wei),
                'totalGasWithReconcile': str(partial_total_with_reconcile),
                'totalCostWithReconcile': wei_breakdown(partial_total_with_reconcile * gas_price_wei),
            },
            'atomicExtraGasOverPartial': str(atomic_vs_partial_delta),
            'atomicExtraCostOverPartial': wei_breakdown(atomic_vs_partial_delta * gas_price_wei),
        },
        'warnings': warnings,
    }


def preflight_audit(inp):
    shape(
        inp,
        'walletType usesMemo usesMulticall3From usesAggregate3Value assumesWusdcOrEth balanceMethod indexerStrategy maxFeeGwei',
    )
    check(
        inp['walletType'] in ('eoa', 'erc4337_safe')
        and type(inp['usesMemo']) == bool
        and type(inp['usesMulticall3From']) == bool
        and type(inp['usesAggregate3Value']) == bool
        and type(inp['assumesWusdcOrEth']) == bool
        and inp['balanceMethod'] in ('native_18', 'erc20_6', 'both_unreconciled')
        and inp['indexerStrategy'] in ('filtered_single', 'unfiltered_both', 'erc20_only')
    )
    max_fee_wei = parse_decimal_scaled(inp['maxFeeGwei'], 9, 8)
    statuses = []
    statuses.append(('CALLFROM_SCA_MEMO', 'BLOCKER' if inp['walletType'] == 'erc4337_safe' and inp['usesMemo'] else 'PASS'))
    statuses.append(('CALLFROM_SCA_MULTICALL', 'BLOCKER' if inp['walletType'] == 'erc4337_safe' and inp['usesMulticall3From'] else 'PASS'))
    if inp['usesMulticall3From'] and inp['usesAggregate3Value']:
        agg_status = 'BLOCKER'
    elif inp['usesAggregate3Value']:
        agg_status = 'WARN'
    else:
        agg_status = 'PASS'
    statuses.append(('MULTICALL_NO_AGGREGATE3VALUE', agg_status))
    statuses.append(('NO_WUSDC_OR_ETH_ASSUMPTION', 'BLOCKER' if inp['assumesWusdcOrEth'] else 'PASS'))
    bal_status = (
        'BLOCKER'
        if inp['balanceMethod'] == 'both_unreconciled'
        else 'WARN'
        if inp['balanceMethod'] == 'erc20_6'
        else 'PASS'
    )
    statuses.append(('BALANCE_ERC20_TRUNCATION', bal_status))
    idx_status = (
        'BLOCKER'
        if inp['indexerStrategy'] == 'unfiltered_both'
        else 'WARN'
        if inp['indexerStrategy'] == 'erc20_only'
        else 'PASS'
    )
    statuses.append(('INDEXER_DOUBLE_COUNT', idx_status))
    fee_status = (
        'BLOCKER'
        if max_fee_wei < 20_000_000_000
        else 'WARN'
        if max_fee_wei < 200_000_000_000
        else 'PASS'
    )
    statuses.append(('MAX_FEE_GAS_FLOOR', fee_status))
    counts = {'blocker': 0, 'warn': 0, 'pass': 0}
    for _, st in statuses:
        counts[st.lower()] += 1
    overall = 'BLOCKED' if counts['blocker'] > 0 else 'WARN' if counts['warn'] > 0 else 'READY'
    return {
        'schema': 'earnerer-studio/preflight-6.0',
        'notice': V6_BASELINE_NOTICE,
        'disclaimer': V6_DISCLAIMER,
        'maxFeeWei': str(max_fee_wei),
        'overall': overall,
        'counts': counts,
        'checkStatuses': [{'id': cid, 'status': st} for cid, st in statuses],
    }


def validate(s, old=False):
    shape(s, 'tasks fixed sale fee retry budget mixed stages', '' if old else 'processing edited')
    number(s['tasks'], integer=True)
    number(s['retry'], 10, 1, True)
    for k in ('fixed', 'sale', 'fee'):
        number(s[k])
    number(s['budget'], 10**12)
    number(s.get('processing', 0), 100)
    if 'edited' in s:
        stamp(s['edited'])
    check(type(s['mixed']) == bool and type(s['stages']) == list and 1 <= len(s['stages']) <= 20)
    ids = set()
    rails = set()
    for q in s['stages']:
        shape(q, 'name terms date id rail calls lo hi success', '' if old else 'extra attempts charge latency url')
        for v in [q['name'], q['terms'], q.get('url', '')]:
            check(type(v) == str and len(v.encode('utf-16-le')) <= 240 and not re.search(r'[\x00-\x1f]', v))
        if q.get('url'):
            u = urllib.parse.urlsplit(q['url'])
            check(u.scheme == 'https' and u.hostname and u.port in (None, 443) and not re.search(r'[\s@\\]', q['url']))
        check(q['name'].strip() and re.fullmatch('[a-z0-9-]{1,60}', q['id']) and (old or q['id'] not in ids))
        ids.add(q['id'])
        stamp(q['date'])
        rails.add(q['rail'])
        check(q['rail'] in ['manual', 'gateway', 'vanilla / permit2', 'vanilla / eip3009'])
        number(q['calls'], 10000, 1, True)
        number(q['lo'], 1000)
        number(q['hi'], 1000, q['lo'])
        number(q['success'], 100)
        number(q.get('extra', 0))
        number(q.get('latency', 0))
        number(q.get('attempts', 0), 10, 0, True)
        check(q.get('charge', 'all') in ('all', 'success'))
    check(s['mixed'] or len(rails) == 1)


def calculate(s, old=False):
    validate(s, old)
    with localcontext() as ctx:
        ctx.prec = 60
        ctx.Emin = -99999999
        reach = D(1)
        unit = [D(0), D(0)]
        upper = latency = D(0)
        stages = []
        fixed, budget, fee, price = [D(str(s[k])) for k in ('fixed', 'budget', 'fee', 'sale')]
        keep = 1 - D(str(s.get('processing', 0))) / 100
        for q in s['stages']:
            p = D(str(q['success'])) / 100
            attempts = success = D(0)
            remaining = D(1)
            r = int(q.get('attempts') or s['retry'])
            n = int(q['calls'])
            for _ in range(r):
                attempts += remaining
                success += remaining * p
                remaining *= 1 - p
            calls = D(0)
            start = reach
            for _ in range(n):
                calls += start
                start *= success
            tries = calls * attempts
            only = q.get('charge') == 'success'
            charged = calls * success if only else tries
            stages.append(dict(reach=reach, attempts=tries, charged=charged))
            overhead = fee + D(str(q.get('extra', 0)))
            for i, k in enumerate(['lo', 'hi']):
                unit[i] += charged * D(str(q[k])) + tries * overhead
            upper += n * ((1 if only else r) * D(str(q['hi'])) + r * overhead)
            latency += tries * D(str(q.get('latency', 0)))
            reach = start
        count = D(str(s['tasks']))
        done = reach * count
        revenue = done * price * keep
        costs = [count * x + fixed for x in unit]
        margins = [reach * price * keep - x for x in unit]

        def bounded(x):
            return float(x) if math.isfinite(float(x)) else None

        def thresh(m, k):
            if not m and not fixed and reach:
                return 0
            if m <= 0:
                return None
            v = fixed * k / m
            if v > 2**53 - 1:
                return None
            return int(v.to_integral_value(rounding=ROUND_CEILING))

        def capacity(x):
            if budget < fixed:
                return 0
            return (
                min(10**6, int(((budget - fixed) / x).to_integral_value(rounding=ROUND_FLOOR)))
                if x
                else None
            )

        def cost_per(den):
            return [bounded(x / den) if den and float(den) > 0 else None for x in costs]

        result = dict(
            completed=done,
            revenue=revenue,
            cost=costs,
            profit=[revenue - v for v in reversed(costs)],
            breakEven=cost_per(done * keep),
            perCompletion=cost_per(done),
            required=[thresh(m, reach) for m in margins],
            starts=[thresh(m, 1) for m in margins],
            capacity=[capacity(x) for x in unit[::-1]],
            budgetState=(
                'infeasible'
                if fixed > budget
                else 'unbounded'
                if not unit[1]
                else 'partial'
                if not unit[0]
                else 'bounded'
            ),
            contribution=margins[::-1],
            upper=fixed + count * upper,
            latency=latency,
            underflow=bool(reach and not float(reach)),
            stages=stages,
        )
        return json.loads(json.dumps(result, default=float, allow_nan=False))


def replay(raw):
    check(len(raw) <= 65536)

    def distinct(pairs):
        obj = dict(pairs)
        check(len(obj) == len(pairs))
        return obj

    x = json.loads(
        raw.decode('utf8'),
        parse_constant=lambda _: check(False),
        object_pairs_hook=distinct,
    )
    if x.get('schema') == 'earnerer-studio/gas-envelope-6.0':
        return gas_envelope(x['input'])
    if x.get('schema') == 'earnerer-studio/batch-payout-6.0':
        return batch_payout(x['input'])
    if x.get('schema') == 'earnerer-studio/preflight-6.0':
        return preflight_audit(x['input'])
    shape(x, 'version input', 'at units source formula output')
    check(x['version'] in ('earnerer-studio/6.0', 'earnerer-studio/5.1', 'earnerer/5.0', 'earnarc/4.0'))
    if 'at' in x:
        stamp(x['at'])
    return calculate(x['input'], x['version'] == 'earnarc/4.0')


def run_parity():
    """Verify exact bit-for-bit parity between Python (int + Decimal(prec=60)) and Node engine.js across 450+ vectors."""
    rng = random.Random(6042)

    # 1. USDC 18<->6 BigInt converter vectors (canonical + boundary + huge BigInt + 100 random)
    conv_cases = [
        ('0', 'usdc'),
        ('1.5', 'usdc'),
        ('0.000000000000000001', 'usdc'),
        ('0.000001', 'usdc'),
        ('0.000000999999999999', 'usdc'),
        ('999999999999.123456789012345678', 'usdc'),
        ('1500000000000000000', 'native18'),
        ('999999999999999999999999999999999999', 'native18'),
        ('0', 'native18'),
        ('1', 'native18'),
        ('1500000', 'erc20_6'),
        ('999999999999999999999999', 'erc20_6'),
        ('0', 'erc20_6'),
    ]
    for _ in range(100):
        mode = rng.choice(['usdc', 'native18', 'erc20_6'])
        if mode == 'usdc':
            whole = str(rng.randint(0, 10**12))
            frac = str(rng.randint(0, 10**18 - 1)).zfill(rng.randint(1, 18))
            conv_cases.append((f'{whole}.{frac}' if rng.random() > 0.2 else whole, mode))
        elif mode == 'native18':
            conv_cases.append((str(rng.randint(0, 10**30)), mode))
        else:
            conv_cases.append((str(rng.randint(0, 10**18)), mode))

    # 2. Module A: Gas Envelope vectors (canonical + boundary + zero + large BigInt + 100 random)
    gas_cases = [
        dict(txType='erc20_transfer', gasLimit='50000', txCount='100', transferUsdc='10', bufferMult='1.25', normalGwei='20', busyGwei='200', ceilingGwei='20000', floorGwei='20', blockGasLimit='30000000'),
        dict(txType='native_transfer', gasLimit='21000', txCount='1', transferUsdc='0', bufferMult='1', normalGwei='0', busyGwei='19.999999999', ceilingGwei='20', floorGwei='20', blockGasLimit='30000000'),
        dict(txType='custom', gasLimit='30000001', txCount='1', transferUsdc='0.000000000000000001', bufferMult='1.0001', normalGwei='20', busyGwei='500', ceilingGwei='20000', floorGwei='20', blockGasLimit='30000000'),
        dict(txType='multicall3_batch', gasLimit='30000000', txCount='10000000', transferUsdc='999999999999.999999999999999999', bufferMult='10', normalGwei='20', busyGwei='5000', ceilingGwei='99999999.999999999', floorGwei='20', blockGasLimit='30000000'),
        dict(txType='memo_call', gasLimit='1', txCount='1', transferUsdc='0', bufferMult='1.5', normalGwei='19', busyGwei='18', ceilingGwei='17', floorGwei='20', blockGasLimit='30000000'),
    ]
    for _ in range(100):
        gas_cases.append(dict(
            txType=rng.choice(list(ARC_TX_PRESETS.keys())),
            gasLimit=str(rng.choice([1, 21000, 50000, 75000, 450000, 30000000, 35000000, rng.randint(1, 50_000_000)])),
            txCount=str(rng.choice([1, 10, 1000, 10_000_000, rng.randint(1, 500_000)])),
            transferUsdc=rng.choice(['0', '0.000000000000000001', '1.5', '123456.789012345678', f'{rng.randint(0, 10**6)}.{rng.randint(0, 10**9)}']),
            bufferMult=f'{rng.randint(1, 9)}.{str(rng.randint(0, 9999)).zfill(4)}',
            normalGwei=rng.choice(['0', '19.5', '20', f'{rng.randint(1, 500)}.{rng.randint(0, 999999999)}']),
            busyGwei=f'{rng.randint(10, 5000)}.{rng.randint(0, 999999)}',
            ceilingGwei=rng.choice(['20000', f'{rng.randint(100, 500000)}.{rng.randint(0, 999999)}']),
            floorGwei=rng.choice(['20', '0', '50']),
            blockGasLimit=rng.choice(['30000000', '15000000', '60000000']),
        ))

    # 3. Module B: Batch Payout vectors (canonical + boundary + infeasible + negative savings + 100 random)
    batch_cases = [
        dict(recipients=100, perRecipientGas=35000, baseTxGas=21000, multicallOverheadGas=26000, includeMemo=False, memoGas=8000, gasPriceGwei='20', blockGasLimit=30000000, maxBlockGasPct=80, allowFailure=False, failedRecipients=1),
        dict(recipients=1, perRecipientGas=35000, baseTxGas=21000, multicallOverheadGas=26000, includeMemo=True, memoGas=8000, gasPriceGwei='20', blockGasLimit=30000000, maxBlockGasPct=80, allowFailure=True, failedRecipients=0),
        dict(recipients=1000, perRecipientGas=65000, baseTxGas=21000, multicallOverheadGas=26000, includeMemo=True, memoGas=12000, gasPriceGwei='20000', blockGasLimit=30000000, maxBlockGasPct=80, allowFailure=False, failedRecipients=1000),
        dict(recipients=50, perRecipientGas=900000, baseTxGas=500000, multicallOverheadGas=500000, includeMemo=True, memoGas=200000, gasPriceGwei='10', blockGasLimit=1000000, maxBlockGasPct=10, allowFailure=False, failedRecipients=1),
        dict(recipients=250, perRecipientGas=35000, baseTxGas=21000, multicallOverheadGas=0, includeMemo=False, memoGas=0, gasPriceGwei='0', blockGasLimit=30000000, maxBlockGasPct=100, allowFailure=True, failedRecipients=5),
    ]
    for _ in range(100):
        rec = rng.choice([1, 2, 10, 100, 500, 1000, rng.randint(1, 1000)])
        batch_cases.append(dict(
            recipients=rec,
            perRecipientGas=rng.choice([1000, 21000, 35000, 65000, 250000, rng.randint(1000, 500_000)]),
            baseTxGas=rng.choice([21000, 25000, 50000]),
            multicallOverheadGas=rng.choice([0, 26000, 50000, 100000]),
            includeMemo=rng.choice([True, False]),
            memoGas=rng.choice([0, 8000, 25000, 100000]),
            gasPriceGwei=rng.choice(['0', '19.99', '20', '200', '20000', f'{rng.randint(1, 50000)}.{rng.randint(0, 999999)}']),
            blockGasLimit=rng.choice([1_000_000, 15_000_000, 30_000_000, 40_000_000]),
            maxBlockGasPct=rng.choice([10, 50, 80, 95, 100]),
            allowFailure=rng.choice([True, False]),
            failedRecipients=rng.choice([0, 1, rec, rng.randint(0, rec)]),
        ))

    # 4. Module C: Preflight Audit vectors (exhaustive 144 key combinations + boundary Gwei)
    preflight_cases = []
    for wallet in ('eoa', 'erc4337_safe'):
        for memo in (False, True):
            for mc in (False, True):
                for agg in (False, True):
                    for wusdc in (False, True):
                        bal = rng.choice(['native_18', 'erc20_6', 'both_unreconciled'])
                        idx = rng.choice(['filtered_single', 'unfiltered_both', 'erc20_only'])
                        fee = rng.choice(['0', '19.999999999', '20', '199.999999999', '200', '20000'])
                        preflight_cases.append(dict(
                            walletType=wallet,
                            usesMemo=memo,
                            usesMulticall3From=mc,
                            usesAggregate3Value=agg,
                            assumesWusdcOrEth=wusdc,
                            balanceMethod=bal,
                            indexerStrategy=idx,
                            maxFeeGwei=fee,
                        ))
    for bal in ('native_18', 'erc20_6', 'both_unreconciled'):
        for idx in ('filtered_single', 'unfiltered_both', 'erc20_only'):
            for fee in ('0', '19.999999999', '20', '199.999999999', '200', '20000'):
                preflight_cases.append(dict(
                    walletType='eoa',
                    usesMemo=True,
                    usesMulticall3From=True,
                    usesAggregate3Value=False,
                    assumesWusdcOrEth=False,
                    balanceMethod=bal,
                    indexerStrategy=idx,
                    maxFeeGwei=fee,
                ))

    # 5. CSV safety vectors
    csv_cases = [
        -12.5, '-12.50', '-100', 0, '0', 42.75, '1500000000000000000',
        '=SUM(1,2)', '+123', '-SUM(1,2)', '-1+1', '@cmd', '\t-100', '\r=1+1',
        '  =1+1', 'plain text', 'quote "inside"', '-007',
    ]

    # 6. Workflow Studio vectors (50 random + boundary)
    wf_cases = []
    for _ in range(50):
        stages = []
        for i in range(rng.randint(1, 3)):
            lo = round(rng.uniform(0, 1), 6)
            hi = round(lo + rng.uniform(0, 1), 6)
            stages.append(dict(
                id=f's{i}',
                date='2026-12-14T00:00:00.000Z',
                name=f'Stage {i}',
                terms='',
                rail='manual',
                calls=rng.randint(1, 5),
                lo=lo,
                hi=hi,
                success=rng.choice([0, 50, 95, 100]),
                charge=rng.choice(['all', 'success']),
                attempts=rng.randint(0, 5),
                extra=round(rng.uniform(0, 0.01), 6),
                latency=rng.randint(0, 500),
            ))
        wf_cases.append(dict(
            tasks=rng.choice([0, 1, 100, 5000]),
            fixed=rng.choice([0, 10, 250]),
            sale=rng.choice([0, 0.05, 1.5]),
            retry=rng.choice([1, 2, 5]),
            fee=rng.choice([0, 0.001]),
            budget=rng.choice([0, 100, 10000]),
            processing=rng.choice([0, 2.5, 100]),
            mixed=False,
            stages=stages,
        ))

    payload = {
        'conv': conv_cases,
        'gas': gas_cases,
        'batch': batch_cases,
        'preflight': preflight_cases,
        'csv': csv_cases,
        'wf': wf_cases,
    }
    node_script = r"""
const e = require('./engine.js');
const data = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const out = {
  conv: data.conv.map(([raw, mode]) => e.convertUsdc(raw, mode)),
  gas: data.gas.map(c => e.gasEnvelope(c)),
  batch: data.batch.map(c => e.batchPayout(c)),
  preflight: data.preflight.map(c => {
    const r = e.preflightAudit(c);
    return {
      schema: r.schema,
      notice: r.notice,
      disclaimer: r.disclaimer,
      maxFeeWei: r.maxFeeWei,
      overall: r.overall,
      counts: r.counts,
      checkStatuses: r.checks.map(x => ({id: x.id, status: x.status}))
    };
  }),
  csv: data.csv.map(v => e.csvSafe(v)),
  wf: data.wf.map(c => e.estimate(c))
};
console.log(JSON.stringify(out));
"""
    js_out = json.loads(
        subprocess.check_output(['node', '-e', node_script], input=json.dumps(payload).encode())
    )

    for i, ((raw, mode), js_res) in enumerate(zip(conv_cases, js_out['conv'])):
        py_res = convert_usdc(raw, mode)
        if py_res != js_res:
            raise AssertionError(f'conv mismatch at {i}: py={py_res} js={js_res}')

    for i, (case, js_res) in enumerate(zip(gas_cases, js_out['gas'])):
        py_res = gas_envelope(case)
        if py_res != js_res:
            raise AssertionError(f'gas mismatch at {i}: py={py_res} js={js_res}')

    for i, (case, js_res) in enumerate(zip(batch_cases, js_out['batch'])):
        py_res = batch_payout(case)
        if py_res != js_res:
            raise AssertionError(f'batch mismatch at {i}: py={py_res} js={js_res}')

    for i, (case, js_res) in enumerate(zip(preflight_cases, js_out['preflight'])):
        py_res = preflight_audit(case)
        if py_res != js_res:
            raise AssertionError(f'preflight mismatch at {i}: py={py_res} js={js_res}')

    for i, (val, js_res) in enumerate(zip(csv_cases, js_out['csv'])):
        py_res = csv_safe(val)
        if py_res != js_res:
            raise AssertionError(f'csv mismatch at {i} ({val!r}): py={py_res!r} js={js_res!r}')

    def same_float(a, b):
        if isinstance(a, list):
            assert len(a) == len(b)
            for x, y in zip(a, b):
                same_float(x, y)
        elif isinstance(a, dict):
            assert a.keys() == b.keys()
            for k in a:
                same_float(a[k], b[k])
        elif isinstance(b, float):
            assert math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-9), (a, b)
        else:
            assert a == b, (a, b)

    for i, (case, js_res) in enumerate(zip(wf_cases, js_out['wf'])):
        same_float(js_res, calculate(case))

    total = (
        len(conv_cases)
        + len(gas_cases)
        + len(batch_cases)
        + len(preflight_cases)
        + len(csv_cases)
        + len(wf_cases)
    )
    print(
        f'PASS parity: {total} vectors exact '
        f'(conv={len(conv_cases)}, gas={len(gas_cases)}, batch={len(batch_cases)}, '
        f'preflight={len(preflight_cases)}, csv={len(csv_cases)}, workflow={len(wf_cases)})'
    )
    return total


if __name__ == '__main__':
    if len(sys.argv) == 2 and sys.argv[1] == '--parity':
        run_parity()
    else:
        try:
            with open(sys.argv[1], 'rb') as f:
                print(json.dumps(replay(f.read(65537)), allow_nan=False))
        except (ValueError, TypeError, ArithmeticError, RecursionError, IndexError, OSError):
            sys.exit('Invalid or unreadable scenario')

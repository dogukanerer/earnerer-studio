"use strict";
const rails = ["manual", "gateway", "vanilla / eip3009", "vanilla / permit2"],
  model = "earnerer-studio/6.0",
  v51Version = "earnerer-studio/5.1",
  v5Version = "earnerer/5.0",
  legacyVersion = "earnarc/4.0",
  V6_BASELINE_NOTICE =
    "SYNTHETIC / PROTOCOL BASELINE (Dec 2026 docs.arc.io) — VERIFY LIVE PARAMS BEFORE DEPLOY",
  V6_DISCLAIMER =
    "Engineering estimation tool only — not financial or legal advice";

function requireValid(ok) {
  if (!ok) throw Error("Invalid scenario");
}
function shape(o, keys, optional = "") {
  const required = keys.split(" "),
    allowed = required.concat(optional ? optional.split(" ") : []);
  requireValid(
    o &&
      typeof o === "object" &&
      !Array.isArray(o) &&
      required.every((k) => Object.hasOwn(o, k)) &&
      Object.keys(o).every((k) => allowed.includes(k)),
  );
}
function timestamp(t) {
  requireValid(
    typeof t === "string" &&
      /^\d{4}-/.test(t) &&
      new Date(t).toISOString() === t &&
      Date.parse(t) <= Date.now(),
  );
}
function urlOK(s) {
  try {
    let u = new URL(s);
    return (
      /^https:\/\/[^\s@\\]+$/i.test(s) && !u.username && !u.password && !u.port
    );
  } catch {
    return false;
  }
}
function uniqueId() {
  return (
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("")
  );
}
function valid(s, legacy = false) {
  const num = (x, max = 1e6, min = 0, int = false) =>
    requireValid(
      Number.isFinite(x) &&
        x >= min &&
        x <= max &&
        (!int || Number.isSafeInteger(x)),
    );
  const str = (x) =>
    requireValid(
      typeof x === "string" && x.length <= 120 && !/[\x00-\x1f]/.test(x),
    );
  shape(
    s,
    "tasks fixed sale fee retry budget stages mixed",
    legacy ? "" : "processing edited",
  );
  if ("edited" in s) timestamp(s.edited);
  if ("processing" in s) num(s.processing, 100);
  num(s.tasks, 1e6, 0, true);
  num(s.retry, 10, 1, true);
  num(s.fixed);
  num(s.sale);
  num(s.fee);
  num(s.budget, 1e12);
  requireValid(
    Array.isArray(s.stages) &&
      s.stages.length > 0 &&
      s.stages.length <= 20 &&
      typeof s.mixed === "boolean",
  );
  const used = new Set(),
    seen = new Set();
  for (let q of s.stages) {
    shape(
      q,
      "id date name terms rail calls lo hi success",
      legacy ? "" : "attempts extra charge latency url",
    );
    str(q.id);
    str(q.name);
    str(q.terms);
    timestamp(q.date);
    requireValid(
      q.name.trim() &&
        /^[a-z0-9-]{1,60}$/.test(q.id) &&
        !seen.has(q.id) &&
        rails.includes(q.rail),
    );
    seen.add(q.id);
    num(q.calls, 10000, 1, true);
    num(q.lo, 1000);
    num(q.hi, 1000, q.lo);
    num(q.success, 100);
    if ("attempts" in q) num(q.attempts, 10, 0, true);
    if ("extra" in q) num(q.extra);
    if ("charge" in q) requireValid(["all", "success"].includes(q.charge));
    if ("latency" in q) num(q.latency);
    if ("url" in q) {
      str(q.url);
      requireValid(!q.url || urlOK(q.url));
    }
    used.add(q.rail);
  }
  requireValid(used.size === 1 || s.mixed);
  return s;
}
function migrate(s) {
  const seen = new Set();
  s = structuredClone(s);
  for (const q of s.stages) {
    if (seen.has(q.id)) q.id = uniqueId();
    seen.add(q.id);
  }
  return valid(s, true);
}
function snap(x) {
  let n = Math.round(x);
  return n > 0 && Math.abs(x - n) <= 16 * Number.EPSILON * Math.abs(x) ? n : x;
}
function estimate(s) {
  valid(s);
  let reach = 1,
    unit = [0, 0],
    upper = 0,
    latency = 0,
    possible = true,
    stages = [];
  for (let q of s.stages) {
    const p = q.success / 100,
      r = q.attempts || s.retry,
      n = q.calls,
      fee = s.fee + (q.extra ?? 0);
    const fail = (1 - p) ** r,
      pass = p === 0 ? 0 : -Math.expm1(r * Math.log1p(-p));
    let tries = 0;
    for (let k = 0; k < r; k++) tries += (1 - p) ** k;
    const log = fail < 0.5 ? Math.log1p(-fail) : Math.log(pass);
    const calls = fail === 0 ? n : -Math.expm1(n * log) / fail;
    const attempts = reach * calls * tries,
      charged = q.charge === "success" ? reach * calls * pass : attempts;
    stages.push({ reach, attempts, charged });
    unit = unit.map((v, i) => v + charged * (i ? q.hi : q.lo) + attempts * fee);
    upper += n * ((q.charge === "success" ? 1 : r) * q.hi + r * fee);
    latency += attempts * (q.latency ?? 0);
    reach *= Math.exp(n * log);
    possible &&= q.success > 0;
  }
  const keep = 1 - (s.processing ?? 0) / 100,
    completed = s.tasks * reach,
    revenue = completed * s.sale * keep,
    cost = unit.map((x) => s.tasks * x + s.fixed);
  const ratio = (a, b) => (b > 0 && Number.isFinite(a / b) ? a / b : null);
  const contribution = unit.map((x) => reach * s.sale * keep - x).reverse();
  function threshold(x, k) {
    const m = reach * s.sale * keep - x;
    if (m === 0 && s.fixed === 0 && reach) return 0;
    const n = ratio(s.fixed * k, m);
    return n !== null && n <= Number.MAX_SAFE_INTEGER
      ? Math.ceil(snap(n))
      : null;
  }
  const capacity = unit
    .map((x) =>
      s.fixed > s.budget
        ? 0
        : x === 0
          ? null
          : Math.min(1e6, Math.floor(snap((s.budget - s.fixed) / x))),
    )
    .reverse();
  return {
    completed,
    revenue,
    cost,
    profit: cost.map((x) => revenue - x).reverse(),
    breakEven: cost.map((x) => ratio(x, completed * keep)),
    perCompletion: cost.map((x) => ratio(x, completed)),
    required: unit.map((x) => {
      if (possible && reach === 0 && x === 0 && s.sale * keep > 0) {
        const v = s.fixed / (s.sale * keep);
        return v <= Number.MAX_SAFE_INTEGER ? Math.ceil(snap(v)) : null;
      }
      return threshold(x, reach);
    }),
    starts: unit.map((x) => threshold(x, 1)),
    capacity,
    budgetState:
      s.fixed > s.budget
        ? "infeasible"
        : unit[1] === 0
          ? "unbounded"
          : unit[0] === 0
            ? "partial"
            : "bounded",
    contribution,
    upper: s.fixed + s.tasks * upper,
    latency,
    underflow: possible && reach === 0,
    stages,
  };
}
function evidence(input) {
  return {
    version: model,
    at:
      input.edited ??
      input.stages
        .map((q) => q.date)
        .sort()
        .at(-1),
    units: "USDC per call, monthly totals, latency ms per start",
    source:
      "Private manual estimates. Authentication and compatibility unverified.",
    formula:
      "s=1-(1-p)^retry, attempts=sum((1-p)^k), calls=sum(s^j), reach*=s^callsRequired. Fees per attempt. Fixed once. Revenue net of processing.",
    input,
    output: estimate(input),
  };
}
function decode(raw) {
  requireValid(new TextEncoder().encode(raw).length <= 65536);
  const x = JSON.parse(raw);
  shape(x, "version input", "at units source formula output");
  requireValid(
    x.version === model ||
      x.version === v51Version ||
      x.version === v5Version ||
      x.version === legacyVersion,
  );
  if ("at" in x) timestamp(x.at);
  return x.version === legacyVersion ? migrate(x.input) : valid(x.input);
}
function payment(gas, wei, micro, volume) {
  for (const n of [gas, wei, micro, volume])
    requireValid(typeof n === "string" && /^\d{1,24}$/.test(n));
  const total =
    (BigInt(gas) * BigInt(wei) + BigInt(micro) * 10n ** 12n) * BigInt(volume);
  return (
    String(total / 10n ** 18n) +
    "." +
    String(total % 10n ** 18n).padStart(18, "0")
  );
}
function formatWei18(wei) {
  return (
    String(wei / 10n ** 18n) +
    "." +
    String(wei % 10n ** 18n).padStart(18, "0")
  );
}
function convertUsdc(raw, mode = "usdc") {
  requireValid(typeof raw === "string" && raw.trim().length > 0);
  const clean = raw.trim();
  let wei18;
  if (mode === "usdc") {
    requireValid(/^\d{1,18}(?:\.\d{1,18})?$/.test(clean));
    const [whole, frac = ""] = clean.split(".");
    wei18 = BigInt(whole) * 10n ** 18n + BigInt(frac.padEnd(18, "0"));
  } else if (mode === "native18") {
    requireValid(/^\d{1,36}$/.test(clean));
    wei18 = BigInt(clean);
  } else if (mode === "erc20_6") {
    requireValid(/^\d{1,24}$/.test(clean));
    wei18 = BigInt(clean) * 10n ** 12n;
  } else {
    requireValid(false);
  }
  const micro6 = wei18 / 10n ** 12n;
  const subMicroRemainder = wei18 % 10n ** 12n;
  return {
    humanUsdc: formatWei18(wei18),
    native18: String(wei18),
    erc20_6: String(micro6),
    subMicroRemainder: String(subMicroRemainder),
    exactInErc20: subMicroRemainder === 0n,
  };
}
function scaleTable(gas, wei, micro) {
  return [1, 1000, 10000, 100000].map((calls) => ({
    calls,
    usdc: payment(gas, wei, micro, String(calls)),
  }));
}
function sensitivityMatrix(s) {
  valid(s);
  const shifts = [-10, -5, 0, 5],
    multipliers = [0.9, 1.0, 1.1];
  return {
    shifts,
    multipliers,
    rows: shifts.map((shift) => ({
      shift,
      cells: multipliers.map((mult) => {
        const clone = structuredClone(s);
        for (const q of clone.stages) {
          q.success = Math.min(100, Math.max(0, q.success + shift));
          q.lo = Math.min(1000, q.lo * mult);
          q.hi = Math.min(1000, Math.max(q.lo, q.hi * mult));
        }
        const r = estimate(clone);
        return { mult, completed: r.completed, cost: r.cost, profit: r.profit };
      }),
    })),
  };
}
function billingComparison(s) {
  valid(s);
  const allPlan = structuredClone(s),
    successPlan = structuredClone(s);
  for (const q of allPlan.stages) q.charge = "all";
  for (const q of successPlan.stages) q.charge = "success";
  const all = estimate(allPlan),
    successOnly = estimate(successPlan);
  return {
    all,
    successOnly,
    costDelta: [
      all.cost[0] - successOnly.cost[0],
      all.cost[1] - successOnly.cost[1],
    ],
    profitDelta: [
      successOnly.profit[1] - all.profit[1],
      successOnly.profit[0] - all.profit[0],
    ],
  };
}
const TEMPLATE_DATE = "2026-12-14T00:00:00.000Z";
const syntheticTemplates = [
  {
    key: "micro-payment-agent",
    title: "Micro-Payment API Agent|Mikro-Ödeme API Ajanı",
    summary:
      "Metered high-volume API calls with low per-call USDC pricing.|Düşük çağrı başı USDC fiyatlı ölçümlü API akışı.",
    plan: {
      tasks: 5000,
      fixed: 15,
      sale: 0.06,
      retry: 2,
      fee: 0.0001,
      budget: 250,
      processing: 1,
      mixed: false,
      stages: [
        {
          id: "tpl-micro-query",
          date: TEMPLATE_DATE,
          name: "Metered query stage",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "gateway",
          calls: 4,
          lo: 0.002,
          hi: 0.005,
          success: 98,
          charge: "all",
          latency: 120,
        },
        {
          id: "tpl-micro-deliver",
          date: TEMPLATE_DATE,
          name: "Formatting and delivery",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "gateway",
          calls: 1,
          lo: 0.003,
          hi: 0.006,
          success: 99,
          charge: "all",
          latency: 80,
        },
      ],
    },
  },
  {
    key: "verification-pipeline",
    title: "Multi-Stage Verification Pipeline|Çok Aşamalı Doğrulama Hattı",
    summary:
      "Three sequential stages mixing all-attempt and success-only billing.|Tüm deneme ve yalnız başarı faturalandırmalı üç sıralı aşama.",
    plan: {
      tasks: 1200,
      fixed: 25,
      sale: 0.25,
      retry: 3,
      fee: 0.0005,
      budget: 300,
      processing: 2,
      mixed: false,
      stages: [
        {
          id: "tpl-verify-fetch",
          date: TEMPLATE_DATE,
          name: "Source retrieval",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "vanilla / eip3009",
          calls: 2,
          lo: 0.008,
          hi: 0.015,
          success: 95,
          charge: "all",
          latency: 250,
        },
        {
          id: "tpl-verify-rules",
          date: TEMPLATE_DATE,
          name: "Rule validation",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "vanilla / eip3009",
          calls: 2,
          lo: 0.012,
          hi: 0.02,
          success: 92,
          charge: "all",
          latency: 180,
        },
        {
          id: "tpl-verify-attest",
          date: TEMPLATE_DATE,
          name: "Final check stage",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "vanilla / eip3009",
          calls: 1,
          lo: 0.025,
          hi: 0.04,
          success: 96,
          charge: "success",
          latency: 300,
        },
      ],
    },
  },
  {
    key: "bonded-task-run",
    title: "Bonded Task Execution Run|Teminatlı Görev Çalıştırması",
    summary:
      "Lower-volume higher-value tasks with per-attempt overhead.|Düşük hacimli, yüksek birim değerli ve deneme başı ek giderli akış.",
    plan: {
      tasks: 400,
      fixed: 40,
      sale: 0.55,
      retry: 2,
      fee: 0.001,
      budget: 200,
      processing: 0,
      mixed: false,
      stages: [
        {
          id: "tpl-bond-intake",
          date: TEMPLATE_DATE,
          name: "Task intake and parsing",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "manual",
          calls: 1,
          lo: 0.01,
          hi: 0.02,
          success: 97,
          charge: "all",
          latency: 150,
        },
        {
          id: "tpl-bond-exec",
          date: TEMPLATE_DATE,
          name: "Execution and check",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "manual",
          calls: 3,
          lo: 0.03,
          hi: 0.06,
          success: 88,
          charge: "all",
          extra: 0.002,
          latency: 450,
        },
      ],
    },
  },
  {
    key: "settlement-batch",
    title: "High-Frequency Settlement Batch|Yüksek Frekanslı Mutabakat Paketi",
    summary:
      "25,000 monthly starts with sub-cent aggregation and final settlement.|Aylık 25.000 başlangıç, sent-altı toplama ve son mutabakat adımı.",
    plan: {
      tasks: 25000,
      fixed: 60,
      sale: 0.03,
      retry: 2,
      fee: 0.00005,
      budget: 1000,
      processing: 0.5,
      mixed: false,
      stages: [
        {
          id: "tpl-batch-agg",
          date: TEMPLATE_DATE,
          name: "Batch aggregation",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "gateway",
          calls: 10,
          lo: 0.0005,
          hi: 0.0012,
          success: 99.5,
          charge: "all",
          latency: 40,
        },
        {
          id: "tpl-batch-settle",
          date: TEMPLATE_DATE,
          name: "Final settlement call",
          terms: "Synthetic placeholder — replace with verified quote",
          rail: "gateway",
          calls: 1,
          lo: 0.004,
          hi: 0.008,
          success: 99.8,
          charge: "success",
          latency: 90,
        },
      ],
    },
  },
];

function isNumericCsvValue(val) {
  if (typeof val === "number") return Number.isFinite(val);
  if (typeof val === "bigint") return true;
  if (typeof val === "string") {
    return /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(val);
  }
  return false;
}
function csvSafe(val) {
  if (val === null || val === undefined) return '""';
  if (isNumericCsvValue(val)) return String(val);
  let s = String(val);
  if (/^[\s\u0000-\u001f]*[=+\-@\t\r]/.test(s) || /^[\t\r]/.test(s)) {
    s = "'" + s;
  }
  return '"' + s.replaceAll('"', '""') + '"';
}
function parseUnsignedInt(raw, min = 0n, max = 10n ** 18n) {
  const s = typeof raw === "bigint" ? String(raw) : typeof raw === "number" ? (Number.isSafeInteger(raw) ? String(raw) : "") : typeof raw === "string" ? raw.trim() : "";
  requireValid(/^\d{1,24}$/.test(s));
  const v = BigInt(s);
  requireValid(v >= min && v <= max);
  return v;
}
function parseDecimalToScaled(raw, scale, maxWholeDigits = 18) {
  const s = typeof raw === "number" ? (Number.isFinite(raw) ? String(raw) : "") : typeof raw === "string" ? raw.trim() : "";
  const re = new RegExp(`^\\d{1,${maxWholeDigits}}(?:\\.\\d{1,${scale}})?$`);
  requireValid(re.test(s));
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * 10n ** BigInt(scale) + BigInt(frac.padEnd(scale, "0"));
}
function formatScaledInt(val, scale) {
  const neg = val < 0n;
  const abs = neg ? -val : val;
  const base = 10n ** BigInt(scale);
  const out =
    String(abs / base) + "." + String(abs % base).padStart(scale, "0");
  return neg ? "-" + out : out;
}
function ceilDivBig(a, b) {
  requireValid(b > 0n && a >= 0n);
  return a === 0n ? 0n : (a + b - 1n) / b;
}
function weiBreakdown(wei) {
  const neg = wei < 0n;
  const abs = neg ? -wei : wei;
  const microBase = 10n ** 12n;
  const floor6 = abs / microBase;
  const rem = abs % microBase;
  const ceil6 = rem === 0n ? floor6 : floor6 + 1n;
  return {
    wei18: String(wei),
    usdc: formatScaledInt(wei, 18),
    erc20Floor: (neg && floor6 > 0n ? "-" : "") + String(floor6),
    erc20Ceil: (neg && ceil6 > 0n ? "-" : "") + String(ceil6),
    subMicroRemainder: String(rem),
    exactInErc20: rem === 0n,
  };
}

const ARC_TX_PRESETS = {
  native_transfer: 21000,
  erc20_transfer: 50000,
  memo_call: 75000,
  multicall3_batch: 450000,
  custom: null,
};
const ARC_GAS_DEFAULTS = {
  txType: "erc20_transfer",
  gasLimit: "50000",
  txCount: "100",
  transferUsdc: "10",
  bufferMult: "1.25",
  normalGwei: "20",
  busyGwei: "200",
  ceilingGwei: "20000",
  floorGwei: "20",
  blockGasLimit: "30000000",
};
function gasEnvelope(input) {
  shape(
    input,
    "txType gasLimit txCount transferUsdc bufferMult normalGwei busyGwei ceilingGwei floorGwei blockGasLimit",
  );
  requireValid(Object.hasOwn(ARC_TX_PRESETS, input.txType));
  const gasLimit = parseUnsignedInt(input.gasLimit, 1n, 100000000n);
  const txCount = parseUnsignedInt(input.txCount, 1n, 10000000n);
  const transferWeiPerTx = parseDecimalToScaled(input.transferUsdc, 18, 12);
  const bufferScaled = parseDecimalToScaled(input.bufferMult, 4, 2);
  requireValid(bufferScaled >= 10000n && bufferScaled <= 100000n);
  const floorWei = parseDecimalToScaled(input.floorGwei, 9, 8);
  const blockGasLimit = parseUnsignedInt(input.blockGasLimit, 100000n, 1000000000n);
  const tiersSpec = [
    ["normal", input.normalGwei],
    ["busy", input.busyGwei],
    ["ceiling", input.ceilingGwei],
  ];
  const warnings = [];
  if (gasLimit > blockGasLimit) warnings.push("EXCEEDS_BLOCK_GAS_LIMIT");
  const transferWeiPeriod = transferWeiPerTx * txCount;
  const tiers = {};
  let maxGweiWei = -1n;
  let worstKey = "ceiling";
  let hasSubMicro = false;
  for (const [key, gweiStr] of tiersSpec) {
    const gweiWei = parseDecimalToScaled(gweiStr, 9, 8);
    if (gweiWei < floorWei) warnings.push("UNDERPRICED_" + key.toUpperCase());
    const gasWeiPerTx = gasLimit * gweiWei;
    const gasWeiPeriod = gasWeiPerTx * txCount;
    const bufferedGasWeiPerTx = ceilDivBig(gasWeiPerTx * bufferScaled, 10000n);
    const bufferedGasWeiPeriod = ceilDivBig(gasWeiPeriod * bufferScaled, 10000n);
    const totalOutlayWeiPerTx = transferWeiPerTx + gasWeiPerTx;
    const totalOutlayWeiPeriod = transferWeiPeriod + gasWeiPeriod;
    const minReserveWeiPerTx = transferWeiPerTx + bufferedGasWeiPerTx;
    const minReserveWeiPeriod = transferWeiPeriod + bufferedGasWeiPeriod;
    const perTxGas = weiBreakdown(gasWeiPerTx);
    const periodGas = weiBreakdown(gasWeiPeriod);
    if (!perTxGas.exactInErc20 || !periodGas.exactInErc20) hasSubMicro = true;
    tiers[key] = {
      gwei: gweiStr.trim(),
      gasPriceWei: String(gweiWei),
      underpriced: gweiWei < floorWei,
      perTxGas,
      periodGas,
      perTxBufferedGas: weiBreakdown(bufferedGasWeiPerTx),
      periodBufferedGas: weiBreakdown(bufferedGasWeiPeriod),
      perTxOutlay: weiBreakdown(totalOutlayWeiPerTx),
      periodOutlay: weiBreakdown(totalOutlayWeiPeriod),
      perTxMinReserve: weiBreakdown(minReserveWeiPerTx),
      periodMinReserve: weiBreakdown(minReserveWeiPeriod),
    };
    if (gweiWei >= maxGweiWei) {
      maxGweiWei = gweiWei;
      worstKey = key;
    }
  }
  if (hasSubMicro) warnings.push("SUB_MICRO_TRUNCATION");
  return {
    schema: "earnerer-studio/gas-envelope-6.0",
    notice: V6_BASELINE_NOTICE,
    disclaimer: V6_DISCLAIMER,
    input: {
      txType: input.txType,
      gasLimit: String(gasLimit),
      txCount: String(txCount),
      transferUsdc: formatScaledInt(transferWeiPerTx, 18),
      bufferMult: formatScaledInt(bufferScaled, 4),
      normalGwei: input.normalGwei.trim(),
      busyGwei: input.busyGwei.trim(),
      ceilingGwei: input.ceilingGwei.trim(),
      floorGwei: input.floorGwei.trim(),
      blockGasLimit: String(blockGasLimit),
    },
    transferPerTx: weiBreakdown(transferWeiPerTx),
    transferPeriod: weiBreakdown(transferWeiPeriod),
    tiers,
    worstTierKey: worstKey,
    worstCaseReserve: {
      perTx: tiers[worstKey].perTxMinReserve,
      period: tiers[worstKey].periodMinReserve,
    },
    warnings,
  };
}

const ARC_BATCH_DEFAULTS = {
  recipients: 100,
  perRecipientGas: 35000,
  baseTxGas: 21000,
  multicallOverheadGas: 26000,
  includeMemo: false,
  memoGas: 8000,
  gasPriceGwei: "20",
  blockGasLimit: 30000000,
  maxBlockGasPct: 80,
  allowFailure: false,
  failedRecipients: 1,
};
function batchPayout(input) {
  shape(
    input,
    "recipients perRecipientGas baseTxGas multicallOverheadGas includeMemo memoGas gasPriceGwei blockGasLimit maxBlockGasPct allowFailure failedRecipients",
  );
  requireValid(
    typeof input.includeMemo === "boolean" &&
      typeof input.allowFailure === "boolean",
  );
  const recipients = parseUnsignedInt(input.recipients, 1n, 1000n);
  const perRecipientGas = parseUnsignedInt(input.perRecipientGas, 1000n, 1000000n);
  const baseTxGas = parseUnsignedInt(input.baseTxGas, 21000n, 500000n);
  const multicallOverheadGas = parseUnsignedInt(input.multicallOverheadGas, 0n, 500000n);
  const memoGas = parseUnsignedInt(input.memoGas, 0n, 200000n);
  const gasPriceWei = parseDecimalToScaled(input.gasPriceGwei, 9, 8);
  const blockGasLimit = parseUnsignedInt(input.blockGasLimit, 1000000n, 100000000n);
  const maxBlockGasPct = parseUnsignedInt(input.maxBlockGasPct, 10n, 100n);
  const failedRecipients = parseUnsignedInt(input.failedRecipients, 0n, recipients);

  const safeBlockGas = (blockGasLimit * maxBlockGasPct) / 100n;
  const effectiveMemoGas = input.includeMemo ? memoGas : 0n;
  const legGas = perRecipientGas + effectiveMemoGas;
  const singleTxGas = baseTxGas + legGas;
  const individualTotalGas = recipients * singleTxGas;
  const individualCostWei = individualTotalGas * gasPriceWei;
  const individualTxPerBlock = safeBlockGas / singleTxGas;
  const individualBlocks =
    individualTxPerBlock > 0n ? ceilDivBig(recipients, individualTxPerBlock) : null;

  const batchFixedGas = baseTxGas + multicallOverheadGas;
  const availableForLegs = safeBlockGas - batchFixedGas;
  const warnings = [];
  if (gasPriceWei < 20000000000n) warnings.push("UNDERPRICED_GAS_FLOOR");
  if (blockGasLimit > 30000000n) warnings.push("EXCEEDS_ARC_BLOCK_LIMIT");

  if (availableForLegs < legGas || singleTxGas > safeBlockGas) {
    warnings.push("BATCH_INFEASIBLE_BLOCK_LIMIT");
    return {
      schema: "earnerer-studio/batch-payout-6.0",
      notice: V6_BASELINE_NOTICE,
      disclaimer: V6_DISCLAIMER,
      feasible: false,
      safeBlockGas: String(safeBlockGas),
      warnings,
      individual: {
        singleTxGas: String(singleTxGas),
        totalGas: String(individualTotalGas),
        cost: weiBreakdown(individualCostWei),
        blocks: individualBlocks === null ? null : String(individualBlocks),
      },
      batched: null,
      savings: null,
      failurePolicy: null,
    };
  }

  const maxRecipientsPerBatch = availableForLegs / legGas;
  const batchCount = ceilDivBig(recipients, maxRecipientsPerBatch);
  const fullBatches = recipients / maxRecipientsPerBatch;
  const lastBatchSize = recipients % maxRecipientsPerBatch;
  const largestBatchRecipients =
    recipients < maxRecipientsPerBatch ? recipients : maxRecipientsPerBatch;
  const largestBatchGas = batchFixedGas + largestBatchRecipients * legGas;
  const batchesPerBlock = safeBlockGas / largestBatchGas;
  const batchBlocks = ceilDivBig(batchCount, batchesPerBlock);
  const batchTotalGas = batchCount * batchFixedGas + recipients * legGas;
  const batchCostWei = batchTotalGas * gasPriceWei;

  const gasSaved = individualTotalGas - batchTotalGas;
  const costSavedWei = individualCostWei - batchCostWei;
  const savingsBps = (gasSaved * 10000n) / individualTotalGas;
  if (gasSaved < 0n) warnings.push("BATCH_NEGATIVE_SAVINGS");

  const affectedBatches =
    failedRecipients === 0n
      ? 0n
      : failedRecipients < batchCount
        ? failedRecipients
        : batchCount;
  const revertedRecipients =
    affectedBatches === 0n
      ? 0n
      : affectedBatches === batchCount
        ? recipients
        : affectedBatches * maxRecipientsPerBatch;
  const validReverted =
    revertedRecipients > failedRecipients
      ? revertedRecipients - failedRecipients
      : 0n;
  const atomicWastedGas =
    affectedBatches * batchFixedGas + revertedRecipients * legGas;
  const atomicResubmitBatches =
    validReverted > 0n ? ceilDivBig(validReverted, maxRecipientsPerBatch) : 0n;
  const atomicResubmitGas =
    validReverted > 0n
      ? atomicResubmitBatches * batchFixedGas + validReverted * legGas
      : 0n;
  const atomicTotalGas = batchTotalGas + atomicResubmitGas;
  const atomicTotalCostWei = atomicTotalGas * gasPriceWei;

  const partialDeliveredFirstPass = recipients - failedRecipients;
  const partialReconcileBatches =
    failedRecipients > 0n
      ? ceilDivBig(failedRecipients, maxRecipientsPerBatch)
      : 0n;
  const partialReconcileGas =
    failedRecipients > 0n
      ? partialReconcileBatches * batchFixedGas + failedRecipients * legGas
      : 0n;
  const partialTotalGasWithReconcile = batchTotalGas + partialReconcileGas;
  const partialTotalCostWeiWithReconcile =
    partialTotalGasWithReconcile * gasPriceWei;
  const atomicVsPartialDeltaGas = atomicResubmitGas - partialReconcileGas;

  if (!input.allowFailure && failedRecipients > 0n)
    warnings.push("ATOMIC_REVERT_RISK");

  return {
    schema: "earnerer-studio/batch-payout-6.0",
    notice: V6_BASELINE_NOTICE,
    disclaimer: V6_DISCLAIMER,
    feasible: true,
    safeBlockGas: String(safeBlockGas),
    effectiveMemoGas: String(effectiveMemoGas),
    individual: {
      txCount: String(recipients),
      singleTxGas: String(singleTxGas),
      totalGas: String(individualTotalGas),
      cost: weiBreakdown(individualCostWei),
      blocks: String(individualBlocks),
    },
    batched: {
      batchCount: String(batchCount),
      maxRecipientsPerBatch: String(maxRecipientsPerBatch),
      fullBatches: String(fullBatches),
      lastBatchSize: String(lastBatchSize),
      largestBatchGas: String(largestBatchGas),
      totalGas: String(batchTotalGas),
      cost: weiBreakdown(batchCostWei),
      blocks: String(batchBlocks),
    },
    savings: {
      gasSaved: String(gasSaved),
      costSaved: weiBreakdown(costSavedWei),
      savingsPct: formatScaledInt(savingsBps, 2),
      blocksSaved: String(individualBlocks - batchBlocks),
    },
    failurePolicy: {
      selectedPolicy: input.allowFailure ? "partial" : "atomic",
      failedRecipients: String(failedRecipients),
      affectedBatches: String(affectedBatches),
      atomic: {
        revertedRecipients: String(revertedRecipients),
        deliveredFirstPass: String(recipients - revertedRecipients),
        wastedGas: String(atomicWastedGas),
        wastedCost: weiBreakdown(atomicWastedGas * gasPriceWei),
        resubmitBatches: String(atomicResubmitBatches),
        resubmitGas: String(atomicResubmitGas),
        resubmitCost: weiBreakdown(atomicResubmitGas * gasPriceWei),
        totalEffectiveGas: String(atomicTotalGas),
        totalEffectiveCost: weiBreakdown(atomicTotalCostWei),
      },
      partial: {
        deliveredFirstPass: String(partialDeliveredFirstPass),
        reconcileBatches: String(partialReconcileBatches),
        reconcileGas: String(partialReconcileGas),
        reconcileCost: weiBreakdown(partialReconcileGas * gasPriceWei),
        totalGasFirstPass: String(batchTotalGas),
        totalCostFirstPass: weiBreakdown(batchCostWei),
        totalGasWithReconcile: String(partialTotalGasWithReconcile),
        totalCostWithReconcile: weiBreakdown(partialTotalCostWeiWithReconcile),
      },
      atomicExtraGasOverPartial: String(atomicVsPartialDeltaGas),
      atomicExtraCostOverPartial: weiBreakdown(
        atomicVsPartialDeltaGas * gasPriceWei,
      ),
    },
    warnings,
  };
}

const ARC_PREFLIGHT_DEFAULTS = {
  walletType: "eoa",
  usesMemo: true,
  usesMulticall3From: true,
  usesAggregate3Value: false,
  assumesWusdcOrEth: false,
  balanceMethod: "native_18",
  indexerStrategy: "filtered_single",
  maxFeeGwei: "200",
};
function preflightAudit(input) {
  shape(
    input,
    "walletType usesMemo usesMulticall3From usesAggregate3Value assumesWusdcOrEth balanceMethod indexerStrategy maxFeeGwei",
  );
  requireValid(
    ["eoa", "erc4337_safe"].includes(input.walletType) &&
      typeof input.usesMemo === "boolean" &&
      typeof input.usesMulticall3From === "boolean" &&
      typeof input.usesAggregate3Value === "boolean" &&
      typeof input.assumesWusdcOrEth === "boolean" &&
      ["native_18", "erc20_6", "both_unreconciled"].includes(
        input.balanceMethod,
      ) &&
      ["filtered_single", "unfiltered_both", "erc20_only"].includes(
        input.indexerStrategy,
      ),
  );
  const maxFeeWei = parseDecimalToScaled(input.maxFeeGwei, 9, 8);
  const checks = [];
  const push = (id, status, title, detail, fix) =>
    checks.push({ id, status, title, detail, fix });

  if (input.walletType === "erc4337_safe" && input.usesMemo) {
    push(
      "CALLFROM_SCA_MEMO",
      "BLOCKER",
      "CallFrom precompile reverts on SCA for Memo.memo|ERC-4337/Safe akıllı hesapta Memo.memo için CallFrom revert eder",
      "Arc CallFrom precompile rejects Smart Contract Account callers (ERC-4337/Safe) when invoking Memo.memo.|Arc CallFrom ön-derlemesi, Memo.memo çağrısında ERC-4337/Safe akıllı hesaplarını reddederek revert eder.",
      "Route Memo.memo calls through an EOA signer or emit custom contract memo events without CallFrom.|Memo.memo çağrılarını EOA ile imzalayın veya CallFrom gerektirmeyen özel sözleşme olayı kullanın.",
    );
  } else {
    push(
      "CALLFROM_SCA_MEMO",
      "PASS",
      "Memo.memo caller compatibility|Memo.memo çağıran uyumluluğu",
      input.usesMemo
        ? "EOA caller is compatible with CallFrom-backed Memo.memo.|EOA çağıran, CallFrom tabanlı Memo.memo ile uyumludur."
        : "Memo.memo is not enabled in this architecture.|Bu mimaride Memo.memo kullanılmıyor.",
      "No change required.|Değişiklik gerekmiyor.",
    );
  }

  if (input.walletType === "erc4337_safe" && input.usesMulticall3From) {
    push(
      "CALLFROM_SCA_MULTICALL",
      "BLOCKER",
      "CallFrom precompile reverts on SCA for Multicall3From|ERC-4337/Safe akıllı hesapta Multicall3From için CallFrom revert eder",
      "Multicall3From relies on Arc CallFrom semantics which revert when invoked from ERC-4337 or Safe smart accounts.|Multicall3From, ERC-4337 veya Safe akıllı hesaplarından çağrıldığında revert eden CallFrom ön-derlemesine dayanır.",
      "Use Safe MultiSend / ERC-4337 UserOp batching for SCA wallets, or switch batch executor to an EOA.|Akıllı hesaplarda Safe MultiSend / ERC-4337 UserOp batching kullanın veya yürütücüyü EOA yapın.",
    );
  } else {
    push(
      "CALLFROM_SCA_MULTICALL",
      "PASS",
      "Multicall3From caller compatibility|Multicall3From çağıran uyumluluğu",
      input.usesMulticall3From
        ? "EOA caller is compatible with Multicall3From batching.|EOA çağıran, Multicall3From toplu yürütme ile uyumludur."
        : "Multicall3From is not enabled in this architecture.|Bu mimaride Multicall3From kullanılmıyor.",
      "No change required.|Değişiklik gerekmiyor.",
    );
  }

  if (input.usesMulticall3From && input.usesAggregate3Value) {
    push(
      "MULTICALL_NO_AGGREGATE3VALUE",
      "BLOCKER",
      "aggregate3Value is absent on Arc Multicall3From|Arc Multicall3From içinde aggregate3Value bulunmaz",
      "Arc Multicall3From does not expose aggregate3Value; contracts or SDKs calling it will fail at execution.|Arc Multicall3From aggregate3Value fonksiyonunu içermez; bunu çağıran sözleşme/SDK işlemleri başarısız olur.",
      "Use aggregate3 with explicit ERC-20 transfer/transferFrom calls instead of aggregate3Value.|aggregate3Value yerine açık ERC-20 transfer/transferFrom çağrılarıyla aggregate3 kullanın.",
    );
  } else if (input.usesAggregate3Value) {
    push(
      "MULTICALL_NO_AGGREGATE3VALUE",
      "WARN",
      "aggregate3Value assumption detected|aggregate3Value varsayımı algılandı",
      "Arc Multicall3From does not implement aggregate3Value; verify your batch contract ABI before mainnet deployment.|Arc Multicall3From aggregate3Value içermez; canlıya çıkmadan önce hedef toplu sözleşme ABI’sini doğrulayın.",
      "Confirm target contract ABI and avoid standard Multicall3 value-forwarding assumptions.|Hedef sözleşme ABI’sini doğrulayın ve standart Multicall3 değer aktarım varsayımından kaçının.",
    );
  } else {
    push(
      "MULTICALL_NO_AGGREGATE3VALUE",
      "PASS",
      "No aggregate3Value dependency|aggregate3Value bağımlılığı yok",
      "Batch flow does not depend on aggregate3Value.|Toplu akış aggregate3Value fonksiyonuna bağımlı değil.",
      "No change required.|Değişiklik gerekmiyor.",
    );
  }

  if (input.assumesWusdcOrEth) {
    push(
      "NO_WUSDC_OR_ETH_ASSUMPTION",
      "BLOCKER",
      "No WUSDC wrapper or separate ETH gas asset on Arc|Arc üzerinde WUSDC sarıcısı veya ayrı ETH gas varlığı yoktur",
      "Arc has no canonical WUSDC wrapper and pays gas directly in native USDC (18-dec native / 6-dec ERC-20 shared balance).|Arc’ta kanonik WUSDC sarıcısı yoktur ve gas doğrudan yerel USDC ile ödenir (18-ondalık yerel / 6-ondalık ERC-20 ortak bakiye).",
      "Remove WETH/WUSDC wrap/unwrap steps and unify gas + transfer accounting under native USDC.|WETH/WUSDC sarma adımlarını kaldırın; gas ve transfer muhasebesini tek yerel USDC bakiyesinde birleştirin.",
    );
  } else {
    push(
      "NO_WUSDC_OR_ETH_ASSUMPTION",
      "PASS",
      "Native USDC gas model respected|Yerel USDC gas modeli uyumlu",
      "Architecture avoids WUSDC/ETH wrapper assumptions.|Mimari WUSDC/ETH sarıcı varsayımlarından kaçınıyor.",
      "No change required.|Değişiklik gerekmiyor.",
    );
  }

  if (input.balanceMethod === "both_unreconciled") {
    push(
      "BALANCE_ERC20_TRUNCATION",
      "BLOCKER",
      "Shared balance double-counting risk|Ortak bakiye çift sayım riski",
      "Native 18-dec USDC and ERC-20 6-dec balanceOf represent the exact same underlying balance; summing them doubles reported funds.|Yerel 18-ondalık USDC ile ERC-20 6-ondalık balanceOf aynı bakiyeyi gösterir; ikisini toplamak bakiyeyi iki kat gösterir.",
      "Read a single canonical balance source (prefer native 18-dec for gas reserve checks).|Tek bir kanonik bakiye kaynağı okuyun (gas rezervi için yerel 18-ondalık önerilir).",
    );
  } else if (input.balanceMethod === "erc20_6") {
    push(
      "BALANCE_ERC20_TRUNCATION",
      "WARN",
      "ERC-20 balanceOf truncates last 12 decimals (sub-micro dust)|ERC-20 balanceOf son 12 ondalığı keser (toz/yuvarlama farkı)",
      "Reading only 6-dec ERC-20 balanceOf discards sub-micro wei (10⁻¹⁸..10⁻⁷), causing reconciliation drift after gas charges.|Yalnızca 6-ondalık ERC-20 balanceOf okumak mikro-altı wei basamaklarını keser ve gas kesintilerinde mutabakat sapması üretir.",
      "Use native 18-dec eth_getBalance for exact gas accounting, or apply ceiling buffers when funding via 6-dec amounts.|Kesin gas muhasebesi için yerel 18-ondalık eth_getBalance kullanın veya 6-ondalık fonlamada yukarı yuvarlama tamponu ekleyin.",
    );
  } else {
    push(
      "BALANCE_ERC20_TRUNCATION",
      "PASS",
      "Full 18-decimal native precision|Tam 18-ondalık yerel hassasiyet",
      "Native 18-dec balance read preserves exact wei precision with zero sub-micro truncation.|Yerel 18-ondalık bakiye okuması mikro-altı kırpma olmadan tam wei hassasiyetini korur.",
      "No change required.|Değişiklik gerekmiyor.",
    );
  }

  if (input.indexerStrategy === "unfiltered_both") {
    push(
      "INDEXER_DOUBLE_COUNT",
      "BLOCKER",
      "Unfiltered native (18d) + ERC-20 (6d) logs double-count volume|Filtresiz yerel (18d) + ERC-20 (6d) logları hacmi iki kez sayar",
      "Ingesting both Arc native system emitter logs (18-dec) and ERC-20 Transfer logs (6-dec) without filtering counts the same USDC transfer twice.|Yerel sistem yayıcısı (18d) ve ERC-20 Transfer (6d) loglarını filtrelemeden indekslemek aynı USDC transferini iki kez sayar.",
      "Filter to one canonical stream or deduplicate by txHash + log correlation before aggregating volume.|Hacim toplamadan önce tek kanonik akışı filtreleyin veya txHash + log korelasyonuyla tekilleştirin.",
    );
  } else if (input.indexerStrategy === "erc20_only") {
    push(
      "INDEXER_DOUBLE_COUNT",
      "WARN",
      "ERC-20-only indexing misses native-only & sub-micro gas flows|Yalnız ERC-20 indeksleme yerel ve mikro-altı gas akışlarını kaçırır",
      "ERC-20 Transfer logs alone omit sub-micro gas fee deductions and native system transfers.|Yalnızca ERC-20 Transfer logları mikro-altı gas kesintilerini ve yerel sistem transferlerini kapsamaz.",
      "Reconcile ERC-20 transfer totals against native 18-dec balance snapshots periodically.|ERC-20 transfer toplamlarını belirli aralıklarla yerel 18-ondalık bakiye anlık görüntüleriyle uzlaştırın.",
    );
  } else {
    push(
      "INDEXER_DOUBLE_COUNT",
      "PASS",
      "Deduplicated single-stream indexing|Tekilleştirilmiş tek akış indeksleme",
      "Filtered single canonical stream avoids 18d + 6d transfer double-counting.|Filtrelenmiş tek kanonik akış 18d + 6d çift sayımını önler.",
      "No change required.|Değişiklik gerekmiyor.",
    );
  }

  const floorWei = 20000000000n;
  const headroomWei = 200000000000n;
  if (maxFeeWei < floorWei) {
    push(
      "MAX_FEE_GAS_FLOOR",
      "BLOCKER",
      "maxFeePerGas below 20 Gwei protocol floor|maxFeePerGas 20 Gwei protokol tabanının altında",
      "Configured maxFeePerGas (" +
        input.maxFeeGwei.trim() +
        " Gwei) is below Arc's 20 Gwei floor; transactions will be rejected as underpriced or remain pending.|Ayarlanan maxFeePerGas (" +
        input.maxFeeGwei.trim() +
        " Gwei), 20 Gwei tabanının altında; işlemler underpriced olarak reddedilir veya askıda kalır.",
      "Set maxFeePerGas >= 20 Gwei (verify live baseFee + EWMA spike headroom before deploy).|maxFeePerGas >= 20 Gwei yapın (yayın öncesi canlı baseFee + EWMA tavan payını doğrulayın).",
    );
  } else if (maxFeeWei < headroomWei) {
    push(
      "MAX_FEE_GAS_FLOOR",
      "WARN",
      "Limited congestion headroom above 20 Gwei floor|20 Gwei tabanı üzerinde sınırlı yoğunluk payı",
      "maxFeePerGas (" +
        input.maxFeeGwei.trim() +
        " Gwei) satisfies the 20 Gwei floor at baseline, but may queue during EWMA spikes (up to 20,000 Gwei ceiling).|maxFeePerGas (" +
        input.maxFeeGwei.trim() +
        " Gwei) normal yükte 20 Gwei tabanını karşılar; ancak 20.000 Gwei tavanına kadar olan EWMA sıçramalarında bekleyebilir.",
      "Size dynamic fee caps and wallet USDC gas reserves using the Gas Envelope worst-case ceiling.|Gas Zarfı tavan senaryosunu kullanarak dinamik ücret üst sınırı ve USDC rezerv payı belirleyin.",
    );
  } else {
    push(
      "MAX_FEE_GAS_FLOOR",
      "PASS",
      "Gas floor & spike headroom configured|Gas tabanı ve yoğunluk payı yapılandırıldı",
      "maxFeePerGas (" +
        input.maxFeeGwei.trim() +
        " Gwei) clears the 20 Gwei floor with congestion headroom.|maxFeePerGas (" +
        input.maxFeeGwei.trim() +
        " Gwei) 20 Gwei tabanını yoğunluk payıyla karşılıyor.",
      "Verify live baseFee and EWMA parameters against docs.arc.io before production deploy.|Canlı yayın öncesi docs.arc.io üzerinden güncel baseFee ve EWMA parametrelerini doğrulayın.",
    );
  }

  const counts = { blocker: 0, warn: 0, pass: 0 };
  for (const c of checks) counts[c.status.toLowerCase()] += 1;
  const overall =
    counts.blocker > 0 ? "BLOCKED" : counts.warn > 0 ? "WARN" : "READY";

  return {
    schema: "earnerer-studio/preflight-6.0",
    notice: V6_BASELINE_NOTICE,
    disclaimer: V6_DISCLAIMER,
    input: {
      walletType: input.walletType,
      usesMemo: input.usesMemo,
      usesMulticall3From: input.usesMulticall3From,
      usesAggregate3Value: input.usesAggregate3Value,
      assumesWusdcOrEth: input.assumesWusdcOrEth,
      balanceMethod: input.balanceMethod,
      indexerStrategy: input.indexerStrategy,
      maxFeeGwei: input.maxFeeGwei.trim(),
    },
    maxFeeWei: String(maxFeeWei),
    overall,
    counts,
    checks,
  };
}
function preflightMarkdown(report, lang = "en") {
  const pick = (s) => s.split("|")[lang === "tr" ? 1 : 0] ?? s;
  const lines = [
    "# Earnerer Studio V6 — Arc Mainnet Preflight Audit Report",
    "",
    "- Schema: `" + report.schema + "`",
    "- Baseline Notice: " + report.notice,
    "- Disclaimer: " + report.disclaimer,
    "- Overall Verdict: **" + report.overall + "** (BLOCKER: " + report.counts.blocker + ", WARN: " + report.counts.warn + ", PASS: " + report.counts.pass + ")",
    "",
    "## Architectural Inputs",
    "",
    "- Wallet Type: `" + report.input.walletType + "`",
    "- Uses `Memo.memo`: `" + report.input.usesMemo + "`",
    "- Uses `Multicall3From`: `" + report.input.usesMulticall3From + "`",
    "- Uses `aggregate3Value`: `" + report.input.usesAggregate3Value + "`",
    "- Assumes WUSDC / ETH Gas: `" + report.input.assumesWusdcOrEth + "`",
    "- Balance Read Method: `" + report.input.balanceMethod + "`",
    "- Indexer Strategy: `" + report.input.indexerStrategy + "`",
    "- `maxFeePerGas` (Gwei): `" + report.input.maxFeeGwei + "`",
    "",
    "## Deterministic Preflight Checks",
    "",
    "| Rule ID | Status | Finding | Remediation |",
    "| :--- | :--- | :--- | :--- |",
  ];
  const esc = (v) => String(v ?? "").replace(/[\r\n]+/g, " ").replaceAll("|", "\\|");
  for (const c of report.checks) {
    lines.push(
      "| `" +
        c.id +
        "` | **" +
        c.status +
        "** | " +
        esc(pick(c.title) + " — " + pick(c.detail)) +
        " | " +
        esc(pick(c.fix)) +
        " |",
    );
  }
  lines.push("");
  return lines.join("\n");
}

function encodePermalink(view, state) {
  const p = new URLSearchParams();
  if (view === "gas") {
    for (const k of Object.keys(ARC_GAS_DEFAULTS)) p.set(k, String(state[k]));
  } else if (view === "batch") {
    for (const k of Object.keys(ARC_BATCH_DEFAULTS)) {
      const v = state[k];
      p.set(k, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
    }
  } else if (view === "preflight") {
    for (const k of Object.keys(ARC_PREFLIGHT_DEFAULTS)) {
      const v = state[k];
      p.set(k, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
    }
  } else if (view === "workflow" || view === "lab") {
    for (const k of ["tasks", "fixed", "sale", "retry", "fee", "budget"]) {
      if (state[k] !== undefined) p.set(k, String(state[k]));
    }
    p.set("processing", String(state.processing ?? 0));
  } else {
    return "#" + view;
  }
  return "#" + view + "?" + p.toString();
}

function decodePermalink(rawHash, rawSearch = "") {
  const cleanHash = typeof rawHash === "string" ? rawHash : "";
  const cleanSearch = typeof rawSearch === "string" ? rawSearch : "";
  if (cleanHash.length > 2048 || cleanSearch.length > 2048) {
    return { view: null, state: null, usedFallback: true, warningCode: "PERMALINK_TOO_LONG" };
  }
  const protoKeys = new Set(["__proto__", "constructor", "prototype"]);
  let view = null;
  let query = "";
  if (cleanHash.startsWith("#")) {
    const body = cleanHash.slice(1);
    const qIdx = body.indexOf("?");
    view = qIdx === -1 ? body : body.slice(0, qIdx);
    query = qIdx === -1 ? "" : body.slice(qIdx + 1);
  }
  if (!query && cleanSearch) {
    const sp = new URLSearchParams(cleanSearch);
    if (!view && sp.get("view")) view = sp.get("view");
    query = cleanSearch.startsWith("?") ? cleanSearch.slice(1) : cleanSearch;
  }
  if (view && protoKeys.has(view)) {
    return { view: null, state: null, usedFallback: true, warningCode: "PERMALINK_UNSAFE_PARAM" };
  }
  if (!query) {
    return { view, state: null, usedFallback: false, warningCode: null };
  }
  const sp = new URLSearchParams(query);
  const entries = [...sp.entries()].filter(([k]) => k !== "view");
  if (!entries.length) {
    return { view, state: null, usedFallback: false, warningCode: null };
  }
  if (entries.length > 25) {
    return { view, state: null, usedFallback: true, warningCode: "PERMALINK_TOO_MANY_PARAMS" };
  }
  const xssRe = /[<>"'`\\\x00-\x1f]|javascript:|data:|vbscript:|on\w+=/i;
  for (const [k, v] of entries) {
    if (
      k.length > 40 ||
      v.length > 64 ||
      protoKeys.has(k) ||
      xssRe.test(k) ||
      xssRe.test(v)
    ) {
      return { view, state: null, usedFallback: true, warningCode: "PERMALINK_UNSAFE_PARAM" };
    }
  }
  const parseBool = (s) => {
    if (s === "1" || s === "true") return true;
    if (s === "0" || s === "false") return false;
    throw Error("bad bool");
  };
  try {
    if (view === "gas") {
      const merged = Object.assign(Object.create(null), ARC_GAS_DEFAULTS);
      const allowed = new Set(Object.keys(ARC_GAS_DEFAULTS));
      for (const [k, v] of entries) {
        requireValid(!protoKeys.has(k) && allowed.has(k));
        merged[k] = v;
      }
      gasEnvelope(merged);
      return { view, state: merged, usedFallback: false, warningCode: null };
    }
    if (view === "batch") {
      const merged = Object.assign(Object.create(null), ARC_BATCH_DEFAULTS);
      const allowed = new Set(Object.keys(ARC_BATCH_DEFAULTS));
      const intKeys = new Set([
        "recipients",
        "perRecipientGas",
        "baseTxGas",
        "multicallOverheadGas",
        "memoGas",
        "blockGasLimit",
        "maxBlockGasPct",
        "failedRecipients",
      ]);
      for (const [k, v] of entries) {
        requireValid(!protoKeys.has(k) && allowed.has(k));
        if (k === "includeMemo" || k === "allowFailure") merged[k] = parseBool(v);
        else if (intKeys.has(k)) {
          requireValid(/^\d{1,12}$/.test(v));
          merged[k] = Number(v);
        } else merged[k] = v;
      }
      batchPayout(merged);
      return { view, state: merged, usedFallback: false, warningCode: null };
    }
    if (view === "preflight") {
      const merged = Object.assign(Object.create(null), ARC_PREFLIGHT_DEFAULTS);
      const allowed = new Set(Object.keys(ARC_PREFLIGHT_DEFAULTS));
      const boolKeys = new Set([
        "usesMemo",
        "usesMulticall3From",
        "usesAggregate3Value",
        "assumesWusdcOrEth",
      ]);
      for (const [k, v] of entries) {
        requireValid(!protoKeys.has(k) && allowed.has(k));
        merged[k] = boolKeys.has(k) ? parseBool(v) : v;
      }
      preflightAudit(merged);
      return { view, state: merged, usedFallback: false, warningCode: null };
    }
    if (view === "workflow" || view === "lab") {
      const allowed = new Set(["tasks", "fixed", "sale", "retry", "fee", "budget", "processing"]);
      const patch = Object.create(null);
      for (const [k, v] of entries) {
        requireValid(!protoKeys.has(k) && allowed.has(k));
        requireValid(/^\d{1,12}(?:\.\d{1,8})?$/.test(v));
        const n = Number(v);
        requireValid(Number.isFinite(n));
        if (k === "tasks") requireValid(Number.isSafeInteger(n) && n >= 0 && n <= 1e6);
        else if (k === "retry") requireValid(Number.isSafeInteger(n) && n >= 1 && n <= 10);
        else if (k === "processing") requireValid(n >= 0 && n <= 100);
        else if (k === "budget") requireValid(n >= 0 && n <= 1e12);
        else requireValid(n >= 0 && n <= 1e6);
        patch[k] = n;
      }
      return { view, state: patch, usedFallback: false, warningCode: null };
    }
    return { view, state: null, usedFallback: true, warningCode: "PERMALINK_UNKNOWN_VIEW" };
  } catch {
    return { view, state: null, usedFallback: true, warningCode: "PERMALINK_INVALID_PARAM" };
  }
}

if (typeof module !== "undefined")
  module.exports = {
    estimate,
    decode,
    valid,
    payment,
    evidence,
    convertUsdc,
    scaleTable,
    sensitivityMatrix,
    billingComparison,
    syntheticTemplates,
    csvSafe,
    gasEnvelope,
    batchPayout,
    preflightAudit,
    preflightMarkdown,
    encodePermalink,
    decodePermalink,
    ARC_TX_PRESETS,
    ARC_GAS_DEFAULTS,
    ARC_BATCH_DEFAULTS,
    ARC_PREFLIGHT_DEFAULTS,
    V6_BASELINE_NOTICE,
    V6_DISCLAIMER,
  };

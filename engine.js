"use strict";
const rails = ["manual", "gateway", "vanilla / eip3009", "vanilla / permit2"],
  model = "earnerer-studio/5.1",
  v5Version = "earnerer/5.0",
  legacyVersion = "earnarc/4.0";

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
  };

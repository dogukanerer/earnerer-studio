"use strict";
const $ = (id) => document.getElementById(id),
  E = (tag, txt, cls) => {
    let e = document.createElement(tag);
    if (txt !== undefined) e.textContent = txt;
    if (cls) e.className = cls;
    return e;
  },
  add = (p, ...c) => {
    p.append(...c);
    return p;
  },
  safe = (u) => {
    try {
      let x = new URL(u);
      return x.protocol === "https:" && !x.username && !x.password
        ? x.href
        : null;
    } catch {
      return null;
    }
  },
  link = (u, t) => {
    let a = E("a", t);
    let h = safe(u);
    if (h) {
      a.href = h;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    return a;
  };
const prefix = "earnerer_studio_v5_",
  priorPrefixes = ["earnerer_arc_v5_", "earnerer.v5."],
  savedKeys = [
    "ea-lang",
    "ea-saved",
    "ea-basket",
    "ea4-workflow",
    "ea4-lab",
    "ea4-saved",
    "applications",
    "quotes",
    "canvas",
    "v6-gas",
    "v6-batch",
    "v6-preflight",
  ];
const memory = new Map(),
  damaged = new Set();
function warn() {
  $("warning").textContent =
    document.documentElement.lang === "tr"
      ? "Kayıt sorunu. Bazı veriler yalnızca bellekte. Çalışma alanından yedek alın."
      : "Storage issue. Some data is in memory only. Back up from Workspace.";
}
const store = {
  get(k, d) {
    if (memory.has(k)) return memory.get(k);
    try {
      const v = localStorage.getItem(prefix + k);
      let vPrev = null;
      if (v === null) {
        for (const p of priorPrefixes) {
          const hit = localStorage.getItem(p + k);
          if (hit !== null) {
            vPrev = hit;
            break;
          }
        }
      }
      const raw =
        v ??
        vPrev ??
        (k.startsWith("ea") ? localStorage.getItem(k) : null);
      if (raw === null) return d;
      requireValid(raw.length <= 1500000);
      const x = JSON.parse(raw);
      if (v !== null || vPrev !== null) {
        requireValid(x && x.schema === 5 && Object.hasOwn(x, "value"));
        return x.value;
      }
      return x;
    } catch {
      damaged.add(k);
      warn();
      return d;
    }
  },
  set(k, v) {
    memory.set(k, v);
    try {
      const raw = JSON.stringify({ schema: 5, value: v });
      requireValid(!damaged.has(k) && raw.length <= 1500000);
      localStorage.setItem(prefix + k, raw);
      return true;
    } catch {
      warn();
      return false;
    }
  },
};
function checked(k, d, fn) {
  try {
    return fn(store.get(k, d));
  } catch {
    damaged.add(k);
    warn();
    return d;
  }
}
function savedPlan(s) {
  try {
    return valid(s);
  } catch {
    const fixed = migrate(s);
    $("notice").textContent = L(
      "V4 duplicate identifiers replaced locally.|V4 yinelenen kimlikler yerelde yenilendi.",
    );
    return fixed;
  }
}
function inform(msg) {
  $("notice").textContent = L(msg);
}
const routes = [
  [
    "grant",
    "Circle Developer Grants",
    "Milestone-based USDC funding",
    "Kilometre taşı bazlı USDC hibesi",
    "Application route; working product and integration roadmap.",
    "Başvuru yolu; çalışan ürün ve entegrasyon planı gerekir.",
    "https://www.circle.com/grant",
    "route",
  ],
  [
    "micro",
    "Arc Microgrants",
    "$500 USDC — historical round",
    "$500 USDC — geçmiş dönem",
    "October 14, 2026 deadline passed; watch for future rounds.",
    "14 Ekim 2026 son tarihi geçti; yeni dönemleri takip et.",
    "https://community.arc.io/public/events/arc-microgrants-f8tijfjhyq",
    "closed",
  ],
  [
    "docs",
    "Arc Developer Documentation",
    "Official mainnet & protocol reference",
    "Resmi mainnet ve protokol belgeleri",
    "Verify live gas floor, EWMA cap, block limit, and precompile rules before deploy.",
    "Yayın öncesi canlı gas tabanı, EWMA tavanı, blok limiti ve precompile kurallarını doğrulayın.",
    "https://docs.arc.io/",
    "route",
  ],
  [
    "fund",
    "Arc Builders Fund",
    "Potential venture investment",
    "Potansiyel girişim yatırımı",
    "Investment route, not a grant or guaranteed payout.",
    "Yatırım yolu; hibe veya kesin ödeme değil.",
    "https://www.circle.com/blog/introducing-the-arc-builders-fund",
    "route",
  ],
  [
    "community",
    "Arc House",
    "Community & builder events",
    "Topluluk ve builder etkinlikleri",
    "Find events and technical support; verify registration on source.",
    "Etkinlik ve teknik destek bul; kaydı kaynağından doğrula.",
    "https://community.arc.io/",
    "route",
  ],
  [
    "studio",
    "Arc Studio",
    "Build onchain with AI",
    "AI ile zincir üstü geliştir",
    "Prototype a product; mainnet deployment needs credentials and gas.",
    "Ürün prototipi geliştir; mainnet için kimlik bilgileri ve gas gerekir.",
    "https://studio.arc.io/",
    "route",
  ],
  [
    "nanopay",
    "Circle Nanopayments",
    "Usage-based USDC service",
    "Kullanım bazlı USDC hizmeti",
    "Build a metered digital service; verify current setup and fees.",
    "Kullanım ölçümlü dijital hizmet geliştir; kurulum ve ücretleri doğrula.",
    "https://developers.circle.com/",
    "route",
  ],
  [
    "gateway",
    "Circle Gateway",
    "Multi-chain payment integration",
    "Çok ağlı ödeme entegrasyonu",
    "Build useful payment tools using documented APIs; revenue is not assured.",
    "Belgelenmiş API ile ödeme araçları geliştir; gelir garanti değil.",
    "https://developers.circle.com/",
    "route",
  ],
];
routes.push([
  "examples",
  "Agentic Works",
  "Study agent use cases",
  "Ajan örneklerini incele",
  "First-party project examples.",
  "Birinci taraf proje örnekleri.",
  "https://agentic-works.circle.com/",
  "route",
]);
const keys = [
  "work",
  "lab",
  "workflow",
  "radar",
  "saved",
  "sources",
  "changes",
  "market",
  "today",
  "build",
  "tracker",
  "gas",
  "batch",
  "preflight",
];
const titles = [
  "Discover|Keşfet",
  "Cost Lab|Maliyet",
  "Workflow|İş akışı",
  "Builder Desk|Geliştirici",
  "Saved|Kayıtlar",
  "Sources & methods|Kaynaklar ve yöntem",
  "Changes|Değişimler",
  "Compare quotes|Teklif karşılaştır",
  "Today|Bugün",
  "Build & Units|Üret ve Birimler",
  "Applications|Başvurular",
  "Gas Envelope|Gas Zarfı",
  "Batch Payout|Toplu Ödeme",
  "Preflight Audit|Uyumluluk Denetimi",
];
const L = (s) => s.split("|")[lang === "tr" ? 1 : 0] ?? s;
let lang = store.get("ea-lang", "en") === "tr" ? "tr" : "en";
const now = () => new Date().toISOString();
const stage = (name = "API", lo = 0, hi = lo, calls = 1, success = 100) => ({
  id: uniqueId(),
  date: now(),
  name,
  terms: "",
  rail: "manual",
  lo,
  hi,
  calls,
  success,
});
const scenario = (stages) => ({
  tasks: 1000,
  fixed: 0,
  sale: 0,
  retry: 1,
  fee: 0,
  budget: 100,
  mixed: false,
  stages,
});
const defaultPlan = {
  ...scenario([
    stage("Research", 0.007, 0.01, 3, 95),
    stage("Analysis", 0.02, 0.04, 1, 90),
  ]),
  fixed: 5,
  sale: 0.15,
  retry: 2,
};
function read(k, d) {
  return checked(k, d, savedPlan);
}
let plans = {
  lab: read("ea4-lab", scenario([stage()])),
  workflow: read("ea4-workflow", defaultPlan),
};
function strings(v) {
  requireValid(
    Array.isArray(v) &&
      v.length <= 5000 &&
      v.every((a) => typeof a === "string" && a.length <= 120),
  );
  return v;
}
function list(v, n, fn) {
  requireValid(Array.isArray(v) && v.length <= n);
  return v.map(fn);
}
let ids = new Set(checked("ea-saved", [], strings)),
  legacy = checked("ea-basket", {}, basketSchema);
let saved = checked("ea4-saved", [], (x) => list(x, 20, savedPlan));
let book = checked("quotes", [], (x) => list(x, 80, quoteSchema)),
  applications = checked("applications", [], (x) =>
    list(x, 100, applicationSchema),
  ),
  canvas = checked("canvas", {}, canvasSchema),
  v6Gas = checked("v6-gas", structuredClone(ARC_GAS_DEFAULTS), (x) => {
    gasEnvelope(x);
    return x;
  }),
  v6Batch = checked("v6-batch", structuredClone(ARC_BATCH_DEFAULTS), (x) => {
    batchPayout(x);
    return x;
  }),
  v6Preflight = checked(
    "v6-preflight",
    structuredClone(ARC_PREFLIGHT_DEFAULTS),
    (x) => {
      preflightAudit(x);
      return x;
    },
  );
let lastCopiedSummary = "",
  lastScenarioUrl = "";
function copyText(text, okMsg) {
  lastCopiedSummary = text;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(text).then(
      () => inform(okMsg),
      () => inform(okMsg),
    );
  } else {
    inform(okMsg);
  }
}
function sharePermalink(v, st) {
  const hash = encodePermalink(v, st);
  const fullUrl = location.href.split("#")[0] + hash;
  lastScenarioUrl = fullUrl;
  try {
    history.replaceState(null, "", hash);
  } catch {}
  copyText(
    fullUrl,
    "Scenario link copied to clipboard|Senaryo bağlantısı panoya kopyalandı",
  );
  return fullUrl;
}
function baselineBanner(p) {
  const box = el(p, "div", undefined, "baseline-bar");
  el(box, "b", V6_BASELINE_NOTICE);
  el(
    box,
    "div",
    V6_DISCLAIMER +
      (lang === "tr"
        ? " · Yalnızca yerel deterministik mühendislik tahmin aracıdır — finansal veya hukuki tavsiye değildir."
        : ""),
  );
}
let main = $("content"),
  view;
const el = (p, t, v, c) => {
  let a = E(t, v, c);
  p.append(a);
  return a;
};
const note = (p, v) => el(p, "p", L(v)),
  heading = (p, v) => el(p, "h2", L(v)),
  tag = (p, v) => el(p, "div", L(v), "eyebrow");
function btn(p, v, f, c) {
  let a = el(p, "button", L(v), c);
  a.onclick = f;
  return a;
}
function source(p, url, v = "Open source ↗|Kaynağa git ↗") {
  p.append(link(url, L(v)));
}
function go(k) {
  if (location.hash === "#" + k) render();
  else location.hash = k;
}
function jump(p, k) {
  btn(p, titles[keys.indexOf(k)], () => go(k));
}
function field(p, v, obj, k, fn, type = "number", opts = []) {
  let l = el(p, "label", L(v)),
    a = el(l, type === "select" ? "select" : "input");
  if (type === "select") opts.forEach(([id, t]) => a.add(new Option(L(t), id)));
  else a.type = type;
  if (type === "number") {
    a.step = "any";
    a.min = 0;
  }
  if (type === "text") a.maxLength = 120;
  if (type === "checkbox") a.checked = obj[k];
  else a.value = obj[k] ?? "";
  a.oninput = () => {
    obj[k] =
      type === "checkbox"
        ? a.checked
        : type === "number"
          ? a.valueAsNumber
          : a.value;
    fn();
  };
  return a;
}
const fmt = (x, d = 2) =>
  x === null
    ? L("Undefined|Tanımsız")
    : x.toLocaleString(lang === "tr" ? "tr-TR" : "en-US", {
        minimumFractionDigits: d === 2 ? 2 : 0,
        maximumFractionDigits: d,
      });
function row(p, title, desc, meta, url, id) {
  let a = el(p, "article"),
    b = el(a, "div");
  el(b, "div", meta, "eyebrow");
  el(b, "h3", title);
  el(b, "div", desc);
  let r = el(a, "div", undefined, "tools");
  source(r, url);
  let toggle = btn(r, ids.has(id) ? "Unsave|Kaydı sil" : "Save|Kaydet", () => {
    ids.has(id) ? ids.delete(id) : ids.add(id);
    const ok = store.set("ea-saved", [...ids]);
    toggle.textContent = L(ids.has(id) ? "Unsave|Kaydı sil" : "Save|Kaydet");
    toggle.setAttribute("aria-pressed", String(ids.has(id)));
    if (ok)
      inform(
        ids.has(id)
          ? "Bookmark saved|Yer imi kaydedildi"
          : "Bookmark removed|Yer imi kaldırıldı",
      );
    if (view === "saved" && !ids.has(id)) {
      a.remove();
      main.querySelector("input")?.focus({ preventScroll: true });
    }
  });
  toggle.setAttribute("aria-pressed", String(ids.has(id)));
}
function directory(p, mode) {
  let search = { q: "", status: "all", category: "all" },
    bar = el(p, "div", undefined, "tools"),
    list = el(p, "div");
  const statuses = {
    live: "Live|Yayında",
    announced: "Announced|Duyuruldu",
    deployed: "Deployed|Dağıtıldı",
  };
  function show() {
    list.replaceChildren();
    const match = (s, state) =>
      s.toLocaleLowerCase(lang).includes(search.q.toLocaleLowerCase(lang)) &&
      (search.status === "all" || search.status === state);
    if (mode !== "radar") {
      const openRoutes = [],
        closedRoutes = [];
      for (let item of routes) {
        const [id, name, en, tr, d, t, , state] = item;
        if (mode === "saved" && !ids.has(id)) continue;
        if (!match([name, en, tr, d, t].join(" "), state)) continue;
        (state === "closed" ? closedRoutes : openRoutes).push(item);
      }
      const addRoute = ([id, name, en, tr, d, t, url, state]) =>
        row(
          list,
          name,
          L(en + "|" + tr) + " · " + L(d + "|" + t),
          L(
            state === "closed"
              ? "Historical · Closed|Geçmiş · Kapandı"
              : "Deadline unknown|Son tarih bilinmiyor",
          ),
          url,
          id,
        );
      openRoutes.forEach(addRoute);
      if (closedRoutes.length) {
        if (mode === "work" && openRoutes.length)
          heading(
            list,
            "Historical / closed rounds|Geçmiş / kapalı dönemler",
          );
        closedRoutes.forEach(addRoute);
      }
    }
    if (mode !== "work")
      for (let [id, a] of Object.entries(feed.items)) {
        if (mode === "saved" && !ids.has("reg-" + id)) continue;
        if (
          (search.category === "all" || a.category === search.category) &&
          match(
            a.name + " " + a.category + " " + L(category[a.category]),
            a.status,
          )
        )
          row(
            list,
            a.name,
            L(category[a.category]) +
              " · " +
              L("Reviewed |İncelendi ") +
              a.last_reviewed,
            L("Reported · |Kaynak · ") +
              L(statuses[a.status]) +
              age(a.last_reviewed, 30),
            a.url,
            "reg-" + id,
          );
      }
    if (!list.children.length)
      note(list, "No matching entries.|Eşleşen kayıt yok.");
  }
  if (mode === "radar")
    field(bar, "Category|Kategori", search, "category", show, "select", [
      ["all", "All|Tümü"],
      ...Object.entries(category),
    ]);
  field(bar, "Search|Ara", search, "q", show, "text");
  if (mode !== "saved")
    field(bar, "Status|Durum", search, "status", show, "select", [
      ["all", "All|Tümü"],
      ...(mode === "radar"
        ? Object.entries(statuses)
        : [
            ["closed", "Closed|Kapandı"],
            ["route", "Unknown deadline|Tarih belirsiz"],
          ]),
    ]);
  show();
}
function download(ext, data, name = "earnerer-studio") {
  let a = E("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function planner(k) {
  let s = plans[k],
    lab = k === "lab",
    bar = el(main, "div", undefined, "tools");
  const replace = (x) => {
    plans[k] = structuredClone(x);
    store.set("ea4-" + k, x);
    render();
  };
  let pendingTemplate = null;
  const confirmBar = el(main, "div", undefined, "tools");
  confirmBar.hidden = true;
  if (!lab) {
    tag(
      main,
      "SYNTHETIC EXAMPLE — REPLACE WITH YOUR OWN QUOTES|SENTETİK ÖRNEK — KENDİ TEKLİFLERİNİZLE DEĞİŞTİRİN",
    );
    btn(bar, "Import basket|Sepeti aktar", () => {
      try {
        replace(
          valid({ ...s, stages: plans.lab.stages, mixed: plans.lab.mixed }),
        );
      } catch {
        invalid();
      }
    });
    for (let tpl of syntheticTemplates)
      btn(bar, tpl.title, () => {
        pendingTemplate = tpl;
        confirmBar.replaceChildren();
        confirmBar.hidden = false;
        el(
          confirmBar,
          "span",
          L(
            "Load synthetic example (replace with your own quotes): |Sentetik örnek yüklensin mi (kendi tekliflerinizle değiştirin): ",
          ) +
            L(tpl.title) +
            " — " +
            L(tpl.summary),
        );
        btn(
          confirmBar,
          "Confirm replace|Değiştir",
          () => {
            confirmBar.hidden = true;
            const target = pendingTemplate;
            pendingTemplate = null;
            replace(structuredClone(target.plan));
            inform(
              "Synthetic template loaded — replace with your own quotes|Sentetik şablon yüklendi — kendi tekliflerinizle değiştirin",
            );
          },
          "primary",
        );
        btn(confirmBar, "Cancel|Vazgeç", () => {
          pendingTemplate = null;
          confirmBar.hidden = true;
          confirmBar.replaceChildren();
        });
      });
  } else jump(bar, "market");
  const grid = el(main, "div", undefined, "split"),
    form = el(grid, "div"),
    side = el(grid, "aside"),
    out = el(side, "div"),
    analytics = el(main, "div", undefined, "analysis");
  out.setAttribute("aria-live", "polite");
  heading(
    form,
    lab
      ? "Basket · manual quotes|Sepet · manuel teklifler"
      : "Sequential stages|Sıralı aşamalar",
  );
  let acts = el(side, "div", undefined, "tools");
  const invalid = () => {
    out.textContent = L(
      "Check names, ordered prices, limits and mixed rails.|Adları, fiyat sırasını, sınırları ve karma yöntemleri kontrol edin.",
    );
    analytics.replaceChildren();
    acts.hidden = true;
  };
  function calc() {
    let r;
    try {
      r = estimate(s);
    } catch {
      return invalid();
    }
    store.set("ea4-" + k, s);
    acts.hidden = false;
    out.replaceChildren();
    tag(out, "Monthly estimate · USDC|Aylık tahmin · USDC");
    const line = (title, x, d = 2) => {
      el(out, "div", L(title), "caption");
      el(
        out,
        "strong",
        [x]
          .flat()
          .map((y) =>
            y === null && x === r.capacity
              ? L("Unlimited|Sınırsız")
              : fmt(y, d),
          )
          .join(" – "),
      );
    };
    line("Expected completions|Beklenen tamamlama", r.completed, 2);
    if (r.underflow)
      note(
        out,
        "Positive probability below numeric precision.|Pozitif olasılık sayı hassasiyetinin altında.",
      );
    line(
      "Net contribution / start|Başlangıç başına net katkı",
      r.contribution,
      6,
    );
    line("Cost|Maliyet", r.cost);
    line("Net revenue|Net gelir", r.revenue);
    line("Profit|Kâr", r.profit);
    line("Break-even sale price|Başabaş satış fiyatı", r.breakEven, 6);
    line(
      "Completions to cover fixed cost|Sabit gider için gereken görev",
      r.required,
      0,
    );
    line(
      "Starts within expected budget|Beklenen bütçeyle başlatılabilir",
      r.capacity,
      0,
    );
    line("Break-even starts|Başabaş başlangıç sayısı", r.starts, 0);
    line("Cost per completion|Tamamlama maliyeti", r.perCompletion, 6);
    line("Maximum spend bound|Harcama üst sınırı", r.upper);
    if (s.stages.some((q) => q.latency))
      line("Mean ms / start|Ort. ms / başlangıç", r.latency);
    note(
      out,
      {
        infeasible: "Fixed cost exceeds budget.|Sabit gider bütçeyi aşıyor.",
        unbounded:
          "Free calls · unlimited by budget.|Ücretsiz çağrılar · bütçe sınırı yok.",
        partial: "Unlimited at the low price.|Alt fiyatta bütçe sınırı yok.",
        bounded:
          "Capacity capped at 1M starts.|Kapasite en çok 1 milyon başlangıç.",
      }[r.budgetState],
    );
    if (r.cost[1] > s.budget) note(out, "May exceed budget|Bütçe aşılabilir");
    let details = el(out, "details");
    el(
      details,
      "summary",
      L("Precision & sensitivity|Hassasiyet ve duyarlılık"),
    );
    el(details, "p", String(r.completed));
    for (let [label, fn] of [
      [
        "Volume +10%|Hacim +%10",
        (x) => (x.tasks = Math.min(1e6, Math.round(x.tasks * 1.1))),
      ],
      ["Volume −10%|Hacim −%10", (x) => (x.tasks = Math.round(x.tasks * 0.9))],
      [
        "Prices +10%|Fiyat +%10",
        (x) =>
          x.stages.forEach((t) => {
            t.hi = Math.min(1000, t.hi * 1.1);
            t.lo = Math.min(1000, t.lo * 1.1);
          }),
      ],
      [
        "Success −5 pp|Başarı −5 puan",
        (x) =>
          x.stages.forEach((t) => (t.success = Math.max(0, t.success - 5))),
      ],
      [
        "Attempts +1 (≤10)|Deneme +1 (≤10)",
        (x) => (x.retry = Math.min(10, x.retry + 1)),
      ],
      [
        "Prices −10%|Fiyat −%10",
        (x) =>
          x.stages.forEach((t) => {
            t.hi *= 0.9;
            t.lo *= 0.9;
          }),
      ],
    ]) {
      let x = structuredClone(s);
      fn(x);
      el(
        details,
        "p",
        L(label) +
          L(" · profit | · kâr ") +
          estimate(x)
            .profit.map((v) => fmt(v))
            .join(" – "),
      );
    }
    analytics.replaceChildren();
    const bill = billingComparison(s);
    const billBox = el(analytics, "section", undefined, "card-box");
    tag(billBox, "Billing mode comparison|Faturalandırma modu karşılaştırması");
    heading(
      billBox,
      "All attempts vs successful calls only|Tüm denemeler ve yalnız başarılı çağrılar",
    );
    const billGrid = el(billBox, "div", undefined, "bill-grid");
    for (const [label, val] of [
      [
        "All attempts · cost|Tüm denemeler · maliyet",
        bill.all.cost.map((v) => fmt(v)).join(" – ") + " USDC",
      ],
      [
        "Success only · cost|Yalnız başarı · maliyet",
        bill.successOnly.cost.map((v) => fmt(v)).join(" – ") + " USDC",
      ],
      [
        "Cost savings (success-only)|Maliyet farkı (yalnız başarı)",
        bill.costDelta.map((v) => fmt(v)).join(" – ") + " USDC",
      ],
      [
        "Profit gain (success-only)|Kâr farkı (yalnız başarı)",
        bill.profitDelta.map((v) => (v >= 0 ? "+" : "") + fmt(v)).join(" – ") +
          " USDC",
      ],
    ]) {
      const c = el(billGrid, "div");
      tag(c, label);
      el(c, "strong", val);
    }
    note(
      billBox,
      "Deterministic comparison holding all inputs identical; per-attempt extra fees still apply to every attempt.|Tüm girdiler sabit tutularak deterministik karşılaştırma; ek deneme ücretleri her denemeye uygulanır.",
    );
    const mat = sensitivityMatrix(s);
    const matBox = el(analytics, "section", undefined, "card-box");
    tag(
      matBox,
      "2D Break-even & sensitivity matrix|2B başa baş ve duyarlılık matrisi",
    );
    heading(
      matBox,
      "Monthly profit (USDC) · success shift × unit price|Aylık kâr (USDC) · başarı farkı × birim fiyat",
    );
    const wrap = el(matBox, "div", undefined, "table-wrap"),
      tbl = el(wrap, "table", undefined, "matrix"),
      thead = el(tbl, "thead"),
      hr = el(thead, "tr");
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute(
      "aria-label",
      L("Sensitivity matrix table|Duyarlılık matrisi tablosu"),
    );
    el(hr, "th", L("Success shift|Başarı farkı")).scope = "col";
    for (const m of mat.multipliers) {
      const th = el(
        hr,
        "th",
        m === 1
          ? L("Base price|Baz fiyat")
          : (m < 1 ? "−10%" : "+10%") + L(" price| fiyat"),
      );
      th.scope = "col";
    }
    const tbody = el(tbl, "tbody");
    for (const rowData of mat.rows) {
      const tr = el(tbody, "tr");
      const th = el(
        tr,
        "th",
        rowData.shift === 0
          ? L("Base|Baz")
          : (rowData.shift > 0 ? "+" : "−") + Math.abs(rowData.shift) + " pp",
      );
      th.scope = "row";
      for (const cell of rowData.cells) {
        const td = el(
          tr,
          "td",
          cell.profit.map((v) => fmt(v)).join(" – "),
        );
        if (rowData.shift === 0 && cell.mult === 1) td.className = "base-cell";
      }
    }
    note(
      matBox,
      "Pure deterministic recalculation across clamped success (0–100%) and unit price (≤1,000 USDC). Not a forecast or probability guarantee.|Sınırlandırılmış başarı (%0–100) ve birim fiyat (≤1.000 USDC) üzerinde saf deterministik hesap; öngörü veya başarı garantisi değildir.",
    );
  }
  s.stages.forEach((q, i) => {
    let block = el(form, "section"),
      g = el(block, "div", undefined, "fields");
    function change() {
      s.edited = now();
      calc();
    }
    field(
      g,
      "Provider / service|Sağlayıcı / servis",
      q,
      "name",
      change,
      "text",
    );
    field(
      g,
      "Payment rail|Ödeme yöntemi",
      q,
      "rail",
      change,
      "select",
      rails.map((x) => [x, x === "manual" ? "Manual|Manuel" : x]),
    );
    field(
      g,
      "Terms · no secrets|Koşullar · sır girmeyin",
      q,
      "terms",
      change,
      "text",
    );
    for (let [key, label] of Object.entries({
      calls: "Calls per stage|Aşama çağrısı",
      lo: "Low price / call|Alt fiyat / çağrı",
      hi: "High price / call|Üst fiyat / çağrı",
      success: "Success per attempt (%)|Deneme başarısı (%)",
    }))
      field(g, label, q, key, change);
    const more = el(block, "details");
    el(
      more,
      "summary",
      L("Quote date, retries & fees|Teklif tarihi, denemeler ve ücretler") +
        " · " +
        q.date.slice(0, 10),
    );
    let extra = el(more, "div", undefined, "fields");
    const opt = {
      attempts: q.attempts ?? 0,
      charge: q.charge ?? "all",
      extra: q.extra ?? 0,
      latency: q.latency ?? 0,
      url: q.url ?? "",
      day: q.date.slice(0, 10),
    };
    const day = field(
      extra,
      "Quote date UTC|Teklif tarihi UTC",
      opt,
      "day",
      () => {
        q.date = opt.day ? opt.day + "T00:00:00.000Z" : "";
        change();
      },
      "date",
    );
    day.max = now().slice(0, 10);
    for (const [key, title] of Object.entries({
      attempts: "Attempts (0 inherits)|Deneme (0 otomatik)",
      extra: "Extra / attempt|Ek / deneme",
      latency: "Latency ms|Gecikme ms",
      url: "HTTPS source (optional)|HTTPS kaynak (isteğe bağlı)",
      charge: "Billable calls|Ücretli çağrılar",
    }))
      field(
        extra,
        title,
        opt,
        key,
        () => {
          q[key] = opt[key];
          change();
        },
        key === "url" ? "text" : key === "charge" ? "select" : "number",
        [
          ["all", "All attempts|Tüm denemeler"],
          ["success", "Successful only|Yalnız başarı"],
        ],
      );
    btn(more, "Add to Price Book|Fiyat defterine ekle", () => {
      try {
        quoteSchema(q);
        requireValid(book.length < 80);
        book.unshift(structuredClone(q));
        if (store.set("quotes", book)) inform("Quote stored|Teklif kaydedildi");
      } catch {
        inform(
          "Check quote or 80-entry limit.|Teklifi veya 80 kayıt sınırını kontrol edin.",
        );
      }
    });
    btn(g, "Remove|Kaldır", () => {
      s.stages.splice(i, 1);
      s.edited = now();
      store.set("ea4-" + k, s);
      render();
    }).disabled = s.stages.length === 1;
  });
  btn(form, "+ Stage|+ Aşama", () => {
    s.stages.push(stage());
    s.edited = now();
    store.set("ea4-" + k, s);
    render();
  }).disabled = s.stages.length >= 20;
  field(
    form,
    "Allow mixed rails|Karma yöntemlere izin ver",
    s,
    "mixed",
    calc,
    "checkbox",
  );
  heading(form, "Monthly assumptions|Aylık varsayımlar");
  let g = el(form, "div", undefined, "fields");
  for (let [key, label] of Object.entries({
    tasks: "Attempted tasks|Başlatılan görev",
    fixed: "Fixed cost|Sabit gider",
    sale: "Sale per completion|Tamamlama başına satış",
    retry: "Attempts per call|Çağrı başına deneme",
    fee: "Extra fee / attempt|Ek ücret / deneme",
    budget: "Spending ceiling|Bütçe tavanı",
  }))
    field(g, label, s, key, calc);
  field(
    g,
    "Processing (%)|İşlem kesintisi (%)",
    { v: s.processing ?? 0 },
    "v",
    function () {
      s.processing = processing.valueAsNumber;
      calc();
    },
  ).id = "processing";
  const processing = $("processing");
  const d = el(form, "details");
  el(d, "summary", L("Inputs and limitations|Girdiler ve sınırlar"));
  note(
    d,
    "Manual scenarios only. Defaults illustrate the math. Templates reset inputs. Set prices and success yourself. Arc 5042, USDC. Authentication and payment compatibility unverified.|Manuel senaryolar. Başlangıç değerleri hesap örneğidir. Şablonlar girdileri sıfırlar. Fiyat ve başarıyı siz belirleyin. Arc 5042, USDC. Kimlik ve ödeme uyumu doğrulanmadı.",
  );
  note(
    d,
    "Independent attempts, stop at first exhausted call. Prices apply to all or successful attempts. Both additional fees apply per attempt. Thresholds are rounded up expectations. Fixed once. Ranges vary prices only. Undefined for zero completions, infeasible margins or unbounded capacity. Estimates only.|Denemeler bağımsızdır. Hakları tükenen çağrıda akış durur. Fiyat tüm denemelere veya başarılara uygulanır. İki ek ücret de her denemeye eklenir. Eşikler yukarı yuvarlanmış tahminlerdir. Sabit gider bir kez eklenir. Aralıklar yalnız fiyatı değiştirir. Sıfır tamamlama, yetersiz marj veya sınırsız kapasitede sonuç tanımsızdır. Yalnızca tahmindir.",
  );
  note(
    d,
    "1–20 stages · 1–10,000 calls · 1–10 attempts · 0–100% · 0–1,000 USDC/call · 0–1M tasks and other inputs · budget ≤ 1T|1–20 aşama · 1–10.000 çağrı · 1–10 deneme · %0–100 · 0–1.000 USDC/çağrı · görev ve diğer girdiler 0–1 milyon · bütçe ≤ 1 trilyon",
  );
  btn(
    acts,
    "Save copy|Kopya kaydet",
    () => {
      if (saved.length >= 20) return inform("Saved limit 20|Kayıt sınırı 20");
      saved.unshift(structuredClone(s));
      const ok = store.set("ea4-saved", saved);
      if (ok) inform("Scenario saved|Senaryo kaydedildi");
      go("saved");
    },
    "primary",
  );
  btn(acts, "JSON", () =>
    download("json", JSON.stringify(evidence(s), null, 2)),
  );
  btn(acts, "CSV", () => {
    const ev = evidence(s);
    const out = ev.output;
    const summaryRows = [
      ["metric", "low_usdc", "high_usdc"].map(csvSafe).join(","),
      ["cost", out.cost[0], out.cost[1]].map(csvSafe).join(","),
      ["profit", out.profit[0], out.profit[1]].map(csvSafe).join(","),
      ["revenue", out.revenue, out.revenue].map(csvSafe).join(","),
      ["upper_bound", out.upper, out.upper].map(csvSafe).join(","),
    ];
    const metaRows = Object.entries(ev).map(
      ([key, val]) => csvSafe(key) + "," + csvSafe(JSON.stringify(val)),
    );
    const stageRows = s.stages.map((q) =>
      [
        "stage",
        q.name,
        q.rail,
        q.calls,
        q.lo,
        q.hi,
        q.success,
        q.date,
        q.terms,
      ]
        .map(csvSafe)
        .join(","),
    );
    download(
      "csv",
      summaryRows.join("\r\n") +
        "\r\nfield,json_value\r\n" +
        metaRows.join("\r\n") +
        "\r\n" +
        stageRows.join("\r\n"),
    );
  });
  btn(acts, "Copy Scenario Link|Senaryo Bağlantısını Kopyala", () =>
    sharePermalink(k, s),
  );
  btn(acts, "Copy Summary|Özeti Kopyala", () => {
    try {
      const r = estimate(s);
      const summaryText = [
        "Earnerer Studio V6 · " + (lab ? "Cost Lab" : "Workflow Studio"),
        V6_BASELINE_NOTICE,
        "Starts: " +
          s.tasks +
          " | Expected completions: " +
          r.completed.toFixed(2) +
          " | Cost: " +
          r.cost.map((v) => v.toFixed(2)).join("–") +
          " USDC | Profit: " +
          r.profit.map((v) => v.toFixed(2)).join("–") +
          " USDC",
        V6_DISCLAIMER,
      ].join("\n");
      copyText(summaryText, "Summary copied to clipboard|Özet panoya kopyalandı");
    } catch {
      inform("Fix invalid inputs before copying.|Kopyalamadan önce geçersiz girdileri düzeltin.");
    }
  });
  if (lab)
    btn(acts, "Use in workflow|Akışa aktar", () => {
      plans.workflow = structuredClone(s);
      store.set("ea4-workflow", plans.workflow);
      go("workflow");
    });
  let file = field(
    form,
    "Import JSON · V4/V5|JSON içe aktar · V4/V5",
    {},
    "file",
    () => {},
    "file",
  );
  file.parentElement.className = "sr-only";
  btn(form, "Choose JSON file|JSON dosyası seç", () => file.click());
  file.oninput = async () => {
    try {
      let f = file.files[0];
      requireValid(f.size <= 65536);
      replace(decode(await f.text()));
    } catch {
      inform("Invalid scenario file|Geçersiz senaryo dosyası");
      file.value = "";
    }
  };
  let a = el(
    form,
    "a",
    L("Download Python reproducer|Python doğrulayıcısını indir"),
  );
  a.href = "reproduce.py";
  a.download = "reproduce.py";
  calc();
}
function render() {
  const permalink = decodePermalink(location.hash, location.search);
  const rawView =
    permalink.view ||
    location.hash.slice(1).split("?")[0] ||
    new URLSearchParams(location.search).get("view");
  view =
    new Map([
      ["overview", "work"],
      ["discover", "work"],
      ["cost-lab", "lab"],
      ["builder", "radar"],
      ["builder-desk", "radar"],
      ["rights", "sources"],
      ["trust", "sources"],
      ["compare", "market"],
      ["workspace", "saved"],
      ["applications", "tracker"],
      ["economics", "workflow"],
      ["arc-gas", "gas"],
      ["gas-envelope", "gas"],
      ["arc-batch", "batch"],
      ["multicall", "batch"],
      ["arc-preflight", "preflight"],
    ]).get(rawView) || rawView;
  if (!keys.includes(view)) view = "today";
  if (permalink.usedFallback) {
    if (view === "gas") v6Gas = structuredClone(ARC_GAS_DEFAULTS);
    if (view === "batch") v6Batch = structuredClone(ARC_BATCH_DEFAULTS);
    if (view === "preflight") v6Preflight = structuredClone(ARC_PREFLIGHT_DEFAULTS);
    $("warning").textContent = L(
      "Invalid or unsafe URL parameters ignored; reset to safe defaults (local storage untouched).|Geçersiz veya güvenli olmayan URL parametreleri yoksayıldı; güvenli varsayılanlar yüklendi (yerel depolama korunmuştur).",
    );
  } else if (permalink.state) {
    if (view === "gas") v6Gas = structuredClone(permalink.state);
    else if (view === "batch") v6Batch = structuredClone(permalink.state);
    else if (view === "preflight") v6Preflight = structuredClone(permalink.state);
    else if (view === "workflow" || view === "lab") {
      plans[view] = { ...plans[view], ...permalink.state };
    }
  }
  document.documentElement.lang = lang;
  $("lang").textContent = lang === "en" ? "TR" : "EN";
  $("lang").onclick = () => {
    lang = lang === "en" ? "tr" : "en";
    store.set("ea-lang", lang);
    render();
  };
  for (const q of plans.workflow.stages) {
    if (!defaultPlan.stages.some((t) => t.id === q.id)) continue;
    if (q.name === "Research" || q.name === "Araştırma")
      q.name = L("Research|Araştırma");
    if (q.name === "Analysis" || q.name === "Analiz")
      q.name = L("Analysis|Analiz");
  }
  let nav = $("nav");
  nav.replaceChildren();
  nav.setAttribute("aria-label", L("Main navigation|Ana menü"));
  $("lang").setAttribute(
    "aria-label",
    L("TR · Switch to Turkish|EN · İngilizceye geç"),
  );
  $("skip").textContent = L("Skip to content|İçeriğe geç");
  $("skip").onclick = (e) => {
    e.preventDefault();
    main.focus();
  };
  const groups = [
    ["today", "Today|Bugün"],
    ["work", "Discover|Keşfet", "radar"],
    ["workflow", "Economics|Ekonomi", "lab", "market"],
    ["build", "Build|Üret", "gas", "batch", "preflight"],
    ["saved", "Workspace|Çalışma alanı", "tracker"],
  ];
  for (const [k, label, ...others] of groups)
    btn(nav, label, () => go(k)).setAttribute(
      "aria-current",
      String(view === k || others.includes(view)),
    );
  main.replaceChildren();
  const f = $("footer");
  f.replaceChildren();
  jump(f, "sources");
  jump(f, "changes");
  let reload = btn(f, "Reload published version|Yayımlanan sürümü yükle", () =>
    location.reload(),
  );
  el(
    f,
    "span",
    L("Independent · no transactions|Bağımsız · işlem yapılmaz") +
      " · Earnerer Studio V6",
  );
  if (view === "today") {
    today();
    return;
  }
  const sub = el(main, "div", undefined, "sub");
  for (const group of [
    ["work", "radar"],
    ["lab", "workflow", "market"],
    ["build", "gas", "batch", "preflight"],
    ["saved", "tracker"],
    ["sources", "changes"],
  ])
    if (group.includes(view))
      for (const k of group) if (k !== view) jump(sub, k);
  if (view === "work") {
    el(main, "h1", L("Builder routes|Geliştirici yolları"));
    note(
      main,
      "Manual references · reviewed 18 Dec 2026. Confirm dates and eligibility with the provider. No guaranteed awards.|Manuel bağlantılar · 18 Aralık 2026. Tarih ve uygunluğu kaynağından kontrol edin. Ödül garantisi yoktur.",
    );
    jump(main, "tracker");
    heading(main, "Programs and references|Programlar ve bağlantılar");
    directory(main, "work");
    return;
  }
  el(main, "h1", L(titles[keys.indexOf(view)]));
  if (view === "build") return buildTools();
  if (view === "gas") return gasEnvelopeView();
  if (view === "batch") return batchPayoutView();
  if (view === "preflight") return preflightView();
  if (view === "tracker") return tracker();
  if (view === "market") return comparePlans();
  if (view === "saved") workspace();
  if (["lab", "workflow"].includes(view)) {
    note(
      main,
      "Fictional defaults · never enter passwords, keys, tokens or seed phrases. Manual quotes are unverified.|Başlangıç örneği kurgusaldır · parola, anahtar, token veya kurtarma sözcüğü girmeyin. Manuel teklifler doğrulanmaz.",
    );
    note(
      main,
      "Manual estimates · USDC. Edit example inputs before use. Templates replace the current plan.|Manuel USDC tahminleri. Örnekleri değiştirin. Şablonlar mevcut planı değiştirir.",
    );
    planner(view);
    return;
  }
  if (["radar", "changes", "sources"].includes(view)) credit(main);
  if (view === "radar") {
    note(
      main,
      "Original editorial contribution paths: check integration docs, test a release, file reproducible issues, or open documentation/SDK PRs. Reported status is source-reported, not independently verified and not a paid opening.|Özgün geliştirici katkı yolları: entegrasyon belgelerini inceleyin, sürüm deneyin, tekrarlanabilir sorun bildirin veya belge/SDK PR’ı açın. Bildirilen durum kaynak beyanıdır; bağımsız doğrulama veya ücretli ilan değildir.",
    );
    const paths = el(main, "div", undefined, "contrib");
    for (const [k, d] of [
      [
        "Integration & SDKs|Entegrasyon ve SDK",
        "Test Arc 5042 flows, report friction or submit small adapters.|Arc 5042 akışlarını deneyin, pürüzleri bildirin veya küçük uyarlayıcılar yazın.",
      ],
      [
        "Docs & examples|Belgeler ve örnekler",
        "Improve quickstarts, clarify native 18 vs ERC-20 6 decimals.|Hızlı başlangıçları iyileştirin; 18 / 6 basamak farklarını netleştirin.",
      ],
      [
        "Release feedback|Sürüm geri bildirimi",
        "Reproduce bugs with exact steps and public issue links.|Hataları kesin adımlarla ve açık bağlantılarla bildirin.",
      ],
      [
        "Open-source PRs|Açık kaynak katkıları",
        "Check each project’s own repository license before contributing.|Katkı yapmadan önce her projenin kendi depo lisansını doğrulayın.",
      ],
    ]) {
      const box = el(paths, "div");
      el(box, "b", L(k));
      el(box, "p", L(d));
    }
    heading(main, "Project evidence|Proje kanıtları");
    jump(main, "changes");
    directory(main, view);
  }
  if (view === "changes") {
    note(
      main,
      "Observed status changes only. First snapshot sets the baseline. Absence does not imply closure.|Yalnız gözlenen durum değişimleri. İlk kayıt referanstır. Listeden çıkmak kapanma anlamına gelmez.",
    );
    if (!feed.changes.length)
      note(main, "No changes recorded.|Kayıtlı değişim yok.");
    const translate = (x) =>
      L(
        {
          deployed: "Deployed|Dağıtıldı",
          announced: "Announced|Duyuruldu",
          live: "Live|Yayında",
        }[x] || "Absent|Yok",
      );
    feed.changes.forEach(([t, n, a, b]) =>
      el(
        main,
        "p",
        [t.slice(0, 10), n, translate(a), "→", translate(b)].join(" "),
      ),
    );
  }
  if (view === "sources") {
    trust();
    note(
      main,
      "Daily GitHub refresh · six selected categories with compliance filtering per CC BY 4.0 modification notice. Reload reads the published version. Source statuses are not demand signals.|Günlük GitHub güncellemesi · CC BY 4.0 değişiklik beyanıyla uyumlu filtreli altı kategori. Yenileme yayımlanan sürümü okur. Kaynak durumları talebi göstermez.",
    );
    note(
      main,
      "Manual route review · 18 Dec 2026. Unverified third-party catalogs, RPC ingestion, and restricted venues remain fail-closed disabled. Zero wallet connection, signing, or financial advice.|Manuel bağlantı incelemesi · 18 Aralık 2026. Doğrulanmamış üçüncü taraf kataloglar, RPC çekimi ve kısıtlı platformlar fail-closed kapalıdır. Cüzdan bağlantısı, işlem imzalama veya yatırım tavsiyesi yoktur.",
    );
    source(
      main,
      "https://docs.arc.io/arc/references/connect-to-arc",
      "Arc Docs ↗",
    );
    source(main, "https://www.arc.io/community", "Arc Community ↗");
    jump(main, "market");
  }
  if (view === "saved" || view === "market") {
    heading(main, "Manual quotes|Manuel teklifler");
    note(
      main,
      "Saved plans keep their prices. Load a copy to edit. No automatic repricing.|Kayıtlar fiyatı korur. Düzenlemek için kopya yükleyin. Otomatik fiyat değişimi yoktur.",
    );
    jump(main, "lab");
    saved.forEach((s, i) => {
      let a = el(main, "article"),
        p = el(a, "div"),
        r = el(a, "div", undefined, "tools");
      for (let q of s.stages) {
        el(p, "h3", q.name);
        el(
          p,
          "div",
          [
            q.date.slice(0, 10),
            q.rail,
            q.calls + " × " + fmt(q.lo, 6) + " – " + fmt(q.hi, 6) + " USDC",
            q.terms,
          ].join(" · "),
        );
        const current = plans.lab.stages.find((x) => x.id === q.id);
        if (
          current &&
          (current.lo !== q.lo ||
            current.hi !== q.hi ||
            current.rail !== q.rail)
        )
          el(
            p,
            "p",
            L("Review basket · |Sepeti incele · ") +
              [current.rail, current.lo, current.hi].join(" / "),
          );
      }
      el(
        p,
        "strong",
        estimate(s)
          .cost.map((x) => fmt(x))
          .join(" – ") + L(" USDC/month| USDC/ay"),
      );
      for (let k of ["lab", "workflow"])
        btn(r, titles[keys.indexOf(k)], () => {
          plans[k] = structuredClone(s);
          store.set("ea4-" + k, plans[k]);
          go(k);
        });
      btn(r, "Remove|Sil", () => {
        saved.splice(i, 1);
        store.set("ea4-saved", saved);
        render();
      });
    });
    if (view === "saved") {
      directory(main, "saved");
      let pending = [...ids].filter(
        (id) =>
          !routes.some((a) => a[0] === id) &&
          !Object.hasOwn(feed.items, id.slice(4)),
      );
      if (legacy && typeof legacy === "object")
        for (let [id, n] of Object.entries(legacy))
          if (Number.isSafeInteger(n) && /^[\w-]{1,80}$/.test(id))
            pending.push(id + " × " + n);
      if (pending.length) {
        heading(
          main,
          "V3 · quote unavailable, enter manually|V3 · fiyat yok, elle girin",
        );
        el(main, "p", pending.join(", "));
      }
      if ([...ids].some((x) => x.startsWith("reg-"))) credit(main);
    }
  }
}
onhashchange = () => {
  render();
  main.focus({ preventScroll: true });
  scrollTo(0, 0);
};
const category = {
  "ai-agents": "AI agents|YZ ajanları",
  "developer-tools": "Developer tools|Geliştirici araçları",
  payments: "Payments|Ödemeler",
  infrastructure: "Infrastructure|Altyapı",
  wallets: "Wallets|Cüzdanlar",
  bridges: "Bridges|Köprüler",
};
function age(t, days = 2) {
  return Date.now() - Date.parse(t) > days * 864e5 ? L(" · stale| · eski") : "";
}
function credit(p) {
  if (feed.suspended) {
    note(
      p,
      "Data suspended for rights review.|Veriler izin incelemesi için kapalı.",
    );
    return;
  }
  const c = el(p, "div", undefined, "credit");
  source(c, feed.attribution.url, "Registrai · Arc ecosystem data ↗");
  source(c, feed.attribution.license, "CC BY 4.0 ↗");
  el(
    c,
    "div",
    L(
      "Selected fields, translated labels and calculated changes. Retrieved |Seçili alanlar, çevrilmiş etiketler ve hesaplanan farklar. Alım ",
    ) +
      feed.checked.slice(0, 16).replace("T", " ") +
      " UTC · " +
      feed.sha.slice(0, 10),
  );
  el(
    c,
    "div",
    L("Project data |Proje verisi ") + feed.updated + age(feed.updated, 30),
  );
}
function today() {
  let hero = el(main, "div", undefined, "mast"),
    b = el(hero, "div");
  tag(
    b,
    L("Independent edition|Bağımsız bülten") +
      " · " +
      new Date(feed.checked).toLocaleDateString(lang, {
        dateStyle: "long",
        timeZone: "UTC",
      }),
  );
  el(el(b, "h1", L("Arc in |Arc’a ")), "em", L("numbers.|bakış."));
  note(
    b,
    "Agent economics and builder intelligence for the Arc ecosystem|Arc ekosistemi için ajan ekonomisi ve geliştirici araştırmaları",
  );
  let acts = el(hero, "div", undefined, "tools");
  jump(acts, "workflow");
  jump(acts, "radar");
  if (feed.suspended) {
    credit(main);
    jump(main, "sources");
    return;
  }
  let { network: n, stablecoins: s } = feed.numbers;
  const strip = el(main, "div", undefined, "strip");
  for (let [label, value, t] of [
    ["USDC " + L("supply|arzı"), fmt(s.usdc_supply), s.as_of],
    ["EURC " + L("supply|arzı"), fmt(s.eurc_supply), s.as_of],
    [L("Block height|Blok yüksekliği"), fmt(n.block_height, 0), n.as_of],
    [L("Block time|Blok süresi"), fmt(n.block_time_s, 6) + " s", n.as_of],
  ]) {
    let a = el(strip, "div");
    tag(a, label);
    el(a, "strong", value);
    el(a, "small", t.slice(0, 16).replace("T", " ") + " UTC" + age(t));
  }
  const g = el(main, "div", undefined, "split"),
    p = el(g, "div"),
    side = el(g, "aside");
  tag(p, "01 / Historical series|01 / Geçmiş seriler");
  heading(p, "Supply changes|Arz değişimleri");
  const rows = feed.daily,
    first = rows[0][0],
    last = rows.at(-1),
    gaps = 1 + (Date.parse(last[0]) - Date.parse(first)) / 864e5 - rows.length;
  el(
    p,
    "p",
    first +
      " — " +
      last[0] +
      " · 00:00 UTC" +
      age(last[0]) +
      " · " +
      rows.length +
      L(" readings · missing days | ölçüm · eksik gün ") +
      gaps,
  );
  let ledger = el(p, "div", undefined, "ledger");
  for (let [i, unit] of [
    [1, "USDC"],
    [2, "EURC"],
  ]) {
    let line = el(ledger, "div");
    el(line, "b", unit);
    for (let days of [7, 30]) {
      const prev = rows.find(
        (a) =>
          a[0] ===
          new Date(Date.parse(last[0]) - days * 864e5)
            .toISOString()
            .slice(0, 10),
      );
      const box = el(line, "div");
      tag(box, days + L(" days| gün"));
      el(
        box,
        "strong",
        prev
          ? (last[i] >= prev[i] ? "+" : "") + fmt(last[i] - prev[i])
          : L("Unavailable|Veri yok"),
      );
    }
  }
  note(
    p,
    "Changes end on the last daily reading. Current 7/30 day changes are unavailable when exact dates are missing. Supply measures currency units, not sales or income.|Farklar son günlük ölçümde biter. Tarihler eksikse güncel 7/30 günlük fark hesaplanmaz. Arz birimi ilgili para birimidir. Satış veya geliri göstermez.",
  );
  tag(p, "02 / Builder notes|02 / Geliştirici notları");
  heading(p, "Project observations|Proje gözlemleri");
  el(
    p,
    "p",
    Object.keys(feed.items).length +
      L(" selected · reviewed through | seçili proje · son inceleme ") +
      feed.updated +
      age(feed.updated, 30),
  );
  const picks = Object.entries(feed.items)
    .sort((a, b) => b[1].last_reviewed.localeCompare(a[1].last_reviewed))
    .slice(0, 3);
  for (const [id, a] of picks)
    row(
      p,
      a.name,
      L(category[a.category]) +
        " · " +
        a.last_reviewed +
        age(a.last_reviewed, 30),
      L("Reported · |Kaynak · ") +
        L(
          {
            announced: "Announced|Duyuruldu",
            live: "Live|Yayında",
            deployed: "Deployed|Dağıtıldı",
          }[a.status],
        ),
      a.url,
      "reg-" + id,
    );
  el(
    p,
    "p",
    feed.changes.length +
      L(" status events in retained history| geçmiş durum kaydı"),
  );
  jump(p, "changes");
  tag(p, "03 / Methodology|03 / Yöntem");
  note(
    p,
    "This edition publishes only field-allowlisted, licensed chain observations and selected project metadata. Each reading keeps its own UTC observation timestamp separately from the retrieval date; native USDC and EURC supplies are reported in their own units without cross-currency summing or TVL claims.|Bu bülten yalnızca alan bazında izinli zincir ölçümlerini ve seçili proje üst verilerini yayımlar. Her ölçüm kendi UTC gözlem tarihini alım tarihinden ayrı taşır; USDC ve EURC arzları kendi birimlerinde verilir, kur çevirisi veya TVL iddiası yapılmaz.",
  );
  tag(side, "Source health|Kaynak durumu");
  health(side);
  jump(side, "sources");
  heading(side, "Builder routes|Geliştirici yolları");
  note(
    side,
    "Reviewed 18 Dec 2026 · deadlines unknown. Confirm eligibility at source.|18 Aralık 2026 incelemesi · son tarihler belirsiz. Uygunluğu kaynaktan doğrulayın.",
  );
  for (const r of routes.filter((x) => ["grant", "community", "docs"].includes(x[0])))
    source(side, r[6], r[1] + " ↗");
  jump(side, "work");
  credit(main);
}
function health(p) {
  for (const [k, v] of Object.entries(feed.health.fields ?? {})) {
    let a = el(p, "div", undefined, "health");
    el(
      a,
      "b",
      L(
        {
          network: "Network|Ağ",
          stablecoins: "Supply|Arz",
          projects: "Projects|Projeler",
          daily: "Daily series|Günlük seri",
        }[k],
      ),
    );
    el(
      a,
      "span",
      Date.now() > Date.parse(v.expiry) ? L("Stale|Eski") : L("Observed|Ölçüm"),
    );
    el(a, "small", v.sourceAsOf.slice(0, 16).replace("T", " ") + " UTC");
  }
}
function trust() {
  health(main);
  if (feed.rights && Array.isArray(feed.rights.sources)) {
    heading(main, "Rights & source registry|Haklar ve kaynak kaydı");
    note(
      main,
      "Default policy is fail-closed: unknown or unreviewed sources stay disabled. Policy reviewed " +
        feed.rights.reviewed +
        " · next review due " +
        feed.rights.reviewBy +
        ".|Varsayılan politika kapalıdır: bilinmeyen veya incelenmemiş kaynaklar kapalı kalır. Politika incelemesi " +
        feed.rights.reviewed +
        " · sonraki inceleme " +
        feed.rights.reviewBy +
        ".",
    );
    const statusLabel = {
      allowed: "Allowed|İzinli",
      "disabled-rights": "Disabled · rights|Kapalı · haklar",
      disabled: "Disabled|Kapalı",
    };
    for (const src of feed.rights.sources) {
      const a = el(main, "section", undefined, "rights-row");
      const head = el(a, "div", undefined, "line");
      el(head, "b", src.owner + " · " + src.id);
      el(head, "span", L(statusLabel[src.decision] || src.decision));
      const allowedFields = Object.entries(src.fields || {})
        .map(([file, cols]) => file + ": " + cols.join(", "))
        .join(" | ");
      el(
        a,
        "p",
        L("Scope: |Kapsam: ") +
          (allowedFields ||
            L(
              "No data ingestion (reference links or disabled)|Veri çekimi yok (yalnızca bağlantı veya kapalı)",
            )),
      );
      el(
        a,
        "p",
        L("Operations: |İşlemler: ") +
          ((src.operations && src.operations.length
            ? src.operations.join(", ")
            : L("None|Yok")) +
            " · " +
            L("Budget: |Bütçe: ") +
            src.budget +
            " · " +
            L("Cost: |Maliyet: ") +
            "$" +
            src.cost),
      );
      el(
        a,
        "p",
        L("Timestamps: |Zaman damgaları: ") +
          src.timestamps +
          " · " +
          L("Reviewed |İnceleme ") +
          src.reviewed +
          " · " +
          L("Review by |Son tarih ") +
          src.reviewBy,
      );
      if (src.license) source(a, src.license, "Terms / license ↗|Koşullar / lisans ↗");
    }
  }
  heading(main, "Governance, privacy & limits|Yönetişim, gizlilik ve sınırlar");
  note(
    main,
    "Independent research. No affiliation, endorsement, advice or guaranteed returns. Manual fees and success rates are assumptions. Third-party TVL and aggregate stablecoin metrics are excluded and never stored in published artifacts.|Bağımsız araştırma. Kurumsal bağ, onay, danışmanlık veya getiri garantisi yoktur. Manuel ücretler ve başarı oranları varsayımdır. Üçüncü taraf TVL ve toplam stablecoin metrikleri hariç tutulur ve yayımlanan dosyalarda saklanmaz.",
  );
  note(
    main,
    "Daily at 05:23 UTC with split-pin governance checks and idempotent HEAD sync. Supply and network age after 48 hours, projects after 30 days. Delivery can lag. Source review due 14 March 2027. Only reported chain measurements and project metadata are used. Legacy V4 JSON scenario imports and local records remain supported.|Her gün 05.23 UTC’de split-pin hak kilidi ve tek HEAD kontrolüyle güncellenir. Arz ve ağ verileri 48 saat, projeler 30 gün sonra eski sayılır. Yayın gecikebilir. Kaynak inceleme tarihi 14 Mart 2027. Yalnızca bildirilen ağ ölçümleri ve proje bilgileri kullanılır. Eski V4 JSON senaryo içe aktarımları ve yerel kayıtlar desteklenir.",
  );
  note(
    main,
    "Local storage is shared across this host (isolated under earnerer_studio_v5_* keys). Never enter secrets. No analytics or form submission. Hosting may log requests. Delete or back up records in Workspace.|Yerel depolama bu alan adında paylaşılır (earnerer_studio_v5_* anahtarlarıyla izole edilir). Gizli bilgi girmeyin. Analitik ve form gönderimi yoktur. Sunucu istekleri kaydedebilir. Verileri çalışma alanında silin veya yedekleyin.",
  );
  source(
    main,
    "https://github.com/dogukanerer/earnerer-studio/issues",
    "Corrections & takedowns · public issues ↗|Düzeltme ve kaldırma · herkese açık ↗",
  );
  source(
    main,
    "https://github.com/dogukanerer/earnerer-studio/actions",
    "Refresh logs ↗|Güncelleme kayıtları ↗",
  );
}
function basketSchema(x) {
  requireValid(
    x &&
      typeof x === "object" &&
      !Array.isArray(x) &&
      Object.entries(x).every(
        ([k, n]) =>
          /^[\w-]{1,120}$/.test(k) && Number.isSafeInteger(n) && n >= 0,
      ),
  );
  return x;
}
function quoteSchema(q) {
  valid(scenario([q]));
  return q;
}
function applicationSchema(a) {
  shape(a, "name date state notes");
  requireValid(
    typeof a.name === "string" &&
      a.name.trim() &&
      a.name.length <= 120 &&
      !/[\x00-\x1f]/.test(a.name) &&
      typeof a.notes === "string" &&
      a.notes.length <= 120 &&
      !/[\x00-\x1f]/.test(a.notes) &&
      ["idea", "draft", "sent", "closed"].includes(a.state) &&
      typeof a.date === "string" &&
      (!a.date ||
        (/^\d{4}-\d\d-\d\d$/.test(a.date) &&
          new Date(a.date).toISOString().slice(0, 10) === a.date)),
  );
  return a;
}
function canvasSchema(c) {
  requireValid(
    c &&
      typeof c === "object" &&
      !Array.isArray(c) &&
      Object.keys(c).length <= 12 &&
      Object.entries(c).every(
        ([k, v]) =>
          typeof k === "string" &&
          k.length <= 60 &&
          typeof v === "string" &&
          v.length <= 240 &&
          !/[\x00-\x1f]/.test(v),
      ),
  );
  return c;
}
function workspace() {
  const tools = el(main, "div", undefined, "tools");
  jump(tools, "market");
  note(
    main,
    "Local only · shared browser origin. Backups contain personal notes. Keep private.|Yerel kayıt · tarayıcı kökeni ortaktır. Yedekler kişisel notlar içerir. Gizli tutun.",
  );
  const backup = () => ({
    version: "earnerer/workspace-5",
    saved,
    book,
    applications,
    ids: [...ids],
    legacy,
    plans,
    canvas,
  });
  btn(tools, "Backup JSON|JSON yedekle", () =>
    download("json", JSON.stringify(backup())),
  );
  const load = field(
    tools,
    "Restore backup|Yedeği yükle",
    {},
    "data",
    () => {},
    "file",
  );
  load.oninput = async () => {
    try {
      const f = load.files[0];
      requireValid(f.size <= 4000000);
      const b = JSON.parse(await f.text());
      shape(b, "version saved book applications ids legacy plans", "canvas");
      shape(b.plans, "lab workflow");
      requireValid(b.version === "earnerer/workspace-5");
      list(b.saved, 20, (x) => valid(x));
      list(b.book, 80, quoteSchema);
      list(b.applications, 100, applicationSchema);
      strings(b.ids);
      basketSchema(b.legacy);
      valid(b.plans.lab);
      valid(b.plans.workflow);
      const restoredCanvas = "canvas" in b ? canvasSchema(b.canvas) : {};
      if (
        !confirm(
          L("Replace this workspace?|Bu çalışma alanı değiştirilsin mi?"),
        )
      )
        return;
      saved = b.saved;
      book = b.book;
      applications = b.applications;
      ids = new Set(b.ids);
      legacy = b.legacy;
      plans = b.plans;
      canvas = restoredCanvas;
      let ok = true;
      for (const [key, value] of Object.entries({
        "ea4-saved": saved,
        "ea4-lab": plans.lab,
        "ea4-workflow": plans.workflow,
        "ea-saved": b.ids,
        "ea-basket": legacy,
        quotes: book,
        applications,
        canvas,
      }))
        ok = store.set(key, value) && ok;
      if (ok) inform("Workspace restored|Çalışma alanı yüklendi");
      render();
    } catch {
      inform("Invalid workspace backup|Geçersiz çalışma alanı yedeği");
    }
  };
  btn(tools, "Export original records|Özgün kayıtları indir", () => {
    try {
      const pairs = savedKeys
        .flatMap((k) =>
          (k.startsWith("ea") ? [k] : [])
            .concat(priorPrefixes.map((p) => p + k))
            .concat([prefix + k]),
        )
        .map((k) => [k, localStorage.getItem(k)])
        .filter(([, v]) => v !== null);
      download("json", JSON.stringify(Object.fromEntries(pairs)));
    } catch {
      warn();
    }
  });
  btn(tools, "Clear local records|Yerel kayıtları temizle", () => {
    if (
      confirm(
        L(
          "Delete Earnerer Studio and legacy V3/V4 records from this browser? Other projects on this host are untouched.|Bu tarayıcıdaki Earnerer Studio ve eski V3/V4 kayıtları silinsin mi? Bu alan adındaki diğer projelere dokunulmaz.",
        ),
      )
    )
      try {
        for (const k of savedKeys) {
          localStorage.removeItem(prefix + k);
          for (const p of priorPrefixes) localStorage.removeItem(p + k);
          if (k.startsWith("ea")) localStorage.removeItem(k);
        }
        location.reload();
      } catch {
        warn();
      }
  });
  heading(main, "Price Book|Fiyat defteri");
  note(
    main,
    "Add manual quotes from the stage details. Loading replaces the basket.|Manuel teklifleri aşama ayrıntılarından ekleyin. Yüklemek sepeti değiştirir.",
  );
  book.forEach((q, i) => {
    let a = el(main, "div", undefined, "line");
    el(
      a,
      "b",
      q.name +
        " · " +
        q.rail +
        " · " +
        fmt(q.lo, 6) +
        " – " +
        fmt(q.hi, 6) +
        " USDC · " +
        q.date.slice(0, 10),
    );
    btn(a, "Load quote|Teklifi yükle", () => {
      plans.lab = scenario([structuredClone(q)]);
      store.set("ea4-lab", plans.lab);
      go("lab");
    });
    btn(a, "Remove|Sil", () => {
      book.splice(i, 1);
      store.set("quotes", book);
      render();
    });
  });
}
function comparePlans() {
  heading(main, "Side by side|Yan yana");
  note(
    main,
    "Select two to four saved plans or quotes. Costs use the first selection’s monthly settings. Stages retain their individual assumptions. Compatibility and substitution are unverified.|İki ila dört kayıt veya teklif seçin. Maliyetler ilk seçimin aylık ayarlarını kullanır. Aşama varsayımları korunur. Uyumluluk ve ikame doğrulanmadı.",
  );
  const entries = saved.concat(book.map((q) => scenario([q]))),
    p = el(main, "div", undefined, "tools"),
    out = el(main, "div", undefined, "comparison");
  if (entries.length < 2) {
    note(p, "Save at least two entries first.|Önce en az iki kayıt ekleyin.");
    jump(p, "lab");
    return;
  }
  let selection = new Set([0, 1]);
  entries.forEach((s, i) => {
    let opt = { active: i < 2 };
    let a = field(
      p,
      i +
        1 +
        " · " +
        s.stages.map((q) => q.name.replaceAll("|", "/")).join(", "),
      opt,
      "active",
      () => {
        if (opt.active && selection.size >= 4) {
          a.checked = opt.active = false;
          return;
        }
        if (opt.active) selection.add(i);
        else selection.delete(i);
        show();
      },
      "checkbox",
    );
  });
  function show() {
    out.replaceChildren();
    if (selection.size < 2) {
      note(out, "Choose two entries.|İki kayıt seçin.");
      return;
    }
    const first = entries[[...selection][0]],
      base = estimate(first);
    for (let i of selection) {
      const s = entries[i],
        p = el(out, "section"),
        r = estimate({ ...first, stages: s.stages, mixed: s.mixed });
      heading(p, "#" + (i + 1) + " · USDC");
      el(p, "strong", r.cost.map((x) => fmt(x)).join(" – "));
      el(
        p,
        "p",
        "Δ " + r.cost.map((x, j) => fmt(x - base.cost[j])).join(" / "),
      );
      el(
        p,
        "p",
        first.tasks +
          L(" starts · profit | başlangıç · kâr ") +
          r.profit.map((x) => fmt(x)).join(" – "),
      );
      for (let q of s.stages) {
        el(p, "b", q.name);
        el(
          p,
          "p",
          q.rail +
            " · " +
            q.calls +
            " × " +
            fmt(q.lo, 6) +
            " – " +
            fmt(q.hi, 6) +
            L(" / call| / çağrı"),
        );
        el(p, "div", q.date.slice(0, 10) + " · " + q.terms);
        if (q.url) source(p, q.url);
      }
    }
  }
  show();
}
function tracker() {
  const states = [
    ["idea", "Considering|İncelemede"],
    ["draft", "Draft|Taslak"],
    ["sent", "Submitted|Gönderildi"],
    ["closed", "Closed|Kapalı"],
  ];
  let item = { name: "", state: "idea", date: "", notes: "" },
    idx = -1;
  let form = el(main, "div", undefined, "fields");
  const controls = [
    field(
      form,
      "Project or program|Proje veya program",
      item,
      "name",
      () => {},
      "text",
    ),
    field(form, "Status|Durum", item, "state", () => {}, "select", states),
    field(
      form,
      "Optional date|İsteğe bağlı tarih",
      item,
      "date",
      () => {},
      "date",
    ),
    field(
      form,
      "Private note · no secrets|Kişisel not · sır girmeyin",
      item,
      "notes",
      () => {},
      "text",
    ),
  ];
  btn(main, "Save record|Kaydı sakla", () => {
    try {
      applicationSchema(item);
      if (idx === -1) {
        requireValid(applications.length < 100);
        applications.unshift(structuredClone(item));
      } else applications[idx] = structuredClone(item);
      if (store.set("applications", applications))
        inform("Application record saved|Başvuru kaydı saklandı");
      render();
    } catch {
      inform(
        "Check name, date or 100-record limit.|Ad, tarih veya 100 kayıt sınırını kontrol edin.",
      );
    }
  });
  applications.forEach((a, i) => {
    let p = el(main, "article"),
      b = el(p, "div");
    el(
      b,
      "b",
      a.name +
        " · " +
        L(states.find((x) => x[0] === a.state)[1]) +
        " · " +
        a.date,
    );
    el(b, "p", a.notes);
    btn(p, "Edit|Düzenle", () => {
      idx = i;
      Object.assign(item, a);
      ["name", "state", "date", "notes"].forEach(
        (k, j) => (controls[j].value = item[k]),
      );
      controls[0].focus();
    });
    if (a.date)
      btn(p, "Calendar|Takvim", () => {
        const title = a.name
          .replaceAll("\\", "\\\\")
          .replace(/[\r\n]/g, " ")
          .replace(/[,;]/g, (x) => "\\" + x);
        download(
          "ics",
          [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Earnerer Studio//Workspace//EN",
            "BEGIN:VEVENT",
            "UID:" + uniqueId() + "@earnerer-studio.local",
            "DTSTAMP:" +
              now()
                .replace(/[-:]/g, "")
                .replace(/\.\d+Z/, "Z"),
            "DTSTART;VALUE=DATE:" + a.date.replaceAll("-", ""),
            "SUMMARY:" + title,
            "END:VEVENT",
            "END:VCALENDAR",
            "",
          ].join("\r\n"),
        );
      });
    btn(p, "Remove|Sil", () => {
      applications.splice(i, 1);
      store.set("applications", applications);
      render();
    });
  });
}
function buildTools() {
  baselineBanner(main);
  heading(
    main,
    "Arc Mainnet Engineering Suite|Arc Mainnet Mühendislik Paketi",
  );
  const suite = el(main, "div", undefined, "suite-grid");
  for (const [k, badge, title, desc] of [
    [
      "gas",
      "Module A · BigInt|Modül A · BigInt",
      "Arc Gas Envelope & Reserve|Arc Gas Zarfı ve Rezerv",
      "Exact 18d/6d BigInt gas budgets (20 Gwei floor to 20,000 Gwei EWMA ceiling) & minimum USDC reserve.|20 Gwei tabanından 20.000 Gwei EWMA tavanına kesin 18d/6d BigInt gas bütçesi ve minimum USDC rezervi.",
    ],
    [
      "batch",
      "Module B · Multicall3From|Modül B · Multicall3From",
      "Batch Payout & Failure Policy|Toplu Ödeme ve Hata Politikası",
      "Auto-chunked batches vs individual txs, Memo gas overhead, and atomic vs partial revert cost.|Otomatik bölünmüş batch vs tekil işlem, Memo gas yükü ve atomik vs kısmi revert maliyeti.",
    ],
    [
      "preflight",
      "Module C · Compatibility|Modül C · Uyumluluk",
      "Arc Mainnet Preflight Audit|Arc Mainnet Uyumluluk Denetimi",
      "Deterministic PASS/WARN/BLOCKER audit for CallFrom SCA, aggregate3Value, 18d/6d dust & indexer double-count.|CallFrom SCA, aggregate3Value, 18d/6d toz ve indexer çift sayım tuzakları için deterministik denetim.",
    ],
  ]) {
    const card = el(suite, "div", undefined, "suite-card");
    tag(card, badge);
    el(card, "h3", L(title));
    el(card, "p", L(desc));
    btn(card, "Open module|Modülü aç", () => go(k), "primary");
  }
  const g = el(main, "div", undefined, "split"),
    p = el(g, "div"),
    side = el(g, "aside");
  heading(p, "Payment cost lab|Ödeme maliyeti");
  note(
    p,
    "Arc USDC shares ONE single balance across native gas (18 decimals) and ERC-20 (6 decimals) interfaces. Never sum native and ERC-20 balances as two assets; enter distinct expenses only.|Arc USDC, yerel gas (18 basamak) ve ERC-20 (6 basamak) arayüzlerinde TEK bir bakiyeyi paylaşır. İkisini asla iki ayrı varlık gibi toplamayın; yalnızca ayrı giderleri girin.",
  );
  let a = { gas: "0", wei: "0", micro: "0", volume: "1" },
    fields = el(p, "div", undefined, "fields"),
    out = el(p, "strong"),
    scaleWrap = el(p, "div", undefined, "table-wrap");
  scaleWrap.tabIndex = 0;
  scaleWrap.setAttribute("role", "region");
  scaleWrap.setAttribute(
    "aria-label",
    L("Call volume scale table|Çağrı hacmi ölçek tablosu"),
  );
  for (const [k, t] of Object.entries({
    gas: "Gas units|Gas birimi",
    wei: "Gas price · 10⁻¹⁸ USDC|Gas fiyatı · 10⁻¹⁸ USDC",
    micro: "Other fee · 10⁻⁶ USDC|Diğer ücret · 10⁻⁶ USDC",
    volume: "Monthly count|Aylık adet",
  }))
    field(fields, t, a, k, calc, "text").inputMode = "numeric";
  let lastScale = [];
  function calc() {
    scaleWrap.replaceChildren();
    try {
      out.textContent = payment(a.gas, a.wei, a.micro, a.volume) + " USDC";
      lastScale = scaleTable(a.gas, a.wei, a.micro);
      const tbl = el(scaleWrap, "table", undefined, "matrix"),
        thead = el(tbl, "thead"),
        hr = el(thead, "tr");
      el(hr, "th", L("Call volume|Çağrı hacmi")).scope = "col";
      el(hr, "th", L("Exact total (BigInt USDC)|Kesin toplam (BigInt USDC)")).scope = "col";
      const tb = el(tbl, "tbody");
      for (const rowItem of lastScale) {
        const tr = el(tb, "tr");
        el(tr, "th", fmt(rowItem.calls, 0)).scope = "row";
        el(tr, "td", rowItem.usdc + " USDC");
      }
    } catch {
      lastScale = [];
      out.textContent = L(
        "Enter unsigned integers.|Negatif olmayan tam sayı girin.",
      );
    }
  }
  calc();
  heading(
    p,
    "Arc USDC 18-dec (Native) ↔ 6-dec (ERC-20) BigInt Converter|Arc USDC 18 Basamak (Yerel) ↔ 6 Basamak (ERC-20) BigInt Dönüştürücü",
  );
  note(
    p,
    "Exact BigInt conversion serialized as strings (no floating-point rounding). Native 18-dec and ERC-20 6-dec refer to the same USDC balance on Arc (5042 / 5042002).|Kayan nokta yuvarlaması olmadan string serileştirilmiş kesin BigInt dönüşümü. Yerel 18 basamak ve ERC-20 6 basamak, Arc (5042 / 5042002) üzerinde aynı USDC bakiyesini gösterir.",
  );
  let conv = { amount: "1.5", mode: "usdc" },
    convFields = el(p, "div", undefined, "fields"),
    convOut = el(p, "div", undefined, "conv-out"),
    lastConv = null;
  field(
    convFields,
    "Amount to convert|Dönüştürülecek tutar",
    conv,
    "amount",
    renderConv,
    "text",
  );
  field(
    convFields,
    "Input unit|Girdi birimi",
    conv,
    "mode",
    renderConv,
    "select",
    [
      ["usdc", "Human USDC (decimal)|USDC (ondalıklı)"],
      ["native18", "Native 18-dec atomic (10⁻¹⁸)|Yerel 18 basamak (10⁻¹⁸)"],
      ["erc20_6", "ERC-20 6-dec atomic (10⁻⁶)|ERC-20 6 basamak (10⁻⁶)"],
    ],
  );
  function renderConv() {
    convOut.replaceChildren();
    try {
      const c = convertUsdc(conv.amount, conv.mode);
      lastConv = c;
      for (const [label, val] of [
        ["Human USDC|USDC", c.humanUsdc + " USDC"],
        ["Native 18-dec (string)|Yerel 18 basamak (string)", c.native18],
        ["ERC-20 6-dec (string)|ERC-20 6 basamak (string)", c.erc20_6],
      ]) {
        const line = el(convOut, "div", undefined, "line");
        el(line, "b", L(label));
        el(line, "span", val);
      }
      if (!c.exactInErc20)
        note(
          convOut,
          "Sub-micro remainder (" +
            c.subMicroRemainder +
            " × 10⁻¹⁸ USDC) cannot be represented in 6-decimal ERC-20 units without truncation.|Mikro-altı kalan (" +
            c.subMicroRemainder +
            " × 10⁻¹⁸ USDC), kırpma olmadan 6 basamaklı ERC-20 biriminde temsil edilemez.",
        );
    } catch {
      lastConv = null;
      note(
        convOut,
        "Enter a valid unsigned number for the selected unit.|Seçili birim için geçerli negatif olmayan bir sayı girin.",
      );
    }
  }
  renderConv();
  source(
    p,
    "https://www.arc.io/blog/usdc-for-every-action-how-arc-simplifies-building-onchain",
    "Arc · USDC ↗",
  );
  heading(
    p,
    "Builder Evidence Pack & submission checklist|Geliştirici Kanıt Paketi ve başvuru kontrol listesi",
  );
  note(
    p,
    "Saved locally on this device (never enter private keys, tokens, or secrets). Export a factual Markdown or JSON summary combining your local plan, break-even bounds, Arc USDC unit calculation, and integration checklist.|Bu cihazda yerel olarak saklanır (asla özel anahtar, token veya sır girmeyin). Yerel planınızı, başa baş eşiklerinizi, Arc USDC birim hesabınızı ve entegrasyon listenizi tek tıkla Markdown veya JSON olarak indirin.",
  );
  const saveCanvas = () => {
    try {
      canvasSchema(canvas);
      store.set("canvas", canvas);
    } catch {
      inform("Check field length or characters.|Alan uzunluğunu veya karakterleri kontrol edin.");
    }
  };
  for (const t of [
    "Project idea|Proje fikri",
    "Repository|Depo",
    "Release|Sürüm",
    "Screenshots|Ekran görüntüleri",
    "Feedback|Geri bildirim",
    "Test status|Test durumu",
    "Integration roadmap|Entegrasyon planı",
  ])
    field(p, t, canvas, t.split("|")[0], saveCanvas, "text");
  function buildEvidencePack() {
    let wf = null,
      bill = null;
    try {
      wf = evidence(plans.workflow);
      bill = billingComparison(plans.workflow);
    } catch {}
    return {
      schema: "earnerer-studio/evidence-pack-5.1",
      generatedAt: now(),
      disclaimer:
        "Independent local planning pack generated by Earnerer Studio. No affiliation or endorsement. Does not guarantee grants, income, revenue, or Office Hours acceptance. Verify all terms directly at official sources; never include secrets or private keys.",
      checklist: structuredClone(canvas),
      workflowScenario: wf,
      billingComparison: bill
        ? {
            allAttemptsCost: bill.all.cost,
            successOnlyCost: bill.successOnly.cost,
            costDelta: bill.costDelta,
            profitDelta: bill.profitDelta,
          }
        : null,
      arcUsdcUnits: {
        warning:
          "Native 18-decimal USDC and ERC-20 6-decimal USDC represent the exact same balance on Arc (5042 / 5042002); never sum them.",
        converter: lastConv,
        scaleTable: lastScale,
      },
    };
  }
  function mdSafe(v) {
    let s = String(v ?? "").replace(/[\r\n]+/g, " ").trim();
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return s.replaceAll("|", "\\|");
  }
  function buildEvidenceMarkdown() {
    const pack = buildEvidencePack();
    const out = pack.workflowScenario?.output;
    const lines = [
      "# Earnerer Studio — Builder Evidence Pack",
      "",
      "- Generated (UTC): " + pack.generatedAt,
      "- Schema: `" + pack.schema + "`",
      "- Disclaimer: " + pack.disclaimer,
      "",
      "## 1. Project & Arc Integration Checklist",
      "",
      "| Field | Value |",
      "| :--- | :--- |",
      ...Object.entries(pack.checklist).map(
        ([k, v]) => "| " + mdSafe(k) + " | " + mdSafe(v || "—") + " |",
      ),
      "",
      "## 2. Workflow Economics Summary (USDC)",
      "",
    ];
    if (out) {
      lines.push(
        "- Attempted starts / month: " + pack.workflowScenario.input.tasks,
        "- Expected completions: " + out.completed,
        "- Monthly cost range: " + out.cost.join(" – ") + " USDC",
        "- Monthly profit range: " + out.profit.join(" – ") + " USDC",
        "- Break-even completions: " + out.required.join(" – "),
        "- Break-even starts: " + out.starts.join(" – "),
        "- Maximum spend bound: " + out.upper + " USDC",
      );
      if (pack.billingComparison) {
        lines.push(
          "- Billing mode delta (all vs success-only cost): " +
            pack.billingComparison.costDelta.join(" – ") +
            " USDC",
        );
      }
    } else {
      lines.push("- Active workflow scenario invalid; review Workflow Studio inputs.");
    }
    lines.push(
      "",
      "## 3. Arc USDC Unit Calculation (BigInt Strings)",
      "",
      "- Technical warning: " + pack.arcUsdcUnits.warning,
    );
    if (pack.arcUsdcUnits.converter) {
      lines.push(
        "- Human USDC: `" + pack.arcUsdcUnits.converter.humanUsdc + "`",
        "- Native 18-dec atomic: `" + pack.arcUsdcUnits.converter.native18 + "`",
        "- ERC-20 6-dec atomic: `" + pack.arcUsdcUnits.converter.erc20_6 + "`",
      );
    }
    if (pack.arcUsdcUnits.scaleTable.length) {
      lines.push("", "| Call volume | Exact total (USDC) |", "| ---: | ---: |");
      for (const rowItem of pack.arcUsdcUnits.scaleTable)
        lines.push("| " + rowItem.calls + " | `" + rowItem.usdc + "` |");
    }
    lines.push("");
    return lines.join("\n");
  }
  const packTools = el(p, "div", undefined, "tools");
  btn(
    packTools,
    "Export Evidence Pack (Markdown)|Kanıt Paketi (Markdown)",
    () =>
      download(
        "md",
        buildEvidenceMarkdown(),
        "earnerer-studio-evidence-pack",
      ),
    "primary",
  );
  btn(packTools, "Export Evidence Pack (JSON)|Kanıt Paketi (JSON)", () =>
    download(
      "json",
      JSON.stringify(buildEvidencePack(), null, 2),
      "earnerer-studio-evidence-pack",
    ),
  );
  source(
    packTools,
    "https://docs.arc.io/arc/references/connect-to-arc",
    "Arc Connect docs ↗|Arc bağlantı belgeleri ↗",
  );
  source(
    packTools,
    "https://community.arc.io/public/resources/project-submission-form-for-office-hours",
    "Arc House ↗",
  );
  note(
    p,
    "Submit manually. A research tool or evidence pack does not guarantee grant eligibility, revenue, or Office Hours selection.|Elle başvurun. Araştırma aracı veya kanıt paketi hibe uygunluğu, gelir veya Office Hours kabulü garanti etmez.",
  );
  heading(side, "Task economics|Görev ekonomisi");
  const q = { net: 0, cost: 0, bond: 0, hours: 1, paid: 100, risk: 0 },
    summary = E("div");
  for (let [k, v] of Object.entries({
    net: "Payout after fees|Kesinti sonrası ödeme",
    cost: "Expenses|Giderler",
    bond: "Locked bond|Kilitli teminat",
    hours: "Hours|Saat",
    paid: "Payment probability (%)|Ödeme olasılığı (%)",
    risk: "Forfeiture if unpaid (%)|Ödenmezse kayıp olasılığı (%)",
  }))
    field(side, v, q, k, taskCalc);
  side.append(summary);
  function taskCalc() {
    const { net, cost, bond, hours, paid, risk } = q,
      expected =
        (net * paid) / 100 - cost - (bond * (1 - paid / 100) * risk) / 100;
    summary.replaceChildren();
    if (
      !Object.values(q).every((x) => Number.isFinite(x) && x >= 0 && x <= 1e6) ||
      paid > 100 ||
      risk > 100
    )
      return note(
        summary,
        "Check percentages and amounts.|Oranları ve tutarları kontrol edin.",
      );
    for (let [t, v] of [
      ["If paid|Ödenirse", net - cost],
      ["Expected net|Beklenen net", expected],
      [
        "Expected per hour|Saat başına beklenti",
        hours ? expected / hours : null,
      ],
    ]) {
      tag(summary, t);
      el(summary, "strong", v === null ? fmt(v) : fmt(v) + " USDC");
    }
  }
  taskCalc();
  note(
    side,
    "Expenses always apply. The bond is returned when paid. Only unpaid work risks loss.|Giderler her durumda uygulanır. Ödeme alındığında teminat iade edilir. Yalnız ödenmeyen işte kayıp riski vardır.",
  );
}
function gasEnvelopeView() {
  baselineBanner(main);
  const s = v6Gas;
  const topBar = el(main, "div", undefined, "tools");
  btn(topBar, "Reset Arc baseline|Arc önayarını sıfırla", () => {
    v6Gas = structuredClone(ARC_GAS_DEFAULTS);
    store.set("v6-gas", v6Gas);
    render();
    inform("Arc baseline restored|Arc önayarı yüklendi");
  });
  btn(topBar, "Copy Scenario Link|Senaryo Bağlantısını Kopyala", () =>
    sharePermalink("gas", s),
  );
  let lastResult = null;
  btn(topBar, "Copy Summary|Özeti Kopyala", () => {
    if (!lastResult) return inform("Fix invalid inputs first.|Önce geçersiz girdileri düzeltin.");
    const r = lastResult;
    const text = [
      "Earnerer Studio V6 · Arc Gas Envelope & USDC Reserve",
      r.notice,
      "Tx Type: " + r.input.txType + " | Gas Limit: " + r.input.gasLimit + " | Count: " + r.input.txCount,
      "Normal (" + r.tiers.normal.gwei + " Gwei) per tx: " + r.tiers.normal.perTxGas.usdc + " USDC",
      "Ceiling (" + r.tiers.ceiling.gwei + " Gwei) period gas: " + r.tiers.ceiling.periodGas.usdc + " USDC",
      "Minimum Guaranteed USDC Reserve (18d): " + r.worstCaseReserve.period.usdc + " USDC (wei: " + r.worstCaseReserve.period.wei18 + ", ERC-20 6d ceil: " + r.worstCaseReserve.period.erc20Ceil + ")",
      "Warnings: " + (r.warnings.length ? r.warnings.join(", ") : "None"),
      r.disclaimer,
    ].join("\n");
    copyText(text, "Gas Envelope summary copied|Gas Zarfı özeti kopyalandı");
  });
  btn(topBar, "Export JSON|JSON İndir", () => {
    if (!lastResult) return;
    download("json", JSON.stringify(lastResult, null, 2), "arc-gas-envelope");
  });
  btn(topBar, "Export CSV|CSV İndir", () => {
    if (!lastResult) return;
    const r = lastResult;
    const rows = [
      ["tier", "gwei", "per_tx_gas_usdc", "period_gas_usdc", "period_outlay_usdc", "min_reserve_usdc", "min_reserve_wei18", "min_reserve_erc20_ceil6"].map(csvSafe).join(","),
      ...["normal", "busy", "ceiling"].map((k) => {
        const t = r.tiers[k];
        return [
          k,
          t.gwei,
          t.perTxGas.usdc,
          t.periodGas.usdc,
          t.periodOutlay.usdc,
          t.periodMinReserve.usdc,
          t.periodMinReserve.wei18,
          t.periodMinReserve.erc20Ceil,
        ]
          .map(csvSafe)
          .join(",");
      }),
    ];
    download("csv", rows.join("\r\n"), "arc-gas-envelope");
  });

  const g = el(main, "div", undefined, "split"),
    form = el(g, "div"),
    side = el(g, "aside"),
    out = el(side, "div"),
    matrixWrap = el(main, "div", undefined, "analysis");
  out.setAttribute("aria-live", "polite");

  heading(form, "Transaction & protocol parameters|İşlem ve protokol parametreleri");
  const f1 = el(form, "div", undefined, "fields");
  let gasLimitInput;
  field(
    f1,
    "Transaction preset|İşlem önayarı",
    s,
    "txType",
    () => {
      const preset = ARC_TX_PRESETS[s.txType];
      if (preset !== null) {
        s.gasLimit = String(preset);
        if (gasLimitInput) gasLimitInput.value = s.gasLimit;
      }
      recalc(true);
    },
    "select",
    [
      ["native_transfer", "Native USDC transfer (21,000)|Yerel USDC transfer (21.000)"],
      ["erc20_transfer", "ERC-20 USDC transfer (50,000 ≈ $0.001)|ERC-20 USDC transfer (50.000 ≈ $0,001)"],
      ["memo_call", "Memo.memo call (75,000)|Memo.memo çağrısı (75.000)"],
      ["multicall3_batch", "Multicall3From batch (450,000)|Multicall3From toplu (450.000)"],
      ["custom", "Custom gas limit|Özel gas limiti"],
    ],
  );
  gasLimitInput = field(f1, "Gas limit (units)|Gas limiti (birim)", s, "gasLimit", () => {
    s.txType = "custom";
    recalc(true);
  }, "text");
  gasLimitInput.inputMode = "numeric";
  field(f1, "Period tx count|Dönemlik işlem adedi", s, "txCount", () => recalc(true), "text").inputMode = "numeric";
  field(f1, "Transfer USDC / tx|İşlem başı transfer USDC", s, "transferUsdc", () => recalc(true), "text").inputMode = "decimal";

  heading(form, "Arc gas price envelope & limits (editable)|Arc gas fiyat zarfı ve sınırlar (düzenlenebilir)");
  const f2 = el(form, "div", undefined, "fields");
  for (const [k, label] of [
    ["normalGwei", "Normal gas (Gwei)|Normal gas (Gwei)"],
    ["busyGwei", "Busy gas (Gwei)|Yoğun gas (Gwei)"],
    ["ceilingGwei", "EWMA ceiling (Gwei)|EWMA tavanı (Gwei)"],
    ["bufferMult", "Safety buffer (1.0–10.0×)|Tampon katsayısı (1.0–10.0×)"],
    ["floorGwei", "Protocol gas floor (Gwei)|Protokol tabanı (Gwei)"],
    ["blockGasLimit", "Block gas limit|Blok gas limiti"],
  ]) {
    const inp = field(f2, label, s, k, () => recalc(true), "text");
    inp.inputMode = "decimal";
  }

  const warnText = {
    UNDERPRICED_NORMAL:
      "Normal gas price is below the protocol floor (< 20 Gwei) — transaction risks underpriced rejection.|Normal gas fiyatı protokol tabanının (< 20 Gwei) altında — işlem underpriced hatasıyla reddedilebilir.",
    UNDERPRICED_BUSY:
      "Busy gas price is below the protocol floor (< 20 Gwei) — underpriced risk.|Yoğun gas fiyatı protokol tabanının (< 20 Gwei) altında — underpriced riski.",
    UNDERPRICED_CEILING:
      "Ceiling gas price is below the protocol floor (< 20 Gwei) — underpriced risk.|Tavan gas fiyatı protokol tabanının (< 20 Gwei) altında — underpriced riski.",
    EXCEEDS_BLOCK_GAS_LIMIT:
      "Single transaction gas limit exceeds the block gas limit (> 30,000,000 gas/block) — cannot fit in one block.|Tekil işlem gas limiti blok gas limitini (> 30.000.000 gas/blok) aşıyor — tek bloğa sığmaz.",
    SUB_MICRO_TRUNCATION:
      "Sub-micro remainder detected: 6-decimal ERC-20 balance views truncate the lowest 12 decimals; use ERC-20 ceiling units when funding.|Mikro-altı kalan saptandı: 6-ondalık ERC-20 görünümleri son 12 basamağı keser; fonlamada yukarı yuvarlanmış 6d değeri kullanın.",
  };

  function recalc(persist = false) {
    out.replaceChildren();
    matrixWrap.replaceChildren();
    let r;
    try {
      r = gasEnvelope(s);
    } catch {
      lastResult = null;
      note(
        out,
        "Check numeric formats, buffer range (1.0–10.0), and unsigned bounds.|Sayı biçimlerini, tampon aralığını (1.0–10.0) ve negatif olmayan sınırları kontrol edin.",
      );
      return;
    }
    lastResult = r;
    if (persist) store.set("v6-gas", s);

    tag(out, "Minimum Guaranteed USDC Reserve|Minimum Garanti USDC Rezervi");
    el(out, "strong", r.worstCaseReserve.period.usdc + " USDC");
    note(
      out,
      "Prevents insufficient funds for gas * price + value at worst-case tier (" +
        r.tiers[r.worstTierKey].gwei +
        " Gwei × " +
        r.input.bufferMult +
        "× buffer).|Tavan senaryosunda (" +
        r.tiers[r.worstTierKey].gwei +
        " Gwei × " +
        r.input.bufferMult +
        "× tampon) insufficient funds for gas * price + value hatasını önler.",
    );
    const kv = el(out, "div", undefined, "conv-out");
    for (const [label, val] of [
      ["Reserve · Native 18d (wei)|Rezerv · Yerel 18d (wei)", r.worstCaseReserve.period.wei18],
      ["Reserve · ERC-20 6d (ceil)|Rezerv · ERC-20 6d (tavan)", r.worstCaseReserve.period.erc20Ceil],
      ["Per-tx worst reserve|İşlem başı tavan rezerv", r.worstCaseReserve.perTx.usdc + " USDC"],
      ["Normal per-tx gas|Normal işlem başı gas", r.tiers.normal.perTxGas.usdc + " USDC"],
    ]) {
      const l = el(kv, "div", undefined, "line");
      el(l, "b", L(label));
      el(l, "span", val);
    }
    for (const w of r.warnings) {
      const isBlocker = w === "EXCEEDS_BLOCK_GAS_LIMIT" || w.startsWith("UNDERPRICED_");
      el(out, "div", L(warnText[w] || w), isBlocker ? "blocker-box" : "warn-box");
    }

    const box = el(matrixWrap, "section", undefined, "card-box");
    tag(box, "2D Gas Envelope Budget Matrix · Exact BigInt|2B Gas Zarfı Bütçe Matrisi · Tam BigInt");
    heading(box, "Normal / Busy / EWMA Ceiling (20,000 Gwei)|Normal / Yoğun / EWMA Tavanı (20.000 Gwei)");
    const tw = el(box, "div", undefined, "table-wrap");
    tw.tabIndex = 0;
    tw.setAttribute("role", "region");
    tw.setAttribute("aria-label", L("Arc gas envelope budget matrix|Arc gas zarfı bütçe matrisi"));
    const tbl = el(tw, "table", undefined, "matrix");
    const hr = el(el(tbl, "thead"), "tr");
    for (const col of [
      "Scenario|Senaryo",
      "Gas Price|Gas Fiyatı",
      "Per-Tx Gas (18d USDC)|İşlem Başı Gas (18d)",
      "Period Gas (18d USDC)|Dönem Gas (18d)",
      "Period Gas (6d ERC-20 ceil)|Dönem Gas (6d tavan)",
      "Period Gas + Transfer|Dönem Gas + Transfer",
      "Min Reserve w/ Buffer|Tamponlu Min Rezerv",
    ]) {
      el(hr, "th", L(col)).scope = "col";
    }
    const tb = el(tbl, "tbody");
    for (const [key, label] of [
      ["normal", "Normal|Normal"],
      ["busy", "Busy|Yoğun"],
      ["ceiling", "EWMA Ceiling|EWMA Tavan"],
    ]) {
      const t = r.tiers[key];
      const tr = el(tb, "tr");
      el(tr, "th", L(label)).scope = "row";
      el(tr, "td", t.gwei + " Gwei");
      el(tr, "td", t.perTxGas.usdc, "mono-val");
      el(tr, "td", t.periodGas.usdc, "mono-val");
      el(tr, "td", t.periodGas.erc20Ceil, "mono-val");
      el(tr, "td", t.periodOutlay.usdc, "mono-val");
      const lastCell = el(tr, "td", t.periodMinReserve.usdc, "mono-val");
      if (key === r.worstTierKey) lastCell.className = "base-cell mono-val";
    }
  }
  recalc();
}

function batchPayoutView() {
  baselineBanner(main);
  const s = v6Batch;
  const topBar = el(main, "div", undefined, "tools");
  btn(topBar, "Reset batch baseline|Toplu ödeme önayarını sıfırla", () => {
    v6Batch = structuredClone(ARC_BATCH_DEFAULTS);
    store.set("v6-batch", v6Batch);
    render();
    inform("Batch baseline restored|Toplu ödeme önayarı yüklendi");
  });
  btn(topBar, "Copy Scenario Link|Senaryo Bağlantısını Kopyala", () =>
    sharePermalink("batch", s),
  );
  let lastResult = null;
  btn(topBar, "Copy Summary|Özeti Kopyala", () => {
    if (!lastResult || !lastResult.feasible)
      return inform("Fix infeasible or invalid inputs first.|Önce geçersiz/sığmayan girdileri düzeltin.");
    const r = lastResult;
    const text = [
      "Earnerer Studio V6 · Multicall3From Batch Payout & Failure Policy",
      r.notice,
      "Recipients: " + r.individual.txCount + " | Batches: " + r.batched.batchCount + " (max " + r.batched.maxRecipientsPerBatch + "/batch)",
      "Individual total: " + r.individual.totalGas + " gas (" + r.individual.cost.usdc + " USDC, " + r.individual.blocks + " blocks)",
      "Batched total: " + r.batched.totalGas + " gas (" + r.batched.cost.usdc + " USDC, " + r.batched.blocks + " blocks)",
      "Savings: " + r.savings.gasSaved + " gas (" + r.savings.savingsPct + "%)",
      "Failure (" + r.failurePolicy.failedRecipients + " bad addr): atomic effective " + r.failurePolicy.atomic.totalEffectiveGas + " gas vs partial first-pass " + r.failurePolicy.partial.totalGasFirstPass + " gas (+reconcile " + r.failurePolicy.partial.reconcileGas + " gas)",
      r.disclaimer,
    ].join("\n");
    copyText(text, "Batch Payout summary copied|Toplu Ödeme özeti kopyalandı");
  });
  btn(topBar, "Export JSON|JSON İndir", () => {
    if (!lastResult) return;
    download("json", JSON.stringify(lastResult, null, 2), "arc-batch-payout");
  });
  btn(topBar, "Export CSV|CSV İndir", () => {
    if (!lastResult || !lastResult.feasible) return;
    const r = lastResult;
    const rows = [
      ["mode", "tx_or_batch_count", "total_gas", "cost_usdc", "blocks"].map(csvSafe).join(","),
      ["individual", r.individual.txCount, r.individual.totalGas, r.individual.cost.usdc, r.individual.blocks].map(csvSafe).join(","),
      ["multicall3from_batched", r.batched.batchCount, r.batched.totalGas, r.batched.cost.usdc, r.batched.blocks].map(csvSafe).join(","),
      ["savings_delta", "0", r.savings.gasSaved, r.savings.costSaved.usdc, r.savings.blocksSaved].map(csvSafe).join(","),
      ["atomic_allowFailure_false_total", r.batched.batchCount, r.failurePolicy.atomic.totalEffectiveGas, r.failurePolicy.atomic.totalEffectiveCost.usdc, r.batched.blocks].map(csvSafe).join(","),
      ["partial_allowFailure_true_reconcile", r.batched.batchCount, r.failurePolicy.partial.totalGasWithReconcile, r.failurePolicy.partial.totalCostWithReconcile.usdc, r.batched.blocks].map(csvSafe).join(","),
    ];
    download("csv", rows.join("\r\n"), "arc-batch-payout");
  });

  const g = el(main, "div", undefined, "split"),
    form = el(g, "div"),
    side = el(g, "aside"),
    out = el(side, "div"),
    analysis = el(main, "div", undefined, "analysis");
  out.setAttribute("aria-live", "polite");

  heading(form, "Batch payout & Memo configuration|Toplu ödeme ve Memo yapılandırması");
  const f1 = el(form, "div", undefined, "fields");
  for (const [k, label] of [
    ["recipients", "Recipients (1–1,000)|Alıcı sayısı (1–1.000)"],
    ["perRecipientGas", "Gas / recipient leg|Alıcı başı transfer gas"],
    ["baseTxGas", "Base tx gas (21,000)|Sabit işlem gas (21.000)"],
    ["multicallOverheadGas", "Multicall3From overhead|Multicall3From ek yükü"],
    ["memoGas", "Memo.memo gas / leg|Alıcı başı Memo gas"],
    ["blockGasLimit", "Block gas limit (≤30M)|Blok gas limiti (≤30M)"],
    ["maxBlockGasPct", "Max block safety (%)|Blok güvenlik payı (%)"],
    ["failedRecipients", "Blocked/zero addresses|Engelli/sıfır adres adedi"],
  ]) {
    field(f1, label, s, k, () => recalc(true), "number");
  }
  field(f1, "Gas price (Gwei)|Gas fiyatı (Gwei)", s, "gasPriceGwei", () => recalc(true), "text").inputMode = "decimal";

  const checks = el(form, "div", undefined, "tools");
  field(checks, "Attach Memo.memo per recipient|Her alıcıya Memo.memo ekle", s, "includeMemo", () => recalc(true), "checkbox");
  field(checks, "allowFailure: true (partial success + reconcile)|allowFailure: true (kısmi başarı + uzlaştırma)", s, "allowFailure", () => recalc(true), "checkbox");

  const warnText = {
    UNDERPRICED_GAS_FLOOR:
      "Gas price is below 20 Gwei protocol floor — batch transaction risks underpriced rejection.|Gas fiyatı 20 Gwei protokol tabanının altında — toplu işlem underpriced reddi riski taşır.",
    EXCEEDS_ARC_BLOCK_LIMIT:
      "Configured block gas limit exceeds Arc's 30,000,000 gas/block baseline.|Blok gas limiti Arc’ın 30.000.000 gas/blok tabanını aşıyor.",
    BATCH_INFEASIBLE_BLOCK_LIMIT:
      "Even a single recipient leg does not fit inside the safe block gas budget.|Tek bir alıcı adımı bile güvenli blok gas bütçesine sığmıyor.",
    BATCH_NEGATIVE_SAVINGS:
      "At this recipient count, Multicall3From fixed overhead exceeds base tx savings (negative gas savings).|Bu alıcı sayısında Multicall3From sabit yükü taban tasarrufunu aşıyor (negatif gas tasarrufu).",
    ATOMIC_REVERT_RISK:
      "allowFailure: false — a single blocked or zero address reverts its entire batch and wastes all attempted gas.|allowFailure: false — tek bir engelli/sıfır adres tüm batch’i revert eder ve harcanan gas’ı yakar.",
  };

  function recalc(persist = false) {
    out.replaceChildren();
    analysis.replaceChildren();
    let r;
    try {
      r = batchPayout(s);
    } catch {
      lastResult = null;
      note(
        out,
        "Check integer ranges (recipients 1–1,000, failed ≤ recipients, safety 10–100%).|Tam sayı aralıklarını kontrol edin (alıcı 1–1.000, hatalı ≤ alıcı, güvenlik %10–100).",
      );
      return;
    }
    lastResult = r;
    if (persist) store.set("v6-batch", s);

    if (!r.feasible) {
      el(out, "div", L(warnText.BATCH_INFEASIBLE_BLOCK_LIMIT), "blocker-box");
      return;
    }

    tag(out, "Gas savings vs N individual txs|N tekil işleme göre gas tasarrufu");
    el(out, "strong", r.savings.savingsPct + "%");
    const kv = el(out, "div", undefined, "conv-out");
    for (const [label, val] of [
      ["Auto-chunked batches (K)|Otomatik batch sayısı (K)", r.batched.batchCount + " (" + L("max |maks ") + r.batched.maxRecipientsPerBatch + L("/batch|/batch") + ")"],
      ["Individual N tx cost|N tekil işlem maliyeti", r.individual.cost.usdc + " USDC"],
      ["Batched K tx cost|K toplu işlem maliyeti", r.batched.cost.usdc + " USDC"],
      ["Cost saved|Maliyet farkı", r.savings.costSaved.usdc + " USDC"],
      ["Safe gas / block|Güvenli gas / blok", r.safeBlockGas],
    ]) {
      const l = el(kv, "div", undefined, "line");
      el(l, "b", L(label));
      el(l, "span", val);
    }
    for (const w of r.warnings) {
      el(out, "div", L(warnText[w] || w), w === "UNDERPRICED_GAS_FLOOR" ? "blocker-box" : "warn-box");
    }

    const cmpBox = el(analysis, "section", undefined, "card-box");
    tag(cmpBox, "N Individual vs K Auto-Chunked Batches|N Tekil İşlem vs K Otomatik Bölünmüş Batch");
    heading(cmpBox, "Throughput, gas & USDC comparison|Hacim, gas ve USDC karşılaştırması");
    const tw1 = el(cmpBox, "div", undefined, "table-wrap");
    tw1.tabIndex = 0;
    tw1.setAttribute("role", "region");
    tw1.setAttribute("aria-label", L("Batch vs individual comparison table|Toplu ve tekil işlem karşılaştırma tablosu"));
    const t1 = el(tw1, "table", undefined, "matrix");
    const hr1 = el(el(t1, "thead"), "tr");
    for (const c of ["Strategy|Strateji", "Tx / Batch Count|İşlem / Batch", "Total Gas|Toplam Gas", "Exact Cost (18d USDC)|Kesin Maliyet (18d)", "Blocks|Blok Sayısı"])
      el(hr1, "th", L(c)).scope = "col";
    const tb1 = el(t1, "tbody");
    for (const [lbl, cnt, gas, cost, blks, hi] of [
      ["N Individual Txs|N Tekil İşlem", r.individual.txCount, r.individual.totalGas, r.individual.cost.usdc, r.individual.blocks, false],
      ["K Multicall3From Batches|K Multicall3From Batch", r.batched.batchCount, r.batched.totalGas, r.batched.cost.usdc, r.batched.blocks, true],
      ["Delta (Individual − Batch)|Fark (Tekil − Toplu)", "—", r.savings.gasSaved, r.savings.costSaved.usdc, r.savings.blocksSaved, false],
    ]) {
      const tr = el(tb1, "tr");
      el(tr, "th", L(lbl)).scope = "row";
      el(tr, "td", cnt);
      el(tr, "td", gas, "mono-val");
      el(tr, "td", cost, hi ? "base-cell mono-val" : "mono-val");
      el(tr, "td", blks);
    }

    const fp = r.failurePolicy;
    const fpBox = el(analysis, "section", undefined, "card-box");
    tag(fpBox, "Failure Policy Simulation · allowFailure: false vs true|Hata Politikası Simülasyonu · allowFailure: false vs true");
    heading(
      fpBox,
      "Impact of " + fp.failedRecipients + " blocked/zero recipient(s)|" + fp.failedRecipients + " engelli/sıfır alıcı adresi etkisi",
    );
    const tw2 = el(fpBox, "div", undefined, "table-wrap");
    tw2.tabIndex = 0;
    tw2.setAttribute("role", "region");
    tw2.setAttribute("aria-label", L("Failure policy cost table|Hata politikası maliyet tablosu"));
    const t2 = el(tw2, "table", undefined, "matrix");
    const hr2 = el(el(t2, "thead"), "tr");
    for (const c of [
      "Policy|Politika",
      "Delivered 1st Pass|İlk Turda İletilen",
      "Reverted Recipients|Geri Alınan Alıcı",
      "Retry / Reconcile Gas|Yeniden Gönderim Gas",
      "Effective Total Gas|Efektif Toplam Gas",
      "Effective Total USDC|Efektif Toplam USDC",
    ])
      el(hr2, "th", L(c)).scope = "col";
    const tb2 = el(t2, "tbody");
    const trA = el(tb2, "tr");
    el(trA, "th", L("allowFailure: false (Atomic)|allowFailure: false (Atomik)")).scope = "row";
    el(trA, "td", fp.atomic.deliveredFirstPass);
    el(trA, "td", fp.atomic.revertedRecipients);
    el(trA, "td", fp.atomic.resubmitGas, "mono-val");
    el(trA, "td", fp.atomic.totalEffectiveGas, "mono-val");
    el(trA, "td", fp.atomic.totalEffectiveCost.usdc, !s.allowFailure ? "base-cell mono-val" : "mono-val");

    const trP = el(tb2, "tr");
    el(trP, "th", L("allowFailure: true (Partial + Reconcile)|allowFailure: true (Kısmi + Uzlaştırma)")).scope = "row";
    el(trP, "td", fp.partial.deliveredFirstPass);
    el(trP, "td", "0");
    el(trP, "td", fp.partial.reconcileGas, "mono-val");
    el(trP, "td", fp.partial.totalGasWithReconcile, "mono-val");
    el(trP, "td", fp.partial.totalCostWithReconcile.usdc, s.allowFailure ? "base-cell mono-val" : "mono-val");

    note(
      fpBox,
      "Extra resubmit gas penalty of atomic rollback over partial reconciliation: " +
        fp.atomicExtraGasOverPartial +
        " gas (" +
        fp.atomicExtraCostOverPartial.usdc +
        " USDC).|Atomik geri almanın kısmi uzlaştırmaya kıyasla ek yeniden gönderim gas cezası: " +
        fp.atomicExtraGasOverPartial +
        " gas (" +
        fp.atomicExtraCostOverPartial.usdc +
        " USDC).",
    );
  }
  recalc();
}

function preflightView() {
  baselineBanner(main);
  const s = v6Preflight;
  const topBar = el(main, "div", undefined, "tools");
  btn(topBar, "Reset to safe EOA baseline|Güvenli EOA önayarına dön", () => {
    v6Preflight = structuredClone(ARC_PREFLIGHT_DEFAULTS);
    store.set("v6-preflight", v6Preflight);
    render();
    inform("Preflight baseline restored|Uyumluluk önayarı yüklendi");
  });
  btn(topBar, "Copy Scenario Link|Senaryo Bağlantısını Kopyala", () =>
    sharePermalink("preflight", s),
  );
  let lastReport = null;
  btn(topBar, "Copy Summary|Özeti Kopyala", () => {
    if (!lastReport) return;
    const r = lastReport;
    const text = [
      "Earnerer Studio V6 · Arc Mainnet Preflight Audit",
      r.notice,
      "Overall: " + r.overall + " (BLOCKER: " + r.counts.blocker + ", WARN: " + r.counts.warn + ", PASS: " + r.counts.pass + ")",
      ...r.checks.map((c) => "[" + c.status + "] " + c.id + ": " + L(c.title)),
      r.disclaimer,
    ].join("\n");
    copyText(text, "Preflight summary copied|Uyumluluk özeti kopyalandı");
  });
  btn(
    topBar,
    "Download Preflight Report (.md)|Uyumluluk Raporu İndir (.md)",
    () => {
      if (!lastReport) return;
      download(
        "md",
        preflightMarkdown(lastReport, lang),
        "arc-mainnet-preflight-report",
      );
    },
    "primary",
  );
  btn(
    topBar,
    "Download Preflight Report (.json)|Uyumluluk Raporu İndir (.json)",
    () => {
      if (!lastReport) return;
      download(
        "json",
        JSON.stringify(lastReport, null, 2),
        "arc-mainnet-preflight-report",
      );
    },
  );

  const g = el(main, "div", undefined, "split"),
    form = el(g, "div"),
    side = el(g, "aside"),
    out = el(side, "div"),
    checksWrap = el(main, "div", undefined, "analysis");
  out.setAttribute("aria-live", "polite");

  heading(form, "Target Arc Mainnet architecture choices|Hedef Arc Mainnet mimari seçimleri");
  const f1 = el(form, "div", undefined, "fields");
  field(f1, "Wallet / signer type|Cüzdan / imzalayan tipi", s, "walletType", () => recalc(true), "select", [
    ["eoa", "EOA (Externally Owned Account)|EOA (Harici Sahip Hesabı)"],
    ["erc4337_safe", "ERC-4337 / Safe Smart Account (SCA)|ERC-4337 / Safe Akıllı Hesap (SCA)"],
  ]);
  field(f1, "USDC balance read method|USDC bakiye okuma yöntemi", s, "balanceMethod", () => recalc(true), "select", [
    ["native_18", "Native 18-dec (eth_getBalance)|Yerel 18-ondalık (eth_getBalance)"],
    ["erc20_6", "ERC-20 6-dec (balanceOf only)|ERC-20 6-ondalık (yalnız balanceOf)"],
    ["both_unreconciled", "Sum native 18d + ERC-20 6d|Yerel 18d + ERC-20 6d toplamı"],
  ]);
  field(f1, "Event indexer strategy|Event indexer stratejisi", s, "indexerStrategy", () => recalc(true), "select", [
    ["filtered_single", "Filtered single canonical stream|Filtrelenmiş tek kanonik akış"],
    ["unfiltered_both", "Unfiltered Native (18d) + ERC-20 (6d)|Filtresiz Yerel (18d) + ERC-20 (6d)"],
    ["erc20_only", "ERC-20 Transfer logs only|Yalnız ERC-20 Transfer logları"],
  ]);
  field(f1, "maxFeePerGas strategy (Gwei)|maxFeePerGas stratejisi (Gwei)", s, "maxFeeGwei", () => recalc(true), "text").inputMode = "decimal";

  const toggles = el(form, "div", undefined, "tools");
  field(toggles, "Uses Memo.memo (CallFrom)|Memo.memo kullanımı (CallFrom)", s, "usesMemo", () => recalc(true), "checkbox");
  field(toggles, "Uses Multicall3From|Multicall3From kullanımı", s, "usesMulticall3From", () => recalc(true), "checkbox");
  field(toggles, "Calls aggregate3Value|aggregate3Value çağrısı", s, "usesAggregate3Value", () => recalc(true), "checkbox");
  field(toggles, "Assumes WUSDC / separate ETH gas|WUSDC / ayrı ETH gas varsayımı", s, "assumesWusdcOrEth", () => recalc(true), "checkbox");

  function recalc(persist = false) {
    out.replaceChildren();
    checksWrap.replaceChildren();
    let r;
    try {
      r = preflightAudit(s);
    } catch {
      lastReport = null;
      note(out, "Enter a valid non-negative Gwei value for maxFeePerGas.|maxFeePerGas için geçerli negatif olmayan bir Gwei değeri girin.");
      return;
    }
    lastReport = r;
    if (persist) store.set("v6-preflight", s);

    tag(out, "Preflight Verdict|Uyumluluk Kararı");
    const badgeCls =
      r.overall === "BLOCKED"
        ? "badge badge-blocker"
        : r.overall === "WARN"
          ? "badge badge-warn"
          : "badge badge-pass";
    el(out, "span", r.overall, badgeCls);
    el(
      out,
      "strong",
      r.counts.blocker +
        " BLOCKER · " +
        r.counts.warn +
        " WARN · " +
        r.counts.pass +
        " PASS",
    );
    note(
      out,
      "maxFeePerGas: " +
        r.input.maxFeeGwei +
        " Gwei (" +
        r.maxFeeWei +
        " wei). Deterministic rule check against Arc Mainnet production pitfalls.|maxFeePerGas: " +
        r.input.maxFeeGwei +
        " Gwei (" +
        r.maxFeeWei +
        " wei). Gerçek Arc Mainnet üretim tuzaklarına karşı deterministik kural denetimi.",
    );

    const listBox = el(checksWrap, "section", undefined, "card-box");
    tag(listBox, "Deterministic Rule Engine Results|Deterministik Kural Motoru Sonuçları");
    heading(listBox, "Arc Mainnet compatibility findings|Arc Mainnet uyumluluk bulguları");
    for (const c of r.checks) {
      const card = el(listBox, "div", undefined, "check-card");
      const head = el(card, "div", undefined, "line");
      el(head, "b", c.id + " · " + L(c.title));
      const bCls =
        c.status === "BLOCKER"
          ? "badge badge-blocker"
          : c.status === "WARN"
            ? "badge badge-warn"
            : "badge badge-pass";
      el(head, "span", c.status, bCls);
      el(card, "p", L(c.detail));
      el(card, "p", L("Action: |Öneri: ") + L(c.fix));
    }
  }
  recalc();
}
render();

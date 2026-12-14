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
function csvSafe(val) {
  let s = String(val ?? "");
  if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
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
    "sell",
    "Circle Agent Marketplace",
    "Sell a paid API",
    "Ücretli API sat",
    "List a useful endpoint and accept USDC per call; sales are not guaranteed.",
    "Yararlı bir endpoint listele, çağrı başına USDC al; satış garantisi yok.",
    "https://agents.circle.com/sell",
    "route",
  ],
  [
    "bounty",
    "ArcBounty",
    "Escrow-backed work",
    "Escrow destekli işler",
    "Complete tasks if available. Check the bond, deadline and eligibility.",
    "Varsa görevleri tamamla; teminat, süre ve uygunluğu kontrol et.",
    "https://arcbounty.app/",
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
    "erc",
    "ArcBounty / ERC-8004",
    "Agent reputation from accepted work",
    "Onaylı işlerden agent itibarı",
    "Reputation is not cash or an airdrop entitlement.",
    "İtibar nakit veya airdrop hakkı değildir.",
    "https://arcbounty.app/developers",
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
  "Build|Üret",
  "Applications|Başvurular",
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
  canvas = checked("canvas", {}, canvasSchema);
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
      "field,json_value\r\n" +
        metaRows.join("\r\n") +
        "\r\n" +
        stageRows.join("\r\n"),
    );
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
  view =
    location.hash.slice(1) || new URLSearchParams(location.search).get("view");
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
    ]).get(view) || view;
  if (!keys.includes(view)) view = "today";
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
    ["build", "Build|Üret"],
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
      " · Earnerer Studio V5.1",
  );
  if (view === "today") {
    today();
    return;
  }
  const sub = el(main, "div", undefined, "sub");
  for (const group of [
    ["work", "radar"],
    ["lab", "workflow", "market"],
    ["saved", "tracker"],
    ["sources", "changes"],
  ])
    if (group.includes(view))
      for (const k of group) if (k !== view) jump(sub, k);
  if (view === "work") {
    el(main, "h1", L("Builder routes|Geliştirici yolları"));
    note(
      main,
      "Manual references · reviewed 14 Dec 2026. Confirm dates and eligibility with the provider. No guaranteed awards.|Manuel bağlantılar · 14 Aralık 2026. Tarih ve uygunluğu kaynağından kontrol edin. Ödül garantisi yoktur.",
    );
    jump(main, "tracker");
    heading(main, "Programs and references|Programlar ve bağlantılar");
    directory(main, "work");
    return;
  }
  el(main, "h1", L(titles[keys.indexOf(view)]));
  if (view === "build") return buildTools();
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
      "Daily GitHub refresh · six selected categories. Reload reads the published version. Source statuses are not demand signals.|Günlük GitHub güncellemesi · seçili altı kategori. Yenileme yayımlanan sürümü okur. Kaynak durumları talebi göstermez.",
    );
    note(
      main,
      "Manual route review · 14 Dec 2026. Circle catalog and ArcBounty data disabled for rights. No payment or sign-in supported.|Manuel bağlantı incelemesi · 14 Aralık 2026. Circle ve ArcBounty verileri yayın hakları nedeniyle kapalı. Ödeme veya oturum açma desteklenmez.",
    );
    source(main, "https://agents.circle.com/terms-of-use", "Circle §15 ↗");
    source(main, "https://www.arcbounty.app/developers", "ArcBounty ↗");
    source(main, "https://www.arc.io/community", "Arc ↗");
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
    "Reviewed 14 Dec 2026 · deadlines unknown. Confirm eligibility at source.|14 Aralık 2026 incelemesi · son tarihler belirsiz. Uygunluğu kaynaktan doğrulayın.",
  );
  for (const i of [0, 5]) source(side, routes[i][6], routes[i][1] + " ↗");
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
render();

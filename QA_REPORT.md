# Earnerer Studio V5.1 · QA & Verification Report (`QA_REPORT.md`)

Date: **2026-12-14** · Target repository: `dogukanerer/earnerer-studio` · Public URL: `https://dogukanerer.github.io/earnerer-studio/`
Environment: macOS (arm64), Python 3.14.7, Node v22.18.0, npm 10.9.3, Playwright 1.66.0, axe-core 4.14.1

---

## 1. Local Automated Verification Summary (Pre-Gate 1)

| Check | Command | Exit Code | Result | Details |
| :--- | :--- | :-: | :--- | :--- |
| Python unit, property, parity, split-pin, idempotency & rights suite | `python3 -m unittest discover -s scripts -v` | `0` | **PASS** | **61 tests OK** — V3/V4 regressions, V4 baseline numbers, 150 randomized JS↔Decimal parity cases, all 4 synthetic templates exact `reproduce.py` parity, 2D sensitivity matrix & billing-mode parity, BigInt 18↔6 USDC converter & 1k/10k/100k scale table, strict 4-file split-pin fail-closed test, 0-download idempotency test, HTTP 404 bootstrap vs 500 fail-closed, `arc-rpc` disabled check, scoped `GITHUB_TOKEN` test |
| Clean build, manifest, attribution & zero-leak verification | `python3 scripts/build.py && python3 scripts/verify.py` | `0` | **PASS** | Clean temp-dir build, exact SHA-256 SRI hashes, exact 8-file allowlist, standalone CC BY 4.0 attribution verified, **0** forbidden strings (`tvl_usd`, `all_stablecoins_usd`, `defillama`), **0** legacy brand/URL leaks |
| Chromium layout, axe-core, interactions, templates, BigInt & Evidence Pack | `scripts/browser.py` | `0` | **PASS** | 154 layout checks (11 routes × EN/TR × 7 widths: 320/375/390/768/1024/1440/1920), 44 axe-core scans (`0` violations), `0` console/page errors, `0` horizontal overflow, 200% zoom, 4 synthetic templates + inline confirmation, 2D matrix + billing comparison, BigInt converter + scale table, Markdown + JSON Builder Evidence Pack downloads, CSV formula neutralization, JSON + `reproduce.py` replay |
| LocalStorage namespace isolation & resilience | `scripts/storage.py` | `0` | **PASS** | `earnerer_studio_v5_*` isolation verified; one-way migration from `earnerer_arc_v5_*` and V3/V4 `ea*` verified; `earnerer_base_saved`, `earnerer_state`, and `unrelated` sentinels untouched by scoped clear; 20×20 (>250 KB) capacity, corrupt JSON protection, quota + private-mode memory fallback |
| Clean suspended / tools-only mode (`--clean`) | `feed.py --clean && build.py && verify.py && browser.py` | `0` | **PASS** | `suspended: true`, `0` Registrai records; all 154 layout checks, 44 axe scans, and interactive tests passed |
| Cross-browser: Chromium & WebKit (offline `file://` + local HTTP) | `scripts/cross.py chromium webkit` | `0` | **PASS** | Interactions + 77 TR layouts × 2 protocols × 2 engines, `0` external network requests, `0` console errors |
| Cross-browser: Firefox (local macOS) | `scripts/cross.py firefox` | `1` | **BLOCKED_EXTERNAL** | macOS Playwright Firefox 162 headless profile issue (`Could not find profile folder`); configured in GitHub Actions `ubuntu-24.04` PR CI (`scripts/cross.py firefox webkit`) |
| Lighthouse audit | — | — | **NOT_RUN** | Lighthouse CLI not installed locally |
| Remote GitHub Actions CI & live URL verification (`APP_LIVE_VERIFIED`) | — | — | **NOT_RUN / HOLD** | Held at Approval Gate 1 pending owner authorization to create `dogukanerer/earnerer-studio`, push, and enable GitHub Pages |
| Natural daily cron (`05:23 UTC`) | `.github/workflows/pages.yml` | — | **NOT_RUN / PENDING** | Remains pending until observed after live deployment |

---

## 2. Visual Verification Findings (Fixed & Re-Verified)

- Inspected EN/TR desktop (`1440×900`) and mobile (`390×844`) screenshots generated into scratch directory (never committed).
- Fixed axe-core `scrollable-region-focusable` finding by adding `tabindex="0"`, `role="region"`, and localized `aria-label` to `.table-wrap` containers (`desk.js`).
- Fixed low-to-high display ordering of `profitDelta` in Billing Mode Comparison (`+3.28 – +5.94 USDC`) and re-verified all tests.

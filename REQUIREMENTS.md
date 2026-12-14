# Earnerer Studio V5.1 · Requirements Traceability (`REQUIREMENTS.md`)

Repository: `dogukanerer/earnerer-studio` · Public URL: `https://dogukanerer.github.io/earnerer-studio/`

## 1. Core P0 & P1 Foundation (Preserved from V5)
- Fail-closed field-level rights policy ([`rights/sources.json`](rights/sources.json), [`RIGHTS.md`](RIGHTS.md)) with zero Circle Marketplace (§15), ArcBounty API, Tanod, DefiLlama (`tvl_usd`, `all_stablecoins_usd`), or stale `apps-7d` ingestion.
- Browser CSP `default-src 'none'; connect-src 'none'` with build-time exact SHA-256 script/style hashes, zero runtime external dependencies, zero wallet/transactions, zero console errors.
- Exact sequential expectation engine (`engine.js`) preserving V4 baseline numbers (`completed = 982.59354703125`, `cost = [48.83033309375, 80.0921399375]`, `profit = [67.2968921171875, 98.5586989609375]`), independent 55-digit `Decimal` replay (`reproduce.py`), and V4/V5/V5.1 JSON import compatibility (`earnarc/4.0`, `earnerer/5.0`, `earnerer-studio/5.1`).
- Editorial cream (`#f6f5ee`), ink (`#20251f`), petrol (`#195e50`), accent (`#dbe8c7`), serif typography, EN/TR parity, accessible skip-link/focus/aria-pressed, and calm Today/Discover views (full excluded-source registry in `#sources` Rights Center).

## 2. V5.1 Upgrades
1. **Split-Pin Daily Sync + Idempotency (`scripts/feed.py`, `.github/workflows/pages.yml`):** Exact 4-file SHA-256 governance lock (`LICENSE`, `README.md`, `scripts/lib.mjs`, `scripts/refresh.mjs`); single `api.github.com` HEAD check (scoped `GITHUB_TOKEN`); 0 data downloads when `HEAD` unchanged; fail-closed clean `suspended: true` on any governance hash mismatch.
2. **Phase 0 Arc RPC ToS Audit:** `docs.arc.io` public RPC endpoints lack explicit unambiguous permission for CI caching/redistribution → `arc-rpc` kept **fail-closed `disabled`** (0 CI calls, 0 browser calls).
3. **4 One-Click Synthetic Arc Agent Templates (`engine.js`, `desk.js`):** Explicitly labeled `SYNTHETIC EXAMPLE — REPLACE WITH YOUR OWN QUOTES` / `SENTETİK ÖRNEK — KENDİ TEKLİFLERİNİZLE DEĞİŞTİRİN` (Micro-Payment API Agent, Multi-Stage Verification Pipeline, Bonded Task Execution Run, High-Frequency Settlement Batch), all parity-verified against `reproduce.py`.
4. **2D Break-Even & Sensitivity Matrix + Billing Mode Comparison (`engine.js`, `desk.js`):** Deterministic `−10pp / −5pp / Base / +5pp` × `−10% / Base / +10%` profit table and instant `all attempts` vs `success-only` cost/profit delta card.
5. **Arc USDC 18 ↔ 6 Decimal BigInt Converter & Scale Table (`engine.js`, `desk.js`):** Exact string-serialized `BigInt` conversions, sub-micro remainder detection, `1,000 / 10,000 / 100,000` call scale table, and explicit single-balance non-summing warning.
6. **One-Click Builder Evidence Pack (`desk.js`):** Formula/XSS-safe local Markdown (`earnerer-studio-evidence-pack.md`) and JSON (`earnerer-studio-evidence-pack.json`) export combining checklist, workflow scenario, billing delta, Arc USDC units, and clear non-guarantee disclaimer.
7. **Complete Earnerer Studio Rebrand & Storage Isolation (`template.html`, `desk.js`, `scripts/verify.py`):** `earnerer_studio_v5_*` isolated namespace with one-way migration from `earnerer_arc_v5_*`, `earnerer.v5.*`, and V3/V4 `ea*` keys; zero `localStorage.clear()`; zero legacy brand/URL leaks enforced by `verify.py`.

## 3. Out of Scope / Deferred (P2)
- Opt-in Provider Registry (no empty tab added).
- Live or cached Arc RPC integration (disabled pending explicit provider permission & owner approval).

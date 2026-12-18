# Earnerer Studio V6 · Arc Mainnet Engineering Suite

[Open Earnerer Studio](https://dogukanerer.github.io/earnerer-studio/) · English / Türkçe

**Earnerer Studio V6 ("Arc Mainnet Engineering Suite")** is an independent, static, zero-cost, zero-API engineering studio for the Arc ecosystem (`eip155:5042`). It requires no wallet, no account, no API key, makes zero browser network requests (`connect-src 'none'`), and executes no onchain transactions or payments.

> **Disclaimer:** `SYNTHETIC / PROTOCOL BASELINE (Dec 2026 docs.arc.io) — VERIFY LIVE PARAMS BEFORE DEPLOY`. Engineering estimation tool only — not financial or legal advice. Independent work; no affiliation or endorsement.

## Quick start (offline or local HTTP)

```bash
python3 scripts/build.py
```

Open `_site/index.html` directly in a browser (offline) or serve `_site/` locally (`python3 -m http.server -d _site 8000`).

- All scenarios, engineering presets, Price Book entries, bookmarks, application records, and Builder Evidence Pack notes stay on your device under isolated `earnerer_studio_v5_*` keys (zero `localStorage.clear()`, zero collision with sibling apps).
- Never enter private keys, seed phrases, passwords, or API tokens.
- Export backups from **Workspace** before clearing browser storage. Legacy V4 JSON scenario imports (`earnarc/4.0`) and V5/V5.1 JSON imports (`earnerer/5.0`, `earnerer-studio/5.1`, `earnerer-studio/6.0`) are supported.

## Verification & independent 60-digit parity replay

```bash
# Unit, property, parity, split-pin, idempotency, and rights fail-closed tests
python3 -m unittest discover -s scripts -v

# Independent Python stdlib (int + Decimal(prec=60)) vs Node engine.js parity (477 vectors)
python3 scripts/reproduce.py --parity

# Clean build into _site/ and manifest SHA-256 / banned-term / CSP / provenance verification
python3 scripts/build.py
python3 scripts/verify.py

# Independently replay any exported V4/V5/V5.1/V6 scenario JSON
python3 reproduce.py earnerer-studio.json
```

For browser, accessibility (`axe-core`), storage resilience, and 3-browser E2E tests (Chromium, Firefox, WebKit):

```bash
npm ci --ignore-scripts --no-audit --no-fund
python3 scripts/browser.py
python3 scripts/storage.py
python3 scripts/cross.py
```

## Key V6 capabilities

- **Module A — Arc Gas Envelope & Worst-Case USDC Reserve (`#gas`):** Exact `BigInt` 18-decimal native USDC and 6-decimal ERC-20 gas modeling across Normal (`20 Gwei` floor, `~$0.001` ERC-20 baseline), Busy, and EWMA Ceiling (`20,000 Gwei`), 2D budget matrix, Minimum Guaranteed USDC Reserve to prevent `insufficient funds for gas * price + value`, and `< 20 Gwei` / `> 30M gas/block` boundary alerts.
- **Module B — Batch Payout (`Multicall3From`) & Memo / Failure Policy Simulator (`#batch`):** Compares `N` individual transactions vs `K` auto-chunked batches within configurable block gas safety margins (`≤ 30M gas/block`), models `Memo.memo` gas overhead, and concretely compares `allowFailure: false` (atomic revert + resubmit penalty) vs `allowFailure: true` (partial success + failed-address reconciliation).
- **Module C — Arc Mainnet Porting & Compatibility Preflight Audit (`#preflight`):** Deterministic `PASS / WARN / BLOCKER` rule engine detecting `CallFrom` precompile reverts on ERC-4337/Safe SCA (`Memo.memo`, `Multicall3From`), missing `aggregate3Value`, WUSDC/ETH wrapper assumptions, ERC-20 `balanceOf` 12-decimal truncation dust, unfiltered 18d+6d indexer double-counting, and `maxFeePerGas < 20 Gwei` floor violations, with one-click `.md` and `.json` report download.
- **V4/V5.1 Parity & Hardening:** Independent `scripts/reproduce.py` (`int` + `Decimal(prec=60)`), shareable **`Copy Scenario Link`** & **`Copy Summary`** permalinks with strict XSS/bounds validation and safe fallback, CSV formula protection preserving negative numbers unquoted (`-12.50`, `-100`), Workflow Studio + 2D break-even matrix + billing comparison + 18↔6 `BigInt` converter + Builder Evidence Pack, and Registrai 4-file SHA-256 split-pin rights lock.

## Data rights & documentation

Data usage is strictly fail-closed via [`rights/sources.json`](rights/sources.json):

- [RIGHTS.md](RIGHTS.md) — Field-level rights matrix, Registrai CC BY 4.0 attribution & modification notice, split-pin lock, Arc RPC fail-closed audit, and takedown/correction process.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — Separate third-party data and dev-dependency notices.
- [SECURITY.md](SECURITY.md) — CSP (`default-src 'none'; connect-src 'none'`), threat model, and supply-chain controls.
- [PRIVACY.md](PRIVACY.md) — Local-only storage model and shared-origin key isolation.
- [DEPLOYMENT.md](DEPLOYMENT.md) — Snapshot rollback prevention, clean tools-only release path, schedule, and rollback guide.

## Code license & data rights separation

Original Earnerer Studio source code and documentation are licensed under the [MIT License](LICENSE). Third-party data from Registrai (`data/evidence.json`, `data/status.json`, and published observations) is licensed separately under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) as documented in [RIGHTS.md](RIGHTS.md), [rights/sources.json](rights/sources.json), and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

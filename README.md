# Earnerer Studio · Agent economics and builder intelligence for the Arc ecosystem

[Open Earnerer Studio](https://dogukanerer.github.io/earnerer-studio/) · English / Türkçe

**Earnerer Studio** (V5.1) is an independent, static, zero-cost research and economics studio for the Arc ecosystem (`eip155:5042`). It requires no wallet, no account, no paid API, makes zero browser network requests (`connect-src 'none'`), and executes no onchain transactions or payments.

> **Disclaimer:** Independent research and budget-modeling tool. No affiliation with or endorsement by Circle, Arc, Registrai, or ArcBounty. No financial, legal, or investment advice, and no guarantee of grants, revenue, or rewards.

## Quick start (offline or local HTTP)

```bash
python3 scripts/build.py
```

Open `_site/index.html` directly in a browser (offline) or serve `_site/` locally (`python3 -m http.server -d _site 8000`).

- All scenarios, Price Book entries, bookmarks, application records, and Builder Evidence Pack notes stay on your device under isolated `earnerer_studio_v5_*` keys (one-way migration reads prior V4/V5 keys without touching unrelated projects hosted under `dogukanerer.github.io`).
- Never enter private keys, seed phrases, passwords, or API tokens.
- Export backups from **Workspace** before clearing browser storage. Legacy V4 JSON scenario imports (`earnarc/4.0`) and V5 JSON imports (`earnerer/5.0`, `earnerer-studio/5.1`) are supported.

## Verification & independent replay

```bash
# Unit, property, parity, split-pin, idempotency, and rights fail-closed tests
python3 -m unittest discover -s scripts -v

# Clean build into _site/ and manifest/leak/provenance verification
python3 scripts/build.py
python3 scripts/verify.py

# Independently replay any exported V4/V5/V5.1 scenario JSON (55-digit Decimal)
python3 reproduce.py earnerer-studio.json
```

For browser, accessibility (axe-core), storage resilience, and cross-browser tests (Chromium, Firefox, WebKit):

```bash
npm ci --ignore-scripts --no-audit --no-fund
python3 scripts/browser.py
python3 scripts/storage.py
python3 scripts/cross.py
```

## Key V5.1 capabilities

- **Split-Pin Daily Sync & Idempotency:** Daily `05:23 UTC` sync checks Registrai `HEAD` with one read-only `api.github.com` call (`GITHUB_TOKEN` scoped strictly to `api.github.com`). If `HEAD` matches the last verified live release, **0** upstream data files are downloaded. If `HEAD` advances, all 4 governance/methodology files (`LICENSE`, `README.md`, `scripts/lib.mjs`, `scripts/refresh.mjs`) must match exact reviewed SHA-256 hashes before reading the 3 approved data files; any hash mismatch fails closed into a clean `suspended: true` tools-only package.
- **Workflow Studio:** Exact sequential expectation model preserving V4 reference values (`completed = 982.59354703125`, `cost = [48.83033309375, 80.0921399375]`, `profit = [67.2968921171875, 98.5586989609375]`), 4 one-click synthetic Arc agent templates (explicitly labeled synthetic), 2D break-even & sensitivity matrix (`−10pp / −5pp / Base / +5pp` × `−10% / Base / +10%`), and instant **all-attempts vs success-only** billing mode comparison.
- **Build & Payment Cost Lab:** Exact `BigInt` Arc USDC 18-decimal (native gas) ↔ 6-decimal (ERC-20) converter serialized as strings (explicitly warning that both interfaces share one single balance and must never be summed), `1,000 / 10,000 / 100,000` call scale table, Task Economics calculator, and one-click **Builder Evidence Pack** export (Markdown + JSON).

## Data rights & documentation

Data usage is strictly fail-closed via [`rights/sources.json`](rights/sources.json):

- [RIGHTS.md](RIGHTS.md) — Field-level rights matrix, Registrai CC BY 4.0 attribution, split-pin lock, Arc RPC Phase 0 ToS fail-closed audit, excluded sources, and takedown/correction process.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — Separate third-party data and dev-dependency notices.
- [REQUIREMENTS.md](REQUIREMENTS.md) — P0, P1, V5.1, and deferred P2 traceability.
- [SECURITY.md](SECURITY.md) — CSP, threat model, GitHub Pages header limitations, and supply-chain controls.
- [PRIVACY.md](PRIVACY.md) — Local-only storage model, `earnerer_studio_v5_*` shared-origin isolation, and hosting logs.
- [DEPLOYMENT.md](DEPLOYMENT.md) — Snapshot rollback prevention, clean tools-only release path, schedule, and rollback guide.
- [QA_REPORT.md](QA_REPORT.md) & [PROGRESS.md](PROGRESS.md) — Verification evidence and checkpoints.

## Code license & data rights separation

Original Earnerer Studio source code and documentation are licensed under the [MIT License](LICENSE). Third-party data from Registrai (`data/evidence.json`, `data/status.json`, and published observations) is licensed separately under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) as documented in [RIGHTS.md](RIGHTS.md), [rights/sources.json](rights/sources.json), and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

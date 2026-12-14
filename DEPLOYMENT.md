# Earnerer Studio V5.1 · Deployment & Operations (`DEPLOYMENT.md`)

Last reviewed: **2026-12-14**
Target repository: `dogukanerer/earnerer-studio`
Target GitHub Pages URL: `https://dogukanerer.github.io/earnerer-studio/`

---

## 1. Release, Split-Pin Sync & Snapshot-Rollback Prevention

Workflow file: [`.github/workflows/pages.yml`](.github/workflows/pages.yml)

1. **Pull requests (`pull_request` → `main`):**
   - Runs Python unit, property, parity, split-pin, and rights fail-closed tests (`python3 -m unittest discover -s scripts`).
   - Installs hash-locked Playwright + locked `axe-core` (`npm ci --ignore-scripts`).
   - Runs **Firefox and WebKit** offline + HTTP cross-browser checks (`scripts/cross.py firefox webkit`).
   - Builds `_site`, verifies manifest/attribution/zero-leak policy (`scripts/verify.py`), runs Chromium layout/axe/interaction checks (`scripts/browser.py`), runs storage resilience checks (`scripts/storage.py`), and re-verifies `_site/manifest.json` SHA-256 unchanged.
   - Never deploys to GitHub Pages.
2. **Every `main` release (`push`, `workflow_dispatch`, `schedule`):**
   - Runs `scripts/feed.py --published` (or `--clean` when `workflow_dispatch` `tools_only: true` is selected) with `GITHUB_TOKEN: ${{ github.token }}` scoped strictly to `api.github.com`.
   - **Idempotency:** Checks Registrai `HEAD` SHA with 1 API call. If `HEAD` matches the last verified live release, **0** upstream data files are downloaded and verified live state is preserved. If `HEAD` advances, all 4 governance/methodology files (`LICENSE`, `README.md`, `scripts/lib.mjs`, `scripts/refresh.mjs`) must match exact pinned SHA-256 hashes before reading the 3 approved data files; any hash change fails closed into a clean `suspended: true` build with no stale fallback.
   - **Initial bootstrap:** On the very first deploy before Pages serves `manifest.json` (HTTP 404 only), `previous(allow_bootstrap=True)` validates local `data/evidence.json` cleanly; any non-404 HTTP error, timeout, or tamper fails closed.
   - Builds `_site/` in a clean temp directory, verifies it, hashes `_site/manifest.json`, runs Chromium + storage gates against that exact `_site/`, confirms hash stability, and deploys the exact verified artifact via `actions/deploy-pages`.

## 2. Clean Tools-Only Emergency Release

- Automatic: Any `Rights` error writes a clean `suspended: true` artifact (`items: {}`, `changes: []`) with zero third-party data.
- Manual: Trigger `workflow_dispatch` on `main` with `tools_only = true`.

## 3. Schedule, Free-Tier Compliance & Rollback

- **Schedule:** Daily at `05:23 UTC` (`08:23 TRT`, cron `'23 5 * * *'`). Natural schedule remains `PENDING` until first observed trigger after live deployment.
- **Cost:** `$0` recurring cost; compliant with GitHub Pages static research site terms.
- **Rollback:** Revert the offending commit via a reviewed PR on `main` (never force-push or rewrite Git history).

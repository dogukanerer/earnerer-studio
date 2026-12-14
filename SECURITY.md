# Earnerer Studio V5.1 · Security Policy & Threat Model (`SECURITY.md`)

Last reviewed: **2026-12-14**

## 1. Security Architecture & Controls

- **Static, zero-backend, zero-wallet design:** Earnerer Studio runs entirely in the browser with no user accounts, no backend API, no analytics, no wallet integration, and no transaction signing.
- **Strict Content Security Policy (meta-CSP):** Built into `_site/index.html` with build-time exact SHA-256 hashes for the single inline `<style>` and `<script>` blocks:
  `default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'sha256-...'; style-src 'sha256-...'; img-src 'self' data:; connect-src 'none'`
- **Referrer & link safety:** `<meta name="referrer" content="no-referrer">`; all outbound links pass HTTPS URL validation (`safe()`), forbid embedded credentials, and set `rel="noopener noreferrer"`.
- **Safe DOM rendering:** All UI rendering uses `document.createElement` and `textContent` — zero `innerHTML`, zero `eval`, zero `Function`, zero remote scripts or external fonts.
- **Safe exports & imports:**
  - Scenario/workspace JSON imports enforce byte caps (`65,536` bytes for scenarios, `4,000,000` bytes for workspace backups), strict key allowlists, finite bounds, control-character rejection, and no `eval`.
  - CSV exports pass every cell through `csvSafe()` to neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR).
  - Builder Evidence Pack Markdown exports escape table pipes and neutralize leading formula characters (`mdSafe()`).
  - ICS calendar exports validate ISO dates, reject control characters in titles, and escape RFC 5545 special characters (`\`, `,`, `;`, newlines).
- **Same-origin `localStorage` isolation:** All V5.1 keys are isolated under `earnerer_studio_v5_*` with one-way read migration from prior V4/V5 keys (`earnerer_arc_v5_*`, `earnerer.v5.*`, `ea*`). `localStorage.clear()` is never called, and unrelated keys on `dogukanerer.github.io` are never touched.
- **Data-pipeline defense in depth:**
  - `scripts/feed.py` enforces exact HTTPS host/path allowlists, scopes `GITHUB_TOKEN` strictly to `api.github.com` (never sent to `raw.githubusercontent.com` or GitHub Pages), disables redirects (`Direct`), caps downloads at 4 MB, enforces split-pin SHA-256 locks on all 4 governance files, and uses atomic writes.
  - `scripts/build.py` builds in a clean temporary directory, escapes `<` as `\u003c`, and swaps `_site/` atomically.
  - `scripts/verify.py` verifies exact file allowlist, SHA-256 manifest, git release SHA, policy hash, CC BY 4.0 attribution, zero forbidden strings (`tvl_usd`, `all_stablecoins_usd`, `defillama`), and zero legacy brand leaks.

## 2. Known Hosting Limitations (GitHub Pages)

GitHub Pages does not support custom HTTP response headers:
- Meta-CSP cannot enforce `frame-ancestors`.
- `Strict-Transport-Security` (preload), `X-Content-Type-Options`, and `Permissions-Policy` HTTP headers are governed by GitHub Pages defaults.
- `manifest.json` SHA-256 detects corruption or partial deploys; authenticity relies on GitHub Actions OIDC deployment and commit verification.

## 3. Supply-Chain & CI Controls

- GitHub Actions are pinned to full 40-character commit SHAs with `persist-credentials: false`.
- Least-privilege permissions: `verify` has `contents: read` only; `publish` adds `pages: write` and `id-token: write` only after `verify` passes and `main` HEAD matches `GITHUB_SHA`.
- Test dependencies are locked with hashes (`requirements.lock` + `--require-hashes`) and exact lockfile (`package-lock.json` + `npm ci --ignore-scripts`).

## 4. Reporting a Security Issue

Please report security concerns via GitHub private vulnerability reporting (when enabled) or by opening a minimal issue without sensitive payloads at:
https://github.com/dogukanerer/earnerer-studio/issues

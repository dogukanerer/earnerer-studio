# Earnerer Studio V5.1 · Privacy Notice (`PRIVACY.md`)

Last reviewed: **2026-12-14**

## 1. Data Stored on Your Device

Earnerer Studio stores your personal planning data **locally in your browser's `localStorage`** (with an in-memory fallback if storage is disabled or full):
- Language preference (`earnerer_studio_v5_ea-lang`)
- Bookmarked routes and ecosystem entries (`earnerer_studio_v5_ea-saved`)
- Cost Lab & Workflow Studio active plans and up to 20 saved copies (`earnerer_studio_v5_ea4-lab`, `earnerer_studio_v5_ea4-workflow`, `earnerer_studio_v5_ea4-saved`)
- Manual Price Book quotes (`earnerer_studio_v5_quotes`)
- Local application tracker records (`earnerer_studio_v5_applications`)
- Builder Evidence Pack checklist notes (`earnerer_studio_v5_canvas`)
- One-way read migration from prior keys (`earnerer_arc_v5_*`, `earnerer.v5.*`, `ea-*`, `ea4-*`)

## 2. Important Privacy & Shared-Origin Warnings

- **Not a secure vault:** Browser `localStorage` is plaintext and accessible to scripts on the same origin (`https://dogukanerer.github.io`). **Never enter passwords, API keys, tokens, wallet seed phrases, or confidential client secrets.**
- **Shared GitHub Pages origin:** Project sites under `dogukanerer.github.io` share one browser origin. Earnerer Studio isolates its keys under `earnerer_studio_v5_*` and never calls `localStorage.clear()`, leaving other projects on the same host untouched; however, browsers do not enforce cryptographic path isolation within a single origin.
- **Exports:** Downloaded JSON, CSV, ICS, and Markdown Evidence Pack files contain the notes and prices you entered. Keep them private and review before sharing.
- **No URL leakage:** Earnerer Studio never puts personal notes, quotes, or scenarios into URLs automatically.

## 3. Network Requests & Hosting Logs

- **Zero analytics, zero telemetry, zero form submissions:** Earnerer Studio sends no user inputs to any server. Its Content Security Policy enforces `connect-src 'none'`.
- **Static hosting logs:** When accessed via GitHub Pages (`https://dogukanerer.github.io/earnerer-studio/`), GitHub may log standard HTTP request metadata per the [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).
- **Offline mode:** Opening `_site/index.html` from a local folder makes zero network requests unless you explicitly click an external reference link.

## 4. Control & Deletion

From **Workspace** (`#saved`), you can download structured JSON backups, export raw browser records, remove individual items, or erase all Earnerer Studio and legacy V3/V4 records (`Clear local records`) without affecting unrelated projects on `dogukanerer.github.io`.

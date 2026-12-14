# Third-Party Notices & License Separation

Earnerer Studio separates its own source code license from third-party data rights and development-only test dependencies.

## 1. Own Source Code License (MIT — Separate from Data Rights)

Original Earnerer Studio source code and documentation are licensed under the [MIT License](LICENSE). The MIT license applies solely to original Earnerer Studio code and documentation, and does **not** override or add legal/technological restrictions to third-party CC BY 4.0 data.

## 2. Third-Party Data Rights

### Registrai — Arc Ecosystem Data
- **Creator:** Registrai (`https://builder.registrai.cc/`)
- **Repository & Reviewed Governance Pin:** `https://github.com/registrai-multichain/arc-ecosystem/tree/1ef06ad3f7cfc74a80b9b6ead8724bee903e962b`
- **License:** Creative Commons Attribution 4.0 International ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))
- **Scope Used:** Strictly field-allowlisted subsets of `data/ecosystem.json`, `data/arc-numbers.json`, and `data/arc-daily.csv` (see [`rights/sources.json`](rights/sources.json) and [`RIGHTS.md`](RIGHTS.md)).
- **Modifications:** Filtered categories/fields, EN/TR UI labels, deterministic status-change tracking, and native-unit supply differences. Independent; no endorsement or warranty.
- **Excluded Third-Party Metrics:** DefiLlama-sourced columns (`tvl_usd`, `all_stablecoins_usd`) and stale `apps-7d` data are excluded and never stored in published artifacts.

### Reference Specifications (No Code Copied)
- **Arc Network Documentation:** `https://docs.arc.io/arc/references/connect-to-arc` (mainnet `5042`, testnet `5042002`; native USDC 18 decimals vs ERC-20 USDC 6 decimals). Referenced for factual parameters only; public RPC calls remain disabled.
- **x402 v2 Protocol Reference:** `https://github.com/x402-foundation/x402/tree/7150f11b15fb606f4a39062418de25d17f897d21/specs` (Apache-2.0). Referenced for manual rail terminology only; no source code copied.

## 3. Development & CI Test Dependencies (Not Shipped to User Browsers)

The production `_site/` bundle has **zero** runtime third-party JavaScript, CSS, or font dependencies.

| Package | Version | License | Purpose | Lockfile |
| :--- | :--- | :--- | :--- | :--- |
| `axe-core` | `4.14.1` | MPL-2.0 | Accessibility auditing in Playwright | `package-lock.json` |
| `playwright` (Python) | `1.66.0` | Apache-2.0 | Automated browser verification | `requirements.lock` |
| `greenlet` (Python) | `3.5.6` | MIT | Transitive dependency of Playwright | `requirements.lock` |

GitHub Actions workflows are pinned by full commit SHA in [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

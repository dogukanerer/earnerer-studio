# Earnerer Studio V6 · Data Rights & Provenance (`RIGHTS.md`)

Policy reviewed: **2026-12-18** · Next mandatory review deadline: **2027-03-14**
Machine-readable source of truth: [`rights/sources.json`](rights/sources.json)
Default rule: **FAIL CLOSED (`unknown: "disabled"`)**

A public HTTP 200 API response or open-source code license is **not** a redistribution license for data records. Earnerer Studio V6 separates access, local analysis, aggregation/derivation, public display, download, commercial reuse, and compliance filtering for every source.

---

## 1. Source-by-Source Rights Matrix

| Source ID | Owner | Decision | License / Terms | Approved Inputs & Fields | Explicitly Excluded / Denied | Cost & Rate Budget |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `registrai` | Registrai | **allowed** | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (data/README); MIT (scripts) | Reviewed split-pin governance lock (`1ef06ad3f7cfc74a80b9b6ead8724bee903e962b` hashes) + daily `HEAD` sync (`raw.githubusercontent.com`, `api.github.com`):<br>• `data/ecosystem.json`: `slug, name, category, status, url, last_reviewed` (6 categories: `ai-agents`, `developer-tools`, `payments`, `infrastructure`, `wallets`, `bridges`; excluding restricted third-party aggregator, prediction, DEX, and offshore exchange entries)<br>• `data/arc-numbers.json`: `network.chain_id, network.block_height, network.block_time_s, network.as_of, stablecoins.usdc_supply, stablecoins.eurc_supply, stablecoins.as_of`<br>• `data/arc-daily.csv`: `snapshot_date, usdc_supply, eurc_supply` | Third-party aggregate TVL columns, `data/apps-7d.json`, copied descriptions, logos, social account personal data, unverified addresses, excluded exchange/DEX/prediction/aggregator directory entries, unlisted fields | `$0`; daily `05:23 UTC` (1 HEAD check; 0 data reads if unchanged; else up to 7 reads + 2 retries/read) |
| `registrai-apps-7d` | Registrai | **disabled** | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) / [Methodology](https://builder.registrai.cc/methodology/) | None (observation window ended `2026-11-25T13:00:00Z` — stale; received transfers are not sales, revenue, or unique humans) | All fields | `$0`; 0 requests |
| `third-party-unlicensed` | Third-party catalogs & restricted platforms | **disabled-rights** | Fail-closed policy | None — zero ingestion, zero links, zero CTAs | All unverified third-party catalogs, paid discovery APIs, prediction/betting venues, offshore exchanges, DEX/lending feeds, and restricted financial product promotions | `$0`; 0 requests |
| `arc-rpc` | Arc / public RPC | **disabled** | [Arc Connect Docs](https://docs.arc.io/arc/references/connect-to-arc) | **ToS Audit (2026-12-18):** `docs.arc.io` documents `rpc.mainnet.arc.io` (`5042`) and `rpc.testnet.arc.io` (`5042002`) under shared global rate limits and Arc Terms of Service without explicit unambiguous permission to cache and publicly redistribute CI RPC responses. Kept **fail-closed `disabled`**. | All live and cached RPC calls (0 CI calls, 0 browser calls) | `$0`; 0 requests |

---

## 2. Registrai CC BY 4.0 Attribution, Modification Notice & Split-Pin Governance Lock

Every view and machine-readable data artifact (`_site/index.html`, `_site/evidence.json`, `_site/data/status.json`) carrying Registrai data includes full CC BY 4.0 attribution (`creator`, `title`, `url`, `license`, `source`, `retrieved`, `observedAsOf`, `modifications`).

### CC BY 4.0 Modification Statement
Upstream Registrai data is modified in memory before publication as follows:
1. Only allowlisted fields (`slug`, `name`, `category`, `status`, `url`, `last_reviewed`; `network.*`, `stablecoins.usdc_supply`, `stablecoins.eurc_supply`; `snapshot_date`, `usdc_supply`, `eurc_supply`) are retained.
2. Third-party aggregate TVL columns and non-compliant directory entries (aggregators, prediction venues, DEX bridges, and offshore exchange wallets) are filtered out in memory and never stored in published artifacts.
3. Labels are translated into Turkish/English, status transitions are computed locally, and native-unit differences are annotated. Independent work; no endorsement or warranty.

### Pinned Governance/Methodology SHA-256 Hashes (`1ef06ad3f7cfc74a80b9b6ead8724bee903e962b`)
- `LICENSE` (exact full-file SHA-256): `9ba9550ad48438d0836ddab3da480b3b69ffa0aac7b7878b5a0039e7ab429411`
- `scripts/lib.mjs` (exact full-file SHA-256): `b3862cbeba39259126f45c474e47be7c2e64649905ef4f2ff09769dd5cce1baa`
- `scripts/refresh.mjs` (exact full-file SHA-256): `afc64ecff6ef562f6d3cf40ed1630e3fe3a8ed8e25139d8e6dd88f096d8f9670`
- `README.md` (pinned raw SHA-256 `71ed0a9f...9b75`; normalized full-body SHA-256 `e3ff17c4cf42f12a63df92a36a635e11deac61728ba6eda6d6cf0aea5ed2aab9`): only the 4 auto-generated daily count/date/supply summary lines may vary; any word, license, or policy text change fails closed immediately.

### Fail-Closed Split-Pin & Idempotency Rules
1. `scripts/feed.py` verifies `POLICY_HASH`, `unknown == "disabled"`, `decision == "allowed"`, and `reviewBy >= today` before any network request.
2. A single read-only `api.github.com` call checks the Registrai `HEAD` SHA (`GITHUB_TOKEN` scoped strictly to `api.github.com`).
3. If `HEAD` SHA matches the last verified live release (`prev['sha'] == sha`) and `prev` conforms to V6 exclusion rules, **0** upstream data files are downloaded and verified live data is preserved.
4. If `HEAD` SHA advances, all 4 governance/methodology files (`LICENSE`, `README.md`, `scripts/lib.mjs`, `scripts/refresh.mjs`) must match their exact SHA-256 hashes. If **any** of the 4 hashes changes, `feed.py` raises `Rights` and writes a clean `suspended: true` tools-only package (`items: {}`, `changes: []`) with **zero** silent fallback to old data.
5. All V6 Arc Mainnet engineering calculators (Gas Envelope, Batch Payout, Preflight Audit, Workflow Studio, BigInt 18↔6 converter) are 100% local deterministic tools with **0 external API or RPC calls**.

---

## 3. Corrections & Takedown Contact

To request a data correction, attribution update, or source removal, open an issue at:
https://github.com/dogukanerer/earnerer-studio/issues

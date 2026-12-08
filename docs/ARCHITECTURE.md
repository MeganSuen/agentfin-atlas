# AgentFin Atlas architecture

[Back to README](../README.md) · [简体中文](ARCHITECTURE.zh-CN.md)

## 1. Design objectives

The atlas organizes traceable business material; the assistant converts authorized context and task input into a client-visit plan. Local application code retains authority over financial decisions and the final report. Model stages perform bounded interpretation and composition. Application code, industry data and financial knowledge are managed independently.

![System architecture](diagrams/system-architecture.svg)

## 2. Module boundaries

| Layer | Responsibility | Representative source files |
| --- | --- | --- |
| Atlas and interaction | Stable IDs, relationships, spatial layout, drill-down, tours and search | `src/schema.ts`, `src/store.ts`, `src/engine.ts`, `src/layout.ts`, `src/tours.ts`, `src/directory.tsx`, `src/discovery-model.ts` |
| Local application boundary | Same-origin proxy, request contract, identity resolution, permissions and input fingerprint | `vite.config.ts`, `scripts/assistant-proxy.ts`, `src/assistant-local.ts`, `src/assistant-contract.ts`, `src/assistant-directory.ts`, `server/index.ts`, `server/atlas-tools.ts` |
| Agent orchestration | Model stages A/B, structured validation, authorized projections and grouping of operating facts | `server/assistant-workflow.ts`, `server/model-provider.ts`, `server/assistant-outbound.ts`, `server/assistant-analysis.ts` |
| Financial decision | External knowledge retrieval and matching, financing intent, support conditions and choice selection | `server/simbank.ts`, `server/simbank_bridge.py`, `server/assistant-decision.ts` |
| Report and delivery | Common report assembly, browser rendering, native OOXML, snapshots and sharing | `server/operating-report.ts`, `src/report-delivery.ts`, `src/report-pages.tsx`, `src/report-word.ts`, `server/report-store.ts`, `server/report-share.ts` |
| Engineering and release | Configuration, builds, path and digest checks, release inventory | `server/local-config.ts`, `scripts/build-atlas.mjs`, `scripts/check-public.mjs`, `scripts/release-check.mjs`, `docs/release-files.json` |

## 3. Request-to-report execution

![Two-stage agent workflow](diagrams/agent-workflow.svg)

1. **Request and identity validation.** Four task types use `agentfin.assistant-request.v3`. Local code checks the version, selected object, candidate ID, draft revision and input fingerprint. An unresolved identity requires selection rather than silent attribution.
2. **Evidence retrieval and stage A.** Local lookup distinguishes source-supported facts, self-reported claims, news relationships, task clues and synthetic assumptions. Only authorized context enters the A projection. The model structures business situations and evidence; it does not select financial products.
3. **Local evidence validation.** Verify the correspondence of organization, project, contract, transaction, intended use, timing and reference. Missing evidence remains unknown or pending, rather than being filled by generated prose.
4. **Local knowledge and professional decision.** Node invokes the Python bridge to run reference retrieval and matching against an authorized external package. A workflow uses a consistent knowledge version and manifest digest. Deterministic decisions consider verifiable funding gaps, intent, business stage and supporting conditions, including alternatives and non-credit paths.
5. **Stage B.** The outbound projection is derived from authorized inputs and validated A outputs, using approved operating anchors and task context. Knowledge text, specific product terms, matching results, local financial decisions and audit records are not included. B organizes conversation openings, visit questions and actions. Local code validates these before assembling the report.
6. **Report and delivery.** Local code composes `agentfin.client-operating-report.v3` and verifies formal snapshots by version and digest. Browser report pages and editable Word generated in the browser share the report object. LAN read-only access requires an authorized snapshot.

The default provider uses the Qwen-compatible DashScope API. The workflow has a 150-second overall budget, a 32-second model-request timeout and at most two requests per stage (initial request and eligible retry). These are implementation limits, not latency guarantees. API keys are injected into the server process only.

## 4. Data and knowledge contracts

`data/public/atlas.json` and `data/public/product-relations.json` are the default synthetic data inputs. Organization, product, business, operating profile, community, category, region and source relationships must resolve by stable ID. Regional statistics deduplicate organizations within each province. Synthetic records are marked; `example.invalid` is not a real evidence source.

An authorized dataset can replace the default data in a separate local copy, marked `local_authorized`, with explicit outbound permission for objects and sources. `npm run build:data` produces `dist-local-data`, outside the default release inventory. See [data and assets](DATA_AND_ASSETS.md).

`ATLAS_SIMBANK_ROOT` points to the external knowledge package; `ATLAS_SIMBANK_PYTHON` optionally selects its interpreter (otherwise python3 on PATH). The read-only bridge checks CURRENT, directory identity, version, manifest, permissions, paths, SHA digests, schema and matching references. Invalid paths, symlinks, extra files and incompatible inputs are rejected. A workflow does not mix versions. Verified compatibility: SimBank 1.1.1 / Schema 3.1.0. The formal package is not distributed with Atlas; this is not an adapter for arbitrary knowledge bases.

## 5. Execution and delivery modes

| Mode | Requirements | Output and limits |
| --- | --- | --- |
| Offline | `npm ci`, `npm run build`; open `dist/index.html` | Atlas, search, unchanged offline cases and Word; no model request. Example QR codes encode fixed text. |
| Local development | `npm run dev`; separate `npm run assistant:dev` for the live assistant | Exact Origin and loopback configuration; Python, authorized knowledge and API key required for live professional generation. |
| Local build | Keep assistant service running; in a second terminal run `npm run build:local` then `npm start` | Local service, report snapshots and revocable controlled LAN sharing. Not a public hosting guide. |

The fixed-case and live-generation paths are distinct. An edited case or new input never silently returns a fixed report. Manually restoring the input does not restore offline eligibility; reload the original case. LAN access is bounded by network scope, token and expiry, distinct from an offline example QR code.

## 6. Safety, verification and limitations

Outbound disclosure is enforced through local projections, not only through prompt instructions. User-provided content still requires valid disclosure rights. Audit material and actual reports remain in a controlled local run area. Release checks validate source and built artifacts against paths, digests and asset permissions; private knowledge, map, credentials and original reports are excluded from the default release.

The candidate passed 59 independent tests and 4 public integration-contract tests. The full authorized local suite of 13 professional tests includes the 4 public tests. Model stages used substitutes while formal Python knowledge matching was exercised. Offline browser operation, Word rendering, QR decoding and negative permission cases were also verified. See [development](DEVELOPMENT.md) and [asset terms](ASSET-LICENSES.md). Unvalidated platforms and public hosting security are not guaranteed.

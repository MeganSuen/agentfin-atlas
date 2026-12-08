# <img src="docs/brand/agentfin-atlas-icon.png" alt="" width="40" height="40" /> AgentFin Atlas

**Evidence-aware agent workflows for technology finance and client development.**

Understand industries and company operations, discover service opportunities proactively, and turn operating evidence into actionable client-development plans.

[简体中文](README.zh-CN.md) · [Architecture](docs/ARCHITECTURE.md) · [Technology Finance Design Principles](docs/TECHNOLOGY_FINANCE.md) · [Showcase](docs/SHOWCASE.md)

![AgentFin Atlas overview](docs/showcase/01-overview.png)

*Screenshots use independent synthetic showcase materials. The distribution includes a small synthetic dataset and uses provincial statistics rather than geographic boundaries by default.*

## Why AgentFin Atlas?

Technology companies often face different cash schedules across research, technical validation, first orders and scale-up. Knowing a company's industry is only a starting point: relationship managers need to understand how it earns revenue, who bears costs, when money moves, and how technical results become sustainable businesses.

AgentFin Atlas brings industry research, opportunity discovery and technology-finance analysis into one application. Instead of merely responding to stated borrowing needs, it helps relationship managers identify service opportunities from operating events, compare financial and non-financial routes, and turn professional judgment into an operating plan and visit questions.

## From industry exploration to client development

| Capability | What it does |
| --- | --- |
| Industry atlas | Explore industry layers, applications, activities, products and organizations through planets, drill-down and relationship bubbles. |
| Company directory | Search by industry, community or business model; inspect products, operating profiles and regions. |
| Opportunity discovery | Filter dated business events by time and region to identify leads for further verification. |
| Client-development assistant | Prepare regional prospecting, community, industry or company visits through structured tasks. |
| Report delivery | Use a common report object for a two-page browser report, editable Word and authorized local-network read-only sharing. |

### Industry drill-down and company details

![Industry drill-down and company details](docs/showcase/02-manufacturing-detail.png)

### Company search and opportunity discovery

![Company directory](docs/showcase/03-enterprise-library.png)

![Opportunity discovery](docs/showcase/04-customer-discovery.png)

### Client-development assistant

![Client-development assistant](docs/showcase/05-operating-assistant.png)

### Report delivery

![Report delivery interface: browser report, Word download and QR panel](docs/showcase/10-report-delivery.png)

Read a report inside the application, download editable Word, and use authorized local-network read-only sharing. The QR code shown is a safe example, not a live share address. See the [showcase](docs/SHOWCASE.md).

## Technology finance design principles

**Proactive client development starts with a business transaction, not a product.** Technology finance connects technical progress, commercialization and cash arrangements. The aim is to identify needs that have not yet been expressed and help the company accomplish its next meaningful operating milestone.

| Professional perspective | Candidate service opportunities |
| --- | --- |
| Business model and cash timing | Distinguish subscriptions, project delivery, platform settlement and R&D validation; use contracts, net receipts and payment schedules to locate improvements. |
| Event-driven opportunity discovery | Investigate what orders, acceptance, equity proceeds, expanded pilots or cross-border activity change in transactions, resources and cash. A news item is not a confirmed need. |
| Services embedded in operations | Combine settlement, treasury, applicable financing and non-financial collaboration across procurement, delivery, collection, R&D and commercialization. |
| Lifecycle and portfolio development | Work from actual stages and counterparties; distinguish community channels, operator economics and individual-company needs. |
| From analysis to action | Identify the right contact, evidence, first deliverable and follow-up milestone; assess operating improvements and sustainable client relationships. |

![From a business event to proactive client development](docs/diagrams/proactive-client-development.svg)

For an R&D software company receiving equity proceeds, a relationship manager can explore restricted versus available funds, procurement schedules, payment authority, paid validation and industry resources. For industrial software delivery, the first steps may be acceptance, payment confirmation, receivables and independent cash needs for the next project. An unexpressed need is not an absence of opportunity; an explicit refusal must not be overridden.

These are design principles. Atlas implements selected mapped scenarios through local knowledge retrieval, professional matching, deterministic decisions and report delivery. Authorized personnel remain responsible for actual transactions and outreach. See [Technology Finance Design Principles](docs/TECHNOLOGY_FINANCE.md).

## Architecture

![System architecture](docs/diagrams/system-architecture.svg)

The agent runtime uses two model stages with a local, deterministic financial decision layer:

1. Validate the request, identity, draft state and outbound permissions locally, then construct authorized business context.
2. Qwen stage A structures operating situations, transactions and uses of funds. It does not select financial products.
3. Local validation aligns structured evidence; a Python bridge runs reference retrieval and matching against an authorized external knowledge package. Node.js applies deterministic financial selection rules.
4. Qwen stage B organizes conversation openings, visit questions and actions using authorized business anchors. It does not receive private knowledge text, specific matching results or local financial decisions.
5. Local code validates the output and assembles a versioned report object for browser, Word and controlled LAN delivery.

![Two-stage agent workflow](docs/diagrams/agent-workflow.svg)

See [architecture](docs/ARCHITECTURE.md) for module boundaries, interfaces, evidence handling and runtime behavior.

## Quick start

### 1. Offline experience

No model key, Python installation or financial knowledge package is needed to browse the bundled synthetic industry data and three unchanged offline cases. From the source directory:

```bash
npm ci
npm run build
```

Open `dist/index.html` directly. Explore the atlas, search companies, open the fixed reports and export editable Word files. Fixed case reports are not live model outputs. Editing a case or entering a new task requires the local agent service.

### 2. Development and checks

Declared Node.js requirement: >=22.12.0. Verified environment: Node 24.14.0 and npm 11.9.0.

```bash
npm run check
npm run assistant:check
npm test
npm run dev
```

The default development address is `http://127.0.0.1:5196`. See [development](docs/DEVELOPMENT.md) for configuration.

### 3. Run the real agent workflow

Provide your own model API key, Python environment and a legally obtained compatible SimBank knowledge package. The package is not distributed with Atlas; a separate knowledge project is planned but not supplied by this release. Bundled synthetic data is not authorized real-world evidence for outbound model requests.

Follow the development instructions to install Python dependencies and set `ATLAS_SIMBANK_ROOT`, optionally `ATLAS_SIMBANK_PYTHON`, and `DASHSCOPE_API_KEY` in the server process environment. The default model provider uses the Qwen-compatible DashScope API. Keep credentials out of the browser and source tree.

```bash
npm run assistant:dev
```

Keep the assistant service running. In a second terminal with consistent port configuration:

```bash
npm run build:local
npm start
```

Default local frontend, assistant and sharing ports are 5197, 5198 and 5199. The offline experience is available without the external package; live professional generation requires the authorized compatible package and configuration.

## Data, knowledge and release boundaries

| Included | Managed independently |
| --- | --- |
| Application code, graph schema, search and report engines | Complete industry research dataset and original reports |
| Representative financial methods and validated knowledge interface | Full product cards, specific matching rules and manuals |
| Synthetic examples, authorized original artwork and tests | Original map, historical shares and other restricted materials |

The bundled dataset contains 9 synthetic organizations, 21 products, 22 business records (including one explanatory mechanism record), 3 communities and three independent synthetic cases. Replace it with authorized data in a separate local copy using the [data contract](docs/DATA_AND_ASSETS.md). The external adapter was validated with SimBank 1.1.1 / Schema 3.1.0; it is not a generic plug-in for arbitrary knowledge bases.

## Engineering and validation

React / TypeScript / Vite · Node.js · Python · Qwen-compatible model interface · OOXML Word

- 59 independent tests and 4 public integration-contract tests passed. The full 13-test professional validation suite in the authorized local environment includes those 4 tests; the counts are not additive.
- Integration validation used deterministic model substitutes for stages A and B and executed real local matching against the authorized knowledge package. No paid model calls were made in that validation round.
- Offline Chrome checks at two viewport sizes, three two-page reports, rendered Word output, example QR decoding, both build modes and local release gates were verified.
- Minimum declared Node version, Windows/Edge, full Safari coverage, native Word/WPS and physical-phone scanning were not revalidated in that round. Controlled LAN sharing is not an audited public hosting configuration.

## License

Original program code is licensed under [Apache-2.0](LICENSE), Copyright 2026 Megan Suen. Synthetic examples, original artwork and third-party dependencies follow their respective [asset terms](docs/ASSET-LICENSES.md) and [third-party notices](docs/THIRD_PARTY_NOTICES.md). Atlas is independent software, not an official bank system, approval or endorsement. Users must hold appropriate rights for their data and outbound disclosures; professional outputs require human review.

## Report example

This two-page illustration uses a synthetic R&D software company receiving equity proceeds. The client operating plan is on the left and visit questions on the right. Select a page to see its full size. It is not an original client report or a live model run.

<p align="center">
<a href="docs/showcase/08-report-b-page-1.png"><img src="docs/showcase/08-report-b-page-1.png" width="48%" alt="Client operating plan" /></a>
<a href="docs/showcase/09-report-b-page-2.png"><img src="docs/showcase/09-report-b-page-2.png" width="48%" alt="Visit questions" /></a>
</p>

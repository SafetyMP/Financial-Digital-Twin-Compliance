# Financial Digital Twin documentation

[Project overview](../README.md) · [Quickstart](quickstart.md) · [Troubleshooting](quickstart.md#troubleshooting)

## Choose a path

The [product guides](product/README.md) separate the CFO exercise from the connected review workflow. The [source map](#repository-map) points to the code and services behind each path.

| You want to… | Start here |
| --- | --- |
| Decide what to tell the CFO | [Interactive case](https://safetymp.github.io/Financial-Digital-Twin-Compliance/) · [Worked examples and replay instructions](product/liquidity-correction.md) |
| Evaluate the product | [Audience and limits](product/vision.md) · [Current priorities](product/roadmap.md) |
| Install or connect the workspace | [Quickstart](quickstart.md) · [Compare and save Treasury schedules](governance-integration.md#compare-treasury-schedules) |
| Develop a component | [Architecture](architecture.md) · [Data flow](data-flow.md) · [Technical reference](reference/README.md) |
| Run a deployment | [Deployment](deployment.md) · [Runbooks](runbooks/) |
| Contribute or maintain the project | [Contribution guide](../.github/CONTRIBUTING.md) · [Maintainer guides](contributors/README.md) |

## Repository map

| Path | Purpose |
| --- | --- |
| [`apps/governance-console/`](../apps/governance-console/) | Static demo and shared governance interface |
| [`apps/governance-live/`](../apps/governance-live/) | Connected workspace and server-side service gateway |
| [`services/alert-service/`](../services/alert-service/) | Alerts, durable reviews, notes, and idempotent review writes |
| [`services/audit-service/`](../services/audit-service/) | Audit evidence, immudb ledger, and chain verification |
| [`services/`](../services/) | State, policy, graph, simulation, reporting, and edge services |
| [`jobs/compliance-cep/`](../jobs/compliance-cep/) | Per-record Flink streaming job |
| [`apps/`](../apps/) · [`packages/console-shell/`](../packages/console-shell/) | Engineering consoles and shared components |
| [`policies/`](../policies/) · [`contracts/kafka/`](../contracts/kafka/) · [`schemas/avro/`](../schemas/avro/) | Policy bundles and event contracts |
| [`fixtures/`](../fixtures/README.md) | Synthetic banking records, reporting fixtures and example policy proposals |
| [`scripts/governance-e2e/`](../scripts/governance-e2e/) | Reproducible connected review workflow checks |
| [`docs/`](./) | Current guides, architecture, and historical implementation records |
| [`AGENTS.md`](../AGENTS.md) | Coding-agent entry point and scoped instructions |

## Follow Northstar's decisions into the code

- **CFO briefing.** [The case model](../apps/governance-console/src/lib/funding-brief.ts) reuses the [connected comparison](../apps/governance-console/src/lib/treasury-review.ts). [Decision tests](../apps/governance-console/src/lib/funding-brief.test.ts) check that changing one replacement link alters the supported figure while preserving the meeting record.
- **Treasury, USD payment timing.** The settlement model starts with the opening cash statement, posts each incoming transfer and tries the released orders against cash and available credit at eight timestamps. Inspect which order settles at each cutoff, then replay the same receipts with the other release instruction. [Payment replay](../apps/governance-console/src/lib/intraday.ts) · [Cutoff tests](../apps/governance-console/src/lib/intraday.test.ts)
- **Independent risk, EUR 30-day coverage.** The browser lets the reviewer challenge the outflow schedule behind the alert. The connected Flink job reads the ratio already supplied by the twin and checks it against the monitoring threshold. The reviewer still needs Treasury’s dated inputs to substantiate the figure. [Source schedules and review handoff](../apps/governance-console/src/lib/liquidity-handoff.ts) · [Flink threshold check](../jobs/compliance-cep/src/main/java/com/digitaltwin/jobs/cep/patterns/LcrChecker.java)
- **Engineering, evidence that survives the session.** The demo encodes selections in the inspector link and checks a fixture fingerprint. In the connected workspace the server calls the alert and audit services, and the alert service stores review notes in PostgreSQL. [Inspector link and receipt tests](../apps/governance-console/src/lib/northstar-case.test.ts) · [Server gateway](../apps/governance-live/src/lib/gateway.ts) · [Review store](../services/alert-service/internal/store/reviews.go)

### Reconcile the payment replay with Lean

Each static demo build runs the actual TypeScript replay for all twelve choices of release timing, receipt timing and credit line. Lean checks the eight frames in each plan against the published Northstar schedule. It reconciles cash to receipts and settled orders, checks each released order against available funds in the published priority order, tests missed-cutoff counts, and verifies closing cash of $20m. A theorem connects an accepted cash reconciliation to its balance equation and credit floor. The checks cover the synthetic USD exercise. The optimal choice of release instruction, the separate EUR liquidity figure and live bank behavior require other evidence.

Install Elan for the repository’s pinned Lean toolchain. Run `npm run check:replay --prefix apps/governance-console` for this check alone. [Lean checker and theorem](../apps/governance-console/formal/Replay.lean) · [Replay adapter](../apps/governance-console/formal/check-replay.mjs)

The [liquidity classifier](../apps/governance-console/formal/LiquidityCorrection.lean) separately checks how the synthetic 100% threshold handles qualified records. The build compares generated TypeScript with the committed classifier. Run `npm run check:correction --prefix apps/governance-console` to repeat this check alone. Source authenticity and the choice of revision remain separate questions.

## Verification and scope

The [governance integration workflow](../.github/workflows/governance-integration.yml) exercises real Kafka, PostgreSQL, immudb, alert/audit services, the Next.js gateway, and browser review behavior using synthetic events. It checks acknowledgement, escalation, notes, restart persistence, fresh-browser history, export, retry/conflict handling, origin rejection, and backend outages.

The separate [full CI workflow](../.github/workflows/ci.yml) checks the upstream pipeline, service tests, policy and Kafka contracts, console builds, Phase 1–4 smoke tests, UI proxies, and coverage gates. [Schema compatibility](../.github/workflows/schema-compat.yml), [CodeQL](../.github/workflows/codeql.yml), [Scorecard](../.github/workflows/scorecard.yml), [image publishing](../.github/workflows/docker-publish.yml), and [Pages deployment](../.github/workflows/governance-pages.yml) provide additional checks.

A green workflow verifies its stated test boundary. It does not establish production security, regulatory compliance, customer usability, or performance at institutional scale. The connected workspace currently uses a configured development principal; the existing hardening overlay is not integrated end-user authentication for it. [Security posture](../.github/SECURITY.md) · [Current limitations and priorities](product/roadmap.md).

## Operations and reference

- Recover [Kafka](runbooks/kafka-recovery.md), [Flink](runbooks/flink-recovery.md) or [immudb](runbooks/immudb-recovery.md).
- Consult the [domain model](reference/domain-model.md), [compliance mapping](reference/compliance-mapping.md), [explainability guide](reference/explainability.md) and [architecture decisions](adr/README.md).

## Engineering history

The [history index](history/README.md) groups previous roadmaps, handoffs and demonstrations. Use the [public roadmap](product/roadmap.md) for current priorities.

[Contributing](../.github/CONTRIBUTING.md) · [Support](../.github/SUPPORT.md) · [Security](../.github/SECURITY.md) · [Code of conduct](../.github/CODE_OF_CONDUCT.md)

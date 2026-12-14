# Financial Digital Twin

**Should Northstar Bank arrange extra funding?** At 10:00 the bank projected an €8 million shortfall over 30 days of stress. Ten minutes later, its chief financial officer (CFO) wants a second look. Treasury has sent a new file. Borrowing unnecessarily costs money, but overlooking a real gap could leave the bank short when payments fall due.

You’re the independent risk reviewer. Use Financial Digital Twin to compare the records available at each decision, explain which figures the CFO can use and draft a handoff for the next reviewer.

**[Try the Northstar case](https://safetymp.github.io/Financial-Digital-Twin-Compliance/)** · [Quickstart](docs/quickstart.md) · [Documentation](docs/README.md) · [Roadmap](ROADMAP.md)

[![Governance integration](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/workflows/governance-integration.yml/badge.svg?branch=main)](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/workflows/governance-integration.yml)
[![Pages demo](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/workflows/governance-pages.yml/badge.svg?branch=main)](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/workflows/governance-pages.yml)
[![CI](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/workflows/ci.yml)

## Try a review without installing anything

Start with the fictional bank’s €92 million in liquid assets and €100 million in projected net outflows. Test whether the new file covers the same bank and period.

1. [Open the briefing exercise](https://safetymp.github.io/Financial-Digital-Twin-Compliance/#correction-brief) and compare the original schedule with the incoming packet.
2. Decide whether to reopen the review, ask for more evidence or keep the existing finding. Download the draft note and compare it with the [worked cases](docs/LIQUIDITY-CORRECTION-REVIEW.md).
3. **Take the next reviewer’s seat.** Choose the exact schedule the recipient can cite. In the two-schedule case, try **Withhold the update**. Trace both records and download the [handoff for local replay](docs/LIQUIDITY-CORRECTION-REVIEW.md#pass-the-file-to-a-second-reviewer).
4. For a separate cash timing exercise, [replay the dollar payments](https://safetymp.github.io/Financial-Digital-Twin-Compliance/#payments-desk) and [inspect the settlement evidence](https://safetymp.github.io/Financial-Digital-Twin-Compliance/workspace/).

The browser uses synthetic data and never contacts a bank or verifies a live ledger. The exercises cannot authorize payments or produce regulatory filings.

## Run the demo locally

Use Node.js 22 and npm. From a checkout of this repository, run the following commands and open the URL printed by Next.js.

```sh
npm ci --prefix apps/governance-console
npm test --prefix apps/governance-console
npm run dev --prefix apps/governance-console
```

For a static export, install Elan for the [pinned Lean toolchain](lean-toolchain) and follow the [build instructions](docs/quickstart.md#1-try-the-public-demo). The build checks both the payment replay and the liquidity classifier. See [what each check establishes](docs/README.md#follow-northstars-decisions-into-the-code).

## Connect to development services

Use the [connected setup guide](docs/governance-integration.md) to run [the workspace](apps/governance-live/) on port `3006`. Search for an alert, inspect the trigger and linked evidence, then acknowledge or escalate with a note. Reopen the issue to see its review history.

![Connected Financial Digital Twin workspace with synthetic review records](docs/assets/governance-workspace.png)

For an independent risk reviewer, open a liquidity alert and choose **Review** → [Compare Treasury schedules](docs/governance-integration.md#compare-treasury-schedules). Enter your development records, preview the handoff and decide whether to save it with an acknowledgement or escalation. A colleague can reopen the comparison in **Review history**.

The alert service stores reviews in PostgreSQL. The audit service retrieves linked evidence and offers a separate immudb chain check. An index fallback only shows the PostgreSQL record. Acknowledgement and escalation record a review without resolving the issue, approving an exception or notifying a team. The configured development reviewer does not authenticate individual users.

## Follow Northstar’s decisions into the code

| Question | Implementation | Check |
| --- | --- | --- |
| Which payment misses its cutoff? | [Dollar settlement replay](apps/governance-console/src/lib/intraday.ts) | [Cutoff tests](apps/governance-console/src/lib/intraday.test.ts) |
| Can the correction replace an estimate in the new brief? | [Revision selection](apps/governance-console/src/lib/liquidity-correction.ts) | [Correction tests](apps/governance-console/src/lib/liquidity-correction.test.ts) |
| Where is a connected review saved? | [Gateway](apps/governance-live/src/lib/gateway.ts) and [review store](services/alert-service/internal/store/reviews.go) | [Browser integration](scripts/governance-e2e/README.md) |

## Architecture

```mermaid
flowchart LR
    Demo[Public synthetic demo] --> Local[Case links and draft notes]
    Reviewer[Governance professional] --> Workspace[Connected governance workspace]
    Workspace --> Gateway[Same-origin server routes]
    Gateway --> Alerts[Alert service]
    Alerts --> Reviews[(PostgreSQL review history)]
    Gateway --> Audit[Audit service]
    Audit --> Ledger[(immudb evidence ledger)]
    Pipeline[Mock banking / CDC / Kafka / Flink] --> Alerts
```

The backend retains Debezium change data capture, Kafka event contracts, per-record Apache Flink streaming, Cedar authorization (`cedar-go`), GoRules Zen decisions, and immudb audit evidence. The Flink job uses `WatermarkStrategy.forBoundedOutOfOrderness` with one minute of event-time tolerance and does not depend on `flink-cep`. Graph and simulation capabilities remain available in the engineering consoles. The reporting service only checks local XML names in fixtures. It cannot file XBRL or SDMX reports.

[Component architecture](docs/architecture.md) · [Event and data contracts](docs/data-flow.md) · [Engineering capability map](docs/phase-journeys.md) · [Architecture decisions](docs/adr/)

Create Kafka topics before starting consumers. Follow the [full stack setup](docs/quickstart.md#3-start-the-full-engineering-reference-stack), [repository map](docs/README.md#repository-map) and [verification guide](docs/README.md#verification-and-scope) for service dependencies and test coverage.

## Contribute and get help

[Contributing](CONTRIBUTING.md) · [Report an issue](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/issues/new/choose) · [Support](SUPPORT.md) · [Private security reports](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md) · [Releases](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/releases)

Maintained by [SafetyMP](https://github.com/SafetyMP). Project code is licensed under [Apache License 2.0](LICENSE); bundled IBM Plex Sans fonts retain their [SIL Open Font License](packages/console-shell/assets/fonts/LICENSE.txt).

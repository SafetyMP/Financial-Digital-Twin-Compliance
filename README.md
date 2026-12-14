# Financial Digital Twin

A Next.js and Go workspace for investigating financial alerts. Its TypeScript model reconstructs a liquidity forecast from the records available at a given time. If two corrections replace the same record, the model withholds the new figure and preserves the earlier result for review.

[**Try the interactive CFO briefing**](https://safetymp.github.io/Financial-Digital-Twin-Compliance/) · [Architecture](docs/architecture.md) · [Quickstart](docs/quickstart.md) · [Documentation](docs/README.md)

## Choose a starting point

| Code path | How it works |
| --- | --- |
| [Browser replay](apps/governance-console/src/components/FundingDesk.tsx) | [`replayCutoff`](apps/governance-console/src/lib/funding-brief.ts) sets the review time. [`selectRecord`](apps/governance-console/src/lib/liquidity-correction.ts) checks each revision chain by entity, currency, date and horizon. The [generated classifier](apps/governance-console/src/lib/liquidity-correction.generated.ts) evaluates coverage against 100%. |
| [Connected review](apps/governance-live/src/lib/gateway.ts) | Both interfaces use [`treasuryReview`](apps/governance-console/src/lib/treasury-review.ts) to build a note. Only the connected workspace sends it through the server gateway to [`RecordReview`](services/alert-service/internal/store/reviews.go), which updates alert status and appends history in one PostgreSQL transaction. |
| [Audit evidence](services/audit-service/) | The audit service retrieves linked entries from immudb. A PostgreSQL index fallback supplies metadata only. Chain verification requires a separate request. |

The [reference pipeline](docs/data-flow.md) ingests synthetic banking events through Debezium and Kafka. [ComplianceCepJob](jobs/compliance-cep/src/main/java/com/digitaltwin/jobs/cep/ComplianceCepJob.java) processes individual payment and twin records with Flink. Both streams use `forBoundedOutOfOrderness` with a one-minute allowance. The job has no `flink-cep` dependency. Its [liquidity check](jobs/compliance-cep/src/main/java/com/digitaltwin/jobs/cep/patterns/LcrChecker.java) reads the ratio supplied by the twin. Reviewers use the schedules above to check the figures behind it.

## Run the demo

From the repository root with Node.js 22, run the model tests and start Next.js. No backend is required.

```sh
npm ci --prefix apps/governance-console
npm test --prefix apps/governance-console
npm run dev --prefix apps/governance-console
```

Open the printed URL and choose **Technical · Replay the evidence cutoff**. On the initial case, move from 10:05 to 10:07 UTC. The supported outflow changes from €92m to a conflict. Compare the [test fixture and assertions](apps/governance-console/src/lib/funding-brief.test.ts) with the source trace in the browser.

The demo uses fictional records, keeps decisions in the browser and moves no money. [Worked examples](docs/LIQUIDITY-CORRECTION-REVIEW.md) · [Why the meeting record matters](https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/finance.md)

## Build and integration checks

- [Build the static export](docs/quickstart.md#1-try-the-public-demo) with Elan and the [pinned Lean toolchain](lean-toolchain). Prebuild checks reconcile the payment replay and compare the [Lean classifier](apps/governance-console/formal/LiquidityCorrection.lean) with generated TypeScript. Source selection has separate tests.
- [Connect existing services](docs/governance-integration.md#run-with-existing-services) or [start the full reference stack](docs/quickstart.md#3-start-the-full-engineering-reference-stack). [Compare and save Treasury schedules](docs/governance-integration.md#compare-treasury-schedules) on port 3006.
- Run `npm ci --prefix apps/governance-live` and `npm test --prefix apps/governance-live` for gateway and adapter tests. See [review retry and rollback tests](services/alert-service/internal/store/reviews_test.go), [Docker integration tests](scripts/governance-e2e/README.md) and [verification scope](docs/README.md#verification-and-scope).

The connected workspace uses a configured development identity without end-user authentication. Neither mode authenticates bank records, grants approvals or files regulatory reports.

[Roadmap](ROADMAP.md) · [Contribute](.github/CONTRIBUTING.md) · [Support](.github/SUPPORT.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [License](LICENSE) · [Font license](packages/console-shell/assets/fonts/LICENSE.txt)

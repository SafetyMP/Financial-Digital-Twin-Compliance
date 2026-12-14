# Financial Digital Twin

**Repository scope** · This development stack turns synthetic banking changes into versioned entity records, evaluates transactions and liquidity, and records human review decisions. Go services maintain state, alerts, policies, audit evidence and an exposure graph. Python services handle simulation, reporting fixtures and the optional identity proxy.

| Architecture | Data path |
| --- | --- |
| Event processing | PostgreSQL → Debezium → Kafka → Go state service and outbox → Java Flink and Redis → alerts |
| Human review | Next.js workspace → server gateway → alert service and PostgreSQL review history. The audit service retrieves linked evidence from immudb. |
| Analysis | Neo4j exposure graph → Python stress scenarios → Zen capital decisions and audit events |

**Business case** · [Try the interactive CFO briefing](https://safetymp.github.io/Financial-Digital-Twin-Compliance/). A bank has €92m available and projects €100m in net outflows over 30 days. Two corrections disagree. Decide which forecast supports borrowing and see what would go uncovered. The fictional records and decisions stay in your browser. No money moves.

[Architecture](docs/architecture.md) · [Quickstart](docs/quickstart.md) · [Documentation](docs/README.md) · [Product and limits](docs/product/vision.md)

## Choose a starting point

[Local demo](#run-the-demo) · [Connected review](#run-the-connected-workspace) · [Pipeline and services](#pipeline-and-services) · [Specialist tools](#specialist-tools) · [Build and integration checks](#build-and-integration-checks)

| Code path | How it works |
| --- | --- |
| [Browser replay](apps/governance-console/src/components/FundingDesk.tsx) | [`replayCutoff`](apps/governance-console/src/lib/funding-brief.ts) sets the review time. [`selectRecord`](apps/governance-console/src/lib/liquidity-correction.ts) checks each revision chain by entity, currency, date and horizon. The [generated classifier](apps/governance-console/src/lib/liquidity-correction.generated.ts) evaluates coverage against 100%. |
| [Connected review](apps/governance-live/src/lib/gateway.ts) | Both interfaces share the TypeScript comparison model and use [`treasuryReview`](apps/governance-console/src/lib/treasury-review.ts) to build a note. Only the connected workspace sends it through the server gateway to [`RecordReview`](services/alert-service/internal/store/reviews.go), which updates alert status and appends history in one PostgreSQL transaction. |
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

Choose **Explore the platform** inside Technical for [20 feature comparisons](apps/governance-console/src/lib/platform.ts). Payment timing, evidence dates, issue filters, threshold sensitivity and evidence provenance run in your browser. The other comparisons show expected outcomes from linked tests and implementation paths.

[Worked examples](docs/product/liquidity-correction.md) · [Why the meeting record matters](https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/finance.md)

## Run the connected workspace

Use the [connected app](apps/governance-live/src/app/page.tsx) on a trusted development machine with synthetic data. The following commands assume Node 22 and [running alert and audit services](docs/governance-integration.md#run-with-existing-services) with PostgreSQL, Kafka and immudb. The alert service needs its review migration 003. For a new environment, follow the [full stack setup](docs/quickstart.md#3-start-the-full-engineering-reference-stack) instead.

From the repository root, install both apps because the connected server imports the shared UI. The tests check the gateway and adapter without starting the upstream services.

```sh
npm ci --prefix apps/governance-console
npm ci --prefix apps/governance-live
npm test --prefix apps/governance-live
npm run build --prefix apps/governance-live
ALERT_SERVICE_URL=http://127.0.0.1:8085 \
AUDIT_SERVICE_URL=http://127.0.0.1:8090 \
GOVERNANCE_ORIGIN=http://127.0.0.1:3006 \
GOVERNANCE_PRINCIPAL=governance-reviewer-dev \
npm start --prefix apps/governance-live
```

Open [127.0.0.1:3006](http://127.0.0.1:3006). The [gateway](apps/governance-live/src/lib/gateway.ts) requires the configured origin for writes and supplies a development reviewer identity. There is no end-user authentication. If the alert service requires `INTERNAL_API_TOKEN`, configure the matching secret on the server only. Keep this app on loopback.

1. Select an alert in **Overview**. An empty queue needs upstream alerts. A service failure never substitutes demo records. **Twin explorer** shows the selected entity and signal.
2. Open **Evidence**. A PostgreSQL index entry alone cannot establish ledger integrity. When a ledger record is available, **Verify audit chain** runs a separate service-wide check. Check the number of entries covered.
3. In **Review**, acknowledge or escalate. For a `BASEL-M001` alert with a named entity, leave the note empty to [compare Treasury schedules](docs/governance-integration.md#compare-treasury-schedules). Saving appends a PostgreSQL review and updates the alert status. The issue remains unresolved and nobody is notified.
4. Revisit **Review history**. The optional **Export review pack** contains the loaded issues and review records. Use **Load more issues** to extend that scope. Protect exported notes like the original evidence.

The [Investigation desk](apps/governance-console/src/components/InvestigationDesk.tsx) groups loaded alerts independently of queue filters. Start with missing references, eligible Treasury cases, escalations or the latest reproducible handoffs. Its [five specialist consoles](packages/console-shell/src/journeys.ts) require separate processes in the full stack. Each opens without passing the alert or its credentials. The isolated [browser integration tests](scripts/governance-e2e/README.md) exercise the review path without starting those consoles.

## Pipeline and services

| Function | Implementation | What to check |
| --- | --- | --- |
| Seed, register and ingest | [Synthetic inputs](fixtures/README.md), [Debezium registration](scripts/register-debezium-connector.sh), [Kafka contracts](contracts/kafka/), [Avro definitions](schemas/avro/) | [Payload tests](scripts/check-kafka-contracts.sh) and [schema compatibility](.github/workflows/schema-compat.yml) |
| Build the twin | [CDC mapping](services/state-service/internal/consumer/mapper.go), [persona API](services/state-service/internal/api/handlers.go), [outbox](services/state-service/internal/outbox/publisher.go) | [Replay and versioning](services/state-service/internal/store/store_integration_test.go) |
| Detect anomalies | [Flink rules](jobs/compliance-cep/src/main/java/com/digitaltwin/jobs/cep/patterns/), [Redis features](jobs/compliance-cep/src/main/java/com/digitaltwin/jobs/cep/RedisFeatureStore.java) | [Event windows, stale exposures and local fallback](jobs/compliance-cep/src/test/java/com/digitaltwin/jobs/cep/patterns/) |
| Deliver alerts | [Kafka consumer](services/alert-service/internal/consumer/consumer.go), [WebSocket hub](services/alert-service/internal/hub/hub.go) | [Retries and dead letters](services/alert-service/internal/consumer/delivery_test.go), [Lean delivery model](services/alert-service/formal/Delivery.lean) |
| Evaluate rules | [Cedar authorization](services/cedar-service/internal/engine/engine.go), [Zen decisions](services/decision-service/internal/engine/engine.go), [policy bundles](policies/) | [Role checks](services/cedar-service/internal/engine/engine_test.go), [decision fixtures](services/decision-service/internal/engine/fixtures_test.go) |
| Check the ledger | [Hash chain](services/audit-service/internal/chain/chain.go), [immudb client](services/audit-service/internal/immudb/client.go), [Lean offset and sequence models](services/audit-service/formal/) | [Bounded verification](services/audit-service/internal/api/verify_range_test.go), [append failures](services/audit-service/internal/consumer/handler_test.go) |
| Query exposures | [Neo4j graph](services/graph-service/internal/graph/store.go), [instrument feed](services/graph-service/internal/consumer/instruments_handler.go) | [Nodes and edges](services/graph-service/internal/consumer/handler_test.go), [paths and centrality](scripts/smoke-test-phase7-graph.sh) |
| Simulate stress | [Scenario model](services/simulation-service/simulation_service/scenario.py), [API](services/simulation-service/simulation_service/main.py) | [Deterministic capital ceiling](services/simulation-service/tests/test_scenario.py), [contagion and detection replay](services/simulation-service/tests/test_phase7.py) |

[Investigation workflow](docs/governance-integration.md#investigation-desk) · [Grouping rules](apps/governance-console/src/lib/investigations.ts) · [Browser checks](scripts/governance-e2e/investigations.mjs)

## Specialist tools

<details>
<summary>Seven interfaces, command-line tools and experimental integrations</summary>

- The [static console](apps/governance-console/) and [connected workspace](apps/governance-live/) share TypeScript models. Only the connected app saves reviews to PostgreSQL. Test [payment priority and credit](apps/governance-console/src/lib/intraday.test.ts), [receipt timestamps and hashes](apps/governance-console/src/lib/northstar-case.test.ts), [issue search and sensitivity](apps/governance-console/src/lib/demo.test.ts) and [service failure handling](apps/governance-console/src/lib/connected.test.ts).
- Five diagnostic apps share the [console shell](packages/console-shell/). Inspect [alerts](apps/alert-console/), [ledger entries](apps/audit-explorer/), [relationships](apps/graph-explorer/), [stress runs](apps/simulation-console/) or [report fixtures](apps/report-console/). The [proxy smoke test](scripts/smoke-ui-proxies.sh) covers the first four roots and three proxies.
- The [replay CLI](apps/governance-console/scripts/replay-handoff.mjs) accepts exact fictional notes on standard input. The [proposal CLI](scripts/phase7/reg2policy.sh) checks known draft policies without deployment. See [CLI assertions](apps/governance-console/src/lib/funding-brief.test.ts) and the [proposal smoke test](scripts/smoke-test-phase7-reg2policy.sh).
- The [reporting service](services/reporting-service/reporting_service/) generates FINREP, AnaCredit and DORA examples. [Schema tests](services/reporting-service/tests/test_generators.py) exercise pinned XML fixtures and a generic SDMX envelope. The [submission check](scripts/smoke-test-phase5.sh) needs MinIO Object Lock beyond the default setup.
- The [OIDC proxy](services/oidc-edge/oidc_edge/main.py) belongs to the [separate hardening overlay](docker-compose.hardening.yml). See [identity checks](scripts/smoke-test-phase6-oidc.sh), [TLS and telemetry checks](scripts/smoke-test-phase6-harden.sh), [monitoring configuration](infra/), [load probe](scripts/load-profile/) and [deployment guidance](docs/deployment.md).

</details>

## Build and integration checks

Run focused checks from the repository root with the matching Go, Maven or Python environment from [CI](.github/workflows/ci.yml). Install the service’s pinned requirements before pytest.

```sh
(cd services/alert-service && go test ./...)
(cd jobs/compliance-cep && mvn test)
(cd services/simulation-service && python -m pytest -q)
(cd services/reporting-service && python -m pytest -q tests/test_generators.py)
```


- [Build the static export](docs/quickstart.md#1-try-the-public-demo) with Elan and the [pinned Lean toolchain](lean-toolchain). Prebuild checks reconcile the payment replay and compare the [Lean classifier](apps/governance-console/formal/LiquidityCorrection.lean) with generated TypeScript. Source selection has separate tests.
- Check [gateway validation](apps/governance-live/src/lib/gateway.test.ts), [review retry and rollback tests](services/alert-service/internal/store/reviews_test.go), [Docker integration tests](scripts/governance-e2e/README.md) and [verification scope](docs/README.md#verification-and-scope).

Neither mode authenticates bank records, grants approvals or files regulatory reports.

[Roadmap](docs/product/roadmap.md) · [Contribute](.github/CONTRIBUTING.md) · [Support](.github/SUPPORT.md) · [Security](.github/SECURITY.md) · [Changelog](docs/history/changelog.md) · [License](LICENSE) · [Font license](packages/console-shell/assets/fonts/LICENSE.txt)

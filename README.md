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

Select **Investigation queue** to try the [shared grouping rules](apps/governance-console/src/lib/investigations.ts) without connecting a service.

1. Compare **Missing reference** with the payments alert under **All alerts**. One has no reference. The other has only an index entry. The liquidity alert has a linked synthetic observation. None establishes ledger integrity.
2. Choose **Treasury schedules** → **Escalate with comparison**. Under **Latest handoffs**, the conflicting updates leave the new amount blank and suggest the Treasury analyst.
3. Select **Acknowledge receipt**. The later ordinary note removes the current handoff. **Review history** retains both notes. [Replay tests](apps/governance-console/src/lib/investigation-replay.test.ts) check this transition. Reset or leave the queue to discard its local history. Returning to the briefing preserves the CFO decision.

Choose **Explore the platform** inside Technical for [20 feature comparisons](apps/governance-console/src/lib/platform.ts). Payment timing, evidence dates, issue filters, threshold sensitivity and evidence provenance run in your browser. The other comparisons show expected outcomes from linked tests and implementation paths.

The separate [evidence inspector](apps/governance-console/src/app/workspace/page.tsx) at `/workspace/` replays the original posting and review times. Its URL encodes the selected trial. [Receipt tests](apps/governance-console/src/lib/northstar-case.test.ts) check the fixture identity. The [payment model](apps/governance-console/src/lib/intraday.test.ts) separately compares batch timing, margin cutoffs and credit.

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

The [Investigation desk](apps/governance-console/src/components/InvestigationDesk.tsx) groups loaded alerts independently of queue filters. Opening a match clears the filters. Check missing references independently of missing audit payloads. Escalations can overlap eligible Treasury cases. Only the newest review can supply a reproducible handoff. The suggested owner receives no assignment. After a refresh failure, records may be stale and review actions are disabled. Choose **Refresh issues** before continuing. Its [five specialist consoles](packages/console-shell/src/journeys.ts) require the full stack. The isolated [browser integration tests](scripts/governance-e2e/README.md) exercise the review path without starting those consoles.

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

The five diagnostic apps use the [shared console shell](packages/console-shell/) and run independently of the two governance interfaces. Use a trusted development host with synthetic data. The links in the connected Investigation desk open each app without sending the selected alert or credentials.

<details>
<summary>Start the reference pipeline and check the five local consoles</summary>

Use Docker Compose v2, `psql`, Python 3, `curl` and `jq` from the repository root. This sequence creates local resources, seeds fixtures, registers change capture and submits a Flink job. Use a fresh development environment. Check [full stack setup](docs/quickstart.md#3-start-the-full-engineering-reference-stack) for the separate governance overlay.

```sh
test -f .env || cp .env.example .env
export COMPOSE_PROJECT_NAME=digitaltwin
docker compose -f docker-compose.dev.yml up -d --wait kafka
./scripts/create-kafka-topics.sh
docker compose -f docker-compose.dev.yml up -d --wait
./scripts/seed.sh
./scripts/register-schemas.sh
./scripts/register-debezium-connector.sh
docker compose -f docker-compose.dev.yml restart state-service alert-service
docker compose -f docker-compose.dev.yml up -d --wait state-service alert-service audit-service
./scripts/wait-outbox-drained.sh
docker compose -f docker-compose.dev.yml restart graph-service
docker compose -f docker-compose.dev.yml up -d --wait graph-service
./scripts/wait-graph-seeded.sh
./scripts/verify-state-twin-pipeline.sh
./scripts/submit-flink-job.sh
./scripts/smoke-ui-proxies.sh
```

Open each port on `127.0.0.1`. The [proxy check](scripts/smoke-ui-proxies.sh) covers the first four roots and three proxies. Verify the underlying service separately if the page loads without records.

| Local console | Action and expected result | Boundary |
| --- | --- | --- |
| [Alert Console](apps/alert-console/src/app/page.tsx) · 3000 | Open a rule to inspect its persona, details and evidence link. The list polls up to 50 open alerts every five seconds. | Acknowledge writes as `operator-dev`. Use the governance app for attributed review history. |
| [Audit Explorer](apps/audit-explorer/src/app/page.tsx) · 3002 | Search by rule, inspect an entry, then use **Verify chain** and check the count. | The search filters the index. The verification action checks the chain independently. |
| [Graph Explorer](apps/graph-explorer/src/app/page.tsx) · 3003 | Search institutions and inspect exposures by ShortTerm, LongTerm or Contingent layer. | Node and edge filters are independent. Shortest paths and centrality require separate API requests. |
| [Simulation Console](apps/simulation-console/src/app/page.tsx) · 3004 | Run **ECB Adverse v1** on seeded nodes. Compare capital ratios and COREP decisions, then follow the audit link. | A deterministic ceiling forces a breach. The run can publish audit events. An empty graph returns 503. |
| [Report Console](apps/report-console/src/app/page.tsx) · 3005 | Create a FINREP F01, AnaCredit Table 2 or DORA ICT draft. Validate the example XML before submission. Check the returned status, object key and evidence reference. | Experimental. [Validation](services/reporting-service/tests/test_generators.py) covers pinned fixtures and a generic SDMX envelope. [Submission](scripts/smoke-test-phase5.sh) requires Object Lock beyond the default single-drive MinIO setup. No regulator receives a filing. |

</details>

<details>
<summary>Follow API calls, run policy checks and replay analysis fixtures</summary>

The following service paths start with `/api/v1` unless stated otherwise. Check `GET /health` on each service first. Where internal tokens are enabled, keep credentials on the server. Development defaults are unsuitable for public access.

| Service | Read or exercise |
| --- | --- |
| [State](services/state-service/internal/api/handlers.go) · 8080 | List `GET /personas`, then inspect one via `/personas/{personaId}`. Compare its version with the [outbox](services/state-service/internal/outbox/publisher.go). |
| [Alerts](services/alert-service/internal/api/handlers.go) · 8085 | List `GET /alerts` and inspect `/alerts/{alertId}`. The legacy `POST /acknowledge` suffix changes status. Use the `/reviews` suffix for GET history or POST review. Live broadcasts use the separate WebSocket path `/ws/alerts`. |
| [Audit](services/audit-service/internal/api/handlers.go) · 8090 | Query `GET /audit/entries`, fetch the entry ID and check `GET /audit/verify`. A bounded check requires the preceding entry as an anchor. [Tests](services/audit-service/internal/api/verify_range_test.go) cover invalid ranges and broken links. |
| [Cedar](services/cedar-service/internal/api/handlers.go) · 8091 and [Zen](services/decision-service/internal/api/handlers.go) · 8092 | Both accept `POST /evaluate`. Cedar uses a signed JWT, action and resource for authorization. Compare the Reporter role with an explicit empty role list for high-sensitivity INT-R003. Zen lists `GET /rules` and evaluates rule inputs. [Phase 3](scripts/smoke-test-phase3.sh) exercises decisions and audit. |
| [Graph](services/graph-service/internal/api/handlers.go) · 8093 | Read `GET /graph/summary`, `/graph/nodes` and `/graph/edges`. Run `./scripts/smoke-test-phase7-graph.sh` to verify `/graph/paths` and `/graph/centrality`. Degree counts connections. Exposure amounts require the edge data. |
| [Simulation](services/simulation-service/simulation_service/main.py) · 8094 | Use `POST /simulations/run` for the scenario. Run `./scripts/smoke-test-phase7-contagion.sh` for `POST /contagion/run` with a seed and hop bound, or `./scripts/smoke-test-phase7-effectiveness.sh` for `POST /effectiveness/replay` against fixed breaches. These are experiments. |
| [Reports](services/reporting-service/reporting_service/main.py) · 8095 | Inspect `GET /taxonomies`, then `POST /reports`. Track `GET /reports/{id}` through the `/validate` and `/submit` POST actions. Metadata lives in PostgreSQL. |

</details>

<details>
<summary>Reproduce a fictional handoff, check proposals and inspect operations</summary>

The [Node CLI](apps/governance-console/scripts/replay-handoff.mjs) matches seven exact exercise notes on standard input. Generate one without a trailing newline. Expect the comparison and a withheld estimate. A changed byte fails the [CLI check](apps/governance-console/src/lib/funding-brief.test.ts). Connected notes are outside its scope.

```sh
node --experimental-strip-types --input-type=module -e \
  "import {exerciseHandoff} from './apps/governance-console/src/lib/northstar-correction-packets.ts'; process.stdout.write(exerciseHandoff('conflict').note)" |
node --experimental-strip-types apps/governance-console/scripts/replay-handoff.mjs
```

- Run [`./scripts/phase7/reg2policy.sh`](scripts/phase7/reg2policy.sh) with Cedar CLI or Go. It copies two fixture proposals, expects one parse failure and one success, and leaves deployed policies alone. See the [smoke test](scripts/smoke-test-phase7-reg2policy.sh).
- Observe the development stack via Prometheus on 9090 and Grafana on 3030. The [load probe](scripts/load-profile/run-ci-sized.sh) sends 50 health polls. It cannot establish event throughput.
- The optional [hardening overlay](docker-compose.hardening.yml) adds Keycloak, an [OIDC proxy](services/oidc-edge/oidc_edge/main.py), TLS and telemetry. [Identity checks](scripts/smoke-test-phase6-oidc.sh) expect reporting requests without a token to fail. [Hardening checks](scripts/smoke-test-phase6-harden.sh) cover the overlay separately. Governance still uses a configured reviewer.
- For tagged images, set the image variables from [deployment guidance](docs/deployment.md) before using [`scripts/deploy-stack.sh`](scripts/deploy-stack.sh). Choose `up` to start configured services, `pull` to update or `bootstrap` to seed a new stack. Run `smoke` to exercise configured services with synthetic events.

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

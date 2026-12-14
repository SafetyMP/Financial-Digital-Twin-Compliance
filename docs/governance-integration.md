# Connected governance workspace

The governance workspace now has two entry points with a shared interface:

- `apps/governance-console`: the synthetic, browser-local static demo, still exported and published by the existing GitHub Pages workflow.
- `apps/governance-live`: a Next.js server on port 3006. It reads the existing alert service and linked audit evidence through same-origin routes. It never substitutes demo fixtures when a backend fails.

The redesign is merged into `main`. On 14 November 2026, baseline [`4003b94`](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/commit/4003b94487ebc59bbd63fbdf93b316572e4b093d) passed [full CI](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/runs/43646873895), [governance integration](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/runs/43646897572), and [Pages deployment](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/runs/43646902557). Use the [quickstart](quickstart.md) for Kafka-first setup and the [product vision](product/vision.md) for scope.

## Run with existing services

Use Node 22 for the test commands. Keep the repository's existing pinned Next.js/React versions.

```bash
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

Open `http://127.0.0.1:3006`. The alert service must be built from the current source so its review API and migration `003` are present. The Docker overlay sets `GOVERNANCE_ORIGIN=http://127.0.0.1:3006` so browser-origin checks use the external loopback URL rather than the container bind address. For a different development hostname, set that server-only canonical origin explicitly. Configure the same `INTERNAL_API_TOKEN` on the alert service and workspace when that existing protection is enabled. No backend token or actor is accepted from the browser; the proxy supplies its configured development principal.

For an existing local Compose stack, the optional overlay builds the connected console, updates alert-service, and publishes only the new UI's loopback port:

```bash
GOVERNANCE_PRINCIPAL=governance-reviewer-dev \
docker compose -f docker-compose.dev.yml -f docker-compose.governance.yml \
  up -d --build governance-console alert-service
```

This is a trusted development integration. `GOVERNANCE_PRINCIPAL` is a configured reviewer identity, not end-user authentication. Do not expose it publicly or describe it as a production access-control solution. GitHub Pages remains the public synthetic demo; it cannot run these server routes.

## Review behavior

1. Load alerts from the actual alert service. Search, filters, counts, history, and exports apply to loaded issues; Load more issues retrieves additional pages.
2. Select an issue to see actual reported values and thresholds. Missing values stay “Not provided”; no demo thresholds, institutions, or owners are substituted.
3. Open Evidence. The gateway reads that alert's `evidenceRef`, then asks the audit service for the referenced entry. The existing audit API can return its PostgreSQL index when immudb retrieval fails; the UI explicitly distinguishes that fallback from a ledger record.
4. Select Verify audit chain. The UI reports the actual audit service result and checked-entry count. A valid empty chain is not a successful nonempty check. Retrieval alone does not establish integrity.
5. Record an acknowledgement or escalation with an optional note. The alert service transaction appends a review and updates the alert status together. Failed or ambiguous responses display an error; retrying an unchanged submission reuses its request ID.
6. Review history and JSON export read persisted records. Reloading, using a fresh browser, or restarting alert-service does not depend on browser storage for connected reviews.

Review history is PostgreSQL application data. It is not written to immudb, is not a signed receipt, and does not resolve the underlying financial issue, approve an exception, or notify a team. A follow-up review appends history rather than silently replacing a prior note. The existing acknowledgement endpoint remains compatible and now also records history.

Twin explorer in connected mode visualizes the selected alert's entity and signal; it is not a query of the graph service. The synthetic Scenario lab is available only in the Pages demo. No additional Cedar policy evaluation or regulatory report submission is implied.

## Investigation desk

The connected sidebar opens **Investigation desk**. It groups loaded records independently of the queue filters. Use **Load more issues** to extend that scope. **Inspect evidence** and **Open review** clear the filters and open the selected alert. Opening a record never saves a review.

| Group | Selection |
| --- | --- |
| Missing reference | The alert lacks an audit reference. A populated reference alone cannot establish ledger availability or integrity. |
| Treasury schedules | A named subject has a BASEL-M001 alert. Choose **Open review** and compare the two schedules. |
| Escalated | The current status from the alert service is Escalated. |
| Latest handoffs | The latest review note reproduces the full comparison for this alert. An ordinary follow-up leaves earlier handoffs in Review history. |

Specialist links use the [shared console destinations](../packages/console-shell/src/journeys.ts). They open separate local apps in a new tab without passing an alert ID, a note or a token. Start the [full development stack](quickstart.md#3-start-the-full-engineering-reference-stack) on the same machine before using them. The isolated integration stack runs the governance workspace without those extra consoles. Simulation uses a deterministic test scenario and reporting remains experimental.

## Compare Treasury schedules

Independent risk can attach a 30-day schedule comparison when reviewing a liquidity alert. This is a manual comparison within the development workspace. Use synthetic records only.

1. Select an alert under rule `BASEL-M001` with a named subject. Check its evidence first. Choose **Review** and **Compare Treasury schedules** with the ordinary note empty.
2. Supply a common position date on or before the meeting. Use EUR or USD and whole millions for all records. Enter the two cutoffs and the receipt time of each document in UTC to the minute. Each opening record must have arrived by the meeting. Updates must arrive afterward and by the follow-up. Use exact entity identifiers and distinct source IDs.
3. Enter the asset register and original outflows, then one or two updates to outflows. Check the issuing entity on each schedule. Include the predecessor named by the source even when it differs from the one you expected. The comparison assumes assets remain unchanged.
4. Choose **Preview handoff**. An unchanged amount on a replacement calls for a new review. Competing successors or an unknown predecessor withhold the update. A different entity cannot replace this alert’s schedule. Editing a field discards the preview. Moving away discards an unsaved comparison.
5. Decide whether to acknowledge or escalate with this handoff. A download alone does not save anything. After saving, open **Review history** to inspect the supporting documents, original estimate, later estimate and suggested owner. No task is assigned and nobody is contacted.

**Data boundaries.** The reviewer supplies the amounts and source references. The software cannot authenticate them, confirm completeness or determine whether a reviewer chose the correct source for the alert. Percentages describe the entered schedules independently of the alert’s observation and policy. Mixed currencies, fractional millions, sub-minute ordering, asset revisions and changes of position date are outside this form.

The ordinary review API stores the versioned JSON in its existing PostgreSQL note field. The server supplies the reviewer identity separately. The [comparison](../apps/governance-console/src/lib/treasury-review.ts) must reproduce the entire note for the current alert ID, rule and subject to display as a handoff. Other text remains a plain note. This checks consistency only. The alert’s current status, the decision recorded at submission and the suggested next owner are separate. Review history and exports contain the entered details. Treat them as sensitive. The public demo accepts no uploads and cannot access this service.

## API and persistence

- `GET /api/v1/alerts/{alertId}/reviews?limit=200&offset=0` returns persisted reviews, newest first.
- `POST /api/v1/alerts/{alertId}/reviews` accepts `{requestId, status, note}` and requires `X-Principal` from the gateway. Allowed statuses are `Acknowledged` and `Escalated`.
- The successful response is `{review, alert, replayed}`. A repeated request ID with identical input returns the original review and current alert without undoing later reviews; changed input with that ID returns HTTP 409.
- Mutation gateway routes require same-origin requests. Actor fields supplied by the browser are rejected. Fixed server-configured upstream URLs, request timeouts, sanitized errors, and no-store responses keep service access behind the server.
- Migration `003_governance_reviews.sql` creates the review history table and tenant-scoped request uniqueness. Existing alert and audit data are retained. The application runs this migration with the existing startup migrations.

## End-to-end verification boundary

`.github/workflows/governance-integration.yml` runs the actual standalone governance frontend container, real alert/audit service containers, Kafka, PostgreSQL, and immudb in an isolated Compose project. It injects two synthetic `ComplianceAlertRaised` envelopes at the Kafka alert boundary. The real alert consumer writes them, publishes audit intents, and receives references from the real audit service after immudb writes. This checks the full review workflow from an ingested alert through browser evidence, chain check, decision, stored history, and reload.

It does **not** rerun upstream CDC, Flink detection, Cedar evaluation, graph simulation, or a customer usability study. Those are separate existing pipeline capabilities and checks.

The test covers browser acknowledgement and escalation with notes; backend restart and a fresh mobile browser context; history export; duplicate retry and conflict handling; foreign-origin rejection; and an unavailable backend without synthetic fallback. Evidence JSON, screenshots, and service logs are uploaded as workflow artifacts. The static Pages tests and export build also run in this workflow.

To reproduce on a machine with Docker and Node 22:

```bash
npm ci
npm ci --prefix apps/governance-console
npm ci --prefix apps/governance-live
npx playwright install chromium
npm run build --prefix apps/governance-live
(
  export COMPOSE_PROJECT_NAME=governance-e2e-local
  export ALERT_SERVICE_URL=http://127.0.0.1:18085
  export AUDIT_SERVICE_URL=http://127.0.0.1:18090
  export INTERNAL_API_TOKEN=governance-e2e-synthetic-internal-token
  export GOVERNANCE_PRINCIPAL=governance-e2e
  export GOVERNANCE_ORIGIN=http://127.0.0.1:3006
  scripts/governance-e2e/start-stack.sh
  node scripts/governance-e2e/review-workflow.mjs
)
```

The isolated test uses synthetic data and its own service names, project, and ports. Port `3006` must be free; stop an existing connected workspace first. The subshell prevents these settings from replacing your development environment. Use a fresh test project or explicitly clean up its previous fixture state. Its cleanup command removes only that test project's resources; preserve any existing development stack.

## Initial implementation evidence — 2026-11-14

The following records preserve the pre-merge checks. The merged baseline runs above supersede their branch/deployment status; artifact links may expire under workflow retention.

Both static and connected production builds and TypeScript checks passed. All six demo model tests, nine connected-adapter tests, and seven gateway tests passed. The seven non-database alert-service package suites and store validation tests passed. Independent review findings about Docker origin handling and in-flight issue switching were fixed and rechecked.

The [backend integration workflow](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/runs/43642475311) passed for commit `f80c286a24ef9d11476904b7d5d864ddf402def3`. It passed the complete alert-service Go test suite with PostgreSQL, both frontend test suites and production builds, and the real-service browser workflow described above. The recorded audit result was `valid: true`, `checkedCount: 2`. Browser checks confirmed persisted acknowledgement and escalation notes, configured actor attribution, history after a backend restart in a fresh mobile browser context, export, idempotent retry/conflict handling, origin rejection, locked controls during a pending save, and an explicit outage state without demo fallback. No uncaught browser JavaScript errors were recorded.

The workflow artifact `governance-review-evidence-f80c286a24ef9d11476904b7d5d864ddf402def3` contains `review-workflow.json`, `service-evidence.json`, the exported history, desktop/mobile screenshots, and service logs (14-day retention). The isolated test stack was removed after verification. This was verification of a development stack in CI, not deployment of a public connected backend.

The [first integration attempt](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/runs/43642322005) failed because container runtime authentication settings leaked into unit-test configuration. The passing commit isolates those settings to the containers without weakening the checks.

The [GitHub Pages deployment](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/actions/runs/43642321941) succeeded for shared-interface commit `9ec0a6eef6bcbb1debcf44a92e2ced2647df8e56`. The [public synthetic demo](https://safetymp.github.io/Financial-Digital-Twin-Compliance/) was separately opened and exercised after deployment, with no browser errors or warnings. The later passing integration commit changes only test environment isolation; its static export also passed. The redesign and integration were subsequently merged into `main`; the current baseline runs are linked above.

The initial local host had no Docker, so service-backed verification ran in GitHub Actions. A local Kafka contract attempt was also blocked by toolchain download restrictions. Subsequent full CI on baseline `4003b94` passed its Kafka contracts, upstream CDC/Flink smoke checks, UI proxy checks, and coverage gates. Those checks are separate from the governance workflow above; production end-user authentication and customer usability validation remain unestablished.

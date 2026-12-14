import { filterIssues, issues, scenarioImpact } from './demo.ts';
import { normalizeEvidence } from './connected.ts';
import { replay, times } from './intraday.ts';
import { defaults, posting, receiptText } from './northstar-case.ts';

type Finding = [string, string];
type Example = [string, ...Finding];
type Links = Record<string, string>;

export type Topic = {
  title: string;
  description: string;
  sources: Links;
  checks: Links;
} & (
  | { mode: 'Browser'; choices: string[]; run: (index: number) => Finding }
  | { mode: 'Local' | 'Integration' | 'Experimental'; examples: Example[] }
);

const ui = 'apps/governance-console/src/';
const lib = ui + 'lib/';
const java = 'jobs/compliance-cep/src/main/java/com/digitaltwin/jobs/cep/';
const tests = java.replace('/main/', '/test/');
const state = 'services/state-service/internal/';
const alerts = 'services/alert-service/internal/';
const audit = 'services/audit-service/internal/';
const sim = 'services/simulation-service/';
const report = 'services/reporting-service/';

export const platforms = {
  'Review tools': {
    payments: {
      title: 'Payment settlement', mode: 'Browser',
      description: 'A $35m receipt arrives at 10:05. Release the customer batch early or reserve cash for the 09:30 margin call. Compare the same eight postings.',
      choices: ['Release early', 'Reserve cash', 'Reserve + $40m line'],
      run(i) {
        const end = replay({ delayed: true, holdBatch: i !== 0, line: i === 2 ? 40 : 0 })[7];
        return ['Margin settles at ' + times[end.settledAt.margin!] + ' · ' + end.missed + ' missed cutoffs',
          'Batch settles at ' + times[end.settledAt.batch!] + '. Peak draw $' + end.peakDraw + 'm. Closing cash $' + end.cash + 'm. Lean checks all twelve plans at build time.'];
      },
      sources: { 'Settlement engine': lib+'intraday.ts', 'Lean reconciliation': 'apps/governance-console/formal/Replay.lean' },
      checks: { 'Priority and credit': lib+'intraday.test.ts', 'Twelve plans': 'apps/governance-console/formal/check-replay.mjs' },
    },
    receipts: {
      title: 'Timed evidence and receipts', mode: 'Browser',
      description: 'The archived inspector encodes worksheet selections in its URL. Test the same 10:05 posting against two review times and a mismatched date. A receipt checksum only identifies a fixture.',
      choices: ['10:00 review', '10:10 review', 'Prior day at 10:10'],
      run(i) {
        const selection = { ...defaults, trial: 'late', period: i === 2 ? 'prior' : 'matched', checkpoint: i ? '10:10' : '10:00' } as const;
        const status = posting(selection);
        return [status.comparable ? 'Comparable' : status.available ? 'Wrong date' : 'Not yet available', receiptText(selection)];
      },
      sources: { 'Posting clock': lib+'northstar-case.ts', 'Inspector': ui+'components/CaseInspector.tsx', 'Receipt set': lib+'northstar-receipts.json' },
      checks: { 'URL and SHA-256 tests': lib+'northstar-case.test.ts', 'Handoff tests': lib+'liquidity-handoff.test.ts' },
    },
    queue: {
      title: 'Issue queue', mode: 'Browser',
      description: 'Run the shared queue filter against six synthetic alerts. The connected workspace pages through service results, loads history and exports only the loaded scope.',
      choices: ['All open', 'Critical only', 'Alder Capital'],
      run(i) {
        const rows = filterIssues(issues, i === 2 ? 'Alder' : '', i === 1 ? 'Critical' : 'All', 'Open', []);
        return [rows.length + ' open · highest priority first', rows.map(row => row.id + ' ' + row.category).join(' · ')];
      },
      sources: { 'Filter and review state': lib+'demo.ts', 'Workspace': ui+'components/Workspace.tsx', 'Connected adapter': lib+'connected.ts' },
      checks: { 'Search and persistence': lib+'demo.test.ts', 'Pagination and outage': lib+'connected.test.ts' },
    },
    sensitivity: {
      title: 'Threshold sensitivity', mode: 'Browser',
      description: 'Reduce one input by 20%. Liquidity has a minimum, while notional exposure and payment counts have upper limits. This isolated scenario model does not run the monitoring job.',
      choices: ['Liquidity', 'Exposure', 'Payments'],
      run(i) {
        const x = scenarioImpact((['Liquidity','Exposure','Payments'] as const)[i], -20);
        return [x.projected.toFixed(2) + ' ' + x.unit + (x.breached ? ' · Breach' : ' · Within threshold'), x.explanation];
      },
      sources: { 'Scenario model': lib+'demo.ts', 'Monitoring inputs': java+'PatternEngine.java' },
      checks: { 'Bounds and direction': lib+'demo.test.ts', 'Java rule cases': tests+'patterns/PatternLogicTest.java' },
    },
    evidence: {
      title: 'Evidence provenance', mode: 'Browser',
      description: 'Pass synthetic service responses through the real connected adapter. Inspect what the reviewer may see. None of these responses verifies the chain.',
      choices: ['Ledger entry', 'Index fallback', 'No reference'],
      run(i) {
        const data = normalizeEvidence({ available: i !== 2, ledgerRecord: !i, message: 'Synthetic response',
          entry: i === 2 ? null : { entryId: 'e1', recordedAt: issues[0].detectedAt, payloadHash: 'example', ...(!i && { payload: { ratio: 0.92 } }) } });
        return [data.evidence[0]?.title ?? 'Evidence unavailable', data.evidence.slice(1).map(row => row.title).join(' · ') ||
          (data.available ? 'Metadata only. No ledger payload.' : 'No record to inspect.')];
      },
      sources: { 'Response adapter': lib+'connected.ts', 'Evidence gateway': 'apps/governance-live/src/lib/gateway.ts' },
      checks: { 'Fallback and invalid responses': lib+'connected.test.ts', 'Gateway tests': 'apps/governance-live/src/lib/gateway.test.ts' },
    },
    handoff: {
      title: 'Handoff replay CLI', mode: 'Local',
      description: 'The Node CLI compares standard input with the exact seven fictional notes. It reconstructs the comparison without accepting connected records. Inspect the test that invokes it.',
      examples: [
        ['Original note', 'Exit 0', 'The conflict note reproduces the input and review, including the withheld estimate.'],
        ['Add one space', 'Exit 1', 'Even a trailing space breaks the exact match. This check cannot authenticate the sender.'],
      ],
      sources: { 'Replay CLI': 'apps/governance-console/scripts/replay-handoff.mjs', 'Original cases': lib+'northstar-correction-packets.ts', 'Review builder': lib+'treasury-review.ts' },
      checks: { 'Subprocess tests': lib+'funding-brief.test.ts', 'Review comparisons': lib+'treasury-review.test.ts' },
    },
  },
  'Event pipeline': {
    state: {
      title: 'Twin state and outbox', mode: 'Integration',
      description: 'Seeded PostgreSQL changes flow through Debezium and Kafka. The state service maps and enriches records, maintains the entity hierarchy and queues versioned twin events for publication.',
      examples: [
        ['First change', 'Persona and outbox row', 'Inspect the transaction that creates the persona and its pending event. Use GET /api/v1/personas on port 8080, then request one by ID.'],
        ['Repeat event', 'No duplicate version', 'Replay the same change key in the store test. A distinct update advances the version.'],
      ],
      sources: { 'CDC mapping': state+'consumer/mapper.go', 'State transaction': state+'store/store.go', 'Outbox publisher': state+'outbox/publisher.go', 'Persona API': state+'api/handlers.go', 'Fixture seed': 'scripts/seed.sh' },
      checks: { 'Store integration': state+'store/store_integration_test.go', 'Publication boundary': state+'outbox/publish_boundary_test.go', 'Pipeline smoke': 'scripts/verify-state-twin-pipeline.sh' },
    },
    contracts: {
      title: 'Kafka and schema contracts', mode: 'Integration',
      description: 'Compare producer and consumer payload fixtures separately from Avro compatibility. Create topics before service startup, register schemas and configure the source connector.',
      examples: [
        ['Event payload', 'Check the envelope', 'Follow the outbox publisher and compare idempotency keys and payload types against the twin event contract.'],
        ['Schema change', 'Check backward compatibility', 'The schema workflow registers baseline subjects and checks candidate envelopes and alert definitions in Schema Registry.'],
      ],
      sources: { 'Topic setup': 'scripts/create-kafka-topics.sh', 'Debezium connector': 'scripts/register-debezium-connector.sh', 'Schema registration': 'scripts/register-schemas.sh', 'Avro envelope': 'schemas/avro/event-envelope.avsc' },
      checks: { 'Producer and consumer fixtures': 'scripts/check-kafka-contracts.sh', 'Compatibility workflow': '.github/workflows/schema-compat.yml' },
    },
    monitoring: {
      title: 'Flink monitoring', mode: 'Local',
      description: 'Java checks hourly payment velocity, currency-adjusted exposure and liquidity. The job also tracks three payments from one originator in ten minutes using event time. Inspect Redis features and the one-minute watermark allowance.',
      examples: [
        ['Exactly ten minutes', 'One pattern alert', 'The inclusive window accepts the third payment at the boundary. Different originators do not share counts.'],
        ['Late third event', 'No pattern completion', 'The event-time test excludes the late payment. In-order and timely out-of-order arrivals can still match.'],
        ['Older twin version', 'No duplicate exposure delta', 'The exposure check skips stale versions so an older balance cannot inflate the change.'],
      ],
      sources: { 'Flink job': java+'ComplianceCepJob.java', 'Feature store': java+'RedisFeatureStore.java', 'Event window': java+'patterns/EventTimeVelocityPattern.java', 'Exposure': java+'patterns/ExposureChecker.java' },
      checks: { 'Window and recovery': tests+'patterns/EventTimeVelocityPatternTest.java', 'Twin rules': tests+'patterns/PatternLogicTest.java', 'Twin watermark': tests+'TwinEventTimeTest.java' },
    },
    alerts: {
      title: 'Alert delivery and retries', mode: 'Local',
      description: 'The Go consumer stores alerts, publishes audit events and broadcasts at /ws/alerts. Alert Console on port 3000 polls the first 50 open alerts every five seconds. Open a rule to follow its evidence reference or acknowledge as operator-dev. Use connected governance for review notes.',
      examples: [
        ['Audit retry', 'Fetch → audit twice → commit twice', 'Both the publisher and the first commit fail once. The runner completes those retries before fetching another message.'],
        ['Malformed alert', 'Fetch → dead letter twice → commit twice', 'The test retries the dead-letter write first. Without a dead-letter destination the bad offset remains uncommitted.'],
      ],
      sources: { 'Kafka runner': alerts+'consumer/consumer.go', 'Lean delivery model': 'services/alert-service/formal/Delivery.lean', 'WebSocket hub': alerts+'hub/hub.go', 'Alert Console': 'apps/alert-console/src/app/page.tsx' },
      checks: { 'Retry traces': alerts+'consumer/delivery_test.go', 'Alert API': alerts+'api/handlers_test.go', 'Stack smoke': 'scripts/smoke-test-phase2.sh' },
    },
  },
  'Decisions and audit': {
    reviews: {
      title: 'Connected governance', mode: 'Integration',
      description: 'On port 3006 use Overview → Evidence → Review. The gateway checks origin and supplies a development reviewer. Opening an Investigation desk item clears queue filters. Export review pack includes only loaded records. Try the offline Investigation queue above.',
      examples: [
        ['Retry same review', 'One history entry', 'Compare concurrent retries with the same request key. Reload after restart and check who recorded the note.'],
        ['Status write fails', 'History rolls back', 'The transaction cannot leave a new history row if it fails to update alert status.'],
        ['Client supplies actor', 'Request rejected', 'The server supplies the configured reviewer. This is a development identity, without end-user authentication.'],
      ],
      sources: { 'Investigation desk': ui+'components/InvestigationDesk.tsx', 'Connected app': 'apps/governance-live/src/app/page.tsx', 'Gateway': 'apps/governance-live/src/lib/gateway.ts', 'Transaction': alerts+'store/reviews.go' },
      checks: { 'Loaded scope': lib+'investigations.test.ts', 'Desk navigation': 'scripts/governance-e2e/investigations.mjs', 'Retries and rollback': alerts+'store/reviews_test.go', 'Origin and actor': 'apps/governance-live/src/lib/gateway.test.ts', 'Restart and history': 'scripts/governance-e2e/review-workflow.mjs' },
    },
    authorization: {
      title: 'Cedar access policies', mode: 'Local',
      description: 'POST /api/v1/evaluate on 8091 verifies a signed token and evaluates resource policies with cedar-go. Change only the role in the high-sensitivity twin-data test for INT-R003. Denials feed the audit publisher.',
      examples: [
        ['No role', 'Deny', 'The engine test expects denial and a populated input hash.'],
        ['Reporter role', 'Allow', 'The same resource and tenant fixture passes when the principal has the Reporter role.'],
      ],
      sources: { 'JWT identity': 'services/cedar-service/internal/auth/jwt.go', 'INT-R003 policy': 'policies/cedar/int-r003.cedar', 'Cedar engine': 'services/cedar-service/internal/engine/engine.go' },
      checks: { 'Role, payment and capital tests': 'services/cedar-service/internal/engine/engine_test.go', 'Denial audit': 'services/cedar-service/internal/api/handlers_test.go' },
    },
    decision: {
      title: 'Zen decision rules', mode: 'Local',
      description: 'On port 8092 list Zen rules at GET /api/v1/rules. POST /api/v1/evaluate checks liquidity, capital, payment or exposure. Compare BASEL-R001 fixtures with the Flink client’s fallback when the decision service is unavailable.',
      examples: [
        ['90% coverage', 'Deny · score 0.95', 'The fixture returns a rationale for falling below the 100% minimum.'],
        ['105% coverage', 'Allow · score 0', 'The same version permits this input. The API tests distinguish denial publication from allowed decisions.'],
        ['Service failure', 'Inline threshold', 'In the Java checker test, a failed remote decision falls back to the local liquidity threshold.'],
      ],
      sources: { 'Zen engine': 'services/decision-service/internal/engine/engine.go', 'Rule fixtures': 'policies/zen/fixtures/basel-r001.json', 'Flink client': java+'DecisionServiceClient.java' },
      checks: { 'Decision fixtures': 'services/decision-service/internal/engine/fixtures_test.go', 'Denial audit': 'services/decision-service/internal/api/handlers_test.go', 'Fallback tests': tests+'patterns/LcrCheckerZenTest.java' },
    },
    audit: {
      title: 'Audit chain verification', mode: 'Local',
      description: 'The audit service links immudb entries and indexes them in PostgreSQL. In Audit Explorer on port 3002, search by rule, open an entry and run Verify chain separately. Test a four-entry chain. A bounded check needs its predecessor even when the reviewer asks for a single entry.',
      examples: [
        ['Check entry 3', 'HTTP 200 · one checked', 'The verifier reads entry 2 as the anchor. Only entry 3 counts toward the requested range.'],
        ['Change entry 2', 'HTTP 409 · broken anchor', 'The altered predecessor fails verification even though it falls outside the requested range.'],
        ['Reverse bounds', 'HTTP 400 · invalid range', 'A request from sequence 4 through 2 fails input validation before a chain result can be reported.'],
      ],
      sources: { 'Audit Explorer': 'apps/audit-explorer/src/app/page.tsx', 'Chain verifier': audit+'chain/chain.go', 'Ledger writes': audit+'immudb/client.go', 'Lean sequence': 'services/audit-service/formal/Sequence.lean', 'Offset rule': 'services/audit-service/formal/Checkpoint.lean' },
      checks: { 'Bounded range cases': audit+'api/verify_range_test.go', 'Append failure': audit+'consumer/handler_test.go', 'Checkpoint tests': audit+'consumer/checkpoint_test.go' },
    },
  },
  'Analysis and operations': {
    graph: {
      title: 'Exposure graph', mode: 'Integration',
      description: 'The graph service loads twin events and instrument changes into Neo4j. In Graph Explorer on port 3003, search institutions by name and filter edges by layer. The paths and centrality APIs are separate. Extended analytics require a seeded graph.',
      examples: [
        ['Connection path', 'Shortest path', 'The graph smoke test selects two nodes and checks the returned node IDs and hop count.'],
        ['Concentration', 'Degree centrality', 'The extended API returns a degree ranking. A connection count does not measure exposure value.'],
      ],
      sources: { 'Graph Explorer': 'apps/graph-explorer/src/app/page.tsx', 'Instrument consumer': 'services/graph-service/internal/consumer/instruments_handler.go', 'Neo4j store': 'services/graph-service/internal/graph/store.go' },
      checks: { 'Institution and instrument tests': 'services/graph-service/internal/consumer/handler_test.go', 'Paths and degree': 'scripts/smoke-test-phase7-graph.sh' },
    },
    simulation: {
      title: 'Stress and contagion', mode: 'Integration',
      description: 'In Simulation Console on port 3004, run ECB Adverse v1 against a seeded graph. Inspect the COREP results and open Audit Explorer. The contagion and effectiveness APIs run separately. The scenario deliberately caps stressed capital. It is a test fixture, not a prediction.',
      examples: [
        ['€50m exposure', 'Stressed CET1 ≤ 6.8%', 'The two-bank fixture gives identical results on replay. The ceiling forces a threshold breach.'],
        ['Empty graph', 'HTTP 503', 'The run endpoint requires graph nodes before it can return stress metrics.'],
        ['Contagion', 'Two affected nodes', 'The experimental breadth-first search starts at A, reaches B and records the origin at hop zero.'],
      ],
      sources: { 'Simulation Console': 'apps/simulation-console/src/app/page.tsx', 'Scenario': sim+'simulation_service/scenario.py', 'Run API': sim+'simulation_service/main.py', 'Contagion': sim+'simulation_service/contagion.py' },
      checks: { 'Scenario replay': sim+'tests/test_scenario.py', 'Hop tests': sim+'tests/test_phase7.py', 'Stack smoke': 'scripts/smoke-test-phase4.sh' },
    },
    proposals: {
      title: 'Detection and proposals', mode: 'Experimental',
      description: 'Replay seeded breaches against a fixed rule set, or inspect the draft-policy CLI. POST /api/v1/effectiveness/replay uses server fixtures. POST /api/v1/contagion/run accepts a seed and hop bound. Sample Cedar proposals never enter the active policy directory.',
      examples: [
        ['Three monitors', '4 detected · 1 missed', 'The effectiveness test uses INT-M001, INT-M002 and BASEL-M001. It measures these five examples only.'],
        ['Draft policies', 'One parses · one fails', 'The shell check copies two known stubs and checks their syntax. It does not derive policy from regulations.'],
      ],
      sources: { 'Replay model': sim+'simulation_service/effectiveness.py', 'Breach data': 'fixtures/phase7/breaches.json', 'Proposal script': 'scripts/phase7/reg2policy.sh', 'Cedar parser': 'services/cedar-service/cmd/checkparse/main.go' },
      checks: { 'Effectiveness': sim+'tests/test_phase7.py', 'Fixture selection': sim+'tests/test_effectiveness_route.py', 'Proposal smoke': 'scripts/smoke-test-phase7-reg2policy.sh' },
    },
    reporting: {
      title: 'Reporting fixtures', mode: 'Experimental',
      description: 'In Report Console on port 3005 choose a taxonomy, generate sample XML, validate it and inspect any errors before submission. The service stores metadata in PostgreSQL and can link a locked MinIO object to an audit event. The default single-drive setup cannot satisfy the submit check. No filing occurs.',
      examples: [
        ['FINREP', 'Reject a non-decimal fact', 'The pinned taxonomy namespace and XSD constrain the cash, loan and deposit facts.'],
        ['AnaCredit', 'Reject an empty data set', 'The fixture checks the SDMX generic envelope and observations. This is not a complete submission schema.'],
        ['DORA', 'Reject an unnamed asset', 'The ICT asset fixture must satisfy its schema. A matching local tag name alone is insufficient.'],
      ],
      sources: { 'Report Console': 'apps/report-console/src/app/page.tsx', 'Generators': report+'reporting_service/generators.py', 'Validation': report+'reporting_service/validate.py', 'Object storage': report+'reporting_service/storage.py' },
      checks: { 'Schema tests': report+'tests/test_generators.py', 'Lifecycle and lock': 'scripts/smoke-test-phase5.sh' },
    },
    operations: {
      title: 'Access and observability', mode: 'Experimental',
      description: 'A separate Compose overlay connects Keycloak, the OIDC proxy, nginx TLS and OpenTelemetry. The base stack exposes monitoring through Prometheus and Grafana. The overlay does not authenticate the governance workspace.',
      examples: [
        ['No session', 'HTTP 401', 'The edge smoke test expects the reporting taxonomy request to fail without a token.'],
        ['Development token', 'HTTP 200', 'The same taxonomy request succeeds with the test identity. Verify TLS and trace routing separately.'],
      ],
      sources: { 'Edge proxy': 'services/oidc-edge/oidc_edge/main.py', 'Overlay': 'docker-compose.hardening.yml', 'Development stack': 'docker-compose.dev.yml', 'Load probe': 'scripts/load-profile/run-ci-sized.sh' },
      checks: { 'OIDC smoke': 'scripts/smoke-test-phase6-oidc.sh', 'Hardening checks': 'scripts/smoke-test-phase6-harden.sh' },
    },
    delivery: {
      title: 'Build and deployment', mode: 'Integration',
      description: 'The static Pages build checks Lean models and the published index. Connected review tests start at Kafka alert input. Full CI separately seeds the pipeline and builds five diagnostic consoles using the shared shell.',
      examples: [
        ['Browser build', 'Static export', 'Inspect the metadata checks, keyboard walkthrough and source-link tests. No running backend is needed.'],
        ['Service build', 'Separate stack checks', 'Compare the proxy smoke tests with the connected review script. Neither alone covers upstream ingestion.'],
        ['Deployment', 'Tagged images', 'Inspect the container workflow and Compose deployment script for prerequisites. Shipping an image does not qualify production readiness.'],
      ],
      sources: { 'Console shell': 'packages/console-shell/src/AppShell.tsx', 'Pages': '.github/workflows/governance-pages.yml', 'Image workflow': '.github/workflows/docker-publish.yml', 'Deployment CLI': 'scripts/deploy-stack.sh' },
      checks: { 'Full CI': '.github/workflows/ci.yml', 'Proxy smoke': 'scripts/smoke-ui-proxies.sh', 'Connected review': '.github/workflows/governance-integration.yml', 'Browser walkthrough': 'scripts/check-liquidity-correction-demo.mjs' },
    },
  },
} satisfies Record<string, Record<string, Topic>>;

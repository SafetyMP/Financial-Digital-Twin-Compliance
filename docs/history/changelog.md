# Changelog

All notable changes to this open-source project are documented here.

Release tags (`v*.*.*`) publish the images configured in the Docker publishing workflow and create a GitHub Release. Historical entries describe their release snapshot, not current product scope. See [docs/deployment.md](../deployment.md) and [public roadmap](../product/roadmap.md) for deploy scope.

Format loosely follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.3.0] — 2026-12-13

- Compare conflicting updates on the CFO desk. Replay the exported handoff locally to check which forecast the reviewer could use.
- Find operating guides, developer references and historical notes in the [documentation directory](../README.md).

### Earlier governance workspace changes

- Introduced Northstar’s funding decision with the original figures and the cost of getting the decision wrong. The separate dollar exercise now opens with the payments desk’s timing decision.
- Reoriented the product around governance professionals at financial institutions: a unified issue queue, contextual summaries, evidence inspection, acknowledgement/escalation, notes, review history, and exports.
- Published a synthetic GitHub Pages demo with browser-local reviews, twin exploration, and a sensitivity scenario lab.
- Added a connected development workspace sharing the interface, with server-side alert/audit integration, transactional PostgreSQL review history, actor attribution, idempotent retry handling, and explicit ledger-chain checks. Configured reviewer identity is development-only; review history is separate from the immudb evidence ledger.
- Added real-service browser integration checks for evidence, reviews, restart persistence, fresh-browser history, exports, origin rejection, and backend outages.
- Aligned repository entry points, community templates, and contribution guidance with the governance workflow while retaining historical implementation records.
- Fixed full-stack CI startup ordering by creating Kafka topics before consumers join their groups.
- Bundled licensed IBM Plex Sans assets for the engineering consoles to remove the build-time Google Fonts URL dependency.

### Earlier engineering additions

These retained implementation notes describe the earlier reference-stack work. Current product scope and priorities are in [README](../../README.md) and [ROADMAP](../product/roadmap.md).

- **CECT r1 (Phase 5–7)** — reporting, hardening overlay, and cutting-edge leapfrog capabilities (corporate program `cect` revision 1, user-approved)
- Reporting Service: local-name XML for FINREP F01, AnaCredit Table 2, and the DORA ICT register. Not an XBRL or SDMX filing. The service requests MinIO object lock; Compose runs one drive, so that lock cannot complete. Report Console lifecycle
- Hardening: Keycloak, `oidc-edge`, nginx `tls-edge`, and Jaeger all-in-one with OTLP enabled. DR runbooks cover Kafka, Flink, and immudb. See [docs/reference/explainability.md](../reference/explainability.md)
- Phase 7: control-effectiveness twin, contagion→audit (on-demand), reg→policy proposal CI (no auto-deploy), graph path/centrality APIs
- Site harness wrappers: `./scripts/harness/verify.sh`, `./scripts/harness/adversarial.sh`, `./scripts/check-cutting-edge-claims.sh`
- ADRs 011–013 and phase5–7 implementation specs
- `docs/history/evidence/cutting-edge-claims-allowed.marker` authorizing README/ROADMAP cutting-edge positioning after gate PASS + user approval

### Changed

- Security alert patch: PyJWT 2.13.0, kafka-python 2.3.2, lxml 6.1.0, pytest 9.0.3, grpc 1.83.1, moby/go-archive 0.3.0, nanoid 3.3.18, postcss 8.5.26; pin oidc-edge/reporting-service images to `python:3.11-slim` digest; cap audit-chain concat allocation to close CodeQL overflow
- Dependency refresh: Next.js 15.5.24 (alert-console, audit-explorer), @types/node 26.4.0, jackson-bom 2.22.2, junit-jupiter 6.1.3, testcontainers-go 0.44.0; GitHub Actions pinned to immutable SHAs (CodeQL 4.37.9, setup-buildx 4.3.0, setup-java 6.0.0)
- Public README / ROADMAP / github-setup metadata aligned with Phase 5–7 delivery
- `docker-compose.dev.yml` wires reporting-service and related deps; hardening via `docker-compose.hardening.yml`
- Graph Service path/centrality endpoints for Phase 7 analytics

## [0.1.0] — 2026-06-29

Historical release record. References to “Flink CEP” below retain the original release wording; the current job is per-record Flink streaming without the `flink-cep` artifact. See [README](../../README.md) for current scope.

First semver release: Phase 1–3 local stack, GHCR deploy for eight application images, and Phase 3b Decision Service hot path for Flink CEP.

### Added

- GHCR publish and deploy stack for Phase 3 (`audit-service`, `cedar-service`, `decision-service`, `audit-explorer`)
- Public [roadmap](../product/roadmap.md) and [.github/SUPPORT.md](../../.github/SUPPORT.md)
- Policy & audit stack: Cedar Service, Decision Service (Zen), Audit Service (immudb), Audit Explorer UI
- Phase 3b: Flink CEP calls Decision Service for INT-M001, INT-M002, and BASEL-M001 when `CEP_DECISION_SERVICE_URL` is set
- Agent git worktrees, dependency waves, and `./scripts/demo-agent-workflows.sh`
- `./scripts/smoke-test-phase3.sh`, `./scripts/run-policy-ci.sh`, `./scripts/verify-audit-chain.sh`
- Repo-local `scripts/agent-worktree/config.py` for CI (dependency-wave validation)

### Changed

- Flink CEP job and Compose runtime aligned to **Apache Flink 1.20.5** (`flink:1.20-java17`, kafka connector `3.4.0-1.20`)
- Next.js **14.2.35** and TypeScript **5.9.3** on alert-console and audit-explorer
- README and CONTRIBUTING lead with product capabilities
- CI runs full Phase 1–3 smoke on every PR
- Dependabot ignores semver-major npm and Maven bumps (coordinate upgrades manually)
- Restored [release.yml](../../.github/workflows/release.yml) workflow

## History on `main`

Capability milestones (internal phase specs remain under `docs/phase*-implementation-spec.md`):

| Milestone | Highlights |
|-----------|------------|
| Ingestion & twin | Debezium CDC, State Service, outbox, persona API |
| Monitoring | Per-record Flink streaming job, Alert Service, alert console, Grafana |
| Policy & audit | Cedar + Zen, immudb ledger, Audit Explorer, `evidenceRef` |

## Cutting a release

1. Move `[Unreleased]` items to `## [x.y.z] — YYYY-MM-DD`
2. Tag `vX.Y.Z` and push — triggers [release.yml](../../.github/workflows/release.yml) and [docker-publish.yml](../../.github/workflows/docker-publish.yml)
3. Validate deploy with tagged images (see [docs/deployment.md](../deployment.md#release-validation))

Previous tags: [GitHub Releases](https://github.com/SafetyMP/Financial-Digital-Twin-Compliance/releases).

# Phase 7 Implementation Spec (CECT)

> Historical engineering specification. Original targets and status labels are retained; use the [product vision](../product/vision.md) and [current capability map](../reference/phase-journeys.md) for present scope and verification.

**Status**: Planning → implementation under CECT site delivery  
**Authority**: [ADR-013](../adr/013-phase7-cutting-edge-foundation.md) + corporate acceptance `AC-B-P7-*`

## Scope

- Control-effectiveness twin replay + audit evidenceRef
- Continuous/agentic contagion → audit (keep Phase 4 deterministic path)
- Reg→policy proposal stubs with CI reject/accept (no auto-deploy)
- Graph path + centrality APIs + claim lint

## Depends on

Tranche A regression green (Phase 1–4 smokes) before cutting-edge claims.

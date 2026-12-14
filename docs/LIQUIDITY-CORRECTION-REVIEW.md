# The funding brief after a correction

## Brief the CFO

[Open the funding desk](https://safetymp.github.io/Financial-Digital-Twin-Compliance/). At 10:00, €100m in projected net outflows exceeded €92m of liquid assets by €8m. Borrowing too much costs interest. Acting on too small a forecast could leave payments uncovered. You are the independent reviewer checking the estimate before the CFO acts.

Choose a gap or withhold the figure. Compare your decision with the latest file alone. Then switch between the two times and the hypothetical replacement.

| Source record | Latest file alone | What the reviewer can support |
| --- | --- | --- |
| 10:05 update | €0m | €92m in outflows matches available assets. Keep the original alert and reopen the review. |
| 10:07 update | €18m | Withhold the revised figure. Both files claim to replace the original. Treasury must resolve the conflict. |
| What if the second file replaced the first? | €18m | The sequence now supports €110m in outflows, a projected €18m gap. Reopen the review. |

The last two cases differ by one predecessor ID. The desk runs the [same comparison](../apps/governance-console/src/lib/treasury-review.ts) as the connected workspace. Inspect the handoff to see both timestamps and the next owner. The download contains the model’s recommendation and source records. It neither sends a message nor records your practice answer.

The amounts describe a fictional exposure. To evaluate this workflow, ask a second reviewer to reconstruct the decision using each of two methods, the existing spreadsheet and the exported handoff. Measure any unsupported estimates and time to recover the meeting record. This project has no measured savings from that comparison.

## Where the project fits

[Bank ALM & Liquidity Risk Engine](https://github.com/kunalsingh-finance/bank-alm-risk-engine) models cash flows and stress scenarios. [OpenMetadata](https://github.com/open-metadata/OpenMetadata/blob/main/openmetadata-spec/src/main/resources/json/schema/tests/testCaseResolutionStatus.json) tracks data quality incidents and their resolution. A risk team could use either upstream. This project focuses on reconciling an incoming schedule against the record of a particular funding meeting.

| Public comparison | What it changed |
| --- | --- |
| FINOS Open Reg Tech publishes a code implementation of the **US** liquidity coverage ratio.[1] | Do not present a synthetic EUR exercise as another implementation of regulation or claim regulatory equivalence. |
| Liquidity Stress Lab documents internal scenarios and regulatory calculators on the same synthetic data.[2] | Use the existing Northstar arithmetic rather than adding another collection of stress knobs. The job here is deciding which source revision the reviewer can rely on after the meeting. |
| OpenLineage supplies an extensible metadata model for jobs, runs and datasets.[3] | Do not build a lineage platform. Use explicit source IDs, scope, receipt times and predecessor links in the reviewer brief. No connector or verified lineage is implied. |

These sources describe other workflows. They are not a peer-runtime benchmark or a claim that those projects could not implement the same review.

## Training archive

Older bookmarks open a separate set of records. **Back to CFO briefing** returns to a fresh sheet.

[Open the packet exercise](https://safetymp.github.io/Financial-Digital-Twin-Compliance/#correction-brief). This separate exercise compares the 10:00 meeting record with a 10:10 follow-up.

1. **Read the packet.** Start from the CFO’s question. See what was available by 10:00, then inspect one incoming Treasury packet.
2. **Make the call.** Choose whether to keep the alert and reopen the review, request evidence, leave the existing review in place, or try replacing the alert.
3. **Check the brief.** Compare the two time cutoffs, read why the choice does or does not fit the evidence, and download the draft. Open underlying records on demand or try another packet without carrying over a previous answer.

The visible step, immediate feedback and reversible choices apply usability heuristics.[4] The sequence uses the idea of presenting a task in logical steps, not the GOV.UK component or a claim of endorsement.[5] The technical guide and USD payments desk remain available without requiring completion. The earlier sensitivity worksheet is separate from the correction review and does not change the evidence used by it.

| Packet | Meeting record | Supported follow-up |
| --- | --- | --- |
| One valid correction | €92m assets / €100m outflows: 92% | €92m outflows gives 100%, at the monitoring line. Preserve the meeting record; reopen the review. |
| Competing corrections | Same original 92% | Two versions claim the same predecessor. No supported revised estimate. Ask Treasury for a single substantiated version. |
| Another legal entity | Same original 92% | The other entity’s schedule cannot replace Northstar Bank’s. Keep the existing review. |
| Same value, new revision | Same original 92% | The 92% figure remains, but the source changed. Reopen the review on the new source version. |

The TypeScript evaluator uses an exact entity, currency, position date and horizon, then admits only versions already recorded by the relevant cutoff. It rejects ambiguous visible chains and inputs such as a zero outflow denominator. “Recorded at” is the fictional arrival time; “as of” is the date of the financial position. Neither is source authentication. The Lean model checks the simplified 100% boundary for qualified inputs; the demo build verifies its generated classifier. TypeScript tests exercise record qualification and revision selection. This is not production monitoring, a funding approval, or a regulatory conclusion. The exercise does not write a review, change the audit ledger, or contact Treasury.

## Pass the file to a second reviewer

The [exercise](https://safetymp.github.io/Financial-Digital-Twin-Compliance/#correction-brief) starts with the independent risk reviewer and ends with the recipient of the briefing. After checking the recommendation, try the source selection as the recipient. Compare the same-value and different-entity packets. Both show 92% at follow-up, but only one supports using OUT-14-v2. When two updates claim the same original, neither replaces it in the brief.

On the CFO desk, open **Inspect and download the handoff**. In the correction exercise, open **Trace each source** and choose **Download handoff JSON**. The download includes the fictional records and the recommended action, regardless of which answer you tried. Replay the received file from the repository root with Node 22.

```sh
node --experimental-strip-types apps/governance-console/scripts/replay-handoff.mjs < ~/Downloads/northstar-handoff.json
```

The command accepts only byte-for-byte matches to the three CFO desk downloads and the four correction exercise downloads. It prints the recomputed meeting and follow-up records. For competing schedules, check that the follow-up has no outflow amount and that the Treasury analyst is asked for a supported schedule. A match establishes which example was received. It cannot establish authenticity or whether the recipient acted on the recommendation.

The [connected development workflow](governance-integration.md#compare-treasury-schedules) uses the same comparison with reviewer-entered evidence on the selected alert. It cannot import this fictional exercise or treat it as a saved decision.

## What would establish value?

Compare against a competent versioned spreadsheet or ticket template with the same source IDs, receipt times, original/current fields and exception owner. Give people the same unseen scenarios, including same-value corrections and conflicting records. Measure unsupported updated numbers, overwritten meeting history, time to a usable brief and follow-up ownership. For the demo, ask Treasury and risk stakeholders to complete it uncoached and explain **why the CFO can or cannot use the update**, in their own words. Keep the walkthrough only if it makes that explanation clearer or quicker without hiding important constraints. No stakeholder study or operational pilot has run.

## Sources

[1] https://github.com/finos/open-reg-tech-us-lcr/blob/4fdc68d7b3d8e6735596f1898cbb9df4c1157f51/README.md — finos/open-reg-tech-us-lcr: lcr
    > "Welcome to the Open Reg Tech implementation of the US Liquidity Coverage Ratio (LCR)."
[2] https://github.com/nmadagi/liquidity-stress-lab/blob/8085bd433c627b400b874848dd5d74262568dd60/README.md — nmadagi/liquidity-stress-lab: stress
    > "LCR/NSFR calculators running off the same data so the internal and regulatory views can be reconciled side by side."
[3] https://github.com/openlineage/OpenLineage/blob/346b2c004f77b6505ea098b97b0943f204d7f355/README.md — openlineage/OpenLineage: lineage
    > "It defines a generic model of run, job, and dataset entities identified using consistent naming strategies."
[4] https://www.nngroup.com/articles/ten-usability-heuristics — Nielsen Norman Group: Ten usability heuristics
    > "The design should always keep users informed about what is going on, through appropriate feedback within a reasonable amount of time."
[5] https://design-system.service.gov.uk/patterns/step-by-step-navigation — GOV.UK Design System: Step by step navigation
    > "The step by step navigation pattern presents an end to end journey in logical steps, with links to content that helps users complete each step."

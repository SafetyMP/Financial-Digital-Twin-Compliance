import { compareLiquidityReviews, type LiquidityRecord } from './liquidity-correction.ts';
import { correctionPackets, meetingCutoff, openingRecords } from './northstar-correction-packets.ts';
import { treasuryReview } from './treasury-review.ts';

export type Scenario = 'conflict' | 'single' | 'successor';

/** Same bank and position throughout. The last scenario changes just one source link. */
export function fundingBrief(scenario: Scenario) {
  const [assets, original] = openingRecords;
  const [first, last] = correctionPackets.conflict.records;
  const arrivals = scenario === 'single' ? [first] : [first, {
    ...last, supersedes: scenario === 'successor' ? first.id : last.supersedes,
  }];
  const latest = arrivals[arrivals.length - 1];
  const handoff = treasuryReview({ id: 'GOV-1042', rule: 'BASEL-M001', entity: assets.entity }, {
    asOf: assets.asOf, currency: assets.currency, meeting: meetingCutoff, followUp: latest.recordedAt,
    assets, original, arrivals: arrivals.map(row => ({ ...row, supersedes: row.supersedes! })),
  }, 'exercise');
  const gap = (outflows: number) => Math.max(0, outflows - assets.amount);
  const supported = handoff.review.followUp.outflows;
  return {
    handoff, latest,
    originalGap: gap(original.amount),
    lastFileGap: gap(latest.amount),
    supportedGap: supported ? gap(supported.amount) : null,
  };
}

/** Compare an illustrative funding amount with every still-possible gap.
 * Conflicting revisions are alternatives, never an estimate to publish. */
export function fundingOutcomes(brief: ReturnType<typeof fundingBrief>, funding: number) {
  const { assets, arrivals } = brief.handoff.data.input;
  const outcomes = brief.supportedGap === null ? arrivals.map(row => ({
    time: row.recordedAt.slice(11, 16), gap: Math.max(0, row.amount - assets.amount),
  })) : [{ time: brief.latest.recordedAt.slice(11, 16), gap: brief.supportedGap }];
  return outcomes.map(row => ({
    ...row, uncovered: Math.max(0, row.gap - funding), unused: Math.max(0, funding - row.gap),
  }));
}

export function pilotValue(reviews: number, minutes: number) {
  const annualReviews = reviews * 12;
  const cost = 12000;
  const rate = 60;
  return {
    breakEven: cost * 60 / (annualReviews * rate),
    netCapacity: annualReviews * minutes / 60 * rate - cost,
  };
}

/** Replay exactly this exercise's source set with a different time boundary. */
export function replayCutoff(brief: ReturnType<typeof fundingBrief>, cutoff: string) {
  const { scope } = brief.handoff.review;
  const { assets, original, arrivals, meeting } = brief.handoff.data.input;
  const records: LiquidityRecord[] = [
    { ...scope, ...assets, kind: 'assets', supersedes: null },
    { ...scope, ...original, kind: 'outflows', supersedes: null },
    ...arrivals.map(row => ({ ...scope, ...row, kind: 'outflows' as const })),
  ];
  const { followUp } = compareLiquidityReviews(scope, meeting, cutoff, records);
  return { followUp, records };
}

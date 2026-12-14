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

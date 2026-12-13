import { treasuryReview } from './treasury-review.ts';
import { compareLiquidityReviews, type LiquidityRecord } from './liquidity-correction.ts';

const scope = { entity: 'Northstar Bank', currency: 'EUR', asOf: '2026-11-14', horizonDays: 30 } as const;
export const meetingCutoff = '2026-11-14T10:00:00.000Z';
export const reviewCutoff = '2026-11-14T10:10:00.000Z';
export const openingRecords: readonly LiquidityRecord[] = [
  { ...scope, kind: 'assets', id: 'ASSET-14-v1', supersedes: null, recordedAt: '2026-11-14T09:35:00.000Z', amount: 92 },
  { ...scope, kind: 'outflows', id: 'OUT-14-v1', supersedes: null, recordedAt: '2026-11-14T09:40:00.000Z', amount: 100 },
];
const revision: LiquidityRecord = {
  ...scope, kind: 'outflows', id: 'OUT-14-v2', supersedes: 'OUT-14-v1', recordedAt: '2026-11-14T10:05:00.000Z', amount: 92,
};
export const correctionPackets = {
  correction: { label: 'One revised schedule arrives', records: [revision] },
  conflict: { label: 'Two schedules arrive', records: [revision, { ...revision, id: 'OUT-14-v2B', amount: 110, recordedAt: '2026-11-14T10:07:00.000Z' }] },
  'other-entity': { label: 'A group company sends an update', records: [{ ...revision, entity: 'Northstar Leasing' }] },
  'same-amount': { label: 'Treasury resends the schedule', records: [{ ...revision, amount: 100 }] },
} as const;
export type CorrectionPacket = keyof typeof correctionPackets;

export function reviewPacket(packet: CorrectionPacket) {
  return compareLiquidityReviews(scope, meetingCutoff, reviewCutoff, [...openingRecords, ...correctionPackets[packet].records]);
}

export const recommendations = {
  'reopen-review': { title: 'Reopen the review', owner: 'Independent liquidity risk', next: 'Review the new schedule and update the funding lead. Do not rewrite the 10:00 meeting record.' },
  'request-evidence': { title: 'No supported update', owner: 'Treasury analyst', next: 'Resolve the competing revisions and send one supported schedule. The funding lead should not rely on a new number yet.' },
  'no-revision': { title: 'Keep the existing review', owner: 'Independent liquidity risk', next: 'Keep the 10:00 review for Northstar Bank. Do not substitute another entity’s schedule.' },
} as const;

export function percentText(value: number | null) {
  return value === null ? 'No supported estimate' : `${value.toLocaleString('en-IE', { maximumFractionDigits: 1 })}%`;
}

export function formatCorrectionBrief(packet: CorrectionPacket) {
  const review = reviewPacket(packet);
  const next = recommendations[review.disposition];
  const line = (row: typeof review.meeting) => {
    const sources = [row.assets, row.outflows].flatMap(record => record ? [`${record.id} (€${record.amount}m; received ${record.recordedAt.slice(11, 16)} UTC)`] : []);
    return `${row.cutoff.slice(11, 16)} UTC: ${percentText(row.coveragePercent)} — ${sources.join('; ')}${row.outflowProblem ? `; outflows: ${row.outflowProblem}` : ''}`;
  };
  return [
    'SYNTHETIC · Northstar Bank · GOV-1042 · Draft briefing note',
    `${review.scope.asOf} position · ${review.scope.currency} · ${review.scope.horizonDays}-day outflows`,
    `At the original meeting, ${line(review.meeting)}`,
    `At the follow-up, ${line(review.followUp)}`,
    `Next owner: ${next.owner} — ${next.next}`,
    'Not a funding instruction, regulatory determination, or alert closure. Nothing was sent.',
    '',
  ].join('\n');
}

export function exerciseHandoff(packet: CorrectionPacket) {
  return treasuryReview({ id: 'GOV-1042', entity: scope.entity, rule: 'BASEL-M001' }, {
    asOf: scope.asOf, currency: scope.currency, meeting: meetingCutoff, followUp: reviewCutoff,
    assets: openingRecords[0], original: openingRecords[1],
    arrivals: correctionPackets[packet].records.map(row => ({ ...row, supersedes: row.supersedes! })),
  }, 'exercise');
}

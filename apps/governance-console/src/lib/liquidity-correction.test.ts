import assert from 'node:assert/strict';
import test from 'node:test';
import { compareLiquidityReviews, type LiquidityRecord } from './liquidity-correction.ts';

const scope = { entity: 'Northstar Bank', currency: 'EUR', asOf: '2026-11-14', horizonDays: 30 };
const before = '2026-11-14T10:00:00.000Z';
const after = '2026-11-14T10:10:00.000Z';
const opening: LiquidityRecord[] = [
  { ...scope, kind: 'assets', id: 'A1', supersedes: null, recordedAt: '2026-11-14T09:40:00.000Z', amount: 92 },
  { ...scope, kind: 'outflows', id: 'O1', supersedes: null, recordedAt: '2026-11-14T09:50:00.000Z', amount: 100 },
];
const correction: LiquidityRecord = {
  ...scope, kind: 'outflows', id: 'O2', supersedes: 'O1', recordedAt: '2026-11-14T10:05:00.000Z', amount: 92,
};
const review = (...extras: LiquidityRecord[]) => compareLiquidityReviews(scope, before, after, [...opening, ...extras]);

test('keeps the original below-line finding when a later correction reaches the line', () => {
  const result = review(correction);
  assert.equal(result.meeting.finding, 'below-line');
  assert.equal(result.meeting.outflows?.id, 'O1');
  assert.equal(result.followUp.finding, 'at-or-above');
  assert.equal(result.followUp.outflows?.id, 'O2');
  assert.equal(result.disposition, 'reopen-review');
});

test('renews review even when a scoped correction leaves the reported ratio unchanged', () => {
  const result = review({ ...correction, amount: 100 });
  assert.equal(result.followUp.coveragePercent, result.meeting.coveragePercent);
  assert.equal(result.disposition, 'reopen-review');
});

test('ignores corrections to another entity, currency, day or horizon', () => {
  const result = review(
    { ...correction, entity: 'Northstar Leasing' }, { ...correction, currency: 'USD' },
    { ...correction, asOf: '2026-11-13' }, { ...correction, horizonDays: 60 },
  );
  assert.equal(result.followUp.outflows?.id, 'O1');
  assert.equal(result.disposition, 'no-revision');
});

test('keeps the original finding while competing or unlinked revisions halt the update', () => {
  const contested = review(correction, { ...correction, id: 'O3', amount: 110, recordedAt: '2026-11-14T10:06:00.000Z' });
  assert.equal(contested.meeting.finding, 'below-line');
  assert.equal(contested.followUp.finding, 'needs-evidence');
  assert.equal(contested.followUp.coveragePercent, null);
  assert.equal(contested.followUp.outflowProblem, 'conflicting-revisions');
  assert.equal(contested.disposition, 'request-evidence');
  assert.equal(review({ ...correction, supersedes: 'missing' }).followUp.outflowProblem, 'conflicting-revisions');
});

test('includes arrival exactly at cutoff, never earlier, and rejects inverted clocks', () => {
  const atBoundary = review({ ...correction, recordedAt: after });
  assert.equal(atBoundary.meeting.outflows?.id, 'O1');
  assert.equal(atBoundary.followUp.outflows?.id, 'O2');
  assert.equal(review({ ...correction, recordedAt: '2026-11-14T10:11:00.000Z' }).disposition, 'no-revision');
  assert.throws(() => compareLiquidityReviews(scope, after, before, opening), /ordered/);
});

test('does not calculate a ratio on a missing, zero, duplicated or out-of-order denominator', () => {
  assert.equal(compareLiquidityReviews(scope, before, after, [opening[0]]).followUp.outflowProblem, 'missing');
  assert.equal(review({ ...correction, amount: 0 }).followUp.outflowProblem, 'invalid');
  assert.equal(review({ ...correction, id: 'O1' }).followUp.outflowProblem, 'invalid');
  assert.equal(review({ ...correction, recordedAt: '2026-11-14T09:50:00.000Z' }).followUp.outflowProblem, 'conflicting-revisions');
});

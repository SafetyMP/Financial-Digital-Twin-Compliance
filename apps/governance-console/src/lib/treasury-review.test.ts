import assert from 'node:assert/strict';
import test from 'node:test';
import { exerciseHandoff, reviewPacket, type CorrectionPacket } from './northstar-correction-packets.ts';
import { readTreasuryNote, treasuryReview } from './treasury-review.ts';

const alert = { rule: 'BASEL-M001', entity: 'Northstar Bank', id: '952d7144-163b-4139-8a1a-69564a418405' };
const compare = (packet: CorrectionPacket) => treasuryReview(alert, exerciseHandoff(packet).data.input, 'reviewer');
for (const [packet, selected] of [
  ['correction', 'OUT-14-v2'], ['same-amount', 'OUT-14-v2'], ['other-entity', 'OUT-14-v1'], ['conflict', null],
] as const) {
  test(packet + ' retains the exact sources through an alert-bound review note', () => {
    const exercise = exerciseHandoff(packet);
    assert.deepEqual(exercise.review, reviewPacket(packet));
    assert.equal(exercise.review.followUp.outflows?.id ?? null, selected);
    const saved = compare(packet);
    assert.deepEqual(readTreasuryNote(alert, saved.note), saved);
    assert.equal(saved.review.meeting.outflows?.id, 'OUT-14-v1');
    assert.equal(saved.data.owner, selected ? 'Independent liquidity risk' : 'Treasury analyst');
    assert.equal(readTreasuryNote(exercise.data.alert, exercise.note), null);
  });
}

test('review history never elevates a plain note or changed metadata to a comparison', () => {
  const { note, data } = compare('correction');
  for (const changed of [
    '', 'ordinary text', note.slice(0, -1), note.replace('Reopen', 'Close'),
    note.replace('"source":', '"source":"exercise","source":'),
    JSON.stringify({ ...data, reviewedBy: 'not supplied by service' }),
    JSON.stringify({ ...data, input: null }),
  ]) assert.equal(readTreasuryNote(alert, changed), null);
  for (const changed of [{id: 'other'}, {entity:'Other'}, {rule:'INT-M002'}]) {
    assert.equal(readTreasuryNote({ ...alert, ...changed }, note), null);
  }
});

test('rejects ambiguous input and times outside the evidence windows', () => {
  const { input } = compare('correction').data;
  for (const changed of [
    { meeting: input.followUp }, { asOf: '2026-02-30' }, { asOf: '2099-01-30' }, { asOf: '0000-01-01' }, { currency: 'bad' },
    { assets: { ...input.assets, amount: -1 } }, { original: { ...input.original, amount: 0 } },
    { assets: { ...input.assets, recordedAt: input.followUp } }, { arrivals: [] },
  ]) assert.throws(() => treasuryReview(alert, { ...input, ...changed }, 'reviewer'));
  for (const changed of [
    { id: input.assets.id }, { amount: 0 }, { amount: 1.1 }, { amount: '5' }, { amount: 1e9 },
    { recordedAt: input.meeting }, { recordedAt: '2026-11-14T10:10:00.001Z' },
    { entity: 'Northstar Bank\u200b' }, { entity: 'northstar bank' }, { entity: 'Northstar  Bank' }, { entity: ' ' }, { entity: 'Bank\nOther' }, { id: '../invalid' },
  ]) {
    const arrivals = [{ ...input.arrivals[0], ...changed }];
    assert.throws(() => treasuryReview(alert, { ...input, arrivals } as typeof input, 'reviewer'));
  }
});

test('linked updates follow receipt order at the cutoff, a fork or gap withholds the update', () => {
  const { input } = compare('conflict').data;
  const [first, second] = input.arrivals;
  const arrivals = [{ ...second, supersedes: first.id, recordedAt: input.followUp }, first];
  const ordered = treasuryReview(alert, { ...input, arrivals }, 'reviewer');
  assert.equal(ordered.review.followUp.outflows?.id, second.id);
  for (const rows of [[{ ...first, supersedes: 'MISSING' }], [second, first]]) {
    const held = treasuryReview(alert, { ...input, arrivals: rows }, 'reviewer');
    assert.equal(held.review.followUp.coveragePercent, null);
    assert.equal(held.review.disposition, 'request-evidence');
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { appendInvestigation, inspectObservation, investigationReplay } from './investigation-replay.ts';
import { readTreasuryNote } from './treasury-review.ts';

test('three loaded alerts distinguish linked, index-only and absent evidence', () => {
  const { alerts, groups } = investigationReplay([]);
  assert.deepEqual(groups['Missing reference'].map(row => row.issue.id), ['GOV-1041']);
  assert.deepEqual(groups['Treasury schedules'].map(row => row.issue.id), ['GOV-1042']);
  assert.deepEqual(alerts.map(issue => inspectObservation(issue.id).evidence[0]?.title),
    ['Linked audit ledger record', undefined, 'Audit index only']);
  assert.throws(() => appendInvestigation([], 'GOV-1040', 'compare'));
  assert.throws(() => appendInvestigation([], 'missing', 'acknowledge'));
});

test('an ordinary follow-up replaces the recommendation while preserving the earlier comparison', () => {
  const original = appendInvestigation([], 'GOV-1042', 'compare');
  const other = appendInvestigation(original, 'GOV-1041', 'escalate');
  assert.equal(investigationReplay(other).groups['Latest handoffs'][0].handoff?.data.owner, 'Treasury analyst');
  assert.equal(investigationReplay(other).groups.Escalated.length, 2);
  const next = appendInvestigation(other, 'GOV-1042', 'acknowledge');
  const { alerts, groups } = investigationReplay(next);
  assert.equal(groups['Latest handoffs'].length, 0);
  assert.equal(groups.Escalated.length, 1);
  assert.equal(alerts[0].backendStatus, 'Acknowledged');
  assert.ok(next[0].at > next[1].at && next[1].at > next[2].at);
  assert.equal(readTreasuryNote(alerts[0], next[2].note)?.review.disposition, 'request-evidence');
  assert.equal(original.length, 1);
  assert.equal(investigationReplay([]).groups.Escalated.length, 0);
});

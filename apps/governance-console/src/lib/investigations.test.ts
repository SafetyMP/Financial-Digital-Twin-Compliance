import { test } from 'node:test';
import assert from 'node:assert/strict';
import { investigations } from './investigations.ts';
import { issues, type Review } from './demo.ts';
import { exerciseHandoff } from './northstar-correction-packets.ts';
import { treasuryReview } from './treasury-review.ts';

test('investigation groups use only loaded service fields and distinguish missing references from missing records', () => {
  const rows = investigations([{...issues[0], evidenceRef: 'unverified'}, {...issues[1], backendStatus:'Escalated'},
    {...issues[3], entity: 'Entity not provided'}], []);
  assert.equal(rows['Missing reference'].length, 2);
  assert.deepEqual(rows['Treasury schedules'].map(row => row.issue.id), [issues[0].id]);
  assert.deepEqual(rows.Escalated.map(row => row.issue.id), [issues[1].id]);
  assert.equal(rows['Latest handoffs'].length, 0);
  assert.ok(Object.values(investigations([], [])).every(rows => !rows.length));
});

test('only the latest reproducible reviewer note for a loaded issue can become a handoff', () => {
  const issue = issues[0];
  const example = exerciseHandoff('conflict');
  const note = treasuryReview(issue, example.data.input, 'reviewer').note;
  const saved: Review = { issueId:issue.id, note, at:issue.detectedAt, status:'Escalated' };
  const find = (...reviews: Review[]) => investigations([issue], reviews)['Latest handoffs'];
  assert.equal(find(saved)[0].handoff?.data.owner, 'Treasury analyst');
  assert.equal(find({...saved, issueId:'elsewhere'}).length, 0);
  for (const invalid of [example.note, note + ' ', 'follow-up']) assert.equal(find({...saved, note:invalid}, saved).length, 0);
});

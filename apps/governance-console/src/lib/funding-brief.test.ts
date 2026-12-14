import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fundingBrief, fundingOutcomes, pilotValue, replayCutoff } from './funding-brief.ts';
import { treasuryReview } from './treasury-review.ts';

test('earlier cutoff excludes the later file even in the exported handoff', () => {
  const earlier = fundingBrief('single');
  assert.equal(earlier.handoff.data.input.arrivals.length, 1);
  assert.equal(earlier.handoff.data.input.followUp, '2026-11-14T10:05:00.000Z');
  assert.equal(earlier.supportedGap, 0);
  assert.equal(earlier.handoff.review.followUp.outflows?.id, 'OUT-14-v2');
});

test('same amounts and arrival times, different predecessors change what the CFO can cite', () => {
  const fork = fundingBrief('conflict');
  const chain = fundingBrief('successor');
  assert.equal(fork.supportedGap, null);
  assert.equal(fork.handoff.review.followUp.coveragePercent, null);
  assert.equal(fork.handoff.data.owner, 'Treasury analyst');
  assert.equal(chain.supportedGap, 18);
  assert.equal(chain.handoff.review.followUp.outflows?.id, 'OUT-14-v2B');
  assert.equal(chain.handoff.data.owner, 'Independent liquidity risk');
  assert.deepEqual({ ...fork.latest, supersedes: 'OUT-14-v2' }, chain.latest);
  for (const brief of [fork, chain]) {
    assert.equal(brief.originalGap, 8);
    assert.equal(brief.lastFileGap, 18);
    assert.equal(brief.handoff.review.meeting.coveragePercent, 92);
    const data = JSON.parse(brief.handoff.note);
    assert.deepEqual(treasuryReview(data.alert, data.input, 'exercise'), brief.handoff);
  }
});

test('the replay CLI recognizes all original CFO fixtures and rejects edited files', () => {
  const script = fileURLToPath(new URL('../../scripts/replay-handoff.mjs', import.meta.url));
  const replay = (input: string) => spawnSync(process.execPath,
    ['--experimental-strip-types', script], { input, encoding: 'utf8' });
  for (const scenario of ['single', 'conflict', 'successor'] as const) {
    const { handoff } = fundingBrief(scenario);
    const result = replay(handoff.note);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { ...handoff.data, review: handoff.review });
  }
  assert.equal(replay(fundingBrief('conflict').handoff.note + ' ').status, 1);
});

test('uncertain funding remains two outcomes while one accepted successor supports one comparison', () => {
  assert.deepEqual(fundingOutcomes(fundingBrief('conflict'), 8), [
    { time: '10:05', gap: 0, uncovered: 0, unused: 8 },
    { time: '10:07', gap: 18, uncovered: 10, unused: 0 },
  ]);
  assert.deepEqual(fundingOutcomes(fundingBrief('successor'), 18), [
    { time: '10:07', gap: 18, uncovered: 0, unused: 0 },
  ]);
  assert.equal(fundingOutcomes(fundingBrief('single'), 18)[0].unused, 18);
});

test('pilot breaks even at ten minutes per review for 100 monthly reviews', () => {
  assert.deepEqual(pilotValue(100, 10), { breakEven: 10, netCapacity: 0 });
  assert.deepEqual(pilotValue(50, 10), { breakEven: 20, netCapacity: -6000 });
  assert.deepEqual(pilotValue(200, 10), { breakEven: 5, netCapacity: 12000 });
});

test('cutoff replay admits arrivals at the exact boundary, independent of a later competing revision', () => {
  const brief = fundingBrief('conflict');
  const { meeting, arrivals } = brief.handoff.data.input;
  assert.equal(replayCutoff(brief, meeting).followUp.coveragePercent, 92);
  assert.equal(replayCutoff(brief, arrivals[0].recordedAt).followUp.coveragePercent, 100);
  assert.equal(replayCutoff(brief, arrivals[1].recordedAt).followUp.outflowProblem, 'conflicting-revisions');
  for (const example of ['single', 'conflict', 'successor'] as const) {
    const selected = fundingBrief(example);
    assert.deepEqual(replayCutoff(selected, selected.latest.recordedAt).followUp, selected.handoff.review.followUp);
  }
});

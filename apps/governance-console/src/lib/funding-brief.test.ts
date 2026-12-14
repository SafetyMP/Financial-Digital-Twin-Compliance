import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fundingBrief } from './funding-brief.ts';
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

test('the replay CLI recognizes all CFO downloads and rejects edited files', () => {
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

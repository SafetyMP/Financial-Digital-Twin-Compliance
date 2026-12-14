import assert from 'node:assert/strict';
import test from 'node:test';
import { accessSync } from 'node:fs';
import { platforms, type Topic } from './platform.ts';

test('each feature has distinct inspection cases, real implementation and verification files', () => {
  for (const group of Object.values(platforms)) for (const topic of Object.values<Topic>(group)) {
    for (const files of [topic.sources,topic.checks]) {
      assert.ok(Object.keys(files).length >= 2, topic.title);
      for (const file of Object.values(files)) {
        assert.doesNotMatch(file, /\.\.|[#:]/);
        accessSync(new URL('../../../../'+file, import.meta.url));
      }
    }
    const results = topic.mode === 'Browser' ? topic.choices.map((_,i) => topic.run(i)[0]) : topic.examples.map(([,result]) => result);
    assert.ok(results.length > 1);
    assert.equal(new Set(results).size, results.length, topic.title);
  }
});

test('explorer uses synthetic models without initiating a request', () => {
  const { payments, receipts, sensitivity, queue, evidence } = platforms['Review tools'];
  assert.match(payments.run(0)[0], /10:05/);
  assert.match(payments.run(2)[0], /09:30/);
  assert.equal(receipts.run(2)[0], 'Wrong date');
  assert.match(sensitivity.run(1)[0], /9.92.*Within/);
  assert.match(queue.run(2)[1], /GOV-1041 Exposure/);
  assert.equal(evidence.run(1)[0], 'Audit index only');
  assert.equal(evidence.run(2)[0], 'Evidence unavailable');
});

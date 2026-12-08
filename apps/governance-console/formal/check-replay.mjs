import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { replay, orders } from '../src/lib/intraday.ts';

const ids = orders.map(order => order.id);
assert.deepEqual(ids, ['margin', 'securities', 'batch']);
const plans = [];
for (const delayed of [false, true]) {
  for (const holdBatch of [false, true]) {
    for (const line of [0, 20, 40]) {
      const plan = { delayed, holdBatch, line };
      const frames = replay(plan).map(({ observations, settledAt, ...frame }) => {
        assert.ok(Object.keys(settledAt).every(id => ids.includes(id)));
        return { ...frame, settled: ids.map(id => settledAt[id] ?? null) };
      });
      plans.push({ ...plan, frames });
    }
  }
}
const result = spawnSync('lean', ['-DwarningAsError=true', '--run', 'formal/Replay.lean'], {
  cwd: new URL('../', import.meta.url), input: JSON.stringify(plans) + '\n',
  stdio: ['pipe', 'inherit', 'inherit'],
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

import { correctionPackets, exerciseHandoff } from '../src/lib/northstar-correction-packets.ts';

import { fundingBrief } from '../src/lib/funding-brief.ts';

// Compare only the exact synthetic downloads. Connected notes belong to the
// issuing workspace and must never be loaded into this exercise.
let text = '';
for await (const chunk of process.stdin) {
  if (text.length + chunk.length > 2048) { console.error('Expected a small fictional handoff.'); process.exit(1); }
  text += chunk.toString('utf8');
}
const examples = [
  ...Object.keys(correctionPackets).map(exerciseHandoff),
  ...['single', 'conflict', 'successor'].map(scenario => fundingBrief(scenario).handoff),
];
const result = examples.find(example => example.note === text);
if (!result) { console.error('No exact match to this release’s fictional examples.'); process.exit(1); }
console.log(JSON.stringify({ ...result.data, review: result.review }, null, 2));

import type { Issue } from './demo.ts';
import { compareLiquidityReviews, type LiquidityRecord } from './liquidity-correction.ts';

export type AlertContext = Pick<Issue, 'id'|'entity'|'rule'>;
type Source = { id: string; amount: number; recordedAt: string };
export type Schedule = Source & { entity: string; supersedes: string };
export type TreasuryInput = {
  asOf: string; currency: string; meeting: string; followUp: string;
  assets: Source; original: Source; arrivals: Schedule[];
};
const followUpActions = {
  'reopen-review': {
    owner: 'Independent liquidity risk', decision: 'Reopen the review',
    task: 'Check the replacement against the original schedule and update the funding lead. Preserve the meeting record.',
  },
  'request-evidence': {
    owner: 'Treasury analyst', decision: 'Withhold the update',
    task: 'Resolve the source chain and return one supported schedule. Leave the revised figure blank until then.',
  },
  'no-revision': {
    owner: 'Independent liquidity risk', decision: 'Keep the existing review',
    task: 'Document the entity mismatch and refer the other schedule to its own reviewer.',
  },
} as const;

function requireField(test: unknown, message: string): asserts test {
  if (!test) throw new Error(message);
}
const validText = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 100
  && value.trim() === value && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
const validId = (id: string) => typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,47}$/.test(id);
const validTime = (s: string) => typeof s === 'string' && !s.startsWith('0000-') && /^\d{4}-/.test(s) && Number.isFinite(Date.parse(s))
  && new Date(s).toISOString() === s;

// Bounded, reviewer-supplied comparison. No substitution for an alert observation.
export function treasuryReview(issue: AlertContext, input: TreasuryInput, source: 'exercise'|'reviewer') {
  requireField(issue.rule === 'BASEL-M001' && validId(issue.id) && validText(issue.entity)
    && issue.entity !== 'Entity not provided', 'Choose a liquidity alert with a named subject.');
  const { asOf, currency, meeting, followUp } = input;
  requireField(typeof asOf === 'string' && /^\d{4}-\d\d-\d\d$/.test(asOf) && validTime(asOf + 'T00:00:00.000Z'),
    'Enter a valid position date.');
  requireField(currency === 'EUR' || currency === 'USD', 'Select the common currency.');
  requireField(validTime(meeting) && validTime(followUp) && meeting < followUp,
    'The follow-up must be later than the meeting.');
  requireField(asOf <= meeting.slice(0, 10), 'The position date must be on or before the meeting.');
  requireField(Array.isArray(input.arrivals) && [1,2].includes(input.arrivals.length), 'Include one or two incoming schedules.');
  const scope = { entity: issue.entity, currency, asOf, horizonDays: 30 };
  const ids = new Set<string>();
  const records: LiquidityRecord[] = [];
  function add(row: Source, kind: LiquidityRecord['kind'], entity: string, supersedes: string|null) {
    const { id, amount, recordedAt } = row;
    requireField(validId(id) && !ids.has(id), 'Use distinct source IDs of up to 48 letters, digits, dots, slashes, underscores or hyphens.');
    ids.add(id);
    requireField(Number.isSafeInteger(amount) && amount >= (kind === 'assets' ? 0 : 1) && amount <= 999999999,
      'Use whole millions up to 999,999,999. Outflows must be positive.');
    requireField(validTime(recordedAt) && (supersedes === null ? recordedAt <= meeting : recordedAt > meeting && recordedAt <= followUp),
      'Opening records must arrive by the meeting. Updates must arrive afterward and by the follow-up.');
    records.push({ ...scope, entity, kind, id, amount, recordedAt, supersedes });
    return { id, amount, recordedAt };
  }
  const assets = add(input.assets, 'assets', issue.entity, null);
  const original = add(input.original, 'outflows', issue.entity, null);
  const normalized = (entity: string) => entity.normalize('NFKC').toUpperCase().replace(/\s+/gu, ' ');
  const arrivals = input.arrivals.map(row => {
    const { entity, supersedes } = row;
    requireField(validText(entity) && validId(supersedes), 'Enter the issuing entity and the ID each update replaces.');
    requireField(entity === issue.entity || normalized(entity) !== normalized(issue.entity),
      'The issuing entity nearly matches this alert. Check the original identifier and enter it exactly.');
    return { ...add(row, 'outflows', entity, supersedes), entity, supersedes };
  });
  const review = compareLiquidityReviews(scope, meeting, followUp, records);
  const action = followUpActions[review.disposition];
  const data = {
    format: 'treasury-review-v1', source, alert: { id: issue.id, rule: issue.rule, entity: issue.entity },
    input: { asOf, currency, meeting, followUp, assets, original, arrivals }, ...action,
  };
  const note = JSON.stringify(data);
  requireField(note.length <= 2000, 'The handoff exceeds the note limit. Shorten the source identifiers.');
  return { data, review, note };
}
export type TreasuryReview = ReturnType<typeof treasuryReview>;

// An ordinary review note can contain arbitrary text. Only render a separate
// comparison when its entire representation matches a recomputation on this alert.
export function readTreasuryNote(issue: AlertContext, note: string) {
  if (note.length > 2000 || !note.startsWith('{"format":"treasury-review-v1",')) return null;
  try {
    const result = treasuryReview(issue, JSON.parse(note).input, 'reviewer');
    return result.note === note ? result : null;
  } catch { return null; }
}
